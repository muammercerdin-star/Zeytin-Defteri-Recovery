// Yalnız bellekteki deneme fabrikası. Çıktı dizini SIRA_EKRAN.
import { resolve } from "node:path";
const { baslat } = await import(resolve(process.env.YD40_KOK || ".", "tests/sira_e2e/sunucu.mjs"));
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_YOLU || "playwright");
export async function deneme(calistir) {
  const { sunucu } = await baslat(0);
  const adres = "http://localhost:" + sunucu.address().port;
  let tarayici;
  const dizin = process.env.SIRA_EKRAN || "/tmp/yd40-ekran";
  mkdirSync(dizin, { recursive: true });
  try {
    tarayici = await chromium.launch({
      executablePath: process.env.CHROME_YOLU,
      args: ["--no-sandbox", "--renderer-process-limit=1", "--disable-gpu", "--disable-background-networking"]
    });
    const p = await tarayici.newPage({ serviceWorkers: "block", viewport: { width: 1366, height: 768 } });
    p.setDefaultTimeout(30000);
    p.on("pageerror", e => {
      console.error(e.message);
      process.exitCode = 1;
    });
    await p.goto(adres + "/yaghane/");
    await p.fill("#ad", "ofis1");
    await p.fill("#sifre", "ofis-sifresi-1");
    await p.click("#gir");
    await p.waitForURL("**/yaghane/ofis.html*");
    await p.goto(adres + "/yaghane/ofis.html?saha=0#anahtar");
    await p.click('button:has-text("Fabrika anahtarı oluştur")');
    await p.waitForSelector("canvas.qr");
    const ornekAd = await p.evaluate(async () => {
      const { adAnahtari, adSifrele, parolaOku } = await import("/yaghane/js/anahtar.js");
      const sir = parolaOku(document.querySelector("p.parola").textContent);
      const anahtar = await adAnahtari(sir, "ornekyaghane");
      return adSifrele(anahtar, "ornekyaghane", "Örnek Üretici İğdeli Şahinoğlu Uzun Türkçe İsim Denemesi");
    });
    let adet = 10;
    let baslatma = 0;
    await p.route("**/api/yaghane/sira/*/baslat", async r => {
      baslatma++;
      await new Promise(coz => setTimeout(coz, 400));
      await r.fulfill({ status: 409, json: { hata: "CAKISMA", mesaj: "Deneme çakışması" } });
    });
    await p.route("**/api/yaghane/gun**", async r => {
      const cevap = await r.fetch({ headers: { ...r.request().headers(), "if-none-match": "" } });
      const v = await cevap.json();
      if (!v.ayar) {
        return r.fulfill({ response: cevap });
      }
      v.ayar.kasa_acik = true;
      v.ayar.kantar_acik = true;
      v.ayar.ucret_kg = 5;
      v.sira = Array.from({ length: adet }, (_, i) => ({
        id: i + 1, konum: i + 1, sira_no: i + 1, kod: String(1000 + i), gun: v.gun,
        ad_sifreli: i === 0 ? ornekAd : null, kg: 500, kap: "kasa", kasa: 25, durum: "sirada", gelis: Date.now()
      }));
      v.ozet.bekleyen = adet;
      v.ozet.bekleyen_kg = adet * 500;
      await r.fulfill({ response: cevap, json: v });
    });
    await p.evaluate(() => localStorage.setItem("zd_saha_modu", "0"));
    await calistir(p, adres, sayi => {
      adet = sayi;
    }, () => baslatma, dizin);
  } finally {
    await tarayici?.close();
    sunucu.close();
  }
}
