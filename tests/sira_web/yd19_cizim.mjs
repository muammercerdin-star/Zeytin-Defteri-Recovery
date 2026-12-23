// YD19 sonrası e2e kırılmasının birim testi (teslim ekranı yeniden çizimi):
// - Bir önceki müşterinin teslim formu gizli kapta kalır. Yeni müşterinin "Teslim et"i açılınca cari ağdan yeniden
//   okunurken o eski form görünmemeli ve ona dokunulamamalı (kâtibin yazdığı yeni form çizilince silinirdi; e2e'de
//   eski "Değiştir" düğmesi okunup yenisine basılıyor, üretici araması kapanıyordu).
// - Ad çözülürken başka sayfaya geçilirse eski teslimCiz yeni ekranın üstüne yazmaz.
// - Çevrimdışı saklama (cariSakla) ekran çizildikten sonra yapılır: internet varken teslim açılışı gecikmez.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const js = join(root, "web/sira/yaghane/js");

let n = 0;
let bad = 0;
function check(ok, m) {
  n++;
  if (!ok) {
    bad++;
    console.log("FAIL " + m);
  }
}

// ---------------------------------------------------------------- en küçük sahte DOM
class SahteEl {
  constructor(etiket) {
    this.tagName = String(etiket).toUpperCase();
    this.cocuklar = [];
    this.metin = "";
    this.dataset = {};
    this.style = {};
    this.attrs = {};
    this.id = "";
    this.hidden = false;
    this.parentNode = null;
    const siniflar = new Set();
    this.classList = {
      add: (...s) => s.forEach((x) => siniflar.add(x)),
      remove: (...s) => s.forEach((x) => siniflar.delete(x)),
      toggle: (x, z) => ((z === undefined ? !siniflar.has(x) : z) ? siniflar.add(x) : siniflar.delete(x)),
      contains: (x) => siniflar.has(x),
    };
  }
  set className(v) {
    String(v || "").split(/\s+/).filter(Boolean).forEach((x) => this.classList.add(x));
  }
  get textContent() {
    return this.metin + this.cocuklar.map((c) => (typeof c === "string" ? c : c.textContent)).join("");
  }
  set textContent(v) {
    this.cocuklar = [];
    this.metin = String(v);
  }
  append(...dugumler) {
    for (const d of dugumler) {
      if (d && typeof d === "object") {
        d.parentNode = this;
      }
      this.cocuklar.push(d);
    }
  }
  prepend(...dugumler) {
    this.cocuklar.unshift(...dugumler);
  }
  before() {}
  after() {}
  remove() {}
  replaceChildren(...dugumler) {
    this.cocuklar = [];
    this.metin = "";
    this.append(...dugumler);
  }
  setAttribute(a, v) {
    this.attrs[a] = String(v);
  }
  getAttribute(a) {
    return a in this.attrs ? this.attrs[a] : null;
  }
  removeAttribute(a) {
    delete this.attrs[a];
  }
  addEventListener() {}
  removeEventListener() {}
  focus() {}
  contains() {
    return false;
  }
  querySelector() {
    return null;
  }
  querySelectorAll() {
    return [];
  }
  /** Ağaçta kimliği olan öğe. */
  bul(id) {
    for (const c of this.cocuklar) {
      if (c && typeof c === "object") {
        if (c.id === id) {
          return c;
        }
        const ic = c.bul(id);
        if (ic) {
          return ic;
        }
      }
    }
    return null;
  }
}

globalThis.document = {
  createElement: (t) => new SahteEl(t),
  createTextNode: (t) => String(t),
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  activeElement: null,
  addEventListener() {},
  documentElement: new SahteEl("html"),
};

// ---------------------------------------------------------------- denetimli fetch
let fetchModu = "hemen";
const bekleyenFetch = [];
function cevap(govde) {
  const metin = JSON.stringify(govde);
  return { status: 200, ok: true, headers: { get: () => null }, text: async () => metin };
}
globalThis.fetch = async (yol) => {
  const govde = String(yol).startsWith("/api/yaghane/uretici") ? { ureticiler: [] } : { hareketler: [] };
  if (fetchModu === "hemen") {
    return cevap(govde);
  }
  return new Promise((coz) => bekleyenFetch.push(() => coz(cevap(govde))));
};
const turla = async (k = 20) => {
  for (let i = 0; i < k; i++) {
    await new Promise((r) => setTimeout(r, 0));
  }
};

const KA = await import(pathToFileURL(join(js, "kasa.js")).href);

const SATIR = { id: 7, sira_no: 3, kod: "1234", durum: "bitti", yag_kg: 170, kg: 800, kasa: 25, kap: "kasa", teslim: null, bitis: Date.now() };
const VERI = { ayar: { kasa_acik: 1 }, yaghane: { kisa_ad: "f", ad: "F" }, sira: [SATIR] };
let adBekleyen = null;
const basliklar = [];
KA.kasaYardimi({
  anahtarlar: () => ({ veri: "VERI_ANAHTARI" }),
  baslik: (ad) => basliklar.push(ad),
  adOf: () => (adBekleyen ? adBekleyen.promise : Promise.resolve("")),
});
KA.kasaVerisi(VERI, "tamam");
await turla();

// ===================================================================== 1) Eski teslim formu görünmez
const kap = KA.kasaKabi("teslim-et");
const eskiDugme = document.createElement("button");
eskiDugme.id = "teslim-uretici-degistir";
eskiDugme.setAttribute("aria-expanded", "false");
kap.append(eskiDugme);
// Önceki teslim bitti, kâtip "Teslim ve tahsilat" listesine döndü (teslim-et kabı gizli ama içi duruyor).
await KA.kasaSayfa("teslim", null);
fetchModu = "bekle";
const acilis = KA.kasaSayfa("teslim-et", 7);
check(kap.bul("teslim-uretici-degistir") === null, "yeni müşterinin teslimi açılırken önceki müşterinin formu (Değiştir düğmesi) kapta kalmaz");
check(kap.textContent.includes("hazırlanıyor"), "cari yüklenirken 'Teslim ekranı hazırlanıyor…' yazılır: " + kap.textContent);
check(basliklar[basliklar.length - 1] === "Teslim ve tahsilat", "başlıkta önceki müşterinin adı kalmaz");

// YD35: üretici kartında da önceki müşterinin borcu ve düğmeleri kalmaz.
const kartKabi = KA.kasaKabi("uretici");
const eskiKart = document.createElement("button");
eskiKart.id = "kart-tahsilat";
kartKabi.append(eskiKart);
void KA.kasaSayfa("uretici", 12);
check(kartKabi.bul("kart-tahsilat") === null && kartKabi.textContent.includes("açılıyor"), "yeni müşterinin kartı açılırken önceki müşterinin Tahsilat düğmesi kalmaz: " + kartKabi.textContent);
void KA.kasaSayfa("teslim-et", 7);

// ===================================================================== 2) Eski çizim yeni ekranın üstüne yazmaz
let coz = null;
adBekleyen = { promise: new Promise((r) => (coz = r)) };
fetchModu = "hemen";
while (bekleyenFetch.length) {
  bekleyenFetch.shift()();
}
await turla();
// teslimCiz adı çözmeyi bekliyor; bu arada kâtip başka sayfaya geçer.
await KA.kasaSayfa("teslim", null);
const onceki = kap.textContent;
coz("Hasan Çelik");
let hata = null;
await acilis.catch((e) => {
  hata = e;
});
await turla();
check(hata === null, "geç biten teslim çizimi hata vermez: " + (hata && hata.message));
check(kap.textContent === onceki && kap.bul("teslim-uretici-degistir") === null, "sayfadan çıkıldıktan sonra biten ad çözümü teslim formunu yeniden çizmez");

// ===================================================================== 3) İnternet varken saklama çizimden sonra
const kasaJs = readFileSync(join(js, "kasa.js"), "utf8");
const cariCekGovde = kasaJs.slice(kasaJs.indexOf("async function cariCek()"), kasaJs.indexOf("async function yalnizUreticilerCek()"));
check(cariCekGovde.indexOf("await cariUygula(u.body.ureticiler, satirlar);") < cariCekGovde.indexOf("cariSakla(dp()"), "cariSakla ekran (cariUygula) çizildikten sonra çalışır");

if (bad) {
  console.log("FAIL " + (n - bad) + "/" + n + " YD19 teslim ekranı yeniden çizimi (web)");
  process.exit(1);
}
console.log("PASS " + n + "/" + n + " YD19 teslim ekranı yeniden çizimi (web)");
