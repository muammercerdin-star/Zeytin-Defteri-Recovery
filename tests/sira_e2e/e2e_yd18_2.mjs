// YD18.2 uçtan uca (gerçek tarayıcı, Playwright).
//   PLAYWRIGHT_YOLU=$(npm root -g)/playwright node --no-warnings tests/sira_e2e/e2e_yd18_2.mjs   (Playwright ya da Chrome yoksa SKIP)
// Senaryolar:
//   1) Kantar olarak eşleşmiş tarayıcı: kilitli kantar ekranı; /gun'a ulaşılamıyorken yenilenince de kilitli kantar ekranı
//      açılır (çevrimdışı sabah açılışı), menü ve ofis öğeleri DOM'da yoktur.
//   2) Aynı tarayıcıda destek merkezinden "Destek oturumu aç": tam ofis paneli (menü + yardım paneli, isimler gizli),
//      zs_cihaz_rol değişmez.
//   3) Sahte istemci bayrağı (?destek=1, sessionStorage) kilidi açmaz.
//   4) Destek merkezi 390 px ve 1440 px: yatay taşma yok; ekran görüntüleri yd18-2-*.png.
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { baslat } from "./sunucu.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const EKRAN = process.env.EKRAN_KLASOR || "/tmp/sira-ekran";
const SAHTE_ANAHTAR = "SAHTE-E2E-ANAHTARI-yalniz-yerel-deneme-0123";
const SW = readFileSync(join(root, "web/sira/yaghane/sw.js"), "utf8");

let chromium;
{
  const require = createRequire(import.meta.url);
  for (const y of [process.env.PLAYWRIGHT_YOLU, "/opt/npm-tools/node_modules/playwright", "playwright"].filter(Boolean)) {
    try {
      chromium = require(y).chromium;
      break;
    } catch {
      chromium = null;
    }
  }
}
if (!chromium) {
  console.log("SKIP Playwright yok");
  process.exit(0);
}

let n = 0;
let bad = 0;
function check(ok, m) {
  n++;
  if (!ok) {
    bad++;
    console.log("FAIL " + m);
  }
}
mkdirSync(EKRAN, { recursive: true });

const assets = { fetch: async () => new Response(SW, { status: 200 }) };
const { sunucu } = await baslat(0, {
  gocler: ["goc-sms.sql", "goc-istasyon.sql", "goc-yetki.sql", "goc-stok.sql", "goc-destek.sql", "goc-cihaz.sql", "goc-kabul.sql", "goc-arac.sql"],
  env: { ASSETS: assets, DESTEK_ANAHTARI: SAHTE_ANAHTAR },
});
const SITE = "http://localhost:" + sunucu.address().port;

let tarayici;
try {
  tarayici = await chromium.launch({ executablePath: process.env.CHROME_YOLU || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
} catch (e) {
  console.log("SKIP Chrome açılamadı: " + String(e.message).split("\n")[0]);
  sunucu.close();
  process.exit(0);
}

const hatalar = [];
function izle(sayfa, ad) {
  sayfa.on("pageerror", (e) => hatalar.push(ad + " JS: " + e.message));
}

const YASAK = ["#panel-sol", ".panel-sol", ".panel-yan", "#v6-yan", "#yeni-ac", "#ayar-form", "#anahtar-kart", "#kullanici-kart", "#cikis", "#yardim-destek-dugme"];
async function yasakKalan(sayfa) {
  return sayfa.evaluate((sel) => sel.filter((s) => Boolean(document.querySelector(s))), YASAK);
}
async function kantarKabuguVar(sayfa) {
  return sayfa.evaluate(() => Boolean(document.querySelector(".panel-kantar, #kantar-istasyon, [data-sayfa-kap='kantar']")) || document.documentElement.dataset.sayfa === "kantar");
}

try {
  // ------------------------------------------------ Kurulum: patron, anahtar, destek izni
  const patCtx = await tarayici.newContext({ viewport: { width: 1366, height: 900 }, locale: "tr-TR", timezoneId: "Europe/Istanbul" });
  const patron = await patCtx.newPage();
  izle(patron, "patron");
  await patron.goto(SITE + "/yaghane/");
  await patron.fill("#ad", "ofis1");
  await patron.fill("#sifre", "ofis-sifresi-1");
  await patron.click("#gir");
  await patron.waitForURL("**/yaghane/ofis.html");
  await patron.waitForSelector("#anahtar-icerik button");
  await patron.click("#anahtar-icerik button");
  await patron.waitForFunction(() => Boolean(window.localStorage.getItem("zs_anahtar_ornekyaghane")));
  const pr = await patCtx.request.post(SITE + "/api/yaghane/kullanicilar", { data: { kullanici_adi: "patron1", sifre: "patron-sifresi-1", rol: "patron" }, headers: { Origin: SITE } });
  check(pr.status() === 201, "patron hesabı açıldı");
  const pCtx = await tarayici.newContext({ viewport: { width: 1366, height: 900 }, locale: "tr-TR", timezoneId: "Europe/Istanbul" });
  const pSayfa = await pCtx.newPage();
  await pSayfa.goto(SITE + "/yaghane/");
  await pSayfa.fill("#ad", "patron1");
  await pSayfa.fill("#sifre", "patron-sifresi-1");
  await pSayfa.click("#gir");
  await pSayfa.waitForURL("**/yaghane/ofis.html");
  const izin = await pCtx.request.put(SITE + "/api/yaghane/ayar", { data: { destek_izni: 1, kantar_acik: 1, kasa_acik: 1 }, headers: { Origin: SITE } });
  check(izin.status() === 200, "patron destek iznini açtı (" + izin.status() + ")");
  await patron.reload();
  await patron.waitForSelector("#cihaz-ad", { timeout: 15000 });

  // ------------------------------------------------ 1) Kantar olarak eşleşmiş tarayıcı (destek de bu tarayıcıdan açılacak)
  const dCtx = await tarayici.newContext({ viewport: { width: 800, height: 1280 }, locale: "tr-TR", timezoneId: "Europe/Istanbul" });
  await patron.fill("#cihaz-ad", "Kantar tableti 1");
  await patron.selectOption("#cihaz-rol", "kantar");
  await patron.click("#cihaz-ekle-dugme");
  await patron.waitForSelector("#cihaz-davet-link");
  const baglanti = await patron.inputValue("#cihaz-davet-link");
  const kantar = await dCtx.newPage();
  izle(kantar, "kantar");
  await kantar.goto(baglanti);
  await kantar.waitForSelector("#kur-kod-kutu:not(.gizli)");
  await patron.waitForSelector("#cihaz-onay-serit .cihaz-onay-kod", { timeout: 20000 });
  await patron.click("#cihaz-onay-serit [data-davet-onayla]");
  await kantar.waitForSelector("#kur-son-dugmeler:not(.gizli)", { timeout: 15000 });
  await kantar.click("#kur-ac-link");
  await kantar.waitForURL("**/yaghane/ofis.html*");
  await kantar.waitForTimeout(2500);
  check((await kantar.evaluate(() => localStorage.getItem("zs_cihaz_rol"))) === "kantar", "tarayıcı kantar cihazı olarak kayıtlı");
  let kalan = await yasakKalan(kantar);
  check(kalan.length === 0, "kantar: yasak öğe yok (" + kalan.join(", ") + ")");
  check(await kantarKabuguVar(kantar), "kantar: kantar ekranı açık");
  check(await kantar.evaluate(() => Boolean(document.querySelector("#kantar-giris-form"))), "kantar: 1. Tartım (brüt giriş) formu görünür");
  await kantar.screenshot({ path: join(EKRAN, "yd18-2-1-kantar.png") });

  // Çevrimdışı sabah açılışı: /gun'a ulaşılamıyor.
  await kantar.route("**/api/yaghane/gun*", (r) => r.abort());
  await kantar.reload();
  await kantar.waitForTimeout(4000);
  kalan = await yasakKalan(kantar);
  check(kalan.length === 0, "çevrimdışı kantar: yasak öğe yok (" + kalan.join(", ") + ")");
  check(await kantarKabuguVar(kantar), "çevrimdışı kantar: kantar ekranı yine açılıyor");
  await kantar.screenshot({ path: join(EKRAN, "yd18-2-2-kantar-cevrimdisi.png") });
  await kantar.unroute("**/api/yaghane/gun*");

  // 3) Sahte istemci bayrakları kilidi açmaz.
  await kantar.evaluate(() => {
    sessionStorage.setItem("zs_destek", "1");
    localStorage.setItem("zs_destek", "1");
  });
  await kantar.goto(SITE + "/yaghane/ofis.html?destek=1");
  await kantar.waitForTimeout(3000);
  kalan = await yasakKalan(kantar);
  check(kalan.length === 0, "sahte ?destek=1 / depo bayrağı kilidi açmaz (" + kalan.join(", ") + ")");

  // ------------------------------------------------ 2) Aynı tarayıcıda destek oturumu
  const konsol = await dCtx.newPage();
  izle(konsol, "konsol");
  await konsol.setViewportSize({ width: 1440, height: 900 });
  await konsol.goto(SITE + "/destek/");
  await konsol.waitForSelector("#giris-form:not(.gizli)");
  await konsol.fill("#anahtar", SAHTE_ANAHTAR);
  await konsol.click("#giris-form button[type=submit]");
  await konsol.waitForSelector("#liste:not(.gizli)");
  await konsol.waitForTimeout(800);
  await konsol.screenshot({ path: join(EKRAN, "yd18-2-3-konsol-1440.png"), fullPage: true });
  let o = await konsol.evaluate(() => ({ w: document.documentElement.scrollWidth, iw: window.innerWidth }));
  check(o.w <= o.iw + 1, "konsol 1440: yana taşma yok (" + o.w + ")");
  await konsol.setViewportSize({ width: 390, height: 844 });
  await konsol.waitForTimeout(500);
  await konsol.screenshot({ path: join(EKRAN, "yd18-2-4-konsol-390.png"), fullPage: true });
  o = await konsol.evaluate(() => ({ w: document.documentElement.scrollWidth, iw: window.innerWidth }));
  check(o.w <= o.iw + 1, "konsol 390: yana taşma yok (" + o.w + " > " + o.iw + ")");
  const ayrinti = konsol.locator("button:has-text(\"Ayrıntı\"):visible").first();
  await ayrinti.click();
  await konsol.waitForSelector("button:has-text(\"Destek oturumu aç\"):visible");
  await konsol.waitForTimeout(300);
  await konsol.screenshot({ path: join(EKRAN, "yd18-2-5-konsol-390-ayrinti.png"), fullPage: true });
  const [sekme] = await Promise.all([dCtx.waitForEvent("page"), konsol.click("button:has-text(\"Destek oturumu aç\"):visible")]);
  izle(sekme, "destek-panel");
  await sekme.setViewportSize({ width: 800, height: 1280 });
  await sekme.waitForSelector(".destek-serit", { timeout: 15000 });
  await sekme.waitForTimeout(2500);
  check(await sekme.evaluate(() => Boolean(document.querySelector(".panel-yan, #panel-sol, .panel-sol"))), "destek oturumu: kantar tarayıcısında menü açık (tam panel)");
  check(await sekme.evaluate(() => Boolean(document.querySelector("#yardim-destek-dugme"))), "destek oturumu: Yardım ve destek düğmesi var");
  check((await sekme.evaluate(() => localStorage.getItem("zs_cihaz_rol"))) === "kantar", "destek oturumu: zs_cihaz_rol değişmedi");
  await sekme.screenshot({ path: join(EKRAN, "yd18-2-6-destek-kantar-tarayicisi.png") });
} catch (e) {
  bad++;
  console.log("FAIL beklenmeyen hata: " + String(e && e.message).split("\n")[0]);
} finally {
  for (const h of hatalar) {
    console.log("UYARI " + h);
  }
  await tarayici.close();
  sunucu.close();
}
console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD18.2 destek oturumu cihaz kilidi ve konsol düzeni (e2e)");
process.exit(bad ? 1 : 0);
