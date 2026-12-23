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

// ---------------------------------------------------------------- K8d: goc-stok-2.sql (≥50 satır koruma, 2. çalıştırma güvenliği, BIDON_YESIL teslim düşümü & geri alım)
{
  const e = await ortamKur(["goc-kasa-acilis.sql"]);
  const yaghane = await e.db.prepare("SELECT id FROM yaghane WHERE kisa_ad = ?").bind(KISA).first();

  // 1) Göç öncesi: BIDON_YESIL elle hareketi 503 GOC_GEREKLI, ama teslim yine çalışır
  const gocsuzAmb = await e.istek("POST", "/api/yaghane/ambalaj", {
    op_id: "op-k8-gocsuz-yesil",
    tur: "BIDON_YESIL",
    yon: "GIRIS",
    adet: 10,
  }, e.O);
  esit([gocsuzAmb.status, gocsuzAmb.body.hata], [503, "GOC_GEREKLI"], "K8d göçsüz DB'de BIDON_YESIL 503 GOC_GEREKLI");

  // 2) En az 50 (55) satırlı dolu ambalaj_hareket tablosu oluştur (tüm sütun varyasyonlarıyla)
  const turler = ["TENEKE16", "BIDON5", "DIGER"];
  for (let i = 1; i <= 55; i++) {
    const tur = turler[i % 3];
    const yon = i % 4 === 0 ? "CIKIS" : "GIRIS";
    const adet = (i % 7) + 1;
    const siraId = i % 5 === 0 ? i : null;
    const aciklama = i % 2 === 0 ? "1." + ("k8satir" + i).padEnd(40, "x") : null;
    const silindi = i % 11 === 0 ? 1 : 0;
    await e.db.prepare(
      "INSERT INTO ambalaj_hareket (yaghane_id, tur, adet, yon, sira_id, aciklama_sifreli, zaman, op_id, silindi) " +
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
    ).bind(yaghane.id, tur, adet, yon, siraId, aciklama, T - i * 60000, "op-k8-dolu-" + i, silindi).run();
  }
  const onceSatirlar = (await e.db.prepare("SELECT * FROM ambalaj_hareket ORDER BY id ASC").all()).results;
  esit(onceSatirlar.length, 55, "K8d göç öncesi ambalaj_hareket 55 satır içerir (>= 50)");

  // 3) goc-stok-2.sql uygula ve satır sayısı + tüm içerikleri birebir karşılaştır
  const goc2Sql = readFileSync(join(dir, "goc-stok-2.sql"), "utf8");
  e.db.exec(goc2Sql);
  S.sutunOnbellegiSifirla();
  const sonraSatirlar = (await e.db.prepare("SELECT * FROM ambalaj_hareket ORDER BY id ASC").all()).results;
  esit(sonraSatirlar.length, onceSatirlar.length, "K8d göç sonrası satır sayısı korunur (55 = 55)");
  esit(sonraSatirlar, onceSatirlar, "K8d göç sonrası 55 satırın tüm sütun içerikleri birebir aynı");

  // 3 indeksin korunduğunu doğrula
  const indeksler = (await e.db.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'ambalaj_hareket' ORDER BY name ASC"
  ).all()).results.map((r) => r.name).filter((ad) => !ad.startsWith("sqlite_autoindex_"));
  esit(indeksler, ["ambalaj_sira", "ambalaj_tur", "ambalaj_yaghane"], "K8d göç sonrası 3 ambalaj_hareket indeksi korunur");

  // 4) Göç ikinci kez çalıştırılırsa hata verip durur ve mevcut 55 satıra zarar vermez
  let ikinciHata = "";
  try {
    e.db.exec(goc2Sql);
  } catch (err) {
    ikinciHata = String(err && err.message ? err.message : err);
  }
  check(/duplicate column/i.test(ikinciHata), "K8d goc-stok-2.sql ikinci çalıştırmada duplicate column ile durur (" + ikinciHata + ")");
  const ikinciSonra = (await e.db.prepare("SELECT * FROM ambalaj_hareket ORDER BY id ASC").all()).results;
  esit(ikinciSonra, onceSatirlar, "K8d ikinci çalıştırma sonrası 55 satır hiç bozulmaz");

  // 5) Göç sonrası BIDON_YESIL girişi, teslimde düşümü, eşik uyarısı ve 30 dk geri alımı
  const g1 = await e.istek("POST", "/api/yaghane/ambalaj", {
    op_id: "op-k8-yesil-giris-1",
    tur: "BIDON_YESIL",
    yon: "GIRIS",
    adet: 20,
  }, e.O);
  esit([g1.status, g1.body.stok.BIDON_YESIL.mevcut, g1.body.esik.bidon_yesil_esik], [201, 20, 10], "K8d BIDON_YESIL alım girişi 20 adet, varsayılan eşik 10");

  const esikRes = await e.istek("POST", "/api/yaghane/ambalaj", {
    islem: "esik",
    teneke16_esik: 20,
    bidon5_esik: 20,
    bidon_yesil_esik: 19,
  }, e.O);
  esit([esikRes.status, esikRes.body.esik.bidon_yesil_esik], [200, 19], "K8d yeşil bidon eşiği 19 olarak güncellendi");

  const uOp = "op-k8-uretici";
  const uSif = await A.kayitSifrele(e.veriA, KISA, "uretici", uOp, { ad: "Ayşe Yılmaz", koy: "Ortahan", not: "" });
  const uRes = await e.istek("POST", "/api/yaghane/uretici", { op_id: uOp, veri_sifreli: uSif }, e.O);
  const siraAc = await e.istek("POST", "/api/yaghane/sira", { op_id: "op-k8-sira", kasa: 10, kg: 600, uretici_id: uRes.body.uretici.id }, e.O);
  const sid = siraAc.body.id;
  await e.istek("POST", "/api/yaghane/sira/" + sid + "/baslat", { op_id: "op-k8-bas" }, e.O);
  await e.istek("POST", "/api/yaghane/sira/" + sid + "/bitti", { op_id: "op-k8-bit", yag_kg: 110 }, e.O);

  const teslimOp = "op-k8-teslim-1234";
  const tRes = await e.istek("POST", "/api/yaghane/sira/" + sid + "/teslim", {
    op_id: teslimOp,
    uretici_id: uRes.body.uretici.id,
    hareketler: [],
    kasa: [],
    stok: { hak_lt: 0, emanet_lt: 0, teneke16: 0, bidon5: 0, bidon_yesil: 2, bidon_yesil_op_id: teslimOp + "-ay" },
  }, e.O);
  esit([tRes.status, tRes.body.stok], [200, 1], "K8d teslimde 2 yeşil bidon stoktan düşüldü");

  const ambSonra = await e.istek("GET", "/api/yaghane/ambalaj", undefined, e.O);
  esit(
    [ambSonra.body.stok.BIDON_YESIL.mevcut, ambSonra.body.stok.BIDON_YESIL.cikis, ambSonra.body.stok.BIDON_YESIL.uyari],
    [18, 2, true],
    "K8d teslim sonrası yeşil bidon stoğu 20 → 18 (<19 eşik uyarısı)"
  );

  const olaylar = (await e.istek("GET", "/api/yaghane/olaylar", undefined, e.O)).body.olaylar;
  const yesilUyari = olaylar.filter((x) => x.kod === "STOK_UYARI" && x.stok_tur === "BIDON_YESIL");
  esit([yesilUyari.length, yesilUyari[0].eski, yesilUyari[0].yeni], [1, 19, 18], "K8d BIDON_YESIL STOK_UYARI olayı yazıldı");

  // 30 dk teslim geri alımında yeşil bidon stoğu 18 → 20'ye döner
  const geriRes = await e.istek("POST", "/api/yaghane/sira/" + sid + "/geri", { op_id: "op-k8-geri", beklenen: "teslim" }, e.O);
  esit(geriRes.status, 200, "K8d teslim geri alındı");
  const ambGeri = await e.istek("GET", "/api/yaghane/ambalaj", undefined, e.O);
  esit(ambGeri.body.stok.BIDON_YESIL.mevcut, 20, "K8d teslim geri alınınca yeşil bidon stoğu 20'ye döndü");
}

// ---------------------------------------------------------------- K10b: GET /api/yaghane/gun soğuk ve sıcak sorgu sayısı ölçümü
{
  const e = await ortamKur(["goc-kasa-acilis.sql", "goc-stok-2.sql"]);
  await e.istek("PUT", "/api/yaghane/ayar", {
    kasa_acik: 1,
    kantar_acik: 1,
    bakim_acik: 1,
    istasyon_acik: 1,
    kabul_acik: 1,
    ucret_kg: 4,
  }, e.O);
  for (let i = 1; i <= 5; i++) {
    await e.istek("POST", "/api/yaghane/sira", { op_id: "op-k10b-sira-" + i, kasa: 5, kg: 300 }, e.O);
  }

  let sayac = [];
  let aktif = false;
  const origPrep = e.db.prepare.bind(e.db);
  e.db.prepare = (sql) => {
    const st = origPrep(sql);
    const sar = (fn) => async (...args) => {
      if (aktif) {
        sayac.push(sql);
      }
      return fn(...args);
    };
    const origBind = st.bind.bind(st);
    st.bind = (...bargs) => {
      const b = origBind(...bargs);
      b.first = sar(b.first.bind(b));
      b.all = sar(b.all.bind(b));
      b.run = sar(b.run.bind(b));
      return b;
    };
    st.first = sar(st.first.bind(st));
    st.all = sar(st.all.bind(st));
    st.run = sar(st.run.bind(st));
    return st;
  };

  // Soğuk ölçüm: şema önbelleği boş (eski değer: 128 sorgu = 88 şema + 40 veri)
  e.db.exec("ALTER TABLE sira ADD COLUMN ad_gizli INTEGER"); // YD29 göçü uygulanmış sayılır (göç öncesi 1 ek sonda olur)
  S.sutunOnbellegiSifirla();
  sayac = [];
  aktif = true;
  const rSoguk = await e.istek("GET", "/api/yaghane/gun", undefined, e.O);
  aktif = false;
  const sogukSorgu = sayac.slice();

  // Sıcak ölçüm: şema önbelleği dolu (eski değer: 40 sorgu)
  sayac = [];
  aktif = true;
  const rSicak = await e.istek("GET", "/api/yaghane/gun", undefined, e.O);
  aktif = false;
  const sicakSorgu = sayac.slice();

  const sogukYaghane = sogukSorgu.filter((q) => /FROM yaghane WHERE id = \?/.test(q)).length;
  const sicakYaghane = sicakSorgu.filter((q) => /FROM yaghane WHERE id = \?/.test(q)).length;
  const sogukLimit0 = sogukSorgu.filter((q) => /LIMIT 0$/.test(q)).length;
  console.log("K10b ölçüm -> soğuk /gun:", sogukSorgu.length, "sorgu (LIMIT 0:", sogukLimit0 + ", yaghane:", sogukYaghane + ") | sıcak /gun:", sicakSorgu.length, "sorgu (yaghane:", sicakYaghane + ")");

  esit([rSoguk.status, rSicak.status], [200, 200], "K10b soğuk ve sıcak /gun 200 döner");
  esit(rSoguk.body.sira.length, 5, "K10b /gun tüm 5 satırı döndürür");
  check(rSoguk.body.ayar.kasa_acik === true && rSoguk.body.ayar.stok_acik === true && rSoguk.body.ayar.bakim_acik === true, "K10b /gun tüm modül ayarlarını döndürür");
  check(sogukSorgu.length <= 22, "K10b soğuk /gun sorgu sayısı <= 22 (önce 128, şimdi " + sogukSorgu.length + ")");
  check(sicakSorgu.length <= 20, "K10b sıcak /gun sorgu sayısı <= 20 (önce 40, şimdi " + sicakSorgu.length + ")");
  esit([sogukYaghane, sicakYaghane], [1, 1], "K10b FROM yaghane WHERE id = ? sorgusu tekilleştirildi (19 → 1)");
  esit(sogukLimit0, 0, "K10b soğuk başlangıçta tekil LIMIT 0 şema sondası 0 (88 → 0, tek sqlite_master)");
}

console.log((bad ? "FAIL " + bad + "/" : "PASS ") + (n - bad) + "/" + n + " YD17.1 kullanılabilirlik (sunucu)");
process.exit(bad ? 1 : 0);
