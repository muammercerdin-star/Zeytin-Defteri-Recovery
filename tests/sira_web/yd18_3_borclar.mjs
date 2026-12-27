// YD18.3 (Ç1') — Soğuk çevrimdışı kantar ekranında modül bayrakları (zs_cihaz_ayar) ve B-101 uyarı kartı:
// - Yalnız kişisel verisiz modül bayrakları (kantar_acik, kabul_acik) saklanır; isim, plaka, tutar, kayıt YOK.
// - Soğuk çevrimdışı + saklı bayrak açık → 1. Tartım yerinde B-101 uyarı kartı çıkar, çalışmayan form çıkmaz.
// - Bağlantı gelince (/gun 200) uyarı kartı kendiliğinden normal 1. Tartım formuna (veya kantar istasyonuna) döner.
// - Saklı bayrak yok veya kapalı → bugünkü davranış (uyarı kartı da form da yok).
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const yag = join(root, "web/sira/yaghane");
const js = join(yag, "js");

const CE = await import(pathToFileURL(join(js, "cihazEkran.js")).href);
const { SURUM } = await import(pathToFileURL(join(js, "surum.js")).href);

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
  const ok = JSON.stringify(a) === JSON.stringify(b);
  check(ok, ok ? m : m + " (beklenen " + JSON.stringify(b) + ", gelen " + JSON.stringify(a) + ")");
}

function sahteDepo(baslangic = {}) {
  const m = new Map(Object.entries(baslangic));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    key: (i) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
    _hepsi: () => Object.fromEntries(m.entries()),
  };
}

// ===================================================================== 1) Sürüm ve saf bayrak yardımcıları
{
  const sw = readFileSync(join(yag, "sw.js"), "utf8");
  esit(SURUM, "zs-102", "surum.js = zs-102");
  check(sw.includes('const SURUM = "zs-102";'), "sw.js = zs-102");
  esit(CE.CIHAZ_AYAR_ANAHTARI, "zs_cihaz_ayar", "saklı bayrak anahtarı zs_cihaz_ayar");

  const hassasGun = {
    gun: "2026-12-21",
    yaghane: { id: 1, ad: "Ortahan Yağhane", kisa_ad: "ortahan" },
    ben: { kullanici_adi: "kantar1", rol: "ofis" },
    cihaz: { id: 9, rol: "kantar", ad: "Kantar 1" },
    ayar: {
      anahtar_izi: "GIZLI_IZ_1234",
      ucret_kg: 12.5,
      teneke16_kurus: 25000,
      kantar_acik: 1,
      kabul: { goc: true, acik: false, box_dara_kg: 32 },
    },
    sira: [{ id: 1, kod: "4321", ad_sifreli: "1.ALI_VELI", plaka_sifreli: "1.45ABC123", kg: 1500 }],
    kabuller: [{ id: 2, plaka_sifreli: "1.35XYZ99", brut_kg: 3200 }],
  };

  const ayik = CE.cihazModulBayraklariAyikla(hassasGun);
  esit(ayik, { kantar_acik: true, kabul_acik: false }, "ayıkla: yalnız boolean modül bayrakları");
  esit(Object.keys(ayik).sort(), ["kabul_acik", "kantar_acik"], "ayıkla: fazladan hiçbir alan yok");

  const depo = sahteDepo();
  CE.cihazModulBayraklariKaydet(hassasGun, depo);
  const ham = depo.getItem("zs_cihaz_ayar");
  check(typeof ham === "string" && ham.length > 0, "zs_cihaz_ayar yazıldı");
  for (const yasak of ["Ortahan", "ortahan", "kantar1", "GIZLI_IZ", "ALI", "45ABC", "35XYZ", "4321", "12.5", "25000", "ucret", "sira", "plaka", "tel", "ad"]) {
    check(!ham.includes(yasak), "zs_cihaz_ayar içinde kişisel/hassas veri yok: " + yasak);
  }
  esit(CE.cihazModulBayraklariOku(depo), { kantar_acik: true, kabul_acik: false }, "saklı bayraklar geri okunur");

  // Destek oturumu saklı bayrakları ezmez
  const destekGun = { ...hassasGun, destek: true, ayar: { kantar_acik: 0, kabul: { acik: false } } };
  esit(CE.cihazModulBayraklariAyikla(destekGun), null, "destek: true oturumunda bayrak ayıklanmaz");
  CE.cihazModulBayraklariKaydet(destekGun, depo);
  esit(CE.cihazModulBayraklariOku(depo), { kantar_acik: true, kabul_acik: false }, "destek oturumu mevcut zs_cihaz_ayar'ı değiştirmez");

  // Bozuk veya boş depo güvenli null döner
  esit(CE.cihazModulBayraklariOku(sahteDepo()), null, "bayrak yoksa null");
  esit(CE.cihazModulBayraklariOku(sahteDepo({ zs_cihaz_ayar: "{bozuk" })), null, "bozuk JSON'da null");
  esit(CE.cihazModulBayraklariOku(sahteDepo({ zs_cihaz_ayar: "[]" })), null, "dizi JSON'da null");

  // 401 CIHAZ_IPTAL temizliği zs_cihaz_ayar'ı da siler
  const iptalDepo = sahteDepo({
    zs_cihaz_kurulu: "1",
    zs_cihaz_rol: "kantar",
    zs_cihaz_kisa_ad: "ortahan",
    zs_cihaz_ayar: '{"kantar_acik":true,"kabul_acik":false}',
    zs_anahtar_ortahan: "TEST-PAROLA",
  });
  let yonlenen = "";
  CE.cihazIptalTemizle(iptalDepo, (u) => {
    yonlenen = u;
  });
  esit(iptalDepo.getItem("zs_cihaz_ayar"), null, "CIHAZ_IPTAL temizliğinde zs_cihaz_ayar da silinir");
  esit(yonlenen, "/kur/?iptal=1", "CIHAZ_IPTAL yönlendirmesi korunur");
}

// ===================================================================== 2) Gerçek ofis.html + ofis.js soğuk çevrimdışı → bağlantı dönüşü senaryoları
const altBetik = `
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const cfg = JSON.parse(process.env.TEST_CFG);

function classListKur(el) {
  const set = new Set();
  const senk = () => { el._className = [...set].join(" "); };
  return {
    add(...adlar) { for (const a of adlar) if (a) set.add(a); senk(); },
    remove(...adlar) { for (const a of adlar) set.delete(a); senk(); },
    toggle(a, z) { const v = z === undefined ? !set.has(a) : Boolean(z); if (v) set.add(a); else set.delete(a); senk(); return v; },
    contains(a) { return set.has(a); },
    _yukle(str) { set.clear(); for (const x of String(str || "").split(/\\s+/)) if (x) set.add(x); senk(); },
  };
}

function tekSeciciEslesir(el, parca) {
  if (!el || el.nodeType !== 1) return false;
  let k = parca.trim();
  if (!k) return false;
  if (k.includes(":not(")) {
    const m = k.match(/^([^:]*):not\\(([^)]+)\\)$/);
    if (m) {
      const ana = m[1] ? tekSeciciEslesir(el, m[1]) : true;
      return ana && !tekSeciciEslesir(el, m[2]);
    }
  }
  const attrMatches = [...k.matchAll(/\\[([^=\\]]+)(?:=['"]?([^'"\\]]+)['"]?)?\\]/g)];
  k = k.replace(/\\[[^\\]]+\\]/g, "");
  for (const am of attrMatches) {
    const ad = am[1];
    const bek = am[2];
    const gercek = el.getAttribute(ad);
    if (bek === undefined) { if (gercek === null) return false; }
    else if (gercek !== bek) return false;
  }
  const idM = k.match(/#([A-Za-z0-9_-]+)/);
  if (idM && el.id !== idM[1]) return false;
  k = k.replace(/#[A-Za-z0-9_-]+/g, "");
  const clsM = [...k.matchAll(/\\.([A-Za-z0-9_-]+)/g)].map((x) => x[1]);
  for (const c of clsM) { if (!el.classList.contains(c)) return false; }
  k = k.replace(/\\.[A-Za-z0-9_-]+/g, "");
  if (k && el.tagName.toLowerCase() !== k.toLowerCase()) return false;
  return true;
}

function seciciEslesir(el, secici) {
  for (const dal of secici.split(",")) {
    const temizDal = dal.replace(/\\s*>\\s*/g, " ");
    const adimlar = temizDal.trim().split(/\\s+/).filter(Boolean);
    if (!adimlar.length) continue;
    if (!tekSeciciEslesir(el, adimlar[adimlar.length - 1])) continue;
    let cur = el.parentNode;
    let i = adimlar.length - 2;
    while (i >= 0 && cur) {
      if (tekSeciciEslesir(cur, adimlar[i])) i--;
      cur = cur.parentNode;
    }
    if (i < 0) return true;
  }
  return false;
}

class SahteNode {}
globalThis.Node = SahteNode;

function dugumKur(tag, nodeType = 1) {
  const attrs = new Map();
  const listeners = new Map();
  const el = {
    nodeType,
    tagName: String(tag || "").toUpperCase(),
    parentNode: null,
    get parentElement() { return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null; },
    childNodes: [],
    get children() { return this.childNodes.filter((c) => c.nodeType === 1); },
    get firstChild() { return this.childNodes[0] || null; },
    get lastChild() { return this.childNodes[this.childNodes.length - 1] || null; },
    get previousElementSibling() {
      if (!this.parentNode) return null;
      const ch = this.parentNode.children;
      const i = ch.indexOf(this);
      return i > 0 ? ch[i - 1] : null;
    },
    get nextElementSibling() {
      if (!this.parentNode) return null;
      const ch = this.parentNode.children;
      const i = ch.indexOf(this);
      return i >= 0 && i < ch.length - 1 ? ch[i + 1] : null;
    },
    get isConnected() { let p = this; while (p) { if (p === document) return true; p = p.parentNode; } return false; },
    _id: "",
    get id() { return this._id; },
    set id(v) { this._id = String(v || ""); attrs.set("id", this._id); },
    _className: "",
    get className() { return this._className; },
    set className(v) { this.classList._yukle(v); },
    _text: "",
    get textContent() {
      if (this.nodeType === 3) return this._text;
      if (this.childNodes.length === 0) return this._text;
      return this.childNodes.map((c) => c.textContent).join("");
    },
    set textContent(v) {
      this.childNodes = [];
      this._text = String(v === null || v === undefined ? "" : v);
    },
    value: "",
    defaultValue: "",
    checked: false,
    disabled: false,
    readOnly: false,
    open: false,
    hidden: false,
    type: "",
    href: "",
    htmlFor: "",
    dataset: {},
    setAttribute(a, v) {
      const s = String(v);
      attrs.set(a, s);
      if (a === "id") this._id = s;
      if (a === "class") this.classList._yukle(s);
      if (a.startsWith("data-")) {
        const camel = a.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        this.dataset[camel] = s;
      }
    },
    getAttribute(a) {
      if (a === "id") return this._id || null;
      if (a === "class") return this._className || null;
      if (a.startsWith("data-")) {
        const camel = a.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        if (camel in this.dataset) return String(this.dataset[camel]);
      }
      return attrs.has(a) ? attrs.get(a) : null;
    },
    removeAttribute(a) {
      attrs.delete(a);
      if (a.startsWith("data-")) {
        const camel = a.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        delete this.dataset[camel];
      }
    },
    appendChild(c) {
      if (c.parentNode) c.remove();
      c.parentNode = this;
      this.childNodes.push(c);
      return c;
    },
    append(...items) {
      for (const it of items) {
        if (it === null || it === undefined) continue;
        this.appendChild(typeof it === "string" ? document.createTextNode(it) : it);
      }
    },
    replaceChildren(...items) {
      for (const c of [...this.childNodes]) {
        c.parentNode = null;
      }
      this.childNodes = [];
      this._text = "";
      this.append(...items);
    },
    prepend(...items) {
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        if (it === null || it === undefined) continue;
        const node = typeof it === "string" ? document.createTextNode(it) : it;
        if (node.parentNode) node.remove();
        node.parentNode = this;
        this.childNodes.unshift(node);
      }
    },
    insertBefore(yeni, ref) {
      if (yeni.parentNode) yeni.remove();
      yeni.parentNode = this;
      const idx = ref ? this.childNodes.indexOf(ref) : -1;
      if (idx === -1) this.childNodes.push(yeni);
      else this.childNodes.splice(idx, 0, yeni);
      return yeni;
    },
    after(...items) {
      if (!this.parentNode) return;
      const p = this.parentNode;
      let idx = p.childNodes.indexOf(this) + 1;
      for (const it of items) {
        const node = typeof it === "string" ? document.createTextNode(it) : it;
        if (node.parentNode) node.remove();
        node.parentNode = p;
        p.childNodes.splice(idx++, 0, node);
      }
    },
    remove() {
      if (!this.parentNode) return;
      const i = this.parentNode.childNodes.indexOf(this);
      if (i !== -1) this.parentNode.childNodes.splice(i, 1);
      this.parentNode = null;
    },
    contains(hedef) {
      let cur = hedef;
      while (cur) { if (cur === this) return true; cur = cur.parentNode; }
      return false;
    },
    matches(s) { return seciciEslesir(this, s); },
    closest(s) { let c = this; while (c && c.nodeType === 1) { if (seciciEslesir(c, s)) return c; c = c.parentNode; } return null; },
    querySelectorAll(s) {
      const out = [];
      const gez = (d) => {
        for (const c of d.childNodes) {
          if (c.nodeType === 1) {
            if (seciciEslesir(c, s)) out.push(c);
            gez(c);
          }
        }
      };
      gez(this);
      return out;
    },
    querySelector(s) { return this.querySelectorAll(s)[0] || null; },
    addEventListener(ad, fn) { if (!listeners.has(ad)) listeners.set(ad, []); listeners.get(ad).push(fn); },
    removeEventListener(ad, fn) { const l = listeners.get(ad); if (l) listeners.set(ad, l.filter((x) => x !== fn)); },
    focus() {},
    blur() {},
    click() { for (const fn of listeners.get("click") || []) fn({ preventDefault() {}, stopPropagation() {}, target: this }); },
    getBoundingClientRect() { return { width: 1200, height: 60 }; },
    getContext() { return { fillStyle: "", fillRect() {} }; },
  };
  Object.setPrototypeOf(el, SahteNode.prototype);
  el.classList = classListKur(el);
  return el;
}

const document = dugumKur("#document", 9);
const htmlEl = dugumKur("html");
const headEl = dugumKur("head");
const bodyEl = dugumKur("body");
document.documentElement = htmlEl;
document.head = headEl;
document.body = bodyEl;
document.appendChild(htmlEl);
htmlEl.appendChild(headEl);
htmlEl.appendChild(bodyEl);
document.visibilityState = "visible";
document.hidden = false;
document.activeElement = null;
document.createElement = (t) => dugumKur(t, 1);
document.createDocumentFragment = () => dugumKur("#document-fragment", 11);
document.createTextNode = (t) => { const x = dugumKur("#text", 3); x._text = String(t || ""); return x; };
document.getElementById = (id) => document.querySelector("#" + id);
document.adoptedStyleSheets = [];
document.title = "";

const htmlMetin = readFileSync(cfg.htmlYol, "utf8");
const bodyIcerik = (htmlMetin.match(/<body>([\\s\\S]*?)<\\/body>/) || ["", ""])[1];
const voidler = new Set(["input", "meta", "link", "br", "hr", "img", "col", "area", "base", "source"]);
const yigin = [bodyEl];
const tokRe = /<(\\/)?([a-zA-Z0-9-]+)([^>]*)>/g;
let m;
while ((m = tokRe.exec(bodyIcerik))) {
  const kapama = Boolean(m[1]);
  const tag = m[2].toLowerCase();
  const attrStr = m[3] || "";
  if (kapama) {
    while (yigin.length > 1 && yigin[yigin.length - 1].tagName.toLowerCase() !== tag) yigin.pop();
    if (yigin.length > 1) yigin.pop();
    continue;
  }
  const dugum = dugumKur(tag);
  for (const am of attrStr.matchAll(/([a-zA-Z0-9_-]+)(?:="([^"]*)")?/g)) {
    dugum.setAttribute(am[1], am[2] === undefined ? "" : am[2]);
  }
  yigin[yigin.length - 1].appendChild(dugum);
  if (!voidler.has(tag) && !attrStr.trim().endsWith("/")) yigin.push(dugum);
}

const lsMap = new Map(Object.entries(cfg.localStorage || {}));
const ssMap = new Map();
const depoKur = (harita) => ({
  getItem: (k) => (harita.has(k) ? harita.get(k) : null),
  setItem: (k, v) => harita.set(k, String(v)),
  removeItem: (k) => harita.delete(k),
  clear: () => harita.clear(),
  key: (i) => [...harita.keys()][i] ?? null,
  get length() { return harita.size; },
});
const localStorage = depoKur(lsMap);
const sessionStorage = depoKur(ssMap);

const hatalar = [];
const loc = {
  origin: "https://sira.zeytindefteri.tr",
  host: "sira.zeytindefteri.tr",
  pathname: "/yaghane/ofis.html",
  search: "?gorunum=yeni",
  hash: "#kantar",
  href: "https://sira.zeytindefteri.tr/yaghane/ofis.html?gorunum=yeni#kantar",
  replace() {},
  reload() {},
};

globalThis.document = document;
globalThis.localStorage = localStorage;
globalThis.sessionStorage = sessionStorage;
globalThis.location = loc;
globalThis.history = { replaceState(_s, _t, u) { if (u) loc.hash = String(u); }, pushState(_s, _t, u) { if (u) loc.hash = String(u); } };
Object.defineProperty(globalThis, "navigator", { value: { userAgent: "Chrome/131.0 Safari/537.36", onLine: !cfg.agYok }, configurable: true });
const zamanlayicilar = [];
globalThis.setInterval = () => 0;
globalThis.clearInterval = () => {};
globalThis.setTimeout = (fn, ms) => {
  const id = zamanlayicilar.length + 1;
  zamanlayicilar.push({ id, fn, ms });
  return id;
};
globalThis.clearTimeout = () => {};
globalThis.window = {
  document,
  localStorage,
  sessionStorage,
  location: loc,
  history: globalThis.history,
  navigator: globalThis.navigator,
  crypto: globalThis.crypto,
  addEventListener() {},
  removeEventListener() {},
  matchMedia: () => ({ matches: false, addEventListener() {} }),
  scrollTo() {},
  print() {},
  setTimeout: globalThis.setTimeout,
  clearTimeout: globalThis.clearTimeout,
  setInterval: globalThis.setInterval,
  clearInterval: globalThis.clearInterval,
};

process.on("uncaughtException", (e) => hatalar.push("uncaught:" + (e && e.stack ? e.stack.split("\\n")[0] : String(e))));
process.on("unhandledRejection", (e) => hatalar.push("rejection:" + (e && e.message ? e.message : String(e))));

let gunCagri = 0;
globalThis.fetch = async (url) => {
  const yol = String(url);
  const yanit = (status, nesne) => ({
    status,
    ok: status >= 200 && status < 300,
    headers: new Headers(),
    json: async () => nesne,
    text: async () => (nesne === null || nesne === undefined ? "" : JSON.stringify(nesne)),
  });
  if (yol.startsWith("/api/yaghane/gun")) {
    const idx = gunCagri++;
    const adim = cfg.gunAdimlari[Math.min(idx, cfg.gunAdimlari.length - 1)];
    if (adim.hata) {
      throw new Error("ag yok");
    }
    return yanit(adim.status, adim.body);
  }
  if (yol.startsWith("/api/yaghane/uretici")) {
    return yanit(200, { ureticiler: [] });
  }
  if (yol.startsWith("/api/yaghane/hata")) {
    return yanit(204, null);
  }
  return yanit(200, {});
};

const bekle = async () => {
  for (let i = 0; i < 6; i++) {
    await new Promise((r) => setImmediate(r));
  }
};

function durumOku() {
  const uyari = document.querySelector("#kantar-cevrimdisi-uyari");
  const form = document.querySelector("#kantar-giris-form");
  const istasyon = document.querySelector("#kantar-istasyon:not(.gizli)");
  return {
    cihazOturumu: htmlEl.classList.contains("cihaz-oturumu"),
    cihazRolKantar: htmlEl.classList.contains("cihaz-rol-kantar"),
    kantarIstasyonAcik: htmlEl.classList.contains("kantar-istasyon-acik") && Boolean(istasyon),
    uyariVar: Boolean(uyari),
    uyariRole: uyari ? uyari.getAttribute("role") : null,
    uyariKod: uyari ? uyari.getAttribute("data-hata-kod") : null,
    uyariMetin: uyari ? uyari.textContent : "",
    formVar: Boolean(form),
    ls: Object.fromEntries(lsMap.entries()),
  };
}

new Function(readFileSync(cfg.gorunumJs, "utf8"))();
await import(pathToFileURL(cfg.girisJs).href);
await bekle();

const cevrimdisiSonra = durumOku();

let baglantiSonra = null;
if (cfg.baglantiGelsin) {
  const yenidenDene = zamanlayicilar.find((z) => z.ms === 2500);
  if (yenidenDene) {
    await yenidenDene.fn();
    await bekle();
  }
  baglantiSonra = durumOku();
}

console.log(JSON.stringify({ hatalar, cevrimdisiSonra, baglantiSonra }));
`;

function senaryoKos(cfg) {
  const r = spawnSync(process.execPath, ["--no-warnings", "--input-type=module", "-e", altBetik], {
    env: { ...process.env, TEST_CFG: JSON.stringify(cfg) },
    encoding: "utf8",
  });
  check(r.status === 0, "alt süreç çıkış 0 (" + cfg.ad + "): " + (r.stderr || "").trim());
  const son = (r.stdout || "").trim().split("\n").pop() || "{}";
  return JSON.parse(son);
}

const T = Date.now();
function kantarGun({ kantarAcik = true, kabulAcik = false } = {}) {
  return {
    simdi: T,
    gun: "2026-12-21",
    saat: "08:15",
    web_surum: SURUM,
    yaghane: { id: 1, ad: "Ortahan Yağhane", kisa_ad: "ortahan" },
    ben: { kullanici_adi: "cihaz_kantar", rol: "ofis" },
    cihaz: { id: 9, rol: "kantar", ad: "Kantar 1", anahtarli: true },
    ayar: {
      anahtar_izi: "TESTIZ1234567",
      kapasite_kg_saat: 1200,
      gun_baslangic: "05:00",
      yag_birimi: "litre",
      kantar_acik: kantarAcik,
      kabul: { goc: true, acik: kabulAcik, box_dara_kg: 32 },
    },
    ozet: { bekleyen: 0, isleniyor: 0, bekleyen_kg: 0, islenen_kg: 0, yag_kg: 0, biter: null },
    sira: [{ id: 11, sira_no: 1, kod: "5544", durum: "sirada", konum: 1, kap: "dokme", kasa: 0, kg: 1200, ad_sifreli: "1.MEHMET", plaka_sifreli: "1.45KK999" }],
    kabuller: [],
    yetki: { goc: true, yonetim_patron: 1, ben_patron: false },
  };
}

const temelCihaz = {
  zs_cihaz_kurulu: "1",
  zs_cihaz_rol: "kantar",
  zs_cihaz_kisa_ad: "ortahan",
  zd_gorunum: "yeni",
};

// 2a) Soğuk çevrimdışı + saklı bayrak (kantar_acik: true) → B-101 uyarı kartı, form YOK; bağlantı gelince kendiliğinden 1. Tartım formu!
{
  const s = senaryoKos({
    ad: "soğuk çevrimdışı + saklı bayrak → bağlantı dönüşü",
    htmlYol: join(yag, "ofis.html"),
    gorunumJs: join(js, "gorunum.js"),
    girisJs: join(js, "ofis.js"),
    agYok: true,
    localStorage: {
      ...temelCihaz,
      zs_cihaz_ayar: JSON.stringify({ kantar_acik: true, kabul_acik: false }),
    },
    gunAdimlari: [
      { hata: true },
      { status: 200, body: kantarGun({ kantarAcik: true, kabulAcik: false }) },
    ],
    baglantiGelsin: true,
  });
  esit(s.hatalar, [], "2a: 0 JS hatası");
  check(s.cevrimdisiSonra.cihazOturumu && s.cevrimdisiSonra.cihazRolKantar, "2a çevrimdışı: kantar cihazı kilitli açılır");
  check(s.cevrimdisiSonra.uyariVar, "2a çevrimdışı: B-101 uyarı kartı görünür");
  esit(s.cevrimdisiSonra.uyariRole, "alert", "2a çevrimdışı: uyarı kartı role=alert");
  esit(s.cevrimdisiSonra.uyariKod, "B-101", "2a çevrimdışı: data-hata-kod=B-101");
  check(s.cevrimdisiSonra.uyariMetin.includes("İnternet yok — araç girişi şu an kaydedilemiyor"), "2a çevrimdışı: başlık doğru");
  check(
    s.cevrimdisiSonra.uyariMetin.includes("Göstergedeki kiloyu ve plakayı kağıda not edin. Bağlantı gelince bu ekrandan girin; sıra numarası o zaman verilir."),
    "2a çevrimdışı: yönlendirme metni doğru"
  );
  check(s.cevrimdisiSonra.uyariMetin.includes("B-101"), "2a çevrimdışı: B-101 arıza kodu kartta görünür");
  check(!s.cevrimdisiSonra.formVar, "2a çevrimdışı: çalışmayan 1. Tartım formu gösterilmez");

  check(s.baglantiSonra && !s.baglantiSonra.uyariVar, "2a bağlantı gelince: uyarı kartı kalkar");
  check(s.baglantiSonra && s.baglantiSonra.formVar, "2a bağlantı gelince: 1. Tartım formu kendiliğinden gelir");
  esit(s.baglantiSonra.ls.zs_cihaz_ayar, '{"kantar_acik":true,"kabul_acik":false}', "2a /gun sonrası zs_cihaz_ayar yalnız kişisel verisiz bayrakları saklar");
}

// 2b) Soğuk çevrimdışı + saklı bayrak YOK → bugünkü davranış (ne uyarı kartı ne form)
{
  const s = senaryoKos({
    ad: "soğuk çevrimdışı + saklı bayrak yok",
    htmlYol: join(yag, "ofis.html"),
    gorunumJs: join(js, "gorunum.js"),
    girisJs: join(js, "ofis.js"),
    agYok: true,
    localStorage: { ...temelCihaz },
    gunAdimlari: [{ hata: true }],
  });
  esit(s.hatalar, [], "2b: 0 JS hatası");
  check(s.cevrimdisiSonra.cihazOturumu && s.cevrimdisiSonra.cihazRolKantar, "2b: kantar cihazı kilitli açılır");
  check(!s.cevrimdisiSonra.uyariVar && !s.cevrimdisiSonra.formVar, "2b: saklı bayrak yokken ne uyarı kartı ne form görünür (bugünkü davranış)");
}

// 2c) Soğuk çevrimdışı + saklı bayrak kapalı (kantar_acik: false, kabul_acik: false) → uyarı kartı da form da yok
{
  const s = senaryoKos({
    ad: "soğuk çevrimdışı + saklı bayrak kapalı",
    htmlYol: join(yag, "ofis.html"),
    gorunumJs: join(js, "gorunum.js"),
    girisJs: join(js, "ofis.js"),
    agYok: true,
    localStorage: {
      ...temelCihaz,
      zs_cihaz_ayar: JSON.stringify({ kantar_acik: false, kabul_acik: false }),
    },
    gunAdimlari: [{ hata: true }],
  });
  esit(s.hatalar, [], "2c: 0 JS hatası");
  check(!s.cevrimdisiSonra.uyariVar && !s.cevrimdisiSonra.formVar, "2c: kantar kapalı saklı bayrakta ne uyarı kartı ne form");
}

// 2d) Soğuk çevrimdışı + kabul_acik: true → uyarı kartı, form yok; bağlantı gelince kantar istasyonu açılır, uyarı kalkar
{
  const s = senaryoKos({
    ad: "soğuk çevrimdışı + kabul_acik true → kantar istasyonu dönüşü",
    htmlYol: join(yag, "ofis.html"),
    gorunumJs: join(js, "gorunum.js"),
    girisJs: join(js, "ofis.js"),
    agYok: true,
    localStorage: {
      ...temelCihaz,
      zs_cihaz_ayar: JSON.stringify({ kantar_acik: true, kabul_acik: true }),
    },
    gunAdimlari: [
      { hata: true },
      { status: 200, body: kantarGun({ kantarAcik: true, kabulAcik: true }) },
    ],
    baglantiGelsin: true,
  });
  esit(s.hatalar, [], "2d: 0 JS hatası");
  check(s.cevrimdisiSonra.uyariVar && !s.cevrimdisiSonra.formVar, "2d çevrimdışı: uyarı kartı görünür, form yok");
  check(s.baglantiSonra && !s.baglantiSonra.uyariVar && s.baglantiSonra.kantarIstasyonAcik, "2d bağlantı gelince: uyarı kalkar, kantar istasyon ekranı açılır");
  esit(s.baglantiSonra.ls.zs_cihaz_ayar, '{"kantar_acik":true,"kabul_acik":true}', "2d /gun sonrası zs_cihaz_ayar güncel");
}

// ===================================================================== 3) Ç3(a) dar ekran araç sarma ve Ç3(b) H5 belge-göreli ölçüm
{
  const panelCss = readFileSync(join(yag, "panel.css"), "utf8");
  const medya900 = panelCss.slice(panelCss.indexOf("@media (max-width: 900px)"));
  check(
    medya900.includes(".panel-araclar #durakla-yer, .panel-araclar #yeni-ac { flex: 1 1 auto; }"),
    "Ç3a: @media (max-width: 900px) içinde #durakla-yer ve #yeni-ac flex: 1 1 auto (390 px yatay taşma yok)"
  );
  check(
    !medya900.includes(".panel-araclar #durakla-yer, .panel-araclar #yeni-ac { flex: 1 1 0; }"),
    "Ç3a: eski flex: 1 1 0 kuralı kaldırıldı"
  );

  const e2eJs = readFileSync(join(root, "tests/sira_e2e/e2e.mjs"), "utf8");
  check(
    e2eJs.includes('document.querySelector(".panel-ust").getBoundingClientRect().top + window.scrollY') &&
      e2eJs.includes("ust.getBoundingClientRect().top + window.scrollY"),
    "Ç3b: e2e.mjs H5 kayma ölçümü belge-göreli (top + window.scrollY)"
  );
}

if (bad) {
  console.log("FAIL " + (n - bad) + "/" + n + " YD18.3 borçlar (web)");
  process.exit(1);
}
console.log("PASS " + n + "/" + n + " YD18.3 borçlar (web)");
