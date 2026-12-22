// YD5 — TV ekranı v6 düzeni (v6-13). YALNIZ ?gorunum=yeni (bu tarayıcıya "zd_gorunum" olarak kaydedilir) ya da kayıtlı
// "zd_gorunum=yeni" ile açılır; varsayılan bugünkü TV aynen kalır (bu dosya hiçbir şey yapmaz, tv-v6.css'in kuralları
// html.tv-v6 olmadan uygulanmaz). İsimleri tv.js yazar ve varsayılan KISALTILMIŞ kalır ("Ayşe D."); tam ad yalnız
// mevcut "Tam ad göster" ayarıyla. Burada isim yazılmaz: yalnız fabrika adı (veriden), hat durumu, ilerleme çubuğu,
// tarife ve bugünkü toplam. Ek istek yok: tv.js her yüklemeden sonra tvV6Ciz(v) çağırır.
import { el } from "./ortak.js";
import { tvBilgi, tvGorunumu, tvIlerleme } from "./v6Hesap.js";

const ANAHTAR = "zd_gorunum";
const t = { acik: false, kuruldu: false };

function $(id) {
  return document.getElementById(id);
}

function depo() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function secimOku() {
  const d = depo();
  let kayitli = null;
  try {
    kayitli = d ? d.getItem(ANAHTAR) : null;
  } catch {
    kayitli = null;
  }
  const g = tvGorunumu(window.location.search, kayitli);
  if (g.kaydet && d) {
    try {
      d.setItem(ANAHTAR, g.secim);
    } catch {
      // depolama kapalıysa seçim yalnız bu açılış için geçerli
    }
  }
  return g.secim === "yeni";
}

function bilgiMaddesi(id, baslik) {
  const kutu = el("div", "tv6-bilgi-madde");
  const deger = el("p", "tv6-bilgi-deger", "—");
  deger.id = id;
  kutu.append(el("p", "tv6-bilgi-baslik", baslik), deger);
  return kutu;
}

/** İskelet (bir kez): marka bloğu, hat durumu hapı, ilerleme çubuğu, sağ sütun (Yağı hazır + bilgilendirme). */
function kur() {
  const ust = document.querySelector(".tv2-ust");
  const baslik = $("baslik");
  const kahraman = $("kahraman");
  const hazir = $("hazir-kutu");
  const main = document.querySelector("main.tv2");
  if (!ust || !baslik || !kahraman || !hazir || !main) {
    return false;
  }
  const marka = el("div", "tv6-marka");
  const logo = el("span", "tv6-logo", "Z");
  logo.setAttribute("aria-hidden", "true");
  const yazi = el("div", "tv6-marka-yazi");
  const alt = el("p", "tv6-altyazi");
  alt.append(el("span", null, "Zeytin Defteri · Canlı sıra ve teslim ekranı"));
  const durum = el("span", "tv6-durum", "");
  durum.id = "tv6-durum";
  alt.append(durum);
  baslik.before(marka);
  yazi.append(baslik, alt);
  marka.append(logo, yazi);
  const cubuk = el("div", "tv6-ilerleme gizli");
  cubuk.id = "tv6-ilerleme";
  cubuk.setAttribute("role", "progressbar");
  cubuk.setAttribute("aria-valuemin", "0");
  cubuk.setAttribute("aria-valuemax", "100");
  cubuk.append(el("span", "tv6-ilerleme-dolu"));
  const cubukYazi = el("p", "tv6-ilerleme-yazi gizli");
  cubukYazi.id = "tv6-ilerleme-yazi";
  kahraman.append(cubuk, cubukYazi);
  const sag = el("div", "tv6-sag");
  sag.id = "tv6-sag";
  const bilgi = el("section", "tv6-bilgi");
  bilgi.id = "tv6-bilgi";
  bilgi.append(
    el("p", "tv6-bilgi-ust", "FABRİKA BİLGİLENDİRME"),
    bilgiMaddesi("tv6-tarife", "GÜNLÜK SIKIM TARİFESİ"),
    bilgiMaddesi("tv6-tamamlanan", "BUGÜN TAMAMLANAN")
  );
  hazir.before(sag);
  sag.append(hazir, bilgi);
  return true;
}

/** tv.js → ekranCiz sonunda (aynı /api/yaghane/gun cevabı). Varsayılan TV'de hiçbir şey yapmaz. */
export function tvV6Ciz(v) {
  if (!t.acik || !t.kuruldu || !v) {
    return;
  }
  const b = tvBilgi(v);
  const durum = $("tv6-durum");
  durum.textContent = b.hatAktif ? "Sıkım hattı aktif" : "Hat duraklatıldı";
  durum.classList.toggle("durdu", !b.hatAktif);
  $("tv6-tarife").textContent = b.tarife;
  $("tv6-tamamlanan").textContent = b.tamamlanan;
  const i = b.hatAktif ? tvIlerleme(v, Number(v.simdi) || Date.now()) : null;
  const cubuk = $("tv6-ilerleme");
  const yazi = $("tv6-ilerleme-yazi");
  cubuk.classList.toggle("gizli", !i);
  yazi.classList.toggle("gizli", !i);
  if (!i) {
    return;
  }
  cubuk.setAttribute("aria-valuenow", String(i.yuzde));
  cubuk.firstChild.className = "tv6-ilerleme-dolu tv6-g-" + i.basamak;
  yazi.textContent = "İşlem durumu: %" + i.yuzde + (i.tahmini ? " · Tahmini bitiş: " + i.tahmini : "");
}

if (typeof window !== "undefined" && typeof document !== "undefined" && typeof document.createElement === "function") {
  t.acik = secimOku();
  if (t.acik) {
    document.documentElement.classList.add("tv-v6");
    t.kuruldu = kur();
  }
}
