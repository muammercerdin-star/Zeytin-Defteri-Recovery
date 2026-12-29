// YD65 — Makine göz ayarı ve aktif sıkım gözü ataması sunucu testleri.
// Sınananlar: göç yok/yarım/var, kapalı/açık, yetkiler (patron, ofis, havuzcu, destek), iki işin aynı gözü istemesi,
// üç gözden biri doluyken hiçbirinin yazılmaması ve eski atamanın korunması, op_id tekrarı, başka fabrika yalıtımı,
// açıkken adedin dolu göz altına düşürülememesi, bitince ve iptalde silme yazılmadan boşalma, bitirmeyi geri alınca
// gözün dönmesi ve o göz bu arada başkasına verildiyse karışmaması.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";
import { gocsuzGoz } from "./gocsuz.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const { handle } = await import(join(dir, "worker.js"));
const tohum = await import(join(dir, "tohum.mjs"));
const { gocGozVar, gocGozYagVar, sutunOnbellegiSifirla } = await import(join(dir, "src/sema.mjs"));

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
  const sa = JSON.stringify(a);
  const sb = JSON.stringify(b);
  check(sa === sb, m + (sa === sb ? "" : ": " + sa + " beklenen " + sb));
}

const SITE = "https://sira.zeytindefteri.tr";
const TUZ = "test-gizli-tuz-yd65-0123456789abcdef012345";
const DESTEK_ANAHTAR = "destek-konsol-anahtari-yd65-en-az-32-karakter";
const T0 = Date.parse("2026-12-27T07:00:00Z");
const DK = 60 * 1000;
const AD_SIFRELI = "1." + "A".repeat(44);

let opNo = 1;
function yeniOp() {
  opNo++;
  return "op-yd65-" + String(opNo).padStart(5, "0");
}

async function ortamKur({ goc = true } = {}) {
  sutunOnbellegiSifirla();
  const db = new D1();
  db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
  for (const ek of [
    "goc-sms.sql",
    "goc-istasyon.sql",
    "goc-yetki.sql",
    "goc-stok.sql",
    "goc-destek.sql",
    "goc-cihaz.sql",
    "goc-kabul.sql",
    "goc-arac.sql",
    "goc-iz.sql",
    "goc-dolum.sql",
    "goc-dolum-2.sql",
    "goc-duzeltme-sebep.sql",
    "goc-durakla-2.sql",
    "goc-kasa-acilis.sql",
    "goc-stok-2.sql",
    "goc-hak-tank.sql",
    "goc-iz-para.sql",
    "goc-destek-talep.sql",
    "goc-sorgu-yuku.sql",
  ]) {
    db.exec(readFileSync(join(dir, ek), "utf8"));
  }
  // YD65–67 sınamaları zs-103 şemasıyla sürer.
  db.exec("DROP TABLE IF EXISTS goz_gecmis");
  gocsuzGoz(db);
  if (goc) {
    db.exec(readFileSync(join(dir, "goc-goz-panel.sql"), "utf8"));
  }
  const a1 = tohum.argumanlar(["--fabrika", "Birinci Yağhane", "--kisa", "birinci", "--ofis", "ofis1", "--havuzcu", "havuz1", "--tekrar", "2000"]);
  db.exec(await tohum.tohumSql(a1, { ofis: "ofis-sifresi-1", havuzcu: "havuz-sifresi-1" }, T0));
  const a2 = tohum.argumanlar(["--fabrika", "İkinci Yağhane", "--kisa", "ikinci", "--ofis", "ofis2", "--havuzcu", "havuz2", "--tekrar", "2000"]);
  db.exec(await tohum.tohumSql(a2, { ofis: "ofis-sifresi-2", havuzcu: "havuz-sifresi-2" }, T0));

  const env = { DB: db, GIZLI_TUZ: TUZ, SITE_ORIGIN: SITE, DESTEK_ANAHTARI: DESTEK_ANAHTAR };
  let simdi = T0;

  async function istek(yontem, yol, govde, cerez = "", ekBaslik = {}) {
    const headers = { "CF-Connecting-IP": "203.0.113.65", Origin: SITE, ...ekBaslik };
    if (cerez) {
      headers.Cookie = cerez;
    }
    const init = { method: yontem, headers };
    if (govde !== undefined) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(govde);
    }
    const isler = [];
    const ctx = { waitUntil: (p) => isler.push(p) };
    const r = await handle(new Request(SITE + yol, init), env, ctx, simdi);
    await Promise.allSettled(isler);
    const metin = await r.text();
    const setCookie = r.headers.get("Set-Cookie") || "";
    const body = metin ? JSON.parse(metin) : null;
    const cookie = setCookie ? setCookie.split(";")[0] : "";
    return { status: r.status, body, cookie, headers: r.headers };
  }

  async function giris(ad, sifre) {
    const r = await istek("POST", "/api/yaghane/giris", { kullanici_adi: ad, sifre });
    check(r.status === 200 && Boolean(r.cookie), "giriş başarılı: " + ad);
    return r.cookie;
  }

  const O1 = await giris("ofis1", "ofis-sifresi-1");
  const H1 = await giris("havuz1", "havuz-sifresi-1");
  await istek("POST", "/api/yaghane/kullanicilar", { kullanici_adi: "patron1", sifre: "patron-sifresi-1", rol: "patron" }, O1);
  const P1 = await giris("patron1", "patron-sifresi-1");

  const O2 = await giris("ofis2", "ofis-sifresi-2");
  await istek("POST", "/api/yaghane/kullanicilar", { kullanici_adi: "patron2", sifre: "patron-sifresi-2", rol: "patron" }, O2);
  const P2 = await giris("patron2", "patron-sifresi-2");

  return {
    db,
    env,
    istek,
    O1,
    H1,
    P1,
    O2,
    P2,
    zaman: () => simdi,
    ilerle: (ms) => {
      simdi += ms;
    },
  };
}

// ================================================================ 1) Göç yok, yarım göç ve goc-goz-panel.sql uygulaması
{
  const e = await ortamKur({ goc: false });
  esit(await gocGozVar(e.db), false, "göç yokken gocGozVar false");

  const g0 = await e.istek("GET", "/api/yaghane/gun", undefined, e.O1);
  esit(g0.status, 200, "göç yokken /gun 200");
  check(!("goz" in g0.body), "göç yokken /gun cevabında goz alanı yok");

  const ayarGet503 = await e.istek("GET", "/api/yaghane/goz/ayar", undefined, e.P1);
  esit([ayarGet503.status, ayarGet503.body.hata], [503, "GOC_GEREKLI"], "göç yokken GET göz ayarı 503 GOC_GEREKLI");

  const ayarPut503 = await e.istek("PUT", "/api/yaghane/goz/ayar", { acik: 1 }, e.P1);
  esit([ayarPut503.status, ayarPut503.body.hata], [503, "GOC_GEREKLI"], "göç yokken PUT göz ayarı 503 GOC_GEREKLI");

  const s1 = await e.istek("POST", "/api/yaghane/sira", { op_id: yeniOp(), kasa: 5, kg: 600 }, e.O1);
  esit(s1.status, 201, "göç yokken müşteri ekleme normal çalışır");
  const bas1 = await e.istek("POST", "/api/yaghane/sira/" + s1.body.id + "/baslat", { op_id: yeniOp() }, e.O1);
  esit(bas1.status, 200, "göç yokken başlatma normal çalışır");

  const ata503 = await e.istek("PUT", "/api/yaghane/sira/" + s1.body.id + "/goz", {
    op_id: yeniOp(),
    baslama: e.zaman(),
    gozler: [1],
  }, e.O1);
  esit([ata503.status, ata503.body.hata], [503, "GOC_GEREKLI"], "göç yokken PUT sıra göz 503 GOC_GEREKLI");

  const bit1 = await e.istek("POST", "/api/yaghane/sira/" + s1.body.id + "/bitti", { op_id: yeniOp() }, e.O1);
  esit(bit1.status, 200, "göç yokken bitirme normal çalışır");

  // Yarım göç: yalnız goz_ayar var, sira_goz yok → yine 503 GOC_GEREKLI
  const gocSql = readFileSync(join(dir, "goc-goz-panel.sql"), "utf8");
  const kesim = gocSql.indexOf("CREATE TABLE IF NOT EXISTS sira_goz");
  e.db.exec(gocSql.slice(0, kesim));
  sutunOnbellegiSifirla();
  esit(await gocGozVar(e.db), false, "yarım göçte gocGozVar false");
  esit((await e.istek("GET", "/api/yaghane/goz/ayar", undefined, e.P1)).status, 503, "yarım göçte göz ayarı 503");

  // Tam göç uygula (ikinci kez çalıştırma da zararsız)
  e.db.exec(gocSql);
  e.db.exec(gocSql);
  sutunOnbellegiSifirla();
  esit(await gocGozVar(e.db), true, "goc-goz-panel.sql sonrası gocGozVar true");

  // SQL CHECK kısıtları veritabanı düzeyinde doğrulanır
  for (const kotuSql of [
    "INSERT INTO goz_ayar (yaghane_id, acik) VALUES (1, 2)",
    "INSERT INTO goz_ayar (yaghane_id, adet) VALUES (1, 0)",
    "INSERT INTO goz_ayar (yaghane_id, adet) VALUES (1, 13)",
    "INSERT INTO goz_ayar (yaghane_id, hedef_kg, en_cok_kg) VALUES (1, 1200, 1000)",
    "INSERT INTO goz_ayar (yaghane_id, sure_dk) VALUES (1, 0)",
    "INSERT INTO sira_goz (yaghane_id, goz_no, sira_id, baslama) VALUES (1, 0, 1, 100)",
    "INSERT INTO sira_goz (yaghane_id, goz_no, sira_id, baslama) VALUES (1, 13, 1, 100)",
  ]) {
    let hata = false;
    try {
      e.db.exec(kotuSql);
    } catch {
      hata = true;
    }
    check(hata, "SQL CHECK sınır dışı veriyi reddeder: " + kotuSql);
  }
}

// ================================================================ 2) Kapalı/açık, yetkiler, destek modu ve ayar sınırları
{
  const e = await ortamKur({ goc: true });

  // Varsayılan kapalı: /gun cevabında goz yok
  const gKapali = await e.istek("GET", "/api/yaghane/gun", undefined, e.O1);
  esit(gKapali.status, 200, "ayar kapalıyken /gun 200");
  check(!("goz" in gKapali.body), "ayar kapalıyken /gun cevabında goz alanı yok");

  // Göz ayarı yalnız patron
  esit((await e.istek("GET", "/api/yaghane/goz/ayar", undefined, e.O1)).status, 403, "ofis göz ayarını okuyamaz (403)");
  esit((await e.istek("PUT", "/api/yaghane/goz/ayar", { acik: 1 }, e.O1)).status, 403, "ofis göz ayarını yazamaz (403)");
  esit((await e.istek("GET", "/api/yaghane/goz/ayar", undefined, e.H1)).status, 403, "havuzcu göz ayarını okuyamaz (403)");
  esit((await e.istek("PUT", "/api/yaghane/goz/ayar", { acik: 1 }, e.H1)).status, 403, "havuzcu göz ayarını yazamaz (403)");

  // Patron varsayılan ayarı okur
  const varsayilan = await e.istek("GET", "/api/yaghane/goz/ayar", undefined, e.P1);
  esit(varsayilan.status, 200, "patron GET göz ayarı 200");
  esit(varsayilan.body, { acik: 0, adet: 8, hedef_kg: 700, en_cok_kg: 1000, sure_dk: 75 }, "varsayılan göz ayarı değerleri");

  // Ayar kapalıyken göz ataması yapılamaz
  const sKapali = await e.istek("POST", "/api/yaghane/sira", { op_id: yeniOp(), kasa: 4, kg: 500 }, e.O1);
  await e.istek("POST", "/api/yaghane/sira/" + sKapali.body.id + "/baslat", { op_id: yeniOp() }, e.O1);
  const kapaliAta = await e.istek("PUT", "/api/yaghane/sira/" + sKapali.body.id + "/goz", {
    op_id: yeniOp(),
    baslama: e.zaman(),
    gozler: [1],
  }, e.O1);
  esit([kapaliAta.status, kapaliAta.body.hata], [409, "CAKISMA"], "ayar kapalıyken göz ataması 409 CAKISMA");
  await e.istek("POST", "/api/yaghane/sira/" + sKapali.body.id + "/bitti", { op_id: yeniOp() }, e.O1);

  // Geçersiz ayar değerleri 400
  esit((await e.istek("PUT", "/api/yaghane/goz/ayar", { adet: 13 }, e.P1)).status, 400, "adet 13 -> 400");
  esit((await e.istek("PUT", "/api/yaghane/goz/ayar", { hedef_kg: 1100, en_cok_kg: 1000 }, e.P1)).status, 400, "hedef > en_cok -> 400");

  // Patron ayarı açar; ETag yenilenir ve /gun goz nesnesi taşır
  const etagOnce = gKapali.headers.get("etag");
  const acRes = await e.istek("PUT", "/api/yaghane/goz/ayar", {
    acik: 1,
    adet: 8,
    hedef_kg: 700,
    en_cok_kg: 1000,
    sure_dk: 75,
  }, e.P1);
  esit(acRes.status, 200, "patron PUT göz ayarı 200");
  const gAcik = await e.istek("GET", "/api/yaghane/gun", undefined, e.O1, { "If-None-Match": etagOnce });
  esit(gAcik.status, 200, "göz ayarı değişince eski ETag 304 değil 200 döner");
  esit(gAcik.body.goz, { adet: 8, hedef_kg: 700, en_cok_kg: 1000, sure_dk: 75, atama: [] }, "ayar açıkken /gun goz nesnesi döner");

  // Uzaktan destek oturumunda göz ayarı ve göz ataması kapalı (403 DESTEK_YASAK)
  await e.istek("PUT", "/api/yaghane/ayar", { destek_izni: 1 }, e.P1);
  const kg = await e.istek("POST", "/api/destek/giris", { anahtar: DESTEK_ANAHTAR });
  const doRes = await e.istek("POST", "/api/destek/yaghane/1/oturum", {}, kg.cookie);
  const destekCerez = doRes.cookie;
  const sDestek = await e.istek("POST", "/api/yaghane/sira", { op_id: yeniOp(), kasa: 5, kg: 650 }, e.O1);
  await e.istek("POST", "/api/yaghane/sira/" + sDestek.body.id + "/baslat", { op_id: yeniOp() }, e.O1);

  const { cihazIzinli } = await import(join(dir, "src/cihaz.mjs"));
  for (const tur of ["doldur", "bosalt", "geri"]) {
    const yol = "/api/yaghane/sira/" + sDestek.body.id + "/goz/" + tur;
    const ret = await e.istek("POST", yol, { op_id: yeniOp(), baslama: T0, goz_no: 1 }, destekCerez);
    esit(ret.status, 403, "destek " + tur);
    for (const rol of ["havuz", "ofis", "dolum", "kantar", "tv"]) {
      esit(cihazIzinli(rol, yol, "POST"), ["havuz", "ofis"].includes(rol), rol + " " + tur);
    }
  }
  esit(cihazIzinli("havuz", "/api/yaghane/sira/1/bitti", "POST"), true, "havuz bitirme yolunda ayrıca ayar, gövde ve göz denetimi var");
  const dAyar = await e.istek("GET", "/api/yaghane/goz/ayar", undefined, destekCerez);
  esit([dAyar.status, dAyar.body.hata], [403, "DESTEK_YASAK"], "destek oturumu GET göz ayarı 403 DESTEK_YASAK");
  const dAta = await e.istek("PUT", "/api/yaghane/sira/" + sDestek.body.id + "/goz", {
    op_id: yeniOp(),
    baslama: e.zaman(),
    gozler: [1],
  }, destekCerez);
  esit([dAta.status, dAta.body.hata], [403, "DESTEK_YASAK"], "destek oturumu PUT sıra göz 403 DESTEK_YASAK");
}

// ================================================================ 3) Çakışma, kısmi çakışma (hiçbiri yazılmaz), op_id, başka fabrika
{
  const e = await ortamKur({ goc: true });
  await e.istek("PUT", "/api/yaghane/goz/ayar", { acik: 1, adet: 8, hedef_kg: 700, en_cok_kg: 1000, sure_dk: 75 }, e.P1);
  await e.istek("PUT", "/api/yaghane/goz/ayar", { acik: 1, adet: 8, hedef_kg: 700, en_cok_kg: 1000, sure_dk: 75 }, e.P2);

  const s1 = (await e.istek("POST", "/api/yaghane/sira", { op_id: yeniOp(), kasa: 10, kg: 1400, ad_sifreli: AD_SIFRELI }, e.O1)).body.id;
  const s2 = (await e.istek("POST", "/api/yaghane/sira", { op_id: yeniOp(), kasa: 12, kg: 1800, ad_sifreli: AD_SIFRELI }, e.O1)).body.id;
  const s3 = (await e.istek("POST", "/api/yaghane/sira", { op_id: yeniOp(), kasa: 6, kg: 600 }, e.O1)).body.id;

  // Henüz 'sirada' olan işe göz atanamaz
  const siradaAta = await e.istek("PUT", "/api/yaghane/sira/" + s1 + "/goz", {
    op_id: yeniOp(),
    baslama: e.zaman(),
    gozler: [1, 2],
  }, e.O1);
  esit([siradaAta.status, siradaAta.body.hata], [409, "CAKISMA"], "sırada bekleyen işe göz atanamaz (409 CAKISMA)");

  // İş 1 ve İş 2 başlar
  const tBas1 = e.zaman();
  esit((await e.istek("POST", "/api/yaghane/sira/" + s1 + "/baslat", { op_id: yeniOp() }, e.O1)).status, 200, "iş 1 başladı");
  e.ilerle(2 * DK);
  const tBas2 = e.zaman();
  esit((await e.istek("POST", "/api/yaghane/sira/" + s2 + "/baslat", { op_id: yeniOp() }, e.H1)).status, 200, "iş 2 havuzcudan başladı");

  // Yanlış baslama zamanı ile göz ataması reddedilir
  const yanlisBas = await e.istek("PUT", "/api/yaghane/sira/" + s1 + "/goz", {
    op_id: yeniOp(),
    baslama: tBas1 + 999,
    gozler: [1, 2],
  }, e.O1);
  esit([yanlisBas.status, yanlisBas.body.hata], [409, "CAKISMA"], "yanlış baslama zamanı -> 409 CAKISMA");

  // İş 1 Göz [1, 2] alır + op_id tekrarı
  const op1 = yeniOp();
  const ata1 = await e.istek("PUT", "/api/yaghane/sira/" + s1 + "/goz", {
    op_id: op1,
    baslama: tBas1,
    gozler: [2, 1],
  }, e.O1);
  esit(ata1.status, 200, "iş 1 göz [1, 2] atandı");
  esit(ata1.body, { id: s1, baslama: tBas1, gozler: [1, 2] }, "göz numaraları sıralı döner");

  const ata1Tekrar = await e.istek("PUT", "/api/yaghane/sira/" + s1 + "/goz", {
    op_id: op1,
    baslama: tBas1,
    gozler: [2, 1],
  }, e.O1);
  esit(ata1Tekrar.status, 200, "aynı op_id tekrarı 200");
  esit(ata1Tekrar.body, { id: s1, baslama: tBas1, gozler: [1, 2], tekrar: true }, "op_id tekrarı aynı sonucu döner");

  // Havuzcu da göz atayabilir (yetki başlat ile aynı): İş 2 önce Göz [6] alır
  const ata2Ilk = await e.istek("PUT", "/api/yaghane/sira/" + s2 + "/goz", {
    op_id: yeniOp(),
    baslama: tBas2,
    gozler: [6],
  }, e.H1);
  esit(ata2Ilk.status, 200, "havuzcu iş 2'ye göz [6] atadı");

  // İki iş aynı gözü ister: İş 2 Göz [2] ister -> 409 GOZ_DOLU ve eski ataması [6] korunur
  const ayniGoz = await e.istek("PUT", "/api/yaghane/sira/" + s2 + "/goz", {
    op_id: yeniOp(),
    baslama: tBas2,
    gozler: [2],
  }, e.O1);
  esit([ayniGoz.status, ayniGoz.body.hata, ayniGoz.body.dolu_gozler], [409, "GOZ_DOLU", [2]], "iki iş aynı gözü isteyince 409 GOZ_DOLU");

  // Üç gözden biri dolu: İş 2 Göz [3, 2, 4] ister (3 ve 4 boş, 2 dolu!) -> HİÇBİRİ yazılmaz ve eski ataması [6] AYNEN DURUR
  const opKismi = yeniOp();
  const ucGozBiriDolu = await e.istek("PUT", "/api/yaghane/sira/" + s2 + "/goz", {
    op_id: opKismi,
    baslama: tBas2,
    gozler: [3, 2, 4],
  }, e.O1);
  esit([ucGozBiriDolu.status, ucGozBiriDolu.body.hata, ucGozBiriDolu.body.dolu_gozler], [409, "GOZ_DOLU", [2]], "üç gözden biri doluysa 409 GOZ_DOLU");
  const ucGozTekrar = await e.istek("PUT", "/api/yaghane/sira/" + s2 + "/goz", {
    op_id: opKismi,
    baslama: tBas2,
    gozler: [3, 2, 4],
  }, e.O1);
  esit([ucGozTekrar.status, ucGozTekrar.body.tekrar], [409, true], "başarısız op_id tekrarı da kayıtlı cevabı döner");

  const gunKontrol = await e.istek("GET", "/api/yaghane/gun", undefined, e.O1);
  esit(
    gunKontrol.body.goz.atama,
    [
      { goz_no: 1, sira_id: s1 },
      { goz_no: 2, sira_id: s1 },
      { goz_no: 6, sira_id: s2 },
    ],
    "kısmi çakışmada 3 ve 4 hiç yazılmadı, iş 2'nin eski gözü [6] aynen korundu"
  );
  // /gun goz cevabında ad ya da şifreli ad alanı bulunmaz
  for (const a of gunKontrol.body.goz.atama) {
    esit(Object.keys(a).sort(), ["goz_no", "sira_id"], "goz.atama yalnız goz_no ve sira_id taşır (ad yok)");
  }

  // Açıkken adet, dolu gözün altına düşürülemez (en büyük dolu göz 6)
  const dusurHata = await e.istek("PUT", "/api/yaghane/goz/ayar", { adet: 5 }, e.P1);
  esit([dusurHata.status, dusurHata.body.hata], [409, "GOZ_DOLU"], "6. göz doluyken adet 5'e düşürülemez");
  const dusurTam = await e.istek("PUT", "/api/yaghane/goz/ayar", { adet: 6 }, e.P1);
  esit([dusurTam.status, dusurTam.body.adet], [200, 6], "adet 6'ya düşürülebilir");
  // Artık 7. göz adet sınırının üstünde -> 409 CAKISMA ve eski atama [6] korunur
  const ustSinir = await e.istek("PUT", "/api/yaghane/sira/" + s2 + "/goz", {
    op_id: yeniOp(),
    baslama: tBas2,
    gozler: [7],
  }, e.O1);
  esit([ustSinir.status, ustSinir.body.hata], [409, "CAKISMA"], "adet üstündeki göz reddedilir");
  await e.istek("PUT", "/api/yaghane/goz/ayar", { adet: 8 }, e.P1);

  // Boş liste atamayı kaldırır
  const kaldir = await e.istek("PUT", "/api/yaghane/sira/" + s2 + "/goz", {
    op_id: yeniOp(),
    baslama: tBas2,
    gozler: [],
  }, e.O1);
  esit([kaldir.status, kaldir.body.gozler], [200, []], "boş liste göz atamasını kaldırır");
  esit(
    (await e.istek("GET", "/api/yaghane/gun", undefined, e.O1)).body.goz.atama,
    [
      { goz_no: 1, sira_id: s1 },
      { goz_no: 2, sira_id: s1 },
    ],
    "iş 2'nin gözü kalktı, iş 1'in gözleri yerinde"
  );

  // Başka fabrika: Fabrika 2, Fabrika 1'in sırasına göz atayamaz; kendi 1. gözünü bağımsız kullanır
  const baskaFab = await e.istek("PUT", "/api/yaghane/sira/" + s1 + "/goz", {
    op_id: yeniOp(),
    baslama: tBas1,
    gozler: [3],
  }, e.O2);
  esit([baskaFab.status, baskaFab.body.hata], [409, "CAKISMA"], "başka fabrikanın sırasına göz ataması reddedilir");

  const f2Sira = (await e.istek("POST", "/api/yaghane/sira", { op_id: yeniOp(), kasa: 5, kg: 700 }, e.O2)).body.id;
  const f2Bas = e.zaman();
  await e.istek("POST", "/api/yaghane/sira/" + f2Sira + "/baslat", { op_id: yeniOp() }, e.O2);
  const f2Ata = await e.istek("PUT", "/api/yaghane/sira/" + f2Sira + "/goz", {
    op_id: yeniOp(),
    baslama: f2Bas,
    gozler: [1],
  }, e.O2);
  esit(f2Ata.status, 200, "ikinci fabrika kendi 1. gözünü bağımsız doldurur");
  esit((await e.istek("GET", "/api/yaghane/gun", undefined, e.O2)).body.goz.atama, [{ goz_no: 1, sira_id: f2Sira }], "ikinci fabrikanın /gun göz ataması yalıtılmış");
  void s3;
}

// ================================================================ 4) Bitir, iptal, geri al ve arada başkasına verilme
{
  const e = await ortamKur({ goc: true });
  await e.istek("PUT", "/api/yaghane/goz/ayar", { acik: 1, adet: 8, hedef_kg: 700, en_cok_kg: 1000, sure_dk: 75 }, e.P1);

  const sA = (await e.istek("POST", "/api/yaghane/sira", { op_id: yeniOp(), kasa: 10, kg: 1400 }, e.O1)).body.id;
  const sB = (await e.istek("POST", "/api/yaghane/sira", { op_id: yeniOp(), kasa: 8, kg: 800 }, e.O1)).body.id;
  const sC = (await e.istek("POST", "/api/yaghane/sira", { op_id: yeniOp(), kasa: 6, kg: 600 }, e.O1)).body.id;

  // İş A ve İş B başlar; İş A [1, 2], İş B [3], İş C [4] alır
  const basA = e.zaman();
  await e.istek("POST", "/api/yaghane/sira/" + sA + "/baslat", { op_id: yeniOp() }, e.O1);
  await e.istek("PUT", "/api/yaghane/sira/" + sA + "/goz", { op_id: yeniOp(), baslama: basA, gozler: [1, 2] }, e.O1);

  e.ilerle(DK);
  const basB = e.zaman();
  await e.istek("POST", "/api/yaghane/sira/" + sB + "/baslat", { op_id: yeniOp() }, e.H1);
  await e.istek("PUT", "/api/yaghane/sira/" + sB + "/goz", { op_id: yeniOp(), baslama: basB, gozler: [3] }, e.H1);

  e.ilerle(DK);
  const basC = e.zaman();
  await e.istek("POST", "/api/yaghane/sira/" + sC + "/baslat", { op_id: yeniOp() }, e.H1);
  await e.istek("PUT", "/api/yaghane/sira/" + sC + "/goz", { op_id: yeniOp(), baslama: basC, gozler: [4] }, e.H1);

  // İptalde silme yazılmadan boşalma: İş C iptal edilir
  e.ilerle(DK);
  esit((await e.istek("POST", "/api/yaghane/sira/" + sC + "/iptal", { op_id: yeniOp(), beklenen: "isleniyor" }, e.O1)).status, 200, "iş C iptal edildi");
  const hamGoz4 = await e.db.prepare("SELECT sira_id, baslama FROM sira_goz WHERE yaghane_id = 1 AND goz_no = 4").first();
  esit(hamGoz4, { sira_id: sC, baslama: basC }, "iptalde sira_goz satırı silinmedi");
  esit(
    (await e.istek("GET", "/api/yaghane/gun", undefined, e.O1)).body.goz.atama,
    [
      { goz_no: 1, sira_id: sA },
      { goz_no: 2, sira_id: sA },
      { goz_no: 3, sira_id: sB },
    ],
    "iptal edilen iş C'nin 4. gözü boş sayılır"
  );

  // Bitince silme yazılmadan boşalma: İş A bitirilir
  e.ilerle(5 * DK);
  const bitA1 = await e.istek("POST", "/api/yaghane/sira/" + sA + "/bitti", { op_id: yeniOp() }, e.O1);
  esit(bitA1.status, 200, "iş A bitirildi");
  const hamA = (await e.db.prepare("SELECT goz_no, sira_id FROM sira_goz WHERE yaghane_id = 1 AND goz_no IN (1, 2) ORDER BY goz_no").all()).results;
  esit(hamA, [{ goz_no: 1, sira_id: sA }, { goz_no: 2, sira_id: sA }], "bitirde sira_goz satırları silinmedi");
  esit(
    (await e.istek("GET", "/api/yaghane/gun", undefined, e.O1)).body.goz.atama,
    [{ goz_no: 3, sira_id: sB }],
    "biten iş A'nın gözleri 1 ve 2 boşaldı"
  );

  // Bitirmeyi geri alınca (arada başkasına verilmediyse) gözlerin dönmesi
  e.ilerle(DK);
  const geriA1 = await e.istek("POST", "/api/yaghane/sira/" + sA + "/geri", {
    op_id: yeniOp(),
    beklenen: "bitti",
    bitis: bitA1.body.bitis,
    hizli: true,
  }, e.O1);
  esit(geriA1.status, 200, "iş A bitirmesi geri alındı");
  esit(
    (await e.istek("GET", "/api/yaghane/gun", undefined, e.O1)).body.goz.atama,
    [
      { goz_no: 1, sira_id: sA },
      { goz_no: 2, sira_id: sA },
      { goz_no: 3, sira_id: sB },
    ],
    "bitirme geri alınınca iş A'nın 1 ve 2 numaralı gözleri geri döndü"
  );

  // O göz bu arada başkasına verildiyse karışmaması:
  // İş A tekrar bitirilir → Göz 2 bu sırada zaten sürmekte olan İş B'ye verilir → İş A geri alınınca yalnız Göz 1'e döner, Göz 2 İş B'de kalır!
  e.ilerle(2 * DK);
  const bitA2 = await e.istek("POST", "/api/yaghane/sira/" + sA + "/bitti", { op_id: yeniOp() }, e.O1);
  esit(bitA2.status, 200, "iş A ikinci kez bitirildi");
  const degisB = await e.istek("PUT", "/api/yaghane/sira/" + sB + "/goz", {
    op_id: yeniOp(),
    baslama: basB,
    gozler: [2, 3],
  }, e.O1);
  esit(degisB.status, 200, "boşalan Göz 2 aktif olan İş B'ye verildi");

  e.ilerle(DK);
  const geriA2 = await e.istek("POST", "/api/yaghane/sira/" + sA + "/geri", {
    op_id: yeniOp(),
    beklenen: "bitti",
    bitis: bitA2.body.bitis,
    hizli: true,
  }, e.O1);
  esit(geriA2.status, 200, "iş A ikinci kez geri alındı");
  esit(
    (await e.istek("GET", "/api/yaghane/gun", undefined, e.O1)).body.goz.atama,
    [
      { goz_no: 1, sira_id: sA },
      { goz_no: 2, sira_id: sB },
      { goz_no: 3, sira_id: sB },
    ],
    "Göz 2 başkasına verildiği için İş B'de kaldı, İş A yalnız Göz 1'e döndü (karışmadı)"
  );

  // Başlatma geri alınıp yeniden başlatılırsa baslama değiştiği için eski göz kendiliğinden dönmez (boş kalır)
  e.ilerle(DK);
  esit((await e.istek("POST", "/api/yaghane/sira/" + sA + "/geri", { op_id: yeniOp(), beklenen: "isleniyor" }, e.O1)).status, 200, "iş A başlatması geri alındı (sıraya döndü)");
  e.ilerle(DK);
  esit((await e.istek("POST", "/api/yaghane/sira/" + sA + "/baslat", { op_id: yeniOp() }, e.H1)).status, 200, "iş A yeni başlama zamanıyla yeniden başlatıldı");
  esit(
    (await e.istek("GET", "/api/yaghane/gun", undefined, e.O1)).body.goz.atama,
    [
      { goz_no: 2, sira_id: sB },
      { goz_no: 3, sira_id: sB },
    ],
    "yeni başlama zamanı eski sira_goz.baslama ile eşleşmediği için Göz 1 boş kalır"
  );
}

// YD66 — aynı sıkımın dört cevabı, önbellek ve değişmeyen kuyruk.
for (const goc of [false, true]) {
  const e = await ortamKur({ goc });
  const ekle = () => e.istek("POST", "/api/yaghane/sira", { op_id: yeniOp(), kasa: 5, kg: 300 }, e.O1);
  const { id, token } = (await ekle()).body;
  const yol = "/api/yaghane/sira/" + id;
  await e.istek("POST", yol + "/baslat", { op_id: yeniOp() }, e.O1);
  await ekle();
  const gun = (etiket = "") => e.istek("GET", "/api/yaghane/gun", undefined, e.O1, { "If-None-Match": etiket });
  const ilk = (await gun()).body;
  const kapasite = ilk.ayar.kapasite_kg_saat;
  const { gosterilenGun } = await import(join(dir, "src/tahmin.mjs"));
  const eski = gosterilenGun(T0 + 300 / kapasite * 3600000, T0);
  const ayarla = veri => e.istek("PUT", "/api/yaghane/goz/ayar", veri, e.P1);
  const cache = await import(join(root, "web/sira/yaghane/js/gunOnbellek.js"));
  async function saatler(saat, ad) {
    const v = (await gun()).body;
    const patron = (await e.istek("GET", "/api/yaghane/kokpit", undefined, e.P1)).body;
    const kendi = "/api/sira/" + token;
    const durum = (await e.istek("GET", kendi)).body;
    const liste = (await e.istek("GET", kendi + "/liste")).body;
    esit([v.sira[0].tahmini, patron.sira[0].tahmini, durum.biter, liste.liste[0].saat], Array(4).fill(saat), ad);
    esit(patron.ozet.biter, v.ozet.biter, ad + " patron özeti");
    cache.gunOnbellekKaydet("test", v, e.zaman());
    const taze = cache.gunOtuzDortUygula("test", e.zaman() + DK);
    esit(taze.sira[0].tahmini, saat, ad + " 304 bitiş");
    esit(taze.sira[1].tahmini, v.sira[1].tahmini, ad + " 304 bekleyen");
    esit(taze.ozet, v.ozet, ad + " 304 özet");
    return v;
  }
  await saatler(eski, goc ? "kapalı" : "göç yok");
  if (!goc) {
    continue;
  }
  await ayarla({ acik: 1, sure_dk: 75 });
  const bos = await saatler("11:20", "gözsüz");
  esit(bos.sira[0].goz_bitis_ms, T0 + 75 * DK, "gözsüz ham bitiş");
  esit([bos.ozet.biter, bos.ozet.kuyruk_sonu, bos.sira[1].tahmini], ["11:30", ilk.ozet.biter, eski], "gözsüz panel ve kuyruk");
  const bosEtiketi = (await gun()).headers.get("etag");
  esit((await gun(bosEtiketi)).status, 304, "gözsüz 304");
  const etag = (await gun()).headers.get("etag");
  await e.istek("PUT", yol + "/goz", { op_id: yeniOp(), baslama: T0, gozler: [1] }, e.O1);
  const dolu = await gun(etag);
  esit(dolu.status, 200, "atama ETag değiştirir");
  const v = await saatler("11:20", "75 dk");
  esit([v.ozet.biter, v.ozet.kuyruk_sonu, v.sira[1].tahmini], ["11:30", ilk.ozet.biter, eski], "panel ve kuyruk ayrı");
  esit(v.sira[0].goz_bitis_ms, bos.sira[0].goz_bitis_ms, "sonradan göz seçimi bitişi korur");
  const etag2 = dolu.headers.get("etag");
  esit((await gun(etag2)).status, 304, "değişmeyen ETag");
  await ayarla({ sure_dk: 90 });
  esit((await gun(etag2)).status, 200, "süre ETag değiştirir");
  await saatler("11:30", "90 dk");
  const ara = durakla => e.istek("POST", "/api/yaghane/durakla", { durakla }, e.O1);
  await ara(true);
  e.ilerle(10 * DK);
  await saatler(null, "açık ara");
  await ara(false);
  await saatler("11:40", "birikmiş ara");
  await e.istek("PUT", yol + "/goz", { op_id: yeniOp(), baslama: T0, gozler: [] }, e.O1);
  await ara(true);
  e.ilerle(10 * DK);
  await saatler(null, "gözsüz açık ara");
  await ara(false);
  const devam = await saatler("11:50", "gözsüz birikmiş ara");
  esit(devam.goz.atama, [], "göz kaldırıldı");
  await e.istek("PUT", yol + "/goz", { op_id: yeniOp(), baslama: T0, gozler: [1] }, e.O1);
  await saatler("11:50", "aradan sonra göz atama");
  await ayarla({ acik: 0 });
  await saatler(gosterilenGun(T0 + 20 * DK + 300 / kapasite * 3600000, e.zaman()), "atama varken kapalı");
}

// YD68-A
{
  const e = await ortamKur();
  const yol = "/api/yaghane/";
  const gun = (etiket = "") => e.istek("GET", yol + "gun", undefined, e.O1, { "If-None-Match": etiket });
  async function olc(ad, gecmis, etiket = "") {
    const sql = [];
    const db = e.db.db;
    const hazirla = db.prepare;
    db.prepare = function (metin) {
      sql.push(metin);
      return hazirla.call(this, metin);
    };
    try {
      const r = await gun(etiket);
      esit(r.status, etiket ? 304 : 200, "ölçüm " + ad);
      esit(sql.filter(q => q.includes("goz_gecmis")).length, gecmis, "geçmiş sorgusu " + ad);
      console.log("YD68 /gun " + ad + " " + sql.length + " sorgu");
      return r;
    } finally {
      db.prepare = hazirla;
    }
  }
  const ayar = acik => e.istek("PUT", yol + "goz/ayar", { acik }, e.P1);
  const is = (id, tur, veri = {}) => e.istek("POST", yol + "sira/" + id + "/" + tur, { op_id: yeniOp(), ...veri }, e.O1);
  async function baslat(kg) {
    const r = await istekEkle(kg);
    esit((await is(r.id, "baslat")).status, 200, "başlat");
    return r;
  }
  async function istekEkle(kg) {
    return (await e.istek("POST", yol + "sira", { op_id: yeniOp(), kasa: 10, kg }, e.O1)).body;
  }
  const a = await baslat(1400);
  const b = await baslat(500);
  const ciftci = async () => (await e.istek("GET", "/api/sira/" + a.token)).body;
  const goz = (id, tur, goz_no, op_id = yeniOp(), kim = e.O1) =>
    e.istek("POST", yol + "sira/" + id + "/goz/" + tur, { op_id, goz_no, baslama: T0 }, kim);
  const ata = gozler => e.istek("PUT", yol + "sira/" + a.id + "/goz", { op_id: yeniOp(), baslama: T0, gozler }, e.O1);
  esit((await goz(a.id, "doldur", 1)).status, 503, "akış göçü eksik");
  async function cevaplar() {
    const { istek_bugun, ...panel } = (await gun()).body;
    return [panel, await ciftci(), (await e.istek("GET", "/api/sira/" + a.token + "/liste")).body];
  }

  await ayar(1);
  await ata([6]);
  const eskiGun = (await olc("göçsüz açık", 0)).body;
  esit(eskiGun.goz.atama, [{ goz_no: 6, sira_id: a.id }], "zs-103 ataması");
  check(!("asama" in eskiGun.sira[0]), "göçsüz aşama yok");
  await ayar(0);
  const kapali = await cevaplar();
  e.db.exec(readFileSync(join(dir, "goc-goz-akis.sql"), "utf8"));
  sutunOnbellegiSifirla();
  esit(await cevaplar(), kapali, "kapalı yanıt eşitliği (artan istek sayacı hariç)");
  await olc("kapalı", 0);
  esit((await goz(a.id, "doldur", 1)).status, 409, "kapalı");
  await ayar(1);
  const gecis = (await gun()).body;
  esit(gecis.goz.atama[0].dolum_ms, T0, "NULL saat başlangıcı kullanır");
  await ata([]);
  const ilk = await olc("açık iki iş", 1);
  esit([ilk.body.ozet.biter, (await ciftci()).asama], [null, "havuzda"], "bilinen saat yok");
  const etag = ilk.headers.get("etag");
  await olc("304", 0, etag);
  e.ilerle(DK);
  const op = yeniOp();
  const doldur = () => goz(a.id, "doldur", 1, op);
  esit((await doldur()).status, 200, "doldur");
  esit((await doldur()).body.tekrar, true, "tekrar");
  esit((await goz(a.id, "bosalt", 1, op)).status, 409, "başka işlemde aynı op");
  const eksik = await gun(etag);
  esit(eksik.status, 200, "dolum ETag");
  esit([eksik.body.sira[0].goz_plan, eksik.body.sira[0].goz_dolum, (await ciftci()).biter], [2, 1, null], "eksik");
  const ara = durakla => e.istek("POST", yol + "durakla", { durakla }, e.O1);
  e.ilerle(DK);
  await ara(true);
  e.ilerle(3 * DK);
  await ata([1, 2]);
  esit((await ciftci()).asama, "malaksorde", "arada aşama");
  esit((await gun()).body.goz.atama.map(x => x.bitis_ms), [null, null], "arada saat yok");
  e.ilerle(5 * DK);
  await ara(false);
  const tam = (await gun()).body;
  esit(tam.goz.atama.map(x => [x.dolum_ms, x.bitis_ms]), [[T0 + DK, T0 + 84 * DK], [T0 + 5 * DK, T0 + 85 * DK]], "PUT koruma ve ara");
  esit([tam.sira[0].goz_bitis_ms, (await ciftci()).biter], [T0 + 85 * DK, "11:30"], "tam");
  check(!JSON.stringify(await ciftci()).includes("goz"), "çiftçide göz yok");
  e.ilerle(DK);
  await ata([1, 2, 3]);
  const fazla = await gun();
  esit([fazla.body.sira[0].goz_dolum, fazla.body.sira[0].goz_bitis_ms], [3, T0 + 86 * DK], "aşılmış ve ara sonrası");
  esit((await goz(b.id, "bosalt", 1)).status, 409, "başkasının gözü boşaltılamaz");
  const bosaltmalar = await Promise.all([goz(a.id, "bosalt", 1), goz(a.id, "bosalt", 1)]);
  esit(bosaltmalar.map(x => x.status).sort(), [200, 409], "tek boşaltma");
  esit((await gun(fazla.headers.get("etag"))).status, 200, "boşalt ETag");
  esit((await goz(a.id, "geri", 1)).status, 200, "boşalt geri");
  esit((await gun()).body.goz.atama[0].dolum_ms, T0 + DK, "ilk saat");
  esit((await goz(a.id, "geri", 1)).status, 409, "geri iki kere olmaz");
  await goz(a.id, "bosalt", 1);
  esit((await goz(b.id, "doldur", 1)).status, 200, "başkasına dolum");
  esit((await goz(a.id, "geri", 1)).status, 409, "başkasına geçti");
  esit((await goz(b.id, "geri", 1)).status, 200, "dolum geri");
  esit((await goz(a.id, "geri", 1)).status, 409, "son işlem değil");
  await ata([2]);
  esit((await gun()).body.sira[0].goz_dolum, 2, "geri sayılmaz");
  const ayni = yeniOp();
  const tekrarlar = await Promise.all([goz(b.id, "doldur", 7, ayni), goz(b.id, "doldur", 7, ayni)]);
  esit(tekrarlar.map(x => x.status), [200, 200], "aynı işlemde yarış");
  esit(tekrarlar.filter(x => x.body.tekrar).length, 1, "bir kez yazıldı");
  const hatali = await ata([3, 7]);
  esit(hatali.status, 409, "dolu gözde toplu atama reddi");
  const kalan = (await gun()).body.goz.atama.filter(x => x.sira_id === a.id);
  esit(kalan.map(x => x.goz_no), [2], "çakışmada önceki atama korunur");
  const yaris = await Promise.all([goz(a.id, "doldur", 4), goz(b.id, "doldur", 4)]);
  esit(yaris.map(x => x.status).sort(), [200, 409], "tek kazanan");
  await e.istek("PUT", yol + "goz/ayar", { acik: 1 }, e.P2);
  esit((await goz(a.id, "doldur", 7, yeniOp(), e.O2)).status, 409, "başka fabrika");
  const bekleyen = await istekEkle(900);
  const acik = (await gun()).body;
  await ayar(0);
  const kapaliGun = (await gun()).body;
  const saat = v => v.sira.find(x => x.id === bekleyen.id).tahmini;
  esit([saat(acik), acik.ozet.kuyruk_sonu], [saat(kapaliGun), kapaliGun.ozet.biter], "bekleyen ve yeni müşteri saati");
  await is(bekleyen.id, "iptal");
  await ayar(1);
  const bit = await is(a.id, "bitti");
  await is(a.id, "geri", { beklenen: "bitti", bitis: bit.body.bitis, hizli: true });
  check((await gun()).body.goz.atama.some(x => x.goz_no === 2), "bitir geri");
  await goz(b.id, "doldur", 5);
  for (const [id, tur, no, neden] of [[a.id, "bitti", 2, "bitir"], [b.id, "iptal", 5, "iptal"]]) {
    const son = e.zaman();
    await is(id, tur);
    e.ilerle(DK);
    const yeni = await baslat(300);
    await is(yeni.id, "goz/doldur", { baslama: e.zaman(), goz_no: no });
    const kayit = await e.db.prepare("SELECT neden, kapanis_ms FROM goz_gecmis WHERE goz_no=? ORDER BY id DESC LIMIT 1").bind(no).first();
    esit(kayit, { neden, kapanis_ms: son }, "gecikmeli arşiv " + tur);
  }
  const donen = await baslat(400);
  await is(donen.id, "goz/doldur", { baslama: e.zaman(), goz_no: 8 });
  esit((await is(donen.id, "geri", { beklenen: "isleniyor" })).status, 200, "başlatmayı geri al");
  e.ilerle(DK);
  await is(donen.id, "baslat");
  const eski = await baslat(500);
  const baslama = e.zaman();
  esit((await is(eski.id, "goz/doldur", { baslama, goz_no: 8 })).status, 200, "eski başlangıç boş");
  const gecmis = await e.db.prepare("SELECT id FROM goz_gecmis WHERE goz_no=8").first();
  esit(gecmis, null, "geri alınan başlangıca geçmiş üretilmez");
  e.ilerle(31 * DK);
  esit((await is(eski.id, "goz/geri", { baslama, goz_no: 8 })).status, 409, "geri süresi");
  e.db.exec("UPDATE sira SET durum='bitti' WHERE durum='isleniyor'");
  esit((await olc("açık iş yok", 0)).body.goz.akis, true, "iş yokken de akış");
  e.db.exec("DELETE FROM sira WHERE id=" + a.id);
  esit(await e.db.prepare("SELECT id FROM goz_gecmis WHERE sira_id=?").bind(a.id).first(), null, "geçmiş temizliği");
}

// ================================================================ 5) YD70-B1 — Malaksörde "Yağa ver" adımı
{
  const e = await ortamKur();
  e.db.exec(readFileSync(join(dir, "goc-goz-akis.sql"), "utf8"));
  sutunOnbellegiSifirla();
  const { cihazIzinli } = await import(join(dir, "src/cihaz.mjs"));
  const cache = await import(join(root, "web/sira/yaghane/js/gunOnbellek.js"));
  const yol = "/api/yaghane/";
  const gun = (etiket = "", kim = e.O1) => e.istek("GET", yol + "gun", undefined, kim, etiket ? { "If-None-Match": etiket } : {});
  const ayar = (veri, kim = e.P1) => e.istek("PUT", yol + "goz/ayar", veri, kim);
  const is = (id, tur, veri = {}, kim = e.O1) => e.istek("POST", yol + "sira/" + id + "/" + tur, { op_id: yeniOp(), ...veri }, kim);
  const goz = (id, tur, goz_no, baslama, op_id = yeniOp(), kim = e.O1) =>
    e.istek("POST", yol + "sira/" + id + "/goz/" + tur, { op_id, goz_no, baslama }, kim);
  const ata = (id, baslama, gozler, kim = e.O1) =>
    e.istek("PUT", yol + "sira/" + id + "/goz", { op_id: yeniOp(), baslama, gozler }, kim);
  const ciftci = async (token) => (await e.istek("GET", "/api/sira/" + token)).body;

  async function sorguSay(cerez = e.O1) {
    const sql = [];
    const db = e.db.db;
    const hazirla = db.prepare;
    db.prepare = function (metin) {
      sql.push(metin);
      return hazirla.call(this, metin);
    };
    try {
      const r = await gun("", cerez);
      return { r, sayi: sql.length, sql };
    } finally {
      db.prepare = hazirla;
    }
  }

  await ayar({ acik: 1, adet: 8, hedef_kg: 700, en_cok_kg: 1000, sure_dk: 75 });
  await ayar({ acik: 1, adet: 8, hedef_kg: 700, en_cok_kg: 1000, sure_dk: 75 }, e.P2);

  const a = (await e.istek("POST", yol + "sira", { op_id: yeniOp(), kasa: 10, kg: 1400 }, e.O1)).body;
  const basA = e.zaman();
  await is(a.id, "baslat");
  await goz(a.id, "doldur", 1, basA);

  // 5a) Göç yok (goc-havuz.sql uygulanmamış)
  esit(await gocGozYagVar(e.db), false, "YD70-B1 göç yokken gocGozYagVar false");
  const yag503 = await goz(a.id, "yag", 1, basA);
  esit([yag503.status, yag503.body.hata], [503, "GOC_GEREKLI"], "göç yokken goz/yag 503 GOC_GEREKLI");
  const gunGocsuz = await sorguSay();
  check(!("yag" in gunGocsuz.r.body.goz), "göç yokken goz.yag alanı yok");
  check(!("yag_ms" in gunGocsuz.r.body.goz.atama[0]), "göç yokken goz.atama[].yag_ms yok");
  check(!gunGocsuz.sql.some(q => q.includes("yag_ms")), "göç yokken hiçbir sorgu yag_ms sütununa değinmez");
  check(!("yag_akiyor" in (await ciftci(a.token))), "göç yokken çiftçi cevabında yag_akiyor yok");
  esit((await goz(a.id, "bosalt", 1, basA)).status, 200, "göç yokken eski boşalt çalışır");
  esit((await goz(a.id, "geri", 1, basA)).status, 200, "göç yokken eski geri çalışır");

  // 5b) Yarım göç (yalnız sira_goz.yag_ms var; goz_gecmis.yag_ms yok)
  e.db.exec("ALTER TABLE sira_goz ADD COLUMN yag_ms INTEGER");
  sutunOnbellegiSifirla();
  esit(await gocGozYagVar(e.db), false, "yarım göçte (goz_gecmis.yag_ms eksik) gocGozYagVar false");
  esit((await goz(a.id, "yag", 1, basA)).status, 503, "yarım göçte goz/yag 503");
  const gunYarim = await sorguSay();
  check(!("yag" in gunYarim.r.body.goz), "yarım göçte goz.yag yok");
  check(!gunYarim.sql.some(q => q.includes("yag_ms")), "yarım göçte hiçbir sorgu yag_ms kullanmaz");
  esit((await goz(a.id, "bosalt", 1, basA)).status, 200, "yarım göçte eski boşalt bozulmaz");
  esit((await goz(a.id, "geri", 1, basA)).status, 200, "yarım göçte eski geri bozulmaz");

  // 5c) Yarım göç tersi (yalnız goz_gecmis.yag_ms var, sira_goz.yag_ms yok) + goc-havuz.sql doğrudan uygulaması
  {
    const eY = await ortamKur();
    eY.db.exec("ALTER TABLE sira DROP COLUMN dokuldu_ms");
    sutunOnbellegiSifirla();
    const eksik = await eY.istek("POST", yol + "sira/1/dokuldu", {}, eY.O1);
    esit(eksik.status, 503, "tek havuz sütunu yeterli değil");
    eY.db.exec("ALTER TABLE sira DROP COLUMN havuz_rev");
    eY.db.exec(readFileSync(join(dir, "goc-goz-akis.sql"), "utf8"));
    eY.db.exec("ALTER TABLE goz_gecmis ADD COLUMN yag_ms INTEGER");
    sutunOnbellegiSifirla();
    esit(await gocGozYagVar(eY.db), false, "yarım göçte (sira_goz.yag_ms eksik) gocGozYagVar false");

    const eTam = await ortamKur();
    eTam.db.exec("ALTER TABLE sira DROP COLUMN dokuldu_ms");
    eTam.db.exec("ALTER TABLE sira DROP COLUMN havuz_rev");
    eTam.db.exec(readFileSync(join(dir, "goc-goz-akis.sql"), "utf8"));
    eTam.db.exec(readFileSync(join(dir, "goc-havuz.sql"), "utf8"));
    sutunOnbellegiSifirla();
    esit(await gocGozYagVar(eTam.db), true, "goc-havuz.sql doğrudan uygulanınca gocGozYagVar true");
  }

  // 5d) Tam göç (goc-havuz.sql kalan satır)
  e.db.exec("ALTER TABLE goz_gecmis ADD COLUMN yag_ms INTEGER");
  sutunOnbellegiSifirla();
  esit(await gocGozYagVar(e.db), true, "tam göçte gocGozYagVar true");
  const gunTam = await sorguSay();
  esit(gunTam.r.body.goz.yag, true, "tam göçte goz.yag true");
  esit(gunTam.r.body.goz.atama[0].yag_ms, null, "dolum sonrası yag_ms null");
  esit(gunTam.sayi, gunGocsuz.sayi, "günlük okumada D1 sorgu sayısı artmaz (" + gunTam.sayi + " === " + gunGocsuz.sayi + ")");

  // 5e) Cihaz rol izinleri ve destek yasağı
  const yagYol = "/api/yaghane/sira/" + a.id + "/goz/yag";
  for (const rol of ["ofis", "havuz", "dolum", "kantar", "tv"]) {
    for (const son of ["dokuldu", "dokuldu/geri"]) {
      esit(cihazIzinli(rol, yol + "sira/" + a.id + "/" + son, "POST"), ["ofis", "havuz"].includes(rol), rol + son);
    }
    esit(cihazIzinli(rol, yagYol, "POST"), rol === "ofis" || rol === "havuz", "cihazIzinli " + rol + " goz/yag");
  }
  await e.istek("PUT", yol + "ayar", { destek_izni: 1 }, e.P1);
  const kg = await e.istek("POST", "/api/destek/giris", { anahtar: DESTEK_ANAHTAR });
  const destekCerez = (await e.istek("POST", "/api/destek/yaghane/1/oturum", {}, kg.cookie)).cookie;
  const dYag = await goz(a.id, "yag", 1, basA, yeniOp(), destekCerez);
  esit([dYag.status, dYag.body.hata], [403, "DESTEK_YASAK"], "destek oturumu goz/yag 403 DESTEK_YASAK");
  esit((await goz(a.id, "yag", 1, basA, yeniOp(), e.O2)).status, 409, "başka fabrika goz/yag 409");
  esit((await goz(a.id, "yag", 5, basA)).status, 409, "boş göze goz/yag 409");

  const havuzYol = yol + "sira/" + a.id + "/dokuldu";
  const isaret = { op_id: yeniOp(), baslama: basA, havuz_rev: 1 };
  const dok = (v, kim = e.H1) => e.istek("POST", havuzYol, v, kim);
  esit((await dok(isaret, destekCerez)).status, 403, "destek işaretleyemez");
  esit((await dok(isaret, e.O2)).status, 409, "başka fabrika işaretleyemez");
  const rakip = { ...isaret, op_id: yeniOp() };
  const yaris = await Promise.all([dok(isaret), dok(rakip, e.O1)]);
  esit(yaris.map(r => r.status).sort(), [200, 409], "iki cihaz tek işaret");
  const dokKazanan = yaris[0].status === 200 ? isaret : rakip;
  const tekrarDok = await dok(dokKazanan);
  esit([tekrarDok.body.tekrar, tekrarDok.body.havuz_rev], [true, 2], "kayıp yanıt tekrar");
  esit((await dok({ ...dokKazanan, havuz_rev: 2 })).status, 409, "aynı op farklı içerik");
  esit((await gun()).body.sira.find(s => s.id === a.id).dokuldu_ms, e.zaman(), "işaret gün satırında");

  // 5f) İki cihaz aynı anda yağa ver, op_id tekrarı, farklı içerikle aynı op_id, yanıt kaybı
  const b = (await e.istek("POST", yol + "sira", { op_id: yeniOp(), kasa: 6, kg: 600 }, e.O1)).body;
  const basB = e.zaman();
  await is(b.id, "baslat");
  await goz(a.id, "doldur", 3, basA);
  await goz(b.id, "doldur", 2, basB);

  const oncekiGun = (await gun()).body;
  const oncekiA = oncekiGun.sira.find(x => x.id === a.id);
  const oncekiCiftciA = await ciftci(a.token);
  const oncekiCiftciB = await ciftci(b.token);
  esit([oncekiCiftciA.yag_akiyor, oncekiCiftciB.yag_akiyor], [false, false], "yağa vermeden önce iki çiftçi de yag_akiyor false");

  e.ilerle(2 * DK);
  const yagOpA = yeniOp();
  const yagOpB = yeniOp();
  const [r1, r2] = await Promise.all([
    goz(a.id, "yag", 1, basA, yagOpA, e.O1),
    goz(b.id, "yag", 2, basB, yagOpB, e.H1),
  ]);
  const kazanan = r1.status === 200 ? { r: r1, gozNo: 1, sira: a, bas: basA, op: yagOpA } : { r: r2, gozNo: 2, sira: b, bas: basB, op: yagOpB };
  const kaybeden = r1.status === 200 ? { r: r2, gozNo: 2, sira: b, bas: basB, op: yagOpB } : { r: r1, gozNo: 1, sira: a, bas: basA, op: yagOpA };
  esit([kazanan.r.status, kaybeden.r.status], [200, 409], "eşzamanlı iki yağa ver: biri 200 biri 409");
  esit(kaybeden.r.body.hata, "YAG_DOLU", "kaybeden 409 YAG_DOLU alır");
  esit(kaybeden.r.body.dolu_goz_no, kazanan.gozNo, "kaybeden dolu göz numarasını alır");

  // Aynı op_id tekrarı (yanıt kaybı) ve farklı içerikle aynı op_id
  const tekrarKazanan = await goz(kazanan.sira.id, "yag", kazanan.gozNo, kazanan.bas, kazanan.op, e.O1);
  esit([tekrarKazanan.status, tekrarKazanan.body.tekrar, tekrarKazanan.body.islem], [200, true, "yag"], "aynı op_id tekrarı 200 tekrar:true");
  const tekrarKaybeden = await goz(kaybeden.sira.id, "yag", kaybeden.gozNo, kaybeden.bas, kaybeden.op, e.H1);
  esit([tekrarKaybeden.status, tekrarKaybeden.body.hata, tekrarKaybeden.body.dolu_goz_no, tekrarKaybeden.body.tekrar], [409, "YAG_DOLU", kazanan.gozNo, true], "409 YAG_DOLU op_id tekrarı aynı cevabı döner");
  esit((await goz(kazanan.sira.id, "yag", 3, kazanan.bas, kazanan.op)).status, 409, "farklı gözle aynı op_id 409");
  esit((await goz(kazanan.sira.id, "bosalt", kazanan.gozNo, kazanan.bas, kazanan.op)).status, 409, "farklı işlemle aynı op_id 409");
  esit((await goz(kaybeden.sira.id, "yag", kazanan.gozNo, kazanan.bas, kazanan.op)).status, 409, "farklı sırayla aynı op_id 409");
  // Aynı gözde farklı op_id ile ikinci yağa ver de 409 YAG_DOLU
  const ayniGozTekrar = await goz(kazanan.sira.id, "yag", kazanan.gozNo, kazanan.bas);
  esit([ayniGozTekrar.status, ayniGozTekrar.body.hata, ayniGozTekrar.body.dolu_goz_no], [409, "YAG_DOLU", kazanan.gozNo], "aynı göze ikinci yağa ver 409 YAG_DOLU");

  // 5g) Göz sayımı, plan ve bitiş saati yağa verme öncesi ve sonrası AYNI kalır
  const sonrakiGun = (await gun()).body;
  const sonrakiA = sonrakiGun.sira.find(x => x.id === a.id);
  esit(
    [sonrakiA.goz_plan, sonrakiA.goz_dolum, sonrakiA.goz_bitis_ms, sonrakiA.tahmini, sonrakiGun.ozet.biter, sonrakiGun.ozet.kuyruk_sonu],
    [oncekiA.goz_plan, oncekiA.goz_dolum, oncekiA.goz_bitis_ms, oncekiA.tahmini, oncekiGun.ozet.biter, oncekiGun.ozet.kuyruk_sonu],
    "yağa verme göz sayımı, plan ve bitiş saatini değiştirmez"
  );

  // Çiftçi takip: yalnız kendi gözü yağa gidende true; göz no yok
  const cA = await ciftci(a.token);
  const cB = await ciftci(b.token);
  esit([cA.yag_akiyor, cB.yag_akiyor], [kazanan.sira.id === a.id, kazanan.sira.id === b.id], "çiftçi yag_akiyor yalnız kendi gözünde true");
  esit(cA.biter, oncekiCiftciA.biter, "çiftçi bitiş saati yağa verme sonrası değişmez");
  check(!JSON.stringify(cA).includes("goz") && !JSON.stringify(cB).includes("goz"), "çiftçi yanıtında göz no yok");

  // 5h) yağa ver -> geri -> geri (yalnız yag_ms temizlenir, ikinci geri dolumu silmez)
  const kazananAtama = sonrakiGun.goz.atama.find(x => x.goz_no === kazanan.gozNo);
  check(Number.isFinite(kazananAtama.yag_ms), "yağa verilen gözde yag_ms sayısal");
  const geri1 = await goz(kazanan.sira.id, "geri", kazanan.gozNo, kazanan.bas);
  esit(geri1.status, 200, "yağa ver -> 1. geri 200");
  const geri1Atama = (await gun()).body.goz.atama.find(x => x.goz_no === kazanan.gozNo);
  esit([geri1Atama.dolum_ms, geri1Atama.yag_ms], [kazananAtama.dolum_ms, null], "1. geri yalnız yag_ms temizler, dolum_ms kalır");
  const geri2 = await goz(kazanan.sira.id, "geri", kazanan.gozNo, kazanan.bas);
  esit(geri2.status, 409, "yağa ver -> geri -> 2. geri 409 (çift dokunuş dolumu silmez)");
  check((await gun()).body.goz.atama.some(x => x.goz_no === kazanan.gozNo), "2. geri sonrası dolum hâlâ durur");

  // 5i) 30 dakika sınırı: dolum 75 dk önce olsa bile yeni yag 1 dk önceyse geri alınabilir; yag 31 dk önceyse alınamaz
  e.ilerle(75 * DK);
  esit((await goz(a.id, "yag", 1, basA)).status, 200, "75 dk sonra Göz 1 yağa verildi");
  e.ilerle(DK);
  esit((await goz(a.id, "geri", 1, basA)).status, 200, "dolum 76 dk önce ama yag 1 dk önce -> geri alınabilir");
  esit((await goz(a.id, "yag", 1, basA)).status, 200, "Göz 1 yeniden yağa verildi");
  e.ilerle(31 * DK);
  esit((await goz(a.id, "geri", 1, basA)).status, 409, "yag 31 dk önce -> 30 dk sınırı 409");

  // 5j) PUT goz: dokunulmayan gözün yag_ms'si korunur, yeni göz yag_ms boş başlar
  const yagMs1 = (await gun()).body.goz.atama.find(x => x.goz_no === 1).yag_ms;
  esit((await ata(a.id, basA, [1, 3, 4])).status, 200, "PUT goz yeni göz 4 ekledi");
  const putSonra = (await gun()).body.goz.atama;
  esit(putSonra.find(x => x.goz_no === 1).yag_ms, yagMs1, "PUT goz dokunulmayan göz 1 yag_ms korur");
  esit(putSonra.find(x => x.goz_no === 4).yag_ms, null, "PUT goz yeni göz 4 yag_ms boş başlar");

  // 5k) yağa ver -> boşalt -> geri (arada kimse yokken yag_ms dahil döner; başka göz yağa gitmişken yag_ms'siz döner)
  esit((await goz(a.id, "bosalt", 1, basA)).status, 200, "yağa giden göz boşaltılır");
  const gecmis1 = await e.db.prepare("SELECT neden, yag_ms FROM goz_gecmis WHERE yaghane_id=1 AND goz_no=1 ORDER BY id DESC LIMIT 1").first();
  esit(gecmis1, { neden: "bosaldi", yag_ms: yagMs1 }, "boşaltma geçmişe yag_ms de yazar");
  esit((await goz(a.id, "geri", 1, basA)).status, 200, "boşaltma geri alındı (başka yağ yok)");
  esit((await gun()).body.goz.atama.find(x => x.goz_no === 1).yag_ms, yagMs1, "boşaltma geri alınınca yag_ms dahil döner");

  // Aynı müşterinin iki gözü art arda gidebilir (Göz 1 boşalt -> Göz 3 yağa ver)
  esit((await goz(a.id, "bosalt", 1, basA)).status, 200, "Göz 1 yeniden boşaldı");
  esit((await goz(a.id, "yag", 3, basA)).status, 200, "aynı müşterinin 3. gözü art arda yağa gider");
  // Göz 3 yağa giderken Göz 1'in boşaltması geri alınırsa Göz 1 yag_ms'siz döner!
  esit((await goz(a.id, "geri", 1, basA)).status, 200, "arada başka göz yağa gitmişken boşaltma geri alınır");
  const donusAtama = (await gun()).body.goz.atama;
  esit(donusAtama.find(x => x.goz_no === 1).yag_ms, null, "arada başka göz yağa gidiyorsa Göz 1 yag_ms'siz döner");
  check(donusAtama.find(x => x.goz_no === 3).yag_ms != null, "Göz 3 yağa gitmeye devam eder");

  // 5l) 304 zinciri ve duraklama
  const gEtag1 = await gun();
  const etag1 = gEtag1.headers.get("etag");
  esit((await gun(etag1)).status, 304, "yağ akarken değişmeyen ETag 304");
  cache.gunOnbellekKaydet(etag1, gEtag1.body, e.zaman());
  const taze304 = cache.gunOtuzDortUygula(etag1, e.zaman() + 2 * DK);
  esit(taze304.goz.yag, true, "304 sonrası goz.yag korunur");
  esit(taze304.goz.atama.find(x => x.goz_no === 3).yag_ms, donusAtama.find(x => x.goz_no === 3).yag_ms, "304 sonrası yag_ms korunur");
  await e.istek("POST", yol + "durakla", { durakla: true }, e.O1);
  const gDurak = await gun(etag1);
  esit(gDurak.status, 200, "duraklama ETag yeniler");
  esit(gDurak.body.goz.atama.find(x => x.goz_no === 3).bitis_ms, null, "duraklamada bitis_ms null");
  check(gDurak.body.goz.atama.find(x => x.goz_no === 3).yag_ms != null, "duraklamada yag_ms korunur");
  await e.istek("POST", yol + "durakla", { durakla: false }, e.O1);

  // 5m) Yağa giderken bitirme, iptal ve başlatmayı geri alma: dekantör boş sayılmalı
  const tYag3 = (await gun()).body.goz.atama.find(x => x.goz_no === 3).yag_ms;
  esit((await is(a.id, "bitti")).status, 200, "yağa giderken iş A bitirilir");
  esit((await goz(b.id, "yag", 2, basB)).status, 200, "bitmiş işin eski satırı yeni yağa vermeyi engellemez");
  // Bitmiş işin göz 3'ü yeni dolumla dolunca yag_ms geçmişe arşivlenir ve yeni dolum yag_ms=null başlar
  esit((await goz(b.id, "doldur", 3, basB)).status, 200, "biten işin eski gözü yeniden dolar");
  const arsiv3 = await e.db.prepare("SELECT neden, yag_ms FROM goz_gecmis WHERE yaghane_id=1 AND goz_no=3 ORDER BY id DESC LIMIT 1").first();
  esit(arsiv3, { neden: "bitir", yag_ms: tYag3 }, "gecikmeli bitir arşivinde yag_ms korunur");
  esit((await gun()).body.goz.atama.find(x => x.goz_no === 3).yag_ms, null, "yeni dolumda yag_ms boş başlar");

  // İptal: Göz 2 (iş B) yağa giderken iş B iptal edilir -> yeni iş C yağa verebilir
  const c = (await e.istek("POST", yol + "sira", { op_id: yeniOp(), kasa: 5, kg: 500 }, e.O1)).body;
  const basC = e.zaman();
  await is(c.id, "baslat");
  await goz(c.id, "doldur", 5, basC);
  const iptalIsaret = await is(b.id, "dokuldu", { baslama: basB, havuz_rev: 1 });
  esit(iptalIsaret.status, 200, "iptal öncesi işaret");
  esit((await is(b.id, "iptal", { beklenen: "isleniyor" })).status, 200, "yağa giderken iş B iptal edilir");
  const iptalGeri = await is(b.id, "dokuldu/geri", {
    baslama: basB, havuz_rev: 2, dokuldu_ms: iptalIsaret.body.dokuldu_ms,
  });
  esit(iptalGeri.status, 409, "iptalde işaret geri alınamaz");
  esit((await goz(c.id, "yag", 5, basC)).status, 200, "iptal edilen işin eski satırı yeni yağa vermeyi engellemez");

  // Başlatmayı geri alma: Göz 5 (iş C) yağa giderken iş C başlatması geri alınır -> iş D yağa verebilir
  const dIs = (await e.istek("POST", yol + "sira", { op_id: yeniOp(), kasa: 5, kg: 500 }, e.O1)).body;
  const basD = e.zaman();
  await is(dIs.id, "baslat");
  await goz(dIs.id, "doldur", 6, basD);
  esit((await is(c.id, "geri", { beklenen: "isleniyor" })).status, 200, "yağa giderken iş C başlatması geri alınır");
  esit((await goz(dIs.id, "yag", 6, basD)).status, 200, "başlatması geri alınan işin eski satırı yeni yağa vermeyi engellemez");

  // 5n) Gün devri: 05:00 TR sınırı geçilince ETag yenilenir, yeni günde aktif yağa giden göz yag_ms ile sürer
  const devirOnce = await gun();
  const devirGun = devirOnce.body.gun;
  const devirEtag = devirOnce.headers.get("etag");
  const yagMs6 = devirOnce.body.goz.atama.find(x => x.goz_no === 6).yag_ms;
  e.ilerle(24 * 60 * DK);
  const devirSonra = await gun(devirEtag);
  esit(devirSonra.status, 200, "gün devrinde eski ETag 304 değil 200 döner");
  check(devirSonra.body.gun !== devirGun, "gün devri yeni güne geçti");
  esit(devirSonra.body.goz.atama.find(x => x.goz_no === 6).yag_ms, yagMs6, "gün devrinde yağa giden göz yag_ms ile sürer");
}

{
  const e = await ortamKur();
  const yol = "/api/yaghane/";
  const post = (son, veri = {}) => e.istek("POST", yol + son, { op_id: yeniOp(), ...veri }, e.O1);
  const gun = (etiket = "") => e.istek("GET", yol + "gun", undefined, e.O1, { "If-None-Match": etiket });
  await e.istek("PUT", yol + "ayar", { kantar_acik: 1 }, e.P1);
  e.db.exec(readFileSync(join(dir, "goc-goz-akis.sql"), "utf8"));
  sutunOnbellegiSifirla();
  await e.istek("PUT", yol + "goz/ayar", { acik: 1, adet: 4, hedef_kg: 700, en_cok_kg: 1000 }, e.P1);
  const a = (await post("sira", { kasa: 10, brut_kg: 1200 })).body;
  const is = (son, veri) => post("sira/" + a.id + "/" + son, veri);
  await is("baslat");
  const baslama = e.zaman();
  const dok = havuz_rev => is("dokuldu", { baslama, havuz_rev });
  const geri = r => is("dokuldu/geri", { baslama, havuz_rev: r.havuz_rev, dokuldu_ms: r.dokuldu_ms });
  const ilk = await gun();
  const etag = ilk.headers.get("etag");
  esit((await gun(etag)).status, 304, "işaret öncesi 304");
  await dok(1);
  const ikinci = await gun(etag);
  esit(ikinci.status, 200, "işaret sonrası 200");
  const yeni = ikinci.headers.get("etag");
  esit((await gun(yeni)).status, 304, "işaretten sonra 304");
  const goz = (tur, goz_no) => is("goz/" + tur, { baslama, goz_no });
  await goz("doldur", 1);
  await goz("bosalt", 1);
  await goz("doldur", 2);
  const bekleyenGun = await gun();
  const bekle = bekleyenGun.body;
  const daraEtiket = bekleyenGun.headers.get("etag");
  esit((await gun(daraEtiket)).status, 304, "daradan hemen önce 304");
  const islenen = bekle.sira.find(s => s.id === a.id);
  esit([islenen.goz_plan, islenen.goz_dolum, islenen.tahmini, bekle.ozet.biter], [null, 2, null, null], "darasız plansız");
  const takip = async (ek = "") => (await e.istek("GET", "/api/sira/" + a.token + ek)).body;
  const kendi = await takip();
  esit([kendi.brut_kg, kendi.biter], [1200, null], "kendi takibinde brüt ve belirsiz bitiş");
  check(!/"(kg|brut_kg|dara_kg)":/.test(JSON.stringify(await takip("/liste"))), "maskeli listede kilo yok");
  const tart = () => is("tartim", { beklenen_brut_kg: 1200, dara_kg: 200 });
  const tartimlar = await Promise.all([tart(), tart()]);
  esit(tartimlar.map(r => r.status).sort(), [200, 409], "aynı anda iki dara");
  const net = await gun(daraEtiket);
  esit(net.status, 200, "dara sonrası 200");
  const kesin = net.body.sira.find(s => s.id === a.id);
  esit([kesin.goz_plan, kesin.goz_dolum], [1, 2], "plan küçülünce fazla dolum korunur");
  esit(net.body.goz.atama, bekle.goz.atama, "göz saatleri değişmedi");
  check(kesin.tahmini && !("brut_kg" in await takip()), "net gelince saat döner");
  await is("geri", { beklenen: "isleniyor" });
  await is("baslat");
  const satir = (await gun()).body.sira.find(s => s.id === a.id);
  esit([satir.havuz_rev, satir.dokuldu_ms], [4, null], "geri ve yeniden başlatma");
  const isaret = (await dok(4)).body;
  e.ilerle(30 * DK);
  esit((await geri(isaret)).status, 200, "tam 30 dakika");
  const son = (await dok(6)).body;
  await is("bitti");
  esit((await geri(son)).status, 200, "bitmiş teslim edilmemiş");
  esit((await dok(8)).status, 409, "bitmiş işaretlenemez");
  await is("geri", { beklenen: "bitti" });
  const gec = (await dok(8)).body;
  e.ilerle(30 * DK + 1);
  esit((await geri(gec)).status, 409, "30 dakika sonrası");
  for (const isaretli of [false, true]) {
    const x = (await post("sira", { kasa: 10, kg: 500 })).body;
    const yap = (son, veri) => post("sira/" + x.id + "/" + son, veri);
    await yap("baslat");
    const bas = e.zaman();
    if (isaretli) {
      esit((await yap("dokuldu", { baslama: bas, havuz_rev: 1 })).status, 200, "teslim öncesi işaret");
    }
    await yap("bitti", { yag_kg: 50 });
    esit((await yap("teslim")).status, 200, "işaret zorunlu olmadan teslim");
    if (isaretli) {
      const r = await yap("dokuldu/geri", { baslama: bas, havuz_rev: 2, dokuldu_ms: bas });
      esit(r.status, 409, "teslimden sonra geri alınamaz");
    }
  }
}

console.log((bad ? "FAIL " + bad + "/" : "PASS ") + (n - bad) + "/" + n + " YD65–70B1 makine göz ataması (sunucu)");
process.exit(bad ? 1 : 0);
