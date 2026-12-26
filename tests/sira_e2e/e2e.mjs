// Gerçek tarayıcıda (Chrome, Playwright) uçtan uca: ofis anahtar kurar, havuzcu QR linkiyle anahtarı alır,
// müşteri ekler, çiftçi linki yalnız kendi sırasını gösterir, internet kopunca işlemler kuyruğa girer,
// bağlantı gelince gönderilir, çakışma söylenir, elle giriş çalışır, CSP ihlali olmaz.
// Playwright ya da Chrome yoksa SKIP (çıkış 0).
import { createRequire } from "node:module";
import { mkdirSync, readFileSync } from "node:fs";
import { baslat } from "./sunucu.mjs";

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
/** YD24: yeni görünümde önünde bekleyen varsa Başlat bir kez sorar; ikinci basış onaylar. */
async function baslatSatir(satir) {
  await satir.locator("button", { hasText: "Başlat" }).click();
  const onay = satir.page().locator("dialog button", { hasText: "Yine de başlat" });
  if (await onay.count()) {
    await onay.click();
  }
}

function check(ok, m) {
  n++;
  if (!ok) {
    bad++;
    console.log("FAIL " + m);
  }
}

const cikti = process.env.SIRA_EKRAN || "/tmp/sira-ekran";
mkdirSync(cikti, { recursive: true });
// YD17.1 (K1): "Dünden kalan para" kutusu kasa_acilis tablosuna bağlı (goc-kasa-acilis.sql; schema.sql'de yok).
// Yalnız yeni tablo ekler; kayıt yapılmadıkça kasa ve gün sonu hesapları göçsüz hâliyle aynıdır.
const { sunucu, db } = await baslat(0, { gocler: ["goc-kasa-acilis.sql"] });
const port = sunucu.address().port;
const SITE = "http://localhost:" + port;
let tarayici;
try {
  tarayici = await chromium.launch({ executablePath: process.env.CHROME_YOLU || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
} catch (e) {
  console.log("SKIP Chrome açılamadı: " + String(e.message).split("\n")[0]);
  sunucu.close();
  process.exit(0);
}
const cspHatalari = [];
function izle(sayfa, ad) {
  sayfa.on("console", (m) => {
    if (m.type() === "error" && /Content Security Policy|Refused/.test(m.text())) {
      cspHatalari.push(ad + ": " + m.text());
    }
  });
  sayfa.on("pageerror", (e) => cspHatalari.push(ad + " JS: " + e.message));
}

try {
  // ------------------------------------------------ ofis: giriş, anahtar oluştur
  const ofisCtx = await tarayici.newContext({ viewport: { width: 1366, height: 900 }, locale: "tr-TR", timezoneId: "Europe/Istanbul" });
  const ofis = await ofisCtx.newPage();
  // YD56: menünün katlı grupları açık başlar; katlanma e2e_yd53.mjs içinde sınanır.
  await ofisCtx.addInitScript(() => {
    localStorage.setItem("zd_menu_Müşteri ve stok", "1");
    localStorage.setItem("zd_menu_Rapor ve işletme", "1");
    localStorage.setItem("zd_menu_Yönetim", "1");
  });
  izle(ofis, "ofis");
  await ofis.goto(SITE + "/yaghane/");
  await ofis.fill("#ad", "ofis1");
  await ofis.fill("#sifre", "yanlis-sifre");
  await ofis.click("#gir");
  await ofis.waitForSelector("#mesaj:not(.gizli)");
  check((await ofis.textContent("#mesaj")).includes("yanlış"), "yanlış şifre mesajı");
  await ofis.fill("#sifre", "ofis-sifresi-1");
  await ofis.click("#gir");
  await ofis.waitForURL("**/yaghane/ofis.html");
  await ofis.waitForSelector("button:has-text(\"Fabrika anahtarı oluştur\")");
  await ofis.click("button:has-text(\"Fabrika anahtarı oluştur\")");
  await ofis.waitForSelector("canvas.qr");
  const parola = (await ofis.textContent("p.parola")).trim();
  check(/^([0-9A-Z]{4}-){8}[0-9A-Z]$/.test(parola), "ofis parolayı gösterir");
  const iz = await db.prepare("SELECT anahtar_izi FROM yaghane").first();
  check(/^[A-Za-z0-9_-]{11}$/.test(iz.anahtar_izi), "sunucuda yalnız iz");
  check(!JSON.stringify(iz).includes(parola.replaceAll("-", "").slice(0, 8)), "sunucuda anahtar yok");
  await ofis.screenshot({ path: cikti + "/1-ofis-anahtar.png", fullPage: true });

  // ------------------------------------------------ havuzcu: QR linkiyle gelir
  const havCtx = await tarayici.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "tr-TR", timezoneId: "Europe/Istanbul" });
  const hav = await havCtx.newPage();
  izle(hav, "havuzcu");
  await hav.goto(SITE + "/yaghane/#anahtar=" + parola.replaceAll("-", ""));
  check(!hav.url().includes("anahtar="), "QR'daki anahtar adres çubuğundan hemen silinir");
  await hav.fill("#ad", "havuz1");
  await hav.fill("#sifre", "havuz-sifresi-1");
  await hav.click("#gir");
  await hav.waitForURL("**/yaghane/havuzcu.html");
  await hav.waitForSelector("#yeni-ac");
  await hav.waitForTimeout(500);
  check(await hav.isHidden("#anahtar-uyari"), "anahtar havuzcu telefonuna aktarıldı (uyarı yok)");

  async function musteriEkle(ad, tel, kasa, kg) {
    await hav.click("#yeni-ac");
    await hav.fill("#y-ad", ad);
    await hav.fill("#y-tel", tel);
    await hav.fill("#y-kasa", kasa);
    await hav.fill("#y-kg", kg);
    await hav.click("#yeni-form button[type=submit]");
    await hav.waitForSelector("#eklendi:not(.gizli)");
    await hav.waitForFunction(() => /\d+\. sıra/.test(document.getElementById("eklendi-baslik").textContent), null, { timeout: 5000 }).catch(() => null);
    const kod = (await hav.textContent("#eklendi-kod")).trim();
    const baslik = await hav.textContent("#eklendi-baslik");
    let wa = null;
    if (tel) {
      wa = await hav.getAttribute("#eklendi-gonder a.ana", "href");
    }
    await hav.click("#eklendi-kapat");
    return { kod, baslik, wa };
  }
  const m1 = await musteriEkle("Örnek Üretici", "0532 111 22 33", "6", "390");
  check(/^\d{4}$/.test(m1.kod), "kod gösterildi: " + m1.kod);
  check(m1.baslik.includes("1. sıra"), "sıra no: " + m1.baslik);
  check(m1.wa && m1.wa.startsWith("https://wa.me/905321112233?text="), "WhatsApp linki havuzcunun telefonunda");
  const mesaj = decodeURIComponent(m1.wa.split("text=")[1]);
  check(!mesaj.includes("Örnek"), "WhatsApp mesajında isim yok");
  // Link, liste anahtarını sunucuya gitmeyen "#l=" parçasında taşır; token ondan öncedir.
  const link = /(http\S+)/.exec(mesaj)[1].split("#")[0];
  check(link.includes("/") && /\/[A-Za-z0-9_-]{22}$/.test(link), "mesajda çiftçi linki: " + link);
  const m2 = await musteriEkle("", "", "7", "480");
  const m3 = await musteriEkle("Deneme Kişi", "", "16", "1150");
  const satirlar = (await db.prepare("SELECT * FROM sira ORDER BY id").all()).results;
  check(satirlar.length === 3, "3 satır");
  const hepsi = JSON.stringify(satirlar);
  check(!hepsi.includes("Örnek") && !hepsi.includes("Deneme") && !hepsi.includes("1112233"), "sunucuda isim ve telefon düz yok");
  await hav.waitForSelector("text=Örnek Üretici");
  check((await hav.textContent("#sirada")).includes("Deneme Kişi"), "havuzcu isimleri çözerek görür");
  await hav.screenshot({ path: cikti + "/2-havuzcu.png", fullPage: true });

  // ------------------------------------------------ fiş (havuzcu): yazdırma penceresi yerine sayaç
  await hav.evaluate(() => {
    window.__yazdir = 0;
    window.print = () => {
      window.__yazdir += 1;
    };
  });
  const ilkSatir = hav.locator("#sirada .satir").filter({ hasText: "Örnek Üretici" });
  await ilkSatir.locator("button[aria-label='Diğer işlemler']").click();
  await hav.click("#sirada button:has-text(\"Fiş yazdır\")");
  check((await hav.evaluate(() => window.__yazdir)) === 1, "havuzcu fişi yazdırma penceresini açar");
  const fisMetni = await hav.textContent("#fis-alan");
  check(fisMetni.includes("[FABRİKA ADI]") && fisMetni.includes("Kod " + m1.kod) && fisMetni.includes("6 kasa · 390 kg"), "fişte fabrika, kod, kasa ve kg: " + fisMetni);
  check(fisMetni.includes("Örnek Üretici"), "ad havuzcu cihazında çözülüp fişe yazıldı");
  check(/\d{2}\.\d{2}\.\d{4} \d{2}:\d{2}/.test(fisMetni), "fişte tarih ve saat");
  check((await hav.locator("#fis-alan canvas.fis-qr").count()) === 1, "fişte QR");
  await hav.emulateMedia({ media: "print" });
  const genislik = await hav.evaluate(() => document.getElementById("fis-alan").getBoundingClientRect().width);
  check(Math.abs(genislik - (48 / 25.4) * 96) < 2, "fiş 48 mm genişlikte basılır: " + genislik);
  check(await hav.locator("main").isHidden(), "yazdırırken ekranın geri kalanı basılmaz");
  await hav.screenshot({ path: cikti + "/7-fis.png", clip: { x: 0, y: 0, width: 390, height: 640 } });
  await hav.emulateMedia({ media: "screen" });
  await hav.locator("#sirada .satir").filter({ hasText: "Örnek Üretici" }).locator("button[aria-label='Diğer işlemler']").click();

  // ------------------------------------------------ çiftçi linki
  const ciftciCtx = await tarayici.newContext({ viewport: { width: 390, height: 844 }, locale: "tr-TR" });
  const ciftci = await ciftciCtx.newPage();
  izle(ciftci, "çiftçi");
  const ciftciLink = SITE + "/" + link.split("/").pop();
  await ciftci.goto(ciftciLink);
  await ciftci.waitForSelector("#icerik:not(.gizli)");
  const ciftciMetin = await ciftci.textContent("body");
  check(ciftciMetin.includes("Kod " + m1.kod) && (await ciftci.textContent("#no")).trim() === "1", "çiftçi kendi kodunu ve sırasını görür");
  check(ciftciMetin.includes("Sıradaki sizsiniz"), "önünde kimse yok");
  // Çiftçinin kendi kodu rastgeledir ve içinde "480" ya da "1150" geçebilir; aramadan önce yalnız o çıkarılır.
  const baskasi = ciftciMetin.replaceAll("Kod " + m1.kod, "Kod");
  const sizan = (baskasi.match(/Örnek|Deneme|480|1\.150|1150/) || [])[0] || [m2.kod, m3.kod].find((k) => baskasi.includes(k)) || "";
  check(sizan === "", "çiftçi başkasının adını/kilosunu/kodunu görmez" + (sizan ? ": " + sizan : ""));
  await ciftci.screenshot({ path: cikti + "/3-ciftci.png", fullPage: true });
  await ciftci.goto(SITE + "/" + m1.kod);
  await ciftci.waitForSelector("#yok:not(.gizli)");
  check(true, "kod tek başına sırayı açmaz");

  // ------------------------------------------------ ofis ve TV
  await ofis.reload();
  await ofis.waitForSelector("text=Örnek Üretici");
  check((await ofis.textContent("#tablo")).includes("Deneme Kişi"), "ofis isimleri çözer");
  await ofis.evaluate(() => {
    window.__yazdir = 0;
    window.print = () => {
      window.__yazdir += 1;
    };
  });
  // Fiş, QR, Ara ve İptal "⋯" menüsünde.
  await ofis.locator("#tablo tr").filter({ hasText: "Deneme Kişi" }).getByRole("button", { name: /Diğer işlemler/ }).click();
  await ofis.locator("#tablo tr").filter({ hasText: "Deneme Kişi" }).locator("button", { hasText: "Fiş yazdır" }).click();
  const ofisFis = await ofis.textContent("#fis-alan");
  check((await ofis.evaluate(() => window.__yazdir)) === 1 && ofisFis.includes("Deneme Kişi") && ofisFis.includes("Kod " + m3.kod) && ofisFis.includes("16 kasa"), "ofis de fiş basar: " + ofisFis);
  check((await ofis.locator("#fis-alan canvas.fis-qr").count()) === 1, "ofis fişinde QR");
  const tv = await ofisCtx.newPage();
  izle(tv, "tv");
  await tv.goto(SITE + "/yaghane/tv.html");
  await tv.waitForSelector("text=Örnek Ü.");
  const tvMetin = await tv.textContent("body");
  check(tvMetin.includes("Deneme K.") && !tvMetin.includes("Üretici"), "TV'de isimler kısaltılmış");
  check(tvMetin.includes("390 kg") && tvMetin.includes("480 kg") && !/\bkasa\b|0532|111 22 33/i.test(tvMetin), "TV'de kilo görünür, kasa ve telefon görünmez: " + tvMetin.slice(0, 200));
  await tv.screenshot({ path: cikti + "/4-tv.png" });
  // Çağrı ekranına düşen her metni kaydet (20 sn sonra kapanır).
  await tv.evaluate(() => {
    window.__cagrilar = [];
    new MutationObserver(() => {
      const k = document.getElementById("tv-cagri");
      if (k && !k.classList.contains("gizli") && k.childElementCount === 4) {
        const metin = [...k.children].map((e) => e.textContent).join(" · ");
        if (window.__cagrilar[window.__cagrilar.length - 1] !== metin) {
          window.__cagrilar.push(metin);
        }
      }
    }).observe(document.body, { attributes: true, childList: true, subtree: true });
  });

  // ------------------------------------------------ çevrimdışı kuyruk
  await havCtx.setOffline(true);
  await hav.evaluate(() => window.dispatchEvent(new Event("offline")));
  const ilkBaslat = hav.locator("#sirada .satir").first().locator("button", { hasText: "Başlat" });
  await ilkBaslat.click();
  await hav.waitForFunction(() => document.getElementById("cevrim").textContent.includes("Çevrimdışı, 1 işlem bekliyor"));
  check(true, "çevrimdışı: 1 işlem bekliyor");
  check((await hav.textContent("#isleniyor")).includes("Örnek Üretici"), "işlem ekranda hemen görünür");
  const m4 = await musteriEkle("", "0533 222 33 44", "3", "200");
  check(/^\d{4}$/.test(m4.kod), "çevrimdışı yeni müşteriye yedek kod: " + m4.kod);
  check(m4.baslik.includes("bağlantı gelince"), "sıra no bağlantı gelince");
  check(m4.wa && m4.wa.includes("wa.me/905332223344"), "çevrimdışıyken de WhatsApp linki hazır (WhatsApp gönderimi bekletir)");
  await hav.waitForFunction(() => document.getElementById("cevrim").textContent.includes("2 işlem bekliyor"));
  await hav.screenshot({ path: cikti + "/5-cevrimdisi.png", fullPage: true });
  esit((await db.prepare("SELECT COUNT(*) AS n FROM sira").first()).n, 3, "çevrimdışıyken sunucuya bir şey gitmedi");
  // çakışma: havuzcu çevrimdışıyken ikinci müşteriyi iptal eder, ofis aynı anda başlatır
  const ikinci = hav.locator("#sirada .satir").filter({ hasText: "Kod " + m2.kod });
  await ikinci.locator("button[aria-label='Diğer işlemler']").click();
  await hav.click("text=İptal et");
  await hav.waitForTimeout(800);
  await hav.click("text=Evet, iptal et");
  await ofis.reload();
  await ofis.waitForSelector("#tablo tr");
  const ofisSatir = ofis.locator("#tablo tr").filter({ hasText: m2.kod });
  await baslatSatir(ofisSatir);
  await ofis.waitForTimeout(600);
  const ofisSonrasi = await db.prepare("SELECT durum FROM sira WHERE kod = ?").bind(m2.kod).first();
  check(ofisSonrasi.durum === "isleniyor", "ofis aynı müşteriyi başlattı: " + JSON.stringify(ofisSonrasi) + " " + (await ofis.textContent("#mesajlar")));
  await havCtx.setOffline(false);
  await hav.evaluate(() => window.dispatchEvent(new Event("online")));
  await hav.waitForFunction(() => document.getElementById("cevrim").textContent.trim() === "● Bağlı", null, { timeout: 8000 });
  check(true, "bağlantı gelince kuyruk boşaldı");
  const mesajlar = await hav.textContent("#mesajlar");
  check(mesajlar.includes("Uygulanmadı") && mesajlar.includes("işleniyor"), "çakışmada sunucu kazanır, havuzcuya söylenir: " + mesajlar);
  const son = (await db.prepare("SELECT kod, durum FROM sira ORDER BY id").all()).results;
  check(son.length === 4 && son[0].durum === "isleniyor" && son[1].durum === "isleniyor", "sunucu durumu doğru: " + JSON.stringify(son));
  check(son.some((s) => s.kod === m4.kod), "yedek kod sunucuda aynen kullanıldı");
  await hav.screenshot({ path: cikti + "/6-baglandi.png", fullPage: true });

  // ------------------------------------------------ bitti ve çiftçi görünümü
  const isleniyorKart = hav.locator("#isleniyor .kart").filter({ hasText: "Örnek Üretici" });
  // Tek dokunuş Bitti; yağ kilosu sonra "Biten" listesinden yazılır.
  await isleniyorKart.locator("button", { hasText: /^Bitti$/ }).click();
  await hav.waitForSelector("#biten >> text=yağ yazılmadı");
  await ciftci.goto(ciftciLink);
  await ciftci.waitForSelector("text=Sıkım bitti · yağınız ölçülüyor");
  check(!(await ciftci.textContent("#baslik")).includes("hazır") && (await ciftci.textContent("body")).includes("Yağ litresi birazdan"), "yağ yazılmadan çiftçi bitti görür");
  const bitenSatir = hav.locator("#biten .satir").filter({ hasText: "Örnek Üretici" });
  await bitenSatir.locator("button", { hasText: "Yağ yaz" }).click();
  await hav.fill("#biten .yag-form input", "64");
  await hav.click("#biten .yag-form button[type=submit]");
  await hav.waitForSelector("#biten >> text=64 lt ·");
  await ciftci.waitForFunction(() => document.body.textContent.includes("64 litre yağ"), null, { timeout: 90000 }).catch(() => null);
  if (!(await ciftci.textContent("body")).includes("64 litre yağ")) {
    await ciftci.reload();
    await ciftci.waitForSelector("text=Bitti · yağınız hazır");
  }
  check((await ciftci.textContent("body")).includes("64 litre yağ"), "sonradan yazılan yağ litresini çiftçi görür");
  await hav.screenshot({ path: cikti + "/7-bitti-yag.png", fullPage: true });
  // Açık TV ekranı yağı yeni yazılanı tam ekran çağırır (ilk açılışta geçmiş çağrılmaz).
  const cagriGeldi = await tv.waitForFunction(() => window.__cagrilar.length > 0, null, { timeout: 25000 }).then(() => true, () => false);
  check(cagriGeldi, "TV yağı hazır olanı çağırır");
  const cagrilar = await tv.evaluate(() => window.__cagrilar);
  check(new Set(cagrilar).size === 1 && /^YAĞINIZ HAZIR · \d+ · .+ · OFİSE GELİN$/.test(cagrilar[0] || "") && !/Üretici/.test(cagrilar[0]), "çağrı kısaltılmış adla: " + cagrilar.join(" | "));
  await tv.screenshot({ path: cikti + "/7c-tv-hazir.png" });
  // Asit düzeltme ve teslim: çiftçi asidi ve "teslim edildi"yi görür.
  await bitenSatir.locator("button", { hasText: "Düzelt" }).click();
  await hav.locator("#biten .yag-form input").nth(1).fill("0,3");
  await hav.click("#biten .yag-form button[type=submit]");
  await hav.waitForSelector("#biten >> text=asit 0,3");
  await bitenSatir.locator("button", { hasText: "Teslim et" }).click();
  await hav.waitForSelector("#biten >> text=teslim edildi");
  // Teslim önce kuyrukta (bekliyor) görünür; geri al düğmesi sunucu onayından sonra gelir.
  const geriVar = await bitenSatir.locator("button", { hasText: "Teslimi geri al" }).waitFor({ timeout: 15000 }).then(() => true, () => false);
  check(geriVar, "teslim sonrası geri al düğmesi");
  check(await bitenSatir.locator("button", { hasText: "Düzelt" }).count() === 0, "teslimden sonra yağ düzeltilemez");
  await ciftci.reload();
  await ciftci.waitForSelector("text=Yağınız teslim edildi");
  const cb = await ciftci.textContent("body");
  check(cb.includes("Asit 0,3") && cb.includes("Teslim saati"), "çiftçi asit ve teslimi görür");
  await hav.screenshot({ path: cikti + "/7b-teslim.png", fullPage: true });

  // ------------------------------------------------ elle giriş
  await ciftci.goto(SITE + "/bul/?f=ornekyaghane");
  await ciftci.fill("#kod", m4.kod);
  await ciftci.fill("#ek", "44");
  await ciftci.click("button[type=submit]");
  await ciftci.waitForSelector("#icerik:not(.gizli)");
  check((await ciftci.textContent("#kod")).includes(m4.kod), "fabrika + kod + son 2 haneyle bulunur");
  await ciftci.goto(SITE + "/bul/?f=ornekyaghane");
  await ciftci.fill("#kod", m4.kod);
  await ciftci.fill("#ek", "45");
  await ciftci.click("button[type=submit]");
  await ciftci.waitForSelector("#mesaj:not(.gizli)");
  // YD17.3 (H6): ortak 404 güvenlik mesajı ve ikinci bilgi türü seçici (Telefon / Kasa-çuval / Dökme kg).
  const bulHata = (await ciftci.textContent("#mesaj")) || "";
  check(
    bulHata.includes("Bu bilgilerle sıra bulunamadı. Fişteki 4 haneli kodu ve ikinci bilgiyi") &&
      (await ciftci.locator('#ek-tur input[value="dokme"]').count()) === 1,
    "yanlış son 2 haneyle ortak mesaj döner ve dökme (kg) seçeneği vardır"
  );

  // ------------------------------------------------ ofis kayıtları
  await ofis.click("#rapor-aralik button[data-tur=hafta]");
  await ofis.waitForFunction(() => document.querySelector("#rapor-aralik button[data-tur=hafta]").getAttribute("aria-pressed") === "true" && document.querySelectorAll("#rapor-tablo tr").length >= 1, null, { timeout: 8000 });
  const ozet = await ofis.textContent("#rapor-ozet");
  check(ozet.includes("Gelen müşteri") && ozet.includes("64 lt") && ozet.includes("Randıman"), "kayıtlar: gelen, yağ, randıman: " + ozet);
  const raporMetni = await ofis.textContent("#rapor-tablo");
  check(!raporMetni.includes("Örnek Üretici"), "kayıtlarda isim yok");
  const [indirme] = await Promise.all([ofis.waitForEvent("download"), ofis.click("#rapor-indir")]);
  check(/kayitlar-\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}\.csv$/.test(indirme.suggestedFilename()), "CSV indirilir: " + indirme.suggestedFilename());
  await ofis.locator(".rapor-kart").screenshot({ path: cikti + "/9-kayitlar.png" });

  // ------------------------------------------------ ofiste kayıt sonrası büyük QR
  await ofis.click("#yeni-ac");
  await ofis.fill("#y-kasa", "3");
  await ofis.fill("#y-kg", "150");
  await ofis.click("#yeni-form button[type=submit]");
  await ofis.waitForSelector("#qr-panel:not(.gizli) canvas");
  const qrKod = await ofis.textContent("#qr-kod");
  check(/^Kod \d{4}/.test(qrKod), "müşteri eklenince ofis ekranında büyük QR ve kod: " + qrKod);
  await ofis.screenshot({ path: cikti + "/8-ofis-qr.png", fullPage: true });
  await ofis.click("#qr-kapat");
  await ofis.waitForSelector("#qr-panel.gizli", { state: "attached" });
  check(true, "QR paneli kapanır");

  // ------------------------------------------------ tahmin isabeti ofis panelinde
  await ofis.reload();
  await ofis.waitForSelector("#isabet-deger");
  const isabetMetni = await ofis.textContent("#isabet-deger");
  check(/\d+ işlemde ort\. ±\d+ dk/.test(isabetMetni), "başlatılan işlemlerden sonra ofis tahmin isabetini ölçer: " + isabetMetni);

  // ------------------------------------------------ T1: yeni panel görünümü (sol menü)
  // YD17.1 (K6): Büyük düğmeli ekran artık varsayılan açık; T1 olağan görünümü sınar (saha=0 bu tarayıcıda saklanır).
  await ofis.goto(SITE + "/yaghane/ofis.html?gorunum=yeni&saha=0");
  await ofis.waitForSelector("html.panel-hazir #panel-nav a");
  await ofis.waitForFunction(() => document.documentElement.dataset.sayfa === "ozet");
  check(await ofis.locator('nav[aria-label="Ana menü"] a[aria-current="page"]').textContent().then((t) => t.includes("Ana sayfa")), "yeni görünüm Ana sayfa ile açılır (T2)");
  check(await ofis.locator("#v6-ust-kartlar").isVisible() && await ofis.locator("#panel-yan").isVisible(), "masaüstünde sol menü ve gösterge kartları (YD5: v6 üç kart)");
  const sayfaAdlari = { ozet: "Ana sayfa", teslim: "Teslim bekleyenler", bitenler: "Bitenler", ayarlar: "Ayarlar ve tarife", anahtar: "Fabrika anahtarı", kullanicilar: "Kullanıcılar", kullanim: "Sistem & Kullanım", sira: "Canlı sıra" };
  const sayfaOgesi = { ozet: "#v6-ust-kartlar", teslim: "#bitenler", bitenler: "#biten-tablo", ayarlar: "#ayar-form", anahtar: "#anahtar-icerik", kullanicilar: "#kullanici-form", kullanim: "#isabet", sira: "#tablo" };
  for (const [sayfa, ad] of Object.entries(sayfaAdlari)) {
    await ofis.click('#panel-nav a[href="#' + sayfa + '"]');
    await ofis.waitForFunction((s) => document.documentElement.dataset.sayfa === s, sayfa);
    const baslik = (await ofis.textContent("#panel-baslik")).trim();
    const gorunur = await ofis.locator(sayfaOgesi[sayfa]).isVisible();
    const tek = await ofis.locator('#panel-nav a[aria-current="page"]').count();
    check(baslik === ad && gorunur && tek === 1, "menüden sayfaya ulaşılır: " + sayfa + " (" + baslik + ", görünür " + gorunur + ")");
  }
  await ofis.screenshot({ path: cikti + "/9-yeni-canli-sira.png" });
  // F2 → Yeni müşteri; ekle → başlat → bitir → yağ → teslim
  await ofis.locator("body").click({ position: { x: 900, y: 860 } });
  await ofis.keyboard.press("F2");
  await ofis.waitForSelector("#yeni-form:not(.gizli)");
  // YD17.1 (K5): form İsim → nasıl geldi → çuval → kilo sırasında; F2 isim alanına odaklanır.
  check(await ofis.evaluate(() => document.activeElement && document.activeElement.id === "y-ad"), "F2 formu açar, isim alanına odaklanır");
  await ofis.fill("#y-kasa", "4");
  await ofis.fill("#y-kg", "150");
  await ofis.click("#yeni-form button[type=submit]");
  await ofis.waitForSelector("#qr-panel:not(.gizli) canvas");
  const yeniKod = ((await ofis.textContent("#qr-kod")).match(/Kod (\d+)/) || [])[1];
  check(Boolean(yeniKod), "yeni görünümde müşteri eklendi: " + yeniKod);
  await ofis.click("#qr-kapat");
  await ofis.click("#yeni-vazgec");
  const ySatir = ofis.locator("#tablo tr").filter({ hasText: yeniKod });
  await baslatSatir(ySatir);
  await ySatir.locator("button", { hasText: /^Sıkımı bitir$/ }).waitFor();
  await ySatir.locator("button", { hasText: /^Sıkımı bitir$/ }).click();
  await ofis.click('#panel-nav a[href="#teslim"]');
  const tSatir = ofis.locator("#biten-tablo tr").filter({ hasText: yeniKod });
  await tSatir.waitFor();
  check(await tSatir.isVisible(), "biten müşteri Teslim bekleyenlerde");
  const teslimRozet = Number(await ofis.textContent('.panel-rozet[data-rozet="teslim"]'));
  check(teslimRozet >= 1, "teslim rozeti sayar: " + teslimRozet);
  await tSatir.locator("button", { hasText: "Yağ yaz" }).click();
  await tSatir.locator("input").first().fill("30");
  await tSatir.locator("button[type=submit]").click();
  await tSatir.locator("button", { hasText: "Teslim et" }).waitFor();
  await tSatir.locator("button", { hasText: "Teslim et" }).click();
  await ofis.waitForFunction((k) => {
    const satir = [...document.querySelectorAll("#biten-tablo tr")].find((tr) => tr.textContent.includes(k));
    return satir && satir.querySelector(".durum.teslim") && satir.offsetParent === null;
  }, yeniKod, { timeout: 15000 });
  check(true, "teslim edilen müşteri Teslim bekleyenlerden düşer");
  await ofis.click('#panel-nav a[href="#bitenler"]');
  await ofis.waitForFunction(() => document.documentElement.dataset.sayfa === "bitenler");
  check(await ofis.locator("#biten-tablo tr").filter({ hasText: yeniKod }).isVisible(), "teslim edilen Bitenlerde görünür");
  const yeniDurum = await db.prepare("SELECT durum, teslim FROM sira WHERE kod = ?").bind(yeniKod).first();
  check(yeniDurum.durum === "bitti" && Boolean(yeniDurum.teslim), "yeni görünümde akış sunucuya yazıldı: " + JSON.stringify(yeniDurum));
  // "/" arama kutusuna götürür (başka sayfadayken de)
  await ofis.click('#panel-nav a[href="#ozet"]');
  await ofis.waitForFunction(() => document.documentElement.dataset.sayfa === "ozet");
  await ofis.locator("#panel-baslik").focus();
  await ofis.keyboard.press("/");
  check(await ofis.evaluate(() => document.activeElement && document.activeElement.id === "ara"), "/ arama kutusuna odaklanır");
  await ofis.keyboard.type(yeniKod);
  // YD19.5 (1): aramaya yazınca sayfa değişmez; kutunun altında sonuç listesi açılır.
  await ofis.waitForSelector("#ara-liste:not(.gizli) .ara-liste-satir", { timeout: 15000 });
  check(await ofis.evaluate(() => document.documentElement.dataset.sayfa) === "ozet", "başka sayfada aranınca sayfa değişmez (Gösterge'de kalır)");
  const araSatir = ofis.locator("#ara-liste .ara-liste-satir").filter({ hasText: yeniKod });
  check((await araSatir.textContent()).includes("Teslim edildi"), "sonuç satırında durum: Teslim edildi");
  await araSatir.locator("button", { hasText: "Bitenler'de göster" }).click();
  await ofis.waitForFunction(() => document.documentElement.dataset.sayfa === "bitenler");
  check(await ofis.inputValue("#ara") === yeniKod && await ofis.locator("#biten-tablo tr").filter({ hasText: yeniKod }).isVisible(), "Bitenler'de göster: arama korunur, satır görünür");
  check(!(await ofis.locator("#ara-liste").isVisible()), "düğmeden sonra liste kapanır");
  await ofis.fill("#ara", "");
  // Telefon (390 px): menü katlanır, açılır, kapanır
  await ofis.setViewportSize({ width: 390, height: 844 });
  const menuDugme = ofis.locator("#panel-menu-dugme");
  check(await menuDugme.isVisible() && !(await ofis.locator("#panel-yan").isVisible()), "390 px'te menü katlı, Menü düğmesi görünür");
  check(await menuDugme.getAttribute("aria-expanded") === "false", "Menü kapalıyken aria-expanded=false");
  await menuDugme.click();
  check(await ofis.locator("#panel-yan").isVisible() && await menuDugme.getAttribute("aria-expanded") === "true", "Menü açılır (aria-expanded=true)");
  await ofis.screenshot({ path: cikti + "/9b-yeni-telefon-menu.png" });
  await ofis.click('#panel-nav a[href="#kullanim"]');
  await ofis.waitForFunction(() => document.documentElement.dataset.sayfa === "kullanim");
  check(!(await ofis.locator("#panel-yan").isVisible()) && await menuDugme.getAttribute("aria-expanded") === "false", "öğeye dokununca menü kapanır");
  const tasma = await ofis.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(tasma <= 1, "390 px'te yatay taşma yok: " + tasma);
  await ofis.setViewportSize({ width: 1366, height: 900 });
  // ------------------------------------------------ T2: gösterge paneli
  const ozeteGit = async () => {
    await ofis.evaluate(() => {
      window.location.hash = "#ozet";
    });
    await ofis.waitForFunction(() => document.documentElement.dataset.sayfa === "ozet");
  };
  const kartDegerleri = () => ofis.evaluate(() => Object.fromEntries([...document.querySelectorAll(".panel-ozet-kart")].map((k) => [k.dataset.kart, k.querySelector(".panel-ozet-deger").textContent])));
  const canliDegerler = () => ofis.evaluate(() => ({
    bekleyen: document.getElementById("bekleyen").textContent,
    islenen: document.getElementById("islenen").textContent,
    yag: document.getElementById("cikan-yag").textContent,
    biter: document.getElementById("biter").textContent,
    teslim: document.querySelector('.panel-rozet[data-rozet="teslim"]').textContent,
  }));
  // Önceki adımlardan "İşleniyor" kalanlar Canlı sıradan bitirilir (hat kutusu en erken başlayanı gösterir).
  await ofis.click('#panel-nav a[href="#sira"]');
  const isleniyorBitti = ofis.locator("#tablo tr").filter({ has: ofis.locator("button", { hasText: /^Sıkımı bitir$/ }) });
  for (let i = 0; i < 5 && (await isleniyorBitti.count()) > 0; i++) {
    const once = await isleniyorBitti.count();
    await isleniyorBitti.first().locator("button", { hasText: /^Sıkımı bitir$/ }).click();
    await ofis.waitForFunction((n) => [...document.querySelectorAll("#tablo tr button")].filter((b) => b.textContent === "Sıkımı bitir").length < n, once);
  }
  // Müşteri ekle (isimli) ve başlat: hat durumunda görünsün.
  await ofis.click("#yeni-ac");
  await ofis.waitForSelector("#yeni-form:not(.gizli)");
  await ofis.fill("#y-ad", "Ayşe Öztürk");
  await ofis.fill("#y-kasa", "10");
  await ofis.fill("#y-kg", "400");
  await ofis.click("#yeni-form button[type=submit]");
  await ofis.waitForSelector("#qr-panel:not(.gizli) canvas");
  const hatKod = ((await ofis.textContent("#qr-kod")).match(/Kod (\d+)/) || [])[1];
  await ofis.click("#qr-kapat");
  await ofis.click("#yeni-vazgec");
  const hatSatir = ofis.locator("#tablo tr").filter({ has: ofis.getByText(hatKod, { exact: true }) });
  await baslatSatir(hatSatir);
  await hatSatir.locator("button", { hasText: /^Sıkımı bitir$/ }).waitFor();
  await ozeteGit();
  await ofis.waitForFunction(() => document.querySelector("#ozet-hat .panel-hat-ad") && document.querySelector("#ozet-hat .panel-hat-ad").textContent.includes("Ayşe Öztürk"));
  check((await ofis.textContent("#ozet-hat .panel-hat-ad")).includes("Ayşe Öztürk · 400 kg"), "hat durumu: şimdi işlenen, ad bu bilgisayarda çözülür");
  const ilerleme = await ofis.locator('#ozet-hat [role="progressbar"]').getAttribute("aria-valuenow");
  check(Number(ilerleme) >= 0 && Number(ilerleme) <= 100, "ilerleme çubuğu role=progressbar, aria-valuenow: " + ilerleme);
  const kartlar = await kartDegerleri();
  const canli = await canliDegerler();
  check(kartlar.bekleyen === canli.bekleyen, "Bekleyen kartı Canlı sıra ile aynı: " + kartlar.bekleyen + " / " + canli.bekleyen);
  check(kartlar.islenen === canli.islenen, "Bugün işlenen kartı Canlı sıra ile aynı: " + kartlar.islenen + " / " + canli.islenen);
  check(kartlar.yag === canli.yag, "Çıkan yağ kartı Canlı sıra ile aynı: " + kartlar.yag + " / " + canli.yag);
  check(kartlar.biter === canli.biter.replace(/^~/, "") || (kartlar.biter === "Duraklatıldı" && canli.biter === "duraklatıldı"), "Sıra biter kartı Canlı sıra ile aynı: " + kartlar.biter + " / " + canli.biter);
  check(kartlar.teslim === canli.teslim + " kişi", "Teslim bekleyen kartı menü rozetiyle aynı: " + kartlar.teslim + " / " + canli.teslim);
  // Kayıtlar (Bugün) ile aynı sayı
  await ofis.evaluate(() => { window.location.hash = "#kayitlar"; });
  await ofis.waitForSelector("#rapor-aralik button[data-tur=bugun]", { state: "visible" });
  await ofis.click("#rapor-aralik button[data-tur=bugun]");
  await ofis.waitForFunction(() => document.querySelector("#rapor-aralik button[data-tur=bugun]").getAttribute("aria-pressed") === "true" && document.querySelectorAll("#rapor-ozet .kutu").length >= 3);
  await ofis.waitForTimeout(400);
  const kayitIslenen = await ofis.evaluate(() => {
    const kutu = [...document.querySelectorAll("#rapor-ozet .kutu")].find((k) => k.querySelector(".etiket").textContent === "İşlenen zeytin");
    return kutu ? kutu.querySelector(".deger").textContent : "";
  });
  check(kayitIslenen === kartlar.islenen, "Bugün işlenen kartı Kayıtlar (Bugün) ile aynı: " + kartlar.islenen + " / " + kayitIslenen);
  await ozeteGit();
  // Son 7 gün grafiği
  await ofis.waitForSelector("#ozet-hafta figure .panel-cubuk-gun");
  check(await ofis.locator("#ozet-hafta .panel-cubuk-gun").count() === 7 && await ofis.locator("#ozet-hafta .panel-cubuk-bugun").count() === 1, "grafik 7 gün, bugün ayrı işaretli");
  const bugunSatiri = await ofis.evaluate(() => {
    const satirlar = [...document.querySelectorAll("#ozet-hafta table tbody tr")];
    const son = satirlar[satirlar.length - 1];
    return { adet: satirlar.length, gun: son.querySelector("th").textContent, kg: son.querySelector("td").textContent };
  });
  check(bugunSatiri.adet === 7 && bugunSatiri.gun.includes("(bugün)") && bugunSatiri.kg === kartlar.islenen, "grafiğin görünmez tablosu her günün kg'ını okutur; bugün kartla aynı: " + JSON.stringify(bugunSatiri));
  check(await ofis.locator("#ozet-hafta .panel-cubuk[style]").count() === 0, "çubuklarda satır içi stil yok");
  check((await ofis.textContent("#ozet-islemler .panel-islem")).includes("başladı"), "son işlem en üstte: başladı");
  check(await ofis.locator("#ozet-dikkat .panel-dikkat-oge, #ozet-dikkat .panel-dikkat-yok").count() >= 1, "Dikkat kartı çizildi");
  for (const id of ["ozet-hat", "ozet-hafta", "ozet-islemler", "ozet-dikkat"]) {
    check(Boolean(await ofis.locator("#" + id).getAttribute("aria-labelledby")), "kart başlıklı: " + id);
  }
  await ofis.screenshot({ path: cikti + "/10-gosterge-masaustu.png", fullPage: true });
  // "Bitti · yağı yaz": Canlı sıradaki Bitti'nin aynısı, sonra mevcut yağ formu
  await ofis.click("#ozet-hat button.panel-hat-bitti");
  await ofis.waitForFunction(() => document.documentElement.dataset.sayfa === "bitenler");
  const yagSatir = ofis.locator("#biten-tablo tr").filter({ hasText: hatKod });
  await yagSatir.locator("input").first().waitFor();
  const bittiDurum = await db.prepare("SELECT durum FROM sira WHERE kod = ?").bind(hatKod).first();
  check(bittiDurum.durum === "bitti", "Bitti · yağı yaz sunucuda bitirir: " + JSON.stringify(bittiDurum));
  await yagSatir.locator("input").first().fill("80");
  await yagSatir.locator("button[type=submit]").click();
  await yagSatir.locator("button", { hasText: "Teslim et" }).waitFor();
  const yagDurum = await db.prepare("SELECT yag_kg FROM sira WHERE kod = ?").bind(hatKod).first();
  check(Number(yagDurum.yag_kg) === 80, "ardından mevcut yağ formu yazar: " + JSON.stringify(yagDurum));
  await ozeteGit();
  await ofis.waitForFunction((k) => {
    const kart = document.querySelector('.panel-ozet-kart[data-kart="islenen"] .panel-ozet-deger');
    return kart && kart.textContent === document.getElementById("islenen").textContent && !document.querySelector("#ozet-hat").textContent.includes(k);
  }, "Ayşe Öztürk");
  const kartlar2 = await kartDegerleri();
  const canli2 = await canliDegerler();
  check(kartlar2.islenen === canli2.islenen && kartlar2.yag === canli2.yag && kartlar2.teslim === canli2.teslim + " kişi", "bitti + yağdan sonra kartlar yine Canlı sıra ile aynı: " + JSON.stringify([kartlar2, canli2]));
  // Telefon (390 px): kartlar iki sütun, bölümler tek sütun, taşma yok
  await ofis.setViewportSize({ width: 390, height: 844 });
  await ofis.waitForTimeout(200);
  const telefonDuzen = await ofis.evaluate(() => ["ozet-hat", "ozet-hafta", "ozet-islemler"].map((id) => document.getElementById(id).getBoundingClientRect()).filter((r) => r.width > 0).map((r) => [Math.round(r.left), Math.round(r.width)]));
  // YD19.2: Dikkat kutusu v6'da gizli (uyarılar üstte #v6-dikkat); hat ve sıra boşsa Hat durumu da gizli.
  check(!(await ofis.locator("#ozet-dikkat").isVisible()), "YD19.2: alttaki Dikkat kutusu yeni görünümde görünmez");
  check(telefonDuzen.length >= 2 && telefonDuzen.every((d) => d[0] === telefonDuzen[0][0] && d[1] === telefonDuzen[0][1]), "390 px'te bölümler tek sütun: " + JSON.stringify(telefonDuzen));
  const ozetTasma = await ofis.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(ozetTasma <= 1, "390 px'te gösterge panelinde yatay taşma yok: " + ozetTasma);
  await ofis.screenshot({ path: cikti + "/10b-gosterge-telefon.png", fullPage: true });
  // Üst şerit (T1 düzeltmesi; YD5: arama başlığın altında tam genişlik satırda): düğmeler aynı satırda, arama ≥ 180 px
  for (const genislik of [1300, 1100, 950]) {
    await ofis.setViewportSize({ width: genislik, height: 900 });
    await ofis.waitForTimeout(150);
    const serit = await ofis.evaluate(() => {
      const a = document.querySelector("#durakla-yer button").getBoundingClientRect();
      const b = document.getElementById("yeni-ac").getBoundingClientRect();
      const ara = document.querySelector("#v6-ara-satir .ara-kutu").getBoundingClientRect();
      return { ayniSatir: Math.abs(a.top - b.top) < 2, ara: Math.round(ara.width), araAltta: ara.top > b.bottom - 1 };
    });
    check(serit.ayniSatir && serit.ara >= 180 && serit.araAltta, genislik + " px: düğmeler aynı satırda, arama altta ve ≥ 180 px: " + JSON.stringify(serit));
  }
  await ofis.setViewportSize({ width: 1366, height: 900 });
  // Çıkış + giriş: görünüm seçimi korunur (kişisel veri değil), kişisel kayıtlar silinir
  await ofis.click("#cikis");
  await ofis.click("#cikis"); // çıkış onayı (e532f79): ikinci tık
  await ofis.waitForURL("**/yaghane/");
  const cikisSonrasi = await ofis.evaluate(() => ({ gorunum: localStorage.getItem("zd_gorunum"), zs: Object.keys(localStorage).filter((k) => k.startsWith("zs_")) }));
  check(cikisSonrasi.gorunum === "yeni" && cikisSonrasi.zs.length === 0, "çıkışta görünüm seçimi kalır, zs_ kayıtları silinir: " + JSON.stringify(cikisSonrasi));
  await ofis.fill("#ad", "ofis1");
  await ofis.fill("#sifre", "ofis-sifresi-1");
  await ofis.click("#gir");
  await ofis.waitForURL("**/yaghane/ofis.html");
  await ofis.waitForSelector("html.yeni-panel.panel-hazir #panel-nav a");
  await ofis.waitForFunction(() => document.documentElement.dataset.sayfa === "ozet");
  check(true, "çıkış + giriş sonrası yeni görünüm ve Gösterge paneli açılır");
  await ofis.waitForSelector('#v6-dikkat li[data-uyari="anahtar"] a');
  check((await ofis.getAttribute('#v6-dikkat li[data-uyari="anahtar"] a', "href")) === "#anahtar", "anahtar silinince üstteki uyarı çıkar (menüdeki nokta ile aynı kaynak)");
  await ofis.click('#panel-nav a[href="#anahtar"]');
  await ofis.fill("#ofis-parola", parola);
  await ofis.click("#anahtar-icerik button[type=submit]");
  await ofis.waitForSelector("#anahtar-icerik .bilgilendirme");
  check(true, "anahtar yeniden yazıldı");
  // ------------------------------------------------ T3a: teslim ve tahsilat, üretici kartı, cari
  const baskiYakala = () => ofis.evaluate(() => {
    window.__baski = [];
    window.print = () => {
      const alan = document.getElementById("fis-alan");
      window.__baski.push({ metin: alan.textContent, a4: alan.classList.contains("a4"), satir: alan.querySelectorAll("tr").length });
    };
  });
  const sonBaski = () => ofis.evaluate(() => window.__baski[window.__baski.length - 1] || null);
  const musteriBitir = async (ad, kgDeger, yag) => {
    await ofis.keyboard.press("F2");
    await ofis.waitForSelector("#yeni-form:not(.gizli)");
    await ofis.fill("#y-ad", ad);
    await ofis.fill("#y-kasa", "25");
    await ofis.fill("#y-kg", kgDeger);
    await ofis.click("#yeni-form button[type=submit]");
    await ofis.waitForSelector("#qr-panel:not(.gizli) canvas");
    const kod = ((await ofis.textContent("#qr-kod")).match(/Kod (\d+)/) || [])[1];
    await ofis.click("#qr-kapat");
    await ofis.click("#yeni-vazgec");
    const satir = ofis.locator("#tablo tr").filter({ hasText: kod });
    await baslatSatir(satir);
    await satir.locator("button", { hasText: /^Sıkımı bitir$/ }).waitFor();
    await satir.locator("button", { hasText: /^Sıkımı bitir$/ }).click();
    await ofis.click('#panel-nav a[href="#teslim"]');
    const t = ofis.locator("#biten-tablo tr").filter({ hasText: kod });
    await t.locator("button", { hasText: "Yağ yaz" }).click();
    await t.locator("input").first().fill(yag);
    await t.locator("button[type=submit]").click();
    await t.locator("button", { hasText: "Teslim et" }).waitFor();
    return { kod, satir: t };
  };
  // Kasa kapalıyken (varsayılan) menü ve adresler bugünkü gibi.
  check(await ofis.locator('#panel-nav a[href="#cari"]').count() === 0 && await ofis.locator('#panel-nav a[href="#ureticiler"]').count() === 0, "kasa kapalı: Üreticiler ve Cari hesaplar menüde yok");
  check((await ofis.textContent('#panel-nav a[href="#teslim"]')).includes("Teslim bekleyenler"), "kasa kapalı: menüde Teslim bekleyenler");
  await ofis.evaluate(() => {
    window.location.hash = "#cari";
  });
  await ofis.waitForFunction(() => document.documentElement.dataset.sayfa === "ozet");
  check(true, "kasa kapalı: #cari adresi Gösterge paneline düşer");
  // Ayarlar: tarife, hak yağı, kasayı aç (onay penceresi), teneke fiyatı.
  await ofis.click('#panel-nav a[href="#ayarlar"]');
  await ofis.waitForSelector("#kasa-ayar-kart #kasa-anahtar");
  await ofis.fill("#ucret-kg", "5");
  await ofis.fill("#hak-orani", "8");
  await ofis.click("#ayar-form button[type=submit]");
  await ofis.waitForFunction(() => document.getElementById("ucret-kg").value === "5" && document.activeElement !== document.getElementById("ucret-kg"));
  check((await ofis.getAttribute("#kasa-anahtar", "aria-pressed")) === "false", "Kasa ve cari (deneme) başta kapalı");
  await ofis.click("#kasa-anahtar");
  await ofis.waitForSelector(".panel-kasa-onay #kasa-onay-evet");
  check((await ofis.textContent(".panel-kasa-onay")).includes("Basılı yedeğiniz var mı?"), "açmadan önce onay penceresi (basılı yedek)");
  await ofis.click("#kasa-onay-evet");
  await ofis.waitForSelector('#panel-nav a[href="#cari"]');
  check((await ofis.textContent('#panel-nav a[href="#teslim"]')).includes("Teslim ve tahsilat"), "kasa açık: menüde Teslim ve tahsilat");
  check(await ofis.locator('#panel-nav a[href="#ureticiler"]').count() === 1, "kasa açık: MÜŞTERİ grubu (Üreticiler, Cari hesaplar)");
  await ofis.fill("#kasa-teneke", "100");
  await ofis.click(".panel-kasa-fiyat button[type=submit]");
  await ofis.waitForFunction(() => document.getElementById("kasa-teneke") && document.getElementById("kasa-teneke").value === "100" && document.activeElement !== document.getElementById("kasa-teneke"));
  // Teslim ekranı: nakit + veresiye
  const tk1 = await musteriBitir("Hasan Çelik", "850", "180");
  await tk1.satir.locator("button", { hasText: "Teslim et" }).click();
  await ofis.waitForSelector("#teslim-et-yazdir");
  await ofis.waitForFunction(() => /^#teslim\/\d+$/.test(location.hash) && document.documentElement.dataset.sayfa === "teslim-et");
  check((await ofis.textContent("#panel-baslik")).includes("Hasan Çelik"), "teslim ekranı: başlıkta sıra ve çözülmüş ad");
  check((await ofis.textContent("#panel-tarih")).includes("kod " + tk1.kod), "teslim ekranı: üst satırda kod");
  check(await ofis.isDisabled("#teslim-et-yazdir"), "üretici seçilmeden teslim düğmesi pasif");
  check(await ofis.locator('input[type=tel], input[id*="tel"]').filter({ visible: true }).count() === 0, "teslim ekranında telefon alanı yok");
  // e0cc40e: öneri yoksa seçici zaten açık gelir; kapalıysa aç.
  if ((await ofis.getAttribute("#teslim-uretici-degistir", "aria-expanded")) !== "true") {
    await ofis.click("#teslim-uretici-degistir");
  }
  await ofis.click("#teslim-yeni-uretici");
  check((await ofis.inputValue("#teslim-yeni-ad")) === "Hasan Çelik", "yeni üretici formu sıradaki adla dolar");
  await ofis.fill("#teslim-yeni-koy", "Yukarıköy");
  await ofis.click(".panel-uretici-secici form button[type=submit]");
  await ofis.waitForSelector(".panel-uretici-secili:not(.bos)");
  await ofis.fill("#teslim-teneke", "11");
  await ofis.fill("#teslim-kendi", "4");
  check((await ofis.textContent(".panel-kasa-dagitim")).includes("yağın tamamı dağıtıldı"), "11 × 16 lt + 4 lt = 180 lt dağıtıldı");
  await ofis.fill("#teslim-nakit", "3.000");
  await ofis.fill("#teslim-veresiye", "2.000");
  check(await ofis.isDisabled("#teslim-et-yazdir"), "ödenen + veresiye tutmazsa düğme pasif");
  await ofis.fill("#teslim-veresiye", "2.350");
  await ofis.waitForFunction(() => !document.getElementById("teslim-et-yazdir").disabled);
  const hesapMetni = await ofis.textContent(".panel-hesap");
  check(hesapMetni.includes("4.250 TL") && hesapMetni.includes("1.100 TL") && hesapMetni.includes("5.350 TL") && hesapMetni.includes("2.350 TL"), "hesap özeti: 4.250 + 1.100 = 5.350; cariye 2.350");
  await ofis.screenshot({ path: cikti + "/10-teslim-ve-tahsilat.png", fullPage: true });
  await baskiYakala();
  await ofis.click("#teslim-et-yazdir");
  await ofis.waitForFunction(() => location.hash === "#teslim");
  const fis = await sonBaski();
  check(fis && fis.metin.includes("Veresiye yazılan: 2.350 TL") && fis.metin.includes("Nakit alınan: 3.000 TL") && fis.metin.includes("Hasan Çelik"), "fişte tutarlar (bu bilgisayarda çözülmüş)");
  const ts1 = await db.prepare("SELECT id, teslim, uretici_id FROM sira WHERE kod = ?").bind(tk1.kod).first();
  const tc1 = await db.prepare("SELECT COUNT(*) AS n FROM cari_hareket WHERE sira_id = ? AND zaman = ?").bind(ts1.id, ts1.teslim).first();
  check(Boolean(ts1.teslim) && Boolean(ts1.uretici_id) && tc1.n === 3, "teslim + 3 cari satırı tek işlemde yazıldı");
  let dokum = "";
  for (const tb of ["uretici", "cari_hareket", "sira", "olay", "islem_kaydi"]) {
    dokum += JSON.stringify((await db.prepare("SELECT * FROM " + tb).all()).results);
  }
  check(!/Hasan|Çelik|Yukarıköy|235000|425000|300000|nakit/.test(dokum.replace(/"ad_sifreli":"[^"]*"/g, "")), "veritabanında ad, köy ve tutar düz yok");
  // Veresiye defteri → üretici kartı: hesap dökümünde 2.350 borçlu
  await ofis.click('#panel-nav a[href="#cari"]');
  await ofis.waitForSelector(".panel-kasa-tablo td.ad a");
  check((await ofis.textContent('.panel-rozet[data-rozet="borclu"]')).trim() === "1", "Veresiye defteri rozeti borçlu sayısını gösterir");
  check((await ofis.textContent(".panel-kasa-tablo tbody")).includes("2.350 borçlu"), "borçlular listesinde 2.350 borçlu");
  await ofis.click(".panel-kasa-tablo td.ad a");
  await ofis.waitForSelector(".panel-ekstre-tablo");
  const sonBakiye = async () => (await ofis.locator(".panel-ekstre-tablo tbody tr").last().locator("td").last().textContent()).trim();
  check(await sonBakiye() === "2.350 borçlu", "ekstrede 2.350 borçlu");
  check((await ofis.textContent(".panel-kart-borclu")).includes("2.350 TL borçlu"), "bakiye kartı: 2.350 TL borçlu");
  check(/\d\d\.\d\d/.test(await ofis.locator(".panel-ekstre-tablo td.tarih").first().textContent()), "ekstre tarihi gg.aa");
  // Tahsilat al (yanlış girildi) → yanlış yazılanı düzelt (ters kayıt)
  await ofis.click("#kart-tahsilat");
  await ofis.fill("#tahsilat-tutar", "500");
  await ofis.click(".panel-islemler-kart form button[type=submit]");
  await ofis.waitForFunction(() => [...document.querySelectorAll(".panel-ekstre-tablo tbody tr")].pop().textContent.includes("1.850 borçlu"));
  check(true, "tahsilat alınır: 1.850 borçlu");
  await ofis.click("#kart-duzeltme");
  await ofis.locator(".panel-ekstre-tablo tbody tr").last().locator("input[type=radio]").check();
  await ofis.fill("#duzeltme-sebep", "yanlış kişi");
  await ofis.click(".panel-duzeltme button[type=submit]");
  await ofis.waitForFunction(() => [...document.querySelectorAll(".panel-ekstre-tablo tbody tr")].pop().classList.contains("ters"));
  check(await sonBakiye() === "2.350 borçlu", "ters kayıttan sonra bakiye yine 2.350 borçlu");
  check((await ofis.locator(".panel-ekstre-tablo tbody tr.ters td.islem").textContent()).includes("(sebep: yanlış kişi)"), "ters kayıt satırı: Düzeltme … tersi (sebep)");
  check(await ofis.locator(".panel-ekstre-tablo tbody tr.ters td.islem").evaluate((e) => getComputedStyle(e).fontStyle) === "italic", "ters kayıt satırı italik");
  const duzOlay = await db.prepare("SELECT COUNT(*) AS n FROM olay WHERE kod = 'CARI_DUZELTME'").first();
  check(duzOlay.n === 1, "düzeltme olayı yazıldı (patrona uyarı)");
  await ofis.click('.panel-ekstre-suz button[data-filtre="duzeltmeler"]');
  check(await ofis.locator(".panel-ekstre-tablo tbody tr").count() === 2, "Düzeltmeler süzgeci: ters kayıt ve düzeltilen");
  await ofis.click('.panel-ekstre-suz button[data-filtre="hepsi"]');
  await ofis.fill("#uretici-not", "Kalan borcu hasat sonunda ödeyecek.");
  await ofis.click("#uretici-not-kaydet");
  await ofis.waitForFunction(() => document.getElementById("uretici-not") && document.getElementById("uretici-not").value.includes("hasat"));
  const notSatiri = await db.prepare("SELECT veri_sifreli FROM uretici").first();
  check(!notSatiri.veri_sifreli.includes("hasat"), "not şifreli kaydedildi");
  await ofis.screenshot({ path: cikti + "/11-uretici-karti.png", fullPage: true });
  await baskiYakala();
  await ofis.click("#kart-ekstre-58");
  const e58 = await sonBaski();
  check(e58 && !e58.a4 && e58.metin.includes("HESAP DÖKÜMÜ") && e58.metin.includes("2.350 borçlu"), "ekstre yazdır (58 mm)");
  await ofis.click("#kart-ekstre-a4");
  const eA4 = await sonBaski();
  check(eA4 && eA4.a4 && eA4.satir >= 6, "ekstre yazdır (A4): tablo");
  // İndirimle teslim → tarife altı uyarısı (sunucu denetler)
  const tk2 = await musteriBitir("", "800", "170");
  await tk2.satir.locator("button", { hasText: "Teslim et" }).click();
  await ofis.waitForSelector("#teslim-uretici-degistir");
  if ((await ofis.getAttribute("#teslim-uretici-degistir", "aria-expanded")) !== "true") {
    await ofis.click("#teslim-uretici-degistir");
  }
  await ofis.fill("#teslim-uretici-ara", "celik");
  await ofis.click(".panel-uretici-sec");
  await ofis.waitForSelector(".panel-uretici-secili:not(.bos)");
  await ofis.click("#teslim-indirim");
  await ofis.fill("#teslim-indirim-tl", "200");
  check(await ofis.isDisabled("#teslim-et-yazdir"), "indirim sebebi yazılmadan düğme pasif");
  await ofis.fill("#teslim-indirim-sebep", "eski müşteri");
  check(await ofis.locator(".panel-kasa-tarife.uyari").count() === 1 && (await ofis.textContent(".panel-kasa-tarife")).includes("4,75 TL/kg"), "indirim: sarı tarife altı uyarısı (4,75 TL/kg)");
  await ofis.click("#teslim-tamami-veresiye");
  await ofis.waitForFunction(() => !document.getElementById("teslim-et-yazdir").disabled);
  await ofis.click("#teslim-et-yazdir");
  await ofis.waitForFunction(() => location.hash === "#teslim");
  const tarife = await db.prepare("SELECT eski, yeni FROM olay WHERE kod = 'TARIFE_ALTI'").first();
  check(tarife && tarife.eski === 5 && tarife.yeni === 4.75, "TARIFE_ALTI olayı: 5 → 4,75 TL/kg");
  // ------------------------------------------------ T4a: kasa defteri, masraf, gün sonu
  check(await ofis.locator('#panel-nav a[href="#kasa"]').count() === 1 && await ofis.locator('#panel-nav a[href="#gunsonu"]').count() === 1, "kasa açık (goc-kasa var): menüde PARA grubu");
  check(await ofis.locator("#ust-masraf-gir").isVisible() && await ofis.locator("#ust-tahsilat-al").isVisible(), "üst şeritte Masraf gir ve Tahsilat al");
  await ofis.click('#panel-nav a[href="#kasa"]');
  await ofis.waitForSelector(".panel-kasa-hareketler tbody tr[data-kasa]");
  const kasaMetni = async () => ofis.textContent(".panel-kasa-hareketler tbody");
  const teslimSatiri = ofis.locator('.panel-kasa-hareketler tbody tr[data-kaynak="CARI"]').filter({ hasText: "otomatik (teslim)" });
  check(await teslimSatiri.count() === 1 && (await teslimSatiri.textContent()).includes("+3.000") && (await teslimSatiri.textContent()).includes("Hasan Çelik"), "teslimde nakit tahsilat kasaya kendiliğinden düştü (+3.000, otomatik)");
  check((await kasaMetni()).includes("Tahsilat düzeltmesi"), "ters kayıt kasada karşı satır (düzeltme)");
  check(await teslimSatiri.locator("button").count() === 0, "CARI satırında Düzelt / İptal yok");
  const kasaKayit = await db.prepare("SELECT COUNT(*) AS n FROM kasa_hareket WHERE kaynak = 'CARI'").first();
  check(kasaKayit.n === 3, "kasa_hareket: teslim tahsilatı + elle tahsilat + karşı satır (3 CARI)");
  // Hızlı masraf
  await ofis.click('.panel-hizli-masraf button[data-deger="mazot"]');
  await ofis.fill("#kasa-masraf-tutar", "1.800");
  await ofis.click('.panel-hizli-masraf .sekiller button[data-deger="nakit"]');
  await ofis.fill("#kasa-masraf-not", "jeneratör");
  await ofis.click("#kasa-masraf-kaydet");
  await ofis.waitForFunction(() => [...document.querySelectorAll('.panel-kasa-hareketler tbody tr[data-kaynak="MASRAF"]')].some((tr) => tr.textContent.includes("jeneratör")));
  const masrafSatiri = ofis.locator('.panel-kasa-hareketler tbody tr[data-kaynak="MASRAF"]').filter({ hasText: "jeneratör" });
  check((await masrafSatiri.textContent()).includes("Mazot") && (await masrafSatiri.textContent()).includes("−1.800"), "masraf gir → kasada görünür (Mazot · jeneratör −1.800)");
  check((await ofis.textContent("#kasa-kart-cikan")).includes("mazot 1.800"), "Bugün çıkan kartında kategori dağılımı");
  check((await ofis.textContent("#kasa-kart-giren")).includes("nakit 3.500"), "Bugün giren kartında ödeme şekli dağılımı (nakit 3.000 + 500)");
  await ofis.click('.panel-kasa-suz button[data-filtre="masraflar"]');
  check(await ofis.locator(".panel-kasa-hareketler tbody tr[data-kasa]").count() === 1, "Masraflar süzgeci yalnız masrafı gösterir");
  await ofis.click('.panel-kasa-suz button[data-filtre="hepsi"]');
  const masrafDb = await db.prepare("SELECT veri_sifreli, kaynak, gun FROM kasa_hareket WHERE kaynak = 'MASRAF'").first();
  check(masrafDb && !/jeneratör|mazot|180000/i.test(masrafDb.veri_sifreli) && /^\d{4}-\d{2}-\d{2}$/.test(masrafDb.gun), "masraf şifreli (tutar, kategori, not düz değil)");
  await ofis.screenshot({ path: cikti + "/12-kasa.png", fullPage: true });
  // Masraflar sayfası
  await ofis.evaluate(() => { window.location.hash = "#masraflar"; });
  await ofis.waitForSelector("#masraf-toplam");
  check((await ofis.textContent("#masraf-toplam")).includes("1.800 TL") && (await ofis.textContent(".panel-masraf-kategori")).includes("Mazot"), "Masraflar: bu hafta toplam ve kategori");
  // Gösterge paneli kartı
  await ofis.click('#panel-nav a[href="#ozet"]');
  // Gösterge kasa verisini yazımdan sonra yeniden çeker (eski çizim bir an görünebilir).
  await ofis.waitForFunction(() => {
    const k = document.querySelector("#ozet-kasa-net .panel-ozet-deger");
    return k && k.textContent === "1.200 TL";
  });
  const netMetni = await ofis.textContent("#ozet-kasa-net");
  // YD17.4 (P4): kart "Çekmecedeki nakit" ve "Kart" ayrı satır; altta Alınan · Masraf · Net (alınan − masraf).
  check(
    netMetni.includes("Bugünkü nakit") &&
      netMetni.includes("1.200 TL") &&
      netMetni.includes("Kart: 0 TL") &&
      netMetni.includes("Alınan: 3.000 TL") &&
      netMetni.includes("Masraf: 1.800 TL") &&
      netMetni.includes("Net (alınan − masraf): 1.200 TL") &&
      (await ofis.locator(".panel-kasa-son tbody tr").count()) >= 3,
    "Gösterge (dünden kalan yazılmadı): Bugünkü nakit 1.200 TL · Kart: 0 TL · Alınan 3.000 · Masraf 1.800 · Net 1.200 ve son hareketler: " + netMetni
  );
  // Gün sonu: ilk kapanış (açılış devri), fark ve fiş
  check((await ofis.textContent('#panel-nav a[href="#gunsonu"] .panel-rozet')).trim() === "açık", "Gün sonu rozeti: açık");
  await ofis.click('#panel-nav a[href="#gunsonu"]');
  await ofis.waitForSelector("#gunsonu-acilis");
  check(await ofis.isDisabled("#gunsonu-kapat"), "açılış devri ve sayım yazılmadan kapatılamaz");
  await ofis.fill("#gunsonu-acilis", "4.000");
  await ofis.waitForFunction(() => document.getElementById("gunsonu-beklenen").textContent === "5.200 TL");
  check(true, "beklenen = açılış 4.000 + nakit giriş 3.500 − nakit çıkış 2.300 (masraf + düzeltme) = 5.200");
  await ofis.fill("#gunsonu-sayilan", "5.150");
  await ofis.fill("#gunsonu-kart", "0");
  await ofis.fill("#gunsonu-havale", "0");
  await ofis.waitForFunction(() => document.querySelector("#gunsonu-fark strong").textContent === "−50 TL");
  check(await ofis.isDisabled("#gunsonu-kapat"), "fark var, not yok: kapatılamaz");
  await ofis.fill("#gunsonu-not", "50 TL bozuk para eksik, yarın kontrol");
  await ofis.waitForFunction(() => !document.getElementById("gunsonu-kapat").disabled);
  await ofis.screenshot({ path: cikti + "/13-gun-sonu.png", fullPage: true });
  await baskiYakala();
  await ofis.click("#gunsonu-kapat");
  await ofis.waitForSelector("#gunsonu-kapali");
  const gsFis = await sonBaski();
  check(gsFis && !gsFis.a4 && gsFis.metin.includes("GÜN SONU") && gsFis.metin.includes("−50 TL") && gsFis.metin.includes("Dünden kalan para: 4.000 TL"), "gün sonu kapat → 58 mm fiş (fark −50 TL)");
  const kapanis = await db.prepare("SELECT gun, surum, veri_sifreli FROM gun_kapanis").all();
  check(kapanis.results.length === 1 && kapanis.results[0].surum === 1 && !/515000|520000|bozuk|-5000/.test(kapanis.results[0].veri_sifreli), "kapanış tek satır, şifreli");
  check((await ofis.textContent(".panel-son-kapanislar")).includes("fark −50"), "Son kapanışlar listesinde fark");
  await ofis.click("#gunsonu-a4");
  const gsA4 = await sonBaski();
  check(gsA4 && gsA4.a4 && gsA4.satir >= 8, "gün sonu A4 yazdır");
  check(await ofis.locator('#panel-nav a[href="#gunsonu"] .panel-rozet.gizli').count() === 1, "kapandıktan sonra rozet gizli");
  // Yeniden kapat: onay ister, KAPANIS_DEGISTI
  await ofis.fill("#gunsonu-sayilan", "5.200");
  await ofis.click("#gunsonu-kapat");
  await ofis.waitForSelector("#gunsonu-onay");
  check((await db.prepare("SELECT COUNT(*) AS n FROM olay WHERE kod = 'KAPANIS_DEGISTI'").first()).n === 0, "onaysız yeniden kapanış yazılmaz");
  await ofis.click("#gunsonu-kapat");
  await ofis.waitForFunction(() => /2\. kez/.test((document.getElementById("gunsonu-kapali") || {}).textContent || ""));
  check((await db.prepare("SELECT COUNT(*) AS n FROM olay WHERE kod = 'KAPANIS_DEGISTI'").first()).n === 1, "yeniden kapanış → KAPANIS_DEGISTI (patrona uyarı)");
  // Kapanmış günde masraf iptali: önce uyarı, sonra iptal → KASA_SILINDI
  await ofis.click('#panel-nav a[href="#kasa"]');
  await ofis.waitForSelector("#kasa-kapali-bant");
  await masrafSatiri.locator("button[data-iptal]").click();
  await ofis.fill("#kasa-iptal-sebep", "yanlış girildi");
  await ofis.click("#kasa-iptal-kaydet");
  await ofis.waitForSelector("#kasa-kapali-uyari");
  check((await db.prepare("SELECT COUNT(*) AS n FROM kasa_hareket WHERE iptal = 1").first()).n === 0, "kapanmış günde ilk dokunuş yalnız uyarır");
  await ofis.click("#kasa-iptal-kaydet");
  await ofis.waitForFunction(() => [...document.querySelectorAll('.panel-kasa-hareketler tbody tr.iptal[data-kaynak="MASRAF"]')].some((tr) => tr.textContent.includes("yanlış girildi")));
  check((await db.prepare("SELECT COUNT(*) AS n FROM olay WHERE kod = 'KASA_SILINDI'").first()).n === 1, "masraf iptali → KASA_SILINDI (patrona uyarı); satır silinmedi");
  check((await ofis.textContent("#kasa-kart-cikan")).includes("0 TL") || !(await ofis.textContent("#kasa-kart-cikan")).includes("mazot"), "iptal edilen masraf toplama girmez");
  // Üst şerit: Masraf gir ve Tahsilat al
  await ofis.click('#panel-nav a[href="#ozet"]');
  await ofis.click("#ust-masraf-gir");
  await ofis.waitForFunction(() => location.hash === "#kasa" && document.activeElement && document.activeElement.id === "kasa-masraf-tutar");
  check(true, "− Masraf gir: Kasa açılır, tutar alanı odakta");
  await ofis.click("#ust-tahsilat-al");
  await ofis.waitForSelector("#tahsilat-secim-bant");
  await ofis.locator('.panel-kasa-tablo a[href^="#uretici/"]').first().click();
  await ofis.waitForSelector("#tahsilat-tutar");
  check(await ofis.locator("#tahsilat-tutar").isVisible(), "₺ Tahsilat al: üretici seçilince tahsilat formu açık gelir");
  // YD36: eski görünümde kasa açıkken "Teslim et" parasız teslim etmez, yeni görünümün tahsilat ekranını açar.
  const tk3 = await musteriBitir("", "300", "60");
  await hav.goto(SITE + "/yaghane/havuzcu.html");
  const havSatir = hav.locator("#biten .satir").filter({ hasText: tk3.kod });
  await havSatir.waitFor();
  check((await havSatir.innerText()).includes("Teslim ofiste") && (await havSatir.locator("button", { hasText: "Teslim et" }).count()) === 0, "kasa açık: havuzcuda Teslim et yok, 'Teslim ofiste' yazar");
  await ofis.goto(SITE + "/yaghane/ofis.html?gorunum=eski");
  await ofis.waitForSelector("#biten-tablo tr", { state: "attached" });
  await ofis.evaluate(() => {
    document.getElementById("bitenler").open = true;
  });
  check(await ofis.locator("#ust-masraf-gir, #ust-tahsilat-al, #ozet-kasa").count() === 0, "eski görünümde kasa kısayolları ve kartı yok");
  await ofis.locator("#biten-tablo tr").filter({ hasText: tk3.kod }).locator("button", { hasText: "Teslim et" }).click();
  await ofis.waitForSelector("#teslim-et-yazdir");
  const ts3 = await db.prepare("SELECT id, teslim FROM sira WHERE kod = ?").bind(tk3.kod).first();
  check(!ts3.teslim && (await ofis.evaluate(() => location.hash)) === "#teslim/" + ts3.id, "eski görünümde kasa açıkken teslim tahsilat ekranına gider");
  // Kasa kapalı: yeni görünümde de teslim bugünkü gibi.
  await ofis.goto(SITE + "/yaghane/ofis.html?gorunum=yeni#ayarlar");
  await ofis.waitForSelector("#kasa-anahtar[aria-pressed=true]");
  await ofis.click("#kasa-anahtar");
  await ofis.waitForFunction(() => !document.querySelector('#panel-nav a[href="#cari"]'));
  check((await ofis.textContent('#panel-nav a[href="#teslim"]')).includes("Teslim bekleyenler"), "kasa kapatılınca menü eski hâline döner");
  check(await ofis.locator('#panel-nav a[href="#kasa"]').count() === 0 && !(await ofis.locator("#ust-masraf-gir").isVisible()) && !(await ofis.locator("#ust-tahsilat-al").isVisible()), "kasa kapalı: PARA grubu ve kısayollar yok");
  check(await ofis.locator("#ozet-kasa.gizli").count() === 1, "kasa kapalı: göstergede kasa kartı yok");
  const tk4 = await musteriBitir("", "200", "40");
  await tk4.satir.locator("button", { hasText: "Teslim et" }).click();
  await ofis.waitForFunction((kod) => {
    const satir = [...document.querySelectorAll("#biten-tablo tr")].find((tr) => tr.textContent.includes(kod));
    return satir && satir.querySelector(".durum.teslim");
  }, tk4.kod);
  check(await ofis.evaluate(() => location.hash) === "#teslim", "kasa kapalı: Teslim et tahsilat ekranı açmadan teslim eder");

  // Eski görünüme dönüş
  await ofis.goto(SITE + "/yaghane/ofis.html?gorunum=eski");
  await ofis.waitForSelector("#tablo tr");
  check(await ofis.locator("#panel-nav").count() === 0 && await ofis.locator(".marka-cubuk").isVisible(), "?gorunum=eski eski görünüme döndürür");
  check(await ofis.evaluate(() => localStorage.getItem("zd_gorunum")) === "eski", "seçim tarayıcıda saklanır (zd_gorunum)");
  check((await ofis.textContent("#gorunum-dugme")).includes("kapalı"), "Kullanım kartında görünüm düğmesi kapalı görünür");
  check(await ofis.locator("#saha-ekran, #saha-oneri, #saha-ust-dugme").count() === 0, "eski görünümde saha modu öğeleri yok");

  // ------------------------------------------------ T15: tablet saha modu (1024×768, 768×1024, 390×844 ve çevrimdışı kuyruk)
  const sahaCtx = await tarayici.newContext({ viewport: { width: 1024, height: 768 }, hasTouch: true, locale: "tr-TR", timezoneId: "Europe/Istanbul" });
  const sahaSayfa = await sahaCtx.newPage();
  izle(sahaSayfa, "saha");
  await sahaSayfa.goto(SITE + "/yaghane/");
  await sahaSayfa.fill("#ad", "ofis1");
  await sahaSayfa.fill("#sifre", "ofis-sifresi-1");
  await sahaSayfa.click("#gir");
  await sahaSayfa.waitForURL("**/yaghane/ofis.html");
  // YD17.1 (K6): Büyük düğmeli ekran tercihi kaydedilmemiş cihazda varsayılan açık; öneri şeridi artık gerekmez.
  check(await sahaSayfa.evaluate(() => localStorage.getItem("zd_saha_modu")) === null, "ilk girişte zd_saha_modu boş");
  await sahaSayfa.goto(SITE + "/yaghane/ofis.html?gorunum=yeni");
  await sahaSayfa.waitForSelector("#saha-ekran .panel-saha-kartlar");
  check(await sahaSayfa.evaluate(() => document.documentElement.classList.contains("saha-modu")), "ilk girişte (zd_saha_modu boş) Büyük düğmeli ekran açık gelir");
  check(await sahaSayfa.locator("#saha-oneri").count() === 0, "Büyük düğmeli ekran açıkken öneri şeridi yok");
  // Üst düğmeyle kapat: zd_saha_modu=0 saklanır, olağan görünüm gelir.
  await sahaSayfa.click("#saha-ust-dugme");
  await sahaSayfa.waitForURL(/[?&]saha=0/);
  await sahaSayfa.waitForSelector("html.panel-hazir #panel-nav a");
  check(await sahaSayfa.evaluate(() => localStorage.getItem("zd_saha_modu")) === "0", "kapatınca zd_saha_modu=0 saklanır");
  check(
    await sahaSayfa.evaluate(() => !document.documentElement.classList.contains("saha-modu")) && await sahaSayfa.locator("#saha-ekran").count() === 0,
    "kapatınca olağan görünüm gelir (Büyük düğmeli ekran yok)"
  );
  // Yeniden aç ve 1024×768'de kaydırmasız 3 ana kartı ölç.
  await sahaSayfa.click("#saha-ust-dugme");
  await sahaSayfa.waitForURL(/[?&]saha=1/);
  await sahaSayfa.waitForSelector("#saha-ekran .panel-saha-kartlar");
  check(await sahaSayfa.evaluate(() => localStorage.getItem("zd_saha_modu")) === "1", "yeniden açınca zd_saha_modu=1 saklanır");
  const kartOlcum = await sahaSayfa.evaluate(() => {
    const kartlar = [...document.querySelectorAll("#saha-ekran .panel-saha-kart")];
    return { sayi: kartlar.length, enAlt: Math.max(...kartlar.map((k) => k.getBoundingClientRect().bottom)) };
  });
  check(kartOlcum.sayi === 3 && kartOlcum.enAlt <= 768, "1024×768'de 3 ana kart kaydırmadan görünür: alt=" + Math.round(kartOlcum.enAlt));
  // YD17.3 (H1): Büyük düğmeli ekranda günlük iş sayfalarında üst sırada #yeni-ac görünür, yönetim sayfasında gizli.
  await sahaSayfa.evaluate(() => { window.location.hash = "#sira"; });
  await sahaSayfa.waitForFunction(() => document.documentElement.dataset.sayfa === "sira");
  check(await sahaSayfa.locator("#yeni-ac").isVisible(), "H1: büyük düğmeli ekranda Canlı sıra üst sırasında + Yeni müşteri görünür");
  await sahaSayfa.evaluate(() => { window.location.hash = "#ayarlar"; });
  await sahaSayfa.waitForFunction(() => document.documentElement.dataset.sayfa === "ayarlar");
  check(!(await sahaSayfa.locator("#yeni-ac").isVisible()), "H1: büyük düğmeli ekranda Ayarlar sayfasında + Yeni müşteri gizli");
  await sahaSayfa.evaluate(() => { window.location.hash = "#ozet"; });
  await sahaSayfa.waitForFunction(() => document.documentElement.dataset.sayfa === "ozet");
  // 768×1024'te başlat → bitir → yağ yaz → teslim ve ≥ 52 px / ≥ 62 px ölçüm.
  await sahaSayfa.setViewportSize({ width: 768, height: 1024 });
  await sahaSayfa.click("#saha-yeni-musteri");
  await sahaSayfa.fill("#y-kasa", "5");
  await sahaSayfa.fill("#y-kg", "350");
  await sahaSayfa.click("#yeni-form button[type=submit]");
  await sahaSayfa.waitForSelector("#qr-kapat");
  await sahaSayfa.click("#qr-kapat");
  await sahaSayfa.waitForSelector("#saha-siradaki-baslat");
  const olcu768 = await sahaSayfa.evaluate(() => ({
    dugme: document.getElementById("saha-siradaki-baslat").getBoundingClientRect().height,
    satir: document.querySelector(".panel-saha-satir").getBoundingClientRect().height,
  }));
  check(olcu768.dugme >= 52 && olcu768.satir >= 62, "768×1024: düğme ≥ 52 px (" + Math.round(olcu768.dugme) + "), satır ≥ 62 px (" + Math.round(olcu768.satir) + ")");
  await sahaSayfa.click("#saha-siradaki-baslat");
  await sahaSayfa.waitForSelector("#saha-hatta-bitti");
  await sahaSayfa.click("#saha-hatta-bitti");
  await sahaSayfa.waitForSelector("#biten-tablo form input");
  await sahaSayfa.fill("#biten-tablo form input:first-of-type", "75");
  await sahaSayfa.click("#biten-tablo form button[type=submit]");
  await sahaSayfa.goto(SITE + "/yaghane/ofis.html?gorunum=yeni&saha=1#ozet");
  await sahaSayfa.waitForSelector("#saha-teslim-et");
  // 390×844'te teslim et ve ≥ 52 px ölçüm.
  await sahaSayfa.setViewportSize({ width: 390, height: 844 });
  const olcu390 = await sahaSayfa.evaluate(() => document.getElementById("saha-teslim-et").getBoundingClientRect().height);
  check(olcu390 >= 52, "390×844: teslim düğmesi ≥ 52 px (" + Math.round(olcu390) + ")");
  const teslimOnce = await sahaSayfa.evaluate(() => {
    const kart = document.querySelector('[data-saha-kart="teslim"]');
    const etiket = (kart.querySelector(".panel-saha-etiket").textContent || "").trim();
    const baslik = (kart.querySelector(".panel-saha-baslik").textContent || "").trim();
    const alt = (kart.querySelector(".panel-saha-alt").textContent || "").trim();
    // YD18.3 (Ç3b): 390×844'te #saha-teslim-et tıklanırken sayfa aşağı kayar; düzen kayması belge-göreli (top + scrollY) ölçülür.
    const ustTop = Math.round(document.querySelector(".panel-ust").getBoundingClientRect().top + window.scrollY);
    const m = /(\d+)/.exec(etiket);
    return { baslik, alt, ustTop, sayi: m ? Number(m[1]) : 0 };
  });
  check(teslimOnce.alt.includes("Kod "), "H2: Teslim bekleyen kartında kod görünür: " + teslimOnce.alt);
  await sahaSayfa.click("#saha-teslim-et");
  await sahaSayfa.waitForFunction((once) => {
    const kart = document.querySelector('[data-saha-kart="teslim"]');
    if (!kart) {
      return false;
    }
    const etiket = (kart.querySelector(".panel-saha-etiket").textContent || "").trim();
    const baslik = (kart.querySelector(".panel-saha-baslik").textContent || "").trim();
    const m = /(\d+)/.exec(etiket);
    const yeniSayi = m ? Number(m[1]) : 0;
    return baslik !== once.baslik && yeniSayi === once.sayi - 1;
  }, teslimOnce);
  // YD17.3 (H5): teslim bildirimi sabit üst alanda tek satır ("Sıra N teslim edildi · Geri al"), üst düğmeler kaymaz.
  const h5Olcum = await sahaSayfa.evaluate(() => {
    const m = document.getElementById("mesajlar");
    const ust = document.querySelector(".panel-ust");
    return {
      metin: (m ? m.textContent : "").trim(),
      ustTop: Math.round(ust.getBoundingClientRect().top + window.scrollY),
      mesajH: Math.round(m.getBoundingClientRect().height),
    };
  });
  check(
    h5Olcum.metin.includes("teslim edildi") && h5Olcum.metin.includes("Geri al") && h5Olcum.ustTop === teslimOnce.ustTop && h5Olcum.mesajH <= 46,
    "H5: tek satır teslim bildirimi ve 0 kayma: " + JSON.stringify(h5Olcum)
  );
  check(true, "390×844: teslim edilen kayıt (" + teslimOnce.baslik + ") Teslim bekleyen kartından çıktı");
  // Çevrimdışı kayıt → bağlantı gelince tek gönderim (op_id).
  await sahaSayfa.click("#saha-yeni-musteri");
  await sahaSayfa.fill("#y-kasa", "4");
  await sahaSayfa.fill("#y-kg", "280");
  await sahaSayfa.click("#yeni-form button[type=submit]");
  await sahaSayfa.waitForSelector("#qr-kapat");
  await sahaSayfa.click("#qr-kapat");
  await sahaSayfa.waitForSelector("#saha-siradaki-baslat");
  await sahaCtx.setOffline(true);
  await sahaSayfa.evaluate(() => window.dispatchEvent(new Event("offline")));
  await sahaSayfa.click("#saha-siradaki-baslat");
  await sahaSayfa.waitForFunction(() => (document.getElementById("saha-rozet").textContent || "").includes("1 kayıt gönderilmeyi bekliyor"));
  check(true, "saha modu çevrimdışı: rozette 1 kayıt gönderilmeyi bekliyor");
  await sahaCtx.setOffline(false);
  await sahaSayfa.evaluate(() => window.dispatchEvent(new Event("online")));
  await sahaSayfa.waitForFunction(() => (document.getElementById("saha-rozet").textContent || "").trim() === "● Çevrimiçi", null, { timeout: 8000 });
  check(true, "saha modu bağlantı gelince otomatik tek gönderim");
  await sahaCtx.close();

  // ------------------------------------------------ YD5: v6 yeni panel düzeni (Günlük iş) ve v6 TV
  await ofis.goto(SITE + "/yaghane/ofis.html?gorunum=yeni#ozet");
  await ofis.waitForSelector("html.yeni-panel.v6.panel-hazir #panel-nav a");
  await ofis.waitForFunction(() => document.documentElement.dataset.sayfa === "ozet");
  const v6Kartlar = await ofis.evaluate(() => [...document.querySelectorAll("#v6-ust-kartlar > article")].map((a) => a.id));
  esit(v6Kartlar, ["v6-kart-sira", "v6-kart-uretim", "v6-kart-kasa"], "v6 gösterge: üç üst kart");
  await ofis.waitForFunction(() => (document.querySelector("#v6-kart-sira .v6-ust-deger") || {}).textContent);
  check((await ofis.textContent("#v6-kart-sira .v6-ust-deger")).includes("kişi bekliyor"), "v6 sıra kartı gerçek veriyle");
  // YD19.2: Hat durumu yalnız işlenen ya da sırada biri varken görünür.
  const hatDolu = await ofis.evaluate(() => Boolean(document.querySelector("#ozet-hat .panel-hat-simdi, #ozet-hat .panel-siradaki")));
  check(await ofis.locator("#ozet-hat").isVisible() === hatDolu && await ofis.locator("#v6-bekleyenler").isVisible() && await ofis.locator("#ozet-hafta").isVisible() && await ofis.locator("#v6-ozet-alt").isVisible(), "v6 gösterge: hat durumu (doluysa), bekleyenler, son 7 gün ve alt ızgara görünür");
  const v6Gruplar = await ofis.evaluate(() => [...document.querySelectorAll("#panel-nav .panel-grup")].map((p) => p.textContent));
  const v6Sira = ["Günlük iş", "Para", "Müşteri ve stok", "Rapor ve işletme", "Yönetim"];
  check(v6Gruplar.every((g, i) => i === 0 || v6Sira.indexOf(g) > v6Sira.indexOf(v6Gruplar[i - 1])) && v6Gruplar[0] === "Günlük iş", "v6 menü grupları sırası: " + v6Gruplar.join(", "));
  check(await ofis.locator("#v6-ara-satir #ara").isVisible(), "v6 arama satırı mevcut #ara kutusu");
  check(await ofis.evaluate(() => [...document.querySelectorAll("[style]")].filter((e) => e.getAttribute("style").trim() !== "").length) === 0, "v6 sayfasında satır içi stil yok");
  await ofis.click('#panel-nav a[href="#ayarlar"]');
  await ofis.waitForFunction(() => document.documentElement.dataset.sayfa === "ayarlar");
  check(!(await ofis.locator("#yeni-ac").isVisible()) && await ofis.locator("#saha-ust-dugme").isVisible() && !(await ofis.locator("#v6-ara-satir").isVisible()), "yönetim sayfasında üst barda yalnız Saha modu");
  await ofis.click('#panel-nav a[href="#ozet"]');
  await ofis.waitForFunction(() => document.documentElement.dataset.sayfa === "ozet");
  await ofis.locator("body").click({ position: { x: 900, y: 860 } });
  await ofis.keyboard.press("F2");
  await ofis.waitForSelector("html.v6-yeni-acik #yeni-form:not(.gizli)");
  check((await ofis.textContent("#panel-baslik")).trim() === "Yeni müşteri" && await ofis.getAttribute('#panel-nav a[data-oge="yeni"]', "aria-current") === "page", "v6 yeni müşteri: başlık ve menü seçili");
  // YD40: Girişler solda doğal sırada kalır, net özet sağdadır.
  check(!(await ofis.locator("#tablo").isVisible()), "v6 yeni müşteri: sıra tablosu gizli");
  // Odak, F2'nin ardından gelen işlerden sonra ölçülür (anlık ölçüm yarışa açık).
  await ofis.waitForFunction(() => document.activeElement && document.activeElement.id === "y-ad", null, { timeout: 3000 }).catch(() => null);
  const yerlesim = await ofis.evaluate(() => {
    const alanlar = [["isim", "#y-ad"], ["nasıl geldi", "#yeni-form .kap-sec"], ["sayı", "#y-kasa"], ["kilo", "#y-kg"], ["net", "#v6-yeni-onizleme"], ["ek bilgi", "#y-ek-bilgi"]].map(([ad, sec]) => {
      const e = document.querySelector(sec);
      const r = e && e.offsetParent !== null ? e.getBoundingClientRect() : null;
      return { ad, ust: r ? Math.round(r.top) : null, sol: r ? Math.round(r.left) : null };
    });
    const brut = document.getElementById("yk-brut");
    const ek = document.getElementById("y-ek-bilgi");
    return { alanlar, yukseklik: window.innerHeight, odak: document.activeElement ? document.activeElement.id : "", brutGorunur: Boolean(brut && brut.offsetParent !== null), ekAcik: Boolean(ek && ek.open) };
  });
  const girisler = yerlesim.alanlar.filter(a => a.ad !== "net");
  const ozetKonum = yerlesim.alanlar.find(a => a.ad === "net");
  const ustler = girisler.map((a) => a.ust);
  check(ozetKonum.ust !== null && ozetKonum.sol > girisler[0].sol && ozetKonum.ust <= girisler[0].ust, "Masaüstünde net özeti sağ üst sütunda");
  check(ustler.every((u) => u !== null) && ustler.every((u, i) => i === 0 || u > ustler[i - 1] || (girisler[i].ad === "kilo" && u === ustler[i - 1])), "masaüstünde alanlar yukarıdan aşağı doğal sırada: " + JSON.stringify(yerlesim.alanlar));
  check(girisler.every((a) => a.ad === "kilo" || a.sol !== null && Math.abs(a.sol - yerlesim.alanlar[0].sol) <= 4), "masaüstünde giriş sütununda alanlar aynı hizada: " + JSON.stringify(yerlesim.alanlar.map((a) => a.sol)));
  check(yerlesim.alanlar[0].ust < yerlesim.yukseklik / 2 && yerlesim.odak === "y-ad", "isim kutusu en üstte, ekranın üst yarısında ve odakta (" + yerlesim.alanlar[0].ust + " / " + yerlesim.yukseklik + ")");
  check(!yerlesim.brutGorunur, "brüt / dara alanları yalnız Araçla tartılacak seçilince açılır");
  check(!yerlesim.ekAcik, "YD46: telefon, SMS ve QR açıklaması Ek bilgi altında kapalı başlar");
  await ofis.fill("#y-kg", "850");
  await ofis.waitForFunction(() => document.getElementById("v6-yeni-net").textContent === "850 kg");
  // YD17.1 (K5): "Verilecek sıra #N" satırı kaldırıldı (her seferinde yanlıştı); önizlemede artık yok.
  check(await ofis.locator("#v6-yeni-sira").count() === 0, "verilecek sıra önizlemesi kaldırıldı (K5)");
  await ofis.screenshot({ path: cikti + "/v6-02-yeni-musteri.png", fullPage: true });
  await ofis.fill("#y-kg", "");
  await ofis.click("#yeni-vazgec");
  await ofis.waitForFunction(() => !document.documentElement.classList.contains("v6-yeni-acik"));
  check(await ofis.locator("#tablo").isVisible() && (await ofis.textContent("#panel-baslik")).trim() === "Canlı sıra", "form kapanınca Canlı sıra geri gelir");
  await ofis.click('#panel-nav a[href="#teslim"]');
  await ofis.waitForFunction(() => document.documentElement.dataset.sayfa === "teslim");
  check(await ofis.locator("#v6-teslim-kartlar").isVisible() && await ofis.locator("#v6-teslim-kartlar > article").count() === 3 && !(await ofis.locator("#v6-bitenler-ust").isVisible()), "v6 teslim: üç özet kartı");
  await ofis.screenshot({ path: cikti + "/v6-04-teslim.png", fullPage: true });
  await ofis.click('#panel-nav a[href="#bitenler"]');
  await ofis.waitForFunction(() => document.documentElement.dataset.sayfa === "bitenler");
  check(await ofis.locator("#v6-bitenler-kartlar > article").count() === 4 && !(await ofis.locator("#v6-teslim-ust").isVisible()), "v6 bitenler: dört özet kartı");
  await ofis.click('#v6-bitenler-cipler .v6-cip[data-suzgec="iptal"]');
  check(await ofis.evaluate(() => document.documentElement.dataset.v6Suzgec) === "iptal", "bitenler süzgeci yalnız görünüm özniteliği");
  const gorunenSatir = await ofis.evaluate(() => [...document.querySelectorAll("#biten-tablo tr")].filter((tr) => tr.offsetParent !== null && !tr.querySelector(".durum.iptal")).length);
  check(gorunenSatir === 0, "İptal süzgecinde yalnız iptal satırları: " + gorunenSatir);
  await ofis.click('#v6-bitenler-cipler .v6-cip[data-suzgec=""]');
  await ofis.screenshot({ path: cikti + "/v6-05-bitenler.png", fullPage: true });

  // ------------------------------------------------ YD6: v6 para ve stok (gün sonu, kasa, stok, raporlar)
  // Önceki bölüm kasayı kapattı; YD6 ekranları için yeniden aç (onay penceresiyle).
  await ofis.click('#panel-nav a[href="#ayarlar"]');
  await ofis.waitForSelector("#kasa-ayar-kart #kasa-anahtar");
  if ((await ofis.getAttribute("#kasa-anahtar", "aria-pressed")) !== "true") {
    await ofis.click("#kasa-anahtar");
    await ofis.waitForSelector(".panel-kasa-onay #kasa-onay-evet");
    await ofis.click("#kasa-onay-evet");
  }
  await ofis.waitForSelector('#panel-nav a[href="#gunsonu"]');
  // YD17.3 (H7): Kasa'ya girmeden doğrudan Bitenler'e geçince Kapanan tahsilat kasayı kendisi okuyup TL gösterir.
  await ofis.click('#panel-nav a[href="#bitenler"]');
  await ofis.waitForFunction(() => document.documentElement.dataset.sayfa === "bitenler");
  await ofis.waitForFunction(() => {
    const el = document.querySelector("#v6-kart-biten-tahsilat .v6-ozet-deger");
    return el && /TL$/.test(el.textContent || "");
  }, null, { timeout: 8000 });
  check(
    !((await ofis.textContent("#v6-kart-biten-tahsilat")) || "").includes("kasa defteri kapalı ya da okunamadı"),
    "H7: Bitenler kasayı kendisi okur ve Kapanan tahsilatı doldurur"
  );
  await ofis.click('#panel-nav a[href="#gunsonu"]');
  await ofis.waitForSelector("#v6-gunsonu-kartlar > article");
  check(await ofis.locator("#v6-gunsonu-kartlar > article").count() === 4 && await ofis.locator("#v6-gunsonu-serit .v6-serit-oge").count() === 4, "v6 gün sonu: dört kart ve dört öğeli kontrol şeridi");
  // YD17.4 (P2): Bugün veresiye (cari) kutusu 5 satırlı (toplam hesap, peşin, veresiye yazılan, eski borçtan toplanan, arttı/azaldı/değişmedi).
  const gsCariMetni = (await ofis.textContent("#v6-gs-cari")) || "";
  check(
    (await ofis.locator("#v6-gs-cari .v6-kart-satir").count()) === 5 &&
      gsCariMetni.includes("Bugünkü toplam hesap") &&
      gsCariMetni.includes("Peşin alınan") &&
      gsCariMetni.includes("Veresiye yazılan") &&
      gsCariMetni.includes("Eski borçtan toplanan") &&
      /Veresiye (arttı|azaldı|değişmedi)/.test(gsCariMetni),
    "P2: Gün sonu veresiye kutusu beş satırlı: " + gsCariMetni
  );
  const gsKolon = await ofis.evaluate(() => [".panel-gunsonu-beklenen", ".panel-gunsonu-sayim"].map((s) => document.querySelector(s).getBoundingClientRect().left));
  check(gsKolon[1] > gsKolon[0] + 100, "v6 gün sonu: beklenen ve sayım yan yana (CSS grid)");
  const kantarKart = await ofis.evaluate(() => {
    const kap = document.querySelector(".v6-sayfa-gunsonu");
    const kart = document.getElementById("gunsonu-kantar-uyari");
    if (!kart) {
      return "kart yok";
    }
    const gizli = kart.offsetParent === null;
    kap.classList.remove("v6-serit-kantar");
    const gorunur = kart.offsetParent !== null;
    kap.classList.add("v6-serit-kantar");
    return gizli && gorunur ? "tamam" : "gizli=" + gizli + " gorunur=" + gorunur;
  });
  check(kantarKart === "tamam" || kantarKart === "kart yok", "v6 gün sonu: kantar kartı yalnız şerit sınıfıyla gizli, sınıf yoksa görünür (" + kantarKart + ")");
  check(!(await ofis.isDisabled("#gunsonu-yazdir")) && await ofis.locator("#gunsonu-kapat").count() === 1, "v6 gün sonu: mevcut düğmeler yerinde");
  await ofis.screenshot({ path: cikti + "/v6-08-gun-sonu.png", fullPage: true });
  await ofis.click('#panel-nav a[href="#kasa"]');
  // YD17.1 (K1): eski "Açılış devri gir / düzenle →" bağlantısı (#v6-kasa-devir) kalktı; Kasa'nın en üstünde
  // "Dünden kalan para: ___ TL [Kaydet]" kutusu var.
  await ofis.waitForSelector("#kasa-acilis-kutu #kasa-acilis-kaydet");
  check(
    (await ofis.textContent("#kasa-acilis-kutu .panel-kasa-acilis-etiket")).trim() === "Dünden kalan para:" && await ofis.locator("#kasa-acilis-tutar").isVisible() && await ofis.locator("#v6-kasa-devir").count() === 0,
    "v6 kasa: en üstte Dünden kalan para kutusu (eski açılış devri bağlantısı yok)"
  );
  const kasaUst = await ofis.evaluate(() => {
    const kutu = document.getElementById("kasa-acilis-kutu").getBoundingClientRect().top;
    const nakit = document.getElementById("kasa-kart-nakit");
    return { kutu, nakit: nakit ? nakit.getBoundingClientRect().top : null };
  });
  check(kasaUst.nakit === null || kasaUst.kutu > kasaUst.nakit, "YD46 v6 kasa: Dünden kalan para kutusu para kutuları ve hareketlerin altında");
  check(await ofis.locator('.panel-kasa-suz button[data-filtre="banka"]').isVisible(), "v6 kasa: IBAN / Banka süzgeci görünür");
  await ofis.click('.panel-kasa-suz button[data-filtre="banka"]');
  await ofis.waitForFunction(() => document.querySelector('.panel-kasa-suz button[data-filtre="banka"]').getAttribute("aria-pressed") === "true");
  const bankaSatir = await ofis.evaluate(() => [...document.querySelectorAll(".panel-kasa-hareketler tbody tr[data-kasa]")].filter((tr) => !/Havale|Kart/.test(tr.children[3].textContent)).length);
  check(bankaSatir === 0, "v6 kasa: banka süzgecinde yalnız havale/kart satırları (" + bankaSatir + ")");
  await ofis.click('.panel-kasa-suz button[data-filtre="hepsi"]');
  await ofis.screenshot({ path: cikti + "/v6-10-kasa.png", fullPage: true });
  for (const [sayfa, kart] of [["depo", "#v6-depo-kartlar"], ["ambalaj", "#v6-amb-kartlar"], ["pirina", "#v6-pirina-kartlar"]]) {
    if (await ofis.locator('#panel-nav a[href="#' + sayfa + '"]').count() === 0) {
      console.log("SKIP v6 " + sayfa + ": stok kapalı (goc-stok yok)");
      continue;
    }
    await ofis.click('#panel-nav a[href="#' + sayfa + '"]');
    await ofis.waitForSelector(kart + " > article");
    check(await ofis.locator(kart + " > article").count() === 4, "v6 " + sayfa + ": dört özet kart");
  }
  await ofis.click('#panel-nav a[href="#rapor"]');
  await ofis.waitForSelector("#v6-rapor-sekmeler button");
  // YD17.3 (H1): Raporlar sayfasında üst sırada + Yeni müşteri gizlidir.
  check(!(await ofis.locator("#yeni-ac").isVisible()), "H1: Raporlar sayfasında + Yeni müşteri gizli");
  await ofis.click('#v6-rapor-sekmeler button[data-sekme="gider"]');
  const giderGorunen = await ofis.evaluate(() => [...document.querySelectorAll(".v6-rapor > section")].filter((s) => s.offsetParent !== null && !s.classList.contains("panel-rapor-arac")).every((s) => s.classList.contains("v6-s-gider")));
  check(giderGorunen, "v6 raporlar: Gider sekmesinde yalnız gider bölümleri");
  await ofis.emulateMedia({ media: "print" });
  // Yazdırma CSS'i ekranı bütünüyle gizleyebilir (fiş alanı basılır); önemli olan sekmeye göre FARK olmaması: ya hepsi ya hiçbiri.
  const yazdir = await ofis.evaluate(() => { const b = [...document.querySelectorAll(".v6-rapor > section")]; return { toplam: b.length, gizli: b.filter((s) => s.offsetParent === null).length }; });
  await ofis.emulateMedia({ media: "screen" });
  check(yazdir.gizli === 0 || yazdir.gizli === yazdir.toplam, "v6 raporlar: yazdırmada sekmeye göre gizleme yok (" + yazdir.gizli + "/" + yazdir.toplam + ")");
  await ofis.click('#v6-rapor-sekmeler button[data-sekme="genel"]');
  const paraKutuGenislik = await ofis.evaluate(() => Math.min(...[...document.querySelectorAll(".v6-r-para .panel-kasa-kartlar > *")].map((k) => k.getBoundingClientRect().width)));
  check(paraKutuGenislik === Infinity || paraKutuGenislik >= 120, "v6 raporlar: para kutuları okunur genişlikte (" + Math.round(paraKutuGenislik) + " px)");
  await ofis.screenshot({ path: cikti + "/v6-15-raporlar.png", fullPage: true });
  check(await ofis.evaluate(() => [...document.querySelectorAll("[style]")].filter((e) => e.getAttribute("style").trim() !== "").length) === 0, "v6 para ve stok sayfalarında satır içi stil yok");
  // ------------------------------------------------ YD7: v6 yönetim (menü, Kayıtlar sekmesi, ayarlar, anahtar, kullanıcılar, sistem)
  check(await ofis.locator('#panel-nav a[href="#kayitlar"]').isVisible(), "v6 menü: Kayıtlar Rapor grubunda");
  check((await ofis.textContent('#panel-nav a[href="#kullanim"]')).includes("Sistem & Kullanım"), "v6 menü: Sistem & Kullanım");
  check(await ofis.locator('#panel-nav a[href="#masraflar"]').isVisible(), "v6 menü: Masraflar Rapor grubunda");
  await ofis.click('#panel-nav a[href="#kasa"]');
  await ofis.waitForSelector('.panel-kasa-suz button[data-filtre="masraflar"]');
  check(await ofis.locator("#v6-masraf-dokum").count() === 0, "v6 kasa: Hepsi süzgecinde döküm bağlantısı yok");
  await ofis.click('.panel-kasa-suz button[data-filtre="masraflar"]');
  await ofis.waitForSelector("#v6-masraf-dokum");
  await ofis.click("#v6-masraf-dokum");
  await ofis.waitForSelector("#masraf-toplam");
  check(await ofis.evaluate(() => window.location.hash) === "#masraflar" && await ofis.locator('#panel-nav a[href="#masraflar"][aria-current="page"]').count() === 1, "v6: Dönemlik masraf dökümü açılır, menüde Masraflar seçili");
  await ofis.click('.panel-donem-suz button[data-donem="sezon"]');
  await ofis.waitForSelector('.panel-donem-suz button[data-donem="sezon"][aria-pressed="true"]');
  await ofis.goto(SITE + "/yaghane/ofis.html?gorunum=yeni#masraflar");
  await ofis.waitForSelector("#masraf-toplam");
  check(await ofis.evaluate(() => window.location.hash) === "#masraflar", "eski #masraflar yer imi aynen çalışır (yönlendirilmez)");
  await ofis.click('#panel-nav a[href="#kasa"]');
  await ofis.waitForSelector('.panel-kasa-suz button[data-filtre="hepsi"]');
  await ofis.click('.panel-kasa-suz button[data-filtre="hepsi"]');
  await ofis.goto(SITE + "/yaghane/ofis.html?gorunum=yeni#kayitlar");
  await ofis.waitForSelector("#v6-rapor-sekmeler button[data-sekme=\"kayitlar\"]");
  check(await ofis.evaluate(() => window.location.hash) === "#rapor", "eski #kayitlar yer imi → #rapor");
  check(await ofis.locator("#rapor-tablo").isVisible() && await ofis.locator('#v6-rapor-sekmeler button[data-sekme="kayitlar"][aria-pressed="true"]').count() === 1, "Raporlar: Kayıtlar sekmesi açık, kayıt tablosu görünür");
  await ofis.click('#v6-rapor-sekmeler button[data-sekme="genel"]');
  check(!(await ofis.locator("#rapor-tablo").isVisible()), "Raporlar: başka sekmede Kayıtlar gizli");
  await ofis.click('#panel-nav a[href="#ayarlar"]');
  await ofis.waitForSelector("#v6-ayar-sag #v6-moduller .v6-modul");
  const ayarKolon = await ofis.evaluate(() => ["#ayar-form", "#v6-moduller"].map((s) => document.querySelector(s).getBoundingClientRect().left));
  check(ayarKolon[1] > ayarKolon[0] + 100, "v6 ayarlar: iki sütun");
  check(await ofis.locator("#v6-ayar-sag #sms-ayar-kart").count() === 1 && await ofis.locator("#v6-yd4").count() === 0, "v6 ayarlar: SMS kartı var, YD4 kartı kaldırıldı (YD17.2 C2)");
  for (const gizli of ["anahtar", "kullanicilar", "kullanim", "rapor"]) {
    check(!(await ofis.locator('.panel-sayfa[data-sayfa="' + gizli + '"]').isVisible()), "v6 ayarlar açıkken " + gizli + " sayfası gizli (hidden)");
  }
  await ofis.screenshot({ path: cikti + "/v6-16-ayarlar.png", fullPage: true });
  await ofis.click('#panel-nav a[href="#anahtar"]');
  await ofis.waitForSelector("#v6-anahtar-durum .v6-anahtar-bant");
  check((await ofis.textContent("#v6-anahtar-durum")).includes("İsim kilidi bu bilgisayarda açık") && !(await ofis.textContent(".panel-sayfa[data-sayfa=\"anahtar\"]")).includes("otomatik"), "v6 anahtar: durum (İsim kilidi), 'otomatik yeniden şifreleme' cümlesi yok");
  check(await ofis.locator("#anahtar-kart #anahtar-icerik button").count() >= 1, "v6 anahtar: mevcut aktarım/yenileme düğmeleri yerinde");
  await ofis.screenshot({ path: cikti + "/v6-17-anahtar.png", fullPage: true });
  await ofis.click('#panel-nav a[href="#kullanicilar"]');
  await ofis.waitForSelector("#kullanici-liste .v6-rozetler");
  check(await ofis.locator("#v6-yetki-matrisi .v6-matris-rol").count() === 3 && await ofis.getByText("Pasife al").count() === 0, "v6 kullanıcılar: üç rollü matris, Pasife al yok");
  await ofis.screenshot({ path: cikti + "/v6-18-kullanicilar.png", fullPage: true });
  await ofis.click('#panel-nav a[href="#kullanim"]');
  await ofis.waitForSelector("#v6-sistem-kartlar > article");
  check((await ofis.textContent("#panel-baslik")) === "Sistem & Kullanım" && await ofis.locator("#v6-sistem-kartlar > article").count() === 4, "v6 sistem: başlık ve dört kart");
  check((await ofis.textContent("#v6-sistem-saklama-kart")).includes("Onaylı üretici telefonu"), "v6 sistem: saklama listesinde üretici telefonu");
  await ofis.screenshot({ path: cikti + "/v6-19-sistem.png", fullPage: true });
  if (await ofis.locator('#panel-nav a[href="#bakim"]').count() > 0) {
    await ofis.click('#panel-nav a[href="#bakim"]');
    await ofis.waitForSelector(".v6-bakim .panel-ozet-kartlar");
    await ofis.screenshot({ path: cikti + "/v6-14-makine.png", fullPage: true });
  } else {
    console.log("SKIP v6 bakım: bakım kapalı");
  }
  check(await ofis.evaluate(() => [...document.querySelectorAll("[style]")].filter((e) => e.getAttribute("style").trim() !== "").length) === 0, "v6 yönetim sayfalarında satır içi stil yok");
  await ofis.goto(SITE + "/yaghane/ofis.html?gorunum=eski");
  await ofis.waitForSelector("#tablo");
  check(await ofis.evaluate(() => !document.documentElement.classList.contains("v6") && !document.getElementById("v6-ust-kartlar") && !document.getElementById("v6-ara-satir")), "eski görünümde v6 hiç kurulmaz");
  check(await ofis.evaluate(() => !document.querySelector("[data-v6]") && !document.querySelector(".v6-sayfa-gunsonu, .v6-stok, .v6-rapor")), "eski görünümde YD6 gözcüsü kurulmaz (data-v6 yok)");
  check(await ofis.evaluate(() => !document.querySelector(".v6-ayarlar, .v6-anahtar, .v6-kullanicilar, .v6-sistem, .v6-kayitlar-kart") && document.getElementById("rapor-tablo").closest("section").previousElementSibling.textContent === "Kayıtlar"), "eski görünümde YD7 kurulmaz; Kayıtlar kartı yerinde");
  const tv6 = await ofisCtx.newPage();
  izle(tv6, "tv-v6");
  await tv6.goto(SITE + "/yaghane/tv.html");
  await tv6.waitForSelector("#liste");
  await tv6.waitForSelector("html.tv-v6 .tv6-altyazi");
  check((await tv6.textContent("#duyuru")).includes("Sıkım ücreti") || !(await tv6.textContent("#duyuru")).includes("undefined"), "TV alt bandı");
  const tvAdlar = await tv6.evaluate(() => [...document.querySelectorAll(".tv2-buyuk")].map((e) => e.textContent).join(" | "));
  check(!/ÖRNEK ÜRETİCİ|Örnek Üretici/.test(tvAdlar), "v6 TV'de ad varsayılan kısaltılmış: " + tvAdlar);
  await tv6.screenshot({ path: cikti + "/v6-13-tv.png" });
  await tv6.close();

  // ------------------------------------------------ YD3: tek etiket, üç istasyon (kamera yerine kod kutusu)
  db.exec(readFileSync(new URL("../../cloud/zeytin-sira/goc-sms.sql", import.meta.url), "utf8"));
  db.exec(readFileSync(new URL("../../cloud/zeytin-sira/goc-istasyon.sql", import.meta.url), "utf8"));
  const siraSatiri = (kod) => db.prepare("SELECT * FROM sira WHERE kod = ? ORDER BY id DESC LIMIT 1").bind(kod).first();
  async function bekleDb(kosul, ad) {
    for (let i = 0; i < 50; i += 1) {
      if (await kosul()) {
        return true;
      }
      await hav.waitForTimeout(100);
    }
    check(false, "zaman aşımı: " + ad);
    return false;
  }
  await hav.reload();
  await hav.waitForSelector("#yeni-ac");
  await hav.waitForTimeout(500);
  check(await hav.evaluate(() => !document.getElementById("istasyon-sec") && !document.getElementById("istasyon")), "YD3 ayar kapalıyken havuzcuda istasyon seçicisi yok");
  await ofis.goto(SITE + "/yaghane/ofis.html?gorunum=eski");
  await ofis.waitForSelector("#istasyon-kart");
  check(await ofis.evaluate(() => !document.getElementById("ofis-okutma")), "YD3 ayar kapalıyken ofiste okutma bölümü yok");
  await ofis.check("#ist-acik");
  await ofis.selectOption("#ist-fis", "etiket58");
  await ofis.click("#istasyon-kart button[type=submit]");
  await ofis.waitForSelector("#ofis-okutma:not(.gizli)");
  // Kayıt
  const e1 = await musteriEkle("Etiket Deneme", "", "5", "300");
  check(/^\d{4}$/.test(e1.kod), "YD3 kayıt: kod " + e1.kod);
  // Ofis 58 mm etiketi basar (ad en üstte, kod, QR; tanıtım yok)
  await ofis.reload();
  await ofis.waitForSelector("text=Etiket Deneme");
  await ofis.evaluate(() => {
    window.__yazdir = 0;
    window.print = () => {
      window.__yazdir += 1;
    };
  });
  await ofis.locator("#tablo tr").filter({ hasText: "Etiket Deneme" }).getByRole("button", { name: /Diğer işlemler/ }).click();
  await ofis.locator("#tablo tr").filter({ hasText: "Etiket Deneme" }).locator("button", { hasText: "Fiş yazdır" }).click();
  const etiket = await ofis.evaluate(() => {
    const a = document.getElementById("fis-alan");
    return { metin: a.textContent, sinif: a.className, ilk: a.firstElementChild.textContent, qr: a.querySelectorAll("canvas.fis-qr").length, yazdir: window.__yazdir };
  });
  check(etiket.yazdir === 1 && etiket.sinif.includes("etiket") && etiket.ilk === "Etiket Deneme", "YD3 58 mm etiket: ad en üstte: " + JSON.stringify(etiket));
  check(etiket.metin.includes("Kod " + e1.kod) && etiket.qr === 1 && !etiket.metin.includes("Play Store") && !etiket.metin.includes("/bul"), "YD3 etiket: kod ve QR var, tanıtım yok");
  await ofis.screenshot({ path: cikti + "/yd3-1-ofis.png", fullPage: true });
  // Havuz istasyonu: kod kutusuyla okut → işleniyor
  await hav.reload();
  await hav.waitForSelector("#istasyon-sec");
  check(await hav.evaluate(() => document.querySelector("#istasyon-sec [aria-pressed=true]").textContent === "Liste"), "YD3 tablet varsayılanı Liste");
  await hav.click("#istasyon-sec button:has-text(\"Havuz\")");
  await hav.waitForSelector("#istasyon:not(.gizli) .okutma-giris");
  await hav.fill("#istasyon .okutma-giris", e1.kod);
  await hav.press("#istasyon .okutma-giris", "Enter");
  await hav.waitForFunction(() => /işleme alındı|başlatayım mı/.test(document.getElementById("istasyon").textContent));
  if (await hav.locator("#istasyon button:has-text(\"Evet, başlat\")").count()) {
    await hav.click("#istasyon button:has-text(\"Evet, başlat\")");
  }
  await hav.waitForSelector("#istasyon .istasyon-bilgi.tamam");
  await hav.screenshot({ path: cikti + "/yd3-2-havuz.png" });
  await bekleDb(async () => (await siraSatiri(e1.kod)).durum === "isleniyor", "havuz okutması işleniyor yapar");
  const baslama = (await siraSatiri(e1.kod)).baslama;
  // Aynı etiket ikinci kez: hiçbir şey değişmez
  await hav.click("#istasyon button:has-text(\"Sonraki\")");
  await hav.fill("#istasyon .okutma-giris", e1.kod);
  await hav.press("#istasyon .okutma-giris", "Enter");
  await hav.waitForFunction(() => document.getElementById("istasyon").textContent.includes("zaten işlemde"));
  await hav.waitForTimeout(500);
  const yd3Ikinci = await siraSatiri(e1.kod);
  check(yd3Ikinci.durum === "isleniyor" && yd3Ikinci.baslama === baslama, "YD3 ikinci okutma durumu değiştirmez");
  // Dolum istasyonu: aynı etiket, yağ gir, onayla → bitti
  await hav.click("#istasyon .istasyon-sec button:has-text(\"Dolum\")");
  await hav.waitForSelector("#istasyon .okutma-giris");
  await hav.fill("#istasyon .okutma-giris", e1.kod);
  await hav.press("#istasyon .okutma-giris", "Enter");
  await hav.waitForSelector("#istasyon .istasyon-tuslar");
  for (const t of ["4", "5"]) {
    await hav.click("#istasyon .istasyon-tus:text-is(\"" + t + "\")");
  }
  await hav.click("#istasyon button:has-text(\"Onayla\")");
  await hav.waitForFunction(() => document.getElementById("istasyon").textContent.includes("yağ yazıldı"));
  await hav.screenshot({ path: cikti + "/yd3-3-dolum.png" });
  await bekleDb(async () => {
    const s = await siraSatiri(e1.kod);
    return s.durum === "bitti" && Number(s.yag_kg) === 45;
  }, "dolum onayı bitti + yağ yazar");
  // Ofis: Ödeme bekliyor listesinde; etiketi okutunca mevcut teslim akışı
  await ofis.reload();
  await ofis.waitForSelector("#ofis-okutma:not(.gizli)");
  await ofis.waitForFunction((kod) => document.getElementById("ofis-okutma").textContent.includes("kod " + kod), e1.kod);
  check((await ofis.textContent("#ofis-okutma .odeme-bekliyor-liste")).includes("Etiket Deneme"), "YD3 ofiste Ödeme bekliyor listesinde");
  await ofis.screenshot({ path: cikti + "/yd3-4-odeme.png", fullPage: true });
  await ofis.fill("#ofis-okutma .okutma-giris", e1.kod);
  await ofis.press("#ofis-okutma .okutma-giris", "Enter");
  // YD36: kasa açık; okutma parasız teslim etmez, tahsilat ekranını açar.
  await ofis.waitForSelector("#teslim-et-yazdir");
  check(!(await siraSatiri(e1.kod)).teslim, "ofiste etiket okutma tahsilatlı teslim ekranını açar");
  await ofis.goto(SITE + "/yaghane/ofis.html?gorunum=eski");
  await ofis.waitForSelector("#ofis-okutma:not(.gizli)");
  const yd3Dokum = JSON.stringify((await db.prepare("SELECT * FROM sira").all()).results);
  check(!yd3Dokum.includes("Etiket Deneme") && !yd3Dokum.includes("#l="), "YD3 sunucuda ad ve # parçası düz yok");
  // Bugünkü ekrana dön: tablet Liste, akış kapalı
  await hav.click("#istasyon .istasyon-sec button:has-text(\"Liste\")");
  await hav.waitForSelector("#istasyon.gizli", { state: "attached" });
  await ofis.uncheck("#ist-acik");
  await ofis.click("#istasyon-kart button[type=submit]");
  await ofis.waitForSelector("#ofis-okutma.gizli", { state: "attached" });

  // ------------------------------------------------ çıkış izi bırakmaz
  await hav.click("#cikis");
  await hav.click("#cikis"); // çıkış onayı: ikinci tık
  await hav.waitForURL("**/yaghane/");
  const kalan = await hav.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("zs_")));
  check(kalan.length === 0, "çıkışta anahtar ve telefonlar cihazdan silinir: " + kalan);
  check(cspHatalari.length === 0, "CSP ihlali ya da JS hatası yok: " + cspHatalari.join(" | "));
} catch (e) {
  bad++;
  console.log("FAIL beklenmeyen hata: " + e.message.split("\n").slice(0, 3).join(" / ") + " @ " + String(e.stack || "").split("\n").filter((x) => x.includes("e2e.mjs")).slice(0, 2).join(" ; "));
  for (const ctx of tarayici.contexts()) {
    for (const p of ctx.pages()) {
      console.log("  sayfa: " + p.url());
      await p.screenshot({ path: cikti + "/hata-" + ctx.pages().indexOf(p) + "-" + tarayici.contexts().indexOf(ctx) + ".png", fullPage: true }).catch(() => null);
    }
  }
  if (cspHatalari.length) {
    console.log("  hatalar: " + cspHatalari.join(" | "));
  }
} finally {
  await tarayici.close();
  sunucu.close();
}

function esit(a, b, m) {
  check(JSON.stringify(a) === JSON.stringify(b), m + ": " + JSON.stringify(a) + " beklenen " + JSON.stringify(b));
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " Yağhane sırası tarayıcıda uçtan uca (ekranlar: " + cikti + ")");
process.exit(bad ? 1 : 0);
