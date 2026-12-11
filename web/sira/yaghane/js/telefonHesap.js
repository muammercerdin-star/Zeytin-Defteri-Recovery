// YD2 — Üretici kartında telefon (Karar A1): saf hesaplar; DOM, depolama ve ağ yok.
// Numara yalnız çiftçinin AÇIK ONAYIYLA, üretici kartının fabrika anahtarıyla şifreli veri nesnesine yazılır:
// {..., tel: "905321112233", tel_onay: <onay zamanı ms>}. Onay yoksa nesneye tel YAZILMAZ ve istek gönderilmez.
// Sunucu ne numarayı ne onayın varlığını düz görür. Ekranda numara hep maskelidir ("0532 *** ** 33"); tam numara
// yalnız "Ara" / "SMS" anında tel: / sms: adresine yazılır. Telefonla arama yalnız tarayıcıda, çözülmüş veride yapılır.
import { telefonDuzelt } from "./telefon.js";

/** Şifreli nesne (düz JSON) üst sınırı: cari.js'teki URETICI_EN_COK_BAYT ile aynı. */
const URETICI_EN_COK_BAYT = 980;
const utf8Boyut = (metin) => new TextEncoder().encode(metin).length;

/** Ayarlar'daki "Pasif üreticilerin telefonlarını temizle" seçenekleri (gün) ve varsayılanı. */
export const PASIF_GUNLERI = [90, 180, 365];
export const PASIF_VARSAYILAN = 180;
const GUN_MS = 86400000;

let telAramaAcik = false;

/** Özellik açık mı (ureticiTelefon.js ayarı okuyup bildirir). Kapalıyken telefonla arama yapılmaz. */
export function telAramasiAyarla(acik) {
  telAramaAcik = Boolean(acik);
}

/** Saklanan biçim: "90" + 10 hane, 5 ile başlar (telefon.js telefonDuzelt çıktısı). */
export function telGecerli(tel) {
  return typeof tel === "string" && /^905[0-9]{9}$/.test(tel);
}

/** Onay zamanı: pozitif tamsayı (ms). */
function onayGecerli(onay) {
  return Number.isInteger(onay) && onay > 0;
}

/**
 * Çözülmüş nesneden telefon alanları: tel ve tel_onay ikisi de geçerliyse {tel, tel_onay}, değilse {} (alan oluşmaz).
 * Onaysız numara yok sayılır.
 */
export function telAlanlari(n) {
  if (!n || !telGecerli(n.tel) || !onayGecerli(n.tel_onay)) {
    return {};
  }
  return { tel: n.tel, tel_onay: n.tel_onay };
}

/** "905321112233" → "0532 *** ** 33"; geçersizse "". */
export function telefonMaskele(tel) {
  if (!telGecerli(tel)) {
    return "";
  }
  return "0" + tel.slice(2, 5) + " *** ** " + tel.slice(-2);
}

/** "Ara" anındaki adres: "tel:+905321112233"; geçersizse null. */
export function araAdresi(tel) {
  return telGecerli(tel) ? "tel:+" + tel : null;
}

/** "SMS" anındaki adres: "sms:+905321112233"; geçersizse null. */
export function smsAdresi(tel) {
  return telGecerli(tel) ? "sms:+" + tel : null;
}

/** Telefonla birlikte sınırı aşınca gösterilen uyarı: hiçbir alan sessizce kısaltılmaz, kayıt yapılmaz. */
export const SIGMIYOR_UYARISI = "Not çok uzun; telefonla birlikte sığmıyor. Notu kısaltın ya da telefonu silin.";

/** Nesne (düz JSON) 980 bayt sınırında mı. */
export function sigarMi(nesne) {
  return utf8Boyut(JSON.stringify(nesne)) <= URETICI_EN_COK_BAYT;
}

/**
 * Kartın güncel (çözülmüş) nesnesine telefon yazar. onay false ise numara nesneye YAZILMAZ: {hata} döner ve çağıran
 * hiçbir istek göndermez. Diğer alanlar (ad, köy, not, araçlar) aynen kalır; telefonla birlikte 980 baytı aşarsa
 * hiçbir şey kısaltılmaz, {hata: SIGMIYOR_UYARISI} döner. simdi: onay zamanı (ms).
 */
export function telKaydi(nesne, telMetni, onay, simdi) {
  if (onay !== true) {
    return { hata: "Çiftçinin onayı işaretli değil; numara kaydedilmez." };
  }
  const tel = telefonDuzelt(telMetni);
  if (!tel) {
    return { hata: "Telefon numarası geçersiz (örn. 0532 111 22 33)." };
  }
  const zaman = Math.round(Number(simdi));
  if (!onayGecerli(zaman)) {
    return { hata: "Onay zamanı geçersiz." };
  }
  const yeni = { ...(nesne || {}), tel, tel_onay: zaman };
  if (!sigarMi(yeni)) {
    return { hata: SIGMIYOR_UYARISI };
  }
  return { nesne: yeni };
}

/** "Telefonu sil": tel ve tel_onay çıkarılmış kopya; diğer alanlar aynen. */
export function telSil(nesne) {
  const yeni = { ...(nesne || {}) };
  delete yeni.tel;
  delete yeni.tel_onay;
  return yeni;
}

/**
 * Not / plaka yazımında kayıt ureticiKaydi ile baştan kurulur ({nesne} | {hata}); bu, mevcut kayıttaki tel ve
 * tel_onay'ı kayit.nesne'ye taşır (yerinde) ve kayit'i döndürür. Eski kayıtta geçerli telefon yoksa hiçbir alan
 * oluşturmaz (telefonsuz kayıt bugünkü gibi). Telefonla birlikte 980 baytı aşarsa NOT KISALTILMAZ: nesne telefonsuz
 * hâline döner ve kayit.hata = SIGMIYOR_UYARISI olur; çağıran (kasa.js) hata varsa kaydetmez ve uyarıyı gösterir.
 */
export function telefonuKoru(kayit, eski) {
  if (!kayit || kayit.hata || !kayit.nesne || typeof kayit.nesne !== "object") {
    return kayit;
  }
  const alanlar = telAlanlari(eski);
  if (!alanlar.tel) {
    return kayit;
  }
  const yeni = { ...kayit.nesne, tel: alanlar.tel, tel_onay: alanlar.tel_onay };
  if (!sigarMi(yeni)) {
    kayit.hata = SIGMIYOR_UYARISI;
    return kayit;
  }
  kayit.nesne = yeni;
  return kayit;
}

/** Aramadaki rakamları saklanan biçimin son 10 hanesiyle karşılaştırılabilir yapar; telefon araması değilse null. */
export function telAramaAnahtari(aranan) {
  const metin = String(aranan || "").trim();
  if (!/^[+0-9\s().-]+$/.test(metin)) {
    return null;
  }
  let rakam = metin.replace(/\D/g, "");
  if (rakam.startsWith("90") && rakam.length >= 4 && rakam[2] === "5") {
    rakam = rakam.slice(2);
  }
  if (rakam.startsWith("0")) {
    rakam = rakam.slice(1);
  }
  return rakam.length >= 3 ? rakam : null;
}

/**
 * İstemci tarafı telefon araması (yalnız çözülmüş veride; sunucuya hiçbir şey gitmez). Özellik kapalıysa ya da arama
 * telefon biçiminde değilse null (cari.js ureticiAra bugünkü gibi ad/köy araması yapar).
 */
export function telefonAramasi(ureticiler, aranan) {
  if (!telAramaAcik) {
    return null;
  }
  const anahtar = telAramaAnahtari(aranan);
  if (!anahtar) {
    return null;
  }
  return (ureticiler || []).filter((u) => telGecerli(u.tel) && u.tel.slice(2).includes(anahtar));
}

/** Üreticinin son işlem zamanı: kart oluşturma, silinmemiş cari hareketleri ve araç (kantar) zamanlarının en büyüğü. */
export function sonIslemZamani(u, hareketler) {
  let son = Number(u.olusturma) || 0;
  for (const h of hareketler || []) {
    if (Number(h.uretici_id) === Number(u.id) && Number(h.silindi) !== 1) {
      son = Math.max(son, Number(h.zaman) || 0);
    }
  }
  for (const a of Array.isArray(u.araclar) ? u.araclar : []) {
    son = Math.max(son, Number(a.son_zaman) || 0);
  }
  return son;
}

/** Telefonu kayıtlı olup son `gun` gündür işlemi olmayan üreticiler (tarayıcıda toplu temizlik için). */
export function pasifUreticiler(ureticiler, hareketler, gun, simdi) {
  const sinir = Number(simdi) - Number(gun) * GUN_MS;
  return (ureticiler || []).filter((u) => telGecerli(u.tel) && sonIslemZamani(u, hareketler) < sinir);
}
