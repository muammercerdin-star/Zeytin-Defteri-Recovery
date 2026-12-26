// YD15 — İz kaydı, personel QR kartı, 10 dakikalık kendi kaydını düzeltme ve patron iz listesi saf hesapları.
// DOM'a dokunmaz: tarayıcıda personelPanel.js, nobetEkran.js, kantarIstasyon.js ve izPanel.js kullanır;
// Node'da tests/sira_web/iz.mjs aynısını doğrudan sınar.

import { tlYaz } from "./cari.js";
import { KASA_SEKILLERI, kategoriAdi } from "./kasaHesap.js";

export const DUZELTME_SURESI_MS = 10 * 60 * 1000;
export const KART_ONEK = "zd-kart:1:";

const BELIRTEC_DESENI = /^[A-Za-z0-9_-]{43}$/;
const KISA_KOD_DESENI = /^[0-9]{4}$/;

export const CIHAZ_ROL_ETIKET = {
  ofis: "Ofis",
  kantar: "Kantar",
  havuz: "Havuz",
  dolum: "Dolum",
  tv: "TV",
};

export const OLAY_ADLARI = {
  // Sunucudaki olay.kod CHECK listesiyle birebir (goc-iz-2.sql, 42 kod).
  IPTAL: "Kayıt iptal edildi",
  KILO_DEGISTI: "Kilo değişti",
  TARIFE_ALTI: "Tarife altı ücret",
  KASA_SILINDI: "Kasa kaydı silindi",
  HAT_DURDU: "Hat durdu",
  RANDIMAN: "Randıman sapması",
  CARI_DUZELTME: "Cari düzeltildi",
  KASA_EZILDI: "Kasa çakışması",
  KAPANIS_DEGISTI: "Gün sonu yeniden kapatıldı",
  STOK_UYARI: "Stok uyarısı",
  TARTIM_DEGISTI: "Tartım değişti",
  SMS_DURDU: "SMS durdu",
  BAKIM_UYARI: "Bakım uyarısı",
  ARIZA_KAYDI: "Arıza kaydı",
  DESTEK_ACILDI: "Destek açıldı",
  DESTEK_KAPANDI: "Destek kapandı",
  DESTEK_ISLEM: "Destek işlemi",
  CIHAZ_EKLENDI: "Cihaz eklendi",
  CIHAZ_IPTAL: "Cihaz iptal edildi",
  KABUL_ACILDI: "Araç geldi",
  PARCA_KAYDEDILDI: "Kayıt açıldı",
  DARA_ALINDI: "Dara alındı",
  KABUL_IPTAL: "Araç iptal edildi",
  KAYIT_DUZELTILDI: "Kayıt düzeltildi",
  ARAC_EKLENDI: "Araç eklendi",
  ARAC_SILINDI: "Araç silindi",
  NOBET_BASLADI: "Nöbet başladı",
  NOBET_BITTI: "Nöbet bitti",
  YAG_GIRILDI: "Yağ girildi",
  YAG_DUZELTILDI: "Yağ düzeltildi",
  TAHSILAT_ALINDI: "Tahsilat alındı",
  MASRAF_EKLENDI: "Masraf eklendi",
  TESLIM_GERI_ALINDI: "Teslim geri alındı",
  GUN_KAPATILDI: "Gün sonu kapatıldı",
  KASA_ACILIS: "Dünden kalan para yazıldı",
  // YD39 (goc-iz-2.sql)
  AYAR_DEGISTI: "Ayar değişti",
  KULLANICI_EKLENDI: "Kullanıcı eklendi",
  KULLANICI_SILINDI: "Kullanıcı silindi",
  TESLIM_EDILDI: "Yağ teslim edildi",
  DEPO_HAREKETI: "Yağ deposu düzeltmesi",
  AMBALAJ_HAREKETI: "Teneke / bidon stoku değişti",
  PIRINA_YAZILDI: "Pirina yazıldı",
};

/** YD39: AYAR_DEGISTI islem kodu → [ad, tür]. tür: tl (TL sayısı) | kurus | sayi:<birim> | acik | saat | birim | patron. */
const AYAR_ADLARI = {
  ucret: ["Sıkım ücreti", "sayi: TL/kg"],
  hak_orani: ["Hak yağı oranı", "yuzde"],
  kapasite: ["Kapasite", "sayi: kg/saat"],
  teneke_fiyat: ["16 lt teneke fiyatı", "kurus"],
  bidon_fiyat: ["5 lt bidon fiyatı", "kurus"],
  yesil_fiyat: ["Yeşil bidon fiyatı", "kurus"],
  kap_fiyat: ["Kap fiyatı", "kurus"],
  yesil_litre: ["Yeşil bidon litresi", "sayi: lt"],
  skt_ay: ["Son kullanma süresi", "sayi: ay"],
  hak_tank: ["Hak yağının gittiği tank", ""],
  kasa_acik: ["Kasa ve cari", "acik"],
  kantar_acik: ["Kantar ve fiş", "acik"],
  bakim_acik: ["Bakım", "acik"],
  istasyon_acik: ["İstasyon akışı", "acik"],
  kabul_acik: ["Araç kabul", "acik"],
  yonetim_patron: ["Yönetim yetkisi", "patron"],
  havuz_sayisi: ["Havuz sayısı", "sayi:"],
  goz_sayisi: ["Malaksör gözü sayısı", "sayi:"],
  box_dara: ["Box darası", "sayi: kg"],
  gun_baslangic: ["Gün başlangıcı", "saat"],
  yag_birimi: ["Yağ birimi", "birim"],
};

function ayarDegeri(tur, n) {
  if (n === null || n === undefined) {
    return "boş";
  }
  const d = Number(n);
  if (tur === "kurus") {
    return tlYaz(d);
  }
  if (tur === "yuzde") {
    return "%" + sayiYazi(d);
  }
  if (tur === "saat") {
    return String(Math.floor(d / 100)).padStart(2, "0") + ":" + String(d % 100).padStart(2, "0");
  }
  if (tur === "birim") {
    return d === 1 ? "kg" : "litre";
  }
  if (tur === "patron") {
    return d === 1 ? "yalnız patron" : "ofis de yönetir";
  }
  return sayiYazi(d);
}

/** YD39: "Sıkım ücreti: 4 → 4,5 TL/kg", "Kasa ve cari: açıldı". */
export function ayarDegisikligiMetni(kayit) {
  if (kayit.islem==="bidon_ekle") return "Kap eklendi · No "+kayit.yeni;
  if (kayit.islem==="bidon_duzenle") return "Kap değiştirildi · No "+kayit.yeni;
  const [ad, tur] = AYAR_ADLARI[kayit.islem] || [String(kayit.islem || "Ayar"), ""];
  if (tur === "acik") {
    return ad + ": " + (Number(kayit.yeni) === 1 ? "açıldı" : "kapatıldı");
  }
  if (tur === "") {
    return ad + " değişti";
  }
  const birim = tur.startsWith("sayi:") ? tur.slice("sayi:".length) : "";
  return ad + ": " + ayarDegeri(tur, kayit.eski) + " → " + ayarDegeri(tur, kayit.yeni) + birim;
}

function artiEksi(n) {
  return (Number(n) > 0 ? "+" : "−") + sayiYazi(Math.abs(Number(n)));
}

const AMBALAJ_IZ_ADLARI = { teneke: "16 lt teneke", bidon: "5 lt bidon", yesil_bidon: "yeşil bidon" };

/** YD17.4 (P6): "Yalnız para işlemleri" süzgecinde gösterilen olay kodları. */
export const PARA_OLAY_KODLARI = new Set([
  "TAHSILAT_ALINDI",
  "TARIFE_ALTI",
  "MASRAF_EKLENDI",
  "KASA_SILINDI",
  "KASA_EZILDI",
  "CARI_DUZELTME",
  "TESLIM_GERI_ALINDI",
  "GUN_KAPATILDI",
  "KAPANIS_DEGISTI",
  "KASA_ACILIS",
]);

/** Cihaz ekleme/iptal olayında cihaz_id işlemi YAPANI değil hedef cihazı gösterir; yapan kullanıcıdır. */
const HEDEF_CIHAZLI_KODLAR = new Set(["CIHAZ_EKLENDI", "CIHAZ_IPTAL"]);

/**
 * İz satırlarını tekilleştirir (saf):
 * 1) Aynı dökme araç için KABUL_ACILDI + PARCA_KAYDEDILDI varsa KABUL_ACILDI düşer.
 * 2) YD17.2 (C11): Aynı kilo düzeltmesinde sunucu Android Patron uyumu için KILO_DEGISTI ve
 *    KAYIT_DUZELTILDI'yi aynı batch'te yazar; aynı sira_id + zaman için KAYIT_DUZELTILDI varsa
 *    tekrar eden KILO_DEGISTI satırı ekranda tek satıra katlanır.
 */
export function izSatirlariBirlestir(kayitlar) {
  if (!Array.isArray(kayitlar)) {
    return [];
  }
  const parcaliKabul = new Set();
  const duzeltilenAnahtar = new Set();
  for (const k of kayitlar) {
    if (!k) {
      continue;
    }
    if (k.kod === "PARCA_KAYDEDILDI" && k.kabul_id !== null && k.kabul_id !== undefined && k.islem === "dokme") {
      parcaliKabul.add(Number(k.kabul_id));
    }
    if (k.kod === "KAYIT_DUZELTILDI" && k.sira_id !== null && k.sira_id !== undefined) {
      duzeltilenAnahtar.add(Number(k.sira_id) + "|" + Number(k.zaman || 0));
    }
  }
  return kayitlar.filter((k) => {
    if (!k) {
      return false;
    }
    if (k.kod === "KABUL_ACILDI" && k.islem === "dokme") {
      return !parcaliKabul.has(Number(k.kabul_id));
    }
    if (k.kod === "KILO_DEGISTI" && k.sira_id !== null && k.sira_id !== undefined) {
      return !duzeltilenAnahtar.has(Number(k.sira_id) + "|" + Number(k.zaman || 0));
    }
    return true;
  });
}

function sayiYazi(n) {
  return Number(n).toLocaleString("tr-TR", { maximumFractionDigits: 2 });
}

function kgYazi(n) {
  return sayiYazi(n) + " kg";
}

/** Personel QR metni: yalnız belirteç taşır; kartta/QR içeriğinde ad, telefon ya da fabrika anahtarı YOKTUR. */
export function kartQrMetni(belirtec) {
  return KART_ONEK + String(belirtec || "").trim();
}

/**
 * Okutulan ya da yazılan kart girdisini çözer:
 * - "zd-kart:1:<43krk>" veya çıplak 43 karakterlik belirteç → { tur: "qr", belirtec }
 * - 4 haneli kart numarası → { tur: "kod", kisaKod }
 * - Geçersizse null.
 */
export function kartQrCoz(ham) {
  if (typeof ham !== "string") {
    return null;
  }
  const temiz = ham.trim();
  if (!temiz) {
    return null;
  }
  const qr = /^zd-kart:1:([A-Za-z0-9_-]{43})$/.exec(temiz);
  if (qr) {
    return { tur: "qr", belirtec: qr[1] };
  }
  if (KISA_KOD_DESENI.test(temiz)) {
    return { tur: "kod", kisaKod: temiz };
  }
  if (BELIRTEC_DESENI.test(temiz)) {
    return { tur: "qr", belirtec: temiz };
  }
  return null;
}

/**
 * 58 mm ve A4 personel kartı basım satırları (saf; QR satırı yalnız "zd-kart:1:<belirtec>" içerir, ad içermez).
 * b: { fabrika, kisaAd, ad, gorev?, belirtec, kisaKod }
 */
export function personelKartSatirlari(b) {
  const out = [{ tur: "fabrika", metin: (b && b.fabrika) || "Yağhane" }];
  out.push({ tur: "etiket", metin: "PERSONEL KARTI" });
  if (b && b.ad) {
    out.push({ tur: "ad", metin: String(b.ad) });
  }
  if (b && b.gorev) {
    out.push({ tur: "bilgi", metin: String(b.gorev) });
  }
  if (b && b.belirtec) {
    out.push({ tur: "qr", metin: kartQrMetni(b.belirtec) });
  }
  if (b && b.kisaKod) {
    out.push({ tur: "kod", metin: "Kart no: " + String(b.kisaKod) });
  }
  out.push({ tur: "not", metin: "Ortak cihazda nöbete başlamak için okutun" });
  if (b && b.kisaAd) {
    out.push({ tur: "not", metin: "Yağhane: " + String(b.kisaAd) });
  }
  return out;
}

/**
 * Kantar K1 "Son kayıtlarım (10 dk)" listesi (saf).
 * Yalnız bu cihazın (ortak cihazda ayrıca bu nöbetin) açtığı, sırada bekleyen ve 10 dk dolmamış kayıtlar döner.
 * Yeni kayıtlar üsttedir.
 */
export function k1SonKayitlarim(sira, secenek = {}) {
  if (!Array.isArray(sira)) {
    return [];
  }
  const cihazId = secenek.cihazId !== undefined && secenek.cihazId !== null ? Number(secenek.cihazId) : null;
  if (!cihazId) {
    return [];
  }
  const ortak = Boolean(secenek.ortak);
  const personelId = secenek.personelId !== undefined && secenek.personelId !== null ? Number(secenek.personelId) : null;
  if (ortak && !personelId) {
    return [];
  }
  const simdi = Number(secenek.simdi || Date.now());
  const out = [];
  for (const s of sira) {
    if (!s || s.durum !== "sirada") {
      continue;
    }
    if (s.olusturan_cihaz_id === null || s.olusturan_cihaz_id === undefined) {
      continue;
    }
    if (Number(s.olusturan_cihaz_id) !== cihazId) {
      continue;
    }
    if (ortak) {
      if (s.olusturan_personel_id === null || s.olusturan_personel_id === undefined) {
        continue;
      }
      if (Number(s.olusturan_personel_id) !== personelId) {
        continue;
      }
    }
    const olusturma =
      s.olusturma !== null && s.olusturma !== undefined
        ? Number(s.olusturma)
        : Number(s.gelis || 0);
    const kalanMs = olusturma + DUZELTME_SURESI_MS - simdi;
    if (!(kalanMs > 0)) {
      continue;
    }
    out.push({
      satir: s,
      id: Number(s.id),
      sira_no: s.sira_no,
      kod: s.kod,
      kg: Number(s.kg || 0),
      olusturma,
      kalanMs,
      kalanDk: Math.max(1, Math.ceil(kalanMs / 60000)),
    });
  }
  out.sort((a, b) => b.olusturma - a.olusturma || b.id - a.id);
  return out;
}

/** Ortak cihaz nöbet çubuğundaki etiket (anahtarlıda çözülmüş personel adı, anahtarsız havuzda "Nöbet açık"). */
export function nobetCubukMetni(cihaz, cozulmusAd) {
  if (!cihaz || !cihaz.ortak || !cihaz.nobet) {
    return "";
  }
  if (cihaz.anahtarli && cozulmusAd) {
    return "Nöbet: " + cozulmusAd;
  }
  return "Nöbet açık";
}

/** İz satırında işlemi yapan aktör metni (çözülmüş personel adlarıyla). */
export function izAktorMetni(kayit, personelHarita) {
  if (!kayit) {
    return "Sistem";
  }
  if (kayit.destek) {
    return "Destek";
  }
  if (HEDEF_CIHAZLI_KODLAR.has(kayit.kod) && kayit.kullanici_adi) {
    return String(kayit.kullanici_adi);
  }
  if (kayit.personel_id !== null && kayit.personel_id !== undefined) {
    const pId = Number(kayit.personel_id);
    let ad = "";
    if (kayit.personel_silindi) {
      ad = "Silinmiş personel";
    } else if (personelHarita && personelHarita.get(pId)) {
      ad = personelHarita.get(pId);
    } else {
      ad = "Personel #" + pId;
    }
    const cihazAd = kayit.cihaz_ad || (kayit.cihaz_rol ? CIHAZ_ROL_ETIKET[kayit.cihaz_rol] : "");
    return cihazAd ? ad + " (nöbet, " + cihazAd + ")" : ad + " (nöbet)";
  }
  if (kayit.cihaz_id !== null && kayit.cihaz_id !== undefined) {
    const temel = kayit.cihaz_ad || (kayit.cihaz_rol ? CIHAZ_ROL_ETIKET[kayit.cihaz_rol] : "Cihaz #" + kayit.cihaz_id);
    if (kayit.islem && String(kayit.islem).includes("nobetsiz")) {
      return temel + " (nöbetsiz)";
    }
    return temel;
  }
  if (kayit.kullanici_adi) {
    return String(kayit.kullanici_adi);
  }
  return "Sistem";
}

function nobetBaslamaYontemMetni(islem) {
  if (islem === "secim") {
    return "(seçimle)";
  }
  if (islem === "kod") {
    return "(kısa kodla)";
  }
  if (islem === "qr") {
    return "(kartla)";
  }
  return "";
}

function nobetBitisSebepMetni(islem) {
  if (islem === "elle") {
    return "elle bitirildi";
  }
  if (islem === "sure") {
    return "12 saat doldu";
  }
  if (islem === "gun_basi") {
    return "gün başı";
  }
  if (islem === "yeni_nobet") {
    return "nöbet devri";
  }
  if (islem === "cihaz_iptal") {
    return "cihaz iptali";
  }
  if (islem === "personel_pasif") {
    return "personel pasif";
  }
  return "";
}

function siraBilgisiEkle(parcalar, kayit) {
  if (kayit.sira_no) {
    parcalar.push("Sıra " + kayit.sira_no);
  }
  if (kayit.sira_kod) {
    parcalar.push("Kod " + kayit.sira_kod);
  }
}

function gunSayisiMetni(n) {
  const s = String(Math.round(Number(n) || 0));
  if (!/^[0-9]{8}$/.test(s)) {
    return "";
  }
  return s.slice(6, 8) + "." + s.slice(4, 6) + "." + s.slice(0, 4);
}

/**
 * YD17.4 (P6): Tarayıcıda fabrika veri anahtarıyla çözülen şifreli kasa/cari/kapanış/açılış
 * içeriğinden satırın tutar özetini üretir (saf). Sunucu bu metni hiç görmez.
 */
export function izParaOzetMetni(kayit, cozulmus) {
  if (!kayit || !cozulmus) {
    return "";
  }
  const kod = kayit.kod;
  const parcalar = [];
  const kasa = cozulmus.kasa || null;
  const kapanis = cozulmus.kapanis || null;
  const acilis = cozulmus.acilis || null;
  const cari = Array.isArray(cozulmus.cari) ? cozulmus.cari.filter(Boolean) : [];

  if (kod === "TAHSILAT_ALINDI") {
    if (kasa && Number.isSafeInteger(kasa.tutar_kurus)) {
      parcalar.push(tlYaz(kasa.tutar_kurus));
      if (kasa.sekil && KASA_SEKILLERI[kasa.sekil]) {
        parcalar.push(KASA_SEKILLERI[kasa.sekil]);
      }
    } else if (cari.length > 0) {
      let toplam = 0;
      const sekiller = new Set();
      for (const c of cari) {
        if (c.tur === "TAHSILAT" && Number.isSafeInteger(c.tutar_kurus)) {
          toplam += c.tutar_kurus;
          if (c.sekil && KASA_SEKILLERI[c.sekil]) {
            sekiller.add(KASA_SEKILLERI[c.sekil]);
          }
        }
      }
      if (toplam > 0) {
        parcalar.push(tlYaz(toplam));
      }
      if (sekiller.size > 0) {
        parcalar.push([...sekiller].join(" / "));
      }
    }
  } else if (kod === "MASRAF_EKLENDI") {
    if (kasa && Number.isSafeInteger(kasa.tutar_kurus)) {
      parcalar.push(tlYaz(kasa.tutar_kurus));
      if (kasa.kategori) {
        parcalar.push(kategoriAdi(kasa.kategori));
      }
      if (kasa.sekil && KASA_SEKILLERI[kasa.sekil]) {
        parcalar.push(KASA_SEKILLERI[kasa.sekil]);
      }
    }
  } else if (kod === "KASA_SILINDI" || kod === "KASA_EZILDI") {
    if (kasa && Number.isSafeInteger(kasa.tutar_kurus)) {
      parcalar.push(tlYaz(kasa.tutar_kurus));
      if (kasa.kategori) {
        parcalar.push(kategoriAdi(kasa.kategori));
      }
      if (kod === "KASA_SILINDI" && kasa.iptal_sebep) {
        parcalar.push("sebep: " + String(kasa.iptal_sebep));
      }
    }
  } else if (kod === "GUN_KAPATILDI" || kod === "KAPANIS_DEGISTI") {
    if (kapanis && Number.isSafeInteger(kapanis.sayilan_kurus)) {
      parcalar.push("sayılan " + tlYaz(kapanis.sayilan_kurus));
      if (Number.isSafeInteger(kapanis.fark_kurus) && kapanis.fark_kurus !== 0) {
        const isaret = kapanis.fark_kurus > 0 ? "+" : "";
        parcalar.push("fark " + isaret + tlYaz(kapanis.fark_kurus));
      }
    }
  } else if (kod === "KASA_ACILIS") {
    if (acilis && Number.isSafeInteger(acilis.devir_kurus)) {
      parcalar.push("devir " + tlYaz(acilis.devir_kurus));
    }
  } else if (kod === "CARI_DUZELTME") {
    const ilk = cari[0];
    if (ilk) {
      if (Number.isSafeInteger(ilk.tutar_kurus) && ilk.tutar_kurus > 0) {
        parcalar.push(tlYaz(ilk.tutar_kurus));
      }
      if (ilk.sebep) {
        parcalar.push("sebep: " + String(ilk.sebep));
      } else if (ilk.not) {
        parcalar.push(String(ilk.not));
      }
    }
  } else if (kod === "TESLIM_GERI_ALINDI") {
    let tahsilat = 0;
    let hesap = 0;
    for (const c of cari) {
      if (!Number.isSafeInteger(c.tutar_kurus) || c.tutar_kurus <= 0) {
        continue;
      }
      if (c.tur === "TAHSILAT") {
        tahsilat += c.tutar_kurus;
      } else if (c.tur === "SIKIM" || c.tur === "TENEKE") {
        hesap += c.tutar_kurus;
      }
    }
    if (tahsilat > 0) {
      parcalar.push("tahsilat " + tlYaz(tahsilat));
    }
    if (hesap > 0) {
      parcalar.push("hesap " + tlYaz(hesap));
    }
  } else if (kod === "TARIFE_ALTI") {
    let indirim = 0;
    for (const c of cari) {
      if (Number.isSafeInteger(c.indirim_kurus) && c.indirim_kurus > 0) {
        indirim += c.indirim_kurus;
      }
    }
    if (indirim > 0) {
      parcalar.push("indirim " + tlYaz(indirim));
    }
  }

  return parcalar.join(" · ");
}

/** İz satırının sayısal/durumsal ayrıntısı (kişisel veri — ad, telefon, plaka — içermez). */
export function izAyrintiMetni(kayit) {
  if (!kayit) {
    return "";
  }
  const kod = kayit.kod;
  const islem = String(kayit.islem || "");
  const eskiVar = kayit.eski !== null && kayit.eski !== undefined;
  const yeniVar = kayit.yeni !== null && kayit.yeni !== undefined;
  const parcalar = [];

  if (kod === "DARA_ALINDI" || kod === "PARCA_KAYDEDILDI") {
    siraBilgisiEkle(parcalar, kayit);
    if (yeniVar) {
      parcalar.push(kgYazi(kayit.yeni));
    }
  } else if (kod === "KABUL_ACILDI") {
    if (yeniVar) {
      parcalar.push("Brüt " + kgYazi(kayit.yeni));
    }
  } else if (kod === "KILO_DEGISTI") {
    siraBilgisiEkle(parcalar, kayit);
    if (eskiVar && yeniVar) {
      parcalar.push(sayiYazi(kayit.eski) + " → " + kgYazi(kayit.yeni));
    }
  } else if (kod === "KAYIT_DUZELTILDI") {
    siraBilgisiEkle(parcalar, kayit);
    if (islem.includes("yag")) {
      if (eskiVar && yeniVar) {
        parcalar.push("Yağ " + sayiYazi(kayit.eski) + " → " + sayiYazi(kayit.yeni));
      } else if (yeniVar) {
        parcalar.push("Yağ " + sayiYazi(kayit.yeni));
      }
    } else if (eskiVar && yeniVar && Number(kayit.eski) !== Number(kayit.yeni)) {
      parcalar.push(sayiYazi(kayit.eski) + " → " + kgYazi(kayit.yeni));
    }
    if (islem.includes("ad")) {
      parcalar.push("isim değişti");
    }
    if (islem.includes("detay")) {
      parcalar.push("bilgi değişti");
    }
    if (islem.includes("sms")) {
      parcalar.push("SMS gönderilmişti");
    }
    if (kayit.sebep_yazi) {
      parcalar.push("sebep: " + kayit.sebep_yazi);
    }
  } else if (kod === "NOBET_BASLADI") {
    const yontem = nobetBaslamaYontemMetni(islem);
    if (yontem) {
      parcalar.push(yontem);
    }
  } else if (kod === "NOBET_BITTI") {
    const sebep = nobetBitisSebepMetni(islem);
    if (sebep) {
      parcalar.push(sebep);
    }
  } else if (kod === "TARIFE_ALTI") {
    siraBilgisiEkle(parcalar, kayit);
    if (eskiVar && yeniVar) {
      parcalar.push(sayiYazi(kayit.eski) + " → " + sayiYazi(kayit.yeni) + " TL/kg");
    }
    if (kayit.tutar_yazi) {
      parcalar.push(kayit.tutar_yazi);
    }
  } else if (kod === "RANDIMAN" || kod === "RANDIMAN_SAPMA") {
    siraBilgisiEkle(parcalar, kayit);
    if (yeniVar) {
      parcalar.push(sayiYazi(kayit.yeni) + " kg/lt");
    }
  } else if (kod === "YAG_GIRILDI") {
    siraBilgisiEkle(parcalar, kayit);
    if (yeniVar) {
      parcalar.push(sayiYazi(kayit.yeni) + " lt");
    }
    if (eskiVar && Math.abs(Number(kayit.eski)) > 0) {
      const ek = islem.includes("fark_onay") ? " (onaylandı)" : "";
      parcalar.push("tank farkı " + sayiYazi(Math.abs(Number(kayit.eski))) + " lt" + ek);
    }
  } else if (kod === "YAG_DUZELTILDI") {
    siraBilgisiEkle(parcalar, kayit);
    if (eskiVar && yeniVar) {
      parcalar.push(sayiYazi(kayit.eski) + " → " + sayiYazi(kayit.yeni) + " lt");
    } else if (yeniVar) {
      parcalar.push(sayiYazi(kayit.yeni) + " lt");
    } else if (eskiVar && islem === "bitti_geri") {
      parcalar.push(sayiYazi(kayit.eski) + " lt silindi (Bitti geri alındı)");
    }
    if (islem.includes("fark_onay")) {
      parcalar.push("tank farkı onaylandı");
    }
  } else if (kod === "IPTAL" || kod === "IPTAL_EDILDI" || kod === "GERI_ALINDI") {
    siraBilgisiEkle(parcalar, kayit);
  } else if (kod === "TAHSILAT_ALINDI" || kod === "TESLIM_GERI_ALINDI" || kod === "CARI_DUZELTME") {
    siraBilgisiEkle(parcalar, kayit);
    if (kayit.musteri_adi) {
      parcalar.push(kayit.musteri_adi);
    }
    if (kayit.tutar_yazi) {
      parcalar.push(kayit.tutar_yazi);
    }
  } else if (kod === "MASRAF_EKLENDI" || kod === "KASA_SILINDI") {
    if (kayit.tutar_yazi) {
      parcalar.push(kayit.tutar_yazi);
    }
  } else if (kod === "KASA_EZILDI") {
    if (eskiVar && yeniVar) {
      parcalar.push("sürüm " + sayiYazi(kayit.eski) + " → " + sayiYazi(kayit.yeni));
    }
    if (kayit.tutar_yazi) {
      parcalar.push(kayit.tutar_yazi);
    }
  } else if (kod === "GUN_KAPATILDI" || kod === "KAPANIS_DEGISTI" || kod === "KASA_ACILIS") {
    const gunYazi = eskiVar ? gunSayisiMetni(kayit.eski) : "";
    if (gunYazi) {
      parcalar.push(gunYazi);
    }
    if (yeniVar && Number(kayit.yeni) > 1) {
      parcalar.push("sürüm " + sayiYazi(kayit.yeni));
    }
    if (kayit.tutar_yazi) {
      parcalar.push(kayit.tutar_yazi);
    }
  } else if (kod === "AYAR_DEGISTI") {
    parcalar.push(ayarDegisikligiMetni(kayit));
  } else if (kod === "KULLANICI_EKLENDI" || kod === "KULLANICI_SILINDI") {
    if (kayit.hedef_adi) {
      parcalar.push(kayit.hedef_adi);
    }
  } else if (kod === "DEPO_HAREKETI") {
    if (yeniVar) {
      parcalar.push(artiEksi(kayit.yeni) + " lt" + (islem === "emanet" ? " (emanet)" : ""));
    }
  } else if (kod === "AMBALAJ_HAREKETI") {
    if (yeniVar) {
      parcalar.push(artiEksi(kayit.yeni) + " " + (AMBALAJ_IZ_ADLARI[islem] || "adet"));
    }
  } else if (kod === "PIRINA_YAZILDI") {
    if (yeniVar) {
      parcalar.push((eskiVar ? sayiYazi(kayit.eski) + " → " : "") + sayiYazi(kayit.yeni) + " ton");
    }
  } else {
    siraBilgisiEkle(parcalar, kayit);
  }

  return parcalar.join(" · ");
}

function varsayilanSaat(ms) {
  if (!ms) {
    return "–";
  }
  const d = new Date(Number(ms) + 3 * 60 * 60 * 1000);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return hh + ":" + mm;
}

/**
 * Tek satırlık okunabilir iz metni:
 * - "14:32 · İbrahim · Kantar · Dara alındı · 1.586 kg"
 * - "14:40 · Ahmet (nöbet, Ortak kantar tableti) · Kayıt düzeltildi · 2.500 → 2.350 kg"
 */
export function izSatirMetni(kayit, personelHarita, saatFn) {
  if (!kayit) {
    return "";
  }
  const saatStr = typeof saatFn === "function" ? saatFn(kayit.zaman) : varsayilanSaat(kayit.zaman);
  const aktor = izAktorMetni(kayit, personelHarita);
  const parcalar = [saatStr, aktor];

  const rolAd = kayit.cihaz_rol ? CIHAZ_ROL_ETIKET[kayit.cihaz_rol] : "";
  const nobetsizCihaz =
    !(HEDEF_CIHAZLI_KODLAR.has(kayit.kod) && kayit.kullanici_adi) &&
    !kayit.destek &&
    (kayit.personel_id === null || kayit.personel_id === undefined) &&
    kayit.cihaz_id !== null &&
    kayit.cihaz_id !== undefined;
  if (nobetsizCihaz && rolAd) {
    const adKucuk = String(kayit.cihaz_ad || "").toLocaleLowerCase("tr-TR");
    const rolKucuk = rolAd.toLocaleLowerCase("tr-TR");
    if (!adKucuk.includes(rolKucuk)) {
      parcalar.push(rolAd);
    }
  }

  let olayAd = OLAY_ADLARI[kayit.kod] || kayit.kod || "Olay";
  if (kayit.kod === "MASRAF_EKLENDI" && kayit.islem === "giris") {
    olayAd = "Kasa girişi eklendi";
  }
  if (HEDEF_CIHAZLI_KODLAR.has(kayit.kod) && kayit.kullanici_adi && kayit.cihaz_ad) {
    parcalar.push(olayAd + ": " + kayit.cihaz_ad);
  } else {
    parcalar.push(olayAd);
  }

  const ayrinti = izAyrintiMetni(kayit);
  if (ayrinti) {
    parcalar.push(ayrinti);
  }
  return parcalar.join(" · ");
}

/**
 * İz kayıtlarını istemci tarafında kişi/kullanıcı, cihaz ya da yalnız para işlemlerine göre süzer (saf).
 * suz: { kisi: "" | "p:<id>" | "u:<id>", cihazId: "" | number, yalnizPara?: boolean }
 */
export function izSatirSuz(kayitlar, suz = {}) {
  if (!Array.isArray(kayitlar)) {
    return [];
  }
  const kisi = String(suz.kisi || "");
  const cihazId = suz.cihazId !== undefined && suz.cihazId !== null && suz.cihazId !== "" ? Number(suz.cihazId) : null;
  const yalnizPara = Boolean(suz.yalnizPara);
  return kayitlar.filter((k) => {
    if (!k) {
      return false;
    }
    if (yalnizPara && !PARA_OLAY_KODLARI.has(k.kod)) {
      return false;
    }
    if (cihazId !== null && Number(k.cihaz_id) !== cihazId) {
      return false;
    }
    if (kisi.startsWith("p:")) {
      const pid = Number(kisi.slice(2));
      return Number(k.personel_id) === pid;
    }
    if (kisi.startsWith("u:")) {
      const uid = Number(kisi.slice(2));
      return Number(k.kullanici_id) === uid;
    }
    return true;
  });
}
