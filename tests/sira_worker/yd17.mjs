// YD17 sunucu testleri (pilot öncesi düzeltmeler). M1: ödemeli kayıtta kilo düzeltmesi cariye ayrı DÜZELTME satırı yazar
// (eski satırlar değişmez), sebep iz kaydına şifreli girer (goc-duzeltme-sebep.sql), cari satırı varken düzeltme satırsız
// ya da tartımla kilo değişemez (409 CARI_DUZELTME_GEREKLI). Gerçek şifreleme (web/sira/yaghane/js/anahtar.js + cari.js).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const { handle } = await import(join(dir, "worker.js"));
const S = await import(join(dir, "src/sema.mjs"));
const A = await import(join(root, "web/sira/yaghane/js/anahtar.js"));
const CR = await import(join(root, "web/sira/yaghane/js/cari.js"));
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

const SITE = "https://sira.zeytindefteri.tr";
const TUZ = "yd17-test-gizli-tuz-0123456789abcdef0123456789";
const T = Date.parse("2026-12-19T18:00:00Z"); // 21:00 Türkiye
const KISA = "deneme";
let simdi = T;
let env = null;
let opSayac = 0;
function op() {
  opSayac++;
  return "op-yd17-" + String(opSayac).padStart(4, "0");
}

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
];

S.sutunOnbellegiSifirla();
const db = new D1();
db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
for (const g of GOCLER) {
  db.exec(readFileSync(join(dir, g), "utf8"));
}
{
  const a = tohum.argumanlar(["--fabrika", "Deneme Yağhanesi", "--kisa", KISA, "--ofis", "ofis1", "--havuzcu", "havuz1", "--tekrar", "2000"]);
  db.exec(await tohum.tohumSql(a, { ofis: "ofis-sifresi-1", havuzcu: "havuz-sifresi-1" }, T));
  db.exec("UPDATE kullanici SET patron = 1 WHERE kullanici_adi = 'ofis1'");
}
env = { DB: db, GIZLI_TUZ: TUZ, SITE_ORIGIN: SITE };

async function istek(yontem, yol, govde, B) {
  const headers = { "CF-Connecting-IP": "198.51.100.17", Origin: SITE, ...(B || {}) };
  const init = { method: yontem, headers };
  if (govde !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(govde);
  }
  const arka = [];
  const res = await handle(new Request(SITE + yol, init), env, { waitUntil(p) { arka.push(p); } }, simdi);
  const text = await res.text();
  await Promise.allSettled(arka);
  return { status: res.status, body: text ? JSON.parse(text) : null, cerez: res.headers.get("set-cookie") || "" };
}
async function giris(ad, sifre) {
  const r = await istek("POST", "/api/yaghane/giris", { kullanici_adi: ad, sifre });
  return { Cookie: r.cerez.split(";")[0] };
}
async function sayi(sql, ...bag) {
  const r = await db.prepare(sql).bind(...bag).first();
  return Number(Object.values(r)[0]);
}
const yolS = (id, islem) => "/api/yaghane/sira/" + id + "/" + islem;

const O = await giris("ofis1", "ofis-sifresi-1");
const H = await giris("havuz1", "havuz-sifresi-1");
const sir = A.yeniSir();
const veriA = await A.veriAnahtari(sir, KISA);
esit((await istek("PUT", "/api/yaghane/anahtar", { iz: await A.iz(sir, KISA) }, O)).status, 200, "fabrika anahtarı izi yazıldı");
esit((await istek("PUT", "/api/yaghane/ayar", { ucret_kg: 4, kasa_acik: 1, kantar_acik: 1 }, O)).status, 200, "tarife 4 TL/kg, kasa ve kantar açık");
const sifrele = (tablo, opId, nesne) => A.kayitSifrele(veriA, KISA, tablo, opId, nesne);

const U1 = (await istek("POST", "/api/yaghane/uretici", { op_id: "op-yd17-uretici-1", veri_sifreli: await sifrele("uretici", "op-yd17-uretici-1", { ad: "TEST Ahmet", koy: "", not: "" }) }, O)).body.uretici.id;
const U2 = (await istek("POST", "/api/yaghane/uretici", { op_id: "op-yd17-uretici-2", veri_sifreli: await sifrele("uretici", "op-yd17-uretici-2", { ad: "TEST Mehmet", koy: "", not: "" }) }, O)).body.uretici.id;

/** 600 kg gelmiş, bitmiş, 110 lt yağı yazılmış sıra. */
async function bitenSatir(kgDeger = 600) {
  const m = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 20, kg: kgDeger }, H);
  await istek("POST", yolS(m.body.id, "baslat"), { op_id: op() }, O);
  await istek("POST", yolS(m.body.id, "bitti"), { op_id: op(), yag_kg: 110 }, O);
  return m.body.id;
}

/** Ödemeli teslim: 600 kg × 4 TL = 2.400 TL sıkım (borç) + 2.400 TL nakit tahsilat (alacak) ve kasa satırı. */
async function odemeliTeslim(siraId, ureticiId) {
  const sikimOp = op();
  const tahOp = op();
  const kasaOp = op();
  const sikim = { tur: "SIKIM", tutar_kurus: 240000, yon: "B", sekil: null, aciklama: "Sıkım ücreti · 600 kg × 4 TL", kg: 600, yag: 110, ucret_sekli: "para", hak_lt: 0, uygulanan_kg: 4 };
  const tah = { tur: "TAHSILAT", tutar_kurus: 240000, yon: "A", sekil: "nakit", aciklama: "Nakit tahsilat" };
  const govde = {
    op_id: op(),
    uretici_id: ureticiId,
    hareketler: [
      { op_id: sikimOp, veri_sifreli: await sifrele("cari_hareket", sikimOp, sikim), tahsilat: false },
      { op_id: tahOp, veri_sifreli: await sifrele("cari_hareket", tahOp, tah), tahsilat: true },
    ],
    kasa: [{ op_id: kasaOp, cari_op: tahOp, veri_sifreli: await sifrele("kasa_hareket", kasaOp, { yon: "G", kategori: "tahsilat", tutar_kurus: 240000, sekil: "nakit", aciklama: "" }) }],
    uygulanan_kg_ucret: 4,
  };
  const r = await istek("POST", yolS(siraId, "teslim"), govde, O);
  return r;
}

/** Sıranın çözülmüş cari satırları (tarayıcının yaptığı gibi). */
async function siraCarisi(siraId) {
  const r = await istek("GET", "/api/yaghane/cari?sonra=0&limit=500", undefined, O);
  const out = [];
  for (const h of r.body.hareketler) {
    if (Number(h.sira_id) !== Number(siraId)) {
      continue;
    }
    const nesne = await A.kayitCoz(veriA, KISA, "cari_hareket", h.op_id, h.veri_sifreli);
    out.push(nesne ? { ...nesne, ...h } : { ...h, cozulemedi: true });
  }
  return out;
}

/** Tarayıcının kurduğu düzeltme gövdesi: sebep şifreli, ödemeliyse şifreli cari düzeltme satırı. */
async function duzeltGovdesi(siraId, eskiKg, yeniKg, sebepKod, ureticiId) {
  const sb = CR.sebepNesnesi(siraId, sebepKod, sebepKod === "diger" ? "çuval eksik sayılmış" : "");
  const govde = { op_id: op(), kap: "kasa", kasa: 20, kg: yeniKg, sebep_sifreli: await sifrele("olay", "sebep:" + siraId, sb.nesne) };
  let hesap = null;
  if (ureticiId) {
    const hs = await siraCarisi(siraId);
    hesap = CR.kiloDuzeltmeHesabi(hs, eskiKg, yeniKg);
    const nesne = CR.kiloDuzeltmeKaydi({ siraNo: 1, eskiKg, yeniKg, farkKurus: hesap.farkKurus, sebep: sb.yazi });
    const cop = op();
    govde.cari_duzeltme = { op_id: cop, uretici_id: ureticiId, veri_sifreli: await sifrele("cari_hareket", cop, nesne) };
  }
  return { govde, hesap };
}

// ---------------------------------------------------------------- 1) göç öncesi: ödemesiz kayıtta eski davranış
const R0 = await bitenSatir();
{
  check(!(await S.gocDuzeltmeSebepVar(db)), "goc-duzeltme-sebep yokken gocDuzeltmeSebepVar false");
  const { govde } = await duzeltGovdesi(R0, 600, 660, "yazim", null);
  const r = await istek("POST", yolS(R0, "duzelt"), govde, O);
  esit([r.status, r.body.kg], [200, 660], "göç yok + ödemesiz kayıt: 600 → 660 bugünkü gibi yazılır (şifreli sebep yok sayılır)");
  esit(await sayi("SELECT COUNT(*) AS n FROM cari_hareket WHERE sira_id = ?", R0), 0, "ödemesiz kayıtta cari satırı açılmaz");
  esit(await sayi("SELECT COUNT(*) AS n FROM olay WHERE kod = 'KILO_DEGISTI' AND sira_id = ?", R0), 1, "KILO_DEGISTI olayı bugünkü gibi");
  const iz = await istek("GET", "/api/yaghane/iz", undefined, O);
  const k = iz.body.kayitlar.find((x) => x.kod === "KAYIT_DUZELTILDI" && x.sira_id === R0);
  esit([iz.status, Boolean(k), k && k.sebep_sifreli], [200, true, null], "göç yokken iz kaydı çalışır, sebep alanı boş");
}

// ---------------------------------------------------------------- 2) göç
db.exec(readFileSync(join(dir, "goc-duzeltme-sebep.sql"), "utf8"));
check(await S.gocDuzeltmeSebepVar(db), "goc-duzeltme-sebep sonrası gocDuzeltmeSebepVar true");
{
  let hata = "";
  try {
    db.exec(readFileSync(join(dir, "goc-duzeltme-sebep.sql"), "utf8"));
  } catch (e) {
    hata = String(e && e.message);
  }
  check(/duplicate column/i.test(hata), "göç ikinci çalıştırmada duplicate column ile durur, veriye dokunmaz");
  const sql = (await db.prepare("SELECT sql FROM sqlite_master WHERE name = 'olay'").first()).sql;
  check(/sebep_sifreli TEXT CHECK/.test(sql) && !/sebep TEXT|sebep_kod/.test(sql), "olay tablosunda yalnız şifreli sebep sütunu var");
}

// ---------------------------------------------------------------- 3) ödemeli kayıt: 600 → 660 (+240 TL borç)
const R1 = await bitenSatir();
{
  const t = await odemeliTeslim(R1, U1);
  esit(t.status, 200, "ödemeli teslim yazıldı (2.400 TL sıkım, 2.400 TL nakit)");
  const onceSatirlar = (await db.prepare("SELECT id, veri_sifreli, silindi FROM cari_hareket WHERE sira_id = ? ORDER BY id").bind(R1).all()).results;
  const bakiyeOnce = CR.bakiye(await siraCarisi(R1)).kurus;
  esit(bakiyeOnce, 0, "teslim sonrası bakiye: borcu yok");

  // Satırsız düzeltme (eski sayfa ya da başka cihaz): reddedilir, hiçbir şey değişmez.
  const eski = await istek("POST", yolS(R1, "duzelt"), { op_id: op(), kap: "kasa", kasa: 20, kg: 660 }, O);
  esit([eski.status, eski.body.hata], [409, "CARI_DUZELTME_GEREKLI"], "cari satırı olan kayıtta satırsız kilo düzeltmesi 409 CARI_DUZELTME_GEREKLI");
  esit(await sayi("SELECT kg FROM sira WHERE id = ?", R1), 600, "409'da kilo değişmedi");
  esit(await sayi("SELECT COUNT(*) AS n FROM olay WHERE sira_id = ? AND kod IN ('KILO_DEGISTI', 'KAYIT_DUZELTILDI')", R1), 0, "409'da olay yazılmadı");
  // Kilo değişmeyen düzeltme (yalnız adet) satırsız da geçer.
  const adet = await istek("POST", yolS(R1, "duzelt"), { op_id: op(), kap: "kasa", kasa: 20, kg: 600 }, O);
  esit(adet.status, 200, "kilo değişmeyen düzeltme (aynı değerler) cari satırsız çalışır");

  // Yanlış üreticiye düzeltme satırı reddedilir.
  const yanlis = await duzeltGovdesi(R1, 600, 660, "yeniden_tartim", U2);
  const ry = await istek("POST", yolS(R1, "duzelt"), yanlis.govde, O);
  esit([ry.status, ry.body.hata], [400, "GECERSIZ_ISTEK"], "başka üreticiye düzeltme satırı 400");

  const { govde, hesap } = await duzeltGovdesi(R1, 600, 660, "yeniden_tartim", U1);
  esit([hesap.eskiKurus, hesap.yeniKurus, hesap.farkKurus, hesap.yon], [240000, 264000, 24000, "B"], "fark hesabı: 2.400 → 2.640 TL, +240 TL borç");
  esit(CR.kiloDuzeltmeOnayMetni(hesap), "Ücret 2.400 → 2.640 TL. +240 TL müşterinin carisine borç yazılacak.", "onay metni iş emrindeki gibi");
  const r = await istek("POST", yolS(R1, "duzelt"), govde, O);
  esit([r.status, r.body.kg], [200, 660], "ödemeli 600 → 660 düzeltmesi yazıldı");
  const sonraSatirlar = (await db.prepare("SELECT id, veri_sifreli, silindi FROM cari_hareket WHERE sira_id = ? ORDER BY id").bind(R1).all()).results;
  esit(sonraSatirlar.slice(0, onceSatirlar.length), onceSatirlar, "eski cari satırları değişmedi, silinmedi");
  esit(sonraSatirlar.length, onceSatirlar.length + 1, "cariye tek yeni satır eklendi");
  const hs = await siraCarisi(R1);
  const d = hs.find((h) => h.kilo_duzeltme);
  esit(d && [d.tur, d.tutar_kurus, d.yon, d.kg_eski, d.kg_yeni, d.kg_fark, d.sebep, d.ters_id], ["DUZELTME", 24000, "B", 600, 660, 60, "Yeniden tartıldı", null], "düzeltme satırı: +240 TL borç, 600 → 660 kg, sebep");
  esit(CR.bakiye(hs).kurus, 24000, "üretici bakiyesi: 240 TL borçlu");
  esit(CR.bakiyeCumlesi(CR.bakiye(hs).kurus), "240 TL borçlu", "kart cümlesi");
  esit(CR.ureticiOzeti(hs, simdi).kg, 660, "üretici kartında sezon kilosu 660");
  esit(await sayi("SELECT COUNT(*) AS n FROM kasa_hareket WHERE cari_id = ?", sonraSatirlar[sonraSatirlar.length - 1].id), 0, "düzeltme satırı kasaya yazılmaz (para hareketi değil)");
  esit(await sayi("SELECT COUNT(*) AS n FROM olay WHERE sira_id = ? AND kod = 'CARI_DUZELTME'", R1), 1, "CARI_DUZELTME olayı yazıldı");
  // İz kaydı: kod, eski/yeni ve şifreli sebep.
  const iz = await istek("GET", "/api/yaghane/iz", undefined, O);
  const k = iz.body.kayitlar.find((x) => x.kod === "KAYIT_DUZELTILDI" && x.sira_id === R1 && x.yeni === 660);
  esit(k && [k.eski, k.yeni, k.islem], [600, 660, "kilo"], "iz kaydı: KAYIT_DUZELTILDI 600 → 660");
  const sb = k && (await A.kayitCoz(veriA, KISA, "olay", "sebep:" + R1, k.sebep_sifreli));
  esit(sb, { sira_id: R1, kod: "yeniden_tartim" }, "iz kaydındaki sebep tarayıcıda çözülür");
  check(k && !/yeniden|tart/i.test(k.sebep_sifreli), "sebep sunucuda düz değil");
  // Aynı istek tekrarı (op_id) ikinci satır açmaz.
  const tekrar = await istek("POST", yolS(R1, "duzelt"), govde, O);
  esit([tekrar.status, await sayi("SELECT COUNT(*) AS n FROM cari_hareket WHERE sira_id = ?", R1)], [200, sonraSatirlar.length], "aynı işlemin tekrarı ikinci düzeltme satırı açmaz");
  // İkinci düzeltme bir öncekinin üstüne hesaplanır: 660 → 600 geri dönüş −240 TL.
  const geri = await duzeltGovdesi(R1, 660, 600, "yazim", U1);
  esit(geri.hesap.farkKurus, -24000, "660 → 600 ikinci düzeltme −240 TL");
  esit((await istek("POST", yolS(R1, "duzelt"), geri.govde, O)).status, 200, "ikinci düzeltme yazıldı");
  esit(CR.bakiye(await siraCarisi(R1)).kurus, 0, "iki düzeltme sonrası bakiye yine 0");
}

// ---------------------------------------------------------------- 4) ödemeli kayıt: 600 → 540 (−240 TL alacak)
const R2 = await bitenSatir();
{
  esit((await odemeliTeslim(R2, U2)).status, 200, "ikinci ödemeli teslim");
  const { govde, hesap } = await duzeltGovdesi(R2, 600, 540, "diger", U2);
  esit([hesap.farkKurus, hesap.yon], [-24000, "A"], "600 → 540: −240 TL alacak");
  esit(CR.kiloDuzeltmeOnayMetni(hesap), "Ücret 2.400 → 2.160 TL. −240 TL müşterinin carisine alacak yazılacak.", "azalış onay metni");
  esit((await istek("POST", yolS(R2, "duzelt"), govde, O)).status, 200, "600 → 540 yazıldı");
  const hs = await siraCarisi(R2);
  const d = hs.find((h) => h.kilo_duzeltme);
  esit([d.tutar_kurus, d.yon, d.sebep], [24000, "A", "Diğer: çuval eksik sayılmış"], "düzeltme satırı: 240 TL alacak, Diğer sebebi");
  esit(CR.bakiyeCumlesi(CR.bakiye(hs).kurus), "240 TL alacaklı", "üretici 240 TL alacaklı");
}

// ---------------------------------------------------------------- 5) ödemesiz kayıt: eski davranış (göç varken)
const R3 = await bitenSatir();
{
  const { govde } = await duzeltGovdesi(R3, 600, 660, "yazim", null);
  const r = await istek("POST", yolS(R3, "duzelt"), govde, O);
  esit([r.status, r.body.kg], [200, 660], "ödemesiz kayıtta 600 → 660 bugünkü gibi");
  esit(await sayi("SELECT COUNT(*) AS n FROM cari_hareket WHERE sira_id = ?", R3), 0, "ödemesiz kayıtta cari satırı yok");
  const k = (await istek("GET", "/api/yaghane/iz", undefined, O)).body.kayitlar.find((x) => x.kod === "KAYIT_DUZELTILDI" && x.sira_id === R3);
  esit(await A.kayitCoz(veriA, KISA, "olay", "sebep:" + R3, k.sebep_sifreli), { sira_id: R3, kod: "yazim" }, "ödemesiz düzeltmede de sebep iz kaydında");
  const fazla = await duzeltGovdesi(R3, 660, 700, "yazim", U1);
  const rf = await istek("POST", yolS(R3, "duzelt"), fazla.govde, O);
  esit([rf.status, rf.body.hata], [400, "GECERSIZ_ISTEK"], "cari kaydı olmayan sırada düzeltme satırı 400");
  const bozuk = await istek("POST", yolS(R3, "duzelt"), { op_id: op(), kap: "kasa", kasa: 20, kg: 650, sebep_sifreli: "yazım hatası" }, O);
  esit([bozuk.status, bozuk.body.hata], [400, "GECERSIZ_ISTEK"], "düz metin sebep reddedilir");
}

// ---------------------------------------------------------------- 6) tartım ve parça: cari satırı varken kilo değişmez
const R4 = await bitenSatir();
{
  // "Yalnız kaydet": teslimsiz veresiye sıkım satırı.
  const cop = op();
  const yaz = await istek("POST", "/api/yaghane/cari", {
    op_id: cop,
    uretici_id: U1,
    sira_id: R4,
    tahsilat: false,
    veri_sifreli: await sifrele("cari_hareket", cop, { tur: "SIKIM", tutar_kurus: 240000, yon: "B", sekil: null, aciklama: "Sıkım", kg: 600 }),
  }, O);
  esit(yaz.status, 201, "yalnız kaydet: cari satırı yazıldı, teslim yok");
  const t = await istek("POST", yolS(R4, "tartim"), { op_id: op(), brut_kg: 2400, dara_kg: 1740 }, O);
  esit([t.status, t.body && t.body.hata], [409, "CARI_DUZELTME_GEREKLI"], "cari satırı olan kayıtta tartım kiloyu değiştiremez (409)");
  esit(await sayi("SELECT kg FROM sira WHERE id = ?", R4), 600, "409'da kilo aynı");
  const ayni = await istek("POST", yolS(R4, "tartim"), { op_id: op(), brut_kg: 2400, dara_kg: 1800 }, O);
  esit(ayni.status, 200, "kiloyu değiştirmeyen tartım (2.400 − 1.800 = 600) bugünkü gibi");
  const R5 = await bitenSatir();
  const t5 = await istek("POST", yolS(R5, "tartim"), { op_id: op(), brut_kg: 2400, dara_kg: 1740 }, O);
  esit([t5.status, await sayi("SELECT kg FROM sira WHERE id = ?", R5)], [200, 660], "cari satırı olmayan kayıtta tartım bugünkü gibi kiloyu değiştirir");
}

// ---------------------------------------------------------------- 7) D1 dökümünde düz sebep, tutar ya da isim yok
{
  const tablolar = ["olay", "cari_hareket", "kasa_hareket", "sira", "uretici"];
  let dokum = "";
  for (const t of tablolar) {
    const r = await db.prepare("SELECT * FROM " + t).all();
    dokum += JSON.stringify(r.results);
  }
  for (const yasak of ["Yeniden tartıldı", "yeniden_tartim", "Yazım hatası", "çuval eksik", "TEST Ahmet", "Kilo düzeltmesi", "24000", "240000", "2.640"]) {
    check(!dokum.includes(yasak), "D1 dökümünde düz '" + yasak + "' yok");
  }
}

// ================================================================ M2) bayat liste, çift dokunuş, duraklama
const DK = 60 * 1000;
const yeniSira = async (kgDeger = 600) => (await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 20, kg: kgDeger }, H)).body.id;
const satirOku = (id) => db.prepare("SELECT * FROM sira WHERE id = ?").bind(id).first();
const bitir = (id) => istek("POST", yolS(id, "bitti"), { op_id: op(), yag_kg: 110 }, O);

// ---------------------------------------------------------------- 8) hat_bos: hatta işlenen varken başlatma uygulanmaz
{
  // Önceki bölümlerden işlenen kalmasın (hat boş başlansın).
  await db.prepare("UPDATE sira SET durum = 'bitti', bitis = ? WHERE durum = 'isleniyor'").bind(simdi).run();
  const a = await yeniSira();
  const b = await yeniSira();
  const r1 = await istek("POST", yolS(a, "baslat"), { op_id: op(), hat_bos: true }, O);
  esit(r1.status, 200, "M2: hat boşken hat_bos ile başlatma uygulanır");
  const r2 = await istek("POST", yolS(b, "baslat"), { op_id: op(), hat_bos: true }, O);
  esit([r2.status, r2.body && r2.body.hata], [409, "HAT_DOLU"], "M2: hatta işlenen varken (bayat liste / çift dokunuş) 409 HAT_DOLU");
  esit((await satirOku(b)).durum, "sirada", "M2: 409'da ikinci satır sırada kalır");
  esit(await sayi("SELECT COUNT(*) AS n FROM sira WHERE durum = 'isleniyor'"), 1, "M2: hatta tek işlenen var");
  const r3 = await istek("POST", yolS(b, "baslat"), { op_id: op() }, O);
  esit(r3.status, 200, "M2: hat_bos göndermeyen istemci (çok havuzlu akış) bugünkü gibi başlatır");
  const r4 = await istek("POST", yolS(a, "baslat"), { op_id: op(), hat_bos: true }, O);
  check(r4.status === 409 && r4.body.hata !== "HAT_DOLU", "M2: zaten işlenen satır bugünkü çakışma cevabını alır: " + JSON.stringify(r4.body));
  await bitir(a);
  await bitir(b);
}

// YD40: Aynı sıraya iki ayrı cihaz yalnız kaydet ve teslim gönderirse tek borç oluşmalı.
{
  const id = await bitenSatir();
  const { bitis, kg, yag_kg } = await satirOku(id);
  const ilk = op();
  const ortak = { sira_id: id, uretici_id: U1, bitis, kg, yag_kg, tahsilat: false };
  const sikim = { tur: "SIKIM", tutar_kurus: 240000, yon: "B", kg, yag: yag_kg, ucret_sekli: "para" };
  const yaz = async (kimlik, ek = {}) => {
    const veri = await sifrele("cari_hareket", kimlik, sikim);
    const govde = { ...ortak, op_id: kimlik, ilk_op: kimlik, veri_sifreli: veri, ...ek };
    return istek("POST", "/api/yaghane/cari", govde, O);
  };
  esit((await yaz(op(), { kg: kg + 1 })).status, 409, "YD40 eski tartımla cari açılamaz");
  esit((await yaz(ilk)).status, 201, "YD40 ilk sıkım hareketi");
  esit((await yaz(ilk)).body.tekrar, true, "YD40 aynı op ile tekrarda tek hareket");
  esit((await yaz(op())).status, 409, "YD40 ikinci cihaz aynı sıraya yeni borç açamaz");
  const baska = op();
  const teslim = { ...ortak, op_id: op(), kasa: [], hareketler: [
    { op_id: baska, tahsilat: false, veri_sifreli: await sifrele("cari_hareket", baska, sikim) },
  ] };
  esit((await istek("POST", yolS(id, "teslim"), teslim, O)).status, 409, "YD40 diğer cihaz yeniden ücret alamaz");
  const kart = op();
  const kasa = op();
  const tahsilat = { tur: "TAHSILAT", yon: "A", sekil: "kart", tutar_kurus: 120055 };
  const kartGovde = {
    ...ortak, op_id: kart, ilk_op: ilk, tahsilat: true,
    veri_sifreli: await sifrele("cari_hareket", kart, tahsilat),
    kasa: { op_id: kasa, veri_sifreli: await sifrele("kasa_hareket", kasa, { ...tahsilat, yon: "G" }) },
  };
  const cari = "/api/yaghane/cari";
  esit((await istek("POST", cari, { ...kartGovde, ilk_op: baska }, O)).status, 409, "YD40 yabancı grubun kart tahsilatı reddedilir");
  esit((await istek("POST", cari, kartGovde, O)).status, 201, "YD40 kısmi kart tahsilatı");
  esit((await istek("POST", cari, kartGovde, O)).body.tekrar, true, "YD40 kart tekrarı");
  const h = await siraCarisi(id);
  esit([h.length, CR.bakiye(h).kurus, h[1].sekil], [2, 119945, "kart"], "YD40 kısmi ödeme kuruşuna kadar");
  esit(CR.odemeRozetleri(false, h), ["Veresiye"], "YD40 kalan veresiye");
  esit(await sayi("SELECT COUNT(*) FROM kasa_hareket WHERE op_id = ?", kasa), 1, "YD40 tek kasa hareketi");
  const g = { op_id: op(), beklenen: "bitti", bitis };
  esit((await istek("POST", yolS(id, "geri"), g, O)).status, 409, "YD40 tahsilattan sonra sıkım korunur");
  const kayitli = { ...teslim, op_id: op(), hareketler: [] };
  esit((await istek("POST", yolS(id, "teslim"), kayitli, O)).status, 200, "YD40 kayıtlı tahsilatla teslim");
  const eskiTeslim = { op_id: op(), beklenen: "teslim", teslim: simdi - 1 };
  esit((await istek("POST", yolS(id, "geri"), eskiTeslim, O)).status, 409, "YD40 eski teslim onayı korunur");
  esit((await satirOku(id)).teslim, simdi, "YD40 son teslim yerinde");
  esit((await siraCarisi(id)).length, 2, "YD40 teslim cari eklemedi");
}

// YD40: çevrimdışı sırada başlangıç saati sunucudan gelene dek bilinemez.
{
  const id = await yeniSira();
  const baslat = async () => {
    const op_id = op();
    const sonuc = await istek("POST", yolS(id, "baslat"), { op_id }, O);
    esit(sonuc.status, 200, "YD40 bekleyen başlatma sunucuda");
    return op_id;
  };
  const tamamla = baslat_op => istek("POST", yolS(id, "bitti"), { op_id: op(), baslat_op, kg: 600 }, O);
  const ilk = await baslat();
  const geri = await istek("POST", yolS(id, "geri"), { op_id: op(), beklenen: "isleniyor", baslama: simdi }, O);
  esit(geri.status, 200, "YD40 ilk başlatma iptal");
  simdi += DK;
  const son = await baslat();
  esit((await tamamla(ilk)).status, 409, "YD40 eski çevrimdışı bitiş uygulanmaz");
  esit((await tamamla(op())).status, 409, "YD40 bilinmeyen başlangıç reddedilir");
  esit((await satirOku(id)).durum, "isleniyor", "YD40 diğer başlatma korundu");
  esit((await tamamla(son)).status, 200, "YD40 gerçek başlangıçla çevrimdışı bitiş eşitlendi");
}

// YD40: yağ da yazılmışsa ofis, gördüğü yağı onaylayarak yanlış bitişi geri alır. Para, teslim ya da yeni sıkım varsa alamaz.
{
  simdi += DK;
  const id = await bitenSatir();
  const { bitis, yag_kg } = await satirOku(id);
  const geri = (ek) => istek("POST", yolS(id, "geri"), { op_id: op(), beklenen: "bitti", bitis, ...ek }, O);
  esit((await geri({})).status, 409, "YD40 onaysız yağ silinmez");
  esit((await geri({ yag_sil: true, eski_yag: yag_kg + 1 })).status, 409, "YD40 yağ değiştiyse silinmez");
  esit((await geri({ yag_sil: true, hizli: true, eski_yag: yag_kg })).status, 409, "YD40 hızlı geri alma yağ silmez");
  esit((await satirOku(id)).yag_kg, yag_kg, "YD40 yağ yerinde");
  esit((await geri({ yag_sil: true, eski_yag: yag_kg })).status, 200, "YD40 onaylı geri alma");
  const s = await satirOku(id);
  esit([s.durum, s.yag_kg], ["isleniyor", null], "YD40 işleniyor, yağ silindi");
  simdi += DK;
  await istek("POST", yolS(id, "bitti"), { op_id: op(), yag_kg: 77 }, O);
  const t = await satirOku(id);
  const c = op();
  const borc = { tur: "SIKIM", tutar_kurus: 100000, yon: "B", kg: t.kg, yag: 77, ucret_sekli: "para" };
  esit((await istek("POST", "/api/yaghane/cari", { op_id: c, uretici_id: U1, sira_id: id, tahsilat: false, veri_sifreli: await sifrele("cari_hareket", c, borc) }, O)).status, 201, "YD40 borç yazıldı");
  const r = await istek("POST", yolS(id, "geri"), { op_id: op(), beklenen: "bitti", bitis: t.bitis, yag_sil: true, eski_yag: 77 }, O);
  esit([r.status, (await satirOku(id)).yag_kg], [409, 77], "YD40 parası yazılan işin yağı silinmez");
}

// YD40: yağsız işte güncel bitiş geri alınabilir, eski bildirim ikinci bitişi geri alamaz.
{
  const id = await yeniSira();
  simdi += DK;
  await istek("POST", yolS(id, "baslat"), { op_id: op() }, O);
  simdi += DK;
  const gorulen = await satirOku(id);
  const kontrol = { baslama: gorulen.baslama, kg: gorulen.kg };
  for (const eski of [{ baslama: simdi }, { kg: gorulen.kg + 1 }]) {
    const hata = await istek("POST", yolS(id, "bitti"), { ...kontrol, ...eski, op_id: op() }, O);
    esit(hata.status, 409, "YD40 değişmiş başlangıç veya net kiloyla bitmez");
  }
  const bitis = await istek("POST", yolS(id, "bitti"), { ...kontrol, op_id: op() }, O);
  esit(bitis.body.bitis, simdi, "YD40 işlem anı döner");
  const geri = { beklenen: "bitti", hizli: true, bitis: simdi };
  const ilk = await istek("POST", yolS(id, "geri"), { ...geri, op_id: op() }, O);
  esit(ilk.status, 200, "YD40 hızlı geri al");
  simdi += DK;
  await istek("POST", yolS(id, "bitti"), { op_id: op() }, O);
  const eski = await istek("POST", yolS(id, "geri"), { ...geri, op_id: op() }, O);
  esit(eski.status, 409, "YD40 eski bildirim geçersiz");
  esit((await satirOku(id)).durum, "bitti", "YD40 yeni bitiş korunur");
}

// ---------------------------------------------------------------- 9) göç yokken duraklama: eski davranış (baslama kayar)
const durakla = (deger) => istek("POST", "/api/yaghane/durakla", { durakla: deger }, O);
{
  check(!(await S.gocDurakla2Var(db)), "M2: goc-durakla-2 yokken gocDurakla2Var false");
  const a = await yeniSira();
  await istek("POST", yolS(a, "baslat"), { op_id: op() }, O);
  const bas0 = Number((await satirOku(a)).baslama);
  esit((await durakla(true)).status, 200, "M2: göçsüz duraklat");
  simdi += 10 * DK;
  esit((await durakla(false)).status, 200, "M2: göçsüz devam");
  esit(Number((await satirOku(a)).baslama) - bas0, 10 * DK, "M2: göç yokken baslama ara süresi kadar ileri alınır (eski davranış)");
  await bitir(a);
}

// ---------------------------------------------------------------- 10) goc-durakla-2: gerçek başlama değişmez, durak_ms birikir
db.exec(readFileSync(join(dir, "goc-durakla-2.sql"), "utf8"));
S.sutunOnbellegiSifirla();
{
  check(await S.gocDurakla2Var(db), "M2: goc-durakla-2 sonrası gocDurakla2Var true");
  const t0 = simdi;
  const a = await yeniSira();
  await istek("POST", yolS(a, "baslat"), { op_id: op() }, O);
  simdi += 5 * DK;
  await durakla(true);
  simdi += 3 * DK;
  const b = await yeniSira();
  await istek("POST", yolS(b, "baslat"), { op_id: op() }, O); // ara sırasında başlatıldı
  simdi += 7 * DK;
  await durakla(false);
  const sa = await satirOku(a);
  const sb = await satirOku(b);
  esit([Number(sa.baslama), Number(sa.durak_ms)], [t0, 10 * DK], "M2: devamda gerçek başlama aynı, durak_ms = 10 dk");
  esit([Number(sb.baslama), Number(sb.durak_ms)], [t0 + 8 * DK, 7 * DK], "M2: ara sırasında başlayan satıra yalnız örtüşen 7 dk eklenir");
  const gun = await istek("GET", "/api/yaghane/gun", undefined, O);
  const ga = (gun.body.sira || []).find((x) => Number(x.id) === Number(a));
  esit(ga && [Number(ga.baslama), Number(ga.durak_ms)], [t0, 10 * DK], "M2: /gun durak_ms'i ve gerçek başlamayı verir");

  // Yanlış başlatma geri alınınca durak_ms sıfırlanır; yeniden başlatmaya taşınmaz.
  const g = await istek("POST", yolS(b, "geri"), { op_id: op(), beklenen: "isleniyor" }, O);
  esit(g.status, 200, "M2: yanlış başlatma geri alınır");
  const sb2 = await satirOku(b);
  esit([sb2.durum, sb2.baslama, Number(sb2.durak_ms)], ["sirada", null, 0], "M2: geri almada baslama ve durak_ms sıfırlanır");
  await bitir(a);
}

// ---------------------------------------------------------------- 11) tahmin ve makine saati etkin başlamayı kullanır
{
  const TH = await import(join(dir, "src/tahmin.mjs"));
  const BK = await import(join(dir, "src/bakim.mjs"));
  const s0 = Date.parse("2026-12-19T19:00:00Z");
  const satir = { id: 1, durum: "isleniyor", kg: 1000, baslama: s0, durak_ms: 20 * DK };
  esit(TH.etkinBaslama(satir, s0), s0 + 20 * DK, "M2: etkin başlama = baslama + durak_ms");
  esit(TH.etkinBaslama({ baslama: s0 }, s0), s0, "M2: durak_ms yokken (göçsüz) baslama aynen");
  // 1000 kg/saat: 30 dk geçti, 20 dk duraklama → 10 dk işlendi → 833 kg kaldı.
  esit(Math.round(TH.kalanKg(satir, 1000, s0 + 30 * DK)), 833, "M2: kalan kilo duraklama süresini saymaz");
  const t = TH.tahminEt([satir], 1000, s0 + 30 * DK);
  esit(t.byId ? t.byId[1].baslangic : (t[1] && t[1].baslangic), s0, "M2: tahminde görünen başlangıç gerçek başlama");
  const m = { sayac_baz_saat: 0, sayac_baz_zaman: 0 };
  const saat = BK.makineSaatHesapla(m, [{ baslama: s0, bitis: s0 + 60 * DK, durak_ms: 15 * DK }], null);
  check(Math.abs(Number(saat.saat ?? saat) - 0.75) < 0.01, "M2: makine saati duraklamayı düşer (45 dk): " + JSON.stringify(saat));
}

// ================================================================ M5) fabrika anahtarı güvenliği
{
  const G = await import(join(dir, "src/guvenlik.mjs"));
  const C5 = await import(join(dir, "src/cihaz.mjs"));
  const izDegeri = await A.iz(sir, KISA);
  const cerezAdi = O.Cookie.split("=")[0];
  const ofisId = await sayi("SELECT id FROM kullanici WHERE kullanici_adi = 'ofis1'");
  const yid = await sayi("SELECT id FROM yaghane WHERE kisa_ad = ?", KISA);
  const cr = await db.prepare("INSERT INTO cihaz (yaghane_id, ad, rol, anahtarli, olusturma, son_gorulme) VALUES (?, 'Ofis tableti', 'ofis', 1, ?, ?)").bind(yid, simdi, simdi).run();
  const cihazId = Number(cr.meta.last_row_id);
  const CO = { Cookie: cerezAdi + "=" + (await G.cihazOturumuAc(db, ofisId, cihazId)) };
  const ureticiYaz = async (B, ek) => {
    const opId = op();
    return istek("POST", "/api/yaghane/uretici", { op_id: opId, veri_sifreli: await sifrele("uretici", opId, { ad: "TEST Cihaz", koy: "", not: "" }) }, { ...B, ...(ek || {}) });
  };

  // (ii) cihaz oturumunda başlıksız şifreli yazım 409; eski sayfa sunucunun Türkçe mesajını gösterir.
  const once = await sayi("SELECT COUNT(*) AS n FROM uretici");
  const r1 = await ureticiYaz(CO);
  esit([r1.status, r1.body && r1.body.hata, r1.body && r1.body.mesaj], [409, "ANAHTAR_IZI_YOK", "Bu sayfa eski sürüm, sayfayı yenileyin."], "M5-ii: cihaz oturumunda X-Anahtar-Izi yoksa şifreli yazım 409");
  esit(await sayi("SELECT COUNT(*) AS n FROM uretici"), once, "M5-ii: 409'da hiçbir şey yazılmaz");
  esit((await ureticiYaz(CO, { "X-Anahtar-Izi": izDegeri })).status, 201, "M5-ii: doğru başlıkla cihaz yazar");
  esit((await ureticiYaz(CO, { "X-Anahtar-Izi": "yanlisizyan" })).body.hata, "ANAHTAR_UYUSMAZ", "M5-ii: yanlış başlık bugünkü gibi ANAHTAR_UYUSMAZ");
  const sifresiz = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 3, kg: 90 }, CO);
  esit(sifresiz.status, 201, "M5-ii: şifreli alan taşımayan cihaz yazımı başlıksız da geçer");
  esit((await ureticiYaz(O)).status, 201, "M5-ii: parola oturumu (tarayıcı kullanıcı girişi / Android Patron) başlıksız yazımda bugünkü gibi");
  // Saf denetim: cihaz_id yoksa başlıksızlık hiç sorun değildir (Android Patron parola oturumu açar).
  const istekBas = (b) => new Request(SITE + "/x", { method: "POST", headers: b });
  let atti = null;
  try {
    C5.anahtarIziDenetle(istekBas({}), { anahtar_izi: izDegeri, cihaz_id: null }, { veri_sifreli: "1.abc" }, class extends Error { constructor(s, k) { super(k); this.kod = k; } });
  } catch (e) {
    atti = e.kod;
  }
  esit(atti, null, "M5-ii: cihaz_id olmayan oturum başlıksız denetlenmez");

  // Android Patron etkilenmez: parola girişiyle (/giris) oturum açar (cihaz_id yok) ve yazdığı uçlar şifreli alan taşımaz.
  const java = readFileSync(join(root, "app/src/main/java/com/zeytindefteri/app/SiraPatronIstemci.java"), "utf8");
  check(java.includes('"/api/yaghane/giris"') && !java.includes("/api/kur/"), "M5-ii: Android Patron parola girişi kullanır, cihaz eşleşmesi kullanmaz");
  const yazimlar = [...java.matchAll(/oturumlu\("([^"]+)"\)[\s\S]{0,200}?\.(post|put|delete)\(/g)].map((m) => m[1].split("?")[0]);
  esit([...new Set(yazimlar)].sort(), ["/api/yaghane/olaylar/okundu", "/api/yaghane/patron/ayar", "/api/yaghane/patron/cihaz"], "M5-ii: Android Patron'un yazdığı uçlar");
  check(![...java.matchAll(/\.put\("([^"]+)"/g)].some((m) => /sifreli|ad_maske/.test(m[1])), "M5-ii: Android Patron gövdelerinde şifreli alan yok");

  // (i) yenileme fabrika adı ister; yanlış adla iz değişmez.
  const izOnce = await sayi("SELECT COUNT(*) AS n FROM yaghane WHERE anahtar_izi = ?", izDegeri);
  esit((await istek("PUT", "/api/yaghane/anahtar", { iz: "yenianahtar", yenile: true }, O)).body.hata, "FABRIKA_ADI_GEREKLI", "M5-i: fabrika adı olmadan yeni anahtar oluşmaz");
  esit((await istek("PUT", "/api/yaghane/anahtar", { iz: "yenianahtar", yenile: true, fabrika_adi: "Başka Yağhane" }, O)).body.hata, "FABRIKA_ADI_GEREKLI", "M5-i: yanlış fabrika adıyla oluşmaz");
  esit(await sayi("SELECT COUNT(*) AS n FROM yaghane WHERE anahtar_izi = ?", izDegeri), izOnce, "M5-i: iz değişmedi");

  // Etki: yalnız sayılar ve anahtarlı cihazlar; şifreli içerik dönmez; yönetim kapısı.
  const e = await istek("GET", "/api/yaghane/anahtar/etki", undefined, O);
  esit(e.status, 200, "M5: GET /anahtar/etki");
  esit(
    [e.body.sayilar.uretici, e.body.sayilar.cari],
    [await sayi("SELECT COUNT(*) AS n FROM uretici"), await sayi("SELECT COUNT(*) AS n FROM cari_hareket WHERE silindi = 0")],
    "M5: üretici ve cari sayıları"
  );
  check(Object.keys(e.body.sayilar).join(",") === "uretici,cari,kasa,arac,personel", "M5: beş sayı: " + Object.keys(e.body.sayilar));
  check(Object.values(e.body.sayilar).every((x) => x === null || Number.isInteger(x)), "M5: değerler yalnız sayı (göç yoksa null)");
  esit(e.body.cihazlar.map((c) => [c.ad, c.rol]), [["Ofis tableti", "ofis"]], "M5: anahtarlı cihazlar listelenir");
  check(!/sifreli|"1\.[A-Za-z0-9_-]{20,}/.test(JSON.stringify(e.body)), "M5: etki cevabında şifreli içerik yok");
  esit((await istek("GET", "/api/yaghane/anahtar/etki", undefined, H)).status, 403, "M5: havuzcu etkiyi göremez");
  // Doğru adla yenilenir (son adım; sonrasında başka test yok).
  esit((await istek("PUT", "/api/yaghane/anahtar", { iz: "yenianahtar", yenile: true, fabrika_adi: "  deneme  YAĞHANESİ " }, O)).status, 200, "M5-i: fabrika adı aynen (boşluk/büyük harf serbest) yazılınca yenilenir");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD17 pilot öncesi düzeltmeler (sunucu)");
process.exit(bad ? 1 : 0);
