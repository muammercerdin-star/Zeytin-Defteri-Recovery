// YD19.1 — Çevrimdışıyken üstte tek uyarı:
// - YD19 çevrimdışı satırı görünürken tazelik.js'in "Bağlantı yok" bandı gizlenir; "Başlat/Bitti kapalı" satırın sonuna
//   ve açılır ayrıntıya taşınır.
// - Satır görünmezken (saha, satır kurulmamış) "Bağlantı yok" bandı eskisi gibi çalışır.
// - Kantar ve bakım metinleri yerden bağımsız ("Soldaki / sağdaki" yok); sürüm zs-110.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const js = join(root, "web/sira/yaghane/js");
const TZ = await import(pathToFileURL(join(js, "tazelik.js")).href);
const E = await import(pathToFileURL(join(js, "cevrimdisiEkran.js")).href);
const { SURUM } = await import(pathToFileURL(join(js, "surum.js")).href);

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
function sahteDepo() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    key: (i) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
  };
}
const saatAni = (s, d) => new Date(2026, 11, 22, s, d).getTime();
const BAYAT = "Bağlantı yok · son güncelleme 09:02";

// ===================================================================== 1) Saf hesaplar
esit(TZ.baglantiBandiMetni(BAYAT, true), "", "çevrimdışı satırı varken Bağlantı yok bandı boş");
esit(TZ.baglantiBandiMetni(BAYAT, false), BAYAT + " — " + TZ.BAYAT_NEDEN, "satır yokken eski bant metni aynen");
esit(TZ.baglantiBandiMetni(null, false), "", "liste taze: bant yok");
esit(TZ.baglantiBandiMetni(null, true), "", "liste taze, satır var: bant yok");

const sonVeri = saatAni(9, 2);
esit(E.ustSatirMetni({ cevrimdisi: true, sonVeri, bekleyen: 0, cakisan: 0, hatKapali: true }), "Çevrimdışı · son veri 09:02 · 0 kayıt bekliyor · Başlat/Bitti kapalı", "liste bayat: satır sonunda Başlat/Bitti kapalı");
esit(E.ustSatirMetni({ cevrimdisi: true, sonVeri, bekleyen: 0, cakisan: 0 }), "Çevrimdışı · son veri 09:02 · 0 kayıt bekliyor", "hatKapali yoksa satır YD19 biçiminde");
esit(E.ustSatirMetni({ cevrimdisi: false, sonVeri, bekleyen: 2, cakisan: 0, hatKapali: true }), "Çevrimiçi · 2 kayıt bekliyor", "çevrimiçiyken not eklenmez");
check(/^Çevrimdışı · son veri \d{2}:\d{2} · 0 kayıt bekliyor/.test(E.ustSatirMetni({ cevrimdisi: true, sonVeri, bekleyen: 0, cakisan: 0, hatKapali: true })), "e2e_yd19 satır kalıbı korunur");

// ===================================================================== 2) İki kutu birlikte (sahte DOM)
function sahteEleman(id) {
  const siniflar = new Set();
  const e = {
    id,
    textContent: "",
    cocuklar: [],
    oz: {},
    classList: {
      toggle(s, acik) {
        const ol = acik === undefined ? !siniflar.has(s) : Boolean(acik);
        if (ol) {
          siniflar.add(s);
        } else {
          siniflar.delete(s);
        }
        return ol;
      },
      contains: (s) => siniflar.has(s),
    },
    setAttribute(k, v) {
      e.oz[k] = String(v);
    },
    append(...c) {
      e.cocuklar.push(...c);
    },
  };
  return e;
}
function sahteBelge(cevrimdisiKurulu) {
  const elemanlar = new Map();
  const ids = ["baglanti-bant"];
  if (cevrimdisiKurulu) {
    ids.push("cevrimdisi-bant", "cevrimdisi-satir", "cevrimdisi-ayrinti");
  }
  for (const id of ids) {
    elemanlar.set(id, sahteEleman(id));
  }
  return {
    getElementById: (id) => elemanlar.get(id) || null,
    createElement: (tag) => sahteEleman(tag),
  };
}
const gorunur = (e) => Boolean(e) && !e.classList.contains("gizli") && e.textContent !== "";

/** ofis.js'teki baglantiBandiCiz ile aynı kural. */
function bantCiz(bayat) {
  const bant = document.getElementById("baglanti-bant");
  const metin = TZ.baglantiBandiMetni(bayat, E.cevrimdisiSatirGorunur());
  bant.textContent = metin;
  bant.classList.toggle("gizli", !metin);
}

/** Tazelik turu: önce bant, sonra satır (satır görünürlüğü değişince bant yeniden çizilir). */
function tur(durum, bayat) {
  E.cevrimdisiEkranSifirla();
  E.cevrimdisiEkranBagla(sahteDepo(), { durum: () => durum, gorunurlukDegisti: () => bantCiz(bayat) });
  bantCiz(bayat);
  E.cevrimdisiEkranGuncelle();
  const kutular = ["baglanti-bant", "cevrimdisi-bant"].map((id) => document.getElementById(id)).filter((e) => e && !e.classList.contains("gizli"));
  return { kutular, bant: document.getElementById("baglanti-bant"), satir: document.getElementById("cevrimdisi-satir") };
}

{
  // Uçak modu: çevrimdışı + tazelik birlikte → tek kutu (çevrimdışı satırı), Başlat/Bitti notu satırda.
  globalThis.document = sahteBelge(true);
  const r = tur({ cevrimdisi: true, sonVeri, hatKapali: true }, BAYAT);
  esit(r.kutular.length, 1, "çevrimdışı + tazelik: üstte tek kutu");
  check(!gorunur(r.bant), "çevrimdışı + tazelik: Bağlantı yok bandı gizli");
  check(!document.getElementById("cevrimdisi-bant").classList.contains("gizli"), "çevrimdışı satırı görünür");
  check(r.satir.textContent.includes("Başlat/Bitti kapalı"), "Başlat/Bitti kapalı bilgisi kaybolmaz: " + r.satir.textContent);
  esit(E.cevrimdisiSatirGorunur(), true, "satır görünürlüğü dışa açık");
}
{
  // Yalnız tazelik: satır gösterilmiyor (saha ekranı) → eski "Bağlantı yok" kutusu aynen.
  globalThis.document = sahteBelge(true);
  const r = tur({ cevrimdisi: true, sonVeri, hatKapali: true, saha: true }, BAYAT);
  esit(r.kutular.length, 1, "yalnız tazelik (saha): tek kutu");
  esit(r.bant.textContent, BAYAT + " — " + TZ.BAYAT_NEDEN, "yalnız tazelik: eski kutu metni");
  check(gorunur(r.bant), "yalnız tazelik: Bağlantı yok bandı görünür");
}
{
  // Yalnız tazelik: çevrimdışı satırı hiç kurulmamış (eski görünüm/ başka sayfa) → eski kutu.
  globalThis.document = sahteBelge(false);
  const r = tur({ cevrimdisi: true, sonVeri, hatKapali: true }, BAYAT);
  esit(r.kutular.length, 1, "satır kurulmamış: tek kutu");
  esit(r.bant.textContent, BAYAT + " — " + TZ.BAYAT_NEDEN, "satır kurulmamış: eski kutu metni");
  esit(E.cevrimdisiSatirGorunur(), false, "satır kurulmamış: görünür sayılmaz");
}
{
  // Bağlantı geri geldi, liste taze, kuyruk boş → hiç kutu yok.
  globalThis.document = sahteBelge(true);
  const r = tur({ cevrimdisi: false, sonVeri, hatKapali: false }, null);
  esit(r.kutular.length, 0, "internet var, liste taze: üstte kutu yok");
}
{
  // Satır açılınca ayrıntıda tam neden yazar (kaynak denetimi).
  const kaynak = readFileSync(join(js, "cevrimdisiEkran.js"), "utf8");
  check(/if \(dur\.cevrimdisi && dur\.hatKapali\) \{\s*ayrinti\.append\(el\("p", "not", BAYAT_NEDEN\)\);/.test(kaynak), "ayrıntıda Başlat ve Bitti nedeni yazar");
}
delete globalThis.document;
E.cevrimdisiEkranSifirla();

// ===================================================================== 3) Kaynak bağlantıları
{
  const ofis = readFileSync(join(js, "ofis.js"), "utf8");
  check(/const metin = baglantiBandiMetni\(bayatsaMetin\(\), cevrimdisiSatirGorunur\(\)\);/.test(ofis), "ofis.js bandı satır görünürlüğüne göre çizer");
  check(/gorunurlukDegisti: baglantiBandiCiz,/.test(ofis), "satır değişince bant yeniden çizilir (offline olayı, kuyruk)");
  check(/hatKapali: Boolean\(bayatsaMetin\(\)\),/.test(ofis), "satıra Başlat/Bitti durumu verilir");
  check(!/metin \+ " — " \+ BAYAT_NEDEN/.test(ofis), "ofis.js eski birleştirmeyi kendisi yapmaz");
}
{
  const kantar = readFileSync(join(js, "kantarPanel.js"), "utf8");
  const bakim = readFileSync(join(js, "bakim.js"), "utf8");
  // YD21 (B3): liste "Boş dönüşü beklenen araçlar" oldu, "1. Tartım kutusu" yok; boş liste metni yine yerden bağımsız.
  check(kantar.includes("Şu an boş dönüşü beklenen araç yok. Dolu araç gelince plakayı ve brütü girip kaydet."), "kantar boş liste metni yerden bağımsız");
  check(!/[Ss]oldaki|[Ss]ağdaki/.test(kantar) && !/soldan makine/.test(bakim), "kantar ve bakımda Soldaki / sağdaki yok");
}
{
  const sw = readFileSync(join(root, "web/sira/yaghane/sw.js"), "utf8");
  esit(SURUM, "zs-111", "surum.js = zs-111");
  check(sw.includes('const SURUM = "zs-111";'), "sw.js = zs-111");
}

if (bad) {
  console.log("FAIL " + (n - bad) + "/" + n + " YD19.1 tek uyarı (web)");
  process.exit(1);
}
console.log("PASS " + n + "/" + n + " YD19.1 tek uyarı (web)");
