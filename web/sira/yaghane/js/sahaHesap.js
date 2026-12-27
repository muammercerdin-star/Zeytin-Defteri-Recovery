// Tablet saha modu (T15) saf hesap ve kural modülü: tarayıcı arayüzü ve ağ çağrısı yoktur.
// Tarayıcıda saha.js ve ofis.js kullanır; Node'da tests/sira_web doğrudan sınar.
import { teslimBekliyor } from "./panel-menu.js";
import { kg, saat, tartimYazi } from "./ortak.js";
import { kisaGunTarih } from "./ozet.js";
import { bitisGunu } from "./gunHesap.js";

/** Saha modu tarayıcı ayarı ("1" = açık; "0" ya da yok = kapalı). "zd_" önekli olduğu için çıkışta silinmez. */
export const SAHA_ANAHTARI = "zd_saha_modu";

/** Tek seferlik öneri şeridinin kapatılma işareti ("1" = bir daha sorulmaz). Çıkışta silinmez. */
export const SAHA_ONERI_ANAHTARI = "zd_saha_oneri_kapali";

/** Öneri şeridi yalnız bu genişlik ve altındaki ekranlarda gösterilir (tablet ve telefon). */
export const SAHA_ONERI_GENISLIK = 1024;

function sayi(n) {
  const x = Number(n);
  return Number.isFinite(x) ? x : 0;
}

function satirlar(veri) {
  if (!veri || !Array.isArray(veri.sira)) {
    return [];
  }
  return veri.sira;
}

function kimlik(s, adlar) {
  const ad = adlar && adlar.get ? adlar.get(s.id) : "";
  if (ad) {
    return ad;
  }
  return "Kod " + (s.kod || "····");
}

/** "?saha=1|0" adres seçimi: "1" → true, "0" → false, başka/yok → null. */
export function adresSahaModu(arama) {
  let deger = null;
  try {
    deger = new URLSearchParams(String(arama || "")).get("saha");
  } catch {
    deger = null;
  }
  if (deger === "1") {
    return true;
  }
  if (deger === "0") {
    return false;
  }
  return null;
}

/**
 * Saha modu (Büyük düğmeli ekran) açık mı? Yalnız yeni görünümde (yeniPanel=true) çalışır; eski görünümde her zaman false.
 * YD17.1 (K6): Adres parametresi (?saha=1|0) varsa depoya kaydedilir; tercihi kaydedilmemiş her cihazda varsayılan AÇIK ("0" değilse true).
 */
export function sahaModuSec(yeniPanel, arama, depo) {
  if (!yeniPanel) {
    return false;
  }
  const adres = adresSahaModu(arama);
  if (adres !== null) {
    if (depo) {
      try {
        depo.setItem(SAHA_ANAHTARI, adres ? "1" : "0");
      } catch {
        // depolama kapalıysa seçim yalnız bu açılış için geçerli
      }
    }
    return adres;
  }
  if (!depo) {
    return true;
  }
  try {
    return depo.getItem(SAHA_ANAHTARI) !== "0";
  } catch {
    return true;
  }
}

/**
 * Eskiden: ekran ≤ 1024 px iken, yeni görünümde, saha modu kapalıysa ve daha önce kapatılmadıysa tek seferlik öneri.
 * YD17.1: Büyük düğmeli ekran artık varsayılan açık; öneri şeridi gereksiz ve hiç gösterilmez (kâtip ekranı
 * bilerek kapattıysa yeniden sorulmaz). Aşağıdaki eski kurallar ileride açılırsa diye yerinde duruyor.
 */
export const SAHA_ONERI_ACIK = false;

export function oneriGosterilsinMi(yeniPanel, sahaAcik, genislik, depo) {
  if (!SAHA_ONERI_ACIK || !yeniPanel || sahaAcik) {
    return false;
  }
  const g = Number(genislik);
  if (!Number.isFinite(g) || g <= 0 || g > SAHA_ONERI_GENISLIK) {
    return false;
  }
  if (depo) {
    try {
      if (depo.getItem(SAHA_ONERI_ANAHTARI) === "1") {
        return false;
      }
    } catch {
      return false;
    }
  }
  return true;
}

/** Öneri şeridini kalıcı olarak kapatır (bir daha sorulmaz). */
export function oneriyiKapat(depo) {
  if (!depo) {
    return;
  }
  try {
    depo.setItem(SAHA_ONERI_ANAHTARI, "1");
  } catch {
    // depolama kapalı
  }
}

/**
 * YD17.3 (H2): Teslim bekleyenleri sıralar: önce bugünküler, sonra önceki günler (tarih yeniden eskiye).
 * Aynı gün grubunda yağı yazılmış hazır satırlar önce, sonra sıra numarası artan.
 */
export function teslimOncelikSirala(liste, bugun, baslangic = "05:00") {
  // YD19.3: gün bitiş günüdür (dün gelip bugün biten bugünküler arasında).
  const gunOf = (s) => bitisGunu(s, baslangic);
  const bugunMu = (s) => !bugun || !gunOf(s) || gunOf(s) === bugun;
  return (liste || []).slice().sort((a, b) => {
    const aBugun = bugunMu(a);
    const bBugun = bugunMu(b);
    if (aBugun !== bBugun) {
      return aBugun ? -1 : 1;
    }
    if (!aBugun && !bBugun && gunOf(a) !== gunOf(b)) {
      return String(gunOf(b) || "").localeCompare(String(gunOf(a) || ""));
    }
    const aHazir = Boolean(a.yag_kg) ? 1 : 0;
    const bHazir = Boolean(b.yag_kg) ? 1 : 0;
    if (aHazir !== bHazir) {
      return bHazir - aHazir;
    }
    return sayi(a.sira_no) - sayi(b.sira_no);
  });
}

/**
 * Saha modu hızlı kartları ve bekleyenler listesi.
 * Hatta: en erken başlayan işleniyor; Sıradaki: ilk bekleyen; Teslim bekleyen: önce bugünküler, sonra önceki günler.
 * T5 açıksa (ayar.stok_acik) dördüncü kart (Depo/teneke hareketi) bayrağı true olur.
 */
export function sahaKartVerisi(veri, adlar) {
  const hepsi = satirlar(veri);
  const ayar = (veri && veri.ayar) || {};
  const bugun = veri && veri.gun ? veri.gun : null;
  const baslangic = ayar.gun_baslangic || "05:00";
  const islenenler = hepsi.filter((s) => s.durum === "isleniyor");
  islenenler.sort((a, b) => sayi(a.baslama) - sayi(b.baslama));
  const sirada = hepsi.filter((s) => s.durum === "sirada");
  sirada.sort((a, b) => sayi(a.konum) - sayi(b.konum));
  const teslimler = teslimOncelikSirala(hepsi.filter(teslimBekliyor), bugun, baslangic);

  const isler = islenenler.map(s => {
    return {
      id: s.id,
      siraNo: s.sira_no,
      kod: s.kod,
      ad: kimlik(s, adlar),
      tartim: tartimYazi(s.kap, s.kasa, s.kg),
      kg: kg(s.kg),
      baslama: saat(s.baslama),
      tahmini: s.tahmini ? String(s.tahmini) : "",
      ayricaIslenen: Math.max(0, islenenler.length - 1),
      ham: s,
    };
  });
  const hatta = isler[0] || null;

  const bekleyenler = sirada.map((s) => ({
    id: s.id,
    siraNo: s.sira_no,
    kod: s.kod,
    ad: kimlik(s, adlar),
    tartim: tartimYazi(s.kap, s.kasa, s.kg),
    kg: kg(s.kg),
    tahmini: s.tahmini ? "~" + s.tahmini : "",
    gecici: Boolean(s.gecici),
    bekliyor: Boolean(s.bekliyor),
    ham: s,
  }));

  const siradaki = bekleyenler.length ? bekleyenler[0] : null;

  const hazirlar = teslimler.filter((s) => Boolean(s.yag_kg));
  const yagsizlar = teslimler.filter((s) => !s.yag_kg);
  const teslimListe = teslimler.map((s) => {
    // YD19.3: tarih bitiş günü (teslim bekleyen iş o gün bitti); gun alanı geliş günü olarak kalır.
    const bGun = bitisGunu(s, baslangic);
    const eskiGun = Boolean(bugun && bGun && bGun !== bugun);
    return {
      id: s.id,
      siraNo: s.sira_no,
      kod: s.kod,
      gun: s.gun || null,
      eskiGun,
      eskiTarih: eskiGun ? kisaGunTarih(bGun) : "",
      ad: kimlik(s, adlar),
      tartim: tartimYazi(s.kap, s.kasa, s.kg),
      kg: kg(s.kg),
      hazir: Boolean(s.yag_kg),
      yagKg: s.yag_kg || null,
      ham: s,
    };
  });
  const ilkTeslim = teslimListe[0] || null;

  return {
    hatta,
    ...(veri?.goz ? { isler } : {}),
    siradaki,
    teslim: {
      toplam: teslimler.length,
      hazirSayi: hazirlar.length,
      yagBekleyenSayi: yagsizlar.length,
      ilk: ilkTeslim,
      liste: teslimListe,
    },
    bekleyenler,
    depoAcik: Boolean(ayar.stok_acik),
    kasaAcik: Boolean(ayar.kasa_acik && ayar.kasa_gunu),
    duraklama: Boolean(ayar.duraklama),
  };
}

/**
 * Bağlantı durumu rozeti metni ve "Tekrar gönder" düğmesi görünürlüğü.
 * YD17 (M2): bayatMetin verilirse (son başarılı liste okuması 30 sn'den eski; tazelik.js) rozet "Çevrimiçi" demez:
 * "● Bağlantı yok · son güncelleme SS:DD" yazar. Verilmezse bugünkü davranış.
 */
export function baglantiRozeti(cevrimici, bekleyenSayi, basarisiz, bayatMetin = null) {
  const n = Math.max(0, Math.floor(sayi(bekleyenSayi)));
  const bayat = typeof bayatMetin === "string" && bayatMetin.length > 0;
  const durum = cevrimici && !bayat ? "acik" : "kapali";
  const bas = bayat ? "● " + bayatMetin : cevrimici ? "● Çevrimiçi" : "● Çevrimdışı";
  let metin = bas;
  if (n > 0) {
    metin = bas + " · " + n + " kayıt gönderilmeyi bekliyor";
  }
  const tekrarGonder = n > 0 && Boolean(basarisiz || !cevrimici || bayat);
  return { durum, metin, bekleyen: n, tekrarGonder };
}

/** Kuyrukta aynı op_id zaten var mı? Aynı kayıt iki kez kuyruğa girmez. */
export function kuyruktaOpVarMi(liste, opId) {
  if (!opId || !Array.isArray(liste)) {
    return false;
  }
  return liste.some((x) => x && x.govde && x.govde.op_id === opId);
}

/** Çevrimdışıyken geri alma işlemi (cari/kasa geri alımını tetikleyebilir) için gösterilen sabit mesaj. */
export const GERI_CEVRIMDISI_MESAJI = "Geri alma için internet gerekli; bağlantı gelince tekrar deneyin";

/**
 * Mevcut Kuyruk sınıfına op_id korumalı ekleme (yalnız para tutmayan işlemler: başlat, bitti, yağ, yeni):
 * - islem.govde.op_id zaten varsa ASLA yeni kimlik üretilmez (aynı op_id korunur).
 * - Kuyrukta aynı op_id zaten varsa ikinci kez eklenmez.
 * - "geri" (teslim geri al / bitti geri al) cari ve kasa kayıtlarını da geri aldığı için kuyruğa GİRMEZ.
 */
export function kuyrugaGuvenliEkle(kuyruk, islem) {
  if (!kuyruk || !islem || !islem.govde) {
    return { eklendi: false, opId: null };
  }
  const yol = String(islem.yol || "");
  if (
    islem.tur === "geri" ||
    /\/geri$/.test(yol) ||
    islem.tur === "teslim" ||
    islem.tur === "masraf" ||
    islem.tur === "kasa" ||
    islem.tur === "cari"
  ) {
    return { eklendi: false, opId: null };
  }
  const mevcutOp = islem.govde.op_id || null;
  if (mevcutOp && kuyruktaOpVarMi(kuyruk.liste(), mevcutOp)) {
    return { eklendi: false, opId: mevcutOp };
  }
  const opId = kuyruk.ekle(islem);
  return { eklendi: true, opId };
}

/** Sunucu op_id tekrarı nedeniyle hata döndürdüğünde kullanıcıya gösterilen sabit mesaj. */
export const OP_TEKRAR_MESAJI = "Bu kayıt sunucuya daha önce ulaşmış olabilir; listeyi yenileyip kontrol edin";

/** Sunucu cevabı op_id tekrarı / çakışma hatası mı (ilk istek daha önce ulaşmış olabilir). */
export function opTekrarHatasiMi(cevap) {
  if (!cevap || cevap.status !== 409) {
    return false;
  }
  const body = cevap.body || {};
  const kod = String(body.hata || "").toUpperCase();
  if (kod === "OP_TEKRAR" || kod === "TEKRAR" || kod === "CAKISMA") {
    return true;
  }
  const metin = String(body.mesaj || "").toLocaleLowerCase("tr-TR");
  return /işlem kimliği|op_id|daha önce yazılmış|daha önce teslim|zaten teslim/.test(metin);
}

/**
 * Para kaydı (teslim/tahsilat, masraf) elle "Tekrar gönder" akışı.
 * Aynı govde ve aynı op_id değiştirilmeden gönderilir; arka planda otomatik çalışmaz.
 */
export async function paraTekrarGonder(bekleyen, gonder) {
  if (!bekleyen || !bekleyen.yol || !bekleyen.govde) {
    return { durum: "yok", silindi: false, yenile: false, mesaj: "" };
  }
  let cevap = null;
  try {
    cevap = await gonder(bekleyen.yol, bekleyen.govde);
  } catch {
    cevap = null;
  }
  if (!cevap) {
    return { durum: "ag", silindi: false, yenile: false, mesaj: "Bağlantı yok — kayıt gönderilmedi." };
  }
  if (cevap.status === 200 || cevap.status === 201) {
    return { durum: "tamam", silindi: true, yenile: true, mesaj: "", cevap };
  }
  if (opTekrarHatasiMi(cevap)) {
    return { durum: "tekrar", silindi: true, yenile: true, mesaj: OP_TEKRAR_MESAJI, cevap };
  }
  const sunucuMesaj = cevap.body && cevap.body.mesaj ? String(cevap.body.mesaj) : "Kayıt sunucu tarafından reddedildi (" + cevap.status + ").";
  return { durum: "hata", silindi: false, yenile: false, mesaj: sunucuMesaj, cevap };
}
