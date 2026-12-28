// YD12.1 uçtan uca (gerçek tarayıcı, Playwright). YAZILDI, BU OTURUMDA ÇALIŞTIRILMADI: denetçi çalıştırır.
//   node --no-warnings tests/sira_e2e/e2e_yd12_1.mjs   (Playwright ya da Chrome yoksa SKIP, çıkış 0)
// Senaryolar (800×1280 tablet dikey):
//   1) S7 menü kilidi: kantar (eski/v6), havuz ve dolum cihazlarında yasak menü ve ofis düğmeleri DOM'da hiç yoktur.
//   2) K1 → K2 (Traktör: plaka + rakam tuşları brüt → İsmi şimdi gir → K3 dökme) → K5.
//   3) K1 → K3_PLAKA → K3 (Transit: 2 mal sahibi — 2 box 600 kg + çuval 420 kg, box darası, bidon, 58 mm etiket)
//      → K5 (E1 çoklu mal sahibi listesi, Karar 3 "✓ SMS sıraya alındı", tablet etiket basmaz; ofiste "Basılacak etiketler").
//   4) K1 → K4 (dara > brüt engeli, sonra geçerli dara 1586 → net 914 kg, K4 "sıraya alınır") → K5.
//   5) Hasat kuralı: kabul_acik=0 yapılınca kantar tableti eski kantar ekranına döner, menü kilidi sürer.
// Ekran görüntüleri: yd12-1-K1.png … yd12-1-K5.png (/tmp/sira-ekran veya EKRAN_KLASOR).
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

  const havuzCtx = await tarayici.newContext({ viewport: { width: 412, height: 915 }, locale: "tr-TR", timezoneId: "Europe/Istanbul" });
  const havuz = await davetVeEsle(patron, havuzCtx, "Havuz tableti 1", "havuz", "**/yaghane/havuzcu.html");
  await havuz.waitForSelector("#istasyon:not(.gizli)", { timeout: 10000 });

  const dolumCtx = await tarayici.newContext({ viewport: { width: 412, height: 915 }, locale: "tr-TR", timezoneId: "Europe/Istanbul" });
  const dolum = await davetVeEsle(patron, dolumCtx, "Dolum tableti 1", "dolum", "**/yaghane/havuzcu.html");
  // YD16: dolum cihazı + kabul açıkken eski Dolum ekranı yerine Yağcı istasyonu açılır.
  await dolum.waitForSelector("#yagci-istasyon", { timeout: 15000 });

  // Patron sekmesini kapat ki arka plan SMS köprüsü sahte webhook'a çıkmasın (patCtx.request açık kalır)
  await patron.close();

  // S7 DOM kilidi: kantar, havuz ve dolumda yasaklı öğelerin hiçbiri DOM'da bulunmaz
  const kantarKalan = await kantar.evaluate((sel) => sel.filter((s) => Boolean(document.querySelector(s))), KANTAR_YASAKLAR);
  check(kantarKalan.length === 0, "S7 kantar (v6): DOM'da yasak menü/ofis öğesi yok: " + kantarKalan.join(", "));
  const havuzKalan = await havuz.evaluate((sel) => sel.filter((s) => Boolean(document.querySelector(s))), HAVUZ_DOLUM_YASAKLAR);
  check(havuzKalan.length === 0, "S7 havuz: DOM'da yasak öğe yok: " + havuzKalan.join(", "));
  const dolumKalan = await dolum.evaluate((sel) => sel.filter((s) => Boolean(document.querySelector(s))), HAVUZ_DOLUM_YASAKLAR);
  check(dolumKalan.length === 0, "S7 dolum: DOM'da yasak öğe yok: " + dolumKalan.join(", "));

  // K1 ekran görüntüsü
  await ekranAl(kantar, "K1");
  check(true, "yd12-1-K1.png alındı");

  // ------------------------------------------------ 3) Zincir 1: K1 → K_PLAKA → K2 (Dökme) → K3 → K5
  await kantar.click('[data-ki-eylem="arac-geldi"]');
  await kantar.waitForSelector('#kantar-istasyon[data-ki-ekran="K_PLAKA"]');
  await kantar.fill("#ki-plaka", "45 TR 101");
  await kantar.click('[data-ki-akis="dokme"]');
  await kantar.click('[data-ki-eylem="plaka-devam"]');
  await kantar.waitForSelector('#kantar-istasyon[data-ki-ekran="K2"]');
  for (const t of ["2", "5", "0", "0"]) {
    await kantar.click('[data-ki-tus="' + t + '"]');
  }
  const k2Brut = await kantar.inputValue("#ki-k2-brut");
  check(k2Brut === "2500", "S2 K2 rakam tuşları brüt kiloyu 2500 yazdı");
  await ekranAl(kantar, "K2");
  check(true, "yd12-1-K2.png alındı");

  await kantar.click('[data-ki-eylem="k2-simdi"]');
  await kantar.waitForSelector('#kantar-istasyon[data-ki-ekran="K3"]');
  await kantar.fill("#ki-k3-ad", "Muammer Çerdin");
  await kantar.fill("#ki-k3-tel", "0532 111 22 33");
  await kantar.check("#ki-k3-sms");
  await kantar.click('[data-ki-eylem="k3-koy-baska"]');
  await kantar.fill("#ki-k3-yer", "Girelli");
  await kantar.click('[data-ki-eylem="k3-dokme-kaydet"]');
  await kantar.waitForSelector('#kantar-istasyon[data-ki-ekran="K5"]');
  const k5DokmeMetin = await kantar.textContent("#kantar-istasyon");
  check(k5DokmeMetin.includes("Muammer Çerdin") && !k5DokmeMetin.includes("SMS gönderildi"), "Zincir 1 K5 dökme kaydedildi ve 'SMS gönderildi' yazmadı");

  await kantar.click('[data-ki-eylem="k5-ana"]');
  await kantar.waitForSelector('#kantar-istasyon[data-ki-ekran="K1"]');
  const k1Bekleyen = await kantar.textContent("#kantar-istasyon");
  check(k1Bekleyen.includes("Muammer Çerdin") && k1Bekleyen.includes("Dara bekliyor"), "K1 Bekleyenler'de Muammer Çerdin dara bekliyor");

  // ------------------------------------------------ 4) Zincir 2: K1 → K_PLAKA → K2 (tartımsız küçük kantar) → K3 (2 mal sahibi) → K5 (E1)
  await kantar.click('[data-ki-eylem="arac-geldi"]');
  await kantar.waitForSelector('#kantar-istasyon[data-ki-ekran="K_PLAKA"]');
  await kantar.fill("#ki-plaka", "45 TR 202");
  await kantar.click('[data-ki-akis="parcali"]');
  await kantar.click('[data-ki-eylem="plaka-devam"]');
  await kantar.waitForSelector('#kantar-istasyon[data-ki-ekran="K2"]');
  await kantar.click('[data-ki-eylem="k2-kucuk-kantarsiz"]');
  await kantar.waitForSelector('#kantar-istasyon[data-ki-ekran="K3"]');

  // 1. mal sahibi: Ali Kaya, 2 box, 600 kg → 536 kg net, Girelli çipi + SMS onaylı
  await kantar.fill("#ki-k3-ad", "Ali Kaya");
  await kantar.fill("#ki-k3-tel", "0532 222 33 44");
  await kantar.check("#ki-k3-sms");
  await kantar.click('[data-ki-koy-cip="Girelli"]');
  await kantar.click('[data-ki-eylem="k3-adet-arti"]');
  await kantar.fill("#ki-k3-kg", "600");
  await kantar.click('[data-ki-bidon="55"]');
  await kantar.click('[data-ki-bidon="55"]');
  await kantar.click('[data-ki-bidon="25"]');
  const bidonCip = await kantar.evaluate(() => ({
    b55: document.querySelector('[data-ki-bidon="55"]').textContent,
    b25: document.querySelector('[data-ki-bidon="25"]').textContent,
    toplam: (document.querySelector(".ki-bidon-toplam") || {}).textContent || "",
  }));
  check(bidonCip.b55.includes("×2") && bidonCip.b25.includes("×1") && bidonCip.toplam.includes("3 bidon") && bidonCip.toplam.includes("135 lt"), "K3 karışık bidon: 55 lt ×2 + 25 lt ×1 = 3 bidon · 135 lt");
  const daraYazi = await kantar.textContent("[data-ki-box-dara]");
  check(daraYazi && daraYazi.includes("2 box × 32 kg") && daraYazi.includes("536"), "K3 box darası satırı net 536 kg gösterdi");
  await ekranAl(kantar, "K3");
  check(true, "yd12-1-K3.png alındı");
  await kantar.setViewportSize({ width: 390, height: 844 });
  const tasma = await kantar.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  await kantar.screenshot({ path: join(EKRAN_KLASOR, "yd12-1-K3-telefon.png"), fullPage: true });
  check(tasma <= 1, "K3 telefon genişliğinde (390 px) yana taşmıyor (" + tasma + " px)");
  await kantar.setViewportSize({ width: KW, height: KH });

  await kantar.click('[data-ki-eylem="k3-sonraki"]');
  await kantar.waitForSelector('[data-ki-kaydedilenler]:has-text("Ali Kaya")');
  check(true, "1. mal sahibi üstte çip olarak göründü");

  // 2. mal sahibi: Veli Yılmaz, Çuval, 420 kg → Kaydet · araç bitti
  await kantar.fill("#ki-k3-ad", "Veli Yılmaz");
  await kantar.click('[data-ki-kap="cuval"]');
  await kantar.fill("#ki-k3-kg", "420");
  await kantar.click('[data-ki-eylem="k3-bitir"]');
  await kantar.waitForSelector('#kantar-istasyon[data-ki-ekran="K5"]');

  const k5TransitMetin = await kantar.textContent("#kantar-istasyon");
  check(
    k5TransitMetin.includes("Ali Kaya") && k5TransitMetin.includes("Veli Yılmaz"),
    "E1: K5 araçtaki bütün mal sahiplerini (Ali Kaya ve Veli Yılmaz) listeledi"
  );
  const k5Sms = await kantar.textContent("[data-ki-k5-sms]");
  check(k5Sms && k5Sms.includes("SMS sıraya alındı") && !k5Sms.includes("SMS gönderildi"), "Karar 3: K5 '✓ SMS sıraya alındı' gösterdi");
  await ekranAl(kantar, "K5");
  check(true, "yd12-1-K5.png alındı");

  const tabletBaski = await kantar.evaluate(() => window.__yazdirmalar.length);
  check(tabletBaski === 0, "Kantar tableti hiç etiket basmadı");
  check((await kantar.locator('[data-ki-eylem="k5-etiket"]').count()) === 0, "K5'te 'Etiketi tekrar bas' yok");
  check((await kantar.textContent("[data-ki-k5-etiket]")).includes("Etiket ofiste basılacak"), "K5: 'Etiket ofiste basılacak'");

  // Ofis bilgisayarı: Basılacak etiketler listesi ve Bas
  const ofis = await patCtx.newPage();
  izle(ofis, "ofis");
  await ofis.addInitScript(() => {
    window.__yazdirmalar = [];
    window.print = () => {
      const alan = document.getElementById("fis-alan");
      window.__yazdirmalar.push(alan ? alan.textContent : "");
    };
  });
  await ofis.goto(SITE + "/yaghane/ofis.html?saha=0#sira");
  await ofis.waitForSelector("#etiket-kuyrugu:not(.gizli)", { timeout: 15000 });
  // YD17.1 (K3): etiket kuyruğu artık kapalı tek satır ("Basılacak etiket: N [göster]"); önce "göster"e basılır.
  await ofis.click('#etiket-kuyrugu-ac[aria-expanded="false"]');
  await ofis.waitForSelector('#etiket-kuyrugu-ac[aria-expanded="true"]');
  const kuyrukMetin = await ofis.textContent("#etiket-kuyrugu");
  check(kuyrukMetin.includes("Ali Kaya") && kuyrukMetin.includes("Veli Yılmaz"), "Ofis: Basılacak etiketler listesinde Ali Kaya ve Veli Yılmaz var");
  await ofis.click('#etiket-kuyrugu .etiket-kuyrugu-satir:has-text("Ali Kaya") button');
  await ofis.waitForFunction(() => window.__yazdirmalar.length === 1);
  const ofisBaski = await ofis.evaluate(() => window.__yazdirmalar[0]);
  check(ofisBaski.includes("Ali Kaya"), "Ofis: Bas ile Ali Kaya'nın etiketi basıldı (adıyla)");
  await ofis.waitForFunction(() => !document.querySelector("#etiket-kuyrugu").textContent.includes("Ali Kaya"));
  check(true, "Ofis: basılan etiket listeden düştü");
  await ofis.screenshot({ path: join(EKRAN_KLASOR, "yd12-1-ofis-etiket.png") });
  await ofis.close();

  await kantar.click('[data-ki-eylem="k5-ana"]');
  await kantar.waitForSelector('#kantar-istasyon[data-ki-ekran="K1"]');

  // ------------------------------------------------ 5) Zincir 3: K1 → K4 (dara > brüt engeli + 1586 kg) → K5
  await kantar.click('[data-ki-eylem="dara"]');
  await kantar.waitForSelector('#kantar-istasyon[data-ki-ekran="K4"]');
  await kantar.fill("#ki-k4-dara", "2600");
  check(await kantar.isDisabled('[data-ki-eylem="k4-onayla"]'), "S6 K4: dara (2600) > brüt (2500) iken 'Darayı onayla' kapalı");
  check(await kantar.isVisible("[data-ki-dara-hata]"), "S6 K4: dara > brüt uyarı kutusu göründü");

  await kantar.fill("#ki-k4-dara", "1586");
  check(!(await kantar.isDisabled('[data-ki-eylem="k4-onayla"]')), "K4: geçerli dara (1586) ile 'Darayı onayla' açıldı");
  const k4Sms = await kantar.textContent("[data-ki-k4-sms]");
  check(k4Sms && k4Sms.includes("sıraya alınır") && !k4Sms.includes("gider"), "Karar 3 K4: SMS bilgisi 'sıraya alınır' yazar");
  await ekranAl(kantar, "K4");
  check(true, "yd12-1-K4.png alındı");

  await kantar.click('[data-ki-eylem="k4-onayla"]');
  await kantar.waitForSelector('#kantar-istasyon[data-ki-ekran="K5"]');
  const k5DaraMetin = await kantar.textContent("#kantar-istasyon");
  check(k5DaraMetin.includes("914 kg"), "Zincir 3 K5: net 914 kg kesinleşti");

  const smsSatir = await db
    .prepare("SELECT tetik_zaman FROM sms_kuyruk WHERE olay_tur = 'KAYIT_ALINDI' ORDER BY id ASC LIMIT 1")
    .first();
  check(Boolean(smsSatir) && smsSatir.tetik_zaman !== null, "Dökme dara sonrası KAYIT_ALINDI SMS kuyruğunda tetiklendi");

  // ------------------------------------------------ 6) Hasat kuralı: kabul_acik=0 → eski kantar ekranı, menü kilidi sürer
  const kapatRes = await patCtx.request.put(SITE + "/api/yaghane/ayar", {
    data: { kabul_acik: 0 },
    headers: { Origin: SITE },
  });
  check(kapatRes.status() === 200, "kabul_acik=0 kapatıldı");
  await kantar.reload();
  await kantar.waitForSelector(".panel-kantar", { timeout: 10000 });
  const kapaliIstasyon = await kantar.evaluate(() => document.documentElement.classList.contains("kantar-istasyon-acik"));
  check(kapaliIstasyon === false, "Hasat kuralı: kabul_acik=0 iken istasyon ekranı kapanır");
  const kapaliKalan = await kantar.evaluate((sel) => sel.filter((s) => Boolean(document.querySelector(s))), KANTAR_YASAKLAR);
  check(kapaliKalan.length === 0, "S7: kabul kapalıyken de kantar tabletinde menü/ofis öğeleri DOM'da yok");

  check(ag403Hatalari.length === 0, "Kantar/havuz/dolum cihazlarında 403 ağ isteği yok" + (ag403Hatalari.length ? ": " + ag403Hatalari.join(" | ") : ""));
  check(sayfaHatalari.length === 0, "CSP ya da JS hatası yok" + (sayfaHatalari.length ? ": " + sayfaHatalari.join(" | ") : ""));

  await dolumCtx.close();
  await havuzCtx.close();
  await kantarCtx.close();
  await patCtx.close();
} finally {
  await tarayici.close();
  sunucu.close();
}

if (process.env.OLCU_YAZ) {
  console.log(OLCULER.join("\n"));
}
console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD12.1 kantar istasyon ekranı ve S7 menü kilidi (e2e)");
process.exit(bad ? 1 : 0);
