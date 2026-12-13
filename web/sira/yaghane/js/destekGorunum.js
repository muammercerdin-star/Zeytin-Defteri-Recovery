// YD9-C — Uzaktan destek oturumunda ofis paneli. /gun cevabında destek: true ise:
// - <html>'e "destek-oturumu" sınıfı (panel.css yasak düğmeleri ve anahtar kartını gizler),
// - üstte sabit şerit: "Uzaktan destek oturumu · bitiş SS:DD · Kapat",
// - isimler "(gizli)" görünür (destek görevlisinde fabrika anahtarı yoktur; kişisel veri göremez).
// Sunucu yasak işlemleri her durumda 403 ile reddeder; bu dosya yalnız görünüm kolaylığıdır.

export const GIZLI_AD = "(gizli)";

const durum = { destek: false, bitis: null, serit: null };

/** Bu sekme destek oturumunda mı. */
export function destekModu() {
  return durum.destek;
}

/** Yalnız testler için. */
export function destekModunuAyarla(acik, bitis) {
  durum.destek = Boolean(acik);
  durum.bitis = bitis || null;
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
  return sifreliVar ? "(okunamadı)" : "–";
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

/** ortak.js api(): her başarılı /gun cevabında. */
export function destekGunGeldi(body) {
  if (!body || typeof body !== "object") {
    return;
  }
  durum.destek = body.destek === true;
  durum.bitis = durum.destek ? body.destek_bitis || null : null;
  seritCiz();
}
