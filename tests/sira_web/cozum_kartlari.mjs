// YD18 (D2) — Hazır çözüm kartları testleri (katalog kapsama, 2-4 adım, arıza kodu ve kategori seçimi, anahtar kartı).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const web = join(root, "web/sira/yaghane/js");

const CK = await import(pathToFileURL(join(web, "cozumKartlari.js")).href);
const HK = await import(pathToFileURL(join(web, "hataKodlari.js")).href);

let n = 0;
let bad = 0;
function check(ok, m) {
  n++;
  if (!ok) {
    bad++;
    console.log("FAIL " + m);
  }
}
function esit(a, b, m) {
  check(JSON.stringify(a) === JSON.stringify(b), m + ": " + JSON.stringify(a) + " beklenen " + JSON.stringify(b));
}

// 1) Tüm 8 kart mevcut, her birinde 2-4 adım ve sade Türkçe başlık/özet var
const beklenenIdler = ["kantar", "internet", "yazici", "ekran", "rakam", "kota", "anahtar", "diger"];
esit(CK.COZUM_KART_LISTESI.map((k) => k.id), beklenenIdler, "8 hazır çözüm kartı tanımlı");

for (const kart of CK.COZUM_KART_LISTESI) {
  check(typeof kart.baslik === "string" && kart.baslik.length >= 4, "başlık var: " + kart.id);
  check(typeof kart.ozet === "string" && kart.ozet.length >= 10, "özet var: " + kart.id);
  check(Array.isArray(kart.adimlar) && kart.adimlar.length >= 2 && kart.adimlar.length <= 4, "2-4 adım var: " + kart.id + " (" + kart.adimlar.length + ")");
}

// 2) Katalogdaki her arıza kodu geçerli bir çözüm kartına eşlenir
for (const h of HK.HATA_KODLARI) {
  const kart = CK.cozumKartiSec({ ariza_kodu: h.kod });
  check(Boolean(kart) && kart.id === h.cozum_kart, "kod çözüm kartına eşli: " + h.kod + " -> " + h.cozum_kart);
}

// 3) Özel senaryolar: kategori + arıza kodu eşleme
esit(CK.cozumKartiSec({ kategori: "kantar" }).id, "kantar", "kategori kantar -> kantar kartı");
esit(CK.cozumKartiSec({ kategori: "internet" }).id, "internet", "kategori internet -> internet kartı");
esit(CK.cozumKartiSec({ kategori: "yazici" }).id, "yazici", "kategori yazici -> yazici kartı");
esit(CK.cozumKartiSec({ kategori: "ekran" }).id, "ekran", "kategori ekran -> ekran kartı");
esit(CK.cozumKartiSec({ kategori: "rakam" }).id, "rakam", "kategori rakam -> rakam kartı");
esit(CK.cozumKartiSec({ kategori: "internet", ariza_kodu: "L-101" }).id, "kota", "L-101 kota kartını seçer");
esit(CK.cozumKartiSec({ kategori: "diger", ariza_kodu: "L-201" }).id, "kota", "L-201 kota kartını seçer");
esit(CK.cozumKartiSec({ ariza_kodu: "A-101" }).id, "anahtar", "A-101 anahtar kartını seçer");
esit(CK.cozumKartiSec({ ariza_kodu: "A-102" }).id, "anahtar", "A-102 anahtar kartını seçer");
esit(CK.cozumKartiSec({ ariza_kodu: "A-103" }).id, "anahtar", "A-103 anahtar kartını seçer");
esit(CK.cozumKartiSec({ kategori: "diger" }).id, "diger", "diger -> diger kartı");

// 4) Anahtar kartı güvenlik metni (destek anahtarı asla sormaz) ve yazıcı/kantar/internet anahtar adımları
const anahtarKart = CK.cozumKartiSec("anahtar");
const anahtarMetin = anahtarKart.ozet + " " + anahtarKart.adimlar.join(" ");
check(anahtarMetin.includes("patrondan isteyip") && anahtarMetin.includes("destek anahtarı asla sormaz"), "anahtar kartı güvenlik uyarısını taşır");

const yaziciMetin = CK.cozumKartiSec("yazici").adimlar.join(" ");
check(yaziciMetin.includes("Fişsiz teslim et"), "yazıcı kartında Fişsiz teslim et adımı var");

const kantarMetin = CK.cozumKartiSec("kantar").adimlar.join(" ");
check(kantarMetin.includes("\"Bağlan\" düğmesine") && kantarMetin.includes("elle"), "kantar kartında Kantara bağlan ve elle giriş var");

const sw = readFileSync(join(root, "web/sira/yaghane/sw.js"), "utf8");
check(sw.includes("/yaghane/js/cozumKartlari.js"), "sw.js cozumKartlari.js dosyasını önbelleğe alır");

console.log((bad ? "FAIL " + bad + "/" : "PASS ") + (n - bad) + "/" + n + " YD18 D2 hazır çözüm kartları (web)");
process.exit(bad ? 1 : 0);
