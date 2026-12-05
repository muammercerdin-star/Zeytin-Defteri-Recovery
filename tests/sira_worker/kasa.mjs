// T4a sunucu testleri: kasa defteri, masraf, gün sonu kapanışı ve cari ile kasa bağlantısı (goc-kasa.sql).
// Veritabanı göçsüz başlar (canlıdaki gibi), sonra gerçek göç dosyaları sırayla uygulanır. Şifreli alanlar burada
// sahte (biçimi doğru, içeriği anlamsız) metindir: sunucu içeriği görmez. Gerçek şifrelemeyle D1 dökümü denetimi
// kasa_dokum.mjs'tedir. FCM ağa çıkmaz: fetch taklit edilir. Rastgeleliğe bağlı denetim yok.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";
import { gocsuzYap } from "./gocsuz.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const { handle } = await import(join(dir, "worker.js"));
const { CARI_HAREKET_EN_COK, KAPANIS_SON_EN_COK } = await import(join(dir, "src/api.mjs"));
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
  return "op-kasa-" + String(opSayaci).padStart(5, "0");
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

const KS = "/api/yaghane/kasa";
const GK = "/api/yaghane/gun-kapanis";
const BUGUN = "2026-11-22";

async function kasaSayisi(ek = "") {
  return sayi("SELECT COUNT(*) AS n FROM kasa_hareket" + ek);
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

/** Yeni istemcinin teslim gövdesi: sıkım (borç) + tahsilat işaretli satırlar ve onların kasa satırları. */
function teslimGovdesi(uretici, tahsilatSayisi, ek = {}) {
  const hareketler = [{ op_id: op(), veri_sifreli: sahte(1), tahsilat: false }];
  const kasa = [];
  for (let i = 0; i < tahsilatSayisi; i++) {
    const cariOp = op();
    hareketler.push({ op_id: cariOp, veri_sifreli: sahte(10 + i), tahsilat: true });
    kasa.push({ op_id: op(), cari_op: cariOp, veri_sifreli: sahte(20 + i) });
  }
  return { op_id: op(), uretici_id: uretici, hareketler, kasa, uygulanan_kg_ucret: 5, ...ek };
}

// ---------------------------------------------------------------- 1) Faz 1 + T3a göçleri var, goc-kasa YOK
goc("goc-patron.sql");
goc("goc-olay.sql");
goc("goc-olay-kod.sql");
goc("goc-cari.sql");
esit((await istek("PUT", AYAR, { ucret_kg: 5, kasa_acik: 1 }, O)).status, 200, "tarife 5 TL/kg ve kasa açık");
const pEkle = await istek("POST", K, { kullanici_adi: "ortahan.patron", sifre: "patron-sifresi-1", rol: "patron" }, O);
esit(pEkle.status, 201, "patron eklenir");
const P = (await girisYap("ortahan.patron", "patron-sifresi-1")).B;
esit((await istek("POST", "/api/yaghane/patron/cihaz", { fcm: "f".repeat(80), gece: 1 }, P)).status, 200, "patron telefonu kayıtlı");
const U1 = (await istek("POST", U, { op_id: op(), veri_sifreli: sahte(2) }, O)).body.uretici.id;
{
  const uclar = [["GET", KS], ["POST", KS, { op_id: op(), kaynak: "MASRAF", veri_sifreli: sahte(3) }], ["POST", KS + "/1/duzelt", { veri_sifreli: sahte(3), surum: 1 }],
    ["POST", KS + "/1/iptal", { veri_sifreli: sahte(3) }], ["GET", GK], ["POST", GK, { gun: BUGUN, veri_sifreli: sahte(3) }]];
  for (const [yontem, yol, govde] of uclar) {
    const r = await istek(yontem, yol, govde, O);
    check(r.status === 503 && r.body.hata === "GOC_GEREKLI" && /goc-kasa/.test(r.body.mesaj), "goc-kasa yok: " + yontem + " " + yol + " → 503 GOC_GEREKLI");
  }
  const g = await istek("GET", "/api/yaghane/gun", undefined, O);
  esit([g.body.ayar.kasa_acik, g.body.ayar.kasa_gunu], [true, null], "goc-kasa yok: /gun kasa_gunu null (kasa sayfaları gizli)");
  // T3a istemcisi (kasa alanı yok) ve yeni istemci (kasa alanı var) ikisi de bugünkü gibi çalışır; kasa yazılmaz.
  const R0 = await bitenSatir();
  const eski = await istek("POST", yolS(R0, "teslim"), { op_id: op(), uretici_id: U1, hareketler: [{ op_id: op(), veri_sifreli: sahte(4) }] }, O);
  esit([eski.status, eski.body.cari, "kasa" in eski.body], [200, 1, false], "goc-kasa yok: T3a teslim gövdesi aynen çalışır");
  const R1 = await bitenSatir();
  const yeni = await istek("POST", yolS(R1, "teslim"), teslimGovdesi(U1, 2), O);
  esit([yeni.status, yeni.body.cari, "kasa" in yeni.body], [200, 3, false], "goc-kasa yok: yeni istemcinin kasa alanı yok sayılır");
  const tah = await istek("POST", C, { op_id: op(), uretici_id: U1, veri_sifreli: sahte(5) }, O);
  esit([tah.status, "kasa" in tah.body], [201, false], "goc-kasa yok: T3a tahsilatı aynen");
  const tah2 = await istek("POST", C, { op_id: op(), uretici_id: U1, veri_sifreli: sahte(5), tahsilat: true, kasa: { op_id: op(), veri_sifreli: sahte(6) } }, O);
  esit(tah2.status, 201, "goc-kasa yok: yeni istemcinin tahsilatı da yazılır (kasa yok sayılır)");
  esit(await sayi("SELECT COUNT(*) AS n FROM sqlite_master WHERE name IN ('kasa_hareket', 'gun_kapanis')"), 0, "goc-kasa yok: tablo yok");
  esit((await istek("POST", yolS(R1, "geri"), { op_id: op(), beklenen: "teslim" }, O)).status, 200, "goc-kasa yok: teslim geri alma aynen");
}

// ---------------------------------------------------------------- 2) goc-kasa
goc("goc-kasa.sql");
{
  goc("goc-kasa.sql");
  check(true, "goc-kasa ikinci kez: hata vermez (IF NOT EXISTS)");
  esit(await sayi("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name IN ('kasa_hareket', 'gun_kapanis')"), 2, "goc-kasa: iki tablo var");
  const indeks = await db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name IN ('kasa_gun', 'kasa_yaghane', 'kasa_cari') ORDER BY name").all();
  esit(indeks.results.map((x) => x.name), ["kasa_cari", "kasa_gun", "kasa_yaghane"], "goc-kasa: indeksler");
  const sema = (await db.prepare("SELECT sql FROM sqlite_master WHERE name IN ('kasa_hareket', 'gun_kapanis')").all()).results.map((x) => x.sql).join(" ");
  check(!/tutar|toplam|fark|devir|kategori|not TEXT|aciklama|bakiye/i.test(sema), "kasa tablolarında düz tutar, kategori, not ya da fark sütunu yok");
  esit(await kasaSayisi(), 0, "göç mevcut veriye dokunmaz: eski teslimlerden kasa satırı üretmez");
  const g = await istek("GET", "/api/yaghane/gun", undefined, O);
  esit(g.body.ayar.kasa_gunu, BUGUN, "/gun kasa_gunu = bugünkü kasa günü");
}

// ---------------------------------------------------------------- 3) kasa günü: 05:00 sınırı, sunucu saati
{
  const once = simdi;
  simdi = Date.parse("2026-11-23T01:59:00Z"); // 04:59 Türkiye → hâlâ 22 Kasım
  esit((await istek("GET", "/api/yaghane/gun", undefined, O)).body.ayar.kasa_gunu, "2026-11-22", "04:59: kasa günü bir önceki gün");
  simdi = Date.parse("2026-11-23T02:00:00Z"); // 05:00 Türkiye → 23 Kasım
  esit((await istek("GET", "/api/yaghane/gun", undefined, O)).body.ayar.kasa_gunu, "2026-11-23", "05:00: yeni kasa günü");
  simdi = Date.parse("2026-11-22T21:00:00Z"); // gece yarısı (00:00 Türkiye) → 22 Kasım
  esit((await istek("GET", "/api/yaghane/gun", undefined, O)).body.ayar.kasa_gunu, "2026-11-22", "gece yarısı: kasa günü değişmez");
  simdi = once;
}

// ---------------------------------------------------------------- 4) yetki ve kasa kapalı
{
  for (const [yontem, yol, govde] of [["GET", KS], ["POST", KS, { op_id: op(), kaynak: "MASRAF", veri_sifreli: sahte(7) }], ["GET", GK],
    ["POST", GK, { gun: BUGUN, veri_sifreli: sahte(7) }], ["POST", KS + "/1/iptal", { veri_sifreli: sahte(7) }], ["POST", KS + "/1/duzelt", { veri_sifreli: sahte(7), surum: 1 }]]) {
    esit((await istek(yontem, yol, govde, H)).status, 403, "havuzcu " + yontem + " " + yol + " 403");
    esit((await istek(yontem, yol, govde)).status, 401, "oturumsuz " + yontem + " " + yol + " 401");
  }
  esit((await istek("GET", KS, undefined, P)).status, 200, "patron kasayı okur");
  esit((await istek("GET", GK, undefined, P)).status, 200, "patron kapanışları okur");
  const yabanci = await istek("POST", KS, { op_id: op(), kaynak: "MASRAF", veri_sifreli: sahte(7) }, { ...O, Origin: "https://kotu.example" });
  esit(yabanci.status, 403, "başka siteden (Origin) gelen yazma 403");
  await istek("PUT", AYAR, { kasa_acik: 0 }, O);
  esit((await istek("GET", KS, undefined, O)).status, 200, "kasa kapalı: okuma çalışır");
  esit((await istek("POST", KS, { op_id: op(), kaynak: "MASRAF", veri_sifreli: sahte(7) }, O)).body.hata, "KASA_KAPALI", "kasa kapalı: masraf yazılmaz (409)");
  esit((await istek("POST", GK, { gun: BUGUN, veri_sifreli: sahte(7) }, O)).body.hata, "KASA_KAPALI", "kasa kapalı: kapanış yazılmaz (409)");
  const R = await bitenSatir();
  const t = await istek("POST", yolS(R, "teslim"), { op_id: op() }, H);
  esit([t.status, t.body.teslim], [200, simdi], "kasa kapalı: havuzcu gövdesiz teslim eder (bugünkü gibi)");
  esit(await kasaSayisi(), 0, "kasa kapalı: kasa satırı yok");
  await istek("PUT", AYAR, { kasa_acik: 1 }, O);
}

// ---------------------------------------------------------------- 5) elle masraf / giriş, op_id tekrarı
let M1 = null;
{
  const r = await istek("POST", KS, { op_id: "op-masraf-00001", kaynak: "MASRAF", veri_sifreli: sahte(30) }, O);
  M1 = r.body.hareket;
  esit([r.status, M1.kaynak, M1.gun, M1.zaman, M1.surum, M1.iptal, M1.cari_id, M1.kullanici_adi], [201, "MASRAF", BUGUN, simdi, 1, 0, null, "ofis1"], "masraf yazılır (bugünkü kasa günü)");
  const tekrar = await istek("POST", KS, { op_id: "op-masraf-00001", kaynak: "MASRAF", veri_sifreli: sahte(31) }, O);
  esit([tekrar.status, tekrar.body.tekrar, tekrar.body.hareket.id, tekrar.body.hareket.veri_sifreli], [200, true, M1.id, sahte(30)], "op_id tekrarında ilk satır döner");
  esit(await kasaSayisi(), 1, "op_id tekrarında tek kayıt");
  esit((await istek("PUT", AYAR, { kasa_acik: 1 }, O2)).status, 200, "ikinci fabrika kasayı açar");
  const yabanciOp = await istek("POST", KS, { op_id: "op-masraf-00001", kaynak: "MASRAF", veri_sifreli: sahte(32) }, O2);
  esit([yabanciOp.status, yabanciOp.body.hata], [409, "CAKISMA"], "başka fabrikanın op_id'si 409");
  esit((await istek("POST", KS, { op_id: op(), kaynak: "CARI", veri_sifreli: sahte(33) }, O)).status, 400, "kaynak CARI elle yazılamaz (400)");
  esit((await istek("POST", KS, { op_id: op(), kaynak: "masraf", veri_sifreli: sahte(33) }, O)).status, 400, "bilinmeyen kaynak 400");
  esit((await istek("POST", KS, { op_id: op(), veri_sifreli: sahte(33) }, O)).status, 400, "kaynaksız 400");
  esit((await istek("POST", KS, { op_id: op(), kaynak: "MASRAF", veri_sifreli: "Mazot 1800" }, O)).status, 400, "düz metin reddedilir");
  esit((await istek("POST", KS, { kaynak: "MASRAF", veri_sifreli: sahte(33) }, O)).status, 400, "op_id'siz 400");
  const gi = await istek("POST", KS, { op_id: op(), kaynak: "GIRIS", veri_sifreli: sahte(34) }, O);
  esit([gi.status, gi.body.hareket.kaynak], [201, "GIRIS"], "diğer giriş yazılır");
  esit((await istek("GET", KS, undefined, O2)).body.hareketler, [], "ikinci fabrika birincinin kasasını görmez");
  const p = await istek("POST", KS, { op_id: op(), kaynak: "MASRAF", veri_sifreli: sahte(35) }, P);
  esit(p.status, 201, "patron (ofis kullanıcısı) da masraf yazabilir");
}

// ---------------------------------------------------------------- 6) teslim batch'i: sayı denetimi, tek işlem
{
  const R = await bitenSatir();
  const once = await kasaSayisi();
  const cariOnce = await cariSayisi();
  const eski = await istek("POST", yolS(R, "teslim"), { op_id: op(), uretici_id: U1, hareketler: [{ op_id: op(), veri_sifreli: sahte(40) }] }, O);
  esit([eski.status, eski.body.hata], [409, "ISTEMCI_ESKI"], "göç varken eski sayfa (kasa alanı yok): 409 ISTEMCI_ESKI");
  const g = teslimGovdesi(U1, 2);
  const eksik = await istek("POST", yolS(R, "teslim"), { ...g, op_id: op(), kasa: g.kasa.slice(0, 1) }, O);
  esit([eksik.status, eksik.body.hata], [400, "KASA_SAYISI"], "tahsilat 2, kasa 1: 400");
  const fazla = await istek("POST", yolS(R, "teslim"), { ...g, op_id: op(), kasa: [...g.kasa, { op_id: op(), cari_op: g.hareketler[0].op_id, veri_sifreli: sahte(41) }] }, O);
  esit([fazla.status, fazla.body.hata], [400, "KASA_SAYISI"], "tahsilat olmayan (sıkım) satıra kasa: 400");
  const cift = await istek("POST", yolS(R, "teslim"), { ...g, op_id: op(), kasa: [g.kasa[0], { ...g.kasa[1], cari_op: g.kasa[0].cari_op }] }, O);
  esit([cift.status, cift.body.hata], [400, "KASA_SAYISI"], "bir tahsilata iki kasa satırı: 400");
  const ayniOp = await istek("POST", yolS(R, "teslim"), { ...g, op_id: op(), kasa: [g.kasa[0], { ...g.kasa[1], op_id: g.kasa[0].op_id }] }, O);
  esit(ayniOp.status, 400, "aynı kasa op_id'si iki kez: 400");
  const kasaYok = await istek("POST", yolS(R, "teslim"), { ...g, op_id: op(), kasa: "yok" }, O);
  esit(kasaYok.status, 400, "kasa dizi değil: 400");
  const duzKasa = await istek("POST", yolS(R, "teslim"), { ...g, op_id: op(), kasa: [g.kasa[0], { ...g.kasa[1], veri_sifreli: "300000" }] }, O);
  esit(duzKasa.status, 400, "düz tutarlı kasa satırı reddedilir");
  const isaret = await istek("POST", yolS(R, "teslim"), { ...g, op_id: op(), hareketler: [{ ...g.hareketler[0], tahsilat: "evet" }, ...g.hareketler.slice(1)] }, O);
  esit(isaret.status, 400, "tahsilat işareti boolean olmalı");
  const s = await db.prepare("SELECT teslim, uretici_id FROM sira WHERE id = ?").bind(R).first();
  esit([s.teslim, await cariSayisi(), await kasaSayisi()], [null, cariOnce, once], "reddedilen gövdeler hiçbir şey yazmadı (yarım yazım yok)");
  simdi += DAKIKA;
  const t = await istek("POST", yolS(R, "teslim"), g, O);
  esit([t.status, t.body.cari, t.body.kasa], [200, 3, 2], "doğru gövde: teslim + 3 cari + 2 kasa satırı");
  const satirlar = await db.prepare(
    "SELECT h.kaynak, h.gun, h.zaman, h.iptal, h.surum, h.op_id, c.op_id AS cari_op, c.sira_id FROM kasa_hareket h JOIN cari_hareket c ON c.id = h.cari_id WHERE c.sira_id = ? ORDER BY h.id"
  ).bind(R).all();
  esit(satirlar.results.map((x) => [x.kaynak, x.gun, x.zaman, x.iptal, x.surum, x.op_id, x.cari_op]),
    g.kasa.map((k) => ["CARI", BUGUN, simdi, 0, 1, k.op_id, k.cari_op]), "kasa satırları doğru cari satırına bağlı (cari_id)");
  const tekrar = await istek("POST", yolS(R, "teslim"), g, O);
  esit([tekrar.status, tekrar.body.tekrar, await kasaSayisi()], [200, true, once + 2], "teslim op_id tekrarı: kasa satırı çoğalmaz");
  const liste = await istek("GET", KS + "?gun=" + BUGUN, undefined, O);
  const cariSatir = liste.body.hareketler.find((x) => x.op_id === g.kasa[0].op_id);
  esit([cariSatir.kaynak, cariSatir.uretici_id, cariSatir.sira_id], ["CARI", U1, R], "kasa listesi CARI satırında üretici ve sırayı verir (karta bağlantı)");
}
// Veresiye kasaya yazılmaz.
{
  const R = await bitenSatir();
  const once = await kasaSayisi();
  const t = await istek("POST", yolS(R, "teslim"), teslimGovdesi(U1, 0), O);
  esit([t.status, t.body.cari, t.body.kasa, await kasaSayisi()], [200, 1, 0, once], "tamamı veresiye: kasa satırı yok");
}
// Batch içinde kasa satırı veritabanında takılırsa teslim, cari ve kasa birlikte geri döner.
{
  const R = await bitenSatir();
  const g = teslimGovdesi(U1, 1);
  g.kasa[0].veri_sifreli = sahte(999);
  db.exec("CREATE TRIGGER bozuk_kasa BEFORE INSERT ON kasa_hareket WHEN NEW.veri_sifreli = '" + sahte(999) + "' BEGIN SELECT RAISE(ABORT, 'UNIQUE constraint failed: kasa_hareket.op_id'); END");
  const once = [await cariSayisi(), await kasaSayisi()];
  const r = await istek("POST", yolS(R, "teslim"), g, O);
  esit(r.status, 409, "kasa satırı takılır: 409");
  esit([(await db.prepare("SELECT teslim FROM sira WHERE id = ?").bind(R).first()).teslim, await cariSayisi(), await kasaSayisi()], [null, ...once], "yarım yazım yok: teslim, cari ve kasa yazılmadı");
  db.exec("DROP TRIGGER bozuk_kasa");
  // Önceden yazılmış kasa op_id'si: 409, hiçbir şey yazılmaz.
  const g2 = teslimGovdesi(U1, 1);
  g2.kasa[0].op_id = "op-masraf-00001";
  esit((await istek("POST", yolS(R, "teslim"), g2, O)).status, 409, "kullanılmış kasa op_id'si 409");
  esit((await db.prepare("SELECT teslim FROM sira WHERE id = ?").bind(R).first()).teslim, null, "409'da teslim yazılmadı");
}

// ---------------------------------------------------------------- 7) teslimi geri alma: kasa satırları iptal
{
  const R = await bitenSatir();
  simdi += DAKIKA;
  const g = teslimGovdesi(U1, 2);
  await istek("POST", yolS(R, "teslim"), g, O);
  const olayOnce = await sayi("SELECT COUNT(*) AS n FROM olay");
  const geri = await istek("POST", yolS(R, "geri"), { op_id: op(), beklenen: "teslim" }, O);
  esit(geri.status, 200, "teslim 30 dk içinde geri alınır");
  const k = await db.prepare("SELECT h.iptal, h.surum FROM kasa_hareket h JOIN cari_hareket c ON c.id = h.cari_id WHERE c.sira_id = ? ORDER BY h.id").bind(R).all();
  esit(k.results.map((x) => [x.iptal, x.surum]), [[1, 2], [1, 2]], "geri almada o teslimin kasa satırları iptal = 1");
  esit(await sayi("SELECT COUNT(*) AS n FROM olay"), olayOnce, "geri alma olay yazmaz (bugünkü gibi sessiz)");
  esit(M1 && (await db.prepare("SELECT iptal FROM kasa_hareket WHERE id = ?").bind(M1.id).first()).iptal, 0, "başka kasa satırlarına dokunulmaz");
  // Yeniden teslim: yeni kasa satırları açılır.
  simdi += DAKIKA;
  const t2 = await istek("POST", yolS(R, "teslim"), teslimGovdesi(U1, 1), O);
  esit([t2.status, t2.body.kasa], [200, 1], "geri alınan sıra yeniden teslim edilir, yeni kasa satırıyla");
}

// ---------------------------------------------------------------- 8) POST /cari: tahsilat ve ters kayıt
let T1 = null;
{
  const once = await kasaSayisi();
  esit((await istek("POST", C, { op_id: op(), uretici_id: U1, veri_sifreli: sahte(50) }, O)).body.hata, "ISTEMCI_ESKI", "göç varken işaretsiz cari kaydı: 409 ISTEMCI_ESKI");
  esit((await istek("POST", C, { op_id: op(), uretici_id: U1, veri_sifreli: sahte(50), tahsilat: true }, O)).body.hata, "KASA_SAYISI", "tahsilat var, kasa yok: 400");
  esit((await istek("POST", C, { op_id: op(), uretici_id: U1, veri_sifreli: sahte(50), tahsilat: false, kasa: { op_id: op(), veri_sifreli: sahte(51) } }, O)).body.hata, "KASA_SAYISI", "tahsilat yok, kasa var: 400");
  esit((await istek("POST", C, { op_id: op(), uretici_id: U1, veri_sifreli: sahte(50), tahsilat: 1 }, O)).status, 400, "işaret boolean olmalı");
  const ayni = op();
  esit((await istek("POST", C, { op_id: ayni, uretici_id: U1, veri_sifreli: sahte(50), tahsilat: true, kasa: { op_id: ayni, veri_sifreli: sahte(51) } }, O)).status, 400, "cari ve kasa aynı op_id: 400");
  esit(await kasaSayisi(), once, "reddedilenler kasa yazmadı");
  const kOp = op();
  const r = await istek("POST", C, { op_id: op(), uretici_id: U1, veri_sifreli: sahte(52), tahsilat: true, kasa: { op_id: kOp, veri_sifreli: sahte(53) } }, O);
  esit([r.status, r.body.kasa.kaynak, r.body.kasa.cari_id, r.body.kasa.op_id, r.body.kasa.uretici_id], [201, "CARI", r.body.hareket.id, kOp, U1], "elle tahsilat: aynı işlemde kasa satırı");
  T1 = r.body.hareket.id;
  const bagli = await istek("GET", KS + "?cari_id=" + T1, undefined, O);
  esit(bagli.body.hareketler.map((x) => x.op_id), [kOp], "?cari_id: o cari satırına bağlı kasa satırı");
  esit((await istek("GET", KS + "?cari_id=0", undefined, O)).status, 400, "?cari_id=0 reddedilir");
  const ver = await istek("POST", C, { op_id: op(), uretici_id: U1, veri_sifreli: sahte(54), tahsilat: false }, O);
  esit([ver.status, ver.body.kasa], [201, null], "kasasız cari kaydı (ör. veresiye borç): kasa yok");
  const VER = ver.body.hareket.id;
  esit(await kasaSayisi(), once + 1, "yalnız ödemeli tahsilat kasaya yazıldı");
  // Ters kayıt: kasaya yazılmış tahsilatın düzeltmesi karşı kasa satırı ister.
  esit((await istek("POST", C, { op_id: op(), uretici_id: U1, ters_id: T1, veri_sifreli: sahte(55), tahsilat: false }, O)).body.hata, "KASA_SAYISI", "kasalı tahsilatın tersi karşı kasa satırısız 400");
  esit((await istek("POST", C, { op_id: op(), uretici_id: U1, ters_id: T1, veri_sifreli: sahte(55), tahsilat: true, kasa: { op_id: op(), veri_sifreli: sahte(56) } }, O)).status, 400, "ters kayıt tahsilat işaretlenemez");
  const fcmOnce = fcmCagrilar.length;
  const tOp = op();
  const ters = await istek("POST", C, { op_id: op(), uretici_id: U1, ters_id: T1, veri_sifreli: sahte(57), tahsilat: false, kasa: { op_id: tOp, veri_sifreli: sahte(58) } }, O);
  esit([ters.status, ters.body.kasa.kaynak, ters.body.kasa.cari_id, ters.body.kasa.op_id], [201, "CARI", ters.body.hareket.id, tOp], "kasalı tahsilatın tersi: karşı kasa satırı (aynı batch)");
  esit(await olaySayisi("CARI_DUZELTME"), 1, "ters kayıt CARI_DUZELTME olayı yazar");
  esit(fcmCagrilar.length, fcmOnce + 1, "ters kayıtta patrona tek itme");
  // Kasasız satırın tersi kasa satırı almaz.
  esit((await istek("POST", C, { op_id: op(), uretici_id: U1, ters_id: VER, veri_sifreli: sahte(59), tahsilat: false, kasa: { op_id: op(), veri_sifreli: sahte(60) } }, O)).body.hata, "KASA_SAYISI", "kasasız satırın tersine kasa: 400");
  const t2 = await istek("POST", C, { op_id: op(), uretici_id: U1, ters_id: VER, veri_sifreli: sahte(61), tahsilat: false }, O);
  esit([t2.status, t2.body.kasa], [201, null], "kasasız satırın tersi kasasız yazılır");
  esit(await kasaSayisi(), once + 2, "toplam: bir tahsilat + bir karşı satır");
  // Batch'te kasa satırı takılırsa cari satırı da yazılmaz.
  db.exec("CREATE TRIGGER bozuk_kasa BEFORE INSERT ON kasa_hareket WHEN NEW.veri_sifreli = '" + sahte(998) + "' BEGIN SELECT RAISE(ABORT, 'UNIQUE constraint failed: kasa_hareket.op_id'); END");
  const cOnce = await cariSayisi();
  const bozuk = await istek("POST", C, { op_id: op(), uretici_id: U1, veri_sifreli: sahte(62), tahsilat: true, kasa: { op_id: op(), veri_sifreli: sahte(998) } }, O);
  esit([bozuk.status, await cariSayisi()], [409, cOnce], "tahsilatın kasa satırı takılırsa cari satırı da yazılmaz");
  db.exec("DROP TRIGGER bozuk_kasa");
  // op_id tekrarı: ilk kayıt, kasa çoğalmaz.
  const tekrarOp = op();
  const govde = { op_id: tekrarOp, uretici_id: U1, veri_sifreli: sahte(63), tahsilat: true, kasa: { op_id: op(), veri_sifreli: sahte(64) } };
  await istek("POST", C, govde, O);
  const k0 = await kasaSayisi();
  const tekrar = await istek("POST", C, govde, O);
  esit([tekrar.status, tekrar.body.tekrar, await kasaSayisi()], [200, true, k0], "tahsilat op_id tekrarı: tek kasa satırı");
}

// ---------------------------------------------------------------- 9) elle düzeltme / iptal: CARI 409, sürüm, olaylar
{
  const cariKasa = await db.prepare("SELECT id FROM kasa_hareket WHERE kaynak = 'CARI' AND iptal = 0 LIMIT 1").first();
  esit((await istek("POST", KS + "/" + cariKasa.id + "/duzelt", { veri_sifreli: sahte(70), surum: 1 }, O)).body.hata, "CARI_SATIRI", "CARI satırı elle düzeltilemez (409)");
  esit((await istek("POST", KS + "/" + cariKasa.id + "/iptal", { veri_sifreli: sahte(70) }, O)).body.hata, "CARI_SATIRI", "CARI satırı elle iptal edilemez (409)");
  esit((await istek("POST", KS + "/999999/duzelt", { veri_sifreli: sahte(70), surum: 1 }, O)).status, 404, "olmayan satır 404");
  esit((await istek("POST", KS + "/" + M1.id + "/duzelt", { veri_sifreli: sahte(70), surum: 1 }, O2)).status, 404, "başka fabrika düzeltemez (404)");
  esit((await istek("POST", KS + "/" + M1.id + "/duzelt", { veri_sifreli: sahte(70) }, O)).status, 400, "sürümsüz düzeltme 400");
  esit((await istek("POST", KS + "/" + M1.id + "/duzelt", { veri_sifreli: sahte(70), surum: "1" }, O)).status, 400, "sürüm sayı olmalı");
  const fcmOnce = fcmCagrilar.length;
  const d1 = await istek("POST", KS + "/" + M1.id + "/duzelt", { veri_sifreli: sahte(71), surum: 1 }, O);
  esit([d1.status, d1.body.ezildi, d1.body.hareket.surum, d1.body.hareket.veri_sifreli, d1.body.hareket.op_id], [200, false, 2, sahte(71), M1.op_id], "güncel sürümle düzeltme: sürüm 2, olay yok");
  esit([await olaySayisi("KASA_EZILDI"), fcmCagrilar.length], [0, fcmOnce], "güncel sürüm: KASA_EZILDI yok, itme yok");
  const d2 = await istek("POST", KS + "/" + M1.id + "/duzelt", { veri_sifreli: sahte(72), surum: 1 }, O);
  esit([d2.status, d2.body.ezildi, d2.body.hareket.surum, d2.body.hareket.veri_sifreli], [200, true, 3, sahte(72)], "eski sürümle düzeltme: yine yazılır (son yazan kazanır), sürüm 3");
  const ol = await db.prepare("SELECT kasa_id, sira_id, eski, yeni, kullanici_id FROM olay WHERE kod = 'KASA_EZILDI'").first();
  esit([ol.kasa_id, ol.sira_id, ol.eski, ol.yeni], [M1.id, null, 1, 3], "KASA_EZILDI: kasa_id, eski = istemcinin sürümü, yeni = yeni sürüm");
  esit(fcmCagrilar.length, fcmOnce + 1, "KASA_EZILDI sonrası patrona tek itme");
  esit(anahtarlar(fcmCagrilar[fcmCagrilar.length - 1].mesaj.data), ["type"], "itme içeriksiz (yalnız type)");
  esit((await istek("POST", KS + "/" + M1.id + "/iptal", {}, O)).status, 400, "şifreli içeriksiz (sebepsiz) iptal 400");
  const i1 = await istek("POST", KS + "/" + M1.id + "/iptal", { veri_sifreli: sahte(73) }, O);
  esit([i1.status, i1.body.hareket.iptal, i1.body.hareket.surum, i1.body.hareket.veri_sifreli], [200, 1, 4, sahte(73)], "iptal: satır silinmez, iptal = 1, sebep şifreli içerikte");
  const silindi = await db.prepare("SELECT kasa_id, kullanici_id FROM olay WHERE kod = 'KASA_SILINDI'").first();
  check(silindi && silindi.kasa_id === M1.id, "iptal → KASA_SILINDI olayı (kasa_id)");
  esit(fcmCagrilar.length, fcmOnce + 2, "KASA_SILINDI sonrası patrona itme");
  esit((await istek("POST", KS + "/" + M1.id + "/iptal", { veri_sifreli: sahte(74) }, O)).body.hata, "IPTAL_EDILMIS", "ikinci iptal 409");
  esit((await istek("POST", KS + "/" + M1.id + "/duzelt", { veri_sifreli: sahte(74), surum: 4 }, O)).body.hata, "IPTAL_EDILMIS", "iptal edilmiş satır düzeltilmez");
  esit([await olaySayisi("KASA_SILINDI"), await sayi("SELECT COUNT(*) AS n FROM kasa_hareket WHERE id = ?", M1.id)], [1, 1], "tek KASA_SILINDI; satır yerinde");
  // Göç sırası farklı olsa bile (olay tablosu yokken) düzeltme ve iptal çalışır: olay yazılmaz. Burada olay var.
}

// ---------------------------------------------------------------- 10) liste: gün süzgeci, sayfalama
{
  const tum = await istek("GET", KS, undefined, O);
  const ids = tum.body.hareketler.map((x) => x.id);
  check(ids.every((x, i) => i === 0 || x > ids[i - 1]), "liste kimliğe göre eskiden yeniye");
  esit(tum.body.kasa_gunu, BUGUN, "liste cevabı bugünkü kasa gününü taşır");
  check(tum.body.hareketler.some((x) => x.iptal === 1), "iptaller işaretiyle listede");
  esit(anahtarlar(tum.body.hareketler[0]), ["cari_id", "gun", "id", "iptal", "kaynak", "kullanici_adi", "op_id", "sira_id", "surum", "uretici_id", "veri_sifreli", "zaman"], "satır alanları (tutar yok)");
  const s1 = await istek("GET", KS + "?limit=2", undefined, O);
  const s2 = await istek("GET", KS + "?limit=2&sonra=" + s1.body.hareketler[1].id, undefined, O);
  esit([s1.body.devam, s1.body.hareketler.length, s2.body.hareketler[0].id], [true, 2, ids[2]], "sayfalama: sonra + limit");
  esit((await istek("GET", KS + "?limit=0", undefined, O)).status, 400, "limit 0 reddedilir");
  esit((await istek("GET", KS + "?limit=501", undefined, O)).status, 400, "limit 501 reddedilir");
  esit((await istek("GET", KS + "?gun=2026-13-01", undefined, O)).status, 400, "geçersiz gün 400");
  esit((await istek("GET", KS + "?gun=22.11.2026", undefined, O)).status, 400, "yanlış biçimli gün 400");
  // Ertesi gün: yeni kasa günü, dünün satırları ?gun ile.
  const once = simdi;
  simdi = Date.parse("2026-11-23T06:00:00Z");
  const yarin = await istek("POST", KS, { op_id: op(), kaynak: "MASRAF", veri_sifreli: sahte(80) }, O);
  esit(yarin.body.hareket.gun, "2026-11-23", "ertesi gün yazılan masraf yeni kasa gününde");
  esit((await istek("GET", KS + "?gun=2026-11-23", undefined, O)).body.hareketler.map((x) => x.id), [yarin.body.hareket.id], "?gun yalnız o günün satırları");
  esit((await istek("GET", KS + "?gun=" + BUGUN, undefined, O)).body.hareketler.length, ids.length, "önceki günün satırları yerinde");
  simdi = once;
}

// ---------------------------------------------------------------- 11) gün sonu kapanışı
{
  esit((await istek("GET", GK + "?gun=" + BUGUN, undefined, O)).body.kapanis, null, "kapanış yok: null");
  esit((await istek("POST", GK, { gun: "2026-11-23", veri_sifreli: sahte(90) }, O)).body.hata, "GELECEK_GUN", "gelecek gün kapanışı 400");
  esit((await istek("POST", GK, { gun: "2026-11-23", veri_sifreli: sahte(90) }, O)).status, 400, "gelecek gün 400 (durum kodu)");
  esit((await istek("POST", GK, { gun: "2026-02-30", veri_sifreli: sahte(90) }, O)).status, 400, "takvimde olmayan gün 400");
  esit((await istek("POST", GK, { gun: BUGUN, veri_sifreli: "fark -50" }, O)).status, 400, "düz kapanış reddedilir");
  const fcmOnce = fcmCagrilar.length;
  const k1 = await istek("POST", GK, { gun: BUGUN, veri_sifreli: sahte(91) }, O);
  esit([k1.status, k1.body.degisti, k1.body.kapanis.gun, k1.body.kapanis.surum, k1.body.kapanis.kullanici_adi], [201, false, BUGUN, 1, "ofis1"], "ilk kapanış yazılır");
  esit([await olaySayisi("KAPANIS_DEGISTI"), fcmCagrilar.length], [0, fcmOnce], "ilk kapanış olay yazmaz");
  const k2 = await istek("POST", GK, { gun: BUGUN, veri_sifreli: sahte(92) }, O);
  esit([k2.status, k2.body.hata, k2.body.surum], [409, "KAPANIS_VAR", 1], "onaysız (sürümsüz) yeniden kapanış 409 KAPANIS_VAR");
  simdi += DAKIKA;
  const k3 = await istek("POST", GK, { gun: BUGUN, veri_sifreli: sahte(93), surum: 1 }, O);
  esit([k3.status, k3.body.degisti, k3.body.kapanis.surum, k3.body.kapanis.veri_sifreli, k3.body.kapanis.zaman], [200, true, 2, sahte(93), simdi], "onaylı yeniden kapanış: sürüm 2");
  const ol = await db.prepare("SELECT eski, yeni, sira_id, kasa_id FROM olay WHERE kod = 'KAPANIS_DEGISTI'").first();
  esit([ol.eski, ol.yeni, ol.sira_id, ol.kasa_id], [20261122, 2, null, null], "KAPANIS_DEGISTI: eski = gün (20261122), yeni = sürüm; tutar yok");
  esit(fcmCagrilar.length, fcmOnce + 1, "KAPANIS_DEGISTI sonrası patrona itme");
  const k4 = await istek("POST", GK, { gun: BUGUN, veri_sifreli: sahte(94), surum: 1 }, O);
  esit([k4.status, k4.body.kapanis.surum, await olaySayisi("KAPANIS_DEGISTI")], [200, 3, 2], "eski sürümle yeniden kapanış da yazılır (son yazan kazanır)");
  esit(await sayi("SELECT COUNT(*) AS n FROM gun_kapanis WHERE gun = ?", BUGUN), 1, "gün başına tek satır");
  for (const gun of ["2026-11-19", "2026-11-20", "2026-11-21"]) {
    await istek("POST", GK, { gun, veri_sifreli: sahte(95) }, O);
  }
  const son = await istek("GET", GK + "?son=3", undefined, O);
  esit(son.body.kapanislar.map((x) => x.gun), [BUGUN, "2026-11-21", "2026-11-20"], "?son=3: en yeni 3 kapanış, gün azalan");
  const once = await istek("GET", GK + "?son=7&once=" + BUGUN, undefined, O);
  esit(once.body.kapanislar.map((x) => x.gun), ["2026-11-21", "2026-11-20", "2026-11-19"], "?once=: devir için önceki kapanışlar");
  esit((await istek("GET", GK + "?son=" + (KAPANIS_SON_EN_COK + 1), undefined, O)).status, 400, "son en çok 60");
  esit((await istek("GET", GK, undefined, O2)).body.kapanislar, [], "ikinci fabrika birincinin kapanışını görmez");
  esit((await istek("GET", GK + "?gun=" + BUGUN, undefined, P)).body.kapanis.surum, 3, "patron kapanışı okur");
  esit(anahtarlar(k1.body.kapanis), ["gun", "kullanici_adi", "surum", "veri_sifreli", "zaman"], "kapanış alanları (rakam yok)");
}

// ---------------------------------------------------------------- 12) sunucu tutar görmez; olayda tutar yok
{
  const kaynak = readFileSync(join(dir, "src/api.mjs"), "utf8").replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
  check(!/tutar_kurus|bakiye|sayilan_|beklenen_nakit|kategori/.test(kaynak), "sunucu kodu tutar, kategori ya da sayım alanı okumaz");
  const olaylar = await istek("GET", "/api/yaghane/olaylar", undefined, P);
  const kasaOlaylari = olaylar.body.olaylar.filter((x) => ["KASA_EZILDI", "KASA_SILINDI", "KAPANIS_DEGISTI"].includes(x.kod));
  esit(kasaOlaylari.map((x) => x.kod), ["KASA_EZILDI", "KASA_SILINDI", "KAPANIS_DEGISTI", "KAPANIS_DEGISTI"], "patron olay akışında kasa olayları sırayla");
  check(fcmCagrilar.every((c) => !/KASA|KAPANIS|MASRAF|tutar/.test(c.ham)), "FCM iletilerinde kod ya da tutar yok");
  esit(CARI_HAREKET_EN_COK, 8, "teslimde en çok 8 cari ve 8 kasa satırı");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " T4a kasa, masraf ve gün sonu (sunucu)");
process.exit(bad ? 1 : 0);
