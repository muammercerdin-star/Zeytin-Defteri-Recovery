// T8 sunucu testleri: kantar tartımı (goc-kantar.sql, kantar_acik, brüt/ara/dara, parçalı araç, plaka_sifreli).
// Veritabanı göçsüz başlar, goc-patron -> goc-kantar sırayla uygulanır. Rastgeleliğe bağlı denetim yok.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";
import { gocsuzYap } from "./gocsuz.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const { handle } = await import(join(dir, "worker.js"));
const { KOKPIT_SATIR_ALANLARI } = await import(join(dir, "src/api.mjs"));
const { temizle } = await import(join(dir, "src/temizlik.mjs"));
const { SAAT } = await import(join(dir, "src/zaman.mjs"));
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
function anahtarlar(nesne) {
  return Object.keys(nesne || {}).sort();
}

const T = Date.parse("2026-12-06T08:00:00Z"); // 11:00 Türkiye
const SITE = "https://sira.zeytindefteri.tr";
const TUZ = "test-gizli-tuz-0123456789abcdef0123456789";
const SIFRELI_AD = "1." + "A".repeat(40);
const MASKE_AD = "1." + "M".repeat(56);
const SIFRELI_PLAKA = "1." + "P".repeat(44);
const SIFRELI_PLAKA_2 = "1." + "Q".repeat(44);

const db = new D1();
db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
gocsuzYap(db);
const a1 = tohum.argumanlar(["--fabrika", "[FABRİKA]", "--kisa", "ortahan", "--ofis", "ofis1", "--havuzcu", "havuz1", "--tekrar", "2000"]);
db.exec(await tohum.tohumSql(a1, { ofis: "ofis-sifresi-1", havuzcu: "havuz-sifresi-1" }, T));
const a2 = tohum.argumanlar(["--fabrika", "[İKİNCİ]", "--kisa", "ikinci", "--ofis", "ofis2", "--havuzcu", "havuz2", "--tekrar", "2000"]);
db.exec(await tohum.tohumSql(a2, { ofis: "ofis-sifresi-2", havuzcu: "havuz-sifresi-2" }, T));
const env = { DB: db, GIZLI_TUZ: TUZ, SITE_ORIGIN: SITE };

let simdi = T;
let ipSayaci = 0;
let opSayaci = 0;
function op() {
  opSayaci++;
  return "op-kantar-" + String(opSayaci).padStart(5, "0");
}
async function istek(yontem, yol, govde, ekBaslik = {}) {
  const headers = { "CF-Connecting-IP": "203.0.113.18", ...ekBaslik };
  const init = { method: yontem, headers };
  if (govde !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(govde);
  }
  const isler = [];
  const res = await handle(new Request(SITE + yol, init), env, { waitUntil: (p) => isler.push(p) }, simdi);
  await Promise.allSettled(isler);
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, text };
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
async function sayi(sql, ...bag) {
  const r = await db.prepare(sql).bind(...bag).first();
  return Number(Object.values(r)[0]);
}
function goc(ad) {
  db.exec(readFileSync(join(dir, ad), "utf8"));
}

const O = (await girisYap("ofis1", "ofis-sifresi-1")).B;
const H = (await girisYap("havuz1", "havuz-sifresi-1")).B;
const O2 = (await girisYap("ofis2", "ofis-sifresi-2")).B;

// ---------------------------------------------------------------- 1. Göçsüz veritabanı: 503 + eski akış korunur
const gunIlk = await istek("GET", "/api/yaghane/gun", undefined, O);
esit([gunIlk.status, gunIlk.body.ayar.kantar_acik], [200, false], "göçsüz /gun kantar_acik false");
const ayarGocsuz = await istek("PUT", "/api/yaghane/ayar", { kantar_acik: 1 }, O);
esit([ayarGocsuz.status, ayarGocsuz.body.hata], [503, "GOC_GEREKLI"], "göçsüz: kantar_acik 1 -> 503");

const elleIlk = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 10, kg: 300 }, H);
const elleIlkDb = await db.prepare("SELECT kg FROM sira WHERE id = ?").bind(elleIlk.body.id).first();
esit([elleIlk.status, elleIlkDb.kg], [201, 300], "göçsüz: elle kasa/kg çalışır");
const tGocsuz = await istek("POST", "/api/yaghane/sira/" + elleIlk.body.id + "/tartim", { op_id: op(), dara_kg: 100 }, O);
esit([tGocsuz.status, tGocsuz.body.hata], [503, "GOC_GEREKLI"], "göçsüz: /tartim 503");
const pGocsuz = await istek("POST", "/api/yaghane/sira/" + elleIlk.body.id + "/parca", { op_id: op(), ara_kg: 100 }, O);
esit([pGocsuz.status, pGocsuz.body.hata], [503, "GOC_GEREKLI"], "göçsüz: /parca 503");

// Yalnız goc-patron + goc-olay var, goc-kantar henüz yok: kantar_acik=1 yine 503 goc-kantar döner!
goc("goc-patron.sql");
goc("goc-olay.sql");
const pHesap = await istek("POST", "/api/yaghane/kullanicilar", { kullanici_adi: "ortahan.patron", sifre: "patron-sifresi-1", rol: "patron" }, O);
esit(pHesap.status, 201, "goc-patron sonrası patron hesabı açılır");
const P = (await girisYap("ortahan.patron", "patron-sifresi-1")).B;

const ayarYarim = await istek("PUT", "/api/yaghane/ayar", { kantar_acik: 1 }, O);
esit([ayarYarim.status, ayarYarim.body.hata], [503, "GOC_GEREKLI"], "yalnız goc-patron: kantar_acik 1 -> 503");
check(/goc-kantar/.test(ayarYarim.body.mesaj), "hata mesajında goc-kantar anılır");
const kantarEkleErken = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 0, kap: "dokme", brut_kg: 3420 }, O);
esit([kantarEkleErken.status, kantarEkleErken.body.hata], [503, "GOC_GEREKLI"], "goc-kantar olmadan brut_kg -> 503");
esit((await istek("POST", "/api/yaghane/sira/" + elleIlk.body.id + "/tartim", { op_id: op(), dara_kg: 100 }, O)).status, 503, "goc-kantar olmadan /tartim 503");
esit((await istek("POST", "/api/yaghane/sira/" + elleIlk.body.id + "/parca", { op_id: op(), ara_kg: 100 }, O)).status, 503, "goc-kantar olmadan /parca 503");
await temizle(db, simdi);

// ---------------------------------------------------------------- 2. goc-kantar uygulandı, kantar_acik = 0 (varsayılan kapalı)
goc("goc-kantar.sql");
const gunKapali = await istek("GET", "/api/yaghane/gun", undefined, O);
esit([gunKapali.status, gunKapali.body.ayar.kantar_acik], [200, false], "göç sonrası kantar varsayılan kapalı");
const kapaliKokpit = await istek("GET", "/api/yaghane/kokpit", undefined, P);
esit(kapaliKokpit.body.ayar.kantar_acik, false, "kokpit: kantar_acik false");
esit(anahtarlar(kapaliKokpit.body.sira[0]), [...KOKPIT_SATIR_ALANLARI].sort(), "kantar kapalıyken kokpit satır alanları sabit (17 alan)");

const kapaliEkle = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 0, kap: "dokme", brut_kg: 3420 }, O);
esit([kapaliEkle.status, kapaliEkle.body.hata], [409, "KANTAR_KAPALI"], "kantar kapalıyken kantar girişi 409");
esit((await istek("POST", "/api/yaghane/sira/" + elleIlk.body.id + "/tartim", { op_id: op(), dara_kg: 100 }, O)).status, 409, "kantar kapalıyken /tartim 409");
esit((await istek("POST", "/api/yaghane/sira/" + elleIlk.body.id + "/parca", { op_id: op(), ara_kg: 100 }, O)).status, 409, "kantar kapalıyken /parca 409");

const elleKantarKapali = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 14, kg: 520 }, H);
esit(elleKantarKapali.status, 201, "kantar kapalıyken elle ekleme aynen çalışır");

// ---------------------------------------------------------------- 3. Kantar açma (yetki) + oturumsuz 401
esit((await istek("PUT", "/api/yaghane/ayar", { kantar_acik: 1 }, H)).status, 403, "havuzcu kantar_acik değiştiremez");
esit((await istek("PUT", "/api/yaghane/ayar", { kantar_acik: 2 }, O)).status, 400, "kantar_acik 0/1 dışında 400");
const acildi = await istek("PUT", "/api/yaghane/ayar", { kantar_acik: 1 }, O);
esit([acildi.status, acildi.body.kantar_acik], [200, true], "ofis kantar_acik açar");
esit((await istek("POST", "/api/yaghane/sira/" + elleIlk.body.id + "/tartim", { op_id: op(), dara_kg: 100 })).status, 401, "oturumsuz /tartim 401");
esit((await istek("POST", "/api/yaghane/sira/" + elleIlk.body.id + "/parca", { op_id: op(), ara_kg: 100 })).status, 401, "oturumsuz /parca 401");

// Havuzcu kantar açıkken de normal kasa/kg ile eklemeye devam edebilir, ama kantar alanlı istek 403 alır.
esit((await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 8, kg: 310 }, H)).status, 201, "havuzcu kasa/kg normal ekler");
esit((await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 0, kap: "dokme", brut_kg: 3420 }, H)).status, 403, "havuzcu brüt tartım açamaz (403)");
esit((await istek("POST", "/api/yaghane/sira/" + elleIlk.body.id + "/tartim", { op_id: op(), dara_kg: 100 }, H)).status, 403, "havuzcu /tartim yapamaz (403)");
esit((await istek("POST", "/api/yaghane/sira/" + elleIlk.body.id + "/parca", { op_id: op(), ara_kg: 100 }, H)).status, 403, "havuzcu /parca yapamaz (403)");

// ---------------------------------------------------------------- 4. Brüt + geçici net + plaka + 2. tartım + idempotency + olay yok
const duzPlaka = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 0, kap: "dokme", brut_kg: 3420, plaka_sifreli: "45ABC123" }, O);
esit(duzPlaka.status, 400, "düz metin plaka reddedilir (400)");

const brutDarali = await istek("POST", "/api/yaghane/sira", {
  op_id: op(),
  ad_sifreli: SIFRELI_AD,
  ad_maske: MASKE_AD,
  kap: "dokme",
  kasa: 0,
  brut_kg: 3420,
  tahmini_dara: 2570,
  plaka_sifreli: SIFRELI_PLAKA,
  tartim_kaynak: "KANTAR",
}, O);
esit([brutDarali.status, brutDarali.body.kg], [201, 850], "tahmini dara ile geçici net hesaplanır (3420-2570=850)");

const brutTek = await istek("POST", "/api/yaghane/sira", {
  op_id: op(),
  kap: "dokme",
  kasa: 0,
  brut_kg: 2800,
  tartim_kaynak: "ELLE",
}, O);
esit([brutTek.status, brutTek.body.kg], [201, 2800], "tahmini dara yoksa geçici kg = brut_kg");

const tekSefer = await istek("POST", "/api/yaghane/sira", {
  op_id: op(),
  kap: "dokme",
  kasa: 0,
  brut_kg: 3000,
  dara_kg: 2150,
  tartim_kaynak: "KANTAR",
}, O);
esit([tekSefer.status, tekSefer.body.kg], [201, 850], "ilk kayıtta brüt + dara verilirse net hemen kesinleşir");

// 2. tartım (dara) + idempotency + yağ varsa yağdan az olamaz denetimi
const bittiTest = await istek("POST", "/api/yaghane/sira", { op_id: op(), kap: "dokme", kasa: 0, brut_kg: 3000 }, O);
await istek("POST", "/api/yaghane/sira/" + bittiTest.body.id + "/baslat", { op_id: op() }, O);
await istek("POST", "/api/yaghane/sira/" + bittiTest.body.id + "/bitti", { op_id: op(), yag_kg: 500 }, O);
const azNet = await istek("POST", "/api/yaghane/sira/" + bittiTest.body.id + "/tartim", { op_id: op(), dara_kg: 2600 }, O);
esit(azNet.status, 400, "2. tartım sonucu yazılan yağdan (500 kg) az olamaz (400)");

const olayOnce = await sayi("SELECT COUNT(*) AS n FROM olay WHERE kod = 'KILO_DEGISTI'");
const daraOp = op();
const gecDara = await istek("POST", "/api/yaghane/sira/" + brutTek.body.id + "/tartim", {
  op_id: op(), dara_kg: 2000, beklenen_brut_kg: 2900,
}, O);
esit(gecDara.status, 409, "eski brütle dara yazılmaz");
const tartim2 = await istek("POST", "/api/yaghane/sira/" + brutTek.body.id + "/tartim", {
  op_id: daraOp,
  dara_kg: 2050,
  tartim_kaynak: "KANTAR",
}, O);
esit([tartim2.status, tartim2.body.kg, tartim2.body.brut_kg, tartim2.body.dara_kg, tartim2.body.tartim_kaynak],
  [200, 750, 2800, 2050, "KANTAR"], "2. tartım net kiloyu kesinleştirir");
const ikinciDara = await istek("POST", "/api/yaghane/sira/" + brutTek.body.id + "/tartim", {
  op_id: op(), dara_kg: 2000,
}, O);
esit(ikinciDara.status, 409, "diğer cihaz darayı ezemez");
const tartimTekrar = await istek("POST", "/api/yaghane/sira/" + brutTek.body.id + "/tartim", {
  op_id: daraOp,
  dara_kg: 1999,
}, O);
esit([tartimTekrar.status, tartimTekrar.body.kg], [200, 750], "aynı op_id ile 2. tartım idempotent (750 korunur)");
const olayKantarSonra = await sayi("SELECT COUNT(*) AS n FROM olay WHERE kod = 'KILO_DEGISTI'");
esit(olayKantarSonra - olayOnce, 0, "kantar 2. tartımda KILO_DEGISTI olayı üretmez");

// Dara düzeltmesi vs elle /duzelt: yalnız elle /duzelt KILO_DEGISTI üretir!
const elleDuz = await istek("POST", "/api/yaghane/sira/" + brutTek.body.id + "/duzelt", { op_id: op(), kasa: 0, kg: 760 }, O);
esit([elleDuz.status, elleDuz.body.kg], [200, 760], "elle /duzelt kiloyu değiştirir");
const olayElleSonra = await sayi("SELECT COUNT(*) AS n FROM olay WHERE kod = 'KILO_DEGISTI'");
esit(olayElleSonra - olayOnce, 1, "elle /duzelt KILO_DEGISTI olayı üretir");
const sonOlay = await db.prepare("SELECT sira_id, eski, yeni, kod FROM olay WHERE kod = 'KILO_DEGISTI' ORDER BY id DESC LIMIT 1").first();
esit([sonOlay.sira_id, sonOlay.eski, sonOlay.yeni], [brutTek.body.id, 750, 760], "KILO_DEGISTI 750 -> 760 taşır");

// Başka fabrika erişemez: kantar kapalıyken 409, açıkken başka fabrikanın satırına 404
esit((await istek("POST", "/api/yaghane/sira/" + brutTek.body.id + "/tartim", { op_id: op(), dara_kg: 1800 }, O2)).status, 409, "başka fabrika (kapalı) /tartim 409");
await istek("PUT", "/api/yaghane/ayar", { kantar_acik: 1 }, O2);
esit((await istek("POST", "/api/yaghane/sira/" + brutTek.body.id + "/tartim", { op_id: op(), dara_kg: 1800 }, O2)).status, 404, "başka fabrika /tartim 404");
esit((await istek("POST", "/api/yaghane/sira/" + brutDarali.body.id + "/parca", { op_id: op(), ara_kg: 1800 }, O2)).status, 404, "başka fabrika /parca 404");
await istek("PUT", "/api/yaghane/ayar", { kantar_acik: 0 }, O2);

// ---------------------------------------------------------------- 5. Tek müşteri ara_kg ve parçalı kamyon (/parca)
const parcaGecersiz = await istek("POST", "/api/yaghane/sira/" + brutDarali.body.id + "/parca", { op_id: op(), ara_kg: 5000 }, O);
esit(parcaGecersiz.status, 400, "ara_kg brüt kilodan büyük/eşit olamaz");

const kamyon = await istek("POST", "/api/yaghane/sira", {
  op_id: op(),
  kap: "dokme",
  kasa: 0,
  brut_kg: 10000,
  plaka_sifreli: SIFRELI_PLAKA_2,
  tartim_kaynak: "KANTAR",
}, O);
esit(kamyon.status, 201, "parçalı kamyon brüt 10.000 açıldı");

const parcaSonuc = await istek("POST", "/api/yaghane/sira/" + kamyon.body.id + "/parca", {
  op_id: op(),
  ara_kg: 6200,
  tartim_kaynak: "KANTAR",
  sonraki: {
    kap: "dokme",
    kasa: 0,
    ad_sifreli: SIFRELI_AD,
    tahmini_dara: 2500,
  },
}, O);
esit([parcaSonuc.status, parcaSonuc.body.kg, parcaSonuc.body.ara_kg, parcaSonuc.body.dara_kg],
  [200, 3800, 6200, 6200], "parçalı 1. müşteri net=3800 (10000-6200) kapanır");
check(parcaSonuc.body.sonraki && parcaSonuc.body.sonraki.brut_kg === 6200 && parcaSonuc.body.sonraki.kg === 3700,
  "parçalı 2. müşteri kalan 6200 brüt ve 3700 geçici net ile sıraya açılır");

const ikiRowDb = await db.prepare("SELECT brut_kg, plaka_sifreli, tartim_kaynak FROM sira WHERE id = ?").bind(parcaSonuc.body.sonraki.id).first();
esit([ikiRowDb.brut_kg, ikiRowDb.plaka_sifreli, ikiRowDb.tartim_kaynak], [6200, SIFRELI_PLAKA_2, "KANTAR"],
  "2. müşteri aynı kamyonun şifreli plakasını miras alır");

// Tek müşteri araç içi ara tartım (tartim ara_kg + sonra dara_kg; ara_kg korunur!)
const tekMusteri = await istek("POST", "/api/yaghane/sira", { op_id: op(), kap: "dokme", kasa: 0, brut_kg: 8000 }, O);
const araTek = await istek("POST", "/api/yaghane/sira/" + tekMusteri.body.id + "/tartim", { op_id: op(), ara_kg: 5200 }, O);
esit([araTek.status, araTek.body.kg, araTek.body.ara_kg, araTek.body.dara_kg], [200, 2800, 5200, null], "ara_kg geçici net=2800 (dara hala null)");
const daraTek = await istek("POST", "/api/yaghane/sira/" + tekMusteri.body.id + "/tartim", { op_id: op(), dara_kg: 2700 }, O);
esit([daraTek.status, daraTek.body.kg, daraTek.body.ara_kg, daraTek.body.dara_kg], [200, 5300, 5200, 2700], "dara gelince ara_kg korunur, net=brut-dara (5300)");
const parcaTekrar = await istek("POST", "/api/yaghane/sira/" + tekMusteri.body.id + "/parca", { op_id: op(), ara_kg: 3000 }, O);
esit(parcaTekrar.status, 409, "darası girilmiş satırda /parca 409 çakışma verir");

// ---------------------------------------------------------------- 6. /gun ve /kokpit yanıtları
const gunAcik = await istek("GET", "/api/yaghane/gun", undefined, O);
const gunKamyon = gunAcik.body.sira.find((x) => x.id === kamyon.body.id);
esit([gunAcik.body.ayar.kantar_acik, gunKamyon.brut_kg, gunKamyon.ara_kg, gunKamyon.dara_kg, gunKamyon.plaka_sifreli],
  [true, 10000, 6200, 6200, SIFRELI_PLAKA_2], "/gun kantar alanları ve şifreli plakayı döner");

const kokpitAcik = await istek("GET", "/api/yaghane/kokpit", undefined, P);
const kpKamyon = kokpitAcik.body.sira.find((x) => x.id === kamyon.body.id);
esit([kokpitAcik.body.ayar.kantar_acik, kpKamyon.brut_kg, kpKamyon.ara_kg, kpKamyon.dara_kg, kpKamyon.tartim_kaynak],
  [true, 10000, 6200, 6200, "KANTAR"], "/kokpit açıkken kantar sayılarını taşır");
check(!Object.prototype.hasOwnProperty.call(kpKamyon, "plaka_sifreli"), "/kokpit plaka_sifreli döndürmez (Patron plaka bilmez)");

// İkinci fabrika patronu kantar kapalı görür (izole)
await istek("POST", "/api/yaghane/kullanicilar", { kullanici_adi: "ikinci.patron", sifre: "patron-sifresi-2", rol: "patron" }, O2);
const P2 = (await girisYap("ikinci.patron", "patron-sifresi-2")).B;
await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 5, kg: 180 }, O2);
const kokpitIkinci = await istek("GET", "/api/yaghane/kokpit", undefined, P2);
esit(kokpitIkinci.body.ayar.kantar_acik, false, "ikinci fabrikada kantar hala kapalı");
check(!Object.prototype.hasOwnProperty.call(kokpitIkinci.body.sira[0], "brut_kg"), "ikinci fabrika kokpitinde kantar alanları yok");

// ---------------------------------------------------------------- 6b. Plaka hafızası sunucu genişlemeleri (goc-cari + kantar_acik=1, kasa_acik=0)
goc("goc-cari.sql");
const SIFRELI_VERI_1 = "1." + "V".repeat(60);
const SIFRELI_VERI_2 = "1." + "W".repeat(60);
const SIFRELI_AD_2 = "1." + "B".repeat(40);
const MASKE_AD_2 = "1." + "N".repeat(56);

// kasa_acik=0 && kantar_acik=1: ofis üretici (şifreli araclar[] dahil) ekleyip güncelleyebilir, havuzcu 403 alır
const uEkleHavuz = await istek("POST", "/api/yaghane/uretici", { op_id: op(), veri_sifreli: SIFRELI_VERI_1 }, H);
esit(uEkleHavuz.status, 403, "kantar açıkken havuzcu üretici ekleyemez (403)");
const uEkleOfis = await istek("POST", "/api/yaghane/uretici", { op_id: op(), veri_sifreli: SIFRELI_VERI_1 }, O);
esit(uEkleOfis.status, 201, "kasa_acik=0, kantar_acik=1 iken ofis üretici ekleyebilir (201)");
const uId1 = uEkleOfis.body.uretici.id;
const uGuncelleHavuz = await istek("PUT", "/api/yaghane/uretici/" + uId1, { veri_sifreli: SIFRELI_VERI_2 }, H);
esit(uGuncelleHavuz.status, 403, "kantar açıkken havuzcu üretici güncelleyemez (403)");
const uGuncelleOfis = await istek("PUT", "/api/yaghane/uretici/" + uId1, { veri_sifreli: SIFRELI_VERI_2 }, O);
esit(uGuncelleOfis.status, 200, "kasa_acik=0, kantar_acik=1 iken ofis üretici (araclar[]) güncelleyebilir (200)");

// İkinci fabrikada kasa_acik=0 && kantar_acik=0: POST/PUT /uretici hâlâ 409 KASA_KAPALI
const uKapaliFab = await istek("POST", "/api/yaghane/uretici", { op_id: op(), veri_sifreli: SIFRELI_VERI_1 }, O2);
esit([uKapaliFab.status, uKapaliFab.body.hata], [409, "KASA_KAPALI"], "kasa ve kantar kapalıyken /uretici 409 KASA_KAPALI");

// İkinci fabrikada geçici kantar açıp başka fabrikanın üreticisini oluştur, sonra kapat (izolasyon testi)
await istek("PUT", "/api/yaghane/ayar", { kantar_acik: 1 }, O2);
const u2 = await istek("POST", "/api/yaghane/uretici", { op_id: op(), veri_sifreli: SIFRELI_VERI_1 }, O2);
const uId2 = u2.body.uretici.id;
await istek("PUT", "/api/yaghane/ayar", { kantar_acik: 0 }, O2);

// POST /sira opsiyonel uretici_id doğrulaması
const siraGecersizU = await istek("POST", "/api/yaghane/sira", { op_id: op(), kap: "dokme", kasa: 0, brut_kg: 3100, uretici_id: -5 }, O);
esit(siraGecersizU.status, 400, "POST /sira geçersiz uretici_id -> 400");
const siraBaskaFabU = await istek("POST", "/api/yaghane/sira", { op_id: op(), kap: "dokme", kasa: 0, brut_kg: 3100, uretici_id: uId2 }, O);
esit(siraBaskaFabU.status, 404, "POST /sira başka fabrikanın uretici_id -> 404");
const siraBagli = await istek("POST", "/api/yaghane/sira", {
  op_id: op(),
  kap: "dokme",
  kasa: 0,
  brut_kg: 3600,
  tahmini_dara: 2400,
  plaka_sifreli: SIFRELI_PLAKA,
  tartim_kaynak: "KANTAR",
  uretici_id: uId1,
}, O);
const siraBagliDb = await db.prepare("SELECT uretici_id, kg FROM sira WHERE id = ?").bind(siraBagli.body.id).first();
esit([siraBagli.status, siraBagli.body.uretici_id, siraBagliDb.uretici_id, siraBagliDb.kg],
  [201, uId1, uId1, 1200], "POST /sira geçerli uretici_id kaydeder");

// POST /sira/:id/tartim sırasında opsiyonel uretici_id + ad_sifreli + ad_maske güncelleme
const siraIsimsiz = await istek("POST", "/api/yaghane/sira", { op_id: op(), kap: "dokme", kasa: 0, brut_kg: 4100, plaka_sifreli: SIFRELI_PLAKA_2 }, O);
esit(siraIsimsiz.status, 201, "isimsiz hızlı brüt tartım açıldı");
const tartimBaskaU = await istek("POST", "/api/yaghane/sira/" + siraIsimsiz.body.id + "/tartim", {
  op_id: op(), dara_kg: 2600, uretici_id: uId2,
}, O);
esit(tartimBaskaU.status, 404, "/tartim başka fabrikanın uretici_id -> 404");
const tartimDuzAd = await istek("POST", "/api/yaghane/sira/" + siraIsimsiz.body.id + "/tartim", {
  op_id: op(), dara_kg: 2600, ad_sifreli: "Mehmet",
}, O);
esit(tartimDuzAd.status, 400, "/tartim düz metin ad_sifreli -> 400");
const tartimBagli = await istek("POST", "/api/yaghane/sira/" + siraIsimsiz.body.id + "/tartim", {
  op_id: op(),
  dara_kg: 2600,
  tartim_kaynak: "KANTAR",
  uretici_id: uId1,
  ad_sifreli: SIFRELI_AD_2,
  ad_maske: MASKE_AD_2,
}, O);
const tartimBagliDb = await db.prepare("SELECT kg, dara_kg, uretici_id, ad_sifreli, ad_maske FROM sira WHERE id = ?").bind(siraIsimsiz.body.id).first();
esit([tartimBagli.status, tartimBagli.body.kg, tartimBagli.body.uretici_id, tartimBagliDb.uretici_id, tartimBagliDb.ad_sifreli, tartimBagliDb.ad_maske],
  [200, 1500, uId1, uId1, SIFRELI_AD_2, MASKE_AD_2], "/tartim çıkışta uretici_id, ad_sifreli ve ad_maske bağlar");

// ---------------------------------------------------------------- 7. 24 saat temizliği plaka_sifreli'yi NULL yapar, kg'leri korur
await temizle(db, simdi + 25 * SAAT);
const temizSonra = await db.prepare("SELECT kg, brut_kg, ara_kg, dara_kg, ad_sifreli, plaka_sifreli, teslim FROM sira WHERE id = ?").bind(brutDarali.body.id).first();
// YD19.4: plaka 24 saatte silinir; teslim edilmemiş işin şifreli adı 7 güne kadar durur.
esit([temizSonra.teslim, temizSonra.ad_sifreli !== null, temizSonra.plaka_sifreli, temizSonra.brut_kg, temizSonra.kg],
  [null, true, null, 3420, 850], "24 saat sonra plaka_sifreli NULL, teslimsiz işin adı durur, tartım sayıları korunur");
await temizle(db, simdi + 7 * 24 * SAAT + SAAT);
const yediGun = await db.prepare("SELECT ad_sifreli FROM sira WHERE id = ?").bind(brutDarali.body.id).first();
esit(yediGun.ad_sifreli, null, "7 gün sonra teslimsiz işin adı da silinir");

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " T8 kantar sunucu akışı ve güvenlik");
process.exit(bad ? 1 : 0);
