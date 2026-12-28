// YD49 uçtan uca: bidon tanımı ve fotoğraf → yeni müşteri → yağcı → teslim, fiş, stok (gerçek tarayıcı).
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { baslat } from "./sunucu.mjs";

const EKRAN_KLASOR = process.env.EKRAN_KLASOR || "/tmp/sira-ekran";
const [KW, KH] = (process.env.KANTAR_EKRAN || "800x1280").split("x").map(Number);
const ONEK = process.env.EKRAN_ONEK || "yd49";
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
    "goc-sms.sql", "goc-istasyon.sql", "goc-yetki.sql", "goc-stok.sql", "goc-destek.sql", "goc-cihaz.sql",
    "goc-kabul.sql", "goc-arac.sql", "goc-iz.sql", "goc-dolum.sql", "goc-dolum-2.sql", "goc-duzeltme-sebep.sql",
    "goc-durakla-2.sql", "goc-kasa-acilis.sql", "goc-stok-2.sql", "goc-hak-tank.sql", "goc-iz-para.sql",
    "goc-destek-talep.sql", "goc-sorgu-yuku.sql", "goc-yedek-sahip.sql", "goc-ad-gizli.sql", "goc-iz-2.sql",
    "goc-bidon.sql",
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

async function dolumEsle(patron, ctx, ad) {
  await patron.goto(SITE + "/yaghane/ofis.html?saha=0#ayarlar");
  await patron.waitForSelector("#cihazlar-kart");
  await patron.fill("#cihaz-ad", ad);
  await patron.selectOption("#cihaz-rol", "dolum");
  await patron.click("#cihaz-ekle-dugme");
  await patron.waitForSelector("#cihaz-davet-link");
  const baglanti = await patron.inputValue("#cihaz-davet-link");

  const dolum = await ctx.newPage();
  izle(dolum, ad);
  await dolum.goto(baglanti);
  await dolum.waitForSelector("#kur-kod-kutu:not(.gizli)");
  await patron.waitForSelector("#cihaz-onay-serit .cihaz-onay-kod", { timeout: 20000 });
  await patron.click("#cihaz-onay-serit [data-davet-onayla]");
  await dolum.waitForSelector("#kur-son-dugmeler:not(.gizli)", { timeout: 15000 });
  await dolum.click("#kur-ac-link");
  await dolum.waitForURL("**/yaghane/havuzcu.html*");
  await dolum.waitForSelector("#yagci-istasyon", { timeout: 15000 });
  return dolum;
}

try {
  const patCtx = await tarayici.newContext({
    viewport: { width: 1366, height: 900 },
    locale: "tr-TR",
    timezoneId: "Europe/Istanbul",
  });
  const patron = await patCtx.newPage();
  izle(patron, "patron");
  await girisYap(patron, "ofis1", "ofis-sifresi-1");
  await patron.waitForSelector("#anahtar-icerik button");
  // İlk kurulum sihirbazı (YD11 K8) kaplamasını kaldır (YD15 denetim deseni)
  await patron.waitForTimeout(500);
  await patron.evaluate(() => {
    const k = document.getElementById("ilk-kurulum-sihirbazi");
    if (k) {
      k.remove();
    }
  });
  await patron.click("#anahtar-icerik button");
  await patron.waitForFunction(() => Boolean(window.localStorage.getItem("zs_anahtar_ornekyaghane")));


  await patron.addInitScript(() => {
    window.__baskilar = [];
    window.print = () => {
      const alan = document.getElementById("fis-alan");
      window.__baskilar.push(alan ? [...alan.querySelectorAll("p")].map((x) => x.textContent) : []);
    };
  });
  const istek = async (yontem, yol, data) => {
    const r = await patCtx.request[yontem](SITE + "/api/yaghane/" + yol, { data, headers: { Origin: SITE } });
    check(r.ok(), yontem + " " + yol + " " + r.status() + " " + (r.ok() ? "" : await r.text()));
    return r.json();
  };
  await istek("put", "ayar", { kabul_acik: 1, istasyon_acik: 1, kasa_acik: 1, ucret_kg: 4, hak_orani: 10, bidon_yesil_kurus: 55000 });
  const git = async (hash) => {
    await patron.goto(SITE + "/yaghane/ofis.html?gorunum=yeni&saha=0&x=" + Math.random() + hash);
    await patron.waitForTimeout(1800);
  };
  const olcek = async (ad, boylar) => {
    for (const [w, h] of boylar) {
      await patron.setViewportSize({ width: w, height: h });
      await patron.waitForTimeout(300);
      await ekranDenetle(patron, ad + "-" + w);
    }
    await patron.setViewportSize({ width: 1366, height: 900 });
  };

  // 1) Ayarlar: yeni bidon + fotoğraf
  await git("#ayarlar");
  const kart = patron.locator(".kap-kart");
  await kart.waitFor();
  check((await kart.innerText()).includes("Yeşil bidon 55 lt"), "göç bugünkü yeşil bidonu getirir");
  check(!(await patron.locator("#kasa-teneke").isVisible().catch(() => false)), "eski fiyat kutuları tekrar görünmez");
  await kart.getByRole("button", { name: "+ Yeni bidon oluştur" }).click();
  await kart.getByLabel("Ad").fill("Mavi bidon");
  await kart.getByRole("button", { name: "30 lt", exact: true }).click();
  await kart.getByLabel(/Fiyat/).fill("400");
  await kart.getByLabel("Stok uyarı sınırı").fill("8");
  const png = await patron.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 1600;
    c.height = 2000;
    const x = c.getContext("2d");
    x.fillStyle = "#fff";
    x.fillRect(0, 0, 1600, 2000);
    x.fillStyle = "#1b6fd1";
    x.fillRect(350, 500, 900, 1350);
    x.fillRect(620, 200, 360, 320);
    return c.toDataURL("image/png").split(",")[1];
  });
  await kart.locator('input[type="file"]').setInputFiles({ name: "bidon.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  await kart.locator("canvas:not([hidden])").waitFor();
  await kart.scrollIntoViewIfNeeded();
  await olcek("ayar-form", [[1366, 900], [980, 900], [393, 873]]);
  await kart.getByRole("button", { name: "Kaydet", exact: true }).first().click();
  await patron.waitForFunction(() => document.querySelector(".kap-kart")?.innerText.includes("Mavi bidon 30 lt"));
  await patron.waitForSelector(".kap-kart img");
  const foto = await db.prepare("SELECT mime, length(veri) AS n FROM bidon_foto").first();
  check(foto && foto.mime === "image/jpeg" && foto.n < 81920, "fotoğraf küçültülmüş JPEG olarak saklanır (" + (foto && foto.n) + ")");
  await olcek("ayar-liste", [[1366, 900], [980, 900], [393, 873]]);
  const mavi = (await db.prepare("SELECT id FROM bidon_tur WHERE ad = 'Mavi bidon'").first()).id;
  const yesil = (await db.prepare("SELECT id FROM bidon_tur WHERE eski_tur = 'BIDON_YESIL' AND yaghane_id = 1").first()).id;
  await istek("post", "ambalaj", { op_id: "yd49-stok-mavi", tur_id: mavi, adet: 10, islem: "alim" });

  // 2) Yeni müşteri: iki yeşil bidon getirdi
  await git("#sira");
  await patron.keyboard.press("F2");
  await patron.waitForSelector("#yeni-form .bidon-sec");
  const sec = patron.locator("#yeni-form .bidon-sec");
  const grup = sec.locator(".kap-grup", { hasText: "Yeşil bidon" });
  await grup.getByRole("button", { name: "artır" }).click();
  await grup.getByRole("button", { name: "artır" }).click();
  check((await sec.innerText()).includes("2 bidon · 110 lt"), "seçim özeti 2 bidon · 110 lt");
  await patron.fill("#y-ad", "Deneme Bidoncu");
  await patron.fill("#y-kasa", "20");
  await patron.fill("#y-kg", "800");
  await patron.waitForTimeout(400);
  check((await sec.innerText()).includes("2 bidon · 110 lt"), "ad ve kilo yazılınca bidon seçimi korunur");
  await olcek("yeni", [[1366, 768], [980, 900], [393, 873], [360, 640]]);
  await patron.click('#yeni-form button[type="submit"]');
  await patron.waitForSelector("#qr-panel:not(.gizli) #qr-kod");
  const s1 = await db.prepare("SELECT id, kod, bidon_adet, bidon_lt FROM sira ORDER BY id DESC LIMIT 1").first();
  check(s1.bidon_adet === 2 && s1.bidon_lt === 55, "sıraya 2 bidon yazıldı");
  check(!(await sec.innerText()).includes("2 bidon"), "sonraki müşteride seçim sıfırlanır");
  await istek("post", "sira/" + s1.id + "/baslat", { op_id: "yd49-baslat-1" });

  // 3) Yağcı
  const dolumCtx = await tarayici.newContext({
    viewport: { width: KW, height: KH }, isMobile: TELEFON, hasTouch: TELEFON, locale: "tr-TR", timezoneId: "Europe/Istanbul",
  });
  const dolum = await dolumEsle(patron, dolumCtx, "Dolum 1");
  await dolum.click('[data-yi-satir="' + s1.id + '"]');
  await dolum.waitForSelector("#yi-tank-gosterge");
  for (const t of ["1", "9", "5"]) {
    await dolum.click('[data-yi-tus="' + t + '"]');
  }
  await ekranDenetle(dolum, "yagci-bos");
  const satirY = (ad) => dolum.locator("[data-yi-kap]", { hasText: ad });
  const arti = async (ad, kac) => {
    for (let i = 0; i < kac; i += 1) {
      await satirY(ad).locator("[data-yi-kap-arti]").click();
    }
  };
  await arti("Yeşil bidon", 2);
  await dolum.click("#yi-baska-bidon");
  await arti("Mavi bidon", 2);
  await satirY("Mavi bidon").locator("[data-yi-kap-yarim]").fill("25");
  await dolum.click("#yi-y2-devam");
  await dolum.waitForTimeout(300);
  check((await dolum.locator("#yi-onayla-gonder").count()) === 0, "Mavi için kaçı fabrikadan cevapsızken ilerlenmez");
  for (let i = 0; i < 3; i += 1) {
    await satirY("Mavi bidon").locator("[data-yi-kap-fab-arti]").click();
  }
  await ekranDenetle(dolum, "yagci-dolu");
  check(!/TL|₺/.test(await dolum.innerText("#yagci-istasyon")), "yağcı fiyat görmez");
  await dolum.click("#yi-y2-devam");
  await dolum.waitForSelector("#yi-onayla-gonder");
  await ekranDenetle(dolum, "yagci-onay");
  await dolum.waitForTimeout(800);
  await dolum.click("#yi-onayla-gonder");
  await dolum.waitForSelector("#yi-y5-siradaki");
  const sb = (await db.prepare("SELECT tur_id, getirilen, dolu, yarim_lt, fabrika FROM sira_bidon WHERE sira_id = " + s1.id + " ORDER BY tur_id").all()).results;
  check(JSON.stringify(sb) === JSON.stringify([
    { tur_id: yesil, getirilen: 2, dolu: 2, yarim_lt: 0, fabrika: 0 },
    { tur_id: mavi, getirilen: 0, dolu: 2, yarim_lt: 25, fabrika: 3 },
  ]), "dolum türe göre saklandı " + JSON.stringify(sb));

  // 4) Teslim: 800 × 4 = 3.200 + 3 × 400 = 4.400
  await git("#teslim/" + s1.id);
  await patron.waitForSelector("#teslim-et-yazdir");
  check((await patron.inputValue("#kap-adet-" + mavi)) === "3" && (await patron.inputValue("#kap-tl-" + mavi)) === "1.200", "yağcının girdiği 3 bidon ve 1.200 TL hazır");
  check((await patron.inputValue("#teslim-kendi")) === "110", "kendi kabına 110 lt (" + (await patron.inputValue("#teslim-kendi")) + ")");
  check((await patron.innerText(".panel-hesap")).includes("4.400 TL"), "toplam 4.400");
  await olcek("teslim", [[1366, 900], [980, 1200], [393, 873]]);
  await patron.click("#teslim-tamami-nakit");
  await patron.click("#teslim-et-yazdir");
  await patron.waitForFunction(() => location.hash === "#teslim");
  const fis = (await patron.evaluate(() => window.__baskilar.at(-1) || [])).join(" | ");
  check(fis.includes("Mavi bidon 30 lt × 3 = 1.200 TL") && fis.includes("4.400 TL"), "fişte bidon satırı: " + fis);
  check(fis.includes("Fabrikadan alınan bidona: 85 lt") && fis.includes("Kendi kabına: 110 lt"), "fişte 85 + 110 = 195 lt");
  const stokMavi = async () => (await (await patCtx.request.get(SITE + "/api/yaghane/ambalaj")).json()).stok["K" + mavi].mevcut;
  check((await stokMavi()) === 7, "stok 10 → 7");

  // 5) Yağcı girmemiş, 80 lt yağ, muhasebeci 2 × 55 lt bidon satar: hacim yağdan büyük olsa da teslim olur
  const s2 = await istek("post", "sira", { op_id: "yd49-sira-22", kasa: 10, kg: 400 });
  await istek("post", "sira/" + s2.id + "/baslat", { op_id: "yd49-baslat-2" });
  await istek("post", "sira/" + s2.id + "/bitti", { op_id: "yd49-bitti-2", yag_kg: 80 });
  await git("#teslim/" + s2.id);
  await patron.waitForSelector("#teslim-et-yazdir");
  check((await patron.innerText(".panel-bidonlar")).includes("Yağcı bidon girmemiş"), "yağcı girmediyse söylenir");
  await patron.locator(".panel-bidonlar summary").click();
  await patron.fill("#kap-adet-" + yesil, "2");
  check((await patron.innerText(".panel-hesap")).includes("2.700 TL"), "1.600 + 2 × 550 = 2.700");
  check((await patron.innerText(".panel-hesap")).includes("ödeme türünü seçin") && !(await patron.innerText(".panel-hesap")).includes("dağıtımı"), "bidon hacmi yağdan büyükse dağıtım engeli çıkmaz");
  await ekranDenetle(patron, "teslim-elle");

  // 6) Stok sayfası ve Ayarlar'da litre kilidi
  await git("#ambalaj");
  check((await patron.innerText("#panel-stok-ambalaj")).includes("Mavi bidon 30 lt"), "stok sayfasında yeni tür");
  await ekranDenetle(patron, "stok");
  check(sayfaHatalari.length === 0, "JS/CSP hatası yok: " + sayfaHatalari.join(" / "));
  check(ag403Hatalari.length === 0, "403 yok: " + ag403Hatalari.join(" / "));
} catch (e) {
  bad += 1;
  console.log("HATA " + String(e && e.stack).slice(0, 900));
} finally {
  await tarayici.close();
  sunucu.close();
}
console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD49 bidon (e2e)");
process.exit(bad ? 1 : 0);
