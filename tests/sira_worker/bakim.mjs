// T13 sunucu testleri: goc-bakim.sql migration, bakım aç/kapa (bakim_acik), makine saati hesabı + durakla,
// sayaç düzeltme (surum), periyodik bakım, günde 1 BAKIM_UYARI + ARIZA_KAYDI içeriksiz FCM itmesi,
// kasa_hareket aynı db.batch, op_id tekrarı, T4a kapalı gün 409 KAPANIS_VAR, iptal.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";
import { gocsuzYap } from "./gocsuz.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const { handle, zamanli, CRON_HAT } = await import(join(dir, "worker.js"));
const pb = await import(join(dir, "src/patron_bildirim.mjs"));
const { DAKIKA, SAAT, GUN_MS } = await import(join(dir, "src/zaman.mjs"));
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

const T = Date.parse("2026-12-05T07:00:00Z"); // 10:00 Türkiye
const SITE = "https://sira.zeytindefteri.tr";
const TUZ = "test-gizli-tuz-0123456789abcdef0123456789";

const db = new D1();
db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
gocsuzYap(db);
for (const dosya of ["goc-patron.sql", "goc-olay.sql", "goc-olay-kod.sql", "goc-cari.sql", "goc-kasa.sql"]) {
  db.exec(readFileSync(join(dir, dosya), "utf8"));
}
const a1 = tohum.argumanlar(["--fabrika", "[FABRİKA]", "--kisa", "ortahan", "--ofis", "ofis1", "--havuzcu", "havuz1", "--tekrar", "2000"]);
db.exec(await tohum.tohumSql(a1, { ofis: "ofis-sifresi-1", havuzcu: "havuz-sifresi-1" }, T));
const a2 = tohum.argumanlar(["--fabrika", "[İKİNCİ]", "--kisa", "ikinci", "--ofis", "ofis2", "--havuzcu", "havuz2", "--tekrar", "2000"]);
db.exec(await tohum.tohumSql(a2, { ofis: "ofis-sifresi-2", havuzcu: "havuz-sifresi-2" }, T));
const Y1 = (await db.prepare("SELECT id FROM yaghane WHERE kisa_ad = 'ortahan'").first()).id;
const Y2 = (await db.prepare("SELECT id FROM yaghane WHERE kisa_ad = 'ikinci'").first()).id;

// FCM servis hesabı + sahte fetch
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
function op() {
  opSay++;
  return "op-bakim-" + opSay + "-" + simdi;
}
function sahteVeri(ad) {
  return "1." + ad.replace(/[^A-Za-z0-9_-]/g, "_") + "_".padEnd(36, "a");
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
  const headers = { "CF-Connecting-IP": "198.51.100.2", ...(B || {}) };
  const init = { method: yontem, headers };
  if (govde !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(govde);
  }
  const res = await handle(new Request(SITE + yol, init), fenv, { waitUntil() {} }, simdi);
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

const O = await giris("ofis1", "ofis-sifresi-1");
const H = await giris("havuz1", "havuz-sifresi-1");
const O2 = await giris("ofis2", "ofis-sifresi-2");

// Patron kullanıcısı ve FCM token'ı
check((await istek("POST", "/api/yaghane/kullanicilar", { kullanici_adi: "patron1", rol: "patron", sifre: "patron-sifre-1" }, O)).status === 201, "patron kullanıcısı eklendi");
const P = await giris("patron1", "patron-sifre-1");
esit((await istek("POST", "/api/yaghane/patron/cihaz", { fcm: "patronfcmb:" + "b".repeat(150), gece: 1 }, P)).status, 200, "patron cihaz kaydedildi");

// ---------------------------------------------------------------- 1) goc-bakim.sql yokken
{
  const g = await istek("GET", "/api/yaghane/gun", undefined, O);
  esit([g.status, g.body.ayar.bakim_acik, g.body.ayar.bakim_uyari], [200, false, []], "göç yokken /gun: bakim_acik false, uyari []");
  const ay = await istek("PUT", "/api/yaghane/ayar", { bakim_acik: 1 }, O);
  esit([ay.status, ay.body.hata], [503, "GOC_GEREKLI"], "göç yokken bakim_acik açma 503 GOC_GEREKLI");
  const bk = await istek("GET", "/api/yaghane/bakim", undefined, O);
  esit([bk.status, bk.body.hata], [503, "GOC_GEREKLI"], "göç yokken GET /bakim 503 GOC_GEREKLI");
  const mk = await istek("POST", "/api/yaghane/bakim/makine", { ad: "Dekantör", tur: "DEKANTOR" }, O);
  esit([mk.status, mk.body.hata], [503, "GOC_GEREKLI"], "göç yokken POST /makine 503 GOC_GEREKLI");
}

// ---------------------------------------------------------------- 2) goc-bakim.sql migration + olay CHECK
{
  await db.prepare("INSERT INTO olay (id, yaghane_id, zaman, kod, sira_id, eski, yeni) VALUES (15, ?, ?, 'IPTAL', 1, 200, 0)").bind(Y1, simdi - 1000).run();
  await db.prepare("INSERT INTO olay (id, yaghane_id, zaman, kod, sira_id, eski, yeni) VALUES (18, ?, ?, 'HAT_DURDU', NULL, 45, NULL)").bind(Y1, simdi - 500).run();
  db.exec(readFileSync(join(dir, "goc-bakim.sql"), "utf8"));
  const kalan = (await db.prepare("SELECT id, kod FROM olay WHERE id IN (15, 18) ORDER BY id").all()).results;
  esit(kalan, [{ id: 15, kod: "IPTAL" }, { id: 18, kod: "HAT_DURDU" }], "goc-bakim.sql eski olay satırlarını ve kimliklerini korur");

  let gecersizHata = false;
  try {
    await db.prepare("INSERT INTO olay (yaghane_id, zaman, kod) VALUES (?, ?, 'GECERSIZ_KOD')").bind(Y1, simdi).run();
  } catch {
    gecersizHata = true;
  }
  check(gecersizHata, "olay tablosunda geçersiz kod CHECK tarafından reddedilir");

  // bakim_acik varsayılanı 0: yazma 409 BAKIM_KAPALI, GET ise boş döner
  const kapaliGet = await istek("GET", "/api/yaghane/bakim", undefined, O);
  esit([kapaliGet.status, kapaliGet.body.bakim_acik], [200, false], "göç sonrası varsayılan bakim_acik false");
  const kapaliYaz = await istek("POST", "/api/yaghane/bakim/makine", { ad: "Dekantör", tur: "DEKANTOR" }, O);
  esit([kapaliYaz.status, kapaliYaz.body.hata], [409, "BAKIM_KAPALI"], "bakim_acik=0 iken makine ekleme 409 BAKIM_KAPALI");

  // Aç
  esit((await istek("PUT", "/api/yaghane/ayar", { bakim_acik: 1, kasa_acik: 1 }, O)).status, 200, "bakim_acik ve kasa_acik açıldı");
  const hGet = await istek("GET", "/api/yaghane/bakim", undefined, H);
  esit(hGet.status, 403, "havuzcu GET /bakim -> 403");
  const hPost = await istek("POST", "/api/yaghane/bakim/makine", { ad: "X", tur: "KIRICI" }, H);
  esit(hPost.status, 403, "havuzcu POST /makine -> 403");
}

// ---------------------------------------------------------------- 3) Sayaç hesabı, durakla, Sayaç düzelt, Periyodik bakım
let dekantorId = 0;
let kiriciId = 0;
{
  const r1 = await istek("POST", "/api/yaghane/bakim/makine", { ad: "Dekantör 1", tur: "DEKANTOR", periyot_saat: 500, sayac_baz_saat: 100, son_bakim_saat: 0 }, O);
  esit([r1.status, r1.body.makine.guncel_saat, r1.body.makine.kalan_saat], [201, 100, 400], "Dekantör başlangıç saati 100, kalan 400");
  dekantorId = r1.body.makine.id;

  const r2 = await istek("POST", "/api/yaghane/bakim/makine", { ad: "Kırıcı", tur: "KIRICI", periyot_saat: 300, sayac_baz_saat: 50, son_bakim_saat: 0 }, O);
  esit(r2.status, 201, "Kırıcı eklendi");
  kiriciId = r2.body.makine.id;

  // Diğer fabrika açıkken bile başka fabrikanın makinesine erişemez
  esit((await istek("PUT", "/api/yaghane/ayar", { bakim_acik: 1 }, O2)).status, 200, "O2 bakim_acik açıldı");
  esit((await istek("PUT", "/api/yaghane/bakim/makine/" + dekantorId, { surum: 1, ad: "Hack" }, O2)).status, 404, "başka fabrika makineyi göremez");

  // Biten sıra ekle: 2 saat süren (sayac_baz_zaman=T öncesi başlayan ama T..T+2*SAAT'te biten)
  const s1 = await istek("POST", "/api/yaghane/sira", { op_id: op(), gelis: T - 3 * SAAT, kg: 600, kap: "kasa", kasa: 20 }, H);
  await db.prepare("UPDATE sira SET durum = 'bitti', baslama = ?, bitis = ? WHERE id = ?").bind(T - SAAT, T + 2 * SAAT, s1.body.id).run();
  // T öncesi bitmiş eski sıra: sayaca GİRMEZ
  const s0 = await istek("POST", "/api/yaghane/sira", { op_id: op(), gelis: T - 10 * SAAT, kg: 300, kap: "kasa", kasa: 10 }, H);
  await db.prepare("UPDATE sira SET durum = 'bitti', baslama = ?, bitis = ? WHERE id = ?").bind(T - 8 * SAAT, T - 4 * SAAT, s0.body.id).run();

  simdi = T + 3 * SAAT;
  const b1 = await istek("GET", "/api/yaghane/bakim", undefined, O);
  const d1 = b1.body.makineler.find((m) => m.id === dekantorId);
  // baz=T olan makine: s1 [T-1h, T+2h] -> max(bas, T) = T -> +2 saat -> 102
  esit(d1.guncel_saat, 102, "sadece baz zaman sonrası işleme süresi (+2 saat) eklendi -> 102");

  // Aktif sıra + durakla / devam
  const s2 = await istek("POST", "/api/yaghane/sira", { op_id: op(), gelis: simdi, kg: 500, kap: "kasa", kasa: 18 }, H);
  esit((await istek("POST", "/api/yaghane/sira/" + s2.body.id + "/baslat", { op_id: op() }, H)).status, 200, "s2 başlatıldı");
  simdi += SAAT; // 1 saat çalıştı
  esit((await istek("POST", "/api/yaghane/durakla", { durakla: true }, O)).status, 200, "hat duraklatıldı");
  simdi += 30 * DAKIKA; // 30 dk durdu
  esit((await istek("POST", "/api/yaghane/durakla", { durakla: false }, O)).status, 200, "hat devam");
  simdi += 30 * DAKIKA; // 30 dk daha çalıştı (toplam 1.5 saat)
  esit((await istek("POST", "/api/yaghane/sira/" + s2.body.id + "/bitti", { op_id: op() }, H)).status, 200, "s2 bitti");

  const b2 = await istek("GET", "/api/yaghane/bakim", undefined, O);
  const d2 = b2.body.makineler.find((m) => m.id === dekantorId);
  esit(d2.guncel_saat, 103.5, "duraklama süresi düşüldükten sonra net 1.5 saat daha eklendi -> 103.5");

  // Sayaç düzelt: yanlış sürüm 409, doğru sürümle 480'e çek (periyot 500 -> kalan 20 <= 50)
  const yanlisSurum = await istek("POST", "/api/yaghane/bakim/makine/" + dekantorId + "/sayac", { guncel_saat: 480, surum: 99 }, O);
  esit([yanlisSurum.status, yanlisSurum.body.hata], [409, "CAKISMA"], "sayaç düzeltme yanlış sürümde 409");
  const sd = await istek("POST", "/api/yaghane/bakim/makine/" + dekantorId + "/sayac", { guncel_saat: 480, surum: d2.surum }, O);
  esit([sd.status, sd.body.makine.guncel_saat, sd.body.makine.kalan_saat, sd.body.makine.uyari, sd.body.makine.surum], [200, 480, 20, true, 2], "sayaç 480 -> kalan 20, uyari=true, surum=2");
}

// ---------------------------------------------------------------- 4) /gun uyarısı + cron günde 1 BAKIM_UYARI + ARIZA_KAYDI
{
  const g = await istek("GET", "/api/yaghane/gun", undefined, O);
  esit([g.body.ayar.bakim_acik, g.body.ayar.bakim_uyari.length, g.body.ayar.bakim_uyari[0].ad, g.body.ayar.bakim_uyari[0].kalan_saat], [true, 1, "Dekantör 1", 20], "/gun cevabında yaklaşan bakım uyarısı var");

  fcmCagrilar.length = 0;
  esit(await pb.hatDenetle(fenv, simdi), 1, "cron hatDenetle 1 adet BAKIM_UYARI yazdı");
  esit(fcmCagrilar.length, 1, "patrona 1 adet FCM itildi");
  esit(fcmCagrilar[0].data, { type: "patron_olay" }, "FCM itmesi tamamen içeriksiz (sadece type: patron_olay)");
  check(!("notification" in fcmCagrilar[0]), "FCM itmesinde notification başlık/metni yok");

  // Aynı yağhane gününde tekrar çalışınca ikinci BAKIM_UYARI YAZILMAZ
  esit(await pb.hatDenetle(fenv, simdi + 2 * SAAT), 0, "aynı yağhane gününde ikinci BAKIM_UYARI yazılmaz");
  esit(fcmCagrilar.length, 1, "ikinci itme olmadı");

  // Ertesi yağhane gününde yeniden 1 olay yazar
  const ertesiGun = simdi + GUN_MS;
  esit(await pb.hatDenetle(fenv, ertesiGun), 1, "ertesi yağhane gününde yeni BAKIM_UYARI yazılır");

  // /olaylar: BAKIM_UYARI için makine_ad var, IPTAL'de ekstra alan yok
  const ol = await istek("GET", "/api/yaghane/olaylar?sonra=0&limit=50", undefined, P);
  const bkOl = ol.body.olaylar.find((x) => x.kod === "BAKIM_UYARI");
  const ipOl = ol.body.olaylar.find((x) => x.kod === "IPTAL");
  esit([bkOl.makine_ad, bkOl.eski, bkOl.yeni, ipOl.makine_ad], ["Dekantör 1", 20, 500, undefined], "/olaylar yalnız bakım olaylarına makine_ad ekler");

  // PERIYODIK bakım girilince son_bakim_saat = guncel_saat (480) olur ve uyari kapanır
  const pbKayit = await istek("POST", "/api/yaghane/bakim/kayit", {
    op_id: op(),
    makine_id: dekantorId,
    tur: "PERIYODIK",
    durus_dk: 30,
    veri_sifreli: sahteVeri("periyodik"),
  }, O);
  esit([pbKayit.status, pbKayit.body.makine.son_bakim_saat, pbKayit.body.makine.kalan_saat, pbKayit.body.makine.uyari], [201, 480, 500, false], "PERIYODIK bakım son_bakim_saat'i sıfırlar");

  // ARIZA kaydı -> ARIZA_KAYDI olayı + içeriksiz FCM (son_bakim_saat değişmez)
  fcmCagrilar.length = 0;
  const ctxA = { isler: [], waitUntil(p) { this.isler.push(p); } };
  const arizaRes = await handle(new Request(SITE + "/api/yaghane/bakim/kayit", {
    method: "POST",
    headers: { "CF-Connecting-IP": "198.51.100.2", "Content-Type": "application/json", ...O },
    body: JSON.stringify({ op_id: op(), makine_id: kiriciId, tur: "ARIZA", durus_dk: 45, veri_sifreli: sahteVeri("ariza") }),
  }), fenv, ctxA, simdi);
  await Promise.all(ctxA.isler);
  esit(arizaRes.status, 201, "ARIZA kaydı 201");
  esit(fcmCagrilar.length, 1, "ARIZA kaydı patrona içeriksiz FCM itti");
  esit(fcmCagrilar[0].data, { type: "patron_olay" }, "ARIZA FCM itmesi içeriksiz");
  const ol2 = await istek("GET", "/api/yaghane/olaylar?sonra=0&limit=50", undefined, P);
  const arOl = ol2.body.olaylar.find((x) => x.kod === "ARIZA_KAYDI");
  esit([Boolean(arOl), arOl.makine_ad], [true, "Kırıcı"], "ARIZA_KAYDI olayında makine_ad var");
}

// ---------------------------------------------------------------- 5) Kasa bağlama (db.batch), op_id tekrarı, T4a kapalı gün, iptal
{
  const opB = op();
  const opK = op() + "-kasa";
  const k1 = await istek("POST", "/api/yaghane/bakim/kayit", {
    op_id: opB,
    makine_id: dekantorId,
    tur: "PARCA",
    durus_dk: 15,
    veri_sifreli: sahteVeri("parca"),
    kasa: { op_id: opK, veri_sifreli: sahteVeri("kasa1") },
  }, O);
  esit([k1.status, k1.body.kayit.kasa_op_id, k1.body.kayit.kasa_iptal], [201, opK, 0], "kasaya_yaz bakım ve kasa satırını birlikte yazar");

  const ksRow = await db.prepare("SELECT kaynak, veri_sifreli, iptal FROM kasa_hareket WHERE op_id = ?").bind(opK).first();
  esit([ksRow.kaynak, ksRow.veri_sifreli, ksRow.iptal], ["MASRAF", sahteVeri("kasa1"), 0], "kasa_hareket satırı MASRAF olarak şifreli yazıldı");

  // Aynı op_id tekrar gönderilirse 200 döner, kasa satırı çiftlenmez
  const tekrar = await istek("POST", "/api/yaghane/bakim/kayit", {
    op_id: opB,
    makine_id: dekantorId,
    tur: "PARCA",
    durus_dk: 15,
    veri_sifreli: sahteVeri("parca"),
    kasa: { op_id: opK, veri_sifreli: sahteVeri("kasa1") },
  }, O);
  const sayim = await db.prepare("SELECT COUNT(*) AS n FROM kasa_hareket WHERE op_id = ?").bind(opK).first();
  esit([tekrar.status, sayim.n], [200, 1], "op_id tekrarında 200 ve kasa satırı tek kalır");

  // Farklı op_id ile aynı kasa_op_id reddedilir (409)
  const cakis = await istek("POST", "/api/yaghane/bakim/kayit", {
    op_id: op(),
    makine_id: dekantorId,
    tur: "PARCA",
    veri_sifreli: sahteVeri("parca2"),
    kasa: { op_id: opK, veri_sifreli: sahteVeri("kasa2") },
  }, O);
  esit(cakis.status, 409, "farklı bakım op_id ile aynı kasa_op_id 409");

  // Gün kapat -> kapali_onay olmadan 409 KAPANIS_VAR, sonra kapali_onay=true ile yazılır
  esit((await istek("POST", "/api/yaghane/gun-kapanis", { gun: "2026-12-05", op_id: op(), veri_sifreli: sahteVeri("kapanis") }, O)).status, 201, "kasa günü kapatıldı");
  const kapaliOp = op();
  const kapaliRed = await istek("POST", "/api/yaghane/bakim/kayit", {
    op_id: kapaliOp,
    makine_id: dekantorId,
    tur: "ARIZA",
    veri_sifreli: sahteVeri("arizakasa"),
    kasa: { op_id: op() + "-kk", veri_sifreli: sahteVeri("kasakapali") },
  }, O);
  esit([kapaliRed.status, kapaliRed.body.hata], [409, "KAPANIS_VAR"], "kapalı günde onay yoksa 409 KAPANIS_VAR");
  const checkYazilmadi = await db.prepare("SELECT id FROM bakim_kayit WHERE op_id = ?").bind(kapaliOp).first();
  esit(checkYazilmadi, null, "409 KAPANIS_VAR'da bakim_kayit de yarım yazılmadı (atomik)");

  // Bağlı kaydı iptal et (kapalı gün -> önce 409, sonra kapali_onay=true ile iptal ve KASA_SILINDI)
  const iptRed = await istek("POST", "/api/yaghane/bakim/kayit/" + k1.body.kayit.id + "/iptal", {
    veri_sifreli: sahteVeri("iptbakim"),
    kasa_veri_sifreli: sahteVeri("iptkasa"),
  }, O);
  esit([iptRed.status, iptRed.body.hata], [409, "KAPANIS_VAR"], "kapalı gün bağlı masraf iptalinde önce 409 KAPANIS_VAR");

  const iptOk = await istek("POST", "/api/yaghane/bakim/kayit/" + k1.body.kayit.id + "/iptal", {
    veri_sifreli: sahteVeri("iptbakim"),
    kasa_veri_sifreli: sahteVeri("iptkasa"),
    kapali_onay: true,
  }, O);
  esit([iptOk.status, iptOk.body.kayit.iptal, iptOk.body.kayit.kasa_iptal], [200, 1, 1], "kapali_onay ile bakım ve bağlı kasa birlikte iptal oldu");
  const ksIpt = await db.prepare("SELECT iptal, veri_sifreli FROM kasa_hareket WHERE op_id = ?").bind(opK).first();
  esit([ksIpt.iptal, ksIpt.veri_sifreli], [1, sahteVeri("iptkasa")], "kasa_hareket soft-iptal edildi (silinmedi)");
  const kasaSilOlay = await db.prepare("SELECT kod FROM olay WHERE yaghane_id = ? AND kod = 'KASA_SILINDI'").bind(Y1).first();
  esit(Boolean(kasaSilOlay), true, "bağlı kasa iptalinde KASA_SILINDI olayı yazıldı");

  // DELETE ucu yok
  const del = await istek("DELETE", "/api/yaghane/bakim/kayit/" + k1.body.kayit.id, undefined, O);
  check(del.status === 404 || del.status === 405, "bakım kaydı DELETE ucu yok");
}

// ---------------------------------------------------------------- 6) goc-sms.sql + goc-bakim.sql sıralı göç
{
  const siraDb = new D1();
  siraDb.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
  gocsuzYap(siraDb);
  const oncekiGocler = [
    "goc-patron.sql",
    "goc-olay.sql",
    "goc-olay-kod.sql",
    "goc-cari.sql",
    "goc-kasa.sql",
    "goc-kantar.sql",
    "goc-sms.sql",
  ];
  for (const dosya of oncekiGocler) {
    siraDb.exec(readFileSync(join(dir, dosya), "utf8"));
  }
  siraDb.exec(
    "INSERT INTO yaghane (id, ad, kisa_ad, kapasite_kg_saat, gun_baslangic, olusturma) " +
      "VALUES (1, 'Sıralı Yağhane', 'sirali', 1000, '05:00', 1000)"
  );
  await siraDb.prepare("INSERT INTO olay (id, yaghane_id, zaman, kod) VALUES (3, 1, 2000, 'IPTAL')").run();
  await siraDb.prepare("INSERT INTO olay (id, yaghane_id, zaman, kod) VALUES (7, 1, 3000, 'SMS_DURDU')").run();

  siraDb.exec(readFileSync(join(dir, "goc-bakim.sql"), "utf8"));

  const korunanlar = (await siraDb.prepare("SELECT id, kod FROM olay ORDER BY id").all()).results;
  esit(
    korunanlar,
    [{ id: 3, kod: "IPTAL" }, { id: 7, kod: "SMS_DURDU" }],
    "goc-sms.sql sonrası goc-bakim.sql mevcut SMS_DURDU satırını ve kimlikleri korur"
  );

  for (const kod of ["SMS_DURDU", "BAKIM_UYARI", "ARIZA_KAYDI"]) {
    let yazildi = true;
    try {
      await siraDb.prepare("INSERT INTO olay (yaghane_id, zaman, kod) VALUES (1, 4000, ?)").bind(kod).run();
    } catch {
      yazildi = false;
    }
    check(yazildi, "goc-sms + goc-bakim sonrası olay kodu yazılır: " + kod);
  }

  let reddedildi = false;
  try {
    await siraDb.prepare("INSERT INTO olay (yaghane_id, zaman, kod) VALUES (1, 5000, 'GECERSIZ_KOD')").run();
  } catch {
    reddedildi = true;
  }
  check(reddedildi, "goc-sms + goc-bakim sonrası geçersiz olay kodu yine reddedilir");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " Yağhane makine ve bakım (worker)");
if (bad) {
  process.exit(1);
}
