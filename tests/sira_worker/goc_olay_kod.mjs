// T3a GÖÇ 1 (goc-olay-kod.sql): olay tablosu yeni CHECK listesiyle yeniden kurulur. Satırlar ve kimlikleri korunur,
// yeni kod yazılabilir, bilinmeyen kod reddedilir, kimlik sayacı geri gitmez. İki kez çalıştırma ve yarım kalan
// çalıştırma davranışı da sınanır. Sahte D1 (node:sqlite) üstünde; gerçek göç dosyaları okunur.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";
import { gocsuzYap } from "./gocsuz.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const GOC_OLAY = readFileSync(join(dir, "goc-olay.sql"), "utf8");
const GOC_KOD = readFileSync(join(dir, "goc-olay-kod.sql"), "utf8");
const SEMA = readFileSync(join(dir, "schema.sql"), "utf8");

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

const ESKI_KODLAR = ["IPTAL", "KILO_DEGISTI", "TARIFE_ALTI", "KASA_SILINDI", "HAT_DURDU", "RANDIMAN"];
const YENI_KODLAR = ["CARI_DUZELTME", "KASA_EZILDI", "KAPANIS_DEGISTI", "STOK_UYARI", "TARTIM_DEGISTI"];

function hataVerir(db, sql) {
  try {
    db.exec(sql);
  } catch {
    return true;
  }
  return false;
}

function olayYaz(db, id, kod) {
  const idSql = id === null ? "NULL" : String(id);
  db.exec("INSERT INTO olay (id, yaghane_id, zaman, kod, sira_id, kullanici_id, eski, yeni) VALUES (" + idSql + ", 1, 1000, '" + kod + "', 7, 3, 1.5, 2.5)");
}

async function satirlar(db) {
  const r = await db.prepare("SELECT id, yaghane_id, zaman, kod, sira_id, kasa_id, kullanici_id, eski, yeni FROM olay ORDER BY id").all();
  return r.results;
}

/** CHECK listesindeki kodlar (SQL metninden). */
function kodlar(sql) {
  const parca = /CREATE TABLE[^;]*?olay[^;]*?CHECK \(kod IN \(([^)]*)\)\)/s.exec(sql);
  return parca ? [...parca[1].matchAll(/'([A-Z_]+)'/g)].map((m) => m[1]) : [];
}

// ---------------------------------------------------------------- canlıdaki gibi: goc-olay.sql (eski CHECK) + veri
const db = new D1();
db.exec(SEMA);
gocsuzYap(db);
db.exec(GOC_OLAY);
olayYaz(db, 1, "IPTAL");
olayYaz(db, 2, "KILO_DEGISTI");
olayYaz(db, 5, "RANDIMAN");
olayYaz(db, 9, "HAT_DURDU");
db.exec("DELETE FROM olay WHERE id = 9");
check(hataVerir(db, "INSERT INTO olay (yaghane_id, zaman, kod) VALUES (1, 1, 'CARI_DUZELTME')"), "göç öncesi: yeni kod reddedilir (eski CHECK)");
const once = await satirlar(db);

// ---------------------------------------------------------------- göç
db.exec(GOC_KOD);
esit(await satirlar(db), once, "göç sonrası: bütün satırlar ve kimlikleri aynen korunur");
for (const kod of YENI_KODLAR) {
  check(!hataVerir(db, "INSERT INTO olay (yaghane_id, zaman, kod) VALUES (1, 2, '" + kod + "')"), "göç sonrası: yeni kod yazılabilir: " + kod);
}
for (const kod of ESKI_KODLAR) {
  check(!hataVerir(db, "INSERT INTO olay (yaghane_id, zaman, kod) VALUES (1, 3, '" + kod + "')"), "göç sonrası: eski kod da yazılır: " + kod);
}
check(hataVerir(db, "INSERT INTO olay (yaghane_id, zaman, kod) VALUES (1, 4, 'BILINMEYEN')"), "göç sonrası: bilinmeyen kod reddedilir");
check(hataVerir(db, "INSERT INTO olay (yaghane_id, zaman, kod) VALUES (1, 4, 'cari_duzeltme')"), "göç sonrası: küçük harfli kod reddedilir");
const ilkYeni = await db.prepare("SELECT MIN(id) AS m FROM olay WHERE zaman = 2").first();
esit(ilkYeni.m, 6, "kimlik sayacı: yeni olay en büyük kimliğin (5) arkasından gelir, eski kimlik tekrar verilmez");
const indeks = await db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'olay'").all();
esit(indeks.results.map((x) => x.name), ["olay_yaghane"], "indeks yeniden kuruldu");
const artik = await db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'olay_yeni'").first();
esit(artik.n, 0, "geçici tablo kalmadı");
const seq = await db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'sqlite_sequence'").first();
esit(seq.n, 0, "AUTOINCREMENT yok: sqlite_sequence kullanılmıyor (kimlik en büyük satırdan devam eder)");

// ---------------------------------------------------------------- ikinci (temiz) çalıştırma: zararsız
const ikinciOnce = await satirlar(db);
let ikinciHata = null;
try {
  db.exec(GOC_KOD);
} catch (e) {
  ikinciHata = e;
}
esit(ikinciHata, null, "temiz ikinci çalıştırma hata vermez");
esit(await satirlar(db), ikinciOnce, "ikinci çalıştırmadan sonra da satırlar ve kimlikler aynı");
check(hataVerir(db, "INSERT INTO olay (yaghane_id, zaman, kod) VALUES (1, 4, 'BILINMEYEN')"), "ikinci çalıştırmadan sonra CHECK yerinde");

// ---------------------------------------------------------------- yarım kalmış çalıştırma: dokunmadan durur
const yarimOnce = await satirlar(db);
db.exec("CREATE TABLE olay_yeni (id INTEGER PRIMARY KEY)");
check(hataVerir(db, GOC_KOD), "yarım kalmış göçte (olay_yeni duruyor) dosya ilk satırda hatayla durur");
esit(await satirlar(db), yarimOnce, "yarım kalmış göçte olay tablosuna dokunulmaz");
db.exec("DROP TABLE olay_yeni");

// ---------------------------------------------------------------- schema.sql ile göç aynı listeyi taşır
esit(kodlar(GOC_KOD), [...ESKI_KODLAR, ...YENI_KODLAR], "göç dosyasındaki kod listesi");
esit(kodlar(SEMA), [...ESKI_KODLAR, ...YENI_KODLAR, "BAKIM_UYARI", "ARIZA_KAYDI"], "schema.sql T13 kodlarıyla güncel");
check(/^-- UYARI:/.test(GOC_KOD), "göç dosyasının başında uyarı yorumu var (IF NOT EXISTS ile korunmaz)");
const temiz = new D1();
temiz.exec(SEMA);
for (const kod of YENI_KODLAR) {
  check(!hataVerir(temiz, "INSERT INTO olay (yaghane_id, zaman, kod) VALUES (1, 2, '" + kod + "')"), "yeni kurulumda (schema.sql) yeni kod yazılır: " + kod);
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " T3a goc-olay-kod");
process.exit(bad ? 1 : 0);
