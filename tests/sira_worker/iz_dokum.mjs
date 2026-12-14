// YD15 kabul kanıtı (KVKK / Sıfır Bilgi D1 dökümü):
// Gerçek WebCrypto şifrelemesiyle (personelAnahtari / personelAdSifrele / personelGorevSifrele) personel eklenir,
// kart yenilenir, ortak cihazda nöbet açılıp kayıt oluşturulur ve düzeltilir; sonra D1'in BÜTÜN tabloları dökülür.
// Dökümde düz personel adı, görev notu ve ham kart belirteci hiçbir tabloda geçmez; başka fabrika / başka amaç
// anahtarı çözemez.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const { handle } = await import(join(dir, "worker.js"));
const tohum = await import(join(dir, "tohum.mjs"));
const { sutunOnbellegiSifirla } = await import(join(dir, "src/sema.mjs"));
const A = await import(join(root, "web/sira/yaghane/js/anahtar.js"));
const E = await import(join(root, "web/sira/yaghane/js/eslesme.js"));

let n = 0;
let bad = 0;
function check(ok, m) {
  n++;
  if (!ok) {
    bad++;
    console.log("FAIL " + m);
  }
}

const T = Date.parse("2026-12-14T09:00:00Z");
const SITE = "https://sira.zeytindefteri.tr";
sutunOnbellegiSifirla();
const db = new D1();
db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
for (const g of [
  "goc-sms.sql",
  "goc-istasyon.sql",
  "goc-yetki.sql",
  "goc-stok.sql",
  "goc-destek.sql",
  "goc-cihaz.sql",
  "goc-kabul.sql",
  "goc-arac.sql",
  "goc-iz.sql",
]) {
  db.exec(readFileSync(join(dir, g), "utf8"));
}
const a1 = tohum.argumanlar([
  "--fabrika",
  "Ortahan Yağhane",
  "--kisa",
  "ortahan",
  "--ofis",
  "ofis1",
  "--havuzcu",
  "havuz1",
  "--tekrar",
  "2000",
]);
db.exec(await tohum.tohumSql(a1, { ofis: "ofis-sifresi-1", havuzcu: "havuz-sifresi-1" }, T));
const env = { DB: db, GIZLI_TUZ: "test-gizli-tuz-yd15-dokum-0123456789abcdef", SITE_ORIGIN: SITE };

async function istek(yontem, yol, govde, cerez, ek = {}) {
  const headers = { "CF-Connecting-IP": "203.0.113.55", Origin: SITE, ...ek };
  if (cerez) {
    headers.Cookie = cerez;
  }
  const init = { method: yontem, headers };
  if (govde !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(govde);
  }
  const res = await handle(new Request(SITE + yol, init), env, { waitUntil() {} }, T);
  const text = await res.text();
  const cookie = (res.headers.get("set-cookie") || "").split(";")[0];
  return { status: res.status, body: text ? JSON.parse(text) : null, cookie };
}

const sir = A.yeniSir();
const KISA = "ortahan";
const parmakIzi = await A.iz(sir, KISA);
const personelAn = await A.personelAnahtari(sir, KISA);
const baskaFabrikaAn = await A.personelAnahtari(sir, "baskafabrika");
const adAn = await A.adAnahtari(sir, KISA);

const P = (await istek("POST", "/api/yaghane/giris", { kullanici_adi: "ofis1", sifre: "ofis-sifresi-1" })).cookie;
check(Boolean(P), "patron girişi başarılı");
check((await istek("PUT", "/api/yaghane/anahtar", { iz: parmakIzi }, P)).status === 200, "fabrika anahtarı kaydedildi");

const PERSONEL_AD_1 = "Zeynep Kantarcioglu";
const PERSONEL_GOREV_1 = "Gece Vardiyasi Kantar Sorumlusu";
const PERSONEL_AD_2 = "Mustafa Havuzbası";
const MUSTERI_AD = "Huseyin Karadag";

const sifAd1 = await A.personelAdSifrele(personelAn, KISA, PERSONEL_AD_1);
const sifGor1 = await A.personelGorevSifrele(personelAn, KISA, PERSONEL_GOREV_1);
const sifAd2 = await A.personelAdSifrele(personelAn, KISA, PERSONEL_AD_2);

const ek1 = await istek("POST", "/api/yaghane/personel", { ad_sifreli: sifAd1, gorev_sifreli: sifGor1 }, P, { "X-Anahtar-Izi": parmakIzi });
check(ek1.status === 201, "1. personel eklendi");
const belirtec1 = ek1.body.kart.belirtec;

const yen1 = await istek("POST", "/api/yaghane/personel/" + ek1.body.personel.id + "/kart-yenile", {}, P);
check(yen1.status === 200, "1. personel kartı yenilendi");
const belirtec2 = yen1.body.kart.belirtec;

const ek2 = await istek("POST", "/api/yaghane/personel", { ad_sifreli: sifAd2 }, P, { "X-Anahtar-Izi": parmakIzi });
check(ek2.status === 201, "2. personel eklendi");
const belirtec3 = ek2.body.kart.belirtec;

// Ortak kantar cihazı eşle, nöbet başlat, kayıt aç ve düzelt
const pc = await E.ecdhAnahtarUret();
const cc = await E.ecdhAnahtarUret();
const gp = E.yeniGizliParca();
const dav = await istek("POST", "/api/yaghane/cihazlar/davet", { ad: "Kantar 1", rol: "kantar", patron_acik_anahtar: pc.acik }, P);
const es = await istek("POST", "/api/kur/esles", { belirtec: dav.body.belirtec, cihaz_acik_anahtar: cc.acik });
const pak = await E.anahtarPaketle(pc.gizli, cc.acik, sir, { gizliParca: gp, kisaAd: KISA, davetId: dav.body.id, patronAcik: pc.acik });
await istek("POST", "/api/yaghane/cihazlar/davet/" + dav.body.id + "/onayla", { patron_acik_anahtar: pc.acik, sifreli_anahtar: pak }, P);
const tam = await istek("POST", "/api/kur/tamamla", {
  belirtec: dav.body.belirtec,
  eslesme_jetonu: es.body.eslesme_jetonu,
  kalici_depolama: true,
  surum: "zs-47",
});
await istek("PUT", "/api/yaghane/cihazlar/" + tam.body.cihaz_id + "/ortak", { ortak: 1 }, P);
check((await istek("POST", "/api/yaghane/nobet/baslat", { kart_belirtec: "zd-kart:1:" + belirtec2 }, tam.cookie)).status === 200, "ortak kantarda nöbet açıldı");

const mAdSif = await A.adSifrele(adAn, KISA, MUSTERI_AD);
const sr = await istek("POST", "/api/yaghane/sira", { op_id: "op-yd15-dokum-1", kap: "kasa", kasa: 5, kg: 450, ad_sifreli: mAdSif }, tam.cookie, { "X-Anahtar-Izi": parmakIzi });
check(sr.status === 201, "ortak kantarda sıra açıldı");
check(
  (await istek("POST", "/api/yaghane/sira/" + sr.body.id + "/duzelt", { op_id: "op-yd15-dokum-2", kap: "kasa", kasa: 5, kg: 460 }, tam.cookie)).status === 200,
  "kayıt düzeltildi"
);

// D1'in BÜTÜN tablolarını dök
const tablolar = (await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all()).results.map((r) => r.name);
const tumSatirlar = {};
for (const t of tablolar) {
  tumSatirlar[t] = (await db.prepare("SELECT * FROM " + t).all()).results;
}
const dokum = JSON.stringify(tumSatirlar);
const dokumKucuk = dokum.toLocaleLowerCase("tr-TR");

for (const gizli of [
  PERSONEL_AD_1,
  "Kantarcioglu",
  "Zeynep",
  PERSONEL_GOREV_1,
  "Vardiyasi",
  PERSONEL_AD_2,
  "Havuzbası",
  MUSTERI_AD,
  "Karadag",
  belirtec1,
  belirtec2,
  belirtec3,
  "zd-kart:",
]) {
  check(!dokum.includes(gizli) && !dokumKucuk.includes(gizli.toLocaleLowerCase("tr-TR")), "D1 dökümünde düz geçmez: " + gizli);
}

// Doğru anahtar çözer, başka fabrika / başka amaç (adAnahtari) çözemez
check((await A.personelAdCoz(personelAn, KISA, sifAd1)) === PERSONEL_AD_1, "doğru anahtar personel adını çözer");
check((await A.personelGorevCoz(personelAn, KISA, sifGor1)) === PERSONEL_GOREV_1, "doğru anahtar görev notunu çözer");
check((await A.personelAdCoz(baskaFabrikaAn, KISA, sifAd1)) === null, "başka fabrika anahtarı personel adını çözemez");
check((await A.personelAdCoz(adAn, KISA, sifAd1)) === null, "ad anahtarı personel adını çözemez");
check((await A.personelGorevCoz(personelAn, KISA, sifAd1)) === null, "görev AAD'ı ile ad çözülemez");
check((await A.personelAdCoz(personelAn, KISA, sifGor1)) === null, "ad AAD'ı ile görev çözülemez");

if (bad) {
  console.log("FAIL " + (n - bad) + "/" + n + " YD15 D1 dökümü: personel adı, görev ve kart belirteci düz değil");
  process.exit(1);
}
console.log("PASS " + n + "/" + n + " YD15 D1 dökümü: personel adı, görev ve kart belirteci düz değil");
