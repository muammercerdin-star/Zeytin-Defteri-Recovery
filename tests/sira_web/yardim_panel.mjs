// YD18 (D1) — "Yardım ve destek" paneli (durum kartları, kantar/ekran/SMS/sürüm kodları, teşhis paketi,
// kapalıyken 0 istek / açıkken 30 sn yoklama, göçsüz davranış, destek oturumu engeli, şekil+renk ayrımı).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const web = join(root, "web/sira/yaghane/js");

const YH = await import(pathToFileURL(join(web, "yardimHesap.js")).href);
const CE = await import(pathToFileURL(join(web, "cihazEkran.js")).href);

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
  check(JSON.stringify(a) === JSON.stringify(b), m + ": " + JSON.stringify(a) + " beklenen " + JSON.stringify(b));
}

const T = Date.parse("2026-12-21T06:42:00Z"); // 09:42 Türkiye

// 1) Sağlıklı sistem durumu: 6 kart, 0 uyarı, yeşil daire
{
  const kartlar = YH.sistemDurumKartlari({
    veri: {
      web_surum: "zs-56",
      ayar: { kantar_acik: true },
      sira: [{ id: 1, brut_kg: 1200, gelis: T - 10 * 60 * 1000 }],
      sms: { acik: true, durdu: false, saglayici_hazir: true, bekleyen: 0 },
    },
    surum: "zs-56",
    sonOkumaMs: T - 2000,
    rttMs: 900,
    bayat: false,
    kesinti: { aktif: false },
    kuyrukSayisi: 0,
    kantarDurum: { bagli: false, durum: "kapali" },
    ekranlar: [{ sayfa: "tv", surum: "zs-56", son_zaman: T - 12000 }],
    simdi: T,
  });
  esit(kartlar.length, 6, "tam 6 durum kartı üretilir");
  check(kartlar.every((k) => k.durum === "tamam" && k.sekil === "daire" && k.kod === null), "sağlıklı durumda tüm kartlar tamam + daire + kodsuz");
  check(kartlar.find((k) => k.id === "kantar").alt.includes("Son tartım 09:32"), "kantar bağlı değilken bugünkü son tartım saati görünür");
  check(kartlar.find((k) => k.id === "ekranlar").alt.includes("12 sn önce"), "TV/havuz son görülme süresi görünür");
  const oz = YH.genelDurumOzeti(kartlar);
  esit([oz.durum, oz.sekil, oz.uyariSayisi, oz.metin], ["tamam", "daire", 0, "Sistem izleniyor · sorun yok"], "genel özet sağlıklı");
}

// 2) Sorunlu kartlar: renk + farklı şekil (kare/üçgen) + arıza kodları (E-101, B-102, E-102, K-102, M-101, L-101)
{
  const kartlar = YH.sistemDurumKartlari({
    veri: {
      web_surum: "zs-57",
      ayar: { kantar_acik: true },
      sms: { acik: true, durdu: true, saglayici_hazir: true, bekleyen: 3 },
    },
    surum: "zs-56",
    sonOkumaMs: T - 5000,
    bayat: false,
    kesinti: { aktif: true, kod: "L-101" },
    kuyrukSayisi: 4,
    kantarDurum: { bagli: false, durum: "koptu" },
    ekranlar: [{ sayfa: "havuzcu", surum: "zs-55", son_zaman: T - 45 * 60 * 1000 }],
    simdi: T,
  });
  const byId = Object.fromEntries(kartlar.map((k) => [k.id, k]));
  esit([byId.internet.kod, byId.internet.durum, byId.internet.sekil], ["L-101", "kritik", "ucgen"], "internet kesintisi L-101 kritik + üçgen");
  esit([byId.program.kod, byId.program.durum, byId.program.sekil, byId.program.eylem], ["E-101", "uyari", "kare", "yenile"], "eski sürüm E-101 + kare + yenile");
  esit([byId.kuyruk.kod, byId.kuyruk.durum, byId.kuyruk.sekil], ["B-102", "uyari", "kare"], "bekleyen kayıt B-102 + kare");
  esit([byId.ekranlar.kod, byId.ekranlar.durum, byId.ekranlar.sekil], ["E-102", "uyari", "kare"], "sessiz TV/havuz E-102 + kare");
  esit([byId.kantar.kod, byId.kantar.durum, byId.kantar.sekil], ["K-102", "uyari", "kare"], "kantar koptu K-102 + kare");
  esit([byId.sms.kod, byId.sms.durum, byId.sms.sekil], ["M-101", "uyari", "kare"], "SMS durdu M-101 + kare");
  const oz = YH.genelDurumOzeti(kartlar);
  esit([oz.durum, oz.sekil, oz.uyariSayisi, oz.metin], ["kritik", "ucgen", 6, "Sistem izleniyor · 6 uyarı"], "genel özet 6 uyarı");
  esit(YH.seciliArizaKodu("internet", kartlar), "L-101", "internet kategorisinde aktif L-101 seçilir");
  esit(YH.seciliArizaKodu("kantar", kartlar), "K-102", "kantar kategorisinde K-102 seçilir");
  esit(YH.seciliArizaKodu("ekran", kartlar), "E-101", "ekran kategorisinde E-101 seçilir");
}

// 3) SMS sağlayıcı hazır değil -> M-102; kapalı -> kod yok
{
  const k1 = YH.sistemDurumKartlari({
    veri: { sms: { acik: true, durdu: false, saglayici_hazir: false } },
    surum: "zs-56",
    simdi: T,
  });
  esit(k1.find((x) => x.id === "sms").kod, "M-102", "SMS sağlayıcı hazır değil -> M-102");
  const k2 = YH.sistemDurumKartlari({ veri: {}, surum: "zs-56", simdi: T });
  esit([k2.find((x) => x.id === "sms").durum, k2.find((x) => x.id === "sms").kod], ["kapali", null], "SMS kapalı -> kod yok");
}

// 4) Teşhis paketi yalnız beyaz liste alanlarını içerir (kişisel veri yok)
{
  const tp = YH.teshisPaketiKur({
    surum: "zs-56",
    sayfa: "panel",
    gorunum: "yeni",
    rol: "ofis",
    bayat: false,
    kesinti: { aktif: false },
    kuyrukSayisi: 1,
    sonHatalar: [{ imza: "panel|api|hata", kod: "K-102", tur: "api", zaman: T, gizli: "Ahmet" }],
    ua: "Mozilla/5.0 Chrome/131.0.0.0 Safari/537.36",
  });
  esit(Object.keys(tp).sort(), ["baglanti", "gorunum", "kuyruk_sayisi", "rol", "sayfa", "son_hatalar", "surum", "tarayici"], "teşhis paketi yalnız 8 izinli alan");
  esit(tp.tarayici, "Chrome 131", "tarayıcı ailesi sadeleştirilir");
  check(!JSON.stringify(tp).includes("Ahmet"), "teşhis paketine fazladan alan girmez");
}

// 5) Kantar/havuz/dolum kilitli cihazlarında yardım düğmesi yasak listesinde + statik metin denetimleri
{
  check(CE.KANTAR_YASAK_SECICILER.includes("#yardim-destek-dugme"), "YD12.1 S7: kantar cihazında #yardim-destek-dugme yasak");
  check(CE.HAVUZ_DOLUM_YASAK_SECICILER.includes("#yardim-destek-dugme"), "YD12.1 S7: kilitli havuz/dolum cihazında #yardim-destek-dugme yasak");
  const yp = readFileSync(join(web, "yardimPanel.js"), "utf8");
  check(yp.includes("Müşteri adı, telefon ya da tutar yazmayın."), "not üstü gizlilik uyarısı var");
  check(yp.includes("Müşteri isimleri ve tutarlar gönderilmez."), "teşhis gizlilik açıklaması var");
  check(yp.includes("Düzeldi") && yp.includes("Düzelmedi, bizi arayın"), "açık talep sonuç düğmeleri var");
  check(yp.includes("destekModu()"), "destek oturumunda talep açma engeli var");
  check(yp.includes("TALEP_YOKLAMA_MS") && yp.includes("yoklamayiDurdur"), "30 sn yoklama yalnız panel açıkken çalışır");
  const css = readFileSync(join(root, "web/sira/yaghane/yardim.css"), "utf8");
  check(css.includes("470px") && css.includes("100vw"), "panel masaüstünde 470px, telefonda tam ekran");
  const sw = readFileSync(join(root, "web/sira/yaghane/sw.js"), "utf8");
  check(sw.includes("/yaghane/js/yardimPanel.js") && sw.includes("/yaghane/yardim.css"), "sw.js yeni yardım dosyalarını önbelleğe alır");
}

// 6) "Sorun mu var?" başlangıçta hiçbir kategori seçili gelmez; seçim yapılana kadar "Destek iste" pasif ve "Önce sorunu seçin" görünür
{
  function sahteDomKur() {
    class SahteEl {
      constructor(tag) {
        this.tagName = String(tag).toUpperCase();
        this.children = [];
        this.parentNode = null;
        this.dataset = {};
        this.attrs = {};
        this.listeners = {};
        this.id = "";
        this.type = "";
        this.value = "";
        this.disabled = false;
        this.className = "";
        this._text = "";
        const self = this;
        this.classList = {
          add(...c) {
            const set = new Set(self.className.split(/\s+/).filter(Boolean));
            for (const x of c) set.add(x);
            self.className = [...set].join(" ");
          },
          remove(...c) {
            const set = new Set(self.className.split(/\s+/).filter(Boolean));
            for (const x of c) set.delete(x);
            self.className = [...set].join(" ");
          },
          contains(x) {
            return self.className.split(/\s+/).includes(x);
          },
          toggle(x, f) {
            const varMi = this.contains(x);
            const hedef = f === undefined ? !varMi : Boolean(f);
            if (hedef) this.add(x);
            else this.remove(x);
            return hedef;
          },
        };
      }
      get isConnected() {
        let p = this;
        while (p.parentNode) p = p.parentNode;
        return p === doc.body || p === doc.head;
      }
      get textContent() {
        return this._text + this.children.map((c) => c.textContent).join("");
      }
      set textContent(v) {
        this._text = String(v == null ? "" : v);
        this.children = [];
      }
      append(...nodes) {
        for (const nd of nodes) {
          if (typeof nd === "string") {
            this._text += nd;
          } else if (nd) {
            nd.parentNode = this;
            this.children.push(nd);
          }
        }
      }
      setAttribute(k, v) {
        this.attrs[k] = String(v);
      }
      getAttribute(k) {
        return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null;
      }
      addEventListener(ev, fn) {
        if (!this.listeners[ev]) this.listeners[ev] = [];
        this.listeners[ev].push(fn);
      }
      click() {
        if (this.disabled) return;
        for (const fn of this.listeners.click || []) fn({ preventDefault() {}, target: this });
      }
      hepsi(fn, acc = []) {
        for (const c of this.children) {
          if (fn(c)) acc.push(c);
          c.hepsi(fn, acc);
        }
        return acc;
      }
      querySelector(sel) {
        return this.querySelectorAll(sel)[0] || null;
      }
      querySelectorAll(sel) {
        if (sel.startsWith("#")) return this.hepsi((c) => c.id === sel.slice(1));
        if (sel.startsWith(".")) return this.hepsi((c) => c.classList.contains(sel.slice(1)));
        return [];
      }
    }
    const doc = {
      visibilityState: "visible",
      documentElement: new SahteEl("html"),
      head: new SahteEl("head"),
      body: new SahteEl("body"),
      createElement(t) { return new SahteEl(t); },
      querySelector(sel) {
        if (sel.startsWith("link[")) return null;
        return this.body.querySelector(sel);
      },
      querySelectorAll(sel) { return this.body.querySelectorAll(sel); },
      addEventListener() {},
    };
    return doc;
  }

  const onceDoc = globalThis.document;
  const onceWin = globalThis.window;
  const onceLS = globalThis.localStorage;
  const onceFetch = globalThis.fetch;
  const doc = sahteDomKur();
  const depoMap = new Map();
  const gidenIstekler = [];

  globalThis.document = doc;
  globalThis.window = { location: { pathname: "/yaghane/", search: "", reload() {} }, addEventListener() {} };
  globalThis.localStorage = {
    get length() { return depoMap.size; },
    key(i) { return [...depoMap.keys()][i] || null; },
    getItem(k) { return depoMap.has(k) ? depoMap.get(k) : null; },
    setItem(k, v) { depoMap.set(k, String(v)); },
    removeItem(k) { depoMap.delete(k); },
  };
  globalThis.fetch = async (url, init = {}) => {
    const yontem = (init.method || "GET").toUpperCase();
    const govde = init.body ? JSON.parse(init.body) : null;
    gidenIstekler.push({ yontem, url: String(url), govde });
    const bosBaslik = { get() { return null; } };
    if (yontem === "GET" && String(url) === "/api/yaghane/destek/talep") {
      return { ok: true, status: 200, headers: bosBaslik, text: async () => JSON.stringify({ talep: null, ekranlar: [] }) };
    }
    if (yontem === "POST" && String(url) === "/api/yaghane/destek/talep") {
      return {
        ok: true,
        status: 201,
        headers: bosBaslik,
        text: async () =>
          JSON.stringify({
            talep: {
              id: 7,
              kod: "DT-0007",
              kategori: govde.kategori,
              ariza_kodu: govde.ariza_kodu,
              durum: "otomatik_cevap",
              olusturma: T,
              cevap_metni: null,
            },
          }),
      };
    }
    return { ok: true, status: 200, headers: bosBaslik, text: async () => JSON.stringify({}) };
  };

  try {
    const YP = await import(pathToFileURL(join(web, "yardimPanel.js")).href);
    YP.yardimSifirla();
    YP.yardimVerisi({ web_surum: "zs-57", ben: { rol: "ofis" }, ayar: { kantar_acik: true }, sira: [] });
    YP.yardimAc();
    await new Promise((r) => setTimeout(r, 10));

    const panel = doc.querySelector("#yardim-panel");
    const katlar = panel.querySelectorAll(".yardim-kat-dugme");
    esit(katlar.length, 6, "6 sorun kategorisi düğmesi çizilir");
    check(
      katlar.every((b) => !b.classList.contains("secili") && b.getAttribute("aria-pressed") === "false"),
      "başlangıçta hiçbir sorun kategorisi seçili değildir"
    );
    const gonderIlk = panel.querySelector("#yardim-gonder");
    check(Boolean(gonderIlk) && gonderIlk.disabled === true, "kategori seçilmeden 'Destek iste' düğmesi pasiftir");
    const ipucuIlk = panel.querySelector("#yardim-secim-ipucu");
    esit(ipucuIlk && ipucuIlk.textContent, "Önce sorunu seçin", "pasif düğmenin altında 'Önce sorunu seçin' yazar");

    // Pasifken tıklansa (veya doğrudan dinleyici çağrılsa) bile POST gitmez
    for (const fn of gonderIlk.listeners.click || []) await fn();
    esit(
      gidenIstekler.filter((x) => x.yontem === "POST").length,
      0,
      "kategori seçilmeden talep gönderilemez"
    );

    // Bir kategori seçilince düğme etkinleşir ve 'Önce sorunu seçin' kalkar
    const yaziciBtn = katlar.find((b) => b.dataset.kategori === "yazici");
    yaziciBtn.click();
    const katlarSonra = panel.querySelectorAll(".yardim-kat-dugme");
    const seciliOlanlar = katlarSonra.filter((b) => b.classList.contains("secili"));
    esit(seciliOlanlar.length, 1, "seçimden sonra yalnız 1 kategori seçilidir");
    esit(seciliOlanlar[0].dataset.kategori, "yazici", "seçilen kategori yazici");
    const gonderEtkin = panel.querySelector("#yardim-gonder");
    check(gonderEtkin && gonderEtkin.disabled === false, "kategori seçilince 'Destek iste' etkinleşir");
    esit(panel.querySelector("#yardim-secim-ipucu"), null, "kategori seçilince 'Önce sorunu seçin' uyarısı kalkar");

    // Talep gönderilince doğru kategoriyle POST gider ve gönderim sonrası seçim tekrar sıfırlanır
    gonderEtkin.click();
    await new Promise((r) => setTimeout(r, 15));
    const postlar = gidenIstekler.filter((x) => x.yontem === "POST" && x.url === "/api/yaghane/destek/talep");
    esit(postlar.length, 1, "kategori seçilip basınca POST /api/yaghane/destek/talep gitti");
    esit(postlar[0].govde.kategori, "yazici", "gönderilen talep kategorisi doğru");
    const gonderSonra = panel.querySelector("#yardim-gonder");
    check(gonderSonra && gonderSonra.disabled === true, "gönderim sonrası seçim sıfırlanır, düğme yeniden pasif olur");
    esit(panel.querySelector("#yardim-secim-ipucu")?.textContent, "Önce sorunu seçin", "gönderim sonrası 'Önce sorunu seçin' yeniden görünür");

    YP.yardimKapat();
    YP.yardimSifirla();
  } finally {
    globalThis.document = onceDoc;
    globalThis.window = onceWin;
    globalThis.localStorage = onceLS;
    globalThis.fetch = onceFetch;
  }
}

console.log((bad ? "FAIL " + bad + "/" : "PASS ") + (n - bad) + "/" + n + " YD18 D1 Yardım ve destek paneli (web)");
process.exit(bad ? 1 : 0);
