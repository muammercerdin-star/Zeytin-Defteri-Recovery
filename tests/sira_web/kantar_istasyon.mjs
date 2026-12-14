// YD12.1 — Kantar istasyon ekranı (K1–K5), S7 menü kilidi (eski/v6/havuz/dolum), S2 kilo soyutlaması,
// E1 çoklu mal sahibi listesi, E2 kasa.js/sms.js ofis uyumluluğu ve kantar 403 koruması,
// E3 kantar/havuz/dolum sayfa açılışında 0 JS hatası / 0 hataBildir doğrulaması ve zs-42 denetimi.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const yag = join(root, "web/sira/yaghane");
const js = join(yag, "js");

const H = await import(pathToFileURL(join(js, "kantarIstasyonHesap.js")).href);
const KP = await import(pathToFileURL(join(js, "kantarPanel.js")).href);
const PM = await import(pathToFileURL(join(js, "panel-menu.js")).href);
const CE = await import(pathToFileURL(join(js, "cihazEkran.js")).href);
const KA = await import(pathToFileURL(join(js, "kasa.js")).href);
const SM = await import(pathToFileURL(join(js, "sms.js")).href);
const { SURUM } = await import(pathToFileURL(join(js, "surum.js")).href);
const { plakaIndeksiKur } = await import(pathToFileURL(join(js, "kantar.js")).href);
const { veriAnahtari, parolaOku, yeniSir, parolaYaz } = await import(pathToFileURL(join(js, "anahtar.js")).href);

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

// ===================================================================== 1) HASAT KURALI (kantarIstasyonAcikMi)
{
  const baz = (rol, kabulAcik) => ({
    cihaz: rol ? { id: 1, rol, ad: "Test" } : null,
    ayar: { kantar_acik: true, kabul: { goc: true, acik: kabulAcik, box_dara_kg: 32 } },
  });
  esit(H.kantarIstasyonAcikMi(baz("kantar", true)), true, "Hasat kuralı: rol=kantar + kabul_acik=true → istasyon açılır");
  esit(H.kantarIstasyonAcikMi(baz("kantar", false)), false, "Hasat kuralı: rol=kantar + kabul_acik=false → eski kantar ekranı");
  esit(H.kantarIstasyonAcikMi(baz("ofis", true)), false, "Hasat kuralı: rol=ofis + kabul_acik=true → istasyon açılmaz");
  esit(H.kantarIstasyonAcikMi(baz("havuz", true)), false, "Hasat kuralı: rol=havuz + kabul_acik=true → istasyon açılmaz");
  esit(H.kantarIstasyonAcikMi(baz("dolum", true)), false, "Hasat kuralı: rol=dolum + kabul_acik=true → istasyon açılmaz");
  esit(H.kantarIstasyonAcikMi(baz("tv", true)), false, "Hasat kuralı: rol=tv + kabul_acik=true → istasyon açılmaz");
  esit(H.kantarIstasyonAcikMi(baz(null, true)), false, "Hasat kuralı: normal kullanıcı (ofis/patron) → istasyon açılmaz");
  esit(H.kantarIstasyonAcikMi({ cihaz: { rol: "kantar" }, ayar: {} }), false, "Hasat kuralı: kabul alanı yoksa istasyon açılmaz");
}

// ===================================================================== 2) S7 MENÜ KİLİDİ (eski, v6, havuz, dolum)
{
  const tamAyar = { kasa_acik: true, kasa_gunu: "2026-12-14", kantar_acik: true, kabul: { goc: true, acik: true }, sms_acik: true };
  esit(PM.gorunurOgeler(PM.MENU, tamAyar, { cihazRol: "kantar" }), [], "S7 panel-menu: kantar rolünde görünür menü öğesi yok");
  esit(PM.gorunurOgeler(PM.MENU, tamAyar, { cihazRol: "havuz" }), [], "S7 panel-menu: havuz rolünde görünür menü öğesi yok");
  esit(PM.gorunurOgeler(PM.MENU, tamAyar, { cihazRol: "dolum" }), [], "S7 panel-menu: dolum rolünde görünür menü öğesi yok");
  esit(PM.sayfaCoz("#kasa", tamAyar, { cihazRol: "kantar" }).sayfa, "kantar", "S7 panel-menu: kantar #kasa → kantar kilidi");
  esit(PM.sayfaCoz("#ureticiler", tamAyar, { cihazRol: "kantar" }).sayfa, "kantar", "S7 panel-menu: kantar #ureticiler → kantar kilidi");
  esit(PM.sayfaCoz("#ayarlar", tamAyar, { cihazRol: "kantar" }).sayfa, "kantar", "S7 panel-menu: kantar #ayarlar → kantar kilidi");
  check(
    PM.gorunurOgeler(PM.MENU, tamAyar, { cihazRol: null }).length >= 5,
    "S7 panel-menu: normal ofis/patron menüsü korunur"
  );
  esit(PM.sayfaCoz("#kasa", tamAyar, { cihazRol: null }).sayfa, "kasa", "S7 panel-menu: normal ofis #kasa korunur");

  // Sahte belge üstünde cihazDomKilitle testi: yasaklı tüm öğeler DOM'dan fiziksel olarak silinir
  const sahteDoc = (seciciler) => {
    const varOlan = new Map();
    for (const s of seciciler) {
      const oge = {
        secici: s,
        silindi: false,
        remove() {
          this.silindi = true;
          varOlan.delete(s);
        },
      };
      varOlan.set(s, oge);
    }
    return {
      querySelectorAll(sel) {
        const parcalar = sel.split(",").map((x) => x.trim());
        const out = [];
        for (const p of parcalar) {
          if (varOlan.has(p)) {
            out.push(varOlan.get(p));
          }
        }
        return out;
      },
      kalan() {
        return [...varOlan.keys()];
      },
    };
  };

  const kantarDoc = sahteDoc([...CE.KANTAR_YASAK_SECICILER, "#kantar-istasyon"]);
  const silinenKantar = CE.cihazDomKilitle("kantar", kantarDoc);
  check(silinenKantar === CE.KANTAR_YASAK_SECICILER.length, "S7 DOM kilidi: kantar yasak öğelerinin tamamı DOM'dan kaldırıldı");
  esit(kantarDoc.kalan(), ["#kantar-istasyon"], "S7 DOM kilidi: kantar istasyonu kaldı, menü ve ofis öğeleri DOM'da yok");

  const havuzDoc = sahteDoc([...CE.HAVUZ_DOLUM_YASAK_SECICILER, "#istasyon"]);
  const silinenHavuz = CE.cihazDomKilitle("havuz", havuzDoc);
  check(silinenHavuz === CE.HAVUZ_DOLUM_YASAK_SECICILER.length, "S7 DOM kilidi: havuz yasak öğelerinin tamamı DOM'dan kaldırıldı");
  esit(havuzDoc.kalan(), ["#istasyon"], "S7 DOM kilidi: havuzda yalnız istasyon kaldı");

  const dolumDoc = sahteDoc([...CE.HAVUZ_DOLUM_YASAK_SECICILER, "#istasyon"]);
  const silinenDolum = CE.cihazDomKilitle("dolum", dolumDoc);
  check(silinenDolum === CE.HAVUZ_DOLUM_YASAK_SECICILER.length, "S7 DOM kilidi: dolum yasak öğelerinin tamamı DOM'dan kaldırıldı");
  esit(dolumDoc.kalan(), ["#istasyon"], "S7 DOM kilidi: dolumda yalnız istasyon kaldı");

  const ofisDoc = sahteDoc(["#yeni-ac", ".panel-sol", ".v6-kabuk"]);
  esit(CE.cihazDomKilitle("ofis", ofisDoc), 0, "S7 DOM kilidi: ofis rolünde hiçbir öğe silinmez");
  esit(ofisDoc.kalan().length, 3, "S7 DOM kilidi: ofis DOM öğeleri korunur");

  const gorunumKaynak = readFileSync(join(js, "gorunum.js"), "utf8");
  check(
    gorunumKaynak.includes('cihazRol === "kantar"') && gorunumKaynak.includes("cihaz-rol-kantar"),
    "S7 gorunum.js: kantar rolünde erken sınıf uygular ve saha modunu engeller"
  );
  const panelKaynak = readFileSync(join(js, "panel.js"), "utf8");
  check(
    panelKaynak.includes("kantarKabuguKur") && panelKaynak.includes("kilitliCihazRoluOku"),
    "S7 panel.js: kantar rolünde menü ve v6 kabuğu hiç kurulmaz"
  );
}

// ===================================================================== 3) E3: GERÇEK SAYFA AÇILIŞI (0 JS HATASI / 0 hataBildir)
{
  // Her rolü temiz bir Node alt sürecinde gerçek ofis.html / havuzcu.html iskeletiyle başlatır;
  // JS hatası, hataBildir (/api/yaghane/hata) çağrısı, yasaklı 403 isteği ve DOM'da kalan yasak öğeleri denetler.
  const altBetik = `
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const rol = process.env.TEST_ROL;
const gorunum = process.env.TEST_GORUNUM || "eski";
const kabulAcik = process.env.TEST_KABUL === "1";
const htmlYol = process.env.TEST_HTML;
const girisJs = process.env.TEST_JS;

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
    const adimlar = dal.trim().split(/\\s+/).filter(Boolean);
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
    click() { for (const fn of listeners.get("click") || []) fn({ preventDefault() {}, target: this }); },
    getBoundingClientRect() { return { width: 800, height: 60 }; },
    getContext() { return { fillStyle: "", fillRect() {} }; },
  };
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
document.createTextNode = (t) => { const x = dugumKur("#text", 3); x._text = String(t || ""); return x; };
document.getElementById = (id) => document.querySelector("#" + id);
document.adoptedStyleSheets = [];

// Gerçek HTML dosyasındaki <body> ağacını kur
const htmlMetin = readFileSync(htmlYol, "utf8");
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

const depoHarita = new Map([
  ["zs_cihaz_kurulu", "1"],
  ["zs_cihaz_rol", rol],
]);
if (gorunum === "yeni") depoHarita.set("zs_panel_gorunum", "yeni");
const depoKur = (harita) => ({
  getItem: (k) => (harita.has(k) ? harita.get(k) : null),
  setItem: (k, v) => harita.set(k, String(v)),
  removeItem: (k) => harita.delete(k),
  clear: () => harita.clear(),
  key: (i) => [...harita.keys()][i] ?? null,
  get length() { return harita.size; },
});
const localStorage = depoKur(depoHarita);
const sessionStorage = depoKur(new Map());

const hatalar = [];
const istekler = [];
const loc = {
  origin: "https://sira.zeytindefteri.tr",
  host: "sira.zeytindefteri.tr",
  pathname: rol === "kantar" ? "/yaghane/ofis.html" : "/yaghane/havuzcu.html",
  search: gorunum === "yeni" ? "?gorunum=yeni" : "",
  hash: rol === "kantar" ? "#kantar" : "",
  href: "https://sira.zeytindefteri.tr" + (rol === "kantar" ? "/yaghane/ofis.html" : "/yaghane/havuzcu.html"),
  replace() {},
  reload() {},
};

globalThis.document = document;
globalThis.localStorage = localStorage;
globalThis.sessionStorage = sessionStorage;
globalThis.location = loc;
globalThis.history = { replaceState() {}, pushState() {} };
Object.defineProperty(globalThis, "navigator", {
  value: { userAgent: "TestAgent" },
  configurable: true,
});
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
  print() {},
  setTimeout: globalThis.setTimeout,
  clearTimeout: globalThis.clearTimeout,
  setInterval: () => 0,
  clearInterval() {},
};
globalThis.setInterval = () => 0;
globalThis.setTimeout = (fn, ms) => (ms <= 5 ? (Promise.resolve().then(() => { try { fn(); } catch (e) { hatalar.push("timer:" + e.message); } }), 1) : 0);

process.on("uncaughtException", (e) => hatalar.push("uncaught:" + (e && e.stack ? e.stack.split("\\n")[0] : String(e))));
process.on("unhandledRejection", (e) => hatalar.push("rejection:" + (e && e.message ? e.message : String(e))));

const gunBody = {
  simdi: Date.now(),
  gun: "2026-12-14",
  web_surum: "zs-42",
  yaghane: { id: 1, ad: "Örnek Yağhane", kisa_ad: "ornekyaghane" },
  ben: { kullanici_adi: "cihaz_" + rol, rol: rol === "kantar" ? "ofis" : "havuzcu", patron: false },
  cihaz: { id: 9, rol, ad: rol + " tableti" },
  ayar: {
    anahtar_izi: null,
    kapasite_kg_saat: 1000,
    gun_baslangic: "06:00",
    yag_birimi: "litre",
    hak_orani: null,
    ucret_kg: null,
    kasa_acik: true,
    kantar_acik: true,
    kabul: { goc: true, acik: kabulAcik, box_dara_kg: 32, sezon_randiman: 5 },
    istasyon: { acik: true, fis_turu: "etiket58" },
  },
  sms: { yaghane_id: 1, acik: true, kayit_acik: true, saglayici_hazir: true, kopru: false, durdu: false, bekleyen: 0 },
  ozet: { bekleyen: 0, isleniyor: 0, bekleyen_kg: 0, islenen_kg: 0, yag_kg: 0, kuyruk_sonu: null },
  sira: [],
  kabuller: [],
};

globalThis.fetch = async (url, init) => {
  const yol = String(url);
  const yontem = (init && init.method) || "GET";
  istekler.push(yontem + " " + yol);
  const yanit = (status, nesne) => ({
    status,
    ok: status >= 200 && status < 300,
    json: async () => nesne,
    text: async () => JSON.stringify(nesne),
  });
  if (yol.startsWith("/api/yaghane/gun")) {
    return yanit(200, gunBody);
  }
  if (yol.startsWith("/api/yaghane/uretici")) {
    return yanit(200, { ureticiler: [] });
  }
  if (yol.startsWith("/api/yaghane/hata")) {
    hatalar.push("hataBildir:" + (init && init.body ? String(init.body) : ""));
    return yanit(200, { ok: true });
  }
  return yanit(403, { hata: "CIHAZ_YASAK", mesaj: "Yasak" });
};

// gorunum.js erken betiğini çalıştır (ofis için)
if (rol === "kantar") {
  const gorunumKod = readFileSync("${join(js, "gorunum.js").replace(/\\/g, "\\\\")}", "utf8");
  new Function(gorunumKod)();
}

await import(pathToFileURL(girisJs).href);
await new Promise((r) => setImmediate(r));
await new Promise((r) => setImmediate(r));
await new Promise((r) => setImmediate(r));

const yasaklar = rol === "kantar"
  ? ["#panel-sol", ".panel-sol", ".panel-yan", ".v6-kabuk", "#v6-yan", "#yeni-ac", "#yeni-form", "#ayar-form", "#anahtar-kart", "#kullanici-kart", "#cikis", "#durakla-yer", "#gorunum-dugme", "#panel-destek-dugme"]
  : ["#cikis", "#istasyon-sec", ".istasyon-sec", "#yeni-ac", "#yeni-form", "#liste-bolum", "#biten-bolum"];
const kalanYasak = yasaklar.filter((s) => Boolean(document.querySelector(s)));
const istasyonAktif = Boolean(document.querySelector("#kantar-istasyon:not(.gizli)")) && document.documentElement.classList.contains("kantar-istasyon-acik");

console.log(JSON.stringify({ hatalar, istekler, kalanYasak, istasyonAktif }));
`;

  const senaryolar = [
    { ad: "kantar (eski, kabul açık)", rol: "kantar", gorunum: "eski", kabul: "1", html: "ofis.html", jsDosya: "ofis.js", istasyonBeklenen: true },
    { ad: "kantar (yeni/v6, kabul açık)", rol: "kantar", gorunum: "yeni", kabul: "1", html: "ofis.html", jsDosya: "ofis.js", istasyonBeklenen: true },
    { ad: "kantar (yeni/v6, kabul kapalı)", rol: "kantar", gorunum: "yeni", kabul: "0", html: "ofis.html", jsDosya: "ofis.js", istasyonBeklenen: false },
    { ad: "havuz", rol: "havuz", gorunum: "eski", kabul: "1", html: "havuzcu.html", jsDosya: "havuzcu.js", istasyonBeklenen: false },
    { ad: "dolum", rol: "dolum", gorunum: "eski", kabul: "1", html: "havuzcu.html", jsDosya: "havuzcu.js", istasyonBeklenen: false },
  ];

  for (const s of senaryolar) {
    const r = spawnSync(process.execPath, ["--no-warnings", "--input-type=module", "-e", altBetik], {
      env: {
        ...process.env,
        TEST_ROL: s.rol,
        TEST_GORUNUM: s.gorunum,
        TEST_KABUL: s.kabul,
        TEST_HTML: join(yag, s.html),
        TEST_JS: join(js, s.jsDosya),
      },
      encoding: "utf8",
    });
    check(r.status === 0, "E3 açılış çıkış kodu 0 (" + s.ad + "): " + (r.stderr || "").trim());
    const sonSatir = (r.stdout || "").trim().split("\n").pop() || "{}";
    const sonuc = JSON.parse(sonSatir);
    esit(sonuc.hatalar, [], "E3 sıfır JS hatası ve sıfır hataBildir çağrısı (" + s.ad + ")");
    esit(sonuc.kalanYasak, [], "S7 açılış sonrası DOM'da yasak menü/ofis öğesi yok (" + s.ad + ")");
    const yasakIstek = (sonuc.istekler || []).filter(
      (i) =>
        i.includes("/api/yaghane/cari") ||
        i.includes("/api/yaghane/sms/bekleyen") ||
        i.endsWith(" /api/yaghane/sms") ||
        i.includes("/api/yaghane/kullanicilar") ||
        i.includes("/api/yaghane/rapor") ||
        i.includes("/api/yaghane/destek") ||
        i.includes("/api/yaghane/hata")
    );
    esit(yasakIstek, [], "E3/403 yasaklı sunucu isteği yok (" + s.ad + ")");
    if (s.rol === "kantar") {
      esit(sonuc.istasyonAktif, s.istasyonBeklenen, "Hasat kuralı gerçek açılışta doğrulandı (" + s.ad + ")");
    }
  }
}

// ===================================================================== 4) E2: kasa.js OFİS UYUMLULUĞU + KANTAR 403 KORUMASI + sms.js
{
  // E2: ureticiHazirMi ve kasaHazirMi davranış tablosu
  const ofisKapali = { cihaz: null, ayar: { kasa_acik: false, kantar_acik: false, kabul: { goc: true, acik: false } } };
  const ofisKasa = { cihaz: null, ayar: { kasa_acik: true, kantar_acik: false, kabul: { goc: true, acik: false } } };
  const ofisKantar = { cihaz: null, ayar: { kasa_acik: false, kantar_acik: true, kabul: { goc: true, acik: false } } };
  const ofisKabul = { cihaz: null, ayar: { kasa_acik: false, kantar_acik: false, kabul: { goc: true, acik: true } } };
  const kantarCihaz = { cihaz: { rol: "kantar" }, ayar: { kasa_acik: true, kantar_acik: true, kabul: { goc: true, acik: true } } };

  esit(KA.ureticiHazirMi(ofisKapali, "tamam", {}), false, "E2: kabul kapalı ofis (kasa=0, kantar=0) üretici yüklemez");
  esit(KA.ureticiHazirMi(ofisKasa, "tamam", {}), true, "E2: kabul kapalı ofis (kasa=1) üretici yükler (bugünkü gibi)");
  esit(KA.ureticiHazirMi(ofisKantar, "tamam", {}), true, "E2: kabul kapalı ofis (kantar=1) üretici yükler (bugünkü gibi)");
  esit(KA.ureticiHazirMi(ofisKabul, "tamam", {}), true, "E2: kabul açık ofis üretici yükler");
  esit(KA.kasaHazirMi(ofisKasa, "tamam", {}), true, "E2: ofiste kasaHazirMi true (cari yükler)");
  esit(KA.kasaHazirMi(kantarCihaz, "tamam", {}), false, "E2: kantar cihazında kasaHazirMi false (cari 403 atmaz)");
  esit(KA.ureticiHazirMi(kantarCihaz, "tamam", {}), true, "E2: kantar cihazında ureticiHazirMi true (/uretici izinli)");

  // Gerçek kasaVerisi + ureticilerYukle + smsVerisi + smsKayitGonderKabul çağrılarıyla fetch denetimi
  const eskiFetch = globalThis.fetch;
  const eskiWindow = globalThis.window;
  const eskiDocument = globalThis.document;
  const eskiLocation = globalThis.location;
  const sir = parolaOku(parolaYaz(yeniSir()));
  const vKey = await veriAnahtari(sir, "ornekyaghane");
  const istekler = [];
  try {
    globalThis.location = { origin: "https://sira.zeytindefteri.tr", pathname: "/yaghane/ofis.html" };
    globalThis.window = { location: globalThis.location };
    globalThis.document = {
      hidden: false,
      documentElement: { classList: { contains: () => true }, dataset: {} },
      getElementById: () => null,
    };
    globalThis.fetch = async (url, init) => {
      const yol = String(url);
      const yontem = (init && init.method) || "GET";
      istekler.push(yontem + " " + yol);
      const yanit = (status, nesne) => ({
        status,
        ok: status >= 200 && status < 300,
        json: async () => nesne,
        text: async () => JSON.stringify(nesne),
      });
      if (yol.startsWith("/api/yaghane/uretici")) {
        return yanit(200, { ureticiler: [] });
      }
      if (yol.startsWith("/api/yaghane/cari")) {
        return yanit(200, { hareketler: [], devam: false });
      }
      if (yol === "/api/yaghane/sms/kayit" && yontem === "POST") {
        return yanit(201, { ok: true, eklenen: 3 });
      }
      return yanit(403, { hata: "CIHAZ_YASAK" });
    };

    KA.kasaYardimi({ anahtarlar: () => ({ veri: vKey }), yenile: () => {}, mesaj: () => {} });
    // 1) Kabul kapalı ofis (kasa=0, kantar=0): hiç istek atılmaz
    istekler.length = 0;
    KA.kasaVerisi({ ...ofisKapali, yaghane: { kisa_ad: "ornekyaghane" } }, "tamam");
    await KA.ureticilerYukle();
    esit(istekler, [], "E2: kabul kapalı ofiste (kasa=0, kantar=0) ne /uretici ne /cari çağrılır");

    // 2) Kabul kapalı ofis (kasa=1): bugünkü gibi /uretici + /cari birlikte yüklenir
    istekler.length = 0;
    KA.kasaVerisi({ ...ofisKasa, yaghane: { kisa_ad: "ornekyaghane" } }, "tamam");
    await KA.ureticilerYukle();
    check(
      istekler.includes("GET /api/yaghane/uretici") && istekler.some((i) => i.startsWith("GET /api/yaghane/cari")),
      "E2: kabul kapalı ofiste (kasa=1) /uretici ve /cari yüklemesi bugünkü gibi"
    );

    // 3) Kantar cihazında kasa=1, kabul=1: yalnız izinli /uretici çağrılır, /cari ASLA çağrılmaz
    istekler.length = 0;
    KA.kasaVerisi({ ...kantarCihaz, yaghane: { kisa_ad: "ornekyaghane" } }, "tamam");
    await KA.ureticilerYukle();
    esit(istekler, ["GET /api/yaghane/uretici"], "E2: kantar cihazı yalnız izinli /uretici ister, 403 /cari istemez");

    // 4) sms.js kantar cihazında GET /sms ve GET /sms/bekleyen çağırmaz, yalnız POST /sms/kayit atar
    istekler.length = 0;
    SM.smsYardimi({ anahtarlar: () => ({ veri: vKey }), yenile: () => {}, mesaj: () => {} });
    SM.smsVerisi(
      {
        cihaz: { rol: "kantar" },
        yaghane: { kisa_ad: "ornekyaghane", ad: "Örnek" },
        ayar: { kabul: { acik: true } },
        sms: { yaghane_id: 1, acik: true, kayit_acik: true, saglayici_hazir: true, kopru: false, durdu: false, bekleyen: 2 },
      },
      "tamam"
    );
    await new Promise((r) => setImmediate(r));
    esit(istekler, [], "sms.js: kantar cihazında GET /sms ve GET /sms/bekleyen (403) çağrılmaz");

    const smsSonuc = await SM.smsKayitGonderKabul({ id: 55 }, "0532 111 22 33", true);
    esit(istekler, ["POST /api/yaghane/sms/kayit"], "sms.js: kantar cihazı yalnız izinli POST /sms/kayit çağırır");
    esit(smsSonuc.ok, true, "sms.js: kuyruklama sonucu ok=true");
    esit(smsSonuc.durum, "kuyrukta", "sms.js: kuyruklama sonucu durum='kuyrukta'");
  } finally {
    globalThis.fetch = eskiFetch;
    globalThis.window = eskiWindow;
    globalThis.document = eskiDocument;
    globalThis.location = eskiLocation;
  }
}

// ===================================================================== 5) S2 KİLO KAYNAĞI SOYUTLAMASI (kiloOku / kiloDinle / kiloKaynagiBagla)
{
  const bos = KP.kiloOku();
  esit(bos.bagli, false, "S2: başlangıçta kantar bağlı değil");
  esit(bos.kg, null, "S2: bağlı değilken kg null");
  esit(bos.kaynak, "yok", "S2: Node/Android Chrome'da Web Serial yokken kaynak='yok'");
  check(Boolean(KP.kantarKararliOku().hata), "S2: bağlı değilken kantarKararliOku hata döner");

  // APK 1.7 yerel köprü (USB-OTG / Bluetooth) simülasyonu
  let abone = null;
  let kapandi = false;
  const sahteKopru = {
    oku: () => ({ bagli: true, kg: 0, kararli: false }),
    dinle(cb) {
      abone = cb;
      return () => {
        kapandi = true;
        abone = null;
      };
    },
    async baglan() {
      return true;
    },
  };
  const gelenler = [];
  const abonelikKapat = KP.kiloDinle((d) => gelenler.push(d));
  KP.kiloKaynagiBagla(sahteKopru);
  check(typeof abone === "function", "S2: kiloKaynagiBagla yerel köprüye abone olur");

  abone({ bagli: true, kg: 2450, kararli: false, sayac: 1, esik: 3 });
  esit(KP.kiloOku().kg, 2450, "S2: yerel köprüden okunan kilo kiloOku() ile alınır");
  esit(KP.kiloOku().kaynak, "yerel", "S2: yerel köprüde kaynak='yerel'");
  check(Boolean(KP.kantarKararliOku().hata), "S2: kararlı değilken kantarKararliOku kilitli");

  abone({ bagli: true, kg: 2450, kararli: true, sayac: 3, esik: 3 });
  esit(KP.kantarKararliOku(), { kg: 2450 }, "S2: kararlı okumada kantarKararliOku 2450 döner");
  check(gelenler.length >= 2 && gelenler[gelenler.length - 1].kararli === true, "S2: kiloDinle dinleyicisi canlı okumaları aldı");

  abonelikKapat();
  KP.kiloKaynagiBagla(null);
  esit(kapandi, true, "S2: kiloKaynagiBagla(null) yerel köprü aboneliğini kapatır");
  esit(KP.kiloOku().bagli, false, "S2: köprü kapanınca bağlı=false'a döner");
}

// ===================================================================== 6) BOX DARASI, DARA > BRÜT ENGELİ, S6 VE TUŞ TAKIMI
{
  const b1 = H.k3KayitKontrol({ dokme: false, ad: "Ali Kaya", telefon: "0532 111 22 33", kap: "box", adet: 2, tartilanKg: "600", boxDaraKg: 32 });
  esit(b1.gecerli, true, "Box darası: 2 box × 32 kg = 64 kg, tartılan 600 → geçerli");
  esit(b1.hesap.daraKg, 64, "Box darası: dara = 64 kg");
  esit(b1.hesap.netKg, 536, "Box darası: net = 536 kg");
  esit(b1.hesap.daraSatiri, "2 box × 32 kg dara düşüldü", "Box darası: dara satırı doğru");

  const bEngel = H.k3KayitKontrol({ dokme: false, ad: "Ali Kaya", telefon: "", kap: "box", adet: 2, tartilanKg: "50", boxDaraKg: 32 });
  esit(bEngel.gecerli, false, "S6: box darası (64 kg) tartılandan (50 kg) büyükse kayıt engellenir");
  check(bEngel.hata.includes("küçük"), "S6: box darası engel mesajı Türkçe");

  const cuval = H.k3KayitKontrol({ dokme: false, ad: "Ayşe", telefon: "", kap: "cuval", adet: 10, tartilanKg: "450", boxDaraKg: 32 });
  esit(cuval.gecerli, true, "Çuval: geçerli");
  esit(cuval.hesap.daraKg, 0, "Çuvalda box darası düşülmez");
  esit(cuval.hesap.netKg, 450, "Çuvalda net = tartılan");

  const adBos = H.k3KayitKontrol({ dokme: true, ad: "   ", telefon: "" });
  esit(adBos.gecerli, false, "S6: ad boşsa engellenir");

  const telBozuk = H.k3KayitKontrol({ dokme: true, ad: "Ali", telefon: "1234" });
  esit(telBozuk.gecerli, false, "S6: geçersiz telefon YD2 biçim kontrolünde engellenir");

  // K4 Dara > Brüt engeli
  const dBuyuk = H.daraOnayKontrol(2500, "2600");
  esit(dBuyuk.gecerli, false, "S6: dara (2600) > brüt (2500) onay kapalı");
  check(dBuyuk.hata.includes("büyük ya da eşit olamaz"), "S6: dara > brüt uyarısı Türkçe");

  const dEsit = H.daraOnayKontrol(2500, "2500");
  esit(dEsit.gecerli, false, "S6: dara === brüt onay kapalı");

  const dGecerli = H.daraOnayKontrol(2500, "1586");
  esit(dGecerli.gecerli, true, "K4: geçerli dara onaylanabilir");
  esit(dGecerli.netKg, 914, "K4: 2500 − 1586 = 914 kg net");

  // Rakam tuş takımı ve bidon çipleri
  esit(H.kiloTusEkle("", "0"), "", "Tuş takımı: başta sıfır eklenmez");
  esit(H.kiloTusEkle("25", "0"), "250", "Tuş takımı: rakam eklenir");
  esit(H.kiloTusEkle("250", "⌫"), "25", "Tuş takımı: geri silme");
  esit(H.kiloTusEkle("250", "Temizle"), "", "Tuş takımı: temizle");
  esit(H.kiloTusEkle("123456", "7"), "123456", "Tuş takımı: en çok 6 hane");

  const bi1 = H.bidonSecimGuncelle(null, 55);
  esit([bi1.adet, bi1.lt, bi1.secim], [1, 55, { 55: 1 }], "Bidon çipi: ilk dokunuş 55 lt ×1");
  const bi2 = H.bidonSecimGuncelle(bi1, 55);
  esit([bi2.adet, bi2.lt, bi2.toplamLt], [2, 55, 110], "Bidon çipi: ikinci dokunuş 55 lt ×2");
  const bi3 = H.bidonSecimGuncelle(bi2, 25);
  esit([bi3.adet, bi3.toplamLt, bi3.secim], [3, 135, { 55: 2, 25: 1 }], "Bidon çipi: farklı litre öncekini silmez (2×55 + 1×25)");
  esit(bi3.lt, 45, "Bidon: sunucuya ortalama litre gider (adet × lt = toplam)");
  const bi4 = H.bidonSecimGuncelle(H.bidonSecimGuncelle(bi3, 30), 30);
  esit([bi4.adet, bi4.toplamLt], [5, 195], "Bidon: 2×55 + 1×25 + 2×30 = 195 lt");
  esit(Math.round(bi4.adet * bi4.lt), 195, "Bidon: ortalama × adet toplamı korur");
  const bi5 = H.bidonSecimGuncelle(bi4, 55, -1);
  esit([bi5.secim["55"], bi5.adet], [1, 4], "Bidon: − düğmesi bir azaltır");
  const bi6 = H.bidonSecimGuncelle(H.bidonSecimGuncelle(null, 25), 25, -1);
  esit([bi6.adet, bi6.lt], [0, null], "Bidon: sıfıra inen seçim boşalır");
  esit(H.ISTASYON_BIDON_LT.includes(25), true, "Bidon çipleri 25 lt içerir");
}

// ===================================================================== 7) S3 YEREL ÖNERİ ÇİPLERİ (≤ 3, SON KULLANILAN ÖNCE)
{
  const ureticiler = [
    { id: 1, ad: "Ali Kaya", koy: "Girelli", araclar: [{ plaka: "45 ABC 101", son_dara_kg: 1200, son_zaman: 1000 }], olusturma: 1000 },
    { id: 2, ad: "Ali Yılmaz", koy: "Beyoba", araclar: [{ plaka: "45 ABC 202", son_dara_kg: 1300, son_zaman: 4000 }], olusturma: 4000 },
    { id: 3, ad: "Ali Demir", koy: "Kavak", araclar: [{ plaka: "45 ABC 303", son_dara_kg: 1100, son_zaman: 3000 }], olusturma: 3000 },
    { id: 4, ad: "Ali Çelik", koy: "Sarıçam", araclar: [{ plaka: "45 ABC 404", son_dara_kg: 1400, son_zaman: 2000 }], olusturma: 2000 },
    { id: 5, ad: "Çözülemedi", koy: "Gizli", cozulemedi: true },
  ];
  const indeks = plakaIndeksiKur(ureticiler, [], new Map(), new Map());
  const plakaHarita = new Map([["enc-505", "45 TR 505"]]);
  const kabuller = [{ id: 10, durum: "tamam", plaka_sifreli: "enc-505", olusturma: 9000 }];

  const plakaOneriler = H.sonPlakaOnerileri({ indeks, kabuller, sira: [], plakaHarita, yazilan: "" });
  esit(plakaOneriler.length, 3, "S3 plaka önerisi: en çok 3 çip");
  esit(
    plakaOneriler.map((x) => x.plaka),
    ["45 TR 505", "45 ABC 202", "45 ABC 303"],
    "S3 plaka önerisi: son kullanılan önce (çözülmüş yerel veriden)"
  );

  const gecen = H.plakaGecenSefer(indeks, "45 abc 202");
  esit(gecen && gecen.ad, "Ali Yılmaz", "K2 Geçen sefer: plaka yerel indeksten üreticiyi bulur");
  esit(gecen && gecen.koy, "Beyoba", "K2 Geçen sefer: köy bilgisi yerel indeksten gelir");

  const musteriOneriler = H.eskiMusteriOnerileri(ureticiler, "ali");
  esit(musteriOneriler.length, 3, "S3 eski müşteri önerisi: en çok 3 çip");
  esit(
    musteriOneriler.map((x) => x.etiket),
    ["Ali Yılmaz · Beyoba", "Ali Demir · Kavak", "Ali Çelik · Sarıçam"],
    "S3 eski müşteri önerisi: son kullanılan önce ve 'Ad · Köy' biçiminde"
  );
  check(!musteriOneriler.some((x) => x.id === 5), "S3 eski müşteri önerisi: çözülemeyen kaydı dahil etmez");

  const koyler = H.sonKoyOnerileri(["Pınar", "Girelli", "Beyoba", "Kavak"], ureticiler);
  esit(koyler, ["Pınar", "Girelli", "Beyoba"], "S3 son köy önerisi: en çok 3 çip, son kullanılan önce");
}

// ===================================================================== 8) K1 BEKLEYENLER, KARAR 3 SMS METİNLERİ VE E1 ÇOKLU LİSTE
{
  const kabuller = [
    { id: 2, tur: "dokme", durum: "isim_bekliyor", brut_kg: 2400, dara_kg: null, olusturma: 2000 },
    { id: 3, tur: "parcali", durum: "isim_bekliyor", parca_sayisi: 1, olusturma: 1000 },
    { id: 4, tur: "dokme", durum: "tamam", brut_kg: 2000, dara_kg: 1000, net_kg: 1000, olusturma: 500 },
  ];
  const sira = [
    { id: 10, kabul_id: 4, sira_no: 1, kod: "1111", durum: "sirada", brut_kg: 2500, dara_kg: null, kg: 2500, gelis: 1500 },
    { id: 11, kabul_id: 3, sira_no: 2, kod: "2222", durum: "sirada", kap: "box", kasa: 2, kg: 536, gelis: 1000 },
    { id: 12, kabul_id: 3, sira_no: 3, kod: "3333", durum: "sirada", kap: "cuval", kasa: 10, kg: 420, gelis: 1000 },
  ];
  const bekl = H.k1Bekleyenler(sira, kabuller);
  esit(
    bekl.map((x) => x.tur + ":" + x.id),
    ["transit_acik:3", "dara_bekliyor:10", "isim_bekliyor:2"],
    "S4 K1 Bekleyenler: en eski üstte ve mükerrer kart yok"
  );

  const daraL = H.k4DaraListesi(sira, kabuller);
  esit(
    daraL.map((x) => x.kaynak + ":" + x.id),
    ["sira:10", "kabul:2"],
    "K4 Dara listesi: en eski üstte (açık sira + darasız dökme kabul)"
  );

  // E1: araçtaki bütün mal sahipleri
  const adHarita = new Map([
    [11, "Ali Kaya"],
    [12, "Veli Yılmaz"],
  ]);
  const aracListe = H.aracKaydedilenler(sira, 3, adHarita);
  esit(aracListe.length, 2, "E1: araçta kaydedilen 2 mal sahibi listelenir");
  esit(
    aracListe.map((x) => x.siraNo + " · " + x.ad + " · " + x.kg),
    ["2 · Ali Kaya · 536", "3 · Veli Yılmaz · 420"],
    "E1: her satır sıra no · ad · net kg içerir"
  );

  // Karar 3: K4 ve K5 SMS metinleri — asla "SMS gönderildi" veya "gider" yazmaz
  const veriSmsAcik = { sms: { acik: true, kayit_acik: true, saglayici_hazir: true, kopru: false, durdu: false } };
  const veriSmsKapali = { sms: { acik: false, kayit_acik: false } };
  const veriSaglayiciYok = { sms: { acik: true, kayit_acik: true, saglayici_hazir: false, kopru: false, durdu: false } };

  const k4Metin = H.k4SmsBilgiMetni({ secili: { kaynak: "sira", sira_no: 14 }, veri: veriSmsAcik, ad: "Muammer Çerdin", netKg: 914 });
  check(k4Metin.includes("sıraya alınır") && !k4Metin.includes("gider"), "Karar 3 K4 bilgi kutusu: 'sıraya alınır' yazar, 'gider' yazmaz");

  const k5Kuyruk = H.k5SmsDurumu({ tur: "parcali", veri: veriSmsAcik, telGirildi: true, smsOnayli: true, smsSonuc: { ok: true }, daraBekliyor: false });
  esit(k5Kuyruk, { renk: "yesil", metin: "✓ SMS sıraya alındı" }, "Karar 3 K5: yeşil '✓ SMS sıraya alındı' (asla 'SMS gönderildi' değil)");

  const k5Kapali = H.k5SmsDurumu({ tur: "parcali", veri: veriSmsKapali, telGirildi: true, smsOnayli: true, smsSonuc: null });
  esit(k5Kapali.renk, "turuncu", "S5/Karar 3 K5: SMS kapalı → turuncu");
  check(k5Kapali.metin.includes("SMS kapalı"), "S5/Karar 3 K5: 'SMS kapalı' nedeni yazar");

  const k5Sag = H.k5SmsDurumu({ tur: "parcali", veri: veriSaglayiciYok, telGirildi: true, smsOnayli: true, smsSonuc: { ok: true } });
  esit(k5Sag.renk, "turuncu", "S5/Karar 3 K5: sağlayıcı hazır değil → turuncu");
  check(k5Sag.metin.includes("sağlayıcı hazır değil"), "S5/Karar 3 K5: 'sağlayıcı hazır değil' nedeni yazar");

  const k5TelYok = H.k5SmsDurumu({ tur: "parcali", veri: veriSmsAcik, telGirildi: false, smsOnayli: false, smsSonuc: null });
  esit(k5TelYok.renk, "turuncu", "S5/Karar 3 K5: telefon yok → turuncu");
  check(k5TelYok.metin.includes("telefon yok"), "S5/Karar 3 K5: 'telefon yok' nedeni yazar");

  const k5DaraBekle = H.k5SmsDurumu({ tur: "dokme", veri: veriSmsAcik, telGirildi: true, smsOnayli: true, smsSonuc: { ok: true }, daraBekliyor: true });
  esit(k5DaraBekle.renk, "turuncu", "K5 dökme dara öncesi: SMS daradan sonra sıraya alınır uyarısı");
  check(k5DaraBekle.metin.includes("sıraya alınır"), "K5 dökme dara öncesi metni 'sıraya alınır' kullanır");
}

// ===================================================================== 9) S8 SÜRÜM (zs-42), SW ÖNBELLEK VE CSP DENETİMİ
{
  const sw = readFileSync(join(yag, "sw.js"), "utf8");
  const swSurum = (/const SURUM = "(zs-[0-9]+)";/.exec(sw) || [])[1];
  esit(swSurum, "zs-46", "S8: sw.js SURUM = zs-46 (YD14 kayıtlı araçlar + fark tartımı)");
  esit(SURUM, "zs-46", "S8: surum.js SURUM = zs-46");
  for (const dosya of ["/yaghane/kantar-istasyon.css", "/yaghane/js/kantarIstasyonHesap.js", "/yaghane/js/kantarIstasyon.js"]) {
    check(sw.includes('"' + dosya + '"'), "S8: sw.js DOSYALAR içinde " + dosya);
  }
  const hesapKaynak = readFileSync(join(js, "kantarIstasyonHesap.js"), "utf8");
  const ekranKaynak = readFileSync(join(js, "kantarIstasyon.js"), "utf8");
  const cssKaynak = readFileSync(join(yag, "kantar-istasyon.css"), "utf8");
  check(!/\bdocument\b|\bwindow\b|localStorage|sessionStorage|\bfetch\s*\(/.test(hesapKaynak), "kantarIstasyonHesap.js saf (DOM/depolama/ağ yok)");
  check(!/style=|\.style\b|innerHTML|insertAdjacentHTML|outerHTML/.test(ekranKaynak), "kantarIstasyon.js CSP uyumlu (satır içi stil/HTML yok)");
  check(!/localStorage|sessionStorage/.test(ekranKaynak), "kantarIstasyon.js kişisel veriyi tarayıcı deposuna yazmaz");
  check(!ekranKaynak.includes("SMS gönderildi") && !hesapKaynak.includes("SMS gönderildi"), "Karar 3: hiçbir dosyada 'SMS gönderildi' yazısı yok");
  check(cssKaynak.includes("max-width: 900px"), "S1 CSS: yatayda en çok 900 px ortalanmış");
  check(cssKaynak.includes("font-size: 98px"), "S1 CSS: canlı kilo en az 96 px");
  check(cssKaynak.includes("min-height: 56px"), "S1 CSS: dokunma hedefleri en az 56 px");
  check(cssKaynak.includes("@media print") && cssKaynak.includes(".ki-kok"), "CSS: yazdırmada .ki-kok gizlenir, 58 mm etiket basılır");
}

// ===================================================================== 10) K1–K5 ETKİLEŞİMLİ DURUM MAKİNESİ AKIŞI (E1 + S2 + S6 + KARAR 3 + 0 HATA)
{
  const akisBetik = `
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const htmlYol = process.env.TEST_HTML;
const girisJs = process.env.TEST_JS;
const anahtarJs = process.env.TEST_ANAHTAR;

const AN = await import(pathToFileURL(anahtarJs).href);
const sir = AN.yeniSir();
const parola = AN.parolaYaz(sir);
const anahtarIzi = await AN.iz(sir, "ornekyaghane");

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
    const gercek = el.getAttribute(am[1]);
    if (am[2] === undefined) { if (gercek === null) return false; }
    else if (gercek !== am[2]) return false;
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
    const adimlar = dal.trim().split(/\\s+/).filter(Boolean);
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
    contains(hedef) { let c = hedef; while (c) { if (c === this) return true; c = c.parentNode; } return false; },
    matches(s) { return seciciEslesir(this, s); },
    closest(s) { let c = this; while (c && c.nodeType === 1) { if (seciciEslesir(c, s)) return c; c = c.parentNode; } return null; },
    querySelectorAll(s) {
      const out = [];
      const gez = (d) => { for (const c of d.childNodes) { if (c.nodeType === 1) { if (seciciEslesir(c, s)) out.push(c); gez(c); } } };
      gez(this);
      return out;
    },
    querySelector(s) { return this.querySelectorAll(s)[0] || null; },
    addEventListener(ad, fn) { if (!listeners.has(ad)) listeners.set(ad, []); listeners.get(ad).push(fn); },
    removeEventListener(ad, fn) { const l = listeners.get(ad); if (l) listeners.set(ad, l.filter((x) => x !== fn)); },
    dispatch(ad) { for (const fn of (listeners.get(ad) || []).slice()) fn({ preventDefault() {}, target: this }); },
    focus() {},
    blur() {},
    click() { if (!this.disabled) this.dispatch("click"); },
    getBoundingClientRect() { return { width: 800, height: 60 }; },
    getContext() { return { fillStyle: "", fillRect() {} }; },
  };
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
document.createTextNode = (t) => { const x = dugumKur("#text", 3); x._text = String(t || ""); return x; };
document.getElementById = (id) => document.querySelector("#" + id);
document.adoptedStyleSheets = [];

const htmlMetin = readFileSync(htmlYol, "utf8");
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

const depoHarita = new Map([
  ["zs_cihaz_kurulu", "1"],
  ["zs_cihaz_rol", "kantar"],
  ["zd_gorunum", "yeni"],
  ["zs_anahtar_ornekyaghane", parola],
]);
const depoKur = (harita) => ({
  getItem: (k) => (harita.has(k) ? harita.get(k) : null),
  setItem: (k, v) => harita.set(k, String(v)),
  removeItem: (k) => harita.delete(k),
  clear: () => harita.clear(),
  key: (i) => [...harita.keys()][i] ?? null,
  get length() { return harita.size; },
});
const localStorage = depoKur(depoHarita);
const sessionStorage = depoKur(new Map());

const hatalar = [];
const yazdirmalar = [];
const istekler = [];
const kabuller = [];
const sira = [];
const araclar = [];
let sonKabulId = 100;
let sonSiraId = 200;
let sonSiraNo = 0;
let sonAracId = 50;
const aracKey = await AN.aracAnahtari(sir, "ornekyaghane");
araclar.push({
  id: ++sonAracId,
  veri_sifreli: await AN.aracSifrele(aracKey, "ornekyaghane", {
    v: 1,
    plaka: "45 ABC 467",
    tur: "Transit",
    gelis_sekli: "parcali",
    fabrika_araci: true,
    bos_kg: 1850,
    not: "Köy toplama aracı",
  }),
  anahtar_izi: anahtarIzi,
  olusturma: Date.now(),
  guncelleme: Date.now(),
});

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
globalThis.history = { replaceState() {}, pushState() {} };
Object.defineProperty(globalThis, "navigator", { value: { userAgent: "TestAgent" }, configurable: true });
globalThis.window = {
  document, localStorage, sessionStorage, location: loc,
  history: globalThis.history, navigator: globalThis.navigator, crypto: globalThis.crypto,
  addEventListener() {}, removeEventListener() {},
  matchMedia: () => ({ matches: false, addEventListener() {} }),
  print() { const alan = document.getElementById("fis-alan"); yazdirmalar.push(alan ? alan.textContent : ""); },
  setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
};
const gercekTimeout = globalThis.setTimeout;
globalThis.setInterval = () => 0;
globalThis.setTimeout = () => 0;

process.on("uncaughtException", (e) => hatalar.push("uncaught:" + e.message));
process.on("unhandledRejection", (e) => hatalar.push("rejection:" + (e && e.message ? e.message : String(e))));

const yanit = (status, nesne) => ({
  status,
  ok: status >= 200 && status < 300,
  json: async () => nesne,
  text: async () => JSON.stringify(nesne),
});

globalThis.fetch = async (url, init) => {
  const yol = String(url);
  const yontem = (init && init.method) || "GET";
  const govde = init && init.body ? JSON.parse(String(init.body)) : null;
  istekler.push(yontem + " " + yol);
  if (yol.startsWith("/api/yaghane/gun")) {
    return yanit(200, {
      simdi: Date.now(),
      gun: "2026-12-14",
      web_surum: "zs-42",
      yaghane: { id: 1, ad: "Örnek Yağhane", kisa_ad: "ornekyaghane" },
      ben: { kullanici_adi: "cihaz_kantar", rol: "ofis", patron: false },
      cihaz: { id: 9, rol: "kantar", ad: "Kantar tableti" },
      ayar: {
        anahtar_izi: anahtarIzi,
        kapasite_kg_saat: 1000,
        gun_baslangic: "06:00",
        yag_birimi: "litre",
        kasa_acik: true,
        kantar_acik: true,
        kabul: { goc: true, acik: true, box_dara_kg: 32, sezon_randiman: 5 },
        arac: { goc: true },
        istasyon: { acik: true, fis_turu: "etiket58" },
      },
      sms: { yaghane_id: 1, acik: true, kayit_acik: true, saglayici_hazir: true, kopru: false, durdu: false, bekleyen: 0 },
      ozet: { bekleyen: sira.length, isleniyor: 0, bekleyen_kg: 0, islenen_kg: 0, yag_kg: 0, kuyruk_sonu: null },
      sira: sira.slice(),
      kabuller: kabuller.slice(),
    });
  }
  if (yol.startsWith("/api/yaghane/uretici")) {
    return yanit(200, { ureticiler: [] });
  }
  if (yol === "/api/yaghane/arac" && yontem === "GET") {
    return yanit(200, { araclar: araclar.slice() });
  }
  if (yol === "/api/yaghane/arac" && yontem === "POST") {
    const kayit = { id: ++sonAracId, veri_sifreli: govde.veri_sifreli, anahtar_izi: anahtarIzi, olusturma: Date.now(), guncelleme: Date.now() };
    araclar.push(kayit);
    return yanit(201, { arac: kayit });
  }
  const mBos = /^\\/api\\/yaghane\\/arac\\/(\\d+)\\/bos-agirlik$/.exec(yol);
  if (mBos && yontem === "POST") {
    const a = araclar.find((x) => x.id === Number(mBos[1]));
    a.veri_sifreli = govde.veri_sifreli;
    a.guncelleme = Date.now();
    return yanit(200, { arac: a });
  }
  if (yol === "/api/yaghane/kabul" && yontem === "POST") {
    const k = {
      id: ++sonKabulId,
      gun: "2026-12-14",
      plaka_sifreli: govde.plaka_sifreli || null,
      arac_turu_sifreli: govde.arac_turu_sifreli || null,
      tur: govde.tur,
      brut_kg: govde.brut_kg ?? null,
      son_tartim_kg: govde.brut_kg ?? null,
      tartimlar: [],
      dara_kg: null,
      net_kg: null,
      durum: "isim_bekliyor",
      olusturma: Date.now(),
      parca_sayisi: 0,
      sira_idler: [],
    };
    kabuller.push(k);
    return yanit(201, { kabul: k });
  }
  const mParca = /^\\/api\\/yaghane\\/kabul\\/(\\d+)\\/parca$/.exec(yol);
  if (mParca && yontem === "POST") {
    const kid = Number(mParca[1]);
    const k = kabuller.find((x) => x.id === kid);
    const id = ++sonSiraId;
    const no = ++sonSiraNo;
    const sonTartim = govde.yeni_kg !== undefined ? govde.yeni_kg : k.son_tartim_kg;
    const satir = {
      id, sira_no: no, kod: String(1000 + no), token: "tok" + id, gun: "2026-12-14",
      kabul_id: kid, durum: "sirada", gelis: k.olusturma,
      ad_sifreli: govde.ad_sifreli, ad_maske: govde.ad_maske || null,
      yer_sifreli: govde.yer_sifreli || null, plaka_sifreli: k.plaka_sifreli,
      kap: govde.kap || "dokme", kasa: govde.kasa || 0,
      kg: k.tur === "dokme" ? k.brut_kg : govde.kg,
      brut_kg: k.tur === "dokme" ? k.brut_kg : govde.tartilan_kg,
      dara_kg: k.tur === "dokme" ? k.dara_kg : (govde.tartilan_kg - govde.kg),
      bidon_adet: govde.bidon_adet ?? null, bidon_lt: govde.bidon_lt ?? null,
      net_kesin: k.tur === "parcali" || k.dara_kg !== null,
      tartim_yontemi: govde.tartim_yontemi || "kucuk_kantar",
      son_tartim_kg: k.tur === "parcali" ? sonTartim : null,
    };
    sira.push(satir);
    k.parca_sayisi += 1;
    k.sira_idler.push(id);
    if (k.tur === "parcali") k.son_tartim_kg = sonTartim;
    if (k.tur === "dokme") k.durum = "tamam";
    return yanit(201, satir);
  }
  const mKapat = /^\\/api\\/yaghane\\/kabul\\/(\\d+)\\/kapat$/.exec(yol);
  if (mKapat && yontem === "POST") {
    const k = kabuller.find((x) => x.id === Number(mKapat[1]));
    k.durum = "tamam";
    if (govde && govde.dara_kg !== undefined) k.dara_kg = govde.dara_kg;
    return yanit(200, { id: k.id, durum: "tamam", parca_sayisi: k.parca_sayisi, net_kg: 956, dara_kg: k.dara_kg });
  }
  const mIptal = /^\\/api\\/yaghane\\/kabul\\/(\\d+)\\/iptal$/.exec(yol);
  if (mIptal && yontem === "POST") {
    const k = kabuller.find((x) => x.id === Number(mIptal[1]));
    k.durum = "iptal";
    return yanit(200, { id: k.id, durum: "iptal" });
  }
  const mDara = /^\\/api\\/yaghane\\/kabul\\/(\\d+)\\/dara$/.exec(yol);
  if (mDara && yontem === "POST") {
    const k = kabuller.find((x) => x.id === Number(mDara[1]));
    k.dara_kg = govde.dara_kg;
    k.net_kg = k.brut_kg - govde.dara_kg;
    return yanit(200, { id: k.id, brut_kg: k.brut_kg, dara_kg: k.dara_kg, net_kg: k.net_kg });
  }
  if (yol === "/api/yaghane/sms/kayit" && yontem === "POST") {
    return yanit(201, { ok: true, eklenen: 3 });
  }
  if (yol.startsWith("/api/yaghane/hata")) {
    hatalar.push("hataBildir:" + String(init && init.body));
    return yanit(200, { ok: true });
  }
  return yanit(403, { hata: "CIHAZ_YASAK" });
};

const bekle = async (kosul) => {
  for (let i = 0; i < 200; i++) {
    if (kosul()) {
      return;
    }
    await new Promise((r) => gercekTimeout(r, 10));
  }
};
const yaz = (el, val) => { el.value = val; el.dispatch("input"); };

const gorunumKod = readFileSync("${join(js, "gorunum.js").replace(/\\/g, "\\\\")}", "utf8");
new Function(gorunumKod)();
await import(pathToFileURL(girisJs).href);
await bekle(() => {
  const k = document.getElementById("kantar-istasyon");
  return Boolean(k && k.dataset.kiEkran === "K1");
});

const kok = document.getElementById("kantar-istasyon");
const bulgular = {};
bulgular.k1Acildi = kok && kok.dataset.kiEkran === "K1";
bulgular.k1KantarKapali = kok.textContent.includes("Kantar bağlı değil · elle giriş");

// 1) K1 "Araç geldi" → K_PLAKA (kayıtsız kamyon dökme + "Bu aracı kaydet") → K2 (rakam tuşları) → İsim sonra → K5
kok.querySelector('[data-ki-eylem="arac-geldi"]').click();
bulgular.kPlakaAcildi = kok.dataset.kiEkran === "K_PLAKA" && kok.getAttribute("data-form-acik") === "1";
yaz(document.getElementById("ki-plaka"), "45 TR 101");
kok.querySelector('[data-ki-akis="dokme"]').click();
kok.querySelector('[data-ki-arac-tur="Kamyon"]').click();
const kaydetKutu = document.getElementById("ki-arac-kaydet");
kaydetKutu.checked = true;
kaydetKutu.dispatch("change");
kok.querySelector('[data-ki-eylem="plaka-devam"]').click();
await bekle(() => kok.dataset.kiEkran === "K2");
bulgular.k2Acildi = kok.dataset.kiEkran === "K2" && kok.getAttribute("data-form-acik") === "1";
bulgular.aracKaydedildi = istekler.includes("POST /api/yaghane/arac");
for (const t of ["2", "5", "0", "0"]) kok.querySelector('[data-ki-tus="' + t + '"]').click();
bulgular.k2TusDeger = document.getElementById("ki-k2-brut").value;
kok.querySelector('[data-ki-eylem="k2-sonra"]').click();
await bekle(() => kok.dataset.kiEkran === "K5");
bulgular.k5IsimBekliyor = kok.dataset.kiEkran === "K5" && kok.textContent.includes("İsim bekliyor") && !kok.querySelector('[data-ki-eylem="k5-etiket"]');
kok.querySelector('[data-ki-eylem="k5-ana"]').click();
await bekle(() => kok.dataset.kiEkran === "K1");
bulgular.k1GercekTur = kok.textContent.includes("Kamyon · 45 TR 101");

// 2) K1 → K_PLAKA (Kayıtlı Fabrika transiti 45 ABC 467 + D3 kontrolü) → K2 (tartımsız küçük kantar) → K3 (2 mal sahibi) → K5 (E1 + Karar 3)
kok.querySelector('[data-ki-eylem="arac-geldi"]').click();
yaz(document.getElementById("ki-plaka"), "45 ABC 467");
bulgular.kayitliKart = Boolean(kok.querySelector('[data-ki-kayitli-kart]')) && kok.textContent.includes("Fabrika transiti · Parçalı · boş 1.850 kg");
bulgular.d3CipYok = !kok.querySelector('[data-ki-plaka-cip="45 ABC 467"]');
kok.querySelector('[data-ki-eylem="plaka-devam"]').click();
await bekle(() => kok.dataset.kiEkran === "K2");
kok.querySelector('[data-ki-eylem="k2-kucuk-kantarsiz"]').click();
await bekle(() => kok.dataset.kiEkran === "K3");
bulgular.k3Acildi = kok.dataset.kiEkran === "K3";

// S6: 2 box (64 kg) > 50 kg → kayıt engellenir
kok.querySelector('[data-ki-eylem="k3-adet-arti"]').click();
yaz(document.getElementById("ki-k3-kg"), "50");
bulgular.s6BoxEngel = kok.querySelector('[data-ki-eylem="k3-sonraki"]').disabled === true && !kok.querySelector('[data-ki-box-hata]').classList.contains("gizli");

// 1. mal sahibi: Ali Kaya, 2 box, 600 kg → 536 kg net + SMS onaylı
yaz(document.getElementById("ki-k3-ad"), "Ali Kaya");
yaz(document.getElementById("ki-k3-tel"), "0532 111 22 33");
const smsKutu = document.getElementById("ki-k3-sms");
smsKutu.checked = true;
smsKutu.dispatch("change");
yaz(document.getElementById("ki-k3-kg"), "600");
bulgular.k3DaraSatir = kok.querySelector('[data-ki-box-dara]').textContent;
kok.querySelector('[data-ki-eylem="k3-sonraki"]').click();
await bekle(() => kok.textContent.includes("✓ Ali Kaya"));
bulgular.k3CipGorundu = kok.textContent.includes("✓ Ali Kaya");

// 2. mal sahibi: Veli Yılmaz, Çuval, 10, 420 kg → Kaydet · araç bitti
yaz(document.getElementById("ki-k3-ad"), "Veli Yılmaz");
kok.querySelector('[data-ki-kap="cuval"]').click();
yaz(document.getElementById("ki-k3-kg"), "420");
kok.querySelector('[data-ki-eylem="k3-bitir"]').click();
await bekle(() => kok.dataset.kiEkran === "K5");
const k5Metin = kok.textContent;
bulgular.e1CokluListe = kok.dataset.kiEkran === "K5" && Boolean(kok.querySelector('[data-ki-k5-liste]')) && k5Metin.includes("Ali Kaya") && k5Metin.includes("Veli Yılmaz");
bulgular.karar3SmsMetni = kok.querySelector('[data-ki-k5-sms]').textContent;
bulgular.karar3GonderildiYok = !k5Metin.includes("SMS gönderildi");
bulgular.e1TekrarBasSonKisi = yazdirmalar.length === 0 && !kok.querySelector('[data-ki-eylem="k5-etiket"]') && Boolean(kok.querySelector("[data-ki-k5-etiket]")) && k5Metin.includes("Etiket ofiste basılacak");

// 3) K1 → K4 (dara > brüt engeli + geçerli dara) → K5
kok.querySelector('[data-ki-eylem="k5-ana"]').click();
kok.querySelector('[data-ki-eylem="dara"]').click();
bulgular.k4Acildi = kok.dataset.kiEkran === "K4";
yaz(document.getElementById("ki-k4-dara"), "2600");
bulgular.s6DaraEngel = kok.querySelector('[data-ki-eylem="k4-onayla"]').disabled === true && !kok.querySelector('[data-ki-dara-hata]').classList.contains("gizli");
yaz(document.getElementById("ki-k4-dara"), "1586");
bulgular.k4Gecerli = kok.querySelector('[data-ki-eylem="k4-onayla"]').disabled === false && kok.textContent.includes("914 kg");
bulgular.k4SmsMetin = kok.querySelector('[data-ki-k4-sms]').textContent;
kok.querySelector('[data-ki-eylem="k4-onayla"]').click();
await bekle(() => kok.dataset.kiEkran === "K5");
bulgular.k4K5Acildi = kok.dataset.kiEkran === "K5" && kok.textContent.includes("914 kg");

// 4) YD14: Kayıtlı Fabrika transiti 3 parça fark tartımı (3450 → 2780 → 2250 → 1920 [±%3 sorusu!]) + boş ağırlık güncelle
kok.querySelector('[data-ki-eylem="k5-ana"]').click();
await bekle(() => kok.dataset.kiEkran === "K1");
kok.querySelector('[data-ki-eylem="arac-geldi"]').click();
yaz(document.getElementById("ki-plaka"), "45 ABC 467");
kok.querySelector('[data-ki-eylem="plaka-devam"]').click();
await bekle(() => kok.dataset.kiEkran === "K2");
yaz(document.getElementById("ki-k2-brut"), "3450");
kok.querySelector('[data-ki-eylem="k2-parcali-kaydet"]').click();
await bekle(() => kok.dataset.kiEkran === "K3");
bulgular.farkBasSerit = kok.querySelector('[data-ki-arac-durum]').textContent;
// 1. parça: 3450 → 2780 (2 box)
kok.querySelector('[data-ki-eylem="k3-adet-arti"]').click();
yaz(document.getElementById("ki-k3-ad"), "Mehmet Can");
yaz(document.getElementById("ki-k3-kg"), "2780");
kok.querySelector('[data-ki-eylem="k3-sonraki"]').click();
await bekle(() => kok.querySelector('[data-ki-arac-durum]').textContent.includes("2.780"));
bulgular.farkIkinciSerit = kok.querySelector('[data-ki-arac-durum]').textContent;
// 2. parça (son): 2780 → 1920 (kayıtlı 1850'den %3,8 farklı → K5'te ±%3 güncelleme sorusu!)
kok.querySelector('[data-ki-kap="cuval"]').click();
yaz(document.getElementById("ki-k3-ad"), "Fatma Ak");
yaz(document.getElementById("ki-k3-kg"), "1920");
kok.querySelector('[data-ki-eylem="k3-bitir"]').click();
await bekle(() => kok.dataset.kiEkran === "K5");
bulgular.k5BosSoru = Boolean(kok.querySelector('[data-ki-bos-guncelle]')) && kok.textContent.includes("Boş ağırlığı güncelle?");
kok.querySelector('[data-ki-eylem="k5-bos-evet"]').click();
await bekle(() => kok.textContent.includes("Kayıtlı boş ağırlık 1.920 kg yapıldı"));
bulgular.k5BosGuncellendi = istekler.some((x) => x.includes("/bos-agirlik")) && kok.textContent.includes("1.920 kg yapıldı");

// 5) D1: K1 Bekleyenler'de 0 parçalı açık kamyonu iptal et
kok.querySelector('[data-ki-eylem="k5-ana"]').click();
await bekle(() => kok.dataset.kiEkran === "K1");
const iptalBtn = kok.querySelector('[data-ki-arac-iptal]');
bulgular.d1IptalVar = Boolean(iptalBtn);
if (iptalBtn) {
  iptalBtn.click();
  kok.querySelector('[data-ki-arac-iptal-onay]').click();
  await bekle(() => istekler.some((x) => x.includes("/iptal")));
}
bulgular.d1IptalEdildi = istekler.some((x) => x.includes("/iptal"));

const yasakIstek = istekler.filter((i) => i.includes("/api/yaghane/cari") || i.includes("/api/yaghane/sms/bekleyen") || i.endsWith(" /api/yaghane/sms"));
console.log(JSON.stringify({ hatalar, yasakIstek, bulgular }));
`;

  const r = spawnSync(process.execPath, ["--no-warnings", "--input-type=module", "-e", akisBetik], {
    env: {
      ...process.env,
      TEST_HTML: join(yag, "ofis.html"),
      TEST_JS: join(js, "ofis.js"),
      TEST_ANAHTAR: join(js, "anahtar.js"),
    },
    encoding: "utf8",
  });
  check(r.status === 0, "K1–K5 etkileşimli akış çıkış kodu 0: " + (r.stderr || "").trim());
  const sonuc = JSON.parse((r.stdout || "").trim().split("\n").pop() || "{}");
  esit(sonuc.hatalar, [], "K1–K5 tüm akış boyunca sıfır JS hatası ve sıfır hataBildir");
  esit(sonuc.yasakIstek, [], "K1–K5 tüm akış boyunca yasaklı 403 isteği (/cari, /sms/bekleyen) yok");
  const b = sonuc.bulgular || {};
  esit(b.k1Acildi, true, "Akış: K1 ana ekranı açıldı");
  esit(b.k1KantarKapali, true, "Akış (S2): kantar bağlı değil uyarısı K1'de göründü");
  esit(b.kPlakaAcildi, true, "Akış (YD14): K1 'Araç geldi' → K_PLAKA açıldı");
  esit(b.aracKaydedildi, true, "Akış (YD14): kayıtsız kamyon 'Bu aracı kaydet' ile POST /arac çağrıldı");
  esit(b.k2Acildi, true, "Akış: K2 açıldı ve data-form-acik='1' konuldu");
  esit(b.k2TusDeger, "2500", "Akış (S2): K2 rakam tuşları brüt kiloyu 2500 yaptı");
  esit(b.k5IsimBekliyor, true, "Akış (Karar 4): İsim sonra → K5 'İsim bekliyor' özeti ve etiketsiz");
  esit(b.k1GercekTur, true, "Akış (YD14): K1 Bekleyenler'de gerçek tür 'Kamyon · 45 TR 101' göründü");
  esit(b.kayitliKart, true, "Akış (YD14): kayıtlı Fabrika transiti kartı K_PLAKA'da otomatik göründü");
  esit(b.d3CipYok, true, "Akış (D3): yazılan plakanın kendisi öneri çipinde tekrar çıkmadı");
  esit(b.k3Acildi, true, "Akış (YD14): K2 'Aracı tartmadan küçük kantara geç' → K3 açıldı");
  esit(b.s6BoxEngel, true, "Akış (S6): box darası ≥ tartılan iken kayıt düğmesi kapalı ve uyarı var");
  check(String(b.k3DaraSatir || "").includes("2 box × 32 kg") && String(b.k3DaraSatir || "").includes("536"), "Akış: K3 box dara satırı net 536 kg gösterdi");
  esit(b.k3CipGorundu, true, "Akış: Kaydedilen 1. mal sahibi üstte çip olarak göründü");
  esit(b.e1CokluListe, true, "Akış (E1): K5 araçtaki bütün mal sahiplerini (Ali Kaya + Veli Yılmaz) listeledi");
  esit(b.karar3SmsMetni, "✓ SMS sıraya alındı", "Akış (Karar 3): K5 yeşil '✓ SMS sıraya alındı' gösterdi");
  esit(b.karar3GonderildiYok, true, "Akış (Karar 3): K5'te asla 'SMS gönderildi' yazmadı");
  esit(b.e1TekrarBasSonKisi, true, "Akış: kantar tableti hiç etiket basmaz; K5 'Etiket ofiste basılacak' der, tekrar bas düğmesi yok");
  esit(b.k4Acildi, true, "Akış: K4 dara ekranı açıldı");
  esit(b.s6DaraEngel, true, "Akış (S6): K4 dara > brüt iken 'Darayı onayla' kapalı ve uyarı var");
  esit(b.k4Gecerli, true, "Akış: K4 geçerli darada 914 kg net hesaplandı ve onay açıldı");
  check(String(b.k4SmsMetin || "").includes("sıraya alınır") && !String(b.k4SmsMetin || "").includes("gider"), "Akış (Karar 3): K4 bilgi kutusu 'sıraya alınır' yazar");
  esit(b.k4K5Acildi, true, "Akış: K4 onay → K5 914 kg net özetiyle açıldı");
  check(String(b.farkBasSerit || "").includes("3.450") && String(b.farkBasSerit || "").includes("1.600"), "Akış (YD14): fark tartımı üst şeridi 3.450 kg ve kalan ~1.600 kg gösterdi");
  check(String(b.farkIkinciSerit || "").includes("2.780") && String(b.farkIkinciSerit || "").includes("930"), "Akış (YD14): 1. parça sonrası üst şerit 2.780 kg ve kalan ~930 kg gösterdi");
  esit(b.k5BosSoru, true, "Akış (YD14): ±%3 boş ağırlık farkında K5 onay sorusu çıktı");
  esit(b.k5BosGuncellendi, true, "Akış (YD14): 'Evet, 1.920 kg yap' POST /arac/:id/bos-agirlik ile güncelledi");
  esit(b.d1IptalVar, true, "Akış (D1): 0 parçalı bekleyen araçta 'Aracı iptal et' düğmesi göründü");
  esit(b.d1IptalEdildi, true, "Akış (D1): onaylı araç iptali POST /kabul/:id/iptal çağırdı");
}

// ===================================================================== YD12.1 denetim: ofiste basılacak etiketler (saf)
{
  const EK = await import("../../web/sira/yaghane/js/etiketKuyrugu.js");
  const depo = new Map();
  const d = { getItem: (k) => (depo.has(k) ? depo.get(k) : null), setItem: (k, v) => depo.set(k, String(v)), removeItem: (k) => depo.delete(k) };
  const sira = [
    { id: 3, sira_no: 3, kod: "3333", kabul_id: 9, durum: "sirada" },
    { id: 1, sira_no: 1, kod: "1111", kabul_id: 8, durum: "sirada" },
    { id: 2, sira_no: 2, kod: "2222", kabul_id: null, durum: "sirada" },
    { id: 4, sira_no: 4, kod: "4444", kabul_id: 9, durum: "isleniyor" },
    { id: 5, sira_no: 5, kod: "5555", kabul_id: 7, durum: "sirada", brut_kg: 2500, dara_kg: null },
    { id: 6, sira_no: 6, kod: "6666", kabul_id: 7, durum: "sirada", brut_kg: 2500, dara_kg: 1586 },
  ];
  esit(EK.etiketBekleyenler(sira, EK.basilanlariOku(d, "2026-12-14")).map((s) => s.kod), ["1111", "3333", "6666"], "Etiket: yalnız kabulden gelen, sırada, darası tamam olanlar, sıra no artan");
  EK.basildiIsaretle(d, "2026-12-14", ["1111"]);
  esit(EK.etiketBekleyenler(sira, EK.basilanlariOku(d, "2026-12-14")).map((s) => s.kod), ["3333", "6666"], "Etiket: basılan listeden düşer");
  esit(EK.basilanlariOku(d, "2026-12-15").size, 0, "Etiket: ertesi gün basılanlar listesi boş başlar");
  esit(EK.otomatikAcikMi(d), false, "Etiket: otomatik basma varsayılan kapalı");
  const kaynak = readFileSync(new URL("../../web/sira/yaghane/js/kantarIstasyon.js", import.meta.url), "utf8");
  esit(kaynak.includes("etiketYazdir"), false, "Kantar istasyonu etiketYazdir kullanmaz (tablet basmaz)");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD12.1 kantar istasyon ekranı ve S7 menü kilidi (web)");
process.exit(bad ? 1 : 0);
