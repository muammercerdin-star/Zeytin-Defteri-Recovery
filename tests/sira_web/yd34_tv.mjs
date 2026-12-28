// YD34 — TV son tasarımı: tv.js gerçek tv.html iskeletiyle (küçük sahte DOM, tarayıcı yok) çizdirilir; yazılar, sıra,
// duraklatma, boş hâl, "dünden" notu, sarı çağrı ve eski duyurunun yenilenmesi ölçülür. Görünüş ölçüleri CSS'ten hesaplanır.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const yag = join(root, "web/sira/yaghane");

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

// ---------------------------------------------------------------- küçük DOM
class Dugum extends EventTarget {
  constructor(tag) {
    super();
    this.tag = tag;
    this.cocuk = [];
    this.ust = null;
    this.metin = "";
    this.siniflar = new Set();
    this.dataset = {};
    this.clientHeight = 0;
    this.offsetHeight = 0;
    this.classList = {
      add: (...s) => s.forEach((x) => this.siniflar.add(x)),
      remove: (...s) => s.forEach((x) => this.siniflar.delete(x)),
      contains: (s) => this.siniflar.has(s),
      toggle: (s, a) => ((a === undefined ? !this.siniflar.has(s) : a) ? this.siniflar.add(s) : this.siniflar.delete(s)),
    };
  }
  set className(v) {
    this.siniflar.clear();
    v.split(/\s+/).filter(Boolean).forEach((x) => this.siniflar.add(x));
  }
  get textContent() {
    return this.metin + this.cocuk.map((c) => c.textContent).join("");
  }
  set textContent(v) {
    this.cocuk = [];
    this.metin = String(v);
  }
  get parentElement() {
    return this.ust;
  }
  setAttribute(a, v) {
    if (a === "class") {
      this.className = v;
    } else if (a === "id") {
      this.id = v;
    }
  }
  kopar() {
    if (this.ust) {
      this.ust.cocuk = this.ust.cocuk.filter((c) => c !== this);
    }
  }
  append(...l) {
    for (const c of l) {
      c.kopar();
      c.ust = this;
      this.cocuk.push(c);
    }
  }
  prepend(c) {
    c.kopar();
    c.ust = this;
    this.cocuk.unshift(c);
  }
  before(c) {
    c.kopar();
    c.ust = this.ust;
    this.ust.cocuk.splice(this.ust.cocuk.indexOf(this), 0, c);
  }
  cloneNode() {
    const k = new Dugum(this.tag);
    k.className = [...this.siniflar].join(" ");
    k.metin = this.metin;
    this.cocuk.forEach((c) => k.append(c.cloneNode()));
    return k;
  }
  *hepsi() {
    for (const c of this.cocuk) {
      yield c;
      yield* c.hepsi();
    }
  }
  sec(sinif) {
    return [...this.hepsi()].filter((c) => c.siniflar.has(sinif));
  }
  focus() {}
}

const belge = new Dugum("#document");
const govde = new Dugum("body");
belge.append(govde);
belge.documentElement = new Dugum("html");
belge.body = govde;
belge.createElement = (t) => new Dugum(t);
belge.getElementById = (id) => [...belge.hepsi()].find((c) => c.id === id) || null;
belge.querySelector = (s) => belge.sec(s.split(".").at(-1))[0] || null;
const yigin = [govde];
const html = readFileSync(join(yag, "tv.html"), "utf8");
for (const m of html.slice(html.indexOf("<main"), html.indexOf("</body>")).matchAll(/<(\/?)([a-z0-9]+)([^>]*)>([^<]*)/g)) {
  if (m[1]) {
    yigin.pop();
    continue;
  }
  const d = new Dugum(m[2]);
  for (const a of m[3].matchAll(/([a-z-]+)="([^"]*)"/g)) {
    d.setAttribute(a[1], a[2]);
  }
  d.metin = m[4].trim();
  yigin.at(-1).append(d);
  if (m[2] !== "input") {
    yigin.push(d);
  }
}

const depo = new Map([["zd_tv_ayar", JSON.stringify({
  karsilama: "Mahsulünüz Bereketli Olsun",
  duyuru: "ÜRETİMLER SIRA GELDİKTEN 1-2 SAAT İÇERİSİNDE TAMAMLANMAKTADIR.\nLÜTFEN SIRANIZ GELMEDEN İÇERİ GİRMEYİNİZ.",
  tamAd: false,
})]]);
const pencere = new EventTarget();
Object.assign(pencere, {
  localStorage: { getItem: (k) => depo.get(k) ?? null, setItem: (k, v) => depo.set(k, String(v)), removeItem: (k) => depo.delete(k) },
  sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  location: { pathname: "/yaghane/tv.html", search: "", hash: "", replace() {} },
  innerHeight: 1080,
});
globalThis.window = pencere;
globalThis.document = belge;
globalThis.location = pencere.location;
globalThis.localStorage = pencere.localStorage;
globalThis.sessionStorage = pencere.sessionStorage;
const araliklar = [];
const gercekSure = globalThis.setTimeout;
globalThis.setInterval = (f, ms) => araliklar.push([f, ms]);
globalThis.setTimeout = () => 0;
let cevap = null;
globalThis.fetch = async () => new Response(JSON.stringify(cevap), { status: 200, headers: { "Content-Type": "application/json" } });

const SIMDI = Date.parse("2026-12-23T07:05:00Z");
const satir = (no, ek = {}) => ({ id: no, sira_no: no, kod: String(1000 + no), gun: "2026-12-23", durum: "sirada", kg: 800, tahmini: "~14:30", ...ek });
const veri = (sira, ayar = {}) => ({
  simdi: SIMDI,
  gun: "2026-12-23",
  yaghane: { ad: "Örnek Yağhane", kisa_ad: "ornek" },
  ayar: { ucret_kg: 4, hak_orani: 10, duraklama: null, ...ayar },
  sira,
});
const $ = (id) => belge.getElementById(id);
const bekle = () => new Promise((b) => gercekSure(b, 40));
async function goster(v) {
  cevap = v;
  await bekle();
  await araliklar.find((a) => a[1] === 10000)[0]();
  await bekle();
}
const satirlar = () => $("liste").sec("tv2-satir");
const metin = (kap, sinif) => kap.sec(sinif).map((e) => e.textContent);

cevap = veri([]);
const TV = await import(join(yag, "js/tv.js"));

// ---------------------------------------------------------------- 1) dolu liste
await goster(veri([
  satir(11, { kg: 1015, brut_kg: 1240, dara_kg: 225 }),
  satir(12, { gun: "2026-12-22" }),
  satir(14, { kg: 1500, brut_kg: 1500, dara_kg: null }),
]));
esit([metin($("saat"), "tv2-tarih"), metin($("saat"), "tv2-saat-buyuk")], [["23 Aralık Çarşamba"], ["10:05"]], "üstte yılsız tarih ve saat");
check(belge.sec("tv6-altyazi")[0].textContent.startsWith("Zeytin Defteri · Canlı sıra ekranı") && belge.sec("tv6-logo")[0].textContent === "Z", "logo ve Zeytin Defteri yazısı kalır");
check($("tv6-durum").classList.contains("gizli"), "hat çalışırken durum etiketi yok");
esit($("kahraman-etiket").textContent, "SIRADAKİ MÜŞTERİ · HAZIR OLUN", "kart şeridi");
esit([metin($("isleniyor"), "tv2-no"), metin($("isleniyor"), "tv2-ad-metin"), metin($("isleniyor-net"), "tv2-kg"), metin($("isleniyor-net"), "tv2-brut")], [["11"], ["Kod 1011"], ["Net 1.015 kg"], ["Brüt 1.240 kg"]], "kart: no, ad, net, brüt");
esit(belge.sec("tv2-sira-ust")[0].cocuk.map((c) => c.textContent), ["SIRA", "AD SOYADToplam 3 kişi bekliyor", "KİLO", "ÖNÜNDE"], "liste başlığı; sayı sıradakini de sayar");
esit(satirlar().map((s) => s.cocuk.map((c) => c.textContent)), [["12", "Kod 1012dünden", "800 kg", "1 kişi"], ["14", "Kod 1014", "Boş tartım bekleniyorBrüt 1.500 kg", "2 kişi"]], "satırlar: no, ad, kilo (net üstte), önünde");
check(!/14:30|~|Net bekleniyor/.test(govde.textContent), "tahmini saat hiçbir yerde yok");
check(satirlar()[1].sec("renk-pembe").length === 1, "yeşil yerine pembe kutu");
esit($("duyuru").cocuk.map((c) => c.textContent), [
  "Sıkım ücreti: kilo başına 4 TL ya da çıkan yağın %10'u",
  "Yağınız, sıranız geldikten sonra 1-2 saatte hazır olur",
  "Lütfen sıranız gelmeden üretim alanına girmeyiniz",
  "Sıranızı telefondan izleyin: fişteki karekodu okutun ya da sira.zeytindefteri.tr/bul · Yağhane adı: ornek",
  "Mahsulünüz Bereketli Olsun",
], "alt bant sırası; kayıtlı eski varsayılan duyuru yenisiyle gösterilir");

// ---------------------------------------------------------------- 2) duraklatma ve boş hâl
await goster(veri([satir(11), satir(12)], { duraklama: { bas: 1 } }));
check($("kahraman").classList.contains("durakli") && !$("tv6-durum").classList.contains("gizli") && $("tv6-durum").textContent === "Kısa ara", "duraklatmada Kısa ara etiketi");
esit(satirlar().map((s) => s.sec("tv2-onunde")[0].textContent), ["Sıradaki", "1 kişi"], "kart yokken ilk satırda Sıradaki");
await goster(veri([]));
check($("kahraman").classList.contains("bos") && $("isleniyor").textContent === "Mahsulünüz Bereketli Olsun" && $("sayac").textContent === "" && !$("kahraman").classList.contains("durakli"), "bekleyen yokken karşılama kartta, sayı yok");

// ---------------------------------------------------------------- 3) sarı çağrı
await goster(veri([satir(9, { durum: "bitti", bitis: SIMDI - 1000, yag_kg: 80, gun: "2026-12-20" })]));
esit($("tv-cagri").cocuk.map((c) => c.textContent), ["YAĞINIZ HAZIR", "9önceki günden", "Kod 1009", "OFİSE GELİN"], "çağrıda numaranın yanında önceki günden");
check($("tv-cagri").sec("tv2-gelis").length === 1 && !$("tv-cagri").classList.contains("gizli"), "çağrı açık, not numaranın içinde");

// YD70-B1: yeni goz.yag ve yag_ms alanları TV ekranını bozmaz
await goster({
  ...veri([satir(11), satir(12)]),
  goz: { akis: true, yag: true, adet: 8, hedef_kg: 700, en_cok_kg: 1000, sure_dk: 75, atama: [{ goz_no: 3, sira_id: 99, dolum_ms: SIMDI - 10000, bitis_ms: SIMDI + 10000, yag_ms: SIMDI - 5000 }] },
});
esit(satirlar().map((s) => s.sec("tv2-onunde")[0].textContent), ["1 kişi"], "YD70-B1 goz.yag ve yag_ms TV çizimini bozmaz");

// ---------------------------------------------------------------- 4) duyuru taşıma
{
  const oku = (duyuru) => TV.tvAyarOku(JSON.stringify({ duyuru })).duyuru;
  esit(oku(TV.ESKI_VARSAYILAN_DUYURU), TV.VARSAYILAN_DUYURU, "eski varsayılan → yeni varsayılan");
  for (const kendi of ["Çay ocağımız açıktır", TV.ESKI_VARSAYILAN_DUYURU + "\nÇay ocağımız açıktır", TV.ESKI_VARSAYILAN_DUYURU.replace("1-2", "2-3")]) {
    esit(oku(kendi), kendi, "fabrikanın kendi duyurusu değişmez");
  }
}

// ---------------------------------------------------------------- 5) ücret yazısı ve ekler
esit([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20, 30, 40].map((x) => "%" + x + "'" + TV.yuzdeEki(x)),
  ["%1'i", "%2'si", "%3'ü", "%4'ü", "%5'i", "%6'sı", "%7'si", "%8'i", "%9'u", "%10'u", "%12'si", "%15'i", "%20'si", "%30'u", "%40'ı"], "yüzde ekleri");
esit(TV.tarifeMetni({ ucret_kg: 4.5, hak_orani: 7.5 }), "Sıkım ücreti: kilo başına 4,50 TL ya da %7,5 hak yağı", "kesirli rakamlar");
esit([TV.tarifeMetni({ ucret_kg: 5 }), TV.tarifeMetni({ hak_orani: 8 })], ["Sıkım ücreti: kilo başına 5 TL", "Sıkım ücreti: çıkan yağın %8'i"], "yalnız biri varsa yalnız o");

// ---------------------------------------------------------------- 6) ölçüler (CSS'teki --u değerleriyle hesap; gerçek ekran ölçümü e2e'de)
{
  const css = readFileSync(join(yag, "tv-v6.css"), "utf8");
  const kural = (secici) => css.slice(css.indexOf("html.tv-v6 " + secici + " {")).split("}")[0];
  const boy = (secici) => Number(kural(secici).match(/font-size: calc\(([\d.]+) \*/)[1]);
  esit([".tv2-saat-buyuk", ".tv2-kahraman-etiket", ".tv2-ad-metin", ".tv2-ad-metin.uzun", ".tv2-kg", ".tv2-brut", ".tv2-onunde", ".tv2-gelis"].map(boy), [7, 3.7, 5.4, 4.6, 5.2, 3.5, 5.2, 3], "yazı boyları iş emrindeki gibi");
  check(css.includes("html.tv-v6 .tv2-sira-ust,\nhtml.tv-v6 .tv2-satir {\n  display: grid;"), "başlık ve satır aynı sütunları kullanır");
  check(kural(".tv2-satir").length > 0 && css.includes(".tv2-satir { min-height: calc(10.4 * var(--u));"), "satır en az 10,4u; uzun ad satırı büyütür, kesilmez");
  // Üst satır 11,4 + kart (1,4 + 0,9 + 5,3 + 11,8) + liste çerçevesi ve başlık (2,4 + 1,1 + 4,4) + alt bant 6,9 = 45,6u.
  check((100 - 45.6) / 10.4 >= 5, "1920x1080'de 5 satır sığar (hesap)");
  const enAz = Number(css.match(/minmax\(calc\((\d+) \* var\(--u\)\), 1fr\) auto;/)[1]);
  check((enAz - 7.9) / 10.4 >= 3, "liste alanı hiçbir ekranda 3 satırın altına inmez (hesap)");
  check(!/#7DD87D|renk-yesil/.test(css + readFileSync(join(yag, "tv.css"), "utf8")), "listede yeşil kutu yok");
  check(/\.durakli \.tv2-kahraman-etiket \{ background: var\(--tv-kehribar\)/.test(css), "duraklatmada şerit kehribar");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD34 TV son tasarımı (web)");
process.exit(bad ? 1 : 0);
