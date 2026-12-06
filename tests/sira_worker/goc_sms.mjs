// T11 göç testi (goc-sms.sql): olay CHECK listesi SMS_DURDU ile genişler, satırlar ve kimlikler korunur,
// yaghane SMS sütunları varsayılanları ve kısıtları eklenir, sms_kuyruk kurulur, sayı bekçisi ve yarım kalan
// çalışma davranışı sınanır. Sahte D1 (node:sqlite) üstünde; gerçek göç dosyaları okunur.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const SEMA = readFileSync(join(dir, "schema.sql"), "utf8");
const GOC_KOD = readFileSync(join(dir, "goc-olay-kod.sql"), "utf8");
const GOC_SMS = readFileSync(join(dir, "goc-sms.sql"), "utf8");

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

const ESKI_KODLAR = [
  "IPTAL", "KILO_DEGISTI", "TARIFE_ALTI", "KASA_SILINDI", "HAT_DURDU", "RANDIMAN",
  "CARI_DUZELTME", "KASA_EZILDI", "KAPANIS_DEGISTI", "STOK_UYARI", "TARTIM_DEGISTI",
];

// ---------------------------------------------------------------- 1) Mevcut şema + veri üstüne göç
const db = new D1();
db.exec(SEMA);
db.exec(
  "INSERT INTO yaghane (id, ad, kisa_ad, kapasite_kg_saat, gun_baslangic, olusturma) " +
    "VALUES (1, 'Örnek Yağhane', 'ornek', 1000, '05:00', 1000)"
);
db.exec("INSERT INTO olay (id, yaghane_id, zaman, kod, sira_id, kullanici_id, eski, yeni) VALUES (1, 1, 1000, 'IPTAL', 7, 3, 200, NULL)");
db.exec("INSERT INTO olay (id, yaghane_id, zaman, kod, sira_id, kullanici_id, eski, yeni) VALUES (4, 1, 2000, 'CARI_DUZELTME', 8, 3, NULL, NULL)");
db.exec("INSERT INTO olay (id, yaghane_id, zaman, kod, sira_id, kullanici_id, eski, yeni) VALUES (9, 1, 3000, 'RANDIMAN', 9, NULL, 5.0, 6.2)");
db.exec("DELETE FROM olay WHERE id = 9");

check(hataVerir(db, "INSERT INTO olay (yaghane_id, zaman, kod) VALUES (1, 4000, 'SMS_DURDU')"), "göç öncesi SMS_DURDU reddedilir");
const once = (await db.prepare("SELECT id, yaghane_id, zaman, kod, sira_id, kasa_id, kullanici_id, eski, yeni FROM olay ORDER BY id").all()).results;

db.exec(GOC_SMS);

const sonra = (await db.prepare("SELECT id, yaghane_id, zaman, kod, sira_id, kasa_id, kullanici_id, eski, yeni FROM olay ORDER BY id").all()).results;
esit(sonra, once, "göç sonrası: olay satırları ve kimlikleri birebir korunur");
check(!hataVerir(db, "INSERT INTO olay (yaghane_id, zaman, kod) VALUES (1, 4000, 'SMS_DURDU')"), "göç sonrası SMS_DURDU yazılır");
const yeniOlay = await db.prepare("SELECT MAX(id) AS son FROM olay").first();
esit(yeniOlay.son, 5, "kimlik sayacı en büyük mevcut kimlikten (4) devam eder");
check(hataVerir(db, "INSERT INTO olay (yaghane_id, zaman, kod) VALUES (1, 4000, 'BILINMEYEN')"), "bilinmeyen kod yine reddedilir");
for (const kod of ESKI_KODLAR) {
  check(!hataVerir(db, "INSERT INTO olay (yaghane_id, zaman, kod) VALUES (1, 4100, '" + kod + "')"), "eski kodlar geçerli: " + kod);
}

// ---------------------------------------------------------------- 2) yaghane varsayılanları ve CHECK'ler
const y = await db.prepare("SELECT sms_acik, sms_esik_kisi, sms_saglayici, sms_gunluk_limit, sms_durdu_zaman FROM yaghane WHERE id = 1").first();
esit([y.sms_acik, y.sms_esik_kisi, y.sms_saglayici, y.sms_gunluk_limit, y.sms_durdu_zaman], [0, 2, null, 200, null], "yaghane SMS sütun varsayılanları");
check(hataVerir(db, "UPDATE yaghane SET sms_acik = 2 WHERE id = 1"), "sms_acik = 2 CHECK reddi");
check(hataVerir(db, "UPDATE yaghane SET sms_esik_kisi = 0 WHERE id = 1"), "sms_esik_kisi = 0 CHECK reddi");
check(hataVerir(db, "UPDATE yaghane SET sms_esik_kisi = 11 WHERE id = 1"), "sms_esik_kisi = 11 CHECK reddi");
check(!hataVerir(db, "UPDATE yaghane SET sms_esik_kisi = 10 WHERE id = 1"), "sms_esik_kisi = 10 geçerli");

// ---------------------------------------------------------------- 3) sms_kuyruk kısıtları ve indeksler
check(!hataVerir(db, "INSERT INTO sms_kuyruk (yaghane_id, sira_id, olay_tur, tel_sifreli, op_id, olusturma_zaman) VALUES (1, 10, 'SIRA_YAKLASTI', '1.abc', 'sms:1:10:SIRA_YAKLASTI', 5000)"), "sms_kuyruk geçerli satır yazılır");
const ks = await db.prepare("SELECT durum, deneme, hata_kod, tetik_zaman, gonderim_zaman FROM sms_kuyruk WHERE op_id = 'sms:1:10:SIRA_YAKLASTI'").first();
esit([ks.durum, ks.deneme, ks.hata_kod, ks.tetik_zaman, ks.gonderim_zaman], ["BEKLIYOR", 0, null, null, null], "sms_kuyruk varsayılanları");
check(hataVerir(db, "INSERT INTO sms_kuyruk (yaghane_id, sira_id, olay_tur, tel_sifreli, op_id, olusturma_zaman) VALUES (1, 10, 'SIRA_YAKLASTI', '1.abc', 'sms:1:10:SIRA_YAKLASTI', 5001)"), "op_id UNIQUE çift satırı engeller");
check(hataVerir(db, "INSERT INTO sms_kuyruk (yaghane_id, sira_id, olay_tur, tel_sifreli, op_id, olusturma_zaman) VALUES (1, 10, 'BASKA', '1.abc', 'sms:1:10:BASKA', 5001)"), "geçersiz olay_tur CHECK reddi");
check(hataVerir(db, "INSERT INTO sms_kuyruk (yaghane_id, sira_id, olay_tur, durum, op_id, olusturma_zaman) VALUES (1, 10, 'SIKIM_BITTI', 'YOK', 'sms:1:10:SIKIM_BITTI', 5001)"), "geçersiz durum CHECK reddi");

const indeksler = (await db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'sms_kuyruk' ORDER BY name").all()).results.map((r) => r.name);
check(indeksler.includes("sms_kuyruk_yaghane") && indeksler.includes("sms_kuyruk_sira"), "sms_kuyruk indeksleri kuruldu");

// ---------------------------------------------------------------- 4) İkinci çalıştırma, yarım kalan çalıştırma, bekçi ve kod listesi
const olaySayisiOnce = (await db.prepare("SELECT COUNT(*) AS n FROM olay").first()).n;
check(hataVerir(db, GOC_SMS), "ikinci çalıştırma duplicate column ile durur (olay verisi korunur)");
const olaySayisiSonra = (await db.prepare("SELECT COUNT(*) AS n FROM olay").first()).n;
esit(olaySayisiSonra, olaySayisiOnce, "ikinci çalıştırmada olay satırları kaybedilmez");

const yarimOnce = (await db.prepare("SELECT id, kod FROM olay ORDER BY id").all()).results;
db.exec("CREATE TABLE olay_yeni (id INTEGER PRIMARY KEY)");
check(hataVerir(db, GOC_SMS), "yarım kalan göçte olay_yeni varken ilk satırda durur");
esit((await db.prepare("SELECT id, kod FROM olay ORDER BY id").all()).results, yarimOnce, "yarım kalan göçte olay tablosuna dokunulmaz");
db.exec("DROP TABLE olay_yeni");

// Sayı bekçisi uyuşmazlığı simülasyonu
const denetimDb = new D1();
denetimDb.exec(SEMA);
denetimDb.exec("INSERT INTO yaghane (id, ad, kisa_ad, kapasite_kg_saat, gun_baslangic, olusturma) VALUES (1, 'A', 'ornek', 1000, '05:00', 1)");
denetimDb.exec("INSERT INTO olay (id, yaghane_id, zaman, kod) VALUES (1, 1, 100, 'IPTAL')");
denetimDb.exec("CREATE TABLE olay_yeni (id INTEGER PRIMARY KEY)");
check(
  hataVerir(
    denetimDb,
    "CREATE TABLE goc_sms_denetim (esit INTEGER NOT NULL CHECK (esit = 1)); " +
      "INSERT INTO goc_sms_denetim (esit) SELECT CASE WHEN (SELECT COUNT(*) FROM olay) = (SELECT COUNT(*) FROM olay_yeni) THEN 1 ELSE 0 END;"
  ),
  "sayı bekçisi satır sayısı uyuşmazlığında hata verir"
);

// Göç başlık ve kod listesi kontrolleri
check(/^-- UYARI:/.test(GOC_SMS), "göç dosyasının başında uyarı yorumu var");
check(GOC_SMS.includes("SELECT COUNT(*) AS olay_once") && GOC_SMS.includes("SELECT COUNT(*) AS olay_sonra"), "kopyadan önce ve sonra satır sayısı SELECT'leri var");
esit(kodlar(GOC_SMS), [...kodlar(GOC_KOD), "SMS_DURDU"], "olay kod listesi goc-olay-kod.sql listesi + SMS_DURDU");

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " T11 goc-sms");
process.exit(bad ? 1 : 0);
