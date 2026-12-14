// YD9-A — Otomatik hata bildirimi (ofis, panel, havuzcu, istasyon, tv). Tek ortak modül; ortak.js'teki api() de kullanır.
// Gönderilen alanlar YALNIZ: sürüm, sayfa adı, görünüm, hata türü, temizlenmiş kısa mesaj (en çok 200), dosya:satır,
// tarayıcı ailesi ve sürümü, API uç adı ve HTTP kodu. Ad, plaka, telefon, tutar, token ve şifreli veri ASLA gitmez.
// Temizleme kuralları sunucudaki cloud/zeytin-sira/src/hata.mjs ile aynıdır; sunucu temizliği ikinci kez yapar.
// Ağ hatası (internet yok) olağan durumdur, gönderilmez. 4xx gönderilmez. Aynı hata sayfa başına bir kez, en çok 20.
import { SURUM } from "./surum.js";

export const MESAJ_EN_COK = 200;
export const SAYFA_GONDERIM_EN_COK = 20;
const YER = "…";


// Ad soyad gibi özel adlar: tırnaksız düz ad da sızmasın diye büyük harfle başlayan ya da tamamı büyük harf olan her
// kelime, bilinen JS / tarayıcı hata kelimeleri dışında "…" olur. Küçük harfli kelimeler (motor mesajları) kalır.
const IZINLI_BUYUK = new Set(("Cannot Failed Unexpected Uncaught Unhandled Error TypeError ReferenceError SyntaxError " +
  "RangeError EvalError URIError AggregateError DOMException NetworkError AbortError NotAllowedError NotFoundError " +
  "NotReadableError NotSupportedError SecurityError QuotaExceededError InvalidStateError TimeoutError Load Script " +
  "Maximum Invalid Illegal Assignment Object Array Promise Network Request Response The Unable Permission Service " +
  "Worker ServiceWorker Function Property Value Fetch Document Window Navigator Undefined Null Infinity Importing " +
  "Module Expected Missing BarcodeDetector WakeLock Notification Storage Cache Blob File Reading " +
  "Ad Tutar Telefon Plaka Sıra Kod Sunucu Kasa Kayıt Hata Bağlantı Yağ Üretici Cari Teslim Ayar Oturum TL " +
  "GET POST PUT DELETE PATCH JSON API URL HTTP HTTPS HTML CSS DOM SQL ID OK NaN TV SMS QR CSP CORS UTF").split(" "));

function adlariAt(metin) {
  const m = metin.replace(/\p{L}[\p{L}\p{N}_]*/gu, (k) => (/^\p{Lu}/u.test(k) && !IZINLI_BUYUK.has(k) ? YER : k));
  return m.replace(/…(?:\s*…)+/g, YER);
}
function urlParcalariniAt(metin) {
  return metin.replace(/((?:[a-z][a-z0-9+.-]*:\/\/|\/)[^\s?#"'`<>]*)[?#][^\s"'`<>]*/gi, "$1");
}

/** Mesajı temizler (sunucudaki mesajTemizle ile aynı kurallar). */
export function mesajTemizle(ham) {
  let m = typeof ham === "string" ? ham : String(ham === undefined || ham === null ? "" : ham);
  m = m.slice(0, 2000);
  m = urlParcalariniAt(m);
  m = m.replace(/zd-kart:[0-9]+:[A-Za-z0-9_-]+/gi, YER);
  m = m.replace(/[^\s@"'`<>]+@[^\s@"'`<>]+\.[a-z]{2,}/gi, YER);
  m = m.replace(/"[^"]*"|'[^']*'|`[^`]*`|“[^”]*”|‘[^’]*’|«[^»]*»/g, YER);
  m = m.replace(/(?:\+?90[\s.-]?)?\(?0?5[0-9]{2}\)?[\s.-]?[0-9]{3}[\s.-]?[0-9]{2}[\s.-]?[0-9]{2}/g, YER);
  m = m.replace(/(?<![A-Za-z0-9_-])[A-Za-z0-9_-]{22,}(?![A-Za-z0-9_-])/g, YER);
  m = m.replace(/[0-9]{4,}/g, YER);
  m = adlariAt(m);
  m = m.replace(/\s+/g, " ").trim();
  if (m.length > MESAJ_EN_COK) {
    m = m.slice(0, MESAJ_EN_COK - 1) + YER;
  }
  return m;
}

/** "dosya:satır:sütun" — yalnız dosya adı. Uymazsa null. */
export function yerTemizle(ham) {
  if (typeof ham !== "string" || ham === "") {
    return null;
  }
  const parcalar = /^(.*?)(?::([0-9]{1,6}))?(?::([0-9]{1,6}))?$/.exec(ham.slice(0, 400).trim());
  if (!parcalar) {
    return null;
  }
  const yol = parcalar[1].split(/[?#]/)[0];
  const ad = yol.split("/").pop();
  if (!/^[A-Za-z0-9._-]{1,60}$/.test(ad)) {
    return null;
  }
  let yer = ad;
  if (parcalar[2]) {
    yer += ":" + parcalar[2];
  }
  if (parcalar[3]) {
    yer += ":" + parcalar[3];
  }
  return yer.slice(0, 80);
}

/** API uç adı: yalnız yol; sayısal kimlik ":id", uzun parça ":t". */
export function ucTemizle(ham) {
  if (typeof ham !== "string") {
    return null;
  }
  const yol = ham.split(/[?#]/)[0];
  if (!yol.startsWith("/api/")) {
    return null;
  }
  const parcalar = yol.split("/").map((p) => {
    if (/^[0-9]+$/.test(p)) {
      return ":id";
    }
    if (p.length > 16 || !/^[a-z0-9_-]*$/.test(p)) {
      return ":t";
    }
    return p;
  });
  return parcalar.join("/").slice(0, 60);
}

/** Tarayıcı ailesi ve ana sürümü. */
export function tarayiciKisa(ua) {
  if (typeof ua !== "string") {
    return null;
  }
  const kurallar = [
    ["Samsung", /SamsungBrowser\/([0-9]{1,4})/],
    ["Edge", /Edg(?:e|A|iOS)?\/([0-9]{1,4})/],
    ["Firefox", /(?:Firefox|FxiOS)\/([0-9]{1,4})/],
    ["Chrome", /(?:Chrome|CriOS)\/([0-9]{1,4})/],
    ["Safari", /Version\/([0-9]{1,4}).*Safari\//],
  ];
  for (const [ad, desen] of kurallar) {
    const m = desen.exec(ua);
    if (m) {
      return ad + " " + m[1];
    }
  }
  return "Diger";
}

/** Yığın metninden ilk "dosya.js:satır:sütun". */
export function yigindanYer(yigin) {
  const m = /([^\s()@]+\.m?js):([0-9]{1,6}):([0-9]{1,6})/.exec(String(yigin || ""));
  return m ? yerTemizle(m[1] + ":" + m[2] + ":" + m[3]) : null;
}

/**
 * Sayfa adı ve görünüm. yol: location.pathname; kok / govde: <html> ve <body> sınıf listesi (contains olan nesne).
 * ofis.html eski görünüm → ofis/eski; yeni görünüm → panel/yeni (saha modu: panel/saha); havuzcu.html → havuzcu
 * (istasyon ekranı açıkken istasyon); tv.html → tv.
 */
export function sayfaBilgisi(yol, kok, govde) {
  const p = String(yol || "");
  if (p.endsWith("/tv.html")) {
    return { sayfa: "tv", gorunum: null };
  }
  if (p.endsWith("/havuzcu.html")) {
    return { sayfa: govde && govde.contains("istasyon-acik") ? "istasyon" : "havuzcu", gorunum: null };
  }
  if (kok && kok.contains("yeni-panel")) {
    return { sayfa: "panel", gorunum: kok.contains("saha-modu") ? "saha" : "yeni" };
  }
  return { sayfa: "ofis", gorunum: "eski" };
}

/** Bu tarayıcıdaki sayfa bilgisi (Node'da ofis/eski). */
export function buSayfa() {
  if (typeof document === "undefined" || typeof location === "undefined") {
    return { sayfa: "ofis", gorunum: "eski" };
  }
  return sayfaBilgisi(location.pathname, document.documentElement.classList, document.body ? document.body.classList : null);
}

/** Gönderilecek gövde: yalnız beyaz listedeki alanlar, temizlenmiş. Mesaj boşsa null. */
export function hataGovdesi(tur, mesaj, yer, ek, bilgi, ua) {
  const temiz = mesajTemizle(mesaj);
  if (temiz === "") {
    return null;
  }
  const govde = {
    surum: SURUM,
    sayfa: bilgi.sayfa,
    gorunum: bilgi.gorunum,
    tur,
    mesaj: temiz,
    yer: yerTemizle(yer),
    tarayici: tarayiciKisa(ua),
  };
  if (ek && ek.uc) {
    govde.uc = ucTemizle(ek.uc);
  }
  if (ek && Number.isInteger(ek.http)) {
    govde.http = ek.http;
  }
  return govde;
}

const gonderilen = new Set();
let gonderimSayisi = 0;
let kapali = false;

/** Yalnız testler için. */
export function hataDurumunuSifirla() {
  gonderilen.clear();
  gonderimSayisi = 0;
  kapali = false;
}

/** Hata gönder (aynı imza bir kez, sayfa başına en çok 20). Gönderim hatası bildirilmez; 503 (göç yok) susturur. */
export function hataGonder(tur, mesaj, yer, ek, gonder) {
  if (kapali || gonderimSayisi >= SAYFA_GONDERIM_EN_COK) {
    return null;
  }
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  const govde = hataGovdesi(tur, mesaj, yer, ek, buSayfa(), ua);
  if (!govde) {
    return null;
  }
  const imza = [govde.sayfa, govde.tur, govde.mesaj, govde.yer || ""].join("|");
  if (gonderilen.has(imza)) {
    return null;
  }
  gonderilen.add(imza);
  gonderimSayisi++;
  const cagri = gonder || varsayilanGonder;
  return Promise.resolve()
    .then(() => cagri(govde))
    .then((durum) => {
      if (durum === 503) {
        kapali = true;
      }
      return durum;
    })
    .catch(() => null);
}

async function varsayilanGonder(govde) {
  if (typeof fetch !== "function") {
    return null;
  }
  const r = await fetch("/api/yaghane/hata", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(govde),
    keepalive: true,
  });
  return r.status;
}

/** ortak.js api(): 5xx ya da JSON olmayan beklenmedik cevap. Ağ reddi ve 4xx buraya gelmez. */
export function apiHatasi(yol, durum, beklenmedik) {
  if (String(yol || "").startsWith("/api/yaghane/hata")) {
    return null;
  }
  if (beklenmedik) {
    return hataGonder("cevap", "Beklenmeyen cevap " + durum, null, { uc: yol, http: durum });
  }
  return hataGonder("api", "Sunucu hatası " + durum, null, { uc: yol, http: durum });
}

let kuruldu = false;

/** Tarayıcıda yakalayıcıları bir kez kurar (modül yüklenince). */
export function hataBildirKur(pencere) {
  if (kuruldu || !pencere || typeof pencere.addEventListener !== "function") {
    return;
  }
  kuruldu = true;
  pencere.addEventListener("error", (olay) => {
    if (!olay || !olay.message) {
      return;
    }
    const yer = olay.filename ? olay.filename + ":" + (olay.lineno || 0) + ":" + (olay.colno || 0) : null;
    hataGonder("hata", olay.message, yer || (olay.error && yigindanYer(olay.error.stack)));
  });
  pencere.addEventListener("unhandledrejection", (olay) => {
    const sebep = olay ? olay.reason : null;
    const mesaj = sebep instanceof Error ? sebep.name + ": " + sebep.message : String(sebep);
    hataGonder("soz", mesaj, sebep && sebep.stack ? yigindanYer(sebep.stack) : null);
  });
}

if (typeof window !== "undefined") {
  hataBildirKur(window);
}
