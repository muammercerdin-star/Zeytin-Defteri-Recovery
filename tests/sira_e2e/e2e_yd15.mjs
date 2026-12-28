// YD15 uçtan uca (gerçek tarayıcı, Playwright).
//   node --no-warnings tests/sira_e2e/e2e_yd15.mjs                         (800×1280 tablet)
//   KANTAR_EKRAN=390x760 EKRAN_ONEK=yd15-tel node --no-warnings tests/sira_e2e/e2e_yd15.mjs
// (Playwright ya da Chrome yoksa SKIP, çıkış 0)
// Senaryolar:
//   1) Kişisel kantar cihazı ("İbrahim"): nöbet ekranı çıkmaz (Hasat kuralı); kayıt ekle → K1 "SON KAYITLARIM (10 DK)"
//      → Düzelt (K_DUZELT) → K5 "Etiket ofiste yeniden basılacak" (kantar etiket basmaz) → Ofiste etiket kuyruğuna düşer.
//   2) Ortak kantar cihazı ("Ortak kantar tableti"): Patron Personel kartında "Ahmet" ekler → Cihazlar kartında ortak yapar
//      → ortak kantar "#nobet-ekran" görür → 4 haneli kart koduyla nöbet başlatır ("Nöbet: Ahmet · Bitir") → kayıt açar
//      → Patron #iz ("İz kaydı") sayfasında "Ahmet (nöbet, Ortak kantar tableti)" satırını görür.
//   3) Her ekranda yana taşma yok (scrollWidth <= innerWidth + 1), 800×1280 ve 390×760, 0 JS/CSP/403 hatası.
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { baslat } from "./sunucu.mjs";

const EKRAN_KLASOR = process.env.EKRAN_KLASOR || "/tmp/sira-ekran";
const [KW, KH] = (process.env.KANTAR_EKRAN || "800x1280").split("x").map(Number);
const ONEK = process.env.EKRAN_ONEK || "yd15";
const TELEFON = KW < 600;

let chromium;
try {
  const require = createRequire(import.meta.url);
  const yollar = [process.env.PLAYWRIGHT_YOLU, "/opt/npm-tools/node_modules/playwright", "playwright"].filter(Boolean);
  for (const y of yollar) {
    try {
      chromium = require(y).chromium;
      break;
    } catch {
      chromium = null;
    }
  }
} catch {
  chromium = null;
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

mkdirSync(EKRAN_KLASOR, { recursive: true });

async function ekranDenetle(sayfa, ad) {
  await sayfa.screenshot({ path: join(EKRAN_KLASOR, ONEK + "-" + ad + ".png"), fullPage: true });
  const o = await sayfa.evaluate(() => ({
    w: document.documentElement.scrollWidth,
    iw: window.innerWidth,
  }));
  check(o.w <= o.iw + 1, ad + ": yana taşma yok (" + o.w + " <= " + o.iw + ")");
}

const { sunucu, db } = await baslat(0, {
  gocler: [
    "goc-sms.sql",
    "goc-istasyon.sql",
    "goc-yetki.sql",
    "goc-stok.sql",
    "goc-destek.sql",
    "goc-cihaz.sql",
    "goc-kabul.sql",
    "goc-arac.sql",
    "goc-iz.sql",
  ],
});
db.exec("UPDATE kullanici SET patron = 1 WHERE kullanici_adi = 'ofis1'");
const SITE = "http://localhost:" + sunucu.address().port;

let tarayici;
try {
  tarayici = await chromium.launch({
    executablePath: process.env.CHROME_YOLU || "/usr/bin/google-chrome",
    args: ["--no-sandbox"],
  });
} catch (e) {
  console.log("SKIP Chrome açılamadı: " + String(e.message).split("\n")[0]);
  sunucu.close();
  process.exit(0);
}

const sayfaHatalari = [];
const ag403Hatalari = [];
function izle(sayfa, ad) {
  sayfa.on("console", (m) => {
    if (m.type() === "error" && /Content Security Policy|Refused/.test(m.text())) {
      sayfaHatalari.push(ad + ": " + m.text());
    }
  });
  sayfa.on("pageerror", (e) => sayfaHatalari.push(ad + " JS: " + e.message));
  sayfa.on("response", (r) => {
    if (r.status() === 403 && r.url().includes("/api/yaghane/")) {
      ag403Hatalari.push(ad + " 403: " + r.url());
    }
  });
}

async function girisYap(sayfa, ad, sifre) {
  await sayfa.goto(SITE + "/yaghane/");
  await sayfa.fill("#ad", ad);
  await sayfa.fill("#sifre", sifre);
  await sayfa.click("#gir");
  await sayfa.waitForURL("**/yaghane/ofis.html");
}

async function kantarEsle(patron, ctx, ad) {
  await patron.goto(SITE + "/yaghane/ofis.html?saha=0#ayarlar");
  await patron.waitForSelector("#cihazlar-kart");
  await patron.fill("#cihaz-ad", ad);
  await patron.selectOption("#cihaz-rol", "kantar");
  await patron.click("#cihaz-ekle-dugme");
  await patron.waitForSelector("#cihaz-davet-link");
  const baglanti = await patron.inputValue("#cihaz-davet-link");

  const kantar = await ctx.newPage();
  izle(kantar, ad);
  await kantar.goto(baglanti);
  await kantar.waitForSelector("#kur-kod-kutu:not(.gizli)");
  await patron.waitForSelector("#cihaz-onay-serit .cihaz-onay-kod", { timeout: 20000 });
  await patron.click("#cihaz-onay-serit [data-davet-onayla]");
  await kantar.waitForSelector("#kur-son-dugmeler:not(.gizli)", { timeout: 15000 });
  await kantar.click("#kur-ac-link");
  await kantar.waitForURL("**/yaghane/ofis.html*");
  await kantar.waitForSelector('#kantar-istasyon[data-ki-ekran="K1"]', { timeout: 15000 });
  return kantar;
}

try {
  const patCtx = await tarayici.newContext({
    viewport: { width: TELEFON ? KW : 1366, height: TELEFON ? KH : 900 },
    locale: "tr-TR",
    timezoneId: "Europe/Istanbul",
  });
  const patron = await patCtx.newPage();
  izle(patron, "patron");
  await girisYap(patron, "ofis1", "ofis-sifresi-1");
  await patron.waitForSelector("#anahtar-icerik button");
  // Anahtarsız fabrikada ilk kurulum sihirbazı (YD11 K8) yarışla açılıp tıklamayı örtebilir; bu testte anahtar
  // doğrudan kartından oluşturulur, sihirbaz kaplaması kaldırılır.
  await patron.waitForTimeout(500);
  await patron.evaluate(() => {
    const k = document.getElementById("ilk-kurulum-sihirbazi");
    if (k) {
      k.remove();
    }
  });
  await patron.click("#anahtar-icerik button");
  await patron.waitForFunction(() => Boolean(window.localStorage.getItem("zs_anahtar_ornekyaghane")));

  const ayarRes = await patCtx.request.put(SITE + "/api/yaghane/ayar", {
    data: { kabul_acik: 1, box_dara_kg: 35, kantar_acik: 1, fis_turu: "etiket58" },
    headers: { Origin: SITE },
  });
  check(ayarRes.status() === 200, "kabul_acik=1 açıldı");

  // 1) Kişisel kantar cihazı ("İbrahim") — kayıt + 10 dk düzeltme
  const k1Ctx = await tarayici.newContext({
    viewport: { width: KW, height: KH },
    isMobile: TELEFON,
    hasTouch: TELEFON,
    deviceScaleFactor: TELEFON ? 2 : 1,
    locale: "tr-TR",
    timezoneId: "Europe/Istanbul",
  });
  const k1 = await kantarEsle(patron, k1Ctx, "İbrahim");
  check((await k1.locator("#nobet-ekran").count()) === 0, "kişisel kantarda nöbet ekranı yok (Hasat kuralı)");

  await k1.click('[data-ki-eylem="arac-geldi"]');
  await k1.waitForSelector('#kantar-istasyon[data-ki-ekran="K_PLAKA"]');
  await k1.fill("#ki-plaka", "45 KNT 15");
  await k1.click('[data-ki-akis="dokme"]');
  await k1.click('[data-ki-eylem="plaka-devam"]');
  await k1.waitForSelector('#kantar-istasyon[data-ki-ekran="K2"]');
  await k1.fill("#ki-k2-brut", "3000");
  await k1.click('[data-ki-eylem="k2-simdi"]');
  await k1.waitForSelector('#kantar-istasyon[data-ki-ekran="K3"]');
  await k1.fill("#ki-k3-ad", "Ali Çiftçi");
  await k1.click('[data-ki-eylem="k3-dokme-kaydet"]');
  await k1.waitForSelector('#kantar-istasyon[data-ki-ekran="K5"]');
  await k1.click('[data-ki-eylem="k5-ana"]');
  await k1.waitForSelector('#kantar-istasyon[data-ki-ekran="K1"]');

  // K1 "SON KAYITLARIM (10 DK)" → Düzelt → K_DUZELT → K5 "Etiket ofiste yeniden basılacak"
  await k1.waitForSelector('[data-ki-son-liste] [data-ki-duzelt]');
  await ekranDenetle(k1, "K1-son-kayitlar");
  await k1.click('[data-ki-son-liste] [data-ki-duzelt]');
  await k1.waitForSelector('#kantar-istasyon[data-ki-ekran="K_DUZELT"]');
  await k1.fill("[data-ki-duzelt-ad]", "Ali Yılmaz");
  await k1.fill("[data-ki-duzelt-dara]", "1500");
  await ekranDenetle(k1, "K_DUZELT");
  await k1.click("[data-ki-duzelt-kaydet]");
  await k1.waitForSelector('#kantar-istasyon[data-ki-ekran="K5"]');
  const k5DuzMetin = await k1.textContent("#kantar-istasyon");
  check(k5DuzMetin.includes("Etiket ofiste yeniden basılacak"), "K_DUZELT sonrası K5'te 'Etiket ofiste yeniden basılacak'");
  await k1Ctx.close();

  // Ofiste etiket kuyruğunda "Ali Yılmaz · düzeltildi" görünür
  await patron.goto(SITE + "/yaghane/ofis.html?gorunum=yeni#sira");
  await patron.waitForSelector("#etiket-kuyrugu:not(.gizli)");
  // YD17.1 (K3): etiket kuyruğu artık kapalı tek satır ("Basılacak etiket: N [göster]"); önce "göster"e basılır.
  await patron.click('#etiket-kuyrugu-ac[aria-expanded="false"]');
  await patron.waitForSelector('#etiket-kuyrugu-ac[aria-expanded="true"]');
  const kuyrukMetin = await patron.textContent("#etiket-kuyrugu");
  check(kuyrukMetin.includes("Ali Yılmaz") && kuyrukMetin.includes("düzeltildi"), "ofis etiket kuyruğunda düzeltilen kayıt geri düştü");

  // 2) Patron Personel ekler ("Ahmet") + Ortak kantar cihazı kurar
  await patron.goto(SITE + "/yaghane/ofis.html?gorunum=yeni#ayarlar");
  await patron.waitForSelector("#personel-kart:not(.gizli)");
  await patron.fill("#personel-ad", "Ahmet");
  await patron.fill("#personel-gorev", "Kantar");
  await patron.click("#personel-ekle-dugme");
  await patron.waitForSelector("#personel-kart-onizleme .personel-kart-kisa-kod");
  const kisaKodMetin = await patron.textContent("#personel-kart-onizleme .personel-kart-kisa-kod");
  const kisaKod = (/[0-9]{4}/.exec(kisaKodMetin || "") || [""])[0];
  check(kisaKod.length === 4, "Ahmet eklendi ve 4 haneli kart no oluştu (" + kisaKod + ")");

  const k2Ctx = await tarayici.newContext({
    viewport: { width: KW, height: KH },
    isMobile: TELEFON,
    hasTouch: TELEFON,
    deviceScaleFactor: TELEFON ? 2 : 1,
    locale: "tr-TR",
    timezoneId: "Europe/Istanbul",
  });
  const k2 = await kantarEsle(patron, k2Ctx, "Ortak kantar tableti");

  // Cihazı ortak işaretle
  await patron.goto(SITE + "/yaghane/ofis.html?saha=0#ayarlar");
  await patron.waitForSelector('#cihaz-liste .cihaz-satir:has-text("Ortak kantar tableti") [data-cihaz-ortak]');
  await patron.check('#cihaz-liste .cihaz-satir:has-text("Ortak kantar tableti") [data-cihaz-ortak]');

  // Ortak kantar yenilenince nöbet ekranı gelir; test yoluyla 4 haneli kart koduyla nöbet başlar
  await k2.reload();
  await k2.waitForSelector("#nobet-ekran", { timeout: 15000 });
  await ekranDenetle(k2, "nobet-ekran");
  await k2.fill("#nobet-kart-giris", kisaKod);
  await k2.click("[data-nobet-baslat]");
  await k2.waitForSelector("#nobet-cubuk", { timeout: 15000 });
  const cubukMetin = await k2.textContent("#nobet-cubuk");
  check(cubukMetin.includes("Nöbet: Ahmet"), "ortak kantarda üst çubuk 'Nöbet: Ahmet' gösterir");
  await ekranDenetle(k2, "nobet-cubuk");

  // Ortak kantarda Ahmet bir kayıt açar
  await k2.click('[data-ki-eylem="arac-geldi"]');
  await k2.waitForSelector('#kantar-istasyon[data-ki-ekran="K_PLAKA"]');
  await k2.fill("#ki-plaka", "45 ORT 22");
  await k2.click('[data-ki-akis="dokme"]');
  await k2.click('[data-ki-eylem="plaka-devam"]');
  await k2.waitForSelector('#kantar-istasyon[data-ki-ekran="K2"]');
  await k2.fill("#ki-k2-brut", "2500");
  await k2.click('[data-ki-eylem="k2-simdi"]');
  await k2.waitForSelector('#kantar-istasyon[data-ki-ekran="K3"]');
  await k2.fill("#ki-k3-ad", "Mehmet Öz");
  await k2.click('[data-ki-eylem="k3-dokme-kaydet"]');
  await k2.waitForSelector('#kantar-istasyon[data-ki-ekran="K5"]');
  await k2Ctx.close();

  // Patron "İz kaydı" (#iz) sayfasında "Ahmet" görür
  await patron.goto(SITE + "/yaghane/ofis.html?gorunum=yeni#iz");
  await patron.waitForSelector("#iz-liste .iz-satir", { timeout: 15000 });
  const izMetin = await patron.textContent("#iz-liste");
  check(izMetin.includes("Ahmet (nöbet, Ortak kantar tableti)"), "İz kaydında 'Ahmet (nöbet, Ortak kantar tableti)' görünür");
  check(izMetin.includes("İbrahim"), "İz kaydında kişisel kantar 'İbrahim' görünür");
  check(izMetin.includes("Kayıt düzeltildi"), "İz kaydında 'Kayıt düzeltildi' görünür");
  await ekranDenetle(patron, "iz-sayfa");

  check(sayfaHatalari.length === 0, "0 JS/CSP hatası (" + sayfaHatalari.join("; ") + ")");
  check(ag403Hatalari.length === 0, "0 beklenmeyen 403 (" + ag403Hatalari.join("; ") + ")");
  await patCtx.close();
} finally {
  await tarayici.close();
  sunucu.close();
}

if (bad) {
  console.log("FAIL " + (n - bad) + "/" + n + " YD15 E2E (" + KW + "x" + KH + ")");
  process.exit(1);
}
console.log("PASS " + n + "/" + n + " YD15 E2E (" + KW + "x" + KH + ")");
