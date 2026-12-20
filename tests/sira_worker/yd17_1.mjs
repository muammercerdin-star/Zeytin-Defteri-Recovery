// YD17.1 sunucu testleri:
// - K1: goc-kasa-acilis.sql + şifreli GET/POST /api/yaghane/kasa-acilis (gun_kapanis'e dokunmaz, sıfır bilgi, yetki/cihaz/destek/X-Anahtar-Izi)
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const { handle } = await import(join(dir, "worker.js"));
const S = await import(join(dir, "src/sema.mjs"));
const A = await import(join(root, "web/sira/yaghane/js/anahtar.js"));
const KH = await import(join(root, "web/sira/yaghane/js/kasaHesap.js"));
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
const TUZ = "yd17-1-test-gizli-tuz-0123456789abcdef0123456789";
const T = Date.parse("2026-12-20T09:00:00Z"); // 12:00 Türkiye
const GUN = "2026-12-20";
const KISA = "yd171";

const GOCLER_TABAN = [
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
];

async function ortamKur(ekGocler = []) {
  S.sutunOnbellegiSifirla();
  const db = new D1();
  db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
  for (const g of [...GOCLER_TABAN, ...ekGocler]) {
    db.exec(readFileSync(join(dir, g), "utf8"));
  }
  const a = tohum.argumanlar(["--fabrika", "YD17.1 Yağhanesi", "--kisa", KISA, "--ofis", "ofis1", "--havuzcu", "havuz1", "--tekrar", "2000"]);
  db.exec(await tohum.tohumSql(a, { ofis: "ofis-sifresi-1", havuzcu: "havuz-sifresi-1" }, T));
  db.exec("UPDATE kullanici SET patron = 1 WHERE kullanici_adi = 'ofis1'");
  const env = { DB: db, GIZLI_TUZ: TUZ, SITE_ORIGIN: SITE };
  async function istek(yontem, yol, govde, B) {
    const headers = { "CF-Connecting-IP": "198.51.100.21", Origin: SITE, ...(B || {}) };
    const init = { method: yontem, headers };
    if (govde !== undefined) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(govde);
    }
    const arka = [];
    const res = await handle(new Request(SITE + yol, init), env, { waitUntil(p) { arka.push(p); } }, T);
    const text = await res.text();
    await Promise.allSettled(arka);
    return { status: res.status, body: text ? JSON.parse(text) : null, cerez: res.headers.get("set-cookie") || "" };
  }
  const giris = async (ad, sifre) => ({ Cookie: (await istek("POST", "/api/yaghane/giris", { kullanici_adi: ad, sifre })).cerez.split(";")[0] });
  const O = await giris("ofis1", "ofis-sifresi-1");
  const H = await giris("havuz1", "havuz-sifresi-1");
  const sir = A.yeniSir();
  const izDeger = await A.iz(sir, KISA);
  const veriA = await A.veriAnahtari(sir, KISA);
  await istek("PUT", "/api/yaghane/anahtar", { iz: izDeger }, O);
  await istek("PUT", "/api/yaghane/ayar", { kasa_acik: 1, ucret_kg: 4 }, O);
  return { db, env, istek, O, H, sir, izDeger, veriA };
}

// ---------------------------------------------------------------- K1: goc-kasa-acilis.sql + /api/yaghane/kasa-acilis
{
  // 1) Göçsüz veritabanında 503 GOC_GEREKLI
  const e0 = await ortamKur([]);
  const g0 = await e0.istek("GET", "/api/yaghane/kasa-acilis?gun=" + GUN, undefined, e0.O);
  esit(g0.status, 503, "K1 göçsüz GET 503");
  esit(g0.body.hata, "GOC_GEREKLI", "K1 göçsüz hata kodu");
  const s0 = await A.kayitSifrele(e0.veriA, KISA, "kasa_acilis", KH.acilisOpu(GUN), { devir_kurus: 250000, kaynak: "elle" });
  const p0 = await e0.istek("POST", "/api/yaghane/kasa-acilis", { gun: GUN, veri_sifreli: s0 }, e0.O);
  esit(p0.status, 503, "K1 göçsüz POST 503");

  // 2) Göçlü veritabanı + 2. kez çalıştırma zararsız
  const e = await ortamKur(["goc-kasa-acilis.sql"]);
  let ikinciOk = true;
  try {
    e.db.exec(readFileSync(join(dir, "goc-kasa-acilis.sql"), "utf8"));
  } catch {
    ikinciOk = false;
  }
  check(ikinciOk, "K1 goc-kasa-acilis.sql ikinci kez çalıştırmada zararsız");

  // Başta boş
  const bos = await e.istek("GET", "/api/yaghane/kasa-acilis?gun=" + GUN, undefined, e.O);
  esit(bos.status, 200, "K1 boş GET 200");
  esit(bos.body.acilis, null, "K1 başta acilis null");
  esit(bos.body.kasa_gunu, GUN, "K1 kasa_gunu doğru");

  // Kaydet (şifreli 3.750 TL)
  const nesne1 = KH.acilisDevriNesnesi(375000, "elle").nesne;
  const sif1 = await A.kayitSifrele(e.veriA, KISA, "kasa_acilis", KH.acilisOpu(GUN), nesne1);
  const yaz1 = await e.istek("POST", "/api/yaghane/kasa-acilis", { gun: GUN, veri_sifreli: sif1 }, e.O);
  esit(yaz1.status, 201, "K1 ilk kayıt 201");
  esit(yaz1.body.acilis.gun, GUN, "K1 kayıt günü");
  esit(yaz1.body.acilis.surum, 1, "K1 ilk sürüm 1");
  esit(yaz1.body.guncellendi, false, "K1 ilk kayıt guncellendi=false");

  // gun_kapanis tablosuna hiç dokunulmadı, KAPANIS_DEGISTI olayı yazılmadı
  const kapSayi = Number((await e.db.prepare("SELECT COUNT(*) AS n FROM gun_kapanis").first()).n);
  esit(kapSayi, 0, "K1 gun_kapanis tablosuna dokunulmadı");
  const olaySayi = Number((await e.db.prepare("SELECT COUNT(*) AS n FROM olay WHERE kod = 'KAPANIS_DEGISTI'").first()).n);
  esit(olaySayi, 0, "K1 KAPANIS_DEGISTI olayı yazılmadı");

  // GET ile oku ve tarayıcıda çöz
  const oku1 = await e.istek("GET", "/api/yaghane/kasa-acilis?gun=" + GUN, undefined, e.O);
  esit(oku1.status, 200, "K1 GET 200");
  const coz1 = await A.kayitCoz(e.veriA, KISA, "kasa_acilis", KH.acilisOpu(GUN), oku1.body.acilis.veri_sifreli);
  esit(coz1, { devir_kurus: 375000, kaynak: "elle" }, "K1 çözülen tutar birebir");

  // Güncelle (4.200 TL)
  const sif2 = await A.kayitSifrele(e.veriA, KISA, "kasa_acilis", KH.acilisOpu(GUN), { devir_kurus: 420000, kaynak: "onay" });
  const yaz2 = await e.istek("POST", "/api/yaghane/kasa-acilis", { gun: GUN, veri_sifreli: sif2 }, e.O);
  esit(yaz2.status, 200, "K1 güncelleme 200");
  esit(yaz2.body.acilis.surum, 2, "K1 sürüm 2 oldu");
  esit(yaz2.body.guncellendi, true, "K1 guncellendi=true");

  // Gelecek gün reddedilir
  const gel = await e.istek("POST", "/api/yaghane/kasa-acilis", { gun: "2026-12-21", veri_sifreli: sif2 }, e.O);
  esit(gel.status, 400, "K1 gelecek gün 400");
  esit(gel.body.hata, "GELECEK_GUN", "K1 gelecek gün kodu");

  // Havuzcu 403
  const hv = await e.istek("POST", "/api/yaghane/kasa-acilis", { gun: GUN, veri_sifreli: sif2 }, e.H);
  esit(hv.status, 403, "K1 havuzcu POST 403");
  const hvGet = await e.istek("GET", "/api/yaghane/kasa-acilis?gun=" + GUN, undefined, e.H);
  esit(hvGet.status, 403, "K1 havuzcu GET 403");

  // Sıfır bilgi D1 dökümü kanıtı: düz 375000 / 420000 / 4200 metni veritabanında yok
  const tumSatirlar = (await e.db.prepare("SELECT * FROM kasa_acilis").all()).results;
  const dokum = JSON.stringify(tumSatirlar);
  check(!dokum.includes("375000") && !dokum.includes("420000") && !dokum.includes("4200"), "K1 D1 dökümünde düz tutar yok");

  // K2 doğrulaması: eski üreticiye POST /api/yaghane/sira ile yeni sıra bağlama
  const uOp = "op-yd171-u1";
  const uSif = await A.kayitSifrele(e.veriA, KISA, "uretici", uOp, { ad: "TEST Ahmet", koy: "Ortahan", not: "" });
  const uRes = await e.istek("POST", "/api/yaghane/uretici", { op_id: uOp, veri_sifreli: uSif }, e.O);
  esit(uRes.status, 201, "K2 üretici oluşturuldu");
  const sRes = await e.istek("POST", "/api/yaghane/sira", { op_id: "op-yd171-s1", kasa: 10, kg: 500, uretici_id: uRes.body.uretici.id }, e.O);
  esit(sRes.status, 201, "K2 eski üreticiyle yeni sıra 201");
  esit(sRes.body.uretici_id, uRes.body.uretici.id, "K2 cevapta uretici_id döner");
  const gunRes = await e.istek("GET", "/api/yaghane/gun", undefined, e.O);
  esit(gunRes.body.sira.find((x) => x.id === sRes.body.id).uretici_id, uRes.body.uretici.id, "K2 /gun satırında uretici_id döner");
}

console.log((bad ? "FAIL " + bad + "/" : "PASS ") + (n - bad) + "/" + n + " YD17.1 kullanılabilirlik (sunucu)");
process.exit(bad ? 1 : 0);
