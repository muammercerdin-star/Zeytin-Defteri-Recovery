// YD70-C — Havuz ekranında isimli canlı liste testleri (zs-110).
// Tüm veriler uydurmadır; gerçek ad, plaka ya da para içermez.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const kok = join(dirname(fileURLToPath(import.meta.url)), "../..");
const web = join(kok, "web/sira");
const yag = join(web, "yaghane");
const js = join(yag, "js");
const yukle = (d) => import(pathToFileURL(join(js, d)).href);
const oku = (...yol) => readFileSync(join(...yol), "utf8");

let n = 0;
let bad = 0;
function check(ok, ad, detay = "") {
  n++;
  if (!ok) {
    bad++;
    console.log("FAIL " + ad + (detay ? ": " + detay : ""));
  }
}
function esit(a, b, ad) {
  const ok = JSON.stringify(a) === JSON.stringify(b);
  check(ok, ad, ok ? "" : JSON.stringify(a) + " beklenen " + JSON.stringify(b));
}

// ---------------------------------------------------------------- sahte DOM
class SinifListesi {
  constructor(o) {
    this.o = o;
  }
  liste() {
    return this.o.className.split(/\s+/).filter(Boolean);
  }
  contains(s) {
    return this.liste().includes(s);
  }
  add(...s) {
    this.o.className = [...new Set([...this.liste(), ...s])].join(" ");
  }
  remove(...s) {
    this.o.className = this.liste().filter((x) => !s.includes(x)).join(" ");
  }
  toggle(s, zorla) {
    const ac = zorla === undefined ? !this.contains(s) : Boolean(zorla);
    if (ac) {
      this.add(s);
    } else {
      this.remove(s);
    }
    return ac;
  }
}

class Oge {
  constructor(etiket) {
    this.tagName = String(etiket).toUpperCase();
    this.children = [];
    this.parentNode = null;
    this.className = "";
    this.id = "";
    this.metin = "";
    this.value = "";
    this.disabled = false;
    this.hidden = false;
    this.scrollTop = 0;
    this.kaydirildi = 0;
    this.oznitelik = {};
    this.dinleyici = {};
    this.dataset = {};
    this.classList = new SinifListesi(this);
  }
  set textContent(t) {
    this.children.forEach((c) => (c.parentNode = null));
    this.children = [];
    this.metin = String(t);
  }
  get textContent() {
    return this.metin + this.children.map((c) => c.textContent).join("");
  }
  get parentElement() {
    return this.parentNode;
  }
  _koy(i, liste) {
    for (const x of liste) {
      const o = typeof x === "string" ? Object.assign(new Oge("#text"), { metin: x }) : x;
      if (o.parentNode) {
        o.remove();
      }
      o.parentNode = this;
      this.children.splice(i, 0, o);
      i += 1;
    }
  }
  append(...a) {
    this._koy(this.children.length, a);
  }
  prepend(...a) {
    this._koy(0, a);
  }
  after(...a) {
    const u = this.parentNode;
    u._koy(u.children.indexOf(this) + 1, a);
  }
  insertBefore(yeni, ref) {
    const i = this.children.indexOf(ref);
    this._koy(i < 0 ? this.children.length : i, [yeni]);
  }
  remove() {
    const u = this.parentNode;
    if (u) {
      const i = u.children.indexOf(this);
      if (i >= 0) {
        u.children.splice(i, 1);
      }
    }
    this.parentNode = null;
  }
  setAttribute(a, d) {
    this.oznitelik[a] = String(d);
  }
  getAttribute(a) {
    return this.oznitelik[a] === undefined ? null : this.oznitelik[a];
  }
  removeAttribute(a) {
    delete this.oznitelik[a];
  }
  addEventListener(tur, f) {
    (this.dinleyici[tur] = this.dinleyici[tur] || []).push(f);
  }
  removeEventListener(tur, f) {
    if (!this.dinleyici[tur]) {
      return;
    }
    this.dinleyici[tur] = this.dinleyici[tur].filter((x) => x !== f);
  }
  tetikle(tur, olay = {}) {
    if (tur === "click" && this.disabled) {
      return;
    }
    const o = { preventDefault() {}, stopPropagation() {}, target: this, ...olay };
    for (const f of [...(this.dinleyici[tur] || [])]) {
      f(o);
    }
    return o;
  }
  tikla() {
    this.tetikle("click");
  }
  focus() {
    globalThis.document.activeElement = this;
    globalThis.document.odakSayisi += 1;
  }
  scrollIntoView() {
    this.kaydirildi += 1;
  }
  contains(hedef) {
    let cur = hedef;
    while (cur) {
      if (cur === this) {
        return true;
      }
      cur = cur.parentNode;
    }
    return false;
  }
  closest(sec) {
    let cur = this;
    while (cur) {
      if (cur.uyar(sec)) {
        return cur;
      }
      cur = cur.parentNode;
    }
    return null;
  }
  tumu() {
    return this.children.flatMap((c) => [c, ...c.tumu()]);
  }
  uyar(sec) {
    if (sec.startsWith("#")) {
      return this.id === sec.slice(1);
    }
    if (sec.startsWith(".")) {
      return sec.slice(1).split(".").every((s) => this.classList.contains(s));
    }
    return this.tagName === sec.toUpperCase();
  }
  querySelectorAll(sec) {
    const parca = sec.trim().split(/\s+/);
    let adaylar = this.tumu().filter((c) => c.uyar(parca[0]));
    for (const p of parca.slice(1)) {
      adaylar = adaylar.flatMap((a) => a.tumu().filter((c) => c.uyar(p)));
    }
    return adaylar;
  }
  querySelector(sec) {
    return this.querySelectorAll(sec)[0] || null;
  }
}

function domKur(secenek = {}) {
  const html = new Oge("html");
  const body = new Oge("body");
  html.append(body);
  const main = new Oge("main");
  const ust = new Oge("div");
  ust.className = "ust";
  const mesajlar = new Oge("div");
  mesajlar.id = "mesajlar";
  main.append(ust, mesajlar);
  body.append(main);
  const docDinleyiciler = new Map();
  const winDinleyiciler = new Map();
  globalThis.document = {
    documentElement: html,
    body,
    activeElement: null,
    odakSayisi: 0,
    visibilityState: "visible",
  createElementNS: (_ns, e) => new Oge(e),
    createElement: (e) => new Oge(e),
    createTextNode: (t) => Object.assign(new Oge("#text"), { metin: t }),
    getElementById: (id) => html.tumu().find((x) => x.id === id) || null,
    querySelector: (sec) => html.querySelector(sec),
    querySelectorAll: (sec) => html.querySelectorAll(sec),
    addEventListener(tur, f) {
      if (!docDinleyiciler.has(tur)) {
        docDinleyiciler.set(tur, []);
      }
      if (!docDinleyiciler.get(tur).includes(f)) {
        docDinleyiciler.get(tur).push(f);
      }
    },
    removeEventListener(tur, f) {
      if (!docDinleyiciler.has(tur)) {
        return;
      }
      docDinleyiciler.set(tur, docDinleyiciler.get(tur).filter((x) => x !== f));
    },
    tetikle(tur, olay = {}) {
      let engellendi = false;
      const o = {
        preventDefault() {
          engellendi = true;
        },
        stopPropagation() {},
        ...olay,
      };
      for (const f of [...(docDinleyiciler.get(tur) || [])]) {
        f(o);
      }
      return { engellendi, olay: o };
    },
    dinleyiciSayisi(tur) {
      return (docDinleyiciler.get(tur) || []).length;
    },
  };
  const win = {
    innerWidth: secenek.genislik || 393,
    innerHeight: secenek.yukseklik || 873,
    location: { origin: "https://sira.zeytindefteri.tr", hash: "" },
    addEventListener(tur, f) {
      if (!winDinleyiciler.has(tur)) {
        winDinleyiciler.set(tur, []);
      }
      winDinleyiciler.get(tur).push(f);
    },
    removeEventListener(tur, f) {
      if (!winDinleyiciler.has(tur)) {
        return;
      }
      winDinleyiciler.set(tur, winDinleyiciler.get(tur).filter((x) => x !== f));
    },
    tetikle(tur) {
      for (const f of [...(winDinleyiciler.get(tur) || [])]) {
        f();
      }
    },
    dinleyiciSayisi(tur) {
      return (winDinleyiciler.get(tur) || []).length;
    },
  };
  if (secenek.kamera) {
    win.BarcodeDetector = secenek.kamera.BarcodeDetector;
  }
  globalThis.window = win;
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      onLine: secenek.cevrimici !== false,
      mediaDevices: secenek.kamera ? secenek.kamera.mediaDevices : undefined,
    },
  });
  return { html, body, main };
}

function bellekDepo(ilk = {}) {
  const m = new Map(Object.entries(ilk));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    m,
  };
}

const bekle = () => new Promise((r) => setTimeout(r, 0));

const H = await yukle("okutmaHesap.js");
const K = await yukle("kuyruk.js");
const { istasyonKur } = await yukle("istasyon.js");
const { gunZamanGuncelle } = await yukle("gunOnbellek.js");
const { SURUM } = await yukle("surum.js");

const GUN = "2026-12-29";
const T0 = Date.parse("2026-12-29T09:00:00Z");
function satir(id, durum, ek = {}) {
  return {
    id,
    gun: GUN,
    sira_no: id,
    konum: id,
    kod: String(2000 + id),
    token: "U" + String(id).padStart(21, "0"),
    kap: "kasa",
    kasa: 10,
    kg: 400,
    brut_kg: null,
    dara_kg: null,
    durum,
    baslama: durum === "isleniyor" ? T0 - 600000 : null,
    havuz_rev: 1,
    dokuldu_ms: null,
    goz_dolum: 0,
    yag_kg: null,
    teslim: null,
    ...ek,
  };
}

function dugmeBul(metin) {
  return document.getElementById("istasyon").tumu().find((o) => o.tagName === "BUTTON" && o.textContent.startsWith(metin)) || null;
}

function kurulum({
  sira = [],
  kuyrukta = [],
  ayar = { istasyon: { goc: true, acik: true, havuz_sayisi: 1, goz_sayisi: 0 }, anahtar_izi: "iz-1" },
  goz = { akis: true, adet: 8, sure_dk: 75, atama: [] },
  cihaz = { rol: "havuz", anahtarli: true },
  depoIlk = {},
  adlar = new Map(),
  yerler = new Map(),
  plakalar = new Map(),
  agYok = () => false,
  havuzIsareti = async (yol, govde) => ({ status: 200, body: { id: Number(yol.split("/")[4]), dokuldu_ms: T0 } }),
  kamera = null,
  genislik = 393,
  yukseklik = 873,
} = {}) {
  const dom = domKur({ kamera, genislik, yukseklik });
  const depo = bellekDepo(depoIlk);
  const kuyruk = new K.Kuyruk(depo);
  for (const is of kuyrukta) {
    kuyruk.ekle(is);
  }
  const islemler = [];
  const isaretIstekler = [];
  let adCagriSayi = 0;
  let veri = {
    gun: GUN,
    simdi: T0,
    ayar,
    goz,
    cihaz,
    sira,
    yaghane: { kisa_ad: "ornekfabrika", ad: "Örnek Fabrika" },
    ozet: { bekleyen: 0, bekleyen_kg: 0, biter: null },
  };
  const ist = istasyonKur({
    depo,
    veri: () => veri,
    liste: () => K.yerelGorunum(veri.sira, kuyruk.liste(), veri.simdi || T0),
    adOf: async (s) => {
      adCagriSayi += 1;
      const v = adlar.get(s.id);
      if (v instanceof Error) {
        throw v;
      }
      if (typeof v === "function") {
        return v(s);
      }
      return v || "";
    },
    yerOf: async (s) => yerler.get(s.id) || "",
    plakaOf: async (s) => plakalar.get(s.id) || "",
    yenile: async () => {
      ist.ciz();
      return veri;
    },
    agYok,
    havuzIsareti: async (yol, govde) => {
      isaretIstekler.push({ yol, govde });
      return havuzIsareti(yol, govde);
    },
    islem: (tur, id, yol, govde, ozet) => {
      const gov = { ...govde, op_id: K.islemKimligi() };
      islemler.push({ tur, id, yol, govde: gov, ozet });
      kuyruk.ekle({ tur, id, yol, govde: gov, ozet });
    },
    yagBirimi: () => "litre",
    mesaj: () => {},
  });
  return {
    ...dom,
    depo,
    kuyruk,
    ist,
    islemler,
    isaretIstekler,
    get veri() {
      return veri;
    },
    set veri(yeni) {
      veri = yeni;
    },
    get adCagriSayi() {
      return adCagriSayi;
    },
  };
}

// ================================================================ 1) Saf yardımcılar (kaplar, brüt/net, bilinmeyen adet, aynı ad, isimle uyarı)
{
  esit(H.havuzYedekAd({ sira_no: 12, kod: "1234" }), "Sıra 12 · Kod 1234", "yedek ad biçimi");
  esit(H.havuzKapKiloYazisi(satir(1, "sirada", { kap: "kasa", kasa: 12, kg: 480 })), "12 kasa · 480 kg", "kasa net");
  esit(H.havuzKapKiloYazisi(satir(2, "sirada", { kap: "cuval", kasa: 15, kg: 600 })), "15 çuval · 600 kg", "çuval net");
  esit(H.havuzKapKiloYazisi(satir(3, "sirada", { kap: "box", kasa: 4, kg: 1200 })), "4 box · 1.200 kg", "box net");
  esit(H.havuzKapKiloYazisi(satir(4, "sirada", { kap: "dokme", kasa: 0, kg: 2000, brut_kg: 3400, dara_kg: null })), "dökme · 3.400 kg brüt", "dökme brüt");
  esit(H.havuzKapKiloYazisi(satir(5, "sirada", { kap: "dokme", kasa: 0, kg: 2000, brut_kg: 3400, dara_kg: 1400 })), "dökme · 2.000 kg", "dökme net");
  esit(H.havuzKapKiloYazisi(satir(6, "sirada", { kap: "dokme", kasa: 0, kg: 2000, brut_kg: 2000, dara_kg: 0 })), "dökme · 2.000 kg", "sıfır dara net sayılır");
  esit(H.havuzKapKiloYazisi(satir(7, "sirada", { kap: "kasa", kasa: 0, kg: 500 })), "kasa · 500 kg", "adet bilinmiyor (0)");
  esit(H.havuzKapKiloYazisi(satir(8, "sirada", { kap: "cuval", kasa: null, kg: 500 })), "çuval · 500 kg", "adet bilinmiyor (null)");
  esit(H.havuzKapKiloYazisi(satir(9, "sirada", { kap: "box", kasa: undefined, kg: 500 })), "box · 500 kg", "adet bilinmiyor (undefined)");

  const uyAd = H.onundeUyarisi(satir(23, "sirada"), [satir(21, "sirada"), satir(22, "sirada")], new Map([[21, "Deneme Mehmet"], [23, "Deneme Ayşe"]]));
  check(uyAd.includes("Deneme Mehmet") && uyAd.includes("Deneme Ayşe") && uyAd.includes("başlatayım mı?"), "önünde uyarısı isimle");
  const uyYedek = H.onundeUyarisi(satir(23, "sirada"), [satir(21, "sirada")]);
  esit(uyYedek, "Önünde 1 kişi var (ilk sıra: 21). Yine de 23 numarayı başlatayım mı?", "isimsiz önünde uyarısı eski biçimi korur");
}

// ================================================================ 2) Liste: boş, 1 kişi, 60 kişi, aynı ad, uzun ad, çözülemeyen ad, anahtarsız, geç çözülen isim
{
  const adlar = new Map();
  const gec = kurulum({ sira: [satir(3, "sirada", { ad_sifreli: "s3" })], adlar });
  gec.ist.ciz();
  await bekle();
  const sayi = gec.adCagriSayi;
  await bekle();
  esit(gec.adCagriSayi, sayi, "YD72 boş çözüm çizimi tekrarlamaz");
  adlar.set(3, "Örnek Ada");
  gec.ist.ciz();
  await bekle();
  check(document.getElementById("havuz-siradaki").textContent.includes("Örnek Ada"), "YD72 geç anahtar");
  // Boş liste
  const bos = kurulum({ sira: [] });
  bos.ist.ciz();
  await bekle();
  const simdiMetin = document.getElementById("simdi-havuzda").textContent;
  check(simdiMetin.includes("Havuz boş") && simdiMetin.includes("Aşağıdan sıradakini alın"), "boş havuz metinleri");
  check(document.getElementById("havuz-siradaki").textContent.includes("Sırada kimse yok"), "boş sırada kartı");
  check(document.getElementById("havuz-bekleyen-baslik").textContent === "Bekleyenler · 0 kişi", "0 bekleyen başlığı");
  check(document.getElementById("havuz-bekleyen-liste").textContent.includes("Sırada kimse yok"), "boş bekleyen listesi");
  check(document.querySelectorAll("input").length === 0 && document.odakSayisi === 0, "ana ekranda input ve otomatik odak yok");

  // 1 kişi
  const tek = kurulum({
    sira: [satir(1, "sirada", { kap: "box", kasa: 3, kg: 900 })],
    adlar: new Map([[1, "Deneme Tek Kişi"]]),
    yerler: new Map([[1, "Örnek Köy"]]),
    plakalar: new Map([[1, "00 AA 001"]]),
  });
  tek.ist.ciz();
  await bekle();
  check(document.getElementById("havuz-siradaki").textContent.includes("Sıradaki"), "1 kişi: Sıradaki başlığı");
  check(document.getElementById("havuz-siradaki").textContent.includes("Deneme Tek Kişi"), "1 kişi: ad büyük");
  check(document.getElementById("havuz-siradaki").textContent.includes("3 box · 900 kg"), "1 kişi: kap/kilo");
  check(document.getElementById("havuz-siradaki").textContent.includes("00 AA 001 · Örnek Köy"), "1 kişi: plaka ve yer");
  check(document.getElementById("havuz-al-dugme").classList.contains("ana"), "havuz boşken Havuza al yeşil ana düğme");
  esit(document.getElementById("havuz-bekleyen-baslik").textContent, "Bekleyenler · 1 kişi", "1 kişi başlığı");

  // Aynı adlı iki kişi + uzun ad + çözülemeyen ad + 4 kap + brüt/net + adet bilinmiyor + geç çözülen ad
  let gecCoz;
  const uzunAd = "Deneme Uzun İsimli Çiftçi Soyadı Çok Uzun Yazı Testi";
  const karma = kurulum({
    sira: [
      satir(10, "sirada", { konum: 1, kap: "kasa", kasa: 10, kg: 450, ad_sifreli: "s10" }),
      satir(11, "sirada", { konum: 2, kap: "cuval", kasa: 0, kg: 520, ad_sifreli: "s11" }),
      satir(12, "sirada", { konum: 3, kap: "dokme", kasa: 0, kg: 2100, brut_kg: 3500, dara_kg: null, ad_sifreli: "s12" }),
      satir(13, "sirada", { konum: 4, kap: "box", kasa: 5, kg: 1500, ad_sifreli: "s13" }),
      satir(14, "sirada", { konum: 5, kap: "kasa", kasa: 8, kg: 320, ad_sifreli: "s14" }),
    ],
    adlar: new Map([
      [10, "Deneme Aynı Ad"],
      [11, "Deneme Aynı Ad"],
      [12, uzunAd],
      [13, new Error("anahtar çözülemedi")],
      [14, () => new Promise((r) => { gecCoz = r; })],
    ]),
    yerler: new Map([[10, "Kuzey Köyü"], [11, "Güney Köyü"], [12, "Batı Köyü"]]),
    plakalar: new Map([[10, "00 XX 100"], [11, "00 YY 200"], [12, "00 ZZ 300"]]),
  });
  karma.ist.ciz();
  const satir14Ilk = document.getElementById("havuz-bekleyen-liste").children[4];
  check(satir14Ilk.textContent.includes("Sıra 14 · Kod 2014"), "geç çözülen satır başta Sıra·Kod gösterir");
  await bekle();
  await bekle();
  const satirlar = document.getElementById("havuz-bekleyen-liste").children;
  esit(satirlar.length, 5, "5 bekleyen satır konum sırasıyla");
  check(satirlar[0].textContent.includes("Kuzey Köyü · 00 XX 100"), "aynı adlı 1. satırda yer ve plaka");
  check(satirlar[1].textContent.includes("Güney Köyü · 00 YY 200") && satirlar[1].textContent.includes("çuval · 520 kg"), "aynı adlı 2. satırda yer, plaka ve bilinmeyen adet");
  check(satirlar[2].textContent.includes(uzunAd) && satirlar[2].textContent.includes("dökme · 3.500 kg brüt") && !satirlar[2].textContent.includes("Batı Köyü"), "uzun ad, brüt ve tekil adda yer/plaka yok");
  check(satirlar[3].textContent.includes("Sıra 13 · Kod 2013"), "çözülemeyen adda Sıra·Kod yedeği");
  gecCoz("Deneme Geç Gelen");
  await bekle();
  check(document.getElementById("havuz-bekleyen-liste").children[4] === satir14Ilk, "geç çözülen isimde satır DOM düğümü yerinden oynamaz");
  check(satir14Ilk.textContent.includes("Deneme Geç Gelen"), "geç çözülen isim yerinde güncellenir");

  // Anahtarsız cihaz
  const anahtarsiz = kurulum({
    cihaz: { rol: "havuz", anahtarli: false },
    sira: [satir(12, "sirada", { kod: "1234", kap: "kasa", kasa: 6, kg: 300 })],
    adlar: new Map([[12, "Görünmemeli"]]),
  });
  anahtarsiz.ist.ciz();
  await bekle();
  esit(anahtarsiz.adCagriSayi, 0, "anahtarsız cihazda adOf çağrılmaz");
  check(document.getElementById("havuz-siradaki").textContent.includes("Sıra 12 · Kod 1234"), "anahtarsız kartta Sıra 12 · Kod 1234");
  check(document.getElementById("havuz-bekleyen-liste").textContent.includes("Sıra 12 · Kod 1234"), "anahtarsız satırda Sıra 12 · Kod 1234");
  check(!document.getElementById("istasyon").textContent.includes("Görünmemeli"), "anahtarsız cihazda isim sızmaz");

  // 60 kişilik liste + 304/200 yenilemede DOM korunumu ve 61. kişi ekleme
  const altmis = [];
  const altmisAd = new Map();
  for (let i = 1; i <= 60; i += 1) {
    altmis.push(satir(i, "sirada", { konum: i, ad_sifreli: "sif-" + i }));
    altmisAd.set(i, "Deneme Kişi " + i);
  }
  const cok = kurulum({ sira: altmis, adlar: altmisAd });
  cok.ist.ciz();
  await bekle();
  await bekle();
  esit(document.getElementById("havuz-bekleyen-baslik").textContent, "Bekleyenler · 60 kişi", "60 kişilik liste başlığı");
  const ilkDugumler = [...document.getElementById("havuz-bekleyen-liste").children];
  esit(ilkDugumler.length, 60, "60 satır çizildi");
  // 25. satıra dokun -> Seçilen kartı + kaydırma
  ilkDugumler[24].tikla();
  check(document.getElementById("havuz-siradaki").textContent.includes("Seçilen") && document.getElementById("havuz-siradaki").textContent.includes("Deneme Kişi 25"), "25. kişi Seçilen kartında");
  check(document.getElementById("havuz-siradaki").kaydirildi >= 1, "seçilen kart görünür alana kaydırıldı");
  document.getElementById("istasyon").scrollTop = 740;
  // 304 yenilemesi (gunZamanGuncelle)
  cok.veri = gunZamanGuncelle(cok.veri, T0 + 15000);
  cok.ist.ciz();
  await bekle();
  const sonra304 = [...document.getElementById("havuz-bekleyen-liste").children];
  check(ilkDugumler.every((el, idx) => sonra304[idx] === el), "304 yenilemesinde 60 satır DOM düğümü yeniden çizilmez");
  esit(document.getElementById("istasyon").scrollTop, 740, "304 yenilemesinde kaydırma yeri korunur");
  check(document.getElementById("havuz-siradaki").textContent.includes("Deneme Kişi 25"), "304 yenilemesinde seçim korunur");
  // 200 yenilemesi: 61. kişi eklenir
  altmis.push(satir(61, "sirada", { konum: 61, ad_sifreli: "sif-61" }));
  altmisAd.set(61, "Deneme Kişi 61");
  cok.veri = { ...cok.veri, simdi: T0 + 30000, sira: [...altmis] };
  cok.ist.ciz();
  await bekle();
  const sonra200 = [...document.getElementById("havuz-bekleyen-liste").children];
  esit(sonra200.length, 61, "200 yenilemesinde 61. kişi listeye düştü");
  check(ilkDugumler.every((el, idx) => sonra200[idx] === el), "200 yenilemesinde mevcut 60 satır yeniden çizilmez");
  esit(document.getElementById("istasyon").scrollTop, 740, "200 yenilemesinde kaydırma yeri korunur");
  check(document.getElementById("havuz-siradaki").textContent.includes("Deneme Kişi 25"), "200 yenilemesinde seçim korunur");
  // Sıradakine dön
  document.getElementById("havuz-siradakine-don").tikla();
  check(document.getElementById("havuz-siradaki").textContent.includes("Sıradaki") && document.getElementById("havuz-siradaki").textContent.includes("Deneme Kişi 1"), "Sıradakine dön 1. kişiye döner");
  // Seçilen kişi 200'de artık beklemiyorsa (iptal/alındı) seçim Sıradaki'ne döner
  sonra200[24].tikla();
  check(document.getElementById("havuz-siradaki").textContent.includes("Deneme Kişi 25"), "yeniden 25. kişi seçildi");
  cok.veri = { ...cok.veri, sira: altmis.map((s) => (s.id === 25 ? { ...s, durum: "iptal" } : s)) };
  cok.ist.ciz();
  await bekle();
  check(document.getElementById("havuz-siradaki").textContent.includes("Sıradaki") && document.getElementById("havuz-siradaki").textContent.includes("Deneme Kişi 1"), "seçilen iptal olunca seçim Sıradaki'ne döner");
}

// ================================================================ 3) Havuza al akışları: boş/dolu, sıra atlama, ikisi birden, çift dokunuş, arada değişim, 10 sn geri al
{
  // Boş havuz + çift dokunuş + 10 sn geri al
  const k = kurulum({
    sira: [satir(1, "sirada"), satir(2, "sirada")],
    adlar: new Map([[1, "Deneme Bir"], [2, "Deneme İki"]]),
  });
  k.ist.ciz();
  await bekle();
  const alBtn = document.getElementById("havuz-al-dugme");
  check(alBtn.classList.contains("ana"), "boş havuzda Havuza al ana düğme");
  alBtn.tikla();
  alBtn.tikla();
  esit(k.islemler.map((x) => [x.tur, x.id]), [["baslat", 1]], "çift dokunuş tek başlatma üretir");
  check(Boolean(k.islemler[0].govde.op_id), "op_id üretilir");
  check(document.getElementById("istasyon-geri").textContent === "Geri al (10)", "10 sn geri al açılır");
  document.getElementById("istasyon-geri").tikla();
  esit(k.islemler.map((x) => [x.tur, x.id]), [["baslat", 1], ["geri", 1]], "10 sn geri al mevcut geri işlemini yollar");
  dugmeBul("Tamam").tikla();
  await bekle();

  // Dolu havuz: Evet döküldü / İşaretlemeden / Vazgeç + döküldü sorusunda isim + geri alınabilir işaret listenin altında
  const gercekSimdi = Date.now;
  let sahteSimdi = T0 + 2000;
  Date.now = () => sahteSimdi;
  try {
    const dolu = kurulum({
      sira: [
        satir(10, "isleniyor", { baslama: T0 - 300000, goz_dolum: 2, havuz_rev: 1, dokuldu_ms: null }),
        satir(11, "sirada", { konum: 1 }),
        satir(12, "sirada", { konum: 2 }),
        satir(9, "isleniyor", { baslama: T0 - 900000, dokuldu_ms: T0 - 120000, havuz_rev: 2 }),
      ],
      adlar: new Map([[9, "Deneme Önceki"], [10, "Deneme Havuzdaki"], [11, "Deneme Sıradaki"], [12, "Deneme İkinci"]]),
      havuzIsareti: async (yol) => {
        if (yol.endsWith("/dokuldu")) {
          dolu.veri = {
            ...dolu.veri,
            sira: dolu.veri.sira.map((s) => (s.id === 10 ? { ...s, dokuldu_ms: sahteSimdi, havuz_rev: 2 } : s)),
          };
        }
        return { status: 200, body: { id: 10, dokuldu_ms: sahteSimdi } };
      },
    });
    dolu.ist.ciz();
    await bekle();
    await bekle();
    check(!document.getElementById("havuz-al-dugme").classList.contains("ana") && document.getElementById("havuz-al-dugme").classList.contains("havuz-ikincil"), "dolu havuzda Havuza al ikincil düğme");
    check(document.getElementById("simdi-havuzda").textContent.includes("Deneme Havuzdaki") && document.getElementById("simdi-havuzda").textContent.includes("2 göz doldu"), "Şimdi havuzda kartında isim ve göz sayısı");
    check(document.getElementById("dokuldu-geri").textContent.includes("Deneme Önceki") && !document.getElementById("simdi-havuzda").textContent.includes("Deneme Önceki"), "geri alınabilir döküldü işareti listenin altında küçük durur");

    // Geri alınabilir döküldü işareti listenin altında açılır ve isimle sorar
    document.getElementById("dokuldu-geri").querySelector("button").tikla();
    await bekle();
    check(document.getElementById("istasyon").textContent.includes("Deneme Önceki'nin döküldü işareti geri alınsın mı?"), "geri al döküldü sorusunda isim kullanılır");
    dugmeBul("Vazgeç").tikla();
    await bekle();

    // Vazgeç
    document.getElementById("havuz-al-dugme").tikla();
    await bekle();
    check(document.getElementById("istasyon").textContent.includes("Deneme Havuzdaki'nin malı tamamen döküldü mü?"), "döküldü sorusunda isim kullanılır");
    // Yenileme açık döküldü sorusunu bozmaz
    const soruMetinIlk = document.querySelector(".istasyon-yonerge");
    dolu.ist.ciz();
    check(document.querySelector(".istasyon-yonerge") === soruMetinIlk, "yenileme açık döküldü sorusunu bozmaz");
    dugmeBul("Vazgeç").tikla();
    esit(dolu.islemler.length, 0, "döküldü sorusunda Vazgeç işlem üretmez");

    // İşaretlemeden devam et + çift dokunuş
    document.getElementById("havuz-al-dugme").tikla();
    await bekle();
    const devamBtn = dugmeBul("İşaretlemeden devam et");
    devamBtn.tikla();
    devamBtn.tikla();
    esit(dolu.islemler.map((x) => [x.tur, x.id]), [["baslat", 11]], "İşaretlemeden devam et çift dokunuşta tek başlatma üretir");
    document.getElementById("istasyon-geri").tikla();
    dugmeBul("Tamam").tikla();
    dolu.islemler.length = 0;

    // Hem sıra atlama hem dolu havuz (ikisi birden) + Evet, döküldü
    sahteSimdi += 3000;
    const satirlarDolu = document.getElementById("havuz-bekleyen-liste").children;
    satirlarDolu[1].tikla();
    check(document.getElementById("havuz-siradaki").textContent.includes("Seçilen") && document.getElementById("havuz-siradaki").textContent.includes("Deneme İkinci"), "2. kişi seçildi");
    document.getElementById("havuz-al-dugme").tikla();
    await bekle();
    check(document.getElementById("istasyon").textContent.includes("Deneme Sıradaki") && document.getElementById("istasyon").textContent.includes("Deneme İkinci"), "önünde kişi uyarısında iki isim de görünür");
    // Yenileme açık önünde sorusunu bozmaz
    dolu.ist.ciz();
    check(Boolean(dugmeBul("Evet, başlat")), "yenileme açık önünde sorusunu bozmaz");
    dugmeBul("Evet, başlat").tikla();
    await bekle();
    check(document.getElementById("istasyon").textContent.includes("Deneme Havuzdaki'nin malı tamamen döküldü mü?"), "ikisi birden: sıra atlama onayından sonra döküldü sorusu");
    sahteSimdi += 1000;
    dugmeBul("Evet, döküldü").tikla();
    await bekle();
    await bekle();
    esit(dolu.isaretIstekler.map((x) => x.yol), ["/api/yaghane/sira/10/dokuldu"], "Evet, döküldü önce döküldü isteğini yollar");
    esit(dolu.islemler.map((x) => [x.tur, x.id]), [["baslat", 12]], "döküldü sonrası seçilen kişi başlatılır");
  } finally {
    Date.now = gercekSimdi;
  }

  // Dokunma ile gönderme arasında liste değiştiyse (iptal / başka cihaz aldı) güncel satırla yeniden karar ver
  const yaris = kurulum({
    sira: [satir(21, "sirada", { konum: 1 }), satir(22, "sirada", { konum: 2 })],
    adlar: new Map([[21, "Deneme Ön"], [22, "Deneme Hedef"]]),
  });
  yaris.ist.ciz();
  await bekle();
  document.getElementById("havuz-bekleyen-liste").children[1].tikla();
  document.getElementById("havuz-al-dugme").tikla();
  await bekle();
  check(Boolean(dugmeBul("Evet, başlat")), "sıra atlama sorusu açık");
  // Bu arada 22 iptal edildi
  yaris.veri = { ...yaris.veri, sira: [satir(21, "sirada", { konum: 1 }), satir(22, "iptal", { konum: 2 })] };
  dugmeBul("Evet, başlat").tikla();
  await bekle();
  esit(yaris.islemler.length, 0, "arada iptal edilen satır başlatılmaz");
  check(document.getElementById("istasyon").textContent.includes("iptal edilmiş"), "iptal uyarısı gösterilir");
  dugmeBul("Tamam").tikla();

  // Başka cihaz aldı
  yaris.veri = { ...yaris.veri, sira: [satir(21, "sirada", { konum: 1 }), satir(22, "sirada", { konum: 2 })] };
  yaris.ist.ciz();
  await bekle();
  document.getElementById("havuz-bekleyen-liste").children[1].tikla();
  document.getElementById("havuz-al-dugme").tikla();
  await bekle();
  yaris.veri = { ...yaris.veri, sira: [satir(21, "sirada", { konum: 1 }), satir(22, "isleniyor", { konum: 2, asama: "havuzda" })] };
  dugmeBul("Evet, başlat").tikla();
  await bekle();
  esit(yaris.islemler.length, 0, "arada başka cihazın aldığı satır başlatılmaz");
  check(document.getElementById("istasyon").textContent.includes("zaten havuzda"), "başka cihaz aldığı uyarısı");
}

// ================================================================ 4) Çevrimdışı: saklı liste, İnternet yok, döküldü pasif, kuyrukta "gönderilecek" ve ikinci kez alınamaz
{
  let cevrimdisiMi = true;
  const ag = kurulum({
    sira: [
      satir(30, "isleniyor", { baslama: T0 - 300000, havuz_rev: 1, dokuldu_ms: null }),
      satir(31, "sirada", { konum: 1 }),
      satir(32, "sirada", { konum: 2 }),
    ],
    adlar: new Map([[30, "Deneme Havuz"], [31, "Deneme Kuyruk"], [32, "Deneme Sonraki"]]),
    agYok: () => cevrimdisiMi,
  });
  ag.ist.ciz();
  await bekle();
  await bekle();
  check(!document.getElementById("havuz-cevrimdisi").classList.contains("gizli") && document.getElementById("havuz-cevrimdisi").textContent.includes("İnternet yok"), "çevrimdışı İnternet yok yazar");
  check(dugmeBul("Mal tamamen döküldü").disabled === true, "çevrimdışı döküldü pasiftir");
  // Havuza al -> çevrimdışı olduğundan döküldü sorusu çıkmadan doğrudan kuyruğa girer
  document.getElementById("havuz-al-dugme").tikla();
  esit(ag.islemler.map((x) => [x.tur, x.id]), [["baslat", 31]], "çevrimdışı havuza alma kuyruğa girer");
  dugmeBul("Sonraki").tikla();
  await bekle();
  const satirlarAg = document.getElementById("havuz-bekleyen-liste").children;
  esit(satirlarAg.length, 2, "kuyruktaki başlatma listede kalır");
  check(satirlarAg[0].textContent.includes("gönderilecek") && satirlarAg[0].disabled === true, "kuyruktaki başlatma gönderilecek görünür ve pasiftir");
  check(document.getElementById("havuz-siradaki").textContent.includes("Deneme Sonraki"), "Sıradaki kartı bir sonraki bekleyene geçer");
  satirlarAg[0].tikla();
  check(document.getElementById("havuz-siradaki").textContent.includes("Deneme Sonraki"), "gönderilecek satıra dokununca ikinci kez seçilmez");
  // Aynı satırın kodu klavye okuyucuyla okutulsa da ikinci kez başlatılmaz
  for (const ch of "2031") {
    document.tetikle("keydown", { key: ch });
  }
  document.tetikle("keydown", { key: "Enter" });
  await bekle();
  esit(ag.islemler.length, 1, "kuyruktaki satır ikinci kez başlatılamaz");
}

// ================================================================ 5) Fiş okutma: kamera, el ile kod, klavye tipi QR okuyucu, ekran klavyesi açılmaz
{
  let algilama = "https://sira.zeytindefteri.tr/s/" + satir(41, "sirada").token + "#l=GIZLI";
  let durdurulan = 0;
  const sahteKamera = {
    BarcodeDetector: class {
      static async getSupportedFormats() {
        return ["qr_code"];
      }
      async detect() {
        return algilama ? [{ rawValue: algilama }] : [];
      }
    },
    mediaDevices: {
      async getUserMedia() {
        return {
          getTracks: () => [{ stop: () => { durdurulan += 1; } }],
        };
      },
    },
  };
  const ok = kurulum({
    sira: [satir(41, "sirada"), satir(42, "sirada")],
    adlar: new Map([[41, "Deneme Okut Bir"], [42, "Deneme Okut İki"]]),
    kamera: sahteKamera,
  });
  ok.ist.ciz();
  await bekle();
  // Ana ekranda <input> yok, ekran klavyesi açılmaz
  esit(document.querySelectorAll("input").length, 0, "ana ekranda input yok (ekran klavyesi açılmaz)");
  esit(document.odakSayisi, 0, "ana ekranda otomatik odak çağrılmaz");

  // Klavye tipi QR okuyucu: buton odaktayken bile çalışır ve Enter butonu tıklamaz
  const btn = document.getElementById("havuz-okut-ac");
  btn.focus();
  for (const ch of "https://sira.zeytindefteri.tr/s/" + satir(41, "sirada").token + "#l=GIZLI") {
    document.tetikle("keydown", { key: ch, target: btn });
  }
  const enterSonuc = document.tetikle("keydown", { key: "Enter", target: btn });
  check(enterSonuc.engellendi === true, "klavye okuyucu Enter'da odaklı düğmenin tıklanmasını engeller");
  esit(ok.islemler.map((x) => [x.tur, x.id]), [["baslat", 41]], "klavye tipi QR okuyucu ana ekranda okutmayı çalıştırır");
  dugmeBul("Sonraki").tikla();

  // "Fiş okut ya da kod yaz" -> el ile kod + Listeye dön + kamera
  document.getElementById("havuz-okut-ac").tikla();
  check(Boolean(document.querySelector(".okutma-giris")) && Boolean(document.getElementById("havuz-listeye-don")), "kod adımında kutu ve Listeye dön görünür");
  check(Boolean(dugmeBul("📷 Kamerayla okut")), "kamera destekliyse kamera düğmesi görünür");
  document.getElementById("havuz-listeye-don").tikla();
  check(Boolean(document.getElementById("havuz-okut-ac")) && !document.querySelector(".okutma-giris"), "Listeye dön canlı listeye döner");

  // El ile kod yazma (42)
  document.getElementById("havuz-okut-ac").tikla();
  const giris = document.querySelector(".okutma-giris");
  giris.value = "2042";
  giris.parentNode.tetikle("submit");
  esit(ok.islemler.map((x) => [x.tur, x.id]), [["baslat", 41], ["baslat", 42]], "el ile kod yazma havuzOkut akışına girer");
  dugmeBul("Sonraki").tikla();

  // Kamera ile okutma (43)
  ok.veri = { ...ok.veri, sira: [...ok.veri.sira, satir(43, "sirada")] };
  algilama = "https://sira.zeytindefteri.tr/s/" + satir(43, "sirada").token + "#l=GIZLI";
  document.getElementById("havuz-okut-ac").tikla();
  dugmeBul("📷 Kamerayla okut").tikla();
  await bekle();
  await bekle();
  esit(ok.islemler.map((x) => [x.tur, x.id]), [["baslat", 41], ["baslat", 42], ["baslat", 43]], "kamera QR okuma havuzOkut akışına girer");
  check(durdurulan >= 1, "kamera okuma sonrası kapatılır");
}

// ================================================================ 6) Göz ayarı kapalı fabrika ve parolalı havuzcu Liste ekranı bozulmaz
{
  const gozKapali = kurulum({
    goz: null,
    cihaz: null,
    depoIlk: { zd_istasyon: "havuz" },
    ayar: { istasyon: { goc: true, acik: true, havuz_sayisi: 1, goz_sayisi: 0 }, anahtar_izi: "iz-1" },
    sira: [satir(51, "sirada", { havuz_rev: undefined })],
    adlar: new Map([[51, "Deneme Gözsüz"]]),
  });
  gozKapali.ist.ciz();
  await bekle();
  check(document.getElementById("havuz-siradaki").textContent.includes("Deneme Gözsüz"), "göz kapalı serbest havuzda canlı liste çalışır");
  document.getElementById("havuz-al-dugme").tikla();
  esit(gozKapali.islemler.map((x) => [x.tur, x.id]), [["baslat", 51]], "göz kapalı fabrikada havuza al çalışır");

  const parolaliListe = kurulum({
    goz: null,
    cihaz: null,
    depoIlk: { zd_istasyon: "liste" },
    ayar: { istasyon: { goc: true, acik: true, havuz_sayisi: 1, goz_sayisi: 0 } },
    sira: [satir(52, "sirada")],
  });
  parolaliListe.ist.ciz();
  check(document.getElementById("istasyon").classList.contains("gizli") && !document.body.classList.contains("istasyon-acik"), "parolalı havuzcu Liste ekranı bozulmaz");
  esit(document.dinleyiciSayisi("keydown"), 0, "Liste modunda tarayıcı keydown dinleyicisi bağlı kalmaz");
}

// ================================================================ 7) Commit 2 — Tablet iki sütun, tek usta örneği, dinleyici sayısı, döndürme, solda soru + sağda DOLDUR/YAĞA VER, göz kapalı
{
  // Saf yardımcılar
  esit([H.tabletGenisMi(759), H.tabletGenisMi(760), H.tabletGenisMi(1280)], [false, true, true], "tablet genişlik eşiği 760 px");
  esit(H.tabletCiftSutunMu(1280, { goz: { akis: true, adet: 8 } }, "havuz", "havuz"), true, "1280 + göz açık + havuz -> çift sütun");
  esit(H.tabletCiftSutunMu(800, { goz: { akis: true, adet: 6 } }, "malaksor", null), true, "800 + göz açık + serbest malaksör -> çift sütun");
  esit(H.tabletCiftSutunMu(759, { goz: { akis: true, adet: 8 } }, "havuz", "havuz"), false, "759 px -> telefon");
  esit(H.tabletCiftSutunMu(1280, { goz: null }, "havuz", "havuz"), false, "göz kapalı -> çift sütun yok");
  esit(H.tabletCiftSutunMu(1280, { goz: { akis: true, adet: 8 } }, "dolum", "dolum"), false, "dolum cihazında çift sütun yok");
  esit(H.tabletCiftSutunMu(1280, { goz: { akis: true, adet: 8 } }, "liste", null), false, "Liste modunda çift sütun yok");

  // İki sütun + tek usta + dinleyici sayısı artmaz + solda soru açıkken sağda DOLDUR ve YAĞA VER çalışır + döndürme
  const gidenIstekler = [];
  const eskiFetch = globalThis.fetch;
  globalThis.fetch = async (yol, init = {}) => {
    gidenIstekler.push({ yol: String(yol), govde: init.body ? JSON.parse(init.body) : null });
    const tur = String(yol).split("/").pop();
    return {
      status: 200,
      ok: true,
      headers: { get: () => null },
      text: async () => JSON.stringify({ islem: tur }),
      json: async () => ({ islem: tur }),
    };
  };
  try {
    const t = kurulum({
      genislik: 1280,
      yukseklik: 800,
      goz: {
        akis: true,
        yag: true,
        adet: 8,
        hedef_kg: 700,
        en_cok_kg: 1000,
        sure_dk: 75,
        atama: [
          { goz_no: 5, sira_id: 70, dolum_ms: T0 - 80 * 60000, bitis_ms: T0 - 5 * 60000, yag_ms: null },
        ],
      },
      sira: [
        satir(70, "isleniyor", { baslama: T0 - 90 * 60000, kg: 2100, goz_plan: 3, goz_dolum: 1, havuz_rev: 1, dokuldu_ms: null }),
        satir(71, "sirada", { konum: 1 }),
        satir(72, "sirada", { konum: 2 }),
      ],
      adlar: new Map([[70, "Deneme Malaksör"], [71, "Deneme İlk"], [72, "Deneme İkinci"]]),
    });
    t.ist.ciz();
    await bekle();
    await bekle();

    const ekran = document.getElementById("istasyon");
    const sol = document.getElementById("istasyon-sol");
    const sag = document.getElementById("istasyon-sag");
    check(ekran.classList.contains("tablet-cift"), "tablette iki sütun sınıfı");
    check(Boolean(sol) && Boolean(sag), "sol (havuz) ve sağ (malaksör) sütunları aynı anda görünür");
    check(sol.querySelectorAll(".usta-sec").length === 0, "kilitli havuz tablette Havuz/Malaksör geçiş düğmeleri gizli");
    esit(sag.querySelectorAll(".usta-icerik").length, 1, "tek usta örneği");
    esit(sag.querySelectorAll(".usta-kart").length, 8, "gerçek ayarlı 8 göz kartı çizilir");
    esit(sag.querySelector(".usta-izgara").dataset.gozAdet, "8", "göz sayısı data-goz-adet=8");
    esit(window.dinleyiciSayisi("online"), 1, "online dinleyicisi tek");
    esit(window.dinleyiciSayisi("offline"), 1, "offline dinleyicisi tek");
    esit(window.dinleyiciSayisi("resize"), 1, "resize dinleyicisi tek");
    esit(document.dinleyiciSayisi("keydown"), 1, "tarayıcı keydown dinleyicisi tek");

    // 5 yenileme ve 1280 <-> 800 yön değişiminde dinleyici sayısı ve usta örneği artmaz
    for (let i = 0; i < 5; i += 1) {
      t.ist.ciz();
    }
    window.innerWidth = 800;
    window.innerHeight = 1280;
    window.tetikle("resize");
    window.innerWidth = 1280;
    window.innerHeight = 800;
    window.tetikle("resize");
    await bekle();
    esit(document.querySelectorAll(".usta-icerik").length, 1, "yenileme ve yön değişiminde tek usta örneği korunur");
    esit(window.dinleyiciSayisi("online"), 1, "yenileme sonrası online dinleyicisi artmaz");
    esit(window.dinleyiciSayisi("offline"), 1, "yenileme sonrası offline dinleyicisi artmaz");
    esit(window.dinleyiciSayisi("resize"), 1, "yenileme sonrası resize dinleyicisi artmaz");
    esit(document.dinleyiciSayisi("keydown"), 1, "yenileme sonrası keydown dinleyicisi artmaz");

    // Solda soru aç (72'yi seç -> Havuza al -> önünde kişi sorusu yalnız sol sütunda açılır)
    sol.querySelector("#havuz-bekleyen-liste").children[1].tikla();
    sol.querySelector("#havuz-al-dugme").tikla();
    await bekle();
    check(Boolean(sol.tumu().find((o) => o.tagName === "BUTTON" && o.textContent === "Evet, başlat")), "solda önünde kişi sorusu açıldı");
    esit(sag.querySelectorAll(".usta-kart").length, 8, "soldaki soru açıkken sağda malaksör durmaz");

    // Soldaki soru açıkken sağda DOLDUR (Göz 1) ve YAĞA VER (Göz 5) çalışır
    const sagKartlar = sag.querySelectorAll(".usta-kart");
    const doldur1 = sagKartlar[0].querySelectorAll("button").find((b) => b.textContent === "DOLDUR");
    check(Boolean(doldur1) && !doldur1.disabled, "solda soru açıkken sağda DOLDUR aktif");
    doldur1.tikla();
    await bekle();
    await bekle();
    esit(gidenIstekler.at(-1)?.yol, "/api/yaghane/sira/70/goz/doldur", "solda soru açıkken sağda DOLDUR isteği gönderildi");
    check(Boolean(sol.tumu().find((o) => o.tagName === "BUTTON" && o.textContent === "Evet, başlat")), "sağda DOLDUR sonrası soldaki soru hâlâ açık");

    const yagaVer5 = sag.querySelectorAll(".usta-kart")[4].querySelectorAll("button").find((b) => b.textContent === "YAĞA VER");
    check(Boolean(yagaVer5) && !yagaVer5.disabled, "solda soru açıkken sağda YAĞA VER aktif");
    yagaVer5.tikla();
    await bekle();
    await bekle();
    esit(gidenIstekler.at(-1)?.yol, "/api/yaghane/sira/70/goz/yag", "solda soru açıkken sağda YAĞA VER isteği gönderildi");
    check(Boolean(sol.tumu().find((o) => o.tagName === "BUTTON" && o.textContent === "Evet, başlat")), "sağda YAĞA VER sonrası soldaki soru hâlâ açık");

    // Pencere daralınca (393 px) telefon düzenine geçilir ve açık soru kaybolmaz!
    window.innerWidth = 393;
    window.innerHeight = 873;
    window.tetikle("resize");
    await bekle();
    check(!ekran.classList.contains("tablet-cift") && !document.getElementById("istasyon-sag"), "daralınca telefon düzenine geçildi");
    check(Boolean(dugmeBul("Evet, başlat")), "daralınca açık soru kaybolmadı");
    esit(window.dinleyiciSayisi("online"), 0, "telefon havuzda usta online dinleyicisi temizlendi");

    // Tekrar genişleyince (1280 px) açık soru yine sol sütunda, usta tek örnekle sağda!
    window.innerWidth = 1280;
    window.innerHeight = 800;
    window.tetikle("resize");
    await bekle();
    check(ekran.classList.contains("tablet-cift"), "tekrar genişleyince iki sütun döndü");
    check(Boolean(document.getElementById("istasyon-sol").tumu().find((o) => o.tagName === "BUTTON" && o.textContent === "Evet, başlat")), "genişleyince açık soru sol sütunda korundu");
    esit(document.querySelectorAll(".usta-icerik").length, 1, "daralıp genişleyince tek usta örneği");
    esit(window.dinleyiciSayisi("online"), 1, "daralıp genişleyince online dinleyici sayısı 1");

    // Seçim ve gönderilen 10 sn geri al işlemi daralınca korunur
    document.getElementById("istasyon-sol").tumu().find((o) => o.tagName === "BUTTON" && o.textContent === "Vazgeç").tikla();
    await bekle();
    document.getElementById("havuz-bekleyen-liste").children[1].tikla();
    check(document.getElementById("havuz-siradaki").textContent.includes("Seçilen"), "tablette 2. kişi seçildi");
    window.innerWidth = 393;
    window.tetikle("resize");
    await bekle();
    check(document.getElementById("havuz-siradaki").textContent.includes("Seçilen") && document.getElementById("havuz-siradaki").textContent.includes("Deneme İkinci"), "daralınca seçilen kişi korundu");

    // 10 sn geri al işlemi daralma sırasında kaybolmaz
    window.innerWidth = 1280;
    window.tetikle("resize");
    await bekle();
    document.getElementById("havuz-siradakine-don").tikla();
    document.getElementById("havuz-al-dugme").tikla();
    await bekle();
    dugmeBul("İşaretlemeden devam et").tikla();
    check(Boolean(document.getElementById("istasyon-geri")), "tablette 10 sn geri al açıldı");
    window.innerWidth = 393;
    window.tetikle("resize");
    await bekle();
    check(Boolean(document.getElementById("istasyon-geri")), "daralınca gönderilen işlem (10 sn geri al) kaybolmadı");
    document.getElementById("istasyon-geri").tikla();
    esit(t.islemler.map((x) => [x.tur, x.id]), [["baslat", 71], ["geri", 71]], "daralma sonrası 10 sn geri al çalışır");

    // Ayarlı farklı göz sayısına uyar (ör. 6 göz)
    window.innerWidth = 1280;
    t.veri = { ...t.veri, goz: { ...t.veri.goz, adet: 6 } };
    t.ist.ciz();
    await bekle();
    esit(document.getElementById("istasyon-sag").querySelectorAll(".usta-kart").length, 6, "ayarlı 6 gözde 6 kart");
    esit(document.getElementById("istasyon-sag").querySelector(".usta-izgara").dataset.gozAdet, "6", "data-goz-adet=6");

    // Göz ayarı kapalıysa tablette yalnız havuz ekranı, ortalanmış geniş düzen
    t.veri = { ...t.veri, goz: null };
    t.ist.ciz();
    await bekle();
    check(!ekran.classList.contains("tablet-cift") && ekran.classList.contains("havuz-genis"), "göz kapalıyken tablette ortalanmış geniş havuz düzeni");
    esit(document.getElementById("istasyon-sag"), null, "göz kapalıyken sağ sütun yok");
    esit(window.dinleyiciSayisi("online"), 0, "göz kapalıyken usta dinleyicisi yok");

    // Malaksör seçiliyken tablet <-> telefon geçişi: aynı .usta-icerik düğümü taşınır, dinleyici artmaz
    const tm = kurulum({
      genislik: 1280,
      yukseklik: 800,
      depoIlk: { zd_istasyon: "malaksor" },
      goz: { akis: true, yag: true, adet: 8, sure_dk: 75, atama: [] },
      sira: [satir(81, "sirada", { konum: 1 }), satir(82, "sirada", { konum: 2 })],
      adlar: new Map([[81, "Deneme Mal Bir"], [82, "Deneme Mal İki"]]),
    });
    tm.ist.ciz();
    await bekle();
    const ustaDugum = document.querySelector(".usta-icerik");
    check(Boolean(ustaDugum) && document.getElementById("istasyon").classList.contains("tablet-cift"), "malaksör kayıtlıyken tablette iki sütun açılır");
    window.innerWidth = 393;
    window.tetikle("resize");
    await bekle();
    check(document.querySelector(".usta-icerik") === ustaDugum, "tabletten telefon malaksöre geçince aynı usta örneği taşınır");
    esit(window.dinleyiciSayisi("online"), 1, "malaksör geçişinde online dinleyicisi artmaz");
    window.innerWidth = 1280;
    window.tetikle("resize");
    await bekle();
    check(document.querySelector(".usta-icerik") === ustaDugum && document.getElementById("istasyon-sag").contains(ustaDugum), "telefondan tablete dönünce aynı usta örneği sağ sütuna taşınır");
    esit(window.dinleyiciSayisi("online"), 1, "tekrar tablette online dinleyicisi 1 kalır");
    // Sol sütunda soru açıkken daralma -> malaksör kayıtlı olsa da soldaki açık soru korunur
    document.getElementById("havuz-bekleyen-liste").children[1].tikla();
    document.getElementById("havuz-al-dugme").tikla();
    await bekle();
    window.innerWidth = 393;
    window.tetikle("resize");
    await bekle();
    check(Boolean(dugmeBul("Evet, başlat")), "malaksör kayıtlıyken bile solda soru açıksa daralmada soru kaybolmaz");
  } finally {
    globalThis.fetch = eskiFetch;
  }
}

// ================================================================ 8) Statik, CSP, sürüm zs-110, >= 52 px dokunma alanı, >= 4.5:1 karşıtlık ve tablet CSS kuralları
{
  const istJs = oku(js, "istasyon.js");
  const okHesap = oku(js, "okutmaHesap.js");
  const gozPanelJs = oku(js, "gozPanel.js");
  const stil = oku(web, "stil.css");
  const sw = oku(yag, "sw.js");
  const mimari = oku(kok, "docs/yaghane-mimari.md");

  esit(SURUM, "zs-111", "surum.js zs-111");
  check(sw.includes('const SURUM = "zs-111";'), "sw.js zs-111");
  check(mimari.includes("## YD70-C"), "docs/yaghane-mimari.md YD70-C bölümü eklendi");
  check(!/innerHTML|outerHTML|insertAdjacentHTML|\.style\.|setAttribute\("style"/.test(istJs + okHesap + gozPanelJs), "CSP: satır içi stil ve innerHTML yok");
  check(!/console\.|fetch\(|XMLHttpRequest|sendBeacon/.test(istJs + okHesap), "doğrudan ağ ya da günlük çağrısı yok");
  check(stil.includes(".istasyon.tablet-cift .istasyon-sol") && stil.includes(".istasyon.tablet-cift .istasyon-sag"), "tablet iki sütun CSS kuralları var");
  check(stil.includes(".istasyon.tablet-cift .usta-sec") && stil.includes('[data-mod="havuz"]') && stil.includes('[data-mod="malaksor"]'), "tablette Havuz/Malaksör geçiş düğmeleri gizlenir");
  check(stil.includes(".istasyon.havuz-genis") && stil.includes("max-width: 720px"), "göz kapalıyken ortalanmış geniş düzen CSS kuralı var");
  check(stil.includes("@media (min-width: 1024px)") && stil.includes("repeat(4, minmax(0, 1fr))") && stil.includes("repeat(2, minmax(0, 1fr))"), "1280×800 4×2 ve 800×1280 2×4 CSS kuralları var");

  // Dokunma alanları >= 52 px
  for (const kural of [".havuz-satir", ".havuz-al-dugme", ".havuz-don-dugme", ".havuz-geri-dugme", ".havuz-okut-dugme", ".havuz-aday-sec button"]) {
    const blok = stil.slice(stil.indexOf(kural + " {"));
    const ic = blok.slice(0, blok.indexOf("}"));
    const m = /min-height:\s*(\d+)px/.exec(ic);
    check(Boolean(m) && Number(m[1]) >= 52, kural + " min-height >= 52px (" + (m ? m[1] : "yok") + ")");
  }

  // WCAG karşıtlık >= 4.5:1
  function lum(hex) {
    const n3 = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const lin = n3.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  }
  function karsitlik(a, b) {
    const l1 = Math.max(lum(a), lum(b));
    const l2 = Math.min(lum(a), lum(b));
    return (l1 + 0.05) / (l2 + 0.05);
  }
  const ciftler = [
    ["ana metin / kart", "#0c1e2a", "#ffffff"],
    ["ikincil metin / kart", "#3d4e58", "#ffffff"],
    ["ikincil metin / boş kart", "#3d4e58", "#f3f6f4"],
    ["bölüm başlığı / beyaz", "#1f5c23", "#ffffff"],
    ["sıra no rozeti", "#ffffff", "#13293a"],
    ["seçili sıra no", "#ffffff", "#1f5c23"],
    ["seçili satır metin", "#0c1e2a", "#e7f4e2"],
    ["gönderilecek rozet", "#6b4200", "#fff3d6"],
    ["çevrimdışı şerit", "#ffffff", "#852a15"],
    ["yeşil ana düğme", "#0b1d28", "#6cc24a"],
  ];
  for (const [ad, fg, bg] of ciftler) {
    const oran = karsitlik(fg, bg);
    check(oran >= 4.5, "karşıtlık >= 4.5:1 (" + ad + ": " + oran.toFixed(2) + ":1)");
  }
}

console.log((bad === 0 ? "PASS " : "FAIL ") + (n - bad) + "/" + n + " YD70-C havuz canlı listesi (web)");
process.exit(bad === 0 ? 0 : 1);
