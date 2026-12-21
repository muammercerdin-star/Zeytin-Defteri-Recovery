// YD9 sunucu testleri: uzaktan destek (goc-destek.sql).
// 1) göçsüz şema: hata 503, destek 404, /gun alanları yok, ayar 503, temizlik bozulmaz; 2) DESTEK_ANAHTARI yok/kısa → 404;
// 3) göç: olay satır/kimlik koruması, oturumlar sürer, tekrar çalıştırma durur; 4) hata ucu: temizleme (ortak vektörler),
// beyaz liste, günde tek imza, fabrika başına 200 satır, rol, 14 gün silme; 5) /gun: web_surum (ASSETS, önbellekli),
// yenile_zaman, ekran sürümü (15 dk); 6) konsol girişi: yanlış anahtar sınırı, ayrı çerez, çıkış; 7) fabrika listesi
// (kişisel veri yok); 8) patron izni ve gizli destek kullanıcısı; 9) destek oturumu: C7 izinli uçlar + olay kaydı,
// C8 listesindeki HER uç 403; 10) izin kapanınca oturum düşer (401), süre dolumu, çıkış; 11) D1 dökümü.
// DESTEK_ANAHTARI burada yalnız SAHTE bir test değeridir; gerçek anahtar hiçbir dosyada yoktur.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const { handle } = await import(join(dir, "worker.js"));
const { temizle } = await import(join(dir, "src/temizlik.mjs"));
const S = await import(join(dir, "src/sema.mjs"));
const HM = await import(join(dir, "src/hata.mjs"));
const DS = await import(join(dir, "src/destek.mjs"));
const tohum = await import(join(dir, "tohum.mjs"));
const vektorler = JSON.parse(readFileSync(join(root, "tests/sira_web/hata-vektorleri.json"), "utf8"));
const SW_METNI = readFileSync(join(root, "web/sira/yaghane/sw.js"), "utf8");
// Yayındaki sürüm her fazda artar (YD9: zs-38, YD9.1: zs-39); testler sw.js'ten okur, sabit sürüm aramaz.
const SW_SURUM = DS.surumOku(SW_METNI);
const SONRAKI_SURUM = "zs-999";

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

const T = Date.parse("2026-12-13T09:00:00Z"); // 12:00 Türkiye
const DAKIKA = 60 * 1000;
const SAAT = 60 * DAKIKA;
const GUN = 24 * SAAT;
const SITE = "https://sira.zeytindefteri.tr";
const TUZ = "test-gizli-tuz-0123456789abcdef0123456789";
const SAHTE_ANAHTAR = "SAHTE-TEST-ANAHTARI-yalniz-test-0123456789";
const ONCEKI = ["goc-sms.sql", "goc-istasyon.sql", "goc-yetki.sql", "goc-stok.sql"];
let simdi = T;
let env = null;
let opSayaci = 0;
function op() {
  opSayaci++;
  return "op-destek-" + String(opSayaci).padStart(5, "0");
}

async function yeniVeritabani(gocler) {
  const db = new D1();
  db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
  for (const dosya of gocler) {
    db.exec(readFileSync(join(dir, dosya), "utf8"));
  }
  const a1 = tohum.argumanlar(["--fabrika", "Örnek Yağhane", "--kisa", "ortahan", "--ofis", "ofis1", "--havuzcu", "havuz1", "--tekrar", "2000"]);
  db.exec(await tohum.tohumSql(a1, { ofis: "ofis-sifresi-1", havuzcu: "havuz-sifresi-1" }, T));
  return db;
}
function sahteAssets(metin) {
  const a = { metin, cagri: 0 };
  a.fetch = async (req) => {
    a.cagri++;
    a.son = new URL(req.url).pathname;
    return new Response(a.metin, { status: 200 });
  };
  return a;
}
async function cevap(yontem, yol, govde, B, ip) {
  const headers = { "CF-Connecting-IP": ip || "203.0.113.7", Origin: SITE, ...(B || {}) };
  const init = { method: yontem, headers };
  if (govde !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(govde);
  }
  return handle(new Request(SITE + yol, init), env, { waitUntil() {} }, simdi);
}
async function istek(yontem, yol, govde, B, ip) {
  const res = await cevap(yontem, yol, govde, B, ip);
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, cerez: res.headers.get("set-cookie") || "" };
}
async function giris(ad, sifre) {
  const r = await istek("POST", "/api/yaghane/giris", { kullanici_adi: ad, sifre }, {}, "192.0.2.9");
  return { Cookie: r.cerez.split(";")[0] };
}
async function hepsi(sql, ...bag) {
  return (await env.DB.prepare(sql).bind(...bag).all()).results;
}
async function tek(sql, ...bag) {
  return env.DB.prepare(sql).bind(...bag).first();
}
function hataGovdesi(ek) {
  return { surum: "zs-38", sayfa: "havuzcu", gorunum: null, tur: "hata", mesaj: "TypeError: x is undefined", yer: "havuzcu.js:10:5", tarayici: "Chrome 131", ...ek };
}

// ================================================================ 1) göçsüz şema: bugünkü davranış
{
  S.sutunOnbellegiSifirla();
  DS.webSurumOnbellegiSifirla();
  env = { DB: await yeniVeritabani(ONCEKI), GIZLI_TUZ: TUZ, SITE_ORIGIN: SITE, DESTEK_ANAHTARI: SAHTE_ANAHTAR };
  const O = await giris("ofis1", "ofis-sifresi-1");
  check(O.Cookie.startsWith("zs_oturum="), "göçsüz: giriş bugünkü gibi");
  const h = await istek("POST", "/api/yaghane/hata", hataGovdesi(), O);
  esit([h.status, h.body && h.body.hata], [503, "GOC_GEREKLI"], "göçsüz: hata ucu 503 (istemci susar)");
  esit((await istek("POST", "/api/destek/giris", { anahtar: SAHTE_ANAHTAR })).status, 404, "göçsüz: /api/destek/giris 404");
  esit((await istek("GET", "/api/destek/yaghaneler")).status, 404, "göçsüz: /api/destek/yaghaneler 404");
  const gun = await istek("GET", "/api/yaghane/gun", undefined, { ...O, "X-ZS-Surum": "zs-38", "X-ZS-Sayfa": "ofis" });
  esit(gun.status, 200, "göçsüz: /gun 200");
  for (const alan of ["web_surum", "yenile_zaman", "destek", "destek_izni", "destek_bitis"]) {
    check(!(alan in gun.body), "göçsüz ve ASSETS yokken /gun'da " + alan + " yok");
  }
  const a = await istek("PUT", "/api/yaghane/ayar", { destek_izni: 1 }, O);
  esit([a.status, a.body.hata], [503, "GOC_GEREKLI"], "göçsüz: destek_izni yazılamaz 503");
  esit((await istek("PUT", "/api/yaghane/ayar", { kapasite_kg_saat: 1300 }, O)).status, 200, "göçsüz: öteki ayarlar 200");
  let temizlikHata = null;
  try {
    await temizle(env.DB, simdi + GUN);
  } catch (e) {
    temizlikHata = e;
  }
  esit(temizlikHata, null, "göçsüz: saatlik temizlik bozulmaz");
  check(!(await DS.gocDestekVar(env.DB)), "göçsüz: gocDestekVar false");
  env.ASSETS = sahteAssets(SW_METNI);
  const g2 = await istek("GET", "/api/yaghane/gun", undefined, O);
  esit(g2.body.web_surum, SW_SURUM, "göçsüz ama ASSETS varken web_surum gelir (göç istemez)");
}

// ================================================================ 2) göç var, DESTEK_ANAHTARI yok ya da kısa → 404
S.sutunOnbellegiSifirla();
DS.webSurumOnbellegiSifirla();
const db = await yeniVeritabani(ONCEKI);
await db.prepare("INSERT INTO olay (id, yaghane_id, zaman, kod) VALUES (3, 1, 2000, 'IPTAL')").run();
await db.prepare("INSERT INTO olay (id, yaghane_id, zaman, kod) VALUES (9, 1, 3000, 'SMS_DURDU')").run();
env = { DB: db, GIZLI_TUZ: TUZ, SITE_ORIGIN: SITE };
const OESKI = await giris("ofis1", "ofis-sifresi-1");
db.exec(readFileSync(join(dir, "goc-destek.sql"), "utf8"));
S.sutunOnbellegiSifirla();
{
  esit((await istek("POST", "/api/destek/giris", { anahtar: SAHTE_ANAHTAR })).status, 404, "anahtar tanımsız: /api/destek/giris 404");
  esit((await istek("GET", "/api/destek/durum")).status, 404, "anahtar tanımsız: /api/destek/durum 404");
  env.DESTEK_ANAHTARI = "x".repeat(31);
  esit((await istek("POST", "/api/destek/giris", { anahtar: "x".repeat(31) })).status, 404, "31 karakterlik anahtar: 404 (en az 32)");
  check(!DS.destekAnahtariVar({}), "destekAnahtariVar: yok");
  check(DS.destekAnahtariVar({ DESTEK_ANAHTARI: SAHTE_ANAHTAR }), "destekAnahtariVar: 32+ karakter");
  env.DESTEK_ANAHTARI = SAHTE_ANAHTAR;
}

// ================================================================ 3) göç: olay korunur, oturum sürer, tekrar güvenli
{
  check(await DS.gocDestekVar(db), "göç sonrası gocDestekVar true");
  esit(await hepsi("SELECT id, kod, destek, islem FROM olay ORDER BY id"), [{ id: 3, kod: "IPTAL", destek: 0, islem: null }, { id: 9, kod: "SMS_DURDU", destek: 0, islem: null }], "olay satırları ve kimlikleri korundu, destek = 0");
  esit((await istek("GET", "/api/yaghane/gun", undefined, OESKI)).status, 200, "göçten önce açılan oturum sürüyor");
  esit((await tek("SELECT destek FROM oturum LIMIT 1")).destek, 0, "eski oturumlar destek = 0");
  esit((await tek("SELECT destek_izni, yenile_zaman FROM yaghane")), { destek_izni: 0, yenile_zaman: null }, "destek_izni varsayılanı 0 (KAPALI), yenile_zaman boş");
  let tekrar = "";
  try {
    db.exec(readFileSync(join(dir, "goc-destek.sql"), "utf8"));
  } catch (e) {
    tekrar = String(e.message);
  }
  check(/duplicate column/i.test(tekrar), "tekrar çalıştırma ilk ALTER'de durur: " + tekrar);
  esit((await tek("SELECT COUNT(*) AS n FROM olay")).n, 2, "tekrar denemesi olaya dokunmadı");
  let gecersiz = "";
  try {
    db.exec("INSERT INTO olay (yaghane_id, zaman, kod) VALUES (1, 1, 'YOK_BOYLE')");
  } catch (e) {
    gecersiz = String(e.message);
  }
  check(/CHECK/i.test(gecersiz), "olay CHECK hâlâ geçerli");
  const sql = readFileSync(join(dir, "goc-destek.sql"), "utf8");
  check(sql.includes("goc_destek_denetim") && sql.indexOf("goc_destek_denetim") < sql.indexOf("DROP TABLE olay;"), "satır sayısı bekçisi DROP'tan önce");
  check(!/CREATE TABLE oturum|DROP TABLE oturum/.test(sql), "oturum tablosu yeniden kurulmaz (yalnız ALTER)");
}

const O = await giris("ofis1", "ofis-sifresi-1");
const H = await giris("havuz1", "havuz-sifresi-1");
esit((await istek("POST", "/api/yaghane/kullanicilar", { kullanici_adi: "patron1", sifre: "patron-sifresi-1", rol: "patron" }, O)).status, 201, "kurulum: patron hesabı");
const P = await giris("patron1", "patron-sifresi-1");
const Y1 = (await tek("SELECT id FROM yaghane WHERE kisa_ad = 'ortahan'")).id;

// ================================================================ 4) hata ucu
{
  esit(await Promise.all(vektorler.map((v) => HM.mesajTemizle(v.girdi))), vektorler.map((v) => v.beklenen), "sunucu temizliği web ile aynı (ortak vektörler)");
  esit((await istek("POST", "/api/yaghane/hata", hataGovdesi())).status, 401, "oturumsuz hata bildirimi 401");
  const kirli = hataGovdesi({
    mesaj: "Ad \"Ayşe Yılmaz\" tel 0532 123 45 67 token Ab3dEf6hIj9kLm2nOp5qRs posta ayse@ornek.com tutar 12500 /yaghane/ofis.html#anahtar=GIZLI-PAROLA",
    yer: "https://sira.zeytindefteri.tr/yaghane/js/havuzcu.js?t=Ab3dEf6hIj9kLm2nOp5qRs:77:3",
    uc: "/api/sira/Ab3dEf6hIj9kLm2nOp5qRs/liste",
    http: 502,
    kullanici_adi: "ofis1",
    tel: "905321234567",
    ad: "Ayşe Yılmaz",
  });
  esit((await istek("POST", "/api/yaghane/hata", kirli, O)).status, 204, "hata bildirimi 204");
  const r = await tek("SELECT * FROM hata_kaydi");
  esit(r.mesaj, "Ad … tel … token … posta … tutar … /yaghane/ofis.html", "D1'e temizlenmiş mesaj yazıldı (ad, telefon, token, e-posta, tutar, # parçası yok)");
  esit([r.yer, r.uc, r.http, r.rol, r.sayfa, r.tur, r.surum, r.tarayici, r.sayi, r.gun], ["havuzcu.js:77:3", "/api/sira/:t/liste", 502, "ofis", "havuzcu", "hata", "zs-38", "Chrome 131", 1, "2026-12-13"], "alanlar temiz; rol oturumdan");
  const satirMetni = JSON.stringify(r);
  for (const yasak of ["Ayşe", "0532", "905321234567", "Ab3dEf6hIj9kLm2nOp5qRs", "ayse@", "12500", "GIZLI-PAROLA", "ofis1"]) {
    check(!satirMetni.includes(yasak), "hata_kaydi satırında yok: " + yasak);
  }
  esit(Object.keys(r).sort(), ["gorunum", "gun", "http", "id", "ilk_zaman", "imza", "mesaj", "rol", "sayfa", "sayi", "son_zaman", "surum", "tarayici", "tur", "uc", "yaghane_id", "yer"], "hata_kaydi sütunları (A5 + rol)");

  simdi += DAKIKA;
  await istek("POST", "/api/yaghane/hata", kirli, O);
  esit(await hepsi("SELECT sayi, ilk_zaman, son_zaman FROM hata_kaydi"), [{ sayi: 2, ilk_zaman: T, son_zaman: T + DAKIKA }], "aynı imza aynı gün: tek satır, sayi 2");
  await istek("POST", "/api/yaghane/hata", hataGovdesi({ mesaj: "havuzcu hatası" }), H);
  await istek("POST", "/api/yaghane/hata", hataGovdesi({ mesaj: "patron hatası", sayfa: "panel", gorunum: "yeni" }), P);
  esit(await hepsi("SELECT rol, sayfa, gorunum FROM hata_kaydi WHERE mesaj LIKE '%hatası' ORDER BY id"), [{ rol: "havuzcu", sayfa: "havuzcu", gorunum: null }, { rol: "patron", sayfa: "panel", gorunum: "yeni" }], "rol: havuzcu ve patron");
  for (const [ad, govde] of [
    ["sayfa yok", hataGovdesi({ sayfa: "baska" })],
    ["tür yok", hataGovdesi({ tur: "garip" })],
    ["mesaj boş", hataGovdesi({ mesaj: "   " })],
  ]) {
    const once = (await tek("SELECT COUNT(*) AS n FROM hata_kaydi")).n;
    esit((await istek("POST", "/api/yaghane/hata", govde, O)).status, 204, ad + ": sessizce 204");
    esit((await tek("SELECT COUNT(*) AS n FROM hata_kaydi")).n, once, ad + ": satır yazılmadı");
  }
  await istek("POST", "/api/yaghane/hata", hataGovdesi({ mesaj: "uzun ".repeat(100), gorunum: "kotu", surum: "v1; DROP", tarayici: "<script>", http: 9999 }), O);
  const uzun = await tek("SELECT mesaj, gorunum, surum, tarayici, http FROM hata_kaydi ORDER BY id DESC LIMIT 1");
  check(uzun.mesaj.length <= 200, "mesaj en çok 200 karakter");
  esit([uzun.gorunum, uzun.surum, uzun.tarayici, uzun.http], [null, null, null, null], "geçersiz görünüm/sürüm/tarayıcı/http yazılmaz");
  const buyuk = await istek("POST", "/api/yaghane/hata", hataGovdesi({ mesaj: "y".repeat(3000) }), O);
  esit(buyuk.status, 413, "2 KB'tan büyük gövde 413");

  // Fabrika başına günde 200 satır.
  const mevcut = (await tek("SELECT COUNT(*) AS n FROM hata_kaydi WHERE yaghane_id = ? AND gun = '2026-12-13'", Y1)).n;
  for (let i = mevcut; i < 200; i++) {
    await istek("POST", "/api/yaghane/hata", hataGovdesi({ mesaj: "doldurma hatası " + String.fromCharCode(97 + (i % 26)) + String.fromCharCode(97 + Math.floor(i / 26)) }), O);
  }
  esit((await tek("SELECT COUNT(*) AS n FROM hata_kaydi WHERE gun = '2026-12-13'")).n, 200, "günlük satır 200'e ulaştı");
  esit((await istek("POST", "/api/yaghane/hata", hataGovdesi({ mesaj: "201. yeni imza" }), O)).status, 204, "201. yeni imza: sessizce 204");
  esit((await tek("SELECT COUNT(*) AS n FROM hata_kaydi WHERE gun = '2026-12-13'")).n, 200, "201. yeni imza düştü");
  await istek("POST", "/api/yaghane/hata", kirli, O);
  esit((await tek("SELECT sayi FROM hata_kaydi WHERE mesaj LIKE 'Ad …%'")).sayi, 3, "sınırda var olan imzanın sayısı artmaya devam eder");
  simdi = T + GUN;
  await istek("POST", "/api/yaghane/hata", hataGovdesi({ mesaj: "ertesi gün hatası" }), O);
  esit((await tek("SELECT COUNT(*) AS n FROM hata_kaydi WHERE gun = '2026-12-14'")).n, 1, "ertesi gün yeniden yazılır");
  simdi = T;

  // 14 gün silme (saatlik temizlik).
  await temizle(env.DB, T + 14 * GUN + 2 * DAKIKA);
  esit((await tek("SELECT COUNT(*) AS n FROM hata_kaydi WHERE gun = '2026-12-13'")).n, 0, "14 günü dolan hata satırları silindi");
  esit((await tek("SELECT COUNT(*) AS n FROM hata_kaydi WHERE gun = '2026-12-14'")).n, 1, "14 günü dolmayan kaldı");
}

// ================================================================ 5) /gun: web_surum, yenile_zaman, ekran sürümü
{
  DS.webSurumOnbellegiSifirla();
  const yok = await istek("GET", "/api/yaghane/gun", undefined, O);
  check(!("web_surum" in yok.body), "ASSETS yokken web_surum yok");
  esit([yok.body.yenile_zaman, yok.body.destek_izni, "destek" in yok.body], [null, 0, false], "göçlü /gun: yenile_zaman null, destek_izni 0, destek alanı yok");
  DS.webSurumOnbellegiSifirla();
  env.ASSETS = sahteAssets(SW_METNI);
  const g = await istek("GET", "/api/yaghane/gun", undefined, O);
  esit([g.body.web_surum, env.ASSETS.son], [SW_SURUM, "/yaghane/sw.js"], "web_surum: ASSETS'teki sw.js SURUM");
  env.ASSETS.metin = SW_METNI.replace(SW_SURUM, SONRAKI_SURUM);
  simdi = T + 4 * DAKIKA;
  esit((await istek("GET", "/api/yaghane/gun", undefined, O)).body.web_surum, SW_SURUM, "web_surum 5 dk önbellekli");
  esit(env.ASSETS.cagri, 1, "önbellek süresinde ASSETS'e tekrar gidilmez");
  simdi = T + 6 * DAKIKA;
  esit((await istek("GET", "/api/yaghane/gun", undefined, O)).body.web_surum, SONRAKI_SURUM, "5 dk sonra yeni sürüm görülür");
  esit(DS.surumOku("const SURUM = \"bozuk\";"), null, "geçersiz SURUM okunmaz");
  env.ASSETS.metin = SW_METNI;
  DS.webSurumOnbellegiSifirla();

  simdi = T;
  await istek("GET", "/api/yaghane/gun", undefined, { ...O, "X-ZS-Surum": "zs-38", "X-ZS-Sayfa": "havuzcu" });
  esit(await hepsi("SELECT sayfa, surum, son_zaman FROM ekran_surum"), [{ sayfa: "havuzcu", surum: "zs-38", son_zaman: T }], "ekran sürümü yazıldı");
  simdi = T + 10 * DAKIKA;
  await istek("GET", "/api/yaghane/gun", undefined, { ...O, "X-ZS-Surum": "zs-38", "X-ZS-Sayfa": "havuzcu" });
  esit((await tek("SELECT son_zaman FROM ekran_surum")).son_zaman, T, "15 dk dolmadan yeniden yazılmaz");
  simdi = T + 16 * DAKIKA;
  await istek("GET", "/api/yaghane/gun", undefined, { ...O, "X-ZS-Surum": "zs-38", "X-ZS-Sayfa": "havuzcu" });
  esit((await tek("SELECT son_zaman FROM ekran_surum")).son_zaman, T + 16 * DAKIKA, "15 dk sonra güncellenir");
  await istek("GET", "/api/yaghane/gun", undefined, { ...O, "X-ZS-Surum": "1; DROP", "X-ZS-Sayfa": "ofis" });
  await istek("GET", "/api/yaghane/gun", undefined, { ...O, "X-ZS-Surum": "zs-38", "X-ZS-Sayfa": "baska" });
  esit((await tek("SELECT COUNT(*) AS n FROM ekran_surum")).n, 1, "geçersiz sürüm/sayfa başlığı yazılmaz");
  simdi = T;
}

// ================================================================ 6) konsol girişi
let K = null;
{
  esit((await istek("GET", "/api/destek/yaghaneler")).status, 401, "konsol çerezi yokken 401");
  esit((await istek("GET", "/api/destek/yaghaneler", undefined, O)).status, 401, "fabrika oturumu konsola giremez");
  for (let i = 0; i < 5; i++) {
    const r = await istek("POST", "/api/destek/giris", { anahtar: "yanlis-anahtar-" + i }, {}, "198.51.100.1");
    esit(r.status, 401, "yanlış anahtar " + (i + 1) + ": 401");
  }
  const r6 = await istek("POST", "/api/destek/giris", { anahtar: SAHTE_ANAHTAR }, {}, "198.51.100.1");
  esit([r6.status, r6.body.hata], [429, "COK_DENEME"], "5 yanlıştan sonra doğru anahtar da 429 (aynı IP)");
  esit((await istek("POST", "/api/destek/giris", { anahtar: 12345 }, {}, "198.51.100.2")).status, 401, "anahtar metin değil: 401");
  const ok = await istek("POST", "/api/destek/giris", { anahtar: SAHTE_ANAHTAR }, {}, "198.51.100.3");
  esit(ok.status, 200, "doğru anahtar (başka IP): 200");
  check(/^zs_destek=[A-Za-z0-9_-]{43}; Path=\/api\/destek; Max-Age=28800; HttpOnly; Secure; SameSite=Strict$/.test(ok.cerez), "konsol çerezi ayrı ad, /api/destek yolu, 8 saat: " + ok.cerez);
  K = { Cookie: ok.cerez.split(";")[0] };
  const deger = K.Cookie.split("=")[1];
  const satir = await tek("SELECT ozet, bitis FROM destek_konsol");
  check(satir.ozet !== deger && satir.bitis === T + 8 * SAAT, "destek_konsol: yalnız özet, 8 saat");
  esit((await istek("GET", "/api/destek/durum", undefined, K)).status, 200, "konsol oturumu geçerli");
  esit((await istek("GET", "/api/yaghane/gun", undefined, K)).status, 401, "konsol çerezi fabrika uçlarına girmez");
  // Genel sınır: farklı IP'lerden toplam 20 yanlış denemede herkes 429.
  for (let i = 0; i < 15; i++) {
    await istek("POST", "/api/destek/giris", { anahtar: "yanlis" }, {}, "198.51.101." + i);
  }
  esit((await istek("POST", "/api/destek/giris", { anahtar: SAHTE_ANAHTAR }, {}, "198.51.102.1")).status, 429, "genel sınır (20 / 10 dk) aşılınca 429");
  simdi = T + 11 * DAKIKA;
  esit((await istek("POST", "/api/destek/giris", { anahtar: SAHTE_ANAHTAR }, {}, "198.51.102.1")).status, 200, "10 dk sonra yeniden girilir");
  simdi = T;
  check(await DS.anahtarDogru(SAHTE_ANAHTAR, SAHTE_ANAHTAR), "anahtarDogru: eşit");
  check(!(await DS.anahtarDogru(SAHTE_ANAHTAR + "x", SAHTE_ANAHTAR)), "anahtarDogru: farklı");
  check(!(await DS.anahtarDogru(undefined, SAHTE_ANAHTAR)), "anahtarDogru: tanımsız");
}

// ================================================================ 7) fabrika listesi ve ayrıntı (kişisel veri yok)
{
  await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 4, kg: 400, ad_sifreli: "1." + "Q".repeat(40) }, O);
  await istek("POST", "/api/yaghane/hata", hataGovdesi({ mesaj: "liste hatası" }), O);
  const l = await istek("GET", "/api/destek/yaghaneler", undefined, K);
  esit(l.status, 200, "fabrika listesi 200");
  const y = l.body.yaghaneler[0];
  esit(Object.keys(y).sort(), ["acik_talep", "bugun_sira", "destek_izni", "destek_oturum_bitis", "en_kotu_durum", "hata_24s", "id", "kisa_ad", "moduller", "sms", "son_etkinlik", "son_talep_ariza", "son_talep_kod", "surumler", "yenile_zaman"], "liste alanları (beyaz liste)");
  esit([y.kisa_ad, y.bugun_sira, y.destek_izni, y.destek_oturum_bitis], ["ortahan", 1, 0, null], "kısa ad, bugünkü sıra, izin kapalı");
  esit(Object.keys(y.moduller).sort(), ["bakim", "istasyon", "kantar", "kasa", "sms"], "açık modüller");
  esit(Object.keys(y.sms).sort(), ["acik", "durdu", "saglayici_hazir"], "SMS durumu");
  esit(y.surumler.map((s) => s.sayfa + " " + s.surum), ["havuzcu zs-38"], "ekran sürümleri");
  check(y.hata_24s >= 1, "son 24 saat hata sayısı");
  const metin = JSON.stringify(l.body);
  for (const yasak of ["Örnek Yağhane", "ofis1", "havuz1", "patron1", "QQQQ", "token"]) {
    check(!metin.includes(yasak), "konsol listesinde yok: " + yasak);
  }
  const a = await istek("GET", "/api/destek/yaghane/" + Y1, undefined, K);
  esit(a.status, 200, "ayrıntı 200");
  check(a.body.hatalar.length >= 1 && a.body.hatalar.every((h) => !("imza" in h) && !("yaghane_id" in h)), "ayrıntı: hata kayıtları (imza yok)");
  esit((await istek("GET", "/api/destek/yaghane/999", undefined, K)).status, 404, "olmayan fabrika 404");
  const yen = await istek("POST", "/api/destek/yaghane/" + Y1 + "/yenile", {}, K);
  esit([yen.status, yen.body.yenile_zaman], [200, T], "Ekranları yenile: yenile_zaman = şimdi");
  esit((await istek("GET", "/api/yaghane/gun", undefined, O)).body.yenile_zaman, T, "/gun yenile_zaman gelir (B4)");
  esit((await istek("POST", "/api/yaghane/ayar", { yenile_zaman: 1 }, O)).status, 404, "fabrika yenile_zaman'ı ayar ucundan yazamaz");
}

// ================================================================ 8) patron izni ve gizli destek kullanıcısı
{
  const kapali = await istek("POST", "/api/destek/yaghane/" + Y1 + "/oturum", {}, K);
  esit([kapali.status, kapali.body.hata], [403, "DESTEK_IZNI_YOK"], "izin kapalıyken destek oturumu açılamaz");
  esit((await tek("SELECT COUNT(*) AS n FROM oturum WHERE destek = 1")).n, 0, "izin kapalı: oturum yazılmadı");
  const ofisIzin = await istek("PUT", "/api/yaghane/ayar", { destek_izni: 1 }, O);
  esit([ofisIzin.status, ofisIzin.body.hata], [403, "PATRON_GEREKLI"], "ofis destek iznini açamaz");
  esit((await istek("PUT", "/api/yaghane/ayar", { destek_izni: 1 }, H)).status, 403, "havuzcu destek iznini açamaz");
  esit((await istek("PUT", "/api/yaghane/ayar", { destek_izni: 2 }, P)).status, 400, "destek_izni yalnız 0/1");
  const ac = await istek("PUT", "/api/yaghane/ayar", { destek_izni: 1 }, P);
  esit([ac.status, ac.body.destek_izni], [200, 1], "patron izni açtı");
  const gizli = await tek("SELECT id, kullanici_adi, rol, patron, sifre_ozeti FROM kullanici WHERE kullanici_adi LIKE '~destek-%'");
  esit([gizli.kullanici_adi, gizli.rol, gizli.patron], ["~destek-" + Y1, "ofis", 0], "gizli destek kullanıcısı: rol ofis, patron 0");
  check(gizli.sifre_ozeti.startsWith("kullanilamaz$"), "şifre özeti kullanılamaz biçimde");
  await istek("PUT", "/api/yaghane/ayar", { destek_izni: 1 }, P);
  esit((await tek("SELECT COUNT(*) AS n FROM kullanici WHERE kullanici_adi LIKE '~destek-%'")).n, 1, "izin yeniden açılınca ikinci kullanıcı açılmaz");
  const liste = await istek("GET", "/api/yaghane/kullanicilar", undefined, P);
  check(!JSON.stringify(liste.body).includes("destek"), "Kullanıcılar listesinde görünmez");
  for (const sifre of ["kullanilamaz", "", gizli.sifre_ozeti, "12345678"]) {
    const g = await istek("POST", "/api/yaghane/giris", { kullanici_adi: gizli.kullanici_adi, sifre }, {}, "192.0.2.50");
    esit(g.status, 401, "gizli kullanıcıyla normal giriş olmaz (" + (sifre.slice(0, 12) || "boş") + ")");
  }
  esit((await istek("PUT", "/api/yaghane/kullanicilar/" + gizli.id + "/sifre", { sifre: "yeni-sifre-12345" }, P)).status, 404, "gizli kullanıcının şifresi değiştirilemez (404)");
  esit((await istek("DELETE", "/api/yaghane/kullanicilar/" + gizli.id, undefined, P)).status, 404, "gizli kullanıcı silinemez (404)");
  const g = await istek("GET", "/api/yaghane/gun", undefined, P);
  esit(g.body.destek_izni, 1, "/gun destek_izni 1");
}

// ================================================================ 9) destek oturumu: açılış, C7 izinli uçlar, C8 her uç 403
let DK = null;
const siralar = {};
{
  for (const ad of ["a", "b", "c", "d"]) {
    const r = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 3, kg: 300 }, O);
    siralar[ad] = r.body.id;
  }
  await istek("POST", "/api/yaghane/sira/" + siralar.d + "/baslat", { op_id: op() }, O);
  await istek("POST", "/api/yaghane/sira/" + siralar.d + "/bitti", { op_id: op(), yag_kg: 50 }, O);
  await istek("POST", "/api/yaghane/sira/" + siralar.d + "/teslim", { op_id: op() }, O);
  // Kısıtlı alanların destek için de açık olduğunu görmek için yönetim yalnız patronda.
  esit((await istek("PUT", "/api/yaghane/ayar", { yonetim_patron: 1 }, P)).status, 200, "kurulum: yonetim_patron = 1");

  const ac = await istek("POST", "/api/destek/yaghane/" + Y1 + "/oturum", {}, K);
  esit(ac.status, 201, "izin açıkken destek oturumu açılır");
  check(/^zs_oturum=[A-Za-z0-9_-]{43}; Path=\/; Max-Age=7200; HttpOnly; Secure; SameSite=Strict$/.test(ac.cerez), "destek oturumu çerezi 2 saat: " + ac.cerez);
  esit([ac.body.panel, ac.body.bitis, ac.body.yaghane.kisa_ad], ["/yaghane/ofis.html", T + 2 * SAAT, "ortahan"], "cevap: panel adresi, bitiş");
  DK = { Cookie: ac.cerez.split(";")[0] };
  const ot = await tek("SELECT o.destek, o.bitis, k.kullanici_adi FROM oturum o JOIN kullanici k ON k.id = o.kullanici_id WHERE o.destek = 1");
  esit([ot.destek, ot.bitis, ot.kullanici_adi], [1, T + 2 * SAAT, "~destek-" + Y1], "oturum destek = 1, gizli kullanıcıya bağlı");
  esit(await hepsi("SELECT kod, destek FROM olay WHERE kod LIKE 'DESTEK_%' ORDER BY id"), [{ kod: "DESTEK_ACILDI", destek: 1 }], "DESTEK_ACILDI yazıldı");

  const gun = await istek("GET", "/api/yaghane/gun", undefined, DK);
  esit([gun.status, gun.body.destek, gun.body.destek_bitis, gun.body.ben, gun.body.yetki.ben_patron], [200, true, T + 2 * SAAT, { kullanici_adi: "destek", rol: "ofis" }, false], "destek /gun: destek true, kullanıcı adı 'destek', patron değil");
  check(!JSON.stringify(gun.body).includes("~destek"), "/gun'da gizli kullanıcı adı yok");

  // C7 — izinli işler (her biri DESTEK_ISLEM olarak kaydedilir).
  const izinli = [
    ["ayar (kısıtlı alan dahil)", "PUT", "/api/yaghane/ayar", { kapasite_kg_saat: 1500, ucret_kg: 4 }, 200, "ayar", null],
    ["başlat", "POST", "/api/yaghane/sira/" + siralar.a + "/baslat", { op_id: op() }, 200, "baslat", siralar.a],
    ["bitti (yağsız)", "POST", "/api/yaghane/sira/" + siralar.a + "/bitti", { op_id: op() }, 200, "bitti", siralar.a],
    ["geri al", "POST", "/api/yaghane/sira/" + siralar.a + "/geri", { op_id: op(), beklenen: "bitti" }, 200, "geri", siralar.a],
    ["taşı", "POST", "/api/yaghane/sira/" + siralar.c + "/tasi", { op_id: op(), yon: "yukari" }, 200, "tasi", siralar.c],
    ["duraklat", "POST", "/api/yaghane/durakla", { durakla: true }, 200, "durakla", null],
    ["duraklatmayı kaldır", "POST", "/api/yaghane/durakla", { durakla: false }, 200, "durakla", null],
    ["SMS durdur", "PUT", "/api/yaghane/sms/ayar", { sms_acik: 0 }, 200, "sms_ayar", null],
  ];
  for (const [ad, yontem, yol, govde, beklenen, islem, siraId] of izinli) {
    const once = (await tek("SELECT COALESCE(MAX(id), 0) AS m FROM olay")).m;
    const r = await istek(yontem, yol, govde, DK);
    esit(r.status, beklenen, "C7 izinli: " + ad + " → " + beklenen + " " + JSON.stringify(r.body && r.body.hata));
    esit(await hepsi("SELECT kod, destek, islem, sira_id FROM olay WHERE id > ? AND kod = 'DESTEK_ISLEM'", once), [{ kod: "DESTEK_ISLEM", destek: 1, islem, sira_id: siraId }], "C9 olay: " + ad);
  }
  esit((await tek("SELECT kapasite_kg_saat, ucret_kg FROM yaghane")), { kapasite_kg_saat: 1500, ucret_kg: 4 }, "destek kısıtlı ayarı değiştirdi (yonetim_patron = 1 iken)");
  for (const [ad, yol] of [["rapor", "/api/yaghane/rapor"], ["sms", "/api/yaghane/sms"], ["bakım", "/api/yaghane/bakim"], ["depo", "/api/yaghane/depo"]]) {
    const once = (await tek("SELECT COUNT(*) AS n FROM olay")).n;
    const r = await istek("GET", yol, undefined, DK);
    check(r.status !== 403, "okuma açık: " + ad + " (" + r.status + ")");
    esit((await tek("SELECT COUNT(*) AS n FROM olay")).n, once, "okuma olay yazmaz: " + ad);
  }
  const hata = await istek("POST", "/api/yaghane/hata", hataGovdesi({ mesaj: "destek ekranı hatası" }), DK);
  esit(hata.status, 204, "destek oturumu hata bildirebilir");
  esit((await tek("SELECT rol FROM hata_kaydi WHERE mesaj = 'destek ekranı hatası'")).rol, "destek", "hata kaydında rol 'destek'");

  // C8 — yapamaz: her uç ayrı ayrı 403 DESTEK_YASAK ve hiçbir şey yazılmaz.
  const gizliId = (await tek("SELECT id FROM kullanici WHERE kullanici_adi LIKE '~destek-%'")).id;
  const havuzId = (await tek("SELECT id FROM kullanici WHERE kullanici_adi = 'havuz1'")).id;
  const yasak = [
    ["yeni müşteri kaydı", "POST", "/api/yaghane/sira", { op_id: op(), kasa: 2, kg: 200 }],
    ["yedek kod", "POST", "/api/yaghane/yedek", { adet: 2 }],
    ["iptal", "POST", "/api/yaghane/sira/" + siralar.b + "/iptal", { op_id: op(), beklenen: "sirada" }],
    ["teslim", "POST", "/api/yaghane/sira/" + siralar.a + "/teslim", { op_id: op() }],
    ["teslimi geri al", "POST", "/api/yaghane/sira/" + siralar.d + "/geri", { op_id: op(), beklenen: "teslim" }],
    ["bitti + yağ", "POST", "/api/yaghane/sira/" + siralar.b + "/bitti", { op_id: op(), yag_kg: 40 }],
    ["bitti + asit", "POST", "/api/yaghane/sira/" + siralar.b + "/bitti", { op_id: op(), asit: 0.5 }],
    ["yağ yaz", "POST", "/api/yaghane/sira/" + siralar.d + "/yag", { op_id: op(), yag_kg: 55 }],
    ["kilo düzelt", "POST", "/api/yaghane/sira/" + siralar.b + "/duzelt", { op_id: op(), kg: 999 }],
    ["maske yaz", "PUT", "/api/yaghane/sira/" + siralar.b + "/maske", { ad_maske: "1." + "A".repeat(40) }],
    ["tartım", "POST", "/api/yaghane/sira/" + siralar.b + "/tartim", { op_id: op(), brut_kg: 1000 }],
    ["parça tartım", "POST", "/api/yaghane/sira/" + siralar.b + "/parca", { op_id: op() }],
    ["üretici listesi", "GET", "/api/yaghane/uretici", undefined],
    ["üretici ekle", "POST", "/api/yaghane/uretici", { op_id: op(), veri_sifreli: "1." + "A".repeat(40) }],
    ["üretici değiştir", "PUT", "/api/yaghane/uretici/1", { veri_sifreli: "1." + "A".repeat(40) }],
    ["cari listesi", "GET", "/api/yaghane/cari", undefined],
    ["cari/tahsilat yaz", "POST", "/api/yaghane/cari", { op_id: op() }],
    ["kasa listesi", "GET", "/api/yaghane/kasa", undefined],
    ["kasa yaz", "POST", "/api/yaghane/kasa", { op_id: op() }],
    ["kasa düzelt", "POST", "/api/yaghane/kasa/1/duzelt", { op_id: op() }],
    ["kasa iptal", "POST", "/api/yaghane/kasa/1/iptal", { op_id: op() }],
    ["gün sonu listesi", "GET", "/api/yaghane/gun-kapanis", undefined],
    ["gün sonu yaz", "POST", "/api/yaghane/gun-kapanis", { op_id: op() }],
    ["kullanıcı listesi", "GET", "/api/yaghane/kullanicilar", undefined],
    ["kullanıcı ekle", "POST", "/api/yaghane/kullanicilar", { kullanici_adi: "sizma1", sifre: "sizma-sifresi-1", rol: "ofis" }],
    ["kullanıcı sil", "DELETE", "/api/yaghane/kullanicilar/" + havuzId, undefined],
    ["başkasının şifresi", "PUT", "/api/yaghane/kullanicilar/" + havuzId + "/sifre", { sifre: "yeni-sifre-12345" }],
    ["kendi (gizli) şifresi", "PUT", "/api/yaghane/kullanicilar/" + gizliId + "/sifre", { sifre: "yeni-sifre-12345" }],
    ["fabrika anahtarı yenile", "PUT", "/api/yaghane/anahtar", { iz: "zzcdefghijk", yenile: true }],
    ["SMS numarası kaydı", "POST", "/api/yaghane/sms/kayit", { sira_id: siralar.b, paketler: [] }],
    ["SMS gönder", "POST", "/api/yaghane/sms/gonder", { id: 1, tel: "905321234567" }],
    ["SMS kuyruğu temizle", "POST", "/api/yaghane/sms/temizle", {}],
    ["SMS bekleyen (şifreli numaralar)", "GET", "/api/yaghane/sms/bekleyen", undefined],
    ["destek izni değiştir", "PUT", "/api/yaghane/ayar", { destek_izni: 0 }],
    ["yönetim yetkisi değiştir", "PUT", "/api/yaghane/ayar", { yonetim_patron: 0 }],
    ["yeşil bidon hacmi (YD16)", "PUT", "/api/yaghane/ayar", { yesil_bidon_lt: 60 }],
    ["yağ etiketi SKT (YD16)", "PUT", "/api/yaghane/ayar", { skt_ay: 18 }],
    ["yeşil bidon fiyatı (YD16.1)", "PUT", "/api/yaghane/ayar", { bidon_yesil_kurus: 25000 }],
    ["bitti dolum kırılımı (YD16)", "POST", "/api/yaghane/sira/" + siralar.b + "/bitti", { op_id: op(), dolum: { tank_lt: 100, dolu_adet: 1 } }],
    ["yağ + dolum kırılımı (YD16)", "POST", "/api/yaghane/sira/" + siralar.b + "/yag", { op_id: op(), yag_kg: 100, dolum: { tank_lt: 100, dolu_adet: 1 } }],
    ["destek işlemleri listesi", "GET", "/api/yaghane/destek-islemleri", undefined],
    ["kokpit", "GET", "/api/yaghane/kokpit", undefined],
    ["olaylar", "GET", "/api/yaghane/olaylar", undefined],
    ["olaylar okundu", "POST", "/api/yaghane/olaylar/okundu", { son_id: 1 }],
    ["patron cihaz", "POST", "/api/yaghane/patron/cihaz", { fcm: "x".repeat(40) }],
    ["patron ayar", "POST", "/api/yaghane/patron/ayar", { hat_esik_dk: 30 }],
    ["depo yaz", "POST", "/api/yaghane/depo", { op_id: op() }],
    ["ambalaj yaz", "POST", "/api/yaghane/ambalaj", { op_id: op() }],
    ["kayıtlı araç listesi", "GET", "/api/yaghane/arac", undefined],
    ["kayıtlı araç ekle", "POST", "/api/yaghane/arac", { op_id: op(), veri_sifreli: "1." + "A".repeat(48) }],
    ["kayıtlı araç düzenle", "PUT", "/api/yaghane/arac/1", { veri_sifreli: "1." + "A".repeat(48) }],
    ["kayıtlı araç boş ağırlık", "POST", "/api/yaghane/arac/1/bos-agirlik", { op_id: op(), veri_sifreli: "1." + "A".repeat(48) }],
    ["kayıtlı araç sil", "DELETE", "/api/yaghane/arac/1", undefined],
    ["personel listesi", "GET", "/api/yaghane/personel", undefined],
    ["personel ekle", "POST", "/api/yaghane/personel", { ad_sifreli: "1." + "A".repeat(48) }],
    ["personel düzenle", "PUT", "/api/yaghane/personel/1", { aktif: 0 }],
    ["personel sil", "DELETE", "/api/yaghane/personel/1", undefined],
    ["personel kart yenile", "POST", "/api/yaghane/personel/1/kart-yenile", {}],
    ["ortak cihaz ayarı", "PUT", "/api/yaghane/cihazlar/1/ortak", { ortak: 1 }],
    ["nöbet durumu", "GET", "/api/yaghane/nobet", undefined],
    ["nöbet başlat", "POST", "/api/yaghane/nobet/baslat", { kisa_kod: "1234" }],
    ["nöbet bitir", "POST", "/api/yaghane/nobet/bitir", {}],
    ["iz kaydı listesi", "GET", "/api/yaghane/iz", undefined],
    ["pirina yaz", "POST", "/api/yaghane/pirina", { op_id: op() }],
    ["makine ekle", "POST", "/api/yaghane/bakim/makine", { ad: "Sızma", tur: "DIGER" }],
    ["bakım kaydı", "POST", "/api/yaghane/bakim/kayit", { op_id: op() }],
  ];
  const dokum = async () => JSON.stringify(await Promise.all(["sira", "kullanici", "yaghane", "kod_yedegi", "uretici", "cari_hareket", "kasa_hareket", "gun_kapanis", "makine", "bakim_kayit", "tank", "stok_hareket", "ambalaj_hareket", "pirina"].map((t) => hepsi("SELECT * FROM " + t))));
  const once = await dokum();
  const olayOnce = (await tek("SELECT COUNT(*) AS n FROM olay")).n;
  for (const [ad, yontem, yol, govde] of yasak) {
    const r = await istek(yontem, yol, govde, DK);
    esit([r.status, r.body && r.body.hata], [403, "DESTEK_YASAK"], "C8 yasak: " + ad + " (" + yontem + " " + yol.replace(/[0-9]+/g, ":id") + ")");
  }
  esit(await dokum(), once, "C8: hiçbir tablo değişmedi");
  esit((await tek("SELECT COUNT(*) AS n FROM olay")).n, olayOnce, "C8: reddedilen istekler olay yazmaz");
  esit((await tek("SELECT destek_izni FROM yaghane")).destek_izni, 1, "destek izni değişmedi");
  check(yasak.length >= 40, "C8 listesi en az 40 uç/durum (" + yasak.length + ")");
  esit((await istek("GET", "/api/destek/yaghaneler", undefined, DK)).status, 401, "destek oturumu (zs_oturum) konsola giremez");

  // Patron tarafı: Destek işlemleri ve olay listesi.
  const di = await istek("GET", "/api/yaghane/destek-islemleri", undefined, P);
  esit(di.status, 200, "patron destek işlemlerini görür");
  esit(di.body.islemler.slice(0, 3).map((x) => x.kod + ":" + x.islem), ["DESTEK_ISLEM:sms_ayar", "DESTEK_ISLEM:durakla", "DESTEK_ISLEM:durakla"], "destek işlemleri yeniden eskiye");
  esit(di.body.acik_bitis, T + 2 * SAAT, "açık destek oturumunun bitişi");
  esit((await istek("GET", "/api/yaghane/destek-islemleri", undefined, O)).status, 403, "ofis destek işlemlerini göremez");
  const ol = await istek("GET", "/api/yaghane/olaylar?limit=200", undefined, P);
  const destekOlay = ol.body.olaylar.filter((x) => x.kod.startsWith("DESTEK_"));
  check(destekOlay.length >= 9 && destekOlay.every((x) => x.kullanici_adi === "Destek"), "patron olaylarında işlemi yapan 'Destek' görünür");
}

// ================================================================ 10) izin kapanınca oturum düşer; süre dolumu; çıkış
{
  const kapat = await istek("PUT", "/api/yaghane/ayar", { destek_izni: 0 }, P);
  esit([kapat.status, kapat.body.destek_izni], [200, 0], "patron izni kapattı");
  esit((await tek("SELECT COUNT(*) AS n FROM oturum WHERE destek = 1")).n, 0, "destek oturumları hemen silindi");
  const sonra = await istek("GET", "/api/yaghane/gun", undefined, DK);
  esit([sonra.status, sonra.body.hata], [401, "OTURUM_YOK"], "açık destek oturumu bir sonraki istekte 401");
  esit((await tek("SELECT kod FROM olay WHERE destek = 1 ORDER BY id DESC LIMIT 1")).kod, "DESTEK_KAPANDI", "izin kapanınca DESTEK_KAPANDI");
  esit((await istek("POST", "/api/destek/yaghane/" + Y1 + "/oturum", {}, K)).status, 403, "izin kapalı: yeni oturum açılamaz");
  esit((await istek("GET", "/api/yaghane/gun", undefined, P)).status, 200, "patron oturumu etkilenmedi");
  // İzin veritabanında kapalıysa (oturum satırı silinmemiş olsa bile) destek oturumu geçmez.
  await istek("PUT", "/api/yaghane/ayar", { destek_izni: 1 }, P);
  const yeni = await istek("POST", "/api/destek/yaghane/" + Y1 + "/oturum", {}, K);
  const DK2 = { Cookie: yeni.cerez.split(";")[0] };
  esit((await istek("GET", "/api/yaghane/gun", undefined, DK2)).status, 200, "yeni destek oturumu");
  env.DB.exec("UPDATE yaghane SET destek_izni = 0");
  esit((await istek("GET", "/api/yaghane/gun", undefined, DK2)).status, 401, "izin sütunu 0 iken satır dursa da 401");
  env.DB.exec("UPDATE yaghane SET destek_izni = 1");
  esit((await istek("GET", "/api/yaghane/gun", undefined, DK)).status, 401, "eski (silinmiş) oturum izin yeniden açılınca da 401");
  // Süre dolumu: 2 saat sonra 401; saatlik temizlik DESTEK_KAPANDI yazar ve satırı siler.
  simdi = T + 2 * SAAT + 1;
  esit((await istek("GET", "/api/yaghane/gun", undefined, DK2)).status, 401, "2 saat sonra destek oturumu 401");
  const kapanmaOnce = (await tek("SELECT COUNT(*) AS n FROM olay WHERE kod = 'DESTEK_KAPANDI'")).n;
  await temizle(env.DB, simdi);
  esit((await tek("SELECT COUNT(*) AS n FROM olay WHERE kod = 'DESTEK_KAPANDI'")).n, kapanmaOnce + 1, "süresi dolan oturum için DESTEK_KAPANDI");
  esit((await tek("SELECT COUNT(*) AS n FROM oturum WHERE destek = 1")).n, 0, "süresi dolan destek oturumu silindi");
  await temizle(env.DB, simdi + 1);
  esit((await tek("SELECT COUNT(*) AS n FROM olay WHERE kod = 'DESTEK_KAPANDI'")).n, kapanmaOnce + 1, "ikinci temizlik tekrar yazmaz");
  // Konsol oturumu 8 saatte düşer (önce yeniden gir: çerez T'de açıldı).
  simdi = T + 8 * SAAT + 1;
  esit((await istek("GET", "/api/destek/durum", undefined, K)).status, 401, "konsol oturumu 8 saatte düşer");
  const kg = await istek("POST", "/api/destek/giris", { anahtar: SAHTE_ANAHTAR }, {}, "198.51.100.9");
  K = { Cookie: kg.cerez.split(";")[0] };
  // Panelden çıkış: DESTEK_KAPANDI.
  const u = await istek("POST", "/api/destek/yaghane/" + Y1 + "/oturum", {}, K);
  const DK3 = { Cookie: u.cerez.split(";")[0] };
  const cik = await istek("POST", "/api/yaghane/cikis", undefined, DK3);
  esit(cik.status, 204, "destek panelinden çıkış 204");
  esit((await tek("SELECT kod FROM olay WHERE destek = 1 ORDER BY id DESC LIMIT 1")).kod, "DESTEK_KAPANDI", "çıkışta DESTEK_KAPANDI");
  esit((await istek("GET", "/api/yaghane/gun", undefined, DK3)).status, 401, "çıkıştan sonra 401");
  // Konsoldan kapatma.
  const v = await istek("POST", "/api/destek/yaghane/" + Y1 + "/oturum", {}, K);
  const DK4 = { Cookie: v.cerez.split(";")[0] };
  const ko = await istek("DELETE", "/api/destek/yaghane/" + Y1 + "/oturum", undefined, K);
  esit([ko.status, ko.body.kapanan], [200, 1], "konsoldan destek oturumu kapatıldı");
  esit((await istek("GET", "/api/yaghane/gun", undefined, DK4)).status, 401, "konsoldan kapanan oturum 401");
  // Konsol çıkışı.
  const konsolOnce = (await tek("SELECT COUNT(*) AS n FROM destek_konsol")).n;
  const kc = await istek("POST", "/api/destek/cikis", {}, K);
  check(kc.status === 204 && kc.cerez.includes("Max-Age=0"), "konsol çıkışı çerezi siler");
  esit((await istek("GET", "/api/destek/durum", undefined, K)).status, 401, "konsol çıkışından sonra 401");
  esit((await tek("SELECT COUNT(*) AS n FROM destek_konsol")).n, konsolOnce - 1, "çıkan konsol oturumu silindi");
  simdi = T;
}

// ================================================================ 11) beyaz liste (saf) ve D1 dökümü
{
  esit(DS.destekIzinli("/api/yaghane/sira/12/baslat", "POST"), { islem: "baslat", sira_id: 12 }, "beyaz liste: başlat");
  esit(DS.destekIzinli("/api/yaghane/sira/12/teslim", "POST"), null, "beyaz liste: teslim yok");
  esit(DS.destekIzinli("/api/yaghane/ayar", "PUT"), { islem: "ayar", sira_id: null }, "beyaz liste: ayar");
  esit(DS.destekIzinli("/api/yaghane/gun", "GET"), { islem: null, sira_id: null }, "beyaz liste: /gun okuma");
  esit(DS.destekIzinli("/api/yaghane/gun", "POST"), null, "beyaz liste: yöntem de eşleşmeli");
  esit(DS.destekIzinli("/api/yaghane/bilinmeyen-yeni-uc", "POST"), null, "beyaz liste: yeni uç kendiliğinden kapalı");

  const tablolar = (await hepsi("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")).map((t) => t.name);
  const dokum = {};
  for (const t of tablolar) {
    dokum[t] = await hepsi("SELECT * FROM " + t);
  }
  const hepsiMetin = JSON.stringify(dokum);
  for (const yasak of ["Ayşe", "Yılmaz", "905321234567", "0532 123", "ayse@ornek.com", "GIZLI-PAROLA", SAHTE_ANAHTAR, "SAHTE-TEST"]) {
    check(!hepsiMetin.includes(yasak), "D1 dökümünde yok: " + yasak);
  }
  const yd9 = JSON.stringify([dokum.hata_kaydi, dokum.ekran_surum, dokum.destek_konsol, dokum.olay]);
  const tokenlar = dokum.sira.map((s) => s.token);
  check(tokenlar.length > 0 && tokenlar.every((t) => !yd9.includes(t)), "YD9 tablolarında çiftçi tokenı yok");
  check(!yd9.includes("Ab3dEf6hIj9kLm2nOp5qRs"), "YD9 tablolarında gönderilen token yok");
  for (const c of [K, DK].map((x) => x.Cookie.split("=")[1])) {
    check(!hepsiMetin.includes(c), "çerez değeri D1'de düz durmaz");
  }
  check(!/kullanici_adi|ip|tel/i.test(Object.keys(dokum.hata_kaydi[0] || {}).join(",")), "hata_kaydi'nda kullanıcı adı / IP / telefon sütunu yok");
  const kaynak = readFileSync(join(dir, "src/destek.mjs"), "utf8") + readFileSync(join(dir, "src/hata.mjs"), "utf8");
  check(!/console\./.test(kaynak), "destek.mjs ve hata.mjs log yazmaz");
  check(!/DESTEK_ANAHTARI\s*[=:]\s*["'`]/.test(kaynak), "kaynakta anahtar değeri yok");
}

console.log((bad === 0 ? "PASS " : "FAIL ") + (n - bad) + "/" + n + " YD9 uzaktan destek (sunucu)");
process.exit(bad === 0 ? 0 : 1);
