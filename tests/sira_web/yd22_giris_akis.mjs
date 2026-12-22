// YD22 (11) — iptal edilen cihazda kullanıcı girişi akışı (yd22_kantar.mjs ayrı süreçte çalıştırır; tek başına çalıştırılmaz).
// Sahte DOM YD12.1 akış testinden alındı; fetch burada giriş sayfası için yeniden tanımlanır.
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
    _yukle(str) { set.clear(); for (const x of String(str || "").split(/\s+/)) if (x) set.add(x); senk(); },
  };
}

function tekSeciciEslesir(el, parca) {
  if (!el || el.nodeType !== 1) return false;
  let k = parca.trim();
  if (!k) return false;
  if (k.includes(":not(")) {
    const m = k.match(/^([^:]*):not\(([^)]+)\)$/);
    if (m) {
      const ana = m[1] ? tekSeciciEslesir(el, m[1]) : true;
      return ana && !tekSeciciEslesir(el, m[2]);
    }
  }
  const attrMatches = [...k.matchAll(/\[([^=\]]+)(?:=['"]?([^'"\]]+)['"]?)?\]/g)];
  k = k.replace(/\[[^\]]+\]/g, "");
  for (const am of attrMatches) {
    const gercek = el.getAttribute(am[1]);
    if (am[2] === undefined) { if (gercek === null) return false; }
    else if (gercek !== am[2]) return false;
  }
  const idM = k.match(/#([A-Za-z0-9_-]+)/);
  if (idM && el.id !== idM[1]) return false;
  k = k.replace(/#[A-Za-z0-9_-]+/g, "");
  const clsM = [...k.matchAll(/\.([A-Za-z0-9_-]+)/g)].map((x) => x[1]);
  for (const c of clsM) { if (!el.classList.contains(c)) return false; }
  k = k.replace(/\.[A-Za-z0-9_-]+/g, "");
  if (k && el.tagName.toLowerCase() !== k.toLowerCase()) return false;
  return true;
}

function seciciEslesir(el, secici) {
  for (const dal of secici.split(",")) {
    const adimlar = dal.trim().split(/\s+/).filter(Boolean);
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
    selectionStart: null,
    selectionEnd: null,
    setSelectionRange(a, b) { this.selectionStart = a; this.selectionEnd = b; },
    scrollIntoView() { kaydirmalar.push("into:" + this.id); },
    focus() { document.activeElement = this; },
    blur() { if (document.activeElement === this) document.activeElement = null; },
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
const bodyIcerik = (htmlMetin.match(/<body>([\s\S]*?)<\/body>/) || ["", ""])[1];
const voidler = new Set(["input", "meta", "link", "br", "hr", "img", "col", "area", "base", "source"]);
const yigin = [bodyEl];
const tokRe = /<(\/)?([a-zA-Z0-9-]+)([^>]*)>/g;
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
let smsAcik = true;
const govdeler = [];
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
  scrollY: 0,
  innerHeight: 992,
  scrollTo(x, y) { kaydirmalar.push(y); this.scrollY = y; },
};
const kaydirmalar = [];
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
  govdeler.push({ yol, yontem, govde });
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
      sms: { yaghane_id: 1, acik: smsAcik, kayit_acik: smsAcik, saglayici_hazir: true, kopru: false, durdu: false, bekleyen: 0 },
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
  const mBos = /^\/api\/yaghane\/arac\/(\d+)\/bos-agirlik$/.exec(yol);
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
  const mParca = /^\/api\/yaghane\/kabul\/(\d+)\/parca$/.exec(yol);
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
  const mKapat = /^\/api\/yaghane\/kabul\/(\d+)\/kapat$/.exec(yol);
  if (mKapat && yontem === "POST") {
    const k = kabuller.find((x) => x.id === Number(mKapat[1]));
    k.durum = "tamam";
    if (govde && govde.dara_kg !== undefined) k.dara_kg = govde.dara_kg;
    return yanit(200, { id: k.id, durum: "tamam", parca_sayisi: k.parca_sayisi, net_kg: 956, dara_kg: k.dara_kg });
  }
  const mBrut = /^\/api\/yaghane\/kabul\/(\d+)\/brut$/.exec(yol);
  if (mBrut && yontem === "POST") {
    const k = kabuller.find((x) => x.id === Number(mBrut[1]));
    k.brut_kg = govde.brut_kg;
    k.son_tartim_kg = govde.brut_kg;
    k.tartim_kaynak = "ELLE";
    return yanit(200, { id: k.id, brut_kg: k.brut_kg, tartim_kaynak: "ELLE" });
  }
  const mIptal = /^\/api\/yaghane\/kabul\/(\d+)\/iptal$/.exec(yol);
  if (mIptal && yontem === "POST") {
    const k = kabuller.find((x) => x.id === Number(mIptal[1]));
    k.durum = "iptal";
    return yanit(200, { id: k.id, durum: "iptal" });
  }
  const mDara = /^\/api\/yaghane\/kabul\/(\d+)\/dara$/.exec(yol);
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


// ===================================================================== YD22 (11) giriş sayfası senaryosu
const tur = process.env.TEST_GIRIS || "iptal_param";
const yonlendirmeler = [];
loc.replace = (u) => { yonlendirmeler.push(String(u)); };
loc.pathname = "/yaghane/";
loc.hash = "";
loc.search = tur.endsWith("_param") ? "?kullanici=1" : "";
const girisIstekleri = [];
let girisYapildi = false;
globalThis.fetch = async (url, init) => {
  const yol = String(url);
  const yontem = (init && init.method) || "GET";
  girisIstekleri.push(yontem + " " + yol);
  if (yol === "/api/yaghane/gun") {
    if (girisYapildi) {
      return yanit(200, { ben: { kullanici_adi: "ofis1", rol: "ofis" } });
    }
    if (tur === "aktif_param") {
      return yanit(200, { ben: { kullanici_adi: "cihaz_kantar", rol: "ofis" }, cihaz: { id: 9, rol: "kantar" } });
    }
    return yanit(401, { hata: "CIHAZ_IPTAL", mesaj: "Bu cihazın yetkisi iptal edildi." });
  }
  if (yol === "/api/yaghane/giris" && yontem === "POST") {
    girisYapildi = true;
    return yanit(200, { ok: true, rol: "ofis" });
  }
  return yanit(404, { hata: "YOK" });
};
const b = {};
await import(pathToFileURL(girisJs).href);
await new Promise((r) => gercekTimeout(r, 60));
b.ilk = { yonlendirmeler: yonlendirmeler.slice(), anahtarVar: localStorage.getItem("zs_anahtar_ornekyaghane") !== null, cihazIsareti: localStorage.getItem("zs_cihaz_kurulu") };
if (tur === "iptal_param") {
  const form = document.getElementById("form");
  form.ad = document.getElementById("ad");
  form.sifre = document.getElementById("sifre");
  form.ad.value = "ofis1";
  form.sifre.value = "ofis-sifresi-1";
  form.dispatch("submit");
  await new Promise((r) => gercekTimeout(r, 60));
  b.giris = { yonlendirmeler: yonlendirmeler.slice(), cihazIsareti: localStorage.getItem("zs_cihaz_kurulu"), istekler: girisIstekleri.slice() };
}
console.log(JSON.stringify({ hatalar, b }));
