import assert from "node:assert/strict";
import { chromium } from "playwright";
import { baslat } from "./sunucu.mjs";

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

GOCLER.push("goc-bidon.sql");
const { sunucu, db } = await baslat(0, { gocler: GOCLER });
db.exec("UPDATE kullanici SET patron = 1 WHERE kullanici_adi = 'ofis1'");
db.exec("UPDATE yaghane SET ucret_kg = 4, hak_orani = 10, bidon5_kurus = 5000, teneke16_kurus = 10000, kasa_acik = 1");
const SITE = "http://localhost:" + sunucu.address().port;

const tarayici = await chromium.launch({
  executablePath: process.env.CHROME_YOLU || undefined,
  args: ["--no-sandbox", "--disable-gpu"],
});

try {
  const p = await tarayici.newPage();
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
  await p.goto(SITE + "/yaghane/ofis.html?gorunum=yeni&saha=0#sira");
  await p.waitForTimeout(2000);
  await sihirbazKaldir();

  await p.keyboard.press("F2");
  await p.waitForSelector("#yeni-form .bidon-sec");
  const form = p.locator("#yeni-form");
  await form.locator(".kap-grup").first().getByText("+",{exact:true}).click();
  assert.match(await form.innerText(),/1 bidon · 16 lt/);
  for (const width of [1366,980,393,360]) {
    await p.setViewportSize({width,height:768});
    const dugme = form.locator('button[type="submit"]');
    await dugme.click();
    for (const oge of [dugme,p.locator("#y-hata")]) {
      const b = await oge.boundingBox();
      assert.ok(b && b.x>=0 && b.x+b.width<=width+1 && b.y>=0 && b.y+b.height<=769);
    }
  }
  await p.fill("#y-ad","Deneme");
  await p.fill("#y-kasa","20");
  await p.fill("#y-kg","500");
  await form.locator('button[type="submit"]').click();
  await p.waitForSelector("#qr-panel:not(.gizli)");
  assert.equal((await db.prepare("SELECT getirilen FROM sira_bidon").first()).getirilen,1);
} finally {
  await tarayici.close();
  sunucu.close();
}
