// YD34 — Müşteri adı kutularının ortak sınırı (adKutusu.js): 60 harf, 80 bayt; yapıştırma, harf birleştirme, imleç, not
// ve kutudan geçen adın sunucu deseninden (AD_DESENI) ve şema sınırından geçmesi.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const js = join(root, "web/sira/yaghane/js");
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
  const sa = JSON.stringify(a);
  const sb = JSON.stringify(b);
  check(sa === sb, m + (sa === sb ? "" : ": " + sa + " beklenen " + sb));
}

globalThis.document = {
  createElement() {
    const siniflar = new Set();
    return {
      isConnected: false,
      set className(v) {
        v.split(" ").forEach((x) => siniflar.add(x));
      },
      classList: { toggle: (s, a) => (a ? siniflar.add(s) : siniflar.delete(s)), contains: (s) => siniflar.has(s) },
      setAttribute() {},
    };
  },
};

const K = await import(join(js, "adKutusu.js"));
const AN = await import(join(js, "anahtar.js"));
const bayt = (s) => new TextEncoder().encode(s).length;

/** Gerçek olayları (Node EventTarget) kullanan metin kutusu. */
class Kutu extends EventTarget {
  value = "";
  selectionStart = 0;
  notlar = [];
  nitelikler = new Map([["maxlength", "40"]]);
  removeAttribute(a) {
    this.nitelikler.delete(a);
  }
  setSelectionRange(a) {
    this.selectionStart = a;
  }
  after(e) {
    e.isConnected = true;
    this.notlar.push(e);
  }
  /** Metni imlece koyar (yazma ya da yapıştırma). */
  koy(metin, birlesiyor = false) {
    this.value = this.value.slice(0, this.selectionStart) + metin + this.value.slice(this.selectionStart);
    this.selectionStart += metin.length;
    const olay = new Event("input");
    Object.defineProperty(olay, "isComposing", { value: birlesiyor });
    this.dispatchEvent(olay);
  }
  get notGorunur() {
    return this.notlar.length > 0 && !this.notlar.at(-1).classList.contains("gizli");
  }
}
function kutuKur() {
  const k = new Kutu();
  K.adKutusuBagla(k);
  k.duyulan = [];
  k.addEventListener("input", () => k.duyulan.push(k.value));
  return k;
}
function yaz(k, metin) {
  for (const h of metin) {
    k.koy(h);
  }
}

const YIRMI = "ğüşıöçĞÜŞİ".repeat(2) + "a".repeat(40);
const gecenler = [];

// 1) Harf harf yazma
{
  const k = kutuKur();
  check(!k.nitelikler.has("maxlength"), "HTML'deki 40 sınırı kalkar (sınırı yardımcı uygular)");
  yaz(k, "a".repeat(59));
  check(!k.notGorunur, "59 harfte not yok");
  yaz(k, "a");
  check(k.value.length === 60 && k.notGorunur, "60. harfte not çıkar");
  esit(k.notlar.at(-1).textContent, "Ad en çok bu kadar uzun olabilir.", "not metni");
  yaz(k, "bcd");
  esit(k.value, "a".repeat(60), "60 düz harf: fazlası girmez");
  esit(k.duyulan.at(-1), "a".repeat(60), "öteki dinleyiciler kısaltılmış adı görür");
  gecenler.push(k.value);
  k.value = "a".repeat(30);
  k.selectionStart = 30;
  k.koy("b");
  check(!k.notGorunur && k.notlar.length === 1, "ad kısalınca not gizlenir, ikinci not eklenmez");
}
{
  const k = kutuKur();
  yaz(k, YIRMI);
  esit([k.value, bayt(k.value), k.notGorunur], [YIRMI, 80, true], "20 Türkçe harfli 60 harf tam sığar");
  gecenler.push(k.value);
  const g = kutuKur();
  yaz(g, "ğ".repeat(60));
  esit([g.value, g.notGorunur], ["ğ".repeat(40), true], "tamamı ğ: 40 harf kalır, not görünür");
  gecenler.push(g.value);
}

// 2) Yapıştırma ve imleç
{
  const k = kutuKur();
  k.koy("ğ".repeat(60));
  esit([k.value.length, k.notGorunur], [40, true], "yapıştırmada sınır ve not");
  const o = kutuKur();
  yaz(o, "Ayşe Karamanoğlu");
  o.selectionStart = 5;
  o.koy("b".repeat(100));
  check(o.value.startsWith("Ayşe b") && o.value.endsWith("bKaramanoğlu") && o.value.length === 60, "ortaya yapıştırınca soyad korunur: " + o.value);
  esit(o.selectionStart, 60 - "Karamanoğlu".length, "imleç yapıştırılan yerin sonunda kalır, sona gitmez");
  gecenler.push(o.value);
  const s = kutuKur();
  yaz(s, "a".repeat(60));
  s.selectionStart = 10;
  s.koy("x");
  esit([s.value, s.selectionStart], ["a".repeat(60), 10], "dolu kutunun ortasına yazılan harf girmez, imleç yerinde");
}

// 3) Harf ortasından bölünmez
{
  const ayrik = "g\u0306";
  const k = kutuKur();
  k.koy("a".repeat(78) + ayrik);
  esit(k.value, "a".repeat(60), "düz harfler 60'ta durur");
  const b = kutuKur();
  b.koy("ğ".repeat(39) + ayrik);
  esit(b.value, "ğ".repeat(39), "ayrı yazılmış ğ (3 bayt) sığmayınca bütün olarak düşer, yarım kalmaz");
  esit(K.adKirp("ğ".repeat(39) + "a😀").metin, "ğ".repeat(39) + "a", "çift kodlu harf ortasından bölünmez");
}

// 4) Android klavyesi: birleştirme sürerken dokunulmaz, bitince uygulanır
{
  const k = kutuKur();
  k.dispatchEvent(new Event("compositionstart"));
  for (let i = 0; i < 65; i++) {
    k.koy("a", true);
  }
  esit([k.value.length, k.notGorunur], [65, true], "birleştirme sürerken kesilmez, not görünür");
  k.dispatchEvent(new Event("compositionend"));
  esit([k.value.length, k.selectionStart, k.duyulan.at(-1).length], [60, 60, 60], "birleştirme bitince sınır uygulanır ve formlar kısalmış adı alır");
  gecenler.push(k.value);
  const y = kutuKur();
  y.dispatchEvent(new Event("compositionstart"));
  y.koy("ğ".repeat(45), true);
  y.dispatchEvent(new Event("change"));
  esit(y.value.length, 40, "compositionend gelmeden kutudan çıkılırsa da sınır uygulanır");
}

// 5) Kutudan geçen ad: tarayıcı kesmez, sunucu deseni ve şema kabul eder
{
  const desenler = ["api", "kantar", "kabul"].map((f) => new RegExp(oku(root, "cloud/zeytin-sira/src", f + ".mjs").match(/const AD_DESENI = \/(.*)\/;/)[1]));
  const sema = Number(oku(root, "cloud/zeytin-sira/schema.sql").match(/length\(ad_sifreli\) <= (\d+)/)[1]);
  const anahtar = await AN.adAnahtari(AN.yeniSir(), "ornek");
  for (const ad of gecenler) {
    const sifreli = await AN.adSifrele(anahtar, "ornek", ad);
    esit(await AN.adCoz(anahtar, "ornek", sifreli), ad, "ad kesilmeden gidip gelir (" + ad.length + " harf, " + bayt(ad) + " bayt)");
    check(desenler.every((d) => d.test(sifreli)) && sifreli.length <= sema, "sunucu deseni ve şema kabul eder: " + sifreli.length + " karakter");
  }
  esit([K.AD_EN_COK_HARF, AN.AD_EN_COK_BAYT], [60, 80], "sınırlar 60 harf / 80 bayt");
  // Sınır neden bayt: 60 ğ şifrelense sunucu almazdı (12 iv + 120 + 16 etiket = 198 karakter).
  check(!desenler[0].test("1." + "A".repeat(198)), "60 ğ sunucu desenine sığmaz; bu yüzden kutu 80 baytta durur");
}

// 6) Bütün müşteri adı kutuları aynı yardımcıyı kullanır; öteki kutular değişmedi
{
  const say = (dosya) => (oku(js, dosya).match(/adKutusuBagla\((?!giris\))/g) || []).length;
  esit(
    ["ofis.js", "havuzcu.js", "kabulPanel.js", "kantarIstasyon.js", "kantarPanel.js", "kasa.js"].map(say),
    [2, 1, 1, 2, 2, 2],
    "ortak yardımcı bütün müşteri adı kutularında"
  );
  check(/yerGiris\.maxLength = 40;/.test(oku(js, "kabulPanel.js")) && /yeniKoy\.maxLength = 40;/.test(oku(js, "kantarPanel.js")), "köy kutuları 40 kalır");
  check(/adGiris\.maxLength = 40;/.test(oku(js, "cihazPanel.js")) && /adGiris\.maxLength = 40;/.test(oku(js, "personelPanel.js")), "cihaz ve personel adı kutuları 40 kalır");
  check(oku(root, "web/sira/yaghane/sw.js").includes('"/yaghane/js/adKutusu.js",'), "adKutusu.js sw önbelleğinde");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD34 isim kutusu sınırı (web)");
process.exit(bad ? 1 : 0);
