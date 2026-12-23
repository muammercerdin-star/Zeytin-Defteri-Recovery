// YD22 (2) — POST /api/yaghane/kabul/:id/brut (sunucu testleri):
// isim bekleyen DÖKME aracın brüt kilosu düzeltilir; tartim_kaynak ELLE, veri_surum artar, iz olayı TARTIM_DEGISTI.
// Reddedilenler: başka fabrika (404), isimli, daralı, parçalı, iptal, bağlı sıra satırı (WHERE koşulu, 409),
// kilodan başka alan (400), havuz/tv cihazı ve destek oturumu (403). Aynı op_id iki kez → ikincisi tekrar, DB aynı.
// Ayrıca (10) kullanıcı oturumu açıkken Vazgeç → davet harcanmaz; (11) iptal edilen cihaz çerezi → giriş → /gun 200.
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
const TUZ = "test-gizli-tuz-yd22-0123456789abcdef012345";
const DESTEK_ANAHTAR = "destek-konsol-anahtari-yd22-en-az-32-karakter";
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
const op = () => "op-yd22-" + opSayac++;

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
  const headers = { "CF-Connecting-IP": "203.0.113.22", ...ekBaslik };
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

async function dokmeAc(brut, cerez = O) {
  const r = await istek(
    "POST",
    "/api/yaghane/kabul",
    { op_id: op(), tur: "dokme", plaka_sifreli: await anahtar.plakaSifrele(PLAKA_KEY, KISA, "45 YD " + (100 + opSayac)), brut_kg: brut, tartim_kaynak: "KANTAR" },
    cerez,
    { "X-Anahtar-Izi": ANAHTAR_IZI }
  );
  esit(r.status, 201, "dökme kabul açıldı (" + brut + ")");
  return r.body.kabul.id;
}
async function kabulSatiri(id) {
  return db.prepare("SELECT brut_kg, dara_kg, tartim_kaynak, durum FROM kabul WHERE id = ?").bind(id).first();
}
async function veriSurum() {
  return Number((await db.prepare("SELECT veri_surum FROM yaghane WHERE id = ?").bind(Y1).first()).veri_surum);
}
const brutYolu = (id) => "/api/yaghane/kabul/" + id + "/brut";

// ===================================================================== 1) Başarı: fazla sıfırlı brüt düzeltilir
const k1 = await dokmeAc(34200);
esit((await kabulSatiri(k1)).tartim_kaynak, "KANTAR", "açılışta tartım kaynağı KANTAR");
const surumOnce = await veriSurum();
const opBir = op();
const r1 = await istek("POST", brutYolu(k1), { op_id: opBir, brut_kg: 3420 }, O);
esit([r1.status, r1.body.brut_kg, r1.body.tartim_kaynak], [200, 3420, "ELLE"], "isim bekleyen dökme: /brut 200, 3420 kg, ELLE");
esit(await kabulSatiri(k1), { brut_kg: 3420, dara_kg: null, tartim_kaynak: "ELLE", durum: "isim_bekliyor" }, "DB: brüt 3420, kaynak ELLE, durum aynı");
esit(await veriSurum(), surumOnce + 1, "veri_surum kabulIptal'deki gibi 1 arttı");
const olay = await db.prepare("SELECT kod, eski, yeni, kabul_id, islem FROM olay WHERE kabul_id = ? AND kod = 'TARTIM_DEGISTI'").bind(k1).first();
esit(olay ? [olay.kod, olay.eski, olay.yeni, olay.kabul_id] : null, ["TARTIM_DEGISTI", 34200, 3420, k1], "iz olayı: TARTIM_DEGISTI eski 34200 → yeni 3420");
const gun = await istek("GET", "/api/yaghane/gun", undefined, O);
const gunKabul = (gun.body.kabuller || []).find((k) => k.id === k1);
esit(gunKabul ? [gunKabul.brut_kg, gunKabul.tartim_kaynak] : null, [3420, "ELLE"], "/gun kabuller'de yeni brüt ve ELLE görünür");

// ===================================================================== 2) Aynı op_id iki kez: ikincisi tekrar, DB değişmez
const r1b = await istek("POST", brutYolu(k1), { op_id: opBir, brut_kg: 5000 }, O);
esit([r1b.status, r1b.body.brut_kg, r1b.body.tekrar], [200, 3420, true], "aynı op_id ikinci kez: önceki sonuç, tekrar=true");
esit((await kabulSatiri(k1)).brut_kg, 3420, "aynı op_id ikinci kez: DB brüt değişmedi");
esit(await veriSurum(), surumOnce + 1, "aynı op_id ikinci kez: veri_surum artmadı");
const olaySay = await db.prepare("SELECT COUNT(*) AS n FROM olay WHERE kabul_id = ? AND kod = 'TARTIM_DEGISTI'").bind(k1).first();
esit(Number(olaySay.n), 1, "aynı op_id ikinci kez: iz olayı tek");

// ===================================================================== 3) Geçersiz gövde
esit((await istek("POST", brutYolu(k1), { op_id: op(), brut_kg: 0 }, O)).status, 400, "brüt 0 → 400");
esit((await istek("POST", brutYolu(k1), { op_id: op(), brut_kg: 250000 }, O)).status, 400, "brüt 250.000 → 400");
esit((await istek("POST", brutYolu(k1), { op_id: op() }, O)).status, 400, "brüt yok → 400");
const ekAlan = await istek("POST", brutYolu(k1), { op_id: op(), brut_kg: 3000, ad_sifreli: await anahtar.adSifrele(AD_KEY, KISA, "Ali Veli") }, O);
esit(ekAlan.status, 400, "kilodan başka alan (ad) → 400; yol yalnız kilo alır");
esit((await kabulSatiri(k1)).brut_kg, 3420, "geçersiz isteklerden sonra brüt aynı");
esit((await istek("POST", brutYolu(k1), { brut_kg: 3000 }, O)).status, 400, "op_id yok → 400 (tekSefer)");

// ===================================================================== 4) Başka fabrika
const r4 = await istek("POST", brutYolu(k1), { op_id: op(), brut_kg: 3000 }, O2);
esit(r4.status, 404, "başka fabrikanın kabulü → 404");
esit((await kabulSatiri(k1)).brut_kg, 3420, "başka fabrika: brüt değişmedi");

// ===================================================================== 5) İsimli (parça girilmiş) dökme
const k5 = await dokmeAc(2500);
const parca = await istek("POST", "/api/yaghane/kabul/" + k5 + "/parca", { op_id: op(), ad_sifreli: await anahtar.adSifrele(AD_KEY, KISA, "Mehmet Kaya") }, O);
esit(parca.status, 201, "dökme kabule isim girildi");
const r5 = await istek("POST", brutYolu(k5), { op_id: op(), brut_kg: 2400 }, O);
esit([r5.status, r5.body.hata], [409, "CAKISMA"], "isimli dökme → 409");
esit((await kabulSatiri(k5)).brut_kg, 2500, "isimli: brüt değişmedi");

// ===================================================================== 6) Daralı dökme
const k6 = await dokmeAc(3000);
esit((await istek("POST", "/api/yaghane/kabul/" + k6 + "/dara", { op_id: op(), dara_kg: 1800 }, O)).status, 200, "ön dara alındı");
const r6 = await istek("POST", brutYolu(k6), { op_id: op(), brut_kg: 3100 }, O);
esit(r6.status, 409, "daralı dökme → 409");
esit((await kabulSatiri(k6)).brut_kg, 3000, "daralı: brüt değişmedi");

// ===================================================================== 7) Parçalı
const kp = await istek(
  "POST",
  "/api/yaghane/kabul",
  { op_id: op(), tur: "parcali", plaka_sifreli: await anahtar.plakaSifrele(PLAKA_KEY, KISA, "45 PR 707"), brut_kg: 9000 },
  O
);
esit(kp.status, 201, "parçalı kabul açıldı");
const r7 = await istek("POST", brutYolu(kp.body.kabul.id), { op_id: op(), brut_kg: 8000 }, O);
esit(r7.status, 409, "parçalı → 409");
esit((await kabulSatiri(kp.body.kabul.id)).brut_kg, 9000, "parçalı: brüt değişmedi");

// ===================================================================== 8) İptal edilmiş dökme
const k8 = await dokmeAc(2200);
esit((await istek("POST", "/api/yaghane/kabul/" + k8 + "/iptal", { op_id: op() }, O)).status, 200, "dökme kabul iptal edildi");
const r8 = await istek("POST", brutYolu(k8), { op_id: op(), brut_kg: 2100 }, O);
esit(r8.status, 409, "iptal edilmiş → 409");
esit((await kabulSatiri(k8)).brut_kg, 2200, "iptal: brüt değişmedi");

// ===================================================================== 9) WHERE koşulu: bağlı sıra satırı varken (ön denetim görmese de) 0 satır → 409
const k9 = await dokmeAc(2600);
const sira9 = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 0, kap: "dokme", kg: 100 }, O);
esit(sira9.status, 201, "ayrı sıra satırı eklendi");
db.prepare("UPDATE sira SET kabul_id = ? WHERE id = ?").bind(k9, sira9.body.id).run();
const surum9 = await veriSurum();
const r9 = await istek("POST", brutYolu(k9), { op_id: op(), brut_kg: 2700 }, O);
esit(r9.status, 409, "bağlı sıra satırı varken UPDATE 0 satır → 409");
esit((await kabulSatiri(k9)).brut_kg, 2600, "bağlı satır: brüt değişmedi");
esit(await veriSurum(), surum9, "409'da veri_surum artmadı");

// ===================================================================== 10) Cihaz ve destek izinleri
async function cihazOturumuAc(rol) {
  const pCift = await eslesme.ecdhAnahtarUret();
  const gizli = eslesme.yeniGizliParca();
  const dav = await istek("POST", "/api/yaghane/cihazlar/davet", { ad: "Test " + rol, rol, patron_acik_anahtar: pCift.acik }, P);
  const cCift = await eslesme.ecdhAnahtarUret();
  const esl = await istek("POST", "/api/kur/esles", { belirtec: dav.body.belirtec, cihaz_acik_anahtar: cCift.acik });
  const onayGovde = { patron_acik_anahtar: pCift.acik };
  if (dav.body.anahtarli) {
    onayGovde.sifreli_anahtar = await eslesme.anahtarPaketle(pCift.gizli, cCift.acik, SIR, {
      gizliParca: gizli,
      kisaAd: KISA,
      davetId: dav.body.id,
      patronAcik: pCift.acik,
    });
  }
  await istek("POST", "/api/yaghane/cihazlar/davet/" + dav.body.id + "/onayla", onayGovde, P);
  const tam = await istek("POST", "/api/kur/tamamla", {
    belirtec: dav.body.belirtec,
    eslesme_jetonu: esl.body.eslesme_jetonu,
    kalici_depolama: true,
    surum: "zs-76",
  });
  esit(tam.status, 200, "cihaz oturumu açıldı: " + rol);
  return tam.cookie;
}
simdi = T0 + 30 * DK;
const cKantar = await cihazOturumuAc("kantar");
const cOfis = await cihazOturumuAc("ofis");
const cHavuz = await cihazOturumuAc("havuz");
const cTv = await cihazOturumuAc("tv");
const k10 = await dokmeAc(20500, cKantar);
const r10 = await istek("POST", brutYolu(k10), { op_id: op(), brut_kg: 2050 }, cKantar);
esit([r10.status, r10.body.brut_kg], [200, 2050], "kantar cihazı /brut 200 (kabul/iptal yetkisi olan rol)");
const r10o = await istek("POST", brutYolu(k10), { op_id: op(), brut_kg: 2060 }, cOfis);
esit(r10o.status, 200, "ofis cihazı /brut 200");
for (const [ad, cerez] of [["havuz", cHavuz], ["tv", cTv]]) {
  const r = await istek("POST", brutYolu(k10), { op_id: op(), brut_kg: 2070 }, cerez);
  esit([r.status, r.body.hata], [403, "CIHAZ_YASAK"], ad + " cihazı /brut 403 CIHAZ_YASAK");
}
const H = await giris("havuz1", "havuz-sifresi-1");
esit((await istek("POST", brutYolu(k10), { op_id: op(), brut_kg: 2070 }, H)).status, 403, "havuzcu kullanıcısı /brut 403");
esit((await istek("PUT", "/api/yaghane/ayar", { destek_izni: 1 }, P)).status, 200, "destek izni açıldı");
const dGir = await istek("POST", "/api/destek/giris", { anahtar: DESTEK_ANAHTAR });
const dAc = await istek("POST", "/api/destek/yaghane/" + Y1 + "/oturum", {}, dGir.cookie);
esit(dAc.status, 201, "destek oturumu açıldı");
const dR = await istek("POST", brutYolu(k10), { op_id: op(), brut_kg: 2070 }, dAc.cookie);
esit([dR.status, dR.body.hata], [403, "DESTEK_YASAK"], "destek oturumu /brut 403 DESTEK_YASAK");
esit((await kabulSatiri(k10)).brut_kg, 2060, "yetkisiz isteklerden sonra brüt aynı");

// ===================================================================== 11) YD22 (10): kullanıcı oturumu açıkken Vazgeç → davet harcanmaz
{
  const pCift = await eslesme.ecdhAnahtarUret();
  const dav = await istek("POST", "/api/yaghane/cihazlar/davet", { ad: "Vazgeç testi", rol: "kantar", patron_acik_anahtar: pCift.acik }, P);
  esit(dav.status, 201, "davet açıldı (Vazgeç testi)");
  // /kur/ sayfasının oturum denetimi: aynı tarayıcıdaki kullanıcı çereziyle GET /gun → 200, cihaz yok (soru çıkar)
  const denetim = await istek("GET", "/api/yaghane/gun", undefined, O);
  esit([denetim.status, Boolean(denetim.body.ben), denetim.body.cihaz || null], [200, true, null], "kullanıcı oturumu: /gun 200, cihaz alanı yok");
  // Vazgeç: /api/kur/esles çağrılmaz → davet 'yeni' kalır
  const satir = await db.prepare("SELECT durum, cihaz_acik_anahtar FROM davet WHERE id = ?").bind(dav.body.id).first();
  esit([satir.durum, satir.cihaz_acik_anahtar], ["yeni", null], "Vazgeç sonrası davet harcanmadı (durum yeni)");
  const cCift = await eslesme.ecdhAnahtarUret();
  const sonra = await istek("POST", "/api/kur/esles", { belirtec: dav.body.belirtec, cihaz_acik_anahtar: cCift.acik });
  esit(sonra.status, 200, "Vazgeç sonrası aynı davet hâlâ geçerli (esles 200)");
}

// ===================================================================== 12) YD22 (11): iptal edilen cihaz → kullanıcı girişi → panel
{
  const cIptal = await cihazOturumuAc("kantar");
  esit((await istek("GET", "/api/yaghane/gun", undefined, cIptal)).status, 200, "cihaz iptalden önce /gun 200");
  const liste = await istek("GET", "/api/yaghane/cihazlar", undefined, P);
  const cihazlar = (liste.body && liste.body.cihazlar) || [];
  const hedef = cihazlar.filter((c) => c.rol === "kantar" && (c.iptal_zaman === null || c.iptal_zaman === undefined)).sort((a, b) => b.id - a.id)[0];
  esit((await istek("DELETE", "/api/yaghane/cihazlar/" + hedef.id, undefined, P)).status, 200, "cihaz iptal edildi");
  const iptalGun = await istek("GET", "/api/yaghane/gun", undefined, cIptal);
  esit([iptalGun.status, iptalGun.body.hata], [401, "CIHAZ_IPTAL"], "iptal edilen cihaz çereziyle /gun 401 CIHAZ_IPTAL");
  // Giriş sayfası (?kullanici=1) aynı tarayıcıda: eski çerez gider, giriş yeni çerezi yazar
  const gir = await istek("POST", "/api/yaghane/giris", { kullanici_adi: "ofis1", sifre: "ofis-sifresi-1" }, cIptal);
  check(gir.status === 200 && Boolean(gir.cookie) && gir.cookie !== cIptal, "iptal edilen cihazda kullanıcı girişi 200 ve yeni çerez");
  const panel = await istek("GET", "/api/yaghane/gun", undefined, gir.cookie);
  esit([panel.status, panel.body.ben && panel.body.ben.rol, panel.body.cihaz || null], [200, "ofis", null], "yeni çerezle panel /gun 200 (kullanıcı oturumu, cihaz değil)");
}

// ===================================================================== 13) Göç dosyası eklenmedi
const { readdirSync } = await import("node:fs");
const sqlDosyalari = readdirSync(dir).filter((f) => f.endsWith(".sql"));
check(!sqlDosyalari.some((f) => /yd22|brut/i.test(f)), "YD22 için yeni SQL dosyası yok");

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD22 /kabul/:id/brut, Vazgeçte davet, iptal → kullanıcı girişi (sunucu)");
process.exit(bad ? 1 : 0);
