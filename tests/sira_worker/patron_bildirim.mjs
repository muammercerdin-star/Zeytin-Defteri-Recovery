// Faz 3 (patron bildirimi) sunucu testleri: patron cihaz kaydı ve ayar uçları, içeriksiz FCM itmesi ve gece kuralı,
// RANDIMAN ve HAT_DURDU olayları, cron ayrımı. Veritabanı göçsüz başlar (yeni uçlar 503 GOC_GEREKLI), sonra gerçek
// göç dosyaları uygulanır. FCM gerçek ağa çıkmaz: fetch taklit edilir, gönderilen ileti yakalanır.
// Ayrı süreçte çalışır: sütun önbelleği öteki testlerle karışmaz.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";
import { gocsuzYap } from "./gocsuz.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const worker = await import(join(dir, "worker.js"));
const { handle, zamanli, CRON_HAT, CRON_TEMIZLIK } = worker;
const api = await import(join(dir, "src/api.mjs"));
const pb = await import(join(dir, "src/patron_bildirim.mjs"));
const { DAKIKA, GUN_MS, geceMi } = await import(join(dir, "src/zaman.mjs"));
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
const SITE = "https://sira.zeytindefteri.tr";
const TUZ = "test-gizli-tuz-0123456789abcdef0123456789";
const C = "/api/yaghane/patron/cihaz";
const AYAR = "/api/yaghane/patron/ayar";
const K = "/api/yaghane/kullanicilar";

const db = new D1();
db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
gocsuzYap(db);
const env = { DB: db, GIZLI_TUZ: TUZ, SITE_ORIGIN: SITE };
const a1 = tohum.argumanlar(["--fabrika", "[FABRİKA]", "--kisa", "ortahan", "--ofis", "ofis1", "--havuzcu", "havuz1", "--tekrar", "2000"]);
db.exec(await tohum.tohumSql(a1, { ofis: "ofis-sifresi-1", havuzcu: "havuz-sifresi-1" }, T));
const a2 = tohum.argumanlar(["--fabrika", "[İKİNCİ]", "--kisa", "ikinci", "--ofis", "ofis2", "--havuzcu", "havuz2", "--tekrar", "2000"]);
db.exec(await tohum.tohumSql(a2, { ofis: "ofis-sifresi-2", havuzcu: "havuz-sifresi-2" }, T));
const Y1 = (await db.prepare("SELECT id FROM yaghane WHERE kisa_ad = 'ortahan'").first()).id;
const Y2 = (await db.prepare("SELECT id FROM yaghane WHERE kisa_ad = 'ikinci'").first()).id;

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
const fenv = { ...env, FCM_SERVIS_HESABI: JSON.stringify(hesap) };

const fcmCagrilar = [];
const olenler = new Set();
globalThis.fetch = async (url, opt) => {
  if (url === "https://oauth2.googleapis.com/token") {
    return new Response(JSON.stringify({ access_token: "tok-123", expires_in: 3600 }), { status: 200 });
  }
  if (typeof url === "string" && url.includes("fcm.googleapis.com")) {
    fcmCagrilar.push({ ham: opt.body, mesaj: JSON.parse(opt.body).message });
    const g = JSON.parse(opt.body).message;
    if (olenler.has(g.token)) {
      return new Response(JSON.stringify({ error: { status: "NOT_FOUND", details: [{ errorCode: "UNREGISTERED" }] } }), { status: 404 });
    }
    return new Response(JSON.stringify({ name: "projects/zeytin-proj/messages/1" }), { status: 200 });
  }
  throw new Error("beklenmeyen ağ isteği: " + url);
};

// ---------------------------------------------------------------- istek yardımcıları
let simdi = T;
let ipSayaci = 0;
function ctxYeni() {
  return {
    isler: [],
    waitUntil(p) {
      this.isler.push(p);
    },
  };
}
async function istek(yontem, yol, govde, ekBaslik = {}, e = fenv) {
  const headers = { "CF-Connecting-IP": "203.0.113.7", ...ekBaslik };
  const init = { method: yontem, headers };
  if (govde !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(govde);
  }
  const ctx = ctxYeni();
  const res = await handle(new Request(SITE + yol, init), e, ctx, simdi);
  await Promise.allSettled(ctx.isler);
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
  return "op-bildirim-" + String(opSayaci).padStart(4, "0");
}
const yolS = (id, islem) => "/api/yaghane/sira/" + id + "/" + islem;
function jeton(harf) {
  return "patronfcm" + harf + ":" + harf.repeat(150);
}
async function cihazlar(kullaniciId) {
  const r = await db.prepare("SELECT fcm, gece, olusturma FROM patron_cihaz WHERE kullanici_id = ? ORDER BY olusturma").bind(kullaniciId).all();
  return r.results;
}
async function olaySay(kod, yaghaneId = Y1) {
  const r = await db.prepare("SELECT COUNT(*) AS n FROM olay WHERE kod = ? AND yaghane_id = ?").bind(kod, yaghaneId).first();
  return Number(r.n);
}
async function sonOlay(kod) {
  return db.prepare("SELECT * FROM olay WHERE kod = ? ORDER BY id DESC LIMIT 1").bind(kod).first();
}

// Sıra satırı doğrudan (geçmiş veriyi kurmak için). Token 22 karakter, kod 4 hane, gün içinde benzersiz.
let satirSayaci = 0;
async function satirEkle(yaghaneId, alanlar) {
  satirSayaci++;
  const token = ("tok" + satirSayaci).padEnd(22, "x");
  const s = {
    gun: "2026-11-22",
    kg: 500,
    durum: "sirada",
    gelis: T,
    baslama: null,
    bitis: null,
    yag_kg: null,
    ...alanlar,
  };
  // API rastgele kod üretir; aynı gün aynı kod çıkarsa bir sonraki boş kod alınır.
  let sayi = 1000 + satirSayaci;
  while (await db.prepare("SELECT 1 AS var FROM sira WHERE yaghane_id = ? AND gun = ? AND kod = ?").bind(yaghaneId, s.gun, String(sayi)).first()) {
    sayi++;
  }
  const kod = String(sayi);
  const r = await db.prepare(
    "INSERT INTO sira (yaghane_id, gun, sira_no, konum, kod, token, kasa, kg, durum, gelis, baslama, bitis, yag_kg) " +
      "VALUES (?, ?, ?, ?, ?, ?, 10, ?, ?, ?, ?, ?, ?)"
  ).bind(yaghaneId, s.gun, 1000 + satirSayaci, 1000 + satirSayaci, kod, token, s.kg, s.durum, s.gelis, s.baslama, s.bitis, s.yag_kg).run();
  return r.meta.last_row_id;
}

const ofisG = await girisYap("ofis1", "ofis-sifresi-1");
const havuzG = await girisYap("havuz1", "havuz-sifresi-1");
const O = ofisG.B;
const H = havuzG.B;

// ---------------------------------------------------------------- 1) göçsüz: yeni uçlar 503 GOC_GEREKLI, cron sessiz
{
  const r1 = await istek("POST", C, { fcm: jeton("a"), gece: 1 }, O);
  check(r1.status === 503 && r1.body.hata === "GOC_GEREKLI", "göçsüz: POST /patron/cihaz 503 GOC_GEREKLI");
  const r2 = await istek("DELETE", C, { fcm: jeton("a") }, O);
  check(r2.status === 503 && r2.body.hata === "GOC_GEREKLI", "göçsüz: DELETE /patron/cihaz 503 GOC_GEREKLI");
  const r3 = await istek("POST", AYAR, { hat_esik_dk: 30 }, O);
  check(r3.status === 503 && r3.body.hata === "GOC_GEREKLI", "göçsüz: POST /patron/ayar 503 GOC_GEREKLI");
  let hata = null;
  let sonuc = null;
  try {
    sonuc = await pb.hatDenetle(fenv, T);
  } catch (e) {
    hata = e;
  }
  esit([hata, sonuc], [null, 0], "göçsüz: hat denetimi hatasız ve olaysız çıkar");
  esit(await pb.patronItele(fenv, Y1, T, "IPTAL"), 0, "göçsüz: patron itmesi sessizce çıkar");
  esit(fcmCagrilar.length, 0, "göçsüz: FCM'e hiç gidilmedi");
}

// ---------------------------------------------------------------- göçler + patron kullanıcıları
db.exec(readFileSync(join(dir, "goc-patron.sql"), "utf8"));
db.exec(readFileSync(join(dir, "goc-olay.sql"), "utf8"));
const p1 = await istek("POST", K, { kullanici_adi: "ortahan.patron", sifre: "patron-sifresi-1", rol: "patron" }, O);
esit(p1.status, 201, "kurulum: ilk patron açılır");
const patronId = p1.body.id;
const pg = await girisYap("ortahan.patron", "patron-sifresi-1");
const P = pg.B;
const p2 = await istek("POST", K, { kullanici_adi: "ikinci.patron", sifre: "patron-sifresi-2", rol: "patron" }, P);
const patron2Id = p2.body.id;
const P2 = (await girisYap("ikinci.patron", "patron-sifresi-2")).B;
const ofis2 = await girisYap("ofis2", "ofis-sifresi-2");
const pz = await istek("POST", K, { kullanici_adi: "ikinci.fab.patron", sifre: "patron-sifresi-3", rol: "patron" }, ofis2.B);
esit(pz.status, 201, "kurulum: ikinci fabrikanın patronu açılır");
const PZ = (await girisYap("ikinci.fab.patron", "patron-sifresi-3")).B;
const O2 = ofis2.B;
const H2 = (await girisYap("havuz2", "havuz-sifresi-2")).B;

// ---------------------------------------------------------------- 2) cihaz kaydı
{
  const kapali = await istek("POST", C, { fcm: jeton("a"), gece: 1 }, P, env);
  check(kapali.status === 503 && kapali.body.hata === "FCM_KAPALI", "cihaz: FCM kapalıyken 503 FCM_KAPALI");
  esit((await cihazlar(patronId)).length, 0, "cihaz: FCM kapalıyken kayıt yazılmaz");

  const ok = await istek("POST", C, { fcm: jeton("a"), gece: 1 }, P);
  esit([ok.status, ok.body.ok, ok.body.bildirim], [200, true, { cihaz_kayitli: true, gece: 1 }], "cihaz: patron 200");
  esit((await cihazlar(patronId)).map((c) => [c.fcm, c.gece]), [[jeton("a"), 1]], "cihaz: kayıt patron_cihaz'da");

  esit((await istek("POST", C, { fcm: jeton("b"), gece: 1 }, O)).status, 403, "cihaz: ofis 403");
  esit((await istek("POST", C, { fcm: jeton("b"), gece: 1 }, H)).status, 403, "cihaz: havuzcu 403");
  esit((await istek("POST", C, { fcm: "kisa", gece: 1 }, P)).status, 400, "cihaz: bozuk fcm 400");
  esit((await istek("POST", C, { fcm: "x".repeat(70) + " boşluk", gece: 1 }, P)).status, 400, "cihaz: izinsiz karakterli fcm 400");
  esit((await istek("POST", C, { fcm: jeton("b"), gece: 2 }, P)).status, 400, "cihaz: gece 2 → 400");
  esit((await istek("POST", C, { fcm: jeton("b"), gece: "1" }, P)).status, 400, "cihaz: gece metin → 400");
  esit((await istek("POST", C, { fcm: jeton("b"), gece: 1 }, { Cookie: P.Cookie, Origin: "https://kotu.example" })).status, 403, "cihaz: başka kaynak (Origin) 403");
  esit((await istek("POST", C, { fcm: jeton("b"), gece: 1 }, { Origin: SITE })).status, 401, "cihaz: oturumsuz 401");
  const metinGovde = await handle(new Request(SITE + C, { method: "POST", headers: { Cookie: P.Cookie, "Content-Type": "text/plain" }, body: "{}" }), fenv, null, simdi);
  esit(metinGovde.status, 415, "cihaz: JSON olmayan gövde 415");

  // Aynı cihaz yeniden: gece güncellenir, satır sayısı aynı.
  simdi = T + 1000;
  const g0 = await istek("POST", C, { fcm: jeton("a"), gece: 0 }, P);
  esit([g0.status, g0.body.bildirim.gece], [200, 0], "cihaz: aynı jeton gece=0 ile güncellenir");
  esit((await cihazlar(patronId)).map((c) => [c.gece, c.olusturma]), [[0, T + 1000]], "cihaz: upsert (gece ve olusturma güncellendi, tek satır)");
  const gYok = await istek("POST", C, { fcm: jeton("a") }, P);
  esit(gYok.body.bildirim.gece, 1, "cihaz: gece verilmezse 1 (varsayılan)");

  // 6. cihazda en eski silinir.
  for (const [i, h] of ["b", "c", "d", "e", "f"].entries()) {
    simdi = T + 10000 * (i + 1);
    esit((await istek("POST", C, { fcm: jeton(h), gece: 1 }, P)).status, 200, "cihaz: " + h + " kaydı");
  }
  const kalan = (await cihazlar(patronId)).map((c) => c.fcm);
  esit(kalan.length, api.PATRON_CIHAZ_EN_COK, "cihaz: kullanıcı başına en çok 5");
  check(!kalan.includes(jeton("a")) && kalan.includes(jeton("f")) && kalan.includes(jeton("b")), "cihaz: 6. kayıtta en eski (a) silindi");

  // Kokpit bildirim alanı: en son kaydın gece ayarı.
  simdi = T + 70000;
  await istek("POST", C, { fcm: jeton("c"), gece: 0 }, P);
  const kok = await istek("GET", "/api/yaghane/kokpit", undefined, P);
  esit([kok.status, kok.body.bildirim], [200, { cihaz_kayitli: true, gece: 0 }], "kokpit: bildirim alanı (kayıtlı, son kaydın gecesi)");
  const kok2 = await istek("GET", "/api/yaghane/kokpit", undefined, P2);
  esit(kok2.body.bildirim, { cihaz_kayitli: false, gece: null }, "kokpit: cihazı olmayan patron için kayıtsız");

  // Aynı jeton başka patron hesabına kaydedilirse eski hesaptan kalkar (telefon tek hesaba bağlı).
  await istek("POST", C, { fcm: jeton("f"), gece: 1 }, P2);
  check(!(await cihazlar(patronId)).some((c) => c.fcm === jeton("f")), "cihaz: aynı jeton başka hesaba geçince eskisinden silinir");
  esit((await cihazlar(patron2Id)).map((c) => c.fcm), [jeton("f")], "cihaz: jeton yeni hesapta");

  // DELETE
  esit((await istek("DELETE", C, { fcm: jeton("b") }, O)).status, 403, "cihaz DELETE: ofis 403");
  esit((await istek("DELETE", C, { fcm: "kisa" }, P)).status, 400, "cihaz DELETE: bozuk fcm 400");
  const sil = await istek("DELETE", C, { fcm: jeton("b") }, P);
  esit(sil.status, 200, "cihaz DELETE: 200");
  check(!(await cihazlar(patronId)).some((c) => c.fcm === jeton("b")), "cihaz DELETE: kayıt silindi");
  esit((await istek("DELETE", C, { fcm: jeton("f") }, P)).status, 200, "cihaz DELETE: başkasının jetonu için de 200 döner");
  esit((await cihazlar(patron2Id)).length, 1, "cihaz DELETE: başka kullanıcının kaydına dokunmaz");
  const silFcmKapali = await istek("DELETE", C, { fcm: jeton("f") }, P2, env);
  esit([silFcmKapali.status, silFcmKapali.body.bildirim.cihaz_kayitli], [200, false], "cihaz DELETE: FCM kapalıyken de silinir");

  const sutunlar = (await db.prepare("PRAGMA table_info(patron_cihaz)").all()).results.map((c) => c.name).sort();
  esit(sutunlar, ["fcm", "gece", "kullanici_id", "olusturma"], "patron_cihaz'da kişisel sütun yok");
}

// ---------------------------------------------------------------- 3) ayar
{
  for (const deger of [null, 15, 600]) {
    const r = await istek("POST", AYAR, { hat_esik_dk: deger }, P);
    const y = await db.prepare("SELECT hat_esik_dk FROM yaghane WHERE id = ?").bind(Y1).first();
    esit([r.status, r.body.ayar.hat_esik_dk, y.hat_esik_dk], [200, deger, deger], "ayar: hat_esik_dk " + deger + " kabul");
  }
  for (const deger of [14, 601, "30", 30.5, true]) {
    esit((await istek("POST", AYAR, { hat_esik_dk: deger }, P)).status, 400, "ayar: hat_esik_dk " + JSON.stringify(deger) + " red");
  }
  esit((await istek("POST", AYAR, {}, P)).status, 400, "ayar: alan yoksa 400");
  esit((await istek("POST", AYAR, { hat_esik_dk: 30 }, O)).status, 403, "ayar: ofis 403");
  esit((await istek("POST", AYAR, { hat_esik_dk: 30 }, H)).status, 403, "ayar: havuzcu 403");
  const kok = await istek("GET", "/api/yaghane/kokpit", undefined, P);
  esit(kok.body.ayar.hat_esik_dk, 600, "ayar: kokpit ayar.hat_esik_dk yazılan değer");
  await istek("POST", AYAR, { hat_esik_dk: null }, P);
  const kok2 = await istek("GET", "/api/yaghane/kokpit", undefined, P);
  esit(kok2.body.ayar.hat_esik_dk, null, "ayar: null → kokpitte null (hat uyarısı kapalı)");
  const y2 = await db.prepare("SELECT hat_esik_dk FROM yaghane WHERE id = ?").bind(Y2).first();
  esit(y2.hat_esik_dk, null, "ayar: başka fabrikanın ayarı değişmez");
}

// ---------------------------------------------------------------- 4) itme: içerik yok, gece kuralı, ölü jeton
// Patronun iki cihazı: GG (gece=0) ve GA (gece=1). İkinci patron: cihazsız.
await db.prepare("DELETE FROM patron_cihaz").run();
const GG = jeton("g");
const GA = jeton("h");
simdi = T;
await istek("POST", C, { fcm: GG, gece: 0 }, P);
await istek("POST", C, { fcm: GA, gece: 1 }, P);
await istek("POST", C, { fcm: jeton("z"), gece: 1 }, PZ);
const YASAK = ["ortahan", "FABRİKA", "ofis1", "havuz1", "IPTAL", "KILO_DEGISTI", "RANDIMAN", "HAT_DURDU", "kg", "sira_no", "baslik", "metin"];
function icerikDenetle(cagri, etiket) {
  const m = cagri.mesaj;
  esit(Object.keys(m.data), ["type"], etiket + ": data'da yalnız type");
  esit(m.data.type, "patron_olay", etiket + ": type = patron_olay");
  check(m.notification === undefined, etiket + ": notification bloğu yok");
  check(m.android && m.android.notification === undefined, etiket + ": android.notification yok");
  esit(m.android.priority, "high", etiket + ": yüksek öncelik");
  check(YASAK.every((s) => !cagri.ham.includes(s)), etiket + ": gövdede isim/kod/kg/fabrika yok");
}
{
  const m = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 4, kg: 777 }, H);
  esit(m.status, 201, "itme: müşteri eklenir");
  esit(fcmCagrilar.length, 0, "itme: müşteri eklemek patronu itmez (olay yok)");
  const ip = await istek("POST", yolS(m.body.id, "iptal"), { op_id: op(), beklenen: "sirada" }, H);
  esit(ip.status, 200, "itme: iptal 200");
  esit(await olaySay("IPTAL"), 1, "itme: IPTAL olayı yazıldı");
  esit(fcmCagrilar.map((c) => c.mesaj.token).sort(), [GG, GA].sort(), "itme: IPTAL sonrası iki cihaza (gündüz) gider");
  for (const c of fcmCagrilar) {
    icerikDenetle(c, "IPTAL itmesi");
  }
  check(fcmCagrilar.every((c) => !c.ham.includes("777") && !c.ham.includes(String(m.body.sira_no) + '"')), "itme: kg ve sıra no yok");
  check(!fcmCagrilar.some((c) => c.mesaj.token === jeton("z")), "itme: başka fabrikanın patronuna gitmez");

  // Aynı op_id ile tekrar: iş gövdesi çalışmaz, ikinci itme yok.
  fcmCagrilar.length = 0;
  const m2 = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 4, kg: 300 }, H);
  const opDuzelt = op();
  const dz = await istek("POST", yolS(m2.body.id, "duzelt"), { op_id: opDuzelt, kasa: 4, kg: 350 }, O);
  esit(dz.status, 200, "itme: kilo düzeltme 200");
  esit(await olaySay("KILO_DEGISTI"), 1, "itme: KILO_DEGISTI olayı yazıldı");
  esit(fcmCagrilar.length, 2, "itme: KILO_DEGISTI sonrası iki cihaza gider");
  for (const c of fcmCagrilar) {
    icerikDenetle(c, "KILO_DEGISTI itmesi");
  }
  const tekrar = await istek("POST", yolS(m2.body.id, "duzelt"), { op_id: opDuzelt, kasa: 4, kg: 350 }, O);
  esit([tekrar.body.tekrar, fcmCagrilar.length], [true, 2], "itme: aynı op_id tekrarında ikinci itme yok");
  await istek("POST", yolS(m2.body.id, "duzelt"), { op_id: op(), kasa: 5, kg: 350 }, O);
  esit([await olaySay("KILO_DEGISTI"), fcmCagrilar.length], [1, 2], "itme: kilo değişmeyen düzeltmede olay ve itme yok");

  // İkinci fabrikanın olayı yalnız onun patronuna gider.
  fcmCagrilar.length = 0;
  const mz = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 2, kg: 100 }, H2);
  await istek("POST", yolS(mz.body.id, "iptal"), { op_id: op(), beklenen: "sirada" }, O2);
  esit(fcmCagrilar.map((c) => c.mesaj.token), [jeton("z")], "itme: ikinci fabrikanın olayı yalnız onun patronuna");

  // Gece 23:00: gece=0 cihaza gitmez, gece=1 cihaza gider. Olay yine yazılır.
  fcmCagrilar.length = 0;
  simdi = Date.parse("2026-11-22T20:00:00Z"); // 23:00 Türkiye
  const m3 = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 4, kg: 410 }, H);
  await istek("POST", yolS(m3.body.id, "iptal"), { op_id: op(), beklenen: "sirada" }, H);
  esit(await olaySay("IPTAL"), 2, "gece: olay yine yazıldı");
  esit(fcmCagrilar.map((c) => c.mesaj.token), [GA], "gece 23:00: yalnız gece=1 cihaza gider");

  // Sabah 05:00 (gün başı): ikisine de gider; 04:59 gece sayılır.
  check(geceMi(Date.parse("2026-11-22T01:59:00Z")) && !geceMi(Date.parse("2026-11-22T02:00:00Z")), "gece: 04:59 gece, 05:00 gündüz");
  check(!geceMi(Date.parse("2026-11-22T18:59:00Z")) && geceMi(Date.parse("2026-11-22T19:00:00Z")), "gece: 21:59 gündüz, 22:00 gece");
  fcmCagrilar.length = 0;
  esit(await pb.patronItele(fenv, Y1, Date.parse("2026-11-23T02:00:00Z"), "IPTAL"), 2, "gece: 05:00'te iki cihaza");

  // Ölü (kayıtsız) jeton silinir; öteki cihaz kalır.
  simdi = T;
  fcmCagrilar.length = 0;
  olenler.add(GG);
  await pb.patronItele(fenv, Y1, T, "IPTAL");
  esit((await cihazlar(patronId)).map((c) => c.fcm), [GA], "itme: UNREGISTERED dönen jeton patron_cihaz'dan silindi");
  olenler.clear();

  // FCM kapalıyken olay yazılır, ağa çıkılmaz, işlem bozulmaz.
  fcmCagrilar.length = 0;
  const m4 = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 4, kg: 420 }, H, env);
  const ip4 = await istek("POST", yolS(m4.body.id, "iptal"), { op_id: op(), beklenen: "sirada" }, H, env);
  esit([ip4.status, await olaySay("IPTAL"), fcmCagrilar.length], [200, 3, 0], "itme: FCM kapalıyken olay yazılır, itme yok");

  // FCM hata verse (ör. 500) işlem yine 200 döner.
  const asil = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("ağ yok");
  };
  const m5 = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 4, kg: 430 }, H);
  const ip5 = await istek("POST", yolS(m5.body.id, "iptal"), { op_id: op(), beklenen: "sirada" }, H);
  globalThis.fetch = asil;
  esit(ip5.status, 200, "itme: FCM'e ulaşılamasa da iptal 200 (hata yutulur)");
}

// ---------------------------------------------------------------- 5) RANDIMAN
{
  const ilk = await olaySay("RANDIMAN");
  const bitisGecmis = T - 2 * GUN_MS;
  // 7 günden eski kötü örnekler (ortalamaya girmez).
  for (let i = 0; i < 5; i++) {
    await satirEkle(Y1, { gun: "2026-11-10", durum: "bitti", kg: 300, yag_kg: 100, gelis: T - 12 * GUN_MS, bitis: T - 12 * GUN_MS });
  }
  // Son 7 günde 4 örnek: 500 kg / 100 lt = 5,0.
  for (let i = 0; i < 4; i++) {
    await satirEkle(Y1, { gun: "2026-11-20", durum: "bitti", kg: 500, yag_kg: 100, gelis: bitisGecmis, bitis: bitisGecmis });
  }
  // Başka fabrikanın örnekleri ortalamaya girmez.
  for (let i = 0; i < 6; i++) {
    await satirEkle(Y2, { gun: "2026-11-20", durum: "bitti", kg: 900, yag_kg: 100, gelis: bitisGecmis, bitis: bitisGecmis });
  }
  fcmCagrilar.length = 0;
  const s4 = await satirEkle(Y1, { durum: "isleniyor", kg: 600, gelis: T, baslama: T });
  const b4 = await istek("POST", yolS(s4, "bitti"), { op_id: op(), yag_kg: 100 }, H);
  esit([b4.status, await olaySay("RANDIMAN") - ilk, fcmCagrilar.length], [200, 0, 0], "RANDIMAN: 4 örnekte olay yok, itme yok");

  await satirEkle(Y1, { gun: "2026-11-21", durum: "bitti", kg: 500, yag_kg: 100, gelis: bitisGecmis, bitis: bitisGecmis });
  // s4 (600/100 = 6,0) artık örneklerden biri; yeni sıralar onu ortalamaya katmasın diye geçmişe itilir.
  await db.prepare("UPDATE sira SET bitis = ? WHERE id = ?").bind(T - 8 * GUN_MS, s4).run();

  const s59 = await satirEkle(Y1, { durum: "isleniyor", kg: 590, gelis: T, baslama: T });
  await istek("POST", yolS(s59, "bitti"), { op_id: op(), yag_kg: 100 }, H);
  esit(await olaySay("RANDIMAN") - ilk, 0, "RANDIMAN: ortalama 5,0 iken 5,9 → olay yok");
  await db.prepare("UPDATE sira SET bitis = ? WHERE id = ?").bind(T - 8 * GUN_MS, s59).run();

  db.exec(readFileSync(join(dir, "goc-kantar.sql"), "utf8"));
  const sema = await import(join(dir, "src/sema.mjs"));
  sema.sutunOnbellegiSifirla();
  const bekleyen = await satirEkle(Y1, { durum: "isleniyor", kg: 4600, gelis: T, baslama: T });
  await db.prepare("UPDATE sira SET brut_kg = 4600 WHERE id = ?").bind(bekleyen).run();
  await istek("POST", yolS(bekleyen, "bitti"), { op_id: op(), yag_kg: 400 }, H);
  esit(await olaySay("RANDIMAN") - ilk, 0, "YD72 brüte uyarı yok");
  const s6 = await satirEkle(Y1, { durum: "isleniyor", kg: 600, gelis: T, baslama: T });
  const b6 = await istek("POST", yolS(s6, "bitti"), { op_id: op(), yag_kg: 100 }, H);
  esit(b6.status, 200, "RANDIMAN: bitti + yağ 200");
  esit(await olaySay("RANDIMAN") - ilk, 1, "RANDIMAN: ortalama 5,0 iken 6,0 → olay");
  const o6 = await sonOlay("RANDIMAN");
  esit([o6.sira_id, o6.eski, o6.yeni, o6.kullanici_id], [s6, 5, 6, null], "RANDIMAN: sira_id, eski = ortalama 5, yeni = 6");
  esit(fcmCagrilar.length, 1, "RANDIMAN: olaydan sonra patron itildi");
  icerikDenetle(fcmCagrilar[0], "RANDIMAN itmesi");

  // Düzeltme (daha da kötü): ikinci RANDIMAN yok.
  const d6 = await istek("POST", yolS(s6, "yag"), { op_id: op(), yag_kg: 90 }, O);
  esit([d6.status, await olaySay("RANDIMAN") - ilk, fcmCagrilar.length], [200, 1, 1], "RANDIMAN: düzeltmede ikinci olay ve itme yok");
  // Geri al + yeniden bitir: yine tek olay.
  await istek("POST", yolS(s6, "geri"), { op_id: op(), beklenen: "bitti" }, O);
  await istek("POST", yolS(s6, "bitti"), { op_id: op(), yag_kg: 80 }, H);
  esit(await olaySay("RANDIMAN") - ilk, 1, "RANDIMAN: geri al + yeniden yağda da tek olay");
  await db.prepare("UPDATE sira SET bitis = ? WHERE id = ?").bind(T - 8 * GUN_MS, s6).run();

  // İlk yazım iyi, düzeltme kötü: o sıranın ilk RANDIMAN'ı düzeltmede düşer.
  const sd = await satirEkle(Y1, { durum: "isleniyor", kg: 500, gelis: T, baslama: T });
  await istek("POST", yolS(sd, "bitti"), { op_id: op() }, H);
  await istek("POST", yolS(sd, "yag"), { op_id: op(), yag_kg: 100 }, O);
  esit(await olaySay("RANDIMAN") - ilk, 1, "RANDIMAN: sonradan yazılan iyi yağda olay yok");
  await istek("POST", yolS(sd, "yag"), { op_id: op(), yag_kg: 80 }, O);
  esit(await olaySay("RANDIMAN") - ilk, 2, "RANDIMAN: düzeltme kötüyse o sıra için ilk olay yazılır");
  const od = await sonOlay("RANDIMAN");
  esit([od.sira_id, od.eski, od.yeni], [sd, 5, 6.25], "RANDIMAN: düzeltme olayı değerleri");

  // Olaylar ucu: RANDIMAN eski/yeni ile döner.
  const ol = await istek("GET", "/api/yaghane/olaylar?sonra=0&limit=200", undefined, P);
  const r = ol.body.olaylar.filter((x) => x.kod === "RANDIMAN");
  esit([r.length, r[0].eski, r[0].yeni, typeof r[0].sira_no], [2, 5, 6, "number"], "RANDIMAN: /olaylar ucunda görünür");

  await db.prepare("UPDATE yaghane SET kantar_acik = 1 WHERE id = ?").bind(Y1).run();
  const dara = await istek("POST", yolS(bekleyen, "tartim"), { op_id: op(), dara_kg: 1800 }, O);
  esit([dara.status, dara.body.kg], [200, 2800], "YD72 dara sonrası net");
  esit(await olaySay("RANDIMAN") - ilk, 3, "YD72 geç darada uyarı");
  await istek("POST", yolS(bekleyen, "yag"), { op_id: op(), yag_kg: 399 }, O);
  esit(await olaySay("RANDIMAN") - ilk, 3, "YD72 tek olay");
  check(typeof pb.RANDIMAN_ESIK === "number" && pb.RANDIMAN_ESIK === 1.2, "RANDIMAN: eşik tek yerde 1,2");
  const kaynak = readFileSync(join(dir, "src/patron_bildirim.mjs"), "utf8") + readFileSync(join(dir, "src/api.mjs"), "utf8");
  esit((kaynak.match(/1\.2\b/g) || []).length, 1, "RANDIMAN: 1.2 sabiti kodda yalnız bir kez yazılı");
}

// ---------------------------------------------------------------- 6) HAT_DURDU
// Temiz sahne: birinci fabrikanın aktif satırları kapatılır; saat iki gün ileri alınır.
await db.prepare("UPDATE sira SET durum = 'bitti' WHERE yaghane_id = ? AND durum IN ('sirada', 'isleniyor')").bind(Y1).run();
await db.prepare("UPDATE sira SET durum = 'bitti' WHERE yaghane_id = ? AND durum IN ('sirada', 'isleniyor')").bind(Y2).run();
const H0 = T + 2 * GUN_MS;
{
  const once = await olaySay("HAT_DURDU");
  const bekleyen = await satirEkle(Y1, { gun: "2026-11-24", durum: "sirada", gelis: H0 });
  await istek("POST", AYAR, { hat_esik_dk: null }, P);
  esit(await pb.hatDenetle(fenv, H0 + 120 * DAKIKA), 0, "HAT_DURDU: eşik null → olay yok");

  simdi = H0;
  await istek("POST", AYAR, { hat_esik_dk: 30 }, P);
  esit(await pb.hatDenetle(fenv, H0 + 29 * DAKIKA), 0, "HAT_DURDU: 29 dk → olay yok");
  fcmCagrilar.length = 0;
  esit(await pb.hatDenetle(fenv, H0 + 31 * DAKIKA), 1, "HAT_DURDU: eşik 30, son hareket 31 dk önce → olay");
  const o1 = await sonOlay("HAT_DURDU");
  esit([o1.yaghane_id, o1.sira_id, o1.eski, o1.zaman], [Y1, bekleyen, 31, H0 + 31 * DAKIKA], "HAT_DURDU: sira_id en eski bekleyen, eski = 31 dk");
  esit(fcmCagrilar.length, 1, "HAT_DURDU: olaydan sonra patron itildi");
  icerikDenetle(fcmCagrilar[0], "HAT_DURDU itmesi");
  esit(await pb.hatDenetle(fenv, H0 + 41 * DAKIKA), 0, "HAT_DURDU: 10 dk sonra tekrar → olay yok");
  esit(await pb.hatDenetle(fenv, H0 + 300 * DAKIKA), 0, "HAT_DURDU: aynı duruşta saatler sonra da tek olay");

  // Hareket (Başlat) + yeniden 31 dk → ikinci olay.
  simdi = H0 + 310 * DAKIKA;
  esit((await istek("POST", yolS(bekleyen, "baslat"), { op_id: op() }, H)).status, 200, "HAT_DURDU: başlat 200");
  esit(await pb.hatDenetle(fenv, simdi + 20 * DAKIKA), 0, "HAT_DURDU: hareketten 20 dk sonra olay yok");
  esit(await pb.hatDenetle(fenv, simdi + 31 * DAKIKA), 1, "HAT_DURDU: hareket + yeniden 31 dk → ikinci olay");
  esit([(await sonOlay("HAT_DURDU")).eski, (await sonOlay("HAT_DURDU")).sira_id], [31, bekleyen], "HAT_DURDU: ikinci olayda işlenen sıra");
  esit(await olaySay("HAT_DURDU") - once, 2, "HAT_DURDU: toplam iki olay");

  // Duraklamada olay yok.
  simdi = H0 + 400 * DAKIKA;
  await istek("POST", yolS(bekleyen, "bitti"), { op_id: op() }, H);
  const yeni = await satirEkle(Y1, { gun: "2026-11-24", durum: "sirada", gelis: simdi });
  esit((await istek("POST", "/api/yaghane/durakla", { durakla: true }, O)).status, 200, "HAT_DURDU: duraklat");
  esit(await pb.hatDenetle(fenv, simdi + 60 * DAKIKA), 0, "HAT_DURDU: duraklamada → olay yok");
  await istek("POST", "/api/yaghane/durakla", { durakla: false }, O);

  // Aktif sıra yok → olay yok.
  await db.prepare("UPDATE sira SET durum = 'iptal', bitis = ? WHERE id = ?").bind(simdi + 1000, yeni).run();
  esit(await pb.hatDenetle(fenv, simdi + 600 * DAKIKA), 0, "HAT_DURDU: aktif sıra yok → olay yok");
  esit(await olaySay("HAT_DURDU", Y2), 0, "HAT_DURDU: eşiği kapalı fabrikada hiç olay yok");
  esit(await olaySay("HAT_DURDU") - once, 2, "HAT_DURDU: duraklama ve boş hatta yeni olay yazılmadı");
  // Kolon/olay içeriği: kişisel veri yok, yalnız sayı.
  const ol = await istek("GET", "/api/yaghane/olaylar?sonra=0&limit=200", undefined, P);
  const hd = ol.body.olaylar.filter((x) => x.kod === "HAT_DURDU");
  esit([hd.length, hd[0].eski, hd[0].kullanici_adi], [2, 31, null], "HAT_DURDU: /olaylar ucunda dakika ile, kullanıcısız");
}

// ---------------------------------------------------------------- 7) cron ayrımı
{
  esit([CRON_TEMIZLIK, CRON_HAT], ["17 * * * *", "*/10 * * * *"], "cron: ifadeler");
  const toml = readFileSync(join(dir, "wrangler.toml"), "utf8");
  check(/crons = \["17 \* \* \* \*", "\*\/10 \* \* \* \*"\]/.test(toml), "cron: wrangler.toml iki tetikleyici");

  // Sahne: hat durmuş (yeni bekleyen, 40 dk) + süresi dolmuş bir oturum (temizlik siler).
  const H1 = H0 + 2 * GUN_MS;
  await satirEkle(Y1, { gun: "2026-11-26", durum: "sirada", gelis: H1 });
  await db.prepare("INSERT INTO oturum (ozet, kullanici_id, bitis) VALUES ('eski-oturum-ozeti', ?, ?)").bind(patronId, H1 - 1000).run();
  const oturumVarMi = async () => Boolean(await db.prepare("SELECT 1 AS x FROM oturum WHERE ozet = 'eski-oturum-ozeti'").first());
  const oturumKuruldu = await oturumVarMi();
  const hatOnce = await olaySay("HAT_DURDU");

  const ctx1 = ctxYeni();
  esit(zamanli({ cron: CRON_TEMIZLIK }, fenv, ctx1, H1 + 40 * DAKIKA), "temizlik", "cron 17: temizlik seçildi");
  await Promise.all(ctx1.isler);
  esit(await olaySay("HAT_DURDU"), hatOnce, "cron 17: hat denetimi çalışmadı");
  check(!(await oturumVarMi()), "cron 17: temizlik çalıştı (süresi dolan oturum silindi)");

  await db.prepare("INSERT INTO oturum (ozet, kullanici_id, bitis) VALUES ('eski-oturum-ozeti', ?, ?)").bind(patronId, H1 - 1000).run();
  const ctx2 = ctxYeni();
  fcmCagrilar.length = 0;
  esit(zamanli({ cron: CRON_HAT }, fenv, ctx2, H1 + 40 * DAKIKA), "hat", "cron */10: hat denetimi seçildi");
  await Promise.all(ctx2.isler);
  esit(await olaySay("HAT_DURDU"), hatOnce + 1, "cron */10: hat denetimi çalıştı");
  esit(fcmCagrilar.length, 1, "cron */10: patron itildi");
  check(await oturumVarMi(), "cron */10: temizlik çalışmadı (oturum duruyor)");
  check(oturumKuruldu, "cron: test oturumu kuruldu");
}

// ---------------------------------------------------------------- 8) KVKK: sunucu kodunda patron iletisi içeriksiz
{
  const kaynak = readFileSync(join(dir, "src/patron_bildirim.mjs"), "utf8");
  check(/return \{ data: \{ type: PATRON_ITME_TURU \}, veriYalniz: true \};/.test(kaynak), "KVKK: patron iletisi yalnız type + veriYalniz");
  esit(pb.patronIletisi(), { data: { type: "patron_olay" }, veriYalniz: true }, "KVKK: patronIletisi() değeri");
  check(!/console\./.test(kaynak), "KVKK: patron_bildirim.mjs log yazmaz");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " Yağhane patron bildirimi (Faz 3)");
if (bad) {
  process.exit(1);
}
