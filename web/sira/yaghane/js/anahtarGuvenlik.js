// YD17 (M5): fabrika anahtarı güvenliği — saf metinler ve karşılaştırmalar (DOM yok; Node'da tests/sira_web çalıştırır).
// - "Anahtarı bu cihazdan kaldır": onaylı; kaldırınca bu cihazda isimlerin okunamayacağı söylenir.
// - Çıkış: onay süresi dolunca "Çıkış iptal oldu, yeniden bas"; istek 5 sn'de kesilir; sonra giriş ekranında bilgi.
// - Yenileme: okunamaz olacak kayıtların SAYILARI ve anahtarlı cihazlar gösterilir, fabrika adı yazdırılarak ikinci onay
//   alınır (sunucu da aynı adı ister: PUT /anahtar fabrika_adi).

export const KALDIR_DUGME_METNI = "Anahtarı bu cihazdan kaldır";
export const KALDIR_ONAY_METNI = "Emin misin? Bu cihazda isimler okunamaz olur — Kaldır";
export const KALDIR_SONUC_METNI =
  "Fabrika anahtarı bu cihazdan kaldırıldı. Bu cihazda müşteri ve üretici isimleri artık okunamaz; geri getirmek için parolayı ya da kurtarma kartını yeniden gir.";
export const ONAY_SURE_MS = 8000;

export const CIKIS_IPTAL_METNI = "Çıkış iptal oldu, yeniden bas.";
export const CIKIS_ZAMAN_ASIMI_MS = 5000;
/** sessionStorage anahtarı: "zd_" önekli olduğu için cikisYap'ın "zs_" temizliğinde silinmez; giriş ekranı okuyup siler. */
export const CIKIS_BILGI_ANAHTARI = "zd_cikis_bilgi";
export const CIKIS_ANAHTAR_SILINDI_METNI = "Çıkış yapıldı. Fabrika anahtarı bu cihazdan silindi.";
export const CIKIS_METNI = "Çıkış yapıldı.";

/** Çıkıştan sonra giriş ekranında gösterilecek bilgi: anahtar bu cihazda idiyse silindiği açıkça söylenir. */
export function cikisBilgisi(anahtarVardi) {
  return anahtarVardi ? CIKIS_ANAHTAR_SILINDI_METNI : CIKIS_METNI;
}

/** Fabrika adı onayı (sunucudaki fabrikaAdiEsitMi ile aynı kural): boşluklar sadeleşir, Türkçe büyük/küçük harf ayırt edilmez. */
export function fabrikaAdiEsitMi(yazilan, ad) {
  const sade = (x) => String(x || "").normalize("NFC").replace(/\s+/g, " ").trim().toLocaleLowerCase("tr");
  return typeof yazilan === "string" && sade(yazilan) !== "" && sade(yazilan) === sade(ad);
}

const ETIKETLER = [
  ["uretici", "üretici kaydı"],
  ["cari", "cari satırı"],
  ["kasa", "kasa satırı"],
  ["arac", "kayıtlı araç"],
  ["personel", "personel kaydı"],
];

/** GET /anahtar/etki sayıları → ["12 üretici kaydı", ...]. Göçü olmayan (null) kalem yazılmaz. */
export function etkiSatirlari(sayilar) {
  const s = sayilar || {};
  const out = [];
  for (const [k, ad] of ETIKETLER) {
    if (s[k] === null || s[k] === undefined) {
      continue;
    }
    out.push(Number(s[k]).toLocaleString("tr-TR") + " " + ad);
  }
  return out;
}

const ROL_ADI = { ofis: "ofis", kantar: "kantar", dolum: "dolum (yağcı)", havuz: "havuz", tv: "TV" };

/** "Ofis tableti · kantar" */
export function cihazSatiri(c) {
  return String((c && c.ad) || "Adsız cihaz") + " · " + (ROL_ADI[c && c.rol] || String((c && c.rol) || ""));
}

export function yenileOnayEtiketi(fabrikaAd) {
  return "Onaylamak için fabrika adını aynen yazın: " + fabrikaAd;
}
