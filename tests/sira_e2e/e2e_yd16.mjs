// YD16 uçtan uca (gerçek tarayıcı, Playwright).
//   node --no-warnings tests/sira_e2e/e2e_yd16.mjs                         (800×1280 tablet)
//   KANTAR_EKRAN=390x760 EKRAN_ONEK=yd16-tel node --no-warnings tests/sira_e2e/e2e_yd16.mjs
// (Playwright ya da Chrome yoksa SKIP, çıkış 0)
// Senaryolar:
//   1) Dolum cihazı + kabul açık: Y1 ("Makinede · SS:DD'ten beri", "Yağ hazır" yok, "Sırada" uyarısı) →
//      Y2 (tank 280, 4×55 + 28 yarım) → Y3 (2×16 teneke, fiyat yok/kilitli) → Y4 (7 etiket, parti no) →
//      Y5 (kaydedildi + 10 dk Düzelt ile 276 lt).
//   2) Tank farkı uyarısı ve iki dokunuşlu "Tank doğru" geçişi.
//   3) Ofiste etiket kuyruğunda 7 yağ etiketi (adsız), teslim ekranında 2 teneke hazır, İz kaydında
//      "Yağ girildi" / "Yağ düzeltildi", Ayarlar'da #dolum-ayar-kart.
//   4) TV ekranında 60 sn büyük çağrı kutusu ("Yağınız çıktı · <sira_no> · Ofise geçebilirsiniz", adsız).
//   5) YD16.1: 6 bidon getirilen kayıt → tank 385 → 6 dolu + 55 yarım → "Evet, fabrikadan" → onay →
//      ofiste teslim ekranında "Yeşil bidon · 1 adet" (tutar 250 TL) ve "Fabrikadan aldı · 1 · 250 TL" hazır.
//   6) Her ekranda yana taşma yok (scrollWidth <= innerWidth + 1), 800×1280 ve 390×760, 0 JS/CSP/403 hatası.
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { baslat } from "./sunucu.mjs";

const EKRAN_KLASOR = process.env.EKRAN_KLASOR || "/tmp/sira-ekran";
const [KW, KH] = (process.env.KANTAR_EKRAN || "800x1280").split("x").map(Number);
const ONEK = process.env.EKRAN_ONEK || "yd16";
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
    viewport: { width: TELEFON ? KW : 1366, height: TELEFON ? KH : 900 },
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

  const ayarRes = await patCtx.request.put(SITE + "/api/yaghane/ayar", {
    data: {
      kabul_acik: 1,
      istasyon_acik: 1,
      kasa_acik: 1,
      ucret_kg: 5,
      teneke16_kurus: 10000,
      bidon5_kurus: 4000,
      bidon_yesil_kurus: 25000,
      yesil_bidon_lt: 55,
      skt_ay: 12,
    },
    headers: { Origin: SITE },
  });
  check(ayarRes.status() === 200, "YD16 ayarları kaydedildi");

  // 3 müşteri: ilk ikisi işleniyor (1400 kg ve 1000 kg), üçüncüsü sırada (500 kg)
  const s1Res = await patCtx.request.post(SITE + "/api/yaghane/sira", {
    data: { op_id: "e2e-yd16-s1", kasa: 30, kg: 1400 },
    headers: { Origin: SITE },
  });
  const s1 = await s1Res.json();
  await patCtx.request.post(SITE + "/api/yaghane/sira/" + s1.id + "/baslat", {
    data: { op_id: "e2e-yd16-b1" },
    headers: { Origin: SITE },
  });

  const s2Res = await patCtx.request.post(SITE + "/api/yaghane/sira", {
    data: { op_id: "e2e-yd16-s2", kasa: 20, kg: 1000 },
    headers: { Origin: SITE },
  });
  const s2 = await s2Res.json();
  await patCtx.request.post(SITE + "/api/yaghane/sira/" + s2.id + "/baslat", {
    data: { op_id: "e2e-yd16-b2" },
    headers: { Origin: SITE },
  });

  const s3Res = await patCtx.request.post(SITE + "/api/yaghane/sira", {
    data: { op_id: "e2e-yd16-s3", kasa: 10, kg: 500 },
    headers: { Origin: SITE },
  });
  const s3 = await s3Res.json();

  // YD16.1 müşterisi: 6 yeşil bidon getirmiş, 1925 kg zeytin (385 lt = 6×55 + 55 yarım → 7 kap)
  const s4Res = await patCtx.request.post(SITE + "/api/yaghane/sira", {
    data: { op_id: "e2e-yd16-s4", kasa: 40, kg: 1925, bidon_adet: 6, bidon_lt: 55 },
    headers: { Origin: SITE },
  });
  const s4 = await s4Res.json();
  check(
    s4Res.status() === 201 && s4.bidon_adet === 6 && s4.bidon_lt === 55,
    "YD16.1 s4 kaydı bidon_adet = 6 ve bidon_lt = 55 ile oluştu"
  );
  await patCtx.request.post(SITE + "/api/yaghane/sira/" + s4.id + "/baslat", {
    data: { op_id: "e2e-yd16-b4" },
    headers: { Origin: SITE },
  });

  // 1) Dolum cihazı eşleştirme ve Y1–Y5 akışı
  const dolumCtx = await tarayici.newContext({
    viewport: { width: KW, height: KH },
    isMobile: TELEFON,
    hasTouch: TELEFON,
    deviceScaleFactor: TELEFON ? 2 : 1,
    locale: "tr-TR",
    timezoneId: "Europe/Istanbul",
  });
  const dolum = await dolumEsle(patron, dolumCtx, "Dolum 1");
  await dolum.waitForSelector('[data-yi-satir="' + s1.id + '"]');

  const y1Metin = await dolum.textContent("#yagci-istasyon");
  check(y1Metin.includes("Makinede ·") && !y1Metin.includes("Yağ hazır"), "Y1: 'Makinede · ...'ten beri' var, 'Yağ hazır' yok");
  check(y1Metin.includes("Sırada"), "Y1: sırada bekleyen satır rozeti");

  // Sırada olana dokununca havuzsuz uyarısı çıkar, Y2 açılmaz
  await dolum.click('[data-yi-satir="' + s3.id + '"]');
  await dolum.waitForSelector("#yi-uyari");
  const uyariMetin = await dolum.textContent("#yi-uyari");
  check(uyariMetin.includes("havuzda başlatılmamış"), "Y1: sırada satıra dokununca havuzsuz uyarısı");
  await ekranDenetle(dolum, "Y1");

  // 1. satırı aç: 280 lt, 4×55 + 28 yarım + 2×16 teneke = 280 lt (tutar)
  await dolum.click('[data-yi-satir="' + s1.id + '"]');
  await dolum.waitForSelector("#yi-tank-gosterge");
  await dolum.click('[data-yi-tus="2"]');
  await dolum.click('[data-yi-tus="8"]');
  await dolum.click('[data-yi-tus="0"]');
  const randMetin = await dolum.textContent("#yi-randiman");
  check(randMetin.includes("5,0'dan çıktı"), "Y2: randıman '5,0'dan çıktı'");

  for (let i = 0; i < 4; i++) {
    await dolum.click("[data-yi-dolu-arti]");
  }
  await dolum.fill("#yi-yarim", "28");
  const sariMetin = await dolum.textContent("#yi-durum-kutu");
  check(sariMetin.includes("32 lt fark"), "Y2: teneke öncesi sarı fark uyarısı");

  // Y3: 2 teneke seç, fiyat görünmediğini denetle
  await dolum.click("#yi-fabrika-ac");
  await dolum.waitForSelector("#yi-fiyat-kilit");
  const y3Metin = await dolum.textContent("#yagci-istasyon");
  check(y3Metin.includes("fiyat görmez") && !y3Metin.includes("100 TL") && !y3Metin.includes("40 TL"), "Y3: kilit kutusu var, fiyat yok");
  await dolum.click("[data-yi-t16-arti]");
  await dolum.click("[data-yi-t16-arti]");
  await ekranDenetle(dolum, "Y3");
  await dolum.click("#yi-y3-don");
  await dolum.waitForSelector("#yi-durum-kutu");

  const yesilMetin = await dolum.textContent("#yi-durum-kutu");
  check(yesilMetin.includes("tank ile tutuyor"), "Y2: 4×55 + 28 + 32 = 280 lt yeşil tutar kutusu");
  // YD48: getirilen sayı yazılmamış; cevap verilmeden ilerlenmez
  await ekranDenetle(dolum, "Y2-kac-fabrikadan");
  await dolum.click("#yi-y2-devam");
  check((await dolum.locator("#yi-onayla-gonder").count()) === 0, "YD48: bidon sorusu cevapsızken ilerlenmez");
  await dolum.click("#yi-y2-hicbiri");
  await ekranDenetle(dolum, "Y2");

  // Y4: onay özeti
  await dolum.click("#yi-y2-devam");
  await dolum.waitForSelector("#yi-onayla-gonder");
  const y4Metin = await dolum.textContent("#yagci-istasyon");
  check(y4Metin.includes("7 adet etiket") && y4Metin.includes("P-"), "Y4: 7 etiket ve parti no görünür");
  await ekranDenetle(dolum, "Y4");

  // Y5: kaydet + 10 dk düzeltme (280 → 276 lt, yarım 24 lt)
  await dolum.waitForTimeout(800);
  await dolum.click("#yi-onayla-gonder");
  await dolum.waitForSelector("#yi-y5-siradaki");
  await ekranDenetle(dolum, "Y5");
  check((await dolum.evaluate(() => getComputedStyle(document.querySelector(".yi-y5-basari h2")).color)) === "rgb(255, 255, 255)", "YD37: 'Kaydedildi' yazısı beyaz");
  await dolum.waitForTimeout(400);
  await dolum.click("#yi-y5-duzelt");
  await dolum.waitForSelector("#yi-tank-gosterge");
  await dolum.click('[data-yi-tus="⌫"]');
  await dolum.click('[data-yi-tus="⌫"]');
  await dolum.click('[data-yi-tus="7"]');
  await dolum.click('[data-yi-tus="6"]');
  await dolum.fill("#yi-yarim", "24");
  await dolum.click("#yi-y2-devam");
  await dolum.waitForSelector("#yi-onayla-gonder");
  await dolum.waitForTimeout(800);
  await dolum.click("#yi-onayla-gonder");
  await dolum.waitForSelector("#yi-y5-siradaki");
  const y5Duz = await dolum.textContent("#yagci-istasyon");
  check(y5Duz.includes("276 lt") && y5Duz.includes("Düzeltme kaydedildi"), "Y5: 10 dk içinde 276 lt düzeltildi");
  await dolum.click("#yi-y5-siradaki");
  await dolum.waitForSelector('[data-yi-satir="' + s2.id + '"]');

  // 2) Tank farkı uyarısı ve iki dokunuşlu "Tank doğru" geçişi (s2: 1000 kg → 200 lt, 3×55=165 lt)
  await dolum.click('[data-yi-satir="' + s2.id + '"]');
  await dolum.waitForSelector("#yi-tank-gosterge");
  await dolum.click('[data-yi-tus="2"]');
  await dolum.click('[data-yi-tus="0"]');
  await dolum.click('[data-yi-tus="0"]');
  for (let i = 0; i < 3; i++) {
    await dolum.click("[data-yi-dolu-arti]");
  }
  await dolum.click("#yi-y2-hicbiri");
  const farkDugme1 = await dolum.textContent("#yi-y2-devam");
  check(farkDugme1.includes("Tank doğru"), "Y2: farkta ana düğme 'Tank doğru'");
  // YD37: hızlı çift dokunuş uyarıyı geçmez; fark düzelince eski uyarı kalkar.
  await dolum.dblclick("#yi-y2-devam");
  await dolum.waitForTimeout(200);
  check(await dolum.isVisible("#yi-hata") && !(await dolum.isVisible("#yi-onayla-gonder").catch(() => false)), "YD37: çift dokunuş fark uyarısını geçmez");
  await dolum.fill("#yi-yarim", "35");
  check((await dolum.locator("#yi-hata").count()) === 0 && (await dolum.textContent("#yi-durum-kutu")).includes("tutuyor"), "YD37: fark düzelince kırmızı uyarı kalkar");
  await dolum.fill("#yi-yarim", "");
  await dolum.click("#yi-y2-devam");
  await dolum.waitForSelector("#yi-hata");
  await dolum.waitForTimeout(800);
  await dolum.click("#yi-y2-devam");
  await dolum.waitForSelector("#yi-onayla-gonder");
  const y4Fark = await dolum.textContent("#yagci-istasyon");
  check(y4Fark.includes("Tank doğru onaylandı"), "Y4: tank farkı onayı özetlenir");
  await dolum.waitForTimeout(800);
  await dolum.click("#yi-onayla-gonder");
  await dolum.waitForSelector("#yi-y5-siradaki");
  await dolum.click("#yi-y5-siradaki");
  await dolum.waitForSelector('[data-yi-satir="' + s4.id + '"]');

  // 2b) YD16.1: 6 bidon getirilen kayıt → tank 385 → 6 dolu + 55 yarım → "Evet, fabrikadan" → onay
  await dolum.click('[data-yi-satir="' + s4.id + '"]');
  await dolum.waitForSelector("#yi-tank-gosterge");
  const y2Baslangic = await dolum.textContent("#yagci-istasyon");
  check(y2Baslangic.includes("Getirilen bidon: 6 bidon · 330 lt"), "YD16.1 Y2: getirilen bidon 6 bidon · 330 lt görünür");
  await dolum.click('[data-yi-tus="3"]');
  await dolum.click('[data-yi-tus="8"]');
  await dolum.click('[data-yi-tus="5"]');
  for (let i = 0; i < 6; i++) {
    await dolum.click("[data-yi-dolu-arti]");
  }
  await dolum.fill("#yi-yarim", "55");
  await dolum.waitForSelector("#yi-yesil-soru:not(.gizli)");
  const soruMetin = await dolum.textContent("#yi-yesil-soru");
  check(
    soruMetin.includes("Çiftçi 6 bidon getirmiş, 7 kap doldu. 1 bidon fabrikadan mı verildi?"),
    "YD16.1 Y2: otomatik yeşil bidon sorusu çıktı"
  );
  await ekranDenetle(dolum, "Y2-yesil-soru");
  await dolum.click("[data-yi-yesil-evet]");
  const fabOzet = await dolum.textContent("#yi-fabrika-ozet");
  check(fabOzet.includes("1 × 55 lt yeşil bidon"), "YD16.1 Y2: Evet sonrası 1 × 55 lt yeşil bidon seçili");
  await dolum.click("#yi-y2-devam");
  await dolum.waitForSelector("#yi-onayla-gonder");
  const y4Yesil = await dolum.textContent("#yagci-istasyon");
  check(y4Yesil.includes("1'i fabrikadan") && y4Yesil.includes("7 adet etiket"), "YD16.1 Y4: '1'i fabrikadan' ve 7 etiket");
  await dolum.waitForTimeout(800);
  await dolum.click("#yi-onayla-gonder");
  await dolum.waitForSelector("#yi-y5-siradaki");
  const y5Yesil = await dolum.textContent("#yagci-istasyon");
  check(y5Yesil.includes("1 × 55 lt yeşil bidon → ofise aktarıldı"), "YD16.1 Y5: ofise aktarıldı satırı");
  await ekranDenetle(dolum, "Y5-yesil");
  await dolum.waitForTimeout(500);
  await dolumCtx.close();

  // 3) Ofis doğrulamaları: etiket kuyruğu (7 yağ etiketi), teslim ön doldurma (2 teneke), İz kaydı, Dolum ayar kartı
  await patron.goto(SITE + "/yaghane/ofis.html?gorunum=yeni#sira");
  await patron.waitForSelector("#etiket-kuyrugu:not(.gizli)");
  // YD17.1 (K3): etiket kuyruğu artık kapalı tek satır ("Basılacak etiket: N [göster]"); önce "göster"e basılır.
  await patron.click('#etiket-kuyrugu-ac[aria-expanded="false"]');
  await patron.waitForSelector('#etiket-kuyrugu-ac[aria-expanded="true"]');
  const s1EtiketSayisi = await patron.locator('[data-yag-etiket^="' + s1.kod + ':yag:"]').count();
  check(s1EtiketSayisi === 7, "Ofis etiket kuyruğunda Sıra 1 için 7 yağ etiketi var (" + s1EtiketSayisi + ")");

  await patron.goto(SITE + "/yaghane/ofis.html?gorunum=yeni#teslim/" + s1.id);
  await patron.waitForSelector("#teslim-teneke");
  const hazirTeneke = await patron.inputValue("#teslim-teneke");
  check(hazirTeneke === "2", "Ofis teslim ekranında 2 teneke ön doldurulmuş (" + hazirTeneke + ")");

  // YD16.1: ofis teslim ekranında 1 yeşil bidon hazır (tutar 250 TL) ve Bidonlar kutusunda özet
  await patron.goto(SITE + "/yaghane/ofis.html?gorunum=yeni#teslim/" + s4.id);
  await patron.waitForSelector("#teslim-yesil-bidon");
  const hazirYesilAdet = await patron.inputValue("#teslim-yesil-bidon");
  const hazirYesilTutar = await patron.inputValue("#teslim-yesil-bidon-tutar");
  const hesapMetin = await patron.textContent(".panel-hesap");
  const fabNotMetin = await patron.textContent("#teslim-fabrika-yesil-not");
  check(hazirYesilAdet === "1", "YD16.1 Ofis teslimde yeşil bidon adedi 1 hazır (" + hazirYesilAdet + ")");
  check(hazirYesilTutar === "250", "YD16.1 Ofis teslimde yeşil bidon tutarı 250 TL hazır (" + hazirYesilTutar + ")");
  check(hesapMetin.includes("Yeşil bidon · 1 adet"), "YD16.1 Ofis hesap özetinde 'Yeşil bidon · 1 adet' görünür");
  check(fabNotMetin.includes("Fabrikadan aldı1250 TL"), "YD16.1 Bidonlar kutusunda fabrika adedi ve tutarı görünür");
  await ekranDenetle(patron, "ofis-teslim-yesil");

  await patron.goto(SITE + "/yaghane/ofis.html?gorunum=yeni#iz");
  await patron.waitForSelector("#iz-liste .iz-satir", { timeout: 15000 });
  const izMetin = await patron.textContent("#iz-liste");
  check(izMetin.includes("Yağ girildi") && izMetin.includes("Yağ düzeltildi"), "İz kaydında 'Yağ girildi' ve 'Yağ düzeltildi' görünür");

  await patron.goto(SITE + "/yaghane/ofis.html?gorunum=yeni#ayarlar");
  await patron.waitForSelector("#dolum-ayar-kart:not(.gizli)");
  check((await patron.inputValue("#dolum-yesil-bidon-lt")) === "55", "Ayarlar'da yeşil bidon hacmi 55");
  check((await patron.inputValue("#dolum-skt-ay")) === "12", "Ayarlar'da SKT süresi 12 ay");
  check((await patron.inputValue("#dolum-bidon-yesil-fiyat")) === "250", "Ayarlar'da yeşil bidon fiyatı 250 TL");

  // 4) TV tam ekran çağrı: ekran yeni açılsa da son bir dakikada biten çağrılır
  const tvSayfa = await patCtx.newPage();
  izle(tvSayfa, "tv");
  await tvSayfa.goto(SITE + "/yaghane/tv.html");
  await tvSayfa.waitForSelector("#tv-cagri:not(.gizli)", { timeout: 15000 });
  const cagriMetin = await tvSayfa.textContent("#tv-cagri");
  check(cagriMetin.includes("YAĞINIZ HAZIR") && cagriMetin.includes("OFİSE GELİN"), "TV tam ekran çağrı görünür");
  await tvSayfa.close();

  check(sayfaHatalari.length === 0, "0 JS/CSP hatası (" + sayfaHatalari.join("; ") + ")");
  check(ag403Hatalari.length === 0, "0 beklenmeyen 403 (" + ag403Hatalari.join("; ") + ")");
  await patCtx.close();
} finally {
  await tarayici.close();
  sunucu.close();
}

if (bad) {
  console.log("FAIL " + (n - bad) + "/" + n + " YD16 E2E (" + KW + "x" + KH + ")");
  process.exit(1);
}
console.log("PASS " + n + "/" + n + " YD16 E2E (" + KW + "x" + KH + ")");
