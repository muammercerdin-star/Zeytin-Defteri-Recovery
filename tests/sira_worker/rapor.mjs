// T9 sunucu testleri: /api/yaghane/rapor yeni ayar alanları (göçlü ve göçsüz), /kasa?bas=&son=,
// /depo?bas=&son=&sonra=, /pirina?bas=&son=, Europe/Istanbul gün başlangıcı (05:00 ve 06:30), boş dönem ve gizlilik.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";
import { gocsuzYap } from "./gocsuz.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const { handle } = await import(join(dir, "worker.js"));
const { sutunOnbellegiSifirla } = await import(join(dir, "src/sema.mjs"));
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

const SITE = "https://sira.zeytindefteri.tr";
const TUZ = "test-rapor-tuz-0123456789abcdef0123456789";
const T = Date.parse("2026-12-08T09:00:00+03:00");

let simdi = T;
let opSay = 0;
function op(ek) {
  opSay++;
  return "op-rapor-" + ek + "-" + opSay;
}
function sahteSifreli(etiket) {
  return "1." + etiket.replace(/[^A-Za-z0-9_-]/g, "_") + "_".padEnd(44, "x");
}

function kurVeritabani(goclu) {
  const db = new D1();
  db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
  gocsuzYap(db);
  if (goclu) {
    for (const dosya of [
      "goc-patron.sql",
      "goc-olay.sql",
      "goc-olay-kod.sql",
      "goc-cari.sql",
      "goc-kasa.sql",
      "goc-sms.sql",
      "goc-bakim.sql",
      "goc-stok.sql",
    ]) {
      db.exec(readFileSync(join(dir, dosya), "utf8"));
    }
  }
  sutunOnbellegiSifirla();
  return db;
}

async function oturumAc(env, ad, sifre) {
  const r = await handle(
    new Request(SITE + "/api/yaghane/giris", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: SITE },
      body: JSON.stringify({ kullanici_adi: ad, sifre }),
    }),
    env,
    undefined,
    simdi
  );
  const sc = r.headers.get("Set-Cookie") || "";
  return sc.split(";")[0];
}

async function istek(env, yontem, yol, govde, cerez) {
  const baslik = { Origin: SITE };
  if (cerez) {
    baslik.Cookie = cerez;
  }
  const init = { method: yontem, headers: baslik };
  if (govde !== undefined) {
    baslik["Content-Type"] = "application/json";
    init.body = JSON.stringify(govde);
  }
  const r = await handle(new Request(SITE + yol, init), env, undefined, simdi);
  const body = r.status === 204 ? null : await r.json().catch(() => null);
  return { status: r.status, body };
}

// 1) Göçsüz veritabanında /api/yaghane/rapor geriye uyumlu çalışır
{
  const db = kurVeritabani(false);
  const a1 = tohum.argumanlar(["--fabrika", "[GÖÇSÜZ]", "--kisa", "gocsuz", "--ofis", "ofis0", "--havuzcu", "havuz0", "--tekrar", "2000"]);
  db.exec(await tohum.tohumSql(a1, { ofis: "ofis-sifresi-0", havuzcu: "havuz-sifresi-0" }, T));
  const env = { DB: db, GIZLI_TUZ: TUZ, SITE_ORIGIN: SITE };
  const of0 = await oturumAc(env, "ofis0", "ofis-sifresi-0");
  const r = await istek(env, "GET", "/api/yaghane/rapor", undefined, of0);
  esit(r.status, 200, "göçsüz /rapor 200 döner");
  esit(
    [r.body.gun_baslangic, r.body.yag_birimi, r.body.kasa_acik, r.body.kasa_defteri, r.body.stok_acik],
    ["05:00", "litre", false, false, false],
    "göçsüz /rapor ayar özetleri güvenli varsayılanlar"
  );
}

// 2) Tam göçlü veritabanı: /rapor, /kasa?bas=&son=, /depo?bas=&son=&sonra=, /pirina?bas=&son=
{
  const db = kurVeritabani(true);
  const a1 = tohum.argumanlar(["--fabrika", "[FABRİKA]", "--kisa", "ortahan", "--ofis", "ofis1", "--havuzcu", "havuz1", "--tekrar", "2000"]);
  db.exec(await tohum.tohumSql(a1, { ofis: "ofis-sifresi-1", havuzcu: "havuz-sifresi-1" }, T));
  const a2 = tohum.argumanlar(["--fabrika", "[İKİNCİ]", "--kisa", "ikinci", "--ofis", "ofis2", "--havuzcu", "havuz2", "--tekrar", "2000"]);
  db.exec(await tohum.tohumSql(a2, { ofis: "ofis-sifresi-2", havuzcu: "havuz-sifresi-2" }, T));
  db.prepare("UPDATE kullanici SET patron = 1 WHERE kullanici_adi = 'ofis1'").run();

  const env = { DB: db, GIZLI_TUZ: TUZ, SITE_ORIGIN: SITE };
  const of1 = await oturumAc(env, "ofis1", "ofis-sifresi-1");
  const hv1 = await oturumAc(env, "havuz1", "havuz-sifresi-1");
  const of2 = await oturumAc(env, "ofis2", "ofis-sifresi-2");

  // Kasa kapalıyken /rapor bayrakları false
  const rKapali = await istek(env, "GET", "/api/yaghane/rapor", undefined, of1);
  esit([rKapali.body.kasa_acik, rKapali.body.kasa_defteri, rKapali.body.stok_acik], [false, false, false], "kasa kapalıyken rapor bayrakları false");

  // Kasa aç + yag_birimi=kg + özel gun_baslangic=06:30
  esit(
    (await istek(env, "PUT", "/api/yaghane/ayar", { kasa_acik: 1, yag_birimi: "kg", gun_baslangic: "06:30" }, of1)).status,
    200,
    "ayarlar güncellenir"
  );
  const rAcik = await istek(env, "GET", "/api/yaghane/rapor", undefined, of1);
  esit(
    [rAcik.body.gun_baslangic, rAcik.body.yag_birimi, rAcik.body.kasa_acik, rAcik.body.kasa_defteri, rAcik.body.stok_acik],
    ["06:30", "kg", true, true, true],
    "ayar sonrası /rapor güncel birim ve modül bayraklarını verir"
  );

  // Havuzcu /rapor ve aralık uçlarına erişemez
  esit((await istek(env, "GET", "/api/yaghane/rapor", undefined, hv1)).status, 403, "havuzcu /rapor 403");
  esit((await istek(env, "GET", "/api/yaghane/kasa?bas=2026-12-01&son=2026-12-08", undefined, hv1)).status, 403, "havuzcu /kasa 403");

  // 06:30 gün sınırı testi: 06:29 önceki güne (2026-12-07), 06:30 bugüne (2026-12-08) yazılır
  simdi = Date.parse("2026-12-08T06:29:00+03:00");
  esit(
    (await istek(env, "POST", "/api/yaghane/kasa", { op_id: op("k1"), kaynak: "MASRAF", veri_sifreli: sahteSifreli("m1") }, of1)).status,
    201,
    "06:29 masraf kaydı"
  );
  const tankRes = await istek(env, "POST", "/api/yaghane/depo", { islem: "tank_ekle", ad: "Hak Tankı", tur: "HAK", kapasite_lt: 5000 }, of1);
  esit(tankRes.status, 201, "tank eklenir");
  const tankId = tankRes.body.tank.id;
  esit(
    (await istek(env, "POST", "/api/yaghane/depo", { islem: "hareket", tank_id: tankId, yon: "GIRIS", lt: 100, op_id: op("d1"), aciklama_sifreli: sahteSifreli("d1") }, of1)).status,
    201,
    "06:29 depo hareketi"
  );
  esit((await istek(env, "POST", "/api/yaghane/pirina", { gun: "2026-12-07", ton: 3.5 }, of1)).status, 200, "2026-12-07 pirina");

  simdi = Date.parse("2026-12-08T06:30:00+03:00");
  esit(
    (await istek(env, "POST", "/api/yaghane/kasa", { op_id: op("k2"), kaynak: "GIRIS", veri_sifreli: sahteSifreli("g2") }, of1)).status,
    201,
    "06:30 giriş kaydı"
  );
  esit(
    (await istek(env, "POST", "/api/yaghane/depo", { islem: "hareket", tank_id: tankId, yon: "GIRIS", lt: 250, op_id: op("d2"), aciklama_sifreli: sahteSifreli("d2") }, of1)).status,
    201,
    "06:30 depo hareketi"
  );
  esit(
    (await istek(env, "POST", "/api/yaghane/depo", { islem: "hareket", tank_id: tankId, yon: "CIKIS", lt: 50, op_id: op("d3"), aciklama_sifreli: sahteSifreli("d3") }, of1)).status,
    201,
    "06:30 ikinci depo hareketi"
  );
  esit((await istek(env, "POST", "/api/yaghane/pirina", { gun: "2026-12-08", ton: 2.25 }, of1)).status, 200, "2026-12-08 pirina");

  // /kasa?bas=&son= filtreleme ve geçersiz aralık 400
  const kasaBugun = await istek(env, "GET", "/api/yaghane/kasa?bas=2026-12-08&son=2026-12-08", undefined, of1);
  esit(kasaBugun.status, 200, "/kasa?bas=&son= 200");
  esit(kasaBugun.body.hareketler.length, 1, "06:30 sonrası yalnız bugünkü kasa satırı döner");
  esit(kasaBugun.body.hareketler[0].gun, "2026-12-08", "dönen kasa satırı 2026-12-08");
  const kasaIkiGun = await istek(env, "GET", "/api/yaghane/kasa?bas=2026-12-07&son=2026-12-08", undefined, of1);
  esit(kasaIkiGun.body.hareketler.length, 2, "iki günlük kasa aralığı iki satırı verir");
  esit((await istek(env, "GET", "/api/yaghane/kasa?bas=2026-12-09&son=2026-12-08", undefined, of1)).status, 400, "/kasa ters aralık 400");

  // /depo?bas=&son= ve artımlı ?sonra=0&limit=1 sayfalama
  const depoBugun = await istek(env, "GET", "/api/yaghane/depo?bas=2026-12-08&son=2026-12-08", undefined, of1);
  esit(depoBugun.status, 200, "/depo?bas=&son= 200");
  esit(depoBugun.body.hareketler.length, 2, "06:30 sınırı ile bugünün 2 depo hareketi döner (06:29 hariç)");
  const depoSayfa1 = await istek(env, "GET", "/api/yaghane/depo?bas=2026-12-07&son=2026-12-08&sonra=0&limit=2", undefined, of1);
  esit(depoSayfa1.body.hareketler.length, 2, "artımlı depo sayfa 1: 2 kayıt");
  const sonId = depoSayfa1.body.hareketler[1].id;
  const depoSayfa2 = await istek(env, "GET", "/api/yaghane/depo?bas=2026-12-07&son=2026-12-08&sonra=" + sonId + "&limit=2", undefined, of1);
  esit(depoSayfa2.body.hareketler.length, 1, "artımlı depo sayfa 2: kalan 1 kayıt");
  esit((await istek(env, "GET", "/api/yaghane/depo?bas=2026-12-09&son=2026-12-08", undefined, of1)).status, 400, "/depo ters aralık 400");

  // /pirina?bas=&son= filtreleme ve geçersiz aralık 400
  const pirBugun = await istek(env, "GET", "/api/yaghane/pirina?bas=2026-12-08&son=2026-12-08", undefined, of1);
  esit(pirBugun.status, 200, "/pirina?bas=&son= 200");
  esit(pirBugun.body.gunler, [{ gun: "2026-12-08", ton: 2.25 }], "pirina yalnız aralıktaki günü döner");
  esit((await istek(env, "GET", "/api/yaghane/pirina?bas=2026-12-09&son=2026-12-08", undefined, of1)).status, 400, "/pirina ters aralık 400");

  // Boş dönem ve fabrika izolasyonu
  const bosRapor = await istek(env, "GET", "/api/yaghane/rapor?bas=2025-05-01&son=2025-05-07", undefined, of1);
  esit([bosRapor.status, bosRapor.body.gunler.length, bosRapor.body.toplam.islenen_kg], [200, 0, 0], "boş dönem sıfır ve boş liste");
  const baskaRapor = await istek(env, "GET", "/api/yaghane/rapor?bas=2026-12-07&son=2026-12-08", undefined, of2);
  esit([baskaRapor.status, baskaRapor.body.gunler.length], [200, 0], "ikinci fabrika başka yağhanenin verisini görmez");

  // Gizlilik: /rapor yanıtında düz tutar, isim veya telefon alanı yok
  const hamMetin = JSON.stringify(rAcik.body);
  check(!/tutar_kurus|veri_sifreli|ad_sifreli|telefon/i.test(hamMetin), "/rapor yanıtında kişisel veri veya şifreli alan sızıntısı yok");
}

if (bad) {
  console.log("FAIL " + (n - bad) + "/" + n + " T9 raporlar sunucu");
  process.exit(1);
}
console.log("PASS " + n + "/" + n + " T9 raporlar sunucu");
