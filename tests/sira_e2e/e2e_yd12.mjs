// YD12 uçtan uca (gerçek tarayıcı, Playwright). YAZILDI, BU OTURUMDA ÇALIŞTIRILMADI: denetçi çalıştırır.
//   node --no-warnings tests/sira_e2e/e2e_yd12.mjs   (Playwright ya da Chrome yoksa SKIP, çıkış 0)
// Senaryolar:
//   1) Dökme (traktör): plaka + brüt ile kabul açılır → isim bekleyen listesinde tablet/ofis ad, telefon,
//      geldiği yer ve getirilen bidonu girer → dara girilince net kesinleşir → SMS kuyruğunda KAYIT_ALINDI tetiklenir.
//   2) Transit parçalı: plaka ile kabul açılır → 3 parça eklenir (2 box, 2 box, 15 çuval), her parça ayrı sıra
//      satırı ve 58 mm etiket üretir; box darası düşülür ve ekranda gösterilir.
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { baslat } from "./sunucu.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");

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

const { sunucu, db } = await baslat(0, {
  gocler: ["goc-sms.sql", "goc-istasyon.sql", "goc-yetki.sql", "goc-stok.sql", "goc-destek.sql", "goc-cihaz.sql", "goc-kabul.sql"],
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

async function girisYap(sayfa, ad, sifre) {
  await sayfa.goto(SITE + "/yaghane/");
  await sayfa.fill("#ad", ad);
  await sayfa.fill("#sifre", sifre);
  await sayfa.click("#gir");
  await sayfa.waitForURL("**/yaghane/ofis.html");
}

try {
  const ctx = await tarayici.newContext({ viewport: { width: 1366, height: 900 }, locale: "tr-TR", timezoneId: "Europe/Istanbul" });
  const ofis = await ctx.newPage();
  izle(ofis, "ofis");
  await ofis.addInitScript(() => {
    window.__yazdirmalar = [];
    window.print = () => {
      const alan = document.getElementById("fis-alan");
      window.__yazdirmalar.push(alan ? alan.textContent : "");
    };
  });

  await girisYap(ofis, "ofis1", "ofis-sifresi-1");
  await ofis.waitForSelector("#anahtar-icerik button");
  await ofis.click("#anahtar-icerik button");
  await ofis.waitForFunction(() => Boolean(window.localStorage.getItem("zs_anahtar_ornekyaghane")));

  // Kabul akışı, box darası (35 kg), 58 mm etiket ve SMS kayıt ayarlarını aç
  const ayarRes = await ctx.request.put(SITE + "/api/yaghane/ayar", {
    data: { kabul_acik: 1, box_dara_kg: 35, fis_turu: "etiket58" },
    headers: { Origin: SITE },
  });
  check(ayarRes.status() === 200, "kabul_acik=1, box_dara_kg=35, fis_turu=etiket58 açıldı");
  const smsRes = await ctx.request.put(SITE + "/api/yaghane/sms/ayar", {
    data: { sms_acik: 1, sms_kayit_acik: 1 },
    headers: { Origin: SITE },
  });
  check(smsRes.status() === 200, "sms_acik=1 ve sms_kayit_acik=1 açıldı");

  await ofis.reload();
  await ofis.waitForSelector("#kabul-bolum:not(.gizli)");

  // ------------------------------------------------ 1) Dökme: plaka + brüt → isim → dara → net → KAYIT_ALINDI
  await ofis.fill("#kabul-plaka", "45 TR 101");
  await ofis.fill("#kabul-brut", "2500");
  await ofis.click('#kabul-bolum button[type="submit"]');
  await ofis.waitForSelector('.kabul-bekleyen-oge:has-text("45 TR 101")');
  check(true, "dökme kabul isim bekleyen listesinde göründü");

  await ofis.click('.kabul-bekleyen-oge:has-text("45 TR 101") button:has-text("Mal sahibi gir")');
  await ofis.waitForSelector("#kabul-parca-form");
  await ofis.fill("#kabul-ad", "Muammer Çerdin");
  await ofis.fill("#kabul-tel", "0532 111 22 33");
  await ofis.check("#kabul-sms-onay");
  await ofis.fill("#kabul-yer", "Girelli");
  await ofis.fill("#kabul-bidon-adet", "2");
  await ofis.fill("#kabul-bidon-lt", "55");
  await ofis.locator("#kabul-bolum").screenshot({ path: "/tmp/sira-ekran/yd12-1-dokme-form.png" }).catch(() => null);
  await ofis.click('#kabul-parca-form button[type="submit"]');
  await ofis.waitForSelector('#tablo tr:has-text("Muammer Çerdin")');
  check(true, "dökme mal sahibi canlı sıraya eklendi");

  // Dara öncesi KAYIT_ALINDI tetiklenmemiş olmalı
  const onceKuyruk = await db.prepare("SELECT tetik_zaman FROM sms_kuyruk WHERE olay_tur = 'KAYIT_ALINDI' ORDER BY id DESC LIMIT 1").first();
  check(Boolean(onceKuyruk) && onceKuyruk.tetik_zaman === null, "dökme dara öncesi KAYIT_ALINDI tetik_zaman = NULL");

  // Dara gir → net 914 kg → KAYIT_ALINDI tetiklenir
  await ofis.click('#tablo tr:has-text("Muammer Çerdin") button:has-text("Dara gir")');
  await ofis.fill('#tablo input[placeholder="Dara kg"]', "1586");
  await ofis.click('#tablo button:has-text("Neti kesinleştir")');
  await ofis.waitForSelector('#tablo tr:has-text("914 kg")');
  const sonraKuyruk = await db.prepare("SELECT tetik_zaman FROM sms_kuyruk WHERE olay_tur = 'KAYIT_ALINDI' ORDER BY id DESC LIMIT 1").first();
  check(Boolean(sonraKuyruk) && sonraKuyruk.tetik_zaman !== null, "dökme dara sonrası KAYIT_ALINDI tetiklendi");

  // ------------------------------------------------ 2) Transit parçalı: 3 parça (2 box, 2 box, 15 çuval) + etiket
  await ofis.click('#kabul-bolum button:has-text("Parçalı")');
  await ofis.fill("#kabul-plaka", "45 TR 202");
  await ofis.click('#kabul-bolum button[type="submit"]');
  await ofis.waitForSelector("#kabul-parca-form");

  const parcalar = [
    { ad: "Ali Kaya", yer: "Beyoba", kap: "box", adet: "2", tartilan: "600", beklenenNet: "530 kg", beklenenDara: "2 box × 35 kg dara düşüldü" },
    { ad: "Veli Yılmaz", yer: "Girelli", kap: "box", adet: "2", tartilan: "620", beklenenNet: "550 kg", beklenenDara: "2 box × 35 kg dara düşüldü" },
    { ad: "Ayşe Demir", yer: "Kavak", kap: "cuval", adet: "15", tartilan: "450", beklenenNet: "450 kg", beklenenDara: "" },
  ];
  for (const p of parcalar) {
    await ofis.fill("#kabul-ad", p.ad);
    await ofis.fill("#kabul-yer", p.yer);
    await ofis.selectOption("#kabul-kap", p.kap);
    await ofis.fill("#kabul-adet", p.adet);
    await ofis.fill("#kabul-tartilan", p.tartilan);
    if (p.beklenenDara) {
      const ozet = await ofis.textContent("#kabul-parca-form .kabul-dara-ozet");
      check(ozet && ozet.includes(p.beklenenDara), p.ad + " için box dara satırı göründü");
      if (p.ad === "Ali Kaya") {
        await ofis.locator("#kabul-bolum").screenshot({ path: "/tmp/sira-ekran/yd12-2-parca-box.png" }).catch(() => null);
      }
    }
    await ofis.click('#kabul-parca-form button[type="submit"]');
    await ofis.waitForSelector('#tablo tr:has-text("' + p.ad + '")');
    await ofis.click('#kabul-parca-form button:has-text("Etiket / Fiş yazdır")');
  }

  const yazdirmalar = await ofis.evaluate(() => window.__yazdirmalar);
  check(yazdirmalar.length === 3, "transit 3 parça için 3 ayrı 58 mm etiket basıldı");
  check(
    yazdirmalar[0].includes("Ali Kaya") && yazdirmalar[0].includes("2 box · 530 kg") && !yazdirmalar[0].includes("Beyoba"),
    "Parça 1 etiketinde ad, 2 box · 530 kg var, geldiği yer yok"
  );
  check(
    yazdirmalar[2].includes("Ayşe Demir") && yazdirmalar[2].includes("15 çuval · 450 kg") && !yazdirmalar[2].includes("Kavak"),
    "Parça 3 etiketinde ad, 15 çuval · 450 kg var, geldiği yer yok"
  );

  await ofis.click('.kabul-bekleyen-oge:has-text("45 TR 202") button:has-text("Aracı tamamla")');
  await ofis.waitForFunction(() => !document.querySelector('.kabul-bekleyen-oge')?.textContent?.includes("45 TR 202"));
  check(true, "transit araç kabulü tamamlandı");
  check(sayfaHatalari.length === 0, "CSP ya da JS hatası yok" + (sayfaHatalari.length ? ": " + sayfaHatalari.join(" | ") : ""));

  await ctx.close();
} finally {
  await tarayici.close();
  sunucu.close();
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD12 mal kabul akışı (e2e)");
process.exit(bad ? 1 : 0);
