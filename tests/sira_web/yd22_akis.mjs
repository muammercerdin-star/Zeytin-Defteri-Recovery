// YD22 — kantar tableti etkileşimli akışı (yd22_kantar.mjs bu dosyayı ayrı süreçte çalıştırır; tek başına çalıştırılmaz).
// Sahte DOM ve sahte sunucu YD12.1 akış testinden (kantar_istasyon.mjs) alındı; YD22 için odak/imleç, kaydırma kaydı,
// SMS aç/kapa ve POST /kabul/:id/brut eklendi.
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
document.createDocumentFragment = () => dugumKur("#document-fragment", 11);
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


const gorunumKod = readFileSync(process.env.TEST_GORUNUM, "utf8");
new Function(gorunumKod)();
const KB = await import(pathToFileURL(process.env.TEST_KB).href);

// Önceden yüklü: dünden kalan isim bekleyen dökme kabul, dünkü sıra satırı, bugün kantardan geçmemiş elle kayıt,
// bugün açılmış parçalı (brütsüz) ve bugün ön darası alınmış dökme kabul.
const DUN = Date.now() - 24 * 60 * 60 * 1000;
kabuller.push({ id: 90, gun: "2026-12-13", plaka_sifreli: null, tur: "dokme", brut_kg: 3000, son_tartim_kg: 3000, tartimlar: [], dara_kg: null, net_kg: null, durum: "isim_bekliyor", olusturma: DUN, parca_sayisi: 0, sira_idler: [] });
kabuller.push({ id: 91, gun: "2026-12-14", plaka_sifreli: null, tur: "parcali", brut_kg: null, son_tartim_kg: null, tartimlar: [], dara_kg: null, net_kg: null, durum: "isim_bekliyor", olusturma: Date.now() - 3600000, parca_sayisi: 0, sira_idler: [] });
kabuller.push({ id: 92, gun: "2026-12-14", plaka_sifreli: null, tur: "dokme", brut_kg: 2500, son_tartim_kg: 2500, tartimlar: [], dara_kg: 1000, net_kg: 1500, durum: "isim_bekliyor", olusturma: Date.now() - 1800000, parca_sayisi: 0, sira_idler: [] });
sira.push({ id: 190, sira_no: 7, kod: "7007", token: "t190", gun: "2026-12-13", kabul_id: null, durum: "sirada", gelis: DUN, kap: "kasa", kasa: 5, kg: 400, brut_kg: 900, dara_kg: 500 });
sira.push({ id: 191, sira_no: 8, kod: "8008", token: "t191", gun: "2026-12-14", kabul_id: null, durum: "sirada", gelis: Date.now(), kap: "kasa", kasa: 3, kg: 250, brut_kg: null, dara_kg: null });

await import(pathToFileURL(girisJs).href);
await bekle(() => {
  const k = document.getElementById("kantar-istasyon");
  return Boolean(k && k.dataset.kiEkran === "K1");
});
const kok = document.getElementById("kantar-istasyon");
const b = {};
const kabulPostSayisi = () => istekler.filter((x) => x === "POST /api/yaghane/kabul").length;
const brutPostlari = () => govdeler.filter((g) => g.yontem === "POST" && /\/brut$/.test(g.yol));
const gunAl = async () => (await globalThis.fetch("/api/yaghane/gun")).json();
const yenile = async () => {
  const once = istekler.filter((x) => x.startsWith("GET /api/yaghane/gun")).length;
  document.dispatch("visibilitychange");
  await bekle(() => istekler.filter((x) => x.startsWith("GET /api/yaghane/gun")).length > once);
  await new Promise((r) => gercekTimeout(r, 30));
};

// ---- (4) K1 özeti açılışta: dünkü kayıtlar ve kantardan geçmemiş kayıt sayılmaz, ofisle aynı
let g = await gunAl();
let ofis = KB.bugunOzeti(g);
b.ozetAcilisArac = kok.querySelector("[data-ki-ozet-arac]").textContent;
b.ozetAcilisKilo = kok.querySelector("[data-ki-ozet-kilo]").textContent;
b.ofisAcilis = ofis;
b.daraEksikNotAcilis = Boolean(kok.querySelector("[data-ki-ozet-dara-eksik]"));

// ---- (1)+(3) Dökme brüt 34.200: Hayır → istek yok; Değiştir → plaka → devam: kilo korunur
kok.querySelector('[data-ki-eylem="arac-geldi"]').click();
yaz(document.getElementById("ki-plaka"), "45 YD 22");
kok.querySelector('[data-ki-akis="dokme"]').click();
b.plakaEkleMetni = kok.textContent.includes("Bu plakayı kayıtlı araçlara ekle") && !kok.textContent.includes("Bu aracı kaydet");
kok.querySelector('[data-ki-eylem="plaka-devam"]').click();
await bekle(() => kok.dataset.kiEkran === "K2");
b.k2BasaDondu = kaydirmalar[kaydirmalar.length - 1] === 0;
yaz(document.getElementById("ki-k2-brut"), "34200");
const kabulOnce = kabulPostSayisi();
kok.querySelector('[data-ki-eylem="k2-sonra"]').click();
await new Promise((r) => gercekTimeout(r, 20));
const onay1 = kok.querySelector("[data-ki-brut-onay]");
b.onayMetni = onay1 ? onay1.textContent : "";
b.onayIstekYok = kabulPostSayisi() - kabulOnce;
kok.querySelector('[data-ki-eylem="brut-onay-hayir"]').click();
await new Promise((r) => gercekTimeout(r, 20));
b.hayirSonrasi = {
  istek: kabulPostSayisi() - kabulOnce,
  ekran: kok.dataset.kiEkran,
  deger: document.getElementById("ki-k2-brut").value,
  onayKapandi: !kok.querySelector("[data-ki-brut-onay]"),
};
kok.querySelector('[data-ki-eylem="k2-sonra"]').click();
await new Promise((r) => gercekTimeout(r, 20));
b.yenidenSoruldu = Boolean(kok.querySelector("[data-ki-brut-onay]")) && kabulPostSayisi() - kabulOnce === 0;
kok.querySelector('[data-ki-eylem="brut-onay-hayir"]').click();
kok.querySelector('[data-ki-eylem="k2-plaka-degistir"]').click();
b.degistirPlaka = kok.dataset.kiEkran === "K_PLAKA";
kok.querySelector('[data-ki-eylem="plaka-devam"]').click();
await bekle(() => kok.dataset.kiEkran === "K2");
b.degistirSonrasiKilo = document.getElementById("ki-k2-brut").value;
yaz(document.getElementById("ki-k2-brut"), "3420");
kok.querySelector('[data-ki-eylem="k2-sonra"]').click();
await bekle(() => kok.dataset.kiEkran === "K5");
const kabulGovde = govdeler.filter((x) => x.yol === "/api/yaghane/kabul" && x.yontem === "POST").pop().govde;
b.dokmeGovde = { brut: kabulGovde.brut_kg, kaynak: kabulGovde.tartim_kaynak, sayi: kabulPostSayisi() - kabulOnce };
b.k5SmsAcikSatir = Boolean(kok.querySelector("[data-ki-k5-sms]"));
const yeniKabulId = kabuller[kabuller.length - 1].id;
kok.querySelector('[data-ki-eylem="k5-ana"]').click();
await bekle(() => kok.dataset.kiEkran === "K1");

// Kilo sonraki araca taşınmaz: (a) normal yeni araç (b) Değiştir → plaka → Vazgeç → yeni araç
kok.querySelector('[data-ki-eylem="arac-geldi"]').click();
yaz(document.getElementById("ki-plaka"), "45 YD 23");
kok.querySelector('[data-ki-akis="dokme"]').click();
kok.querySelector('[data-ki-eylem="plaka-devam"]').click();
await bekle(() => kok.dataset.kiEkran === "K2");
b.sonrakiAracKiloA = document.getElementById("ki-k2-brut").value;
yaz(document.getElementById("ki-k2-brut"), "5000");
kok.querySelector('[data-ki-eylem="k2-plaka-degistir"]').click();
kok.querySelector('[data-ki-eylem="vazgec"]').click();
const vazEvet = kok.querySelector('[data-ki-eylem="vazgec-evet"]');
if (vazEvet) vazEvet.click();
await bekle(() => kok.dataset.kiEkran === "K1");
kok.querySelector('[data-ki-eylem="arac-geldi"]').click();
yaz(document.getElementById("ki-plaka"), "45 YD 23");
kok.querySelector('[data-ki-akis="dokme"]').click();
kok.querySelector('[data-ki-eylem="plaka-devam"]').click();
await bekle(() => kok.dataset.kiEkran === "K2");
b.sonrakiAracKiloB = document.getElementById("ki-k2-brut").value;
kok.querySelector('[data-ki-eylem="vazgec"]').click();
await bekle(() => kok.dataset.kiEkran === "K1");

// ---- (4) Yeni dökme araç (darası eksik) sonrası özet: "Bugün kilo" + "darası eksik 1", ofisle aynı
g = await gunAl();
ofis = KB.bugunOzeti(g);
b.ozetSonraArac = kok.querySelector("[data-ki-ozet-arac]").textContent;
b.ozetSonraKilo = kok.querySelector("[data-ki-ozet-kilo]").textContent;
b.ofisSonra = ofis;

// ---- (2) Kiloyu düzelt: düğme yalnız darasız isim bekleyen dökmede; 34.200 → Hayır → istek yok; 3.400 → POST /brut
b.kiloDugmeYeni = Boolean(kok.querySelector('[data-ki-kilo-duzelt="' + yeniKabulId + '"]'));
b.kiloDugmeParcali = Boolean(kok.querySelector('[data-ki-kilo-duzelt="91"]'));
b.kiloDugmeDarali = Boolean(kok.querySelector('[data-ki-kilo-duzelt="92"]'));
kok.querySelector('[data-ki-kilo-duzelt="' + yeniKabulId + '"]').click();
const kForm = kok.querySelector('[data-ki-kilo-form="' + yeniKabulId + '"]');
b.kiloFormEskiYeni = kForm ? kForm.textContent.includes("Eski 3.420 kg → yeni kilo") : false;
yaz(document.getElementById("ki-k1-kilo"), "34200");
kok.querySelector('[data-ki-eylem="k1-kilo-kaydet"]').click();
await new Promise((r) => gercekTimeout(r, 20));
b.kiloOnayMetni = (kok.querySelector("[data-ki-brut-onay]") || { textContent: "" }).textContent;
kok.querySelector('[data-ki-eylem="brut-onay-hayir"]').click();
await new Promise((r) => gercekTimeout(r, 20));
b.kiloHayir = { istek: brutPostlari().length, deger: document.getElementById("ki-k1-kilo").value };

// ---- (6) Arka plan yenilemesi: kaydırma ve imleç yerinde
const eskiGiris = document.getElementById("ki-k1-kilo");
yaz(eskiGiris, "3400");
eskiGiris.focus();
eskiGiris.setSelectionRange(2, 2);
window.scrollY = 480;
kaydirmalar.length = 0;
await yenile();
const yeniGiris = document.getElementById("ki-k1-kilo");
b.arkaPlan = {
  yeniDugum: Boolean(yeniGiris) && yeniGiris !== eskiGiris,
  odak: document.activeElement === yeniGiris,
  imlec: yeniGiris ? [yeniGiris.selectionStart, yeniGiris.selectionEnd] : null,
  deger: yeniGiris ? yeniGiris.value : null,
  kaydirma: kaydirmalar.slice(),
};
kok.querySelector('[data-ki-eylem="k1-kilo-kaydet"]').click();
await bekle(() => brutPostlari().length > 0 && kok.textContent.includes("Brüt 3.400 kg"));
const bp = brutPostlari()[0];
b.brutIstek = { yol: bp.yol, anahtarlar: Object.keys(bp.govde).sort(), brut: bp.govde.brut_kg, sayi: brutPostlari().length };
b.brutSonrasiKart = kok.textContent.includes("Brüt 3.400 kg");

// ---- (1)+(6) Parçalı ilk tartım: 21.000 sorulur, değer değişince yeniden sorulur; Evet → istek; sonraki mal sahibi → başa dön
kok.querySelector('[data-ki-eylem="arac-geldi"]').click();
b.ekranDegisinceBasaDon = kaydirmalar[kaydirmalar.length - 1] === 0;
yaz(document.getElementById("ki-plaka"), "45 PR 22");
kok.querySelector('[data-ki-akis="parcali"]').click();
kok.querySelector('[data-ki-eylem="plaka-devam"]').click();
await bekle(() => kok.dataset.kiEkran === "K2");
const kucuk = kok.querySelector('[data-ki-eylem="k2-kucuk-kantarsiz"]');
b.kucukKantarSinif = kucuk ? kucuk.className : "";
const pOnce = kabulPostSayisi();
yaz(document.getElementById("ki-k2-brut"), "21000");
kok.querySelector('[data-ki-eylem="k2-parcali-kaydet"]').click();
await new Promise((r) => gercekTimeout(r, 20));
b.parcaliSoru1 = (kok.querySelector("[data-ki-brut-onay]") || { textContent: "" }).textContent;
yaz(document.getElementById("ki-k2-brut"), "22000");
b.degisinceSoruKapandi = !kok.querySelector("[data-ki-brut-onay]");
kok.querySelector('[data-ki-eylem="k2-parcali-kaydet"]').click();
await new Promise((r) => gercekTimeout(r, 20));
b.parcaliSoru2 = (kok.querySelector("[data-ki-brut-onay]") || { textContent: "" }).textContent;
b.parcaliIstekOnaysiz = kabulPostSayisi() - pOnce;
kok.querySelector('[data-ki-eylem="brut-onay-evet"]').click();
await bekle(() => kok.dataset.kiEkran === "K3");
b.parcaliIstek = { sayi: kabulPostSayisi() - pOnce, brut: govdeler.filter((x) => x.yol === "/api/yaghane/kabul" && x.yontem === "POST").pop().govde.brut_kg };
yaz(document.getElementById("ki-k3-ad"), "Ali Kaya");
yaz(document.getElementById("ki-k3-kg"), "21500");
window.scrollY = 700;
kaydirmalar.length = 0;
kok.querySelector('[data-ki-eylem="k3-sonraki"]').click();
await bekle(() => kok.textContent.includes("✓ Ali Kaya"));
b.sonrakiMalSahibi = {
  ekran: kok.dataset.kiEkran,
  basaDondu: kaydirmalar.includes(0),
  isimBos: document.getElementById("ki-k3-ad") ? document.getElementById("ki-k3-ad").value : null,
};
kok.querySelector('[data-ki-eylem="vazgec"]').click();
await bekle(() => kok.dataset.kiEkran === "K1");

// ---- (7) SMS kapalı: isim bekleyen K5'te SMS satırı yok; K4 bilgi yazısında SMS yok
smsAcik = false;
await yenile();
kok.querySelector('[data-ki-eylem="arac-geldi"]').click();
yaz(document.getElementById("ki-plaka"), "45 SM 7");
kok.querySelector('[data-ki-akis="dokme"]').click();
kok.querySelector('[data-ki-eylem="plaka-devam"]').click();
await bekle(() => kok.dataset.kiEkran === "K2");
yaz(document.getElementById("ki-k2-brut"), "2000");
kok.querySelector('[data-ki-eylem="k2-sonra"]').click();
await bekle(() => kok.dataset.kiEkran === "K5");
b.smsKapaliK5 = { satir: Boolean(kok.querySelector("[data-ki-k5-sms]")), metin: kok.textContent.includes("SMS") };
const smsKabulId = kabuller[kabuller.length - 1].id;
kok.querySelector('[data-ki-eylem="k5-ana"]').click();
await bekle(() => kok.dataset.kiEkran === "K1");

// ---- (5) K4: alt bölüm sabit (Brüt/Dara/Net, uyarı, SMS bilgisi, Darayı onayla); SMS kapalıyken "SMS" yazmaz
kok.querySelector('[data-ki-eylem="dara"]').click();
await bekle(() => kok.dataset.kiEkran === "K4");
const secKart = kok.querySelector('[data-ki-dara-arac="kabul:' + smsKabulId + '"]');
if (secKart) secKart.click();
yaz(document.getElementById("ki-k4-dara"), "800");
const alt = kok.querySelector("[data-ki-k4-alt]");
const govdeK4 = kok.querySelector(".ki-govde");
b.k4Alt = {
  var: Boolean(alt),
  sonCocuk: Boolean(alt && govdeK4 && govdeK4.children[govdeK4.children.length - 1] === alt),
  uclu: Boolean(alt && alt.querySelector(".ki-uclu")),
  onay: Boolean(alt && alt.querySelector('[data-ki-eylem="k4-onayla"]')),
  hata: Boolean(alt && alt.querySelector("[data-ki-dara-hata]")),
  brutBuyuk: Boolean(alt && alt.querySelector(".ki-uclu-deger.brut")),
};
const k4Sms = kok.querySelector("[data-ki-k4-sms]");
b.k4SmsKapali = k4Sms ? k4Sms.textContent : "";
kok.querySelector('[data-ki-eylem="vazgec"]').click();
const vz = kok.querySelector('[data-ki-eylem="vazgec-evet"]');
if (vz) vz.click();

console.log(JSON.stringify({ hatalar, b }));
