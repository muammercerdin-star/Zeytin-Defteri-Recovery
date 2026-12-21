// YD9.1 uçtan uca (gerçek tarayıcı, Playwright). YAZILDI, BU OTURUMDA ÇALIŞTIRILMADI: denetçi çalıştırır.
//   node --no-warnings tests/sira_e2e/e2e_yd9_1.mjs   (Playwright ya da Chrome yoksa SKIP, çıkış 0)
// Senaryo: patron uzaktan destek iznini açar; aynı fabrikanın NORMAL ofis sekmesi açıktır (pencere yok).
//   Konsola "Bu cihazı 30 gün hatırla" işaretlenerek girilir (çerez 30 gün); destek oturumu açılır, destek sekmesinde
//   kapasite değiştirilir. Normal ofis sekmesinde terminal penceresi açılır: tarama satırları ve
//   "Ayar güncellendi: kapasite … → 1700" satırı görünür; destek sekmesinde pencere yoktur. Konsoldan oturum kapatılır:
//   ofis sekmesinde kapanış satırı çıkar, pencere 60 sn sonra kalkar. Konsol telefon genişliğinde (390 px) yatay
//   kaydırmasız kart düzeninde açılır ve ekran görüntüsü alınır.
// Ofis sekmesinin saati Playwright'in sahte saatiyle (page.clock) ileri alınır; /gun yoklaması 15 sn'dir.
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { baslat } from "./sunucu.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const SAHTE_ANAHTAR = "SAHTE-E2E-ANAHTARI-yalniz-yerel-deneme-0123";
const KAPANIS = "Destek oturumu kapatıldı. İyi çalışmalar.";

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

const cikti = process.env.SIRA_EKRAN || "/tmp/sira-ekran";
mkdirSync(cikti, { recursive: true });
const { sunucu, db } = await baslat(0, {
  gocler: ["goc-sms.sql", "goc-istasyon.sql", "goc-yetki.sql", "goc-stok.sql", "goc-destek.sql"],
  env: { DESTEK_ANAHTARI: SAHTE_ANAHTAR },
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
const sayfaHatalari = [];
function izle(sayfa, ad) {
  sayfa.on("console", (m) => {
    if (m.type() === "error" && /Content Security Policy|Refused/.test(m.text())) {
      sayfaHatalari.push(ad + ": " + m.text());
    }
  });
  sayfa.on("pageerror", (e) => sayfaHatalari.push(ad + " JS: " + e.message));
}
async function girisYap(sayfa, ad, sifre, hedef) {
  await sayfa.goto(SITE + "/yaghane/");
  await sayfa.fill("#ad", ad);
  await sayfa.fill("#sifre", sifre);
  await sayfa.click("#gir");
  await sayfa.waitForURL("**/yaghane/" + hedef);
}
// Sahte saati 5'er sn ilerletir (runFor: aradaki /gun yoklamaları ve satır satır yazım zamanlayıcıları çalışsın); kosul doğrulanınca durur.
async function bekleKosul(sayfa, enCokMs, kosul) {
  for (let t = 0; t <= enCokMs; t += 5000) {
    if (await sayfa.evaluate(kosul).catch(() => false)) {
      return true;
    }
    await sayfa.clock.runFor(5000);
    await sayfa.waitForTimeout(80);
  }
  return sayfa.evaluate(kosul).catch(() => false);
}
const satirlar = (sayfa) => sayfa.$$eval(".destek-ekrani-satir", (l) => l.map((x) => x.textContent));

try {
  // ------------------------------------------------ kurulum: normal ofis sekmesi, patron izni
  const ofisCtx = await tarayici.newContext({ viewport: { width: 1366, height: 900 }, locale: "tr-TR", timezoneId: "Europe/Istanbul" });
  const ofis = await ofisCtx.newPage();
  izle(ofis, "ofis");
  await ofis.clock.install();
  await girisYap(ofis, "ofis1", "ofis-sifresi-1", "ofis.html");
  await ofis.waitForSelector("#yeni-ac");
  const api = ofisCtx.request;
  const pr = await api.post(SITE + "/api/yaghane/kullanicilar", { data: { kullanici_adi: "patron1", sifre: "patron-sifresi-1", rol: "patron" }, headers: { Origin: SITE } });
  check(pr.status() === 201, "patron hesabı açıldı");
  const mus = await api.post(SITE + "/api/yaghane/sira", { data: { op_id: "op-e2e-yd91-0001", kasa: 3, kg: 347, ad_sifreli: "1." + "Q".repeat(40) }, headers: { Origin: SITE } });
  check(mus.status() === 201, "bir müşteri eklendi");
  const patCtx = await tarayici.newContext({ viewport: { width: 1366, height: 900 }, locale: "tr-TR", timezoneId: "Europe/Istanbul" });
  const pat = await patCtx.newPage();
  izle(pat, "patron");
  await girisYap(pat, "patron1", "patron-sifresi-1", "ofis.html");
  const izin = await patCtx.request.put(SITE + "/api/yaghane/ayar", { data: { destek_izni: 1 }, headers: { Origin: SITE } });
  check(izin.status() === 200, "patron uzaktan destek iznini açtı");
  await ofis.clock.runFor(16000);
  await ofis.waitForTimeout(200);
  check((await ofis.$$(".destek-ekrani")).length === 0, "oturum yokken ofiste pencere yok (A8)");
  check(!(await ofis.evaluate(() => document.documentElement.classList.contains("destek-ekrani-acik"))), "oturum yokken alt boşluk yok");

  // ------------------------------------------------ konsol: 30 gün hatırla
  const dCtx = await tarayici.newContext({ viewport: { width: 1366, height: 900 }, locale: "tr-TR", timezoneId: "Europe/Istanbul" });
  const konsol = await dCtx.newPage();
  izle(konsol, "konsol");
  await konsol.goto(SITE + "/destek/");
  await konsol.waitForSelector("#giris-form:not(.gizli)");
  check(!(await konsol.isChecked("#hatirla")), "hatırla kutusu varsayılan işaretsiz");
  await konsol.fill("#anahtar", SAHTE_ANAHTAR);
  await konsol.check("#hatirla");
  const [girisCevap] = await Promise.all([
    konsol.waitForResponse((r) => r.url().endsWith("/api/destek/giris")),
    konsol.click("#giris-form button[type=submit]"),
  ]);
  const cerez = (await girisCevap.headerValue("set-cookie")) || "";
  check(/Max-Age=2592000/.test(cerez) && /Path=\/api\/destek/.test(cerez) && /HttpOnly/.test(cerez), "hatırla: konsol çerezi 30 gün, /api/destek, HttpOnly");
  await konsol.waitForSelector("#liste:not(.gizli) table");

  // ------------------------------------------------ destek oturumu aç, ayar değiştir
  await konsol.click("#fabrikalar button:has-text(\"Ayrıntı\")");
  await konsol.waitForSelector("#ayrinti:not(.gizli) button:has-text(\"Destek oturumu aç\")");
  const [sekme] = await Promise.all([dCtx.waitForEvent("page"), konsol.click("button:has-text(\"Destek oturumu aç\")")]);
  izle(sekme, "destek-panel");
  await sekme.waitForURL("**/yaghane/ofis.html");
  await sekme.waitForSelector(".destek-serit");
  const onceKap = Number((await db.prepare("SELECT kapasite_kg_saat AS k FROM yaghane").first()).k);
  await sekme.evaluate(() => {
    document.getElementById("kapasite").value = "1700";
    document.getElementById("ayar-form").requestSubmit();
  });
  await sekme.waitForTimeout(800);
  const o = await db.prepare("SELECT islem, eski, yeni FROM olay WHERE kod = 'DESTEK_ISLEM' ORDER BY id DESC LIMIT 1").first();
  check(o && o.islem === "ayar_kapasite" && Number(o.eski) === onceKap && Number(o.yeni) === 1700, "olay: ayar_kapasite önce → sonra (" + JSON.stringify(o) + ")");
  check((await sekme.$$(".destek-ekrani")).length === 0, "destek sekmesinde terminal penceresi yok (mor şerit var)");

  // ------------------------------------------------ normal ofis sekmesinde pencere
  const acildi = await bekleKosul(ofis, 30000, () => Boolean(document.querySelector(".destek-ekrani")));
  check(acildi, "normal ofis sekmesinde destek penceresi açıldı");
  check(((await ofis.textContent(".destek-ekrani-ad").catch(() => "")) || "").includes("Uzaktan destek bağlı — Zeytin Defteri teknik ekibi"), "pencere başlığı");
  await bekleKosul(ofis, 30000, () => [...document.querySelectorAll(".destek-ekrani-satir")].some((x) => x.textContent.includes("kapasite")));
  const yazilan = await satirlar(ofis);
  check(yazilan.some((x) => /^Bağlantı süresi: \d+ ms$/.test(x)), "tarama: bağlantı süresi (ms)");
  check(yazilan.some((x) => x.startsWith("Sunucu sürümü:")), "tarama: sürüm");
  check(yazilan.some((x) => /^Saat farkı: [+-]?\d+ sn$/.test(x)), "tarama: saat farkı");
  check(yazilan.includes("Tarama tamamlandı."), "tarama tamamlandı");
  check(yazilan.some((x) => x.includes("Destek oturumu açıldı")), "açılış satırı");
  check(yazilan.some((x) => x.includes("Ayar güncellendi: kapasite " + onceKap + " → 1700")), "\"Ayar güncellendi\" satırı (önce → sonra)");
  const tumu = yazilan.join("\n");
  for (const yasak of ["347", "QQQQ", "[FABRİKA ADI]", "ofis1", "patron1", "~destek", " kg", "TL"]) {
    check(!tumu.includes(yasak), "pencerede yok: " + yasak);
  }
  check(await ofis.evaluate(() => document.documentElement.classList.contains("destek-ekrani-acik")), "alt boşluk eklendi");
  const ortusme = await ofis.evaluate(() => {
    const p = document.querySelector(".destek-ekrani").getBoundingClientRect();
    return parseFloat(getComputedStyle(document.body).paddingBottom) >= p.height;
  });
  check(ortusme, "sayfa içeriği pencerenin altında kalmaz (alt boşluk ≥ pencere yüksekliği)");
  await ofis.screenshot({ path: cikti + "/yd9-1-1-ofis-destek-ekrani.png" });
  await ofis.click(".destek-ekrani-dugme");
  check(await ofis.evaluate(() => document.querySelector(".destek-ekrani").classList.contains("kucuk") && sessionStorage.getItem("zs_destek_ekrani_kucuk") === "1"), "küçültüldü, tercih hatırlandı");
  await ofis.click(".destek-ekrani-dugme");

  // ------------------------------------------------ kapanış
  await konsol.bringToFront();
  await konsol.click("button:has-text(\"Destek oturumunu kapat\")");
  await konsol.waitForTimeout(500);
  const kapandi = await bekleKosul(ofis, 30000, () => [...document.querySelectorAll(".destek-ekrani-satir")].some((x) => x.textContent.endsWith("Destek oturumu kapatıldı. İyi çalışmalar.")));
  check(kapandi, "kapanış satırı: " + KAPANIS);
  await ofis.screenshot({ path: cikti + "/yd9-1-2-ofis-kapanis.png" });
  await ofis.clock.runFor(30000);
  await ofis.waitForTimeout(100);
  check((await ofis.$$(".destek-ekrani")).length === 1, "30 sn sonra pencere hâlâ açık");
  await ofis.clock.runFor(31000);
  await ofis.waitForTimeout(200);
  check((await ofis.$$(".destek-ekrani")).length === 0, "60 sn sonra pencere kapandı");
  check(!(await ofis.evaluate(() => document.documentElement.classList.contains("destek-ekrani-acik"))), "alt boşluk kalktı");

  // ------------------------------------------------ konsol telefon genişliğinde (390 px)
  await konsol.setViewportSize({ width: 390, height: 844 });
  await konsol.reload();
  await konsol.waitForSelector("#liste:not(.gizli) table");
  check(await konsol.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "390 px: yatay kaydırma yok");
  check(await konsol.evaluate(() => getComputedStyle(document.querySelector(".konsol-tablo tr:not(.baslik-satir)")).display === "grid"), "390 px: fabrika satırı iki sütunlu kart (YD18.2)");
  check(await konsol.evaluate(() => getComputedStyle(document.querySelector(".konsol-tablo .baslik-satir")).display === "none"), "390 px: başlık satırı gizli");
  await konsol.screenshot({ path: cikti + "/yd9-1-3-konsol-390.png", fullPage: true });
  await konsol.click("#fabrikalar button:has-text(\"Ayrıntı\")");
  await konsol.waitForSelector("#ayrinti:not(.gizli)");
  check(await konsol.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "390 px ayrıntı: yatay kaydırma yok");
  await konsol.screenshot({ path: cikti + "/yd9-1-4-konsol-390-ayrinti.png", fullPage: true });
  check(sayfaHatalari.length === 0, "CSP ihlali ya da sayfa hatası yok: " + sayfaHatalari.join(" | "));
} catch (e) {
  bad++;
  console.log("FAIL beklenmeyen: " + String(e && e.stack ? e.stack : e).split("\n").slice(0, 3).join(" "));
} finally {
  await tarayici.close();
  sunucu.close();
}

console.log((bad === 0 ? "PASS " : "FAIL ") + (n - bad) + "/" + n + " YD9.1 uçtan uca");
process.exit(bad === 0 ? 0 : 1);
