// YD18.2 (B) — Destek oturumu cihaz kilidi ve ek güvenlik testleri:
// - Saf fonksiyonlar: etkinCihaz, kantarIstasyonAcikMi, yagciIstasyonAcikMi, kasaHazirMi, panel-menu, destekEkrani, gunOnbellek.
// - Kantar, havuz ve dolum kayıtlı tarayıcıların her biri için gerçek ofis.html / havuzcu.html açılışı:
//   * Destek oturumu açık (taze 200 destek: true) → tam ofis paneli + yardım paneli; isimler gizli; cihaz işaretleri aynı.
//   * Destek oturumu kapalı → kilitli ekran (menü ve yardım paneli DOM'da yok).
//   * Destek oturumu kapanınca (401) → kilitli ekrana geri döner; cihaz işaretleri aynı.
//   * Sahte istemci bayraklarıyla (?destek=1, localStorage, sessionStorage) kilit açılmaz.
// - Ek güvenlik:
//   (1) Saklı gövdede destek: true + ağ yok → kilitli;
//   (2) 304 + bitis geçmiş → kilitli (hemen geri konur);
//   (3) 304 + bitis gelecekte → açık kalır (kapalıyken 304 kilidi açmaz);
//   (4) Sayfa yenilenir → kilitli başlar, taze 200 destek: true gelince açılır.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const yag = join(root, "web/sira/yaghane");
const js = join(yag, "js");

const CE = await import(pathToFileURL(join(js, "cihazEkran.js")).href);
const KH = await import(pathToFileURL(join(js, "kantarIstasyonHesap.js")).href);
const YH = await import(pathToFileURL(join(js, "yagciHesap.js")).href);
const KA = await import(pathToFileURL(join(js, "kasa.js")).href);
const PM = await import(pathToFileURL(join(js, "panel-menu.js")).href);
const AH = await import(pathToFileURL(join(js, "aramaHesap.js")).href);
const DG = await import(pathToFileURL(join(js, "destekGorunum.js")).href);
const DE = await import(pathToFileURL(join(js, "destekEkrani.js")).href);
const GO = await import(pathToFileURL(join(js, "gunOnbellek.js")).href);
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

// ===================================================================== 1) Saf yardımcılar ve sürüm zs-109
{
  const sw = readFileSync(join(yag, "sw.js"), "utf8");
  esit(SURUM, "zs-109", "surum.js = zs-109");
  check(sw.includes('const SURUM = "zs-109";'), "sw.js = zs-109");

  for (const rol of ["kantar", "havuz", "dolum"]) {
    esit(CE.etkinCihaz({ destek: true, cihaz: { id: 1, rol } }), null, "etkinCihaz destek=true iken " + rol + " kilidini atlar");
    esit(CE.etkinCihazRolu({ destek: true, cihaz: { id: 1, rol } }), null, "etkinCihazRolu destek=true iken null (" + rol + ")");
    esit(CE.etkinCihazRolu({ cihaz: { id: 1, rol } }), rol, "etkinCihazRolu normal oturumda " + rol);
  }

  const kabulAcik = { kantar_acik: true, kabul: { goc: true, acik: true, box_dara_kg: 32 } };
  esit(KH.kantarIstasyonAcikMi({ destek: true, cihaz: { rol: "kantar" }, ayar: kabulAcik }), false, "kantarIstasyonAcikMi destek oturumunda false");
  esit(KH.kantarIstasyonAcikMi({ cihaz: { rol: "kantar" }, ayar: kabulAcik }), true, "kantarIstasyonAcikMi normal kantar cihazında true");
  esit(YH.yagciIstasyonAcikMi({ destek: true, cihaz: { rol: "dolum" }, ayar: kabulAcik }), false, "yagciIstasyonAcikMi destek oturumunda false");
  esit(YH.yagciIstasyonAcikMi({ cihaz: { rol: "dolum" }, ayar: kabulAcik }), true, "yagciIstasyonAcikMi normal dolum cihazında true");

  esit(KA.kasaHazirMi({ destek: true, cihaz: { rol: "kantar" }, ayar: { kasa_acik: true } }, "tamam", {}), true, "kasaHazirMi destek oturumunda kantar kilidine takılmaz");
  esit(KA.kasaHazirMi({ cihaz: { rol: "kantar" }, ayar: { kasa_acik: true } }, "tamam", {}), false, "kasaHazirMi normal kantar cihazında false");

  const tamAyar = { kasa_acik: true, kasa_gunu: "2026-12-21", kantar_acik: true, kabul: { goc: true, acik: true } };
  check(PM.gorunurOgeler(PM.MENU, tamAyar, { cihazRol: "kantar", destek: true }).length >= 3, "gorunurOgeler destek=true iken kantar kilidini atlar");
  check(PM.gorunurOgeler(PM.MENU, tamAyar, { cihazRol: "havuz", destek: true }).length >= 3, "gorunurOgeler destek=true iken havuz kilidini atlar");
  check(PM.gorunurOgeler(PM.MENU, tamAyar, { cihazRol: "dolum", destek: true }).length >= 3, "gorunurOgeler destek=true iken dolum kilidini atlar");
  esit(PM.sayfaCoz("#kantar", tamAyar, { cihazRol: "kantar", destek: true }), { sayfa: "ozet", eylem: null, destekYasak: true }, "sayfaCoz destek=true iken kantar kilidi atlanır, #ozet açılır");
  // YD19.5 (1): arama sayfa değiştirmez; destek oturumunda kantar kilidine takılmadan sonuç listesi açılır.
  esit(AH.aramaListesiAcilirMi("1234", "ozet", { satirlar: [] }, true, true), true, "arama listesi destek=true iken kantar kilidini atlar");
  esit(AH.aramaListesiAcilirMi("1234", "ozet", { satirlar: [] }, true, false), false, "arama listesi normal kantar cihazında açılmaz");
}

// ===================================================================== 2) gunOnbellek + destekGorunum + destekEkrani güvenlik kuralları
{
  const T = Date.parse("2026-12-21T09:00:00Z");
  GO.gunOnbellekTemizle();
  GO.gunOnbellekKaydet('W/"d-1"', { gun: "2026-12-21", simdi: T, destek: true, destek_bitis: T + 7200000, ayar: {}, sira: [] }, T);
  esit(GO.gunOnbellekDurumu().dolu, false, "gunOnbellek destek: true gövdesini hiç saklamaz");
  esit(GO.gunIfNoneMatch(T + 1000), null, "destek gövdesi sonrası ETag null");

  // Destek kilidi yalnız agdan200: true ile açılır
  DG.destekOturumunuSonlandir();
  DG.destekGunGeldi({ simdi: T, destek: true, destek_bitis: T + 7200000 }, { agdan200: false, simdi: T });
  esit(DG.destekModu(), false, "agdan200 olmayan gövde kilidi açamaz");
  DG.destekGunGeldi({ simdi: T, destek: true, destek_bitis: T + 7200000 }, { otuzDort: true, simdi: T });
  esit(DG.destekModu(), false, "kapalıyken 304 kilidi açamaz");
  DG.destekGunGeldi({ simdi: T, destek: true, destek_bitis: T - 1000 }, { agdan200: true, simdi: T });
  esit(DG.destekModu(), false, "200 ama bitis geçmişse kilidi açmaz");
  DG.destekGunGeldi({ simdi: T, destek: true, destek_bitis: T + 7200000 }, { agdan200: true, simdi: T });
  esit(DG.destekModu(), true, "taze 200 destek: true ve geçerli bitis kilidi açar");
  esit(DG.destekOtuzDortDenetle(T + 60000), true, "304 + bitis gelecekte: mevcut açık durum korunur");
  esit(DG.destekModu(), true, "304 + bitis gelecekte sonrası destekModu true kalır");
  esit(DG.destekOtuzDortDenetle(T + 7200000), false, "304 + bitis dolmuş: destek oturumu hemen kapatılır");
  esit(DG.destekModu(), false, "304 + bitis geçmiş sonrası destekModu hemen false");

  // destekEkrani.js:364 rol denetimi
  let pencereSayisi = 0;
  const siniflar = new Set();
  const sahteBelge = {
    documentElement: {
      classList: {
        add: (...a) => a.forEach((x) => siniflar.add(x)),
        remove: (...a) => a.forEach((x) => siniflar.delete(x)),
        toggle: (x, f) => (f ? siniflar.add(x) : siniflar.delete(x)),
      },
    },
    body: {
      append() {
        pencereSayisi++;
      },
    },
    createElement() {
      return {
        className: "",
        textContent: "",
        classList: { toggle() {}, contains: () => false },
        setAttribute() {},
        addEventListener() {},
        append() {},
        remove() {
          pencereSayisi = Math.max(0, pencereSayisi - 1);
        },
      };
    },
  };
  let sonZamanlayici = null;
  DE.destekEkraniOrtami({
    document: sahteBelge,
    yol: "/yaghane/ofis.html",
    setTimeout: (f, ms) => {
      sonZamanlayici = { f, ms };
      return 1;
    },
    clearTimeout: () => {
      sonZamanlayici = null;
    },
    oturumDepo: null,
    yerelDepo: null,
    simdi: () => T,
  });
  // Kilitli cihaz + destek yok: destek ekranı açılmaz
  for (const rol of ["kantar", "havuz", "dolum"]) {
    DE.destekEkraniGunGeldi({ simdi: T, cihaz: { rol }, destek_ekrani: { acik: true, satirlar: [] } }, { rtt_ms: 10, bitis: T });
    esit(DE.destekEkraniDurumu().var, false, "destekEkrani: normal " + rol + " cihazında açılmaz");
  }
  // Önce normal ofiste pencere açılsın, sonra destek: true + cihaz: { rol: "kantar" } gelsin → rol denetimi erken return etmeyip kapatma akışına girer
  DE.destekEkraniGunGeldi({ simdi: T, destek_ekrani: { acik: true, satirlar: [] } }, { rtt_ms: 10, bitis: T });
  esit(DE.destekEkraniDurumu().acik, true, "destekEkrani: normal ofiste açıldı");
  DE.destekEkraniGunGeldi({ simdi: T + 1000, destek: true, cihaz: { rol: "kantar" }, destek_ekrani: { acik: true, satirlar: [] } }, { rtt_ms: 10, bitis: T + 1000 });
  esit(DE.destekEkraniDurumu().acik, false, "destekEkrani:364 destek oturumunda rol denetimine takılmadan kapanışa geçer");
  check(Boolean(sonZamanlayici && sonZamanlayici.ms === DE.KAPANIS_MS && pencereSayisi >= 1), "destekEkrani kapanış zamanlayıcısı kuruldu");
  DE.destekEkraniOrtami(null);
}

// ===================================================================== 3) Gerçek HTML + JS alt-süreç senaryoları (kantar, havuz, dolum + 4 güvenlik eki)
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
const ssMap = new Map(Object.entries(cfg.sessionStorage || {}));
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
const istekler = [];
const yonlendirmeler = [];
const winDinleyiciler = new Map();
const loc = {
  origin: "https://sira.zeytindefteri.tr",
  host: "sira.zeytindefteri.tr",
  pathname: cfg.pathname,
  search: cfg.search || "",
  hash: cfg.hash || "",
  href: "https://sira.zeytindefteri.tr" + cfg.pathname + (cfg.search || "") + (cfg.hash || ""),
  replace(u) { yonlendirmeler.push(String(u)); },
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
  addEventListener(ad, fn) { if (!winDinleyiciler.has(ad)) winDinleyiciler.set(ad, []); winDinleyiciler.get(ad).push(fn); },
  removeEventListener() {},
  matchMedia: () => ({ matches: false, addEventListener() {} }),
  scrollTo() {},
  print() {},
  setTimeout: globalThis.setTimeout,
  clearTimeout: globalThis.clearTimeout,
  setInterval: globalThis.setInterval,
  clearInterval: globalThis.clearInterval,
  __destek: Boolean(cfg.sahteBayrak),
};
if (cfg.sahteBayrak) {
  globalThis.__destek = true;
}

process.on("uncaughtException", (e) => hatalar.push("uncaught:" + (e && e.stack ? e.stack.split("\\n")[0] : String(e))));
process.on("unhandledRejection", (e) => hatalar.push("rejection:" + (e && e.message ? e.message : String(e))));

let gunCagri = 0;
let bekleyenResolve = null;
globalThis.fetch = async (url, init) => {
  const yol = String(url);
  const yontem = (init && init.method) || "GET";
  istekler.push(yontem + " " + yol);
  const yanit = (status, nesne, basliklar = {}) => ({
    status,
    ok: status >= 200 && status < 300,
    headers: new Headers(basliklar),
    json: async () => nesne,
    text: async () => (nesne === null || nesne === undefined ? "" : JSON.stringify(nesne)),
  });
  if (yol.startsWith("/api/yaghane/gun")) {
    const idx = gunCagri++;
    const adim = cfg.gunAdimlari[Math.min(idx, cfg.gunAdimlari.length - 1)];
    if (cfg.ilkGunBeklet && idx === 0) {
      await new Promise((res) => { bekleyenResolve = res; });
    }
    if (adim.hata) {
      throw new Error("ag yok");
    }
    return yanit(adim.status, adim.body, adim.headers || {});
  }
  if (yol.startsWith("/api/yaghane/destek/talep")) {
    return yanit(200, { talep: null, ekranlar: [] });
  }
  if (yol.startsWith("/api/yaghane/rapor")) {
    return yanit(200, { gunler: [], toplam: { gelen: 0, gelen_kg: 0, islenen: 0, yag_kg: 0, iptal: 0, yagsiz: 0 } });
  }
  if (yol.startsWith("/api/yaghane/uretici")) {
    return yanit(200, { ureticiler: [] });
  }
  if (yol.startsWith("/api/yaghane/hata")) {
    hatalar.push("hataBildir:" + (init && init.body ? String(init.body) : ""));
    return yanit(204, null);
  }
  return yanit(403, { hata: "YASAK", mesaj: "Yasak" });
};

const bekle = async () => {
  for (let i = 0; i < 6; i++) {
    await new Promise((r) => setImmediate(r));
  }
};

function anlikDurum() {
  const yardimBtn = document.querySelector("#yardim-destek-dugme");
  const panelYan = document.querySelector("#panel-yan");
  const panelNav = document.querySelector("#panel-nav");
  const ozet = document.querySelector('[data-sayfa="ozet"]');
  const serit = document.querySelector(".destek-serit");
  const kantarIstasyon = document.querySelector("#kantar-istasyon:not(.gizli)");
  return {
    cihazOturumu: htmlEl.classList.contains("cihaz-oturumu"),
    cihazRolKantar: htmlEl.classList.contains("cihaz-rol-kantar"),
    cihazRolHavuz: htmlEl.classList.contains("cihaz-rol-havuz"),
    cihazRolDolum: htmlEl.classList.contains("cihaz-rol-dolum"),
    destekOturumu: htmlEl.classList.contains("destek-oturumu"),
    kantarIstasyonAcik: htmlEl.classList.contains("kantar-istasyon-acik") && Boolean(kantarIstasyon),
    panelYanVar: Boolean(panelYan),
    panelNavOgeSayisi: panelNav ? panelNav.querySelectorAll(".panel-oge").length : 0,
    ozetVar: Boolean(ozet),
    seritVar: Boolean(serit),
    yardimDugmeVar: Boolean(yardimBtn),
    yardimPanelVar: Boolean(document.querySelector("#yardim-panel:not(.gizli)")),
    tabloMetin: document.querySelector("#tablo") ? document.querySelector("#tablo").textContent : "",
    ls: Object.fromEntries(lsMap.entries()),
    ss: Object.fromEntries(ssMap.entries()),
  };
}

if (cfg.gorunumJs) {
  new Function(readFileSync(cfg.gorunumJs, "utf8"))();
}

const baslangic = anlikDurum();

// İsteğe bağlı: önceden gunOnbellek doldur (ör. 304 testi)
if (cfg.onbellekEtag) {
  const GO = await import(pathToFileURL(cfg.gunOnbellekJs).href);
  GO.gunOnbellekKaydet(cfg.onbellekEtag, cfg.onbellekVeri, cfg.onbellekZaman || Date.now());
}

await import(pathToFileURL(cfg.girisJs).href);
await bekle();

const ilkGunOncesi = cfg.ilkGunBeklet ? anlikDurum() : null;
if (cfg.ilkGunBeklet && bekleyenResolve) {
  bekleyenResolve();
  await bekle();
}

// Yardım düğmesi varsa tıkla ve yardım panelinin açıldığını kontrol et
const yb = document.querySelector("#yardim-destek-dugme");
if (yb && cfg.yardimAc) {
  yb.click();
  await bekle();
}
const ilkSonra = anlikDurum();

let ikinciSonra = null;
if (cfg.ikinciYenile) {
  // visibilitychange ile ikinci /gun isteğini tetikle (veya 15 sn yenileme zamanlayıcısı; gorunum.js 10 sn zaman aşımını atla)
  const z = zamanlayicilar.find((x) => x.ms >= 15000);
  if (z) {
    await z.fn();
  } else {
    document.visibilityState = "visible";
  }
  await bekle();
  ikinciSonra = anlikDurum();
}

console.log(JSON.stringify({ hatalar, istekler, yonlendirmeler, baslangic, ilkGunOncesi, ilkSonra, ikinciSonra }));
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
function ornekGun({ destek = false, destekBitis = T + 7200000, cihaz = null, rol = "ofis", simdi = T } = {}) {
  const body = {
    simdi,
    gun: "2026-12-21",
    saat: "12:00",
    web_surum: SURUM,
    yaghane: { id: 1, ad: "Ortahan Yağhane", kisa_ad: "ortahan" },
    ben: { kullanici_adi: destek ? "destek" : "cihaz_" + (cihaz ? cihaz.rol : "ofis"), rol },
    ayar: {
      anahtar_izi: "TESTIZ1234567",
      kapasite_kg_saat: 1200,
      gun_baslangic: "05:00",
      yag_birimi: "litre",
      hak_orani: null,
      ucret_kg: null,
      kasa_acik: true,
      kasa_gunu: "2026-12-21",
      kantar_acik: true,
      kabul: { goc: true, acik: true, box_dara_kg: 32, sezon_randiman: 5 },
      istasyon: { acik: true, fis_turu: "etiket58" },
    },
    sms: { acik: true, kayit_acik: true, saglayici_hazir: true, kopru: false, durdu: false, bekleyen: 0 },
    ozet: { bekleyen: 1, isleniyor: 0, bekleyen_kg: 500, islenen_kg: 0, yag_kg: 0, biter: "13:00" },
    istek_bugun: 12,
    isabet: null,
    sira: [{ id: 1, sira_no: 1, kod: "1234", durum: "sirada", konum: 1, kap: "kasa", kasa: 10, kg: 500, gelis: simdi - 60000, ad_sifreli: "1.AAAA" }],
    kabuller: [],
    yetki: { goc: true, yonetim_patron: 1, ben_patron: false },
  };
  if (destek) {
    body.destek = true;
    body.destek_bitis = destekBitis;
  }
  if (cihaz) {
    body.cihaz = cihaz;
  }
  return body;
}

const cihazIsaretleri = (rol) => ({
  zs_cihaz_kurulu: "1",
  zs_cihaz_rol: rol,
  zs_cihaz_kisa_ad: "ortahan",
  zd_gorunum: "yeni",
});

function isaretlerAyniMi(ls, rol, etiket) {
  esit(ls.zs_cihaz_kurulu, "1", etiket + ": zs_cihaz_kurulu değişmedi");
  esit(ls.zs_cihaz_rol, rol, etiket + ": zs_cihaz_rol değişmedi (" + rol + ")");
  esit(ls.zs_cihaz_kisa_ad, "ortahan", etiket + ": zs_cihaz_kisa_ad değişmedi");
}

function depodaDestekYok(ls, ss, etiket) {
  const lsMetin = JSON.stringify(ls || {});
  const ssMetin = JSON.stringify(ss || {});
  check(!lsMetin.includes('"destek":true') && !Object.keys(ls || {}).some((k) => k.includes("destek")), etiket + ": localStorage'a destek kilidi yazılmadı");
  check(!ssMetin.includes('"destek":true') && !Object.keys(ss || {}).some((k) => k.includes("destek")), etiket + ": sessionStorage'a destek kilidi yazılmadı");
}

// 3a) Kantar, havuz ve dolum kayıtlı tarayıcılar: destek açık → tam panel + yardım paneli; kapalı → kilitli; 401 kapanış → kilitli + işaretler aynı; sahte bayrak → kilitli
for (const rol of ["kantar", "havuz", "dolum"]) {
  // Destek oturumu AÇIK (ofis.html, yeni görünüm)
  const acik = senaryoKos({
    ad: rol + " destek açık",
    htmlYol: join(yag, "ofis.html"),
    gorunumJs: join(js, "gorunum.js"),
    girisJs: join(js, "ofis.js"),
    pathname: "/yaghane/ofis.html",
    hash: rol === "kantar" ? "#kantar" : "",
    localStorage: cihazIsaretleri(rol),
    gunAdimlari: [{ status: 200, body: ornekGun({ destek: true }) }],
    yardimAc: true,
  });
  esit(acik.hatalar, [], rol + " destek açık: 0 JS hatası");
  check(!acik.ilkSonra.cihazOturumu && !acik.ilkSonra.cihazRolKantar && !acik.ilkSonra.cihazRolHavuz && !acik.ilkSonra.cihazRolDolum, rol + " destek açık: cihaz kilit sınıfları kalktı");
  check(acik.ilkSonra.destekOturumu && acik.ilkSonra.seritVar, rol + " destek açık: destek şeridi ve sınıfı görünür");
  check(acik.ilkSonra.panelYanVar && acik.ilkSonra.panelNavOgeSayisi >= 3 && acik.ilkSonra.ozetVar, rol + " destek açık: tam ofis paneli (menü + gösterge) açık");
  check(acik.ilkSonra.yardimDugmeVar && acik.ilkSonra.yardimPanelVar, rol + " destek açık: yardım düğmesi ve yardım paneli açık");
  check(!acik.ilkSonra.kantarIstasyonAcik, rol + " destek açık: kantar istasyonu kapalı");
  check(acik.ilkSonra.tabloMetin.includes("(gizli)"), rol + " destek açık: isimler (gizli)");
  esit(acik.yonlendirmeler, [], rol + " destek açık: havuzcu sayfasına yönlenmez");
  isaretlerAyniMi(acik.ilkSonra.ls, rol, rol + " destek açık");
  depodaDestekYok(acik.ilkSonra.ls, acik.ilkSonra.ss, rol + " destek açık");

  // Destek oturumu KAPALI → kilitli ekran
  const sayfaHtml = rol === "kantar" ? "ofis.html" : "havuzcu.html";
  const sayfaJs = rol === "kantar" ? "ofis.js" : "havuzcu.js";
  const kapali = senaryoKos({
    ad: rol + " destek kapalı",
    htmlYol: join(yag, sayfaHtml),
    gorunumJs: rol === "kantar" ? join(js, "gorunum.js") : null,
    girisJs: join(js, sayfaJs),
    pathname: "/yaghane/" + sayfaHtml,
    localStorage: cihazIsaretleri(rol),
    gunAdimlari: [{ status: 200, body: ornekGun({ destek: false, rol: rol === "kantar" ? "ofis" : "havuzcu", cihaz: { id: 9, rol, ad: rol + " 1", anahtarli: rol !== "havuz" } }) }],
  });
  esit(kapali.hatalar, [], rol + " destek kapalı: 0 JS hatası");
  check(kapali.ilkSonra.cihazOturumu && !kapali.ilkSonra.destekOturumu, rol + " destek kapalı: cihaz kilidi aktif");
  check(!kapali.ilkSonra.panelYanVar && !kapali.ilkSonra.yardimDugmeVar, rol + " destek kapalı: menü ve yardım paneli DOM'da yok");
  if (rol === "kantar") {
    check(kapali.ilkSonra.kantarIstasyonAcik, "kantar destek kapalı: kantar istasyon ekranı açık");
  }
  isaretlerAyniMi(kapali.ilkSonra.ls, rol, rol + " destek kapalı");

  // Destek oturumu AÇIK → 401 ile KAPANINCA eski kilitli hale döner ve cihaz işaretleri aynı kalır
  const kapanis = senaryoKos({
    ad: rol + " kapanış sonrası kilit",
    htmlYol: join(yag, "ofis.html"),
    gorunumJs: join(js, "gorunum.js"),
    girisJs: join(js, "ofis.js"),
    pathname: "/yaghane/ofis.html",
    localStorage: cihazIsaretleri(rol),
    gunAdimlari: [
      { status: 200, body: ornekGun({ destek: true }) },
      { status: 401, body: { hata: "OTURUM_YOK" } },
    ],
    ikinciYenile: true,
  });
  check(kapanis.ilkSonra.destekOturumu && kapanis.ilkSonra.yardimDugmeVar, rol + " kapanış öncesi açık");
  check(!kapanis.ikinciSonra.destekOturumu && !kapanis.ikinciSonra.seritVar && kapanis.ikinciSonra.cihazOturumu, rol + " 401 kapanış sonrası kilit geri geldi");
  check(!kapanis.ikinciSonra.yardimDugmeVar, rol + " 401 kapanış sonrası yardım düğmesi DOM'dan kaldırıldı");
  isaretlerAyniMi(kapanis.ikinciSonra.ls, rol, rol + " kapanış sonrası");

  // Sahte istemci bayrağı (?destek=1, localStorage, sessionStorage, window.__destek) ama sunucu destek: true dönmüyor → KİLİTLİ!
  const sahte = senaryoKos({
    ad: rol + " sahte istemci bayrağı",
    htmlYol: join(yag, sayfaHtml),
    gorunumJs: rol === "kantar" ? join(js, "gorunum.js") : null,
    girisJs: join(js, sayfaJs),
    pathname: "/yaghane/" + sayfaHtml,
    search: "?destek=1&gorunum=yeni",
    hash: "#destek",
    sahteBayrak: true,
    localStorage: { ...cihazIsaretleri(rol), zs_destek: "1", zd_destek: "1", destek: "true" },
    sessionStorage: { zs_destek: "1", destek: "true" },
    gunAdimlari: [{ status: 200, body: ornekGun({ destek: false, rol: rol === "kantar" ? "ofis" : "havuzcu", cihaz: { id: 9, rol, ad: rol + " 1" } }) }],
  });
  check(sahte.ilkSonra.cihazOturumu && !sahte.ilkSonra.destekOturumu && !sahte.ilkSonra.panelYanVar && !sahte.ilkSonra.yardimDugmeVar, rol + " sahte istemci bayrağıyla kilit AÇILMIYOR");
}

// ===================================================================== 4) Ek güvenlik (1): Saklı gövdede destek: true + ağ yok → KİLİTLİ!
for (const [rol, sayfaHtml, sayfaJs] of [
  ["kantar", "ofis.html", "ofis.js"],
  ["havuz", "havuzcu.html", "havuzcu.js"],
  ["dolum", "havuzcu.html", "havuzcu.js"],
]) {
  const agYok = senaryoKos({
    ad: "ek1 saklı destek + ağ yok (" + rol + ")",
    htmlYol: join(yag, sayfaHtml),
    gorunumJs: rol === "kantar" ? join(js, "gorunum.js") : null,
    girisJs: join(js, sayfaJs),
    pathname: "/yaghane/" + sayfaHtml,
    agYok: true,
    localStorage: {
      ...cihazIsaretleri(rol),
      zs_son_liste: JSON.stringify(ornekGun({ destek: true, destekBitis: T + 7200000 })),
    },
    gunAdimlari: [{ hata: true }],
  });
  check(agYok.ilkSonra.cihazOturumu && !agYok.ilkSonra.destekOturumu, "ek1 (" + rol + "): saklı gövde + ağ yokken kilitli kalır");
  check(!agYok.ilkSonra.panelYanVar && !agYok.ilkSonra.yardimDugmeVar, "ek1 (" + rol + "): saklı gövde + ağ yokken tam panel ve yardım açılmaz");
  isaretlerAyniMi(agYok.ilkSonra.ls, rol, "ek1 (" + rol + ")");
}

// ===================================================================== 5) Ek güvenlik (2): 304 + bitis geçmiş → KİLİTLİ!
{
  const T2 = Date.now();
  const bitis = T2 + 60000;
  const r304Gecmis = senaryoKos({
    ad: "ek2 304 + bitis geçmiş",
    htmlYol: join(yag, "ofis.html"),
    gorunumJs: join(js, "gorunum.js"),
    girisJs: join(js, "ofis.js"),
    pathname: "/yaghane/ofis.html",
    localStorage: cihazIsaretleri("kantar"),
    gunAdimlari: [
      { status: 200, body: ornekGun({ destek: true, destekBitis: bitis, simdi: T2 }), headers: { ETag: 'W/"v1"' } },
      { status: 304, body: null, headers: { ETag: 'W/"v1"', "X-Sunucu-Zaman": String(bitis + 1000) } },
    ],
    ikinciYenile: true,
  });
  check(r304Gecmis.ilkSonra.destekOturumu && r304Gecmis.ilkSonra.panelYanVar && r304Gecmis.ilkSonra.yardimDugmeVar, "ek2: ilk taze 200 ile destek açıldı");
  check(!r304Gecmis.ikinciSonra.destekOturumu && !r304Gecmis.ikinciSonra.seritVar, "ek2: 304 + bitis geçmiş → destek hemen kapandı");
  check(r304Gecmis.ikinciSonra.cihazOturumu && r304Gecmis.ikinciSonra.cihazRolKantar && !r304Gecmis.ikinciSonra.panelYanVar && !r304Gecmis.ikinciSonra.yardimDugmeVar, "ek2: 304 + bitis geçmiş → cihaz kilidi hemen geri kondu");
  isaretlerAyniMi(r304Gecmis.ikinciSonra.ls, "kantar", "ek2");
}

// ===================================================================== 6) Ek güvenlik (3): 304 + bitis gelecekte → AÇIK KALIR (ve kapalıyken 304 açamaz)
{
  const T3 = Date.now();
  const bitis = T3 + 7200000;
  const r304Gelecek = senaryoKos({
    ad: "ek3 304 + bitis gelecekte",
    htmlYol: join(yag, "ofis.html"),
    gorunumJs: join(js, "gorunum.js"),
    girisJs: join(js, "ofis.js"),
    pathname: "/yaghane/ofis.html",
    localStorage: cihazIsaretleri("kantar"),
    gunAdimlari: [
      { status: 200, body: ornekGun({ destek: true, destekBitis: bitis, simdi: T3 }), headers: { ETag: 'W/"v1"' } },
      { status: 304, body: null, headers: { ETag: 'W/"v1"', "X-Sunucu-Zaman": String(T3 + 60000) } },
    ],
    ikinciYenile: true,
  });
  check(r304Gelecek.ilkSonra.destekOturumu && r304Gelecek.ilkSonra.panelYanVar, "ek3: ilk 200 ile açıldı");
  check(r304Gelecek.ikinciSonra.destekOturumu && r304Gelecek.ikinciSonra.seritVar && r304Gelecek.ikinciSonra.panelYanVar && r304Gelecek.ikinciSonra.yardimDugmeVar && !r304Gelecek.ikinciSonra.cihazOturumu, "ek3: 304 + bitis gelecekte → açık kalır");

  // Kapalıyken 304 gelirse (önbellekte veri olsa bile) kilit AÇILMAZ
  const r304Kapali = senaryoKos({
    ad: "ek3b kapalıyken 304 açamaz",
    htmlYol: join(yag, "ofis.html"),
    gorunumJs: join(js, "gorunum.js"),
    gunOnbellekJs: join(js, "gunOnbellek.js"),
    girisJs: join(js, "ofis.js"),
    pathname: "/yaghane/ofis.html",
    localStorage: cihazIsaretleri("kantar"),
    onbellekEtag: 'W/"sakli"',
    onbellekVeri: ornekGun({ destek: false, simdi: T }),
    onbellekZaman: T,
    gunAdimlari: [{ status: 304, body: null, headers: { ETag: 'W/"sakli"', "X-Sunucu-Zaman": String(T + 5000) } }],
  });
  check(r304Kapali.ilkSonra.cihazOturumu && !r304Kapali.ilkSonra.destekOturumu && !r304Kapali.ilkSonra.panelYanVar, "ek3b: kapalıyken 304 kilidi asla açamaz");
}

// ===================================================================== 7) Ek güvenlik (4): Sayfa yenilenir → kilitli başlar, 200 destek: true gelince açılır
{
  // 1. yükleme: 200 destek: true ile açılır; oluşan storage yenilemeye aktarılır
  const yukleme1 = senaryoKos({
    ad: "ek4 yükleme 1",
    htmlYol: join(yag, "ofis.html"),
    gorunumJs: join(js, "gorunum.js"),
    girisJs: join(js, "ofis.js"),
    pathname: "/yaghane/ofis.html",
    localStorage: cihazIsaretleri("kantar"),
    gunAdimlari: [{ status: 200, body: ornekGun({ destek: true }) }],
  });
  depodaDestekYok(yukleme1.ilkSonra.ls, yukleme1.ilkSonra.ss, "ek4 yükleme 1");

  // 2. yükleme (sayfa yenileme — aynı localStorage & sessionStorage): /gun dönmeden ÖNCE kilitli, 200 gelince açılır
  const yukleme2 = senaryoKos({
    ad: "ek4 sayfa yenileme",
    htmlYol: join(yag, "ofis.html"),
    gorunumJs: join(js, "gorunum.js"),
    girisJs: join(js, "ofis.js"),
    pathname: "/yaghane/ofis.html",
    localStorage: yukleme1.ilkSonra.ls,
    sessionStorage: yukleme1.ilkSonra.ss,
    ilkGunBeklet: true,
    yardimAc: true,
    gunAdimlari: [{ status: 200, body: ornekGun({ destek: true }) }],
  });
  check(yukleme2.baslangic.cihazOturumu && yukleme2.baslangic.cihazRolKantar, "ek4 yenileme ilk boyama: kilitli başlar");
  check(yukleme2.ilkGunOncesi.cihazOturumu && !yukleme2.ilkGunOncesi.destekOturumu && !yukleme2.ilkGunOncesi.panelYanVar && !yukleme2.ilkGunOncesi.yardimDugmeVar, "ek4 yenileme /gun öncesi: tam panel ve yardım kapalı (kilitli)");
  check(!yukleme2.ilkSonra.cihazOturumu && yukleme2.ilkSonra.destekOturumu && yukleme2.ilkSonra.panelYanVar && yukleme2.ilkSonra.yardimDugmeVar && yukleme2.ilkSonra.yardimPanelVar, "ek4 yenileme 200 destek: true sonrası: tam panel ve yardım açılır");
  isaretlerAyniMi(yukleme2.ilkSonra.ls, "kantar", "ek4 yenileme sonrası");
  depodaDestekYok(yukleme2.ilkSonra.ls, yukleme2.ilkSonra.ss, "ek4 yenileme sonrası");
}

// ===================================================================== 8) Eski görünümde destek oturumu + havuzcu.html destek yönlendirmesi
{
  const eskiAcik = senaryoKos({
    ad: "kantar eski görünüm destek açık",
    htmlYol: join(yag, "ofis.html"),
    gorunumJs: join(js, "gorunum.js"),
    girisJs: join(js, "ofis.js"),
    pathname: "/yaghane/ofis.html",
    localStorage: { zs_cihaz_kurulu: "1", zs_cihaz_rol: "kantar", zs_cihaz_kisa_ad: "ortahan", zd_gorunum: "eski" },
    gunAdimlari: [{ status: 200, body: ornekGun({ destek: true }) }],
    yardimAc: true,
  });
  esit(eskiAcik.hatalar, [], "eski görünüm destek açık: 0 JS hatası");
  check(!eskiAcik.ilkSonra.cihazOturumu && eskiAcik.ilkSonra.destekOturumu && eskiAcik.ilkSonra.seritVar, "eski görünüm destek açık: kilit kalktı, şerit görünür");
  check(eskiAcik.ilkSonra.yardimDugmeVar && eskiAcik.ilkSonra.yardimPanelVar && !eskiAcik.ilkSonra.kantarIstasyonAcik, "eski görünüm destek açık: yardım paneli açık, kantar istasyonu kapalı");
  isaretlerAyniMi(eskiAcik.ilkSonra.ls, "kantar", "eski görünüm destek açık");

  const havuzDestek = senaryoKos({
    ad: "havuzcu.html taze 200 destek: true yönlendirme",
    htmlYol: join(yag, "havuzcu.html"),
    gorunumJs: null,
    girisJs: join(js, "havuzcu.js"),
    pathname: "/yaghane/havuzcu.html",
    localStorage: cihazIsaretleri("dolum"),
    gunAdimlari: [{ status: 200, body: ornekGun({ destek: true }) }],
  });
  esit(havuzDestek.yonlendirmeler, ["/yaghane/ofis.html"], "dolum kayıtlı tarayıcıda havuzcu.html taze 200 destek: true alınca ofis.html'e yönlenir");
  isaretlerAyniMi(havuzDestek.ilkSonra.ls, "dolum", "havuzcu.html destek yönlendirme sonrası");
  depodaDestekYok(havuzDestek.ilkSonra.ls, havuzDestek.ilkSonra.ss, "havuzcu.html destek yönlendirme sonrası");
}

console.log((bad ? "FAIL " + bad + "/" : "PASS ") + (n - bad) + "/" + n + " YD18.2 (B) destek oturumu cihaz kilidi ve güvenlik (web)");
process.exit(bad ? 1 : 0);
