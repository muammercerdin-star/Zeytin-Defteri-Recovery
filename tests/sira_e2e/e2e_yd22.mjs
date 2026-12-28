// YD22 uçtan uca (gerçek tarayıcı): kantar tableti brüt onayı, kiloyu düzelt, dara ekranı, özet = ofis, /kur kapısı,
// iptal → kullanıcı girişi. KANTAR_EKRAN=800x992 node --no-warnings tests/sira_e2e/e2e_yd22.mjs (Playwright yoksa SKIP).
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { baslat } from "./sunucu.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const EKRAN_KLASOR = process.env.EKRAN_KLASOR || "/tmp/sira-ekran";
// Telefon denetimi: KANTAR_EKRAN=390x760 EKRAN_ONEK=tel390 ile aynı akış telefon boyunda koşar.
const [KW, KH] = (process.env.KANTAR_EKRAN || "800x1280").split("x").map(Number);
const ONEK = process.env.EKRAN_ONEK || "yd12-1";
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

const OLCULER = [];
async function ekranAl(sayfa, ad) {
  await sayfa.screenshot({ path: join(EKRAN_KLASOR, ONEK + "-" + ad + ".png"), fullPage: true });
  if (TELEFON) {
    await sayfa.evaluate(() => window.scrollTo(0, 0));
    await sayfa.screenshot({ path: join(EKRAN_KLASOR, ONEK + "-" + ad + "-gorunen.png") });
  }
  const o = await sayfa.evaluate(() => ({ h: document.documentElement.scrollHeight, w: document.documentElement.scrollWidth, ih: window.innerHeight, iw: window.innerWidth }));
  OLCULER.push(ad + " " + o.w + "x" + o.h + " / ekran " + o.iw + "x" + o.ih);
  check(o.w <= o.iw + 1, ad + ": yana taşma yok (" + o.w + " > " + o.iw + ")");
  if (TELEFON && KH >= 740 && ["K1", "K2", "K5"].includes(ad)) {
    check(o.h <= o.ih + 1, ad + ": telefon ekranına kaydırmadan sığıyor (" + o.h + " > " + o.ih + ")");
  }
}

const { sunucu, db } = await baslat(0, {
  gocler: ["goc-sms.sql", "goc-istasyon.sql", "goc-yetki.sql", "goc-stok.sql", "goc-destek.sql", "goc-cihaz.sql", "goc-kabul.sql", "goc-arac.sql"],
  env: { SMS_WEBHOOK_URL: "https://ornek.invalid/sms" },
});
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

async function davetVeEsle(patron, cihazCtx, ad, rol, beklenenUrl) {
  await patron.fill("#cihaz-ad", ad);
  await patron.selectOption("#cihaz-rol", rol);
  await patron.click("#cihaz-ekle-dugme");
  await patron.waitForSelector("#cihaz-davet-link");
  const baglanti = await patron.inputValue("#cihaz-davet-link");

  const cihaz = await cihazCtx.newPage();
  izle(cihaz, rol);
  await cihaz.addInitScript(() => {
    window.__yazdirmalar = [];
    window.print = () => {
      const alan = document.getElementById("fis-alan");
      window.__yazdirmalar.push(alan ? alan.textContent : "");
    };
  });
  await cihaz.goto(baglanti);
  await cihaz.waitForSelector("#kur-kod-kutu:not(.gizli)");

  await patron.waitForSelector("#cihaz-onay-serit .cihaz-onay-kod", { timeout: 20000 });
  await patron.click("#cihaz-onay-serit [data-davet-onayla]");
  await cihaz.waitForSelector("#kur-son-dugmeler:not(.gizli)", { timeout: 15000 });
  await cihaz.click("#kur-ac-link");
  await cihaz.waitForURL(beklenenUrl);
  return cihaz;
}

const KANTAR_YASAKLAR = [
  "#panel-sol",
  ".panel-sol",
  ".panel-yan",
  ".v6-kabuk",
  "#v6-yan",
  "#yeni-ac",
  "#yeni-form",
  "#ayar-form",
  "#anahtar-kart",
  "#kullanici-kart",
  "#cikis",
  "#durakla-yer",
  "#gorunum-dugme",
  "#panel-destek-dugme",
  "#yardim-destek-dugme",
];

const HAVUZ_DOLUM_YASAKLAR = ["#cikis", "#istasyon-sec", ".istasyon-sec", "#yeni-ac", "#yeni-form", "#liste-bolum", "#biten-bolum", "#yardim-destek-dugme"];

try {
  // ------------------------------------------------ 1) Patron kurulumu: anahtar + kabul + box darası + SMS
  const patCtx = await tarayici.newContext({ viewport: { width: 1366, height: 900 }, locale: "tr-TR", timezoneId: "Europe/Istanbul" });
  const patron = await patCtx.newPage();
  izle(patron, "patron");
  await girisYap(patron, "ofis1", "ofis-sifresi-1");
  await patron.goto(SITE + "/yaghane/ofis.html?saha=0#anahtar");
  await patron.waitForSelector("#anahtar-icerik button");
  await patron.click("#anahtar-icerik button");
  await patron.waitForFunction(() => Boolean(window.localStorage.getItem("zs_anahtar_ornekyaghane")));

  const ayarRes = await patCtx.request.put(SITE + "/api/yaghane/ayar", {
    data: { kabul_acik: 1, box_dara_kg: 32, kantar_acik: 1, kasa_acik: 1, fis_turu: "etiket58" },
    headers: { Origin: SITE },
  });
  check(ayarRes.status() === 200, "kabul_acik=1, box_dara_kg=32, kantar_acik=1, kasa_acik=1 açıldı");

  const smsRes = await patCtx.request.put(SITE + "/api/yaghane/sms/ayar", {
    data: { sms_acik: 1, sms_kayit_acik: 1, sms_saglayici: "webhook" },
    headers: { Origin: SITE },
  });
  check(smsRes.status() === 200, "sms_acik=1, sms_kayit_acik=1, webhook açıldı");

  await patron.goto(SITE + "/yaghane/ofis.html?saha=0#ayarlar");
  await patron.waitForSelector("#cihazlar-kart");

  // ------------------------------------------------ 2) Kantar, Havuz ve Dolum tabletlerini eşle
  const kantarCtx = await tarayici.newContext({ viewport: { width: KW, height: KH }, isMobile: TELEFON, hasTouch: TELEFON, deviceScaleFactor: TELEFON ? 2 : 1, locale: "tr-TR", timezoneId: "Europe/Istanbul" });
  const kantar = await davetVeEsle(patron, kantarCtx, "Kantar tableti 1", "kantar", "**/yaghane/ofis.html*");
  await kantar.waitForSelector('#kantar-istasyon[data-ki-ekran="K1"]', { timeout: 15000 });


  const al = async (s, ad, tam = false) => s.screenshot({ path: join(EKRAN_KLASOR, ad + ".png"), fullPage: tam });
  const boy = [[800, 992, "t"], [800, 1280, "u"], [390, 760, "p"]];
  const gir = async (g, tus) => { for (const t of String(tus)) await kantar.click('[data-ki-tus="' + t + '"]'); };
  const ekran = (e) => kantar.waitForSelector('#kantar-istasyon[data-ki-ekran="' + e + '"]');
  const kabulIstek = [];
  kantar.on("request", (r) => { if (r.method() === "POST" && r.url().includes("/kabul")) kabulIstek.push(r.url().replace(SITE, "")); });
  const plaka = async (p, akis) => { await kantar.click('[data-ki-eylem="arac-geldi"]'); await ekran("K_PLAKA"); await kantar.fill("#ki-plaka", p); await kantar.click('[data-ki-akis="' + akis + '"]'); await kantar.click('[data-ki-eylem="plaka-devam"]'); await ekran("K2"); };
  const ana = async () => { await kantar.click('[data-ki-eylem="k5-ana"]'); await ekran("K1"); };

  // fazla sifir + hayir + degistir
  await plaka("00 TEST 01", "dokme");
  await gir(0, "34200");
  await kantar.click('[data-ki-eylem="k2-sonra"]');
  await kantar.waitForSelector("[data-ki-brut-onay]");
  const gor = await kantar.evaluate(() => { const r = document.querySelector("[data-ki-brut-onay]").getBoundingClientRect(); return [r.top, r.bottom, innerHeight]; });
  console.log("onay kutusu gorunur mu", gor, await kantar.textContent("[data-ki-brut-onay]"));
  await al(kantar, "y22-onay");
  await kantar.click('[data-ki-eylem="brut-onay-hayir"]');
  check(kabulIstek.length === 0 && (await kantar.inputValue("#ki-k2-brut")) === "34200", "hayir: istek yok, deger duruyor");
  await kantar.click('[data-ki-eylem="k2-plaka-degistir"]'); await ekran("K_PLAKA");
  await kantar.click('[data-ki-eylem="plaka-devam"]'); await ekran("K2");
  check((await kantar.inputValue("#ki-k2-brut")) === "34200", "degistir: kilo korundu");
  await kantar.click('[data-ki-eylem="k2-sonra"]');
  await kantar.click('[data-ki-eylem="brut-onay-evet"]'); await ekran("K5");
  check(!(await kantar.textContent("#kantar-istasyon")).includes("undefined"), "K5 temiz");
  await ana();
  // yeni aracta kilo bos
  await plaka("00 TEST 02", "dokme");
  check((await kantar.inputValue("#ki-k2-brut")) === "", "sonraki araca kilo tasinmadi");
  await gir(0, "2500"); await kantar.click('[data-ki-eylem="k2-sonra"]'); await ekran("K5"); await ana();
  await plaka("00 TEST 03", "parcali");
  for (const [w, h, a] of boy) { await kantar.setViewportSize({ width: w, height: h }); await al(kantar, "y22-k2-parcali-" + a); }
  await kantar.setViewportSize({ width: 800, height: 992 });
  await gir(0, "4000"); await kantar.click('[data-ki-eylem="k2-parcali-kaydet"]'); await ekran("K3");
  await kantar.click('[aria-label="Geri"], .ki-vazgec').catch(() => {});
  await kantar.waitForTimeout(300);
  const ev = await kantar.$('button:has-text("Evet, vazgeç")'); if (ev) await ev.click();
  await ekran("K1");
  // kilo duzelt
  for (const [w, h, a] of boy) { await kantar.setViewportSize({ width: w, height: h }); await kantar.evaluate(() => scrollTo(0, 0)); await al(kantar, "y22-k1-" + a, true);
    const o = await kantar.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); check(o[0] <= o[1] + 1, "K1 tasma " + w); }
  await kantar.setViewportSize({ width: 390, height: 760 });
  const kart = kantar.locator(".ki-bekleyen-kart", { hasText: "34.200" });
  await kart.locator("[data-ki-kilo-duzelt]").click();
  await kantar.fill("#ki-k1-kilo", "34"); await kantar.waitForTimeout(12000);
  check((await kantar.evaluate(() => document.activeElement.id + document.activeElement.value)) === "ki-k1-kilo34", "yenilemede odak ve yazi durdu");
  await kantar.fill("#ki-k1-kilo", "3420"); await al(kantar, "y22-duzelt-p", true);
  await kantar.click('[data-ki-eylem="k1-kilo-kaydet"]');
  await kantar.waitForSelector('.ki-bekleyen-kart:has-text("3.420 kg")');
  check((await kantar.locator('.ki-bekleyen-kart:has-text("34.200")').count()) === 0, "kilo duzeldi");
  // isimsiz 4 dara bekleyen
  await kantar.setViewportSize({ width: 800, height: 992 });
  for (const n of ["04", "05", "06"]) { await plaka("00 TEST " + n, "dokme"); await gir(0, "3000"); await kantar.click('[data-ki-eylem="k2-sonra"]'); await ekran("K5"); await ana(); }
  await kantar.click('[data-ki-eylem="dara"]'); await ekran("K4");
  await kantar.setViewportSize({ width: 390, height: 760 });
  await kantar.locator("[data-ki-dara-arac]").first().click();
  const g4 = await kantar.evaluate(() => { const k = document.querySelector("[data-ki-k4-kilo]").getBoundingClientRect(); const t = document.querySelector('[data-ki-tus="0"]').getBoundingClientRect(); const a = document.querySelector("[data-ki-k4-alt]").getBoundingClientRect(); return [k.top, t.bottom, a.top]; });
  console.log("secince", g4); check(g4[0] >= 0 && g4[1] <= g4[2] + 1, "arac secilince kilo kutusu ve rakamlar gorunur");
  check((await kantar.textContent("[data-ki-k4-secili]")).includes("00 TEST 01"), "secili plaka kilo kutusunda"); await al(kantar, "y22-k4sec");
  // YD23: kırmızı dara uyarısı çıkınca son tuş sırası sabit alt bölümün arkasında kalmaz (telefon ve 800x992).
  for (const [w, h] of [[390, 760], [360, 640], [800, 992]]) {
    await kantar.setViewportSize({ width: w, height: h });
    // YD44: telefonda araç seçilince liste katlanır; önce "Aracı değiştir" ile açılır.
    const degistir = kantar.locator('[data-ki-eylem="k4-arac-degistir"]');
    if (await degistir.isVisible()) {
      await degistir.click();
    }
    await kantar.locator("[data-ki-dara-arac]").first().click();
    await kantar.click('[data-ki-tus="Temizle"]');
    for (const t of "9000") await kantar.click('[data-ki-tus="' + t + '"]');
    const hz = await kantar.evaluate(() => [document.querySelector('[data-ki-tus="0"]').getBoundingClientRect().bottom, document.querySelector("[data-ki-k4-alt]").getBoundingClientRect().top, document.querySelector("[data-ki-dara-hata]").classList.contains("gizli")]);
    check(hz[0] <= hz[1] + 1 && hz[2] === false, "dara uyarısında tuşlar görünür " + w + ": " + hz);
  }
  for (const [w, h, a] of boy) {
    await kantar.setViewportSize({ width: w, height: h }); await kantar.evaluate(() => scrollTo(0, 0));
    await kantar.fill("#ki-k4-dara", "1200"); await kantar.evaluate(() => scrollTo(0, 0)); await al(kantar, "y22-k4-" + a);
    const o = await kantar.evaluate(() => { const r = document.querySelector('[data-ki-eylem="k4-onayla"]').getBoundingClientRect(); const p = document.querySelector("[data-ki-k4-alt]").getBoundingClientRect(); return { alt: r.bottom, panel: p.height, ih: innerHeight, sw: document.documentElement.scrollWidth }; });
    console.log("K4", w, h, JSON.stringify(o)); check(o.alt <= h + 1 && o.sw <= w + 1, "K4 onay gorunur " + w + "x" + h);
    await kantar.evaluate(() => scrollTo(0, 99999)); await al(kantar, "y22-k4alt-" + a);
  }
  await kantar.setViewportSize({ width: 800, height: 992 });
  await kantar.click('[data-ki-eylem="k4-onayla"]'); await ekran("K5"); await ana();
  // ofis esit mi
  const of = await patCtx.newPage(); await of.goto(SITE + "/yaghane/ofis.html?gorunum=yeni&saha=0#kantar"); await of.waitForTimeout(3000);
  console.log("TABLET", (await kantar.textContent(".ki-alt-ozet")), "| OFIS", (await of.locator("text=/Bugün gelen/").first().textContent().catch(() => "?")));
  // kur kapisi: ayni tarayicida patron oturumu acikken davet
  const cihazSayfa = await patCtx.newPage();
  await cihazSayfa.goto(SITE + "/kur/#d=" + "a".repeat(43) + "." + "b".repeat(43)); await cihazSayfa.waitForTimeout(1500);
  await al(cihazSayfa, "y22-kur"); console.log("KUR", (await cihazSayfa.textContent("main")).replace(/\s+/g, " ").slice(0, 400));
  // iptal -> kullanici girisi
  const dz = await kantar.evaluate(() => { const a = document.querySelector("[data-ki-bekleyen-isim]"), i = document.querySelector("[data-ki-arac-iptal]"); if (!a || !i) return null; const x = a.getBoundingClientRect(), y = i.getBoundingClientRect(); return [y.top - x.bottom, y.height]; });
  console.log("iptal arasi/yukseklik", dz); check(dz && dz[0] >= 16 && dz[1] >= 48, "iptal dugmesi ayri satirda, 48px"); await al(kantar, "y22-k1son", true);
  const liste = await (await patCtx.request.get(SITE + "/api/yaghane/cihazlar")).json();
  const id = (liste.cihazlar || liste)[0].id;
  const sil = await patCtx.request.delete(SITE + "/api/yaghane/cihazlar/" + id, { headers: { Origin: SITE } , data: {} }); console.log("iptal", sil.status());
  await kantar.waitForURL("**/kur/?iptal=1", { timeout: 60000 }); await kantar.waitForTimeout(500); await al(kantar, "y22-iptal");
  await kantar.click("#kur-kullanici-giris"); await kantar.waitForSelector("#ad"); await kantar.fill("#ad", "ofis1"); await kantar.fill("#sifre", "ofis-sifresi-1"); await kantar.click("#gir");
  await kantar.waitForURL("**/yaghane/ofis.html*"); await kantar.waitForTimeout(1500);
  check((await kantar.locator("#kantar-istasyon").count()) === 0, "iptalden sonra panel acildi"); await al(kantar, "y22-panel");
  check(sayfaHatalari.length === 0 && ag403Hatalari.length === 0, "sayfa hatası yok: " + sayfaHatalari.concat(ag403Hatalari).join(" | "));
} catch (e) { bad++; console.log("HATA", e.message.slice(0, 900)); }
console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD22 kantar tableti (e2e)");
await tarayici.close(); sunucu.close(); process.exit(bad ? 1 : 0);
