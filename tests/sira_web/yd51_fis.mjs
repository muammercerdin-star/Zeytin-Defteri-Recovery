// YD51 — fişteki yağ dağıtımı teslim edilen yağın tamamını gösterir.
import assert from "node:assert/strict";
import { sonucFisSatirlari } from "../../web/sira/yaghane/js/fis.js";

const fis = (yag, dagitim, ambalaj, yagOdeme = 0) => sonucFisSatirlari({
  fabrika: "F", kisaAd: "f", siraNo: 1, kod: "1", kg: 800, yag, birim: "litre", zaman: 1, dagitim,
  hesap: { yagOdeme, ambalaj, odemeler: [] },
}).map((x) => x.metin);
const mavi = [{ ad: "Mavi 30 lt × 3", kurus: 120000 }];
const satir = "Fabrikadan alınan bidona: ";
assert.ok(fis(195, { kendi: 110 }, mavi).includes(satir + "85 lt"));
assert.ok(fis(80, null, mavi).includes(satir + "80 lt"), "yağın tamamı fabrika bidonunda");
assert.ok(fis(120, { kendi: 50, emanet: 20 }, mavi, 12).includes(satir + "38 lt"), "hak yağı ve emanet düşülür");
assert.ok(!fis(195, { kendi: 195 }, mavi).some((x) => x.startsWith(satir)), "eski yeşil bidon kaydı değişmez");
assert.ok(!fis(48, { teneke: 3 }, mavi).some((x) => x.startsWith(satir)), "teneke iki kez yazılmaz");
assert.ok(!fis(100, { kendi: 90 }, []).some((x) => x.startsWith(satir)), "bidon alınmadıysa satır yok");
console.log("PASS YD51 fiş");
