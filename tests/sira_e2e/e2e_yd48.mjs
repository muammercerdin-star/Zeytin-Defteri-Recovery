import { createRequire } from "node:module";
import { baslat } from "./sunucu.mjs";

let chromium = null;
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

const GOCLER = [
  "goc-sms.sql",
  "goc-istasyon.sql",
  "goc-yetki.sql",
  "goc-stok.sql",
  "goc-destek.sql",
  "goc-cihaz.sql",
  "goc-kabul.sql",
  "goc-arac.sql",
  "goc-iz.sql",
  "goc-dolum.sql",
  "goc-dolum-2.sql",
  "goc-duzeltme-sebep.sql",
  "goc-durakla-2.sql",
  "goc-kasa-acilis.sql",
  "goc-stok-2.sql",
  "goc-hak-tank.sql",
  "goc-iz-para.sql",
  "goc-destek-talep.sql",
  "goc-sorgu-yuku.sql",
  "goc-yedek-sahip.sql",
  "goc-ad-gizli.sql",
  "goc-iz-2.sql",
];

const { sunucu, db } = await baslat(0, { gocler: GOCLER });
db.exec("UPDATE kullanici SET patron = 1 WHERE kullanici_adi = 'ofis1'");
db.exec("UPDATE yaghane SET ucret_kg = 4, hak_orani = 10, bidon5_kurus = 5000, teneke16_kurus = 10000, kasa_acik = 1");
const SITE = "http://localhost:" + sunucu.address().port;

const tarayici = await chromium.launch({
  executablePath: process.env.CHROME_YOLU || undefined,
  args: ["--no-sandbox", "--disable-gpu"],
});

const jsHatalar = [];


const teslimIstekleri = [];

try {
  const ctx = await tarayici.newContext({
    viewport: { width: 1366, height: 768 },
    locale: "tr-TR",
    timezoneId: "Europe/Istanbul",
  });
  const p = await ctx.newPage();

  p.setDefaultTimeout(15000);
  p.on("pageerror", (e) => jsHatalar.push(e.message));
  p.on("request", (req) => {
    if (req.method() === "POST" && /\/api\/yaghane\/sira\/\d+\/teslim$/.test(req.url())) {
      teslimIstekleri.push(req.postData() || "");
    }
  });

  // Giriş + yeni görünüm + fabrika anahtarı + print yakalama
  await p.goto(SITE + "/yaghane/");
  await p.fill("#ad", "ofis1");
  await p.fill("#sifre", "ofis-sifresi-1");
  await p.click("#gir");
  await p.waitForURL("**/yaghane/ofis.html");
  await p.waitForSelector("#anahtar-icerik button");
  await p.waitForTimeout(400);
  const sihirbazKaldir = () => p.evaluate(() => document.getElementById("ilk-kurulum-sihirbazi")?.remove());
  await sihirbazKaldir();
  await p.click("#anahtar-icerik button");
  await p.waitForFunction(() => Boolean(window.localStorage.getItem("zs_anahtar_ornekyaghane")));
  await p.addInitScript(() => {
    window.__baskilar = [];
    window.print = () => {
      const alan = document.getElementById("fis-alan");
      window.__baskilar.push(alan ? [...alan.querySelectorAll("p")].map((x) => x.textContent) : []);
    };
  });
  await p.goto(SITE + "/yaghane/ofis.html?gorunum=yeni&saha=0#sira");
  await p.waitForTimeout(2000);
  await sihirbazKaldir();

  const musteriEkleVeBitir = async (ad, kg, yag) => {
    await p.click('#panel-nav a[href="#sira"]');
    await p.waitForFunction(() => document.documentElement.dataset.sayfa === "sira");
    await p.keyboard.press("F2");
    await p.waitForSelector("html.v6-yeni-acik #yeni-form:not(.gizli)");
    await p.fill("#y-ad", ad);
    await p.fill("#y-kasa", "20");
    await p.fill("#y-kg", String(kg));
    await p.click('#yeni-form button[type="submit"]');
    await p.waitForSelector("#qr-panel:not(.gizli) #qr-kod");
    const kod = ((await p.textContent("#qr-kod")).match(/Kod (\d+)/) || [])[1];
    const sonucMetin = await p.textContent("#y-sonuc");
    await p.click("#qr-kapat");
    if (await p.isVisible("#yeni-vazgec")) {
      await p.click("#yeni-vazgec");
    }
    await p.waitForSelector("#tablo tr");
    const satir = p.locator("#tablo tr", { hasText: kod });
    await satir.locator("button.baslat").click();
    await p.waitForTimeout(300);
    if (await satir.locator("button.baslat").isVisible().catch(() => false)) {
      await p.waitForTimeout(750);
      await satir.locator("button.baslat").click();
    }
    await satir.locator("button.bitir").waitFor({ state: "visible" });
    await satir.locator("button.bitir").click();
    await p.click('#panel-nav a[href="#bitenler"]');
    await p.waitForFunction(() => document.documentElement.dataset.sayfa === "bitenler");
    const biten = p.locator("#biten-tablo tr", { hasText: kod });
    await biten.locator("button", { hasText: "Yağ yaz" }).click();
    await biten.locator("input.yag-giris").fill(String(yag));
    await biten.locator('form button[type="submit"]').click();
    await biten.locator("button.teslim-et").waitFor({ state: "visible" });
    return { kod, sonucMetin };
  };

  const ad = "Deneme Çerdin";
  const is = await musteriEkleVeBitir(ad, 400, 80);
  const say = async () => (await db.prepare("SELECT COUNT(*) AS n FROM uretici").first()).n;
  const once = await say();
  await p.click('#panel-nav a[href="#teslim"]');
  const satir = p.locator("#biten-tablo tr", { hasText: is.kod });
  const teslim = satir.locator("button.teslim-et");
  for (const width of [1366, 980, 768, 393, 360]) {
    await p.setViewportSize({ width, height: 900 });
    await teslim.waitFor({ state: "visible" });
    for (const hucre of [satir.locator("td.ad"), teslim]) {
      const r = await hucre.boundingBox();
      check(r && r.x >= 0 && r.x + r.width <= width, width + " px yatay sınırlar");
    }
    check((await satir.innerText()).includes("80 lt · 1.600 TL"), "Kısa sonuç");
  }
  const EK = process.env.EKRAN_KLASOR;
  const cek = async (ad2, tam = false) => {
    if (EK) {
      await p.screenshot({ path: EK + "/y48-" + ad2 + ".png", fullPage: tam });
    }
  };
  // Yağcının girdiği dolum: müşteri 2 bidon getirmiş, 1'i yarım 3 bidon dolmuş, 1'i fabrikadan
  await db.prepare("UPDATE yaghane SET bidon_yesil_kurus = 55000").run();
  await db.prepare("UPDATE sira SET bidon_adet = 2, bidon_lt = 55 WHERE kod = ?").bind(is.kod).run();
  await db.prepare("INSERT INTO sira_dolum (sira_id, yaghane_id, tank_lt, bidon_lt, dolu_adet, yarim_lt, yesil_fabrika_adet, zaman) SELECT id, yaghane_id, 80, 30, 2, 20, 1, 1 FROM sira WHERE kod = ?").bind(is.kod).run();
  await db.prepare("UPDATE yaghane SET kabul_acik = 1, veri_surum = veri_surum + 1").run();
  await p.reload();
  await p.waitForTimeout(2500);
  await sihirbazKaldir();
  for (const [en, boy] of [[1366, 768], [980, 900], [768, 1024], [393, 873]]) {
    await p.setViewportSize({ width: en, height: boy });
    await p.waitForTimeout(300);
    await teslim.scrollIntoViewIfNeeded();
    await cek("liste-" + en);
  }
  await p.setViewportSize({ width: 980, height: 900 });
  await teslim.click();
  await p.waitForSelector("#teslim-fissiz");
  check((await p.innerText("#teslim-uretici")).includes("kartı teslimde açılacak"), "Yeni kart bildirimi");
  check(await say() === once, "Bakınca kart açılmaz");
  check(!await p.isVisible("#ust-tahsilat-al"), "Üst tahsilat gizli");
  check(await p.isVisible(".panel-bidonlar"), "Bidon kutusu");
  check((await p.innerText(".panel-bidonlar")).includes("Fabrikadan aldı"), "yağcının girdiği bidonlar görünür");
  check((await p.inputValue("#teslim-yesil-bidon")) === "1" && (await p.inputValue("#teslim-yesil-bidon-tutar")) === "550", "fabrika bidonu ve tutarı hazır");
  for (const [en, boy] of [[1366, 768], [980, 1700], [768, 1024], [393, 873], [360, 640]]) {
    await p.setViewportSize({ width: en, height: boy });
    await p.waitForTimeout(300);
    check((await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, "teslim ekranı taşmaz " + en);
    await cek("teslim-" + en, en >= 700);
    if (en < 700) {
      await p.locator("#teslim-tamami-nakit").scrollIntoViewIfNeeded();
      await p.evaluate(() => scrollBy(0, 250));
      await cek("odeme-" + en);
    }
  }
  await p.setViewportSize({ width: 980, height: 900 });
  await p.fill("#teslim-yesil-bidon", "0");
  const yerler = () => p.evaluate(() => ["teslim-tamami-nakit", "teslim-tamami-veresiye", "teslim-indirim", "teslim-nakit"].map((i) => {
    const r = document.getElementById(i).getBoundingClientRect();
    return Math.round(r.x) + "," + Math.round(r.y + scrollY);
  }).join(" "));
  const yer0 = await yerler();
  await p.click("#teslim-tamami-nakit");
  await p.click("#teslim-duz-hesap");
  check((await yerler()) === yer0, "yuvarlama açılınca düğmeler kaymaz: " + yer0 + " / " + (await yerler()));
  await p.click("#teslim-duz-hesap");
  await p.fill("#teslim-nakit", "800");
  await cek("kismi-980", true);
  check(await p.isVisible("#teslim-kalani-kart"), "Kısmi ödeme");
  await p.click("#teslim-kalani-kart");
  check(!await p.isVisible("#teslim-kalani-kart"), "Tam ödeme");
  await p.evaluate(() => {
    const b = document.getElementById("teslim-fissiz");
    b.click();
    b.click();
  });
  await p.waitForFunction(() => location.hash === "#teslim");
  check(await say() === once + 1, "Tek kart");
  check(teslimIstekleri.length === 1, "Tek teslim");
  const u = await db.prepare("SELECT id FROM uretici ORDER BY id DESC LIMIT 1").first();
  check(JSON.parse(teslimIstekleri[0]).uretici_id === u.id, "Kart kimliği");
  check(!teslimIstekleri[0].includes(ad), "Ad açık gitmez");
  check(!jsHatalar.length, jsHatalar.join(" / "));
} finally {
  await tarayici.close();
  sunucu.close();
}
console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD48 E2E");
if (bad) {
  process.exit(1);
}
