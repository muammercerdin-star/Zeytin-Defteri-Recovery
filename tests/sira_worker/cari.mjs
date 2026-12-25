// T3a sunucu testleri: teslim ve tahsilat, üretici, cari hareket, ters kayıt, tarife altı, teslimi geri alma.
// Veritabanı göçsüz başlar (canlıdaki gibi), sonra gerçek göç dosyaları sırayla uygulanır. Şifreli alanlar burada
// sahte (biçimi doğru, içeriği anlamsız) metindir: sunucu içeriği görmez. Gerçek şifrelemeyle D1 dökümü denetimi
// cari_dokum.mjs'tedir. FCM ağa çıkmaz: fetch taklit edilir. Rastgeleliğe bağlı denetim yok.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";
import { gocsuzYap } from "./gocsuz.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const { handle } = await import(join(dir, "worker.js"));
const { KOKPIT_SATIR_ALANLARI, CARI_HAREKET_EN_COK } = await import(join(dir, "src/api.mjs"));
const { DAKIKA } = await import(join(dir, "src/zaman.mjs"));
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
function anahtarlar(nesne) {
  return Object.keys(nesne || {}).sort();
}

const T = Date.parse("2026-11-22T08:00:00Z"); // 11:00 Türkiye (gece değil)
const SITE = "https://sira.zeytindefteri.tr";
const TUZ = "test-gizli-tuz-0123456789abcdef0123456789";
const U = "/api/yaghane/uretici";
const C = "/api/yaghane/cari";
const K = "/api/yaghane/kullanicilar";
const AYAR = "/api/yaghane/ayar";

const db = new D1();
db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
gocsuzYap(db);
const a1 = tohum.argumanlar(["--fabrika", "[FABRİKA]", "--kisa", "ortahan", "--ofis", "ofis1", "--havuzcu", "havuz1", "--tekrar", "2000"]);
db.exec(await tohum.tohumSql(a1, { ofis: "ofis-sifresi-1", havuzcu: "havuz-sifresi-1" }, T));
const a2 = tohum.argumanlar(["--fabrika", "[İKİNCİ]", "--kisa", "ikinci", "--ofis", "ofis2", "--havuzcu", "havuz2", "--tekrar", "2000"]);
db.exec(await tohum.tohumSql(a2, { ofis: "ofis-sifresi-2", havuzcu: "havuz-sifresi-2" }, T));

// ---------------------------------------------------------------- FCM servis hesabı ve fetch taklidi
const rsa = await crypto.subtle.generateKey(
  { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
  true,
  ["sign", "verify"]
);
const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", rsa.privateKey));
let ham = "";
for (let i = 0; i < pkcs8.length; i++) {
  ham += String.fromCharCode(pkcs8[i]);
}
const pem = "-----BEGIN PRIVATE KEY-----\n" + btoa(ham).replace(/(.{64})/g, "$1\n") + "\n-----END PRIVATE KEY-----\n";
const hesap = { client_email: "svc@proj.iam.gserviceaccount.com", private_key: pem, project_id: "zeytin-proj" };
const env = { DB: db, GIZLI_TUZ: TUZ, SITE_ORIGIN: SITE, FCM_SERVIS_HESABI: JSON.stringify(hesap) };
const fcmCagrilar = [];
globalThis.fetch = async (url, opt) => {
  if (url === "https://oauth2.googleapis.com/token") {
    return new Response(JSON.stringify({ access_token: "tok-123", expires_in: 3600 }), { status: 200 });
  }
  if (typeof url === "string" && url.includes("fcm.googleapis.com")) {
    fcmCagrilar.push({ ham: opt.body, mesaj: JSON.parse(opt.body).message });
    return new Response(JSON.stringify({ name: "projects/zeytin-proj/messages/1" }), { status: 200 });
  }
  throw new Error("beklenmeyen ağ isteği: " + url);
};

// ---------------------------------------------------------------- istek yardımcıları
let simdi = T;
let ipSayaci = 0;
async function istek(yontem, yol, govde, ekBaslik = {}) {
  const headers = { "CF-Connecting-IP": "203.0.113.7", ...ekBaslik };
  const init = { method: yontem, headers };
  if (govde !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(govde);
  }
  const isler = [];
  const ctx = { waitUntil: (p) => isler.push(p) };
  const res = await handle(new Request(SITE + yol, init), env, ctx, simdi);
  await Promise.allSettled(isler);
  const text = await res.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: res.status, body, text };
}
async function girisYap(ad, sifre) {
  ipSayaci++;
  const r = await handle(
    new Request(SITE + "/api/yaghane/giris", {
      method: "POST",
      headers: { "CF-Connecting-IP": "192.0.2." + ipSayaci, Origin: SITE, "Content-Type": "application/json" },
      body: JSON.stringify({ kullanici_adi: ad, sifre }),
    }),
    env,
    null,
    simdi
  );
  const body = await r.json();
  const cerez = (r.headers.get("set-cookie") || "").split(";")[0];
  return { status: r.status, body, B: { Cookie: cerez, Origin: SITE } };
}
let opSayaci = 0;
function op() {
  opSayaci++;
  return "op-cari-" + String(opSayaci).padStart(5, "0");
}
/** Biçimi doğru, içeriği anlamsız şifreli metin (sunucu içeriği görmez). */
function sahte(i) {
  return "1." + ("SAHTE" + String(i).padStart(6, "0")).padEnd(60, "A");
}
const yolS = (id, islem) => "/api/yaghane/sira/" + id + "/" + islem;
async function sayi(sql, ...bag) {
  const r = await db.prepare(sql).bind(...bag).first();
  return Number(Object.values(r)[0]);
}
async function olaySayisi(kod) {
  return sayi("SELECT COUNT(*) AS n FROM olay WHERE kod = ?", kod);
}
async function cariSayisi() {
  return sayi("SELECT COUNT(*) AS n FROM cari_hareket");
}
function goc(ad) {
  db.exec(readFileSync(join(dir, ad), "utf8"));
}

const O = (await girisYap("ofis1", "ofis-sifresi-1")).B;
const H = (await girisYap("havuz1", "havuz-sifresi-1")).B;
const O2 = (await girisYap("ofis2", "ofis-sifresi-2")).B;

/** Bitmiş ve yağı yazılmış bir sıra (850 kg, 180 lt: randıman hep aynı, RANDIMAN olayı çıkmaz). */
async function bitenSatir(B = O, HB = H) {
  const m = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 25, kg: 850 }, HB);
  await istek("POST", yolS(m.body.id, "baslat"), { op_id: op() }, B);
  await istek("POST", yolS(m.body.id, "bitti"), { op_id: op(), yag_kg: 180 }, B);
  return m.body.id;
}

// ---------------------------------------------------------------- 1) hiç göç yok (canlıdaki gibi)
esit((await istek("PUT", AYAR, { ucret_kg: 5 }, O)).status, 200, "tarife 5 TL/kg");
const R0 = await bitenSatir();
{
  for (const [yontem, yol, govde] of [["GET", U], ["POST", U, { op_id: op(), veri_sifreli: sahte(1) }], ["GET", C], ["POST", C, { op_id: op(), uretici_id: 1, veri_sifreli: sahte(1) }], ["PUT", U + "/1", { veri_sifreli: sahte(1) }]]) {
    const r = await istek(yontem, yol, govde, O);
    check(r.status === 503 && r.body.hata === "GOC_GEREKLI" && /goc-cari/.test(r.body.mesaj), "göçsüz: " + yontem + " " + yol + " → 503 GOC_GEREKLI (goc-cari)");
  }
  const g = await istek("GET", "/api/yaghane/gun", undefined, O);
  esit([g.body.ayar.kasa_acik, g.body.ayar.teneke16_kurus, g.body.ayar.bidon5_kurus], [false, null, null], "göçsüz: /gun kasa kapalı, fiyat yok");
  check(!("uretici_id" in g.body.sira[0]), "göçsüz: /gun satırında uretici_id yok");
  const kasali = await istek("POST", yolS(R0, "teslim"), { op_id: op(), uretici_id: 1, hareketler: [] }, O);
  check(kasali.status === 503 && /goc-cari/.test(kasali.body.mesaj), "göçsüz: gövdeli teslim 503 GOC_GEREKLI");
  const t = await istek("POST", yolS(R0, "teslim"), { op_id: op() }, O);
  check(t.status === 200 && t.body.teslim === simdi, "göçsüz: gövdesiz teslim bugünkü gibi çalışır");
  esit((await istek("POST", yolS(R0, "geri"), { op_id: op(), beklenen: "teslim" }, O)).status, 200, "göçsüz: teslim geri alınır");
  const k = await istek("PUT", AYAR, { kasa_acik: 1 }, O);
  check(k.status === 503 && /goc-patron/.test(k.body.mesaj), "göçsüz: kasa_acik yazmak 503 (goc-patron)");
}

// ---------------------------------------------------------------- 2) Faz 1 göçleri var, goc-cari yok
goc("goc-patron.sql");
goc("goc-olay.sql");
goc("goc-olay-kod.sql");
{
  const k = await istek("PUT", AYAR, { kasa_acik: 1 }, O);
  check(k.status === 503 && /goc-cari/.test(k.body.mesaj), "goc-cari yok: kasayı açmak 503 (goc-cari)");
  const k0 = await istek("PUT", AYAR, { kasa_acik: 0 }, O);
  esit([k0.status, k0.body.kasa_acik], [200, false], "goc-cari yok: kasayı kapalı yazmak çalışır");
  const f = await istek("PUT", AYAR, { teneke16_kurus: 10000 }, O);
  check(f.status === 503 && /goc-cari/.test(f.body.mesaj), "goc-cari yok: teneke fiyatı 503");
  esit((await istek("GET", U, undefined, O)).status, 503, "goc-cari yok: üretici ucu 503");
}

// Patron (kokpit ve itme için): Faz 1 göçünden sonra eklenir; telefonu kayıtlı.
const pEkle = await istek("POST", K, { kullanici_adi: "ortahan.patron", sifre: "patron-sifresi-1", rol: "patron" }, O);
esit(pEkle.status, 201, "patron eklenir");
const P = (await girisYap("ortahan.patron", "patron-sifresi-1")).B;
esit((await istek("POST", "/api/yaghane/patron/cihaz", { fcm: "f".repeat(80), gece: 1 }, P)).status, 200, "patron telefonu kayıtlı");
const kokpitOnce = await istek("GET", "/api/yaghane/kokpit", undefined, P);

// ---------------------------------------------------------------- 3) goc-cari
goc("goc-cari.sql");
{
  let ikinci = null;
  try {
    goc("goc-cari.sql");
  } catch (e) {
    ikinci = e;
  }
  check(ikinci && /duplicate column/i.test(String(ikinci.message)), "goc-cari ikinci kez: 'duplicate column' ile durur (zararsız)");
  esit(await sayi("SELECT COUNT(*) AS n FROM sqlite_master WHERE name IN ('uretici', 'cari_hareket')"), 2, "goc-cari: iki tablo var");
  const indeks = await db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name IN ('uretici_yaghane', 'cari_uretici', 'cari_yaghane') ORDER BY name").all();
  esit(indeks.results.map((x) => x.name), ["cari_uretici", "cari_yaghane", "uretici_yaghane"], "goc-cari: indeksler");
}

// ---------------------------------------------------------------- 4) kasa kapalı: her şey bugünkü gibi; yazma 409
const R1 = await bitenSatir();
{
  const g = await istek("GET", "/api/yaghane/gun", undefined, O);
  esit(g.body.ayar.kasa_acik, false, "kasa kapalı: /gun kasa_acik false");
  esit(g.body.sira.find((s) => s.id === R1).uretici_id, null, "göç sonrası /gun satırı uretici_id taşır (boş)");
  esit((await istek("GET", U, undefined, O)).body, { ureticiler: [] }, "kasa kapalı: okuma çalışır (boş)");
  esit((await istek("POST", U, { op_id: op(), veri_sifreli: sahte(2) }, O)).body.hata, "KASA_KAPALI", "kasa kapalı: üretici eklenmez (409)");
  esit((await istek("POST", yolS(R1, "teslim"), { op_id: op(), uretici_id: 1, hareketler: [] }, O)).body.hata, "KASA_KAPALI", "kasa kapalı: gövdeli teslim 409");
  const t = await istek("POST", yolS(R1, "teslim"), { op_id: op() }, H);
  esit([t.status, t.body.teslim], [200, simdi], "kasa kapalı: havuzcu gövdesiz teslim eder (bugünkü gibi)");
  esit((await istek("POST", yolS(R1, "geri"), { op_id: op(), beklenen: "teslim" }, O)).status, 200, "kasa kapalı: teslim geri alınır");
  esit(await cariSayisi(), 0, "kasa kapalı: cari satırı yazılmadı");
}

// ---------------------------------------------------------------- 5) yetki ve ayar
{
  for (const [yontem, yol, govde] of [["GET", U], ["POST", U, { op_id: op(), veri_sifreli: sahte(3) }], ["GET", C], ["POST", C, { op_id: op(), uretici_id: 1, veri_sifreli: sahte(3) }], ["PUT", U + "/1", { veri_sifreli: sahte(3) }]]) {
    esit((await istek(yontem, yol, govde, H)).status, 403, "havuzcu " + yontem + " " + yol + " 403");
  }
  esit((await istek("GET", U)).status, 401, "oturumsuz üretici 401");
  esit((await istek("PUT", AYAR, { kasa_acik: 1 }, H)).status, 403, "havuzcu kasayı açamaz");
  for (const bozuk of [{ kasa_acik: 2 }, { kasa_acik: "1" }, { teneke16_kurus: -1 }, { teneke16_kurus: 1.5 }, { bidon5_kurus: "400" }, { bidon5_kurus: 10000001 }]) {
    esit((await istek("PUT", AYAR, bozuk, O)).status, 400, "ayar reddedilir: " + JSON.stringify(bozuk));
  }
  const a = await istek("PUT", AYAR, { kasa_acik: 1, teneke16_kurus: 10000, bidon5_kurus: 4000 }, O);
  esit([a.status, a.body.kasa_acik, a.body.teneke16_kurus, a.body.bidon5_kurus], [200, true, 10000, 4000], "ofis kasayı açar ve fiyatları yazar");
  const g = await istek("GET", "/api/yaghane/gun", undefined, O);
  esit([g.body.ayar.kasa_acik, g.body.ayar.teneke16_kurus, g.body.ayar.bidon5_kurus], [true, 10000, 4000], "/gun kasa ayarını görür");
  const yalniz = await istek("PUT", AYAR, { kapasite_kg_saat: 1200 }, O);
  esit(anahtarlar(yalniz.body), ["gun_baslangic", "kapasite_kg_saat"], "kasa alanı gönderilmezse ayar cevabı aynı kalır");
  const kok = await istek("GET", "/api/yaghane/kokpit", undefined, P);
  esit(kok.body.ayar.kasa_acik, true, "patron kokpitte kasa_acik'i görür");
  esit(anahtarlar(kok.body), anahtarlar(kokpitOnce.body), "kokpit cevabının alanları değişmedi");
  esit(anahtarlar(kok.body.ayar), anahtarlar(kokpitOnce.body.ayar), "kokpit ayar alanları değişmedi");
  esit(anahtarlar(kok.body.sira[0]), [...KOKPIT_SATIR_ALANLARI].sort(), "kokpit satırında uretici_id yok (beyaz liste)");
}

// ---------------------------------------------------------------- 6) üretici: op_id tekrarı, fabrika ayrımı, değiştirme
const u1 = await istek("POST", U, { op_id: "op-uretici-0001", veri_sifreli: sahte(10) }, O);
const U1 = u1.body.uretici.id;
{
  esit([u1.status, u1.body.uretici.op_id, u1.body.uretici.veri_sifreli], [201, "op-uretici-0001", sahte(10)], "üretici eklenir (şifreli)");
  const tekrar = await istek("POST", U, { op_id: "op-uretici-0001", veri_sifreli: sahte(11) }, O);
  esit([tekrar.status, tekrar.body.tekrar, tekrar.body.uretici.id, tekrar.body.uretici.veri_sifreli], [200, true, U1, sahte(10)], "op_id tekrarında aynı satır döner");
  esit(await sayi("SELECT COUNT(*) AS n FROM uretici"), 1, "op_id tekrarında ikinci kayıt açılmaz");
  esit((await istek("POST", U, { op_id: "op-uretici-0001", veri_sifreli: sahte(12) }, O2)).status, 409, "başka fabrikanın op_id'si 409");
  esit((await istek("POST", U, { op_id: op(), veri_sifreli: "Hasan Çelik" }, O)).status, 400, "düz isim reddedilir");
  esit((await istek("POST", U, { op_id: op(), veri_sifreli: "1." + "A".repeat(1401) }, O)).status, 400, "çok uzun şifreli kayıt reddedilir");
  esit((await istek("POST", U, { veri_sifreli: sahte(13) }, O)).status, 400, "op_id'siz üretici reddedilir");
  esit((await istek("GET", U, undefined, P)).body.ureticiler.length, 1, "patron üreticileri okur");
  esit((await istek("GET", U, undefined, O2)).status, 200, "ikinci fabrika okur (göç ortak)");
  esit((await istek("GET", U, undefined, O2)).body.ureticiler, [], "ikinci fabrika birincinin üreticisini görmez");
  const d = await istek("PUT", U + "/" + U1, { veri_sifreli: sahte(14) }, O);
  esit([d.status, d.body.uretici.veri_sifreli, d.body.uretici.op_id], [200, sahte(14), "op-uretici-0001"], "üretici değişir (op_id aynı kalır: AAD bozulmaz)");
  esit((await istek("PUT", U + "/" + U1, { veri_sifreli: sahte(15) }, O2)).body.hata, "KASA_KAPALI", "kasası kapalı fabrika yazamaz");
  esit((await istek("PUT", U + "/999999", { veri_sifreli: sahte(15) }, O)).status, 404, "olmayan üretici 404");
}
const U2 = (await istek("POST", U, { op_id: op(), veri_sifreli: sahte(20) }, O)).body.uretici.id;
esit((await istek("PUT", AYAR, { kasa_acik: 1 }, O2)).status, 200, "ikinci fabrika da kasayı açar");
const UX = (await istek("POST", U, { op_id: op(), veri_sifreli: sahte(21) }, O2)).body.uretici.id;
esit((await istek("PUT", U + "/" + U1, { veri_sifreli: sahte(15) }, O2)).status, 404, "başka fabrika üreticiyi değiştiremez");
esit((await db.prepare("SELECT veri_sifreli FROM uretici WHERE id = ?").bind(U1).first()).veri_sifreli, sahte(14), "başka fabrikanın denemesi satırı değiştirmedi");

// ---------------------------------------------------------------- 7) kasalı teslim: tek batch
const R2 = await bitenSatir();
const teslimOplari = [op(), op(), op()];
const teslimGovdesi = {
  op_id: "op-teslim-r2-0001",
  uretici_id: U1,
  hareketler: teslimOplari.map((o, i) => ({ op_id: o, veri_sifreli: sahte(100 + i) })),
  uygulanan_kg_ucret: 5,
};
{
  const fcmOnce = fcmCagrilar.length;
  simdi += DAKIKA;
  const bayat = { ...teslimGovdesi, op_id: op(), bitis: simdi, kg: 1, yag_kg: 1 };
  esit((await istek("POST", yolS(R2, "teslim"), bayat, O)).status, 409, "YD40 eski tartımla teslim reddedilir");
  esit(await cariSayisi(), 0, "YD40 eski tartımda tahsilat yok");
  // İkinci cihaz ön okuma ile D1 batch arasına aynı teslim anıyla girsin.
  const batch = db.batch;
  let yaristi = false;
  db.batch = async function (sorgular) {
    if (!yaristi && sorgular[0].sql.startsWith("UPDATE sira SET teslim = ?,")) {
      yaristi = true;
      await db.prepare("UPDATE sira SET teslim = ? WHERE id = ?").bind(simdi, R2).run();
    }
    return batch.call(this, sorgular);
  };
  try {
    const yaris = await istek("POST", yolS(R2, "teslim"), { ...teslimGovdesi, op_id: op() }, O);
    esit(yaristi, true, "YD40 yarış batch öncesinde kuruldu");
    esit(yaris.status, 409, "YD40 aynı milisaniyede teslim çakışması");
    esit(await cariSayisi(), 0, "YD40 kaybeden cihazın tahsilatı yazılmaz");
  } finally {
    db.batch = batch;
    await db.prepare("UPDATE sira SET teslim = NULL WHERE id = ?").bind(R2).run();
  }
  const t = await istek("POST", yolS(R2, "teslim"), teslimGovdesi, O);
  esit([t.status, t.body.teslim, t.body.uretici_id, t.body.cari], [200, simdi, U1, 3], "kasalı teslim: teslim + üretici + 3 cari satırı");
  const s = await db.prepare("SELECT teslim, uretici_id FROM sira WHERE id = ?").bind(R2).first();
  esit([s.teslim, s.uretici_id], [simdi, U1], "sira.teslim ve sira.uretici_id yazıldı");
  const satirlar = await db.prepare("SELECT uretici_id, sira_id, zaman, ters_id, silindi, op_id FROM cari_hareket WHERE sira_id = ? ORDER BY id").bind(R2).all();
  esit(satirlar.results.map((x) => [x.uretici_id, x.sira_id, x.zaman, x.ters_id, x.silindi, x.op_id]),
    teslimOplari.map((o) => [U1, R2, simdi, null, 0, o]), "cari satırları teslim anıyla, aynı sırayla");
  esit(await olaySayisi("TARIFE_ALTI"), 0, "tarifeye eşit ücret: TARIFE_ALTI yok");
  esit(fcmCagrilar.length, fcmOnce, "olay yoksa itme yok");
  const tekrar = await istek("POST", yolS(R2, "teslim"), teslimGovdesi, O);
  esit([tekrar.status, tekrar.body.tekrar], [200, true], "aynı teslim op_id'si tekrar: kayıtlı cevap");
  esit(await cariSayisi(), 3, "tekrarda cari satırı çoğalmaz");
  const ikinci = await istek("POST", yolS(R2, "teslim"), { ...teslimGovdesi, op_id: op(), hareketler: [] }, O);
  esit(ikinci.status, 409, "ikinci teslim uygulanmaz");
  const cift = { ...teslimGovdesi, op_id: op(), hareketler: [{ op_id: op(), veri_sifreli: sahte(301) }] };
  esit((await istek("POST", yolS(R2, "teslim"), cift, O)).status, 409, "YD40 aynı an farklı cihaz");
  esit(await cariSayisi(), 3, "YD40 aynı anda ikinci cari yazılamaz");
  const geri40 = { op_id: op(), beklenen: "bitti", hizli: true };
  esit((await istek("POST", yolS(R2, "geri"), geri40, O)).status, 409, "YD40 teslim sonrası sıkım geri alınmaz");
  const g = await istek("GET", "/api/yaghane/gun", undefined, O);
  esit(g.body.sira.find((x) => x.id === R2).uretici_id, U1, "/gun satırı üreticiyi gösterir");
}

// Yarım yazım yok: batch'in bir parçası veritabanında hata verirse hiçbiri yazılmaz.
const R3 = await bitenSatir();
{
  db.exec("CREATE TRIGGER bozuk_satir BEFORE INSERT ON cari_hareket WHEN NEW.veri_sifreli = '" + sahte(999) + "' BEGIN SELECT RAISE(ABORT, 'UNIQUE constraint failed: cari_hareket.op_id'); END");
  const once = await cariSayisi();
  const olayOnce = await olaySayisi("TARIFE_ALTI");
  const govde = { op_id: op(), uretici_id: U1, hareketler: [{ op_id: op(), veri_sifreli: sahte(200) }, { op_id: op(), veri_sifreli: sahte(999) }], uygulanan_kg_ucret: 4 };
  const r = await istek("POST", yolS(R3, "teslim"), govde, O);
  esit([r.status, r.body.hata], [409, "CAKISMA"], "batch'in ikinci satırı kısıta takılır: 409");
  const s = await db.prepare("SELECT teslim, uretici_id FROM sira WHERE id = ?").bind(R3).first();
  esit([s.teslim, s.uretici_id], [null, null], "yarım yazım yok: teslim ve üretici yazılmadı");
  esit(await cariSayisi(), once, "yarım yazım yok: ilk cari satırı da yazılmadı");
  esit(await olaySayisi("TARIFE_ALTI"), olayOnce, "yarım yazım yok: tarife altı olayı da yazılmadı");
  db.exec("DROP TRIGGER bozuk_satir");
  db.exec("CREATE TRIGGER bozuk_satir BEFORE INSERT ON cari_hareket WHEN NEW.veri_sifreli = '" + sahte(998) + "' BEGIN SELECT RAISE(ABORT, 'disk dolu'); END");
  const r2 = await istek("POST", yolS(R3, "teslim"), { ...govde, op_id: op(), hareketler: [{ op_id: op(), veri_sifreli: sahte(998) }] }, O);
  esit(r2.status, 500, "beklenmeyen veritabanı hatası 500 (ayrıntı yok)");
  check(!/disk/.test(r2.text), "hata ayrıntısı cevaba yazılmaz");
  esit((await db.prepare("SELECT teslim FROM sira WHERE id = ?").bind(R3).first()).teslim, null, "500'de de teslim yazılmadı");
  esit(await cariSayisi(), once, "500'de de cari satırı yazılmadı");
  db.exec("DROP TRIGGER bozuk_satir");
}

// Gövde doğrulaması.
{
  const R = R3;
  const g = (ek) => ({ op_id: op(), uretici_id: U1, hareketler: [], ...ek });
  esit((await istek("POST", yolS(R, "teslim"), g({ uretici_id: undefined, hareketler: [] }), O)).status, 400, "üreticisiz gövdeli teslim 400");
  esit((await istek("POST", yolS(R, "teslim"), g({ uretici_id: "1" }), O)).status, 400, "üretici kimliği sayı olmalı");
  esit((await istek("POST", yolS(R, "teslim"), g({ uretici_id: UX }), O)).status, 404, "başka fabrikanın üreticisi 404");
  esit((await istek("POST", yolS(R, "teslim"), g({ uretici_id: 99999 }), O)).status, 404, "olmayan üretici 404");
  const fazla = Array.from({ length: CARI_HAREKET_EN_COK + 1 }, (_, i) => ({ op_id: op(), veri_sifreli: sahte(300 + i) }));
  esit((await istek("POST", yolS(R, "teslim"), g({ hareketler: fazla }), O)).status, 400, "en çok 8 cari satırı");
  const ayni = op();
  esit((await istek("POST", yolS(R, "teslim"), g({ hareketler: [{ op_id: ayni, veri_sifreli: sahte(1) }, { op_id: ayni, veri_sifreli: sahte(2) }] }), O)).status, 400, "aynı op_id iki kez 400");
  esit((await istek("POST", yolS(R, "teslim"), g({ hareketler: [{ op_id: op(), veri_sifreli: "235000" }] }), O)).status, 400, "düz tutar reddedilir");
  esit((await istek("POST", yolS(R, "teslim"), g({ hareketler: [{ op_id: teslimOplari[0], veri_sifreli: sahte(1) }] }), O)).status, 409, "yazılmış cari op_id'si 409");
  esit((await istek("POST", yolS(R, "teslim"), g({ uygulanan_kg_ucret: -1 }), O)).status, 400, "eksi ücret 400");
  esit((await istek("POST", yolS(R, "teslim"), g({ uygulanan_kg_ucret: "4" }), O)).status, 400, "yazı ücret 400");
  esit((await istek("POST", yolS(R, "teslim"), g({}), H)).status, 403, "havuzcu gövdeli teslim 403");
  esit((await istek("POST", yolS(R, "teslim"), g({}), O2)).status, 404, "başka fabrika teslim edemez");
  const m = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 5, kg: 300 }, H);
  esit((await istek("POST", yolS(m.body.id, "teslim"), g({}), O)).status, 409, "bitmemiş sıra teslim edilmez");
  await istek("POST", yolS(m.body.id, "baslat"), { op_id: op() }, O);
  await istek("POST", yolS(m.body.id, "bitti"), { op_id: op() }, O);
  esit((await istek("POST", yolS(m.body.id, "teslim"), g({}), O)).body.hata, "YAG_YOK", "yağı yazılmamış sıra 409 YAG_YOK");
  esit((await db.prepare("SELECT teslim FROM sira WHERE id = ?").bind(R).first()).teslim, null, "reddedilen gövdeler teslimi yazmadı");
  // Büyük ama sınır içinde gövde: 8 satır × 1400 karakter (~11 KB) kabul edilir; eski 4 KB sınırı yalnız öteki uçlarda.
  const buyuk = Array.from({ length: CARI_HAREKET_EN_COK }, () => ({ op_id: op(), veri_sifreli: "1." + "B".repeat(1400) }));
  const b = await istek("POST", yolS(R, "teslim"), g({ hareketler: buyuk }), O);
  esit([b.status, b.body.cari], [200, 8], "8 satırlık büyük teslim gövdesi kabul edilir");
  const cokBuyuk = { op_id: op(), kasa: 1, kg: 10, not: "x".repeat(5000) };
  esit((await istek("POST", "/api/yaghane/sira", cokBuyuk, H)).status, 413, "öteki uçlarda 4 KB sınırı aynı");
}

// ---------------------------------------------------------------- 8) TARIFE_ALTI: sunucu kendisi denetler
{
  const fcmOnce = fcmCagrilar.length;
  const R4 = await bitenSatir();
  const t = await istek("POST", yolS(R4, "teslim"), { op_id: op(), uretici_id: U1, hareketler: [{ op_id: op(), veri_sifreli: sahte(400) }], uygulanan_kg_ucret: 4.5 }, O);
  esit(t.status, 200, "indirimli teslim uygulanır");
  const ol = await db.prepare("SELECT kod, sira_id, kullanici_id, eski, yeni, kasa_id FROM olay WHERE kod = 'TARIFE_ALTI' AND sira_id = ?").bind(R4).first();
  check(ol && ol.eski === 5 && ol.yeni === 4.5 && ol.kasa_id === null, "TARIFE_ALTI: eski = tarife 5 TL/kg, yeni = 4,5 TL/kg");
  esit(fcmCagrilar.length, fcmOnce + 1, "TARIFE_ALTI sonrası patrona tek itme");
  esit(anahtarlar(fcmCagrilar[fcmCagrilar.length - 1].mesaj.data), ["type"], "itme içeriksiz (yalnız type)");
  const R5 = await bitenSatir();
  await istek("POST", yolS(R5, "teslim"), { op_id: op(), uretici_id: U1, hareketler: [], uygulanan_kg_ucret: 5.2 }, O);
  esit(await sayi("SELECT COUNT(*) AS n FROM olay WHERE kod = 'TARIFE_ALTI' AND sira_id = ?", R5), 0, "tarifenin üstünde: olay yok");
  const R6 = await bitenSatir();
  await istek("POST", yolS(R6, "teslim"), { op_id: op(), uretici_id: U1, hareketler: [], uygulanan_kg_ucret: 4.999 }, O);
  esit(await sayi("SELECT COUNT(*) AS n FROM olay WHERE kod = 'TARIFE_ALTI' AND sira_id = ?", R6), 0, "kuruş yuvarlaması (4,999 ≈ 5,00): olay yok");
  // Sıkımda dondurulan fiyat esas: tarife sonradan 6'ya çıksa da 5 TL/kg'lık sıkım tarife altı sayılmaz.
  const R7 = await bitenSatir();
  await istek("PUT", AYAR, { ucret_kg: 6 }, O);
  await istek("POST", yolS(R7, "teslim"), { op_id: op(), uretici_id: U1, hareketler: [], uygulanan_kg_ucret: 5 }, O);
  esit(await sayi("SELECT COUNT(*) AS n FROM olay WHERE kod = 'TARIFE_ALTI' AND sira_id = ?", R7), 0, "dondurulan fiyatla karşılaştırılır (sonradan zam olay yazdırmaz)");
  await istek("PUT", AYAR, { ucret_kg: 5 }, O);
  const R8 = await bitenSatir();
  await istek("POST", yolS(R8, "teslim"), { op_id: op() }, O);
  esit(await sayi("SELECT COUNT(*) AS n FROM olay WHERE sira_id = ?", R8), 0, "gövdesiz teslim olay yazmaz");
  // Yalnız kaydet (teslimsiz): sıranın üreticisi yazılır, tarife altı burada da denetlenir, ikinci olay yazılmaz.
  const R9 = await bitenSatir();
  const y1 = await istek("POST", C, { op_id: op(), uretici_id: U2, sira_id: R9, veri_sifreli: sahte(500), uygulanan_kg_ucret: 4 }, O);
  esit(y1.status, 201, "yalnız kaydet: cari satırı yazılır");
  const s9 = await db.prepare("SELECT teslim, uretici_id FROM sira WHERE id = ?").bind(R9).first();
  esit([s9.teslim, s9.uretici_id], [null, U2], "yalnız kaydet: teslim yok, sıranın üreticisi yazıldı");
  esit(await sayi("SELECT COUNT(*) AS n FROM olay WHERE kod = 'TARIFE_ALTI' AND sira_id = ?", R9), 1, "yalnız kaydet: tarife altı olayı");
  await istek("POST", C, { op_id: op(), uretici_id: U2, sira_id: R9, veri_sifreli: sahte(501), uygulanan_kg_ucret: 4 }, O);
  esit(await sayi("SELECT COUNT(*) AS n FROM olay WHERE kod = 'TARIFE_ALTI' AND sira_id = ?", R9), 1, "aynı sıra için ikinci TARIFE_ALTI yazılmaz");
  await istek("POST", C, { op_id: op(), uretici_id: U1, sira_id: R9, veri_sifreli: sahte(502) }, O);
  esit((await db.prepare("SELECT uretici_id FROM sira WHERE id = ?").bind(R9).first()).uretici_id, U2, "sıranın üreticisi bir kez yazılır (sonraki satır değiştirmez)");
  const tY = await istek("POST", yolS(R9, "teslim"), { op_id: op(), uretici_id: U2, hareketler: [] }, O);
  esit(tY.status, 200, "yalnız kaydedilen sıra sonra satırsız teslim edilir");
}

// ---------------------------------------------------------------- 9) cari: tahsilat, op_id tekrarı, sayfalama
let H1;
{
  const r = await istek("POST", C, { op_id: "op-tahsilat-0001", uretici_id: U1, veri_sifreli: sahte(600) }, O);
  H1 = r.body.hareket.id;
  esit([r.status, r.body.hareket.uretici_id, r.body.hareket.sira_id, r.body.hareket.ters_id, r.body.hareket.silindi, r.body.hareket.kullanici_adi], [201, U1, null, null, 0, "ofis1"], "tahsilat yazılır");
  const once = await cariSayisi();
  const t = await istek("POST", C, { op_id: "op-tahsilat-0001", uretici_id: U1, veri_sifreli: sahte(601) }, O);
  esit([t.status, t.body.tekrar, t.body.hareket.id, t.body.hareket.veri_sifreli], [200, true, H1, sahte(600)], "tahsilat op_id tekrarında ilk satır döner");
  esit(await cariSayisi(), once, "tekrarda tek kayıt");
  esit((await istek("POST", C, { op_id: "op-tahsilat-0001", uretici_id: UX, veri_sifreli: sahte(602) }, O2)).status, 409, "başka fabrikanın op_id'si 409");
  esit((await istek("POST", C, { op_id: op(), uretici_id: UX, veri_sifreli: sahte(603) }, O)).status, 404, "başka fabrikanın üreticisine yazılmaz");
  esit((await istek("POST", C, { op_id: op(), veri_sifreli: sahte(603) }, O)).status, 400, "üreticisiz cari satırı 400");
  esit((await istek("POST", C, { op_id: op(), uretici_id: U1, sira_id: 999999, veri_sifreli: sahte(603) }, O)).status, 404, "olmayan sıra 404");
  esit((await istek("POST", C, { op_id: op(), uretici_id: U1, veri_sifreli: "2350" }, O)).status, 400, "düz tutar reddedilir");
  // Sayfalama: kimliğe göre, eskiden yeniye.
  const hepsi = (await istek("GET", C + "?limit=500", undefined, O)).body;
  esit(hepsi.devam, false, "tek sayfada hepsi");
  check(hepsi.hareketler.every((h, i, a) => i === 0 || a[i - 1].id < h.id), "kimliğe göre artan");
  esit(anahtarlar(hepsi.hareketler[0]), ["id", "kullanici_adi", "op_id", "sira_id", "silindi", "ters_id", "uretici_id", "veri_sifreli", "zaman"].sort(), "hareket alanları");
  const s1 = (await istek("GET", C + "?limit=2", undefined, O)).body;
  const s2 = (await istek("GET", C + "?limit=2&sonra=" + s1.hareketler[1].id, undefined, O)).body;
  esit([s1.hareketler.length, s1.devam, s2.hareketler[0].id], [2, true, hepsi.hareketler[2].id], "sonra + limit ile sayfa");
  esit((await istek("GET", C + "?limit=0", undefined, O)).status, 400, "limit 0 → 400");
  esit((await istek("GET", C + "?limit=501", undefined, O)).status, 400, "limit 501 → 400");
  esit((await istek("GET", C + "?sonra=abc", undefined, O)).status, 400, "sonra sayı olmalı");
  esit((await istek("GET", C, undefined, P)).status, 200, "patron cariyi okur");
  esit((await istek("GET", C, undefined, O2)).body.hareketler.length, 0, "ikinci fabrika birincinin carisini görmez");
}

// ---------------------------------------------------------------- 10) ters kayıt (düzeltme)
{
  const fcmOnce = fcmCagrilar.length;
  const olayOnce = await olaySayisi("CARI_DUZELTME");
  const d = await istek("POST", C, { op_id: op(), uretici_id: U1, veri_sifreli: sahte(700), ters_id: H1 }, O);
  esit([d.status, d.body.hareket.ters_id], [201, H1], "ters kayıt yazılır");
  esit(await olaySayisi("CARI_DUZELTME"), olayOnce + 1, "CARI_DUZELTME olayı yazıldı");
  const ol = await db.prepare("SELECT kod, sira_id, kasa_id, kullanici_id, eski, yeni FROM olay WHERE kod = 'CARI_DUZELTME' ORDER BY id DESC LIMIT 1").first();
  esit([ol.sira_id, ol.kasa_id, ol.eski, ol.yeni], [null, null, null, null], "olayda tutar yok (eski/yeni boş)");
  esit(fcmCagrilar.length, fcmOnce + 1, "düzeltmede patrona içeriksiz itme");
  esit(anahtarlar(fcmCagrilar[fcmCagrilar.length - 1].mesaj.data), ["type"], "itmede yalnız type");
  const pOl = (await istek("GET", "/api/yaghane/olaylar", undefined, P)).body.olaylar.find((x) => x.kod === "CARI_DUZELTME");
  check(pOl && pOl.kullanici_adi === "ofis1", "patron olayı görür (kim yaptı)");
  const ikinci = await istek("POST", C, { op_id: op(), uretici_id: U1, veri_sifreli: sahte(701), ters_id: H1 }, O);
  esit([ikinci.status, ikinci.body.hata], [409, "ZATEN_DUZELTILDI"], "aynı kayıt ikinci kez düzeltilmez");
  esit((await istek("POST", C, { op_id: op(), uretici_id: U1, veri_sifreli: sahte(702), ters_id: d.body.hareket.id }, O)).status, 409, "düzeltme kaydı düzeltilmez");
  const yabanci = (await istek("POST", C, { op_id: op(), uretici_id: UX, veri_sifreli: sahte(703) }, O2)).body.hareket.id;
  esit((await istek("POST", C, { op_id: op(), uretici_id: U1, veri_sifreli: sahte(704), ters_id: yabanci }, O)).status, 404, "başka fabrikanın kaydı düzeltilmez");
  const h2 = (await istek("POST", C, { op_id: op(), uretici_id: U2, veri_sifreli: sahte(705) }, O)).body.hareket.id;
  esit((await istek("POST", C, { op_id: op(), uretici_id: U1, veri_sifreli: sahte(706), ters_id: h2 }, O)).status, 400, "düzeltme aynı üreticinin kaydına yapılır");
  esit((await istek("POST", C, { op_id: op(), uretici_id: U1, veri_sifreli: sahte(707), ters_id: 999999 }, O)).status, 404, "olmayan kayıt 404");
  esit(await olaySayisi("CARI_DUZELTME"), olayOnce + 1, "reddedilen düzeltmeler olay yazmadı");
  // Veritabanı da korur: ters_id UNIQUE.
  let tekil = false;
  try {
    db.exec("INSERT INTO cari_hareket (yaghane_id, uretici_id, zaman, veri_sifreli, ters_id) VALUES (1, 1, 1, 'x', " + H1 + ")");
  } catch {
    tekil = true;
  }
  check(tekil, "ters_id UNIQUE: aynı kayda ikinci ters kayıt veritabanında da reddedilir");
}

// ---------------------------------------------------------------- 11) teslimi geri al: cari satırları silindi = 1
{
  const olayOnce = await sayi("SELECT COUNT(*) AS n FROM olay");
  const fcmOnce = fcmCagrilar.length;
  const g = await istek("POST", yolS(R2, "geri"), { op_id: op(), beklenen: "teslim" }, O);
  esit([g.status, g.body.teslim], [200, null], "kasalı teslim geri alınır");
  const s = await db.prepare("SELECT silindi FROM cari_hareket WHERE sira_id = ? ORDER BY id").bind(R2).all();
  esit(s.results.map((x) => x.silindi), [1, 1, 1], "o teslimin cari satırları silindi = 1");
  esit(await sayi("SELECT COUNT(*) AS n FROM olay"), olayOnce, "geri almada olay yazılmaz (sessiz)");
  esit(fcmCagrilar.length, fcmOnce, "geri almada itme yok");
  const liste = (await istek("GET", C + "?limit=500", undefined, O)).body.hareketler.filter((h) => h.sira_id === R2);
  check(liste.length === 3 && liste.every((h) => h.silindi === 1), "cari listesi geri alınan satırları işaretiyle verir");
  esit((await db.prepare("SELECT teslim FROM sira WHERE id = ?").bind(R2).first()).teslim, null, "teslim anı silindi");
  esit((await istek("POST", C, { op_id: op(), uretici_id: U1, veri_sifreli: sahte(800), ters_id: liste[0].id }, O)).status, 409, "geri alınmış satır düzeltilmez");
  // Yeniden teslim: yeni satırlar; eskiler silinmiş kalır.
  simdi += DAKIKA;
  const yeni = await istek("POST", yolS(R2, "teslim"), { op_id: op(), uretici_id: U1, hareketler: [{ op_id: op(), veri_sifreli: sahte(801) }] }, O);
  esit(yeni.status, 200, "geri alınan sıra yeniden teslim edilir");
  esit(await sayi("SELECT COUNT(*) AS n FROM cari_hareket WHERE sira_id = ? AND silindi = 0", R2), 1, "yeni teslimin tek satırı geçerli");
  // Teslimin satırı düzeltildiyse geri alma yapılmaz.
  const yeniSatir = await db.prepare("SELECT id FROM cari_hareket WHERE sira_id = ? AND silindi = 0").bind(R2).first();
  esit((await istek("POST", C, { op_id: op(), uretici_id: U1, veri_sifreli: sahte(802), ters_id: yeniSatir.id }, O)).status, 201, "teslim satırı düzeltilir");
  const red = await istek("POST", yolS(R2, "geri"), { op_id: op(), beklenen: "teslim" }, O);
  esit([red.status, red.body.hata], [409, "DUZELTILMIS"], "düzeltilmiş teslim geri alınmaz");
  esit(await sayi("SELECT COUNT(*) AS n FROM cari_hareket WHERE sira_id = ? AND silindi = 0", R2), 1, "reddedilen geri almada satırlar aynı");
  check((await db.prepare("SELECT teslim FROM sira WHERE id = ?").bind(R2).first()).teslim > 0, "reddedilen geri almada teslim yerinde");
  // Yalnız kaydedilmiş satırlar (teslimden önce) geri almadan etkilenmez.
  const R10 = await bitenSatir();
  await istek("POST", C, { op_id: op(), uretici_id: U2, sira_id: R10, veri_sifreli: sahte(810) }, O);
  simdi += DAKIKA;
  await istek("POST", yolS(R10, "teslim"), { op_id: op(), uretici_id: U2, hareketler: [{ op_id: op(), veri_sifreli: sahte(811) }] }, O);
  await istek("POST", yolS(R10, "geri"), { op_id: op(), beklenen: "teslim" }, O);
  const s10 = await db.prepare("SELECT silindi FROM cari_hareket WHERE sira_id = ? ORDER BY id").bind(R10).all();
  esit(s10.results.map((x) => x.silindi), [0, 1], "geri alma yalnız o teslimin satırını siler; önceden kaydedilen kalır");
  // 30 dakika kuralı aynen.
  const R11 = await bitenSatir();
  await istek("POST", yolS(R11, "teslim"), { op_id: op(), uretici_id: U1, hareketler: [{ op_id: op(), veri_sifreli: sahte(820) }] }, O);
  simdi += 31 * DAKIKA;
  esit((await istek("POST", yolS(R11, "geri"), { op_id: op(), beklenen: "teslim" }, O)).body.hata, "GERI_SURE", "30 dakikadan sonra geri alınmaz");
  esit(await sayi("SELECT COUNT(*) AS n FROM cari_hareket WHERE sira_id = ? AND silindi = 0", R11), 1, "süre dolunca satır yerinde");
  // YD36: kasa açıkken parası yazılmadan teslim olmaz; havuzcu ofisin paralı teslimini geri alıp parayı silemez.
  const R12 = await bitenSatir();
  const h12 = await istek("POST", yolS(R12, "teslim"), { op_id: op() }, H);
  esit([h12.status, h12.body.hata], [403, "YETKI_YOK"], "kasa açık: havuzcu teslim edemez");
  const o12 = await istek("POST", yolS(R12, "teslim"), { op_id: op() }, O);
  esit([o12.status, o12.body.hata], [409, "ISTEMCI_ESKI"], "kasa açık: ofis de parasız teslim edemez");
  esit(await sayi("SELECT COUNT(*) AS n FROM sira WHERE id = ? AND teslim IS NOT NULL", R12), 0, "reddedilen teslim yazılmaz");
  await istek("POST", yolS(R12, "teslim"), { op_id: op(), uretici_id: U1, hareketler: [{ op_id: op(), veri_sifreli: sahte(830) }] }, O);
  esit((await istek("POST", yolS(R12, "geri"), { op_id: op(), beklenen: "teslim" }, H)).status, 403, "kasa açık: havuzcu teslimi geri alamaz");
  esit((await istek("PUT", AYAR, { kasa_acik: 0 }, O)).status, 200, "YD40 teslimden sonra kasa kapatıldı");
  const geri12 = await istek("POST", yolS(R12, "geri"), { op_id: op(), beklenen: "teslim" }, H);
  esit(geri12.status, 403, "YD40 kasa kapalı olsa da havuzcu ödemeli teslimi geri alamaz");
  esit((await istek("PUT", AYAR, { kasa_acik: 1 }, O)).status, 200, "YD40 kasa yeniden açıldı");
  esit(await sayi("SELECT COUNT(*) AS n FROM cari_hareket WHERE sira_id = ? AND silindi = 0", R12), 1, "reddedilen geri alma parayı silmez");
  esit((await istek("POST", yolS(R12, "geri"), { op_id: op(), beklenen: "teslim" }, O)).status, 200, "ofis geri alır");
  await db.prepare("UPDATE sira SET teslim = ? WHERE id = ?").bind(simdi - 600 * DAKIKA, R12).run();
  esit((await istek("POST", yolS(R12, "geri"), { op_id: op(), beklenen: "teslim" }, O)).status, 200, "parası yazılmamış eski teslim süre aranmadan açılır");
}

// ---------------------------------------------------------------- 12) sunucu tutar ya da isim görmez
{
  const r = await db.prepare("SELECT sql FROM sqlite_master WHERE name IN ('uretici', 'cari_hareket')").all();
  const sutunlar = r.results.map((x) => x.sql).join(" ");
  check(!/tutar|bakiye|ad TEXT|isim|telefon|not TEXT/i.test(sutunlar), "üretici / cari tablolarında düz tutar, ad, not ya da telefon sütunu yok");
  const kaynak = readFileSync(join(dir, "src/api.mjs"), "utf8");
  check(!/tutar_kurus|bakiye/.test(kaynak.replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "")), "sunucu kodu tutar ya da bakiye alanı okumaz");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " T3a teslim, tahsilat ve cari (sunucu)");
process.exit(bad ? 1 : 0);
