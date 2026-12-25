// YD42 İş 2: web/sira/yaghane/js/stokHesap.js'ten ambalaj adları, yeşil bidon eşik/uyarı kuralı ve tank toplamı
// beklenenlerini üretir. DepoModelTest.java bu çıktıyla birebir eşleşmeyi doğrular.
// Kullanım: node stok.mjs <stokHesap.js> <cikti.json>
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [, , stokHesapYolu, cikti] = process.argv;
if (!stokHesapYolu || !cikti) {
  console.error("kullanım: node stok.mjs <stokHesap.js> <cikti.json>");
  process.exit(2);
}

const S = await import(pathToFileURL(resolve(stokHesapYolu)).href);

const adlar = {};
for (const [kod] of S.AMBALAJ_TURLERI) {
  adlar[kod] = S.ambalajTuruAdi(kod);
}

const varsayilanUyari = S.ambalajOzeti(
  [
    { tur: "TENEKE16", yon: "GIRIS", adet: 30, silindi: 0 },
    { tur: "BIDON5", yon: "GIRIS", adet: 25, silindi: 0 },
    { tur: "BIDON_YESIL", yon: "GIRIS", adet: 20, silindi: 0 },
    { tur: "BIDON_YESIL", yon: "CIKIS", adet: 14, silindi: 0 },
  ],
  null
);

const varsayilanYeterli = S.ambalajOzeti(
  [
    { tur: "BIDON_YESIL", yon: "GIRIS", adet: 15, silindi: 0 },
    { tur: "BIDON_YESIL", yon: "CIKIS", adet: 5, silindi: 0 },
  ],
  null
);

const hareketsiz = S.ambalajOzeti([], null);

const ozelEsik = S.ambalajOzeti(
  [
    { tur: "BIDON_YESIL", yon: "GIRIS", adet: 20, silindi: 0 },
    { tur: "BIDON_YESIL", yon: "CIKIS", adet: 8, silindi: 0 },
  ],
  { teneke16_esik: 20, bidon5_esik: 20, bidon_yesil_esik: 15 }
);

const tanklar = [
  { id: 1, ad: "Hak Tankı", tur: "HAK", kapasite_lt: 1000, aktif: 1, dolu_lt: 925.5 },
  { id: 2, ad: "Emanet Tankı", tur: "EMANET", kapasite_lt: 2000, aktif: 1, dolu_lt: 180 },
  { id: 3, ad: "Pasif Tank", tur: "DIGER", kapasite_lt: 500, aktif: 0, dolu_lt: 490 },
];
let aktifToplam = 0;
const tankDurumlari = tanklar.map((t) => {
  const d = S.tankDurumu(t);
  if (d.aktif) {
    aktifToplam += d.doluLt;
  }
  return { id: t.id, aktif: d.aktif, dolu_lt: d.doluLt, doluluk_yuzde: d.dolulukYuzde, uyari: d.uyari };
});

const sonuc = {
  kaynak: "web/sira/yaghane/js/stokHesap.js",
  adlar,
  senaryolar: {
    varsayilan_uyari: varsayilanUyari,
    varsayilan_yeterli: varsayilanYeterli,
    hareketsiz,
    ozel_esik: ozelEsik,
  },
  tanklar,
  tank_durumlari: tankDurumlari,
  aktif_tank_toplam_lt: S.yuvarla2(aktifToplam),
};

writeFileSync(cikti, JSON.stringify(sonuc, null, 2) + "\n", "utf8");
