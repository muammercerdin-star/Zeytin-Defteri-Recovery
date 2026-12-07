// T5 sıralı göç testi (goc-sms.sql -> goc-bakim.sql -> goc-stok.sql):
// main'deki mevcut tüm olay kodları (SMS_DURDU, BAKIM_UYARI, ARIZA_KAYDI, STOK_UYARI dahil 14 kod) ve mevcut olay
// satırları/kimlikleri korunur; tank, stok_hareket, ambalaj_hareket, pirina tabloları ve yaghane eşik sütunları kurulur.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";
import { gocsuzYap } from "./gocsuz.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const SEMA = readFileSync(join(dir, "schema.sql"), "utf8");
const GOC_SMS = readFileSync(join(dir, "goc-sms.sql"), "utf8");
const GOC_BAKIM = readFileSync(join(dir, "goc-bakim.sql"), "utf8");
const GOC_STOK = readFileSync(join(dir, "goc-stok.sql"), "utf8");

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
function hataVerir(db, sql) {
  try {
    db.exec(sql);
  } catch {
    return true;
  }
  return false;
}
function kodlar(sql) {
  const parca = /CREATE TABLE[^;]*?olay[^;]*?CHECK \(kod IN \(([^)]*)\)\)/s.exec(sql);
  return parca ? [...parca[1].matchAll(/'([A-Z_]+)'/g)].map((m) => m[1]) : [];
}

const TUM_KODLAR = [
  "IPTAL", "KILO_DEGISTI", "TARIFE_ALTI", "KASA_SILINDI", "HAT_DURDU", "RANDIMAN",
  "CARI_DUZELTME", "KASA_EZILDI", "KAPANIS_DEGISTI", "STOK_UYARI", "TARTIM_DEGISTI",
  "SMS_DURDU", "BAKIM_UYARI", "ARIZA_KAYDI",
];

// ---------------------------------------------------------------- 1) Sıralı göç: goc-sms -> goc-bakim -> goc-stok
const db = new D1();
db.exec(SEMA);
gocsuzYap(db);
for (const dosya of ["goc-patron.sql", "goc-olay.sql", "goc-olay-kod.sql", "goc-cari.sql", "goc-kasa.sql"]) {
  db.exec(readFileSync(join(dir, dosya), "utf8"));
}
db.exec(
  "INSERT INTO yaghane (id, ad, kisa_ad, kapasite_kg_saat, gun_baslangic, olusturma) " +
    "VALUES (1, 'Örnek Yağhane', 'ornek', 1000, '05:00', 1000)"
);
db.exec("INSERT INTO olay (id, yaghane_id, zaman, kod, sira_id, kullanici_id, eski, yeni) VALUES (1, 1, 1000, 'IPTAL', 7, 3, 200, NULL)");
db.exec("INSERT INTO olay (id, yaghane_id, zaman, kod, sira_id, kullanici_id, eski, yeni) VALUES (4, 1, 2000, 'TARIFE_ALTI', 8, 3, 5.0, 4.0)");

db.exec(GOC_SMS);
db.exec("INSERT INTO olay (id, yaghane_id, zaman, kod) VALUES (7, 1, 3000, 'SMS_DURDU')");

db.exec(GOC_BAKIM);
db.exec("INSERT INTO olay (id, yaghane_id, zaman, kod, kasa_id, eski, yeni) VALUES (11, 1, 4000, 'BAKIM_UYARI', 2, 15, 500)");
db.exec("INSERT INTO olay (id, yaghane_id, zaman, kod, kasa_id, eski) VALUES (12, 1, 4500, 'ARIZA_KAYDI', 2, 30)");

const stokOncesiOlaylar = (
  await db.prepare("SELECT id, yaghane_id, zaman, kod, sira_id, kasa_id, kullanici_id, eski, yeni FROM olay ORDER BY id").all()
).results;

db.exec(GOC_STOK);

const stokSonrasiOlaylar = (
  await db.prepare("SELECT id, yaghane_id, zaman, kod, sira_id, kasa_id, kullanici_id, eski, yeni FROM olay ORDER BY id").all()
).results;
esit(stokSonrasiOlaylar, stokOncesiOlaylar, "sıralı göç sonrası tüm olay satırları ve kimlikleri birebir korunur");

esit(kodlar(GOC_STOK), TUM_KODLAR, "goc-stok.sql içindeki olay CHECK listesi 14 kodun tamamını içerir");
for (const kod of TUM_KODLAR) {
  check(!hataVerir(db, "INSERT INTO olay (yaghane_id, zaman, kod) VALUES (1, 5000, '" + kod + "')"), "kod yazılabilir: " + kod);
}
check(hataVerir(db, "INSERT INTO olay (yaghane_id, zaman, kod) VALUES (1, 5100, 'BILINMEYEN_KOD')"), "bilinmeyen olay kodu reddedilir");

const sonKimlik = await db.prepare("SELECT MAX(id) AS son FROM olay").first();
esit(sonKimlik.son, 12 + TUM_KODLAR.length, "olay kimlik sayacı en büyük mevcut kimlikten devam eder");

// ---------------------------------------------------------------- 2) Tablolar, varsayılanlar, CHECK ve UNIQUE kısıtları
const yh = await db.prepare("SELECT teneke16_esik, bidon5_esik FROM yaghane WHERE id = 1").first();
esit([yh.teneke16_esik, yh.bidon5_esik], [20, 20], "yaghane ambalaj eşik varsayılanları");
check(hataVerir(db, "UPDATE yaghane SET teneke16_esik = -1 WHERE id = 1"), "negatif teneke16_esik reddedilir");
check(hataVerir(db, "UPDATE yaghane SET bidon5_esik = -1 WHERE id = 1"), "negatif bidon5_esik reddedilir");

check(!hataVerir(db, "INSERT INTO tank (yaghane_id, ad, tur, kapasite_lt) VALUES (1, 'Hak 1', 'HAK', 2000)"), "HAK tankı eklenir");
check(!hataVerir(db, "INSERT INTO tank (yaghane_id, ad, tur, kapasite_lt) VALUES (1, 'Alım 1', 'ALIM', 3000)"), "ALIM tankı eklenir");
check(!hataVerir(db, "INSERT INTO tank (yaghane_id, ad, tur, kapasite_lt) VALUES (1, 'Emanet 1', 'EMANET', 5000)"), "EMANET tankı eklenir");
check(!hataVerir(db, "INSERT INTO tank (yaghane_id, ad, tur, kapasite_lt) VALUES (1, 'Yedek', 'DIGER', 1000)"), "DIGER tankı eklenir");
check(hataVerir(db, "INSERT INTO tank (yaghane_id, ad, tur, kapasite_lt) VALUES (1, 'Bozuk', 'YOK', 1000)"), "geçersiz tank türü reddedilir");
check(hataVerir(db, "INSERT INTO tank (yaghane_id, ad, tur, kapasite_lt) VALUES (1, 'Sıfır', 'HAK', 0)"), "0 kapasiteli tank reddedilir");

check(
  !hataVerir(db, "INSERT INTO stok_hareket (yaghane_id, tank_id, zaman, lt, yon, op_id) VALUES (1, 1, 6000, 42.5, 'GIRIS', 'op-st-1')"),
  "stok_hareket geçerli satır yazılır"
);
const sh = await db.prepare("SELECT silindi, sira_id, uretici_id, aciklama_sifreli FROM stok_hareket WHERE op_id = 'op-st-1'").first();
esit([sh.silindi, sh.sira_id, sh.uretici_id, sh.aciklama_sifreli], [0, null, null, null], "stok_hareket varsayılanları");
check(
  hataVerir(db, "INSERT INTO stok_hareket (yaghane_id, tank_id, zaman, lt, yon, op_id) VALUES (1, 1, 6001, 10, 'GIRIS', 'op-st-1')"),
  "stok_hareket op_id UNIQUE kısıtı"
);
check(
  hataVerir(db, "INSERT INTO stok_hareket (yaghane_id, tank_id, zaman, lt, yon, op_id) VALUES (1, 1, 6001, 10, 'DEVIR', 'op-st-2')"),
  "stok_hareket geçersiz yön reddedilir"
);

check(
  !hataVerir(db, "INSERT INTO ambalaj_hareket (yaghane_id, tur, adet, yon, zaman, op_id) VALUES (1, 'TENEKE16', 50, 'GIRIS', 6000, 'op-amb-1')"),
  "ambalaj_hareket geçerli satır yazılır"
);
check(
  hataVerir(db, "INSERT INTO ambalaj_hareket (yaghane_id, tur, adet, yon, zaman, op_id) VALUES (1, 'TENEKE16', 10, 'GIRIS', 6001, 'op-amb-1')"),
  "ambalaj_hareket op_id UNIQUE kısıtı"
);
check(
  hataVerir(db, "INSERT INTO ambalaj_hareket (yaghane_id, tur, adet, yon, zaman, op_id) VALUES (1, 'VARIL', 10, 'GIRIS', 6001, 'op-amb-2')"),
  "ambalaj_hareket geçersiz tür reddedilir"
);

check(!hataVerir(db, "INSERT INTO pirina (yaghane_id, gun, ton) VALUES (1, '2026-12-07', 4.2)"), "pirina satırı yazılır");
check(hataVerir(db, "INSERT INTO pirina (yaghane_id, gun, ton) VALUES (1, '2026-12-07', 5.0)"), "pirina PRIMARY KEY (yaghane_id, gun) kısıtı");

// İndeksler ve yeniden çalıştırma güvenliği
const indeksler = (
  await db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' ORDER BY name").all()
).results.map((r) => r.name);
for (const idx of ["tank_yaghane", "stok_yaghane", "stok_tank", "stok_sira", "stok_uretici", "ambalaj_yaghane", "ambalaj_tur", "pirina_yaghane"]) {
  check(indeksler.includes(idx), "indeks kuruldu: " + idx);
}

const olayOnceSayi = (await db.prepare("SELECT COUNT(*) AS c FROM olay").first()).c;
check(hataVerir(db, GOC_STOK), "goc-stok.sql ikinci çalıştırmada duplicate column ile durur");
esit((await db.prepare("SELECT COUNT(*) AS c FROM olay").first()).c, olayOnceSayi, "ikinci çalıştırmada olay satırları korunur");

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " T5 goc-stok");
process.exit(bad ? 1 : 0);
