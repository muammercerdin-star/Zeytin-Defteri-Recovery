// YD39 — uyanan sunucuda aynı anda iki istek tank toplamını bozmaz; "Kim ne yaptı" goc-iz-2.sql olayları; silinen kullanıcı.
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

// 1) göçten önce: işler sürer, yeni olay yazılmaz
esit((await istek("PUT", "/api/yaghane/ayar", { ucret_kg: 4 }, P)).status, 200, "göçsüz ayar");
esit(await say("SELECT COUNT(*) AS n FROM olay WHERE kod = 'AYAR_DEGISTI'"), 0, "göçsüz: AYAR_DEGISTI yazılmaz");
const onceSayi = await say("SELECT COUNT(*) AS n FROM olay");
const GOC = readFileSync(join(dir, "goc-iz-2.sql"), "utf8");
db.exec(GOC);
esit(await say("SELECT COUNT(*) AS n FROM olay"), onceSayi, "göç hiçbir olayı düşürmez");
let ikinci = "";
try {
  db.exec(GOC);
} catch (e) {
  ikinci = String(e && e.message);
}
check(/CHECK constraint/i.test(ikinci), "ikinci çalıştırma bekçide durur: " + ikinci);
db.exec("DROP TABLE IF EXISTS goc_iz_iki_tekrar");
esit(await say("SELECT COUNT(*) AS n FROM olay"), onceSayi, "ikinci çalıştırma veriye dokunmaz");
sutunOnbellegiSifirla();

// 2) ayar olayları: yalnız değişen alan, eski → yeni
esit((await istek("PUT", "/api/yaghane/ayar", { ucret_kg: 4.5, kasa_acik: 1, stok_acik: 1 }, P)).status, 200, "ayar");
let k = (await izAl()).kayitlar.filter((x) => x.kod === "AYAR_DEGISTI");
esit(k.filter((x) => x.islem === "ucret").map((x) => [x.eski, x.yeni, x.kullanici_adi]), [[4, 4.5, "patron1"]], "ücret değişikliği kim, eski, yeni");
esit(k.filter((x) => x.islem === "kasa_acik").map((x) => x.yeni), [1], "kasa açıldı");
const ayarSayisi = k.length;
await istek("PUT", "/api/yaghane/ayar", { ucret_kg: 4.5 }, P);
esit((await izAl()).kayitlar.filter((x) => x.kod === "AYAR_DEGISTI").length, ayarSayisi, "aynı değer yeniden yazılınca olay yok");

// 3) soğuk sunucuda eşzamanlı istekler: hareket yazıldıysa tank toplamı da artar
const opT = op();
const tank = await istek("POST", "/api/yaghane/depo", { islem: "tank_ekle", op_id: opT, ad: "Hak Bir", tur: "HAK", kapasite_lt: 5000 }, P, BASLIK);
esit(tank.status < 300, true, "tank eklendi " + JSON.stringify(tank.body).slice(0, 200));
const TANK = (await db.prepare("SELECT id FROM tank ORDER BY id DESC LIMIT 1").first()).id;
let toplam = 0;
// Gerçek D1 gibi: şema taraması ağdan döner, o sırada öteki istek ilerler.
const asilPrepare = db.prepare.bind(db);
db.prepare = (sql) => {
  const st = asilPrepare(sql);
  if (sql.includes("sqlite_master")) {
    const all = st.all.bind(st);
    st.all = async () => {
      await new Promise((r) => setTimeout(r, 40));
      return all();
    };
  }
  return st;
};
for (let i = 1; i <= 8; i++) {
  sutunOnbellegiSifirla();
  const oh = op();
  const govde = { islem: "duzeltme", op_id: oh, tank_id: TANK, yon: "GIRIS", lt: 10 + i, aciklama_sifreli: await zarf("stok_hareket", oh, { aciklama: "deneme" }) };
  const sonuc = await Promise.all([
    istek("GET", "/api/yaghane/gun", undefined, O),
    istek("GET", "/api/yaghane/depo", undefined, O),
    istek("POST", "/api/yaghane/depo", govde, P, BASLIK),
    istek("GET", "/api/yaghane/iz", undefined, P),
  ]);
  esit(sonuc.map((r) => r.status), [200, 200, 201, 200], "eşzamanlı istekler " + i + " " + JSON.stringify(sonuc[2].body).slice(0, 120));
  toplam += 10 + i;
  const b = await db.prepare("SELECT net_lt FROM tank_bakiye WHERE tank_id = ?").bind(TANK).first();
  esit(b && Number(b.net_lt), toplam, "tank_bakiye hareketlerle aynı (" + i + ")");
}
db.prepare = asilPrepare;
k = (await izAl()).kayitlar;
esit(k.filter((x) => x.kod === "DEPO_HAREKETI").map((x) => x.yeni).sort((a, b) => a - b), [11, 12, 13, 14, 15, 16, 17, 18], "her depo düzeltmesi izde");

// 4) kullanıcı ekle / sil: ad kalır, numara yeniden verilmez
const yeniK = await istek("POST", "/api/yaghane/kullanicilar", { kullanici_adi: "gecici1", sifre: "gecici-sifre-1", rol: "ofis" }, P);
const G = await giris("gecici1", "gecici-sifre-1");
await istek("PUT", "/api/yaghane/ayar", { ucret_kg: 5 }, G);
esit((await istek("DELETE", "/api/yaghane/kullanicilar/" + yeniK.body.id, undefined, P)).status, 200, "kullanıcı silindi");
const sonraki = await istek("POST", "/api/yaghane/kullanicilar", { kullanici_adi: "baska1", sifre: "baska-sifresi-1", rol: "havuzcu" }, P);
check(sonraki.body.id > yeniK.body.id, "silinenin numarası yeni kişiye verilmez: " + yeniK.body.id + " / " + sonraki.body.id);
const l = await izAl();
esit(l.kayitlar.filter((x) => x.kod === "AYAR_DEGISTI" && x.yeni === 5).map((x) => x.kullanici_adi), ["gecici1 (silindi)"], "silinen kişinin işi adıyla durur");
esit(l.kayitlar.filter((x) => x.kod === "KULLANICI_SILINDI").map((x) => [x.hedef_adi, x.kullanici_adi]), [["gecici1", "patron1"]], "kimi kim sildi");
esit(l.kayitlar.filter((x) => x.kod === "KULLANICI_EKLENDI").map((x) => x.hedef_adi).sort(), ["baska1", "gecici1"], "eklenenler");
check(l.suzgecler.kullanicilar.some((x) => x.id === yeniK.body.id), "silinen kişi süzgeçte seçilebilir");
esit((await izAl("?kullanici_id=" + yeniK.body.id)).kayitlar.length, 1, "silinen kişiye göre süzme");

// 5) sırasız tahsilat: müşteri kartı ŞİFRELİ gelir, düz ad yok
const ou = op();
const u = await istek("POST", "/api/yaghane/uretici", { op_id: ou, veri_sifreli: await zarf("uretici", ou, { ad: "Deneme Borçlu", koy: "" }) }, P, BASLIK);
esit(u.status, 201, "üretici");
const UID = (await db.prepare("SELECT id FROM uretici ORDER BY id DESC LIMIT 1").first()).id;
simdi += DK;
const oc = op();
const ok = op();
const t = await istek("POST", "/api/yaghane/cari", { op_id: oc, uretici_id: UID, veri_sifreli: await zarf("cari_hareket", oc, { yon: "A", tur: "TAHSILAT", tutar_kurus: 100, sekil: "nakit" }), tahsilat: true, kasa: { op_id: ok, veri_sifreli: await zarf("kasa_hareket", ok, { yon: "G", sekil: "nakit", tutar_kurus: 100 }) } }, P, BASLIK);
const ti = (await izAl()).kayitlar.find((x) => x.kod === "TAHSILAT_ALINDI");
if (t.status < 300 && ti) {
  const acik = await anahtar.kayitCoz(veriKey, KISA, "uretici", ti.uretici_op_id, ti.uretici_veri_sifreli);
  esit(acik && acik.ad, "Deneme Borçlu", "tahsilat satırında kimden alındığı");
} else {
  check(false, "tahsilat yazıldı: " + t.status + " " + JSON.stringify(t.body));
}
check(!JSON.stringify((await izAl()).kayitlar).includes("Borçlu"), "sunucu yanıtında düz ad yok");

// 6) çevrimdışı teslim (kayıt anı ≠ sunucu saati): hak yağı depoya da yazılır, teslim izde görünür
simdi += 60 * DK;
const s1 = await istek("POST", "/api/yaghane/sira", { op_id: op(), ad_sifreli: await anahtar.adSifrele(AD_KEY, KISA, "Deneme Teslim"), kasa: 5, kg: 200 }, O, BASLIK);
const SID = s1.body.id;
const kayitAni = simdi - 10 * DK;
await db.prepare("UPDATE sira SET durum = 'bitti', baslama = ?, bitis = ?, yag_kg = 40 WHERE id = ?").bind(simdi - 40 * DK, simdi - 20 * DK, SID).run();
const oh1 = op();
const oh2 = op();
const td = await istek("POST", "/api/yaghane/sira/" + SID + "/teslim", {
  op_id: op(), uretici_id: UID, uygulanan_kg_ucret: 5, stok: { hak_lt: 4 }, cevrimdisi: { gecen_ms: 10 * DK }, kasa: [],
  hareketler: [{ op_id: oh1, veri_sifreli: await zarf("cari_hareket", oh1, { yon: "B", tur: "SIKIM", tutar_kurus: 100000 }), tahsilat: false }],
}, O, BASLIK);
esit([td.status, td.body.teslim], [200, kayitAni], "çevrimdışı teslim " + JSON.stringify(td.body).slice(0, 150));
const sh = await db.prepare("SELECT lt, zaman FROM stok_hareket WHERE sira_id = ?").bind(SID).first();
esit(sh && [Number(sh.lt), Number(sh.zaman)], [4, kayitAni], "çevrimdışı teslimde hak yağı hareketi yazılır");
esit(await say("SELECT net_lt AS n FROM tank_bakiye WHERE tank_id = ?", TANK), toplam + 4, "tank toplamı da artar");
esit((await izAl()).kayitlar.filter((x) => x.kod === "TESLIM_EDILDI").map((x) => [x.sira_id, x.kullanici_adi]), [[SID, "ofis1"]], "teslim izde");
console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD39 iz ve depo toplamı (sunucu)");
process.exit(bad ? 1 : 0);
