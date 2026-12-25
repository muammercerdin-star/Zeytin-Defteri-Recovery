// T5 sunucu testleri: 503 GOC_GEREKLI, kasa_acik=0 ve havuzcu/patron yetkileri, T3a teslimde otomatik HAK/EMANET/ambalaj
// hareketleri, op_id tekrarında tek kayıt, 30 dk teslim geri almada stok/emanet/ambalaj geri alımı, emanet teslim çıkışı
// ve bakiye koruması, tank >%90 ve ambalaj eşik altı için günde bir kez STOK_UYARI ve içeriksiz FCM.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";
import { gocsuzYap } from "./gocsuz.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const { handle } = await import(join(dir, "worker.js"));
const pb = await import(join(dir, "src/patron_bildirim.mjs"));
const { sutunOnbellegiSifirla } = await import(join(dir, "src/sema.mjs"));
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

const T = Date.parse("2026-12-06T07:00:00Z"); // 10:00 Türkiye
const SITE = "https://sira.zeytindefteri.tr";
const TUZ = "test-gizli-tuz-0123456789abcdef0123456789";

const db = new D1();
db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
gocsuzYap(db);
for (const dosya of ["goc-patron.sql", "goc-olay.sql", "goc-olay-kod.sql", "goc-cari.sql", "goc-kasa.sql", "goc-sms.sql", "goc-bakim.sql"]) {
  db.exec(readFileSync(join(dir, dosya), "utf8"));
}
sutunOnbellegiSifirla();

const a1 = tohum.argumanlar(["--fabrika", "[FABRİKA]", "--kisa", "ortahan", "--ofis", "ofis1", "--havuzcu", "havuz1", "--tekrar", "2000"]);
db.exec(await tohum.tohumSql(a1, { ofis: "ofis-sifresi-1", havuzcu: "havuz-sifresi-1" }, T));
const a2 = tohum.argumanlar(["--fabrika", "[İKİNCİ]", "--kisa", "ikinci", "--ofis", "ofis2", "--havuzcu", "havuz2", "--tekrar", "2000"]);
db.exec(await tohum.tohumSql(a2, { ofis: "ofis-sifresi-2", havuzcu: "havuz-sifresi-2" }, T));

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
const fenv = {
  DB: db,
  GIZLI_TUZ: TUZ,
  SITE_ORIGIN: SITE,
  FCM_SERVIS_HESABI: JSON.stringify({ client_email: "svc@proj.iam.gserviceaccount.com", private_key: pem, project_id: "zeytin-proj" }),
};

const fcmCagrilar = [];
globalThis.fetch = async (url, opt) => {
  if (url === "https://oauth2.googleapis.com/token") {
    return new Response(JSON.stringify({ access_token: "tok-123", expires_in: 3600 }), { status: 200 });
  }
  if (typeof url === "string" && url.includes("fcm.googleapis.com")) {
    fcmCagrilar.push(JSON.parse(opt.body).message);
    return new Response(JSON.stringify({ name: "projects/zeytin-proj/messages/1" }), { status: 200 });
  }
  throw new Error("beklenmeyen istek: " + url);
};

let simdi = T;
let opSay = 0;
function op(ek) {
  opSay++;
  return "op-stok-" + (ek || "x") + "-" + opSay;
}
function sahteSifreli(etiket) {
  return "1." + etiket.replace(/[^A-Za-z0-9_-]/g, "_") + "_".padEnd(42, "z");
}

async function giris(ad, sifre) {
  const r = await handle(new Request(SITE + "/api/yaghane/giris", {
    method: "POST",
    headers: { "CF-Connecting-IP": "198.51.100.1", Origin: SITE, "Content-Type": "application/json" },
    body: JSON.stringify({ kullanici_adi: ad, sifre }),
  }), fenv, null, simdi);
  return { Cookie: (r.headers.get("set-cookie") || "").split(";")[0], Origin: SITE };
}

async function istek(yontem, yol, govde, B) {
  const bekleyen = [];
  const headers = { "CF-Connecting-IP": "198.51.100.2", ...(B || {}) };
  const init = { method: yontem, headers };
  if (govde !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(govde);
  }
  const res = await handle(new Request(SITE + yol, init), fenv, { waitUntil(p) { bekleyen.push(p); } }, simdi);
  await Promise.allSettled(bekleyen);
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

async function bitmisSiraAc(kg, yagLt, oturum) {
  const m = await istek("POST", "/api/yaghane/sira", { op_id: op("sira"), kasa: 10, kg }, oturum);
  const sid = m.body.id;
  await istek("POST", "/api/yaghane/sira/" + sid + "/baslat", { op_id: op("bas") }, oturum);
  await istek("POST", "/api/yaghane/sira/" + sid + "/bitti", { op_id: op("bit"), yag_kg: yagLt }, oturum);
  return sid;
}

const O = await giris("ofis1", "ofis-sifresi-1");
const H = await giris("havuz1", "havuz-sifresi-1");
const O2 = await giris("ofis2", "ofis-sifresi-2");

check((await istek("POST", "/api/yaghane/kullanicilar", { kullanici_adi: "patron1", rol: "patron", sifre: "patron-sifre-1" }, O)).status === 201, "patron eklendi");
const P = await giris("patron1", "patron-sifre-1");
esit((await istek("POST", "/api/yaghane/patron/cihaz", { fcm: "patronfcmst:" + "s".repeat(148), gece: 1 }, P)).status, 200, "patron cihazı kaydedildi");

// ---------------------------------------------------------------- 1) goc-stok.sql uygulanmamışken (503 GOC_GEREKLI + eski teslim bozulmaz)
{
  await istek("PUT", "/api/yaghane/ayar", { kasa_acik: 1, ucret_kg: 5, hak_orani: 10 }, O);
  const g = await istek("GET", "/api/yaghane/gun", undefined, O);
  esit([g.status, g.body.ayar.kasa_acik, g.body.ayar.stok_acik], [200, true, false], "göç yokken /gun stok_acik false");

  for (const yol of ["/api/yaghane/depo", "/api/yaghane/ambalaj", "/api/yaghane/pirina"]) {
    const rGet = await istek("GET", yol, undefined, O);
    esit([rGet.status, rGet.body.hata], [503, "GOC_GEREKLI"], "göç yokken GET " + yol + " 503 GOC_GEREKLI");
    const rPost = await istek("POST", yol, {}, O);
    esit([rPost.status, rPost.body.hata], [503, "GOC_GEREKLI"], "göç yokken POST " + yol + " 503 GOC_GEREKLI");
  }

  const u = await istek("POST", "/api/yaghane/uretici", { op_id: op("ur"), veri_sifreli: sahteSifreli("uretici1") }, O);
  check(u.status === 201, "göç yokken üretici eklenir");
  const sid = await bitmisSiraAc(500, 100, O);
  const cOp = op("c");
  const ts = await istek("POST", "/api/yaghane/sira/" + sid + "/teslim", {
    op_id: op("ts"),
    uretici_id: u.body.uretici.id,
    hareketler: [{ op_id: cOp, veri_sifreli: sahteSifreli("sikim"), tahsilat: false }],
    kasa: [],
    stok: { hak_lt: 10, emanet_lt: 20, teneke16: 2 },
  }, O);
  esit(ts.status, 200, "göç yokken kasalı teslim eski davranışla 200 döner");
}

// ---------------------------------------------------------------- 2) goc-stok.sql uygulanır; kasa_acik=0 ve yetki denetimleri
db.exec(readFileSync(join(dir, "goc-stok.sql"), "utf8"));
sutunOnbellegiSifirla();

{
  await istek("PUT", "/api/yaghane/ayar", { kasa_acik: 0 }, O);
  const g = await istek("GET", "/api/yaghane/gun", undefined, O);
  esit([g.status, g.body.ayar.kasa_acik, g.body.ayar.stok_acik], [200, false, false], "kasa_acik=0 iken stok_acik false");

  esit((await istek("POST", "/api/yaghane/depo", { islem: "tank_ekle", ad: "Hak 1", tur: "HAK", kapasite_lt: 1000 }, O)).status, 409, "kasa_acik=0 iken POST /depo 409");
  esit((await istek("POST", "/api/yaghane/ambalaj", { op_id: op("a"), tur: "TENEKE16", yon: "GIRIS", adet: 10 }, O)).status, 409, "kasa_acik=0 iken POST /ambalaj 409");
  esit((await istek("POST", "/api/yaghane/pirina", { ton: 2.5 }, O)).status, 409, "kasa_acik=0 iken POST /pirina 409");

  // kasa_acik=0 iken gövdesiz teslim birebir eski davranışla çalışır
  const sidKapali = await bitmisSiraAc(300, 60, O);
  esit((await istek("POST", "/api/yaghane/sira/" + sidKapali + "/teslim", { op_id: op("ts0") }, O)).status, 200, "kasa_acik=0 iken gövdesiz teslim çalışır");

  // Havuzcu 403
  for (const yol of ["/api/yaghane/depo", "/api/yaghane/ambalaj", "/api/yaghane/pirina"]) {
    esit((await istek("GET", yol, undefined, H)).status, 403, "havuzcu GET " + yol + " 403");
    esit((await istek("POST", yol, {}, H)).status, 403, "havuzcu POST " + yol + " 403");
  }
}

// ---------------------------------------------------------------- 3) Tanklar, ambalaj, pirina ve patron salt okunur GET
await istek("PUT", "/api/yaghane/ayar", { kasa_acik: 1, ucret_kg: 5, hak_orani: 10 }, O);
esit((await istek("GET", "/api/yaghane/gun", undefined, O)).body.ayar.stok_acik, true, "kasa_acik=1 ve göç varken stok_acik true");

const tHak = await istek("POST", "/api/yaghane/depo", { islem: "tank_ekle", ad: "Hak Tankı 1", tur: "HAK", kapasite_lt: 1000 }, O);
const tAlim = await istek("POST", "/api/yaghane/depo", { islem: "tank_ekle", ad: "Alım Tankı", tur: "ALIM", kapasite_lt: 1000 }, O);
const tEmanet = await istek("POST", "/api/yaghane/depo", { islem: "tank_ekle", ad: "Emanet Tankı", tur: "EMANET", kapasite_lt: 2000 }, O);
esit([tHak.status, tAlim.status, tEmanet.status], [201, 201, 201], "HAK, ALIM ve EMANET tankları eklendi");

// Gizlilik denetimi: düz açıklama, fiyat ya da telefon reddedilir
esit((await istek("POST", "/api/yaghane/depo", { op_id: op("duz"), tank_id: tAlim.body.tank.id, yon: "GIRIS", lt: 10, sebep: "düz metin" }, O)).status, 400, "düz sebep reddedilir");
esit((await istek("POST", "/api/yaghane/ambalaj", { op_id: op("duz"), tur: "TENEKE16", yon: "GIRIS", adet: 10, fiyat_kurus: 5000 }, O)).status, 400, "düz fiyat reddedilir");
esit((await istek("POST", "/api/yaghane/depo", { op_id: op("duz"), tank_id: tAlim.body.tank.id, yon: "GIRIS", lt: 10, telefon: "05551112233", aciklama_sifreli: sahteSifreli("a") }, O)).status, 400, "telefon alanı reddedilir");
esit((await istek("POST", "/api/yaghane/depo", { op_id: op("duz"), tank_id: tAlim.body.tank.id, yon: "GIRIS", lt: 10 }, O)).status, 400, "elle stok düzeltmede şifreli sebep zorunlu");

// Ambalaj alım girişi ve eşik ayarı
const amb1 = await istek("POST", "/api/yaghane/ambalaj", {
  op_id: "op-amb-giris-1",
  tur: "TENEKE16",
  yon: "GIRIS",
  adet: 100,
  aciklama_sifreli: sahteSifreli("alim100"),
}, O);
esit([amb1.status, amb1.body.stok.TENEKE16.mevcut], [201, 100], "100 adet 16 lt teneke girişi");
const amb1Tekrar = await istek("POST", "/api/yaghane/ambalaj", {
  op_id: "op-amb-giris-1",
  tur: "TENEKE16",
  yon: "GIRIS",
  adet: 100,
  aciklama_sifreli: sahteSifreli("alim100"),
}, O);
esit([amb1Tekrar.status, amb1Tekrar.body.tekrar], [200, true], "ambalaj op_id tekrarında tek kayıt");
esit((await istek("GET", "/api/yaghane/ambalaj", undefined, O)).body.stok.TENEKE16.mevcut, 100, "tekrar sonrası teneke stoğu hala 100");

await istek("POST", "/api/yaghane/ambalaj", { op_id: "op-amb-giris-2", tur: "BIDON5", yon: "GIRIS", adet: 50, aciklama_sifreli: sahteSifreli("alim50") }, O);
await istek("POST", "/api/yaghane/ambalaj", { islem: "esik", teneke16_esik: 98, bidon5_esik: 10 }, O);

// Pirina günlük giriş, aynı gün güncelleme ve geçmiş gün
esit((await istek("POST", "/api/yaghane/pirina", { gun: "2026-12-05", ton: 3.75 }, O)).status, 200, "dünkü pirina yazıldı");
esit((await istek("POST", "/api/yaghane/pirina", { ton: 4.25 }, O)).body.kayit, { gun: "2026-12-06", ton: 4.25 }, "bugünkü pirina yazıldı");
esit((await istek("POST", "/api/yaghane/pirina", { gun: "2026-12-07", ton: 1 }, O)).status, 400, "YD38: ileri güne pirina yazılamaz");
const pirGuncel = await istek("POST", "/api/yaghane/pirina", { ton: 4.5 }, O);
esit([pirGuncel.body.kayit.ton, pirGuncel.body.toplam_ton], [4.5, 8.25], "aynı gün pirina güncellenir ve toplam doğru");

// Patron (Origin başlığı olmadan mobil uygulama gibi) tüm GET uçlarını okur; ikinci fabrika yalıtılmıştır
const pDepo = await istek("GET", "/api/yaghane/depo", undefined, { Cookie: P.Cookie });
const pAmb = await istek("GET", "/api/yaghane/ambalaj", undefined, { Cookie: P.Cookie });
const pPir = await istek("GET", "/api/yaghane/pirina", undefined, { Cookie: P.Cookie });
esit([pDepo.status, pDepo.body.tanklar.length, pAmb.status, pAmb.body.stok.TENEKE16.mevcut, pPir.status, pPir.body.toplam_ton], [200, 3, 200, 100, 200, 8.25], "patron uygulaması GET uçlarını okur");
esit((await istek("GET", "/api/yaghane/depo", undefined, O2)).body.tanklar.length, 0, "ikinci fabrika birinci fabrikanın tanklarını görmez");

// ---------------------------------------------------------------- 4) Teslimde otomatik hareketler, op_id tekrarı, STOK_UYARI ve 30 dk geri alma
const uretici = (await istek("POST", "/api/yaghane/uretici", { op_id: op("ur2"), veri_sifreli: sahteSifreli("uretici2") }, O)).body.uretici;
const sira1 = await bitmisSiraAc(800, 160, O);
const fcmOnce = fcmCagrilar.length;
const teslimOp1 = "op-teslim-tam-1";
const teslimGovde1 = {
  op_id: teslimOp1,
  uretici_id: uretici.id,
  hareketler: [{ op_id: "op-cari-tam-1", veri_sifreli: sahteSifreli("cari1"), tahsilat: false }],
  kasa: [],
  stok: {
    hak_lt: 16,
    emanet_lt: 80,
    teneke16: 4,
    bidon5: 2,
  },
};
// YD40: İlk okuma sonrası aynı anda teslimi kazanan cihazın hareketleri çoğalmamalı.
{
  const batch = db.batch;
  let yaristi = false;
  db.batch = async function (sorgular) {
    if (!yaristi && sorgular[0].sql.startsWith("UPDATE sira SET teslim = ?,")) {
      yaristi = true;
      await db.prepare("UPDATE sira SET teslim = ? WHERE id = ?").bind(simdi, sira1).run();
    }
    return batch.call(this, sorgular);
  };
  try {
    const govde = { ...teslimGovde1, op_id: op("yaris") };
    const sonuc = await istek("POST", "/api/yaghane/sira/" + sira1 + "/teslim", govde, O);
    esit([yaristi, sonuc.status], [true, 409], "YD40 teslim yarışı");
    for (const tablo of ["stok_hareket", "ambalaj_hareket", "cari_hareket"]) {
      const sayi = await db.prepare("SELECT COUNT(*) AS n FROM " + tablo + " WHERE sira_id = ?").bind(sira1).first();
      esit(sayi.n, 0, "YD40 kaybeden istek yazmadı " + tablo);
    }
  } finally {
    db.batch = batch;
    await db.prepare("UPDATE sira SET teslim = NULL WHERE id = ?").bind(sira1).run();
  }
}
const ts1 = await istek("POST", "/api/yaghane/sira/" + sira1 + "/teslim", teslimGovde1, O);
esit([ts1.status, ts1.body.stok], [200, 4], "teslim 4 stok/ambalaj hareketini tek batch ile yazar");

// Aynı op_id ile tekrar gönderildiğinde ikinci kez yazılmaz
const ts1Tekrar = await istek("POST", "/api/yaghane/sira/" + sira1 + "/teslim", teslimGovde1, O);
esit([ts1Tekrar.status, ts1Tekrar.body.tekrar], [200, true], "teslim op_id tekrarında tekrar:true döner");

const depoTeslimSonra = (await istek("GET", "/api/yaghane/depo", undefined, O)).body;
const hakTankSonra = depoTeslimSonra.tanklar.find((t) => t.tur === "HAK");
const emanetTankSonra = depoTeslimSonra.tanklar.find((t) => t.tur === "EMANET");
esit([hakTankSonra.dolu_lt, emanetTankSonra.dolu_lt, depoTeslimSonra.emanet_toplam_lt, depoTeslimSonra.emanetler[0].bakiye_lt], [16, 80, 80, 80], "teslim sonrası HAK ve EMANET tank bakiyeleri");

const ambTeslimSonra = (await istek("GET", "/api/yaghane/ambalaj", undefined, O)).body;
esit([ambTeslimSonra.stok.TENEKE16.mevcut, ambTeslimSonra.stok.TENEKE16.uyari, ambTeslimSonra.stok.BIDON5.mevcut, ambTeslimSonra.stok.BIDON5.uyari], [96, true, 48, false], "teslim sonrası teneke 96 (<98 uyarı), bidon 48");

// TENEKE16 eşik altına indiği için STOK_UYARI olayı ve içeriksiz FCM tetiklendi
esit(fcmCagrilar.length, fcmOnce + 1, "eşik altı teslimde patrona 1 içeriksiz FCM gitti");
esit(fcmCagrilar[fcmCagrilar.length - 1].data, { type: "patron_olay" }, "FCM yalnız data:{type:'patron_olay'} içerir");
check(fcmCagrilar[fcmCagrilar.length - 1].notification === undefined, "FCM notification bloğu içermez");

const olaylar1 = (await istek("GET", "/api/yaghane/olaylar", undefined, { Cookie: P.Cookie })).body.olaylar;
const tenekeUyari = olaylar1.filter((x) => x.kod === "STOK_UYARI");
esit([tenekeUyari.length, tenekeUyari[0].stok_tur, tenekeUyari[0].eski, tenekeUyari[0].yeni], [1, "TENEKE16", 98, 96], "STOK_UYARI TENEKE16 kod + sayılarla yazıldı");

// Aynı gün cron tekrar çalıştığında ikinci TENEKE16 STOK_UYARI yazılmaz
esit(await pb.hatDenetle(fenv, simdi + 5 * DAKIKA), 0, "aynı gün cron ikinci STOK_UYARI yazmaz");

// 30 dakika içinde teslimi geri al -> HAK, EMANET ve ambalaj hareketlerinin tümü geri alınır
simdi += 10 * DAKIKA;
const geri1 = await istek("POST", "/api/yaghane/sira/" + sira1 + "/geri", { op_id: op("geri1"), beklenen: "teslim" }, O);
esit(geri1.status, 200, "30 dk içinde teslim geri alındı");

const depoGeriSonra = (await istek("GET", "/api/yaghane/depo", undefined, O)).body;
esit(
  [
    depoGeriSonra.tanklar.find((t) => t.tur === "HAK").dolu_lt,
    depoGeriSonra.tanklar.find((t) => t.tur === "EMANET").dolu_lt,
    depoGeriSonra.emanet_toplam_lt,
    depoGeriSonra.emanetler.length,
  ],
  [0, 0, 0, 0],
  "teslim geri alınınca HAK ve EMANET stokları sıfırlanır"
);
const ambGeriSonra = (await istek("GET", "/api/yaghane/ambalaj", undefined, O)).body;
esit([ambGeriSonra.stok.TENEKE16.mevcut, ambGeriSonra.stok.BIDON5.mevcut], [100, 50], "teslim geri alınınca teneke ve bidon stoğu geri döner");

// ---------------------------------------------------------------- 5) Emanet teslim çıkışı, bakiye aşımı ve çıkış sonrası geri alma koruması
const sira2 = await bitmisSiraAc(600, 120, O);
const ts2 = await istek("POST", "/api/yaghane/sira/" + sira2 + "/teslim", {
  op_id: "op-teslim-em-2",
  uretici_id: uretici.id,
  hareketler: [{ op_id: "op-cari-em-2", veri_sifreli: sahteSifreli("cari2"), tahsilat: false }],
  kasa: [],
  stok: { hak_lt: 0, emanet_lt: 120, teneke16: 0, bidon5: 0 },
}, O);
esit(ts2.status, 200, "120 lt emanetli teslim yapıldı");

const emCikis = await istek("POST", "/api/yaghane/depo", {
  islem: "emanet_cikis",
  op_id: "op-emanet-cikis-1",
  tank_id: tEmanet.body.tank.id,
  yon: "CIKIS",
  lt: 50,
  uretici_id: uretici.id,
  aciklama_sifreli: sahteSifreli("emanet-teslim-50"),
  ambalaj: { teneke16: 3 },
}, O);
esit([emCikis.status, emCikis.body.emanet_toplam_lt], [201, 70], "50 lt emanet çıkışı sonrası kalan emanet 70 lt");
esit((await istek("GET", "/api/yaghane/ambalaj", undefined, O)).body.stok.TENEKE16.mevcut, 97, "emanet çıkışındaki 3 teneke de aynı batch ile düşüldü");

// Kalan 70 lt'den fazla (80 lt) emanet çıkışı engellenir
const emFazla = await istek("POST", "/api/yaghane/depo", {
  islem: "emanet_cikis",
  op_id: "op-emanet-cikis-fazla",
  tank_id: tEmanet.body.tank.id,
  yon: "CIKIS",
  lt: 80,
  uretici_id: uretici.id,
  aciklama_sifreli: sahteSifreli("fazla"),
}, O);
esit([emFazla.status, emFazla.body.hata], [409, "YETERSIZ_EMANET"], "üretici emanet bakiyesini aşan çıkış 409 YETERSIZ_EMANET");

// Emanet yağı kısmen çıkış yapılmış teslimin 30 dk geri alınması bakiyeyi eksiye düşürmemek için 409 döner
const geriEngel = await istek("POST", "/api/yaghane/sira/" + sira2 + "/geri", { op_id: op("geriEngel"), beklenen: "teslim" }, O);
esit([geriEngel.status, geriEngel.body.hata], [409, "EMANET_TESLIM_EDILMIS"], "emaneti çıkış yapılmış teslim geri alınamaz");

// ---------------------------------------------------------------- 6) Tank >%90 doluluk STOK_UYARI (günde bir kez, ertesi gün tekrar)
const alim92 = await istek("POST", "/api/yaghane/depo", {
  islem: "duzeltme",
  op_id: "op-alim-920",
  tank_id: tAlim.body.tank.id,
  yon: "GIRIS",
  lt: 920,
  aciklama_sifreli: sahteSifreli("mustahsil-alim-920"),
}, O);
esit([alim92.status, alim92.body.tank.doluluk_yuzde, alim92.body.tank.uyari], [201, 92, true], "Alım tankı %92 dolulukla uyarı verir");

// Aynı gün aynı tanka 30 lt daha girince (%95) ikinci STOK_UYARI yazılmaz
await istek("POST", "/api/yaghane/depo", {
  islem: "duzeltme",
  op_id: "op-alim-950",
  tank_id: tAlim.body.tank.id,
  yon: "GIRIS",
  lt: 30,
  aciklama_sifreli: sahteSifreli("mustahsil-alim-30"),
}, O);
const tankUyarilariBugun = (await istek("GET", "/api/yaghane/olaylar", undefined, { Cookie: P.Cookie })).body.olaylar.filter(
  (x) => x.kod === "STOK_UYARI" && x.stok_tur === "TANK"
);
esit([tankUyarilariBugun.length, tankUyarilariBugun[0].tank_ad, tankUyarilariBugun[0].eski, tankUyarilariBugun[0].yeni], [1, "Alım Tankı", 1000, 920], "tank >%90 için günde yalnız 1 STOK_UYARI yazılır");

// Ertesi yağhane gününde cron tekrar uyarı üretebilir
simdi += GUN_MS;
const ertesiCron = await pb.hatDenetle(fenv, simdi);
esit(ertesiCron, 2, "ertesi gün devam eden tank (%95) ve teneke (97<98) için yeni günlük STOK_UYARI yazılır");

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " T5 stok sunucu");
process.exit(bad ? 1 : 0);
