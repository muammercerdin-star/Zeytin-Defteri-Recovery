// YD14 uçtan uca (gerçek tarayıcı, Playwright).
//   node --no-warnings tests/sira_e2e/e2e_yd14.mjs                         (800×1280 tablet)
//   KANTAR_EKRAN=390x760 EKRAN_ONEK=yd14-tel node --no-warnings tests/sira_e2e/e2e_yd14.mjs
// (Playwright ya da Chrome yoksa SKIP, çıkış 0)
// Senaryolar:
//   1) Ofis › Ayarlar ve tarife › "Kayıtlı araçlar" kartında Fabrika transiti (45 ABC 467, Parçalı, boş 1.850 kg)
//      ekleme + düzenleme + ofis kartı ekran görüntüsü (yd14-ofis-arac.png).
//   2) Kantar istasyonu (800×1280 ve 390×760):
//      - K1 tek "Araç geldi" düğmesi;
//      - Kayıtlı transit (45 ABC 467) → K_PLAKA kartı + D3 kontrolü → K2 ilk dolu 3.450 kg → K3'te 3 parça fark
//        tartımı (2.780 [2 box×35=70 → 600 net], 2.250 [çuval → 530 net], 1.850 [kasa → 400 net]) → K5 3 kişi listesi;
//      - Kayıtsız kamyon (09 KMY 88) Dökme + Kamyon + "Bu aracı kaydet" → K2 2.500 kg → İsim sonra → K1'de gerçek tür
//        "Kamyon · 09 KMY 88" → D1 onaylı "Aracı iptal et".
//   3) Her ekranda yana taşma yok (scrollWidth <= innerWidth + 1), dokunma hedefleri ≥ 44 px, 0 JS/CSP/403 hatası.
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { baslat } from "./sunucu.mjs";

const EKRAN_KLASOR = process.env.EKRAN_KLASOR || "/tmp/sira-ekran";
const [KW, KH] = (process.env.KANTAR_EKRAN || "800x1280").split("x").map(Number);
const ONEK = process.env.EKRAN_ONEK || "yd14";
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

async function ekranAl(sayfa, ad) {
  await sayfa.screenshot({ path: join(EKRAN_KLASOR, ONEK + "-" + ad + ".png"), fullPage: true });
  const o = await sayfa.evaluate(() => {
    const kucuk = [];
    for (const b of document.querySelectorAll("#kantar-istasyon button")) {
      const r = b.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && r.height < 43.5) {
        kucuk.push((b.textContent || "").trim().slice(0, 24) + "(" + Math.round(r.height) + "px)");
      }
    }
    return {
      h: document.documentElement.scrollHeight,
      w: document.documentElement.scrollWidth,
      ih: window.innerHeight,
      iw: window.innerWidth,
      kucuk,
    };
  });
  check(o.w <= o.iw + 1, ad + ": yana taşma yok (" + o.w + " <= " + o.iw + ")");
  check(o.kucuk.length === 0, ad + ": tüm düğmeler ≥ 44 px (" + o.kucuk.join(", ") + ")");
  if (TELEFON && KH >= 740 && ["K1", "K2", "K5"].includes(ad)) {
    check(o.h <= o.ih + 1, ad + ": telefon ekranına kaydırmadan sığar (" + o.h + " <= " + o.ih + ")");
  }
}

const { sunucu } = await baslat(0, {
  gocler: [
    "goc-sms.sql",
    "goc-istasyon.sql",
    "goc-yetki.sql",
    "goc-stok.sql",
    "goc-destek.sql",
    "goc-cihaz.sql",
    "goc-kabul.sql",
    "goc-arac.sql",
  ],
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

async function kantarEsle(patron, kantarCtx) {
  await patron.goto(SITE + "/yaghane/ofis.html?saha=0#ayarlar");
  await patron.waitForSelector("#cihazlar-kart");
  await patron.fill("#cihaz-ad", "Kantar YD14");
  await patron.selectOption("#cihaz-rol", "kantar");
  await patron.click("#cihaz-ekle-dugme");
  await patron.waitForSelector("#cihaz-davet-link");
  const baglanti = await patron.inputValue("#cihaz-davet-link");

  const kantar = await kantarCtx.newPage();
  izle(kantar, "kantar");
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
  // 1) Patron kurulumu + Ofis › Ayarlar ve tarife › Kayıtlı araçlar kartı
  const patCtx = await tarayici.newContext({
    viewport: { width: 1366, height: 900 },
    locale: "tr-TR",
    timezoneId: "Europe/Istanbul",
  });
  const patron = await patCtx.newPage();
  izle(patron, "ofis");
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
    data: { kabul_acik: 1, box_dara_kg: 35, kantar_acik: 1, kasa_acik: 1, fis_turu: "etiket58" },
    headers: { Origin: SITE },
  });
  check(ayarRes.status() === 200, "kabul_acik=1, box_dara_kg=35 açıldı");

  // Yeni panel › Ayarlar ve tarife › Kayıtlı araçlar kartı
  await patron.goto(SITE + "/yaghane/ofis.html?gorunum=yeni#ayarlar");
  await patron.waitForSelector("#arac-ayar-kart:not(.gizli)", { timeout: 15000 });
  await patron.fill("#arac-plaka", "45 ABC 467");
  await patron.fill("#arac-bos-kg", "1850");
  await patron.click('#arac-ayar-kart [data-arac-tur="Transit"]');
  await patron.click('#arac-ayar-kart [data-arac-gelis="parcali"]');
  await patron.check("#arac-fabrika");
  await patron.fill("#arac-not", "Köy toplama aracı");
  await patron.click("#arac-kaydet");
  await patron.waitForSelector('#arac-ayar-kart .arac-satir:has-text("Fabrika transiti · 45 ABC 467")');
  check(true, "Ofis Kayıtlı araçlar kartına Fabrika transiti · 45 ABC 467 eklendi");
  await patron.click("#arac-ayar-kart [data-arac-duzenle]");
  await patron.fill("#arac-not", "Köy toplama aracı (güncel)");
  await patron.click("#arac-kaydet");
  await patron.waitForSelector('#arac-ayar-kart .arac-satir:has-text("Köy toplama aracı (güncel)")');
  check(true, "Ofis Kayıtlı araçlar kartında araç düzenlendi");
  if (!TELEFON) {
    await patron.locator("#arac-ayar-kart").screenshot({ path: join(EKRAN_KLASOR, "yd14-ofis-arac.png") });
    check(true, "yd14-ofis-arac.png ofis kartı ekran görüntüsü alındı");
  }

  // 2) Kantar cihazını eşle
  const kantarCtx = await tarayici.newContext({
    viewport: { width: KW, height: KH },
    isMobile: TELEFON,
    hasTouch: TELEFON,
    deviceScaleFactor: TELEFON ? 2 : 1,
    locale: "tr-TR",
    timezoneId: "Europe/Istanbul",
  });
  const kantar = await kantarEsle(patron, kantarCtx);
  await patron.close();

  // K1: tek "Araç geldi" düğmesi
  check((await kantar.locator('[data-ki-eylem="arac-geldi"]').count()) === 1, "K1 tek 'Araç geldi' düğmesi var");
  await ekranAl(kantar, "K1");

  // 3) Kayıtlı Fabrika transiti → 3 parça fark tartımı → K5 3 mal sahibi listesi
  await kantar.click('[data-ki-eylem="arac-geldi"]');
  await kantar.waitForSelector('#kantar-istasyon[data-ki-ekran="K_PLAKA"]');
  await kantar.fill("#ki-plaka", "45 ABC 467");
  await kantar.waitForSelector('[data-ki-kayitli-kart]');
  const plakaKartMetin = await kantar.textContent('[data-ki-kayitli-kart]');
  check(
    plakaKartMetin.includes("Fabrika transiti") && plakaKartMetin.includes("1.850 kg"),
    "K_PLAKA kayıtlı Fabrika transiti kartını gösterdi"
  );
  check((await kantar.locator('[data-ki-plaka-cip="45 ABC 467"]').count()) === 0, "D3: yazılan plaka öneri çipinde çıkmaz");
  await ekranAl(kantar, "K_PLAKA");

  await kantar.click('[data-ki-eylem="plaka-devam"]');
  await kantar.waitForSelector('#kantar-istasyon[data-ki-ekran="K2"]');
  await kantar.fill("#ki-k2-brut", "3450");
  await ekranAl(kantar, "K2");
  await kantar.click('[data-ki-eylem="k2-parcali-kaydet"]');
  await kantar.waitForSelector('#kantar-istasyon[data-ki-ekran="K3"]');

  // 1. parça: 3450 → 2780 (2 box × 35 = 70 → 600 kg net)
  check((await kantar.textContent('[data-ki-arac-durum]')).includes("3.450"), "K3 üst şerit ilk 3.450 kg");
  await kantar.fill("#ki-k3-ad", "Ali Kaya");
  await kantar.click('[data-ki-eylem="k3-adet-arti"]');
  await kantar.fill("#ki-k3-kg", "2780");
  check((await kantar.textContent('[data-ki-box-dara]')).includes("600 kg"), "1. parça anlık hesap: net 600 kg");
  await ekranAl(kantar, "K3");
  await kantar.click('[data-ki-eylem="k3-sonraki"]');
  await kantar.waitForFunction(() => (document.querySelector('[data-ki-arac-durum]') || {}).textContent.includes("2.780"));
  check((await kantar.textContent('[data-ki-arac-durum]')).includes("930"), "1. parça sonrası: Araç 2.780 kg · kalan ~930 kg");

  // 2. parça: 2780 → 2250 (çuval → 530 kg net)
  await kantar.fill("#ki-k3-ad", "Veli Yılmaz");
  await kantar.click('[data-ki-kap="cuval"]');
  await kantar.fill("#ki-k3-kg", "2250");
  await kantar.click('[data-ki-eylem="k3-sonraki"]');
  await kantar.waitForFunction(() => (document.querySelector('[data-ki-arac-durum]') || {}).textContent.includes("2.250"));

  // 3. parça (son): 2250 → 1850 (kasa → 400 kg net)
  await kantar.fill("#ki-k3-ad", "Ayşe Demir");
  await kantar.click('[data-ki-kap="kasa"]');
  await kantar.fill("#ki-k3-kg", "1850");
  await kantar.click('[data-ki-eylem="k3-bitir"]');
  await kantar.waitForSelector('#kantar-istasyon[data-ki-ekran="K5"]');
  const k5Metin = await kantar.textContent("#kantar-istasyon");
  check(
    k5Metin.includes("Ali Kaya") && k5Metin.includes("Veli Yılmaz") && k5Metin.includes("Ayşe Demir") && k5Metin.includes("1.530 kg"),
    "K5 3 mal sahibini ve toplam 1.530 kg neti listeledi"
  );
  await ekranAl(kantar, "K5");

  await kantar.click('[data-ki-eylem="k5-ana"]');
  await kantar.waitForSelector('#kantar-istasyon[data-ki-ekran="K1"]');

  // 4) Kayıtsız kamyon dökme + "Bu aracı kaydet" + 0 parçalı araç iptali (D1)
  await kantar.click('[data-ki-eylem="arac-geldi"]');
  await kantar.waitForSelector('#kantar-istasyon[data-ki-ekran="K_PLAKA"]');
  await kantar.fill("#ki-plaka", "09 KMY 88");
  await kantar.click('[data-ki-akis="dokme"]');
  await kantar.click('[data-ki-arac-tur="Kamyon"]');
  await kantar.check("#ki-arac-kaydet");
  await kantar.click('[data-ki-eylem="plaka-devam"]');
  await kantar.waitForSelector('#kantar-istasyon[data-ki-ekran="K2"]');
  await kantar.fill("#ki-k2-brut", "2500");
  await kantar.click('[data-ki-eylem="k2-sonra"]');
  await kantar.waitForSelector('#kantar-istasyon[data-ki-ekran="K5"]');
  await kantar.click('[data-ki-eylem="k5-ana"]');
  await kantar.waitForSelector('#kantar-istasyon[data-ki-ekran="K1"]');

  const k1Metin = await kantar.textContent("#kantar-istasyon");
  check(k1Metin.includes("Kamyon · 09 KMY 88"), "K1 Bekleyenler gerçek türü gösterdi: Kamyon · 09 KMY 88");

  // D1: 0 parçalı aracı iptal et
  await kantar.click('[data-ki-arac-iptal]');
  await kantar.click('[data-ki-arac-iptal-onay]');
  await kantar.waitForFunction(() => !document.getElementById("kantar-istasyon").textContent.includes("09 KMY 88"));
  check(true, "D1: 0 parçalı araç onaylı olarak iptal edildi ve Bekleyenler'den kalktı");

  check(ag403Hatalari.length === 0, "403 ağ hatası yok: " + ag403Hatalari.join(" | "));
  check(sayfaHatalari.length === 0, "CSP/JS hatası yok: " + sayfaHatalari.join(" | "));

  await kantarCtx.close();
  await patCtx.close();
} finally {
  await tarayici.close();
  sunucu.close();
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD14 kayıtlı araçlar ve parçalı fark tartımı (e2e " + KW + "x" + KH + ")");
process.exit(bad ? 1 : 0);
