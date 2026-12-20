// YD1 sunucu testleri: yönetim yetkisi (yaghane.yonetim_patron, goc-yetki.sql).
// Göçsüz veritabanı schema.sql'den kurulur (goc-yetki schema.sql'de yok); gocsuz.mjs (DROP COLUMN) kullanılmaz.
// Sabit örnekler; rastgele veri yok.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const { handle } = await import(join(dir, "worker.js"));
const Y = await import(join(dir, "src/yetki.mjs"));
const A = await import(join(root, "web/sira/yaghane/js/anahtar.js"));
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

const T = Date.parse("2026-12-05T09:00:00Z"); // 12:00 Türkiye, yağhane günü 2026-12-05
const GUN = "2026-12-05";
const SITE = "https://sira.zeytindefteri.tr";
let simdi = T;
let env = null;

async function istek(yontem, yol, govde, B) {
  const headers = { "CF-Connecting-IP": "203.0.113.7", ...(B || {}) };
  const init = { method: yontem, headers };
  if (govde !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(govde);
  }
  const res = await handle(new Request(SITE + yol, init), env, { waitUntil() {} }, simdi);
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}
async function giris(ad, sifre) {
  const r = await handle(new Request(SITE + "/api/yaghane/giris", {
    method: "POST",
    headers: { "CF-Connecting-IP": "192.0.2.9", Origin: SITE, "Content-Type": "application/json" },
    body: JSON.stringify({ kullanici_adi: ad, sifre }),
  }), env, null, simdi);
  return { Cookie: (r.headers.get("set-cookie") || "").split(";")[0], Origin: SITE };
}
async function yeniVeritabani(gocler) {
  const db = new D1();
  db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
  for (const dosya of gocler) {
    db.exec(readFileSync(join(dir, dosya), "utf8"));
  }
  const a1 = tohum.argumanlar(["--fabrika", "[FABRİKA]", "--kisa", "ortahan", "--ofis", "ofis1", "--havuzcu", "havuz1", "--tekrar", "2000"]);
  db.exec(await tohum.tohumSql(a1, { ofis: "ofis-sifresi-1", havuzcu: "havuz-sifresi-1" }, T));
  return db;
}
async function yaghaneSatiri() {
  return env.DB.prepare("SELECT * FROM yaghane WHERE kisa_ad = 'ortahan'").first();
}
async function kullaniciId(ad) {
  const r = await env.DB.prepare("SELECT id FROM kullanici WHERE kullanici_adi = ?").bind(ad).first();
  return r ? r.id : null;
}

// Fabrika anahtarı (sabit sır) ve sabit IV: günlük iş uçlarına gerçek şifreli gövde gider.
const sir = Uint8Array.from({ length: 20 }, (_, i) => i + 1);
const KISA = "ortahan";
const veriAnahtari = await A.veriAnahtari(sir, KISA);
let ivSayaci = 0;
function iv() {
  ivSayaci++;
  return Uint8Array.from({ length: 12 }, (_, i) => (ivSayaci * 17 + i) & 255);
}
async function sifrele(tablo, op, nesne) {
  return A.kayitSifrele(veriAnahtari, KISA, tablo, op, nesne, iv());
}
let opSayaci = 0;
function op() {
  opSayaci++;
  return "op-yetki-" + String(opSayaci).padStart(4, "0");
}

// ================================================================ 1) saf karşılaştırma (tür farkı normalleşir)
{
  const kayit = {
    kapasite_kg_saat: 1200, gun_baslangic: "05:00", yag_birimi: null, hak_orani: 10, ucret_kg: null,
    kasa_acik: 1, teneke16_kurus: 10000, bidon5_kurus: null, kantar_acik: 0, bakim_acik: 0,
  };
  esit(Y.degisenKisitliAlanlar({}, kayit), [], "boş gövde: değişen alan yok");
  esit(Y.degisenKisitliAlanlar({ kapasite_kg_saat: 1200, gun_baslangic: "05:00" }, kayit), [], "ayar formu aynı kapasite + gün başlangıcı: değişiklik yok");
  esit(Y.degisenKisitliAlanlar({ kapasite_kg_saat: "1200" }, kayit), [], "sayı/metin farkı normalleşir (\"1200\" = 1200)");
  esit(Y.degisenKisitliAlanlar({ kapasite_kg_saat: 1300 }, kayit), ["kapasite_kg_saat"], "kapasite değişti");
  esit(Y.degisenKisitliAlanlar({ gun_baslangic: " 05:00 " }, kayit), [], "gün başlangıcı boşluk farkı");
  esit(Y.degisenKisitliAlanlar({ gun_baslangic: "06:00" }, kayit), ["gun_baslangic"], "gün başlangıcı değişti");
  esit(Y.degisenKisitliAlanlar({ yag_birimi: "litre" }, kayit), [], "yağ birimi: kayıtta NULL = litre");
  esit(Y.degisenKisitliAlanlar({ yag_birimi: "kg" }, kayit), ["yag_birimi"], "yağ birimi değişti");
  esit(Y.degisenKisitliAlanlar({ hak_orani: "10" }, kayit), [], "hak oranı metin 10 = 10");
  esit(Y.degisenKisitliAlanlar({ hak_orani: "10,0" }, kayit), [], "hak oranı virgüllü 10,0 = 10");
  esit(Y.degisenKisitliAlanlar({ hak_orani: null }, kayit), ["hak_orani"], "hak oranı boşaltıldı");
  esit(Y.degisenKisitliAlanlar({ ucret_kg: "" }, kayit), [], "ücret: boş metin = NULL");
  esit(Y.degisenKisitliAlanlar({ ucret_kg: null }, kayit), [], "ücret: null = NULL");
  esit(Y.degisenKisitliAlanlar({ ucret_kg: 0 }, kayit), ["ucret_kg"], "ücret: 0 boş değildir");
  esit(Y.degisenKisitliAlanlar({ kasa_acik: true }, kayit), [], "kasa_acik true = 1");
  esit(Y.degisenKisitliAlanlar({ kasa_acik: "1" }, kayit), [], "kasa_acik \"1\" = 1");
  esit(Y.degisenKisitliAlanlar({ kasa_acik: 0 }, kayit), ["kasa_acik"], "kasa kapatma değişikliktir");
  esit(Y.degisenKisitliAlanlar({ teneke16_kurus: 10000, bidon5_kurus: null }, kayit), [], "teneke/bidon aynı");
  esit(Y.degisenKisitliAlanlar({ teneke16_kurus: 12000 }, kayit), ["teneke16_kurus"], "teneke fiyatı değişti");
  esit(Y.degisenKisitliAlanlar({ kantar_acik: false, bakim_acik: 0 }, kayit), [], "kantar/bakım kapalı = kapalı");
  esit(Y.degisenKisitliAlanlar({ kantar_acik: 1 }, kayit), ["kantar_acik"], "kantar açma değişikliktir");
  esit(Y.degisenKisitliAlanlar({ bakim_acik: 1 }, kayit), ["bakim_acik"], "bakım açma değişikliktir");
  esit(Y.degisenKisitliAlanlar({ kapasite_kg_saat: "abc", kasa_acik: 2 }, kayit), ["kapasite_kg_saat", "kasa_acik"], "geçersiz değer değişiklik sayılır");
  esit(Y.degisenKisitliAlanlar({ yonetim_patron: 1, durakla: true }, kayit), [], "kısıtlı listede olmayan alan sayılmaz");
  esit(Y.KISITLI_AYAR_ALANLARI.map((x) => x[0]), ["kapasite_kg_saat", "gun_baslangic", "yag_birimi", "hak_orani", "ucret_kg", "kasa_acik", "teneke16_kurus", "bidon5_kurus", "kantar_acik", "bakim_acik", "istasyon_acik", "havuz_sayisi", "goz_sayisi", "fis_turu", "kabul_acik", "box_dara_kg", "yesil_bidon_lt", "skt_ay", "bidon_yesil_kurus", "varsayilan_hak_tank_id"], "kısıtlı alan listesi (YD3 istasyon, YD12 kabul, YD16 dolum, YD16.1 yeşil bidon fiyatı ve YD17.4 varsayılan hak tankı dahil)");
}

// ================================================================ 2) göç yokken: bugünkü davranış, yalnız ayar 503
{
  env = { DB: await yeniVeritabani([]), GIZLI_TUZ: "test-gizli-tuz-0123456789abcdef0123456789", SITE_ORIGIN: SITE };
  const O = await giris("ofis1", "ofis-sifresi-1");
  const yp = await istek("PUT", "/api/yaghane/ayar", { yonetim_patron: 1 }, O);
  esit([yp.status, yp.body.hata], [503, "GOC_GEREKLI"], "göçsüz: yonetim_patron yazılamaz 503 GOC_GEREKLI");
  const yp0 = await istek("PUT", "/api/yaghane/ayar", { yonetim_patron: 0 }, O);
  esit(yp0.status, 503, "göçsüz: yonetim_patron 0 da 503");
  esit((await istek("PUT", "/api/yaghane/ayar", { kapasite_kg_saat: 1500 }, O)).status, 200, "göçsüz: öteki ayarlar bugünkü gibi 200");
  esit((await yaghaneSatiri()).kapasite_kg_saat, 1500, "göçsüz: kapasite yazıldı");
  const gun = await istek("GET", "/api/yaghane/gun", undefined, O);
  esit(gun.body.yetki, { goc: false, yonetim_patron: 0, ben_patron: false }, "göçsüz: /gun yetki alanı 0 (bugünkü)");
  const ek = await istek("POST", "/api/yaghane/kullanicilar", { kullanici_adi: "havuz7", sifre: "havuz-sifresi-7", rol: "havuzcu" }, O);
  esit(ek.status, 201, "göçsüz: ofis kullanıcı ekler");
  esit((await istek("PUT", "/api/yaghane/anahtar", { iz: "abcdefghijk" }, O)).status, 200, "göçsüz: ofis anahtar izini yazar");
}

// ================================================================ 3) göç + satır sayısı
const db = await yeniVeritabani(["goc-sms.sql"]);
const onceYaghane = (await db.prepare("SELECT COUNT(*) AS n FROM yaghane").first()).n;
const onceKullanici = (await db.prepare("SELECT COUNT(*) AS n FROM kullanici").first()).n;
db.exec(readFileSync(join(dir, "goc-yetki.sql"), "utf8"));
esit((await db.prepare("SELECT COUNT(*) AS n FROM yaghane").first()).n, onceYaghane, "goc-yetki yaghane satır sayısını korur");
esit((await db.prepare("SELECT COUNT(*) AS n FROM kullanici").first()).n, onceKullanici, "goc-yetki kullanici satır sayısını korur");
esit((await db.prepare("SELECT yonetim_patron FROM yaghane").first()).yonetim_patron, 0, "goc-yetki varsayılanı 0 (ofis de yönetebilir)");
let ikinci = null;
try {
  db.exec(readFileSync(join(dir, "goc-yetki.sql"), "utf8"));
} catch (e) {
  ikinci = String(e && e.message);
}
check(/duplicate column/i.test(ikinci || ""), "goc-yetki ikinci kez çalışınca duplicate column ile durur: " + ikinci);
let gecersizCheck = null;
try {
  db.exec("UPDATE yaghane SET yonetim_patron = 2");
} catch (e) {
  gecersizCheck = String(e && e.message);
}
check(/CHECK/i.test(gecersizCheck || ""), "yonetim_patron yalnız 0/1 (CHECK)");
env = { DB: db, GIZLI_TUZ: "test-gizli-tuz-0123456789abcdef0123456789", SITE_ORIGIN: SITE };

const O = await giris("ofis1", "ofis-sifresi-1");
const H = await giris("havuz1", "havuz-sifresi-1");
esit((await istek("GET", "/api/yaghane/gun", undefined, O)).body.yetki, { goc: true, yonetim_patron: 0, ben_patron: false }, "/gun yetki: göç var, 0");

// ================================================================ 4) patron yokken 1 yapılamaz; ofis 0'ı da yazamaz
{
  const r = await istek("PUT", "/api/yaghane/ayar", { yonetim_patron: 1 }, O);
  esit([r.status, r.body.hata], [409, "PATRON_YOK"], "patron yokken yonetim_patron=1 → 409 PATRON_YOK");
  const r0 = await istek("PUT", "/api/yaghane/ayar", { yonetim_patron: 0 }, O);
  esit([r0.status, r0.body.hata], [403, "PATRON_GEREKLI"], "ofis yonetim_patron'u (0 da olsa) yazamaz → 403");
  const rh = await istek("PUT", "/api/yaghane/ayar", { yonetim_patron: 1 }, H);
  esit([rh.status, rh.body.hata], [403, "YETKI_YOK"], "havuzcu bugünkü gibi 403 YETKI_YOK");
  esit((await yaghaneSatiri()).yonetim_patron, 0, "reddedilen isteklerden sonra hâlâ 0");
}

// ================================================================ 5) yonetim_patron = 0: ofis bütün yönetim uçlarını kullanır (bugünkü)
const ADIM0 = {};
{
  ADIM0.ayar = await istek("PUT", "/api/yaghane/ayar", { kapasite_kg_saat: 1200, gun_baslangic: "05:00", ucret_kg: 5, kasa_acik: 1, teneke16_kurus: 10000, bidon5_kurus: 4000, bakim_acik: 1 }, O);
  esit(ADIM0.ayar.status, 200, "0: ofis PUT /ayar (kapasite, gün başı, ücret, kasa, teneke, bidon, bakım) 200");
  for (const [alan, deger] of [["yag_birimi", "kg"], ["hak_orani", 8], ["kantar_acik", 1]]) {
    esit((await istek("PUT", "/api/yaghane/ayar", { [alan]: deger }, O)).status, 200, "0: ofis PUT /ayar " + alan + " 200");
  }
  esit((await istek("POST", "/api/yaghane/kullanicilar", { kullanici_adi: "havuz3", sifre: "havuz-sifresi-3", rol: "havuzcu" }, O)).status, 201, "0: ofis POST /kullanicilar 201");
  esit((await istek("PUT", "/api/yaghane/kullanicilar/" + (await kullaniciId("havuz3")) + "/sifre", { sifre: "havuz-sifresi-33" }, O)).status, 200, "0: ofis başkasının şifresi 200");
  await istek("POST", "/api/yaghane/kullanicilar", { kullanici_adi: "gecici1", sifre: "gecici-sifre-1", rol: "havuzcu" }, O);
  esit((await istek("DELETE", "/api/yaghane/kullanicilar/" + (await kullaniciId("gecici1")), undefined, O)).status, 200, "0: ofis DELETE /kullanicilar 200");
  esit((await istek("PUT", "/api/yaghane/anahtar", { iz: "abcdefghijk" }, O)).status, 200, "0: ofis PUT /anahtar (oluştur) 200");
  esit((await istek("PUT", "/api/yaghane/anahtar", { iz: "bbcdefghijk", yenile: true, fabrika_adi: "[FABRİKA]" }, O)).status, 200, "0: ofis PUT /anahtar (yenile) 200");
  esit((await istek("PUT", "/api/yaghane/sms/ayar", { sms_esik_kisi: 3 }, O)).status, 200, "0: ofis PUT /sms/ayar 200");
  esit((await istek("POST", "/api/yaghane/sms/temizle", {}, O)).status, 200, "0: ofis POST /sms/temizle 200");
  const mk = await istek("POST", "/api/yaghane/bakim/makine", { ad: "Dekantör 1", tur: "DEKANTOR", periyot_saat: 500, sayac_baz_saat: 100, son_bakim_saat: 0 }, O);
  esit(mk.status, 201, "0: ofis POST /bakim/makine 201");
  ADIM0.makine = mk.body.makine;
  const md = await istek("PUT", "/api/yaghane/bakim/makine/" + ADIM0.makine.id, { ad: "Dekantör A", surum: ADIM0.makine.surum }, O);
  esit(md.status, 200, "0: ofis PUT /bakim/makine/:id 200");
  ADIM0.makine = md.body.makine || ADIM0.makine;
}

// ================================================================ 6) patron açılır; ofis yetkiyi değiştiremez; patron 1 yapar
const P = {};
{
  esit((await istek("POST", "/api/yaghane/kullanicilar", { kullanici_adi: "patron1", sifre: "patron-sifresi-1", rol: "patron" }, O)).status, 201, "patron yokken ofis ilk patronu açar (bugünkü)");
  Object.assign(P, await giris("patron1", "patron-sifresi-1"));
  const rO = await istek("PUT", "/api/yaghane/ayar", { yonetim_patron: 1 }, O);
  esit([rO.status, rO.body.hata], [403, "PATRON_GEREKLI"], "patron varken ofis yonetim_patron=1 yapamaz → 403");
  esit((await istek("PUT", "/api/yaghane/ayar", { yonetim_patron: 2 }, P)).status, 400, "yonetim_patron=2 → 400");
  const rP = await istek("PUT", "/api/yaghane/ayar", { yonetim_patron: 1 }, P);
  esit([rP.status, rP.body.yonetim_patron], [200, 1], "patron yonetim_patron=1 yapar → 200");
  esit((await istek("GET", "/api/yaghane/gun", undefined, O)).body.yetki, { goc: true, yonetim_patron: 1, ben_patron: false }, "/gun ofiste: 1, patron değil");
  esit((await istek("GET", "/api/yaghane/gun", undefined, P)).body.yetki, { goc: true, yonetim_patron: 1, ben_patron: true }, "/gun patronda: ben_patron true");
}

// ================================================================ 7) yonetim_patron = 1: her kısıtlı ayar alanı
const ALAN_ORNEKLERI = [
  // [alan, değişen değer (ofis 403, patron 200)]
  ["kapasite_kg_saat", 1400],
  ["gun_baslangic", "06:00"],
  ["yag_birimi", "litre"],
  ["hak_orani", 12],
  ["ucret_kg", 6],
  ["kasa_acik", 1],
  ["teneke16_kurus", 11000],
  ["bidon5_kurus", 4500],
  ["kantar_acik", 0],
  ["bakim_acik", 1],
];
for (const [alan, yeni] of ALAN_ORNEKLERI) {
  const kayitli = (await yaghaneSatiri())[alan];
  // Aynı değer: kayıttakiyle aynı (yağ birimi NULL'sa "litre", kayıt 'kg'yse "kg").
  let ayni = kayitli;
  if (alan === "yag_birimi") {
    ayni = kayitli === "kg" ? "kg" : "litre";
  }
  if (alan === "kasa_acik" || alan === "kantar_acik" || alan === "bakim_acik") {
    ayni = Number(kayitli);
  }
  const ayniR = await istek("PUT", "/api/yaghane/ayar", { [alan]: ayni }, O);
  esit(ayniR.status, 200, "1: ofis aynı değerle " + alan + " → 200");
  let degisen = yeni;
  if (JSON.stringify(degisen) === JSON.stringify(ayni)) {
    degisen = alan === "kasa_acik" ? 0 : alan === "bakim_acik" ? 0 : alan === "kantar_acik" ? 1 : yeni;
  }
  const once = (await yaghaneSatiri())[alan];
  const red = await istek("PUT", "/api/yaghane/ayar", { [alan]: degisen }, O);
  esit([red.status, red.body.hata, red.body.mesaj], [403, "PATRON_GEREKLI", "Bu ayarı yalnız patron değiştirebilir."], "1: ofis " + alan + " değiştiremez → 403");
  esit(red.body.alanlar, [alan], "1: 403 cevabı değişen alanı söyler (" + alan + ")");
  esit((await yaghaneSatiri())[alan], once, "1: reddedilen " + alan + " kayda yazılmadı");
  const kabul = await istek("PUT", "/api/yaghane/ayar", { [alan]: degisen }, P);
  esit(kabul.status, 200, "1: patron " + alan + " değiştirir → 200");
  // Patron değeri geri alır (sonraki alanlar kasa/bakım açıkken sınansın).
  await istek("PUT", "/api/yaghane/ayar", { [alan]: ayni }, P);
}
{
  const kayit = await yaghaneSatiri();
  const form = await istek("PUT", "/api/yaghane/ayar", { kapasite_kg_saat: kayit.kapasite_kg_saat, gun_baslangic: kayit.gun_baslangic }, O);
  esit(form.status, 200, "1: ofis ayar formunu değiştirmeden kaydeder (kapasite + gün başı aynı) → 200");
  const karma = await istek("PUT", "/api/yaghane/ayar", { kapasite_kg_saat: kayit.kapasite_kg_saat, ucret_kg: 9 }, O);
  esit([karma.status, karma.body.alanlar], [403, ["ucret_kg"]], "1: aynı + değişen alan karışık → 403, yalnız değişen sayılır");
  esit((await yaghaneSatiri()).ucret_kg, kayit.ucret_kg, "1: karışık istekte hiçbir alan yazılmadı (yarım yazım yok)");
  esit((await istek("PUT", "/api/yaghane/ayar", { gun_baslangic: "04:00", kapasite_kg_saat: kayit.kapasite_kg_saat }, O)).status, 403, "1: gün başlangıcı kısıtlı → 403");
  esit((await istek("PUT", "/api/yaghane/ayar", { kapasite_kg_saat: 1100 }, H)).body.hata, "YETKI_YOK", "1: havuzcu bugünkü gibi 403 YETKI_YOK");
}

// ================================================================ 8) yonetim_patron = 1: her kısıtlı uç
const UCLAR = [];
{
  const havuz3 = await kullaniciId("havuz3");
  const yeniKullanici = { kullanici_adi: "havuz4", sifre: "havuz-sifresi-4", rol: "havuzcu" };
  UCLAR.push(["POST /kullanicilar", () => ["POST", "/api/yaghane/kullanicilar", yeniKullanici], 201]);
  UCLAR.push(["PUT /kullanicilar/:id/sifre (başkası)", () => ["PUT", "/api/yaghane/kullanicilar/" + havuz3 + "/sifre", { sifre: "havuz-sifresi-34" }], 200]);
  UCLAR.push(["DELETE /kullanicilar/:id", async () => {
    if (!(await kullaniciId("gecici2"))) {
      await istek("POST", "/api/yaghane/kullanicilar", { kullanici_adi: "gecici2", sifre: "gecici-sifre-2", rol: "havuzcu" }, P);
    }
    return ["DELETE", "/api/yaghane/kullanicilar/" + (await kullaniciId("gecici2"))];
  }, 200]);
  UCLAR.push(["PUT /anahtar (yenile)", () => ["PUT", "/api/yaghane/anahtar", { iz: "cbcdefghijk", yenile: true, fabrika_adi: "[FABRİKA]" }], 200]);
  // YD17 (M5): yenileme öncesi etki sayıları da yönetim kapısının arkasında.
  UCLAR.push(["GET /anahtar/etki", () => ["GET", "/api/yaghane/anahtar/etki", undefined], 200]);
  UCLAR.push(["PUT /sms/ayar", () => ["PUT", "/api/yaghane/sms/ayar", { sms_esik_kisi: 4 }], 200]);
  UCLAR.push(["POST /sms/temizle", () => ["POST", "/api/yaghane/sms/temizle", {}], 200]);
  UCLAR.push(["POST /bakim/makine", () => ["POST", "/api/yaghane/bakim/makine", { ad: "Kırıcı 1", tur: "KIRICI", periyot_saat: 300, sayac_baz_saat: 0, son_bakim_saat: 0 }], 201]);
  UCLAR.push(["PUT /bakim/makine/:id", async () => {
    const m = await env.DB.prepare("SELECT surum FROM makine WHERE id = ?").bind(ADIM0.makine.id).first();
    return ["PUT", "/api/yaghane/bakim/makine/" + ADIM0.makine.id, { ad: "Dekantör B", surum: m.surum }];
  }, 200]);
  for (const [ad, uret, basari] of UCLAR) {
    const [y1, yol1, g1] = await uret();
    const red = await istek(y1, yol1, g1, O);
    esit([red.status, red.body && red.body.hata], [403, "PATRON_GEREKLI"], "1: ofis " + ad + " → 403 PATRON_GEREKLI");
    const [y2, yol2, g2] = await uret();
    const kabul = await istek(y2, yol2, g2, P);
    esit(kabul.status, basari, "1: patron " + ad + " → " + basari);
  }
  esit(await kullaniciId("gecici2"), null, "1: reddedilen silme kullanıcıyı silmedi, patron sildi");
  esit((await env.DB.prepare("SELECT COUNT(*) AS n FROM makine").first()).n, 2, "1: ofisin reddedilen makine eklemesi yazılmadı (yalnız patronunki)");
  esit((await yaghaneSatiri()).anahtar_izi, "cbcdefghijk", "1: anahtar izini yalnız patron yeniledi");
}

// ================================================================ 9) yonetim_patron = 1: kendi şifresi ve günlük iş ofise açık
{
  const kendi = await istek("PUT", "/api/yaghane/kullanicilar/" + (await kullaniciId("ofis1")) + "/sifre", { sifre: "ofis-sifresi-yeni-1", eski_sifre: "ofis-sifresi-1" }, O);
  esit(kendi.status, 200, "1: ofis KENDİ şifresini değiştirir → 200");
  const patronSifre = await istek("PUT", "/api/yaghane/kullanicilar/" + (await kullaniciId("patron1")) + "/sifre", { sifre: "patron-sifresi-9" }, O);
  esit(patronSifre.body.hata, "YETKI_YOK", "1: patronun şifresi bugünkü gibi YETKI_YOK");
  esit((await istek("GET", "/api/yaghane/kullanicilar", undefined, O)).status, 200, "1: ofis kullanıcı listesini okur");
  esit((await istek("GET", "/api/yaghane/gun", undefined, O)).status, 200, "1: ofis /gun okur");
  esit((await istek("GET", "/api/yaghane/sms", undefined, O)).status, 200, "1: ofis SMS durumunu okur");
  esit((await istek("GET", "/api/yaghane/bakim", undefined, O)).status, 200, "1: ofis bakım durumunu okur");
  esit((await istek("POST", "/api/yaghane/durakla", { durakla: true }, O)).status, 200, "1: ofis duraklatır");
  esit((await istek("POST", "/api/yaghane/durakla", { durakla: false }, O)).status, 200, "1: ofis devam ettirir");
  esit((await istek("POST", "/api/yaghane/durakla", { durakla: true }, H)).status, 200, "1: havuzcu duraklatır");
  await istek("POST", "/api/yaghane/durakla", { durakla: false }, H);
  esit((await istek("POST", "/api/yaghane/yedek", { adet: 1 }, O)).status, 201, "1: ofis yedek kod alır");
  const uOp = op();
  const u = await istek("POST", "/api/yaghane/uretici", { op_id: uOp, veri_sifreli: await sifrele("uretici", uOp, { ad: "Örnek Üretici", koy: "", not: "" }) }, O);
  esit(u.status, 201, "1: ofis üretici kartı ekler");
  const m = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 25, kg: 850 }, H);
  esit(m.status, 201, "1: havuzcu müşteri ekler");
  esit((await istek("POST", "/api/yaghane/sira/" + m.body.id + "/baslat", { op_id: op() }, O)).status, 200, "1: ofis başlatır");
  esit((await istek("POST", "/api/yaghane/sira/" + m.body.id + "/bitti", { op_id: op(), yag_kg: 180 }, O)).status, 200, "1: ofis bitirir ve yağ yazar");
  const hOp = op();
  const kOp = op();
  const cariTahsil = { tur: "TAHSILAT", tutar_kurus: 100000, yon: "A", sekil: "nakit", aciklama: "Nakit tahsilat" };
  const kasaTahsil = { yon: "G", kategori: "tahsilat", tutar_kurus: 100000, sekil: "nakit", aciklama: "Cari tahsilat (teslim)" };
  const teslim = await istek("POST", "/api/yaghane/sira/" + m.body.id + "/teslim", {
    op_id: op(),
    uretici_id: u.body.uretici.id,
    hareketler: [{ op_id: hOp, veri_sifreli: await sifrele("cari_hareket", hOp, cariTahsil), tahsilat: true }],
    kasa: [{ op_id: kOp, cari_op: hOp, veri_sifreli: await sifrele("kasa_hareket", kOp, kasaTahsil) }],
    uygulanan_kg_ucret: 5,
  }, O);
  esit(teslim.status, 200, "1: ofis teslim eder ve tahsilat alır (kasa + cari)");
  const mOp = op();
  const masraf = await istek("POST", "/api/yaghane/kasa", { op_id: mOp, kaynak: "MASRAF", veri_sifreli: await sifrele("kasa_hareket", mOp, { yon: "C", kategori: "mazot", tutar_kurus: 5000, sekil: "nakit", aciklama: "" }) }, O);
  esit(masraf.status, 201, "1: ofis masraf girer");
  const kasaIptal = await istek("POST", "/api/yaghane/kasa/" + masraf.body.hareket.id + "/iptal", { veri_sifreli: await sifrele("kasa_hareket", mOp, { yon: "C", kategori: "mazot", tutar_kurus: 5000, sekil: "nakit", aciklama: "", iptal_sebep: "yanlış" }) }, O);
  esit(kasaIptal.status, 200, "1: ofis kasa kaydını iptal eder (ters kayıt)");
  const sayac = await env.DB.prepare("SELECT surum FROM makine WHERE id = ?").bind(ADIM0.makine.id).first();
  esit((await istek("POST", "/api/yaghane/bakim/makine/" + ADIM0.makine.id + "/sayac", { guncel_saat: 150, surum: sayac.surum }, O)).status, 200, "1: ofis bakım sayacını düzeltir (serbest)");
  const bOp = op();
  const bakimKaydi = await istek("POST", "/api/yaghane/bakim/kayit", { op_id: bOp, makine_id: ADIM0.makine.id, tur: "PERIYODIK", durus_dk: 0, veri_sifreli: await sifrele("bakim_kayit", bOp, { is: "yağlama", not: "" }) }, O);
  esit(bakimKaydi.status, 201, "1: ofis bakım kaydı girer (serbest)");
  const kapanis = await istek("POST", "/api/yaghane/gun-kapanis", { gun: GUN, veri_sifreli: await sifrele("gun_kapanis", "kapanis|" + GUN, { devir_kurus: 0, sayilan_kurus: 95000, acilis: false }) }, O);
  esit(kapanis.status, 201, "1: ofis gün sonunu kapatır");
}

// ================================================================ 10) patron 0'a döndürür: ofis yine yönetir
{
  esit((await istek("PUT", "/api/yaghane/ayar", { yonetim_patron: 0 }, P)).status, 200, "patron yonetim_patron=0 yapar");
  esit((await istek("PUT", "/api/yaghane/ayar", { kapasite_kg_saat: 1250 }, O)).status, 200, "0'a dönünce ofis kapasiteyi değiştirir");
  for (const [ad, uret, basari] of UCLAR) {
    const [y1, yol1, g1] = await uret();
    if (ad === "POST /kullanicilar") {
      g1.kullanici_adi = "havuz5";
    }
    if (ad === "POST /bakim/makine") {
      g1.ad = "Kırıcı 2";
    }
    if (ad.startsWith("PUT /anahtar")) {
      g1.iz = "dbcdefghijk";
    }
    esit((await istek(y1, yol1, g1, O)).status, basari, "0 (geri): ofis " + ad + " → " + basari);
  }
}

// ================================================================ 11) kaynak denetimi: bağlantılar ve kişisel veri
{
  const api = readFileSync(join(dir, "src/api.mjs"), "utf8");
  const yetki = readFileSync(join(dir, "src/yetki.mjs"), "utf8");
  check(!/console\./.test(yetki), "yetki.mjs log yazmaz");
  check(!/kullanici_adi|ad_sifreli|tel/.test(yetki.replace(/yetki|patron|kullanici WHERE/g, "")), "yetki.mjs kişisel alan okumaz");
  esit((api.match(/await yonetimGerekli\(env\.DB, o, Hata\);/g) || []).length, 5, "api.mjs: 5 yönetim kapısı (ekle, şifre, sil, anahtar, anahtar etkisi)");
  check(api.includes("  const veri = await govdeOku(request);\n  await ayarYetkisiDenetle(env.DB, o, veri, Hata);\n  let kapasite"), "ayar denetimi her yazımdan önce");
  const sms = readFileSync(join(dir, "src/sms.mjs"), "utf8");
  esit((sms.match(/await yonetimGerekli\(env\.DB, o, Hata\);/g) || []).length, 2, "sms.mjs: ayar ve temizle kapısı");
  const bakim = readFileSync(join(dir, "src/bakim.mjs"), "utf8");
  esit((bakim.match(/await yonetimGerekli\(env\.DB, o, y\.Hata\);/g) || []).length, 2, "bakim.mjs: makine ekle ve düzenle kapısı");
  const goc = readFileSync(join(dir, "goc-yetki.sql"), "utf8");
  check(/SELECT 'once'/.test(goc) && /SELECT 'sonra'/.test(goc), "göç dosyasında öncesi/sonrası satır sayısı");
  check(!/DROP|DELETE|UPDATE/i.test(goc.replace(/^--.*$/gm, "")), "göç dosyası veri silmez/değiştirmez");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD1 yönetim yetkisi (sunucu)");
if (bad) {
  process.exit(1);
}
