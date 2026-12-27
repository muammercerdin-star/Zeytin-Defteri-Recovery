// YD65 — Göz paneli saf hesap ve arayüz birim testleri.
// Sınananlar: öneri (300/1400/1800 kg, küçük numaralı boş gözler, yer yetmeme nedenleri), süre, duraklatma (durak_ms + açık ara),
// süresi dolma (kendiliğinden bitirmez), ayar kapalıyken panel yok, gözsüz iş uyarısı, başlat sonrası göz isteği başarısızlığı,
// yenilemede göz düğümlerinin korunması, çevrimdışı işte göz seçiminin kapalı olması, patron ayar kartı ve statik sınırlar.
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

// ================================================================ 1) Öneri hesabı ve yer yetmeme nedenleri
{
  const ayar = { adet: 8, hedef_kg: 700, en_cok_kg: 1000, sure_dk: 75 };
  const tumBos = [1, 2, 3, 4, 5, 6, 7, 8];

  const o300 = GH.gozOnerisi(300, ayar, tumBos);
  esit([o300.gozSayisi, o300.gozler, o300.neden], [1, [1], ""], "300 kg -> 1 göz ([1])");

  const o1400 = GH.gozOnerisi(1400, ayar, tumBos);
  esit([o1400.gozSayisi, o1400.gozler, o1400.neden], [2, [1, 2], ""], "1.400 kg -> 2 göz ([1, 2])");

  const o1800 = GH.gozOnerisi(1800, ayar, tumBos);
  esit([o1800.gozSayisi, o1800.gozler, o1800.neden], [3, [1, 2, 3], ""], "1.800 kg -> 3 göz ([1, 2, 3], 600 kg hedefe 900'den yakın)");

  // Boş ve küçük numaralı gözler seçilir (1 ve 3 doluysa 2 ve 4 seçilir)
  const aralikliBos = [6, 2, 8, 4];
  const oAralikli = GH.gozOnerisi(1400, ayar, aralikliBos);
  esit(oAralikli.gozler, [2, 4], "boş ve en küçük numaralı gözler seçilir");

  // 1.800 kg ama yalnız 2 boş göz varsa 900+900 <= 1.000 sığdığı için 2 boş göz önerilir
  const oIkiBos = GH.gozOnerisi(1800, ayar, [5, 7]);
  esit([oIkiBos.gozSayisi, oIkiBos.gozler, oIkiBos.neden], [2, [5, 7], ""], "1.800 kg 2 boş göze (900 kg/göz <= 1000) sığar");

  // Yer yetmezse nedenini yazar
  const oBirBos = GH.gozOnerisi(1800, ayar, [5]);
  esit(oBirBos.gozler, [], "1.800 kg 1 boş göze sığmaz");
  check(oBirBos.neden.includes("Yer yetmiyor") && oBirBos.neden.includes("2 boş göz"), "yer yetmeme nedeni: " + oBirBos.neden);

  const oHicBos = GH.gozOnerisi(500, ayar, []);
  esit([oHicBos.gozler, oHicBos.neden], [[], "Boş göz yok; tüm gözler dolu."], "tüm gözler doluyken neden");

  const oAsiri = GH.gozOnerisi(9000, ayar, tumBos);
  esit(oAsiri.gozler, [], "makine toplam kapasitesini aşan kilo");
  check(oAsiri.neden.includes("en az 9 göz") && oAsiri.neden.includes("8 göz var"), "toplam kapasite aşımı nedeni: " + oAsiri.neden);
}

// ================================================================ 2) Süre, durak_ms, açık ara (duraklatma) ve süre dolumu
{
  // 75 dk sürenin 43 dakikası geçti -> Kalan ~32 dk
  const s1 = { id: 10, baslama: T0, durak_ms: 0 };
  const h1 = GH.gozSureHesabi(s1, 75, null, T0 + 43 * DAKIKA);
  esit([h1.durumMetni, h1.sureMetni, h1.ilerleme, h1.suresiDoldu], ["İşleniyor", "Kalan ~32 dk", 57, false], "normal kalan süre ve ilerleme");

  // 48 dk geçti ama 5 dk durak_ms birikmiş -> net 43 dk geçti -> Kalan ~32 dk
  const s2 = { id: 11, baslama: T0, durak_ms: 5 * DAKIKA };
  const h2 = GH.gozSureHesabi(s2, 75, null, T0 + 48 * DAKIKA);
  esit([h2.sureMetni, h2.kalanDk], ["Kalan ~32 dk", 32], "durak_ms kalan süreden düşülür");

  // Açık ara (duraklatma): T0+20 dk'da duraklatıldı, şimdi T0+50 dk (30 dk açık ara + 5 dk önceki durak_ms -> net 15 dk geçti, kalan 60 dk)
  const hAra = GH.gozSureHesabi(s2, 75, T0 + 20 * DAKIKA, T0 + 50 * DAKIKA);
  esit([hAra.arada, hAra.durumMetni, hAra.kalanDk, hAra.sureMetni], [true, "Duraklatıldı", 60, "Duraklatıldı"], "açık arada Duraklatıldı yazar ve açık ara süresi düşülür");

  // Ara sırasında başlayan iş sıfırda bekler
  const sAradaBasladi = { id: 12, baslama: T0 + 25 * DAKIKA, durak_ms: 0 };
  const hAradaBasladi = GH.gozSureHesabi(sAradaBasladi, 75, T0 + 20 * DAKIKA, T0 + 40 * DAKIKA);
  esit([hAradaBasladi.ilerleme, hAradaBasladi.kalanDk, hAradaBasladi.durumMetni], [0, 75, "Duraklatıldı"], "ara içinde başlayan iş %0'da bekler");

  // Süresi dolunca "Süresi doldu", ilerleme %100 ile sınırlı
  const hDoldu = GH.gozSureHesabi(s1, 75, null, T0 + 95 * DAKIKA);
  esit([hDoldu.suresiDoldu, hDoldu.durumMetni, hDoldu.sureMetni, hDoldu.ilerleme], [true, "Süresi doldu", "Süresi doldu", 100], "süresi dolunca Süresi doldu yazar");
}

// ================================================================ 3) Üst özet, pay, renk ve gözsüz iş metni
{
  esit(GH.gozUstOzetMetni(8, 5), "8 göz · 5 dolu · 3 boş", "üst özet metni");
  esit(GH.gozsuzIsMetni({ sira_no: 17 }, "Nihat Sezer"), "Nihat Sezer · gözü belli değil", "isimli gözsüz iş metni");
  esit(GH.gozsuzIsMetni({ sira_no: 17 }, ""), "Sıra 17 · gözü belli değil", "isimsiz gözsüz iş metni");

  const payTam = GH.gozPayHesabi(1400, 2, 1000);
  esit([payTam.metin, payTam.seviye], ["700 kg", 70], "1.400 / 2 göz = 700 kg, seviye 70");
  const payKusur = GH.gozPayHesabi(1000, 3, 1000);
  esit([payKusur.metin, payKusur.seviye], ["~333 kg", 35], "1.000 / 3 göz = ~333 kg");

  // Aynı sıra no aynı çerçeve rengini alır (1..6 arasında)
  const renkler = new Set([1, 2, 3, 4, 5, 6].map((no) => GH.gozRenkNo(no)));
  esit(renkler.size, 6, "6 sabit çerçeve rengi");
  esit(GH.gozRenkNo(14), GH.gozRenkNo(14), "aynı işin tüm gözleri aynı renkte");
}

// ================================================================ 4) DOM testi: kapalıyken panel yok, açıkken çizim, gözsüz uyarı, düğüm koruma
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
    createElement: (t) => new SahteDugum(t),
    createElementNS: (ns, t) => new SahteDugum(t, ns),
    addEventListener() {},
  };
  globalThis.window = {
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
  GP.gozPanelYardimi({
    baslatYap: (s, b) => baslatilan.push([s.id, b.dataset.hatDugme]),
    adOf: async (s) => adHaritasi.get(s.id) || "",
    bittiYapBildir: async (s) => {
      bitenCagrilar.push(s.id);
    },
    yenile: async () => {},
    mesaj: () => {},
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

  // 4c) Ayar açıkken: 8 göz, 2 dolu (İş 1), 1 gözsüz aktif iş (Sıra 17 · Nihat Sezer), 1 sıradaki (1.400 kg -> 2 göz Seçildi)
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
  await GP.gozPanelVerisi(acikVeri);

  esit(kap.hidden, false, "ayar açıkken panel görünür");
  check(kap.textContent.includes("8 göz · 2 dolu · 6 boş"), "üstte 8 göz · 2 dolu · 6 boş yazar");
  check(kap.textContent.includes("Nihat Sezer · gözü belli değil"), "gözsüz iş uyarısı panelin üstünde görünür");

  const kartlarOnce = kap.querySelectorAll(".goz-kart");
  esit(kartlarOnce.length, 8, "8 göz kartı çizildi");
  check(kartlarOnce[0].textContent.includes("Göz 1") && kartlarOnce[0].textContent.includes("700 kg") && kartlarOnce[0].textContent.includes("Bitiş ~17:50 · 32 dk kaldı"), "Göz 1 pay ve kalan süre");
  // Sıradaki 1.400 kg müşteri için boş olan Göz 3 ve Göz 4 "Seçildi" görünür
  check(kartlarOnce[2].classList.contains("goz-secili") && kartlarOnce[3].classList.contains("goz-secili"), "sıradaki 1.400 kg için Göz 3 ve 4 Seçildi");

  // Boş göze (Göz 5) dokununca seçim değişir
  kartlarOnce[4].click();
  check(kartlarOnce[4].classList.contains("goz-secili"), "boş Göz 5'e dokununca Seçildi oldu");

  // Yenilemede göz düğümleri korunur (yeniden yaratılmaz)
  await GP.gozPanelVerisi({ ...acikVeri, simdi: T0 + 5000 });
  const kartlarSonra = kap.querySelectorAll(".goz-kart");
  check(kartlarOnce.every((k, idx) => k === kartlarSonra[idx]), "yenilemede 8 göz düğümünün tümü korundu");

  // Panelden bitirme mevcut bittiYapBildir'i o sıranın kimliğiyle çağırır
  const aktifBitirDugmeleri = kap.querySelectorAll(".goz-aktif-isler")[0].querySelectorAll("button");
  const bitirDugme = aktifBitirDugmeleri.find((b) => b.textContent === "Sıkımı bitir");
  bitirDugme.click();
  esit(bitenCagrilar, [1], "panelden bitirme mevcut bittiYapBildir'i sıra kimliği 1 ile çağırdı");
  const ofis = readFileSync(join(jsDir, "ofis.js"), "utf8");
  const kaynak = ofis.match(/async function baslatYap\([\s\S]*?\n}/)[0];
  const durum = { veri: acikVeri, panelArayuz: GP };
  const baslayan = acikVeri.sira[2];
  const yenisi = { ...baslayan, id: 4, konum: 2 };
  let basarili = false;
  async function islem(yol) {
    esit(yol, "/api/yaghane/sira/3/baslat", "doğru sıra başlatıldı");
    if (basarili) {
      const aktif = { ...baslayan, durum: "isleniyor", baslama: T0 };
      durum.veri = { ...acikVeri, sira: [...acikVeri.sira.slice(0, 2), aktif, yenisi] };
    }
    await GP.gozPanelVerisi(durum.veri);
    return { status: basarili ? 200 : 409 };
  }
  const kur = new Function("durum", "islem", "bayatsaMetin", "mesajGoster", "return " + kaynak);
  const baslat = kur(durum, islem, () => null, () => {});
  const secim = () => kartlarOnce.flatMap((k, i) => k.classList.contains("goz-secili") ? [i + 1] : []);
  kartlarOnce[2].click();
  kartlarOnce[3].click();
  kartlarOnce[5].click();
  await baslat(baslayan);
  esit(secim(), [5, 6], "başarısız başlat seçimi korur");
  basarili = true;
  await baslat(baslayan);
  const atamalar = () => gidenIstekler.filter(i => i.yol === "/api/yaghane/sira/3/goz");
  esit(atamalar().map(i => i.govde.gozler), [[5, 6]], "başlat ve liste yenilemesi sonrası elle seçilen gözler");
  durum.veri = acikVeri;
  await GP.gozPanelVerisi(acikVeri);
  kartlarOnce[2].click();
  kartlarOnce[3].click();
  esit(secim(), [], "tüm seçim kaldırıldı");
  await baslat(baslayan);
  esit(atamalar().length, 1, "boş seçimde öneri gönderilmez");
  await GP.gozPanelVerisi(acikVeri);
  const tz = await import(join(jsDir, "tazelik.js"));
  tz.okumaBasarili();
  tz.hatKilitle();
  await GP.gozPanelVerisi({ ...acikVeri, sira: acikVeri.sira.slice(1) });
  const bitirler = () => kap.querySelectorAll("button").filter(b => b.textContent === "Sıkımı bitir");
  check(bitirler().length > 0 && bitirler().every(b => b.disabled), "yerine gelen müşterinin bitir düğmesi kilitli");
  tz.tazelikSifirla();
  tz.okumaBasarili();
  await GP.gozPanelVerisi(acikVeri);


  const bul = ad => kap.querySelectorAll("button").find(b => b.textContent === ad);
  bul("Sıkımı başlat").click();
  esit(baslatilan, [[3, "1"]], "Sıradaki ortak hat düğmesi doğru işi başlatır");
  const { sabahKartlari } = await import(join(jsDir, "gosterge.js"));
  const { v6UstKartlar, siraOnizleme } = await import(join(jsDir, "v6Hesap.js"));
  const ozet = { biter: "17:50", kuyruk_sonu: "16:50" };
  esit(siraOnizleme({ ozet }).sonTahmini, "~16:50", "yeni müşteriye kuyruk sonu verilir");
  const uc = { ...acikVeri, ozet: {}, sira: [...acikVeri.sira, { ...acikVeri.sira[1], id: 4 }] };
  check(sabahKartlari(uc, adHaritasi, {}, false)[0].textContent.includes("+2 kişi daha işleniyor"), "Hatta ek sayı");
  const hat = adlar => v6UstKartlar(uc, null, false, null, null, null, adlar)[0].satir;
  esit(hat(adHaritasi), "Hatta: Ahmet Yılmaz +2", "hatta ad ve ek sayı");
  esit(hat(null), "Hatta: Sıra 14 · Kod 1111 +2", "adsız hat kimliği");
  kartlarOnce[2].click();
  check(kap.textContent.includes("Zeytin şu göze: 4. Toplam 1.400 kg"), "tek göz toplamı");
  check(kap.querySelectorAll(".goz-oneri-satir")[0].textContent.includes("Göz başına 1.400 kg. Sınır 1.000 kg."), "elle seçimde sınır");
  kartlarOnce[2].click();
  check(kap.textContent.includes("Zeytin şu gözlere: 3 ve 4. Her birine 700 kg"), "çoklu göz payı");
  bul("Gözleri değiştir").click();
  check(bitirler().every(b => b.disabled), "düzenlemede bütün bitir düğmeleri kapalı");
  bul("Vazgeç").click();
  bitirler()[0].click();
  esit(bitenCagrilar, [1], "Vazgeç'e hızlı iki basış müşteriyi bitirmez");

  check(bul("Sıkımı başlat").disabled, "Vazgeç sonrası Başlat kilidi");
  tz.tazelikSifirla();
  await GP.gozPanelVerisi(acikVeri);
  bul("Göz seç").click();
  check(kap.querySelectorAll(".goz-gozsuz-satir")[0].textContent.includes("Vazgeç"), "yerinde göz seç");
  bul("Vazgeç").click();
  tz.tazelikSifirla();
  bul("Gözleri değiştir").click();
  kartlarOnce[0].click();
  const satir = kap.querySelectorAll(".goz-aktif-is")[0];
  check(satir.textContent.includes("Göz başına 1.400 kg. Sınır 1.000 kg."), "yerinde fazla kilo");
  let cevapla;
  siradakiYanit = new Promise(resolve => {
    cevapla = resolve;
  });
  bul("Yine de kaydet").click();
  await new Promise(resolve => setTimeout(resolve, 760));
  check(tz.hatDurumuSimdi().pasif, "uzun istekte kilit açık kalmaz");
  cevapla({ status: 200, ok: true, json: async () => ({}) });
  await new Promise(resolve => setTimeout(resolve, 10));
  check(tz.hatDurumuSimdi(Date.now() + 500).pasif && bitirler().every(b => b.disabled), "kilit cevaptan sonra başlar");
  tz.tazelikSifirla();

  siradakiYanit = { status: 409, ok: false, json: async () => ({ hata: "GOZ_DOLU", mesaj: "Dolu" }) };
  await GP.gozBaslatSonrasi(2, acikVeri);
  esit(kap.querySelectorAll("button").filter(b => b.textContent === "Göz seç").length, 1, "atama hatasında tek Göz seç");

  // Bekleyen çevrimdışı işte göz seçimi kapalı
  await GP.gozPanelVerisi({
    ...acikVeri,
    sira: [{ id: 99, sira_no: 25, durum: "sirada", konum: 1, kg: 700, gecici: true }],
    goz: { ...acikVeri.goz, atama: [] },
  });
  check(kap.textContent.includes("Bekleyen çevrimdışı işte göz seçimi kapalı."), "bekleyen çevrimdışı işte göz seçimi kapalı");
  check(kap.querySelectorAll(".goz-kart").every((k) => !k.classList.contains("goz-secili")), "çevrimdışı işte hiçbir göz Seçildi olmaz");

  // Kapatınca temizlenir
  await GP.gozPanelVerisi({ simdi: T0, ayar: {}, sira: [] });
  esit(kap.hidden, true, "ayar kapatılınca panel tekrar gizlenir");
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

// ================================================================ 5) Statik sınırlar (CSP, yasaklı sözcükler, sw.js zs-103, bir satıra bir ifade)
{
  const gozHesapKaynak = readFileSync(join(jsDir, "gozHesap.js"), "utf8");
  const gozPanelKaynak = readFileSync(join(jsDir, "gozPanel.js"), "utf8");
  const panelCssKaynak = readFileSync(join(yagDir, "panel.css"), "utf8");
  const swKaynak = readFileSync(join(yagDir, "sw.js"), "utf8");

  check(!/\.style\b|style=|innerHTML|outerHTML|insertAdjacentHTML/.test(gozHesapKaynak + gozPanelKaynak), "yeni JS dosyalarında satır içi stil ve innerHTML yok");
  const yasakSozler = /sıcaklık|sicaklik|\brpm\b|sensör|sensor|canlı veri|canli veri|dekantör|dekantor/i;
  check(!yasakSozler.test(gozHesapKaynak + gozPanelKaynak), "yasaklı terimler (sıcaklık, RPM, sensör, canlı veri, dekantör) yazılmadı");

  check(swKaynak.includes('const SURUM = "zs-103";'), "sw.js sürüm numarası zs-103 değişmedi");
  check(swKaynak.includes('"/yaghane/js/gozHesap.js"') && swKaynak.includes('"/yaghane/js/gozPanel.js"'), "yeni JS dosyaları sw.js listesinde");
  check(panelCssKaynak.includes("html.yeni-panel .goz-izgara"), "panel.css göz kuralları html.yeni-panel ile başlar");
}

console.log((bad ? "FAIL " + bad + "/" : "PASS ") + (n - bad) + "/" + n + " YD65 makine göz paneli (web)");
process.exit(bad ? 1 : 0);
