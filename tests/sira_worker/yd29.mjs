// YD29 — "TV'de adı görünmesin": /sira/:id/ekran-ad ve yeni müşteride ad_gizli; göçsüz davranış; başka fabrika; cihaz izinleri.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const { handle } = await import(join(dir, "worker.js"));
const tohum = await import(join(dir, "tohum.mjs"));
const { sutunOnbellegiSifirla } = await import(join(dir, "src/sema.mjs"));
const anahtar = await import(join(root, "web/sira/yaghane/js/anahtar.js"));
const eslesme = await import(join(root, "web/sira/yaghane/js/eslesme.js"));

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
const TUZ = "test-gizli-tuz-yd29-0123456789abcdef012345";
const DESTEK_ANAHTAR = "destek-konsol-anahtari-yd29-en-az-32-karakter";
const T0 = Date.parse("2026-12-22T06:00:00Z"); // 22.12.2026 09:00 Türkiye
const DK = 60 * 1000;

globalThis.fetch = async (url) => {
  throw new Error("beklenmeyen fetch: " + String(url));
};

const GOCLER = [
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
];

let opSayac = 1;
const op = () => "op-yd29-" + opSayac++;

sutunOnbellegiSifirla();
const db = new D1();
db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
for (const g of GOCLER) {
  db.exec(readFileSync(join(dir, g), "utf8"));
}
const a1 = tohum.argumanlar(["--fabrika", "Örnek Yağhane", "--kisa", "ortahan", "--ofis", "ofis1", "--havuzcu", "havuz1", "--tekrar", "2000"]);
db.exec(await tohum.tohumSql(a1, { ofis: "ofis-sifresi-1", havuzcu: "havuz-sifresi-1" }, T0));
const a2 = tohum.argumanlar(["--fabrika", "İkinci Yağhane", "--kisa", "ikinci", "--ofis", "ofis2", "--havuzcu", "havuz2", "--tekrar", "2000"]);
db.exec(await tohum.tohumSql(a2, { ofis: "ofis-sifresi-2", havuzcu: "havuz-sifresi-2" }, T0));
const Y1 = (await db.prepare("SELECT id FROM yaghane WHERE kisa_ad = 'ortahan'").first()).id;
const env = { DB: db, GIZLI_TUZ: TUZ, SITE_ORIGIN: SITE, DESTEK_ANAHTARI: DESTEK_ANAHTAR };
let simdi = T0;

async function istek(yontem, yol, govde, cerez, ekBaslik = {}) {
  const headers = { "CF-Connecting-IP": "203.0.113.29", ...ekBaslik };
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
  const text = await r.text();
  const setCookie = r.headers.get("Set-Cookie") || "";
  return { status: r.status, body: text ? JSON.parse(text) : null, cookie: setCookie ? setCookie.split(";")[0] : "" };
}
async function giris(ad, sifre) {
  const r = await istek("POST", "/api/yaghane/giris", { kullanici_adi: ad, sifre });
  check(r.status === 200 && Boolean(r.cookie), "giriş: " + ad);
  return r.cookie;
}

const SIR = anahtar.yeniSir();
const KISA = "ortahan";
const ANAHTAR_IZI = await anahtar.iz(SIR, KISA);
const AD_KEY = await anahtar.adAnahtari(SIR, KISA);
const PLAKA_KEY = await anahtar.plakaAnahtari(SIR, KISA);

const O = await giris("ofis1", "ofis-sifresi-1");
const O2 = await giris("ofis2", "ofis-sifresi-2");
esit((await istek("POST", "/api/yaghane/kullanicilar", { kullanici_adi: "patron1", sifre: "patron-sifresi-1", rol: "patron" }, O)).status, 201, "patron1 açıldı");
const P = await giris("patron1", "patron-sifresi-1");
esit((await istek("PUT", "/api/yaghane/anahtar", { iz: ANAHTAR_IZI }, P)).status, 200, "anahtar izi yazıldı");
esit((await istek("PUT", "/api/yaghane/ayar", { kabul_acik: 1 }, P)).status, 200, "fabrika 1 kabul açık");
esit((await istek("PUT", "/api/yaghane/ayar", { kabul_acik: 1 }, O2)).status, 200, "fabrika 2 kabul açık");


const { cihazIzinli } = await import(join(dir, "src/cihaz.mjs"));
const ekle = async (ek = {}) => {
  const r = await istek("POST", "/api/yaghane/sira", { op_id: op(), ad_sifreli: await anahtar.adSifrele(AD_KEY, KISA, "Deneme Kişi"), kasa: 5, kg: 200, ...ek }, O, { "X-Anahtar-Izi": ANAHTAR_IZI });
  esit(r.status, 201, "müşteri eklendi");
  return r.body.id;
};
const gun = async () => (await istek("GET", "/api/yaghane/gun", undefined, O)).body;
const satir = async (id) => (await gun()).sira.find((s) => s.id === id);
const yol = (id) => "/api/yaghane/sira/" + id + "/ekran-ad";

// göçten önce
const a = await ekle({ ad_gizli: true });
esit(["ad_gizli" in (await gun()).ayar, "ad_gizli" in (await satir(a))], [false, false], "göçsüz: alanlar yok, kayıt açılır");
const g0 = await istek("POST", yol(a), { op_id: op(), gizli: true }, O);
esit([g0.status, g0.body.hata], [503, "GOC_GEREKLI"], "göçsüz: 503");

// göçten sonra
const surum = async () => Number((await db.prepare("SELECT veri_surum FROM yaghane WHERE id = ?").bind(Y1).first()).veri_surum);
const s0 = await surum();
db.exec(readFileSync(join(dir, "goc-ad-gizli.sql"), "utf8"));
esit(await surum(), s0 + 1, "göç veri_surum artırır (ekranlar yeni alanı görür)");
esit([(await gun()).ayar.ad_gizli, (await satir(a)).ad_gizli], [true, null], "göçten sonra alan var, eski kayıt görünür");
let tekrarHata = "";
try {
  db.exec(readFileSync(join(dir, "goc-ad-gizli.sql"), "utf8"));
} catch (e) {
  tekrarHata = String(e && e.message);
}
check(/duplicate column/i.test(tekrarHata), "ikinci çalıştırma duplicate column ile durur");
const s1 = await surum();
esit((await istek("POST", yol(a), { op_id: op(), gizli: true }, O)).status, 200, "işaretlendi");
esit([(await satir(a)).ad_gizli, await surum()], [1, s1 + 1], "satırda 1, sürüm arttı");
esit((await istek("POST", yol(a), { op_id: op(), gizli: false }, O)).status, 200, "işaret kaldırıldı");
esit((await satir(a)).ad_gizli, null, "satırda null");
const b = await ekle({ ad_gizli: true });
const c = await ekle();
esit([(await satir(b)).ad_gizli, (await satir(c)).ad_gizli], [1, null], "yeni müşteride işaret");
esit((await istek("POST", yol(a), { op_id: op(), gizli: 1 }, O)).status, 400, "boolean değilse 400");
esit((await istek("POST", yol(a), { op_id: op(), gizli: true }, O2)).status, 404, "başka fabrika 404");
esit((await istek("POST", yol(a), { op_id: op(), gizli: true })).status, 401, "oturumsuz 401");
esit(["ofis", "tv", "havuz", "dolum"].map((r) => cihazIzinli(r, yol(1), "POST")), [true, false, false, false], "yalnız ofis cihazı");
console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD29 ekran adı (sunucu)");
process.exit(bad ? 1 : 0);
