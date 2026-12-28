// YD50 uçtan uca: TEST70 bulut raporundaki bulguların her biri gerçek tarayıcıda yeniden denenir.
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { baslat } from "./sunucu.mjs";

const EKRAN_KLASOR = process.env.EKRAN_KLASOR || "/tmp/sira-ekran";
const [KW, KH] = (process.env.KANTAR_EKRAN || "800x1280").split("x").map(Number);
const ONEK = process.env.EKRAN_ONEK || "yd50";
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

  // Hazırlık: 30 lt satılan, 20 lt yalnız getirilen kap; yeşil stoğu 1
  const kap = async (ad, litre, fiyat_kurus) => (await istek("post", "bidon", { op_id: crypto.randomUUID(), ad, litre, fiyat_kurus, esik: 0 })).id;
  const mavi = await kap("Mavi bidon", 30, 40000);
  const getirilen = await kap("Getirilen kap", 20, null);
  const yesil = (await db.prepare("SELECT id FROM bidon_tur WHERE eski_tur = 'BIDON_YESIL' AND yaghane_id = 1").first()).id;
  await istek("post", "ambalaj", { op_id: "yd50-stok-yesil", tur: "BIDON_YESIL", adet: 1, islem: "alim" });
  await istek("post", "ambalaj", { op_id: "yd50-stok-mavi", tur_id: mavi, adet: 10, islem: "alim" });

  const yeniMusteri = async (ad, kasa, kg) => {
    await patron.keyboard.press("F2");
    await patron.waitForSelector("#yeni-form .bidon-sec");
    await patron.fill("#y-ad", ad);
    await patron.fill("#y-kasa", String(kasa));
    await patron.locator("#y-kasa").focus();
    return kg;
  };
  const ekle = async () => {
    await patron.click('#yeni-form button[type="submit"]');
    await patron.waitForSelector("#qr-panel:not(.gizli) #qr-kod");
    await patron.waitForTimeout(600);
    return db.prepare("SELECT id, kod, sira_no FROM sira ORDER BY id DESC LIMIT 1").first();
  };
  const bitir = async (id, yag_kg) => {
    await istek("post", "sira/" + id + "/baslat", { op_id: "yd50-baslat-" + id });
    if (yag_kg) {
      await istek("post", "sira/" + id + "/bitti", { op_id: "yd50-bitti-" + id, yag_kg });
    }
  };
  const bitir2 = async (id) => {
    await istek("post", "sira/" + id + "/baslat", { op_id: "yd50-sifir-b-" + id });
    await istek("post", "sira/" + id + "/bitti", { op_id: "yd50-sifir-s-" + id, yag_kg: 80 });
  };
  const teslimAc = async (id) => {
    await git("#teslim/" + id);
    await patron.waitForSelector("#teslim-et-yazdir");
  };

  // Hata 4 · 1366×768: kilo kutusu yazarken "Sıraya ekle" şeridinin arkasında kalmaz
  await patron.setViewportSize({ width: 1366, height: 768 });
  await git("#sira");
  await yeniMusteri("Ayşe Kaya", 20);
  await patron.keyboard.press("Tab");
  await patron.locator("#y-kg").focus();
  await patron.keyboard.type("737");
  await patron.waitForTimeout(500);
  const ust = await patron.evaluate(() => {
    const k = document.getElementById("y-kg").getBoundingClientRect();
    const b = document.querySelector("#yeni-form > .dugmeler").getBoundingClientRect();
    const hedef = document.elementFromPoint(k.left + k.width / 2, k.top + k.height / 2);
    return { alt: Math.round(k.bottom), serit: Math.round(b.top), gorunen: hedef?.id };
  });
  check(ust.gorunen === "y-kg" && ust.alt <= ust.serit, "kilo kutusu görünür " + JSON.stringify(ust));
  await patron.screenshot({ path: join(EKRAN_KLASOR, ONEK + "-kilo.png") });
  const a = await ekle();
  await bitir(a.id, 147);

  // Birinci kart: liste boşken kendiliğinden açılır
  await teslimAc(a.id);
  check((await patron.innerText("#teslim-uretici")).includes("kartı teslimde açılacak"), "ilk müşteride kart kendiliğinden");
  await patron.click("#teslim-tamami-veresiye");
  check(await patron.getAttribute("#teslim-tamami-veresiye", "aria-pressed") === "true" && await patron.getAttribute("#teslim-tamami-nakit", "aria-pressed") === "false", "Tamamı veresiye seçili, nakit seçili değil");
  await patron.click("#teslim-et-yazdir");
  await patron.waitForFunction(() => location.hash === "#teslim");

  // Hata 5 · süzgeç ve arama açıkken eklenen müşteri listede görünür
  db.exec("INSERT INTO uretici (yaghane_id, veri_sifreli, olusturma, op_id) VALUES (1, '1.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', 1, 'yd50-baska-anahtar')");
  await patron.setViewportSize({ width: 1366, height: 900 });
  await git("#sira");
  await patron.click('[data-filtre="Yağ bekleyen"]');
  await patron.fill("#ara", "zzz");
  await yeniMusteri("Veli Demir", 10);
  await patron.fill("#y-kg", "400");
  const b = await ekle();
  check((await patron.innerText("#tablo")).includes(String(b.kod)), "yeni müşteri süzgeç açıkken de listede");
  check((await patron.inputValue("#ara")) === "", "arama kutusu boşaldı");
  await bitir(b.id, 80);

  // Hata 1 · başka anahtarla yazılmış kart varken üretici sorulmaz
  await teslimAc(b.id);
  check((await patron.innerText("#teslim-uretici")).includes("kartı teslimde açılacak"), "okunamayan kart varken de üretici sorulmaz");

  // Hata 2 · stokta 1 var, 2 yazıldı
  await patron.locator(".panel-bidonlar summary").click();
  await patron.fill("#kap-adet-" + yesil, "2");
  await patron.waitForTimeout(500);
  check((await patron.innerText("#kap-stok-" + yesil)).includes("Stokta 1 adet"), "stok uyarısı çıkar");
  await patron.fill("#kap-adet-" + yesil, "1");
  check(!(await patron.locator("#kap-stok-" + yesil).isVisible()), "adet düzelince uyarı kalkar");
  await patron.fill("#kap-adet-" + yesil, "2");

  // Hata 7 · hangi ödeme seçiliyse o koyu
  check((await patron.locator('.panel-tamami [aria-pressed="true"]').count()) === 0, "seçim yokken hiçbiri koyu değil");
  await patron.click("#teslim-tamami-kart");
  check((await patron.inputValue("#teslim-odeme-kart").catch(() => patron.locator(".panel-odeme-kutular input").nth(1).inputValue())) === "2.700", "Tamamı kart 2.700 yazar");
  check(await patron.getAttribute("#teslim-tamami-kart", "aria-pressed") === "true", "Tamamı kart seçili");
  await olcek("teslim", [[1366, 900], [980, 1100], [768, 1024], [500, 900], [393, 873]]);
  await patron.click("#teslim-et-yazdir");
  await patron.waitForFunction(() => location.hash === "#teslim");
  const kartSayisi = (await db.prepare("SELECT COUNT(*) AS n FROM uretici").first()).n;
  check(kartSayisi === 3, "yalnız bir yeni kart açıldı (" + kartSayisi + ")");
  check((await db.prepare("SELECT teslim FROM sira WHERE id = " + b.id).first()).teslim > 0, "stok yetmese de teslim oldu");

  // Hata 3 ve 6 · yağcı
  const s3 = await istek("post", "sira", { op_id: "yd50-sira-03", kasa: 10, kg: 800 });
  await bitir(s3.id);
  const eski = await istek("post", "sira", { op_id: "yd50-sira-04", kasa: 10, kg: 300 });
  await bitir(eski.id);
  db.exec("UPDATE sira SET gun = date(gun, '-1 day') WHERE id = " + eski.id);
  const dolumCtx = await tarayici.newContext({
    viewport: { width: KW, height: KH }, isMobile: TELEFON, hasTouch: TELEFON, locale: "tr-TR", timezoneId: "Europe/Istanbul",
  });
  const dolum = await dolumEsle(patron, dolumCtx, "Dolum 1");
  await dolum.waitForSelector('[data-yi-satir="' + eski.id + '"]');
  check(/\d\d\.\d\d gününden/.test(await dolum.innerText('[data-yi-satir="' + eski.id + '"]')), "eski işte günü yazar");
  check(!(await dolum.innerText('[data-yi-satir="' + s3.id + '"]')).includes("gününden"), "bugünkü işte gün yazmaz");
  await ekranDenetle(dolum, "yagci-liste");
  await dolum.click('[data-yi-satir="' + s3.id + '"]');
  await dolum.waitForSelector("#yi-tank-gosterge");
  for (const t of ["8", "5"]) {
    await dolum.click('[data-yi-tus="' + t + '"]');
  }
  const satirY = (ad) => dolum.locator("[data-yi-kap]", { hasText: ad });
  await satirY("Mavi bidon").locator("[data-yi-kap-arti]").click();
  await satirY("Mavi bidon").locator("[data-yi-kap-arti]").click();
  await dolum.click("#yi-baska-bidon");
  await satirY("Getirilen kap").locator("[data-yi-kap-yarim]").fill("25");
  const kutu = await dolum.innerText("#yi-durum-kutu");
  check(kutu.includes("20 lt alır") && !kutu.includes("tutuyor"), "20 lt kaba 25 lt: " + kutu);
  check((await dolum.locator("[data-yi-kap-yarim]:visible").count()) === 1, "bir yarım yazılınca ötekiler kalkar");
  await ekranDenetle(dolum, "yagci-tasan");
  await dolum.click("#yi-y2-devam");
  await dolum.waitForTimeout(300);
  check((await dolum.locator("#yi-onayla-gonder").count()) === 0, "taşan yarımla ilerlenmez");
  check((await dolum.locator("[data-yi-kap-yarim]:visible").count()) === 1, "yeniden çizince yanlış kutu düzeltilebilir");
  await satirY("Getirilen kap").locator("[data-yi-kap-yarim]").fill("");
  await satirY("Mavi bidon").locator("[data-yi-kap-yarim]").fill("25");
  check((await dolum.innerText("#yi-durum-kutu")).includes("tutuyor"), "doğru kapta tutuyor");
  await satirY("Mavi bidon").locator("[data-yi-kap-fab-arti]").click();
  await ekranDenetle(dolum, "yagci-dogru");
  await dolum.click("#yi-y2-devam");
  await dolum.waitForSelector("#yi-onayla-gonder");

  // Hata 9 · Ayarlar listesi, fiyat izi, kilitli litre, kritik sayısı
  await istek("post", "bidon", { op_id: crypto.randomUUID(), id: mavi, fiyat_kurus: 45000 });
  const iz = await db.prepare("SELECT eski, yeni FROM olay WHERE islem = 'kap_fiyat'").first();
  check(iz?.eski === 40000 && iz?.yeni === 45000, "fiyat değişikliği eski ve yeni tutarla kayıtta");
  await git("#ayarlar");
  await patron.locator(".kap-kart .kap-sat", { hasText: "Yeşil bidon" }).getByRole("button", { name: "Düzenle" }).click();
  await olcek("ayarlar", [[1366, 900], [980, 900], [393, 873]]);
  const bolunen = await patron.evaluate(() => [...document.querySelectorAll(".kap-sat-ad strong")].filter((x) => x.getBoundingClientRect().width < 100).length);
  check(bolunen === 0, "Ayarlar'da bidon adı sıkışmaz");
  await git("#ambalaj");
  const kritik = await patron.innerText("#panel-stok-ambalaj");
  check(!/Getirilen kap[^·]*tükendi/i.test(kritik), "yalnız getirilen kap tükendi sayılmaz");
  await ekranDenetle(patron, "stok");

  // Sıfırlama (goc-sifirla-ortahan.sql) sonrası panel boş açılır, yeni iş 1 numaradan baştan sona yürür
  const { readFileSync } = await import("node:fs");
  db.exec(readFileSync("cloud/zeytin-sira/goc-sifirla-ortahan.sql", "utf8").replaceAll("'ortahan'", "'ornekyaghane'"));
  for (const h of ["#sira", "#teslim", "#bitenler", "#kasa", "#gunsonu", "#ureticiler", "#veresiye", "#depo", "#ambalaj", "#raporlar"]) {
    await git(h);
    check((await patron.evaluate(() => document.documentElement.scrollHeight)) > 300, "sıfırdan sonra " + h + " açılır");
  }
  const sifirStok = (await (await patCtx.request.get(SITE + "/api/yaghane/ambalaj")).json()).stok;
  check(Object.values(sifirStok).every((x) => x.mevcut === 0), "bütün bidon stokları 0");
  await git("#sira");
  await yeniMusteri("Ayşe Kaya", 10);
  await patron.fill("#y-kg", "400");
  const ilk = await ekle();
  check(ilk.sira_no === 1, "numara 1'den başlar (" + ilk.sira_no + ")");
  await bitir2(ilk.id);
  await teslimAc(ilk.id);
  check((await patron.innerText("#teslim-uretici")).includes("kartı teslimde açılacak"), "üretici kartı da sıfırdan");
  await patron.click("#teslim-tamami-nakit");
  await patron.click("#teslim-et-yazdir");
  await patron.waitForFunction(() => location.hash === "#teslim");
  check((await db.prepare("SELECT COUNT(*) AS n FROM uretici WHERE yaghane_id = 1").first()).n === 1, "sıfırdan sonra ilk teslim oldu");
  check(sayfaHatalari.length === 0, "JS/CSP hatası yok: " + sayfaHatalari.join(" / "));
  check(ag403Hatalari.length === 0, "403 yok: " + ag403Hatalari.join(" / "));
} catch (e) {
  bad += 1;
  console.log("HATA " + String(e && e.stack).slice(0, 900));
} finally {
  await tarayici.close();
  sunucu.close();
}
console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD50 düzeltmeler (e2e)");
process.exit(bad ? 1 : 0);
