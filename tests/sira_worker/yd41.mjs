// YD41 — kasa / cari / kapanış / pirina yazımı açık ekranlara duyurulur (veri_surum); yağ silen Bitti geri alma izde.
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
const TUZ = "test-gizli-tuz-yd39-0123456789abcdef012345";
const DESTEK_ANAHTAR = "destek-konsol-anahtari-yd39-en-az-32-karakter";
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
const op = () => "op-yd39-" + opSayac++;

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


const say = async (sql, ...b) => (await db.prepare(sql).bind(...b).first()).n;
const veriKey = await anahtar.veriAnahtari(SIR, KISA);
const zarf = (tablo, opId, nesne) => anahtar.kayitSifrele(veriKey, KISA, tablo, opId, nesne);
const BASLIK = { "X-Anahtar-Izi": ANAHTAR_IZI };
const izAl = async (ek = "") => (await istek("GET", "/api/yaghane/iz" + ek, undefined, P)).body;

db.exec(readFileSync(join(dir, "goc-iz-2.sql"), "utf8"));
sutunOnbellegiSifirla();
esit((await istek("PUT", "/api/yaghane/ayar", { ucret_kg: 5, kasa_acik: 1, stok_acik: 1 }, P)).status, 200, "ayar");

const surum = async () => (await istek("GET", "/api/yaghane/gun", undefined, O)).body.veri_surum;
check(Number.isInteger(await surum()), "/gun veri_surum döner");
async function artirir(ad, is) {
  const once = await surum();
  const r = await is();
  check(r.status < 300, ad + " yazıldı: " + r.status + " " + JSON.stringify(r.body).slice(0, 160));
  check((await surum()) > once, ad + " sürümü artırır");
  return r.body;
}
const yaz = (yontem, yol, govde) => istek(yontem, "/api/yaghane/" + yol, govde, P, BASLIK);
const u = op();
const uretici = await artirir("üretici", async () => yaz("POST", "uretici", { op_id: u, veri_sifreli: await zarf("uretici", u, { ad: "Deneme" }) }));
await artirir("üretici düzeltme", async () => yaz("PUT", "uretici/" + uretici.uretici.id, { veri_sifreli: await zarf("uretici", u, { ad: "Deneme İki" }) }));
const c = op();
await artirir("cari", async () => yaz("POST", "cari", { op_id: c, uretici_id: uretici.uretici.id, tahsilat: false, veri_sifreli: await zarf("cari_hareket", c, { tur: "SIKIM_BORCU" }) }));
const m = op();
const masraf = await artirir("masraf", async () => yaz("POST", "kasa", { op_id: m, kaynak: "MASRAF", veri_sifreli: await zarf("kasa_hareket", m, { tutar_kurus: 100 }) }));
await artirir("masraf düzeltme", async () => yaz("POST", "kasa/" + masraf.hareket.id + "/duzelt", { surum: 1, veri_sifreli: await zarf("kasa_hareket", m, { tutar_kurus: 200 }) }));
await artirir("masraf iptal", async () => yaz("POST", "kasa/" + masraf.hareket.id + "/iptal", { veri_sifreli: await zarf("kasa_hareket", m, { sebep: "x" }) }));
const GUN = (await istek("GET", "/api/yaghane/gun", undefined, O)).body.gun;
await artirir("açılış devri", async () => yaz("POST", "kasa-acilis", { gun: GUN, veri_sifreli: await zarf("kasa_acilis", "kasa_acilis|" + GUN, { devir_kurus: 0 }) }));
await artirir("kapanış", async () => yaz("POST", "gun-kapanis", { gun: GUN, veri_sifreli: await zarf("gun_kapanis", "kapanis|" + GUN, { sayilan_kurus: 0 }) }));
await artirir("yeniden kapanış", async () => yaz("POST", "gun-kapanis", { gun: GUN, surum: 1, veri_sifreli: await zarf("gun_kapanis", "kapanis|" + GUN, { sayilan_kurus: 1 }) }));
await artirir("pirina", () => yaz("POST", "pirina", { ton: 1 }));

// Yağı yazılmış Bitti geri alınınca silinen litre izde kalır; yağ yoksa olay düşmez.
const duzeltmeler = async () => (await izAl()).kayitlar.filter((x) => x.kod === "YAG_DUZELTILDI").map((x) => [x.sira_id, x.eski, x.yeni, x.islem]);
for (const yag of [null, 100]) {
  await istek("POST", "/api/yaghane/sira", { op_id: op(), kg: 500, kasa: 10 }, O, { Origin: SITE });
  const id = (await db.prepare("SELECT MAX(id) AS n FROM sira").first()).n;
  const is = (ad, govde = {}) => istek("POST", "/api/yaghane/sira/" + id + "/" + ad, { op_id: op(), ...govde }, O, { Origin: SITE });
  esit((await is("baslat")).status, 200, "başlat");
  simdi += 10 * DK;
  esit((await is("bitti")).status, 200, "bitti");
  if (yag) {
    esit((await is("yag", { yag_kg: yag })).status, 200, "yağ");
  }
  const g = await is("geri", { beklenen: "bitti", yag_sil: true });
  esit(g.status, 200, "geri " + JSON.stringify(g.body).slice(0, 200));
  esit(await duzeltmeler(), yag ? [[id, 100, null, "bitti_geri"]] : [], "iz, yağ " + yag);
  await is("iptal");
}
console.log(bad ? "FAIL " + bad + "/" + n : "PASS " + n + "/" + n + " YD41 worker");
process.exit(bad ? 1 : 0);
