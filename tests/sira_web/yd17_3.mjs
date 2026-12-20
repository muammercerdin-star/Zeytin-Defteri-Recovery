// YD17.3 web testleri: 20 Aralık pilot öncesi 7 kritik düzeltme (H1–H7).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const siraKok = join(root, "web/sira");
const yag = join(siraKok, "yaghane");
const js = join(yag, "js");
const yukle = (d) => import(pathToFileURL(join(js, d)).href);
const oku = (...yol) => readFileSync(join(...yol), "utf8");

const PM = await yukle("panel-menu.js");
const VH = await yukle("v6Hesap.js");

let n = 0;
let bad = 0;

function check(ok, m) {
  n++;
  if (!ok) {
    bad++;
    console.log("FAIL " + m);
  }
}

function esit(a, b, m) {
  const es = JSON.stringify(a) === JSON.stringify(b);
  check(es, m + ": " + JSON.stringify(a) + " beklenen " + JSON.stringify(b));
}

// ---------------------------------------------------------------- H1: Büyük düğmeli ekranda üst sırada yeşil "+ Yeni müşteri"
{
  const panelCss = oku(yag, "panel.css");
  const v6Css = oku(yag, "v6.css");
  check(
    !panelCss.includes("html.yeni-panel.saha-modu .panel-araclar #yeni-ac { display: none; }"),
    "H1 panel.css büyük düğmeli ekranda üst sıradaki #yeni-ac düğmesini gizlemiyor"
  );
  check(
    v6Css.includes("html.yeni-panel.v6 .panel-araclar #yeni-ac { background: var(--p-yesil); border-color: var(--p-yesil); color: #FFFFFF; }"),
    "H1 üst sıradaki #yeni-ac yeşil renk kuralını koruyor"
  );
  // Günlük iş, para, müşteri ve stok sayfalarında görünür; yönetim ve Raporlar'da gizli
  const gorunurSayfalar = [
    "ozet", "sira", "teslim", "teslim-et", "bitenler", "kantar",
    "kasa", "masraflar", "gunsonu",
    "ureticiler", "cari", "uretici",
    "depo", "ambalaj", "pirina",
  ];
  const gizliSayfalar = ["ayarlar", "anahtar", "kullanicilar", "kullanim", "rapor", "kayitlar", "bakim", "iz"];
  for (const s of gorunurSayfalar) {
    esit(PM.yeniAcGorunurMu(s), true, "H1 " + s + " sayfasında + Yeni müşteri görünür");
    esit(PM.yeniAcHedefSayfa(s, true), null, "H1 büyük düğmeli ekranda " + s + " sayfasında form yerinde açılır");
  }
  for (const s of gizliSayfalar) {
    esit(PM.yeniAcGorunurMu(s), false, "H1 " + s + " sayfasında + Yeni müşteri gizli");
  }
  for (const s of VH.YONETIM_SAYFALARI) {
    check(
      v6Css.includes('html.yeni-panel.v6[data-sayfa="' + s + '"] .panel-araclar > :not(#saha-ust-dugme)'),
      "H1 yönetim sayfası (" + s + ") üst barda yalnız Saha modu kuralı korunur"
    );
  }
  for (const s of ["rapor", "kayitlar", "bakim", "iz"]) {
    check(
      v6Css.includes('html.yeni-panel.v6[data-sayfa="' + s + '"] .panel-araclar #yeni-ac'),
      "H1 " + s + " sayfasında #yeni-ac CSS ile gizli"
    );
  }
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD17.3 pilot öncesi düzeltmeler (web)");
process.exit(bad ? 1 : 0);
