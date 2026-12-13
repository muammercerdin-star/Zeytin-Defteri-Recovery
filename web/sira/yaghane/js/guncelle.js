// YD9-B — Kendiliğinden güncelleme (bütün yaghane ekranları).
// - Sunucu /gun cevabında yayındaki web sürümünü (web_surum) döndürür; bu sayfanın sürümü (surum.js) farklıysa yeni sürüm
//   hazırdır. Service worker'ı olan ekranlarda (havuzcu, saha) sw güncellemesi de 5 dakikada bir ve sekme görünür olunca
//   denetlenir; yeni sw devralınca da aynı kurala bağlanır. Ofis ve TV'ye service worker EKLENMEZ.
// - Fabrika çapında yenileme: /gun'daki yenile_zaman, bu ekranın açılış anından (ilk /gun cevabındaki sunucu saati) yeniyse.
// - Yenileme yalnız ekran BOŞTAYKEN olur: açık form/modal, odakta giriş, kaydedilmemiş yazı, yazdırma, çevrimdışı kuyrukta
//   bekleyen ya da gönderilmekte olan işlem yok ve son 60 saniyede dokunma/tuş yok. TV her zaman boştadır.
// - Yenilenince 5 sn "Sistem güncellendi" notu. 30 dakika boşta olunmazsa zorlanmaz, ince şerit: "Yeni sürüm hazır — Yenile".
// Sunucuya hiçbir şey göndermez (sürüm başlığı ortak.js'teki /gun isteğindedir).
import { SURUM } from "./surum.js";

export const BOSTA_SURE_MS = 60 * 1000;
export const SERIT_SURE_MS = 30 * 60 * 1000;
export const DENETIM_MS = 5 * 60 * 1000;
export const KONTROL_MS = 5 * 1000;
export const NOT_MS = 5 * 1000;
export const DONGU_KORUMA_MS = 10 * 60 * 1000;
export const KUYRUK_ANAHTARLARI = ["zs_kuyruk", "zs_ofis_kuyruk"];
const NOT_ANAHTARI = "zs_guncellendi";
const HEDEF_ANAHTARI = "zs_guncelle_hedef";

/**
 * Ekran boşta mı. d: {tv, formAcik, modalAcik, odakGiris, kirliGiris, yazdiriliyor, kuyrukSayisi, gonderiliyor,
 * sonEtkilesim, simdi}. Saf; testte doğrudan sınanır.
 */
export function bostaMi(d) {
  if (d.tv) {
    return true;
  }
  if (d.formAcik || d.modalAcik || d.odakGiris || d.kirliGiris || d.yazdiriliyor) {
    return false;
  }
  if (Number(d.kuyrukSayisi) > 0 || Number(d.gonderiliyor) > 0) {
    return false;
  }
  return Number(d.simdi) - Number(d.sonEtkilesim || 0) >= BOSTA_SURE_MS;
}

/**
 * Yenileme gerekiyor mu ve hedefi ne. g: {webSurum, kendiSurum, yenileZaman, acilis, swYeni}.
 * Hedef döngü koruması içindir (aynı hedef için kısa sürede ikinci kez kendiliğinden yenilenmez). Saf.
 */
export function yenilemeHedefi(g) {
  if (typeof g.webSurum === "string" && g.webSurum !== "" && g.webSurum !== g.kendiSurum) {
    return "surum:" + g.webSurum;
  }
  if (g.yenileZaman && g.acilis && Number(g.yenileZaman) > Number(g.acilis)) {
    return "yenile:" + g.yenileZaman;
  }
  if (g.swYeni) {
    return "sw:" + g.kendiSurum;
  }
  return null;
}

/** Bu hedef için az önce yenilendiyse (10 dk) kendiliğinden yeniden yenilenmez; yalnız şerit gösterilir. Saf. */
export function donguVar(kayit, hedef, simdi) {
  if (!kayit || !hedef || kayit.hedef !== hedef) {
    return false;
  }
  return Number(simdi) - Number(kayit.zaman) < DONGU_KORUMA_MS;
}

/** Şerit zamanı geldi mi (yeni sürüm hazır olalı 30 dk ve hâlâ boşta değil). Saf. */
export function seritZamani(hazirZaman, simdi) {
  return hazirZaman !== null && Number(simdi) - Number(hazirZaman) >= SERIT_SURE_MS;
}

/** Kuyruk anahtarlarındaki toplam bekleyen işlem (localStorage; okunamazsa 0). */
export function kuyrukSayisi(depo) {
  let n = 0;
  for (const anahtar of KUYRUK_ANAHTARLARI) {
    try {
      const l = JSON.parse((depo && depo.getItem(anahtar)) || "[]");
      n += Array.isArray(l) ? l.length : 0;
    } catch {
      n += 0;
    }
  }
  return n;
}

// ---------------------------------------------------------------- tarayıcı durumu

const durum = {
  kuruldu: false,
  acilis: null,
  webSurum: null,
  yenileZaman: null,
  swYeni: false,
  hazirZaman: null,
  hedef: null,
  sonEtkilesim: 0,
  yazdiriliyor: false,
  gonderiliyor: 0,
  kirli: new Set(),
  serit: null,
};

/** Yalnız testler için. */
export function guncelleDurumu() {
  return durum;
}

/** ortak.js api(): istek başladı / bitti (gönderilmekte olan işlem varken yenilenmez). */
export function istekBasladi() {
  durum.gonderiliyor++;
}

export function istekBitti() {
  durum.gonderiliyor = Math.max(0, durum.gonderiliyor - 1);
}

function tarayicida() {
  return typeof window !== "undefined" && typeof document !== "undefined";
}

function oturumDeposu() {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function yerelDepo() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function yazilabilir(e) {
  if (!e || !e.tagName) {
    return false;
  }
  if (e.isContentEditable) {
    return true;
  }
  const etiket = e.tagName.toLowerCase();
  if (etiket === "textarea" || etiket === "select") {
    return !e.disabled && !e.readOnly;
  }
  if (etiket !== "input") {
    return false;
  }
  const tur = String(e.type || "text").toLowerCase();
  const yaziTuru = !["button", "submit", "reset", "checkbox", "radio", "range", "color", "file", "image", "hidden"].includes(tur);
  return yaziTuru && !e.disabled && !e.readOnly;
}

/** Kaydedilmemiş yazı: kullanıcının yazdığı (input olayı gelen), hâlâ sayfada duran ve boş olmayan giriş. */
function kirliGirisVar() {
  for (const e of durum.kirli) {
    if (!e.isConnected || e.value === "" || e.value === e.defaultValue) {
      durum.kirli.delete(e);
      continue;
    }
    return true;
  }
  return false;
}

function domDurumu(simdi) {
  const tv = location.pathname.endsWith("/tv.html");
  return {
    tv,
    formAcik: Boolean(document.querySelector("#yeni-form:not(.gizli), [data-form-acik]")),
    modalAcik: Boolean(document.querySelector("dialog[open], [aria-modal='true']")),
    odakGiris: yazilabilir(document.activeElement),
    kirliGiris: kirliGirisVar(),
    yazdiriliyor: durum.yazdiriliyor,
    kuyrukSayisi: kuyrukSayisi(yerelDepo()),
    gonderiliyor: durum.gonderiliyor,
    sonEtkilesim: durum.sonEtkilesim,
    simdi,
  };
}

function notGoster(metin) {
  const n = document.createElement("div");
  n.className = "zs-guncelle-not";
  n.setAttribute("role", "status");
  n.textContent = metin;
  document.body.append(n);
  setTimeout(() => n.remove(), NOT_MS);
}

function seritGoster() {
  if (durum.serit && durum.serit.isConnected) {
    return;
  }
  const s = document.createElement("div");
  s.className = "zs-guncelle-serit";
  s.setAttribute("role", "status");
  const metin = document.createElement("span");
  metin.textContent = "Yeni sürüm hazır — ";
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = "Yenile";
  b.addEventListener("click", () => yenile(true));
  s.append(metin, b);
  document.body.append(s);
  durum.serit = s;
}

function yenile(elle) {
  const depo = oturumDeposu();
  if (depo) {
    depo.setItem(NOT_ANAHTARI, "1");
    depo.setItem(HEDEF_ANAHTARI, JSON.stringify({ hedef: durum.hedef, zaman: Date.now(), elle: Boolean(elle) }));
  }
  location.reload();
}

function hedefKaydi() {
  const depo = oturumDeposu();
  try {
    return depo ? JSON.parse(depo.getItem(HEDEF_ANAHTARI) || "null") : null;
  } catch {
    return null;
  }
}

function hedefiGuncelle() {
  const hedef = yenilemeHedefi({
    webSurum: durum.webSurum,
    kendiSurum: SURUM,
    yenileZaman: durum.yenileZaman,
    acilis: durum.acilis,
    swYeni: durum.swYeni,
  });
  if (hedef && hedef !== durum.hedef) {
    durum.hedef = hedef;
    durum.hazirZaman = durum.hazirZaman === null ? Date.now() : durum.hazirZaman;
  }
}

function kontrol() {
  if (!durum.hedef) {
    return;
  }
  const simdi = Date.now();
  if (donguVar(hedefKaydi(), durum.hedef, simdi)) {
    seritGoster();
    return;
  }
  if (bostaMi(domDurumu(simdi))) {
    yenile(false);
    return;
  }
  if (seritZamani(durum.hazirZaman, simdi)) {
    seritGoster();
  }
}

function swDenetle() {
  if (!("serviceWorker" in navigator) || !navigator.serviceWorker.controller) {
    return;
  }
  navigator.serviceWorker.getRegistration("/yaghane/").then((reg) => (reg ? reg.update() : null)).catch(() => null);
}

function kur() {
  if (durum.kuruldu || !tarayicida()) {
    return;
  }
  durum.kuruldu = true;
  durum.sonEtkilesim = Date.now();
  const dokunus = () => {
    durum.sonEtkilesim = Date.now();
  };
  for (const ad of ["pointerdown", "touchstart", "keydown", "wheel"]) {
    window.addEventListener(ad, dokunus, { capture: true, passive: true });
  }
  document.addEventListener("input", (o) => {
    if (yazilabilir(o.target)) {
      durum.kirli.add(o.target);
    }
  }, true);
  document.addEventListener("submit", (o) => {
    for (const e of durum.kirli) {
      if (o.target && o.target.contains && o.target.contains(e)) {
        durum.kirli.delete(e);
      }
    }
  }, true);
  document.addEventListener("reset", (o) => {
    for (const e of durum.kirli) {
      if (o.target && o.target.contains && o.target.contains(e)) {
        durum.kirli.delete(e);
      }
    }
  }, true);
  window.addEventListener("beforeprint", () => {
    durum.yazdiriliyor = true;
  });
  window.addEventListener("afterprint", () => {
    durum.yazdiriliyor = false;
    durum.sonEtkilesim = Date.now();
  });
  const depo = oturumDeposu();
  if (depo && depo.getItem(NOT_ANAHTARI) === "1") {
    depo.removeItem(NOT_ANAHTARI);
    notGoster("Sistem güncellendi");
  }
  // Service worker'lı ekranlar (havuzcu, saha): sw güncellemesi de denetlenir; sw kaydı bu dosyada YAPILMAZ.
  if ("serviceWorker" in navigator && navigator.serviceWorker.controller) {
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      durum.swYeni = true;
      hedefiGuncelle();
    });
    setInterval(swDenetle, DENETIM_MS);
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      swDenetle();
    }
  });
  setInterval(kontrol, KONTROL_MS);
}

/** ortak.js api(): her başarılı /gun cevabında. Açılış anı ilk cevabın sunucu saatidir (cihaz saatine güvenilmez). */
export function gunGeldi(body) {
  if (!body || typeof body !== "object") {
    return;
  }
  kur();
  if (durum.acilis === null && Number.isFinite(Number(body.simdi))) {
    durum.acilis = Number(body.simdi);
  }
  if (typeof body.web_surum === "string") {
    durum.webSurum = body.web_surum;
  }
  if (body.yenile_zaman !== undefined) {
    durum.yenileZaman = body.yenile_zaman;
  }
  hedefiGuncelle();
}
