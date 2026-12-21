// YD18 (D6) — Arıza kodu kataloğu, sunucu hata eşlemesi, L-kodları (D1 sınırları) ve kota_sayac testleri.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { D1 } from "./d1.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const webDir = join(root, "web/sira/yaghane/js");

const { handle } = await import(join(dir, "worker.js"));
const HK = await import(join(dir, "src/hataKodlari.mjs"));
const HKWeb = await import(pathToFileURL(join(webDir, "hataKodlari.js")).href);
const K = await import(join(dir, "src/kota.mjs"));
const H = await import(join(dir, "src/hata.mjs"));
const HWeb = await import(pathToFileURL(join(webDir, "hataBildir.js")).href);
const S = await import(join(dir, "src/sema.mjs"));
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

// 1) Katalog bütünlüğü: biçim, tekrarsızlık, mesaj, önem, çözüm kartı, ajan_yetki, web eşitliği
{
  const kodlar = new Set();
  const adlar = new Set();
  for (const k of HK.HATA_KODLARI) {
    check(HK.KOD_DESENI.test(k.kod), "biçim geçerli: " + k.kod);
    check(!kodlar.has(k.kod), "tekrar kod yok: " + k.kod);
    kodlar.add(k.kod);
    check(typeof k.ad === "string" && k.ad.length >= 3 && !adlar.has(k.ad), "tekrar ad yok: " + k.ad);
    adlar.add(k.ad);
    check(typeof k.mesaj === "string" && k.mesaj.trim().length >= 10, "sade Türkçe mesaj var: " + k.kod);
    check(HK.ONEMLER.includes(k.onem), "önem geçerli: " + k.kod + " = " + k.onem);
    check(HK.COZUM_KARTLARI.includes(k.cozum_kart), "çözüm kartı geçerli: " + k.kod + " = " + k.cozum_kart);
    check("ajan_yetki" in k, "ajan_yetki alanı mevcut: " + k.kod);
  }
  esit(HK.kodBilgisi("A-101").cozum_kart, "anahtar", "A-101 anahtar çözüm kartına bağlı");
  esit(HK.kodBilgisi("A-102").cozum_kart, "anahtar", "A-102 anahtar çözüm kartına bağlı");
  esit(HK.kodBilgisi("A-102").onem, "is_durdu", "A-102 önemi iş durdu");
  esit(HK.kodBilgisi("A-103").cozum_kart, "anahtar", "A-103 anahtar çözüm kartına bağlı");
  esit(HK.HATA_KODLARI, HKWeb.HATA_KODLARI, "Worker ve Web HATA_KODLARI birebir aynı");
  esit(HK.SUNUCU_HATA_ESLEME, HKWeb.SUNUCU_HATA_ESLEME, "Worker ve Web SUNUCU_HATA_ESLEME birebir aynı");
  esit(HK.KATEGORI_VARSAYILAN_KOD, HKWeb.KATEGORI_VARSAYILAN_KOD, "Worker ve Web kategori varsayılan kodları aynı");
}

// 2) Kaynak kodda dönen TÜM sunucu hata adları katalogda eşli mi
{
  const srcDir = join(dir, "src");
  const dosyalar = [join(dir, "worker.js"), ...readdirSync(srcDir).filter((f) => f.endsWith(".mjs")).map((f) => join(srcDir, f))];
  const bulunanlar = new Set();
  for (const dosya of dosyalar) {
    const metin = readFileSync(dosya, "utf8");
    let m;
    const r1 = /new\s+(?:[A-Za-z_]+\.)?Hata\s*\(\s*\d+\s*,\s*["']([A-Z0-9_]+)["']/g;
    while ((m = r1.exec(metin))) {
      bulunanlar.add(m[1]);
    }
    const r2 = /\bhata\s*:\s*["']([A-Z0-9_]+)["']/g;
    while ((m = r2.exec(metin))) {
      bulunanlar.add(m[1]);
    }
  }
  check(bulunanlar.size >= 70, "taranan sunucu hata adı sayısı >= 70 (" + bulunanlar.size + ")");
  for (const hataAdi of bulunanlar) {
    const kod = HK.SUNUCU_HATA_ESLEME[hataAdi];
    check(Boolean(kod) && HK.gecerliArizaKodu(kod), "sunucu hata adı katalogda eşli: " + hataAdi + " -> " + kod);
  }
  esit(HK.sunucuHataKodu("CARI_DUZELTME_GEREKLI"), "V-201", "CARI_DUZELTME_GEREKLI -> V-201");
  esit(HK.sunucuHataKodu("HAT_DOLU"), "V-105", "HAT_DOLU -> V-105");
  esit(HK.sunucuHataKodu("ANAHTAR_IZI_YOK"), "A-103", "ANAHTAR_IZI_YOK -> A-103");
  esit(HK.sunucuHataKodu("GOC_GEREKLI"), "S-201", "GOC_GEREKLI -> S-201");
  esit(HK.sunucuHataKodu("DESTEK_YASAK"), "C-104", "DESTEK_YASAK -> C-104");
  esit(HK.sunucuHataKodu("KOD_GECERSIZ"), "V-103", "KOD_GECERSIZ -> V-103");
}

// 3) Sunucu cevabında eski alanlar korunur, yanına "kod" eklenir + D1 sınır hatası (L-201 / L-202)
{
  S.sutunOnbellegiSifirla();
  const db = new D1();
  db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
  const T = Date.parse("2026-12-21T09:00:00Z");
  const a = tohum.argumanlar(["--fabrika", "D6 Test", "--kisa", "d6test", "--ofis", "ofis1", "--havuzcu", "havuz1", "--tekrar", "2000"]);
  db.exec(await tohum.tohumSql(a, { ofis: "ofis-sifresi-1", havuzcu: "havuz-sifresi-1" }, T));
  const env = { DB: db, GIZLI_TUZ: "d6-test-tuz-0123456789abcdef0123456789", SITE_ORIGIN: "https://sira.zeytindefteri.tr" };

  async function istek(yontem, yol, govde, simdi = T, hdr = {}) {
    const headers = { "CF-Connecting-IP": "198.51.100.6", Origin: env.SITE_ORIGIN, ...hdr };
    const init = { method: yontem, headers };
    if (govde !== undefined) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(govde);
    }
    const arka = [];
    const res = await handle(new Request(env.SITE_ORIGIN + yol, init), env, { waitUntil(p) { arka.push(p); } }, simdi);
    const txt = await res.text();
    await Promise.allSettled(arka);
    return { status: res.status, body: txt ? JSON.parse(txt) : null };
  }

  const r401 = await istek("GET", "/api/yaghane/gun");
  esit([r401.status, r401.body.hata, r401.body.kod], [401, "OTURUM_YOK", "C-101"], "401 OTURUM_YOK cevabında kod=C-101 ve eski alanlar korunur");
  check(typeof r401.body.mesaj === "string" && r401.body.mesaj.length > 0, "401 mesaj korunur");

  const r404 = await istek("GET", "/api/bilinmeyen-uc");
  esit([r404.status, r404.body.hata, r404.body.kod], [404, "YOK", "V-102"], "404 YOK cevabında kod=V-102");

  // D1 günlük satır okuma sınırı taklidi (L-201) + saatte en çok 1 ACİL bildirim
  const bildirimler = [];
  K.kotaBildirimBagla(async (olay) => {
    bildirimler.push(olay);
  });
  const okumaHataDb = {
    prepare() {
      return {
        bind() {
          return this;
        },
        async all() {
          throw new Error("D1_ERROR: exceeded D1's free tier daily row read limit");
        },
        async first() {
          throw new Error("D1_ERROR: exceeded D1's free tier daily row read limit");
        },
        async run() {
          throw new Error("D1_ERROR: exceeded D1's free tier daily row read limit");
        },
      };
    },
  };
  const sahteCerez = { Cookie: "zs_oturum=" + "A".repeat(43) };
  const arka1 = [];
  const resL201 = await handle(
    new Request(env.SITE_ORIGIN + "/api/yaghane/gun", { method: "GET", headers: sahteCerez }),
    { ...env, DB: okumaHataDb },
    { waitUntil(p) { arka1.push(p); } },
    T
  );
  await Promise.allSettled(arka1);
  const bodyL201 = await resL201.json();
  esit([resL201.status, bodyL201.hata, bodyL201.kod], [503, "D1_OKUMA_SINIRI", "L-201"], "D1 row read limit -> 503 L-201");
  esit(bildirimler.length, 1, "L-201 ilk seferde ACİL bildirim gönderir");
  esit([bildirimler[0].tur, bildirimler[0].kod, bildirimler[0].acil], ["d1_sinir", "L-201", true], "L-201 bildirim içeriği doğru");

  // Aynı saat içinde ikinci D1 hatası tekrar bildirim göndermez
  const arka2 = [];
  await handle(
    new Request(env.SITE_ORIGIN + "/api/yaghane/gun", { method: "GET", headers: sahteCerez }),
    { ...env, DB: okumaHataDb },
    { waitUntil(p) { arka2.push(p); } },
    T + 10 * 60 * 1000
  );
  await Promise.allSettled(arka2);
  esit(bildirimler.length, 1, "L-201 aynı saat içinde ikinci kez bildirim göndermez");

  // 61 dakika sonra tekrar bildirim gider
  const arka3 = [];
  await handle(
    new Request(env.SITE_ORIGIN + "/api/yaghane/gun", { method: "GET", headers: sahteCerez }),
    { ...env, DB: okumaHataDb },
    { waitUntil(p) { arka3.push(p); } },
    T + 61 * 60 * 1000
  );
  await Promise.allSettled(arka3);
  esit(bildirimler.length, 2, "L-201 1 saat sonra yeniden bildirim gönderir");

  // D1 günlük satır yazma sınırı taklidi (L-202)
  const yazmaHataDb = {
    prepare() {
      return {
        bind() {
          return this;
        },
        async all() {
          throw new Error("D1_ERROR: exceeded D1's free tier daily row write limit");
        },
        async run() {
          throw new Error("D1_ERROR: exceeded D1's free tier daily row write limit");
        },
      };
    },
  };
  const arka4 = [];
  const resL202 = await handle(
    new Request(env.SITE_ORIGIN + "/api/yaghane/gun", { method: "GET", headers: sahteCerez }),
    { ...env, DB: yazmaHataDb },
    { waitUntil(p) { arka4.push(p); } },
    T
  );
  await Promise.allSettled(arka4);
  const bodyL202 = await resL202.json();
  esit([resL202.status, bodyL202.hata, bodyL202.kod], [503, "D1_YAZMA_SINIRI", "L-202"], "D1 row write limit -> 503 L-202");
  K.kotaBildirimBagla(null);
}

// 4) kota_sayac bellek tamponlama, en çok dakikada bir yazma, göçsüz uyum ve %70 / %90 eşikleri
{
  const db = new D1();
  db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
  const T = Date.parse("2026-12-21T10:00:00Z");
  const env = { DB: db, GIZLI_TUZ: "d6-test-tuz-0123456789abcdef0123456789", SITE_ORIGIN: "https://sira.zeytindefteri.tr" };

  // Göçsüzken (kota_sayac yokken) sessiz geçiş
  const rSaglik = await handle(new Request(env.SITE_ORIGIN + "/api/saglik"), env, { waitUntil() {} }, T);
  esit(rSaglik.status, 200, "kota_sayac yokken /api/saglik 200 döner");
  const bosOzet = await K.kotaOzetiOku(db, T);
  esit(bosOzet, null, "kota_sayac tablosu yokken kotaOzetiOku null döner");

  // Tabloyu kur ve dakikada 1 toplu yazmayı sına
  db.exec(`
    CREATE TABLE IF NOT EXISTS kota_sayac (
      gun TEXT PRIMARY KEY CHECK (length(gun) = 10),
      istek INTEGER NOT NULL DEFAULT 0,
      rows_read INTEGER NOT NULL DEFAULT 0,
      rows_written INTEGER NOT NULL DEFAULT 0,
      uyari_70 INTEGER NOT NULL DEFAULT 0 CHECK (uyari_70 IN (0, 1)),
      uyari_90 INTEGER NOT NULL DEFAULT 0 CHECK (uyari_90 IN (0, 1))
    );
  `);
  K.kotaDurumSifirla(db);
  for (let i = 0; i < 5; i++) {
    const arka = [];
    await handle(new Request(env.SITE_ORIGIN + "/api/saglik"), env, { waitUntil(p) { arka.push(p); } }, T + i * 1000);
    await Promise.allSettled(arka);
  }
  const satirOnce = await db.prepare("SELECT * FROM kota_sayac WHERE gun = '2026-12-21'").first();
  esit(satirOnce, null, "ilk 60 sn içinde kota_sayac'a ayrı yazma yapılmaz");
  check(K.kotaBellekDurumu(db).istek === 5, "5 istek bellekte birikti: " + K.kotaBellekDurumu(db).istek);

  // 61 sn sonra tek toplu UPSERT ile yazılır
  const arka61 = [];
  await handle(new Request(env.SITE_ORIGIN + "/api/saglik"), env, { waitUntil(p) { arka61.push(p); } }, T + 61000);
  await Promise.allSettled(arka61);
  const satirSonra = await db.prepare("SELECT * FROM kota_sayac WHERE gun = '2026-12-21'").first();
  esit(satirSonra.istek, 6, "61 sn sonra 6 istek toplu yazıldı");
  // D6b: sayac tablosu da bellek biriktirmeli: 1. istekte hemen 1, sonraki 4 istekte 0 yazma, 61 sn sonra toplu +5 = 6
  const sayacSonra = await db.prepare("SELECT n FROM sayac WHERE gun = '2026-12-21'").first();
  esit(sayacSonra.n, 7, "sayac: göçsüz 1 + 1. istek 1 + 61 sn sonra toplu +5 = 7");
  // Aynı dakika içinde 3 ek istekte sayac DB'ye yazılmaz, bellek artar
  for (let i = 1; i <= 3; i++) {
    const arka = [];
    await handle(new Request(env.SITE_ORIGIN + "/api/saglik"), env, { waitUntil(p) { arka.push(p); } }, T + 61000 + i * 1000);
    await Promise.allSettled(arka);
  }
  esit((await db.prepare("SELECT n FROM sayac WHERE gun = '2026-12-21'").first()).n, 7, "sayac: 60 sn içinde D1'e ek yazma yapılmaz");
  esit(K.sayacBekleyen(db, T + 65000), 3, "sayac: 3 istek bellekte birikti");
  const arka125 = [];
  await handle(new Request(env.SITE_ORIGIN + "/api/saglik"), env, { waitUntil(p) { arka125.push(p); } }, T + 125000);
  await Promise.allSettled(arka125);
  esit((await db.prepare("SELECT n FROM sayac WHERE gun = '2026-12-21'").first()).n, 11, "sayac: 60 sn sonra +4 toplu yazıldı (7 -> 11)");
  esit(K.sayacBekleyen(db, T + 125000), 0, "sayac: yazma sonrası bellek sıfırlandı");

  // %70 ve %90 eşikleri (her biri günde en çok bir kez)
  const uyarilar = [];
  K.kotaBildirimBagla(async (o) => {
    uyarilar.push(o);
  });
  await db.prepare("UPDATE kota_sayac SET rows_read = 3500000 WHERE gun = '2026-12-21'").run(); // %70 of 5M
  K.kotaIstekArtir(db, T + 130000);
  await K.kotaBosaltPlanla(db, env, null, T + 130000, null, { zorla: true });
  esit(uyarilar.length, 1, "%70 eşiğinde 1 kez L-200 uyarısı gider");
  esit([uyarilar[0].kod, uyarilar[0].esik, uyarilar[0].acil], ["L-200", 70, false], "%70 uyarısı L-200 ve acil=false");

  // Aynı gün %75'te ikinci %70 uyarısı gitmez
  await db.prepare("UPDATE kota_sayac SET rows_read = 3750000 WHERE gun = '2026-12-21'").run();
  K.kotaIstekArtir(db, T + 200000);
  await K.kotaBosaltPlanla(db, env, null, T + 200000, null, { zorla: true });
  esit(uyarilar.length, 1, "%70 uyarısı aynı gün ikinci kez gitmez");

  // %90 eşiğinde ikinci ACİL uyarı gider
  await db.prepare("UPDATE kota_sayac SET rows_read = 4550000 WHERE gun = '2026-12-21'").run();
  K.kotaIstekArtir(db, T + 270000);
  await K.kotaBosaltPlanla(db, env, null, T + 270000, null, { zorla: true });
  esit(uyarilar.length, 2, "%90 eşiğinde ikinci uyarı gider");
  esit([uyarilar[1].kod, uyarilar[1].esik, uyarilar[1].acil], ["L-200", 90, true], "%90 uyarısı L-200 ve acil=true");

  // %95'te üçüncü uyarı gitmez
  await db.prepare("UPDATE kota_sayac SET rows_read = 4800000 WHERE gun = '2026-12-21'").run();
  K.kotaIstekArtir(db, T + 340000);
  await K.kotaBosaltPlanla(db, env, null, T + 340000, null, { zorla: true });
  esit(uyarilar.length, 2, "%90 uyarısı aynı gün ikinci kez gitmez");

  const ozet = await K.kotaOzetiOku(db, T + 340000);
  esit(ozet.yaklasik, true, "kota özeti yaklasik=true işaretli");
  check(ozet.bugun.yuzde.rows_read >= 90, "kota özetinde yüzde hesaplandı");
  K.kotaBildirimBagla(null);
}

// 5) notTemizle (sunucu ve istemci birebir eşit + Türkçe cümle başı korunur, kişisel veri silinir)
{
  const ornekler = [
    ["Kantar kablosunu taktım ama 0532 123 45 67 aradı", "Kantar kablosunu taktım ama … aradı"],
    ["Modemi yeniden başlattık, ahmet@ornek.com ve 'Mehmet Öz' yazdı", "Modemi yeniden başlattık, … ve … yazdı"],
    ["Araç 35 ABC 123 tutar 12500 TL token Ab3dEf6hIj9kLm2nOp5qRs", "Araç … tutar … TL token …"],
    ["Sayfa https://sira.zeytindefteri.tr/yaghane/?t=gizli#anahtar=123 dondu", "Sayfa https://sira.zeytindefteri.tr/yaghane/ dondu"],
  ];
  for (const [girdi, beklenen] of ornekler) {
    esit(H.notTemizle(girdi), beklenen, "sunucu notTemizle: " + girdi.slice(0, 30));
    esit(HWeb.notTemizle(girdi), beklenen, "web notTemizle: " + girdi.slice(0, 30));
  }
}

console.log((bad ? "FAIL " + bad + "/" : "PASS ") + (n - bad) + "/" + n + " YD18 D6 arıza kodları ve kota ölçümü (sunucu)");
process.exit(bad ? 1 : 0);
