// YD17 (M2): Panelin gösterdiği listenin tazeliği ve hat düğmelerinin (Başlat / Bitti) kilidi.
// - Bağlantı rozeti navigator.onLine'a değil, son BAŞARILI /gun okumasına bağlıdır: 30 sn'den eskiyse liste bayattır,
//   "Bağlantı yok · son güncelleme SS.DD" yazılır ve Başlat / Bitti pasif olur (neden yazılı). Okuma gelince kendiliğinden düzelir.
// - Başlat / Bitti'den sonra hat düğmeleri HAT_KILIT_MS kilitlidir: yeniden çizilen listede sıradakinin düğmesi parmağın
//   altına gelse de çift dokunuş ikinci kişiyi başlatmaz.
// Saf hesaplar (listeBayatMi, bayatMetni, hatDugmeDurumu) DOM'suz test edilir; durum bu modülde tek yerde tutulur.

export const BAYAT_ESIK_MS = 30 * 1000;
export const HAT_KILIT_MS = 700;
export const BAYAT_NEDEN = "Liste sunucudan yenilenemiyor; Başlat ve Bitti, liste yenilenene kadar kapalı.";
export const KILIT_NEDEN = "Az önce işlem yapıldı; çift dokunuş olmasın diye düğmeler kısa süre kapalı.";

const tz = { gozDuzenleniyor: false, sonOkuma: 0, kilitBitis: 0 };

function saatYaz(ms) {
  return new Date(Number(ms)).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });
}

/** Son başarılı okumadan bu yana esik'ten fazla geçtiyse true. Hiç okuma yoksa (sayfa açılıyor) bayat sayılmaz. */
export function listeBayatMi(sonOkuma, simdi, esik = BAYAT_ESIK_MS) {
  const son = Number(sonOkuma) || 0;
  if (son <= 0) {
    return false;
  }
  return Number(simdi) - son > esik;
}

/** "Bağlantı yok · son güncelleme 21:47" */
export function bayatMetni(sonOkuma) {
  return "Bağlantı yok · son güncelleme " + saatYaz(sonOkuma);
}

/**
 * YD19.1: "Bağlantı yok" bandının metni. YD19 çevrimdışı satırı görünürken "" (aynı şey iki kez söylenmez;
 * "Başlat/Bitti kapalı" bilgisi o satıra taşınır). Satır yokken (saha, satır kurulmamış) eski bant aynen çalışır.
 */
export function baglantiBandiMetni(bayatMetin, cevrimdisiSatiriVar) {
  if (!bayatMetin || cevrimdisiSatiriVar) {
    return "";
  }
  return bayatMetin + " — " + BAYAT_NEDEN;
}

/** Hat düğmeleri pasif mi ve neden. {pasif, neden, bayat}. Bayatlık kilitten önce gelir (nedeni daha önemli). */
export function hatDugmeDurumu({ sonOkuma, simdi, kilitBitis }) {
  if (listeBayatMi(sonOkuma, simdi)) {
    return { pasif: true, neden: BAYAT_NEDEN, bayat: true };
  }
  if (Number(kilitBitis) > Number(simdi)) {
    return { pasif: true, neden: KILIT_NEDEN, bayat: false };
  }
  return { pasif: false, neden: "", bayat: false };
}

// ---------------------------------------------------------------- modül durumu (panel)

/** Başarılı /gun okumasında çağrılır. */
export function okumaBasarili(simdi = Date.now()) {
  tz.sonOkuma = Number(simdi);
}

export function sonOkuma() {
  return tz.sonOkuma;
}

/** Bayatsa rozet / bant metni, değilse null. */
export function bayatsaMetin(simdi = Date.now()) {
  return listeBayatMi(tz.sonOkuma, simdi) ? bayatMetni(tz.sonOkuma) : null;
}

/** Başlat / Bitti gönderilirken ve cevap gelince çağrılır; süre her çağrıda yeniden başlar. */
export function hatKilitle(simdi = Date.now()) {
  tz.kilitBitis = Number(simdi) + HAT_KILIT_MS;
  if (typeof setTimeout === "function") {
    setTimeout(() => hatDugmeleriniGuncelle(), HAT_KILIT_MS + 50);
  }
}

export function gozDuzenlemeKilidi(acik) {
  if (tz.gozDuzenleniyor === acik) {
    return;
  }
  tz.gozDuzenleniyor = acik;
  if (!acik) {
    hatKilitle();
  }
  hatDugmeleriniGuncelle();
}

export function hatDurumuSimdi(simdi = Date.now()) {
  if (tz.gozDuzenleniyor) {
    return { pasif: true, neden: "Önce göz seçimini tamamlayın.", bayat: false };
  }
  return hatDugmeDurumu({ sonOkuma: tz.sonOkuma, simdi, kilitBitis: tz.kilitBitis });
}

function uygula(b, h) {
  b.disabled = h.pasif;
  if (h.pasif) {
    b.title = h.neden;
    b.setAttribute("aria-disabled", "true");
  } else {
    b.removeAttribute("title");
    b.removeAttribute("aria-disabled");
  }
}

/** Yeni çizilen Başlat / Bitti düğmesini işaretler ve o anki duruma göre pasif yapar. Düğmeyi geri verir. */
export function hatDugmesi(b) {
  b.dataset.hatDugme = "1";
  uygula(b, hatDurumuSimdi());
  return b;
}

/** Sayfadaki bütün hat düğmelerini o anki duruma getirir (yeniden çizim olmadan). */
export function hatDugmeleriniGuncelle(kok) {
  const yer = kok || (typeof document !== "undefined" ? document : null);
  if (!yer || !yer.querySelectorAll) {
    return;
  }
  const h = hatDurumuSimdi();
  for (const b of yer.querySelectorAll('[data-hat-dugme="1"]')) {
    if (b.dataset.gonderiliyor === "1") {
      continue;
    }
    uygula(b, h);
  }
}

/** Testler için durumu sıfırlar. */
export function tazelikSifirla() {
  tz.gozDuzenleniyor = false;
  tz.sonOkuma = 0;
  tz.kilitBitis = 0;
}
