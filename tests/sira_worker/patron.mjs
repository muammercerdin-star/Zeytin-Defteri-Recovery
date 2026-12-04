// Faz 1 (patron temeli) sunucu testleri. Veritabanı göçsüz başlar (canlıdaki gibi), sonra gerçek göç dosyaları
// (goc-patron.sql, goc-olay.sql) sırayla uygulanır. Ayrı süreçte çalışır: sütun önbelleği öteki testlerle karışmaz.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";
import { gocsuzYap } from "./gocsuz.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const { handle } = await import(join(dir, "worker.js"));
const { KOKPIT_SATIR_ALANLARI } = await import(join(dir, "src/api.mjs"));
const { temizle } = await import(join(dir, "src/temizlik.mjs"));
const { DAKIKA, GUN_MS } = await import(join(dir, "src/zaman.mjs"));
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

const T = Date.parse("2026-11-22T08:00:00Z"); // 11:00 Türkiye
const SITE = "https://sira.zeytindefteri.tr";
const TUZ = "test-gizli-tuz-0123456789abcdef0123456789";
const SIFRELI = "1." + "A".repeat(40);
const MASKE = "1." + "M".repeat(56);

const db = new D1();
db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
gocsuzYap(db);
const env = { DB: db, GIZLI_TUZ: TUZ, SITE_ORIGIN: SITE };
const a1 = tohum.argumanlar(["--fabrika", "[FABRİKA]", "--kisa", "ortahan", "--ofis", "ofis1", "--havuzcu", "havuz1", "--tekrar", "2000"]);
db.exec(await tohum.tohumSql(a1, { ofis: "ofis-sifresi-1", havuzcu: "havuz-sifresi-1" }, T));
const a2 = tohum.argumanlar(["--fabrika", "[İKİNCİ]", "--kisa", "ikinci", "--ofis", "ofis2", "--havuzcu", "havuz2", "--tekrar", "2000"]);
db.exec(await tohum.tohumSql(a2, { ofis: "ofis-sifresi-2", havuzcu: "havuz-sifresi-2" }, T));

let simdi = T;
let ipSayaci = 0;
async function istek(yontem, yol, govde, ekBaslik = {}) {
  const headers = { "CF-Connecting-IP": "203.0.113.7", ...ekBaslik };
  const init = { method: yontem, headers };
  if (govde !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(govde);
  }
  const res = await handle(new Request(SITE + yol, init), env, null, simdi);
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
  const ip = "192.0.2." + ipSayaci;
  const r = await handle(
    new Request(SITE + "/api/yaghane/giris", {
      method: "POST",
      headers: { "CF-Connecting-IP": ip, Origin: SITE, "Content-Type": "application/json" },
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
  return "op-patron-" + String(opSayaci).padStart(4, "0");
}
const K = "/api/yaghane/kullanicilar";
const yolS = (id, islem) => "/api/yaghane/sira/" + id + "/" + islem;
async function olaySayisi(kod) {
  const r = await db.prepare("SELECT COUNT(*) AS n FROM olay WHERE kod = ?").bind(kod).first();
  return Number(r.n);
}

// ---------------------------------------------------------------- 1) göçsüz veritabanı: her şey bugünkü gibi
const ofisG = await girisYap("ofis1", "ofis-sifresi-1");
const havuzG = await girisYap("havuz1", "havuz-sifresi-1");
const O = ofisG.B;
const H = havuzG.B;
{
  esit(ofisG.status, 200, "göçsüz: ofis girişi çalışır");
  esit(ofisG.body.patron, false, "göçsüz: giriş cevabında patron false");
  esit([ofisG.body.rol, ofisG.body.kullanici_adi, ofisG.body.yaghane.kisa_ad], ["ofis", "ofis1", "ortahan"], "göçsüz: eski giriş alanları aynı");
  esit([havuzG.status, havuzG.body.rol, havuzG.body.patron], [200, "havuzcu", false], "göçsüz: havuzcu girişi çalışır");
  const gun = await istek("GET", "/api/yaghane/gun", undefined, O);
  esit(gun.status, 200, "göçsüz: /gun çalışır");
  check(!("patron" in gun.body.ben), "göçsüz: /gun cevabı değişmedi (ben alanında patron yok)");
  const m1 = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 4, kg: 200 }, H);
  esit(m1.status, 201, "göçsüz: müşteri eklenir");
  const dz = await istek("POST", yolS(m1.body.id, "duzelt"), { op_id: op(), kasa: 4, kg: 220 }, O);
  esit([dz.status, dz.body.kg], [200, 220], "göçsüz: düzeltme çalışır (olay tablosu yok)");
  const ip = await istek("POST", yolS(m1.body.id, "iptal"), { op_id: op(), beklenen: "sirada" }, H);
  esit([ip.status, ip.body.durum], [200, "iptal"], "göçsüz: iptal çalışır (olay tablosu yok)");
  const kok = await istek("GET", "/api/yaghane/kokpit", undefined, O);
  check(kok.status === 503 && kok.body.hata === "GOC_GEREKLI" && /goc-patron/.test(kok.body.mesaj), "göçsüz: /kokpit 503 GOC_GEREKLI");
  const ol = await istek("GET", "/api/yaghane/olaylar", undefined, O);
  check(ol.status === 503 && ol.body.hata === "GOC_GEREKLI", "göçsüz: /olaylar 503");
  const ok = await istek("POST", "/api/yaghane/olaylar/okundu", { son_id: 1 }, O);
  esit(ok.status, 503, "göçsüz: /olaylar/okundu 503");
  esit((await istek("GET", "/api/yaghane/kokpit")).status, 401, "göçsüz: oturumsuz kokpit 401");
  const p = await istek("POST", K, { kullanici_adi: "erken.patron", sifre: "patron-sifresi-1", rol: "patron" }, O);
  check(p.status === 503 && p.body.hata === "GOC_GEREKLI" && /goc-patron/.test(p.body.mesaj), "göçsüz: rol patron eklemek 503");
  const hv = await istek("POST", K, { kullanici_adi: "havuz7", sifre: "havuz-sifresi-7", rol: "havuzcu" }, O);
  esit([hv.status, hv.body.rol, hv.body.patron], [201, "havuzcu", false], "göçsüz: havuzcu eklemek çalışır");
  const l = await istek("GET", K, undefined, O);
  check(l.status === 200 && l.body.kullanicilar.every((k) => k.patron === false), "göçsüz: listede herkes patron false");
  esit((await istek("DELETE", K + "/" + hv.body.id, undefined, O)).status, 200, "göçsüz: kullanıcı silmek çalışır (patron_cihaz yok)");
  let hata = null;
  try {
    await temizle(db, T);
  } catch (e) {
    hata = e;
  }
  esit(hata, null, "göçsüz: cron temizliği olay tablosu yokken de çalışır");
}

// ---------------------------------------------------------------- 2) goc-patron.sql: patron yetkileri
db.exec(readFileSync(join(dir, "goc-patron.sql"), "utf8"));
let ikinciHata = null;
try {
  db.exec(readFileSync(join(dir, "goc-patron.sql"), "utf8"));
} catch (e) {
  ikinciHata = String(e.message);
}
check(ikinciHata !== null && /duplicate column/i.test(ikinciHata), "goc-patron tekrar çalışınca duplicate column verir");
let P;
let patronId;
{
  const p1 = await istek("POST", K, { kullanici_adi: "ortahan.patron", sifre: "patron-sifresi-1", rol: "patron" }, O);
  esit([p1.status, p1.body.rol, p1.body.patron], [201, "ofis", true], "hiç patron yokken ofis ilk patronu açar");
  patronId = p1.body.id;
  const kayit = await db.prepare("SELECT rol, patron FROM kullanici WHERE id = ?").bind(patronId).first();
  esit([kayit.rol, kayit.patron], ["ofis", 1], "veritabanında rol ofis + patron 1");
  const p2 = await istek("POST", K, { kullanici_adi: "ikinci.patron", sifre: "patron-sifresi-2", rol: "patron" }, O);
  esit(p2.status, 403, "patron varken ofis ikinci patronu açamaz");
  esit((await istek("POST", K, { kullanici_adi: "havuz.p", sifre: "patron-sifresi-2", rol: "patron" }, H)).status, 403, "havuzcu patron açamaz");
  const pg = await girisYap("ortahan.patron", "patron-sifresi-1");
  esit([pg.status, pg.body.rol, pg.body.patron], [200, "ofis", true], "giriş cevabında patron true");
  P = pg.B;
  esit((await girisYap("ofis1", "ofis-sifresi-1")).body.patron, false, "ofis girişinde patron false");
  const p3 = await istek("POST", K, { kullanici_adi: "ikinci.patron", sifre: "patron-sifresi-2", rol: "patron" }, P);
  esit([p3.status, p3.body.patron], [201, true], "patron ikinci patronu açar");
  const ikinciId = p3.body.id;
  esit((await istek("PUT", K + "/" + patronId + "/sifre", { sifre: "ofisin-verdigi-1" }, O)).status, 403, "ofis patron şifresini değiştiremez");
  esit((await istek("PUT", K + "/" + ikinciId + "/sifre", { sifre: "ofisin-verdigi-1" }, O)).status, 403, "ofis ikinci patronun şifresini de değiştiremez");
  esit((await istek("DELETE", K + "/" + patronId, undefined, O)).status, 403, "ofis patronu silemez");
  esit((await girisYap("ortahan.patron", "patron-sifresi-1")).status, 200, "ofisin denemesinden sonra patron şifresi aynı");
  const ofisId = (await db.prepare("SELECT id FROM kullanici WHERE kullanici_adi = 'ofis1'").first()).id;
  esit((await istek("PUT", K + "/" + ofisId + "/sifre", { sifre: "ofis-yeni-sifre-1", eski_sifre: "ofis-sifresi-1" }, O)).status, 200, "ofis kendi şifresini değiştirir");
  esit((await istek("PUT", K + "/" + ofisId + "/sifre", { sifre: "ofis-sifresi-1", eski_sifre: "ofis-yeni-sifre-1" }, O)).status, 200, "ofis şifresi eski hâline döner");
  const hv = await istek("POST", K, { kullanici_adi: "havuz8", sifre: "havuz-sifresi-8", rol: "havuzcu" }, O);
  esit(hv.status, 201, "ofis havuzcu ekler");
  esit((await istek("PUT", K + "/" + hv.body.id + "/sifre", { sifre: "havuz-yeni-sifre" }, O)).status, 200, "ofis havuzcu şifresini değiştirir");
  esit((await istek("DELETE", K + "/" + hv.body.id, undefined, O)).status, 200, "ofis havuzcuyu siler");
  esit((await istek("PUT", K + "/" + ikinciId + "/sifre", { sifre: "patron-yeni-sifre" }, P)).status, 200, "patron öteki patronun şifresini değiştirir");
  esit((await istek("PUT", K + "/" + patronId + "/sifre", { sifre: "patron-yeni-sifre", eski_sifre: "yanlis" }, P)).status, 403, "patron kendi şifresinde eski şifre şart");
  db.exec("INSERT INTO patron_cihaz (kullanici_id, fcm, olusturma) VALUES (" + ikinciId + ", 'deneme-cihaz', " + T + ")");
  esit((await istek("DELETE", K + "/" + ikinciId, undefined, P)).status, 200, "patron öteki patronu siler (cihaz kaydı varken de)");
  esit((await db.prepare("SELECT COUNT(*) AS n FROM patron_cihaz").first()).n, 0, "silinen patronun cihaz kaydı kalmaz");
  const kendi = await istek("DELETE", K + "/" + patronId, undefined, P);
  esit([kendi.status, kendi.body.hata], [409, "SON_PATRON"], "son patron kendini silemez");
  const l = await istek("GET", K, undefined, P);
  const pSatir = l.body.kullanicilar.find((k) => k.kullanici_adi === "ortahan.patron");
  esit([pSatir.patron, pSatir.ben, pSatir.rol], [true, true, "ofis"], "listede patron işareti ve ben");
  check(l.body.kullanicilar.filter((k) => k.kullanici_adi !== "ortahan.patron").every((k) => k.patron === false), "öteki kullanıcılar patron false");
  check(l.body.kullanicilar.every((k) => typeof k.patron === "boolean"), "her kullanıcıda patron true/false");
  esit((await istek("GET", "/api/yaghane/gun", undefined, P)).status, 200, "patron ofisin ekranını kullanır");
  esit((await istek("PUT", "/api/yaghane/ayar", { kapasite_kg_saat: 1200 }, P)).status, 200, "patron ofis ayarını değiştirir");
  const o2 = await girisYap("ofis2", "ofis-sifresi-2");
  esit((await istek("PUT", K + "/" + patronId + "/sifre", { sifre: "baska-fabrika-1" }, o2.B)).status, 404, "başka fabrika patrona dokunamaz");
}

// ---------------------------------------------------------------- 3) goc-patron var, goc-olay yok
{
  const k = await istek("GET", "/api/yaghane/kokpit", undefined, P);
  esit(k.status, 200, "goc-olay yokken kokpit çalışır");
  esit(k.body.olay, { okunmamis: 0, son_id: 0 }, "goc-olay yokken okunmamış 0");
  const ol = await istek("GET", "/api/yaghane/olaylar", undefined, P);
  check(ol.status === 503 && /goc-olay/.test(ol.body.mesaj), "goc-olay yokken /olaylar 503 ve ne yapılacağını söyler");
  const m = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 2, kg: 100 }, H);
  esit((await istek("POST", yolS(m.body.id, "iptal"), { op_id: op() }, H)).status, 200, "goc-olay yokken iptal çalışır");
}

// ---------------------------------------------------------------- 4) goc-olay.sql: kokpit ve olaylar
db.exec(readFileSync(join(dir, "goc-olay.sql"), "utf8"));
let olayTekrarHata = null;
try {
  db.exec(readFileSync(join(dir, "goc-olay.sql"), "utf8"));
} catch (e) {
  olayTekrarHata = e;
}
esit(olayTekrarHata, null, "goc-olay tekrar çalıştırmak güvenli (IF NOT EXISTS)");
{
  // Ayarlar: hak yağı %10, ücret 5 TL/kg.
  esit((await istek("PUT", "/api/yaghane/ayar", { hak_orani: 10, ucret_kg: 5 }, O)).status, 200, "ofis hak oranı ve ücret ayarlar");
  const ekle = async (g) => (await istek("POST", "/api/yaghane/sira", { op_id: op(), ...g }, H)).body;
  const A = await ekle({ ad_sifreli: SIFRELI, ad_maske: MASKE, kasa: 9, kg: 620 });
  const B = await ekle({ kasa: 7, kg: 480 });
  const C = await ekle({ kasa: 16, kg: 1150 });
  const D = await ekle({ kasa: 6, kg: 390, son2: "42" });
  const E = await ekle({ kasa: 5, kg: 300 });
  const F = await ekle({ kasa: 4, kg: 200 });
  for (const x of [A, B, C]) {
    await istek("POST", yolS(x.id, "baslat"), { op_id: op() }, O);
  }
  simdi = T + 30 * DAKIKA;
  await istek("POST", yolS(A.id, "bitti"), { op_id: op(), yag_kg: 124, asit: 0.4 }, O);
  await istek("POST", yolS(B.id, "bitti"), { op_id: op(), yag_kg: 96 }, O);
  await istek("POST", yolS(C.id, "bitti"), { op_id: op() }, O);
  esit((await istek("POST", yolS(A.id, "teslim"), { op_id: op() }, O)).status, 200, "A teslim edildi");
  await istek("POST", yolS(E.id, "baslat"), { op_id: op() }, O);

  // IPTAL olayı: tek; aynı op_id tekrarında ikinci olay yok; uygulanmayan iptalde olay yok.
  const iptalOp = op();
  const ip1 = await istek("POST", yolS(F.id, "iptal"), { op_id: iptalOp, beklenen: "sirada" }, H);
  esit(ip1.status, 200, "F iptal edildi");
  esit(await olaySayisi("IPTAL"), 1, "iptal bir IPTAL olayı yazar");
  const olayF = await db.prepare("SELECT * FROM olay WHERE kod = 'IPTAL'").first();
  const havuzId = (await db.prepare("SELECT id FROM kullanici WHERE kullanici_adi = 'havuz1'").first()).id;
  esit([olayF.sira_id, olayF.eski, olayF.yeni, olayF.kullanici_id, olayF.zaman], [F.id, 200, null, havuzId, simdi], "IPTAL: sira_id, eski = kg, işlemi yapan, zaman");
  const ip2 = await istek("POST", yolS(F.id, "iptal"), { op_id: iptalOp, beklenen: "sirada" }, H);
  esit([ip2.status, ip2.body.tekrar], [200, true], "aynı op_id tekrar geldi");
  esit(await olaySayisi("IPTAL"), 1, "aynı op_id tekrarında ikinci olay yok");
  esit((await istek("POST", yolS(F.id, "iptal"), { op_id: op() }, H)).status, 409, "iptal edilmişi yeniden iptal: çakışma");
  esit(await olaySayisi("IPTAL"), 1, "uygulanmayan iptalde olay yok");

  // KILO_DEGISTI: kg değişince eski/yeni; değişmeyince olay yok; tekrarında yok.
  const dzOp = op();
  const dz = await istek("POST", yolS(D.id, "duzelt"), { op_id: dzOp, kasa: 6, kg: 410 }, O);
  esit([dz.status, dz.body.kg], [200, 410], "D kilosu düzeltildi");
  const olayD = await db.prepare("SELECT * FROM olay WHERE kod = 'KILO_DEGISTI'").all();
  esit(olayD.results.map((x) => [x.sira_id, x.eski, x.yeni]), [[D.id, 390, 410]], "KILO_DEGISTI eski 390, yeni 410");
  await istek("POST", yolS(D.id, "duzelt"), { op_id: dzOp, kasa: 6, kg: 410 }, O);
  await istek("POST", yolS(D.id, "duzelt"), { op_id: op(), kasa: 8, kg: 410 }, O);
  esit(await olaySayisi("KILO_DEGISTI"), 1, "kilo değişmeyen düzeltmede ve tekrarında olay yok");
  esit((await istek("POST", yolS(F.id, "duzelt"), { op_id: op(), kasa: 4, kg: 999 }, O)).status, 409, "iptal satırı düzeltilmez");
  esit(await olaySayisi("KILO_DEGISTI"), 1, "uygulanmayan düzeltmede olay yok");

  // Olay ile asıl işlem aynı batch: olay yazılamazsa iptal de geri alınır.
  db.exec("CREATE TRIGGER olay_bozuk BEFORE INSERT ON olay BEGIN SELECT RAISE(ABORT, 'deneme'); END");
  const bozuk = await istek("POST", yolS(E.id, "iptal"), { op_id: op() }, O);
  esit(bozuk.status, 500, "olay yazılamazsa işlem hata verir");
  esit((await db.prepare("SELECT durum FROM sira WHERE id = ?").bind(E.id).first()).durum, "isleniyor", "olay yazılamayınca iptal de yazılmaz (aynı batch)");
  db.exec("DROP TRIGGER olay_bozuk");

  // Başka fabrikanın olayı bu patrona görünmez.
  const h2 = await girisYap("havuz2", "havuz-sifresi-2");
  const y2 = (await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 1, kg: 50 }, h2.B)).body;
  await istek("POST", yolS(y2.id, "iptal"), { op_id: op() }, h2.B);

  // KVKK: olay satırlarında yalnız kod ve sayılar.
  const sutunlar = (await db.prepare("PRAGMA table_info(olay)").all()).results.map((c) => c.name).sort();
  esit(sutunlar, ["eski", "id", "kasa_id", "kod", "kullanici_id", "sira_id", "yaghane_id", "yeni", "zaman"].sort(), "olay tablosunda yalnız kod ve sayı sütunları");
  const tumOlay = (await db.prepare("SELECT * FROM olay").all()).results;
  const metin = JSON.stringify(tumOlay);
  const tokenlar = [A, B, C, D, E, F].map((x) => x.token);
  check(!metin.includes(SIFRELI) && !metin.includes(MASKE) && tokenlar.every((t) => !metin.includes(t)), "olaylarda şifreli ad, maske ya da token yok");
  check(tumOlay.every((x) => ["IPTAL", "KILO_DEGISTI"].includes(x.kod)), "bu fazda yalnız IPTAL ve KILO_DEGISTI yazılır");
  check(tumOlay.every((x) => Object.values(x).every((v) => v === null || typeof v === "number" || x.kod === v)), "olay değerleri yalnız sayı (ve kod)");
  const satirIdleri = new Set((await db.prepare("SELECT id FROM sira").all()).results.map((x) => x.id));
  check(tumOlay.every((x) => satirIdleri.has(x.sira_id)), "olayda müşteri kodu değil satır kimliği (sira.id) durur");

  // ---------------------------------------------------------------- kokpit
  const k = await istek("GET", "/api/yaghane/kokpit", undefined, P);
  esit(k.status, 200, "kokpit: patron 200");
  esit((await istek("GET", "/api/yaghane/kokpit", undefined, O)).status, 403, "kokpit: ofis 403");
  esit((await istek("GET", "/api/yaghane/kokpit", undefined, H)).status, 403, "kokpit: havuzcu 403");
  esit((await istek("GET", "/api/yaghane/kokpit")).status, 401, "kokpit: oturumsuz 401");
  esit(anahtarlar(k.body), ["ayar", "bildirim", "gun", "olay", "ozet", "saat", "simdi", "sira", "yaghane"], "kokpit: üst alanlar beyaz liste (Faz 3: bildirim)");
  esit(k.body.bildirim, { cihaz_kayitli: false, gece: null }, "kokpit: kayıtlı cihaz yokken bildirim alanı");
  esit(anahtarlar(k.body.yaghane), ["ad", "kisa_ad"], "kokpit: yaghane alanları");
  esit(anahtarlar(k.body.ayar), ["anahtar_izi", "duraklama", "gun_baslangic", "hak_orani", "hat_esik_dk", "kantar_acik", "kapasite_kg_saat", "kasa_acik", "ucret_kg", "yag_birimi"], "kokpit: ayar alanları");
  esit(
    anahtarlar(k.body.ozet),
    ["beklenen_ucret_toplam", "biter", "bitti_sayi", "cikan_yag", "hak_yag_toplam", "islenen_kg", "isleniyor_sayi", "randiman", "sirada_kg", "sirada_sayi", "teslim_bekleyen_sayi"],
    "kokpit: ozet alanları"
  );
  esit(anahtarlar(k.body.olay), ["okunmamis", "son_id"], "kokpit: olay alanları");
  const satirAlanlari = ["id", "sira_no", "kod", "durum", "kap", "kasa", "kg", "gelis", "baslama", "bitis", "tahmini", "yag_kg", "asit", "hak_yag", "ucret_kg", "teslim", "ad_sifreli"];
  esit([...KOKPIT_SATIR_ALANLARI].sort(), [...satirAlanlari].sort(), "kokpit: satır beyaz listesi iş emriyle aynı");
  check(k.body.sira.length > 0 && k.body.sira.every((s) => JSON.stringify(anahtarlar(s)) === JSON.stringify([...satirAlanlari].sort())), "kokpit: her satır yalnız beyaz listedeki alanlar");
  check(!/"token"|bul_ozet|bul_tuz|ad_maske|maske_var|tahmin_baslama|konum/.test(k.text), "kokpit: token, bul, maske alanı yok");
  check(tokenlar.every((t) => !k.text.includes(t)) && !k.text.includes(MASKE), "kokpit: token ve maske değerleri cevapta yok");
  esit(k.body.sira.find((s) => s.id === A.id).ad_sifreli, SIFRELI, "kokpit: ad şifreli kalır (telefon çözer)");
  esit(k.body.yaghane, { ad: "[FABRİKA]", kisa_ad: "ortahan" }, "kokpit: yağhane");
  esit([k.body.gun, k.body.saat, k.body.simdi], ["2026-11-22", "11:30", simdi], "kokpit: gün, saat, şimdi");
  esit(
    [k.body.ayar.hak_orani, k.body.ayar.ucret_kg, k.body.ayar.yag_birimi, k.body.ayar.hat_esik_dk, k.body.ayar.kantar_acik, k.body.ayar.kasa_acik],
    [10, 5, "litre", null, false, false],
    "kokpit: ayar değerleri (hat eşiği boşsa null = hat uyarısı kapalı, Faz 3)"
  );
  // Elle hesap: bitenler A 620/124, B 480/96, C 1150/yağsız. Randıman = (620+480) / (124+96) = 5.
  const beklenen = {
    islenen_kg: 620 + 480 + 1150,
    cikan_yag: 124 + 96,
    randiman: Math.round(((620 + 480) / (124 + 96)) * 100) / 100,
    sirada_sayi: 1,
    sirada_kg: 410,
    isleniyor_sayi: 1,
    bitti_sayi: 3,
    teslim_bekleyen_sayi: 1,
    hak_yag_toplam: Math.round((124 * 0.1 + 96 * 0.1) * 100) / 100,
    beklenen_ucret_toplam: 620 * 5 + 480 * 5,
  };
  const oz = { ...k.body.ozet };
  const biter = oz.biter;
  delete oz.biter;
  esit(oz, beklenen, "kokpit: özet elle hesaplanan değerlerle aynı");
  check(typeof biter === "string" && /\d\d:\d\d$/.test(biter), "kokpit: tahmini bitiş saati var");
  const gun = await istek("GET", "/api/yaghane/gun", undefined, P);
  esit(biter, gun.body.ozet.biter, "kokpit bitişi panelle aynı hesap");
  esit(k.body.ozet.islenen_kg, gun.body.ozet.islenen_kg, "kokpit işlenen kilo panelle aynı");
  const gunTahmin = Object.fromEntries(gun.body.sira.map((s) => [s.id, s.tahmini]));
  check(k.body.sira.every((s) => gunTahmin[s.id] === s.tahmini), "kokpit satır tahminleri panelle aynı");
  check(!k.body.sira.some((s) => s.id === y2.id), "kokpit: başka fabrikanın satırı yok");
  const sA = k.body.sira.find((s) => s.id === A.id);
  esit([sA.yag_kg, sA.asit, sA.hak_yag, sA.ucret_kg, sA.kap, typeof sA.teslim], [124, 0.4, 12.4, 5, "kasa", "number"], "kokpit: satırda sonuç alanları");
  esit(k.body.olay.okunmamis, 2, "kokpit: okunmamış olay 2");
  const dun = await istek("GET", "/api/yaghane/kokpit?gun=2026-11-21", undefined, P);
  esit([dun.status, dun.body.gun, dun.body.sira.length, dun.body.ozet.randiman, dun.body.ozet.bitti_sayi], [200, "2026-11-21", 0, null, 0], "kokpit: başka gün yalnız o günün satırları; yağ yoksa randıman null");
  esit((await istek("GET", "/api/yaghane/kokpit?gun=22-11-2026", undefined, P)).status, 400, "kokpit: geçersiz gün 400");

  // ---------------------------------------------------------------- olaylar
  const ol = await istek("GET", "/api/yaghane/olaylar", undefined, P);
  esit(ol.status, 200, "olaylar: patron 200");
  esit(anahtarlar(ol.body), ["okunmamis", "olaylar"], "olaylar: cevap alanları");
  esit(ol.body.olaylar.map((x) => x.kod), ["IPTAL", "KILO_DEGISTI"], "olaylar: yalnız kendi fabrikası, eskiden yeniye");
  esit(anahtarlar(ol.body.olaylar[0]), ["ad_sifreli", "eski", "id", "kod", "kullanici_adi", "sira_id", "sira_no", "yeni", "zaman"], "olaylar: olay alanları");
  esit([ol.body.olaylar[0].sira_no, ol.body.olaylar[0].kullanici_adi, ol.body.olaylar[0].eski], [F.sira_no, "havuz1", 200], "olaylar: IPTAL sıra no, kullanıcı, eski kg");
  esit([ol.body.olaylar[1].sira_no, ol.body.olaylar[1].kullanici_adi, ol.body.olaylar[1].eski, ol.body.olaylar[1].yeni], [D.sira_no, "ofis1", 390, 410], "olaylar: KILO_DEGISTI");
  esit(ol.body.okunmamis, 2, "olaylar: okunmamış 2");
  const ilkId = ol.body.olaylar[0].id;
  const sonId = ol.body.olaylar[1].id;
  esit((await istek("GET", "/api/yaghane/olaylar?sonra=" + ilkId, undefined, P)).body.olaylar.map((x) => x.id), [sonId], "olaylar: sonra");
  esit((await istek("GET", "/api/yaghane/olaylar?limit=1", undefined, P)).body.olaylar.map((x) => x.id), [ilkId], "olaylar: limit");
  esit((await istek("GET", "/api/yaghane/olaylar?limit=0", undefined, P)).status, 400, "olaylar: limit 0 geçersiz");
  esit((await istek("GET", "/api/yaghane/olaylar?limit=201", undefined, P)).status, 400, "olaylar: limit en çok 200");
  esit((await istek("GET", "/api/yaghane/olaylar?sonra=-1", undefined, P)).status, 400, "olaylar: sonra eksi olamaz");
  esit((await istek("GET", "/api/yaghane/olaylar", undefined, O)).status, 403, "olaylar: ofis 403");
  esit((await istek("GET", "/api/yaghane/olaylar", undefined, H)).status, 403, "olaylar: havuzcu 403");
  esit((await istek("GET", "/api/yaghane/olaylar")).status, 401, "olaylar: oturumsuz 401");
  esit((await istek("POST", "/api/yaghane/olaylar/okundu", { son_id: sonId }, O)).status, 403, "okundu: ofis 403");
  esit((await istek("POST", "/api/yaghane/olaylar/okundu", { son_id: "x" }, P)).status, 400, "okundu: geçersiz son_id 400");
  const okY = await istek("POST", "/api/yaghane/olaylar/okundu", { son_id: ilkId }, P);
  esit([okY.status, okY.body.okunmamis], [200, 1], "okundu: ilk olaya kadar okununca 1 kalır");
  const ok = await istek("POST", "/api/yaghane/olaylar/okundu", { son_id: sonId }, P);
  esit(ok.body.okunmamis, 0, "okundu: hepsi okununca 0");
  esit((await istek("POST", "/api/yaghane/olaylar/okundu", { son_id: 0 }, P)).body.okunmamis, 0, "okundu: sınır geri gitmez");
  esit((await istek("GET", "/api/yaghane/olaylar", undefined, P)).body.okunmamis, 0, "olaylar: okundu sonrası okunmamış 0");
  esit((await istek("GET", "/api/yaghane/kokpit", undefined, P)).body.olay, { okunmamis: 0, son_id: sonId }, "kokpit: okundu sonrası 0, son_id");
  esit((await db.prepare("SELECT olay_son_okunan FROM kullanici WHERE id = ?").bind(patronId).first()).olay_son_okunan, sonId, "okunan sınır patronun satırında");
  esit(ol.body.olaylar[0].ad_sifreli, null, "olaylar: adsız sırada ad_sifreli null");
  // Adı şifreli sıranın olayı: ad sıra satırından şifreli hâliyle gelir (telefon çözer); olay tablosuna yazılmaz.
  db.exec("INSERT INTO olay (yaghane_id, zaman, kod, sira_id, eski) VALUES (1, " + simdi + ", 'IPTAL', " + A.id + ", 620)");
  const adli = (await istek("GET", "/api/yaghane/olaylar?sonra=" + sonId, undefined, P)).body.olaylar;
  esit([adli.length, adli[0].sira_no, adli[0].ad_sifreli], [1, A.sira_no, SIFRELI], "olaylar: şifreli ad sıra satırından gelir");
  check(!JSON.stringify((await db.prepare("SELECT * FROM olay").all()).results).includes(SIFRELI), "olay tablosunda şifreli ad yok");
  await istek("POST", "/api/yaghane/olaylar/okundu", { son_id: adli[0].id }, P);

  // ---------------------------------------------------------------- cron temizliği: 90 günden eski olaylar silinir
  const eski = simdi - 91 * GUN_MS;
  const yakin = simdi - 89 * GUN_MS;
  db.exec("INSERT INTO olay (yaghane_id, zaman, kod, sira_id, eski) VALUES (1, " + eski + ", 'IPTAL', 999999, 10)");
  db.exec("INSERT INTO olay (yaghane_id, zaman, kod, sira_id, eski) VALUES (1, " + yakin + ", 'IPTAL', 999998, 10)");
  await temizle(db, simdi);
  esit((await db.prepare("SELECT COUNT(*) AS n FROM olay WHERE sira_id = 999999").first()).n, 0, "temizlik: 90 günden eski olay silinir");
  esit((await db.prepare("SELECT COUNT(*) AS n FROM olay WHERE sira_id = 999998").first()).n, 1, "temizlik: 90 günden yeni olay kalır");
  esit((await db.prepare("SELECT COUNT(*) AS n FROM olay WHERE zaman = ?").bind(T + 30 * DAKIKA).first()).n, 4, "temizlik: bugünün olayları kalır");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " Yağhane patron temeli (Faz 1)");
process.exit(bad ? 1 : 0);
