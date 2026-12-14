// YD14 kabul kanıtı: gerçek WebCrypto şifrelemesiyle (aracAnahtari / aracSifrele / aracTuruSifrele)
// kayıtlı araçlar ve kayıtsız araç türü yazılır; D1'in BÜTÜN tabloları dökülür.
// Dökümde düz plaka, araç türü veya not hiçbir tabloda geçmez; başka fabrika / başka amaç anahtarı çözemez.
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
for (const g of ["goc-sms.sql", "goc-istasyon.sql", "goc-yetki.sql", "goc-stok.sql", "goc-destek.sql", "goc-cihaz.sql", "goc-kabul.sql", "goc-arac.sql"]) {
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
const env = { DB: db, GIZLI_TUZ: "test-gizli-tuz-yd14-dokum-0123456789abcdef", SITE_ORIGIN: SITE };

async function istek(yontem, yol, govde, cerez, ek = {}) {
  const headers = { "CF-Connecting-IP": "203.0.113.44", Origin: SITE, ...ek };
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
const aracAn = await A.aracAnahtari(sir, KISA);
const baskaFabrikaAn = await A.aracAnahtari(sir, "baskafabrika");
const adAn = await A.adAnahtari(sir, KISA);
const plakaAn = await A.plakaAnahtari(sir, KISA);

const O = (await istek("POST", "/api/yaghane/giris", { kullanici_adi: "ofis1", sifre: "ofis-sifresi-1" })).cookie;
check(Boolean(O), "ofis girişi başarılı");
check((await istek("PUT", "/api/yaghane/anahtar", { iz: parmakIzi }, O)).status === 200, "fabrika anahtarı kaydedildi");
check((await istek("PUT", "/api/yaghane/ayar", { kabul_acik: 1 }, O)).status === 200, "kabul akışı açıldı");

const PLAKA1 = "45 ABC 467";
const PLAKA2 = "09 ZYT 99";
const NOT1 = "Girelli köy toplama gizli notu";
const OZEL_TUR = "İveco Özel Kasa";

const sifArac1 = await A.aracSifrele(aracAn, KISA, {
  v: 1,
  plaka: PLAKA1,
  tur: "Transit",
  gelis_sekli: "parcali",
  fabrika_araci: true,
  bos_kg: 1850,
  not: NOT1,
});
const ek1 = await istek(
  "POST",
  "/api/yaghane/arac",
  { op_id: "op-arac-dokum-1", veri_sifreli: sifArac1 },
  O,
  { "X-Anahtar-Izi": parmakIzi }
);
check(ek1.status === 201, "kayıtlı araç 1 eklendi");

const sifPlaka2 = await A.plakaSifrele(plakaAn, KISA, PLAKA2);
const sifTur2 = await A.aracTuruSifrele(aracAn, KISA, OZEL_TUR);
const k2 = await istek(
  "POST",
  "/api/yaghane/kabul",
  {
    op_id: "op-arac-dokum-2",
    tur: "parcali",
    plaka_sifreli: sifPlaka2,
    arac_turu_sifreli: sifTur2,
    brut_kg: 3200,
  },
  O,
  { "X-Anahtar-Izi": parmakIzi }
);
check(k2.status === 201, "kayıtsız özel türlü kabul açıldı");

// Kendi anahtarı çözer; başka fabrika / başka amaç (ad/plaka) anahtarı çözemez
const liste = await istek("GET", "/api/yaghane/arac", undefined, O);
const kayit = liste.body.araclar[0];
const coz = await A.aracCoz(aracAn, KISA, kayit.veri_sifreli);
check(coz && coz.plaka === PLAKA1 && coz.not === NOT1 && coz.bos_kg === 1850, "kendi araç anahtarı tam çözer");
check((await A.aracCoz(baskaFabrikaAn, KISA, kayit.veri_sifreli)) === null, "başka fabrika anahtarı aracı çözemez");
check((await A.aracCoz(adAn, KISA, kayit.veri_sifreli)) === null, "ad anahtarı aracı çözemez (HKDF ayrımı)");
check((await A.aracCoz(plakaAn, KISA, kayit.veri_sifreli)) === null, "plaka anahtarı aracı çözemez (HKDF ayrımı)");
check((await A.aracTuruCoz(aracAn, KISA, k2.body.kabul.arac_turu_sifreli)) === OZEL_TUR, "özel araç türü doğru çözülür");
check((await A.aracTuruCoz(baskaFabrikaAn, KISA, k2.body.kabul.arac_turu_sifreli)) === null, "başka fabrika özel türü çözemez");
// AAD ayrımı: araç nesnesi şifresi araç türü olarak çözülemez
check((await A.aracTuruCoz(aracAn, KISA, kayit.veri_sifreli)) === null, "AAD ayrımı: araç nesnesi tür olarak çözülemez");

// arac tablosunun düz sütun listesi denetimi
const aracSutunlar = db.db.prepare("PRAGMA table_info(arac)").all().map((c) => c.name);
check(
  JSON.stringify(aracSutunlar) === JSON.stringify(["id", "yaghane_id", "veri_sifreli", "anahtar_izi", "olusturma", "guncelleme"]),
  "arac tablosunda düz alanlar yalnız id, yaghane_id, veri_sifreli, anahtar_izi, olusturma, guncelleme"
);

// D1'in BÜTÜN tablolarının tam dökümü
const tablolar = db.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all();
let dokum = "";
for (const t of tablolar) {
  const rows = db.db.prepare("SELECT * FROM " + t.name).all();
  dokum += "\n[" + t.name + "]\n" + JSON.stringify(rows);
}

for (const gizli of [PLAKA1, "45ABC467", PLAKA2, "09ZYT99", NOT1, "Girelli", OZEL_TUR, "İveco", "Transit"]) {
  check(!dokum.includes(gizli), "D1 dökümünde düz metin yok: " + gizli);
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD14 D1 dökümü: plaka, tür ve not düz değil");
process.exit(bad ? 1 : 0);
