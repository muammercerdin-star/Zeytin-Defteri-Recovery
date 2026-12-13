// YD3 — Tek etiket, üç istasyon: sunucu testleri.
// Göçsüz şema (goc-sms ve goc-istasyon yokken; goc-sms var goc-istasyon yokken), goc-istasyon.sql (satır/kimlik koruma,
// tekrar çalıştırma), ayarlar, başlatmada havuz/göz, çift okutma, sıra dışı başlatma, geri al, istasyon SMS türleri
// (KAYIT_ALINDI, ISLEME_BASLADI, rakamsız SIKIM_BITTI), tür başına tek gönderim, günlük limit, köprü ve D1 dökümü.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const { handle } = await import(join(dir, "worker.js"));
const { sablonMetni } = await import(join(dir, "src/sms.mjs"));
const { KISITLI_AYAR_ALANLARI } = await import(join(dir, "src/yetki.mjs"));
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

const T = Date.parse("2026-12-12T08:00:00Z"); // 11:00 Türkiye
const SITE = "https://sira.zeytindefteri.tr";
const TUZ = "test-gizli-tuz-0123456789abcdef0123456789";

const db = new D1();
db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
const a1 = tohum.argumanlar(["--fabrika", "Örnek Yağhane", "--kisa", "ortahan", "--ofis", "ofis1", "--havuzcu", "havuz1", "--tekrar", "2000"]);
db.exec(await tohum.tohumSql(a1, { ofis: "ofis-sifresi-1", havuzcu: "havuz-sifresi-1" }, T));
const Y1 = (await db.prepare("SELECT id FROM yaghane WHERE kisa_ad = 'ortahan'").first()).id;

const webhookCagrilar = [];
const kopruCagrilar = [];
let webhookDavranis = () => new Response(JSON.stringify({ ok: true }), { status: 200 });
globalThis.fetch = async (url, opt) => {
  const u = String(url);
  if (u.includes("webhook.example.test")) {
    webhookCagrilar.push({ headers: opt.headers, body: JSON.parse(opt.body) });
    return webhookDavranis();
  }
  if (u.includes("kopru.example.test")) {
    kopruCagrilar.push({ headers: opt.headers, body: JSON.parse(opt.body) });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }
  throw new Error("beklenmeyen fetch: " + u);
};

const baseEnv = {
  DB: db,
  GIZLI_TUZ: TUZ,
  SITE_ORIGIN: SITE,
  SMS_WEBHOOK_URL: "https://webhook.example.test/sms",
  SMS_WEBHOOK_ANAHTAR: "wh-gizli",
};

let simdi = T;
let opSayac = 1;
const op = () => "op-ist-" + opSayac++;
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
  return { status: r.status, body: text ? JSON.parse(text) : null };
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

async function yeni(kg = 400) {
  const r = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 4, kg }, O1);
  return r.body;
}
async function satir(id) {
  return db.prepare("SELECT * FROM sira WHERE id = ?").bind(id).first();
}
function sira(kim, yol, govde = {}, cerez = H1) {
  return istek("POST", "/api/yaghane/sira/" + kim + "/" + yol, { op_id: op(), ...govde }, cerez);
}
async function kuyrukDokumu() {
  return JSON.stringify((await db.prepare("SELECT * FROM sms_kuyruk ORDER BY id").all()).results);
}

// ---------------------------------------------------------------- 1) Hiç göç yokken (goc-sms de yok): bugünkü akış
{
  const g = await istek("GET", "/api/yaghane/gun", undefined, O1);
  esit([g.status, g.body.ayar.istasyon], [200, { goc: false, acik: false, havuz_sayisi: 1, goz_sayisi: 0, fis_turu: "fis" }], "göç yokken /gun çalışır, istasyon kapalı");
  const m = await yeni();
  const b = await sira(m.id, "baslat", { havuz_no: 2, goz_no: 3 });
  esit([b.status, b.body.durum, "havuz_no" in b.body], [200, "isleniyor", false], "göç yokken başlat havuz/göz'ü yok sayar ve çalışır");
  const g2 = await istek("GET", "/api/yaghane/gun", undefined, O1);
  const s = g2.body.sira.find((x) => x.id === m.id);
  esit("havuz_no" in s, false, "göç yokken satırda havuz_no alanı yok");
  esit((await sira(m.id, "geri", { beklenen: "isleniyor" })).status, 200, "göç yokken geri al çalışır");
  esit((await sira(m.id, "baslat")).status, 200, "göç yokken yeniden başlat");
  esit((await sira(m.id, "bitti", { yag_kg: 70 })).body.yag_kg, 70, "göç yokken bitti + yağ tek işlem");
  const ay = await istek("PUT", "/api/yaghane/ayar", { istasyon_acik: 1 }, O1);
  esit([ay.status, ay.body.hata], [503, "GOC_GEREKLI"], "göç yokken istasyon ayarı 503 GOC_GEREKLI");
  const ay2 = await istek("PUT", "/api/yaghane/ayar", { kapasite_kg_saat: 1500 }, O1);
  esit(ay2.status, 200, "göç yokken öteki ayarlar yazılır");
}

// goc-sms uygulanır (istasyon göçü hâlâ yok)
db.exec(readFileSync(join(dir, "goc-sms.sql"), "utf8"));

// ---------------------------------------------------------------- 2) goc-sms var, goc-istasyon yok
const sir = anahtar.yeniSir();
const vKey = await anahtar.veriAnahtari(sir, "ortahan");
const TEL = "905321112233";
async function paket(siraId, tur) {
  const opId = "sms:" + Y1 + ":" + siraId + ":" + tur;
  return { tur, tel_sifreli: await anahtar.kayitSifrele(vKey, "ortahan", "sms_kuyruk", opId, { tel: TEL }) };
}
let eskiKuyrukSatiri;
{
  esit((await istek("PUT", "/api/yaghane/sms/ayar", { sms_acik: 1, sms_saglayici: "webhook" }, O1)).status, 200, "SMS açılır");
  const y = await istek("PUT", "/api/yaghane/sms/ayar", { sms_kayit_acik: 1 }, O1);
  esit([y.status, y.body.hata], [503, "GOC_GEREKLI"], "istasyon göçü yokken sms_kayit_acik 503");
  const d = await istek("GET", "/api/yaghane/sms", undefined, O1);
  esit([d.body.istasyon_goc, "KAYIT_ALINDI" in d.body.sablonlar], [false, false], "göç yokken yeni türlerin önizlemesi yok");
  const m = await yeni();
  const k = await istek("POST", "/api/yaghane/sms/kayit", { sira_id: m.id, paketler: [await paket(m.id, "SIRA_YAKLASTI"), await paket(m.id, "KAYIT_ALINDI")] }, O1);
  esit([k.status, k.body.eklenen, k.body.atlanan], [201, 1, 1], "göç yokken KAYIT_ALINDI paketi atlanır, eski tür eklenir");
  eskiKuyrukSatiri = await db.prepare("SELECT * FROM sms_kuyruk WHERE sira_id = ?").bind(m.id).first();
  check(eskiKuyrukSatiri && eskiKuyrukSatiri.olay_tur === "SIRA_YAKLASTI", "göç öncesi kuyruk satırı var");
}

// ---------------------------------------------------------------- 3) goc-istasyon.sql: satırlar korunur, tekrar güvenli
const kuyrukOnce = await kuyrukDokumu();
db.exec(readFileSync(join(dir, "goc-istasyon.sql"), "utf8"));
esit(await kuyrukDokumu(), kuyrukOnce, "göç sms_kuyruk satırlarını ve kimliklerini korur");
{
  let hata = "";
  try {
    db.exec(readFileSync(join(dir, "goc-istasyon.sql"), "utf8"));
  } catch (e) {
    hata = String(e.message);
  }
  check(/duplicate column/i.test(hata), "göç ikinci kez çalışınca ilk ALTER'da durur: " + hata);
  esit(await kuyrukDokumu(), kuyrukOnce, "ikinci çalıştırma sms_kuyruk'a dokunmaz");
  const tablo = (await db.prepare("SELECT sql FROM sqlite_master WHERE name = 'sms_kuyruk'").first()).sql;
  check(tablo.includes("'KAYIT_ALINDI'") && tablo.includes("'ISLEME_BASLADI'"), "sms_kuyruk CHECK yeni türleri içerir");
  const ind = (await db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'sms_kuyruk' ORDER BY name").all()).results.map((r) => r.name);
  check(ind.includes("sms_kuyruk_sira") && ind.includes("sms_kuyruk_yaghane"), "sms_kuyruk indeksleri yeniden kuruldu");
  const ys = await db.prepare("SELECT istasyon_acik, havuz_sayisi, goz_sayisi, fis_turu, sms_kayit_acik, sms_isleme_acik FROM yaghane WHERE id = ?").bind(Y1).first();
  esit({ ...ys }, { istasyon_acik: 0, havuz_sayisi: 1, goz_sayisi: 0, fis_turu: "fis", sms_kayit_acik: 0, sms_isleme_acik: 0 }, "göç varsayılanları kapalı");
}

// ---------------------------------------------------------------- 4) Ayarlar
{
  const g = await istek("GET", "/api/yaghane/gun", undefined, O1);
  esit(g.body.ayar.istasyon, { goc: true, acik: false, havuz_sayisi: 1, goz_sayisi: 0, fis_turu: "fis" }, "göçten sonra varsayılan istasyon kapalı");
  for (const [govde, ad] of [
    [{ istasyon_acik: 2 }, "istasyon_acik 2"],
    [{ havuz_sayisi: 0 }, "havuz 0"],
    [{ havuz_sayisi: 6 }, "havuz 6"],
    [{ goz_sayisi: 10 }, "göz 10"],
    [{ goz_sayisi: 1.5 }, "göz 1.5"],
    [{ fis_turu: "80mm" }, "fiş türü 80mm"],
    [{ havuz_sayisi: 2, goz_sayisi: 99 }, "biri hatalı iki alan"],
  ]) {
    esit((await istek("PUT", "/api/yaghane/ayar", govde, O1)).status, 400, ad + " 400");
  }
  const g2 = await istek("GET", "/api/yaghane/gun", undefined, O1);
  esit(g2.body.ayar.istasyon.havuz_sayisi, 1, "hatalı istekte hiçbir alan yazılmaz");
  esit((await istek("PUT", "/api/yaghane/ayar", { istasyon_acik: 1 }, H1)).status, 403, "havuzcu ayar yazamaz");
  const a = await istek("PUT", "/api/yaghane/ayar", { istasyon_acik: 1, havuz_sayisi: 3, goz_sayisi: 4, fis_turu: "etiket58" }, O1);
  esit([a.status, a.body.istasyon_acik, a.body.havuz_sayisi, a.body.goz_sayisi, a.body.fis_turu], [200, true, 3, 4, "etiket58"], "istasyon ayarları yazılır");
  const g3 = await istek("GET", "/api/yaghane/gun", undefined, H1);
  esit(g3.body.ayar.istasyon, { goc: true, acik: true, havuz_sayisi: 3, goz_sayisi: 4, fis_turu: "etiket58" }, "havuzcu /gun'da istasyon ayarını görür");
  const alanlar = KISITLI_AYAR_ALANLARI.map((x) => x[0]);
  check(["istasyon_acik", "havuz_sayisi", "goz_sayisi", "fis_turu"].every((x) => alanlar.includes(x)), "istasyon ayarları YD1 kısıtlı alanlarında");
}

// ---------------------------------------------------------------- 5) Havuz okutması: havuz/göz, çift okutma, sıra dışı, geri al
{
  // Önceki testlerden kalan aktif satırlar karışmasın: bu bölüm kendi satırlarıyla çalışır.
  const m1 = await yeni();
  const m2 = await yeni();
  const b = await sira(m2.id, "baslat", { havuz_no: 2, goz_no: 3 });
  esit([b.status, b.body.durum, b.body.havuz_no, b.body.goz_no], [200, "isleniyor", 2, 3], "sıra dışı başlatma (önünde bekleyen varken) engellenmez, havuz/göz yazılır");
  const s2 = await satir(m2.id);
  esit([s2.havuz_no, s2.goz_no], [2, 3], "D1'de havuz_no ve goz_no");
  const g = await istek("GET", "/api/yaghane/gun", undefined, O1);
  const gs = g.body.sira.find((x) => x.id === m2.id);
  esit([gs.havuz_no, gs.goz_no], [2, 3], "/gun satırında havuz/göz");
  esit((await satir(m1.id)).durum, "sirada", "öndeki satır sırada kalır");

  // Çift okutma: ikinci başlatma 409, hiçbir şey değişmez
  const once = JSON.stringify(await satir(m2.id));
  const kOnce = await kuyrukDokumu();
  const iki = await sira(m2.id, "baslat", { havuz_no: 1 });
  esit([iki.status, iki.body.hata, iki.body.simdiki.durum], [409, "CAKISMA", "isleniyor"], "ikinci okutma 409 CAKISMA");
  esit(JSON.stringify(await satir(m2.id)), once, "ikinci okutma satırı değiştirmez (havuz dahil)");
  esit(await kuyrukDokumu(), kOnce, "ikinci okutma SMS kuyruğunu değiştirmez");
  // Aynı op_id tekrarı (çevrimdışı kuyruk yeniden gönderdi)
  const ayniOp = op();
  const m3 = await yeni();
  const t1 = await istek("POST", "/api/yaghane/sira/" + m3.id + "/baslat", { op_id: ayniOp, havuz_no: 1 }, H1);
  const t2 = await istek("POST", "/api/yaghane/sira/" + m3.id + "/baslat", { op_id: ayniOp, havuz_no: 1 }, H1);
  esit([t1.status, t2.status, t2.body.tekrar], [200, 200, true], "aynı op_id tekrarında tek uygulama");

  // Aralık dışı: hiçbir şey yazılmaz
  const m4 = await yeni();
  esit((await sira(m4.id, "baslat", { havuz_no: 4 })).status, 400, "havuz_no > havuz_sayisi 400");
  esit((await sira(m4.id, "baslat", { goz_no: 5 })).status, 400, "goz_no > goz_sayisi 400");
  esit((await sira(m4.id, "baslat", { havuz_no: "2" })).status, 400, "havuz_no metin 400");
  esit([(await satir(m4.id)).durum, (await satir(m4.id)).havuz_no], ["sirada", null], "hatalı başlatmada satır sırada kalır");
  esit((await sira(m4.id, "baslat")).status, 200, "havuz/göz'süz başlatma bugünkü gibi");
  esit([(await satir(m4.id)).havuz_no, (await satir(m4.id)).goz_no], [null, null], "havuz/göz'süz başlatmada alanlar boş");

  // Geri al (5 sn düğmesi, mevcut "geri" + beklenen işleniyor): sırada, havuz/göz silinir
  const geri = await sira(m2.id, "geri", { beklenen: "isleniyor" });
  esit([geri.status, geri.body.durum], [200, "sirada"], "başlatmayı geri al");
  const sg = await satir(m2.id);
  esit([sg.durum, sg.baslama, sg.havuz_no, sg.goz_no], ["sirada", null, null, null], "geri alınca baslama/havuz/göz silinir");

  // Göz kapalıyken göz kabul edilmez
  await istek("PUT", "/api/yaghane/ayar", { goz_sayisi: 0 }, O1);
  esit((await sira(m2.id, "baslat", { havuz_no: 1, goz_no: 1 })).status, 400, "göz kapalıyken goz_no 400");
  await istek("PUT", "/api/yaghane/ayar", { goz_sayisi: 4 }, O1);
  for (const x of [m1, m2, m3, m4]) {
    await istek("POST", "/api/yaghane/sira/" + x.id + "/iptal", { op_id: op() }, O1);
  }
}

// ---------------------------------------------------------------- 6) Dolum: bitti + yağ tek işlem, düzeltme
{
  const m = await yeni(500);
  await sira(m.id, "baslat", { havuz_no: 1 });
  const d = await sira(m.id, "bitti", { yag_kg: 90 });
  esit([d.status, d.body.durum, d.body.yag_kg], [200, "bitti", 90], "dolum onayı: işleniyor → bitti + yağ");
  const d2 = await sira(m.id, "bitti", { yag_kg: 95 });
  esit(d2.status, 409, "ikinci dolum okutması bitti'yi tekrar uygulamaz");
  const dz = await sira(m.id, "yag", { yag_kg: 92 });
  esit([dz.status, (await satir(m.id)).yag_kg], [200, 92], "yağ düzeltme");
  esit((await satir(m.id)).havuz_no, 1, "bitince havuz no kalır");
}

// ---------------------------------------------------------------- 7) İstasyon SMS'leri
{
  const ac = await istek("PUT", "/api/yaghane/sms/ayar", { sms_kayit_acik: 1, sms_isleme_acik: 1 }, O1);
  esit([ac.status, ac.body.kayit_acik, ac.body.isleme_acik], [200, true, true], "istasyon SMS anahtarları açılır");
  esit((await istek("PUT", "/api/yaghane/sms/ayar", { sms_kayit_acik: 2 }, O1)).status, 400, "sms_kayit_acik 2 400");
  const durum = await istek("GET", "/api/yaghane/sms", undefined, O1);
  esit([durum.body.istasyon_goc, durum.body.kayit_acik, durum.body.isleme_acik], [true, true, true], "GET /sms istasyon ayarları");
  check(/Sıranız alındı\. Sıra no 23, kod 4821\. Takip: /.test(durum.body.sablonlar.KAYIT_ALINDI), "KAYIT_ALINDI önizlemesi");
  check(/Malınız işlenmeye başladı\. Kod 4821\.$/.test(durum.body.sablonlar.ISLEME_BASLADI), "ISLEME_BASLADI önizlemesi");
  esit(durum.body.sablonlar.SIKIM_BITTI, "Örnek Yağhane: Yağınız hazır, ofise geçebilirsiniz. Kod 4821.", "istasyon açıkken SIKIM_BITTI önizlemesi");
  const gun = await istek("GET", "/api/yaghane/gun", undefined, O1);
  esit([gun.body.sms.kayit_acik, gun.body.sms.isleme_acik], [true, true], "/gun sms alanında istasyon türleri");

  const m = await yeni();
  const paketler = [await paket(m.id, "KAYIT_ALINDI"), await paket(m.id, "ISLEME_BASLADI"), await paket(m.id, "SIKIM_BITTI"), await paket(m.id, "SIRA_YAKLASTI")];
  const k = await istek("POST", "/api/yaghane/sms/kayit", { sira_id: m.id, paketler }, O1);
  esit([k.status, k.body.eklenen], [201, 4], "dört tür tek kayıtta");
  esit((await istek("POST", "/api/yaghane/sms/kayit", { sira_id: m.id, paketler: [...paketler, paketler[0]] }, O1)).status, 400, "beş paket / yinelenen tür 400");
  esit((await istek("POST", "/api/yaghane/sms/kayit", { sira_id: m.id, paketler }, O1)).body.eklenen, 0, "aynı kayıt tekrarında yeni satır yok");

  // KAYIT_ALINDI kayıt anında tetiklenir
  let bek = (await istek("GET", "/api/yaghane/sms/bekleyen", undefined, O1)).body.bekleyen.filter((x) => x.sira_id === m.id);
  esit(bek.map((x) => x.tur), ["KAYIT_ALINDI"], "kayıtta yalnız KAYIT_ALINDI tetiklenir");
  const gonder = async (id) => istek("POST", "/api/yaghane/sms/gonder", { id, tel: TEL }, O1);
  esit((await gonder(bek[0].id)).body.durum, "GONDERILDI", "KAYIT_ALINDI gönderilir");
  const kayitMesaji = webhookCagrilar[webhookCagrilar.length - 1].body.mesaj;
  esit(kayitMesaji, "Örnek Yağhane: Sıranız alındı. Sıra no " + m.sira_no + ", kod " + m.kod + ". Takip: " + SITE + "/" + m.token, "KAYIT_ALINDI metni");
  check(!kayitMesaji.includes("#"), "SMS linkinde # parçası yok");
  check(kayitMesaji.length <= 155, "KAYIT_ALINDI ≤ 155 karakter");
  esit((await gonder(bek[0].id)).body.tekrar, true, "aynı SMS ikinci kez gönderilmez");

  // ISLEME_BASLADI: başlatmada tetiklenir; geri alınınca gönderilmemişse düşer
  await sira(m.id, "baslat", { havuz_no: 1 });
  bek = (await istek("GET", "/api/yaghane/sms/bekleyen", undefined, O1)).body.bekleyen.filter((x) => x.sira_id === m.id);
  esit(bek.map((x) => x.tur), ["ISLEME_BASLADI"], "havuz okutması ISLEME_BASLADI'yi tetikler");
  await sira(m.id, "geri", { beklenen: "isleniyor" });
  const isl = await db.prepare("SELECT durum, tel_sifreli FROM sms_kuyruk WHERE sira_id = ? AND olay_tur = 'ISLEME_BASLADI'").bind(m.id).first();
  esit([isl.durum, isl.tel_sifreli], ["IPTAL", null], "geri al: gönderilmemiş ISLEME_BASLADI düşer, numara silinir");
  const siraYak = await db.prepare("SELECT durum FROM sms_kuyruk WHERE sira_id = ? AND olay_tur = 'SIKIM_BITTI'").bind(m.id).first();
  esit(siraYak.durum, "BEKLIYOR", "geri al SIKIM_BITTI kaydına dokunmaz");
  const cagriOnce = webhookCagrilar.length;
  await sira(m.id, "baslat", { havuz_no: 1 });
  bek = (await istek("GET", "/api/yaghane/sms/bekleyen", undefined, O1)).body.bekleyen.filter((x) => x.sira_id === m.id);
  esit(bek.length, 0, "yeniden başlatmada düşen ISLEME_BASLADI geri gelmez (tür başına en çok bir)");

  // İkinci sıra: ISLEME_BASLADI gönderilir; geri al + yeniden başlat ikinci kez göndermez
  const m2 = await yeni();
  await istek("POST", "/api/yaghane/sms/kayit", { sira_id: m2.id, paketler: [await paket(m2.id, "ISLEME_BASLADI"), await paket(m2.id, "SIKIM_BITTI")] }, O1);
  await sira(m2.id, "baslat", { havuz_no: 2, goz_no: 1 });
  bek = (await istek("GET", "/api/yaghane/sms/bekleyen", undefined, O1)).body.bekleyen.filter((x) => x.sira_id === m2.id);
  esit((await gonder(bek[0].id)).body.durum, "GONDERILDI", "ISLEME_BASLADI gönderilir");
  esit(webhookCagrilar[webhookCagrilar.length - 1].body.mesaj, "Örnek Yağhane: Malınız işlenmeye başladı. Kod " + m2.kod + ".", "ISLEME_BASLADI metni");
  await sira(m2.id, "geri", { beklenen: "isleniyor" });
  await sira(m2.id, "baslat", { havuz_no: 2 });
  bek = (await istek("GET", "/api/yaghane/sms/bekleyen", undefined, O1)).body.bekleyen.filter((x) => x.sira_id === m2.id);
  esit(bek.length, 0, "gönderilmiş ISLEME_BASLADI ikinci kez tetiklenmez");

  // Dolum onayı → SIKIM_BITTI rakamsız; yağ düzeltme ve ikinci okutma tekrar göndermez
  await sira(m2.id, "bitti", { yag_kg: 63.5 });
  bek = (await istek("GET", "/api/yaghane/sms/bekleyen", undefined, O1)).body.bekleyen.filter((x) => x.sira_id === m2.id);
  esit(bek.map((x) => x.tur), ["SIKIM_BITTI"], "dolum onayı SIKIM_BITTI'yi tetikler");
  esit((await gonder(bek[0].id)).body.durum, "GONDERILDI", "SIKIM_BITTI gönderilir");
  const bitMesaj = webhookCagrilar[webhookCagrilar.length - 1].body.mesaj;
  esit(bitMesaj, "Örnek Yağhane: Yağınız hazır, ofise geçebilirsiniz. Kod " + m2.kod + ".", "SIKIM_BITTI metni (istasyon açık)");
  check(!/\d/.test(bitMesaj.replace(m2.kod, "")), "SIKIM_BITTI metninde koddan başka rakam (yağ miktarı) yok");
  // Rastgele sıra kodu "63", "kg" ya da "lt" içerebilir; birim denetimi koddan arındırılmış metinde yapılır.
  check(!/63|lt|litre|kg/i.test(bitMesaj.replace(m2.kod, "")), "SIKIM_BITTI metninde yağ miktarı ve birim yok");
  await sira(m2.id, "yag", { yag_kg: 64 });
  await sira(m2.id, "bitti", { yag_kg: 64 });
  bek = (await istek("GET", "/api/yaghane/sms/bekleyen", undefined, O1)).body.bekleyen.filter((x) => x.sira_id === m2.id);
  esit(bek.length, 0, "yağ düzeltme ve ikinci dolum okutması SMS'i tekrar tetiklemez");
  const turSayilari = (await db.prepare("SELECT olay_tur, COUNT(*) AS n FROM sms_kuyruk GROUP BY sira_id, olay_tur HAVING n > 1").all()).results;
  esit(turSayilari.length, 0, "her sıra için her türden en çok bir kuyruk satırı");
  const gonderimler = webhookCagrilar.slice(cagriOnce).map((c) => c.body.mesaj);
  esit(new Set(gonderimler).size, gonderimler.length, "aynı mesaj iki kez gönderilmedi");

  // İstasyon kapalıyken SIKIM_BITTI bugünkü metin; yeni türlerin metni rakamsız/isimsiz
  const kapali = sablonMetni({ SITE_ORIGIN: SITE }, { ad: "Örnek Yağhane", istasyon_acik: 0 }, { kod: "1234" }, "SIKIM_BITTI", 0);
  esit(kapali, "Örnek Yağhane: Zeytininiz sıkıldı, teslime hazır. Sıra kodunuz 1234.", "istasyon kapalıyken SIKIM_BITTI bugünkü metin");
  const eski = sablonMetni({ SITE_ORIGIN: SITE }, { ad: "Örnek Yağhane" }, { kod: "1234" }, "SIKIM_BITTI", 0);
  esit(eski, kapali, "göç yokken SIKIM_BITTI bugünkü metin");

  // Tür ayarı kapalıyken kuyruğa girmez; ayar sonradan kapanırsa tetiklenmiş olan gönderilmez
  await istek("PUT", "/api/yaghane/sms/ayar", { sms_kayit_acik: 0 }, O1);
  const m3 = await yeni();
  const k3 = await istek("POST", "/api/yaghane/sms/kayit", { sira_id: m3.id, paketler: [await paket(m3.id, "KAYIT_ALINDI"), await paket(m3.id, "ISLEME_BASLADI")] }, O1);
  esit([k3.body.eklenen, k3.body.atlanan], [1, 1], "KAYIT_ALINDI kapalıyken atlanır");
  esit((await db.prepare("SELECT COUNT(*) AS n FROM sms_kuyruk WHERE sira_id = ? AND olay_tur = 'KAYIT_ALINDI'").bind(m3.id).first()).n, 0, "kapalı türün şifreli numarası yazılmaz");
  await sira(m3.id, "baslat");
  await istek("PUT", "/api/yaghane/sms/ayar", { sms_isleme_acik: 0 }, O1);
  bek = (await istek("GET", "/api/yaghane/sms/bekleyen", undefined, O1)).body.bekleyen.filter((x) => x.sira_id === m3.id);
  const r3 = await gonder(bek[0].id);
  esit([r3.body.durum, r3.body.iptal], ["IPTAL", true], "ayarı kapatılan türün bekleyeni gönderilmez");
  await istek("PUT", "/api/yaghane/sms/ayar", { sms_kayit_acik: 1, sms_isleme_acik: 1 }, O1);

  // Genel SMS kapalıyken hiçbiri: kayıt 409 ve bekleyenler iptal
  await istek("PUT", "/api/yaghane/sms/ayar", { sms_acik: 0 }, O1);
  const m4 = await yeni();
  const k4 = await istek("POST", "/api/yaghane/sms/kayit", { sira_id: m4.id, paketler: [await paket(m4.id, "KAYIT_ALINDI")] }, O1);
  esit([k4.status, k4.body.hata], [409, "SMS_KAPALI"], "genel SMS kapalıyken istasyon SMS'i alınmaz");
  esit((await db.prepare("SELECT COUNT(*) AS n FROM sms_kuyruk WHERE durum = 'BEKLIYOR'").first()).n, 0, "genel SMS kapanınca bekleyen kalmaz");
  await istek("PUT", "/api/yaghane/sms/ayar", { sms_acik: 1 }, O1);

  // Günlük limit ve SMS_DURDU yeni türleri de kapsar
  const bugun = (await db.prepare("SELECT COUNT(*) AS n FROM sms_kuyruk WHERE durum = 'GONDERILDI'").first()).n;
  await istek("PUT", "/api/yaghane/sms/ayar", { sms_gunluk_limit: bugun }, O1);
  const m5 = await yeni();
  await istek("POST", "/api/yaghane/sms/kayit", { sira_id: m5.id, paketler: [await paket(m5.id, "KAYIT_ALINDI")] }, O1);
  bek = (await istek("GET", "/api/yaghane/sms/bekleyen", undefined, O1)).body.bekleyen.filter((x) => x.sira_id === m5.id);
  const lim = await gonder(bek[0].id);
  esit([lim.status, lim.body.hata], [429, "SMS_LIMIT"], "günlük limit KAYIT_ALINDI'yi de durdurur");
  const durdu = await db.prepare("SELECT COUNT(*) AS n FROM olay WHERE kod = 'SMS_DURDU'").first();
  esit(durdu.n, 1, "limitte SMS_DURDU olayı");
  await istek("PUT", "/api/yaghane/sms/ayar", { sms_gunluk_limit: 200, devam: true }, O1);

  // Köprü modu: KAYIT_ALINDI kayıttan hemen sonra Worker tarafından gönderilir (Worker düz numara görmez)
  const kEnv = { ...baseEnv, SMS_KOPRU_URL: "https://kopru.example.test/gonder", SMS_KOPRU_ANAHTAR: "k-sir" };
  const m6 = await yeni();
  const k6 = await istek("POST", "/api/yaghane/sms/kayit", { sira_id: m6.id, paketler: [await paket(m6.id, "KAYIT_ALINDI")] }, O1, kEnv);
  esit(k6.status, 201, "köprü modunda kayıt");
  const son = kopruCagrilar[kopruCagrilar.length - 1];
  check(son && son.body.tur === "KAYIT_ALINDI" && !JSON.stringify(son.body).includes(TEL), "köprü KAYIT_ALINDI'yi şifreli numarayla hemen gönderir");
}

// ---------------------------------------------------------------- 8) D1 dökümü: düz numara, # parçası ve liste anahtarı yok
{
  const tablolar = (await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()).results.map((r) => r.name);
  let dokum = "";
  for (const t of tablolar) {
    dokum += JSON.stringify((await db.prepare("SELECT * FROM " + t).all()).results);
  }
  check(!dokum.includes(TEL) && !dokum.includes("5321112233"), "D1'de düz telefon yok");
  check(!dokum.includes("#l="), "D1'de QR # parçası (liste anahtarı) yok");
}

console.log((bad === 0 ? "PASS " : "FAIL ") + (n - bad) + "/" + n + " YD3 üç istasyon (sunucu)");
if (bad > 0) {
  process.exit(1);
}
