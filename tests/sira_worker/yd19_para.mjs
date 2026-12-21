// YD19 (Ç3) — Çevrimdışı para (sunucu): tahsilat, masraf ve tahsilatlı teslim kuyruktan gelince
// - zaman kayıt anı, kasa günü kayıt anının günü; o gün kapatılmışsa 409 GUN_KAPANDI (V-204), bugune: true ile bugüne;
// - aynı op_id ikinci kez yazılmaz (tekrar: true ya da 409 CAKISMA; kasa satırı çoğalmaz);
// - ters kayıt çevrimdışı alınmaz; 48 saat onayı para için de geçerli; alan yoksa davranış aynı (zaman = sunucu saati).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";
import { gocsuzYap } from "./gocsuz.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const { handle } = await import(join(dir, "worker.js"));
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

const T = Date.parse("2026-11-22T08:00:00Z"); // 11:00 Türkiye
const SAAT = 60 * 60 * 1000;
const SITE = "https://sira.zeytindefteri.tr";
const C = "/api/yaghane/cari";
const KS = "/api/yaghane/kasa";
const GK = "/api/yaghane/gun-kapanis";

const db = new D1();
db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
gocsuzYap(db);
const a1 = tohum.argumanlar(["--fabrika", "[FABRİKA]", "--kisa", "ortahan", "--ofis", "ofis1", "--havuzcu", "havuz1", "--tekrar", "2000"]);
db.exec(await tohum.tohumSql(a1, { ofis: "ofis-sifresi-1", havuzcu: "havuz-sifresi-1" }, T));
for (const g of ["goc-patron.sql", "goc-olay.sql", "goc-olay-kod.sql", "goc-cari.sql", "goc-kasa.sql"]) {
  db.exec(readFileSync(join(dir, g), "utf8"));
}
const env = { DB: db, GIZLI_TUZ: "test-gizli-tuz-0123456789abcdef0123456789", SITE_ORIGIN: SITE };
globalThis.fetch = async (url) => {
  throw new Error("beklenmeyen ağ isteği: " + url);
};

let simdi = T;
async function istek(yontem, yol, govde, B = {}) {
  const headers = { "CF-Connecting-IP": "203.0.113.9", ...B };
  const init = { method: yontem, headers };
  if (govde !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(govde);
  }
  const res = await handle(new Request(SITE + yol, init), env, { waitUntil() {} }, simdi);
  const text = await res.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: res.status, body };
}
async function giris(ad, sifre) {
  const r = await handle(
    new Request(SITE + "/api/yaghane/giris", {
      method: "POST",
      headers: { "CF-Connecting-IP": "192.0.2.77", Origin: SITE, "Content-Type": "application/json" },
      body: JSON.stringify({ kullanici_adi: ad, sifre }),
    }),
    env,
    null,
    simdi
  );
  return { Cookie: (r.headers.get("set-cookie") || "").split(";")[0], Origin: SITE };
}
let opSayac = 0;
const op = () => "op-yd19p-" + String(++opSayac).padStart(5, "0");
const sahte = (i) => "1." + ("SAHTE" + String(i).padStart(6, "0")).padEnd(60, "A");
const yolS = (id, islem) => "/api/yaghane/sira/" + id + "/" + islem;
async function satir(sql, ...bag) {
  return db.prepare(sql).bind(...bag).first();
}

const O = await giris("ofis1", "ofis-sifresi-1");
const H = await giris("havuz1", "havuz-sifresi-1");
esit((await istek("PUT", "/api/yaghane/ayar", { ucret_kg: 5, kasa_acik: 1 }, O)).status, 200, "kasa açık");
const U1 = (await istek("POST", "/api/yaghane/uretici", { op_id: op(), veri_sifreli: sahte(1) }, O)).body.uretici.id;

async function bitenSatir() {
  const m = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 25, kg: 850 }, H);
  await istek("POST", yolS(m.body.id, "baslat"), { op_id: op() }, O);
  await istek("POST", yolS(m.body.id, "bitti"), { op_id: op(), yag_kg: 180 }, O);
  return m.body.id;
}

// ---------------------------------------------------------------- 1) Çevrimdışı tahsilat: zaman ve kasa günü kayıt anı
{
  const dunAksam = Date.parse("2026-11-21T17:00:00Z"); // 21 Kasım 20:00 Türkiye (kasa günü 21)
  const cOp = op();
  const kOp = op();
  const r = await istek(
    "POST",
    C,
    { op_id: cOp, uretici_id: U1, veri_sifreli: sahte(2), tahsilat: true, kasa: { op_id: kOp, veri_sifreli: sahte(3) }, cevrimdisi: { gecen_ms: simdi - dunAksam } },
    O
  );
  esit(r.status, 201, "çevrimdışı tahsilat yazıldı");
  const c = await satir("SELECT zaman FROM cari_hareket WHERE op_id = ?", cOp);
  esit(Number(c.zaman), dunAksam, "cari zamanı kayıt anı");
  const k = await satir("SELECT zaman, gun FROM kasa_hareket WHERE op_id = ?", kOp);
  esit([Number(k.zaman), k.gun], [dunAksam, "2026-11-21"], "kasa satırı kayıt anının kasa gününde (21 Kasım)");
  // Aynı op ikinci kez: kasa satırı çoğalmaz.
  const tekrar = await istek(
    "POST",
    C,
    { op_id: cOp, uretici_id: U1, veri_sifreli: sahte(2), tahsilat: true, kasa: { op_id: kOp, veri_sifreli: sahte(3) }, cevrimdisi: { gecen_ms: simdi - dunAksam + 5000 } },
    O
  );
  check(tekrar.status === 200 || tekrar.status === 201 || tekrar.status === 409, "aynı op ikinci kez uygulanmaz (" + tekrar.status + ")");
  esit(Number((await satir("SELECT COUNT(*) AS n FROM kasa_hareket WHERE op_id = ?", kOp)).n), 1, "kasa satırı tek");
  esit(Number((await satir("SELECT COUNT(*) AS n FROM cari_hareket WHERE op_id = ?", cOp)).n), 1, "cari satırı tek");
}

// ---------------------------------------------------------------- 2) Kapanmış gün: GUN_KAPANDI, bugune ile bugüne
{
  esit((await istek("POST", GK, { gun: "2026-11-20", veri_sifreli: sahte(4) }, O)).status, 201, "20 Kasım kapatıldı");
  const kayitAni = Date.parse("2026-11-20T10:00:00Z");
  const mOp = op();
  const kapali = await istek("POST", KS, { op_id: mOp, kaynak: "MASRAF", veri_sifreli: sahte(5), cevrimdisi: { gecen_ms: simdi - kayitAni } }, O);
  check(kapali.status === 409 && kapali.body.hata === "GUN_KAPANDI" && kapali.body.kod === "V-204" && kapali.body.gun === "2026-11-20", "kapanmış güne masraf 409 GUN_KAPANDI (V-204)");
  esit(Number((await satir("SELECT COUNT(*) AS n FROM kasa_hareket WHERE op_id = ?", mOp)).n), 0, "kapanmış güne yazılmadı");
  const bugune = await istek("POST", KS, { op_id: mOp, kaynak: "MASRAF", veri_sifreli: sahte(5), cevrimdisi: { gecen_ms: simdi - kayitAni, bugune: true } }, O);
  esit(bugune.status, 201, "kâtip onayıyla bugünün kasasına yazıldı");
  const k = await satir("SELECT gun, zaman FROM kasa_hareket WHERE op_id = ?", mOp);
  esit([k.gun, Number(k.zaman)], ["2026-11-22", simdi], "bugüne yazılan masraf: bugünkü kasa günü ve şimdiki zaman");
  // Kapanmamış geçmiş güne masraf: o güne yazılır.
  const m2 = op();
  const r2 = await istek("POST", KS, { op_id: m2, kaynak: "MASRAF", veri_sifreli: sahte(6), cevrimdisi: { gecen_ms: 20 * SAAT } }, O);
  esit(r2.status, 201, "kapanmamış dünkü masraf yazıldı");
  esit((await satir("SELECT gun FROM kasa_hareket WHERE op_id = ?", m2)).gun, "2026-11-21", "dünün kasa gününe");
  // Bugün kapatılmışsa: bugünkü davranış (yazılır).
  esit((await istek("POST", GK, { gun: "2026-11-22", veri_sifreli: sahte(7) }, O)).status, 201, "bugün kapatıldı");
  const m3 = await istek("POST", KS, { op_id: op(), kaynak: "MASRAF", veri_sifreli: sahte(8), cevrimdisi: { gecen_ms: SAAT } }, O);
  esit(m3.status, 201, "bugünün kapanışından sonra gelen bugünkü masraf yazılır (bugünkü kural)");
  // 48 saat
  const eski = await istek("POST", KS, { op_id: op(), kaynak: "MASRAF", veri_sifreli: sahte(9), cevrimdisi: { gecen_ms: 49 * SAAT } }, O);
  check(eski.status === 409 && eski.body.hata === "CEVRIMDISI_ESKI", "48 saati geçen masraf onaysız alınmaz");
  // Ters kayıt çevrimdışı alınmaz.
  const ilk = (await istek("POST", C, { op_id: op(), uretici_id: U1, veri_sifreli: sahte(10), tahsilat: false }, O)).body.hareket;
  const ters = await istek("POST", C, { op_id: op(), uretici_id: U1, veri_sifreli: sahte(11), ters_id: ilk.id, tahsilat: false, cevrimdisi: { gecen_ms: 1000 } }, O);
  check(ters.status === 400 && /internet/.test(ters.body.mesaj), "ters kayıt çevrimdışı alınmaz");
}

// ---------------------------------------------------------------- 3) Tahsilatlı teslim: teslim, cari, kasa kayıt anında
{
  simdi = Date.parse("2026-11-23T08:00:00Z"); // yeni gün, 23 Kasım
  const id = await bitenSatir();
  const kayitAni = simdi - 2 * SAAT; // 23 Kasım 09:00
  const cariOp = op();
  const kOp = op();
  const govde = {
    op_id: op(),
    uretici_id: U1,
    hareketler: [{ op_id: op(), veri_sifreli: sahte(12), tahsilat: false }, { op_id: cariOp, veri_sifreli: sahte(13), tahsilat: true }],
    kasa: [{ op_id: kOp, cari_op: cariOp, veri_sifreli: sahte(14) }],
    uygulanan_kg_ucret: 5,
    cevrimdisi: { gecen_ms: simdi - kayitAni },
  };
  const r = await istek("POST", yolS(id, "teslim"), govde, O);
  esit(r.status, 200, "çevrimdışı tahsilatlı teslim yazıldı");
  esit(r.body.teslim, kayitAni, "cevapta teslim anı kayıt anı");
  esit(Number((await satir("SELECT teslim FROM sira WHERE id = ?", id)).teslim), kayitAni, "sira.teslim kayıt anı");
  const k = await satir("SELECT gun, zaman FROM kasa_hareket WHERE op_id = ?", kOp);
  esit([k.gun, Number(k.zaman)], ["2026-11-23", kayitAni], "kasa satırı kayıt anında");
  esit(Number((await satir("SELECT zaman FROM cari_hareket WHERE op_id = ?", cariOp)).zaman), kayitAni, "cari satırı kayıt anında");
  // Aynı sıra ikinci kez (başka cihazdan) teslim: çakışma, kasa çoğalmaz.
  const ikinci = await istek("POST", yolS(id, "teslim"), { ...govde, op_id: op(), hareketler: [{ op_id: op(), veri_sifreli: sahte(15), tahsilat: false }], kasa: [] }, O);
  check(ikinci.status === 409, "aynı sıra ikinci teslim 409 (çakışan listesine düşer): " + ikinci.status);
  esit(Number((await satir("SELECT COUNT(*) AS n FROM kasa_hareket WHERE op_id = ?", kOp)).n), 1, "kasa satırı tek");
  // Çevrimiçi teslim değişmedi: zaman sunucu saati.
  const id2 = await bitenSatir();
  const r2 = await istek("POST", yolS(id2, "teslim"), { op_id: op(), uretici_id: U1, hareketler: [{ op_id: op(), veri_sifreli: sahte(16), tahsilat: false }], kasa: [], uygulanan_kg_ucret: 5 }, O);
  esit([r2.status, r2.body.teslim], [200, simdi], "çevrimiçi teslim: sunucu saati (değişmedi)");
}

if (bad) {
  console.log("FAIL " + (n - bad) + "/" + n + " YD19 çevrimdışı para (sunucu)");
  process.exit(1);
}
console.log("PASS " + n + "/" + n + " YD19 çevrimdışı para (sunucu)");
