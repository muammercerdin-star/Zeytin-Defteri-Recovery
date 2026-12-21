// YD9.1-A — Destek ekranı (terminal penceresi). Fabrikada destek oturumu açıkken, o fabrikanın kendi ofis sekmesinde
// (eski ve yeni görünüm, patron dahil) destek ekibinin ne yaptığını gösteren alt pencere.
// - Kaynak: /gun cevabındaki destek_ekrani ({acik, bitis, hata_24s, satirlar}); yalnız ofis.html'de ve destek oturumunun
//   kendi sekmesinde DEĞİLKEN çizilir (orada destek: true ve mor şerit vardır, destek_ekrani gelmez).
// - Dürüstlük kuralı: sahte, süs amaçlı ya da rastgele satır YOK. Açılış taramasındaki her değer pencereyi açan /gun
//   isteğinden ölçülür (gidiş-dönüş süresi, sürüm, saat farkı, çevrimdışı kuyruk, SMS, 24 saat hata sayısı); işlem
//   satırları sunucudaki gerçek destek olaylarıdır. Bekleme animasyonu yoktur.
// - Satırlarda yalnız saat, işlem adı, sıra no ve sayısal ayar önce → sonra vardır; ad, kod, kg, tutar, telefon yok.
// - Oturum yoksa (ya da göç yoksa) pencere hiç oluşturulmaz; DOM bugünküyle aynı kalır.
import { kuyrukSayisi } from "./guncelle.js";
import { SURUM } from "./surum.js";

export const BASLIK = "Uzaktan destek bağlı — Zeytin Defteri teknik ekibi";
export const KAPANIS_METNI = "Destek oturumu kapatıldı. İyi çalışmalar.";
export const KAPANIS_MS = 60 * 1000;
export const YAZIM_ARALIK_MS = 150;
export const KUCUK_ANAHTARI = "zs_destek_ekrani_kucuk";

// ---------------------------------------------------------------- saf metinler

function iki(n) {
  return String(n).padStart(2, "0");
}

/** "SS:DD:ss" (Türkiye saati). */
export function saatYaz(ms) {
  if (!Number.isFinite(Number(ms))) {
    return "--:--:--";
  }
  const d = new Date(Number(ms) + 3 * 60 * 60 * 1000);
  return iki(d.getUTCHours()) + ":" + iki(d.getUTCMinutes()) + ":" + iki(d.getUTCSeconds());
}

function dakikaSaat(dk) {
  const n = Math.round(Number(dk));
  return iki(Math.floor(n / 60) % 24) + ":" + iki(n % 60);
}

function sayiYaz(x) {
  return String(Math.round(Number(x) * 100) / 100).replace(".", ",");
}

function acikKapali(x) {
  return Number(x) === 1 ? "açık" : "kapalı";
}

// islem → [önek, değer biçimi]. Değerler yalnız sayısal ayarlardır (sunucu para alanlarının değerini hiç göndermez).
const AYAR_ALANI = {
  ayar_kapasite: ["Ayar güncellendi: kapasite ", sayiYaz],
  ayar_gun_baslangic: ["Ayar güncellendi: gün başlangıcı ", dakikaSaat],
  ayar_hak_orani: ["Ayar güncellendi: hak yağı oranı ", (x) => "%" + sayiYaz(x)],
  ayar_havuz: ["Ayar güncellendi: havuz sayısı ", sayiYaz],
  ayar_goz: ["Ayar güncellendi: göz sayısı ", sayiYaz],
  ayar_kasa: ["Ayar güncellendi: kasa modülü ", acikKapali],
  ayar_kantar: ["Ayar güncellendi: kantar modülü ", acikKapali],
  ayar_bakim: ["Ayar güncellendi: bakım modülü ", acikKapali],
  ayar_istasyon: ["Ayar güncellendi: istasyon modülü ", acikKapali],
  sms_ayar_esik: ["SMS ayarı güncellendi: eşik ", sayiYaz],
  sms_ayar_limit: ["SMS ayarı güncellendi: günlük limit ", sayiYaz],
  sms_ayar_acik: ["SMS ayarı güncellendi: SMS ", acikKapali],
};

const SIRA_ISI = {
  baslat: "başlatıldı",
  geri: "geri alındı",
  bitti: "bitirildi",
  tasi: "taşındı",
};

function bos(x) {
  return x === undefined || x === null;
}

function alanSayili(metin, n) {
  return Number(n) >= 2 ? metin + " (" + Number(n) + " alan)" : metin;
}

/** Bir destek olayının Türkçe karşılığı (saatsiz). Saf. */
export function islemSatiri(x) {
  if (!x || typeof x !== "object") {
    return "İşlem yapıldı";
  }
  if (x.kod === "DESTEK_ACILDI") {
    return "Destek oturumu açıldı";
  }
  if (x.kod === "DESTEK_KAPANDI") {
    return "Destek oturumu kapandı";
  }
  const islem = x.islem || "";
  if (AYAR_ALANI[islem] && !bos(x.eski) && !bos(x.yeni)) {
    const [onek, bicim] = AYAR_ALANI[islem];
    return onek + bicim(x.eski) + " → " + bicim(x.yeni);
  }
  if (islem === "ayar" || islem.startsWith("ayar_")) {
    return alanSayili("Ayar güncellendi", islem === "ayar" ? x.yeni : null);
  }
  if (islem === "sms_ayar" || islem.startsWith("sms_ayar_")) {
    return alanSayili("SMS ayarı güncellendi", islem === "sms_ayar" ? x.yeni : null);
  }
  if (SIRA_ISI[islem]) {
    return (bos(x.sira_no) ? "Sıra " : "Sıra " + Number(x.sira_no) + " ") + SIRA_ISI[islem];
  }
  if (islem === "durakla") {
    if (Number(x.yeni) === 1 && !bos(x.yeni)) {
      return "Sıra duraklatıldı";
    }
    if (Number(x.yeni) === 0 && !bos(x.yeni)) {
      return "Sıra devam ettirildi";
    }
    return "Sıra duraklatıldı/devam ettirildi";
  }
  return "İşlem yapıldı";
}

/** Saatli satır: "14:20:05  Sıra 12 başlatıldı". */
export function satirMetni(x) {
  return saatYaz(x && x.zaman) + "  " + islemSatiri(x);
}

/**
 * Açılış taramasının ölçümü (saf): pencereyi açan /gun cevabı ve o isteğin kendi süresinden.
 * rttMs: isteğin gidiş-dönüş süresi; bitisMs: cevabın geldiği an (cihaz saati); depo: localStorage (kuyruk).
 */
export function olcumHesapla(body, rttMs, bitisMs, depo) {
  const rtt = Number.isFinite(Number(rttMs)) ? Math.max(0, Math.round(Number(rttMs))) : null;
  let fark = null;
  if (Number.isFinite(Number(body && body.simdi)) && Number.isFinite(Number(bitisMs)) && rtt !== null) {
    fark = Math.round((Number(body.simdi) - (Number(bitisMs) - rtt / 2)) / 1000);
  }
  const e = (body && body.destek_ekrani) || {};
  return {
    rtt_ms: rtt,
    web_surum: (body && body.web_surum) || null,
    surum: SURUM,
    saat_farki_sn: fark,
    kuyruk: kuyrukSayisi(depo),
    sms: body && body.sms && typeof body.sms === "object" ? body.sms : null,
    hata_24s: Number.isFinite(Number(e.hata_24s)) ? Number(e.hata_24s) : null,
  };
}

/** Açılış taraması satırları (saf). Her satır olcum'daki gerçek bir değerden üretilir; değer yoksa "ölçülemedi". */
export function taramaSatirlari(o) {
  const olcum = o || {};
  const satirlar = [];
  satirlar.push("Bağlantı süresi: " + (olcum.rtt_ms === null || olcum.rtt_ms === undefined ? "ölçülemedi" : olcum.rtt_ms + " ms"));
  if (olcum.web_surum) {
    const guncel = olcum.web_surum === olcum.surum;
    satirlar.push("Sunucu sürümü: " + olcum.web_surum + " · bu ekran: " + olcum.surum + (guncel ? " (güncel)" : " → güncellenecek"));
  } else {
    satirlar.push("Sunucu sürümü: bilinmiyor · bu ekran: " + olcum.surum);
  }
  if (olcum.saat_farki_sn === null || olcum.saat_farki_sn === undefined) {
    satirlar.push("Saat farkı: ölçülemedi");
  } else {
    satirlar.push("Saat farkı: " + (olcum.saat_farki_sn > 0 ? "+" : "") + olcum.saat_farki_sn + " sn");
  }
  satirlar.push("Çevrimdışı bekleyen işlem: " + (Number(olcum.kuyruk) || 0));
  if (!olcum.sms || olcum.sms.acik !== true) {
    satirlar.push("SMS kuyruğu: SMS kapalı");
  } else {
    satirlar.push("SMS kuyruğu: " + (Number(olcum.sms.bekleyen) || 0) + " bekliyor · sağlayıcı " + (olcum.sms.saglayici_hazir ? "hazır" : "hazır değil"));
  }
  satirlar.push("Son 24 saat hata: " + (olcum.hata_24s === null || olcum.hata_24s === undefined ? "ölçülemedi" : olcum.hata_24s));
  satirlar.push("Tarama tamamlandı.");
  return satirlar;
}

/** Bu sayfa destek ekranını gösterir mi: yalnız ofis.html (havuzcu, istasyon, TV ve giriş sayfasında değil). Saf. */
export function ofisSayfasiMi(yol) {
  return /\/yaghane\/ofis(\.html)?$/.test(String(yol || ""));
}

// ---------------------------------------------------------------- pencere (DOM)

function varsayilanOrtam() {
  const g = globalThis;
  let oturumDepo = null;
  let yerelDepo = null;
  try {
    oturumDepo = g.sessionStorage || null;
    yerelDepo = g.localStorage || null;
  } catch {
    oturumDepo = null;
  }
  return {
    document: typeof g.document === "undefined" ? null : g.document,
    yol: typeof g.location === "undefined" ? "" : g.location.pathname,
    setTimeout: (f, ms) => g.setTimeout(f, ms),
    clearTimeout: (z) => g.clearTimeout(z),
    oturumDepo,
    yerelDepo,
    simdi: () => Date.now(),
  };
}

let ortam = null;
const durum = {
  pencere: null,
  govde: null,
  son: null,
  dugme: null,
  acik: false,
  sonId: 0,
  bekleyen: [],
  yaziyor: null,
  kapanis: null,
};

function ort() {
  if (!ortam) {
    ortam = varsayilanOrtam();
  }
  return ortam;
}

/** Yalnız testler için: sahte DOM, zamanlayıcı ve depo. Durum sıfırlanır. */
export function destekEkraniOrtami(o) {
  ortam = o ? { ...varsayilanOrtam(), ...o } : null;
  durum.pencere = null;
  durum.govde = null;
  durum.son = null;
  durum.dugme = null;
  durum.acik = false;
  durum.sonId = 0;
  durum.bekleyen = [];
  durum.yaziyor = null;
  durum.kapanis = null;
}

/** Yalnız testler için. */
export function destekEkraniDurumu() {
  return { var: Boolean(durum.pencere), acik: durum.acik, sonId: durum.sonId, bekleyen: durum.bekleyen.length, kapanis: durum.kapanis !== null };
}

function kucukMu() {
  try {
    return ort().oturumDepo ? ort().oturumDepo.getItem(KUCUK_ANAHTARI) === "1" : false;
  } catch {
    return false;
  }
}

function kucukYaz(deger) {
  try {
    if (ort().oturumDepo) {
      if (deger) {
        ort().oturumDepo.setItem(KUCUK_ANAHTARI, "1");
      } else {
        ort().oturumDepo.removeItem(KUCUK_ANAHTARI);
      }
    }
  } catch {
    // depo yoksa tercih yalnız bu sayfada kalır.
  }
}

function el(etiket, sinif, metin) {
  const e = ort().document.createElement(etiket);
  if (sinif) {
    e.className = sinif;
  }
  if (metin !== undefined) {
    e.textContent = metin;
  }
  return e;
}

function kucukUygula(kucuk) {
  const d = ort().document;
  d.documentElement.classList.toggle("destek-ekrani-kucuk", kucuk);
  durum.pencere.classList.toggle("kucuk", kucuk);
  durum.dugme.textContent = kucuk ? "Büyüt" : "Küçült";
  durum.dugme.setAttribute("aria-expanded", kucuk ? "false" : "true");
}

function pencereKur() {
  const d = ort().document;
  const p = el("section", "destek-ekrani");
  p.setAttribute("aria-label", "Uzaktan destek");
  const baslik = el("div", "destek-ekrani-baslik");
  const nokta = el("span", "destek-ekrani-nokta");
  nokta.setAttribute("aria-hidden", "true");
  const ad = el("span", "destek-ekrani-ad", BASLIK);
  const son = el("span", "destek-ekrani-son");
  const dugme = el("button", "destek-ekrani-dugme", "Küçült");
  dugme.type = "button";
  dugme.addEventListener("click", () => {
    const yeni = !durum.pencere.classList.contains("kucuk");
    kucukYaz(yeni);
    kucukUygula(yeni);
  });
  baslik.append(nokta, ad, son, dugme);
  const govde = el("div", "destek-ekrani-govde");
  govde.setAttribute("role", "log");
  govde.setAttribute("aria-live", "polite");
  p.append(baslik, govde);
  d.body.append(p);
  d.documentElement.classList.add("destek-ekrani-acik");
  durum.pencere = p;
  durum.govde = govde;
  durum.son = son;
  durum.dugme = dugme;
  kucukUygula(kucukMu());
}

function satirEkle(metin) {
  const s = el("div", "destek-ekrani-satir", metin);
  durum.govde.append(s);
  durum.son.textContent = metin;
  if (typeof durum.govde.scrollTop === "number") {
    durum.govde.scrollTop = durum.govde.scrollHeight || 0;
  }
}

function yazmayaDevam() {
  durum.yaziyor = null;
  if (!durum.pencere || !durum.bekleyen.length) {
    return;
  }
  satirEkle(durum.bekleyen.shift());
  if (durum.bekleyen.length) {
    durum.yaziyor = ort().setTimeout(yazmayaDevam, YAZIM_ARALIK_MS);
  }
}

/** Satırlar art arda yazılır (satır satır); değerler sıraya girmeden önce ölçülmüştür. */
function sirayaKoy(satirlar) {
  durum.bekleyen.push(...satirlar);
  if (durum.yaziyor === null) {
    yazmayaDevam();
  }
}

function kapat() {
  const d = ort().document;
  if (durum.yaziyor !== null) {
    ort().clearTimeout(durum.yaziyor);
  }
  if (durum.pencere) {
    durum.pencere.remove();
  }
  d.documentElement.classList.remove("destek-ekrani-acik", "destek-ekrani-kucuk");
  durum.pencere = null;
  durum.govde = null;
  durum.son = null;
  durum.dugme = null;
  durum.acik = false;
  durum.sonId = 0;
  durum.bekleyen = [];
  durum.yaziyor = null;
  durum.kapanis = null;
}

/**
 * ortak.js api(): her başarılı /gun cevabında. olcum: { rtt_ms, bitis } (bu isteğin kendi ölçümü).
 * Açık oturum varken pencere yoksa kurulur ve tarama yazılır; yeni olaylar eklenir. Oturum kapanınca (ya da alan
 * kaybolunca) kapanış satırı yazılır ve pencere 60 sn sonra kapanır.
 */
export function destekEkraniGunGeldi(body, olcum) {
  if (!body || typeof body !== "object" || !ort().document || !ofisSayfasiMi(ort().yol)) {
    return;
  }
  if (body.destek !== true && body.cihaz && (body.cihaz.rol === "kantar" || body.cihaz.rol === "havuz" || body.cihaz.rol === "dolum")) {
    return;
  }
  const e = body.destek_ekrani;
  if (body.destek !== true && e && e.acik === true) {
    if (durum.kapanis !== null) {
      ort().clearTimeout(durum.kapanis);
      durum.kapanis = null;
    }
    const satirlar = [];
    if (!durum.pencere) {
      pencereKur();
      const o = olcum || {};
      satirlar.push(...taramaSatirlari(olcumHesapla(body, o.rtt_ms, o.bitis, ort().yerelDepo)));
    }
    durum.acik = true;
    const yeniler = (Array.isArray(e.satirlar) ? e.satirlar : []).filter((x) => Number(x.id) > durum.sonId);
    for (const x of yeniler) {
      satirlar.push(satirMetni(x));
      durum.sonId = Math.max(durum.sonId, Number(x.id));
    }
    sirayaKoy(satirlar);
    return;
  }
  if (durum.pencere && durum.acik) {
    durum.acik = false;
    const an = Number.isFinite(Number(body.simdi)) ? Number(body.simdi) : ort().simdi();
    sirayaKoy([saatYaz(an) + "  " + KAPANIS_METNI]);
    durum.kapanis = ort().setTimeout(kapat, KAPANIS_MS);
  }
}
