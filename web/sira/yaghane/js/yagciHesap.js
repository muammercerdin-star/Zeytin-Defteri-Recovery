// YD16 — Yağcı istasyonu saf hesap modülü: randıman eki (0–9), kırılım ve tank farkı eşiği,
// litreli SIKIM_BITTI SMS önizlemesi (sunucu sablonMetni ile birebir), bidon etiketi listesi ve parti/SKT,
// TV 60 sn sıralı çağrı hesabı, 10 dk düzeltme penceresi ve çevrimdışı kuyruk hata kararı.
// DOM, ağ ve depolama yok; tarayıcı ve Node testleri aynı kodu çalıştırır.
import { fabrikaKisalt, smsAdTemizle, smsKgBicimi, smsSayfaSayisi } from "./kabulHesap.js";
import { yagaGidenGoz, yagSureDakika } from "./gozHesap.js";
import { satirDaraBekliyorMu } from "./kantar.js";
import { randimanHesapla } from "./ortak.js";
import { gununBiteni } from "./gunHesap.js";

export const TENEKE16_LT = 16;
export const BIDON5_LT = 5;
export const VARSAYILAN_YESIL_BIDON_LT = 55;
export const VARSAYILAN_SKT_AY = 12;
export const DUZELTME_SURESI_MS = 10 * 60 * 1000;
const TR_OFFSET_MS = 3 * 60 * 60 * 1000;

const RANDIMAN_EKLERI = {
  "0": "'dan",
  "1": "'den",
  "2": "'den",
  "3": "'ten",
  "4": "'ten",
  "5": "'ten",
  "6": "'dan",
  "7": "'den",
  "8": "'den",
  "9": "'dan",
};

function yuvarla2(n) {
  return Math.round(Number(n) * 100) / 100;
}

function sayiYazi(n, enCokOndalik = 1) {
  return Number(n || 0).toLocaleString("tr-TR", { maximumFractionDigits: enCokOndalik });
}

function ikiHane(n) {
  return String(n).padStart(2, "0");
}

function trSaat(ms) {
  if (!ms) {
    return "";
  }
  const t = new Date(Number(ms) + TR_OFFSET_MS);
  return ikiHane(t.getUTCHours()) + ":" + ikiHane(t.getUTCMinutes());
}

/** Hasat kuralı: yalnız cihaz rolü dolum ve kabul akışı açıkken Yağcı istasyonu açılır. */
export function yagciIstasyonAcikMi(veri) {
  return Boolean(
    veri &&
      veri.destek !== true &&
      veri.cihaz &&
      veri.cihaz.rol === "dolum" &&
      veri.ayar &&
      veri.ayar.kabul &&
      veri.ayar.kabul.acik
  );
}

/** Randıman değerinin son okunan rakamına (0–9) göre Türkçe ayrılma eki. */
export function randimanEki(sonRakam) {
  const anahtar = String(sonRakam || "").slice(-1);
  return RANDIMAN_EKLERI[anahtar] || "'dan";
}

/**
 * Randıman yazısı: zeytin kg / yağ lt, her zaman 1 ondalık ("5,0'dan çıktı", "5,3'ten çıktı").
 * Geçersiz değerde "" döner.
 */
export function randimanYazisi(zeytinKg, yagLt) {
  const hesap = randimanHesapla([{ kg: zeytinKg, yag_kg: yagLt }], { ondalik: 1, minOndalik: 1 });
  if (!hesap.metin) {
    return "";
  }
  const son = hesap.metin.slice(-1);
  return hesap.metin + randimanEki(son) + " çıktı";
}

/** Tutmama eşiği: max(2 lt, tankın %1'i). */
export function dolumEsigi(tankLt) {
  return Math.max(2, Number(tankLt || 0) * 0.01);
}

/**
 * Bidon/teneke kırılım hesabı ve tank karşılaştırması.
 * Hepsi 0 ise kırılım girilmemiştir: uyarı çıkmaz, yalnız tank yazılır.
 */
export function kirilimHesapla(g) {
  const tank = Number(g && g.tankLt) || 0;
  const bidonLt = Number(g && g.bidonLt) || VARSAYILAN_YESIL_BIDON_LT;
  const dolu = Math.max(0, Math.floor(Number(g && g.doluAdet) || 0));
  const yarim = Math.max(0, yuvarla2(Number(g && g.yarimLt) || 0));
  const teneke16 = Math.max(0, Math.floor(Number(g && g.teneke16Adet) || 0));
  const bidon5 = Math.max(0, Math.floor(Number(g && g.bidon5Adet) || 0));
  const zeytinKg = Number(g && g.zeytinKg) || 0;

  const doluLt = yuvarla2(dolu * bidonLt);
  const teneke16Lt = teneke16 * TENEKE16_LT;
  const bidon5Lt = bidon5 * BIDON5_LT;
  const fabrikaLt = teneke16Lt + bidon5Lt;
  const kaplar = g?.bidonlar || [];
  const kirilimGirildi = kaplar.length>0 || dolu > 0 || yarim > 0 || teneke16 > 0 || bidon5 > 0;
  const toplamLt = yuvarla2(doluLt + yarim + fabrikaLt + kaplar.reduce((a,b)=>a+b.dolu*b.litre+b.yarim_lt,0));
  const farkLt = kirilimGirildi ? yuvarla2(tank - toplamLt) : 0;
  const esik = dolumEsigi(tank);
  const esikAsildi = kirilimGirildi && Math.abs(farkLt) > esik;
  // YD50: kabın aldığından çok yarım litre yazıldıysa toplam tutsa da "tutuyor" denmez.
  const tasan = kaplar.find((b) => b.yarim_lt >= b.litre);
  const tutar = kirilimGirildi && !esikAsildi && !tasan;
  const kapSayisi = kaplar.reduce((a,b)=>a+b.dolu+Number(b.yarim_lt>0),0) + dolu + (yarim > 0 ? 1 : 0) + teneke16 + bidon5;

  const terimler = [];
  const detaylar = [];
  for (const b of kaplar) {
    if (b.dolu > 0) {
      terimler.push(b.dolu + " × " + sayiYazi(b.litre));
    }
    if (b.yarim_lt > 0) {
      terimler.push(sayiYazi(b.yarim_lt));
    }
    detaylar.push(
      b.ad + " " + sayiYazi(b.litre) + " lt: " + b.dolu + " dolu" + (b.yarim_lt > 0 ? " + " + sayiYazi(b.yarim_lt) + " lt yarım" : "") +
        (b.fabrika > 0 ? " (fabrikadan " + b.fabrika + ")" : "")
    );
  }
  if (dolu > 0) {
    terimler.push(dolu + " × " + sayiYazi(bidonLt));
  }
  if (yarim > 0) {
    terimler.push(sayiYazi(yarim));
  }
  if (fabrikaLt > 0) {
    terimler.push(sayiYazi(fabrikaLt));
  }
  const ifade = terimler.length > 0 ? terimler.join(" + ") + " = " + sayiYazi(toplamLt) + " lt" : "";
  const randYazi = satirDaraBekliyorMu(g) ? "Net tartım bekleniyor" : randimanYazisi(zeytinKg, tank);
  let ozetMetni = "";
  if (tasan) {
    ozetMetni = tasan.ad + " " + sayiYazi(tasan.litre) + " lt alır; yarımına " + sayiYazi(tasan.yarim_lt) + " lt yazılamaz.";
  } else if (tutar) {
    ozetMetni = ifade + " · tank ile tutuyor" + (randYazi ? " · " + randYazi : "");
  } else if (esikAsildi) {
    ozetMetni = ifade + " · tank ile " + sayiYazi(Math.abs(farkLt)) + " lt fark var";
  }
  return {
    detay: detaylar.join(" · "),
    tankLt: yuvarla2(tank),
    bidonLt,
    doluAdet: dolu,
    yarimLt: yarim,
    teneke16Adet: teneke16,
    bidon5Adet: bidon5,
    doluLt,
    teneke16Lt,
    bidon5Lt,
    fabrikaLt,
    toplamLt,
    farkLt,
    esik,
    kirilimGirildi,
    tasan: Boolean(tasan),
    esikAsildi,
    tutar,
    kapSayisi,
    ifade,
    randimanMetni: randYazi,
    ozetMetni,
  };
}

/** Doldurulan yeşil kap sayısı: dolu yeşil bidon + yarım bidon varsa 1. */
export function yesilKapSayisi(doluAdet, yarimLt) {
  const dolu = Math.max(0, Math.floor(Number(doluAdet) || 0));
  const yarim = Math.max(0, Number(yarimLt) || 0);
  return dolu + (yarim > 0 ? 1 : 0);
}

/** Fabrikadan verilen yeşil bidon adedini doldurulan yeşil kap üst sınırına kırpar. */
export function yesilFabrikaSinirla(adet, doluAdet, yarimLt) {
  const ust = yesilKapSayisi(doluAdet, yarimLt);
  const n = Math.max(0, Math.floor(Number(adet) || 0));
  return Math.min(n, ust);
}

/**
 * Y2 otomatik soru (YD16.1): getirilen bidon sayısı varsa ve doldurulan yeşil kap sayısı ondan fazlaysa,
 * henüz işaretlenmediyse ve kullanıcı bu kayıt için "Hayır" demediyse soru metni ve farkı döner.
 */
export function yesilBidonSorusu(g) {
  const getirilen = Math.floor(Number(g && g.getirilenAdet) || 0);
  const dolanKap = yesilKapSayisi(g && g.doluAdet, g && g.yarimLt);
  const reddedildi = Boolean(g && g.reddedildi);
  const fabrikaAdet = Math.max(0, Math.floor(Number(g && g.fabrikaAdet) || 0));
  if (!getirilen && dolanKap && g.bidonYesil) {
    return {
      goster: true,
      sayac: true,
      cevapBekliyor: !reddedildi && !fabrikaAdet,
      dolanKap,
      metin: dolanKap + " bidon doldu. Kaçı fabrikadan?",
    };
  }
  if (!(getirilen > 0) || dolanKap <= getirilen) {
    return { goster: false, getirilen: Math.max(0, getirilen), dolanKap, fark: 0, metin: "" };
  }
  const fark = dolanKap - getirilen;
  if (reddedildi || fabrikaAdet > 0) {
    return { goster: false, getirilen, dolanKap, fark, metin: "" };
  }
  const metin =
    "Çiftçi " +
    getirilen +
    " bidon getirmiş, " +
    dolanKap +
    " kap doldu. " +
    fark +
    " bidon fabrikadan mı verildi?";
  return { goster: true, getirilen, dolanKap, fark, metin };
}

/** Y3'te gösterilecek ambalaj seçenekleri (yalnız fiyatı ayarlı olanlar; fiyatın kendisi hiç kullanılmaz). */
export function fabrikaAmbalajSecenekleri(ayar) {
  const dolum = ayar && ayar.dolum ? ayar.dolum : null;
  let teneke16 = false;
  let bidon5 = false;
  let bidonYesil = false;
  if (
    dolum &&
    (dolum.teneke16_var !== undefined ||
      dolum.bidon5_var !== undefined ||
      dolum.bidon_yesil_var !== undefined)
  ) {
    teneke16 = Boolean(dolum.teneke16_var);
    bidon5 = Boolean(dolum.bidon5_var);
    bidonYesil = Boolean(dolum.bidon_yesil_var);
  } else if (ayar) {
    teneke16 = ayar.teneke16_kurus !== null && ayar.teneke16_kurus !== undefined;
    bidon5 = ayar.bidon5_kurus !== null && ayar.bidon5_kurus !== undefined;
    bidonYesil = ayar.bidon_yesil_kurus !== null && ayar.bidon_yesil_kurus !== undefined;
  }
  return {
    teneke16,
    bidon5,
    bidonYesil,
    herhangiBiri: teneke16 || bidon5 || bidonYesil,
  };
}

/**
 * SIKIM_BITTI SMS önizleme metni — Worker'daki sms.mjs sablonMetni ile birebir aynıdır.
 * 2 SMS sayfasını (smsSayfaSayisi) aşarsa ad kısaltılır. Köprü modunda hitap atlanır.
 */
export function sikimBittiSmsMetni({
  fabrika,
  ad = "",
  kg = 0,
  brut_kg,
  dara_kg,
  yagLt = 0,
  kod = "",
  kabulAcik = true,
  istasyonAcik = false,
  kopru = false,
}) {
  const f = fabrikaKisalt(fabrika);
  const k = kod ? String(kod) : "K7";
  const lt = yagLt !== undefined && yagLt !== null ? Number(yagLt) : null;
  if (!satirDaraBekliyorMu({ brut_kg, dara_kg }) && kabulAcik && lt !== null && Number.isFinite(lt) && lt > 0) {
    const kgYazi = smsKgBicimi(kg);
    const ltYazi = smsKgBicimi(lt);
    const govde = kgYazi + " kg zeytininizden " + ltYazi + " lt yağ çıktı. Ofise geçebilirsiniz. Kod " + k + ".";
    let musteriAd = kopru ? "" : smsAdTemizle(ad);
    const kur = (isim) => f + ": " + (isim ? "Sayın " + isim + ", " : "") + govde;
    let metin = kur(musteriAd);
    while (musteriAd && smsSayfaSayisi(metin).sayfa > 2) {
      const saf = musteriAd.endsWith("…") ? musteriAd.slice(0, -1) : musteriAd;
      if (saf.length <= 1) {
        musteriAd = "";
      } else {
        musteriAd = saf.slice(0, -1).trimEnd() + "…";
      }
      metin = kur(musteriAd);
    }
    return metin;
  }
  if (istasyonAcik) {
    return f + ": Yağınız hazır, ofise geçebilirsiniz. Kod " + k + ".";
  }
  return f + ": Zeytininiz sıkıldı, teslime hazır. Sıra kodunuz " + k + ".";
}

function tarihParcalari(bitisMs, gun) {
  if (Number.isFinite(Number(bitisMs)) && Number(bitisMs) > 0) {
    const tr = new Date(Number(bitisMs) + TR_OFFSET_MS);
    return {
      yil: tr.getUTCFullYear(),
      ay: tr.getUTCMonth() + 1,
      gun: tr.getUTCDate(),
    };
  }
  if (typeof gun === "string" && /^\d{4}-\d{2}-\d{2}$/.test(gun)) {
    const [y, a, g] = gun.split("-").map(Number);
    return { yil: y, ay: a, gun: g };
  }
  const tr = new Date(Date.now() + TR_OFFSET_MS);
  return {
    yil: tr.getUTCFullYear(),
    ay: tr.getUTCMonth() + 1,
    gun: tr.getUTCDate(),
  };
}

/** Parti no: P-<GGAAYY>-<sira_no> (örn. P-141226-14). */
export function partiNoOlustur(bitisMs, siraNo, gun) {
  const t = tarihParcalari(bitisMs, gun);
  const ggaayy = ikiHane(t.gun) + ikiHane(t.ay) + String(t.yil).slice(-2);
  return "P-" + ggaayy + "-" + String(siraNo || 0);
}

/** Üretim tarihine sktAy kadar ay ekler; ay sonu taşmasını korur (31.01 + 1 ay → 28.02). */
export function sktTarihiHesapla(bitisMs, sktAy = VARSAYILAN_SKT_AY, gun) {
  const t = tarihParcalari(bitisMs, gun);
  const ek = Math.max(1, Math.min(36, Math.floor(Number(sktAy) || VARSAYILAN_SKT_AY)));
  const toplamAy = t.yil * 12 + (t.ay - 1) + ek;
  const yeniYil = Math.floor(toplamAy / 12);
  const yeniAy = (toplamAy % 12) + 1;
  const sonGun = new Date(Date.UTC(yeniYil, yeniAy, 0)).getUTCDate();
  const yeniGun = Math.min(t.gun, sonGun);
  return ikiHane(yeniGun) + "." + ikiHane(yeniAy) + "." + yeniYil;
}

/** Üretim tarihi: GG.AA.YYYY (Türkiye saati). */
export function uretimTarihiYaz(bitisMs, gun) {
  const t = tarihParcalari(bitisMs, gun);
  return ikiHane(t.gun) + "." + ikiHane(t.ay) + "." + t.yil;
}

/**
 * Bir biten sıranın yağ bidon etiket listesini üretir (ofis kuyruğu ve basım için).
 * Kırılım boşsa [] döner. Etiketlerde müşteri adı, URL ya da takip belirteci YOKTUR.
 */
export function yagEtiketleriOlustur(satir, ayar, fabrikaAdi) {
  const d = satir && satir.dolum;
  if (!satir || !d) {
    return [];
  }
  const bidonLt = Number(d.bidon_lt) || (ayar && ayar.dolum && Number(ayar.dolum.yesil_bidon_lt)) || VARSAYILAN_YESIL_BIDON_LT;
  const dolu = Math.max(0, Math.floor(Number(d.dolu_adet) || 0));
  const yarim = Math.max(0, yuvarla2(Number(d.yarim_lt) || 0));
  const teneke16 = Math.max(0, Math.floor(Number(d.teneke16_adet) || 0));
  const bidon5 = Math.max(0, Math.floor(Number(d.bidon5_adet) || 0));

  const kaplar = [];
  for (let i = 0; i < dolu; i += 1) {
    kaplar.push({ kapTur: "dolu", kapAd: "Yeşil bidon", netLt: bidonLt });
  }
  if (yarim > 0) {
    kaplar.push({ kapTur: "yarim", kapAd: "Yarım bidon", netLt: yarim });
  }
  for (let i = 0; i < teneke16; i += 1) {
    kaplar.push({ kapTur: "teneke16", kapAd: "16 lt teneke", netLt: TENEKE16_LT });
  }
  for (let i = 0; i < bidon5; i += 1) {
    kaplar.push({ kapTur: "bidon5", kapAd: "5 lt bidon", netLt: BIDON5_LT });
  }
  for (const b of satir.bidonlar || []) {
    const kapAd = b.ad+" "+b.litre+" lt";
    for (let i=0; i<b.dolu; i++) {
      kaplar.push({kapTur:"tur",kapAd,netLt:b.litre});
    }
    if (b.yarim_lt) kaplar.push({kapTur:"tur",kapAd,netLt:b.yarim_lt});
  }
  if (kaplar.length === 0) {
    return [];
  }
  const sktAy = (ayar && ayar.dolum && Number(ayar.dolum.skt_ay)) || VARSAYILAN_SKT_AY;
  const partiNo = partiNoOlustur(satir.bitis, satir.sira_no, satir.gun);
  const qrMetni = "ZD:" + partiNo;
  const uretimTarihi = uretimTarihiYaz(satir.bitis, satir.gun);
  const sktTarihi = sktTarihiHesapla(satir.bitis, sktAy, satir.gun);
  const fabrika = String(fabrikaAdi || "Yağhane").trim() || "Yağhane";
  const toplamKap = kaplar.length;

  return kaplar.map((k, idx) => {
    const kapNo = idx + 1;
    return {
      tur: "yag",
      anahtar: String(satir.kod) + ":yag:" + kapNo,
      siraId: satir.id,
      siraNo: satir.sira_no,
      kod: satir.kod,
      fabrika,
      partiNo,
      qrMetni,
      kapNo,
      toplamKap,
      siraKapMetni: String(satir.sira_no || "–") + " · " + kapNo + " / " + toplamKap,
      kapTur: k.kapTur,
      kapAd: k.kapAd,
      uretimTarihi,
      sktTarihi,
      netLt: k.netLt,
      netMetni: sayiYazi(k.netLt) + " lt",
    };
  });
}

/**
 * Y1 listesi: tüm işleniyor satırları en eski başlayan en üstte ("Makinede · SS:DD'ten beri", hepsi açılabilir),
 * ardından sırada bekleyenler ("Sırada", açılmaz — havuzsuz uyarısı).
 */
export function yagciBekleyenListesi(sira) {
  if (!Array.isArray(sira)) {
    return [];
  }
  const isleniyor = sira
    .filter((s) => s && s.durum === "isleniyor")
    .sort((a, b) => Number(a.baslama || 0) - Number(b.baslama || 0) || Number(a.id || 0) - Number(b.id || 0))
    .map((s) => {
      const saatYazi = trSaat(s.baslama);
      return {
        satir: s,
        acilabilir: true,
        rozetSinif: "makinede",
        rozet: saatYazi ? "Makinede · " + saatYazi + "'ten beri" : "Makinede",
      };
    });
  const sirada = sira
    .filter((s) => s && s.durum === "sirada")
    .sort((a, b) => Number(a.konum || 0) - Number(b.konum || 0) || Number(a.id || 0) - Number(b.id || 0))
    .map((s) => ({
      satir: s,
      acilabilir: false,
      rozetSinif: "sirada",
      rozet: "Sırada",
    }));
  const olculecek = sira
    .filter(s => s?.durum === "bitti" && s.yag_kg == null && !s.teslim)
    .sort((a, b) => a.bitis - b.bitis || a.id - b.id)
    .map(satir => ({ satir, acilabilir: true, rozetSinif: "makinede", rozet: "Yağı ölçülecek" }));
  return [...olculecek, ...isleniyor, ...sirada];
}

/** Bir iş yalnız bir bölümde görünür. Süre, ilk boşalacak göz içindir. */
export function yagciBolumleri(sira, goz, simdi) {
  const panel = Array.isArray(goz?.atama) && goz.adet !== 0;
  const gelen = panel ? yagaGidenGoz(goz, sira) : null;
  const bolumler = {
    akisAcik: panel && (goz.yag === true || Boolean(gelen)),
    akan: null,
    olculecek: [],
    malaksor: [],
    bekleyen: [],
  };
  for (const item of yagciBekleyenListesi(sira)) {
    const s = item.satir;
    if (s.durum === "bitti") {
      bolumler.olculecek.push(item);
      continue;
    }
    const gozler = panel && s.durum === "isleniyor"
      ? goz.atama.filter(a => a.sira_id === s.id).sort((a, b) => a.goz_no - b.goz_no)
      : [];
    if (s === gelen?.satir) {
      bolumler.akan = {
        satir: s,
        gozNo: gelen.atama.goz_no,
        dakika: yagSureDakika(gelen.atama, simdi),
        diger: gozler.length - 1,
      };
    } else if (gozler.length) {
      const bitisler = gozler.map(a => a.bitis_ms).filter(Number.isFinite);
      const kalan = Math.ceil((Math.min(...bitisler) - simdi) / 60000);
      let rozet = "Göz " + gozler.map(a => a.goz_no).join(", ");
      if (bitisler.length) {
        rozet += kalan > 0 ? " · " + kalan + " dk kaldı" : " · Süresi doldu";
      }
      bolumler.malaksor.push({ ...item, rozet });
    } else {
      bolumler.bekleyen.push(item);
    }
  }
  return bolumler;
}

/** Y1 alt özet şeridi: bugünün toplam yağı (lt), ağırlıklı ortalama randımanı (yalnız yağı yazılmışlar) ve teslim sayısı. */
export function yagciGunOzeti(sira, gun, baslangic = "05:00") {
  if (!Array.isArray(sira)) {
    return { toplamYagLt: 0, ortalamaRandiman: null, ortalamaRandimanMetni: "–", bitenSayisi: 0, yagsiz: 0, teslimSayisi: 0 };
  }
  const bitenler = [];
  let teslimSayisi = 0;
  for (const s of sira) {
    // YD19.3: "bugün" bitiş günüdür (dün gelip bugün biten bugüne yazılır).
    if (!gununBiteni(s, gun, baslangic)) {
      continue;
    }
    bitenler.push(s);
    if (s.teslim) {
      teslimSayisi += 1;
    }
  }
  const hesap = randimanHesapla(bitenler, { ondalik: 1, minOndalik: 1 });
  return {
    toplamYagLt: yuvarla2(hesap.yag),
    ortalamaRandiman: hesap.deger,
    ortalamaRandimanMetni: hesap.metin || "–",
    bitenSayisi: hesap.yagliSayisi,
    yagsiz: hesap.yagsiz,
    teslimSayisi,
  };
}

/**
 * Dolum cihazı bu kaydı 10 dk içinde düzeltebilir mi (YD15 + YD16).
 * Aynı cihaz (+ ortak cihazda aynı nöbet) ve bitis + 10 dk > simdi.
 */
export function dolumDuzeltilebilirMi(satir, cihaz, simdi) {
  if (!satir || satir.durum !== "bitti" || satir.teslim) {
    return { ok: false, kalanDk: 0, neden: "teslim_veya_durum" };
  }
  if (!cihaz || cihaz.rol !== "dolum") {
    return { ok: false, kalanDk: 0, neden: "rol" };
  }
  const d = satir.dolum;
  if (!d || d.cihaz_id === null || d.cihaz_id === undefined || Number(d.cihaz_id) !== Number(cihaz.id)) {
    return { ok: false, kalanDk: 0, neden: "baska_cihaz" };
  }
  if (cihaz.ortak) {
    const pid = cihaz.nobet && cihaz.nobet.personel_id ? Number(cihaz.nobet.personel_id) : null;
    if (!pid) {
      return { ok: false, kalanDk: 0, neden: "nobet_yok" };
    }
    if (d.personel_id === null || d.personel_id === undefined || Number(d.personel_id) !== pid) {
      return { ok: false, kalanDk: 0, neden: "baska_personel" };
    }
  }
  const basMs = Number(satir.bitis || d.zaman || 0);
  const kalanMs = basMs + DUZELTME_SURESI_MS - Number(simdi || 0);
  if (!(kalanMs > 0)) {
    return { ok: false, kalanDk: 0, neden: "sure_doldu" };
  }
  return {
    ok: true,
    kalanMs,
    kalanDk: Math.max(1, Math.ceil(kalanMs / 60000)),
    neden: null,
  };
}

/** Y1 "Son girdiklerim (10 dk)" listesi (en yeni üstte). */
export function yagciSonKayitlarim(sira, cihaz, simdi) {
  if (!Array.isArray(sira)) {
    return [];
  }
  const out = [];
  for (const s of sira) {
    const k = dolumDuzeltilebilirMi(s, cihaz, simdi);
    if (k.ok) {
      out.push({ satir: s, kalanDk: k.kalanDk, bitis: Number(s.bitis || 0) });
    }
  }
  out.sort((a, b) => b.bitis - a.bitis || Number(b.satir.id) - Number(a.satir.id));
  return out;
}

/**
 * Çevrimdışı kuyruktan dönen bitti/yag reddi: 400 FARK_ONAY_GEREKLI ve 403 DUZELTME_SURESI_DOLDU
 * sessizce kaybolmaz; ekranda hata + uygun eylemle (yeniden deneme / ofis bilgisi) gösterilir.
 */
export function kuyrukHataKarari(sonuc) {
  if (!sonuc || Number(sonuc.status) < 400 || !sonuc.islem) {
    return null;
  }
  const tur = sonuc.islem.tur;
  if (tur !== "bitti" && tur !== "yag") {
    return null;
  }
  const kod = sonuc.body && sonuc.body.hata ? String(sonuc.body.hata) : "";
  const mesaj =
    (sonuc.body && sonuc.body.mesaj) ||
    (kod === "FARK_ONAY_GEREKLI"
      ? "Tank ile kırılım arasında fark var; \"Tank doğru\" onayı gerekli."
      : kod === "DUZELTME_SURESI_DOLDU"
        ? "10 dakika geçti; düzeltmeyi ofis yapar."
        : "İşlem sunucu tarafından kabul edilmedi.");
  if (Number(sonuc.status) === 400 && kod === "FARK_ONAY_GEREKLI") {
    return {
      tur: "fark_onay",
      hataKod: kod,
      siraId: sonuc.islem.id,
      islem: sonuc.islem,
      mesaj,
      yenidenDeneMetni: "Tank doğru · yeniden gönder",
      yenidenDenebilir: true,
    };
  }
  if (Number(sonuc.status) === 403 && kod === "DUZELTME_SURESI_DOLDU") {
    return {
      tur: "sure_doldu",
      hataKod: kod,
      siraId: sonuc.islem.id,
      islem: sonuc.islem,
      mesaj,
      yenidenDeneMetni: "Yeniden dene",
      yenidenDenebilir: true,
    };
  }
  return {
    tur: "hata",
    hataKod: kod || "HATA",
    siraId: sonuc.islem.id,
    islem: sonuc.islem,
    mesaj,
    yenidenDeneMetni: "Yeniden dene",
    yenidenDenebilir: true,
  };
}

/** FARK_ONAY_GEREKLI sonrası yeniden gönderim gövdesi: fark_onaylandi = 1 ve taze op_id ile. */
export function farkOnayliTekrarGovde(eskiGovde, yeniOpId) {
  const kopya = { ...(eskiGovde || {}) };
  if (yeniOpId) {
    kopya.op_id = yeniOpId;
  } else {
    delete kopya.op_id;
  }
  if (kopya.dolum && typeof kopya.dolum === "object") {
    kopya.dolum = { ...kopya.dolum, fark_onaylandi: 1 };
  }
  return kopya;
}

export function kapSor(b) {
  return Boolean(b.satilir && b.dolu+Number(b.yarim_lt>0)>b.getirilen);
}
