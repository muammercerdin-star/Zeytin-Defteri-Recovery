// YD5 / YD27 — TV ekranının üst bloğu: logo, fabrika adı (veriden) ve hat durumu. Tek TV görünümü budur; yerleşim
// tv-v6.css'tedir (html.tv-v6). Burada isim yazılmaz. Ek istek yok: tv.js her yüklemeden sonra tvV6Ciz(v) çağırır.
import { el } from "./ortak.js";

let kuruldu = false;

function $(id) {
  return document.getElementById(id);
}

/** İskelet (bir kez): logo, fabrika adı ve hat durumu hapı. */
function kur() {
  const baslik = $("baslik");
  if (!baslik) {
    return false;
  }
  const marka = el("div", "tv6-marka");
  const logo = el("span", "tv6-logo", "Z");
  logo.setAttribute("aria-hidden", "true");
  const yazi = el("div", "tv6-marka-yazi");
  const alt = el("p", "tv6-altyazi");
  alt.append(el("span", null, "Zeytin Defteri · Canlı sıra ekranı"));
  const durum = el("span", "tv6-durum gizli", "");
  durum.id = "tv6-durum";
  alt.append(durum);
  baslik.before(marka);
  yazi.append(baslik, alt);
  marka.append(logo, yazi);
  return true;
}

/** tv.js → ekranCiz sonunda (aynı /api/yaghane/gun cevabı). */
export function tvV6Ciz(v) {
  if (!kuruldu || !v) {
    return;
  }
  const hatAktif = !(v.ayar && v.ayar.duraklama);
  const durum = $("tv6-durum");
  durum.textContent = hatAktif ? "Sıkım hattı aktif" : "Hat duraklatıldı";
  durum.classList.toggle("durdu", !hatAktif);
  durum.classList.remove("gizli");
}

if (typeof window !== "undefined" && typeof document !== "undefined" && typeof document.createElement === "function") {
  document.documentElement.classList.add("tv-v6");
  kuruldu = kur();
}
