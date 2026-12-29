// YD11 uçtan uca (gerçek tarayıcı, Playwright). YAZILDI, BU OTURUMDA ÇALIŞTIRILMADI: denetçi çalıştırır.
//   node --no-warnings tests/sira_e2e/e2e_yd11.mjs   (Playwright ya da Chrome yoksa SKIP, çıkış 0)
// Senaryo:
//   1) Patron sekmesi ile yeni cihaz bağlamı (ayrı tarayıcı bağlamı): fabrika anahtarı üretilir, şifreli
//      müşteri eklenir, Ayarlar → Cihazlar'dan "Dolum tableti 1" (dolum) daveti açılır (#d=<belirteç>.<gizli>).
//   2) Yeni cihaz bağlamı davet bağlantısını açar; iki sekmede 4 haneli eşleşme kodu (SAS) birebir aynı çıkar;
//      patron "Onayla" der; yeni cihaz kurulumu tamamlayıp havuzcu/dolum ekranına açılır.
//   3) Yeni dolum cihazı fabrika anahtarını uçtan uca alır, yerel depoda saklar ve müşteri adını çözer;
//      ekranda giriş, çıkış ve istasyon seçici görünmez.
//   4) İkinci yeni cihaz bağlamı "Havuz tableti 1" (havuz) olarak eşleşir: anahtarı alır ve okutulan adı çözer.
//   5) Patron Cihazlar listesinden dolum cihazını iptal eder: cihaz sonraki istekte 401 CIHAZ_IPTAL alır,
//      yerel anahtarı (zs_anahtar_*) siler ve /kur/?iptal=1 hoş geldin ekranına döner.
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { baslat } from "./sunucu.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const { adAnahtari, adSifrele, parolaOku } = await import(join(root, "web/sira/yaghane/js/anahtar.js"));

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

const { sunucu } = await baslat(0, {
  gocler: ["goc-sms.sql", "goc-istasyon.sql", "goc-yetki.sql", "goc-stok.sql", "goc-destek.sql", "goc-cihaz.sql"],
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

async function davetVeEsle(patron, cihazCtx, ad, rol) {
  await patron.fill("#cihaz-ad", ad);
  await patron.selectOption("#cihaz-rol", rol);
  await patron.click("#cihaz-ekle-dugme");
  await patron.waitForSelector("#cihaz-davet-link");
  const baglanti = await patron.inputValue("#cihaz-davet-link");
  check(baglanti.includes("/kur/#d=") && baglanti.split("#d=")[1].includes("."), "S1 davet linki belirteç.gizli içerir: " + rol);

  const cihaz = await cihazCtx.newPage();
  izle(cihaz, rol);
  await cihaz.goto(baglanti);
  await cihaz.waitForSelector("#kur-kod-kutu:not(.gizli)");
  const cihazKod = (await cihaz.textContent("#kur-kod-kutu")).trim();
  check(/^[0-9]{2} · [0-9]{2}$/.test(cihazKod), "cihaz 4 haneli eşleşme kodunu gösterdi: " + rol);

  // Patron sekmesi yoklamasında onay şeridi çıkar (en çok 20 sn)
  await patron.waitForSelector("#cihaz-onay-serit .cihaz-onay-kod", { timeout: 20000 });
  const patronKod = (await patron.textContent("#cihaz-onay-serit .cihaz-onay-kod")).trim();
  check(patronKod === cihazKod, "eşleşme kodu patron ve cihazda birebir aynı: " + rol);

  await patron.click("#cihaz-onay-serit [data-davet-onayla]");
  await cihaz.waitForSelector("#kur-son-dugmeler:not(.gizli)", { timeout: 15000 });
  await cihaz.click("#kur-ac-link");
  await cihaz.waitForURL("**/yaghane/havuzcu.html");
  await cihaz.waitForSelector("#istasyon:not(.gizli)", { timeout: 10000 });
  return cihaz;
}

try {
  // ------------------------------------------------ 1) Patron kurulumu + anahtar + şifreli müşteri
  const patCtx = await tarayici.newContext({ viewport: { width: 1366, height: 900 }, locale: "tr-TR", timezoneId: "Europe/Istanbul" });
  const patron = await patCtx.newPage();
  izle(patron, "patron");
  await girisYap(patron, "ofis1", "ofis-sifresi-1", "ofis.html");
  await patron.waitForSelector("#yeni-ac");
  const pr = await patCtx.request.post(SITE + "/api/yaghane/kullanicilar", {
    data: { kullanici_adi: "patron1", sifre: "patron-sifresi-1", rol: "patron" },
    headers: { Origin: SITE },
  });
  check(pr.status() === 201, "patron1 açıldı");

  // Fabrika anahtarı oluştur (#anahtar sayfasında #anahtar-icerik)
  await patron.goto(SITE + "/yaghane/ofis.html?saha=0#anahtar");
  await patron.waitForSelector("#anahtar-icerik button");
  await patron.click("#anahtar-icerik button");
  await patron.waitForFunction(() => Boolean(window.localStorage.getItem("zs_anahtar_ornekyaghane")));
  const parola = await patron.evaluate(() => window.localStorage.getItem("zs_anahtar_ornekyaghane"));
  check(Boolean(parola), "fabrika anahtarı patron tarayıcısında üretildi");

  // Şifreli müşteri ekle ve başlat (dolum okutabilsin diye)
  const sir = parolaOku(parola);
  const adKey = await adAnahtari(sir, "ornekyaghane");
  const sifreliAd = await adSifrele(adKey, "ornekyaghane", "Ayşe Demir");
  const mRes = await patCtx.request.post(SITE + "/api/yaghane/sira", {
    data: { op_id: "op-e2e-yd11-001", kasa: 4, kg: 320, ad_sifreli: sifreliAd },
    headers: { Origin: SITE },
  });
  check(mRes.status() === 201, "şifreli müşteri eklendi");
  const mBody = await mRes.json();
  await patCtx.request.post(SITE + "/api/yaghane/sira/" + mBody.id + "/baslat", {
    data: { op_id: "op-e2e-yd11-002" },
    headers: { Origin: SITE },
  });

  // ------------------------------------------------ 2) Dolum cihazı eşleşme ve isim çözümü
  await patron.goto(SITE + "/yaghane/ofis.html?saha=0#ayarlar");
  await patron.waitForSelector("#cihazlar-kart");
  const dolumCtx = await tarayici.newContext({ viewport: { width: 412, height: 915 }, locale: "tr-TR", timezoneId: "Europe/Istanbul" });
  const dolum = await davetVeEsle(patron, dolumCtx, "Dolum tableti 1", "dolum");
  const dolumParola = await dolum.evaluate(() => window.localStorage.getItem("zs_anahtar_ornekyaghane"));
  check(dolumParola === parola, "dolum cihazı fabrika anahtarını uçtan uca aldı");
  check((await dolum.isVisible("#cikis")) === false, "dolum cihazında çıkış gizli");
  check((await dolum.locator(".istasyon-sec:visible, #istasyon-sec:visible").count()) === 0, "dolum cihazında istasyon seçici görünmüyor");

  // Dolum ekranında 4 haneli kodu yaz → "Ayşe Demir" çözülür
  await dolum.fill("#istasyon .okutma-giris", mBody.kod);
  await dolum.waitForSelector("#istasyon .istasyon-ad");
  await dolum.waitForFunction(() => (document.querySelector("#istasyon .istasyon-ad")?.textContent || "").includes("Ayşe Demir"));
  check(true, "dolum cihazı müşteri adını çözdü");

  // ------------------------------------------------ 3) Havuz cihazı eşleşme: anahtar ve isim çözümü
  const havuzCtx = await tarayici.newContext({ viewport: { width: 412, height: 915 }, locale: "tr-TR", timezoneId: "Europe/Istanbul" });
  const havuz = await davetVeEsle(patron, havuzCtx, "Havuz tableti 1", "havuz");
  const havuzAnahtar = await havuz.evaluate(() => window.localStorage.getItem("zs_anahtar_ornekyaghane"));
  check(havuzAnahtar === parola, "havuz cihazı anahtarı aldı");
  await havuz.waitForSelector("#havuz-okut-ac");
  await havuz.click("#havuz-okut-ac");
  await havuz.waitForSelector("#istasyon .okutma-giris");
  await havuz.fill("#istasyon .okutma-giris", mBody.kod);
  await havuz.press("#istasyon .okutma-giris", "Enter");
  await havuz.waitForSelector(".havuz-kimlik .istasyon-ad");
  await havuz.waitForFunction(() => document.querySelector(".havuz-kimlik .istasyon-ad")?.textContent === "Ayşe Demir");
  check(await havuz.isVisible(".havuz-kimlik"), "okutulan müşteri adı görünür");

  // Uygulama dosyaları yerel sunucudan, günlük liste yalnız cihaz deposundan.
  await havuz.route("**/api/yaghane/gun", route => route.abort());
  await havuz.reload();
  await havuz.waitForSelector("#havuz-okut-ac");
  await havuz.click("#havuz-okut-ac");
  await havuz.waitForSelector("#istasyon .okutma-giris");
  await havuz.fill("#istasyon .okutma-giris", mBody.token);
  await havuz.press("#istasyon .okutma-giris", "Enter");
  await havuz.waitForFunction(() => document.querySelector(".havuz-kimlik small")?.textContent.startsWith("Sıra "));
  check(await havuz.isVisible(".havuz-kimlik"), "saklı dar listeyle fişten ad çözülür");
  await havuz.unroute("**/api/yaghane/gun");

  // ------------------------------------------------ 4) İptal ve yeniden hoş geldin ekranı (/kur/?iptal=1)
  const iptalDugme = patron.locator('#cihaz-liste .cihaz-satir:has-text("Dolum tableti 1") [data-cihaz-iptal]');
  const korumali = await iptalDugme.evaluate(b => {
    b.click();
    const yeni = document.querySelector('[data-cihaz-iptal="' + b.dataset.cihazIptal + '"]');
    yeni.click();
    return yeni.disabled && yeni.textContent.includes("Emin misin");
  });
  check(korumali, "İlk onayda hızlı ikinci tıklama kilitli");
  await iptalDugme.click();
  await patron.waitForSelector('#cihaz-liste .cihaz-satir.iptal:has-text("Dolum tableti 1")', { state: "attached" });
  await patron.click("#cihaz-iptaller summary");
  await patron.waitForSelector('#cihaz-iptaller .cihaz-satir.iptal:has-text("Dolum tableti 1")');
  await patron.locator("#cihazlar-kart").screenshot({ path: "/tmp/yd52.png" }).catch(() => {});

  // Dolum cihazı bir sonraki /gun isteğinde 401 CIHAZ_IPTAL alır → anahtar silinir ve /kur/?iptal=1'e döner
  await dolum.reload();
  await dolum.waitForURL("**/kur/?iptal=1", { timeout: 10000 });
  const kalanAnahtar = await dolum.evaluate(() => window.localStorage.getItem("zs_anahtar_ornekyaghane"));
  check(kalanAnahtar === null, "iptal edilen cihaz yerel anahtarı sildi");
  check(await dolum.isVisible("#kur-iptal-uyari"), "hoş geldin ekranında iptal uyarısı göründü");

  check(sayfaHatalari.length === 0, "CSP ya da JS hatası yok" + (sayfaHatalari.length ? ": " + sayfaHatalari.join(" | ") : ""));

  await havuzCtx.close();
  await dolumCtx.close();
  await patCtx.close();
} finally {
  await tarayici.close();
  sunucu.close();
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD11 cihaz kurulumu (e2e)");
process.exit(bad ? 1 : 0);
