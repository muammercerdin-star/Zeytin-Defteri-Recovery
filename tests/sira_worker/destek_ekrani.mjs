// YD9.1 sunucu testleri: destek ekranı (/gun destek_ekrani), ayar önce → sonra, konsol "bu cihazı hatırla",
// anahtar parmak izi ve "bütün cihazlardan çık".
// 1) göçsüz şema: /gun'da destek_ekrani yok, konsol 404; 2) oturum yokken {acik:false}, havuzcuda alan yok;
// 3) destek oturumu: açılış satırı, tek sayısal alan önce/sonra, çok alan (N), para alanı değersiz, sıra satırları,
//    durakla yönü, satırlarda ad/kod/kg/tutar/telefon yok, destek sekmesinde alan yok; 4) kapanış → {acik:false};
// 5) hatırlanan konsol 30 gün, hatırlanmayan 8 saat; 6) anahtar değişince 401; 7) bütün cihazlardan çık;
// 8) saf ayarDegisimi.
// DESTEK_ANAHTARI burada yalnız SAHTE test değerleridir; gerçek anahtar hiçbir dosyada yoktur.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const { handle } = await import(join(dir, "worker.js"));
const S = await import(join(dir, "src/sema.mjs"));
const DS = await import(join(dir, "src/destek.mjs"));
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

const T = Date.parse("2026-12-13T09:00:00Z");
const DAKIKA = 60 * 1000;
const SAAT = 60 * DAKIKA;
const GUN = 24 * SAAT;
const SITE = "https://sira.zeytindefteri.tr";
const TUZ = "test-gizli-tuz-0123456789abcdef0123456789";
const SAHTE_ANAHTAR = "SAHTE-TEST-ANAHTARI-yalniz-test-0123456789";
const SAHTE_ANAHTAR_2 = "SAHTE-TEST-ANAHTARI-degisti-0123456789abcd";
const ONCEKI = ["goc-sms.sql", "goc-istasyon.sql", "goc-yetki.sql", "goc-stok.sql"];
let simdi = T;
let env = null;
let opSayaci = 0;
function op() {
  opSayaci++;
  return "op-ekran-" + String(opSayaci).padStart(5, "0");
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
async function istek(yontem, yol, govde, B, ip) {
  const headers = { "CF-Connecting-IP": ip || "203.0.113.7", Origin: SITE, ...(B || {}) };
  const init = { method: yontem, headers };
  if (govde !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(govde);
  }
  const res = await handle(new Request(SITE + yol, init), env, { waitUntil() {} }, simdi);
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, cerez: res.headers.get("set-cookie") || "" };
}
async function giris(ad, sifre) {
  const r = await istek("POST", "/api/yaghane/giris", { kullanici_adi: ad, sifre }, {}, "192.0.2.9");
  return { Cookie: r.cerez.split(";")[0] };
}
async function tek(sql, ...bag) {
  return env.DB.prepare(sql).bind(...bag).first();
}
async function konsolGir(hatirla, ip) {
  const govde = { anahtar: env.DESTEK_ANAHTARI };
  if (hatirla !== undefined) {
    govde.hatirla = hatirla;
  }
  const r = await istek("POST", "/api/destek/giris", govde, {}, ip || "198.51.100.20");
  return { r, K: { Cookie: r.cerez.split(";")[0] } };
}
async function ekran(B) {
  return (await istek("GET", "/api/yaghane/gun", undefined, B)).body.destek_ekrani;
}
const SATIR_ANAHTARLARI = ["eski", "id", "islem", "kod", "sira_no", "yeni", "zaman"];

// ================================================================ 1) göçsüz şema
{
  S.sutunOnbellegiSifirla();
  env = { DB: await yeniVeritabani(ONCEKI), GIZLI_TUZ: TUZ, SITE_ORIGIN: SITE, DESTEK_ANAHTARI: SAHTE_ANAHTAR };
  const O = await giris("ofis1", "ofis-sifresi-1");
  const g = await istek("GET", "/api/yaghane/gun", undefined, O);
  esit(g.status, 200, "göçsüz: /gun 200");
  check(!("destek_ekrani" in g.body), "göçsüz: /gun'da destek_ekrani yok");
  esit((await istek("POST", "/api/destek/giris", { anahtar: SAHTE_ANAHTAR, hatirla: true })).status, 404, "göçsüz: hatırlamalı giriş de 404");
  esit((await istek("POST", "/api/destek/cikis-hepsi", {})).status, 404, "göçsüz: cikis-hepsi 404");
}

// ================================================================ kurulum: göçlü şema
S.sutunOnbellegiSifirla();
env = { DB: await yeniVeritabani([...ONCEKI, "goc-destek.sql"]), GIZLI_TUZ: TUZ, SITE_ORIGIN: SITE, DESTEK_ANAHTARI: SAHTE_ANAHTAR };
const O = await giris("ofis1", "ofis-sifresi-1");
const H = await giris("havuz1", "havuz-sifresi-1");
esit((await istek("POST", "/api/yaghane/kullanicilar", { kullanici_adi: "patron1", sifre: "patron-sifresi-1", rol: "patron" }, O)).status, 201, "kurulum: patron hesabı");
const P = await giris("patron1", "patron-sifresi-1");
const Y1 = (await tek("SELECT id FROM yaghane WHERE kisa_ad = 'ortahan'")).id;

// ================================================================ 2) oturum yokken
{
  esit(await ekran(O), { acik: false }, "oturum yokken ofiste {acik:false}");
  esit(await ekran(P), { acik: false }, "oturum yokken patronda {acik:false}");
  const gh = await istek("GET", "/api/yaghane/gun", undefined, H);
  check(!("destek_ekrani" in gh.body), "havuzcuda destek_ekrani yok");
}

// ================================================================ 3) destek oturumu
let DK = null;
const siralar = {};
{
  const { K } = await konsolGir();
  esit((await istek("PUT", "/api/yaghane/ayar", { destek_izni: 1 }, P)).status, 200, "kurulum: patron izni");
  for (const ad of ["a", "b"]) {
    const r = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 3, kg: 347 }, O);
    siralar[ad] = { id: r.body.id, kod: r.body.kod, no: r.body.sira_no };
  }
  simdi = T + DAKIKA;
  const ac = await istek("POST", "/api/destek/yaghane/" + Y1 + "/oturum", {}, K);
  esit(ac.status, 201, "destek oturumu açıldı");
  DK = { Cookie: ac.cerez.split(";")[0] };
  const gd = await istek("GET", "/api/yaghane/gun", undefined, DK);
  check(!("destek_ekrani" in gd.body) && gd.body.destek === true, "destek sekmesinde destek_ekrani yok (destek: true bugünkü gibi)");

  let e = await ekran(O);
  esit([e.acik, e.bitis, e.hata_24s], [true, T + DAKIKA + 2 * SAAT, 0], "oturum varken acik, bitiş, hata sayısı");
  esit(e.satirlar.map((x) => x.kod), ["DESTEK_ACILDI"], "ilk satır: DESTEK_ACILDI");
  esit((await ekran(P)).acik, true, "patron ekranında da açık");

  // Tek sayısal alan: önce → sonra.
  simdi = T + 2 * DAKIKA;
  const kap = (await tek("SELECT kapasite_kg_saat AS k FROM yaghane")).k;
  esit((await istek("PUT", "/api/yaghane/ayar", { kapasite_kg_saat: 3200 }, DK)).status, 200, "destek kapasiteyi değiştirdi");
  e = await ekran(O);
  let son = e.satirlar[e.satirlar.length - 1];
  esit([son.kod, son.islem, son.eski, son.yeni, son.zaman], ["DESTEK_ISLEM", "ayar_kapasite", kap, 3200, T + 2 * DAKIKA], "tek sayısal alan: ayar_kapasite önce → sonra");

  // Form gibi bütün alanlar gönderilir, yalnız biri değişir: yine tek alan sayılır.
  await istek("PUT", "/api/yaghane/ayar", { kapasite_kg_saat: 3200, gun_baslangic: "06:00" }, DK);
  e = await ekran(O);
  son = e.satirlar[e.satirlar.length - 1];
  esit([son.islem, son.eski, son.yeni], ["ayar_gun_baslangic", 300, 360], "yalnız gün başlangıcı değişti (dakika)");

  // Birden çok alan: "ayar", yeni = alan sayısı.
  await istek("PUT", "/api/yaghane/ayar", { kapasite_kg_saat: 2800, gun_baslangic: "05:30" }, DK);
  e = await ekran(O);
  son = e.satirlar[e.satirlar.length - 1];
  esit([son.islem, son.eski, son.yeni], ["ayar", null, 2], "iki alan: ayar (2 alan)");

  // Para alanı: değeri hiçbir zaman yazılmaz.
  await istek("PUT", "/api/yaghane/ayar", { havuz_sayisi: 4 }, DK);
  e = await ekran(O);
  son = e.satirlar[e.satirlar.length - 1];
  esit([son.islem, son.yeni], ["ayar_havuz", 4], "havuz sayısı önce → sonra");

  // Değişmeyen ayar: N yok.
  await istek("PUT", "/api/yaghane/ayar", { kapasite_kg_saat: 2800 }, DK);
  e = await ekran(O);
  son = e.satirlar[e.satirlar.length - 1];
  esit([son.islem, son.eski, son.yeni], ["ayar", null, null], "değişmeyen ayar: yalnız 'ayar'");

  // SMS ayarı.
  await istek("PUT", "/api/yaghane/sms/ayar", { sms_esik_kisi: 3 }, DK);
  e = await ekran(O);
  son = e.satirlar[e.satirlar.length - 1];
  check(son.islem === "sms_ayar_esik" && son.eski === 2 && son.yeni === 3, "SMS eşiği önce → sonra: " + JSON.stringify(son));

  // Sıra işleri: yalnız sıra no.
  await istek("POST", "/api/yaghane/sira/" + siralar.a.id + "/baslat", { op_id: op() }, DK);
  await istek("POST", "/api/yaghane/durakla", { durakla: true }, DK);
  await istek("POST", "/api/yaghane/durakla", { durakla: false }, DK);
  e = await ekran(O);
  const son3 = e.satirlar.slice(-3);
  esit(son3.map((x) => [x.islem, x.sira_no, x.yeni]), [["baslat", siralar.a.no, null], ["durakla", null, 1], ["durakla", null, 0]], "başlat (sıra no), duraklat (1), devam (0)");

  // Yasak işlem satır üretmez.
  const once = e.satirlar.length;
  esit((await istek("POST", "/api/yaghane/sira/" + siralar.b.id + "/iptal", { op_id: op(), beklenen: "sirada" }, DK)).status, 403, "yasak işlem 403");
  esit((await ekran(O)).satirlar.length, once, "yasak işlem satır eklemez");

  // Satırlarda kişisel ve parasal veri yok.
  e = await ekran(O);
  check(e.satirlar.every((x) => JSON.stringify(Object.keys(x).sort()) === JSON.stringify(SATIR_ANAHTARLARI)), "satır alanları beyaz liste: " + SATIR_ANAHTARLARI.join(","));
  const metin = JSON.stringify(e);
  for (const yasak of [siralar.a.kod, siralar.b.kod, "347", "Örnek Yağhane", "ofis1", "patron1", "~destek", "token", "ad_sifreli", "kg\"", "tel", "tutar", "kurus", "ucret"]) {
    check(!metin.includes(yasak), "destek_ekrani'nda yok: " + yasak);
  }
  // Patron kartı da önce/sonra alanlarını alır.
  const di = await istek("GET", "/api/yaghane/destek-islemleri", undefined, P);
  check(di.body.islemler.some((x) => x.islem === "ayar_kapasite" && x.yeni === 3200), "patron destek işlemlerinde önce/sonra");

  // Ücret (para) değişince değer yazılmaz.
  esit((await istek("PUT", "/api/yaghane/ayar", { ucret_kg: 7.25 }, DK)).status, 200, "destek sıkım ücretini değiştirdi");
  e = await ekran(O);
  son = e.satirlar[e.satirlar.length - 1];
  esit([son.islem, son.eski, son.yeni], ["ayar", null, 1], "para alanı: değer yok, yalnız 1 alan");
  check(!JSON.stringify(e).includes("7.25"), "para değeri satırda yok");
}

// ================================================================ 4) kapanış
{
  const { K } = await konsolGir();
  simdi = T + 30 * DAKIKA;
  esit((await istek("DELETE", "/api/destek/yaghane/" + Y1 + "/oturum", undefined, K)).status, 200, "konsoldan oturum kapatıldı");
  esit(await ekran(O), { acik: false }, "kapanınca {acik:false}");
  // Süre dolumu: yeni oturum aç, süreyi geçir.
  await istek("POST", "/api/destek/yaghane/" + Y1 + "/oturum", {}, K);
  esit((await ekran(O)).acik, true, "yeni oturum açık");
  const e = await ekran(O);
  esit(e.satirlar.map((x) => x.kod), ["DESTEK_ACILDI"], "yeni oturum yalnız kendi satırlarını getirir");
  simdi = T + 30 * DAKIKA + 2 * SAAT + 1;
  const { K: K2 } = await konsolGir(false, "198.51.100.21");
  check(K2.Cookie.startsWith("zs_destek="), "kurulum: ikinci konsol");
  esit(await ekran(O), { acik: false }, "süre dolunca hemen {acik:false}");
}

// ================================================================ 5) hatırlanan konsol 30 gün
{
  simdi = T + 3 * GUN;
  const bas = simdi;
  const { r, K } = await konsolGir(true);
  check(/^zs_destek=[A-Za-z0-9_-]{43}; Path=\/api\/destek; Max-Age=2592000; HttpOnly; Secure; SameSite=Strict$/.test(r.cerez), "hatırla: çerez 30 gün: " + r.cerez);
  esit([r.body.bitis, r.body.hatirla], [bas + 30 * GUN, true], "hatırla: bitiş 30 gün");
  const { r: r8, K: K8 } = await konsolGir(false);
  check(/Max-Age=28800;/.test(r8.cerez) && r8.body.hatirla === false, "hatırlamadan: 8 saat");
  const { r: rv } = await konsolGir("evet");
  check(/Max-Age=28800;/.test(rv.cerez), "hatirla yalnız true ise 30 gün");
  simdi = bas + 9 * SAAT;
  esit((await istek("GET", "/api/destek/durum", undefined, K8)).status, 401, "hatırlanmayan 9. saatte 401");
  esit((await istek("GET", "/api/destek/durum", undefined, K)).status, 200, "hatırlanan 9. saatte 200");
  simdi = bas + 29 * GUN;
  esit((await istek("GET", "/api/destek/yaghaneler", undefined, K)).status, 200, "hatırlanan 29. günde 200");
  simdi = bas + 30 * GUN + 1;
  esit((await istek("GET", "/api/destek/durum", undefined, K)).status, 401, "hatırlanan 30 günü geçince 401");
  const satir = await tek("SELECT ozet FROM destek_konsol ORDER BY bitis DESC");
  check(!satir.ozet.includes(K.Cookie.split("=")[1]), "konsol satırında çerez değeri düz yok");
}

// ================================================================ 6) anahtar değişince bütün konsol oturumları düşer
{
  simdi = T + 40 * GUN;
  const { K: A } = await konsolGir(true);
  const { K: B } = await konsolGir(false);
  esit((await istek("GET", "/api/destek/durum", undefined, A)).status, 200, "anahtar değişmeden önce 200");
  const iz1 = await DS.anahtarIzi(env);
  env.DESTEK_ANAHTARI = SAHTE_ANAHTAR_2;
  const iz2 = await DS.anahtarIzi(env);
  check(/^[A-Za-z0-9_-]{16}$/.test(iz1) && iz1 !== iz2, "parmak izi 16 karakter ve anahtarla değişir");
  check(!iz1.includes("SAHTE") && !SAHTE_ANAHTAR.includes(iz1), "parmak izi anahtarın parçası değil");
  esit((await istek("GET", "/api/destek/durum", undefined, A)).status, 401, "anahtar değişince hatırlanan cihaz 401");
  esit((await istek("GET", "/api/destek/yaghaneler", undefined, B)).status, 401, "anahtar değişince 8 saatlik oturum da 401");
  const { r, K: C } = await konsolGir(true);
  esit([r.status, (await istek("GET", "/api/destek/durum", undefined, C)).status], [200, 200], "yeni anahtarla giriş çalışır");
  env.DESTEK_ANAHTARI = SAHTE_ANAHTAR;
  esit((await istek("GET", "/api/destek/durum", undefined, C)).status, 401, "eski anahtara dönünce yeni anahtarın oturumu da düşer");
}

// ================================================================ 7) bütün cihazlardan çık
{
  simdi = T + 50 * GUN;
  const { K: A } = await konsolGir(true, "198.51.100.30");
  const { K: B } = await konsolGir(false, "198.51.100.31");
  esit((await istek("POST", "/api/destek/cikis-hepsi", {})).status, 401, "konsol oturumu olmadan cikis-hepsi 401");
  const c = await istek("POST", "/api/destek/cikis-hepsi", {}, A);
  check(c.status === 200 && c.body.silinen >= 2 && c.cerez.includes("Max-Age=0"), "cikis-hepsi: satırlar silindi, çerez silindi: " + JSON.stringify(c.body));
  esit((await istek("GET", "/api/destek/durum", undefined, A)).status, 401, "cikis-hepsi sonrası bu cihaz 401");
  esit((await istek("GET", "/api/destek/durum", undefined, B)).status, 401, "cikis-hepsi sonrası öteki cihaz 401");
  esit((await tek("SELECT COUNT(*) AS n FROM destek_konsol")).n, 0, "destek_konsol boş");
}

// ================================================================ 8) saf ayarDegisimi
{
  esit(DS.ayarDegisimi("ayar", { kapasite_kg_saat: 5000 }, { kapasite_kg_saat: 3200 }), { islem: "ayar_kapasite", eski: 5000, yeni: 3200 }, "saf: kapasite");
  esit(DS.ayarDegisimi("ayar", { ucret_kg: 4 }, { ucret_kg: 5 }), { islem: "ayar", eski: null, yeni: 1 }, "saf: ücret değeri yok");
  esit(DS.ayarDegisimi("ayar", { hak_orani: null }, { hak_orani: 10 }), { islem: "ayar", eski: null, yeni: 1 }, "saf: boştan dolu → değersiz");
  esit(DS.ayarDegisimi("ayar", { kasa_acik: 0, kantar_acik: 0 }, { kasa_acik: 1, kantar_acik: 1 }), { islem: "ayar", eski: null, yeni: 2 }, "saf: iki alan");
  esit(DS.ayarDegisimi("ayar", null, { kapasite_kg_saat: 1 }), { islem: "ayar", eski: null, yeni: null }, "saf: önceki satır yoksa temel ad");
  esit(DS.ayarDegisimi("sms_ayar", { sms_gunluk_limit: 200 }, { sms_gunluk_limit: 300 }), { islem: "sms_ayar_limit", eski: 200, yeni: 300 }, "saf: SMS limiti");
  const adlar = [...DS.AYAR_SAYISAL.ayar, ...DS.AYAR_SAYISAL.sms_ayar].map((x) => x[1]);
  check(adlar.every((a) => /^[a-z_]+$/.test(a) && a.length <= 24), "işlem adları GLOB '[a-z_]*' ve ≤ 24 karakter");
  const sutunlar = [...DS.AYAR_SAYISAL.ayar, ...DS.AYAR_SAYISAL.sms_ayar].map((x) => x[0]).join(",");
  check(!/kurus|ucret|tutar|tel|ad_/.test(sutunlar), "önce/sonra listesinde para ya da kişisel alan yok");
}

console.log((bad === 0 ? "PASS " : "FAIL ") + (n - bad) + "/" + n + " YD9.1 destek ekranı ve konsol (sunucu)");
process.exit(bad === 0 ? 0 : 1);
