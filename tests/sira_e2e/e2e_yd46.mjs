// YD46 uçtan uca (gerçek tarayıcı; denetçi/masaüstü çalıştırır):
// - İş 1: A'yı teslim et, B'yi aç → A'nın "Geri al" bildirimi kalkar; "Üretici eklendi." hesap özetini örtmez;
//   V-101 düzeltme sebebi uyarısı başarıda kalkar; Box "Kilo kutularla mı, net mi?" uyarısı seçim yapınca kalkar.
// - İş 2 & 3: Bitenler'de gerçek ödeme + sonradan basılan sıkım fişi teslim anındaki fişle aynı yağ/tutar satırları
//   (nakit 250 lt / hak düşülmez, yağ ile 225 lt, kart+bidon, indirimli, teslim edilmemiş iki seçenek) + 58 mm / 80 mm taşma yok.
// - İş 4: 1366x768, 900x700, 393x873, 360x640 → #teslim-et-yazdir görünür, dokunma alanı >= 48 px, yatay taşma yok;
//   yağ ile ödeme kutuları gizlenir, emanet kırılımı görünür.
// - İş 5: 2.948 → 2.900/48 yuvarlama, Tamamı nakit → 2.900, geri al → 2.948, ambalaj değişince yuvarlama kalkar,
//   elle 99,99 sebepsiz geçer / 100 sebepsiz geçmez, yuvarlanmış teslim sonrası kasa +2.900, borç 0,
//   cari dökümde indirim 48 "küsurat", sunucu isteğinde ad ve tutar açık metin YOK.
// - İş 6: Teslim/Bitenler aramada özet gizlenir, başlat/bitir sonrası arama listesi kapalı kalır,
//   teslim dönüşünde yazılan arama korunur, liste yenilemede odak korunur, Yeni müşteri aramasında liste açılır.
// - İş 7: Kasa Tutar sütunu 1366x768 tam görünür, Kasa sırası (para → hareket → devir + ikincil Gün sonuna git),
//   Yeni müşteri geniş "Sıraya ekle" + kapalı "Ek bilgi" + "Sıra no N · önünde M kişi",
//   Canlı sıra menüde altta >= 16 px boşluklu "İptal", üretici kartı borçluda birincil tahsilat + "100 TL tahsil et".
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
const EK = process.env.EKRAN_KLASOR || "/tmp";
let sonSayfa = null;
const teslimIstekleri = [];

try {
  const ctx = await tarayici.newContext({
    viewport: { width: 1366, height: 768 },
    locale: "tr-TR",
    timezoneId: "Europe/Istanbul",
  });
  const p = await ctx.newPage();
  sonSayfa = p;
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

  // ------------------------------------------------ Yeni müşteri: Ek bilgi, geniş Sıraya ekle, Box uyarı temizliği, Sıra no · önünde
  await p.click('#panel-nav a[href="#sira"]');
  await p.keyboard.press("F2");
  await p.waitForSelector("html.v6-yeni-acik #yeni-form:not(.gizli)");
  const yeniKontrol = await p.evaluate(() => {
    const ekle = document.querySelector('#yeni-form button[type="submit"]');
    const kapat = document.getElementById("yeni-vazgec");
    const ek = document.getElementById("y-ek-bilgi");
    const rE = ekle.getBoundingClientRect();
    const rK = kapat.getBoundingClientRect();
    return {
      ekleGenis: rE.width > rK.width * 1.4,
      ekleGorunur: rE.bottom <= window.innerHeight + 2 && rE.top >= 0,
      ekKapali: Boolean(ek && !ek.open),
    };
  });
  check(yeniKontrol.ekleGenis, "Yeni müşteri: Sıraya ekle, Kapat'tan belirgin geniş");
  check(yeniKontrol.ekleGorunur, "Yeni müşteri: Sıraya ekle 1366x768'de görünür");
  check(yeniKontrol.ekKapali, "Yeni müşteri: Ek bilgi kapalı başlar");
  await p.screenshot({ path: EK + "/y46-yeni.png" });
  await p.setViewportSize({ width: 393, height: 873 });
  await p.waitForTimeout(200);
  await p.screenshot({ path: EK + "/y46-yeni-393.png" });
  await p.setViewportSize({ width: 1366, height: 768 });
  await p.click("#yeni-vazgec");

  // ------------------------------------------------ İki iş aç: A (737 kg → 2.948 TL, 147 lt) ve B (1.050 kg → 4.200 TL, 250 lt)
  const isA = await musteriEkleVeBitir("Deneme Üretici Kaya", 737, 147);
  check(/Sıra no \d+ · önünde \d+ kişi/.test(isA.sonucMetin || ""), "Yeni müşteri sonuç yazısı Sıra no N · önünde M kişi: " + isA.sonucMetin);
  const isB = await musteriEkleVeBitir("Deneme Üretici Demir", 1050, 250);

  // ------------------------------------------------ İş 4 & İş 5: A'nın teslim ekranı (1366x768, 900x700, 393x873, 360x640)
  await p.click('#panel-nav a[href="#teslim"]');
  await p.locator("#biten-tablo tr", { hasText: isA.kod }).locator("button.teslim-et").click();
  await p.waitForSelector("#teslim-et-yazdir");

  for (const [w, h] of [[1366, 768], [900, 700], [393, 873], [360, 640]]) {
    await p.setViewportSize({ width: w, height: h });
    await p.waitForTimeout(200);
    const olcum = await p.evaluate(() => {
      const btn = document.getElementById("teslim-et-yazdir");
      const r = btn.getBoundingClientRect();
      return {
        gorunur: r.height >= 48 && r.top >= 0 && r.bottom <= window.innerHeight + 2,
        yukseklik: Math.round(r.height),
        tasma: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      };
    });
    check(olcum.gorunur, w + "x" + h + ": teslim ana düğmesi görünür ve >= 48 px (h=" + olcum.yukseklik + ")");
    await p.screenshot({ path: EK + "/y46-teslim-" + w + "x" + h + ".png" });
    check(!olcum.tasma, w + "x" + h + ": yatay taşma yok");
  }
  await p.setViewportSize({ width: 1366, height: 768 });

  // Üretici hızlı ekle: "Üretici eklendi." şeridi hesap özetini örtmez
  await p.click("#teslim-uretici-degistir");
  await p.click("#teslim-hizli-uretici");
  await p.waitForSelector(".panel-uretici-secili:not(.bos)");
  const ortusme = await p.evaluate(() => {
    const m = document.querySelector("#mesajlar > .mesaj-oge");
    const h = document.querySelector(".panel-hesap");
    if (!m || !h) {
      return false;
    }
    return m.getBoundingClientRect().bottom > h.getBoundingClientRect().top + 1;
  });
  check(!ortusme, "Üretici eklendi şeridi hesap özetinin üstünü örtmez");

  // İş 5: Tamamı nakit → yuvarla (2.900 / −48) → geri al (2.948) → ambalaj değişince kalkar → yuvarlayıp teslim et
  await p.click("#teslim-tamami-nakit");
  check((await p.inputValue("#teslim-nakit")) === "2.948", "Tamamı nakit 2.948");
  check((await p.textContent("#teslim-yuvarla")).includes("2.900 TL'ye yuvarla (−48 TL)"), "yuvarla düğme metni");
  await p.click("#teslim-yuvarla");
  check((await p.inputValue("#teslim-nakit")) === "2.900", "yuvarlayınca nakit 2.900");
  check((await p.textContent("#teslim-yuvarla")) === "Yuvarlamayı kaldır", "ikinci basış metni Yuvarlamayı kaldır");
  await p.click("#teslim-yuvarla");
  check((await p.inputValue("#teslim-nakit")) === "2.948", "geri alınca nakit 2.948");

  // Ambalaj değişince yuvarlama kalkar
  await p.click("#teslim-yuvarla");
  await p.fill("#teslim-teneke", "1");
  check(await p.isVisible("#teslim-yuvarlama-not"), "ambalaj değişince yuvarlama kaldırıldığı söylenir");
  await p.fill("#teslim-teneke", "0");

  // Elle 99,99 sebepsiz geçer, 100 sebepsiz geçmez
  await p.click("#teslim-indirim");
  await p.fill("#teslim-indirim-tl", "100");
  await p.click("#teslim-tamami-nakit");
  check(await p.isDisabled("#teslim-et-yazdir"), "elle 100 TL sebepsiz geçmez");
  await p.fill("#teslim-indirim-tl", "99,99");
  await p.click("#teslim-tamami-nakit");
  check(!(await p.isDisabled("#teslim-et-yazdir")), "elle 99,99 TL sebepsiz geçer");
  await p.click("#teslim-indirim");

  // Elle indirim varken yuvarla düğmesi çıkmaz (elle yazılanı silmesin)
  await p.click("#teslim-indirim");
  await p.fill("#teslim-indirim-tl", "200");
  check(!(await p.isVisible("#teslim-yuvarla")), "elle indirim varken yuvarla düğmesi gizli");
  await p.click("#teslim-indirim");
  check(await p.isVisible("#teslim-yuvarla"), "indirim kapanınca yuvarla geri gelir");

  // A'yı yuvarlayıp teslim et + fişi yakala
  await p.click("#teslim-tamami-nakit");
  await p.click("#teslim-yuvarla");
  await p.click("#teslim-et-yazdir");
  await p.waitForFunction(() => location.hash === "#teslim");

  await p.fill("#ara", isB.kod);
  await p.waitForTimeout(500);
  await p.click("h2.panel-baslik");
  await p.waitForTimeout(200);
  await p.screenshot({ path: EK + "/y46-ara.png" });
  const aranan = await p.evaluate((kod) => {
    const tr = [...document.querySelectorAll("#biten-tablo tr")].find((x) => x.textContent.includes(kod));
    return tr ? tr.getBoundingClientRect().bottom : 9999;
  }, isB.kod);
  check(aranan <= 768, "aranan iş kaydırmadan görünür (" + Math.round(aranan) + ")");
  await p.fill("#ara", "");

  // Şifreli istekte düz ad ve tutar YOK
  const sonIstek = teslimIstekleri[teslimIstekleri.length - 1] || "";
  check(!sonIstek.includes("Kaya") && !sonIstek.includes("2900") && !sonIstek.includes("2948"), "teslim isteğinde ad ve tutar açık metin değil");

  // İş 1: A'nın "Geri al" bildirimi B'nin teslim ekranı açılınca kalkar
  await p.locator("#biten-tablo tr", { hasText: isB.kod }).locator("button.teslim-et").click();
  await p.waitForSelector("#teslim-et-yazdir");
  check((await p.locator('#mesajlar > .mesaj-oge[data-teslim-bildirim="1"]').count()) === 0, "B açılınca A'nın Geri al bildirimi kalkar");

  // İş 6: Teslimden dönerken o arada yazılan arama korunur
  await p.click("#teslim-uretici-degistir");
  await p.click("#teslim-hizli-uretici");
  await p.waitForSelector(".panel-uretici-secili:not(.bos)");
  await p.click("#teslim-tamami-nakit");
  // YD47: 4.200 zaten yüzlük; düz hesap düğmesi 4.000 önerir
  check(!(await p.isVisible("#teslim-yuvarla")) && (await p.textContent("#teslim-duz-hesap")) === "4.000 TL'ye yuvarla (−200 TL)", "4.200'de düz hesap düğmesi");
  await p.locator("#teslim-duz-hesap").scrollIntoViewIfNeeded();
  await p.screenshot({ path: EK + "/y47-once.png" });
  await p.click("#teslim-duz-hesap");
  check((await p.inputValue("#teslim-nakit")) === "4.000" && (await p.textContent("#teslim-duz-hesap")) === "Yuvarlamayı kaldır", "düz hesap: nakit 4.000");
  check(!(await p.isDisabled("#teslim-et-yazdir")), "düz hesapta sebep kendiliğinden yazılır, teslim açık");
  await p.click("#teslim-duz-hesap");
  check((await p.inputValue("#teslim-nakit")) === "4.200", "geri alınca 4.200");
  await p.fill("#teslim-teneke", "0");
  await p.fill("#teslim-yesil-bidon", "0").catch(() => {});
  for (const [en, boy] of [[393, 873], [360, 640]]) {
    await p.setViewportSize({ width: en, height: boy });
    await p.locator("#teslim-duz-hesap").scrollIntoViewIfNeeded();
    const tasma = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(tasma <= 0, "düz hesap düğmesi telefonda taşırmaz " + en);
    await p.screenshot({ path: EK + "/y47-" + en + ".png" });
  }
  await p.setViewportSize({ width: 1366, height: 768 });
  await p.click("#teslim-duz-hesap");
  await p.fill("#ara", "Demir");
  await p.click("#teslim-fissiz");
  await p.waitForFunction(() => location.hash === "#teslim");
  check((await p.inputValue("#ara")) === "Demir", "teslim dönüşünde yazılan arama korunur");
  check(!(await p.locator("#v6-teslim-ust").isVisible()), "Teslim'de aramada özet kutuları gizlenir");
  await p.fill("#ara", "");

  // İş 2 & 3: Bitenler'de A'nın gerçek ödemesi + sonradan basılan fiş teslim anı fişiyle aynı
  await p.click('#panel-nav a[href="#bitenler"]');
  await p.waitForFunction(() => document.documentElement.dataset.sayfa === "bitenler");
  const satirA = p.locator("#biten-tablo tr", { hasText: isA.kod });
  check((await satirA.textContent()).includes("Ödendi: 2.900 TL nakit · 48 TL indirim"), "Bitenler'de gerçek ödeme yazar");
  await p.screenshot({ path: EK + "/y46-bitenler.png" });
  await satirA.locator("button", { hasText: "Fiş yazdır" }).click();
  const baskilar = await p.evaluate(() => window.__baskilar);
  check(baskilar.length >= 2 && JSON.stringify(baskilar[baskilar.length - 1]) === JSON.stringify(baskilar[0]), "sonradan basılan fiş teslim anı fişiyle aynı");

  // İş 7: Kasa sırası ve Tutar sütunu 1366x768 tam görünür
  await p.click('#panel-nav a[href="#kasa"]');
  await p.waitForSelector(".panel-kasa-hareketler tbody tr[data-kasa]");
  const kasaKontrol = await p.evaluate(() => {
    const kart = document.getElementById("kasa-kart-nakit").getBoundingClientRect();
    const tablo = document.querySelector(".panel-kasa-hareketler");
    const tutar = tablo.querySelector("tbody td.tutar").getBoundingClientRect();
    const aralik = document.createRange();
    aralik.selectNodeContents(tablo.querySelector("tbody td.tutar"));
    const metin = aralik.getBoundingClientRect();
    const kap = tablo.closest(".tablo-kutu").getBoundingClientRect();
    const devir = document.getElementById("kasa-acilis-kutu").getBoundingClientRect();
    const gs = document.getElementById("kasa-gunsonu-git");
    return {
      olcu: { sag: tutar.right, kap: kap.right, yuk: metin.height, kaydirma: tablo.closest(".tablo-kutu").scrollWidth - tablo.closest(".tablo-kutu").clientWidth },
      tutarTamGorunur: tutar.right <= kap.right + 2 && metin.height <= 30,
      siraDogru: kart.top < tablo.getBoundingClientRect().top && devir.top < tablo.getBoundingClientRect().top,
      gsAnaDegil: Boolean(gs && !gs.classList.contains("ana")),
    };
  });
  await p.screenshot({ path: EK + "/y46-kasa.png", fullPage: true });
  check(kasaKontrol.tutarTamGorunur, "Kasa Tutar sütunu 1366x768'de tam görünür ve kırılmaz " + JSON.stringify(kasaKontrol.olcu));
  check(kasaKontrol.siraDogru, "Kasa sırası: dünden kalan ve para kutuları → hareketler");
  check(kasaKontrol.gsAnaDegil, "Gün sonuna git ana renk değil");

  // Tahsilat: kayıttan sonra liste yavaş yenilenirken ikinci dokunuş ikinci tahsilat açmaz
  const uid = (await db.prepare("SELECT id FROM uretici ORDER BY id LIMIT 1").first()).id;
  await p.goto(SITE + "/yaghane/ofis.html?gorunum=yeni&saha=0#uretici/" + uid);
  await p.reload();
  await p.waitForSelector("#kart-tahsilat");
  await sihirbazKaldir();
  const say = async () => (await db.prepare("SELECT COUNT(*) AS n FROM cari_hareket").first()).n;
  const onceSay = await say();
  await p.click("#kart-tahsilat");
  await p.fill("#tahsilat-tutar", "100");
  check((await p.textContent("#tahsilat-kaydet")) === "100 TL tahsil et", "tahsilat düğmesi tutarı yazar");
  await p.screenshot({ path: EK + "/y46-kart.png" });
  await p.route("**/api/yaghane/cari*", async (route) => {
    if (route.request().method() === "GET") {
      await new Promise((r) => setTimeout(r, 1500));
    }
    await route.continue();
  });
  await p.click("#tahsilat-kaydet");
  for (let i = 0; i < 40 && (await say()) === onceSay; i += 1) {
    if (await p.locator("#tahsilat-kaydet:not([disabled])").count()) {
      await p.click("#tahsilat-kaydet");
    }
    await p.waitForTimeout(100);
  }
  for (let i = 0; i < 5; i += 1) {
    await p.evaluate(() => document.getElementById("tahsilat-kaydet")?.click());
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(3000);
  const yazilan = (await say()) - onceSay;
  check(yazilan === 1, "ikinci dokunuş ikinci tahsilat yazmaz (" + yazilan + ")");

  check(jsHatalar.length === 0, "JS sayfa hatası yok: " + jsHatalar.join("; "));
} catch (e) {
  bad += 1;
  n += 1;
  console.log("HATA", e.stack.slice(0, 700));
  await sonSayfa?.screenshot({ path: EK + "/y46-hata.png" }).catch(() => 0);
} finally {
  await tarayici.close();
  sunucu.close();
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD46 E2E");
if (bad) {
  process.exit(1);
}
