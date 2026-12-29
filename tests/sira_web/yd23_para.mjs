// YD23 — para sayfaları: atlanan gün uyarısı, büyük tutar ve fazla tahsilat sorusu, teslim süzgeci sayıları, zs-110.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const yag = join(dirname(fileURLToPath(import.meta.url)), "../../web/sira/yaghane");
const al = (ad) => import(pathToFileURL(join(yag, "js", ad)).href);
const oku = (ad) => readFileSync(join(yag, ad), "utf8");
let n = 0;
let bad = 0;
function esit(a, b, m) {
  n++;
  if (JSON.stringify(a) !== JSON.stringify(b)) {
    bad++;
    console.log("FAIL " + m + "\n  beklenen " + JSON.stringify(b) + "\n  gelen    " + JSON.stringify(a));
  }
}

const K = await al("kasaHesap.js");
const H = await al("v6Hesap.js");
const { SURUM } = await al("surum.js");

esit(K.atlananGunler("2026-12-20", "2026-12-22"), ["2026-12-21"], "bir gün atlandı");
esit(K.atlananGunler("2026-12-21", "2026-12-22"), [], "dün kapatıldıysa atlanan yok");
esit(K.atlananGunler("2026-12-30", "2027-01-02"), ["2026-12-31", "2027-01-01"], "yıl geçişi");
esit(K.atlananGunler("2026-10-24", "2026-10-27"), ["2026-10-25", "2026-10-26"], "saat değişimi günü kaymaz");
esit(K.atlananGunler(null, "2026-12-22"), [], "okunamayan tarih boş");
esit(K.atlananGunler("2026-12-22", "2026-12-20"), [], "ters sıra boş");

esit(K.buyukTutarSorusu(50000 * 100, "50.000 TL"), null, "50.000 TL sorulmaz");
esit(K.buyukTutarSorusu(180000 * 100, "180.000 TL"), "180.000 TL yazdın, doğru mu?", "büyük tutar sorulur");

const yaz = (k) => k / 100 + " TL";
esit(K.fazlaTahsilatSorusu(235000, 235000, yaz), null, "borç kadar tahsilat sorulmaz");
esit(K.fazlaTahsilatSorusu(100000, 235000, yaz), null, "borçtan az sorulmaz");
esit(K.fazlaTahsilatSorusu(2350000, 235000, yaz), "Borcu 2350 TL, 23500 TL yazdın. Fazlası müşterinin alacağına yazılır. Doğru mu?", "on katı sorulur");
esit(K.fazlaTahsilatSorusu(100, -500, yaz).startsWith("Borcu yok"), true, "borcu olmayandan tahsilat sorulur");

const veri = {
  sira: [
    { id: 1, durum: "bitti", yag_kg: 200 }, { id: 2, durum: "bitti", yag_kg: null }, { id: 3, durum: "bitti", yag_kg: 0 },
    { id: 4, durum: "bitti", yag_kg: 90, teslim: 5 }, { id: 5, durum: "sirada" }, { id: 6, durum: "iptal" },
  ],
};
esit(H.teslimSuzgecSayilari(veri), { "": 3, hazir: 1, yagsiz: 2 }, "teslim edilen, sıradaki ve iptal sayılmaz");
esit(H.teslimSuzgecSayilari(null), { "": 0, hazir: 0, yagsiz: 0 }, "veri yokken sıfır");
esit(SURUM, "zs-110", "surum.js zs-110");
esit(oku("sw.js").includes('const SURUM = "zs-110";'), true, "sw.js zs-110");

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD23 para sayfaları (web)");
process.exit(bad ? 1 : 0);
