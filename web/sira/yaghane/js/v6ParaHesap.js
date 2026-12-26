import { stokTurleri } from "./stokHesap.js";
// YD6 — yeni panel düzeni (v6) "Para ve stok": saf hesaplar ve sayfa gözcüsü. DOM oluşturmaz; tarayıcıda v6Para.js,
// Node'da tests/sira_web/v6para.mjs kullanır. Yeni iş kuralı ya da para hesabı yoktur: değerler /gun cevabından ve
// stok.js'in salt okunur özetinden gelir, yalnız ekrana yazılacak biçime getirilir. Veri yoksa değer "—" olur.
import { teslimBekliyor } from "./panel-menu.js";
import { bugunBitenler, bugunDarasizSayisi, bugunToplami, darasizNotuSayi, randimanEki } from "./ozet.js";
import { kg, randimanGunlerden, yagMiktar, yagsizNotu } from "./ortak.js";
import { acikTartimlar } from "./kantar.js";
import { daraBekleyenKabuller } from "./kabulHesap.js";
import { AMBALAJ_TURLERI, gercekHakYagiLt, litreMetni, tankDurumu, tonMetni } from "./stokHesap.js";
import { cariDonemOzeti, yaghaneGunu } from "./raporHesap.js";
import { tlYaz } from "./cari.js";

export const YOK = "—";

const sayi = (n) => (Number.isFinite(Number(n)) ? Number(n) : 0);

const satirlar = (veri) => (veri && Array.isArray(veri.sira) ? veri.sira : []);
const birimOf = (veri) => (veri && veri.ayar && veri.ayar.yag_birimi === "kg" ? "kg" : "litre");

const adetYaz = (n) => sayi(n).toLocaleString("tr-TR") + " adet";


/** v6'nın eklediği düğüm mü (data-v6 işaretli öğe). Metin düğümü ve işaretsiz öğe v6 değildir. */
export function v6DugumMu(n) {
  return Boolean(n) && n.nodeType === 1 && Boolean(n.dataset) && n.dataset.v6 !== undefined;
}

/** Gözcü kaydı yalnız v6 düğümlerinin eklenip silinmesinden mi oluşuyor (o zaman yeniden işlenmez). */
export function yalnizV6Kaydi(kayit) {
  const eklenen = Array.from(kayit.addedNodes || []);
  const silinen = Array.from(kayit.removedNodes || []);
  return eklenen.concat(silinen).every(v6DugumMu);
}

/**
 * Sayfa kabını izler; mevcut ekran (kasaDefteri/stok/raporPanel) kabı yeniden çizince isle(kap) çağrılır. Yalnız
 * <html class="yeni-panel"> iken kurulur; yalnız doğrudan alt öğeler izlenir (childList). v6'nın kendi eklediği ya da
 * sildiği data-v6 düğümlerinden oluşan kayıtlar yok sayılır: gözcü kendi ekiyle yeniden tetiklenmez.
 */
export function gozcuKur(kap, kok, Gozcu, isle) {
  if (!kap || !kok || !Gozcu || !kok.classList.contains("yeni-panel")) {
    return null;
  }
  const g = new Gozcu((kayitlar) => {
    if (!kayitlar.every(yalnizV6Kaydi)) {
      isle(kap);
    }
  });
  g.observe(kap, { childList: true });
  return g;
}


/** Bugün teslimde verilen ambalaj (CIKIS + sıra bağlı) tür başına adet. Stok verisi yoksa null. */
export function bugunTeslimAmbalaji(ambalaj, gun, gunBaslangic) {
  if (!ambalaj || !Array.isArray(ambalaj.hareketler)) {
    return null;
  }
  const sonuc = Object.fromEntries([["toplam", 0]].concat(stokTurleri(ambalaj.bidonlar).map(([kod]) => [kod, 0])));
  for (const h of ambalaj.hareketler) {
    const kod = h?.tur_id ? "K"+h.tur_id : h?.tur;
    const teslimCikisi = h && Number(h.silindi) !== 1 && h.yon === "CIKIS" && h.sira_no && h.zaman && sonuc[kod] !== undefined;
    if (!teslimCikisi || yaghaneGunu(h.zaman, gunBaslangic) !== gun) {
      continue;
    }
    const adet = Math.floor(sayi(h.adet));
    sonuc[kod] += adet;
    sonuc.toplam += adet;
  }
  return sonuc;
}

/** Bugünkü cari hareketlerinden veresiye özeti; Raporlar'daki cariDonemOzeti (raporHesap.js) ile tek ortak kaynak. */
export function bugunCariVeresiye(cariSatirlari, gun, gunBaslangic) {
  if (!Array.isArray(cariSatirlari) || !gun) {
    return null;
  }
  const oz = cariDonemOzeti(cariSatirlari, gun, gun, gunBaslangic);
  return {
    toplamHesap: oz.toplamHesap,
    pesinAlinan: oz.pesinAlinan,
    veresiyeYazilan: oz.veresiyeYazilan,
    eskiBorctanToplanan: oz.eskiBorctanToplanan,
    borc: oz.donemBorc,
    alacak: oz.donemAlacak,
    net: oz.veresiyeDegisimi,
    cozulemeyen: oz.cariCozulemeyen,
  };
}

const KAP_TURU = {
  teneke16: "TENEKE16",
  bidon5: "BIDON5",
  bidon_yesil: "BIDON_YESIL",
};

/** Bugünkü cari TENEKE satırlarından tür başına satılan ambalaj adedi ve tutarı (kuruş); ters kaydı olanlar düşülür. */
export function bugunCariAmbalaj(cariSatirlari, gun, gunBaslangic) {
  if (!Array.isArray(cariSatirlari) || !gun) {
    return null;
  }
  const tersler = new Set();
  for (const h of cariSatirlari) {
    if (h && Number(h.silindi) !== 1 && h.ters_id) {
      tersler.add(Number(h.ters_id));
    }
  }
  const adet = Object.fromEntries(AMBALAJ_TURLERI.map(([kod]) => [kod, 0]));
  const kurus = Object.fromEntries(AMBALAJ_TURLERI.map(([kod]) => [kod, 0]));
  let toplamAdet = 0;
  let toplamKurus = 0;
  for (const h of cariSatirlari) {
    if (!h || Number(h.silindi) === 1 || h.cozulemedi || h.tur !== "TENEKE" || h.yon !== "B") {
      continue;
    }
    if (h.id !== undefined && tersler.has(Number(h.id))) {
      continue;
    }
    const hGun = h.gun || (h.zaman !== undefined && h.zaman !== null ? yaghaneGunu(h.zaman, gunBaslangic) : null);
    if (hGun !== gun) {
      continue;
    }
    const tur = h.tur_id ? h.eski_tur || "K"+h.tur_id : KAP_TURU[h.kap] || "DIGER";
    adet[tur] ??= 0;
    kurus[tur] ??= 0;
    const a = Math.max(0, Math.floor(sayi(h.adet)));
    const t = Number.isSafeInteger(h.tutar_kurus) && h.tutar_kurus > 0 ? h.tutar_kurus : 0;
    adet[tur] += a;
    kurus[tur] += t;
    toplamAdet += a;
    toplamKurus += t;
  }
  return { adet, kurus, toplamAdet, toplamKurus };
}

const GUN_SONU_ETIKETLERI = [
  ["gs-uretim", "Günlük zeytin & çıkan yağ"],
  ["gs-hak", "Hak yağı & emanet depo"],
  ["gs-ambalaj", "Satılan ambalaj / bidon"],
  ["gs-cari", "Bugün veresiye (cari)"],
];

/** YD17.2 (C3): Ambalaj özetinde yalnız sıfır olmayan türler ("16 lt teneke: 2 · 5 lt bidon: 1"). */
export function ambalajKalemOzeti(kalemler, bosMetin = "henüz yok") {
  const parcalar = [];
  for (const k of Array.isArray(kalemler) ? kalemler : []) {
    if (!k) {
      continue;
    }
    const adet = sayi(k.adet);
    if (adet > 0 || k.ek) {
      parcalar.push(k.ad + ": " + adet + (k.ek ? " (" + k.ek + ")" : ""));
    }
  }
  return parcalar.length ? parcalar.join(" · ") : bosMetin;
}

/**
 * Gün sonunun dört üst kartı. stok: stokV6Ozeti() (yoksa null). cariSatirlari: cariV6Hareketleri() (yoksa null).
 * Bugün değilse /gun verisi o güne ait olmadığından "—".
 */
export function gunSonuKartlari(veri, stok, bugunMu, cariSatirlari = null) {
  if (!veri || !bugunMu) {
    return GUN_SONU_ETIKETLERI.map(([id, etiket]) => ({ id, etiket, deger: YOK, alt: "yalnız bugün için gösterilir" }));
  }
  const birim = birimOf(veri);
  const gunBaslangic = veri.ayar && veri.ayar.gun_baslangic;
  const t = bugunToplami(veri);
  const yag = t.yag_kg ? yagMiktar(t.yag_kg, birim) : YOK;
  const hesap = randimanGunlerden([t]);
  const ort = hesap.metin ? hesap.metin + randimanEki(veri) : YOK;
  const yagsiz = yagsizNotu(t.yagsiz);
  let gercekHak = null;
  if (stok && stok.depo && Array.isArray(stok.depo.hareketler)) {
    gercekHak = gercekHakYagiLt(stok.depo.hareketler, veri.gun, veri.gun, gunBaslangic, stok.depo.tanklar);
  } else if (veri.ayar && veri.ayar.bugun_hak_yag_lt !== undefined && veri.ayar.bugun_hak_yag_lt !== null) {
    gercekHak = Math.round(sayi(veri.ayar.bugun_hak_yag_lt) * 100) / 100;
  }
  const emanet = stok && stok.depo ? litreMetni(stok.depo.emanet_toplam_lt) : YOK;
  const stokAmb = bugunTeslimAmbalaji(stok && stok.ambalaj, veri.gun, gunBaslangic);
  const cariAmb = bugunCariAmbalaj(cariSatirlari, veri.gun, gunBaslangic);
  let ambDeger = YOK;
  let ambAlt = "stok verisi yüklenmedi";
  if (stokAmb || cariAmb) {
    let toplamAdet = 0;
    const kalemler = [];
    for (const [kod, ad] of stokTurleri(veri.ayar?.bidonlar)) {
      const a = Math.max(stokAmb ? stokAmb[kod] || 0 : 0, cariAmb ? cariAmb.adet[kod] || 0 : 0);
      toplamAdet += a;
      const ek = kod === "BIDON_YESIL" && cariAmb && (a > 0 || cariAmb.kurus.BIDON_YESIL > 0) ? tlYaz(cariAmb.kurus.BIDON_YESIL) : "";
      kalemler.push({ ad, adet: a, ek });
    }
    const tutarVar = Boolean(cariAmb && cariAmb.toplamKurus > 0);
    ambDeger = tutarVar ? adetYaz(toplamAdet) + " · " + tlYaz(cariAmb.toplamKurus) : adetYaz(toplamAdet);
    const kalemMetin = ambalajKalemOzeti(kalemler, "");
    const tutarMetin = "tutar: " + (cariAmb ? tlYaz(cariAmb.toplamKurus) : YOK);
    ambAlt = kalemMetin ? kalemMetin + " · " + tutarMetin : tutarMetin;
  }
  const veresiye = bugunCariVeresiye(cariSatirlari, veri.gun, gunBaslangic);
  let cariDeger = YOK;
  let cariAlt = "cari verisi yüklenmedi";
  let cariSatir = null;
  if (veresiye) {
    cariDeger = tlYaz(veresiye.veresiyeYazilan);
    cariAlt = veresiye.cozulemeyen > 0 ? veresiye.cozulemeyen + " kayıt okunamadı" : "";
    let farkEtiket = "Veresiye değişmedi";
    let farkDeger = "0 TL";
    let farkSinif = "";
    if (veresiye.net > 0) {
      farkEtiket = "Veresiye arttı";
      farkDeger = "+" + tlYaz(veresiye.net);
      farkSinif = "artis";
    } else if (veresiye.net < 0) {
      farkEtiket = "Veresiye azaldı";
      farkDeger = "−" + tlYaz(-veresiye.net);
      farkSinif = "azalis";
    }
    cariSatir = [
      { etiket: "Bugünkü toplam hesap", deger: tlYaz(veresiye.toplamHesap), sinif: "" },
      { etiket: "Peşin alınan", deger: tlYaz(veresiye.pesinAlinan), sinif: "" },
      { etiket: "Veresiye yazılan", deger: tlYaz(veresiye.veresiyeYazilan), sinif: "" },
      { etiket: "Eski borçtan toplanan", deger: tlYaz(veresiye.eskiBorctanToplanan), sinif: "" },
      { etiket: farkEtiket, deger: farkDeger, sinif: farkSinif },
    ];
  }
  // YD19.5 (2): bugün biten darasız iş varsa işlenen kilonun yanında not. v6'da gün sonu şeridi kantar öğesini çizince
  // eski "Darası alınmamış N araç" kartı (notun tek yeri) CSS ile gizleniyordu; not bu yüzden görünmüyordu.
  const daraNotu = darasizNotuSayi(bugunDarasizSayisi(veri));
  const uretimAlt = ["Ort. randıman: " + ort, t.islenen + " tamamlanan", yagsiz, daraNotu].filter(Boolean).join(" · ");
  const hakDeger = gercekHak !== null ? yagMiktar(gercekHak, birim) + " hak yağı" : YOK;
  const degerler = [
    [kg(t.islenen_kg) + " → " + yag, uretimAlt, null],
    [hakDeger, "Depodaki üretici emaneti: " + emanet, null],
    [ambDeger, ambAlt, null],
    [cariDeger, cariAlt, cariSatir],
  ];
  return GUN_SONU_ETIKETLERI.map(([id, etiket], i) => {
    const kart = { id, etiket, deger: degerler[i][0], alt: degerler[i][1] };
    if (degerler[i][2]) {
      kart.satirlar = degerler[i][2];
    }
    return kart;
  });
}

function kantarOgesi(veri) {
  const acik = Boolean(veri.ayar && (veri.ayar.kantar_acik || (veri.ayar.kabul && veri.ayar.kabul.acik)));
  const siraAcik = acik ? acikTartimlar(satirlar(veri)) : [];
  const kabulAcik = acik ? daraBekleyenKabuller(veri.kabuller) : [];
  const toplam = siraAcik.length + kabulAcik.length;
  if (!toplam) {
    return { id: "kantar", uyari: false, baslik: "Açık kantar tartımı", metin: acik ? "Darası alınmamış araç yok" : "Kantar kapalı", baglanti: null };
  }
  let metin;
  if (siraAcik.length > 0) {
    const ilk = siraAcik[0];
    metin = "Darası alınmamış " + toplam + " araç var (Sıra #" + (ilk.sira_no || "–") + " · Kod " + ilk.kod + " · Brüt " + kg(ilk.brut_kg) + ")";
  } else {
    const ilkK = kabulAcik[0];
    metin = "Darası alınmamış " + toplam + " araç var (Kabul #" + ilkK.id + " · Brüt " + kg(ilkK.brut_kg) + ")";
  }
  metin += toplam > 1 ? " · +" + (toplam - 1) + " araç" : "";
  return { id: "kantar", uyari: true, baslik: "Açık kantar tartımı", metin, baglanti: { href: "#kantar", ad: "Kantar ekranına git →" } };
}

/** Gün sonu kontrol şeridi: açık kantar tartımı, hattaki sıkım, teslim bekleyen. Yalnız /gun verisinden. */
export function kontrolSeridi(veri) {
  if (!veri) {
    return [];
  }
  const hatta = satirlar(veri).filter((s) => s.durum === "isleniyor");
  const sikim = hatta.length
    ? { id: "sikim", uyari: true, baslik: "Aktif sıkım hattı", metin: "Hatta " + hatta.length + " işlem sürüyor (Sıra #" + hatta[0].sira_no + ")", baglanti: { href: "#sira", ad: "Canlı sıraya git →" } }
    : { id: "sikim", uyari: false, baslik: "Aktif sıkım hattı", metin: "Makinede bekleyen açık sıkım yok", baglanti: null };
  const bekleyen = satirlar(veri).filter(teslimBekliyor);
  const teslim = bekleyen.length
    ? { id: "teslim", uyari: true, baslik: "Teslim & tahsilat", metin: "Yağı ya da ödemesi bekleyen " + bekleyen.length + " müşteri var", baglanti: { href: "#teslim", ad: "Teslim ekranına git →" } }
    : { id: "teslim", uyari: false, baslik: "Teslim & tahsilat", metin: "Yağı veya ödemesi bekleyen müşteri yok", baglanti: null };
  const adet = satirlar(veri).filter(s => s.durum === "sirada").length;
  const sira = {
    id: "sira",
    uyari: adet > 0,
    baslik: "Canlı sıra",
    metin: "Sırada bekleyen: " + adet + " kişi",
    baglanti: adet ? { href: "#sira", ad: "Canlı sıraya git →" } : null,
  };
  return [kantarOgesi(veri), sikim, teslim, sira];
}


/** Dört özet kart: toplam fiziksel yağ, fabrika malı (hak + alınan), üretici emaneti, boş kapasite. */
export function depoKartlari(depo) {
  if (!depo || !Array.isArray(depo.tanklar)) {
    return [];
  }
  let dolu = 0;
  let kapasite = 0;
  let fabrika = 0;
  const bosParca = [];
  for (const t of depo.tanklar) {
    if (!t || Number(t.aktif) === 0) {
      continue;
    }
    const d = tankDurumu(t);
    dolu += d.doluLt;
    kapasite += d.kapasiteLt;
    if (t.tur === "HAK" || t.tur === "ALIM") {
      fabrika += d.doluLt;
    }
    bosParca.push(t.ad + ": " + litreMetni(Math.max(0, d.kapasiteLt - d.doluLt)) + " boş");
  }
  const yuzde = kapasite > 0 ? Math.round((dolu / kapasite) * 100) : 0;
  return [
    { id: "depo-toplam", etiket: "Depodaki toplam fiziksel yağ", deger: litreMetni(dolu), alt: "Toplam kapasite: " + litreMetni(kapasite) + " · %" + yuzde + " dolu" },
    { id: "depo-fabrika", etiket: "Fabrika malı (hak yağı & alınan)", deger: litreMetni(fabrika), alt: "Hak yağı ve alınan yağ tankları" },
    { id: "depo-emanet", etiket: "Üretici emanet yağı", deger: litreMetni(depo.emanet_toplam_lt), alt: "Üreticilere ait bekleyen emanet" },
    { id: "depo-bos", etiket: "Boş tank kapasitesi", deger: litreMetni(Math.max(0, kapasite - dolu)), alt: bosParca.length ? bosParca.join(" + ") : "aktif tank yok" },
  ];
}


/** Tür başına durum rozeti: eşiği olan türde mevcut ≤ 0 → tükendi, eşik altı → eşik altında, değilse yeterli. */
export function ambalajDurumu(k) {
  if (!k || k.esik === null || k.esik === undefined) {
    return null;
  }
  if (sayi(k.mevcut) <= 0) {
    return { kod: "tukendi", ad: "Stok tükendi" };
  }
  return sayi(k.mevcut) < sayi(k.esik) ? { kod: "esik", ad: "Azaldı (uyarı)" } : { kod: "yeterli", ad: "Stok yeterli" };
}

const fiyatParcasi = (ad, kurus) => ad + " fiyatı: " + (kurus === null || kurus === undefined ? YOK : tlYaz(kurus));

/** Dört özet kart ve tür rozetleri. ayar: /gun ayarı (satış fiyatları Ayarlar'dan). Maliyet değeri verisi yok → "—". */
function ambalajSatirlari(ambalaj) {
  const stok = ambalaj.stok || {};
  let toplam = 0;
  const kalemler = [];
  const rozetler = [];
  for (const [kod, ad] of stokTurleri(ambalaj.bidonlar)) {
    const k = stok[kod] || { mevcut: 0, esik: null };
    const mevcut = sayi(k.mevcut);
    toplam += mevcut;
    kalemler.push({ ad, adet: mevcut });
    // YD50: hiç alınıp satılmamış fabrika türü "tükendi" sayılmaz (yalnız müşterinin getirdiği kap gibi).
    const bos = k.giris === 0 && k.cikis === 0;
    const durum = bos && kod !== "DIGER" ? { kod: "bos", ad: "Alım girilmedi" } : ambalajDurumu(k);
    if (durum || k.uyari) {
      const uyari = !bos && (k.uyari ?? durum.kod !== "yeterli");
      rozetler.push({ tur: kod, ad, durum: durum || { kod: "esik", ad: "Azaldı (uyarı)" }, uyari });
    }
  }
  return { toplam, kalemler, rozetler, kritik: rozetler.filter((r) => r.uyari) };
}

export function kritikSayisi(ambalaj) {
  return ambalajSatirlari(ambalaj).kritik.length;
}

export function ambalajKartlari(ambalaj, ayar, gun) {
  if (!ambalaj) {
    return { kartlar: [], rozetler: [] };
  }
  const { toplam, kalemler, rozetler, kritik } = ambalajSatirlari(ambalaj);
  const a = ayar || {};
  const teslim = bugunTeslimAmbalaji(ambalaj, gun, a.gun_baslangic);
  const fiyatAlt = a.bidonlar ? a.bidonlar.filter(t=>t.satilir).map(t=>fiyatParcasi(t.ad+" "+t.litre+" lt",t.fiyat_kurus)) : [fiyatParcasi("16 lt", a.teneke16_kurus), fiyatParcasi("5 lt", a.bidon5_kurus)];
  if (!a.bidonlar && a.bidon_yesil_kurus !== undefined && a.bidon_yesil_kurus !== null) {
    fiyatAlt.push(fiyatParcasi("Yeşil", a.bidon_yesil_kurus));
  }
  const kartlar = [
    { id: "amb-toplam", etiket: "Toplam ambalaj stoğu", deger: adetYaz(toplam), alt: ambalajKalemOzeti(kalemler, "stok yok") },
    { id: "amb-kritik", etiket: "Kritik stok uyarısı", deger: kritik.length + " çeşit kritik", alt: kritik.length ? kritik.map((r) => r.ad + ": " + r.durum.ad.toLocaleLowerCase("tr-TR")).join(" · ") : "azalan tür yok" },
    { id: "amb-bugun", etiket: "Bugün teslim çıkışı", deger: teslim ? adetYaz(teslim.toplam) : YOK, alt: fiyatAlt.join(" · ") },
  ];
  return { kartlar, rozetler };
}


/**
 * Pirina oranı (kg pirina / kg zeytin), yüzde. İki taraf da kilogram: ton × 1000 / kg. Zeytin ya da pirina yoksa null.
 * bant: %45'in altı "dusuk", %45–50 "aralik", %50'nin üstü "yuksek".
 */
export function pirinaOrani(pirinaTon, zeytinKg) {
  const pirinaKg = sayi(pirinaTon) * 1000;
  const zeytin = sayi(zeytinKg);
  if (zeytin <= 0 || pirinaKg <= 0) {
    return null;
  }
  const yuzde = Math.round((pirinaKg / zeytin) * 1000) / 10;
  const bant = yuzde < 45 ? "dusuk" : yuzde > 50 ? "yuksek" : "aralik";
  // YD38: zeytinden çok pirina çıkmaz; oran yazmak yerine yanlış yazıldığını söyle.
  const metin = yuzde > 100 ? "zeytinden çok pirina yazılmış, kontrol et" : "%" + yuzde.toLocaleString("tr-TR", { maximumFractionDigits: 1 });
  return { yuzde, metin, bant };
}

/** Dört özet kart ve bugünkü pirina oranı. Sevkiyat ve satış verisi yok → "—". */
export function pirinaKartlari(pirina, veri) {
  if (!pirina) {
    return { kartlar: [], oran: null };
  }
  const ayniGun = Boolean(veri) && veri.gun === pirina.bugun;
  const zeytinKg = ayniGun ? bugunToplami(veri).islenen_kg : 0;
  const oran = pirinaOrani(pirina.bugun_ton, zeytinKg);
  const gunSayisi = Array.isArray(pirina.gunler) ? pirina.gunler.length : 0;
  const bugunAlt = oran ? "Bugün işlenen " + kg(zeytinKg) + " zeytine pirina oranı: " + oran.metin : "pirina oranı: " + YOK;
  const kartlar = [
    { id: "pir-bugun", etiket: "Bugün çıkan pirina", deger: tonMetni(pirina.bugun_ton), alt: bugunAlt },
    { id: "pir-toplam", etiket: "Kayıtlı toplam üretim", deger: tonMetni(pirina.toplam_ton), alt: gunSayisi + " günün toplamı" },
  ];
  return { kartlar, oran };
}


/** Rapor sekmeleri: yalnız ekranda bölümleri gösterir/gizler; CSV, A4 ve gün sonu çıktısı veriden üretilir. */
export const RAPOR_SEKMELERI = [
  { deger: "genel", ad: "Genel özet & bilanço" },
  { deger: "gider", ad: "Gider & masraf analizi" },
  { deger: "randiman", ad: "Randıman & günlük dağılım" },
  { deger: "stok", ad: "Stok, bidon & pirina" },
];

/** raporPanel.js bölüm başlıklarının başı → bölüm anahtarı ve göründüğü sekmeler (genel her bölümü gösterir). */
const RAPOR_BOLUMLERI = [
  { onEk: "Para ve cari", anahtar: "para", sekmeler: ["genel", "gider"] },
  { onEk: "Personel", anahtar: "personel", sekmeler: ["genel", "gider"] },
  { onEk: "Stok ve pirina", anahtar: "stok", sekmeler: ["genel", "stok"] },
  { onEk: "Günlük dağılım", anahtar: "gunluk", sekmeler: ["genel", "randiman"] },
  { onEk: "Geldiği yere göre", anahtar: "yer", sekmeler: ["genel", "randiman"] },
];

/**
 * Rapor bölümünün anahtarı ve sekmeleri. Bölüm raporPanel.js'in başlığından tanınır; tanınmayan bölüm her sekmede
 * görünür (hiçbir veri gizlenmez).
 */
export function raporBolumu(baslik, isletmeMi) {
  if (isletmeMi) {
    return { anahtar: "isletme", sekmeler: ["genel", "randiman"] };
  }
  const b = String(baslik || "");
  const bulunan = RAPOR_BOLUMLERI.find((x) => b.startsWith(x.onEk));
  if (bulunan) {
    return { anahtar: bulunan.anahtar, sekmeler: bulunan.sekmeler.slice() };
  }
  return { anahtar: "diger", sekmeler: RAPOR_SEKMELERI.map((x) => x.deger) };
}

/** Geçerli sekme değeri (bilinmeyen → genel). */
export function raporSekmesi(deger) {
  return RAPOR_SEKMELERI.some((s) => s.deger === deger) ? deger : "genel";
}
