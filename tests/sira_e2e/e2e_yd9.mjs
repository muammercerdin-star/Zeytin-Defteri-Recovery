// YD9 uçtan uca (gerçek tarayıcı, Playwright). YAZILDI, BU OTURUMDA ÇALIŞTIRILMADI: denetçi çalıştırır.
//   node --no-warnings tests/sira_e2e/e2e_yd9.mjs   (Playwright ya da Chrome yoksa SKIP, çıkış 0)
// Senaryo 1 — kendiliğinden güncelleme: yayındaki sürüm (ASSETS'teki sw.js SURUM) değişince
//   * boştaki havuzcu ekranı (60 sn dokunuşsuz, form kapalı, kuyruk boş) kendiliğinden yenilenir ve "Sistem güncellendi" der,
//   * yeni müşteri formu açık ve yazı girilmiş ofis ekranı YENİLENMEZ; 30 dakika sonra "Yeni sürüm hazır — Yenile" şeridi çıkar.
// Senaryo 2 — destek oturumu: patron izni açar; konsola sahte test anahtarıyla girilir; "Destek oturumu aç" yeni sekmede ofis
//   panelini açar; isimler "(gizli)", şerit görünür; bir ayar değişikliği yapılır; patronun "Destek işlemleri"nde görünür;
//   yasak bir iş (yeni müşteri) sunucuda 403 alır.
// Saat Playwright'in sahte saatiyle (page.clock) ileri alınır; gerçek bekleme yoktur.
import { createRequire } from "node:module";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { baslat } from "./sunucu.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const DS = await import(join(root, "cloud/zeytin-sira/src/destek.mjs"));
const SW = readFileSync(join(root, "web/sira/yaghane/sw.js"), "utf8");
// Ekranların bugünkü sürümü sw.js'ten okunur (YD9: zs-38, YD9.1: zs-39); sabit sürüm aranmaz.
const GUNCEL = DS.surumOku(SW);
const SAHTE_ANAHTAR = "SAHTE-E2E-ANAHTARI-yalniz-yerel-deneme-0123";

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

// Yayındaki web sürümü: sahte ASSETS yalnız /yaghane/sw.js'i sunar; metin testte değiştirilir.
const assets = { metin: SW };
assets.fetch = async () => new Response(assets.metin, { status: 200 });
function yayindakiSurum(surum) {
  assets.metin = SW.replace(/const SURUM = "zs-[0-9]+";/, "const SURUM = \"" + surum + "\";");
  DS.webSurumOnbellegiSifirla();
}

const cikti = process.env.SIRA_EKRAN || "/tmp/sira-ekran";
mkdirSync(cikti, { recursive: true });
const { sunucu, db } = await baslat(0, {
  gocler: ["goc-sms.sql", "goc-istasyon.sql", "goc-yetki.sql", "goc-stok.sql", "goc-destek.sql"],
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
async function bekle(sayfa, ms) {
  // Sahte saati adım adım ilerletir: aradaki /gun yoklamaları ve 5 sn'lik denetimler çalışsın.
  for (let t = 0; t < ms; t += 5000) {
    await sayfa.clock.fastForward(5000);
    await sayfa.waitForTimeout(50);
  }
}

try {
  yayindakiSurum(GUNCEL);
  // ------------------------------------------------ Senaryo 1: kendiliğinden güncelleme
  const havCtx = await tarayici.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "tr-TR", timezoneId: "Europe/Istanbul" });
  const hav = await havCtx.newPage();
  izle(hav, "havuzcu");
  await hav.clock.install();
  await girisYap(hav, "havuz1", "havuz-sifresi-1", "havuzcu.html");
  await hav.waitForSelector("#yeni-ac");

  const ofisCtx = await tarayici.newContext({ viewport: { width: 1366, height: 900 }, locale: "tr-TR", timezoneId: "Europe/Istanbul" });
  const ofis = await ofisCtx.newPage();
  izle(ofis, "ofis");
  await ofis.clock.install();
  await girisYap(ofis, "ofis1", "ofis-sifresi-1", "ofis.html");
  await ofis.waitForSelector("#yeni-ac");
  await ofis.click("#yeni-ac");
  await ofis.fill("#y-kasa", "7");
  await ofis.evaluate(() => {
    window.__yenilenmedi = true;
  });
  await hav.evaluate(() => {
    window.__yenilenmedi = true;
  });

  yayindakiSurum("zs-9999");
  // Yenilenene kadar 5'er sn ilerlet; yenilenince dur (5 sn'lik not, saat ileri sarılırsa kapanır).
  for (let t = 0; t < 90 * 1000; t += 5000) {
    await hav.clock.fastForward(5000);
    await hav.waitForTimeout(50);
    const yenilendi = await hav.evaluate(() => window.__yenilenmedi !== true).catch(() => false);
    if (yenilendi) {
      break;
    }
  }
  await hav.waitForSelector(".zs-guncelle-not", { timeout: 10000 }).catch(() => null);
  check(await hav.evaluate(() => window.__yenilenmedi !== true), "boştaki havuzcu ekranı yeni sürümde kendiliğinden yenilendi");
  check(((await hav.textContent(".zs-guncelle-not").catch(() => "")) || "").includes("Sistem güncellendi"), "yenilenince 'Sistem güncellendi' notu");
  await hav.screenshot({ path: cikti + "/yd9-1-havuzcu-guncellendi.png" });

  await bekle(ofis, 90 * 1000);
  check(await ofis.evaluate(() => window.__yenilenmedi === true), "form açık ve yazı girilmiş ofis ekranı YENİLENMEDİ");
  check((await ofis.inputValue("#y-kasa")) === "7", "ofisteki yazılmış değer kaybolmadı");
  await bekle(ofis, 30 * 60 * 1000);
  check(await ofis.isVisible(".zs-guncelle-serit"), "30 dakika sonra 'Yeni sürüm hazır — Yenile' şeridi");
  check(await ofis.evaluate(() => window.__yenilenmedi === true), "şeritten sonra da zorla yenilenmedi");
  await ofis.screenshot({ path: cikti + "/yd9-2-ofis-serit.png" });
  yayindakiSurum(GUNCEL);

  // ------------------------------------------------ Senaryo 2: destek oturumu ile ayar değişikliği
  const api = ofisCtx.request;
  const pr = await api.post(SITE + "/api/yaghane/kullanicilar", { data: { kullanici_adi: "patron1", sifre: "patron-sifresi-1", rol: "patron" }, headers: { Origin: SITE } });
  check(pr.status() === 201, "patron hesabı açıldı");
  const mus = await api.post(SITE + "/api/yaghane/sira", { data: { op_id: "op-e2e-yd9-0001", kasa: 3, kg: 300, ad_sifreli: "1." + "Q".repeat(40) }, headers: { Origin: SITE } });
  check(mus.status() === 201, "şifreli adlı bir müşteri eklendi");
  const patCtx = await tarayici.newContext({ viewport: { width: 1366, height: 900 }, locale: "tr-TR", timezoneId: "Europe/Istanbul" });
  const pat = await patCtx.newPage();
  izle(pat, "patron");
  await girisYap(pat, "patron1", "patron-sifresi-1", "ofis.html");
  const izin = await patCtx.request.put(SITE + "/api/yaghane/ayar", { data: { destek_izni: 1 }, headers: { Origin: SITE } });
  check(izin.status() === 200, "patron uzaktan destek iznini açtı");

  const dCtx = await tarayici.newContext({ viewport: { width: 1366, height: 900 }, locale: "tr-TR", timezoneId: "Europe/Istanbul" });
  const konsol = await dCtx.newPage();
  izle(konsol, "konsol");
  await konsol.goto(SITE + "/destek/");
  await konsol.waitForSelector("#giris-form:not(.gizli)");
  await konsol.fill("#anahtar", SAHTE_ANAHTAR);
  await konsol.click("#giris-form button[type=submit]");
  await konsol.waitForSelector("#liste:not(.gizli) table");
  check((await konsol.textContent("#fabrikalar")).includes("ornekyaghane"), "konsol fabrika listesini gösterir");
  check(!(await konsol.textContent("#fabrikalar")).includes("[FABRİKA ADI]"), "konsolda fabrika adı yok, yalnız kısa ad");
  await konsol.click("#fabrikalar button:has-text(\"Ayrıntı\")");
  await konsol.waitForSelector("#ayrinti:not(.gizli) button:has-text(\"Destek oturumu aç\")");
  const [sekme] = await Promise.all([dCtx.waitForEvent("page"), konsol.click("button:has-text(\"Destek oturumu aç\")")]);
  izle(sekme, "destek-panel");
  await sekme.waitForURL("**/yaghane/ofis.html");
  await sekme.waitForSelector(".destek-serit");
  check(await sekme.evaluate(() => document.documentElement.classList.contains("destek-oturumu")), "panel destek oturumunda");
  check((await sekme.textContent(".destek-serit")).includes("Uzaktan destek oturumu"), "destek şeridi görünür");
  await sekme.waitForSelector("td.ad, td:has-text(\"(gizli)\")", { timeout: 5000 }).catch(() => null);
  check((await sekme.content()).includes("(gizli)"), "isimler (gizli) görünür");
  check(await sekme.isHidden("#yeni-ac"), "Yeni müşteri düğmesi gizli");
  await sekme.screenshot({ path: cikti + "/yd9-3-destek-panel.png", fullPage: true });

  await sekme.evaluate(() => {
    document.getElementById("kapasite").value = "1700";
    document.getElementById("ayar-form").requestSubmit();
  });
  await sekme.waitForTimeout(800);
  const y = await db.prepare("SELECT kapasite_kg_saat FROM yaghane").first();
  check(Number(y.kapasite_kg_saat) === 1700, "destek oturumuyla ayar değişti (kapasite 1700)");
  const o = await db.prepare("SELECT kod, destek, islem FROM olay WHERE kod = 'DESTEK_ISLEM' ORDER BY id DESC LIMIT 1").first();
  // YD9.1: tek sayısal alan değiştiğinde işlem adı alanı da taşır (ayar_kapasite, önce → sonra).
  check(o && o.destek === 1 && /^ayar(_[a-z_]+)?$/.test(o.islem), "ayar değişikliği destek işareti ile olaya düştü (" + (o && o.islem) + ")");
  const yasak = await dCtx.request.post(SITE + "/api/yaghane/sira", { data: { op_id: "op-e2e-yd9-0002", kasa: 1, kg: 100 }, headers: { Origin: SITE } });
  check(yasak.status() === 403, "destek oturumu yeni müşteri kaydedemez (403)");

  await pat.reload();
  await pat.waitForSelector("#destek-izni-kart", { timeout: 10000 }).catch(() => null);
  const kart = (await pat.textContent("#destek-izni-kart").catch(() => "")) || "";
  check((kart.includes("Ayar değiştirildi") || kart.includes("Ayar güncellendi")) && kart.includes("Destek oturumu açıldı"), "patron 'Destek işlemleri'nde açılışı ve ayar değişikliğini görür");
  await pat.screenshot({ path: cikti + "/yd9-4-patron-destek-islemleri.png", fullPage: true });

  const kapat = await patCtx.request.put(SITE + "/api/yaghane/ayar", { data: { destek_izni: 0 }, headers: { Origin: SITE } });
  check(kapat.status() === 200, "patron izni kapattı");
  const sonra = await dCtx.request.get(SITE + "/api/yaghane/gun");
  check(sonra.status() === 401, "izin kapanınca destek sekmesi sonraki istekte 401");
  check(sayfaHatalari.length === 0, "CSP ihlali ya da sayfa hatası yok: " + sayfaHatalari.join(" | "));
} catch (e) {
  bad++;
  console.log("FAIL beklenmeyen: " + String(e && e.stack ? e.stack : e).split("\n").slice(0, 3).join(" "));
} finally {
  await tarayici.close();
  sunucu.close();
}

console.log((bad === 0 ? "PASS " : "FAIL ") + (n - bad) + "/" + n + " YD9 uçtan uca");
process.exit(bad === 0 ? 0 : 1);
