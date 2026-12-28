// YD44 uçtan uca (gerçek tarayıcı):
// - K4 dara araç değişimi (A->B sıfırlanır, A->A korunur, B->A ters yön sıfırlanır, onay düğmesinde araç adı)
// - Cevap kaybolunca (sunucu yazar, yanıt tarayıcıya ulaşmaz) aynı op_id ile yeniden deneme -> DB'de TEK kayıt:
//   K2 dökme, K2 parçalı, K3 parça, K_PLAKA araç kaydet, ofis kabulPanel
// - 4xx sonrası düzeltip gönderince yeni op_id ile kayıt
// - Hızlı çift dokunuşta tek istek
// - /parca 201 + /kapat 503: form temizlenir, kayıt listede, yalnız /kapat yeniden denenir -> tek sıra kaydı
// - Ofis Yeni müşteri Box: 600/2/32 -> 536, net -> 600, dara boş -> 600 + uyarı, seçimsiz engel,
//   dara >= tartılan engel, çevrimdışı -> 536, teslim ücreti 536 kg'dan, Box -> Kasa temizlik
// - Viewportlar: 360x640, 360x800, 393x873, 412x915, 800x1280 ve Yeni müşteri 1366x768 & 393x873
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

const { sunucu, db } = await baslat(0, {
  gocler: GOCLER,
  env: { SMS_WEBHOOK_URL: "https://ornek.invalid/sms" },
});
db.exec("UPDATE kullanici SET patron = 1 WHERE kullanici_adi = 'ofis1'");
db.exec("UPDATE yaghane SET ad = 'Örnek Deneme Uzun Fabrika Adı Zeytin İşleme Tesisi'");
const SITE = "http://localhost:" + sunucu.address().port;

const tarayici = await chromium.launch({
  executablePath: process.env.CHROME_YOLU || undefined,
  args: ["--no-sandbox", "--disable-gpu"],
});

const jsHatalar = [];

try {
  const patCtx = await tarayici.newContext({
    viewport: { width: 1366, height: 768 },
    locale: "tr-TR",
    timezoneId: "Europe/Istanbul",
  });
  const patron = await patCtx.newPage();
  patron.setDefaultTimeout(15000);
  patron.on("pageerror", (e) => jsHatalar.push("patron:" + e.message));

  const sihirbazKaldir = () =>
    patron.evaluate(() => {
      const k = document.getElementById("ilk-kurulum-sihirbazi");
      if (k) {
        k.remove();
      }
    });

  await patron.goto(SITE + "/yaghane/");
  await patron.fill("#ad", "ofis1");
  await patron.fill("#sifre", "ofis-sifresi-1");
  await patron.click("#gir");
  await patron.waitForURL("**/yaghane/ofis.html");
  await patron.waitForSelector("#anahtar-icerik button");
  await patron.waitForTimeout(400);
  await sihirbazKaldir();
  await patron.click("#anahtar-icerik button");
  await patron.waitForFunction(() => Boolean(window.localStorage.getItem("zs_anahtar_ornekyaghane")));

  const ayRes = await patCtx.request.put(SITE + "/api/yaghane/ayar", {
    data: { kabul_acik: 1, box_dara_kg: 32, kantar_acik: 1, kasa_acik: 1, ucret_kg: 5, capacities: undefined, kapasite_kg_saat: 1500 },
    headers: { Origin: SITE },
  });
  check(ayRes.status() === 200, "başlangıç ayarları yazıldı");

  // ===================================================================== 1) Kantar cihazı eşle
  await patron.goto(SITE + "/yaghane/ofis.html?saha=0#ayarlar");
  await patron.waitForSelector("#cihazlar-kart");
  await patron.fill("#cihaz-ad", "Kantar YD44");
  await patron.selectOption("#cihaz-rol", "kantar");
  await patron.click("#cihaz-ekle-dugme");
  await patron.waitForSelector("#cihaz-davet-link");
  const baglanti = await patron.inputValue("#cihaz-davet-link");

  const kantarCtx = await tarayici.newContext({
    viewport: { width: 393, height: 873 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
    locale: "tr-TR",
    timezoneId: "Europe/Istanbul",
  });
  const kantar = await kantarCtx.newPage();
  kantar.setDefaultTimeout(15000);
  kantar.on("pageerror", (e) => jsHatalar.push("kantar:" + e.message));

  await kantar.goto(baglanti);
  await kantar.waitForSelector("#kur-kod-kutu:not(.gizli)");
  await patron.waitForSelector("#cihaz-onay-serit .cihaz-onay-kod", { timeout: 20000 });
  await patron.click("#cihaz-onay-serit [data-davet-onayla]");
  await kantar.waitForSelector("#kur-son-dugmeler:not(.gizli)", { timeout: 15000 });
  await kantar.click("#kur-ac-link");
  await kantar.waitForSelector('#kantar-istasyon[data-ki-ekran="K1"]', { timeout: 15000 });

  const ekran = (e) => kantar.waitForSelector('#kantar-istasyon[data-ki-ekran="' + e + '"]');
  const anaDon = async () => {
    await kantar.click('[data-ki-eylem="k5-ana"]');
    await ekran("K1");
  };
  const plakaGir = async (p, akis) => {
    await kantar.click('[data-ki-eylem="arac-geldi"]');
    await ekran("K_PLAKA");
    await kantar.fill("#ki-plaka", p);
    await kantar.click('[data-ki-akis="' + akis + '"]');
    await kantar.click('[data-ki-eylem="plaka-devam"]');
    await ekran("K2");
  };

  // ===================================================================== 2) Çift kayıt koruması (cevap kaybolunca)
  const kabulSayisi = async () => (await db.prepare("SELECT COUNT(*) AS c FROM kabul").first()).c;
  const siraSayisi = async () => (await db.prepare("SELECT COUNT(*) AS c FROM sira").first()).c;
  const aracSayisi = async () => (await db.prepare("SELECT COUNT(*) AS c FROM arac").first()).c;

  // 2a) K2 dökme: sunucu yazar, yanıt tarayıcıya ulaşmaz -> yeniden dene aynı op_id -> DB'de TEK kabul
  {
    const once = await kabulSayisi();
    const ops = [];
    let dusur = true;
    const handler = async (route) => {
      if (route.request().method() === "POST") {
        const g = JSON.parse(route.request().postData() || "{}");
        ops.push(g.op_id);
        if (dusur) {
          dusur = false;
          await route.fetch();
          await route.abort("failed");
          return;
        }
      }
      await route.continue();
    };
    await kantar.route("**/api/yaghane/kabul", handler);
    await plakaGir("00 TEST 01", "dokme");
    await kantar.fill("#ki-k2-brut", "4200");
    await kantar.click('[data-ki-eylem="k2-sonra"]');
    await kantar.waitForSelector("[data-ts-belirsiz]");
    check(await kantar.locator("#ki-k2-brut").isDisabled(), "K2 dökme belirsizken brüt kilitli");
    await kantar.click('[data-ts-eylem="yeniden-dene"]');
    await ekran("K5");
    await kantar.unroute("**/api/yaghane/kabul", handler);
    check(ops.length === 2 && ops[0] === ops[1], "K2 dökme yeniden denemede aynı op_id gider");
    check((await kabulSayisi()) === once + 1, "K2 dökme cevap kaybolunca DB'de TEK kabul oluşur");
    await anaDon();
  }

  // 2b) 4xx sonrası düzeltip gönderince YENİ op_id gider + Hızlı çift dokunuşta tek istek
  {
    const once = await kabulSayisi();
    const ops = [];
    let reddet = true;
    let geciktir = false;
    const handler = async (route) => {
      if (route.request().method() === "POST") {
        const g = JSON.parse(route.request().postData() || "{}");
        ops.push(g.op_id);
        if (reddet) {
          reddet = false;
          await route.fulfill({
            status: 400,
            contentType: "application/json",
            body: JSON.stringify({ mesaj: "Test 400" }),
          });
          return;
        }
        if (geciktir) {
          geciktir = false;
          await new Promise((r) => setTimeout(r, 350));
        }
      }
      await route.continue();
    };
    await kantar.route("**/api/yaghane/kabul", handler);
    await plakaGir("00 TEST 02", "dokme");
    await kantar.fill("#ki-k2-brut", "3800");
    await kantar.click('[data-ki-eylem="k2-sonra"]');
    await kantar.waitForTimeout(300);
    check((await kantar.locator("[data-ts-belirsiz]").count()) === 0, "400 kesin yanıtta belirsiz kutusu çıkmaz");
    await kantar.fill("#ki-k2-brut", "3850");
    geciktir = true;
    await kantar.evaluate(() => {
      const b = document.querySelector('[data-ki-eylem="k2-sonra"]');
      b.click();
      b.click();
    });
    await ekran("K5");
    await kantar.unroute("**/api/yaghane/kabul", handler);
    check(ops.length === 2 && ops[0] !== ops[1], "4xx sonrası yeni op_id gider ve hızlı çift tıkta tek istek");
    check((await kabulSayisi()) === once + 1, "4xx + çift dokunuş sonrası DB'de tek kayıt");
    await anaDon();
  }

  // 2c) K_PLAKA araç kaydet: cevap kaybolunca aynı op_id -> DB'de TEK araç
  {
    const once = await aracSayisi();
    const ops = [];
    let dusur = true;
    const handler = async (route) => {
      if (route.request().method() === "POST") {
        const g = JSON.parse(route.request().postData() || "{}");
        ops.push(g.op_id);
        if (dusur) {
          dusur = false;
          await route.fetch();
          await route.abort("failed");
          return;
        }
      }
      await route.continue();
    };
    await kantar.route("**/api/yaghane/arac", handler);
    await kantar.click('[data-ki-eylem="arac-geldi"]');
    await ekran("K_PLAKA");
    await kantar.fill("#ki-plaka", "45 AR 44");
    await kantar.click('[data-ki-akis="parcali"]');
    await kantar.check("#ki-arac-kaydet");
    await kantar.click('[data-ki-eylem="plaka-devam"]');
    await kantar.waitForSelector("[data-ts-belirsiz]");
    await kantar.click('[data-ts-eylem="yeniden-dene"]');
    await ekran("K2");
    await kantar.unroute("**/api/yaghane/arac", handler);
    check(ops.length === 2 && ops[0] === ops[1], "K_PLAKA araç kaydet yeniden denemede aynı op_id");
    check((await aracSayisi()) === once + 1, "K_PLAKA araç kaydet cevap kaybolunca DB'de TEK araç");
  }

  // 2d) K2 parçalı: cevap kaybolunca aynı op_id -> DB'de TEK kabul
  {
    const once = await kabulSayisi();
    const ops = [];
    let dusur = true;
    const handler = async (route) => {
      if (route.request().method() === "POST") {
        const g = JSON.parse(route.request().postData() || "{}");
        ops.push(g.op_id);
        if (dusur) {
          dusur = false;
          await route.fetch();
          await route.abort("failed");
          return;
        }
      }
      await route.continue();
    };
    await kantar.route("**/api/yaghane/kabul", handler);
    await kantar.fill("#ki-k2-brut", "4000");
    await kantar.click('[data-ki-eylem="k2-parcali-kaydet"]');
    await kantar.waitForSelector("[data-ts-belirsiz]");
    await kantar.click('[data-ts-eylem="yeniden-dene"]');
    await ekran("K3");
    await kantar.unroute("**/api/yaghane/kabul", handler);
    check(ops.length === 2 && ops[0] === ops[1], "K2 parçalı yeniden denemede aynı op_id");
    check((await kabulSayisi()) === once + 1, "K2 parçalı cevap kaybolunca DB'de TEK kabul");
  }

  // 2e) K3 parça: cevap kaybolunca aynı op_id -> DB'de TEK sıra satırı
  {
    const once = await siraSayisi();
    const ops = [];
    let dusur = true;
    const handler = async (route) => {
      if (route.request().method() === "POST") {
        const g = JSON.parse(route.request().postData() || "{}");
        ops.push(g.op_id);
        if (dusur) {
          dusur = false;
          await route.fetch();
          await route.abort("failed");
          return;
        }
      }
      await route.continue();
    };
    await kantar.route("**/api/yaghane/kabul/*/parca", handler);
    await kantar.fill("#ki-k3-ad", "Parça Birinci");
    await kantar.fill("#ki-k3-kg", "3500");
    await kantar.click('[data-ki-eylem="k3-sonraki"]');
    await kantar.waitForSelector("[data-ts-belirsiz]");
    await kantar.click('[data-ts-eylem="yeniden-dene"]');
    await kantar.waitForSelector('[data-ki-kaydedilenler]:has-text("Parça Birinci")');
    await kantar.unroute("**/api/yaghane/kabul/*/parca", handler);
    check(ops.length === 2 && ops[0] === ops[1], "K3 parça yeniden denemede aynı op_id");
    check((await siraSayisi()) === once + 1, "K3 parça cevap kaybolunca DB'de TEK sıra kaydı");
  }

  // 2f) /parca 201 + /kapat 503: form temizlenir, kayıt listede, yalnız /kapat yeniden denenir -> tek sıra kaydı
  {
    const once = await siraSayisi();
    const parcaIstek = [];
    const kapatOps = [];
    let kapatFail = true;
    const pHandler = async (route) => {
      if (route.request().method() === "POST") {
        parcaIstek.push(route.request().url());
      }
      await route.continue();
    };
    const kHandler = async (route) => {
      if (route.request().method() === "POST") {
        const g = JSON.parse(route.request().postData() || "{}");
        kapatOps.push(g.op_id);
        if (kapatFail) {
          kapatFail = false;
          await route.fulfill({ status: 503, contentType: "application/json", body: "{}" });
          return;
        }
      }
      await route.continue();
    };
    await kantar.route("**/api/yaghane/kabul/*/parca", pHandler);
    await kantar.route("**/api/yaghane/kabul/*/kapat", kHandler);
    await kantar.fill("#ki-k3-ad", "Parça İkinci");
    await kantar.fill("#ki-k3-kg", "3000");
    await kantar.click('[data-ki-eylem="k3-bitir"]');
    await kantar.waitForSelector("[data-ts-belirsiz]");
    check((await kantar.inputValue("#ki-k3-ad")) === "", "/parca 201 + /kapat 503 sonrası form temizlendi");
    check((await kantar.textContent("[data-ki-kaydedilenler]")).includes("Parça İkinci"), "ikinci parça listede görünüyor");
    await kantar.click('[data-ts-eylem="yeniden-dene"]');
    await ekran("K5");
    await kantar.unroute("**/api/yaghane/kabul/*/parca", pHandler);
    await kantar.unroute("**/api/yaghane/kabul/*/kapat", kHandler);
    check(parcaIstek.length === 1, "/kapat yeniden denemede /parca bir daha çağrılmadı");
    check(kapatOps.length === 2 && kapatOps[0] === kapatOps[1], "/kapat aynı op_id ile yeniden denendi");
    check((await siraSayisi()) === once + 1, "/parca 201 + /kapat 503 sonucunda tek sıra kaydı");
    await anaDon();
  }

  // 2f-2) Kayıt yazıldı ama liste yavaş yenileniyor: ikinci dokunuş ikinci kayıt açmaz
  {
    const once = await kabulSayisi();
    let post = 0;
    const yavas = async (route) => {
      await new Promise((r) => setTimeout(r, 1500));
      await route.continue();
    };
    const say = (istek) => {
      if (istek.method() === "POST" && istek.url().endsWith("/api/yaghane/kabul")) {
        post++;
      }
    };
    await plakaGir("00 TEST 05", "dokme");
    await kantar.route("**/api/yaghane/gun*", yavas);
    kantar.on("request", say);
    await kantar.fill("#ki-k2-brut", "4300");
    const cevap = kantar.waitForResponse((r) => r.url().endsWith("/api/yaghane/kabul") && r.status() === 201);
    await kantar.click('[data-ki-eylem="k2-sonra"]');
    await cevap;
    await kantar.waitForTimeout(400);
    await kantar.evaluate(() => document.querySelector('[data-ki-eylem="k2-sonra"]')?.click());
    await ekran("K5");
    await kantar.waitForTimeout(2500);
    kantar.off("request", say);
    await kantar.unroute("**/api/yaghane/gun*", yavas);
    check(post === 1 && (await kabulSayisi()) === once + 1, "liste yenilenirken ikinci dokunuş ikinci kabul açmaz (istek " + post + ")");
    if (await kantar.locator('[data-ki-eylem="k5-ana"]').count()) {
      await anaDon();
    }
  }

  // 2f-3) /kapat reddedilince yazılan yeni mal sahibi kaybolmaz
  {
    const once = await siraSayisi();
    let reddet = true;
    const kHandler = async (route) => {
      if (reddet) {
        reddet = false;
        await route.fulfill({ status: 409, contentType: "application/json", body: JSON.stringify({ mesaj: "Test 409" }) });
        return;
      }
      await route.continue();
    };
    await plakaGir("00 TEST 06", "parcali");
    await kantar.fill("#ki-k2-brut", "5000");
    await kantar.click('[data-ki-eylem="k2-parcali-kaydet"]');
    await ekran("K3");
    await kantar.route("**/api/yaghane/kabul/*/kapat", kHandler);
    await kantar.fill("#ki-k3-ad", "Kapanış Bir");
    await kantar.fill("#ki-k3-kg", "4500");
    await kantar.click('[data-ki-eylem="k3-bitir"]');
    await kantar.waitForSelector('[data-ki-kaydedilenler]:has-text("Kapanış Bir")');
    await kantar.waitForFunction(() => document.querySelector("#ki-k3-ad")?.disabled === false);
    await kantar.fill("#ki-k3-ad", "Kapanış İki");
    await kantar.fill("#ki-k3-kg", "4000");
    await kantar.click('[data-ki-eylem="k3-bitir"]');
    await ekran("K5");
    await kantar.unroute("**/api/yaghane/kabul/*/kapat", kHandler);
    check((await siraSayisi()) === once + 2, "/kapat reddinden sonra yazılan mal sahibi kaydedilir");
    await anaDon();
  }

  // 2g) Ofis kabulPanel: cevap kaybolunca aynı op_id -> DB'de TEK kabul
  {
    await patron.goto(SITE + "/yaghane/ofis.html?gorunum=yeni&saha=0#kantar");
    await patron.waitForSelector('[data-secim="dokme"]');
    await patron.click('[data-secim="dokme"]');
    await patron.waitForSelector("#kkabul-plaka");
    const once = await kabulSayisi();
    const ops = [];
    let dusur = true;
    const handler = async (route) => {
      if (route.request().method() === "POST") {
        const g = JSON.parse(route.request().postData() || "{}");
        ops.push(g.op_id);
        if (dusur) {
          dusur = false;
          await route.fetch();
          await route.abort("failed");
          return;
        }
      }
      await route.continue();
    };
    await patron.route("**/api/yaghane/kabul", handler);
    await patron.fill("#kkabul-plaka", "00 OFIS 01");
    await patron.fill("#kkabul-brut", "3600");
    await patron.click('#kantar-giris-kart button[type="submit"]');
    await patron.waitForSelector("#kantar-giris-kart [data-ts-belirsiz]");
    await patron.click('#kantar-giris-kart [data-ts-eylem="yeniden-dene"]');
    await patron.waitForSelector("#kantar-giris-kart [data-ts-belirsiz]", { state: "detached" });
    await patron.unroute("**/api/yaghane/kabul", handler);
    check(ops.length === 2 && ops[0] === ops[1], "Ofis kabulPanel yeniden denemede aynı op_id");
    check((await kabulSayisi()) === once + 1, "Ofis kabulPanel cevap kaybolunca DB'de TEK kabul");
  }

  // ===================================================================== 3) K4 Dara: A <-> B testi + Viewportlar
  await kantar.reload();
  await ekran("K1");
  // K1'de 4 kart: 3 isim bekliyor + 1 dara bekliyor (isimli) ekleyelim
  await plakaGir("00 TEST 04", "dokme");
  await kantar.fill("#ki-k2-brut", "4100");
  await kantar.click('[data-ki-eylem="k2-simdi"]');
  await ekran("K3");
  await kantar.fill("#ki-k3-ad", "Dara Bekleyen Müşteri");
  await kantar.click('[data-ki-eylem="k3-dokme-kaydet"]');
  await ekran("K5");
  await anaDon();

  // K1 4 viewport yatay taşma yok + 393x873 4 kart görünür
  for (const [w, h] of [[360, 640], [360, 800], [393, 873], [412, 915]]) {
    await kantar.setViewportSize({ width: w, height: h });
    await kantar.waitForTimeout(150);
    const olcu = await kantar.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      iw: window.innerWidth,
      kartSayi: document.querySelectorAll(".ki-bekleyen-kart").length,
      sonKartAlt: document.querySelectorAll(".ki-bekleyen-kart")[3]?.getBoundingClientRect().bottom || 9999,
      iptalYuk: document.querySelector("[data-ki-arac-iptal]")?.getBoundingClientRect().height || 0,
      iptalBosluk:
        (document.querySelector("[data-ki-arac-iptal]")?.getBoundingClientRect().top || 0) -
        (document.querySelector("[data-ki-bekleyen-isim]")?.getBoundingClientRect().bottom || 0),
    }));
    check(olcu.sw <= olcu.iw + 1, "K1 yatay taşma yok " + w + "x" + h);
    check(olcu.iptalYuk >= 47.5 && olcu.iptalBosluk >= 15.5, "K1 iptal düğmesi ≥48 px ve ≥16 px ayrı " + w + "x" + h);
    if (w === 393 && h === 873) {
      check(olcu.kartSayi >= 4 && olcu.sonKartAlt <= h + 1, "393x873'te 4 araç kartı görünür (son alt=" + Math.round(olcu.sonKartAlt) + ")");
    }
  }

  // K2 20.000 kg üstü onay 360x640 ve diğer telefon ölçülerinde tam görünür, kayıt düğmelerinin yerini alır
  await kantar.setViewportSize({ width: 360, height: 640 });
  await plakaGir("00 TEST 09", "dokme");
  await kantar.fill("#ki-k2-brut", "34200");
  await kantar.click('[data-ki-eylem="k2-sonra"]');
  await kantar.waitForSelector("[data-ki-brut-onay]");
  for (const [w, h] of [[360, 640], [360, 800], [393, 873], [412, 915]]) {
    await kantar.setViewportSize({ width: w, height: h });
    await kantar.evaluate(() => window.scrollTo(0, 0));
    await kantar.waitForTimeout(120);
    const k2Olcu = await kantar.evaluate(() => {
      const evet = document.querySelector('[data-ki-eylem="brut-onay-evet"]').getBoundingClientRect();
      const hayir = document.querySelector('[data-ki-eylem="brut-onay-hayir"]').getBoundingClientRect();
      const alt = document.querySelector(".ki-alt-dugmeler");
      const altStil = alt ? getComputedStyle(alt).display : "none";
      return {
        sw: document.documentElement.scrollWidth,
        iw: window.innerWidth,
        evetAlt: evet.bottom,
        hayirAlt: hayir.bottom,
        evetYuk: evet.height,
        altStil,
      };
    });
    check(k2Olcu.sw <= k2Olcu.iw + 1, "K2 onay yatay taşma yok " + w + "x" + h);
    check(k2Olcu.evetAlt <= h + 1 && k2Olcu.hayirAlt <= h + 1, "K2 onay iki düğmesi tam görünür " + w + "x" + h);
    check(k2Olcu.altStil === "none", "K2 soru açıkken alt kayıt düğmelerinin yerini alır " + w + "x" + h);
  }
  // K2'den Vazgeç -> K1
  await kantar.click('[data-ki-eylem="vazgec"]');
  await kantar.click('[data-ki-eylem="vazgec-evet"]');
  await ekran("K1");

  // K4 Dara A <-> B ve 360x640 klavye açık + 800x1280 tablet uyumu
  await kantar.setViewportSize({ width: 360, height: 640 });
  await kantar.click('[data-ki-eylem="dara"]');
  await ekran("K4");
  await kantar.locator("[data-ki-dara-arac]").nth(0).click();
  check(await kantar.locator('[data-ki-eylem="k4-arac-degistir"]').isVisible(), "K4 araç seçilince Aracı değiştir görünür");
  check(!(await kantar.locator("[data-ki-dara-arac]").first().isVisible()), "K4 araç seçilince liste katlanır");
  const onayA = await kantar.textContent('[data-ki-eylem="k4-onayla"]');
  check(onayA.startsWith("Darayı onayla · "), "K4 onay düğmesinde araç adı yazar: " + onayA);

  await kantar.fill("#ki-k4-dara", "1234");
  for (const [w, h] of [[360, 640], [360, 800], [393, 873], [412, 915]]) {
    await kantar.setViewportSize({ width: w, height: h });
    await kantar.evaluate(() => window.scrollTo(0, 0));
    await kantar.waitForTimeout(120);
    const tus = await kantar.evaluate(() => ({
      alt: Math.max(...[...document.querySelectorAll(".ki-tus")].map((t) => t.getBoundingClientRect().bottom)),
      yuk: Math.min(...[...document.querySelectorAll(".ki-tus")].map((t) => t.getBoundingClientRect().height)),
      sabit: document.querySelector("[data-ki-k4-alt]").getBoundingClientRect().top,
      sw: document.documentElement.scrollWidth,
    }));
    check(tus.alt <= tus.sabit + 1 && tus.yuk >= 47.5 && tus.sw <= w + 1, "K4 bütün rakam tuşları görünür " + w + "x" + h + " " + JSON.stringify(tus));
    await kantar.screenshot({ path: (process.env.EKRAN_KLASOR || "/tmp") + "/yd44-k4-" + w + "x" + h + ".png" });
  }
  await kantar.setViewportSize({ width: 360, height: 640 });
  // Aynı araca tekrar bas -> korunur
  await kantar.click('[data-ki-eylem="k4-arac-degistir"]');
  await kantar.locator("[data-ki-dara-arac]").nth(0).click();
  check((await kantar.inputValue("#ki-k4-dara")) === "1234", "K4 aynı araçta dara korunur");
  // B'yi seç -> kutu boş, düğme kapalı
  await kantar.click('[data-ki-eylem="k4-arac-degistir"]');
  await kantar.locator("[data-ki-dara-arac]").nth(1).click();
  check((await kantar.inputValue("#ki-k4-dara")) === "", "K4 A->B geçişte dara kutusu boşalır");
  check(await kantar.locator('[data-ki-eylem="k4-onayla"]').isDisabled(), "K4 A->B geçişte onay düğmesi kapalı");
  // Ters yön: B'ye 1400 yaz, A'yı seç -> boş ve kapalı
  await kantar.fill("#ki-k4-dara", "1400");
  await kantar.click('[data-ki-eylem="k4-arac-degistir"]');
  await kantar.locator("[data-ki-dara-arac]").nth(0).click();
  check((await kantar.inputValue("#ki-k4-dara")) === "", "K4 ters yön (B->A) dara kutusu boşalır");
  check(await kantar.locator('[data-ki-eylem="k4-onayla"]').isDisabled(), "K4 ters yön (B->A) onay düğmesi kapalı");

  // 360x640 klavye açık (360x340): dara kutusu, brüt, net ve onay düğmesi birlikte görünür
  await kantar.fill("#ki-k4-dara", "1234");
  await kantar.setViewportSize({ width: 360, height: 340 });
  await kantar.evaluate(() => window.scrollTo(0, 0));
  await kantar.waitForTimeout(150);
  const klavyeOlcu = await kantar.evaluate(() => {
    const dara = document.querySelector("#ki-k4-dara").getBoundingClientRect();
    const alt = document.querySelector("[data-ki-k4-alt]").getBoundingClientRect();
    const brut = document.querySelector(".ki-uclu-deger.brut").getBoundingClientRect();
    const net = document.querySelector(".ki-uclu-deger.net").getBoundingClientRect();
    const onay = document.querySelector('[data-ki-eylem="k4-onayla"]').getBoundingClientRect();
    return {
      sw: document.documentElement.scrollWidth,
      iw: window.innerWidth,
      daraUst: dara.top,
      daraAlt: dara.bottom,
      altUst: alt.top,
      brutAlt: brut.bottom,
      netAlt: net.bottom,
      onayAlt: onay.bottom,
    };
  });
  check(klavyeOlcu.sw <= klavyeOlcu.iw + 1, "K4 360x340 yatay taşma yok");
  check(
    klavyeOlcu.daraUst >= 0 && klavyeOlcu.daraAlt <= klavyeOlcu.altUst + 1 && klavyeOlcu.brutAlt <= 341 && klavyeOlcu.netAlt <= 341 && klavyeOlcu.onayAlt <= 341,
    "K4 360x640 klavye açıkken dara, brüt, net ve onay birlikte görünür: " + JSON.stringify(klavyeOlcu)
  );

  // 800x1280 tablet uyumu: liste katlanmaz, Aracı değiştir görünmez
  await kantar.setViewportSize({ width: 800, height: 1280 });
  await kantar.waitForTimeout(150);
  const tabletOlcu = await kantar.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    iw: window.innerWidth,
    listeGorunur: getComputedStyle(document.querySelector("[data-ki-k4-liste-sar]")).display !== "none",
    degistirGorunur: getComputedStyle(document.querySelector("[data-ki-k4-secili-bar]")).display !== "none",
  }));
  check(tabletOlcu.sw <= tabletOlcu.iw + 1, "K4 800x1280 yatay taşma yok");
  check(tabletOlcu.listeGorunur === true && tabletOlcu.degistirGorunur === false, "K4 800x1280 tablet düzeni eskisiyle aynı");

  // ===================================================================== 4) Ofis Yeni müşteri ekranına Box (İş 6)
  await patron.setViewportSize({ width: 1366, height: 768 });
  await patron.goto(SITE + "/yaghane/ofis.html?gorunum=yeni&saha=0#sira");
  await patron.waitForSelector("#yeni-ac");
  await patron.waitForTimeout(600);
  await sihirbazKaldir();
  await patron.keyboard.press("F2");
  await patron.waitForSelector("#yeni-form:not(.gizli)");
  await patron.waitForSelector("#y-kap-box");

  // 1366x768 ve 393x873 dört seçenekle yatay taşmaz
  for (const [w, h] of [[1366, 768], [393, 873]]) {
    await patron.setViewportSize({ width: w, height: h });
    await patron.waitForTimeout(150);
    const tasma = await patron.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      iw: window.innerWidth,
      kapSayi: document.querySelectorAll('#yeni-form .kap-sec label:not(.gizli)').length,
    }));
    check(tasma.kapSayi === 4, "Yeni müşteri 4 kap seçeneği görünür (" + w + "x" + h + ")");
    check(tasma.sw <= tasma.iw + 1, "Yeni müşteri 4 seçenekle taşmaz (" + w + "x" + h + ")");
  }
  await patron.setViewportSize({ width: 1366, height: 768 });

  // Box seç, seçim yapmadan kaydet -> kayıt olmaz
  await patron.check("#y-kap-box", { force: true });
  check((await patron.textContent("#y-kasa-etiket")) === "Box sayısı", "Box seçilince etiket Box sayısı olur");
  check(!(await patron.locator("#y-box-brut").isChecked()) && !(await patron.locator("#y-box-net").isChecked()), "Box seçeneklerinden hiçbiri hazır seçili gelmez");
  await patron.fill("#y-ad", "Box Seçimsiz");
  await patron.fill("#y-kasa", "2");
  await patron.fill("#y-kg", "600");
  const siraOnceSecimsiz = await siraSayisi();
  await patron.click('#yeni-form button[type="submit"]');
  await patron.waitForSelector("#y-hata:not(.gizli)");
  check((await patron.textContent("#y-hata")).includes("Kilo kutularla mı, net mi? Seç."), "seçim yapılmazsa doğru uyarı çıkar");
  check((await siraSayisi()) === siraOnceSecimsiz, "seçim yapılmazsa kayıt olmaz");

  // Dara tartılandan büyükse hata
  await patron.check("#y-box-brut", { force: true });
  await patron.fill("#y-kg", "50");
  await patron.click('#yeni-form button[type="submit"]');
  check((await patron.textContent("#y-hata")).includes("küçük olmalı"), "dara tartılandan büyükse hata");
  check((await siraSayisi()) === siraOnceSecimsiz, "dara tartılandan büyükse kayıt olmaz");

  // 600 kg, 2 box, dara 32, Kutularla tartıldı -> 536 kg kaydolur, önizleme ve teslim ücreti 536'dan
  await patron.fill("#y-ad", "Box Kutulu Müşteri");
  await patron.fill("#y-kasa", "2");
  await patron.fill("#y-kg", "600");
  await patron.waitForTimeout(150);
  check((await patron.textContent("#y-box-bilgi")).includes("2 box × 32 kg dara düşüldü · Net 536 kg"), "kayıttan önce box dara/net bilgisi görünür");
  check((await patron.textContent("#v6-yeni-net")).includes("536 kg"), "v6 önizleme net 536 kg gösterir");
  check((await patron.textContent("#kayit-bilgi")).includes("2.680"), "v6 önizleme tahmini ücreti 536 × 5 = 2.680 TL gösterir");

  await patron.click('#yeni-form button[type="submit"]');
  await patron.waitForSelector("#qr-panel:not(.gizli)");
  const kutuluKod = ((await patron.textContent("#qr-kod")).match(/Kod (\d+)/) || [])[1];
  await patron.click("#qr-kapat");
  const kutuluSatir = await db.prepare("SELECT id, COALESCE(kap_turu, kap) AS kap, kasa, kg, brut_kg, dara_kg FROM sira WHERE kod = ?").bind(kutuluKod).first();
  check(
    kutuluSatir && kutuluSatir.kap === "box" && kutuluSatir.kasa === 2 && Number(kutuluSatir.kg) === 536 && kutuluSatir.brut_kg === null && kutuluSatir.dara_kg === null,
    "600 kg, 2 box, dara 32 -> 536 kg kaydoldu (brut_kg/dara_kg yok): " + JSON.stringify(kutuluSatir)
  );

  // "Araçla tartılacak" işareti kaldırılınca gizli kalan brüt box kaydını engellemez
  if (await patron.locator("#yk-aracli").count()) {
    await patron.check("#yk-aracli", { force: true });
    await patron.fill("#yk-brut", "3000");
    // Net özeti yazılınca form kayar; force tıklaması yerleşimi beklemediği için birkaç ms içinde ıskalayabiliyordu.
    await patron.waitForTimeout(400);
    await patron.uncheck("#yk-aracli", { force: true });
  }
  await patron.screenshot({ path: (process.env.EKRAN_KLASOR || "/tmp") + "/yd44-yeni.png" });
  // Kutusuz net kilo -> 600 kg
  await patron.check("#y-kap-box", { force: true });
  await patron.fill("#y-ad", "Box Net Müşteri");
  await patron.fill("#y-kasa", "2");
  await patron.fill("#y-kg", "600");
  await patron.check("#y-box-net", { force: true });
  await patron.click('#yeni-form button[type="submit"]');
  await patron.waitForSelector("#qr-panel:not(.gizli)");
  const netKod = ((await patron.textContent("#qr-kod")).match(/Kod (\d+)/) || [])[1];
  await patron.click("#qr-kapat");
  const netSatir = await db.prepare("SELECT COALESCE(kap_turu, kap) AS kap, kasa, kg FROM sira WHERE kod = ?").bind(netKod).first();
  check(netSatir && netSatir.kap === "box" && Number(netSatir.kg) === 600, "Net seçilirse 600 kg kaydolur");

  // Box'tan Kasa'ya geçince box alanları temizlenir
  await patron.check("#y-kap-box", { force: true });
  await patron.check("#y-box-brut", { force: true });
  await patron.waitForTimeout(300);
  await patron.check('input[name="y-kap"][value="kasa"]', { force: true });
  check(await patron.locator("#y-box-kutu").evaluate((x) => x.classList.contains("gizli")), "Box'tan Kasa'ya geçince #y-box-kutu gizlenir");
  check(!(await patron.locator("#y-box-brut").isChecked()), "Box'tan Kasa'ya geçince box seçimi temizlenir");

  // Box darası ayarda boş -> 600 kg ve uyarı
  await patCtx.request.put(SITE + "/api/yaghane/ayar", {
    data: { box_dara_kg: null },
    headers: { Origin: SITE },
  });
  await patron.reload();
  await patron.waitForSelector("#yeni-ac");
  await sihirbazKaldir();
  await patron.keyboard.press("F2");
  await patron.waitForSelector("#y-kap-box");
  await patron.check("#y-kap-box", { force: true });
  await patron.fill("#y-ad", "Box Boş Dara");
  await patron.fill("#y-kasa", "2");
  await patron.fill("#y-kg", "600");
  await patron.check("#y-box-brut", { force: true });
  await patron.waitForTimeout(150);
  check((await patron.textContent("#y-box-bilgi")).includes("Box darası ayarlarda girilmemiş; dara düşülmedi."), "dara boş uyarısı görünür");
  await patron.click('#yeni-form button[type="submit"]');
  await patron.waitForSelector("#qr-panel:not(.gizli)");
  const bosKod = ((await patron.textContent("#qr-kod")).match(/Kod (\d+)/) || [])[1];
  await patron.click("#qr-kapat");
  const bosSatir = await db.prepare("SELECT kg FROM sira WHERE kod = ?").bind(bosKod).first();
  check(bosSatir && Number(bosSatir.kg) === 600, "dara boşsa 600 kg kaydolur");

  // Dara 32'ye döndür -> Çevrimdışı box kaydı internet gelince 536 kg olur (iki kez düşülmez)
  await patCtx.request.put(SITE + "/api/yaghane/ayar", {
    data: { box_dara_kg: 32 },
    headers: { Origin: SITE },
  });
  await patron.reload();
  await patron.waitForSelector("#yeni-ac");
  await sihirbazKaldir();
  await patron.keyboard.press("F2");
  await patron.waitForSelector("#y-kap-box");

  const offlineOnce = await siraSayisi();
  let agKapali = true;
  const agHandler = async (route) => {
    if (agKapali && route.request().method() === "POST") {
      await route.abort("failed");
      return;
    }
    await route.continue();
  };
  await patron.route("**/api/yaghane/sira", agHandler);
  await patron.check("#y-kap-box", { force: true });
  await patron.fill("#y-ad", "Box Çevrimdışı");
  await patron.fill("#y-kasa", "2");
  await patron.fill("#y-kg", "600");
  await patron.check("#y-box-brut", { force: true });
  await patron.click('#yeni-form button[type="submit"]');
  await patron.waitForSelector('#y-sonuc:not(.gizli):has-text("Çevrimdışı kaydedildi")');
  check((await siraSayisi()) === offlineOnce, "çevrimdışı box kaydı kuyrukta bekliyor");

  agKapali = false;
  await patron.unroute("**/api/yaghane/sira", agHandler);
  await patron.evaluate(() => window.dispatchEvent(new Event("online")));
  await patron.waitForFunction(
    () => {
      const k = window.localStorage.getItem("zs_ofis_kuyruk");
      return !k || k === "[]";
    },
    { timeout: 15000 }
  );
  const sonSatir = await db.prepare("SELECT COALESCE(kap_turu, kap) AS kap, kasa, kg FROM sira ORDER BY id DESC LIMIT 1").first();
  check(sonSatir && sonSatir.kap === "box" && sonSatir.kasa === 2 && Number(sonSatir.kg) === 536, "çevrimdışı box kaydı internet gelince 536 kg olur: " + JSON.stringify(sonSatir));

  // Teslim ücreti 536 kg'dan hesaplanır (kutuluSatir: Başlat [gerekirse sıra atlama onayı] -> Bitti -> Yağ yaz -> Teslim ekranı)
  await patron.click("#yeni-vazgec");
  const satirTr = patron.locator("#tablo tr", { hasText: kutuluKod });
  await satirTr.locator('button:has-text("Başlat")').click();
  await patron.waitForTimeout(300);
  const atlaOnay = patron.locator('button:has-text("Yine de başlat")');
  if (await atlaOnay.isVisible().catch(() => false)) {
    await atlaOnay.click();
  }
  await satirTr.locator('button:has-text("Sıkımı bitir")').waitFor();
  await patron.waitForTimeout(1600);
  await satirTr.locator('button:has-text("Sıkımı bitir")').click();
  await patron.click('#panel-nav a[href="#teslim"]');
  const teslimTr = patron.locator("#biten-tablo tr", { hasText: kutuluKod });
  await teslimTr.locator('button:has-text("Yağ yaz")').click();
  await teslimTr.locator("input").first().fill("100");
  await teslimTr.locator('button[type="submit"]').click();
  await teslimTr.locator('button:has-text("Teslim et")').click();
  await patron.waitForSelector("#teslim-et-yazdir");
  const teslimMetin = await patron.textContent("#teslim-panel, .panel-teslim, main");
  check(teslimMetin.includes("2.680"), "teslim ücreti 536 kg'dan (2.680 TL) hesaplanır");

  check(jsHatalar.length === 0, "tarayıcıda JS hatası yok: " + jsHatalar.join(" | "));
  await kantarCtx.close();
  await patCtx.close();
} finally {
  await tarayici.close();
  sunucu.close();
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD44 kantar ve ofis Box (e2e)");
if (bad) {
  process.exitCode = 1;
}
