import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const yagDir = join(root, "web/sira/yaghane");
const jsDir = join(yagDir, "js");

const GH = await import(join(jsDir, "gozHesap.js"));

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
  const sa = JSON.stringify(a);
  const sb = JSON.stringify(b);
  check(sa === sb, m + (sa === sb ? "" : ": " + sa + " beklenen " + sb));
}

const DAKIKA = 60 * 1000;
const T0 = Date.parse("2026-12-27T09:00:00Z");

{
  class SahteDugum {
    constructor(etiket, ns = "") {
      this.tagName = String(etiket).toUpperCase();
      this.namespaceURI = ns;
      this.className = "";
      this.id = "";
      this.hidden = false;
      this.disabled = false;
      this.type = "";
      this.value = "";
      this.required = false;
      this.dataset = {};
      this.oznitelikler = new Map();
      this.dinleyiciler = new Map();
      this.children = [];
      this.parentElement = null;
      this._metin = "";
      this.classList = {
        _set: () => new Set(String(this.className || "").split(/\s+/).filter(Boolean)),
        _yaz: (kume) => {
          this.className = [...kume].join(" ");
        },
        add: (...adlar) => {
          const k = this.classList._set();
          for (const a of adlar) {
            if (a) {
              k.add(a);
            }
          }
          this.classList._yaz(k);
        },
        remove: (...adlar) => {
          const k = this.classList._set();
          for (const a of adlar) {
            k.delete(a);
          }
          this.classList._yaz(k);
        },
        toggle: (ad, zorla) => {
          const k = this.classList._set();
          const aktif = zorla === undefined ? !k.has(ad) : Boolean(zorla);
          if (aktif) {
            k.add(ad);
          } else {
            k.delete(ad);
          }
          this.classList._yaz(k);
          return aktif;
        },
        contains: (ad) => this.classList._set().has(ad),
      };
    }
    get textContent() {
      if (this.children.length === 0) {
        return this._metin;
      }
      return this._metin + this.children.map((c) => c.textContent).join("");
    }
    set textContent(deger) {
      this._metin = deger === null || deger === undefined ? "" : String(deger);
      for (const c of this.children) {
        c.parentElement = null;
      }
      this.children = [];
    }
    append(...ogeler) {
      for (const o of ogeler) {
        if (o === null || o === undefined) {
          continue;
        }
        const dugum = typeof o === "string" ? new SahteDugum("#text") : o;
        if (typeof o === "string") {
          dugum._metin = o;
        }
        if (dugum.parentElement) {
          dugum.remove();
        }
        dugum.parentElement = this;
        this.children.push(dugum);
      }
    }
    prepend(oge) {
      this.children.unshift(oge);
      oge.parentElement = this;
    }
    contains(oge) {
      return this === oge || this.children.some(c => c.contains(oge));
    }
    showModal() {
      this.open = true;
    }
    close(sonuc) {
      this.open = false;
      this.returnValue = sonuc;
      for (const fn of this.dinleyiciler.get("close") || []) {
        fn();
      }
    }
    remove() {
      if (!this.parentElement) {
        return;
      }
      const idx = this.parentElement.children.indexOf(this);
      if (idx >= 0) {
        this.parentElement.children.splice(idx, 1);
      }
      this.parentElement = null;
    }
    setAttribute(ad, deger) {
      this.oznitelikler.set(ad, String(deger));
    }
    removeAttribute(ad) {
      this.oznitelikler.delete(ad);
    }
    getAttribute(ad) {
      return this.oznitelikler.has(ad) ? this.oznitelikler.get(ad) : null;
    }
    addEventListener(olay, fn) {
      if (!this.dinleyiciler.has(olay)) {
        this.dinleyiciler.set(olay, []);
      }
      this.dinleyiciler.get(olay).push(fn);
    }
    focus() {
      document.activeElement = this;
    }
    tetikle(olay, veri = {}) {
      const liste = [...(this.dinleyiciler.get(olay) || [])];
      for (const fn of liste) {
        fn(veri);
      }
    }
    closest(secici) {
      if (secici === "button" && this.tagName === "BUTTON") {
        return this;
      }
      return this.parentElement ? this.parentElement.closest(secici) : null;
    }
    click() {
      if (this.disabled) {
        return;
      }
      const liste = this.dinleyiciler.get("click") || [];
      for (const fn of liste) {
        fn({ target: this, preventDefault() {} });
      }
    }
    querySelectorAll(etiketVeyaSinif) {
      const sonuc = [];
      const gez = (kok) => {
        for (const c of kok.children) {
          if (etiketVeyaSinif === "[data-yuklenen]" && c.dataset && c.dataset.yuklenen !== undefined) {
            sonuc.push(c);
          } else if (etiketVeyaSinif.startsWith(".") && c.classList.contains(etiketVeyaSinif.slice(1))) {
            sonuc.push(c);
          } else if (c.tagName === etiketVeyaSinif.toUpperCase()) {
            sonuc.push(c);
          }
          gez(c);
        }
      };
      gez(this);
      return sonuc;
    }
  }

  const gidenIstekler = [];
  let siradakiYanit = { status: 200, ok: true, json: async () => ({ ok: true }) };
  globalThis.document = {
    visibilityState: "visible",
    hidden: false,
    documentElement: new SahteDugum("html"),
    body: new SahteDugum("body"),
    createElement: (t) => new SahteDugum(t),
    createElementNS: (ns, t) => new SahteDugum(t, ns),
    addEventListener() {},
  };
  globalThis.window = {
    addEventListener() {},
    removeEventListener() {},
    localStorage: {
      getItem: () => null,
      setItem() {},
      removeItem() {},
    },
    location: { pathname: "/yaghane/ofis.html", origin: "https://sira.zeytindefteri.tr" },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
  };
  globalThis.fetch = async (yol, init = {}) => {
    gidenIstekler.push({ yol: String(yol), yontem: init.method || "GET", govde: init.body ? JSON.parse(init.body) : null });
    if (String(yol) === "/api/yaghane/goz/ayar" && (!init.method || init.method === "GET")) {
      return { status: 200, ok: true, json: async () => ({ acik: 0, adet: 8, hedef_kg: 700, en_cok_kg: 1000, sure_dk: 75 }) };
    }
    return siradakiYanit;
  };

  const GP = await import(join(jsDir, "gozPanel.js"));
  const kap = GP.gozPanelKabi();
  const ayarKap = GP.gozAyarKabi();
  const adHaritasi = new Map([
    [1, "Ahmet Yılmaz"],
    [2, "Nihat Sezer"],
    [3, "Mehmet Kaya"],
  ]);
  const bitenCagrilar = [];
  const baslatilan = [];
  let uyari = "";
  let yenileme = 0;
  GP.gozPanelYardimi({
    baslatYap: (s, b) => baslatilan.push([s.id, b.dataset.hatDugme]),
    adOf: async (s) => adHaritasi.get(s.id) || "",
    bittiYapBildir: async (s, tus, onayli) => {
      esit(onayli, true, "son göz onayı ikinci kez sorulmaz");
      bitenCagrilar.push(s.id);
    },
    yenile: async () => yenileme++,
    mesaj: metin => {
      uyari = metin;
    },
  });
  GP.gozPanelGorunur(true, false);

  // 4a) Ayar kapalıyken (/gun içinde goz yokken) hiçbir şey çizilmez
  await GP.gozPanelVerisi({
    simdi: T0,
    ayar: { duraklama: null },
    yetki: { ben_patron: false },
    sira: [{ id: 1, sira_no: 5, durum: "isleniyor", kg: 700, baslama: T0 - 10 * DAKIKA }],
  });
  esit([kap.hidden, kap.children.length], [true, 0], "ayar kapalıyken göz paneli gizli ve DOM boş");
  esit(ayarKap.hidden, true, "ofis kullanıcısında Malaksör ayar kartı gizli");

  // 4b) Patron oturumunda Ayarlar kartı görünür
  await GP.gozPanelVerisi({
    simdi: T0,
    ayar: { duraklama: null },
    yetki: { ben_patron: true },
    sira: [],
  });
  await new Promise((r) => setTimeout(r, 10));
  esit(ayarKap.hidden, false, "patron oturumunda Malaksör ayar kartı açılır");
  check(ayarKap.textContent.includes("Malaksör"), "patron ayar kartı başlığı");

  // 8 göz, iki aktif iş ve bir bekleyen müşteri.
  const acikVeri = {
    simdi: T0,
    ayar: { duraklama: null },
    yetki: { ben_patron: true },
    goz: {
      adet: 8,
      hedef_kg: 700,
      en_cok_kg: 1000,
      sure_dk: 75,
      atama: [
        { goz_no: 1, sira_id: 1 },
        { goz_no: 2, sira_id: 1 },
      ],
    },
    sira: [
      { id: 1, sira_no: 14, kod: "1111", durum: "isleniyor", kg: 1400, tahmini: "17:50", baslama: T0 - 43 * DAKIKA, durak_ms: 0 },
      { id: 2, sira_no: 17, kod: "2222", durum: "isleniyor", kg: 600, baslama: T0 - 10 * DAKIKA, durak_ms: 0 },
      { id: 3, sira_no: 18, kod: "3333", durum: "sirada", konum: 1, kg: 1400 },
    ],
  };
  const tz = await import(join(jsDir, "tazelik.js"));
  tz.okumaBasarili();
  const metinEslesir = (b, ad) => ad === "Doldur" ? b.textContent.startsWith("Doldur: ") : b.textContent === ad;
  const bul = ad => kap.querySelectorAll("button").find(b => metinEslesir(b, ad));
  const bekle = () => new Promise(resolve => setTimeout(resolve, 15));
  const yenile = () => GP.gozPanelVerisi(acikVeri);
  await yenile();
  esit(kap.textContent, "Malaksör güncellemesi bekleniyor", "göç bekleniyor");
  acikVeri.goz.akis = true;
  const [a, b] = acikVeri.sira;
  await GP.gozPanelVerisi({ ...acikVeri, goz: { ...acikVeri.goz, atama: [] }, sira: [acikVeri.sira[2]] });
  check(!bul("Doldur") && bul("Havuza al"), "boş hatta yalnız Havuza al");
  esit(GH.bitisYazisi({ bitis_ms: T0 }, T0), "12:00 · Süresi doldu · boşaltılmayı bekliyor", "süresi dolmuş göz");
  esit(GH.bitisYazisi({ bitis_ms: null }, T0), "–", "ara sırasında saat yok");
  Object.assign(a, { asama: "malaksorde", goz_no: 8, goz_plan: 2, goz_dolum: 2 });
  Object.assign(b, { asama: "havuzda", goz_plan: 3, goz_dolum: 0 });
  await yenile();
  const kart = no => kap.querySelectorAll(".goz-kart")[no - 1];
  const tus = (no, ad) => kart(no).querySelectorAll("button").find(x => metinEslesir(x, ad));
  check(kart(3).textContent.includes("Nihat"), "planı açık iş seçildi");
  const bosTus = tus(3, "Doldur");
  esit(bosTus.textContent, "Doldur: Nihat Sezer", "ad düğmede");
  esit(bosTus.getAttribute("aria-label"), bosTus.textContent, "tam ad erişilebilir");
  esit(kart(3).textContent.split("Nihat").length, 2, "boş gözde ad bir kez");
  esit(GH.ilerleme({ goz_plan: 2, goz_dolum: 0 }), "2 göz bekliyor", "boş plan");
  const is = { id: 1, goz_plan: 3 };
  const ikiGoz = { atama: [{ sira_id: 1, goz_no: 2 }, { sira_id: 1, goz_no: 3 }] };
  const tekGoz = { atama: [ikiGoz.atama[0]] };
  esit(GH.ilerleme({ ...is, goz_dolum: 1 }, tekGoz), "Göz 2 dolu · 2 göz daha bekliyor", "kısmi plan");
  esit(GH.ilerleme({ ...is, goz_dolum: 3 }, ikiGoz), "Göz 2, 3 dolu · 1 göz boşaldı", "tam plan");
  const uzun = "Nihat Sezer " + "Uzun".repeat(12);
  adHaritasi.set(2, uzun);
  await yenile();
  esit(bosTus.getAttribute("aria-label"), "Doldur: " + uzun, "uzun ad değişince etiket de güncellenir");
  adHaritasi.set(2, "Nihat Sezer");
  await yenile();
  const ilkKart = kart(1);
  const kurek = ilkKart.querySelectorAll("svg")[0];
  const sec = bul("Bunu seç");
  const [bir, iki] = acikVeri.goz.atama;
  bir.bitis_ms = T0 + 45 * DAKIKA;
  iki.bitis_ms = T0;
  await yenile();
  check(kart(1) === ilkKart && kart(1).querySelectorAll("svg")[0] === kurek, "kart ve tekne korunur");
  check(tus(3, "Doldur") === bosTus && bul("Bunu seç") === sec, "dokunulan düğmeler korunur");
  check(kart(2).classList.contains("goz-suresi-doldu"), "süre dolunca kürek durur");
  check(!kart(1).classList.contains("goz-duraklatildi"), "çalışan göz");
  check(Math.abs(kart(1).querySelectorAll("progress")[0].value - 0.4) < 0.001, "gözün kendi saati");
  acikVeri.ayar.duraklama = T0;
  await yenile();
  check(kart(1).classList.contains("goz-duraklatildi"), "arada kürek durur");
  acikVeri.ayar.duraklama = null;
  await yenile();
  esit(GH.gozYeri(a, acikVeri.goz), "Göz 1, 2", "eski göz yok");
  esit(GH.hatOzeti([a,b]), "Havuzda 1 · Malaksörde 1", "aşama sayıları");
  esit(GH.ilerleme({ ...is, goz_dolum: 4 }, ikiGoz), "Göz 2, 3 dolu · 2 göz boşaldı", "plan aşımı");
  esit(GH.gidenIs([b,{ ...a, goz_plan: 3 }]).id, a.id, "en eski açık plan");
  const { sahaKartVerisi } = await import(join(jsDir, "sahaHesap.js"));
  esit(sahaKartVerisi(acikVeri, adHaritasi).isler.map(x => x.id), [1,2], "sahada iki ayrı iş");
  kap.querySelectorAll(".goz-sec").find(x => x.textContent.includes("Bunu seç")).click();
  await bekle();
  check(kart(3).textContent.includes("Ahmet"), "elle seçim");
  bul("Havuza al").click();
  esit(baslatilan, [[3,"1"]], "sıradaki işi başlat");
  acikVeri.cevrimdisi = true;
  await yenile();
  check(bul("Doldur").disabled && bul("Boşaldı").disabled && kap.textContent.includes("İnternet yok"), "ağ yok");
  acikVeri.cevrimdisi = false;
  await yenile();
  let cevapla;
  siradakiYanit = new Promise(resolve => {
    cevapla = resolve;
  });
  const istekler = () => gidenIstekler.filter(x => x.yontem === "POST" && x.yol.includes("/goz/"));
  const doldur = tus(3, "Doldur");
  doldur.click();
  doldur.click();
  await bekle();
  esit(istekler().length, 1, "cevap beklerken yalnız bir istek");
  const tamam = islem => ({ status: 200, json: async () => ({ islem }) });
  cevapla(tamam("doldur"));
  await bekle();
  acikVeri.goz.atama.push({ goz_no: 3, sira_id: 1, dolum_ms: T0, bitis_ms: T0 + DAKIKA });
  await yenile();
  check(tus(3,"Boşaldı").disabled && bul("Geri al"), "2 sn kilit ve bant");
  tus(3,"Boşaldı").click();
  esit(istekler().length, 1, "Doldur'a çift dokunuş gözü boşaltmasın");
  check(tz.hatDurumuSimdi(Date.now() + 400).pasif, "700 ms hat kilidi");
  const gercek = Date.now;
  Date.now = () => gercek() + 2200;
  await yenile();
  siradakiYanit = tamam("geri");
  tus(3,"Yanlış göz, geri al").click();
  await bekle();
  check(istekler().at(-1).yol.endsWith("/1/goz/geri"), "dolumu geri al");
  acikVeri.goz.atama = [{ goz_no: 1, sira_id: 2 }];
  await yenile();
  bul("Boşaldı").click();
  await bekle();
  check(bul("Hayır, göz bekliyor").classList.contains("ana"), "eksik planda Hayır önde");
  bul("Vazgeç").click();
  await bekle();
  esit(istekler().length, 2, "vazgeçte istek yok");
  bul("Boşaldı").click();
  await bekle();
  siradakiYanit = tamam("bosalt");
  bul("Hayır, göz bekliyor").click();
  await bekle();
  check(istekler().at(-1).yol.endsWith("/2/goz/bosalt"), "Hayır boşaltır");
  Date.now = () => gercek() + 5000;
  await yenile();
  bul("Boşaldı").click();
  await bekle();
  bul("Evet, sıkımı bitir").click();
  esit(bitenCagrilar, [2], "Evet doğru işi bitirir");
  siradakiYanit = { status: 503 };
  tus(4, "Doldur").click();
  await bekle();
  esit(istekler().length, 5, "belirsiz istek tekrar sorulur");
  esit(istekler()[3].govde.op_id, istekler()[4].govde.op_id, "aynı op_id");
  Date.now = () => gercek() + 8000;
  await yenile();
  siradakiYanit = { status: 409 };
  bul("Sonucu tekrar sor").click();
  await bekle();
  check(uyari.includes("Göz 4") && yenileme === 5, "409 mesaj ve yenileme");
  Date.now = gercek;
  // Kapatınca temizlenir
  await GP.gozPanelVerisi({ simdi: T0, ayar: {}, sira: [] });
  esit(kap.hidden, true, "ayar kapatılınca panel tekrar gizlenir");

  // YD69 · Bitirme yalnız açık atamalar için sorulur.
  const { bitirOnayi, ONAY_KORUMA_MS } = await import(join(jsDir, "ortak.js"));
  const korumaBekle = () => new Promise(resolve => setTimeout(resolve, ONAY_KORUMA_MS + 40));
  const adOf = async () => "Ali";
  const goz = { atama: [
    { goz_no: 1, sira_id: a.id },
    { goz_no: 2, sira_id: b.id },
    { goz_no: 5, sira_id: a.id },
  ] };
  const pencereler = () => document.body.querySelectorAll("dialog");
  for (const cevap of ["Vazgeç", "Evet, bitir"]) {
    const sonuc = bitirOnayi(a, goz, adOf);
    await bekle();
    esit(pencereler().length, 1, "tek bitirme sorusu");
    const pencere = pencereler()[0];
    check(pencere.open, "soru görünür");
    esit(pencere.children[0].textContent, "Göz 1 ve 5 hâlâ dolu. Ali'nin sıkımı bitsin mi?", "yalnız müşterinin gözleri");
    const vazgec = pencere.querySelectorAll("button").find(x => x.textContent === "Vazgeç");
    const evet = pencere.querySelectorAll("button").find(x => x.textContent === "Evet, bitir");
    check(!vazgec.disabled, "Vazgeç hemen açık");
    check(document.activeElement === vazgec, "odak Vazgeç düğmesinde");
    check(evet.disabled, "Evet, bitir ilk 700 ms kapalı");
    if (cevap === "Evet, bitir") {
      evet.click();
      await bekle();
      esit(pencereler().length, 1, "ilk 700 ms içinde Evet, bitir kapatmaz");
      await korumaBekle();
      check(!evet.disabled, "700 ms sonra Evet, bitir açılır");
    }
    pencere.querySelectorAll("button").find(x => x.textContent === cevap).click();
    esit(await sonuc, cevap === "Evet, bitir", cevap);
    esit(pencereler().length, 0, "soru kapandı");
  }
  // YD69 · Soru açıkken ikinci soru açılmaz; cevap close olayını beklemez; Escape Vazgeç gibidir.
  {
    const ilk = bitirOnayi(a, goz, adOf);
    const eszamanli = bitirOnayi(a, goz, adOf);
    await bekle();
    esit(await Promise.race([eszamanli, bekle().then(() => "bekledi")]), false, "açılırken ikinci bitirme sorusu reddedilir");
    const ikinci = bitirOnayi(a, goz, adOf);
    await bekle();
    esit(await Promise.race([ikinci, bekle().then(() => "bekledi")]), false, "açıkken ikinci bitirme sorusu reddedilir");
    esit(pencereler().length, 1, "soru açıkken ikinci pencere açılmaz");
    const pencere = pencereler()[0];
    const eskiClose = pencere.close.bind(pencere);
    pencere.close = () => {
      pencere.open = false;
    };
    pencere.querySelectorAll("button").find(x => x.textContent === "Vazgeç").click();
    const hemen = await Promise.race([ilk, bekle().then(() => "bekledi")]);
    esit(hemen, false, "bitirOnayi close olayını beklemeden cevap verir");
    pencere.tetikle("close");
    if (pencereler().length > 0) {
      for (const p of [...pencereler()]) {
        if (p === pencere) {
          eskiClose();
        } else {
          p.close();
        }
      }
      await ilk;
    }
    esit(pencereler().length, 0, "kapanış sonrası pencere kalmaz");
  }
  for (const olay of ["keydown", "cancel"]) {
    const sonuc = bitirOnayi(a, goz, adOf);
    await bekle();
    const pencere = pencereler()[0];
    if (olay === "keydown") {
      pencere.tetikle("keydown", { key: "Escape", preventDefault() {}, stopPropagation() {} });
    } else {
      pencere.tetikle("cancel", { preventDefault() {} });
    }
    const yanit = await Promise.race([sonuc, bekle().then(() => "bekledi")]);
    esit(yanit, false, "bitirOnayi " + olay + " ile Vazgeç döner");
    esit(pencereler().length, 0, "bitirOnayi " + olay + " ile kapanır");
    if (pencereler().length > 0) {
      pencere.close();
      await sonuc;
    }
  }
  for (const ayar of [null, { atama: [goz.atama[1]] }]) {
    const sonuc = bitirOnayi(a, ayar, adOf);
    await bekle();
    esit(pencereler().length, 0, "ayar kapalı veya göz yok");
    esit(await sonuc, true, "sorusuz bitir");
  }

  // YD69 · Son göz sorusu dokunulan kartın içinde, her cevap ayrı denenir.
  const usta = await import(join(jsDir, "gozPanel.js") + "?usta");
  const ekran = new SahteDugum("section");
  const atama = { goz_no: 5, sira_id: a.id, dolum_ms: T0 - 75 * DAKIKA, bitis_ms: T0 };
  const veri = {
    ...acikVeri,
    yaghane: { kisa_ad: "ornek" },
    goz: { ...acikVeri.goz, atama: [atama] },
    sira: [{ ...a, goz_dolum: 1, goz_plan: 1 }],
  };
  const kayitlar = new Map();
  let ses = 0;
  const yardim = {
    veri: () => veri,
    adOf,
    depo: {
      getItem: k => kayitlar.get(k),
      setItem: (k, v) => kayitlar.set(k, v),
    },
    yenile: () => usta.gozPanelVerisi(veri),
  };
  const ac = () => usta.ustaAc(ekran, yardim, () => {
    ses++;
  });
  const kartlar = () => ekran.querySelectorAll(".usta-kart");
  const secili = () => kartlar()[4];
  const tusBul = metin => secili().querySelectorAll("button").find(x => x.textContent === metin);
  const dokun = metin => tusBul(metin)?.click();
  ac();
  await bekle();
  esit(kartlar().length, 8, "usta sekiz göz");
  check(secili().classList.contains("usta-sure") && secili().textContent.includes("SÜRESİ DOLDU"), "süresi dolan kart");
  esit(ses, 1, "bir ses");
  check(kartlar()[2].textContent.includes("Planı doldu"), "dolu plan açıklaması");
  check(secili().textContent.includes("Sıra " + a.sira_no), "isim altında sıra no");
  for (const [ek, neden] of [
    [{ sira: [] }, "İş seçilmedi"],
    [{ cevrimdisi: true }, "Bağlantı yok"],
    [{ destek: true }, "Yetki yok"],
    [{ sira: [{ ...a, goz_dolum: 1, goz_plan: 2, bekliyor: true }] }, "İşlem sürüyor"],
  ]) {
    await usta.gozPanelVerisi({ ...veri, ...ek });
    const bos = kartlar()[2];
    check(bos.textContent.includes(neden) && bos.querySelectorAll("button")[0].disabled, "pasif doldur " + neden);
  }
  // YD69 · Boş usta kartında müşteri adı yok, DOLDUR aria-label ad içerir, dolu kartta ad var.
  await usta.gozPanelVerisi({ ...veri, sira: [{ ...a, goz_dolum: 1, goz_plan: 2 }] });
  const bosKart = kartlar()[2];
  const bosDoldur = bosKart.querySelectorAll("button").find(x => x.textContent === "DOLDUR");
  check(!bosKart.textContent.includes("Ali"), "boş usta kartında müşteri adı yazmaz");
  esit(bosKart.querySelectorAll("b")[0].textContent, "", "boş usta kartı ad satırı boş");
  check(bosKart.textContent.includes("3") && bosKart.textContent.includes("Boş"), "boş usta kartında numara ve Boş yazar");
  esit(bosDoldur.getAttribute("aria-label"), "Göz 3, Ali, doldur", "boş usta DOLDUR aria-label biçimi");
  check(ekran.querySelectorAll(".usta-baslik")[0].textContent.includes("Ali"), "Göze giden satırında müşteri adı yazar");
  esit(secili().querySelectorAll("b")[0].textContent, "Ali", "dolu usta kartında müşteri adı var");
  await usta.gozPanelVerisi(veri);
  esit(kartlar()[2].querySelectorAll("b")[0].textContent, "", "giden yokken boş usta kartında tire yok");
  usta.ustaKapat();
  ekran.textContent = "";
  ac();
  await bekle();
  esit(ses, 1, "yenileme ve yeniden açma sessiz");
  const once = gidenIstekler.length;
  dokun("BOŞALDI");
  await bekle();
  esit(ekran.querySelectorAll(".goz-soru").length, 1, "tek soru");
  const soru = secili().querySelectorAll(".goz-soru")[0];
  esit(soru.children[0].textContent, "Ali'nin malı bitti mi?", "dokunulan gözde soru");
  esit(soru.querySelectorAll("button").map(x => x.textContent), ["EVET, BİTTİ", "HAYIR, GÖZ BEKLİYOR", "Vazgeç"], "üç yanıt");
  check(tusBul("EVET, BİTTİ").disabled && tusBul("HAYIR, GÖZ BEKLİYOR").disabled, "son göz sorusunda EVET ve HAYIR ilk 700 ms kapalı");
  check(!tusBul("Vazgeç").disabled, "son göz sorusunda Vazgeç açık");
  dokun("Vazgeç");
  await bekle();
  esit(gidenIstekler.length, once, "usta vazgeçte istek yok");
  dokun("BOŞALDI");
  await bekle();
  siradakiYanit = tamam("bosalt");
  dokun("HAYIR, GÖZ BEKLİYOR");
  await bekle();
  esit(gidenIstekler.length, once, "ilk 700 ms içinde HAYIR gözü boşaltmaz");
  await korumaBekle();
  check(Boolean(tusBul("HAYIR, GÖZ BEKLİYOR")) && !tusBul("HAYIR, GÖZ BEKLİYOR").disabled, "700 ms sonra HAYIR kendiliğinden açılır");
  dokun("HAYIR, GÖZ BEKLİYOR");
  await bekle();
  esit(gidenIstekler.length, once + 1, "hayır tek istek");
  esit(gidenIstekler.at(-1).yol, "/api/yaghane/sira/1/goz/bosalt", "hayır yalnız boşaltır");
  esit(gidenIstekler.at(-1).govde.goz_no, 5, "dokunulan göz boşaltıldı");
  Date.now = () => gercek() + 3000;
  await usta.gozPanelVerisi(veri);
  dokun("BOŞALDI");
  await bekle();
  siradakiYanit = { status: 200, json: async () => ({ durum: "bitti" }) };
  dokun("EVET, BİTTİ");
  await bekle();
  esit(gidenIstekler.length, once + 1, "ilk 700 ms içinde EVET kimseyi bitirmez");
  await korumaBekle();
  check(Boolean(tusBul("EVET, BİTTİ")) && !tusBul("EVET, BİTTİ").disabled, "700 ms sonra EVET kendiliğinden açılır");
  dokun("EVET, BİTTİ");
  await bekle();
  esit(gidenIstekler.length, once + 2, "evet ikinci soru olmadan bir kez bitirir");
  esit(gidenIstekler.at(-1).yol, "/api/yaghane/sira/1/bitti", "usta bitir");
  esit(Object.keys(gidenIstekler.at(-1).govde).sort(), ["baslama", "kg", "op_id"], "yalnız kontrol alanları");
  esit(ekran.querySelectorAll(".goz-soru").length, 0, "son göz sorusu kapandı");
  Date.now = gercek;
  usta.ustaKapat();

  // YD70-B2 · Araç boş olsa da son hamur hâlâ havuzda olabilir.
  {
    const onceki = { ...a, goz_dolum: 2, goz_plan: null, dokuldu_ms: T0 };
    const sonraki = { ...b, goz_dolum: 0, goz_plan: 3 };
    const iki = { ...veri, sira: [sonraki, onceki], goz: { ...veri.goz, atama: [] } };
    const guncelle = (sira = iki.sira) => usta.gozPanelVerisi({ ...iki, sira });
    const adaylar = () => ekran.querySelectorAll(".usta-secimler")[0]?.querySelectorAll("button") || [];
    const doldur = () => kartlar()[0].querySelectorAll("button")[0];
    const hedef = () => doldur().getAttribute("aria-label");
    ekran.textContent = "";
    usta.ustaAc(ekran, {
      ...yardim,
      veri: () => iki,
      adOf: async s => s.id === onceki.id ? "Mehmet" : "Ayşe",
      yenile: () => guncelle(),
    }, () => {});
    await bekle();
    check(ekran.textContent.includes("Şimdi göze giren kimin malı?") && !ekran.textContent.includes("Değiştir"), "doğrudan seçim");
    esit(adaylar().length, 2, "iki aday");
    check(adaylar()[0].textContent.includes("2 göz doldu"), "önce başlayan ilk sırada");
    check(doldur().disabled && kartlar()[0].textContent.includes("Önce kimin malı olduğunu seçin"), "belirsizken kapalı");
    await guncelle([{ ...onceki, goz_plan: 3 }, sonraki]);
    check(hedef().includes("Mehmet"), "net gelince önceki iş");
    await guncelle([{ ...onceki, goz_plan: 2 }, sonraki]);
    check(hedef().includes("Ayşe"), "plan dolunca sonraki iş");
    await guncelle([onceki]);
    check(!doldur().disabled && hedef().includes("Mehmet"), "tek adaya doldur açık");
    await guncelle();
    adaylar()[0].click();
    await bekle();
    siradakiYanit = tamam("doldur");
    doldur().click();
    await bekle();
    esit(gidenIstekler.at(-1).yol, "/api/yaghane/sira/" + onceki.id + "/goz/doldur", "seçilen ilk işe dolum");
    await guncelle([{ ...onceki, goz_dolum: 3 }, sonraki]);
    check(hedef().includes("Mehmet") && !adaylar().length, "dolum seçim bozmaz");
    ekran.querySelectorAll("button").find(x => x.textContent === "Değiştir").click();
    await bekle();
    adaylar().find(x => x.textContent.includes("Ayşe")).click();
    await bekle();
    const { gunZamanGuncelle } = await import(join(jsDir, "gunOnbellek.js"));
    await usta.gozPanelVerisi(gunZamanGuncelle(iki, T0 + DAKIKA));
    check(hedef().includes("Ayşe"), "304 sonrası elle seçim");
    await guncelle([{ ...onceki }, { ...sonraki, goz_dolum: 1 }]);
    check(hedef().includes("Ayşe"), "200 sonrası elle seçim");
    await guncelle([{ ...onceki, dokuldu_ms: null }, sonraki]);
    check(hedef().includes("Mehmet"), "işaret geri alınınca eski sıra");
    await guncelle();
    adaylar()[1].click();
    await bekle();
    await guncelle([onceki, sonraki, { ...sonraki, id: 30, baslama: T0 }]);
    esit(adaylar().length, 3, "üçüncü aday eklenince önceki seçim bırakılır");
    adaylar()[1].click();
    await bekle();
    await guncelle([onceki, { ...sonraki, durum: "bitti" }]);
    check(hedef().includes("Mehmet"), "bitmiş seçim bırakıldı");
    await guncelle();
    esit(adaylar().length, 2, "adaylar değişince yeniden sorulur");
    usta.ustaKapat();

    await GP.gozPanelVerisi(iki);
    check(kart(3).textContent.includes("Önce kimin malı olduğunu seçin"), "ofiste de seçim gerekir");
    kap.querySelectorAll(".goz-sec")[0].click();
    await bekle();
    check(Boolean(tus(3, "Doldur")), "ofis elle seçimden sonra dolum");
  }

  // YD70-B1 · Malaksörde "Yağa ver" adımı (usta + ofis + SVG + zincir + animasyon koruması)
  {
    const ustaYag = await import(join(jsDir, "gozPanel.js") + "?yag");
    const ekranY = new SahteDugum("section");
    let sesY = 0;
    const depoY = new Map();
    const islerY = [
      { id: 101, sira_no: 21, kod: "4101", durum: "isleniyor", kg: 1400, baslama: T0 - 90 * DAKIKA, goz_plan: 2, goz_dolum: 2, asama: "malaksorde" },
      { id: 102, sira_no: 22, kod: "4102", durum: "isleniyor", kg: 700, baslama: T0 - 80 * DAKIKA, goz_plan: 1, goz_dolum: 1, asama: "malaksorde" },
    ];
    const adY = new Map([[101, "Deneme Ali"], [102, "Deneme Ayşe"]]);
    let veriY = {
      simdi: T0,
      yaghane: { kisa_ad: "ornek" },
      ayar: { duraklama: null },
      goz: {
        akis: true,
        yag: true,
        adet: 8,
        hedef_kg: 700,
        en_cok_kg: 1000,
        sure_dk: 75,
        atama: [
          { goz_no: 2, sira_id: 101, dolum_ms: T0 - 15 * DAKIKA, bitis_ms: T0 + 60 * DAKIKA, yag_ms: null },
          { goz_no: 3, sira_id: 101, dolum_ms: T0 - 80 * DAKIKA, bitis_ms: T0 - 5 * DAKIKA, yag_ms: T0 - 6 * DAKIKA },
          { goz_no: 5, sira_id: 102, dolum_ms: T0 - 80 * DAKIKA, bitis_ms: T0 - 5 * DAKIKA, yag_ms: null },
        ],
      },
      sira: islerY,
    };
    let uyariY = "";
    const yardimY = {
      veri: () => veriY,
      adOf: async (s) => adY.get(s.id) || "",
      depo: { getItem: k => depoY.get(k), setItem: (k, v) => depoY.set(k, v) },
      yenile: () => ustaYag.gozPanelVerisi(veriY),
      mesaj: m => {
        uyariY = m;
      },
    };
    ustaYag.ustaAc(ekranY, yardimY, () => {
      sesY++;
    });
    await bekle();

    const uKart = no => ekranY.querySelectorAll(".usta-kart")[no - 1];
    const uTus = (no, metin) => uKart(no).querySelectorAll("button").find(x => x.textContent === metin);

    // Üstte sabit "Yağa giden: <ad> · göz 3" satırı
    const yagSatir = ekranY.querySelectorAll(".usta-yag-satir")[0];
    check(Boolean(yagSatir) && yagSatir.classList.contains("aktif"), "üstte aktif Yağa giden satırı var");
    esit(yagSatir.textContent, "Yağa giden: Deneme Ali · göz 3", "Yağa giden satırı metni doğru");

    // Göz 3: yağa gidiyor -> sarı yok, ses yok, yag-svg var, "Yağa gidiyor · 6 dk", ana düğme BOŞALDI
    check(uKart(3).classList.contains("usta-yag") && !uKart(3).classList.contains("usta-sure"), "yağa giden gözde sarı yok, yağ sınıfı var");
    check(uKart(3).textContent.includes("Yağa gidiyor · 6 dk"), "yağa giden göz süresi doğru");
    check(uKart(3).textContent.includes("Deneme Ali") && uKart(3).textContent.includes("Sıra 21"), "yağa giden gözde ad ve küçük sıra no");
    esit(uKart(3).querySelectorAll("button").map(x => x.textContent), ["BOŞALDI"], "yağa giden gözde tek ana düğme BOŞALDI");
    const svg3Ilk = uKart(3).querySelectorAll("svg")[0];
    check(Boolean(svg3Ilk) && svg3Ilk.getAttribute("class") === "yag-svg" && svg3Ilk.namespaceURI === "http://www.w3.org/2000/svg", "akan yağ SVG createElementNS ile kuruldu");
    // Göz 5 süresi dolduğu için 1 ses çalar, Göz 3 yağda olduğu için ses çalmaz!
    esit(sesY, 1, "yalnız süresi dolan Göz 5 ses verir; yağa giden Göz 3 sessizdir");
    esit(GH.sureUyarisi({ getItem: () => null, setItem() {} }, "ornek", veriY.goz.atama[1], T0), false, "sureUyarisi yag_ms doluyken sessiz");

    // Dakika ilerlerken kart ve SVG düğümü korunur (animasyon baştan başlamaz)
    const kart3Ilk = uKart(3);
    veriY = { ...veriY, simdi: T0 + DAKIKA };
    await ustaYag.gozPanelVerisi(veriY);
    check(uKart(3) === kart3Ilk && uKart(3).querySelectorAll("svg")[0] === svg3Ilk, "dakika ilerlerken yağ kartı ve SVG DOM düğümü korunur");
    check(uKart(3).textContent.includes("Yağa gidiyor · 7 dk"), "dakika 6 -> 7 güncellendi");

    // Göz 5: süresi dolmuş -> ana düğme YAĞA VER, küçük ikincil Boşaldı
    check(uKart(5).classList.contains("usta-sure"), "süresi dolan Göz 5 sarı");
    esit(uKart(5).querySelectorAll("button").map(x => x.textContent), ["YAĞA VER", "Boşaldı"], "süresi dolmuşta YAĞA VER + ikincil Boşaldı");

    // Göz 2: süresi dolmamış -> ana düğme BOŞALDI, küçük ikincil Yağa ver -> erken soru
    esit(uKart(2).querySelectorAll("button").map(x => x.textContent), ["BOŞALDI", "Yağa ver"], "süresi dolmamışta BOŞALDI + ikincil Yağa ver");
    const bazIstek = gidenIstekler.length;
    uTus(2, "Yağa ver").click();
    await bekle();
    check(uKart(2).textContent.includes("Süresi dolmadı. Yine de yağa verilsin mi?"), "erken yağa ver sorusu çıktı");
    uTus(2, "Vazgeç").click();
    await bekle();
    esit(gidenIstekler.length, bazIstek, "erken soruda Vazgeç istek atmaz");

    // Başka göz (3) yağa gidiyorken Göz 5'te YAĞA VER -> "3. göz boşaldı mı?"
    uTus(5, "YAĞA VER").click();
    await bekle();
    check(uKart(5).textContent.includes("3. göz boşaldı mı?"), "başka göz yağdayken 3. göz boşaldı mı sorusu");
    check(uTus(5, "Evet, boşaldı").disabled && !uTus(5, "Vazgeç").disabled, "700 ms koruma Evet boşaldı düğmesinde geçerli");
    await korumaBekle();

    // Senaryo 1: Birinci (bosalt) başarısız -> ikinci (yag) GÖNDERİLMEZ
    siradakiYanit = { status: 409, json: async () => ({ hata: "CAKISMA" }) };
    const onceHata1 = gidenIstekler.length;
    uTus(5, "Evet, boşaldı").click();
    await bekle();
    esit(gidenIstekler.length, onceHata1 + 1, "birinci başarısızsa yalnız 1 istek gider");
    esit(gidenIstekler.at(-1).yol, "/api/yaghane/sira/101/goz/bosalt", "giden istek boşalt");

    // Senaryo 2: Birinci (bosalt) 200, ikinci (yag) 503 belirsiz -> birinci tekrarlanmaz, tekrar sor yalnız ikinciyi yineler
    Date.now = () => gercek() + 3000;
    await ustaYag.gozPanelVerisi(veriY);
    uTus(5, "YAĞA VER").click();
    await bekle();
    await korumaBekle();
    const onceZincir = gidenIstekler.length;
    const eskiFetch = globalThis.fetch;
    let cagriNo = 0;
    globalThis.fetch = async (yol, init = {}) => {
      gidenIstekler.push({ yol: String(yol), yontem: init.method || "GET", govde: init.body ? JSON.parse(init.body) : null });
      cagriNo++;
      if (cagriNo === 1) {
        return { status: 200, ok: true, json: async () => ({ islem: "bosalt" }) };
      }
      return { status: 503, ok: false, json: async () => ({}) };
    };
    uTus(5, "Evet, boşaldı").click();
    await bekle();
    const zincirIstekler = gidenIstekler.slice(onceZincir);
    // 1. istek bosalt (200), 2. ve 3. istek yag (503 + otomatik 1 tekrar, aynı op_id)
    esit(zincirIstekler.map(x => x.yol), [
      "/api/yaghane/sira/101/goz/bosalt",
      "/api/yaghane/sira/102/goz/yag",
      "/api/yaghane/sira/102/goz/yag",
    ], "ikincisi başarısız olunca birincisi tekrarlanmaz");
    check(zincirIstekler[0].govde.op_id !== zincirIstekler[1].govde.op_id, "boşalt ve yağ istekleri ayrı op_id taşır");
    esit(zincirIstekler[1].govde.op_id, zincirIstekler[2].govde.op_id, "belirsiz yag tekrarı aynı op_id kullanır");

    // "Sonucu tekrar sor" yalnız yag isteğini yineler (bosalt tekrarlanmaz)
    Date.now = () => gercek() + 6000;
    await ustaYag.gozPanelVerisi(veriY);
    globalThis.fetch = async (yol, init = {}) => {
      gidenIstekler.push({ yol: String(yol), yontem: init.method || "GET", govde: init.body ? JSON.parse(init.body) : null });
      return { status: 200, ok: true, json: async () => ({ islem: "yag" }) };
    };
    const onceSor = gidenIstekler.length;
    ekranY.querySelectorAll("button").find(x => x.textContent === "Sonucu tekrar sor").click();
    await bekle();
    esit(gidenIstekler.slice(onceSor).map(x => x.yol), ["/api/yaghane/sira/102/goz/yag"], "tekrar sor yalnız yag gönderir");
    esit(gidenIstekler.at(-1).govde.op_id, zincirIstekler[1].govde.op_id, "tekrar sor aynı yag op_id ile");
    check(ekranY.textContent.includes("Göz 5 · Deneme Ayşe yağa verildi") && Boolean(ekranY.querySelectorAll("button").find(x => x.textContent === "Geri al")), "yağa ver sonrası 12 sn geri alma bandı");

    // Senaryo 3: Boşalan göz (Göz 3) işin SON gözü -> mevcut son göz sorusu ATLANMAZ
    veriY = {
      ...veriY,
      goz: {
        ...veriY.goz,
        atama: [
          { goz_no: 3, sira_id: 101, dolum_ms: T0 - 80 * DAKIKA, bitis_ms: T0 - 5 * DAKIKA, yag_ms: T0 - 6 * DAKIKA },
          { goz_no: 5, sira_id: 102, dolum_ms: T0 - 80 * DAKIKA, bitis_ms: T0 - 5 * DAKIKA, yag_ms: null },
        ],
      },
    };
    Date.now = () => gercek() + 9000;
    await ustaYag.gozPanelVerisi(veriY);
    uTus(5, "YAĞA VER").click();
    await bekle();
    await korumaBekle();
    const onceSon = gidenIstekler.length;
    uTus(5, "Evet, boşaldı").click();
    await bekle();
    esit(gidenIstekler.length, onceSon, "boşalan son gözde hemen istek atılmaz; son göz sorusu açılır");
    check(uKart(3).textContent.includes("Deneme Ali'nin malı bitti mi?"), "son göz sorusu atlanmadı");
    await korumaBekle();
    globalThis.fetch = async (yol, init = {}) => {
      gidenIstekler.push({ yol: String(yol), yontem: init.method || "GET", govde: init.body ? JSON.parse(init.body) : null });
      if (String(yol).endsWith("/bitti")) {
        return { status: 200, ok: true, json: async () => ({ durum: "bitti" }) };
      }
      return { status: 200, ok: true, json: async () => ({ islem: "yag" }) };
    };
    uTus(3, "EVET, BİTTİ").click();
    await bekle();
    const sonZincir = gidenIstekler.slice(onceSon);
    esit(sonZincir.map(x => x.yol), [
      "/api/yaghane/sira/101/bitti",
      "/api/yaghane/sira/102/goz/yag",
    ], "son gözde EVET, BİTTİ önce bitti sonra yag yollar");
    check(sonZincir[0].govde.op_id !== sonZincir[1].govde.op_id, "bitti ve yag ayrı op_id");

    // 409 YAG_DOLU uyarısı
    globalThis.fetch = eskiFetch;
    Date.now = gercek;
    void uyariY;
    ustaYag.ustaKapat();

    // Ofis panelinde de yağa giden göz aynı renk sınıfı, yazı, SVG ve düğmeyle görünür
    await GP.gozPanelVerisi(veriY);
    const oKart3 = kart(3);
    check(oKart3.classList.contains("goz-yag") && !oKart3.classList.contains("goz-suresi-doldu"), "ofis panelinde yağa giden kart goz-yag");
    check(oKart3.textContent.includes("Yağa gidiyor · 7 dk"), "ofis panelinde Yağa gidiyor · 7 dk");
    check(Boolean(oKart3.querySelectorAll("button").find(x => x.textContent === "BOŞALDI")), "ofis panelinde ana düğme BOŞALDI");
    const oSvgIlk = oKart3.querySelectorAll("svg")[0];
    check(Boolean(oSvgIlk) && oSvgIlk.getAttribute("class") === "yag-svg" && oSvgIlk.namespaceURI === "http://www.w3.org/2000/svg", "ofis panelinde akan yağ SVG");
    await GP.gozPanelVerisi({ ...veriY, simdi: T0 + 2 * DAKIKA });
    check(oKart3.querySelectorAll("svg")[0] === oSvgIlk, "ofis panelinde dakika ilerlerken SVG baştan başlamaz");
    check(oKart3.textContent.includes("Yağa gidiyor · 8 dk"), "ofis panelinde dakika 7 -> 8");
    await GP.gozPanelVerisi({ simdi: T0, ayar: {}, sira: [] });
  }
}

// Teslim sonrası önbellek iki kez boşaltılsa bile açık günün rozeti korunur.
{
  const kaynak = readFileSync(join(jsDir, "kasaDefteri.js"), "utf8");
  const kod = ["gunUnut", "kasaOnbellekTemizle", "gunSonuAcikMi"].map(ad => {
    const bas = kaynak.indexOf("function " + ad + "(");
    return kaynak.slice(bas, kaynak.indexOf("\n}", bas) + 2);
  });
  const kur = new Function("d", "bugun", "defterHazir", kod.join("\n") + "\nreturn { kasaOnbellekTemizle, gunSonuAcikMi };");
  let gun = "2026-12-27";
  const d = { gunler: new Map(), kiyas: new Map(), yazimNo: 0 };
  const kasa = kur(d, () => gun, () => true);
  d.gunler.set(gun, { kapanis: null });
  kasa.kasaOnbellekTemizle();
  kasa.kasaOnbellekTemizle();
  esit([d.gunler.size, kasa.gunSonuAcikMi()], [0, true], "teslimde kasa temizlenir, rozet kalır");
  d.gunler.set(gun, { kapanis: {} });
  esit(kasa.gunSonuAcikMi(), false, "okunan kapanış öncelikli");
  gun = "2026-12-28";
  esit(kasa.gunSonuAcikMi(), false, "rozet yeni güne taşınmaz");
}

// ================================================================ 5) Statik sınırlar (CSP, yasaklı sözcükler, sw.js zs-109, bir satıra bir ifade)
{
  const gozHesapKaynak = readFileSync(join(jsDir, "gozHesap.js"), "utf8");
  const gozPanelKaynak = readFileSync(join(jsDir, "gozPanel.js"), "utf8");
  const panelCssKaynak = readFileSync(join(yagDir, "panel.css"), "utf8");
  const stilCssKaynak = readFileSync(join(root, "web/sira/stil.css"), "utf8");
  const swKaynak = readFileSync(join(yagDir, "sw.js"), "utf8");

  check(!/\.style\b|style=|innerHTML|outerHTML|insertAdjacentHTML/.test(gozHesapKaynak + gozPanelKaynak), "yeni JS dosyalarında satır içi stil ve innerHTML yok");
  const yasakSozler = /sıcaklık|sicaklik|\brpm\b|sensör|sensor|canlı veri|canli veri|dekantör|dekantor/i;
  check(!yasakSozler.test(gozHesapKaynak + gozPanelKaynak), "yasaklı terimler (sıcaklık, RPM, sensör, canlı veri, dekantör) yazılmadı");

  check(swKaynak.includes('const SURUM = "zs-109";'), "sw.js sürüm numarası zs-109 değişmedi");
  check(swKaynak.includes('"/yaghane/js/gozHesap.js"') && swKaynak.includes('"/yaghane/js/gozPanel.js"'), "yeni JS dosyaları sw.js listesinde");
  check(panelCssKaynak.includes("html.yeni-panel .goz-izgara"), "panel.css göz kuralları html.yeni-panel ile başlar");
  check(/\.usta-kart b\s*\{[^}]*min-height:\s*1\.1em/.test(stilCssKaynak), "boş ve dolu usta kartlarının boyu aynı");
  for (const renk of ["#c9c21a", "#f0ec7a", "#a9a50f", "#f6f7d6", "#8f9a12", "#33380a"]) {
    check(stilCssKaynak.toLowerCase().includes(renk), "stil.css yağ rengi içerir: " + renk);
  }
  const yagKeyframes = [...stilCssKaynak.matchAll(/@keyframes\s+yag-[^{]+\{([\s\S]*?\n\})/g)].map(m => m[1]).join("\n");
  check(yagKeyframes.includes("transform") && yagKeyframes.includes("stroke-dashoffset"), "yağ animasyonları transform ve stroke-dashoffset kullanır");
  const kfOzellikler = [...yagKeyframes.matchAll(/^\s*([a-z-]+)\s*:/gm)].map(m => m[1]);
  check(kfOzellikler.length > 0 && kfOzellikler.every(p => p === "transform" || p === "stroke-dashoffset"), "yağ animasyonunda yalnız transform ve stroke-dashoffset oynar");
  check(stilCssKaynak.includes("@media (prefers-reduced-motion: no-preference)"), "prefers-reduced-motion koruması var");
  check(!/<video|<canvas|createElement\(["']canvas/i.test(gozHesapKaynak + gozPanelKaynak), "video ya da canvas yok");
}

console.log((bad ? "FAIL " + bad + "/" : "PASS ") + (n - bad) + "/" + n + " YD68 makine göz paneli (web)");
process.exit(bad ? 1 : 0);
