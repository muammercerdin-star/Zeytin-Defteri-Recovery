// YD9-A — Ekran hata bildirimi (docs/yaghane-mimari.md → "Uzaktan destek (YD9)").
// Ekranlar (ofis, panel, havuzcu, istasyon, tv) hatalarını isimsiz gönderir; sunucu temizliği İKİNCİ KEZ yapar.
// Yazılan alanlar yalnız: sürüm, sayfa, görünüm, rol, tür, temizlenmiş kısa mesaj, dosya:satır, tarayıcı ailesi,
// uç adı ve HTTP kodu. Kullanıcı adı, IP, ad, plaka, telefon, tutar, token ve şifreli veri yazılmaz.
// Temizleme kuralları web/sira/yaghane/js/hataBildir.js ile aynıdır; ikisi aynı vektörlerle sınanır
// (tests/sira_web/hata-vektorleri.json).
import { sha256 } from "./guvenlik.mjs";
import { gecerliArizaKodu } from "./hataKodlari.mjs";
import { sutunVar } from "./sema.mjs";
import { DAKIKA, GUN_MS, yaghaneGunu } from "./zaman.mjs";

export const MESAJ_EN_COK = 200;
export const NOT_EN_COK = 200;
export const CEVAP_EN_COK = 500;
export const HATA_GUNLUK_SATIR = 200;
export const HATA_OMRU_MS = 14 * GUN_MS;
export const HATA_ARTISI_PENCERE_MS = 15 * DAKIKA;
export const HATA_ARTISI_ESIK = 5;

let hataBildirimKancasi = null;

/** YD18 (D4): 15 dakikada >= 5 yeni hata imzasında Telegram uyarısı için kanca. */
export function hataBildirimBagla(fn) {
  hataBildirimKancasi = typeof fn === "function" ? fn : null;
}
export const SAYFALAR = ["ofis", "panel", "havuzcu", "istasyon", "tv"];
export const GORUNUMLER = ["eski", "yeni", "saha"];
export const TURLER = ["hata", "soz", "api", "cevap"];
export const SURUM_DESENI = /^zs-[0-9]{1,4}$/;
const HATA_GOVDE_SINIRI = 2048;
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
  const m = metin.replace(/\b[BKYEAVMCSL]-[0-9]{3}\b|\p{L}[\p{L}\p{N}_]*/gu, (k) => {
    if (/^[BKYEAVMCSL]-[0-9]{3}$/.test(k)) {
      return k;
    }
    return /^\p{Lu}/u.test(k) && !IZINLI_BUYUK.has(k) ? YER : k;
  });
  return m.replace(/…(?:\s*…)+/g, YER);
}
/** URL ve yolların "?" ve "#" parçalarını atar (sorgu ve parça kişisel veri taşıyabilir: #anahtar=, ?t=). */
function urlParcalariniAt(metin) {
  return metin.replace(/((?:[a-z][a-z0-9+.-]*:\/\/|\/)[^\s?#"'`<>]*)[?#][^\s"'`<>]*/gi, "$1");
}

/**
 * Hata mesajını temizler: URL'lerin ? ve # parçaları atılır; e-posta, tırnak içindeki metinler, telefon, 22 ve daha
 * uzun karakterlik token / şifreli veri desenleri ve 4+ haneli sayılar "…" olur; boşluklar sadeleşir; en çok 200 karakter.
 */
export function mesajTemizle(ham) {
  let m = typeof ham === "string" ? ham : String(ham === undefined || ham === null ? "" : ham);
  m = m.slice(0, 2000);
  m = urlParcalariniAt(m);
  m = m.replace(/[^\s@"'`<>]+@[^\s@"'`<>]+\.[a-z]{2,}/gi, YER);
  m = m.replace(/"[^"]*"|'[^']*'|`[^`]*`|“[^”]*”|‘[^’]*’|«[^»]*»/g, YER);
  m = m.replace(/(?:\+?90[\s.-]?)?\(?0?5[0-9]{2}\)?[\s.-]?[0-9]{3}[\s.-]?[0-9]{2}[\s.-]?[0-9]{2}/g, YER);
  m = m.replace(/zd-kart:[0-9]+:[A-Za-z0-9_-]+/gi, YER);
  m = m.replace(/(?<![A-Za-z0-9_-])[A-Za-z0-9_-]{22,}(?![A-Za-z0-9_-])/g, YER);
  m = m.replace(/[0-9]{4,}/g, YER);
  m = adlariAt(m);
  m = m.replace(/\s+/g, " ").trim();
  if (m.length > MESAJ_EN_COK) {
    m = m.slice(0, MESAJ_EN_COK - 1) + YER;
  }
  return m;
}

/**
 * YD18 (D3): Kâtip notu (≤ 200) ve destek cevabı (≤ 500) temizliği.
 * URL ?/# parçaları, zd-kart belirteci, e-posta, tırnak içi metin, telefon, plaka, 22+ karakterlik token/şifreli veri
 * ve 4+ haneli sayılar "…" olur; Türkçe cümle başı kelimeleri bozulmaz. İstemcide ve sunucuda aynı kuralla çalışır.
 */
export function notTemizle(ham, sinir = NOT_EN_COK) {
  let m = typeof ham === "string" ? ham : String(ham === undefined || ham === null ? "" : ham);
  m = m.slice(0, 2000);
  m = urlParcalariniAt(m);
  m = m.replace(/zd-kart:[0-9]+:[A-Za-z0-9_-]+/gi, YER);
  m = m.replace(/[^\s@"'`<>]+@[^\s@"'`<>]+\.[a-z]{2,}/gi, YER);
  m = m.replace(/"[^"]*"|'[^']*'|`[^`]*`|“[^”]*”|‘[^’]*’|«[^»]*»/g, YER);
  m = m.replace(/(?:\+?90[\s.-]?)?\(?0?5[0-9]{2}\)?[\s.-]?[0-9]{3}[\s.-]?[0-9]{2}[\s.-]?[0-9]{2}/g, YER);
  m = m.replace(/\b(?:0[1-9]|[1-7][0-9]|8[01])\s+[A-Za-zÇĞİÖŞÜçğıöşü]{1,3}\s+[0-9]{2,4}\b/g, YER);
  m = m.replace(/(?<![A-Za-z0-9_-])[A-Za-z0-9_-]{22,}(?![A-Za-z0-9_-])/g, YER);
  m = m.replace(/[0-9]{4,}/g, YER);
  m = m.replace(/\s+/g, " ").trim();
  const ust = Number.isInteger(sinir) && sinir > 1 ? sinir : NOT_EN_COK;
  if (m.length > ust) {
    m = m.slice(0, ust - 1) + YER;
  }
  return m;
}

/** "dosya:satır" — yalnız dosyanın adı (yol, sorgu ve parça atılır) ve satır/sütun sayıları. Uymazsa null. */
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

/** API uç adı: yalnız yol; sayısal kimlikler ":id", uzun parçalar ":t" olur. "/api/" ile başlamazsa null. */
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

/** Tarayıcı ailesi ve ana sürümü ("Chrome 131", "Firefox 133", "Safari 17", "Samsung 26"). */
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

/** Gelen tarayıcı alanı: yalnız "Aile 123" biçimi. */
function tarayiciAlani(deger) {
  if (typeof deger !== "string") {
    return null;
  }
  return /^(Samsung|Edge|Firefox|Chrome|Safari|Diger)( [0-9]{1,4})?$/.test(deger) ? deger : null;
}

function listedenAl(deger, liste) {
  return liste.includes(deger) ? deger : null;
}

/**
 * Gövdeyi beyaz listeye göre okur ve temizler. Fazla alanlar yok sayılır. Sayfa, tür ya da mesaj yoksa null.
 * Saf; testte doğrudan sınanır.
 */
export function hataSatiri(veri) {
  if (!veri || typeof veri !== "object") {
    return null;
  }
  const sayfa = listedenAl(veri.sayfa, SAYFALAR);
  const tur = listedenAl(veri.tur, TURLER);
  const mesaj = mesajTemizle(veri.mesaj);
  if (!sayfa || !tur || mesaj === "") {
    return null;
  }
  const http = Number.isInteger(veri.http) && veri.http >= 0 && veri.http <= 599 ? veri.http : null;
  const arizaKodu = gecerliArizaKodu(veri.ariza_kodu) ? veri.ariza_kodu : null;
  return {
    sayfa,
    tur,
    mesaj,
    gorunum: listedenAl(veri.gorunum, GORUNUMLER),
    yer: yerTemizle(veri.yer),
    tarayici: tarayiciAlani(veri.tarayici),
    surum: typeof veri.surum === "string" && SURUM_DESENI.test(veri.surum) ? veri.surum : null,
    uc: ucTemizle(veri.uc),
    http,
    ariza_kodu: arizaKodu,
  };
}

/** İmza: aynı sayfa + tür + mesaj + dosya:satır günde tek satır. */
export async function hataImzasi(s) {
  return sha256([s.sayfa, s.tur, s.mesaj, s.yer || ""].join("|"));
}

/** Oturumdaki rol: destek / patron / ofis / havuzcu (kullanıcı adı yazılmaz). */
export function oturumRolu(o) {
  if (o.destek) {
    return "destek";
  }
  if (o.patron) {
    return "patron";
  }
  return o.rol === "havuzcu" ? "havuzcu" : "ofis";
}

/** hata_kaydi tablosu var mı (goc-destek.sql). */
export async function hataTablosuVar(db) {
  return sutunVar(db, "hata_kaydi", "imza");
}

/**
 * POST /api/yaghane/hata. Göç yoksa 503 (istemci susar). Geçersiz gövde sessizce düşer (204).
 * Aynı imza aynı gün tek satırdır (sayi artar). Fabrikanın o günkü satırı 200'ü bulduysa YENİ imza sessizce düşer.
 */
export async function hataBildirimi(request, env, simdi, y, ctx = null) {
  const o = await y.oturumGerekli(request, env, simdi);
  if (!(await hataTablosuVar(env.DB))) {
    throw new y.Hata(503, "GOC_GEREKLI", "Hata kaydı için veritabanı güncellemesi (goc-destek.sql) henüz uygulanmadı.");
  }
  const veri = await y.govdeOku(request, HATA_GOVDE_SINIRI);
  const s = hataSatiri(veri);
  if (!s) {
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  }
  const gun = yaghaneGunu(simdi, "00:00");
  const imza = await hataImzasi(s);
  const kodVar = await sutunVar(env.DB, "hata_kaydi", "ariza_kodu");
  const r = kodVar
    ? await env.DB.prepare(
        "UPDATE hata_kaydi SET sayi = sayi + 1, son_zaman = ?, ariza_kodu = COALESCE(?, ariza_kodu) " +
          "WHERE yaghane_id = ? AND gun = ? AND imza = ?"
      )
        .bind(simdi, s.ariza_kodu, o.yaghane_id, gun, imza)
        .run()
    : await env.DB.prepare(
        "UPDATE hata_kaydi SET sayi = sayi + 1, son_zaman = ? WHERE yaghane_id = ? AND gun = ? AND imza = ?"
      )
        .bind(simdi, o.yaghane_id, gun, imza)
        .run();
  if (Number(r.meta && r.meta.changes) === 0) {
    let yeniEklendi = false;
    if (kodVar) {
      const sql =
        "INSERT INTO hata_kaydi (yaghane_id, gun, imza, sayfa, gorunum, rol, tur, mesaj, yer, tarayici, surum, uc, http, ariza_kodu, " +
        "sayi, ilk_zaman, son_zaman) " +
        "SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ? " +
        "WHERE (SELECT COUNT(*) FROM hata_kaydi WHERE yaghane_id = ? AND gun = ?) < ? " +
        "ON CONFLICT(yaghane_id, gun, imza) DO UPDATE SET sayi = sayi + 1, son_zaman = excluded.son_zaman, " +
        "ariza_kodu = COALESCE(excluded.ariza_kodu, hata_kaydi.ariza_kodu)";
      const ek = await env.DB.prepare(sql).bind(
        o.yaghane_id, gun, imza, s.sayfa, s.gorunum, oturumRolu(o), s.tur, s.mesaj, s.yer, s.tarayici, s.surum, s.uc, s.http, s.ariza_kodu,
        simdi, simdi, o.yaghane_id, gun, HATA_GUNLUK_SATIR
      ).run();
      yeniEklendi = Number(ek.meta && ek.meta.changes) > 0;
    } else {
      const sql =
        "INSERT INTO hata_kaydi (yaghane_id, gun, imza, sayfa, gorunum, rol, tur, mesaj, yer, tarayici, surum, uc, http, " +
        "sayi, ilk_zaman, son_zaman) " +
        "SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ? " +
        "WHERE (SELECT COUNT(*) FROM hata_kaydi WHERE yaghane_id = ? AND gun = ?) < ? " +
        "ON CONFLICT(yaghane_id, gun, imza) DO UPDATE SET sayi = sayi + 1, son_zaman = excluded.son_zaman";
      const ek = await env.DB.prepare(sql).bind(
        o.yaghane_id, gun, imza, s.sayfa, s.gorunum, oturumRolu(o), s.tur, s.mesaj, s.yer, s.tarayici, s.surum, s.uc, s.http,
        simdi, simdi, o.yaghane_id, gun, HATA_GUNLUK_SATIR
      ).run();
      yeniEklendi = Number(ek.meta && ek.meta.changes) > 0;
    }
    // YD18 (D4): 15 dakikada 5 ya da daha fazla yeni hata imzası biriktiyse bildirim kancası değerlendirilir.
    if (yeniEklendi && hataBildirimKancasi) {
      const pencere = await env.DB.prepare(
        "SELECT COUNT(*) AS n FROM hata_kaydi WHERE yaghane_id = ? AND ilk_zaman > ?"
      )
        .bind(o.yaghane_id, simdi - HATA_ARTISI_PENCERE_MS)
        .first()
        .catch(() => null);
      const yeniSayi = Number(pencere && pencere.n) || 0;
      if (yeniSayi >= HATA_ARTISI_ESIK) {
        const is = Promise.resolve()
          .then(() =>
            hataBildirimKancasi({
              tur: "hata_artisi",
              acil: false,
              yaghane_id: o.yaghane_id,
              kisa_ad: o.kisa_ad,
              ariza_kodu: s.ariza_kodu || "S-101",
              yeni_imza_sayisi: yeniSayi,
              env,
              simdi,
            })
          )
          .catch(() => null);
        if (ctx && typeof ctx.waitUntil === "function") {
          ctx.waitUntil(is);
        } else {
          await is;
        }
      }
    }
  }
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
