// YD19 uçtan uca (gerçek tarayıcı, Playwright). YAZILDI; bu oturumda ÇALIŞTIRILMADI (telefonda bellek yetmiyor).
//   PLAYWRIGHT_YOLU=$(npm root -g)/playwright node --no-warnings tests/sira_e2e/e2e_yd19.mjs   (Playwright ya da Chrome yoksa SKIP)
// Senaryo (tablette 2 dakikalık denemenin aynısı):
//   0) İnternet varken: ofis girişi, anahtar, kasa açık, bir üretici; son /gun ve cari cihazda saklanır.
//   1) "Uçak modu": bütün /api istekleri kesilir; sayfa yeniden açılır → "Çevrimdışı · son veri HH:MM · 0 kayıt bekliyor".
//   2) Yeni müşteri → geçici numara (G-O-1) ve "Çevrimdışı kaydedildi".
//   3) Tahsilat → "çevrimdışı kaydedildi"; satırda "2 kayıt bekliyor". Gün sonu sayfasında B-104 notu.
//   4) Çıkış engeli: bekleyen kayıt varken çıkış yapılmaz.
//   5) "Uçak modu kapat": istekler serbest → kayıtlar gider, gerçek sıra numarası bilgisi, satır kaybolur; D1'de satırlar.
//   6) 390 px'te satır yatay taşma yapmaz; ekran görüntüleri yd19-*.png.
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { baslat } from "./sunucu.mjs";

const EKRAN = process.env.EKRAN_KLASOR || "/tmp/sira-ekran";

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

// e2e.mjs ile aynı taban (schema.sql kasa ve cariyi içerir) + YD19 yedek sahibi göçü.
const { sunucu, db } = await baslat(0, { gocler: ["goc-kasa-acilis.sql", "goc-yedek-sahip.sql"] });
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

// Gerçek uçak modu: service worker'ın kendi istekleri de keser (page.route SW isteklerini yakalamaz).
async function ucakModu(sayfa, acik) {
  await sayfa.context().setOffline(acik);
}
async function satirMetni(sayfa) {
  return sayfa.evaluate(() => {
    const b = document.getElementById("cevrimdisi-bant");
    return b && !b.classList.contains("gizli") ? document.getElementById("cevrimdisi-satir").textContent : "";
  });
}

try {
  const ctx = await tarayici.newContext({ viewport: { width: 1366, height: 900 }, locale: "tr-TR", timezoneId: "Europe/Istanbul" });
  const ofis = await ctx.newPage();
  ofis.on("pageerror", (e) => hatalar.push("ofis JS: " + e.message));
  // ------------------------------------------------ 0) internet varken hazırlık
  await ofis.goto(SITE + "/yaghane/");
  await ofis.fill("#ad", "ofis1");
  await ofis.fill("#sifre", "ofis-sifresi-1");
  await ofis.click("#gir");
  await ofis.waitForURL("**/yaghane/ofis.html");
  await ofis.goto(SITE + "/yaghane/ofis.html?saha=0#anahtar");
  await ofis.waitForSelector("button:has-text(\"Fabrika anahtarı oluştur\")");
  await ofis.click("button:has-text(\"Fabrika anahtarı oluştur\")");
  await ofis.waitForSelector("canvas.qr");
  const ay = await ctx.request.put(SITE + "/api/yaghane/ayar", { data: { kasa_acik: 1, ucret_kg: 5 }, headers: { Origin: SITE } });
  check(ay.status() === 200, "kasa açıldı");
  // Aynı belgede yalnız # değişince sayfa yenilenmez; kasa_acik ayarının gelmesi için yeniden yükle.
  await ofis.goto(SITE + "/yaghane/ofis.html?gorunum=yeni&saha=0#ureticiler");
  await ofis.reload();
  await ofis.waitForSelector("#ureticiler-yeni", { timeout: 15000 });
  await ofis.click("#ureticiler-yeni");
  await ofis.fill("#ureticiler-yeni-ad", "Deneme Üretici");
  await ofis.click("#ureticiler-yeni-ad >> xpath=ancestor::form//button[@type='submit']");
  await ofis.waitForTimeout(1500);
  check((await db.prepare("SELECT COUNT(*) AS n FROM uretici").first()).n === 1, "üretici eklendi");
  await ofis.reload();
  await ofis.waitForTimeout(2500);
  const sakli = await ofis.evaluate(() => [Boolean(localStorage.getItem("zs_cevrimdisi_gun")), Boolean(localStorage.getItem("zs_cevrimdisi_cari"))]);
  check(sakli[0], "son /gun cihazda saklı");
  check(sakli[1], "şifreli cari cihazda saklı");
  const sakliMetin = await ofis.evaluate(() => (localStorage.getItem("zs_cevrimdisi_cari") || "") + (localStorage.getItem("zs_cevrimdisi_gun") || ""));
  check(!sakliMetin.includes("Deneme Üretici"), "saklı veride düz isim yok");
  check((await satirMetni(ofis)) === "", "internet varken çevrimdışı satırı yok");

  // ------------------------------------------------ 1) uçak modu → aç
  await ucakModu(ofis, true);
  await ofis.goto(SITE + "/yaghane/ofis.html?gorunum=yeni&saha=0#sira");
  await ofis.waitForTimeout(4000);
  let satir = await satirMetni(ofis);
  check(/^Çevrimdışı · son veri \d{2}:\d{2} · 0 kayıt bekliyor/.test(satir), "üst satır: " + satir);
  await ofis.screenshot({ path: join(EKRAN, "yd19-1-cevrimdisi-acilis.png") });
  // Gerçek soğuk açılış: internet yokken sayfa baştan yüklenir (service worker sayfayı verir, liste saklı veriden gelir).
  let sogukHata = "";
  try {
    await ofis.reload({ waitUntil: "load", timeout: 15000 });
  } catch (e) {
    sogukHata = String(e.message).split("\n")[0];
  }
  check(!sogukHata, "internetsiz yeniden yükleme sayfayı açar: " + sogukHata);
  await ofis.waitForTimeout(4000);
  satir = await satirMetni(ofis);
  check(/^Çevrimdışı · son veri \d{2}:\d{2} · 0 kayıt bekliyor/.test(satir), "soğuk açılış üst satırı: " + satir);
  check(await ofis.locator("#yeni-ac").count() > 0, "soğuk açılışta Yeni müşteri düğmesi var");
  await ofis.screenshot({ path: join(EKRAN, "yd19-1b-soguk-acilis.png") });

  // ------------------------------------------------ 2) yeni müşteri
  await ofis.click("#yeni-ac");
  await ofis.waitForSelector("#yeni-form:not(.gizli)");
  await ofis.fill("#y-kasa", "3");
  await ofis.fill("#y-kg", "150");
  await ofis.click("#yeni-form button[type=submit]");
  await ofis.waitForTimeout(1500);
  const govde = await ofis.textContent("body");
  check(/Çevrimdışı kaydedildi · geçici no G-O-1/.test(govde), "yeni müşteri geçici numara aldı");
  satir = await satirMetni(ofis);
  check(/1 kayıt bekliyor/.test(satir), "satırda 1 kayıt bekliyor: " + satir);
  await ofis.screenshot({ path: join(EKRAN, "yd19-2-yeni-musteri.png") });
  const kuyruk = await ofis.evaluate(() => localStorage.getItem("zs_ofis_kuyruk") || "");
  check(!/"ad"\s*:|telefon|tutar_kurus/.test(kuyruk), "kuyrukta düz isim/telefon/tutar yok");

  // ------------------------------------------------ 3) tahsilat
  await ofis.goto(SITE + "/yaghane/ofis.html?gorunum=yeni&saha=0#ureticiler");
  await ofis.waitForTimeout(2000);
  await ofis.click("text=Deneme Üretici");
  await ofis.waitForTimeout(800);
  // Üretici kartındaki "₺ Tahsilat al" (#kart-tahsilat); üst çubuktaki aynı adlı düğme seçim modunu açar.
  await ofis.waitForSelector("#kart-tahsilat", { timeout: 10000 });
  await ofis.click("#kart-tahsilat");
  await ofis.waitForSelector("#tahsilat-tutar", { timeout: 10000 });
  await ofis.fill("#tahsilat-tutar", "500");
  await ofis.click("button:has-text(\"500 TL tahsil et\")");
  // YD23: borcu olmayan müşteriden tahsilat bir kez sorulur; ikinci basışta kaydedilir (çift tık sayılmaz).
  check(/Borcu yok, 500 TL yazdın/.test(await ofis.textContent("[data-tutar-onay]")), "borçsuz tahsilat soruldu");
  await ofis.waitForTimeout(800);
  await ofis.click("button:has-text(\"Evet, 500 TL kaydet\")");
  await ofis.waitForTimeout(1500);
  check(/tahsilat çevrimdışı kaydedildi/.test(await ofis.textContent("body")), "tahsilat çevrimdışı kaydedildi");
  satir = await satirMetni(ofis);
  check(/2 kayıt bekliyor/.test(satir), "satırda 2 kayıt bekliyor: " + satir);
  await ofis.goto(SITE + "/yaghane/ofis.html?gorunum=yeni&saha=0#gunsonu");
  await ofis.waitForTimeout(1500);
  check(/B-104/.test(await ofis.textContent("body")), "gün sonu: B-104 notu");
  await ofis.screenshot({ path: join(EKRAN, "yd19-3-gunsonu-b104.png") });

  // ------------------------------------------------ 4) çıkış engeli
  const cikis = ofis.locator("#cikis");
  if (await cikis.count()) {
    await cikis.click();
    await ofis.waitForTimeout(500);
    check(/gönderilmemiş kayıt var.*Çıkış yapılmadı/.test(await ofis.textContent("body")), "bekleyen kayıt varken çıkış yok");
    check(Boolean(await ofis.evaluate(() => localStorage.getItem("zs_ofis_kuyruk"))), "kuyruk yerinde");
  }

  // Ayrıntı: bekleyen kayıtlar listesi
  await ofis.click("#cevrimdisi-satir");
  check((await ofis.locator("#cevrimdisi-bekleyen-liste li").count()) === 2, "bekleyen listesinde 2 kayıt");
  await ofis.screenshot({ path: join(EKRAN, "yd19-4-bekleyenler.png") });

  // ------------------------------------------------ 5) uçak modu kapat → gerçek numaralar
  await ucakModu(ofis, false);
  await ofis.goto(SITE + "/yaghane/ofis.html?gorunum=yeni&saha=0#sira");
  await ofis.waitForTimeout(6000);
  const sira = await db.prepare("SELECT sira_no FROM sira ORDER BY id").all();
  check(sira.results.length === 1 && Number(sira.results[0].sira_no) > 0, "yeni müşteri sunucuda gerçek numara aldı");
  check((await db.prepare("SELECT COUNT(*) AS n FROM cari_hareket").first()).n >= 1, "tahsilat sunucuda");
  check((await db.prepare("SELECT COUNT(*) AS n FROM kasa_hareket").first()).n >= 1, "tahsilatın kasa satırı sunucuda");
  check(/G-O-1 → \d+\. sıra/.test(await ofis.textContent("body")), "kâtibe gerçek numara satırı");
  satir = await satirMetni(ofis);
  check(satir === "", "kayıtlar gidince satır kaybolur: " + satir);
  await ofis.screenshot({ path: join(EKRAN, "yd19-5-gercek-numara.png") });

  // ------------------------------------------------ 6) 390 px taşma
  const tel = await tarayici.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "tr-TR", timezoneId: "Europe/Istanbul", storageState: await ctx.storageState() });
  const tSayfa = await tel.newPage();
  await tSayfa.goto(SITE + "/yaghane/ofis.html?gorunum=yeni&saha=0#sira");
  await tSayfa.waitForTimeout(2500);
  await ucakModu(tSayfa, true);
  await tSayfa.reload();
  await tSayfa.waitForTimeout(4000);
  const tasma = await tSayfa.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(tasma <= 0, "390 px yatay taşma yok (" + tasma + ")");
  await tSayfa.screenshot({ path: join(EKRAN, "yd19-6-telefon.png") });
  await tel.close();
} catch (e) {
  bad++;
  console.log("FAIL beklenmeyen: " + String(e && e.stack ? e.stack : e).split("\n").slice(0, 3).join(" | "));
} finally {
  await tarayici.close();
  sunucu.close();
}
check(hatalar.length === 0, "sayfa JS hatası yok: " + hatalar.join(" | "));
if (bad) {
  console.log("FAIL " + (n - bad) + "/" + n + " YD19 e2e");
  process.exit(1);
}
console.log("PASS " + n + "/" + n + " YD19 e2e");
