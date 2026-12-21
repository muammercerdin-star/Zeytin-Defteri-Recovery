// YD9-C — Uzaktan destek oturumunda ofis paneli. /gun cevabında destek: true ise:
// - <html>'e "destek-oturumu" sınıfı (panel.css yasak düğmeleri ve anahtar kartını gizler),
// - üstte sabit şerit: "Uzaktan destek oturumu · bitiş SS:DD · Kapat",
// - isimler "(gizli)" görünür (destek görevlisinde fabrika anahtarı yoktur; kişisel veri göremez).
// Sunucu yasak işlemleri her durumda 403 ile reddeder; bu dosya yalnız görünüm kolaylığıdır.
// YD9.1-D: destek oturumunda yasak işlemler hem görünmez hem de istek atmaz:
// - panel-menu.js yasak sayfaları menüden ve adres çözümünden düşürür (boş kalan grup başlığı da kaybolur),
// - stil.css yasak hedefli bağlantı ve düğmeleri gizler,
// - tık koruması: yasak hedefe (bağlantı ya da işaretli düğme) tıklanırsa olay durdurulur, mesaj çıkar,
// - api() koruması (ortak.js → destekYasakIstek): istemci beyaz listesinde olmayan uca fetch hiç çağrılmaz.
//   Liste sunucudaki DESTEK_IZINLI + destekGovdeDenetle ile birebir aynıdır (tests/sira_web/destek_ekrani.mjs denetler).
// Normal (destek olmayan) oturumda bunların hiçbiri çalışmaz.

export const GIZLI_AD = "(gizli)";
export const DESTEK_YASAK_METNI = "Destek oturumunda bu işlem yapılamaz";

/** Destek oturumunda açılmayan panel sayfaları (adres parçası #ad ya da #ad/kimlik). */
export const DESTEK_YASAK_SAYFALAR = ["yeni", "kantar", "teslim", "kasa", "masraflar", "gunsonu", "ureticiler", "uretici", "cari", "anahtar", "kullanicilar", "iz"];

/** Tıklanınca istek atmadan durdurulan düğmeler (görünmez olsalar da programla tıklanabilirler: F2 gibi). */
export const DESTEK_YASAK_DUGMELER = ".destek-yasak, #yeni-ac, #ust-masraf-gir, #ust-tahsilat-al";

const durum = { destek: false, bitis: null, serit: null, koruma: false };

/** Bu sekme sunucunun taze 200 cevabıyla doğruladığı destek oturumunda mı. */
export function destekModu() {
  return durum.destek;
}

/** Doğrulanmış destek oturumunun bitiş zamanı (ms) veya null. */
export function destekBitisi() {
  return durum.bitis;
}

/** Destek oturumunun bitiş zamanı geçmiş mi (saf zaman denetimi). */
export function destekSuresiDolduMu(simdi = Date.now()) {
  if (!durum.destek || durum.bitis === null) {
    return false;
  }
  const an = Number(simdi);
  return Number.isFinite(an) && Number(durum.bitis) <= an;
}

/**
 * YD18.2: 304 cevabında destek durumu denetimi.
 * - 304 tek başına kapalı kilidi ASLA açmaz (durum.destek false ise false döner).
 * - Önceden taze 200 ile açılmışsa mevcut durumu korur, ancak bitis <= simdi ise hemen kapatır.
 */
export function destekOtuzDortDenetle(simdi = Date.now()) {
  if (!durum.destek) {
    return false;
  }
  if (destekSuresiDolduMu(simdi)) {
    destekOturumunuSonlandir();
    return false;
  }
  return true;
}

/** Destek oturumunu istemcide sonlandırır (401, süre dolumu veya kapanış). Cihaz işaretlerine dokunmaz. */
export function destekOturumunuSonlandir() {
  durum.destek = false;
  durum.bitis = null;
  seritCiz();
}

/** Önbelleğe yazılacak veya önbellekten okunacak /gun nesnesinden destek kilit alanlarını ayıklar. */
export function onbellekDestekTemizle(veri) {
  if (!veri || typeof veri !== "object") {
    return veri;
  }
  const kopya = { ...veri };
  delete kopya.destek;
  delete kopya.destek_bitis;
  return kopya;
}

/** Yalnız testler için. */
export function destekModunuAyarla(acik, bitis) {
  durum.destek = Boolean(acik);
  durum.bitis = Number.isFinite(Number(bitis)) ? Number(bitis) : null;
}

/**
 * İsim hücresinin metni: çözülen ad varsa o; destek oturumunda şifreli ad "(gizli)"; anahtarsız ofiste "(okunamadı)";
 * hiç ad yoksa "–". Saf (destek bilgisi dışarıdan da verilebilir).
 */
export function adGosterimi(ad, sifreliVar, destek = durum.destek) {
  if (destek) {
    return sifreliVar || ad ? GIZLI_AD : "–";
  }
  if (ad) {
    return ad;
  }
  return sifreliVar ? "İsim bu cihazda açılamıyor" : "–";
}

/** Bağlantı hedefi (href) destek oturumunda yasak bir sayfa mı: "#kasa", "#teslim/12", "#yeni". Saf. */
export function yasakHedefMi(href) {
  const h = String(href || "").trim();
  if (!h.startsWith("#")) {
    return false;
  }
  const ad = h.slice(1).toLowerCase().split("/")[0];
  return DESTEK_YASAK_SAYFALAR.includes(ad);
}

const KIMLIK = "[0-9]{1,12}";

// Sunucudaki DESTEK_IZINLI'nin istemci kopyası (cloud/zeytin-sira/src/destek.mjs). Listede olmayan her uç yasaktır.
const IZINLI = [
  ["GET", /^\/api\/yaghane\/gun$/],
  ["GET", /^\/api\/yaghane\/rapor$/],
  ["GET", /^\/api\/yaghane\/sms$/],
  ["GET", /^\/api\/yaghane\/bakim$/],
  ["GET", /^\/api\/yaghane\/(depo|ambalaj|pirina)$/],
  ["GET", /^\/api\/yaghane\/destek\/talep$/],
  ["POST", /^\/api\/yaghane\/hata$/],
  ["PUT", /^\/api\/yaghane\/ayar$/],
  ["POST", new RegExp("^/api/yaghane/sira/" + KIMLIK + "/(baslat|bitti|tasi|geri)$")],
  ["POST", /^\/api\/yaghane\/durakla$/],
  ["PUT", /^\/api\/yaghane\/sms\/ayar$/],
  // Çıkış her oturumda açıktır (sunucuda oturumGerekli'den önce çalışır).
  ["POST", /^\/api\/yaghane\/cikis$/],
];

function dolu(deger) {
  return deger !== undefined && deger !== null && String(deger).trim() !== "";
}

/**
 * İstek destek oturumunda gönderilebilir mi (saf): yol + yöntem beyaz listede ve gövde kuralları (teslimi geri alma,
 * bitti + yağ/asit, ayarda yönetim yetkisi ya da destek izni) ihlal edilmiyor. Sorgu parçası (?x=) yok sayılır.
 */
export function istemciIzinli(yol, yontem, govde) {
  const p = String(yol || "").split("?")[0].split("#")[0];
  const y = String(yontem || "GET").toUpperCase();
  if (!IZINLI.some(([yy, desen]) => yy === y && desen.test(p))) {
    return false;
  }
  const g = govde && typeof govde === "object" ? govde : {};
  if (/\/geri$/.test(p) && g.beklenen === "teslim") {
    return false;
  }
  if (/\/bitti$/.test(p) && (dolu(g.yag_kg) || dolu(g.asit) || (g.dolum !== undefined && g.dolum !== null))) {
    return false;
  }
  if (
    p === "/api/yaghane/ayar" &&
    (g.yonetim_patron !== undefined ||
      g.destek_izni !== undefined ||
      g.ad !== undefined ||
      g.yesil_bidon_lt !== undefined ||
      g.skt_ay !== undefined ||
      g.bidon_yesil_kurus !== undefined)
  ) {
    return false;
  }
  return true;
}

/** ortak.js api() çağırmadan önce: destek oturumunda yasak istek mi (true ise fetch çağrılmaz). */
export function destekYasakIstek(yol, yontem, govde) {
  return durum.destek && !istemciIzinli(yol, yontem, govde);
}

/** Kısa uyarı: #mesajlar varsa oraya, yoksa sayfanın başına (12 sn). Node'da sessiz. */
export function destekYasakMesaji() {
  if (typeof document === "undefined" || !document.body) {
    return;
  }
  const kutu = document.createElement("div");
  kutu.className = "mesaj-oge uyari destek-yasak-mesaj";
  kutu.setAttribute("role", "alert");
  kutu.textContent = DESTEK_YASAK_METNI;
  const yer = document.getElementById("mesajlar") || document.body;
  yer.append(kutu);
  setTimeout(() => kutu.remove(), 12000);
}

/** Tık koruması (yakalama evresinde): yasak hedefli bağlantı ya da işaretli düğme → olay durur, istek gitmez. */
export function destekTikKorumasi(olay) {
  if (!durum.destek || !olay || !olay.target || typeof olay.target.closest !== "function") {
    return false;
  }
  const bag = olay.target.closest("a[href]");
  const yasak = (bag && yasakHedefMi(bag.getAttribute("href"))) || Boolean(olay.target.closest(DESTEK_YASAK_DUGMELER));
  if (!yasak) {
    return false;
  }
  olay.preventDefault();
  olay.stopPropagation();
  if (typeof olay.stopImmediatePropagation === "function") {
    olay.stopImmediatePropagation();
  }
  destekYasakMesaji();
  return true;
}

function korumaKur() {
  if (durum.koruma || typeof document === "undefined" || typeof document.addEventListener !== "function") {
    return;
  }
  durum.koruma = true;
  document.addEventListener("click", destekTikKorumasi, true);
}

/** "SS:DD" (Türkiye saati). */
export function bitisSaati(ms) {
  if (!ms) {
    return "";
  }
  const d = new Date(Number(ms) + 3 * 60 * 60 * 1000);
  return String(d.getUTCHours()).padStart(2, "0") + ":" + String(d.getUTCMinutes()).padStart(2, "0");
}

function seritCiz() {
  if (typeof document === "undefined") {
    return;
  }
  document.documentElement.classList.toggle("destek-oturumu", durum.destek);
  if (durum.destek) {
    korumaKur();
  }
  if (!durum.destek) {
    if (durum.serit) {
      durum.serit.remove();
      durum.serit = null;
    }
    return;
  }
  if (!durum.serit || !durum.serit.isConnected) {
    const s = document.createElement("div");
    s.className = "destek-serit";
    s.setAttribute("role", "status");
    const metin = document.createElement("span");
    const kapat = document.createElement("button");
    kapat.type = "button";
    kapat.textContent = "Destek oturumunu kapat";
    kapat.addEventListener("click", destekOturumunuKapat);
    s.append(metin, kapat);
    document.body.prepend(s);
    durum.serit = s;
  }
  const bitis = bitisSaati(durum.bitis);
  durum.serit.firstChild.textContent = "Uzaktan destek oturumu · isimler gizli" + (bitis ? " · bitiş " + bitis : "") + " · ";
}

async function destekOturumunuKapat() {
  try {
    await fetch("/api/yaghane/cikis", { method: "POST", credentials: "same-origin" });
  } catch {
    // ağ yoksa da sayfadan çıkılır; oturum en geç 2 saatte düşer.
  }
  location.href = "/destek/";
}

/**
 * ortak.js api(): yalnız ağdan yeni gelen 200 /gun cevabında kilidi açar.
 * 304, gunOnbellek veya çevrimdışı önbellek tek başına destek oturumunu açamaz.
 */
export function destekGunGeldi(body, secenek = {}) {
  if (!body || typeof body !== "object") {
    return;
  }
  const an = Number.isFinite(Number(secenek.simdi))
    ? Number(secenek.simdi)
    : Number.isFinite(Number(body.simdi))
      ? Number(body.simdi)
      : Date.now();
  if (secenek.otuzDort === true) {
    destekOtuzDortDenetle(an);
    return;
  }
  if (secenek.agdan200 !== true) {
    if (destekSuresiDolduMu(an)) {
      destekOturumunuSonlandir();
    }
    return;
  }
  const bitis = Number.isFinite(Number(body.destek_bitis)) ? Number(body.destek_bitis) : null;
  const gecerliBitis = bitis === null || bitis > an;
  durum.destek = body.destek === true && gecerliBitis;
  durum.bitis = durum.destek ? bitis : null;
  seritCiz();
}
