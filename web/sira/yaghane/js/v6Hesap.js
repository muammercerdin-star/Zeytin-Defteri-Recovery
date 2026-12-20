// YD5 — yeni panel düzeni (v6): saf hesaplar. DOM'a dokunmaz; tarayıcıda v6Kabuk/v6Gosterge/v6Gunluk/tvV6,
// Node'da tests/sira_web/v6.mjs kullanır. Yeni iş kuralı ya da para hesabı yoktur: değerler mevcut yardımcılardan
// (ozet.js, ortak.js, kantar.js, kasaHesap.js) gelir; burada yalnız ekrana yazılacak biçime getirilir.
// Veri yoksa değer "—" olur (uç uydurulmaz).
import { teslimBekliyor } from "./panel-menu.js";
import { beklenenUcret, besBasamak, bugunBitenler, bugunToplami, dikkatUyarilari, ilerlemeYuzdesi, kisaGunTarih, randimanEki, satirBeklenenUcret, siraCariHaritasi } from "./ozet.js";
import { kg, randimanGunlerden, randimanHesapla, sikimUcreti, tlYazi, yagMiktar, yagsizNotu } from "./ortak.js";
import { netKiloHesapla, sayiOku } from "./kantar.js";
import { gunToplami } from "./kasaHesap.js";
import { cariDonemOzeti, gunKaydir, yaghaneGunu } from "./raporHesap.js";
import { gercekHakYagiLt } from "./stokHesap.js";
import { tlYaz } from "./cari.js";

/** Veri olmayan alanın yazısı. */
export const YOK = "—";

/** Yönetim sayfaları: üst barda yalnız Saha modu görünür (CSS bu listeyle aynı; test ikisini karşılaştırır). */
export const YONETIM_SAYFALARI = ["ayarlar", "anahtar", "kullanicilar", "kullanim"];

/** Bitenler süzgeç çipleri: değer → { ad, durum sınıfı }. "" = hepsi. Yalnız /gun'daki durumla süzülür. */
export const BITENLER_SUZGECLERI = [
  { deger: "", ad: "Tümü" },
  { deger: "teslim", ad: "Teslim edildi" },
  { deger: "bitti", ad: "Teslim bekleyen" },
  { deger: "iptal", ad: "İptal" },
];

/** Teslim sayfasının çipleri: mevcut sayfalara giden bağlantılar (yeni süzgeç yok). */
export const TESLIM_CIPLERI = [
  { href: "#teslim", ad: "Teslim bekleyen", sayfa: "teslim" },
  { href: "#bitenler", ad: "Teslim edilenler", sayfa: "bitenler" },
  { href: "#cari", ad: "Veresiye defteri", sayfa: "cari", kosul: "kasa_acik" },
];

function sayi(n) {
  const x = Number(n);
  return Number.isFinite(x) ? x : 0;
}

function bosMu(deger) {
  return deger === null || deger === undefined || deger === "";
}

function satirlar(veri) {
  if (!veri || !Array.isArray(veri.sira)) {
    return [];
  }
  return veri.sira;
}

function birimOf(veri) {
  return veri && veri.ayar && veri.ayar.yag_birimi === "kg" ? "kg" : "litre";
}

/** Satırın kimliği (ad yok; ad yalnız ekranda çözülür): "Sıra 4 · Kod 2963". */
function siraKimligi(s) {
  return "Sıra " + s.sira_no + " · Kod " + s.kod;
}

// ---------------------------------------------------------------- Gösterge: üç üst kart

function siraKarti(veri) {
  const o = veri.ozet || {};
  const ayar = veri.ayar || {};
  let bitis = YOK;
  if (ayar.duraklama) {
    bitis = "duraklatıldı";
  } else if (o.biter) {
    bitis = String(o.biter);
  }
  const islenenler = satirlar(veri).filter((s) => s.durum === "isleniyor");
  islenenler.sort((a, b) => sayi(a.baslama) - sayi(b.baslama));
  let hat = "Hatta: işlenen yok";
  let hatEk = "";
  if (islenenler.length) {
    const s = islenenler[0];
    hat = "Hatta: " + siraKimligi(s);
    hatEk = s.tahmini ? "~" + s.tahmini : "";
  }
  return {
    id: "sira",
    etiket: "Sıra & hat durumu",
    deger: sayi(o.bekleyen) + " kişi bekliyor",
    alt: kg(o.bekleyen_kg) + " zeytin · tahmini bitiş: " + bitis,
    rozet: "",
    satir: hat,
    satirEk: hatEk,
    baglanti: { href: "#sira", ad: "Canlı sıraya git →" },
  };
}

function sezonRandimanMetni(veri) {
  const ozet = (veri && veri.ozet) || {};
  const kabul = veri && veri.ayar && veri.ayar.kabul ? veri.ayar.kabul : null;
  const ham =
    ozet.sezon_randiman !== undefined && ozet.sezon_randiman !== null
      ? ozet.sezon_randiman
      : kabul && kabul.sezon_randiman !== undefined && kabul.sezon_randiman !== null
        ? kabul.sezon_randiman
        : null;
  const deger = Number(ham);
  const yagsiz = yagsizNotu(ozet.sezon_yagsiz);
  if (ham === null || !Number.isFinite(deger) || !(deger > 0)) {
    return yagsiz ? "Sezon ortalaması: " + YOK + " (" + yagsiz + ")" : "Sezon ortalaması: " + YOK;
  }
  const metin = deger.toLocaleString("tr-TR", { maximumFractionDigits: 2 });
  return "Sezon ortalaması: " + metin + randimanEki(veri) + (yagsiz ? " (" + yagsiz + ")" : "");
}

/** YD17.4 (P5): Bugün gerçekten depoya giren hak yağı (lt), geri almalar düşülmüş. Teorik sira.hak_yag kullanılmaz. */
export function bugunAlinanHakYagi(veri, stok = null) {
  const gun = veri && veri.gun ? veri.gun : null;
  const gunBaslangic = veri && veri.ayar && veri.ayar.gun_baslangic ? veri.ayar.gun_baslangic : "05:00";
  if (stok && stok.depo && Array.isArray(stok.depo.hareketler)) {
    return gercekHakYagiLt(stok.depo.hareketler, gun, gun, gunBaslangic, stok.depo.tanklar);
  }
  const ayar = veri && veri.ayar ? veri.ayar : null;
  if (ayar && ayar.bugun_hak_yag_lt !== undefined && ayar.bugun_hak_yag_lt !== null) {
    return Math.round(sayi(ayar.bugun_hak_yag_lt) * 100) / 100;
  }
  return null;
}

function uretimKarti(veri, stok = null) {
  const birim = birimOf(veri);
  const t = bugunToplami(veri);
  const yag = t.yag_kg ? yagMiktar(t.yag_kg, birim) : YOK;
  const hesap = randimanGunlerden([t]);
  const ort = hesap.metin ? hesap.metin + randimanEki(veri) : YOK;
  const yagsiz = yagsizNotu(t.yagsiz);
  const satirAlt = yagsiz ? t.islenen + " müşteri · " + yagsiz : t.islenen + " müşteri";
  const hakLt = bugunAlinanHakYagi(veri, stok);
  const alt = hakLt !== null && hakLt > 0 ? "Bugün alınan hak yağı: " + yagMiktar(hakLt, birim) : "";
  return {
    id: "uretim",
    etiket: "Üretim & randıman",
    deger: kg(t.islenen_kg) + " zeytin → " + yag + " yağ",
    alt,
    rozet: "",
    satir: "Ortalama randıman: " + ort,
    satirAlt,
    satirEk: sezonRandimanMetni(veri),
    baglanti: null,
  };
}

function kasaKarti(veri, kasaSatirlari, gunSonuAcik, gunDevri = null, cariHareketler = null) {
  const ayar = veri.ayar || {};
  const defter = Boolean(ayar.kasa_acik && ayar.kasa_gunu);
  let deger = YOK;
  let alt = defter ? "kasa okunamadı" : "kasa defteri kapalı";
  let satir = "Alınan: " + YOK;
  let satirAlt = "";
  let satirEk = "";
  if (Array.isArray(kasaSatirlari)) {
    const t = gunToplami(kasaSatirlari);
    const nakitNet = t.nakitGiris - t.nakitCikis;
    const cekmece = gunDevri && !gunDevri.cozulemedi ? gunDevri.devir + nakitNet : nakitNet;
    deger = "Çekmecedeki nakit: " + tlYaz(cekmece);
    const kartParca = "Kart: " + tlYaz(t.giris.kart) + (t.cikis.kart > 0 ? " (çıkış " + tlYaz(t.cikis.kart) + ")" : "");
    const havaleParca = t.giris.havale > 0 || t.cikis.havale > 0 ? " · Havale: " + tlYaz(t.giris.havale) : "";
    alt = kartParca + havaleParca;
    const gunOz = gunKazancHesapla({
      gun: veri.gun,
      veri,
      kasaSatirlari,
      cariHareketler,
      bugunMu: true,
    });
    satir = "Alınan: " + tlYaz(gunOz.alinanKurus);
    satirAlt = "Masraf: " + tlYaz(gunOz.masrafKurus);
    satirEk = "Net (alınan − masraf): " + tlYaz(gunOz.netKurus);
  }
  return {
    id: "kasa",
    etiket: "Bugünkü para",
    deger,
    alt,
    rozet: gunSonuAcik ? "Gün sonu açık" : "",
    satir,
    satirAlt,
    satirEk,
    baglanti: defter ? { href: "#kasa", ad: "Kasa →" } : null,
  };
}

/**
 * Göstergenin üç üst kartı (sırasıyla sira, uretim, kasa). kasaSatirlari: kasa defterinin bugünkü çözülmüş satırları
 * (önbellekten; yoksa null → "—"). gunSonuAcik: kasaDefteri.gunSonuAcikMi(). gunDevri: kasaDefteri.kasaBugunDevri().
 */
export function v6UstKartlar(veri, kasaSatirlari, gunSonuAcik, gunDevri = null, cariHareketler = null, stok = null) {
  if (!veri || !veri.ozet) {
    return [];
  }
  return [siraKarti(veri), uretimKarti(veri, stok), kasaKarti(veri, kasaSatirlari, gunSonuAcik, gunDevri, cariHareketler)];
}

/**
 * YD17.4 (P3): Patron telefonu (≤ 600 px) Gösterge en üstündeki tek özet kart.
 * 7 kalem: bugünkü zeytin (kg), yağ (lt/kg), randıman (P1), çekmecedeki nakit, kart, veresiye yazılan (P2), masraf.
 * Her birinin yanında dünle fark (↑ / ↓ / dünle aynı).
 */
function farkBicim(bugunVal, dunVal, bicimle, esik = 0) {
  if (bugunVal === null || bugunVal === undefined || dunVal === null || dunVal === undefined) {
    return { metin: "", yon: "" };
  }
  const fark = bugunVal - dunVal;
  if (Math.abs(fark) <= esik) {
    return { metin: "dünle aynı", yon: "ayni" };
  }
  if (fark > 0) {
    return { metin: "↑ " + bicimle(fark), yon: "artis" };
  }
  return { metin: "↓ " + bicimle(-fark), yon: "azalis" };
}

function kasaMasrafKurus(satirlar) {
  if (!Array.isArray(satirlar)) {
    return null;
  }
  let top = 0;
  for (const s of satirlar) {
    if (!s || Number(s.iptal) === 1 || s.cozulemedi) {
      continue;
    }
    if (s.yon === "C" && s.kaynak !== "CARI" && Number.isSafeInteger(s.tutar_kurus) && s.tutar_kurus > 0) {
      top += s.tutar_kurus;
    }
  }
  return top;
}

/**
 * YD17.4 (P4): Tek bir günün kasa defterinden net alınan (nakit+kart+havale, CARI düzeltme düşülmüş) ve masrafı.
 * YALNIZ kasa satırlarından okur: cari TAHSILAT satırları ile çifte sayım asla yapılmaz.
 */
function kasaKazancKurus(satirlar) {
  if (!Array.isArray(satirlar)) {
    return { alinanKurus: null, masrafKurus: null, netKurus: null };
  }
  let giris = 0;
  let cariDuzeltme = 0;
  let masraf = 0;
  for (const s of satirlar) {
    if (!s || Number(s.iptal) === 1 || s.cozulemedi) {
      continue;
    }
    const t = s.tutar_kurus;
    if (!Number.isSafeInteger(t) || t < 0) {
      continue;
    }
    if (s.yon === "G") {
      giris += t;
    } else if (s.yon === "C") {
      if (s.kaynak === "CARI") {
        cariDuzeltme += t;
      } else {
        masraf += t;
      }
    }
  }
  const alinan = giris - cariDuzeltme;
  return {
    alinanKurus: alinan,
    masrafKurus: masraf,
    netKurus: alinan - masraf,
  };
}

/**
 * YD17.4 (P4): Bir günde işlenen sıkım ücreti (kuruş).
 * Her sira_id en çok bir kez sayılır: caride net SIKIM kaydı varsa o (indirim/yağla ödeme dahil),
 * yoksa bugünün canlı biten satırından kg × (satır fiyatı ?? ayar fiyatı). Çifte sayım olmaz.
 */
function gunSikimUcretiKurus({ gun, veri, rapor, cariHareketler, bugunMu }) {
  const ayar = (veri && veri.ayar) || {};
  const gunBaslangic = ayar.gun_baslangic || "05:00";
  const ayarFiyat = !bosMu(ayar.ucret_kg) && sayi(ayar.ucret_kg) > 0 ? sayi(ayar.ucret_kg) : null;
  const cariVar = Array.isArray(cariHareketler);
  const siraSikim = new Map();
  let bagimsizSikim = 0;
  if (cariVar && gun) {
    const tersler = new Set();
    for (const h of cariHareketler) {
      if (h && Number(h.silindi) !== 1 && h.ters_id) {
        tersler.add(Number(h.ters_id));
      }
    }
    for (const h of cariHareketler) {
      if (!h || Number(h.silindi) === 1 || h.cozulemedi) {
        continue;
      }
      if (h.id !== undefined && tersler.has(Number(h.id))) {
        continue;
      }
      const hGun = h.gun || (h.zaman !== undefined && h.zaman !== null ? yaghaneGunu(h.zaman, gunBaslangic) : null);
      if (hGun !== gun) {
        continue;
      }
      const tutar = h.tutar_kurus;
      if (!Number.isSafeInteger(tutar) || tutar < 0) {
        continue;
      }
      const kiloDuz = h.tur === "DUZELTME" && Boolean(h.kilo_duzeltme);
      const sikimMi = h.tur === "SIKIM" && h.yon === "B";
      if (!sikimMi && !kiloDuz) {
        continue;
      }
      const ek = kiloDuz ? (h.yon === "B" ? tutar : -tutar) : tutar;
      if (h.sira_id !== null && h.sira_id !== undefined && h.sira_id !== "") {
        const sid = Number(h.sira_id);
        siraSikim.set(sid, (siraSikim.get(sid) || 0) + ek);
      } else {
        bagimsizSikim += ek;
      }
    }
  }
  if (bugunMu && veri) {
    const bitenler = bugunBitenler(veri);
    let toplam = Math.max(0, bagimsizSikim);
    const sayilanSira = new Set();
    let herhangiFiyat = siraSikim.size > 0 || bagimsizSikim > 0 || ayarFiyat !== null;
    for (const s of bitenler) {
      const sid = Number(s.id);
      if (siraSikim.has(sid)) {
        toplam += Math.max(0, siraSikim.get(sid));
        sayilanSira.add(sid);
        continue;
      }
      const fiyat = !bosMu(s.ucret_kg) && sayi(s.ucret_kg) > 0 ? sayi(s.ucret_kg) : ayarFiyat;
      if (fiyat !== null) {
        toplam += Math.round(sayi(s.kg) * fiyat * 100);
        herhangiFiyat = true;
      }
    }
    for (const [sid, val] of siraSikim.entries()) {
      if (!sayilanSira.has(sid) && val > 0) {
        toplam += val;
      }
    }
    return herhangiFiyat ? toplam : null;
  }
  if (cariVar) {
    let toplam = Math.max(0, bagimsizSikim);
    for (const val of siraSikim.values()) {
      if (val > 0) {
        toplam += val;
      }
    }
    if (toplam > 0) {
      return toplam;
    }
  }
  const raporGun =
    rapor && Array.isArray(rapor.gunler) && gun
      ? rapor.gunler.find((g) => g && g.gun === gun) || null
      : null;
  if (raporGun && ayarFiyat !== null) {
    return Math.round(sayi(raporGun.islenen_kg) * ayarFiyat * 100);
  }
  return cariVar ? 0 : null;
}

function gunKazancHesapla({ gun, veri, rapor = null, kasaSatirlari = null, cariHareketler = null, bugunMu = false }) {
  const gunBaslangic = veri && veri.ayar && veri.ayar.gun_baslangic ? veri.ayar.gun_baslangic : "05:00";
  const sikimUcretiKurus = gunSikimUcretiKurus({ gun, veri, rapor, cariHareketler, bugunMu });
  const kasa = kasaKazancKurus(kasaSatirlari);
  const veresiyeKurus =
    Array.isArray(cariHareketler) && gun
      ? cariDonemOzeti(cariHareketler, gun, gun, gunBaslangic).veresiyeYazilan
      : null;
  return {
    gun,
    sikimUcretiKurus,
    alinanKurus: kasa.alinanKurus,
    veresiyeKurus,
    masrafKurus: kasa.masrafKurus,
    netKurus: kasa.netKurus,
  };
}

function paraYazi(kurus) {
  return kurus === null || kurus === undefined ? YOK : tlYaz(kurus);
}

/**
 * YD17.4 (P4): Gösterge tek satır özet:
 * "Sıkım ücreti (bugün işlenen) · Alınan (nakit + kart + havale) · Veresiyede kalan · Masraf · Net (alınan − masraf)"
 * yanında dün ve geçen haftanın aynı günü. Aynı para iki kez sayılmaz.
 */
export function bugunKazancOzeti({
  veri,
  rapor = null,
  bugunKasa = null,
  dunKasa = null,
  haftaKasa = null,
  cariHareketler = null,
} = {}) {
  if (!veri || !veri.gun) {
    return null;
  }
  const gun = veri.gun;
  const dunGun = gunKaydir(gun, -1);
  const haftaGun = gunKaydir(gun, -7);
  const bugun = gunKazancHesapla({ gun, veri, rapor, kasaSatirlari: bugunKasa, cariHareketler, bugunMu: true });
  const dun = gunKazancHesapla({ gun: dunGun, veri, rapor, kasaSatirlari: dunKasa, cariHareketler, bugunMu: false });
  const gecenHafta = gunKazancHesapla({
    gun: haftaGun,
    veri,
    rapor,
    kasaSatirlari: haftaKasa,
    cariHareketler,
    bugunMu: false,
  });
  const kalemler = [
    {
      id: "sikim",
      etiket: "Sıkım ücreti (bugün işlenen)",
      deger: paraYazi(bugun.sikimUcretiKurus),
      dun: paraYazi(dun.sikimUcretiKurus),
      gecenHafta: paraYazi(gecenHafta.sikimUcretiKurus),
    },
    {
      id: "alinan",
      etiket: "Alınan (nakit + kart + havale)",
      deger: paraYazi(bugun.alinanKurus),
      dun: paraYazi(dun.alinanKurus),
      gecenHafta: paraYazi(gecenHafta.alinanKurus),
    },
    {
      id: "veresiye",
      etiket: "Veresiyede kalan",
      deger: paraYazi(bugun.veresiyeKurus),
      dun: paraYazi(dun.veresiyeKurus),
      gecenHafta: paraYazi(gecenHafta.veresiyeKurus),
    },
    {
      id: "masraf",
      etiket: "Masraf",
      deger: paraYazi(bugun.masrafKurus),
      dun: paraYazi(dun.masrafKurus),
      gecenHafta: paraYazi(gecenHafta.masrafKurus),
    },
    {
      id: "net",
      etiket: "Net (alınan − masraf)",
      deger: paraYazi(bugun.netKurus),
      dun: paraYazi(dun.netKurus),
      gecenHafta: paraYazi(gecenHafta.netKurus),
    },
  ];
  return { bugun, dun, gecenHafta, kalemler };
}

export function patronTelefonOzeti({
  veri,
  rapor = null,
  kasaSatirlari = null,
  gunDevri = null,
  dunKasaSatirlari = null,
  dunKapanis = null,
  cariHareketler = null,
} = {}) {
  if (!veri || !veri.ozet) {
    return [];
  }
  const birim = birimOf(veri);
  const bugun = veri.gun || null;
  const dun = bugun ? gunKaydir(bugun, -1) : null;
  const gunBaslangic = veri.ayar && veri.ayar.gun_baslangic ? veri.ayar.gun_baslangic : "05:00";

  const t = bugunToplami(veri);
  const bugunRand = randimanGunlerden([t]);
  const dunGun =
    rapor && Array.isArray(rapor.gunler) && dun
      ? rapor.gunler.find((g) => g && g.gun === dun) || null
      : null;
  const dunRand = dunGun ? randimanGunlerden([dunGun]) : null;

  const zeytinFark = farkBicim(t.islenen_kg, dunGun ? sayi(dunGun.islenen_kg) : null, (v) => kg(v), 0.05);
  const yagFark = farkBicim(
    t.yag_kg,
    dunGun ? sayi(dunGun.yag_kg) : null,
    (v) => yagMiktar(Math.round(v * 100) / 100, birim),
    0.05
  );
  const randFark = farkBicim(
    bugunRand.deger,
    dunRand ? dunRand.deger : null,
    (v) => Number(v).toLocaleString("tr-TR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
    0.04
  );

  let nakitDeger = YOK;
  let nakitKurus = null;
  let kartDeger = YOK;
  let kartKurus = null;
  let masrafDeger = YOK;
  let masrafKurus = null;
  if (Array.isArray(kasaSatirlari)) {
    const kt = gunToplami(kasaSatirlari);
    const nakitNet = kt.nakitGiris - kt.nakitCikis;
    nakitKurus = gunDevri && !gunDevri.cozulemedi ? gunDevri.devir + nakitNet : nakitNet;
    nakitDeger = tlYaz(nakitKurus);
    kartKurus = kt.giris.kart;
    kartDeger = tlYaz(kartKurus);
    masrafKurus = kasaMasrafKurus(kasaSatirlari);
    masrafDeger = tlYaz(masrafKurus);
  }

  let dunNakitKurus = null;
  if (dunKapanis && dun && dunKapanis.gun === dun && !dunKapanis.cozulemedi && Number.isSafeInteger(dunKapanis.sayilan_kurus)) {
    dunNakitKurus = dunKapanis.sayilan_kurus;
  } else if (Array.isArray(dunKasaSatirlari)) {
    const dt = gunToplami(dunKasaSatirlari);
    dunNakitKurus = dt.nakitGiris - dt.nakitCikis;
  }
  const dunKartKurus = Array.isArray(dunKasaSatirlari) ? gunToplami(dunKasaSatirlari).giris.kart : null;
  const dunMasrafKurus = kasaMasrafKurus(dunKasaSatirlari);

  let veresiyeDeger = YOK;
  let veresiyeKurus = null;
  let dunVeresiyeKurus = null;
  if (Array.isArray(cariHareketler) && bugun) {
    veresiyeKurus = cariDonemOzeti(cariHareketler, bugun, bugun, gunBaslangic).veresiyeYazilan;
    veresiyeDeger = tlYaz(veresiyeKurus);
    if (dun) {
      dunVeresiyeKurus = cariDonemOzeti(cariHareketler, dun, dun, gunBaslangic).veresiyeYazilan;
    }
  }

  const nakitFark = farkBicim(nakitKurus, dunNakitKurus, (v) => tlYaz(v), 0);
  const kartFark = farkBicim(kartKurus, dunKartKurus, (v) => tlYaz(v), 0);
  const veresiyeFark = farkBicim(veresiyeKurus, dunVeresiyeKurus, (v) => tlYaz(v), 0);
  const masrafFark = farkBicim(masrafKurus, dunMasrafKurus, (v) => tlYaz(v), 0);

  return [
    { id: "zeytin", etiket: "Bugünkü zeytin", deger: kg(t.islenen_kg), fark: zeytinFark.metin, yon: zeytinFark.yon, alt: "" },
    {
      id: "yag",
      etiket: "Çıkan yağ",
      deger: t.yag_kg ? yagMiktar(t.yag_kg, birim) : YOK,
      fark: yagFark.metin,
      yon: yagFark.yon,
      alt: "",
    },
    {
      id: "randiman",
      etiket: "Randıman",
      deger: bugunRand.metin ? bugunRand.metin + randimanEki(veri) : YOK,
      fark: randFark.metin,
      yon: randFark.yon,
      alt: yagsizNotu(t.yagsiz),
    },
    { id: "nakit", etiket: "Çekmecedeki nakit", deger: nakitDeger, fark: nakitFark.metin, yon: nakitFark.yon, alt: "" },
    { id: "kart", etiket: "Kart", deger: kartDeger, fark: kartFark.metin, yon: kartFark.yon, alt: "" },
    { id: "veresiye", etiket: "Veresiye yazılan", deger: veresiyeDeger, fark: veresiyeFark.metin, yon: veresiyeFark.yon, alt: "" },
    { id: "masraf", etiket: "Masraf", deger: masrafDeger, fark: masrafFark.metin, yon: masrafFark.yon, alt: "" },
  ];
}

/** Kasa kartının alt satırı: nakit / kart / havale girişleri ve bugün alınan gerçek hak yağı; kasa yoksa null. */
export function kasaSekilOzeti(kasaSatirlari, bugunHakLt = null, birim = "litre") {
  if (!Array.isArray(kasaSatirlari)) {
    return null;
  }
  const t = gunToplami(kasaSatirlari);
  const hakMetin = bugunHakLt !== null && bugunHakLt !== undefined ? yagMiktar(bugunHakLt, birim) : YOK;
  return [
    "Nakit: " + tlYaz(t.giris.nakit),
    "Kart: " + tlYaz(t.giris.kart),
    "IBAN / Havale: " + tlYaz(t.giris.havale),
    "Bugün alınan hak yağı: " + hakMetin,
  ];
}

// ---------------------------------------------------------------- Gösterge: dikkat şeridi

/**
 * Dikkat şeridi: ozet.js'teki uyarılar tek satırda ("Başlık: metin" • …). dugme: ilk bağlantılı uyarının adresi
 * (kantar uyarısı varsa "Darayı onayla →"). Uyarı yoksa null (şerit görünmez).
 */
export function dikkatSeridi(veri, anahtarDurumu, simdi) {
  const uyarilar = dikkatUyarilari(veri, anahtarDurumu, simdi);
  if (!uyarilar.length) {
    return null;
  }
  const maddeler = uyarilar.map((u) => u.baslik + ": " + u.metin);
  const kantar = uyarilar.find((u) => u.tur === "kantar");
  let dugme = null;
  if (kantar) {
    dugme = { href: "#kantar", ad: "Darayı onayla →" };
  } else {
    const ilk = uyarilar.find((u) => u.baglanti);
    if (ilk) {
      dugme = { href: ilk.baglanti.href, ad: ilk.baglanti.ad + " →" };
    }
  }
  return { maddeler, sayi: uyarilar.length, dugme };
}

// ---------------------------------------------------------------- Gösterge: randıman noktaları

/** "4,8" → 4.8 (randiman() çıktısı); boş → null. */
export function randimanSayisi(metin) {
  if (bosMu(metin)) {
    return null;
  }
  const x = Number(String(metin).replace(/\./g, "").replace(",", "."));
  return Number.isFinite(x) && x > 0 ? x : null;
}

/**
 * Haftalık serinin (ozet.haftalikSeri) günlük randımanları için nokta yükseklikleri: en büyük randıman 100,
 * öteki günler orantılı, %5'lik basamakla (CSS sınıfı v6-r-<basamak>). Randımanı olmayan gün basamak null.
 */
export function randimanNoktalari(seri) {
  if (!seri || !Array.isArray(seri.gunler)) {
    return [];
  }
  const degerler = seri.gunler.map((g) => randimanSayisi(g.randiman));
  const enCok = Math.max(0, ...degerler.filter((x) => x !== null));
  return seri.gunler.map((g, i) => {
    const r = degerler[i];
    return {
      gun: g.gun,
      etiket: g.etiket,
      randiman: g.randiman || "",
      bugun: Boolean(g.bugun),
      basamak: r === null || enCok <= 0 ? null : besBasamak((r / enCok) * 100),
    };
  });
}

// ---------------------------------------------------------------- Yeni müşteri: önizleme

/**
 * Net zeytin önizlemesi. Kantar alanları doluysa kantar.js → netKiloHesapla (aynı kural); değilse "Kilo" alanı.
 * Dönen: { kg, gecici, brut, dara, metin, hata } (kg null → gösterilecek net yok).
 */
export function netOnizleme(alanlar) {
  const a = alanlar || {};
  const bos = { kg: null, gecici: false, brut: null, dara: null, metin: "", hata: "" };
  if (!bosMu(a.brut)) {
    const sonuc = netKiloHesapla({ brut: a.brut, dara: a.dara || null, tahminiDara: a.tahminiDara || null });
    if (sonuc.hata) {
      return { ...bos, hata: sonuc.hata };
    }
    const brut = sayiOku(a.brut);
    const daraMetin = !bosMu(a.dara) ? a.dara : a.tahminiDara;
    const dara = bosMu(daraMetin) ? null : sayiOku(daraMetin);
    let metin = "(" + kg(brut) + " brüt";
    if (dara !== null) {
      metin += " − " + kg(dara) + (bosMu(a.dara) ? " yaklaşık boş araç" : " dara");
    }
    metin += ")";
    return { kg: sonuc.kg, gecici: Boolean(sonuc.gecici), brut, dara, metin, hata: "" };
  }
  if (!bosMu(a.kg)) {
    const k = sayiOku(a.kg);
    if (k === null || k <= 0) {
      return bos;
    }
    return { ...bos, kg: k, metin: "(elle girilen kilo)" };
  }
  return bos;
}

/**
 * Verilecek sıra önizlemesi: bugünkü en büyük sıra no + 1 (sunucu yazınca kesinleşir; kod sunucuda üretildiği için
 * önizlenmez). sonTahmini: kuyruğun bitiş tahmini (yeni müşteri bundan sonra başlar); duraklamada boş.
 */
export function siraOnizleme(veri) {
  let enBuyuk = 0;
  for (const s of satirlar(veri)) {
    enBuyuk = Math.max(enBuyuk, sayi(s.sira_no));
  }
  const ayar = (veri && veri.ayar) || {};
  const o = (veri && veri.ozet) || {};
  return {
    no: enBuyuk + 1,
    sonTahmini: !ayar.duraklama && o.biter ? "~" + o.biter : "",
  };
}

/** Yeni müşteri sayfasının altındaki "Bugünkü sıra özeti" satırı. */
export function siraOzetiMetni(veri) {
  if (!veri || !veri.ozet) {
    return YOK;
  }
  const o = veri.ozet;
  let metin = sayi(o.bekleyen) + " kişi bekliyor (" + kg(o.bekleyen_kg) + ")";
  const sirada = satirlar(veri).filter((s) => s.durum === "sirada");
  sirada.sort((a, b) => sayi(a.konum) - sayi(b.konum));
  if (sirada.length) {
    metin += " · Sıradaki: #" + sirada[0].sira_no + " Kod " + sirada[0].kod;
  }
  return metin;
}

// ---------------------------------------------------------------- Teslim ve Bitenler: özet kartları

function ucretToplami(liste, ayarUcret, cariHareketler) {
  const harita = siraCariHaritasi(cariHareketler);
  let toplam = 0;
  let bulundu = false;
  for (const s of liste) {
    const u = satirBeklenenUcret(s, ayarUcret, harita);
    if (u !== null && u !== undefined) {
      toplam += sayi(u);
      bulundu = true;
    }
  }
  return bulundu ? Math.round(toplam * 100) / 100 : null;
}

/**
 * Teslim sayfasının üç kartı: teslim bekleyen kişi, teslim edilecek yağ, beklenen sıkım ücreti.
 * YD17.2 (C12): yağı henüz yazılmamış satırlar da ayar TL/kg ile dahil edilir; ödenen satırlar düşülür.
 */
export function teslimOzeti(veri, cariHareketler = null) {
  const birim = birimOf(veri);
  const ayarUcret = veri && veri.ayar ? veri.ayar.ucret_kg : null;
  const bugun = veri && veri.gun ? veri.gun : null;
  const liste = satirlar(veri).filter(teslimBekliyor);
  const bugunMu = (s) => !bugun || !s.gun || s.gun === bugun;
  liste.sort((a, b) => {
    const ab = bugunMu(a);
    const bb = bugunMu(b);
    if (ab !== bb) {
      return ab ? -1 : 1;
    }
    if (!ab && !bb && a.gun !== b.gun) {
      return String(b.gun || "").localeCompare(String(a.gun || ""));
    }
    return sayi(a.sira_no) - sayi(b.sira_no);
  });
  const hesap = randimanHesapla(liste);
  const yag = hesap.yag;
  const toplamKg = hesap.toplamKg;
  const yagsiz = yagsizNotu(hesap.yagsiz);
  const ucret = ucretToplami(liste, ayarUcret, cariHareketler);
  let ilk = "teslim bekleyen yok";
  if (liste.length) {
    const s0 = liste[0];
    const eskiTarih = !bugunMu(s0) ? kisaGunTarih(s0.gun) : "";
    ilk = siraKimligi(s0) + (eskiTarih ? " · " + eskiTarih : "") + (liste.length > 1 ? " · +" + (liste.length - 1) + " kişi" : "");
  }
  const yagAltParca = [];
  if (hesap.metin) {
    yagAltParca.push("Randıman: " + hesap.metin + randimanEki(veri));
  }
  yagAltParca.push(kg(toplamKg) + " zeytin");
  if (yagsiz) {
    yagAltParca.push(yagsiz);
  }
  return [
    { id: "teslim-kisi", etiket: "Teslim bekleyen", deger: liste.length + " kişi", alt: ilk },
    {
      id: "teslim-yag",
      etiket: "Teslim edilecek yağ",
      deger: yag ? yagMiktar(Math.round(yag * 100) / 100, birim) : YOK,
      alt: yagAltParca.join(" · "),
    },
    { id: "teslim-ucret", etiket: "Beklenen sıkım ücreti", deger: ucret === null ? YOK : tlYazi(ucret), alt: "" },
  ];
}

/**
 * Bitenler sayfasının dört kartı. Kapanan tahsilat: kasa defterinin bugünkü CARI kaynaklı girişleri.
 * Hak yağı (P5): teorik sira.hak_yag değil, gerçek stok_hareket hak yağı girişleri (geri almalar düşülmüş).
 */
export function bitenlerOzeti(veri, kasaSatirlari, kasaDurum = null, stok = null) {
  const birim = birimOf(veri);
  const bitenler = bugunBitenler(veri);
  const teslimEdilen = bitenler.filter((s) => s.teslim).length;
  const t = bugunToplami(veri);
  const gercekHak = bugunAlinanHakYagi(veri, stok);
  let tahsilat = YOK;
  let tahsilatAlt = "kasa defteri kapalı ya da okunamadı";
  if (Array.isArray(kasaSatirlari)) {
    const cari = kasaSatirlari.filter((s) => s && s.kaynak === "CARI" && s.yon === "G");
    tahsilat = tlYaz(gunToplami(cari).giris.toplam);
    tahsilatAlt = "bugün kasaya giren tahsilat";
  } else if (kasaDurum === "yukleniyor" || kasaDurum === "bekliyor") {
    tahsilat = "Yükleniyor…";
    tahsilatAlt = "kasa okunuyor";
  } else if (kasaDurum === "kapali") {
    tahsilatAlt = "kasa defteri kapalı";
  } else if (kasaDurum === "anahtar") {
    tahsilatAlt = "fabrika parolası gerekli";
  } else if (kasaDurum === "hata") {
    tahsilatAlt = "kasa okunamadı";
  }
  const tRand = randimanGunlerden([t]);
  const tYagsiz = yagsizNotu(t.yagsiz);
  const bitenAlt = "Ort. randıman: " + (tRand.metin ? tRand.metin + randimanEki(veri) : YOK) + (tYagsiz ? " · " + tYagsiz : "");
  const emanetMetin = stok && stok.depo ? yagMiktar(stok.depo.emanet_toplam_lt, birim) : YOK;
  return [
    { id: "biten-kisi", etiket: "Tamamlanan müşteri", deger: teslimEdilen + " kişi", alt: "teslimi yapılan · " + bitenler.length + " biten" },
    {
      id: "biten-yag",
      etiket: "Toplam işlenen & yağ",
      deger: kg(t.islenen_kg) + " → " + (t.yag_kg ? yagMiktar(t.yag_kg, birim) : YOK),
      alt: bitenAlt,
    },
    { id: "biten-tahsilat", etiket: "Kapanan tahsilat", deger: tahsilat, alt: tahsilatAlt },
    {
      id: "biten-hak",
      etiket: "Hak yağı / emanet",
      deger: gercekHak !== null ? yagMiktar(gercekHak, birim) : YOK,
      alt: "alınan hak yağı · emanet: " + emanetMetin,
    },
  ];
}

/** Bitenler süzgecinin geçerli değeri (bilinmeyen → ""). */
export function suzgecDegeri(deger) {
  const d = String(deger || "");
  return BITENLER_SUZGECLERI.some((s) => s.deger === d) ? d : "";
}

// ---------------------------------------------------------------- TV (yalnız ?gorunum=yeni)

/** TV görünümü: ?gorunum=yeni|eski > kayıtlı "zd_gorunum" > eski. Varsayılan bugünkü TV. */
export function tvGorunumu(arama, kayitli) {
  let deger = null;
  try {
    deger = new URLSearchParams(String(arama || "")).get("gorunum");
  } catch {
    deger = null;
  }
  if (deger === "yeni" || deger === "eski") {
    return { secim: deger, kaydet: true };
  }
  return { secim: kayitli === "yeni" ? "yeni" : "eski", kaydet: false };
}

/** TV kahramanının ilerlemesi: tv.js'teki "son giren" kuralıyla (en yeni başlama) işlenen satır; yoksa null. */
export function tvIlerleme(veri, simdi) {
  const islenenler = satirlar(veri).filter((s) => s.durum === "isleniyor");
  if (!islenenler.length) {
    return null;
  }
  let son = null;
  for (const s of islenenler) {
    if (!son || sayi(s.baslama) >= sayi(son.baslama)) {
      son = s;
    }
  }
  const kapasite = veri.ayar ? veri.ayar.kapasite_kg_saat : null;
  const yuzde = ilerlemeYuzdesi(son, kapasite, simdi);
  return { yuzde, basamak: besBasamak(yuzde), tahmini: son.tahmini ? "~" + son.tahmini : "" };
}

/** TV bilgilendirme paneli: tarife (ayar), bugün tamamlanan, hat durumu. İsim yok. */
export function tvBilgi(veri) {
  const ayar = (veri && veri.ayar) || {};
  const ucret = sayi(ayar.ucret_kg);
  const hak = sayi(ayar.hak_orani);
  let tarife = YOK;
  if (ucret > 0) {
    tarife = ucret.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " TL / kg";
  }
  if (hak > 0) {
    const hakYazi = "%" + hak.toLocaleString("tr-TR", { maximumFractionDigits: 2 }) + " hak yağı";
    tarife = ucret > 0 ? tarife + " (veya " + hakYazi + ")" : hakYazi;
  }
  const t = bugunToplami(veri);
  return {
    tarife,
    tamamlanan: t.islenen + " üretici · " + kg(t.islenen_kg) + " zeytin",
    hatAktif: !ayar.duraklama,
  };
}
