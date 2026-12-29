// YD44 (1–5) — Kantar istasyon dara araç kilidi, tek-sefer belirsiz cevap koruması ve telefon görünümü (web).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const yag = join(root, "web/sira/yaghane");
const js = join(yag, "js");
const mod = (ad) => pathToFileURL(join(js, ad)).href;
const oku = (...yol) => readFileSync(join(...yol), "utf8");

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

const H = await import(mod("kantarIstasyonHesap.js"));
{
  const s = { id: 1, brut_kg: 4000, dokuldu_ms: 100, durum: "isleniyor" };
  const liste = [s, { ...s, id: 2, durum: "bitti" }, { ...s, dara_kg: 0 },
    { ...s, brut_kg: null }, { ...s, teslim: 120 }, { ...s, durum: "iptal" },
    { ...s, ara_kg: 3200, dara_kg: 3200 }, { ...s, dokuldu_ms: null }];
  esit(H.bosCagrilari(liste).map(x => x.id), [1, 2], "dara çağrıları satır bazında");
  const arac = { plaka: "00 TEST 01", bos_kg: 3200 };
  const bul = liste => H.kayitliBosKg(liste, arac.plaka, 4000);
  esit(bul([]), null, "kayıtsız");
  esit(bul([arac]), 3200, "tek araç");
  esit(bul([arac, arac]), null, "birden çok araç");
  esit(bul([{ ...arac, bos_kg: 4000 }]), null, "brüte eşit boş geçersiz");
}
const TS = await import(mod("tekSeferGonder.js"));
const SR = await import(mod("surum.js"));

// ===================================================================== 1) Saf yardımcılar: Dara & K2 taşıma
{
  const bas = { secimAnahtari: "kabul:1", dara: "1234", tartimKaynak: "KANTAR" };
  const ayni = H.k4AracSecimiUygula(bas, "kabul:1");
  esit(ayni.degisti, false, "K4 aynı araçta değişim olmaz");
  esit(ayni.k4.dara, "1234", "K4 aynı araçta yazılan dara korunur");
  esit(ayni.k4.tartimKaynak, "KANTAR", "K4 aynı araçta tartım kaynağı korunur");

  const farkli = H.k4AracSecimiUygula(bas, "kabul:2");
  esit(farkli.degisti, true, "K4 farklı araç seçilince değişti = true");
  esit(farkli.k4.dara, "", "K4 farklı araç seçilince yazılan dara silinir");
  esit(farkli.k4.tartimKaynak, "ELLE", "K4 farklı araç seçilince tartım kaynağı ELLE olur");

  const secimsiz = H.k4AracSecimiUygula({ secimAnahtari: null, dara: "980", tartimKaynak: "KANTAR" }, "kabul:1");
  esit([secimsiz.k4.dara, secimsiz.k4.tartimKaynak], ["980", "KANTAR"], "araç seçilmeden alınan kilo ilk seçimde korunur");

  const tersYon = H.k4AracSecimiUygula({ secimAnahtari: "kabul:2", dara: "2345", tartimKaynak: "ELLE" }, "kabul:1");
  esit(tersYon.degisti, true, "K4 ters yönde (B -> A) değişti = true");
  esit(tersYon.k4.dara, "", "K4 ters yönde de dara silinir");

  esit(H.k4OnayEtiketi({ id: 1, sira_no: 5 }, "00 TEST 01"), "Darayı onayla · 00 TEST 01", "K4 onay etiketi plaka ile");
  esit(H.k4OnayEtiketi({ id: 1, sira_no: 5 }, ""), "Darayı onayla · Sıra 5", "K4 onay etiketi plakasız sıra no ile");
  esit(H.k4OnayEtiketi({ id: 1, sira_no: null }, ""), "Darayı onayla · Plakasız araç", "K4 onay etiketi plakasız ve sırasız");

  const tasinan = { plaka: "00 TEST 01", akis: "dokme", brut: "3420", tartimKaynak: "KANTAR", brutOnay: 3420 };
  esit(H.k2TasinanEslesirMi({ plaka: "00 test-01", akis: "dokme" }, tasinan), true, "K2 Değiştir aynı plaka + akışta eşleşir");
  esit(H.k2TasinanEslesirMi({ plaka: "00 TEST 02", akis: "dokme" }, tasinan), false, "K2 Değiştir farklı plakada eşleşmez");
  esit(H.k2TasinanEslesirMi({ plaka: "00 TEST 01", akis: "parcali" }, tasinan), false, "K2 Değiştir farklı akışta eşleşmez");
  esit(H.k2TasinanEslesirMi({ plaka: "", akis: "dokme" }, { plaka: "", akis: "dokme" }), true, "K2 Değiştir iki tarafta plakasız aynı akışta eşleşir");
}

// ===================================================================== 2) tekSeferGonder birim testleri
{
  esit(TS.belirsizYanitMi(null), true, "null yanıt belirsizdir");
  esit(TS.belirsizYanitMi({ status: 0 }), true, "status 0 belirsizdir");
  esit(TS.belirsizYanitMi({ status: 500 }), true, "500 belirsizdir");
  esit(TS.belirsizYanitMi({ status: 503 }), true, "503 belirsizdir");
  esit(TS.belirsizYanitMi({ status: 200 }), false, "200 kesindir");
  esit(TS.belirsizYanitMi({ status: 201 }), false, "201 kesindir");
  esit(TS.belirsizYanitMi({ status: 400 }), false, "400 kesindir");
  esit(TS.belirsizYanitMi({ status: 409 }), false, "409 kesindir");

  let diskYazildi = false;
  globalThis.localStorage = {
    getItem: () => null,
    setItem: () => {
      diskYazildi = true;
    },
    removeItem: () => {},
  };
  globalThis.sessionStorage = {
    getItem: () => null,
    setItem: () => {
      diskYazildi = true;
    },
    removeItem: () => {},
  };

  const t = TS.tekSeferOlustur();
  let opSayac = 0;
  const gidenOp = [];
  const kilitGecmis = [];
  let cevapMod = "ag";

  const calistir = () =>
    t.gonder({
      kilitDegisti: (k) => kilitGecmis.push(k),
      hazirla: async () => {
        opSayac++;
        return {
          yol: "/api/test",
          yontem: "POST",
          govde: { op_id: "op-" + opSayac, kg: 100 },
        };
      },
      cagir: async (yol, yontem, govde) => {
        gidenOp.push(govde.op_id);
        if (cevapMod === "ag") {
          return null;
        }
        if (cevapMod === "503") {
          return { status: 503, body: {} };
        }
        if (cevapMod === "400") {
          return { status: 400, body: { mesaj: "Hatalı veri" } };
        }
        return { status: 201, body: { ok: true } };
      },
    });

  // Ağ hatası → belirsiz, aynı gövde ve op_id saklanır
  const r1 = await calistir();
  esit(r1.durum, "belirsiz", "ağ hatası belirsiz döner");
  esit(r1.mesaj, TS.BELIRSIZ_MESAJ, "belirsiz mesajı doğru");
  esit(t.belirsizMi(), true, "takip belirsiz durumda");
  esit(diskYazildi, false, "bekleyen gövde diske yazılmaz");
  esit(kilitGecmis.slice(-2), [true, false], "kilit kurulur ve çıkışta kaldırılır");

  // 503 → hâlâ belirsiz, aynı op_id gider
  cevapMod = "503";
  const r2 = await calistir();
  esit(r2.durum, "belirsiz", "503 belirsiz döner");
  esit(gidenOp, ["op-1", "op-1"], "yeniden denemede aynı op_id gider");
  esit(opSayac, 1, "belirsizken hazirla tekrar çağrılmaz");

  // 400 → kesin cevap, bekleyen silinir
  cevapMod = "400";
  const r3 = await calistir();
  esit(r3.durum, "kesin", "400 kesin döner");
  esit(t.belirsizMi(), false, "400 sonrası bekleyen gövde silinir");
  esit(gidenOp, ["op-1", "op-1", "op-1"], "400 veren deneme aynı op_id'yi kullandı");

  // 400 sonrası düzeltilen form → YENİ op_id
  cevapMod = "201";
  const r4 = await calistir();
  esit(r4.durum, "kesin", "400 sonrası yeni gönderim kesin döner");
  esit(gidenOp[3], "op-2", "4xx sonrası düzeltilen form yeni op_id kullanır");

  // Eşzamanlı çift dokunuş: ilk istek sürerken ikinci "mesgul" döner, tek istek gider
  let coz = null;
  let cagriSayisi = 0;
  const pA = t.gonder({
    hazirla: async () => ({ yol: "/api/test", yontem: "POST", govde: { op_id: "op-cift" } }),
    cagir: () => {
      cagriSayisi++;
      return new Promise((resolve) => {
        coz = resolve;
      });
    },
  });
  const pB = t.gonder({
    hazirla: async () => ({ yol: "/api/test", yontem: "POST", govde: { op_id: "op-cift-2" } }),
    cagir: async () => {
      cagriSayisi++;
      return { status: 201, body: {} };
    },
  });
  const sB = await pB;
  esit(sB.durum, "mesgul", "ilk istek sürerken ikinci çağrı mesgul döner");
  coz({ status: 201, body: {} });
  const sA = await pA;
  esit(sA.durum, "kesin", "ilk istek tamamlanır");
  esit(cagriSayisi, 1, "hızlı çift dokunuşta yalnız tek istek gider");
}

// ===================================================================== 3) Gerçek kantarIstasyon DOM testi
function sahteBelge() {
  const din = new WeakMap();
  const yap = (etiket, tur = 1) => {
    const d = {
      nodeType: tur,
      tagName: String(etiket).toUpperCase(),
      parentNode: null,
      childNodes: [],
      _text: "",
      id: "",
      value: "",
      checked: false,
      disabled: false,
      type: "",
      dataset: {},
      attrs: {},
      get textContent() {
        return this.childNodes.length ? this.childNodes.map((c) => c.textContent).join("") : this._text;
      },
      set textContent(v) {
        for (const c of this.childNodes) {
          c.parentNode = null;
        }
        this.childNodes = [];
        this._text = String(v ?? "");
      },
      get className() {
        return [...this.classList._s].join(" ");
      },
      set className(v) {
        this.classList._s = new Set(String(v || "").split(/\s+/).filter(Boolean));
      },
      setAttribute(a, v) {
        this.attrs[a] = String(v);
      },
      getAttribute(a) {
        return a in this.attrs ? this.attrs[a] : null;
      },
      removeAttribute(a) {
        delete this.attrs[a];
      },
      append(...xs) {
        for (const x of xs) {
          if (x === null || x === undefined) {
            continue;
          }
          const o = typeof x === "string" ? belge.createTextNode(x) : x;
          if (o.parentNode) {
            o.parentNode.childNodes.splice(o.parentNode.childNodes.indexOf(o), 1);
          }
          o.parentNode = this;
          this.childNodes.push(o);
        }
      },
      remove() {
        if (this.parentNode) {
          const idx = this.parentNode.childNodes.indexOf(this);
          if (idx >= 0) {
            this.parentNode.childNodes.splice(idx, 1);
          }
          this.parentNode = null;
        }
      },
      closest(sec) {
        for (let c = this; c; c = c.parentNode) {
          if (c.nodeType === 1 && eslesir(c, sec)) {
            return c;
          }
        }
        return null;
      },
      contains(h) {
        for (let c = h; c; c = c.parentNode) {
          if (c === this) {
            return true;
          }
        }
        return false;
      },
      addEventListener(ad, fn) {
        const l = din.get(this) || {};
        (l[ad] = l[ad] || []).push(fn);
        din.set(this, l);
      },
      async _ates(ad, olay = {}) {
        const l = (din.get(this) || {})[ad] || [];
        for (const fn of l) {
          await fn({ preventDefault() {}, target: this, ...olay });
        }
      },
      click() {
        if (this.disabled) {
          return Promise.resolve();
        }
        return this._ates("click");
      },
      focus() {},
      scrollIntoView() {},
      querySelectorAll(sec) {
        const parcalar = sec.split(",").map((s) => s.trim()).filter(Boolean);
        const out = [];
        const gez = (x) => {
          for (const c of x.childNodes) {
            if (c.nodeType === 1) {
              if (parcalar.some((p) => eslesir(c, p))) {
                out.push(c);
              }
              gez(c);
            }
          }
        };
        gez(this);
        return out;
      },
      querySelector(sec) {
        return this.querySelectorAll(sec)[0] || null;
      },
    };
    d.classList = {
      _s: new Set(),
      add(...a) {
        a.forEach((x) => this._s.add(x));
      },
      remove(...a) {
        a.forEach((x) => this._s.delete(x));
      },
      toggle(a, z) {
        const v = z === undefined ? !this._s.has(a) : Boolean(z);
        if (v) {
          this._s.add(a);
        } else {
          this._s.delete(a);
        }
        return v;
      },
      contains(a) {
        return this._s.has(a);
      },
    };
    return d;
  };
  const eslesir = (d, sec) => {
    let k = sec;
    for (const m of k.matchAll(/\[([a-z0-9-]+)(?:=["']([^"']*)["'])?\]/g)) {
      const ad = m[1];
      const deg = ad.startsWith("data-")
        ? d.dataset[ad.slice(5).replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase())]
        : d.getAttribute(ad);
      if (deg === undefined || deg === null || (m[2] !== undefined && String(deg) !== m[2])) {
        return false;
      }
    }
    k = k.replace(/\[[^\]]*\]/g, "");
    const id = k.match(/#([\w-]+)/);
    if (id && d.id !== id[1]) {
      return false;
    }
    for (const c of k.matchAll(/\.([\w-]+)/g)) {
      if (!d.classList.contains(c[1])) {
        return false;
      }
    }
    const tag = k.replace(/[#.][\w-]+/g, "");
    return !tag || d.tagName === tag.toUpperCase();
  };
  const belge = yap("#document", 9);
  belge.createElement = (t) => yap(t);
  belge.createTextNode = (t) => {
    const x = yap("#text", 3);
    x._text = String(t ?? "");
    return x;
  };
  belge.documentElement = yap("html");
  belge.body = yap("body");
  belge.append(belge.body);
  belge.getElementById = (id) => belge.querySelector("#" + id);
  belge.activeElement = null;
  return belge;
}

const belge = sahteBelge();
globalThis.document = belge;
globalThis.window = {
  innerWidth: 360,
  innerHeight: 640,
  location: { hash: "", origin: "https://sira.zeytindefteri.tr", pathname: "/yaghane/ofis.html", search: "" },
  scrollTo() {},
  scrollBy() {},
  setTimeout: () => 0,
};
globalThis.location = globalThis.window.location;

function yanitYap(status, body = {}) {
  const metin = JSON.stringify(body);
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: new Headers({ "content-type": "application/json" }),
    json: async () => JSON.parse(metin),
    text: async () => metin,
  };
}

const istekler = [];
let fetchYonlendir = async () => yanitYap(200, {});
globalThis.fetch = async (url, init) => {
  const yol = String(url);
  const yontem = (init && init.method) || "GET";
  const govde = init && init.body ? JSON.parse(init.body) : null;
  if (yol.startsWith("/api/yaghane/") && !yol.endsWith("/hata")) {
    istekler.push({ yol, yontem, govde });
  }
  return fetchYonlendir(yol, yontem, govde);
};

const { kantarIstasyonKur } = await import(mod("kantarIstasyon.js"));
const { kantarVerisi, kantarBagla } = await import(mod("kantarPanel.js"));
const { kabulBagla, kabulVerisi } = await import(mod("kabulPanel.js"));

const anahtar = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
const durum = { anahtar, plakaAnahtar: anahtar, yerAnahtar: anahtar, aracAnahtar: anahtar, listeHam: null };
const yerel = { getItem: () => null, setItem() {}, removeItem() {} };
kantarBagla({ durum, d: yerel, mesajGoster() {}, yukle: async () => {} });
kabulBagla({ durum, mesajGoster() {}, yukle: async () => {} });

const SIMDI = Date.parse("2026-12-25T16:00:00+03:00");
const DUN = Date.parse("2026-12-24T19:40:00+03:00");
const BUGUN_SAAT = Date.parse("2026-12-25T14:20:00+03:00");

const veri = {
  simdi: SIMDI,
  gun: "2026-12-25",
  yaghane: { id: 1, ad: "Örnek Yağhane", kisa_ad: "ornek" },
  cihaz: { id: 10, rol: "kantar", ortak: 0 },
  ayar: { kantar_acik: 1, kabul: { goc: true, acik: true, box_dara_kg: 32 }, arac: { goc: true }, iz: { goc: true } },
  sira: [
    { id: 1, sira_no: 5, kod: "1111", durum: "sirada", brut_kg: 3000, dara_kg: null, kg: 3000, gelis: BUGUN_SAAT, olusturma: BUGUN_SAAT, olusturan_cihaz_id: 10 },
  ],
  kabuller: [
    { id: 10, gun: "2026-12-25", tur: "dokme", durum: "isim_bekliyor", brut_kg: 4500, dara_kg: null, net_kg: null, olusturma: DUN, parca_sayisi: 0 },
    { id: 11, gun: "2026-12-25", tur: "dokme", durum: "isim_bekliyor", brut_kg: 5200, dara_kg: null, net_kg: null, olusturma: BUGUN_SAAT, parca_sayisi: 0 },
  ],
};

await kantarVerisi(veri, "tamam");
await kabulVerisi(veri, "tamam");

const ki = kantarIstasyonKur({
  durum,
  yukle: async () => {},
  mesajGoster() {},
  adOf: async () => "Örnek Müşteri",
  defter: () => ({ kaydet() {}, al: () => "" }),
});
await ki.verisi(veri, "tamam");

const kok = belge.getElementById("kantar-istasyon");
const $ = (s) => kok.querySelector(s);

// K1 kontrolleri (İş 4 & 5)
{
  check($("[data-ki-baglanti]").textContent === "Elle giriş · kantar bağlı değil", "K1 bağlantı durumu metni doğru");
  check($("[data-ki-dara-alt]").textContent === "3 araç dara bekliyor", "K1 dara düğmesi altında 3 araç dara bekliyor");
  check($("[data-ki-acik-baslik]").textContent === "Açık araçlar (3)", "K1 liste başlığı Açık araçlar (3)");
  check(kok.textContent.includes("dün 19:40"), "K1 kartında gelisYazisi (dün 19:40)");
  check(kok.querySelectorAll(".ki-kg").length > 0, "K1 kilo metinleri .ki-kg span ile sarılı");
}

{
  const cagri = { ...veri.sira[0], durum: "isleniyor", dokuldu_ms: SIMDI - 240000 };
  await ki.verisi({ ...veri, sira: [cagri] }, "tamam");
  check($(".bos-cagri")?.textContent.includes("Sıra 5 boş tartıma geliyor"), "plaka yoksa sıra numarası");
  check($(".bos-cagri")?.textContent.includes("4 dk önce"), "çağrının yaşı");
  await ki.verisi(veri, "tamam");
  check(!$(".bos-cagri"), "işaret kalkınca çağrı düşer");
}

// K4 araç değişimi + liste katlanması + SMS sabit alan dışı + belirsiz yanıt (İş 1, 2, 3)
{
  await $('[data-ki-eylem="dara"]').click();
  esit(ki.ekranAl(), "K4", "K4 açıldı");
  check(kok.textContent.includes("dün 19:40"), "K4 listesinde gelisYazisi (dün 19:40)");

  const araclar = kok.querySelectorAll("[data-ki-dara-arac]");
  esit(araclar.length, 3, "K4'te 3 araç var");
  await araclar[0].click();
  check($("[data-ki-k4-liste-sar]").classList.contains("katli"), "K4 araç seçilince liste katlanır");
  check(Boolean($('[data-ki-eylem="k4-arac-degistir"]')), "K4 Aracı değiştir düğmesi görünür");
  const ilkEtiket = $('[data-ki-eylem="k4-onayla"]').textContent;
  check(ilkEtiket.includes("Sıra 5") || ilkEtiket.includes("Plakasız araç"), "K4 onay düğmesinde seçili araç yazar: " + ilkEtiket);

  // A'ya 1234 yaz
  const daraInput = $("#ki-k4-dara");
  daraInput.value = "1234";
  await daraInput._ates("input");
  await ki.verisi({ ...veri, simdi: SIMDI + 60000 }, "tamam");
  check($("#ki-k4-dara") === daraInput && daraInput.value === "1234", "gün yenilemesi K4 girişini bozmaz");
  esit($('[data-ki-eylem="k4-onayla"]').disabled, false, "A'ya geçerli dara yazılınca onay açılır");

  // Listeyi açıp aynı araca (A) tekrar bas → dara korunur
  await $('[data-ki-eylem="k4-arac-degistir"]').click();
  check(!$("[data-ki-k4-liste-sar]").classList.contains("katli"), "Aracı değiştir listeyi açar");
  await kok.querySelectorAll("[data-ki-dara-arac]")[0].click();
  esit($("#ki-k4-dara").value, "1234", "aynı araca yeniden basınca dara korunur");

  // B'yi seç → kutu boş, onay kapalı
  await $('[data-ki-eylem="k4-arac-degistir"]').click();
  await kok.querySelectorAll("[data-ki-dara-arac]")[1].click();
  esit($("#ki-k4-dara").value, "", "farklı araç seçilince dara silinir");
  esit($('[data-ki-eylem="k4-onayla"]').disabled, true, "farklı araç seçilince onay kapanır");

  // Ters yönde (B'ye 1500 yaz, A'yı seç) → silinir
  $("#ki-k4-dara").value = "1500";
  await $("#ki-k4-dara")._ates("input");
  await $('[data-ki-eylem="k4-arac-degistir"]').click();
  await kok.querySelectorAll("[data-ki-dara-arac]")[0].click();
  esit($("#ki-k4-dara").value, "", "ters yönde (B -> A) dara silinir");

  // SMS açıklaması sabit .ki-k4-alt içinde değil (kayan bölümde)
  const k4Alt = $("[data-ki-k4-alt]");
  check(Boolean(k4Alt) && !k4Alt.querySelector("[data-ki-k4-sms]"), "K4 SMS açıklaması sabit alandan çıktı");
  check(Boolean($("[data-ki-k4-sms]")), "K4 SMS açıklaması kayan bölümde duruyor");

  // K4 belirsiz yanıt → aynı op_id ile yeniden dene, araç değiştirme kilitli
  $("#ki-k4-dara").value = "1100";
  await $("#ki-k4-dara")._ates("input");
  istekler.length = 0;
  fetchYonlendir = async () => yanitYap(503, {});
  await $('[data-ki-eylem="k4-onayla"]').click();
  check(Boolean($("[data-ts-belirsiz]")), "K4 503'te belirsiz kutusu açılır");
  check($('[data-ki-eylem="k4-arac-degistir"]').disabled === true, "K4 belirsizken araç değiştirilemez");
  check($("#ki-k4-dara").disabled === true, "K4 belirsizken dara kutusu kilitli");

  fetchYonlendir = async () => yanitYap(200, { kg: 1900, net_kg: 1900 });
  await $('[data-ts-eylem="yeniden-dene"]').click();
  esit(istekler.length, 2, "K4 yeniden denemede 2. istek gitti");
  esit(istekler[0].govde.op_id, istekler[1].govde.op_id, "K4 yeniden denemede aynı op_id gider");
  esit(ki.ekranAl(), "K5", "K4 yeniden deneme başarılı olunca K5'e geçer");
  await $('[data-ki-eylem="k5-ana"]').click();
}

// K2 belirsiz + 400 yeni op_id + 20.000 kg üstü soru sınıfı (İş 2 & 3)
{
  await $('[data-ki-eylem="arac-geldi"]').click();
  $("#ki-plaka").value = "45 YD 44";
  await $("#ki-plaka")._ates("input");
  await $('[data-ki-akis="dokme"]').click();
  await $('[data-ki-eylem="plaka-devam"]').click();
  esit(ki.ekranAl(), "K2", "K2 açıldı");

  // 20.000 kg üstü soru açıkken ki-k2-soru-acik sınıfı
  $("#ki-k2-brut").value = "34200";
  await $("#ki-k2-brut")._ates("input");
  await $('[data-ki-eylem="k2-sonra"]').click();
  check(Boolean($("[data-ki-brut-onay]")), "K2 34.200 kg sorusu açılır");
  check($(".ki-govde").classList.contains("ki-k2-soru-acik"), "K2 soru açıkken ki-k2-soru-acik sınıfı konur");
  await $('[data-ki-eylem="brut-onay-hayir"]').click();
  check(!$(".ki-govde").classList.contains("ki-k2-soru-acik"), "Hayır sonrası ki-k2-soru-acik kalkar");

  // 400 sonrası yeni op_id
  $("#ki-k2-brut").value = "3500";
  await $("#ki-k2-brut")._ates("input");
  istekler.length = 0;
  fetchYonlendir = async () => yanitYap(400, { mesaj: "Geçersiz" });
  await $('[data-ki-eylem="k2-sonra"]').click();
  check(!$("[data-ts-belirsiz]"), "K2 400 kesin yanıtta belirsiz kutusu çıkmaz");

  fetchYonlendir = async () => yanitYap(201, { kabul: { id: 88, tur: "dokme", brut_kg: 3500 } });
  await $('[data-ki-eylem="k2-sonra"]').click();
  esit(istekler.length, 2, "400 sonrası tekrar gönderim gitti");
  check(istekler[0].govde.op_id !== istekler[1].govde.op_id, "400 sonrası yeni op_id kullanılır");
  await $('[data-ki-eylem="k5-ana"]').click();
}

// K3: /parca 201 + /kapat 503 → form temizlenir, kayıt listede, yalnız /kapat yeniden denenir (İş 2)
{
  await $('[data-ki-eylem="arac-geldi"]').click();
  $("#ki-plaka").value = "45 PR 44";
  await $("#ki-plaka")._ates("input");
  await $('[data-ki-akis="parcali"]').click();
  await $('[data-ki-eylem="plaka-devam"]').click();
  $("#ki-k2-brut").value = "4000";
  await $("#ki-k2-brut")._ates("input");
  fetchYonlendir = async (yol) => {
    if (yol === "/api/yaghane/kabul") {
      return yanitYap(201, { kabul: { id: 99, tur: "parcali", brut_kg: 4000, son_tartim_kg: 4000 } });
    }
    if (yol.endsWith("/parca")) {
      return yanitYap(201, { id: 501, sira_no: 9, kod: "5010", kap: "box", kasa: 2, kg: 536, son_tartim_kg: 3400 });
    }
    if (yol.endsWith("/kapat")) {
      return yanitYap(503, {});
    }
    return yanitYap(200, {});
  };
  await $('[data-ki-eylem="k2-parcali-kaydet"]').click();
  esit(ki.ekranAl(), "K3", "Parçalı K3 açıldı");

  $("#ki-k3-ad").value = "Örnek Mal Sahibi";
  await $("#ki-k3-ad")._ates("input");
  await $('[data-ki-eylem="k3-adet-arti"]').click();
  $("#ki-k3-kg").value = "3400";
  await $("#ki-k3-kg")._ates("input");

  istekler.length = 0;
  await $('[data-ki-eylem="k3-bitir"]').click();
  esit(istekler.map((x) => x.yol), ["/api/yaghane/kabul/99/parca", "/api/yaghane/kabul/99/kapat"], "/parca 201 ardından /kapat 503 çağrıldı");
  esit($("#ki-k3-ad").value, "", "/parca 201 + /kapat 503 sonrası form temizlendi");
  check(Boolean($("[data-ki-kaydedilenler]")) && $("[data-ki-kaydedilenler]").textContent.includes("Örnek Mal Sahibi"), "kaydedilen mal sahibi listede görünüyor");
  check(Boolean($("[data-ts-belirsiz]")), "/kapat 503 için belirsiz kutusu açık");

  const ilkKapatOp = istekler[1].govde.op_id;
  fetchYonlendir = async (yol) => {
    if (yol.endsWith("/kapat")) {
      return yanitYap(200, { ok: true });
    }
    return yanitYap(500, {});
  };
  await $('[data-ts-eylem="yeniden-dene"]').click();
  esit(istekler.map((x) => x.yol), ["/api/yaghane/kabul/99/parca", "/api/yaghane/kabul/99/kapat", "/api/yaghane/kabul/99/kapat"], "yeniden dene yalnız /kapat çağırır, /parca tekrarlanmaz");
  esit(istekler[2].govde.op_id, ilkKapatOp, "/kapat aynı op_id ile gider");
  esit(ki.ekranAl(), "K5", "/kapat 200 olunca K5 açılır");
}

// Belirsiz kaydın satırı listeden düşerse ekran çıkışsız kilitli kalmaz (genel kutu)
{
  await $('[data-ki-eylem="k5-ana"]').click();
  fetchYonlendir = async () => yanitYap(503, {});
  const duzelt = kok.querySelectorAll("button").find((b) => b.textContent === "Kiloyu düzelt");
  await duzelt.click();
  $("#ki-k1-kilo").value = "4600";
  await $("#ki-k1-kilo")._ates("input");
  await kok.querySelectorAll("form")[0]._ates("submit");
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));
  check(Boolean($("[data-ts-belirsiz]")), "K1 kilo düzeltme 503'te belirsiz kutusu açılır");
  await ki.verisi({ ...veri, kabuller: [], sira: [] }, "tamam");
  check(Boolean($("[data-ts-belirsiz]")), "satır listeden düşünce de belirsiz kutusu görünür");
  istekler.length = 0;
  fetchYonlendir = async () => yanitYap(200, { ok: true });
  await $('[data-ts-eylem="yeniden-dene"]').click();
  esit(istekler.length, 1, "genel kutudan yeniden deneme gider");
  check(!$("[data-ts-belirsiz]") && $('[data-ki-eylem="arac-geldi"]').disabled === false, "kesin yanıttan sonra ekran açılır");
}

// ===================================================================== 4) CSS, K_DUZELT ve sürüm zs-109 denetimleri
{
  const kantarJs = oku(js, "kantarIstasyon.js");
  check(kantarJs.includes('el("button", "ki-alt-btn yesil", "Kaydet")'), "K_DUZELT Kaydet düğmesi yesil sınıflı");
  const cihazCss = oku(yag, "cihaz.css");
  check(/\.nobet-bitir-btn\s*\{[^}]*min-height:\s*48px/.test(cihazCss), "nöbet Bitir düğmesi en az 48 px");
  const kiCss = oku(yag, "kantar-istasyon.css");
  check(kiCss.includes("flex: 1 1 auto;") && kiCss.includes("min-height: 0;"), "nöbet çubuğu ana ekranı taşırmaz (flex düzeni)");
  check(kiCss.includes(".ki-kg,"), "kilo ile kg satır kırılması engeli (.ki-kg)");
  esit(SR.SURUM, "zs-109", "surum.js = zs-109");
  const sw = oku(yag, "sw.js");
  check(sw.includes('const SURUM = "zs-109";') && sw.includes('"/yaghane/js/tekSeferGonder.js"'), "sw.js zs-109 ve tekSeferGonder.js listede");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD44 kantar istasyonu (web)");
if (bad) {
  process.exitCode = 1;
}
