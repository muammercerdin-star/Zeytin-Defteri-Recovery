// YD42 İş 6: Sunucunun /api/yaghane/olaylar ucundan gelebilen tüm kodları (goc-iz-2.sql + iz.mjs UYARI_OLAY_KOSULU)
// ve web/sira/yaghane/js/izHesap.js OLAY_ADLARI karşılıklarını OlayModelTest için üretir.
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const [, , gocYol, izYol, izHesapYol, cikti] = process.argv;
if (!gocYol || !izYol || !izHesapYol || !cikti) {
  console.error("kullanım: node olay.mjs <goc-iz-2.sql> <iz.mjs> <izHesap.js> <cikti.json>");
  process.exit(2);
}

const gocSql = readFileSync(gocYol, "utf8");
const checkMatch = /kod TEXT NOT NULL CHECK\s*\(kod IN\s*\(([\s\S]*?)\)\)/m.exec(gocSql);
if (!checkMatch) {
  throw new Error("goc-iz-2.sql içinde olay.kod CHECK listesi bulunamadı");
}
const tumKodlar = Array.from(checkMatch[1].matchAll(/'([A-Z0-9_]+)'/g), (m) => m[1]);

const izKaynak = readFileSync(izYol, "utf8");
const kosulMatch = /export const UYARI_OLAY_KOSULU\s*=([\s\S]*?);/m.exec(izKaynak);
if (!kosulMatch) {
  throw new Error("iz.mjs içinde UYARI_OLAY_KOSULU bulunamadı");
}
const notInMatch = /NOT IN\s*\(([\s\S]*?)\)/m.exec(kosulMatch[1]);
if (!notInMatch) {
  throw new Error("UYARI_OLAY_KOSULU içinde NOT IN listesi bulunamadı");
}
const haric = new Set(Array.from(notInMatch[1].matchAll(/'([A-Z0-9_]+)'/g), (m) => m[1]));
const uyariKodlari = tumKodlar.filter((k) => !haric.has(k));

const izHesap = await import(pathToFileURL(izHesapYol).href);
const olayAdlari = {};
for (const kod of uyariKodlari) {
  olayAdlari[kod] = izHesap.OLAY_ADLARI[kod] || null;
}

writeFileSync(
  cikti,
  JSON.stringify(
    {
      kaynak: "cloud/zeytin-sira/goc-iz-2.sql + cloud/zeytin-sira/src/iz.mjs + web/sira/yaghane/js/izHesap.js",
      tum_kod_sayisi: tumKodlar.length,
      haric_sayisi: haric.size,
      uyari_kodlari: uyariKodlari,
      olay_adlari: olayAdlari,
    },
    null,
    1
  ) + "\n",
  "utf8"
);
