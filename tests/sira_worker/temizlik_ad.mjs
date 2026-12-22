// YD19.4 (A): şifreli adın ömrü. Teslimden 24 saat sonra; iptalde gelişten 24 saat sonra; yağını almamışta gelişten
// 7 gün sonra (her durumda üst sınır gelişten 7 gün). Maske, bul_* ve plaka 24 saatte kalır. sira.teslim yoksa eski
// 24 saat kuralı. Ayrıca okunan satır ölçümü: eski ve yeni UPDATE aynı sira_gelis aralığını tarar.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const { temizle, adVeBulTemizlikSorgusu, AD_SIFRELI_UST_OMUR_MS } = await import(join(dir, "src/temizlik.mjs"));
const { SAAT, GUN_MS } = await import(join(dir, "src/zaman.mjs"));
const tohum = await import(join(dir, "tohum.mjs"));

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

const T = Date.parse("2026-12-10T08:00:00Z");
const AD = "1." + "A".repeat(40);
const MASKE = "1." + "M".repeat(56);
const PLAKA = "1." + "P".repeat(44);

async function kur(teslimSutunu) {
  const db = new D1();
  db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
  if (!teslimSutunu) {
    db.exec("ALTER TABLE sira DROP COLUMN teslim");
  }
  const a = tohum.argumanlar(["--fabrika", "[FABRİKA]", "--kisa", "ortahan", "--ofis", "ofis1", "--havuzcu", "havuz1", "--tekrar", "2000"]);
  db.exec(await tohum.tohumSql(a, { ofis: "ofis-sifresi-1", havuzcu: "havuz-sifresi-1" }, T));
  return db;
}

let siraNo = 0;
async function ekle(db, { durum, gelis, teslim = null }) {
  siraNo++;
  const kod = String(1000 + siraNo);
  const token = ("t" + siraNo).padEnd(22, "x");
  const sutunlar = ["yaghane_id", "gun", "sira_no", "konum", "kod", "token", "ad_sifreli", "ad_maske", "bul_tuz", "bul_ozet",
    "plaka_sifreli", "kasa", "kg", "durum", "gelis"];
  const degerler = [1, "2026-12-01", siraNo, siraNo, kod, token, AD, MASKE, "tuz", "ozet", PLAKA, 3, 200, durum, gelis];
  if (teslim !== null) {
    sutunlar.push("teslim");
    degerler.push(teslim);
  }
  const yer = sutunlar.map(() => "?").join(", ");
  await db.prepare("INSERT INTO sira (" + sutunlar.join(", ") + ") VALUES (" + yer + ")").bind(...degerler).run();
  return token;
}

async function satir(db, token) {
  return db.prepare("SELECT ad_sifreli, ad_maske, bul_tuz, bul_ozet, plaka_sifreli FROM sira WHERE token = ?").bind(token).first();
}

for (const teslimSutunu of [true, false]) {
  const etiket = teslimSutunu ? "teslim sütunlu" : "teslim sütunsuz";
  const db = await kur(teslimSutunu);
  const simdi = T + 10 * GUN_MS;
  const bekleyen25s = await ekle(db, { durum: "sirada", gelis: simdi - 25 * SAAT });
  const bekleyen6g = await ekle(db, { durum: "bitti", gelis: simdi - 6 * GUN_MS });
  const isleniyor2g = await ekle(db, { durum: "isleniyor", gelis: simdi - 2 * GUN_MS });
  const teslim25s = await ekle(db, { durum: "bitti", gelis: simdi - 3 * GUN_MS, teslim: teslimSutunu ? simdi - 25 * SAAT : null });
  const teslim23s = await ekle(db, { durum: "bitti", gelis: simdi - 3 * GUN_MS, teslim: teslimSutunu ? simdi - 23 * SAAT : null });
  const iptal25s = await ekle(db, { durum: "iptal", gelis: simdi - 25 * SAAT });
  const eski8g = await ekle(db, { durum: "bitti", gelis: simdi - 8 * GUN_MS });
  const taze = await ekle(db, { durum: "sirada", gelis: simdi - 2 * SAAT });
  await temizle(db, simdi);

  const hepsi = [bekleyen25s, bekleyen6g, isleniyor2g, teslim25s, teslim23s, iptal25s, eski8g];
  for (const tk of hepsi) {
    const s = await satir(db, tk);
    esit([s.ad_maske, s.bul_tuz, s.bul_ozet, s.plaka_sifreli], [null, null, null, null], etiket + ": maske, bul_* ve plaka 24 saatte silinir (" + tk.slice(0, 3) + ")");
  }
  const t = await satir(db, taze);
  check(t.ad_sifreli && t.ad_maske && t.bul_ozet && t.plaka_sifreli, etiket + ": 24 saati dolmayan satır olduğu gibi kalır");
  esit((await satir(db, iptal25s)).ad_sifreli, null, etiket + ": iptalin adı gelişten 24 saat sonra silinir");
  esit((await satir(db, eski8g)).ad_sifreli, null, etiket + ": 7 günü geçenin adı silinir");
  if (teslimSutunu) {
    esit((await satir(db, bekleyen25s)).ad_sifreli, AD, etiket + ": 25 saattir sırada bekleyenin adı durur");
    esit((await satir(db, bekleyen6g)).ad_sifreli, AD, etiket + ": 6 gündür yağını almamışın adı durur");
    esit((await satir(db, isleniyor2g)).ad_sifreli, AD, etiket + ": işlenmekte olanın adı durur");
    esit((await satir(db, teslim25s)).ad_sifreli, null, etiket + ": teslimden 25 saat sonra ad silinir");
    esit((await satir(db, teslim23s)).ad_sifreli, AD, etiket + ": teslimden 23 saat sonra ad durur");
    // Bir saat sonra teslim23s 24 saati doldurur; 6 gündür bekleyen bir gün sonra 7 günü geçer.
    await temizle(db, simdi + 2 * SAAT);
    esit((await satir(db, teslim23s)).ad_sifreli, null, etiket + ": teslimden 25 saat olunca ad silinir");
    esit((await satir(db, bekleyen6g)).ad_sifreli, AD, etiket + ": 6 gün 2 saatte ad hâlâ durur");
    await temizle(db, simdi + GUN_MS + SAAT);
    esit((await satir(db, bekleyen6g)).ad_sifreli, null, etiket + ": teslim edilmese de 7 günü geçince ad silinir");
    esit((await satir(db, bekleyen25s)).ad_sifreli, AD, etiket + ": 2 gündür bekleyenin adı durur");
    const tekrar = await (await adVeBulTemizlikSorgusu(db, simdi + GUN_MS + SAAT)).run();
    esit(tekrar.meta.changes, 0, etiket + ": değişecek bir şey yokken tekrar çalışan temizlik satır yazmaz");
  } else {
    for (const tk of [bekleyen25s, bekleyen6g, isleniyor2g, teslim25s, teslim23s]) {
      esit((await satir(db, tk)).ad_sifreli, null, etiket + ": göçsüz düzende eski 24 saat kuralı (" + tk.slice(0, 3) + ")");
    }
  }
}
esit(AD_SIFRELI_UST_OMUR_MS, 7 * GUN_MS, "üst sınır 7 gün");

// Okunan satır ölçümü: 90 günlük yoğun veri (günde 120 satır). Eski ve yeni UPDATE'in planı ve taradığı aralık.
{
  const db = await kur(true);
  const simdi = T + 90 * GUN_MS;
  const durumlar = ["bitti", "bitti", "bitti", "iptal", "sirada", "isleniyor"];
  db.db.exec("BEGIN");
  const ins = db.db.prepare(
    "INSERT INTO sira (yaghane_id, gun, sira_no, konum, kod, token, ad_sifreli, bul_tuz, bul_ozet, kasa, kg, durum, gelis, teslim) " +
      "VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, 3, 200, ?, ?, ?)"
  );
  let say = 0;
  for (let g = 0; g < 90; g++) {
    for (let i = 0; i < 120; i++) {
      say++;
      const gelis = T + g * GUN_MS + i * 60000;
      const durum = durumlar[i % durumlar.length];
      const teslim = durum === "bitti" && i % 2 === 0 ? gelis + 6 * SAAT : null;
      ins.run("G" + g, i + 1, i + 1, String(1000 + i), ("m" + say).padEnd(22, "x"), AD, "tuz", "ozet", durum, gelis, teslim);
    }
  }
  db.db.exec("COMMIT");
  const sinirAd = simdi - GUN_MS;
  const eskiSql = "UPDATE sira SET ad_sifreli = NULL, bul_tuz = NULL, bul_ozet = NULL WHERE gelis <= ? AND (ad_sifreli IS NOT NULL OR bul_ozet IS NOT NULL)";
  const yeni = await adVeBulTemizlikSorgusu(db, simdi);
  const plan = (sql, ...p) => db.db.prepare("EXPLAIN QUERY PLAN " + sql).all(...p).map((r) => r.detail).join(" | ");
  const eskiPlan = plan(eskiSql, sinirAd);
  const yeniPlan = plan(yeni.sql, ...yeni.params);
  console.log("YD19.4 EXPLAIN eski ad/bul UPDATE -> " + eskiPlan);
  console.log("YD19.4 EXPLAIN yeni ad/bul UPDATE -> " + yeniPlan);
  check(/USING INDEX sira_gelis/.test(eskiPlan) && /USING INDEX sira_gelis/.test(yeniPlan), "eski ve yeni sorgu sira_gelis indeksini kullanır");
  // Taranan aralık iki sorguda da gelis <= simdi - 24 saat (indeks aralığı = okunan satır).
  const aralik = (await db.prepare("SELECT COUNT(*) AS n FROM sira WHERE gelis <= ?").bind(sinirAd).first()).n;
  // İlk çalıştırma: eski kural tüm aralığı yazardı; yeni kural adı bekleyenlerde bırakır.
  const yeniIlk = (await yeni.run()).meta.changes;
  const kalanAd = (await db.prepare("SELECT COUNT(*) AS n FROM sira WHERE ad_sifreli IS NOT NULL AND gelis <= ?").bind(sinirAd).first()).n;
  // Sonraki saatlik çalıştırma: yazılan satır yok, okunan aralık yine aynı.
  const yeni2 = await adVeBulTemizlikSorgusu(db, simdi + SAAT);
  const yeniIkinci = (await yeni2.run()).meta.changes;
  const aralik2 = (await db.prepare("SELECT COUNT(*) AS n FROM sira WHERE gelis <= ?").bind(simdi + SAAT - GUN_MS).first()).n;
  console.log(
    "YD19.4 okunan satır -> toplam " + say + " | eski sorgu tarar: " + aralik + " | yeni sorgu tarar: " + aralik +
      " (tek UPDATE, aynı aralık) | ilk çalıştırma yazılan: " + yeniIlk + " | adı duran (7 gün içinde bekleyen): " + kalanAd +
      " | bir saat sonra yazılan: " + yeniIkinci + " (taranan " + aralik2 + ")"
  );
  // Bir saat sonra yalnız o saatte sınırı yeni geçen satırlar yazılır (60 bul_* + 7 günü yeni geçen adlar).
  const yeniGecen = (await db.prepare("SELECT COUNT(*) AS n FROM sira WHERE gelis > ? AND gelis <= ?").bind(sinirAd, simdi + SAAT - GUN_MS).first()).n;
  check(yeniIkinci >= yeniGecen && yeniIkinci < yeniIlk / 10, "sonraki saatte yalnız sınırı yeni geçenler yazılır (" + yeniIkinci + ")");
  check(kalanAd > 0, "7 gün içinde yağını almamışın adı durur");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD19.4 şifreli ad süresi (sunucu)");
if (bad) {
  process.exit(1);
}
