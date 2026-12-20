// T11 otomatik SMS sunucu testleri: göçsüz 503 GOC_GEREKLI, sms_acik=0 yalıtımı, gerçek anahtar.js
// şifrelemesi + tüm D1 dökümünde numara yokluğu, tek-gönderim kilidi, eşzamanlı yarış, Netgsm/Mutlucell/
// webhook/SMS_KOPRU_URL adaptörleri, SMS_DURDU + patron itmesi, günlük limit, belirsiz yanıt ve 24s temizlik.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const { handle, zamanli, CRON_HAT } = await import(join(dir, "worker.js"));
const { sablonMetni } = await import(join(dir, "src/sms.mjs"));
const { DAKIKA, GUN_MS } = await import(join(dir, "src/zaman.mjs"));
const anahtar = await import(join(root, "web/sira/yaghane/js/anahtar.js"));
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

const db = new D1();
db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
const a1 = tohum.argumanlar(["--fabrika", "Örnek Yağhane", "--kisa", "ortahan", "--ofis", "ofis1", "--havuzcu", "havuz1", "--tekrar", "2000"]);
db.exec(await tohum.tohumSql(a1, { ofis: "ofis-sifresi-1", havuzcu: "havuz-sifresi-1" }, T));
const a2 = tohum.argumanlar(["--fabrika", "İkinci Yağhane", "--kisa", "ikinci", "--ofis", "ofis2", "--havuzcu", "havuz2", "--tekrar", "2000"]);
db.exec(await tohum.tohumSql(a2, { ofis: "ofis-sifresi-2", havuzcu: "havuz-sifresi-2" }, T));
const Y1 = (await db.prepare("SELECT id FROM yaghane WHERE kisa_ad = 'ortahan'").first()).id;
const Y2 = (await db.prepare("SELECT id FROM yaghane WHERE kisa_ad = 'ikinci'").first()).id;

// FCM servis hesabı + mock fetch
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

const webhookCagrilar = [];
const netgsmCagrilar = [];
const mutlucellCagrilar = [];
const kopruCagrilar = [];
const fcmCagrilar = [];
let webhookDavranis = () => new Response(JSON.stringify({ ok: true }), { status: 200 });
let netgsmDavranis = () => new Response(JSON.stringify({ code: "00", jobid: "ng-1" }), { status: 200 });
let mutlucellDavranis = () => new Response("$998877#1.0", { status: 200 });
let kopruDavranis = () => new Response(JSON.stringify({ ok: true }), { status: 200 });

globalThis.fetch = async (url, opt) => {
  const u = String(url);
  if (u === "https://oauth2.googleapis.com/token") {
    return new Response(JSON.stringify({ access_token: "tok-1", expires_in: 3600 }), { status: 200 });
  }
  if (u.includes("fcm.googleapis.com")) {
    fcmCagrilar.push(JSON.parse(opt.body).message);
    return new Response(JSON.stringify({ name: "msg/1" }), { status: 200 });
  }
  if (u.includes("webhook.example.test")) {
    webhookCagrilar.push({ headers: opt.headers, body: JSON.parse(opt.body) });
    return webhookDavranis();
  }
  if (u.includes("netgsm.com.tr")) {
    netgsmCagrilar.push({ headers: opt.headers, body: JSON.parse(opt.body) });
    return netgsmDavranis();
  }
  if (u.includes("mutlucell.com")) {
    mutlucellCagrilar.push({ headers: opt.headers, body: opt.body });
    return mutlucellDavranis();
  }
  if (u.includes("kopru.example.test")) {
    kopruCagrilar.push({ headers: opt.headers, body: JSON.parse(opt.body) });
    return kopruDavranis();
  }
  throw new Error("beklenmeyen fetch: " + u);
};

const baseEnv = {
  DB: db,
  GIZLI_TUZ: TUZ,
  SITE_ORIGIN: SITE,
  FCM_SERVIS_HESABI: JSON.stringify(hesap),
  SMS_WEBHOOK_URL: "https://webhook.example.test/sms",
  SMS_WEBHOOK_ANAHTAR: "wh-gizli",
  NETGSM_USER: "850123",
  NETGSM_PASSWORD: "ng-pw",
  NETGSM_HEADER: "ORNEKYAG",
  MUTLUCELL_USER: "mc-user",
  MUTLUCELL_PASSWORD: "mc-pw",
  MUTLUCELL_ORG: "ORNEK&YAG",
};

let simdi = T;
let opSayac = 1;
const op = () => "op-sms-" + opSayac++;
function ctxYeni() {
  return {
    isler: [],
    waitUntil(p) {
      this.isler.push(p);
    },
  };
}
async function istek(yontem, yol, govde, cerez, e = baseEnv) {
  const headers = { "CF-Connecting-IP": "203.0.113.10" };
  if (cerez) {
    headers.Cookie = cerez;
  }
  const init = { method: yontem, headers };
  if (govde !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(govde);
  }
  const ctx = ctxYeni();
  const r = await handle(new Request(SITE + yol, init), e, ctx, simdi);
  await Promise.allSettled(ctx.isler);
  const text = await r.text();
  return { status: r.status, body: text ? JSON.parse(text) : null, headers: r.headers };
}
async function giris(ad, sifre) {
  const r = await handle(
    new Request(SITE + "/api/yaghane/giris", {
      method: "POST",
      headers: { "CF-Connecting-IP": "203.0.113.10", "Content-Type": "application/json" },
      body: JSON.stringify({ kullanici_adi: ad, sifre }),
    }),
    baseEnv,
    ctxYeni(),
    simdi
  );
  return r.headers.get("set-cookie").split(";")[0];
}
const O1 = await giris("ofis1", "ofis-sifresi-1");
const H1 = await giris("havuz1", "havuz-sifresi-1");
const O2 = await giris("ofis2", "ofis-sifresi-2");

// Patron kullanıcı + cihaz kaydı (SMS_DURDU itmesi için)
await istek("POST", "/api/yaghane/kullanicilar", { kullanici_adi: "patron1", sifre: "patron-sifresi-1", rol: "patron" }, O1);
const P1 = await giris("patron1", "patron-sifresi-1");
const cihazR = await istek("POST", "/api/yaghane/patron/cihaz", { fcm: "fcm-patron-sms-1-" + "x".repeat(60), gece: 1 }, P1);
esit(cihazR.status, 200, "patron cihazı kaydedilir");

// ---------------------------------------------------------------- 1) Göçsüz: 503 GOC_GEREKLI ve mevcut akış sağlam
{
  const g0 = await istek("GET", "/api/yaghane/gun", undefined, O1);
  esit([g0.status, "sms" in g0.body], [200, false], "göç yokken /gun çalışır ve sms alanı yoktur");
  for (const [m, u, b] of [
    ["GET", "/api/yaghane/sms", undefined],
    ["PUT", "/api/yaghane/sms/ayar", { sms_acik: 1 }],
    ["POST", "/api/yaghane/sms/kayit", { sira_id: 1, paketler: [] }],
    ["GET", "/api/yaghane/sms/bekleyen", undefined],
    ["POST", "/api/yaghane/sms/gonder", { id: 1, tel: "905321112233" }],
    ["POST", "/api/yaghane/sms/temizle", {}],
  ]) {
    const r = await istek(m, u, b, O1);
    esit([r.status, r.body.hata], [503, "GOC_GEREKLI"], "göç yokken " + m + " " + u + " 503 GOC_GEREKLI");
  }
  const cronCtx = ctxYeni();
  zamanli({ cron: CRON_HAT }, baseEnv, cronCtx, simdi);
  await Promise.allSettled(cronCtx.isler);
  check(true, "göç yokken cron hata vermedi");
}

// Gerçek göç dosyasını uygula
db.exec(readFileSync(join(dir, "goc-sms.sql"), "utf8"));

// ---------------------------------------------------------------- 2) Göç var, sms_acik=0 + yetki + doğrulama
{
  const g1 = await istek("GET", "/api/yaghane/gun", undefined, O1);
  esit([g1.status, "sms" in g1.body], [200, false], "sms_acik=0 iken /gun cevabında sms alanı yoktur");
  const d0 = await istek("GET", "/api/yaghane/sms", undefined, O1);
  esit([d0.status, d0.body.acik, d0.body.esik_kisi, d0.body.gunluk_limit, d0.body.durdu], [200, false, 2, 200, false], "GET /sms varsayılanlar");

  // Havuzcu 403
  esit((await istek("GET", "/api/yaghane/sms", undefined, H1)).status, 403, "havuzcu GET /sms 403");
  esit((await istek("PUT", "/api/yaghane/sms/ayar", { sms_acik: 1 }, H1)).status, 403, "havuzcu PUT /sms/ayar 403");
  esit((await istek("POST", "/api/yaghane/sms/kayit", { sira_id: 1, paketler: [] }, H1)).status, 403, "havuzcu POST /sms/kayit 403");

  // sms_acik=0 iken numara reddedilir ve tabloda 0 satır kalır
  const mTmp = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 5, kg: 300 }, O1);
  const red = await istek(
    "POST",
    "/api/yaghane/sms/kayit",
    { sira_id: mTmp.body.id, paketler: [{ tur: "SIRA_YAKLASTI", tel_sifreli: "1." + "A".repeat(52) }] },
    O1
  );
  esit([red.status, red.body.hata], [409, "SMS_KAPALI"], "sms_acik=0 iken kayıt 409 SMS_KAPALI");
  esit((await db.prepare("SELECT COUNT(*) AS n FROM sms_kuyruk").first()).n, 0, "sms_acik=0 iken tabloda 0 satır");
  await istek("POST", "/api/yaghane/sira/" + mTmp.body.id + "/iptal", { op_id: op(), beklenen: "sirada" }, O1);

  // Geçersiz ayar reddi
  esit((await istek("PUT", "/api/yaghane/sms/ayar", { sms_acik: 2 }, O1)).status, 400, "sms_acik=2 400");
  esit((await istek("PUT", "/api/yaghane/sms/ayar", { sms_esik_kisi: 0 }, O1)).status, 400, "esik=0 400");
  esit((await istek("PUT", "/api/yaghane/sms/ayar", { sms_esik_kisi: 11 }, O1)).status, 400, "esik=11 400");
  esit((await istek("PUT", "/api/yaghane/sms/ayar", { sms_gunluk_limit: 2001 }, O1)).status, 400, "limit=2001 400");
  esit((await istek("PUT", "/api/yaghane/sms/ayar", { sms_saglayici: "diger" }, O1)).status, 400, "bilinmeyen saglayici 400");
}

// Gerçek fabrika anahtarı hazırla
const sir = anahtar.yeniSir();
const vKey = await anahtar.veriAnahtari(sir, "ortahan");
const TEL1 = "905321112233";
const TEL2 = "905339998877";
async function sifreliPaket(siraId, tur, tel) {
  const opId = "sms:" + Y1 + ":" + siraId + ":" + tur;
  return { tur, tel_sifreli: await anahtar.kayitSifrele(vKey, "ortahan", "sms_kuyruk", opId, { tel }) };
}

// Tüm D1 tablolarındaki tüm satırları metin dökümü olarak birleştirir (gizlilik kanıtı için).
async function d1TumDokum() {
  const tablolar = (await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()).results.map((r) => r.name);
  let dokum = "";
  for (const t of tablolar) {
    const satirlar = (await db.prepare("SELECT * FROM " + t).all()).results;
    dokum += JSON.stringify(satirlar);
  }
  return dokum;
}

// ---------------------------------------------------------------- 3) Şifreli geçici geçiş, tek-gönderim, gizlilik dökümü
{
  const ac = await istek(
    "PUT",
    "/api/yaghane/sms/ayar",
    { sms_acik: 1, sms_esik_kisi: 2, sms_saglayici: "webhook", sms_gunluk_limit: 200 },
    O1
  );
  esit([ac.status, ac.body.acik, ac.body.saglayici], [200, true, "webhook"], "SMS açılır");

  const m1 = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 4, kg: 400 }, O1);
  const m2 = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 4, kg: 400 }, O1);
  const m3 = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 4, kg: 400 }, O1);
  const m4 = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 4, kg: 400 }, O1);

  const p4Yak = await sifreliPaket(m4.body.id, "SIRA_YAKLASTI", TEL1);
  const p4Bit = await sifreliPaket(m4.body.id, "SIKIM_BITTI", TEL1);
  const k1 = await istek("POST", "/api/yaghane/sms/kayit", { sira_id: m4.body.id, paketler: [p4Yak, p4Bit] }, O1);
  esit([k1.status, k1.body.eklenen], [201, 2], "m4 için 2 şifreli SMS kaydı");
  // Aynı op_id ile tekrar kayıt eklenmez
  const kTekrar = await istek("POST", "/api/yaghane/sms/kayit", { sira_id: m4.body.id, paketler: [p4Yak, p4Bit] }, O1);
  esit([kTekrar.status, kTekrar.body.eklenen], [201, 0], "aynı op_id tekrarında çift satır oluşmaz");

  // Başka fabrikanın sırasına kayıt (kapalıyken 409, açıkken 404)
  esit((await istek("POST", "/api/yaghane/sms/kayit", { sira_id: m4.body.id, paketler: [p4Yak] }, O2)).status, 409, "ikinci fabrika kapalıyken 409");
  await istek("PUT", "/api/yaghane/sms/ayar", { sms_acik: 1 }, O2);
  esit((await istek("POST", "/api/yaghane/sms/kayit", { sira_id: m4.body.id, paketler: [p4Yak] }, O2)).status, 404, "başka fabrika kendi açık olsa da kayıt atamaz");
  await istek("PUT", "/api/yaghane/sms/ayar", { sms_acik: 0 }, O2);

  // Şu an m4'ün önünde 3 kişi (m1, m2, m3) var → henüz tetiklenmedi
  const b0 = await istek("GET", "/api/yaghane/sms/bekleyen", undefined, O1);
  esit(b0.body.bekleyen.length, 0, "eşik (2) üstündeyken tetiklenmez");

  // D1 dökümünde düz numara YOK (yalnız şifreli paket var)
  const dokumBeklerken = await d1TumDokum();
  check(!dokumBeklerken.includes(TEL1) && !dokumBeklerken.includes("5321112233"), "beklerken D1 dökümünde düz numara yok");
  check(dokumBeklerken.includes(p4Yak.tel_sifreli), "beklerken yalnız şifreli paket kuyrukta");

  // m1 başlar → m4'ün önünde 2 kişi (m2, m3) kalır → SIRA_YAKLASTI tetiklenir
  const basOp = op();
  await istek("POST", "/api/yaghane/sira/" + m1.body.id + "/baslat", { op_id: basOp }, O1);
  // Tekrar op_id ve sonraki ilerleme ikinci SIRA_YAKLASTI oluşturmaz
  await istek("POST", "/api/yaghane/sira/" + m1.body.id + "/baslat", { op_id: basOp }, O1);
  await istek("POST", "/api/yaghane/sira/" + m1.body.id + "/bitti", { op_id: op(), yag_kg: 80 }, O1);

  const b1 = await istek("GET", "/api/yaghane/sms/bekleyen", undefined, O1);
  esit(b1.body.bekleyen.length, 1, "m4 SIRA_YAKLASTI tek kez tetiklendi");
  esit(b1.body.bekleyen[0].op_id, "sms:" + Y1 + ":" + m4.body.id + ":SIRA_YAKLASTI", "beklenen op_id formatı");

  // Tarayıcı köprüsü çözümü + eşzamanlı iki /gonder yarışı
  const cozulen = await anahtar.kayitCoz(vKey, "ortahan", "sms_kuyruk", b1.body.bekleyen[0].op_id, b1.body.bekleyen[0].tel_sifreli);
  esit(cozulen, { tel: TEL1 }, "tarayıcı şifreli paketi op_id AAD ile çözer");

  webhookCagrilar.length = 0;
  const [gA, gB] = await Promise.all([
    istek("POST", "/api/yaghane/sms/gonder", { id: b1.body.bekleyen[0].id, tel: cozulen.tel }, O1),
    istek("POST", "/api/yaghane/sms/gonder", { id: b1.body.bekleyen[0].id, tel: cozulen.tel }, O1),
  ]);
  esit(webhookCagrilar.length, 1, "eşzamanlı iki gönderimde sağlayıcı yalnız 1 kez çağrılır");
  check((gA.status === 200 && gA.body.ok) || (gB.status === 200 && gB.body.ok), "biri başarıyla gönderdi");
  const gonderilenMesaj = webhookCagrilar[0].body.mesaj;
  // Rastgele 22 karakterlik base64url token "kg"/"TL" harf çiftini (~%1), 4 haneli kod "400" içerebilir;
  // KVKK şablon denetimi token ve kod çıkarılarak kararlı yapılır.
  const sablonKismi = gonderilenMesaj.split(m4.body.token).join("").split(m4.body.kod).join("");
  check(
    gonderilenMesaj.length <= 155 &&
      gonderilenMesaj.includes("Örnek Yağhane") &&
      gonderilenMesaj.includes(m4.body.kod) &&
      gonderilenMesaj.includes(SITE + "/" + m4.body.token) &&
      !sablonKismi.includes("kg") &&
      !sablonKismi.includes("TL") &&
      !sablonKismi.includes("400"),
    "şablon KVKK uyumlu, isim/kg/tutar yok, ≤ 155 karakter"
  );
  esit(webhookCagrilar[0].headers["idempotency-key"] || webhookCagrilar[0].headers["Idempotency-Key"], b1.body.bekleyen[0].op_id, "Idempotency-Key op_id");

  // SIRA_YAKLASTI gönderildikten sonra o satırın tel_sifreli'si NULL
  const satYak = await db.prepare("SELECT durum, tel_sifreli FROM sms_kuyruk WHERE id = ?").bind(b1.body.bekleyen[0].id).first();
  esit([satYak.durum, satYak.tel_sifreli], ["GONDERILDI", null], "gönderim sonrası tel_sifreli NULL");

  // m2 ve m3 iptal edilir; m4 başlar ve biter → SIKIM_BITTI tetiklenir
  await istek("POST", "/api/yaghane/sira/" + m2.body.id + "/iptal", { op_id: op(), beklenen: "sirada" }, O1);
  await istek("POST", "/api/yaghane/sira/" + m3.body.id + "/iptal", { op_id: op(), beklenen: "sirada" }, O1);
  await istek("POST", "/api/yaghane/sira/" + m4.body.id + "/baslat", { op_id: op() }, O1);
  await istek("POST", "/api/yaghane/sira/" + m4.body.id + "/bitti", { op_id: op() }, O1);

  const b2 = await istek("GET", "/api/yaghane/sms/bekleyen", undefined, O1);
  esit([b2.body.bekleyen.length, b2.body.bekleyen[0].tur], [1, "SIKIM_BITTI"], "sıkım bitince SIKIM_BITTI tetiklenir");
  const coz2 = await anahtar.kayitCoz(vKey, "ortahan", "sms_kuyruk", b2.body.bekleyen[0].op_id, b2.body.bekleyen[0].tel_sifreli);
  webhookCagrilar.length = 0;
  const g2 = await istek("POST", "/api/yaghane/sms/gonder", { id: b2.body.bekleyen[0].id, tel: coz2.tel }, O1);
  esit([g2.status, g2.body.ok, webhookCagrilar.length], [200, true, 1], "SIKIM_BITTI gönderilir");
  // Sonradan yağ yazılsa da ikinci SIKIM_BITTI atılmaz
  await istek("POST", "/api/yaghane/sira/" + m4.body.id + "/yag", { op_id: op(), yag_kg: 75 }, O1);
  esit((await istek("GET", "/api/yaghane/sms/bekleyen", undefined, O1)).body.bekleyen.length, 0, "yag yazınca ikinci SIKIM_BITTI tetiklenmez");

  // TAM D1 GİZLİLİK DÖKÜMÜ: m4 için hiç numara (düz ya da şifreli) kalmadı
  const tamDokum = await d1TumDokum();
  check(!tamDokum.includes(TEL1) && !tamDokum.includes("5321112233"), "gönderim sonrası D1 dökümünde düz numara yok");
  check(!tamDokum.includes(p4Yak.tel_sifreli) && !tamDokum.includes(p4Bit.tel_sifreli), "gönderim sonrası D1 dökümünde şifreli numara da yok");

  // GET /sms son 20 numara içermez
  const oz = await istek("GET", "/api/yaghane/sms", undefined, O1);
  esit([oz.body.bugun_gonderilen, oz.body.son20.length], [2, 2], "GET /sms sayaç ve son 20");
  check(!JSON.stringify(oz.body).includes(TEL1) && !JSON.stringify(oz.body).includes("tel_sifreli"), "GET /sms cevabında numara yok");

  await istek("POST", "/api/yaghane/sira/" + m4.body.id + "/teslim", { op_id: op() }, O1);
  await istek("POST", "/api/yaghane/sira/" + m1.body.id + "/teslim", { op_id: op() }, O1);
}

// ---------------------------------------------------------------- 4) İptal, teslim, geri alma, kapatma ve temizle silmesi
{
  const mİp = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 3, kg: 250 }, O1);
  const mTe = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 3, kg: 250 }, O1);
  await istek("POST", "/api/yaghane/sms/kayit", { sira_id: mİp.body.id, paketler: [await sifreliPaket(mİp.body.id, "SIRA_YAKLASTI", TEL2)] }, O1);
  await istek("POST", "/api/yaghane/sms/kayit", { sira_id: mTe.body.id, paketler: [await sifreliPaket(mTe.body.id, "SIKIM_BITTI", TEL2)] }, O1);

  await istek("POST", "/api/yaghane/sira/" + mİp.body.id + "/iptal", { op_id: op(), beklenen: "sirada" }, O1);
  const sİp = await db.prepare("SELECT durum, tel_sifreli FROM sms_kuyruk WHERE sira_id = ?").bind(mİp.body.id).first();
  esit([sİp.durum, sİp.tel_sifreli], ["IPTAL", null], "iptal edilince tel_sifreli derhal NULL");

  await istek("POST", "/api/yaghane/sira/" + mTe.body.id + "/baslat", { op_id: op() }, O1);
  await istek("POST", "/api/yaghane/sira/" + mTe.body.id + "/bitti", { op_id: op(), yag_kg: 50 }, O1);
  // Bitti'den geri alınınca tetik_zaman sıfırlanır
  await istek("POST", "/api/yaghane/sira/" + mTe.body.id + "/geri", { op_id: op(), beklenen: "bitti" }, O1);
  const sGeri = await db.prepare("SELECT tetik_zaman, durum FROM sms_kuyruk WHERE sira_id = ?").bind(mTe.body.id).first();
  esit([sGeri.tetik_zaman, sGeri.durum], [null, "BEKLIYOR"], "bitti geri alınınca gönderilmemiş SIKIM_BITTI tetiği geri alınır");

  await istek("POST", "/api/yaghane/sira/" + mTe.body.id + "/bitti", { op_id: op(), yag_kg: 50 }, O1);
  await istek("POST", "/api/yaghane/sira/" + mTe.body.id + "/teslim", { op_id: op() }, O1);
  const sTe = await db.prepare("SELECT durum, tel_sifreli FROM sms_kuyruk WHERE sira_id = ?").bind(mTe.body.id).first();
  esit([sTe.durum, sTe.tel_sifreli], ["IPTAL", null], "teslim edilince bekleyen tel_sifreli derhal NULL");

  // Temizle düğmesi ve kapatınca silme
  const mTem = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 2, kg: 200 }, O1);
  await istek("POST", "/api/yaghane/sms/kayit", { sira_id: mTem.body.id, paketler: [await sifreliPaket(mTem.body.id, "SIKIM_BITTI", TEL2)] }, O1);
  const tem = await istek("POST", "/api/yaghane/sms/temizle", {}, O1);
  esit([tem.status, tem.body.temizlenen], [200, 1], "temizle ucu bekleyen numarayı siler");
  const dTem = await db.prepare("SELECT durum, tel_sifreli FROM sms_kuyruk WHERE sira_id = ?").bind(mTem.body.id).first();
  esit([dTem.durum, dTem.tel_sifreli], ["IPTAL", null], "temizle sonrası IPTAL ve NULL");

  const mKap = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 2, kg: 200 }, O1);
  await istek("POST", "/api/yaghane/sms/kayit", { sira_id: mKap.body.id, paketler: [await sifreliPaket(mKap.body.id, "SIKIM_BITTI", TEL2)] }, O1);
  await istek("PUT", "/api/yaghane/sms/ayar", { sms_acik: 0 }, O1);
  const dKap = await db.prepare("SELECT durum, tel_sifreli FROM sms_kuyruk WHERE sira_id = ?").bind(mKap.body.id).first();
  esit([dKap.durum, dKap.tel_sifreli], ["IPTAL", null], "sms kapatılınca bekleyen numaralar derhal NULL");
  await istek("POST", "/api/yaghane/sira/" + mTem.body.id + "/iptal", { op_id: op(), beklenen: "sirada" }, O1);
  await istek("POST", "/api/yaghane/sira/" + mKap.body.id + "/iptal", { op_id: op(), beklenen: "sirada" }, O1);
}

// ---------------------------------------------------------------- 5) Netgsm, Mutlucell, Hata/SMS_DURDU, Limit, Belirsiz
{
  await istek("PUT", "/api/yaghane/sms/ayar", { sms_acik: 1, sms_saglayici: "netgsm" }, O1);
  const mNg = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 2, kg: 200 }, O1);
  await istek("POST", "/api/yaghane/sms/kayit", { sira_id: mNg.body.id, paketler: [await sifreliPaket(mNg.body.id, "SIKIM_BITTI", TEL1)] }, O1);
  await istek("POST", "/api/yaghane/sira/" + mNg.body.id + "/baslat", { op_id: op() }, O1);
  await istek("POST", "/api/yaghane/sira/" + mNg.body.id + "/bitti", { op_id: op(), yag_kg: 40 }, O1);
  const bNg = (await istek("GET", "/api/yaghane/sms/bekleyen", undefined, O1)).body.bekleyen[0];
  netgsmCagrilar.length = 0;
  const gNg = await istek("POST", "/api/yaghane/sms/gonder", { id: bNg.id, tel: TEL1 }, O1);
  esit([gNg.body.ok, netgsmCagrilar.length, netgsmCagrilar[0].body.messages[0].no], [true, 1, "5321112233"], "Netgsm REST v2 gönderimi");
  await istek("POST", "/api/yaghane/sira/" + mNg.body.id + "/teslim", { op_id: op() }, O1);

  // Mutlucell (XML kaçışı dahil)
  await istek("PUT", "/api/yaghane/sms/ayar", { sms_saglayici: "mutlucell" }, O1);
  const mMc = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 2, kg: 200 }, O1);
  await istek("POST", "/api/yaghane/sms/kayit", { sira_id: mMc.body.id, paketler: [await sifreliPaket(mMc.body.id, "SIKIM_BITTI", TEL1)] }, O1);
  await istek("POST", "/api/yaghane/sira/" + mMc.body.id + "/baslat", { op_id: op() }, O1);
  await istek("POST", "/api/yaghane/sira/" + mMc.body.id + "/bitti", { op_id: op(), yag_kg: 40 }, O1);
  const bMc = (await istek("GET", "/api/yaghane/sms/bekleyen", undefined, O1)).body.bekleyen[0];
  mutlucellCagrilar.length = 0;
  const gMc = await istek("POST", "/api/yaghane/sms/gonder", { id: bMc.id, tel: TEL1 }, O1);
  check(gMc.body.ok && mutlucellCagrilar.length === 1 && mutlucellCagrilar[0].body.includes("ORNEK&amp;YAG"), "Mutlucell XML gönderimi ve kaçış");
  await istek("POST", "/api/yaghane/sira/" + mMc.body.id + "/teslim", { op_id: op() }, O1);

  // Sağlayıcı hatası (bakiye) → SMS_DURDU (günde 1 kez) + patron FCM itmesi + sonraki gönderim durur
  fcmCagrilar.length = 0;
  mutlucellDavranis = () => new Response("22", { status: 200 });
  const mHt = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 2, kg: 200 }, O1);
  await istek("POST", "/api/yaghane/sms/kayit", { sira_id: mHt.body.id, paketler: [await sifreliPaket(mHt.body.id, "SIKIM_BITTI", TEL1)] }, O1);
  await istek("POST", "/api/yaghane/sira/" + mHt.body.id + "/baslat", { op_id: op() }, O1);
  await istek("POST", "/api/yaghane/sira/" + mHt.body.id + "/bitti", { op_id: op(), yag_kg: 40 }, O1);
  const bHt = (await istek("GET", "/api/yaghane/sms/bekleyen", undefined, O1)).body.bekleyen[0];
  const gHt = await istek("POST", "/api/yaghane/sms/gonder", { id: bHt.id, tel: TEL1 }, O1);
  esit([gHt.body.durdu, gHt.body.hata_kod], [true, "MUTLUCELL_22"], "bakiye hatasında fabrika durur");
  const olaySayi1 = (await db.prepare("SELECT COUNT(*) AS n FROM olay WHERE yaghane_id = ? AND kod = 'SMS_DURDU'").bind(Y1).first()).n;
  esit([olaySayi1, fcmCagrilar.length, fcmCagrilar[0].data.type], [1, 1, "patron_olay"], "SMS_DURDU olayı ve içeriksiz patron FCM itmesi");

  // Durdurulmuşken bekleyen boş döner ve gonder 409 SMS_DURDU
  esit((await istek("GET", "/api/yaghane/sms/bekleyen", undefined, O1)).body.bekleyen.length, 0, "durmuşken bekleyen boş");
  esit((await istek("POST", "/api/yaghane/sms/gonder", { id: bHt.id, tel: TEL1 }, O1)).status, 409, "durmuşken gonder 409");

  // Devam et + aynı gün ikinci hata ikinci SMS_DURDU yazmaz
  await istek("PUT", "/api/yaghane/sms/ayar", { devam: true }, O1);
  const gHt2 = await istek("POST", "/api/yaghane/sms/gonder", { id: bHt.id, tel: TEL1 }, O1);
  const olaySayi2 = (await db.prepare("SELECT COUNT(*) AS n FROM olay WHERE yaghane_id = ? AND kod = 'SMS_DURDU'").bind(Y1).first()).n;
  esit([gHt2.body.durdu, olaySayi2, fcmCagrilar.length], [true, 1, 1], "aynı gün ikinci hatada ikinci SMS_DURDU yazılmaz");
  mutlucellDavranis = () => new Response("$998877#1.0", { status: 200 });
  await istek("PUT", "/api/yaghane/sms/ayar", { devam: true }, O1);
  await istek("POST", "/api/yaghane/sira/" + mHt.body.id + "/teslim", { op_id: op() }, O1);

  // Günlük limit aşımı (bugun_gonderilen = 4 zaten; limit=4 yapıp 5.'yi dene)
  await istek("PUT", "/api/yaghane/sms/ayar", { sms_saglayici: "webhook", sms_gunluk_limit: 4 }, O1);
  const mLim = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 2, kg: 200 }, O1);
  await istek("POST", "/api/yaghane/sms/kayit", { sira_id: mLim.body.id, paketler: [await sifreliPaket(mLim.body.id, "SIKIM_BITTI", TEL1)] }, O1);
  await istek("POST", "/api/yaghane/sira/" + mLim.body.id + "/baslat", { op_id: op() }, O1);
  await istek("POST", "/api/yaghane/sira/" + mLim.body.id + "/bitti", { op_id: op(), yag_kg: 40 }, O1);
  const bLim = (await istek("GET", "/api/yaghane/sms/bekleyen", undefined, O1)).body.bekleyen[0];
  webhookCagrilar.length = 0;
  const gLim = await istek("POST", "/api/yaghane/sms/gonder", { id: bLim.id, tel: TEL1 }, O1);
  esit([gLim.status, gLim.body.hata, webhookCagrilar.length], [429, "SMS_LIMIT", 0], "günlük limit aşımında sağlayıcı çağrılmaz ve durur");
  await istek("PUT", "/api/yaghane/sms/ayar", { sms_gunluk_limit: 200, devam: true }, O1);
  await istek("POST", "/api/yaghane/sira/" + mLim.body.id + "/teslim", { op_id: op() }, O1);

  // Belirsiz (502 / ağ hatası) → HATA + tel_sifreli NULL, yeniden denenmez
  webhookDavranis = () => new Response("bad gateway", { status: 502 });
  const mBel = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 2, kg: 200 }, O1);
  await istek("POST", "/api/yaghane/sms/kayit", { sira_id: mBel.body.id, paketler: [await sifreliPaket(mBel.body.id, "SIKIM_BITTI", TEL1)] }, O1);
  await istek("POST", "/api/yaghane/sira/" + mBel.body.id + "/baslat", { op_id: op() }, O1);
  await istek("POST", "/api/yaghane/sira/" + mBel.body.id + "/bitti", { op_id: op(), yag_kg: 40 }, O1);
  const bBel = (await istek("GET", "/api/yaghane/sms/bekleyen", undefined, O1)).body.bekleyen[0];
  const gBel = await istek("POST", "/api/yaghane/sms/gonder", { id: bBel.id, tel: TEL1 }, O1);
  const satBel = await db.prepare("SELECT durum, hata_kod, tel_sifreli FROM sms_kuyruk WHERE id = ?").bind(bBel.id).first();
  esit([gBel.body.durum, satBel.durum, satBel.hata_kod, satBel.tel_sifreli], ["HATA", "HATA", "WEBHOOK_502", null], "belirsiz yanıtta numara silinir, yeniden denenmez");
  webhookDavranis = () => new Response(JSON.stringify({ ok: true }), { status: 200 });
  await istek("POST", "/api/yaghane/sira/" + mBel.body.id + "/teslim", { op_id: op() }, O1);
}

// ---------------------------------------------------------------- 6) Opsiyonel SMS_KOPRU_URL + Cron zaman aşımı temizliği
{
  const kEnv = { ...baseEnv, SMS_KOPRU_URL: "https://kopru.example.test/gonder", SMS_KOPRU_ANAHTAR: "k-sir" };
  const mKop = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 2, kg: 200 }, O1, kEnv);
  const pktKop = await sifreliPaket(mKop.body.id, "SIKIM_BITTI", TEL2);
  await istek("POST", "/api/yaghane/sms/kayit", { sira_id: mKop.body.id, paketler: [pktKop] }, O1, kEnv);
  kopruCagrilar.length = 0;
  await istek("POST", "/api/yaghane/sira/" + mKop.body.id + "/baslat", { op_id: op() }, O1, kEnv);
  await istek("POST", "/api/yaghane/sira/" + mKop.body.id + "/bitti", { op_id: op(), yag_kg: 45 }, O1, kEnv);
  esit([kopruCagrilar.length, kopruCagrilar[0].body.tel_sifreli], [1, pktKop.tel_sifreli], "SMS_KOPRU_URL varken tetikte şifreli paket tek kez köprüye gider");
  const dKop = await db.prepare("SELECT durum, tel_sifreli FROM sms_kuyruk WHERE sira_id = ?").bind(mKop.body.id).first();
  esit([dKop.durum, dKop.tel_sifreli], ["GONDERILDI", null], "köprü başarısı sonrası tel_sifreli NULL");
  await istek("POST", "/api/yaghane/sira/" + mKop.body.id + "/teslim", { op_id: op() }, O1, kEnv);

  // Cron zaman aşımı (24s numara silme + 5dk asılı kilit kapatma) ve cron'un hiç SMS göndermemesi
  const mZ = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 2, kg: 200 }, O1);
  await istek("POST", "/api/yaghane/sms/kayit", { sira_id: mZ.body.id, paketler: [await sifreliPaket(mZ.body.id, "SIKIM_BITTI", TEL1)] }, O1);
  const mK = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 2, kg: 200 }, O1);
  await istek("POST", "/api/yaghane/sms/kayit", { sira_id: mK.body.id, paketler: [await sifreliPaket(mK.body.id, "SIKIM_BITTI", TEL1)] }, O1);
  await db.prepare("UPDATE sms_kuyruk SET gonderim_zaman = ? WHERE sira_id = ?").bind(simdi - 6 * DAKIKA, mK.body.id).run();

  webhookCagrilar.length = 0;
  kopruCagrilar.length = 0;
  const cronCtx = ctxYeni();
  zamanli({ cron: CRON_HAT }, baseEnv, cronCtx, simdi + GUN_MS + 1000);
  await Promise.allSettled(cronCtx.isler);
  esit([webhookCagrilar.length, kopruCagrilar.length], [0, 0], "cron asla harici SMS göndermez");
  const zSon = await db.prepare("SELECT durum, hata_kod, tel_sifreli FROM sms_kuyruk WHERE sira_id = ?").bind(mZ.body.id).first();
  const kSon = await db.prepare("SELECT durum, hata_kod, tel_sifreli FROM sms_kuyruk WHERE sira_id = ?").bind(mK.body.id).first();
  esit([zSon.durum, zSon.tel_sifreli], ["IPTAL", null], "24 saat dolunca bekleyen numara silinir");
  esit([kSon.durum, kSon.hata_kod, kSon.tel_sifreli], ["HATA", "BELIRSIZ", null], "5 dk asılı kilit BELIRSIZ + NULL kapatılır");

  // Şablon uzunluk sınırı (uzun fabrika adı bile <= 155)
  const uzun = sablonMetni(baseEnv, { ad: "A".repeat(60) }, { kod: "9999", token: "1234567890123456" }, "SIRA_YAKLASTI", 10);
  check(uzun.length <= 155, "uzun fabrika adıyla bile şablon ≤ 155 karakter (" + uzun.length + ")");
  const siraGeldi = sablonMetni(baseEnv, { ad: "Örnek Yağhane" }, { kod: "4821", token: "tok123" }, "SIRA_YAKLASTI", 0);
  const sBitti = sablonMetni(baseEnv, { ad: "Örnek Yağhane" }, { kod: "4821", token: "tok123" }, "SIKIM_BITTI", 0);
  const rHatirlat = sablonMetni(baseEnv, { ad: "Örnek Yağhane" }, { kod: "4821", token: "tok123" }, "RANDEVU_HATIRLATMA", 0);
  check(siraGeldi.includes("Sıra size geldi") && siraGeldi.length <= 155, "SIRA_YAKLASTI onunde=0 şablonu doğru");
  check(sBitti.includes("Zeytininiz sıkıldı") && sBitti.length <= 155 && rHatirlat.length <= 155, "SIKIM_BITTI ve RANDEVU_HATIRLATMA ≤ 155 karakter");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " T11 otomatik SMS (sunucu)");
process.exit(bad ? 1 : 0);
