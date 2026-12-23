// YD5 / YD27 — TV ekranının üst bloğu: logo, fabrika adı (veriden); hat duraklatıldıysa "Kısa ara". Tek TV görünümü budur; yerleşim
// tv-v6.css'tedir (html.tv-v6). Burada isim yazılmaz. Ek istek yok: tv.js her yüklemeden sonra tvV6Ciz(v) çağırır.
import { el } from "./ortak.js";

let kuruldu = false;

function $(id) {
  return document.getElementById(id);
}

/** İskelet (bir kez): logo, fabrika adı ve yalnız duraklatmada görünen "Kısa ara" etiketi. */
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
  const durum = el("span", "tv6-durum gizli", "Kısa ara");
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
  $("tv6-durum").classList.toggle("gizli", !(v.ayar && v.ayar.duraklama));
}

if (typeof window !== "undefined" && typeof document !== "undefined" && typeof document.createElement === "function") {
  document.documentElement.classList.add("tv-v6");
  kuruldu = kur();
}
