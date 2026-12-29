// YD3 web testleri: tek etiket, üç istasyon.
// Saf hesaplar (okutmaHesap.js) sabit örneklerle; havuzcu istasyon ekranı (istasyon.js) ve ofis okutma/ödeme bekliyor
// (ofisIstasyon.js) küçük bir sahte DOM üzerinde; 58 mm etiket satırları (fis.js); kaynak denetimleri (# parçasının
// sunucuya gitmemesi, CSP, sw.js). Kamera ve Wake Lock bu ortamda yok: kod kutusu yolu sınanır.
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const web = join(root, "web/sira");
const yag = join(web, "yaghane");
const js = join(yag, "js");
const yukle = (d) => import(pathToFileURL(join(js, d)).href);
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
  check(JSON.stringify(a) === JSON.stringify(b), m + ": " + JSON.stringify(a) + " beklenen " + JSON.stringify(b));
}

// ---------------------------------------------------------------- küçük sahte DOM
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
    this.checked = false;
    this.oznitelik = {};
    this.dinleyici = {};
    this.classList = new SinifListesi(this);
    this.dataset = {};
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
  after(...a) {
    const u = this.parentNode;
    u._koy(u.children.indexOf(this) + 1, a);
  }
  insertBefore(yeni, ref) {
    this._koy(this.children.indexOf(ref), [yeni]);
  }
  remove() {
    const u = this.parentNode;
    if (u) {
      u.children.splice(u.children.indexOf(this), 1);
    }
    this.parentNode = null;
  }
  setAttribute(a, d) {
    this.oznitelik[a] = String(d);
  }
  getAttribute(a) {
    return this.oznitelik[a] === undefined ? null : this.oznitelik[a];
  }
  addEventListener(tur, f) {
    (this.dinleyici[tur] = this.dinleyici[tur] || []).push(f);
  }
  tetikle(tur) {
    (this.dinleyici[tur] || []).forEach((f) => f({ preventDefault() {}, target: this }));
  }
  tikla() {
    this.tetikle("click");
  }
  focus() {
    globalThis.document.activeElement = this;
  }
  closest() {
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
function domKur() {
  const html = new Oge("html");
  const body = new Oge("body");
  html.append(body);
  const belgeDinleyici = {};
  globalThis.document = {
    documentElement: html,
    body,
    activeElement: null,
    visibilityState: "visible",
    createElement: (e) => new Oge(e),
    createTextNode: (t) => Object.assign(new Oge("#text"), { metin: t }),
    getElementById: (id) => html.tumu().find((x) => x.id === id) || null,
    querySelector: (sec) => html.querySelector(sec),
    querySelectorAll: (sec) => html.querySelectorAll(sec),
    addEventListener: (tur, f) => (belgeDinleyici[tur] = f),
  };
  globalThis.window = { addEventListener() {}, location: { origin: "https://sira.zeytindefteri.tr", hash: "" } };
  return { html, body };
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
const bozukDepo = {
  getItem() {
    throw new Error("erişilemez");
  },
  setItem() {
    throw new Error("erişilemez");
  },
};

const H = await yukle("okutmaHesap.js");
const F = await yukle("fis.js");
const SH = await yukle("smsHesap.js");

const TOKEN = "AbCdEfGhIjKlMnOpQrStUv";
const GUN = "2026-12-12";
function satir(id, durum, ek = {}) {
  return { id, gun: GUN, sira_no: id, konum: id, kod: String(1000 + id), token: "T" + String(id).padStart(21, "0"), kg: 400, durum, yag_kg: null, teslim: null, ...ek };
}

// ---------------------------------------------------------------- 1) Okutulan metnin çözümü (# parçası atılır)
{
  esit(H.okutulanCoz("https://sira.zeytindefteri.tr/s/" + TOKEN + "#l=GizliListeAnahtari"), { tur: "token", token: TOKEN }, "QR linki (/s/ + #l=) → yalnız token");
  esit(H.okutulanCoz("https://sira.zeytindefteri.tr/" + TOKEN), { tur: "token", token: TOKEN }, "SMS / havuzcu linki (/token)");
  esit(H.okutulanCoz(TOKEN + "\n"), { tur: "token", token: TOKEN }, "çıplak token + USB okuyucu satır sonu");
  esit(H.okutulanCoz("  4821 \r\n"), { tur: "kod", kod: "4821" }, "4 haneli kod (boşluklu)");
  esit(H.okutulanCoz("https://sira.zeytindefteri.tr/s/" + TOKEN + "?x=1#l=a"), { tur: "token", token: TOKEN }, "sorgu ve # parçası atılır");
  for (const kotu of ["", "123", "12345", "abcd", "https://sira.zeytindefteri.tr/bul", "#l=" + TOKEN, null, 42]) {
    esit(H.okutulanCoz(kotu), null, "çözülemeyen girdi: " + JSON.stringify(kotu));
  }
  const sonuc = JSON.stringify(H.okutulanCoz("https://x/s/" + TOKEN + "#l=GIZLI"));
  check(!sonuc.includes("GIZLI") && !sonuc.includes("#"), "çözüm sonucunda # parçası yok");
}

// ---------------------------------------------------------------- 2) Eşleştirme ve kararlar
{
  const liste = [satir(21, "sirada"), satir(22, "isleniyor", { havuz_no: 2, goz_no: 3 }), satir(23, "sirada"), satir(24, "bitti", { yag_kg: 60 }), satir(25, "iptal")];
  esit(H.satirBul(liste, { tur: "kod", kod: "1023" }, GUN).id, 23, "kodla eşleşme");
  esit(H.satirBul(liste, { tur: "token", token: liste[0].token }, GUN).id, 21, "tokenla eşleşme");
  esit(H.satirBul(liste, { tur: "kod", kod: "9999" }, GUN), null, "olmayan kod");
  const dunden = [{ ...satir(5, "sirada"), gun: "2026-12-11", kod: "1023" }, satir(23, "sirada")];
  esit(H.satirBul(dunden, { tur: "kod", kod: "1023" }, GUN).id, 23, "aynı kod: önce bugünün satırı");
  esit(H.satirBul([{ ...satir(5, "sirada"), gun: "2026-12-11", kod: "1023" }], { tur: "kod", kod: "1023" }, GUN).id, 5, "bugün yoksa dünden kalan aktif satır");
  esit(H.satirBul([satir(25, "iptal")], { tur: "kod", kod: "1025" }, GUN), null, "iptal satır kodla bulunmaz");

  const k23 = H.havuzKarari(liste, liste[2]);
  esit([k23.tur, k23.onunde.map((s) => s.sira_no)], ["baslat", [21]], "havuz: önünde bekleyen var");
  esit(H.onundeUyarisi(liste[2], k23.onunde), "Önünde 1 kişi var (ilk sıra: 21). Yine de 23 numarayı başlatayım mı?", "önünde bekleyen uyarısı");
  esit(H.onundeUyarisi(satir(30, "sirada"), [satir(21, "sirada"), satir(23, "sirada")]), "Önünde 2 kişi var (ilk sıra: 21). Yine de 30 numarayı başlatayım mı?", "birden çok bekleyen");
  esit(H.havuzKarari(liste, liste[0]).onunde.length, 0, "havuz: baştaki satır");
  esit(["isleniyor", "bitti", "iptal"].map((d) => H.havuzKarari(liste, satir(9, d)).tur), ["zaten_islemde", "zaten_bitti", "iptal"], "havuz: çift okutma kararları");
  esit(H.havuzKarari(liste, null).tur, "yok", "havuz: bulunamadı");

  esit(H.dolumKarari(liste[1]).tur, "bitir", "dolum: işleniyor → bitir");
  esit(H.dolumKarari(liste[0]).tur, "havuzsuz", "dolum: sırada → havuza okutulmamış uyarısı");
  esit(H.dolumKarari(liste[3]), { tur: "duzelt", mevcut: 60 }, "dolum: bitti → mevcut yağ gösterilir");
  esit(H.dolumKarari(satir(9, "bitti", { yag_kg: 50, teslim: 1 })).tur, "teslim_edildi", "dolum: teslim edilmiş");
  esit(H.dolumKarari(liste[4]).tur, "iptal", "dolum: iptal");
  esit(H.dolumIslemleri(liste[0], 63.5).map((x) => [x.tur, x.yol, x.govde]), [
    ["baslat", "/api/yaghane/sira/21/baslat", {}],
    ["bitti", "/api/yaghane/sira/21/bitti", { yag_kg: 63.5 }],
  ], "dolum: sırada → başlat + bitti (sıra korunur)");
  esit(H.dolumIslemleri(liste[1], 63.5).map((x) => x.tur), ["bitti"], "dolum: işleniyor → tek bitti (yağla)");
  esit(H.dolumIslemleri(liste[3], 61).map((x) => [x.tur, x.govde]), [["yag", { yag_kg: 61 }]], "dolum: bitti → yağ düzeltme");

  let m = "";
  for (const t of ["0", "6", "3", ",", "5", "7", "9", ","]) {
    m = H.tusEkle(m, t);
  }
  esit(m, "63,57", "tuş takımı: baştaki 0 düşer, virgülden sonra 2 hane, tek virgül");
  esit([H.tusEkle("63,57", "⌫"), H.tusEkle("", ","), H.tusEkle("1234567", "8")], ["63,5", "0,", "1234567"], "tuş takımı: sil, boşta virgül, uzunluk sınırı");
  esit([H.yagOku("63,5", 400), H.yagOku("0", 400), H.yagOku("401", 400), H.yagOku("", 400)], [63.5, null, null, null], "yağ okuma ve sınırlar");

  const odeme = H.odemeBekleyenler([
    // YD19.3: bitis gerçek an (bitiş günü = GUN); önce biten önde.
    satir(1, "bitti", { yag_kg: 50, bitis: Date.parse(GUN + "T10:20:00+03:00") }),
    satir(2, "bitti", { yag_kg: 40, bitis: Date.parse(GUN + "T10:10:00+03:00") }),
    satir(3, "bitti", { yag_kg: null }),
    satir(4, "bitti", { yag_kg: 30, teslim: 5 }),
    { ...satir(5, "bitti", { yag_kg: 30 }), gun: "2026-12-11" },
    satir(6, "isleniyor"),
  ], GUN);
  esit(odeme.map((s) => s.id), [2, 1], "ödeme bekliyor: bugün, yağ yazılmış, teslim boş; önce biten önde");

  esit([H.yerYazisi({ havuz_no: 2, goz_no: 3 }), H.yerYazisi({ havuz_no: 1 }), H.yerYazisi({}), H.yerYazisi(null)], ["Havuz 2 · Göz 3", "Havuz 1", "", ""], "panel havuz/göz yazısı");
  esit([H.tvYerYazisi({ havuz_no: 2, goz_no: 3 }), H.tvYerYazisi({ goz_no: 3 })], ["Havuz 2", ""], "TV: yalnız havuz numarası");
}

// ---------------------------------------------------------------- 3) Cihaz ayarları: varsayılan Liste
{
  const acik = { istasyon: { acik: true, havuz_sayisi: 3, goz_sayisi: 0 } };
  const kapali = { istasyon: { acik: false } };
  esit(H.istasyonOku(bellekDepo(), acik), "liste", "istasyon: kayıt yokken Liste");
  esit(H.istasyonOku(bellekDepo({ zd_istasyon: "dolum" }), acik), "dolum", "istasyon: kayıtlı Dolum");
  esit(H.istasyonOku(bellekDepo({ zd_istasyon: "bozuk" }), acik), "liste", "istasyon: bozuk kayıt → Liste");
  esit(H.istasyonOku(bozukDepo, acik), "liste", "istasyon: depo erişilemez → Liste");
  esit(H.istasyonOku(bellekDepo({ zd_istasyon: "havuz" }), kapali), "liste", "istasyon: ayar kapalıyken kayıt yok sayılır");
  esit(H.istasyonOku(bellekDepo({ zd_istasyon: "havuz" }), {}), "liste", "istasyon: göç yokken (alan yok) Liste");
  esit(H.istasyonYaz(bozukDepo, "havuz"), false, "istasyon: yazılamayan depoda hata fırlamaz");
  check(H.ISTASYON_ANAHTARI.startsWith("zd_") && H.HAVUZ_ANAHTARI.startsWith("zd_"), "cihaz ayarı zd_ önekli (kişisel veri değil, çıkışta silinmez)");
  esit([H.havuzOku(bellekDepo(), 1), H.havuzOku(bellekDepo(), 3), H.havuzOku(bellekDepo({ zd_istasyon_havuz: "2" }), 3), H.havuzOku(bellekDepo({ zd_istasyon_havuz: "4" }), 3), H.havuzOku(bellekDepo({ zd_istasyon_havuz: "sor" }), 3)], [1, null, 2, null, "sor"], "tablet havuzu");
  esit(H.yerAdimlari({ istasyon: { havuz_sayisi: 1, goz_sayisi: 0 } }, 1), { havuz: false, goz: false }, "tek havuz, göz kapalı: seçim adımı yok");
  esit(H.yerAdimlari({ istasyon: { havuz_sayisi: 3, goz_sayisi: 4 } }, 2), { havuz: false, goz: true }, "tablet havuzu sabit, göz açık");
  esit(H.yerAdimlari({ istasyon: { havuz_sayisi: 3, goz_sayisi: 0 } }, "sor"), { havuz: true, goz: false }, "her okutmada sor");
}

// ---------------------------------------------------------------- 4) 58 mm etiket
{
  const b = { fabrika: "Örnek Yağhane", kisaAd: "ortahan", siraNo: 23, kod: "4821", zaman: Date.parse("2026-12-12T08:05:00Z"), ad: "Ayşe  Nur Demir", link: "https://sira.zeytindefteri.tr/s/" + TOKEN + "#l=abc" };
  const s = F.etiketSatirlari(b);
  esit(s.map((x) => x.tur), ["etiket-ad", "etiket-no", "etiket-kod", "qr", "etiket-alt"], "etiket satır sırası: ad en üstte");
  esit(s[0].metin, "Ayşe Nur Demir", "tam ad soyad (kısaltılmaz)");
  esit([s[1].metin, s[2].metin], ["23", "Kod 4821"], "sıra no ve kod");
  check(s[4].metin.includes("12.12.2026") && s[4].metin.includes("11:05") && s[4].metin.includes("ortahan"), "tarih-saat ve fabrika kısa adı: " + s[4].metin);
  const metin = s.map((x) => x.metin).join("\n");
  for (const yasak of ["Play Store", "Zeytin Defteri uygulamasıyla", "/bul", "TELEFONDAN TAKİP", "kamerasını", "Son 2 hane", "Ücretsiz"]) {
    check(!metin.includes(yasak), "etikette tanıtım/uzun not yok: " + yasak);
  }
  esit(F.etiketSatirlari({ ...b, ad: "" }).map((x) => x.tur)[0], "etiket-no", "ad yoksa ad satırı yok");
  esit(F.etiketSatirlari({ ...b, link: "" }).some((x) => x.tur === "qr"), false, "link yoksa QR yok");
  esit([F.etiketAdSinifi("Ali Kaya"), F.etiketAdSinifi("Ayşe Nur Demirkıran"), F.etiketAdSinifi("Mehmet Ali Hüseyinoğlu Karaca")], ["etiket-ad", "etiket-ad etiket-ad-orta", "etiket-ad etiket-ad-uzun"], "uzun ad küçülür, kısaltılmaz");
  check(F.ETIKET_SAYFASI.includes("size: 58mm 60mm"), "etiket sayfası 58 × 60 mm (kesik etikete sığar, ruloda tek sayfa)");
  const css = oku(web, "stil.css");
  check(/\.fis-alan\.etiket \.fis-qr \{ width: 38mm; height: 38mm;/.test(css), "QR en az 38 mm");
  check(/\.fis-alan\.etiket \{ width: 48mm;/.test(css), "etiket basılabilir alanı 48 mm");
  check(/@page \{ size: 58mm 120mm; margin: 0; \}/.test(css), "bugünkü fişin sabit sayfa kuralı değişmedi");
  const fis = oku(js, "fis.js");
  check(!/fetch|api\(|XMLHttpRequest|sendBeacon/.test(fis), "etiket/fiş sunucuya bir şey göndermez");
  const bugunku = F.fisSatirlari({ ...b, kap: "kasa", kasa: 4, kg: 400 }).map((x) => x.metin).join("\n");
  check(bugunku.includes("Play Store") && bugunku.includes("/bul"), "bugünkü sıra fişi aynen (tanıtım satırları duruyor)");
}

// ---------------------------------------------------------------- 5) Havuzcu istasyon ekranı (sahte DOM)
const { istasyonKur, eskiHavuzListesiniSil } = await yukle("istasyon.js");
function havuzcuDom() {
  const { html, body } = domKur();
  const main = new Oge("main");
  const ust = new Oge("div");
  ust.className = "ust";
  const mesajlar = new Oge("div");
  mesajlar.id = "mesajlar";
  main.append(ust, mesajlar);
  const fisAlan = new Oge("div");
  fisAlan.id = "fis-alan";
  body.append(main, fisAlan);
  return { html, body, main };
}
function kurulum(ayar, depo, liste, yenile, ek = {}) {
  const dom = havuzcuDom();
  const islemler = [];
  const veri = { gun: GUN, ayar, sira: liste, yaghane: { kisa_ad: "ortahan" } };
  const ist = istasyonKur({
    yenile,
    depo,
    veri: () => veri,
    liste: () => liste,
    adOf: async () => "",
    ...ek,
    islem: (tur, id, yol, govde) => islemler.push({ tur, id, yol, govde }),
    yagBirimi: () => "litre",
    mesaj: () => {},
  });
  return { ...dom, ist, islemler, veri };
}
function okut(metin) {
  let giris = document.querySelector(".okutma-giris");
  if (!giris) {
    const ac = dugmeBul("Fiş okut ya da kod yaz");
    if (ac) {
      ac.tikla();
      giris = document.querySelector(".okutma-giris");
    }
  }
  giris.value = metin;
  giris.parentNode.tetikle("submit");
}
function dugmeBul(metin) {
  return document.getElementById("istasyon").tumu().find((o) => o.tagName === "BUTTON" && o.textContent.startsWith(metin)) || null;
}
{
  const eski = bellekDepo({ zs_son_liste: JSON.stringify({ cihaz: { rol: "havuz" }, ayar: { ucret_kg: 9 } }) });
  eskiHavuzListesiniSil(eski, "havuz");
  esit(eski.getItem("zs_son_liste"), null, "geniş liste çevrimdışı açılmaz");
  const dar = JSON.stringify({ havuz_bicim: 1, cihaz: { rol: "havuz" } });
  eski.setItem("zs_son_liste", dar);
  eskiHavuzListesiniSil(eski, "havuz");
  esit(eski.getItem("zs_son_liste"), dar, "dar liste çevrimdışı korunur");
  for (const rol of ["ofis", "kantar", "dolum", "tv", null]) {
    eski.setItem("zs_son_liste", "dokunma");
    eskiHavuzListesiniSil(eski, rol);
    esit(eski.getItem("zs_son_liste"), "dokunma", "diğer önbellekler korunur");
  }
  const liste = [satir(11, "sirada"), satir(12, "sirada", { kap: "cuval", kasa: 15 })];
  for (const anahtarli of [false, true]) {
    const k = kurulum({}, bellekDepo(), liste, null, {
      adOf: async () => anahtarli ? "Örnek" : "",
      yerOf: async () => "Deneme",
      plakaOf: async () => "00 XX 000",
    });
    k.veri.cihaz = { rol: "havuz", anahtarli };
    k.ist.ciz();
    okut("https://sira.zeytindefteri.tr/s/" + liste[1].token);
    const ekran = document.getElementById("istasyon");
    const dogrula = async () => {
      await new Promise(coz => setImmediate(coz));
      const metin = ekran.textContent;
      if (anahtarli) {
        check(["Örnek", "15 çuval", "400 kg", "Deneme", "00 XX 000", "Sıra 12"].every(x => metin.includes(x)), "isimli havuz özeti");
      } else {
        check(metin.includes("Sıra 12") && metin.includes("İsimler için patrondan yeni davet isteyin."), "eski cihaz yönlendirmesi");
      }
    };
    await dogrula();
    dugmeBul("Evet, başlat").tikla();
    await dogrula();
    dugmeBul("Geri al").tikla();
    await dogrula();
    esit(k.islemler.map(i => i.tur), ["baslat", "geri"], "fişle başlat ve geri al");
    dugmeBul("Tamam").tikla();
  }
}
{
  // Ayar kapalıyken (ve göç yokken) DOM'a hiçbir şey eklenmez: bugünkü ekran.
  for (const [ayar, ad] of [[{ istasyon: { goc: true, acik: false } }, "ayar kapalı"], [{}, "göç yok"]]) {
    const k = kurulum(ayar, bellekDepo({ zd_istasyon: "havuz" }), []);
    const once = k.html.tumu().length;
    k.ist.ciz();
    esit(k.html.tumu().length, once, ad + ": havuzcu DOM'u değişmez");
    esit([document.getElementById("istasyon"), document.getElementById("istasyon-sec")], [null, null], ad + ": seçici ve istasyon yok");
    check(!k.body.classList.contains("istasyon-acik"), ad + ": tam ekran yok");
  }
  // Açık, kayıt yok: seçici görünür, Liste seçili, liste ekranı aynen (istasyon gizli).
  const ayar = { istasyon: { goc: true, acik: true, havuz_sayisi: 1, goz_sayisi: 0 } };
  const liste = [satir(21, "sirada"), satir(22, "isleniyor"), satir(23, "sirada"), satir(24, "bitti", { yag_kg: 60 })];
  {
    let okuma = 0;
    let cevap;
    const yenile = () => {
      okuma++;
      return new Promise(coz => {
        cevap = coz;
      });
    };
    const ak = kurulum({ istasyon: { ...ayar.istasyon, goz_sayisi: 8 } }, bellekDepo({ zd_istasyon: "havuz" }), liste, yenile);
    ak.veri.goz = { akis: true };
    ak.ist.ciz();
    okut("1021");
    esit(okuma, 0, "yeni mal için yenileme beklenmez");
    esit(ak.islemler.map(x => x.govde), [{}], "Malaksör açıkken göz sorulmaz");
    check(document.getElementById("istasyon").textContent.includes("Sıra 21 · Havuzda"), "Havuz onayı");
    dugmeBul("Sonraki").tikla();
    for (const asama of ["havuzda", "malaksorde"]) {
      liste[1].asama = asama === "havuzda" ? "malaksorde" : "havuzda";
      okut("1022");
      check(!dugmeBul("Tamam"), "eski aşama yenileme öncesi gösterilmez");
      cevap({ ...ak.veri, sira: [{ ...liste[1], asama }] });
      await new Promise(coz => setImmediate(coz));
      const metin = asama === "havuzda" ? "zaten havuzda" : "zaten malaksörde";
      check(document.getElementById("istasyon").textContent.includes(metin), metin);
      dugmeBul("Tamam").tikla();
    }
    okut("1022");
    cevap(null);
    await new Promise(coz => setImmediate(coz));
    esit(document.querySelector(".istasyon-bilgi").textContent, "zaten işlemde", "yenileme başarısız");
    esit(okuma, 3, "her çift okutmada tek yenileme");
    dugmeBul("Tamam").tikla();
  }

  const k = kurulum(ayar, bellekDepo(), liste);
  k.ist.ciz();
  const sec = document.getElementById("istasyon-sec");
  check(sec && !sec.classList.contains("gizli"), "açıkken seçici görünür");
  const basili = sec.tumu().filter((o) => o.getAttribute("aria-pressed") === "true").map((o) => o.textContent);
  esit(basili, ["Liste"], "varsayılan seçim Liste");
  check(document.getElementById("istasyon").classList.contains("gizli"), "Liste'de istasyon ekranı gizli (bugünkü liste)");
  esit(k.main.children[1].id, "istasyon-sec", "seçici başlığın hemen altında");
  // Havuz moduna geç: isimli canlı liste (ekran klavyesi açacak input yok), Fiş okut → başlat
  sec.tumu().find((o) => o.textContent === "Havuz").tikla();
  check(!document.getElementById("istasyon").classList.contains("gizli") && k.body.classList.contains("istasyon-acik"), "Havuz: tam ekran açılır");
  check(Boolean(document.getElementById("havuz-okut-ac")) && !document.querySelector(".okutma-giris"), "Havuz: canlı liste ile açılır, otomatik input yok");
  okut("1021");
  esit(k.islemler.map((x) => [x.tur, x.id, x.govde]), [["baslat", 21, {}]], "havuz: kodla okut → mevcut başlat (tek havuz, göz kapalı: seçim yok)");
  check(document.getElementById("istasyon").textContent.includes("Sıra 21 — işleme alındı"), "büyük yeşil kart");
  dugmeBul("Geri al").tikla();
  esit(k.islemler.slice(1).map((x) => [x.tur, x.id, x.govde]), [["geri", 21, { beklenen: "isleniyor" }]], "5 sn Geri al = mevcut geri (beklenen işleniyor)");

  // Çift okutma: zaten işlemde → hiçbir şey gönderilmez
  k.islemler.length = 0;
  dugmeBul("Tamam").tikla();
  okut("https://sira.zeytindefteri.tr/s/" + liste[1].token + "#l=GIZLI");
  esit(k.islemler.length, 0, "zaten işlemde: işlem yok");
  check(document.getElementById("istasyon").textContent.includes("zaten işlemde"), "zaten işlemde uyarısı");
  dugmeBul("Tamam").tikla();
  okut("1024");
  check(document.getElementById("istasyon").textContent.includes("zaten bitti") && k.islemler.length === 0, "zaten bitti: işlem yok");
  dugmeBul("Tamam").tikla();

  // Önünde bekleyen: sorar, onaylanınca başlar
  okut("1023");
  check(document.getElementById("istasyon").textContent.includes("Önünde 1 kişi var (ilk sıra: 21). Yine de 23 numarayı başlatayım mı?"), "önünde bekleyen uyarısı");
  esit(k.islemler.length, 0, "onaysız başlamaz");
  dugmeBul("Evet, başlat").tikla();
  esit(k.islemler.map((x) => [x.tur, x.id]), [["baslat", 23]], "onaylanınca başlar (engelleme yok)");
  dugmeBul("Sonraki").tikla();
  okut("9999");
  check(document.getElementById("istasyon").textContent.includes("bugünkü sırada yok"), "olmayan kod uyarısı");
}
{
  // Birden çok havuz + göz: tablet bir kez sorar, hatırlar; göz düğmeleri
  const ayar = { istasyon: { goc: true, acik: true, havuz_sayisi: 3, goz_sayisi: 4 } };
  const depo = bellekDepo({ zd_istasyon: "havuz" });
  const k = kurulum(ayar, depo, [satir(31, "sirada")]);
  k.ist.ciz();
  check(document.getElementById("istasyon").textContent.includes("Bu tablet hangi havuzda?"), "birden çok havuzda tablet bir kez sorar");
  dugmeBul("Havuz 2").tikla();
  esit(depo.getItem("zd_istasyon_havuz"), "2", "tablet havuzu hatırlanır");
  okut("1031");
  check(document.getElementById("istasyon").textContent.includes("Hangi malaksör gözü?"), "göz açıkken göz düğmeleri");
  dugmeBul("Göz 3").tikla();
  esit(k.islemler.map((x) => [x.tur, x.govde]), [["baslat", { havuz_no: 2, goz_no: 3 }]], "başlat havuz 2 göz 3");
  check(document.getElementById("istasyon").textContent.includes("Havuz 2 · Göz 3"), "kartta havuz/göz");
}
{
  // Her okutmada sor
  const ayar = { istasyon: { goc: true, acik: true, havuz_sayisi: 2, goz_sayisi: 0 } };
  const k = kurulum(ayar, bellekDepo({ zd_istasyon: "havuz", zd_istasyon_havuz: "sor" }), [satir(41, "sirada")]);
  k.ist.ciz();
  okut("1041");
  check(document.getElementById("istasyon").textContent.includes("Hangi havuz?"), "her okutmada havuz sorulur");
  dugmeBul("Havuz 1").tikla();
  esit(k.islemler.map((x) => [x.tur, x.govde]), [["baslat", { havuz_no: 1 }]], "seçilen havuzla başlat");
}
{
  // Dolum: işleniyor → tuş takımı → bitti(yağ); sırada → uyarı; bitti → mevcut değer ve yag
  const ayar = { istasyon: { goc: true, acik: true, havuz_sayisi: 1, goz_sayisi: 0 } };
  const liste = [satir(51, "isleniyor"), satir(52, "sirada"), satir(53, "bitti", { yag_kg: 70.5 })];
  const k = kurulum(ayar, bellekDepo({ zd_istasyon: "dolum" }), liste);
  k.ist.ciz();
  check(document.getElementById("istasyon").textContent.includes("Dolum istasyonu"), "dolum ekranı");
  check(Boolean(document.querySelector(".okutma-giris")), "dolum: doğrudan okutma kutusu açılır");
  okut("1051");
  const ekran = document.getElementById("istasyon");
  check(ekran.textContent.includes("Sıra 51") && ekran.textContent.includes("Kod 1051"), "dolum kartı: sıra ve kod");
  for (const t of ["6", "3", ",", "5"]) {
    ekran.tumu().find((o) => o.tagName === "BUTTON" && o.textContent === t).tikla();
  }
  check(ekran.textContent.includes("63,5 litre"), "tuş takımı göstergesi ve birim (yag_birimi)");
  dugmeBul("Onayla").tikla();
  esit(k.islemler.map((x) => [x.tur, x.id, x.govde]), [["bitti", 51, { yag_kg: 63.5 }]], "dolum onayı: tek bitti (yağla)");
  dugmeBul("Tamam").tikla();
  k.islemler.length = 0;
  okut("1052");
  check(document.getElementById("istasyon").textContent.includes("havuza okutulmamış, yine de bitireyim mi?"), "sırada: havuza okutulmamış uyarısı");
  dugmeBul("Evet, devam").tikla();
  for (const t of ["6", "0"]) {
    document.getElementById("istasyon").tumu().find((o) => o.tagName === "BUTTON" && o.textContent === t).tikla();
  }
  dugmeBul("Onayla").tikla();
  esit(k.islemler.map((x) => [x.tur, x.id]), [["baslat", 52], ["bitti", 52]], "sırada: başlat + bitti sırayla kuyruğa");
  dugmeBul("Tamam").tikla();
  k.islemler.length = 0;
  okut("1053");
  check(document.getElementById("istasyon").textContent.includes("Yağı zaten yazılmış (70,5 litre)") && document.getElementById("istasyon").textContent.includes("SMS yeniden gitmez"), "bitti: mevcut değer gösterilir");
  check(document.getElementById("istasyon").textContent.includes("70,5 litre"), "mevcut değer tuş takımında hazır");
  dugmeBul("Onayla").tikla();
  esit(k.islemler.map((x) => [x.tur, x.govde]), [["yag", { yag_kg: 70.5 }]], "bitti: düzeltme mevcut yag ucuyla");
  // Hatalı yağ: işlem yok
  dugmeBul("Tamam").tikla();
  k.islemler.length = 0;
  okut("1051");
  dugmeBul("Onayla").tikla();
  esit(k.islemler.length, 0, "yağ girilmeden onay yok");
  check(document.getElementById("istasyon-hata").textContent.includes("0 olamaz"), "yağ sınır uyarısı");
  // Liste'ye dönünce tam ekran kapanır
  document.getElementById("istasyon").tumu().find((o) => o.textContent === "Liste").tikla();
  check(document.getElementById("istasyon").classList.contains("gizli") && !k.body.classList.contains("istasyon-acik"), "Liste'ye dönünce bugünkü ekran");
}

// ---------------------------------------------------------------- 6) Ofis: ayar kartı, okutma, ödeme bekliyor
const { ofisIstasyonBagla } = await yukle("ofisIstasyon.js");
function ofisDom() {
  const { html, body } = domKur();
  const main = new Oge("main");
  const baslik = new Oge("div");
  baslik.className = "sira-baslik";
  const ayarlar = new Oge("div");
  ayarlar.className = "ayarlar";
  const form = new Oge("form");
  form.id = "ayar-form";
  ayarlar.append(form);
  main.append(baslik, ayarlar);
  body.append(main);
  return { html, body, main };
}
{
  // YD19.3: bitis gerçek an (bitiş günü = GUN).
  const liste = [satir(61, "bitti", { yag_kg: 50, bitis: Date.parse(GUN + "T09:02:00+03:00") }), satir(62, "isleniyor"), satir(63, "bitti", { yag_kg: 40, bitis: Date.parse(GUN + "T09:01:00+03:00") }), satir(64, "bitti", { yag_kg: 40, teslim: 9 })];
  for (const [ayar, ad] of [[{}, "göç yok"]]) {
    const dom = ofisDom();
    const once = dom.html.tumu().length;
    const o = ofisIstasyonBagla({ veri: () => ({ gun: GUN, ayar, sira: liste }), adOf: async () => "", teslimEt() {}, mesaj() {}, yukle: async () => {} });
    await o.ciz();
    esit(dom.html.tumu().length, once, ad + ": ofis DOM'u değişmez");
  }
  const dom = ofisDom();
  const veri = { gun: GUN, ayar: { istasyon: { goc: true, acik: false, havuz_sayisi: 1, goz_sayisi: 0, fis_turu: "fis" } }, sira: liste };
  const teslimler = [];
  const mesajlar = [];
  const o = ofisIstasyonBagla({ veri: () => veri, adOf: async (s) => (s.id === 61 ? "Ali Kaya" : ""), teslimEt: (s) => teslimler.push(s.id), mesaj: (m, t) => mesajlar.push([m, t]), yukle: async () => {} });
  await o.ciz();
  check(document.getElementById("istasyon-kart") !== null, "göç var, akış kapalı: yalnız ayar kartı");
  esit(document.getElementById("ofis-okutma"), null, "akış kapalı: okutma bölümü yok");
  esit([document.getElementById("ist-acik").checked, document.getElementById("ist-fis").value], [false, "fis"], "kart varsayılanları");
  veri.ayar.istasyon.goz_sayisi = 6;
  veri.goz = { akis: true };
  await o.ciz();
  check(document.getElementById("ist-goz").hidden && !document.getElementById("ist-goz-not").hidden, "eski göz seçimi gizli");
  delete veri.goz;
  await o.ciz();
  esit(document.getElementById("ist-goz").value, "6", "eski göz sayısı korunur");
  veri.ayar.istasyon.acik = true;
  await o.ciz();
  const bolum = document.getElementById("ofis-okutma");
  check(bolum && !bolum.classList.contains("gizli"), "akış açık: okutma ve ödeme bekliyor görünür");
  // YD17.1 (K3): Bugünkü sıra sayfanın en üstünde; ofis-okutma Bugünkü sıra başlığının/tablosunun altında yer alır.
  esit(dom.main.children[1].id, "ofis-okutma", "bölüm Bugünkü sıra başlığının altında");
  const satirlar = bolum.querySelectorAll("li").map((x) => x.textContent);
  esit(satirlar.length, 2, "ödeme bekliyor: iki satır");
  check(satirlar[0].startsWith("Sıra 63") && satirlar[1].includes("Ali Kaya"), "önce biten önde; ad yalnız çözülmüşse: " + JSON.stringify(satirlar));
  okut("1061\n");
  esit(teslimler, [61], "ofiste etiket okutma → mevcut teslim akışı");
  okut("https://sira.zeytindefteri.tr/s/" + liste[1].token + "#l=GIZLI");
  esit(teslimler, [61], "işleniyor satır teslim edilmez");
  check(mesajlar[mesajlar.length - 1][0].includes("henüz bitmedi"), "henüz bitmedi uyarısı");
  okut("1064");
  check(teslimler.length === 1 && mesajlar[mesajlar.length - 1][0].includes("zaten teslim"), "teslim edilmiş satır uyarısı");
  bolum.querySelectorAll("button").find((b) => b.textContent === "Teslim / ödeme").tikla();
  esit(teslimler, [61, 63], "listeden seçim de mevcut teslim akışını açar");
  check(!JSON.stringify(mesajlar).includes("GIZLI"), "# parçası mesajlara yazılmaz");
  veri.ayar.istasyon.acik = false;
  await o.ciz();
  check(bolum.classList.contains("gizli"), "akış kapanınca bölüm gizlenir");
}

// ---------------------------------------------------------------- 7) SMS türleri (ofis yeni müşteri kaydı)
{
  esit(SH.smsKayitTurleri({ sms: { acik: true } }), ["SIRA_YAKLASTI", "SIKIM_BITTI"], "istasyon SMS'leri kapalıyken bugünkü iki tür");
  esit(SH.smsKayitTurleri({ sms: { acik: true, kayit_acik: true, isleme_acik: true } }), ["SIRA_YAKLASTI", "SIKIM_BITTI", "KAYIT_ALINDI", "ISLEME_BASLADI"], "açık istasyon türleri eklenir");
  esit(SH.smsKayitTurleri(null), ["SIRA_YAKLASTI", "SIKIM_BITTI"], "veri yokken bugünkü türler");
}

// ---------------------------------------------------------------- 8) Kaynak denetimleri
{
  const yeniler = ["okutmaHesap.js", "okutma.js", "istasyon.js", "ofisIstasyon.js"];
  for (const f of yeniler) {
    const k = oku(js, f);
    check(!/innerHTML|\.style\.|setAttribute\("style"|createElement\("style"\)|eval\(|new Function/.test(k), f + ": CSP'ye uygun (satır içi stil/HTML yok)");
    check(!/console\.|sendBeacon|XMLHttpRequest|fetch\(/.test(k), f + ": günlük ya da doğrudan ağ çağrısı yok");
    check(!/localStorage\./.test(k), f + ": localStorage'a doğrudan erişim yok (depo üzerinden, try/catch)");
  }
  for (const f of ["okutmaHesap.js", "okutma.js", "istasyon.js"]) {
    check(!/api\(/.test(oku(js, f)), f + ": sunucuya istek yok (eşleştirme tarayıcıda)");
  }
  const oi = oku(js, "ofisIstasyon.js");
  const apiCagrilari = oi.match(/api\([^)]*\)/g) || [];
  esit(apiCagrilari, ['api("/api/yaghane/ayar", "PUT", govde)'], "ofisIstasyon: tek istek ayar kaydı (okunan metin gitmez)");
  const hesap = oku(js, "okutmaHesap.js");
  const coz = hesap.slice(hesap.indexOf("export function okutulanCoz"));
  check(coz.indexOf('split("#")[0]') > 0 && coz.indexOf('split("#")[0]') < coz.indexOf("KOD_DESENI.test"), "okutulanCoz: # parçası ilk adımda atılır");
  const sw = oku(yag, "sw.js");
  // YD3 sürümü zs-37'ye çıkardı; sonraki fazlar (YD9: zs-38) artırmaya devam eder: en az zs-37 aranır.
  check(Number((/const SURUM = "zs-([0-9]+)";/.exec(sw) || [])[1]) >= 37, "sw.js SURUM en az zs-37 (YD3)");
  for (const f of yeniler) {
    check(sw.includes('"/yaghane/js/' + f + '"') && existsSync(join(js, f)), "sw.js önbellek listesinde: " + f);
  }
  const basliklar = oku(web, "_headers");
  check(basliklar.includes("Permissions-Policy: camera=(self), microphone=(), geolocation=()"), "kamera yalnız kendi sitemizde");
  const kvkk = oku(web, "kvkk.html");
  check(kvkk.includes("kayıt etiketinizde adınız soyadınız yazılır") && kvkk.includes("Adının görünmesini istemezsen ofise söyle; ekranda yalnız kodun yazar.") && !kvkk.includes("adın yalnız kısaltılmış"), "KVKK 1.3: etiket ve salondaki ekran maddeleri");
  check(kvkk.includes("işlenmeye başladığında") && kvkk.includes("ofise geçebileceğinde"), "KVKK: istasyon SMS'leri ne zaman gider");
  const havuzcu = oku(js, "havuzcu.js");
  check(havuzcu.includes("istasyonKur(") && havuzcu.includes("durum.istasyon.ciz()"), "havuzcu: istasyon bağlantı satırları");
  const ofis = oku(js, "ofis.js");
  check(ofis.includes("ofisIstasyonBagla(") && ofis.includes("etiketYazdir"), "ofis: okutma ve etiket bağlantıları");
}

console.log((bad === 0 ? "PASS " : "FAIL ") + (n - bad) + "/" + n + " YD3 üç istasyon (web)");
process.exit(bad === 0 ? 0 : 1);
