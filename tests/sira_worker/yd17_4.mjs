// YD17.4 sunucu testleri (P1..P7).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const { handle } = await import(join(dir, "worker.js"));
const API = await import(join(dir, "src/api.mjs"));
const S = await import(join(dir, "src/sema.mjs"));
const A = await import(join(root, "web/sira/yaghane/js/anahtar.js"));
const tohum = await import(join(dir, "tohum.mjs"));
const { temizle } = await import(join(dir, "src/temizlik.mjs"));
const IZ = await import(join(root, "web/sira/yaghane/js/izHesap.js"));
const KH = await import(join(root, "web/sira/yaghane/js/kasaHesap.js"));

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
const TUZ = "yd17-4-test-gizli-tuz-0123456789abcdef0123456789abcdef";

const TUM_GOCLER = [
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
];

let opSayac = 0;
function op() {
  opSayac += 1;
  return "op-yd174-" + opSayac + "-abcdef123456";
}

async function ortamKur(basZaman, ekGocler = []) {
  API.kapOnbellegiSifirla();
  S.sutunOnbellegiSifirla();
  const db = new D1();
  db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
  for (const g of [...TUM_GOCLER, ...ekGocler]) {
    db.exec(readFileSync(join(dir, g), "utf8"));
  }
  const a = tohum.argumanlar([
    "--fabrika",
    "Ortahan",
    "--kisa",
    "ortahan",
    "--ofis",
    "patron1",
    "--havuzcu",
    "havuz1",
    "--tekrar",
    "2000",
  ]);
  db.exec(await tohum.tohumSql(a, { ofis: "patron-sifresi-1", havuzcu: "havuz-sifresi-1" }, basZaman));
  db.exec("UPDATE kullanici SET patron = 1 WHERE kullanici_adi = 'patron1'");
  let simdi = basZaman;
  const env = { DB: db, GIZLI_TUZ: TUZ, SITE_ORIGIN: SITE };
  const istek = async (yontem, yol, govde, baslik = {}) => {
    const headers = { "CF-Connecting-IP": "198.51.100.24", Origin: SITE, ...baslik };
    const init = { method: yontem, headers };
    if (govde !== undefined) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(govde);
    }
    const arka = [];
    const res = await handle(new Request(SITE + yol, init), env, { waitUntil(p) { arka.push(p); } }, simdi);
    let body = null;
    try {
      body = await res.json();
    } catch {
      body = null;
    }
    await Promise.allSettled(arka);
    return { status: res.status, body, res };
  };
  const giris = async (ad, sifre) => {
    const r = await istek("POST", "/api/yaghane/giris", { kullanici_adi: ad, sifre });
    esit(r.status, 200, "giriş " + ad);
    const cookie = (r.res.headers.get("Set-Cookie") || "").split(";")[0];
    return { Cookie: cookie };
  };
  return {
    db,
    env,
    istek,
    giris,
    zaman(yeni) {
      simdi = yeni;
    },
  };
}

// ===================================================================== P1: Randıman yalnız yağı yazılmış kayıtlardan + yagsiz sayısı
{
  const T13 = Date.parse("2026-12-13T09:00:00Z"); // 12:00 TR (2026-12-13)
  const T14 = Date.parse("2026-12-14T09:00:00Z"); // 12:00 TR (2026-12-14)
  const o = await ortamKur(T13);
  const P = await o.giris("patron1", "patron-sifresi-1");

  // 13 Aralık: 7.251 kg toplam işlenen zeytin
  // - 780 kg yağı yazılmış (150 lt → randıman 5,20)
  // - 3 kayıt yağı yazılmamış (3.000 + 2.000 + 1.471 = 6.471 kg)
  const ekleVeBitir = async (kg, yag) => {
    const s = await o.istek("POST", "/api/yaghane/sira", { op_id: op(), kap: "dokme", kasa: 0, kg }, P);
    esit(s.status, 201, "sıra açıldı " + kg);
    const id = s.body.id;
    const b1 = await o.istek("POST", "/api/yaghane/sira/" + id + "/baslat", { op_id: op() }, P);
    esit(b1.status, 200, "sıra başladı " + id);
    const b2 = await o.istek("POST", "/api/yaghane/sira/" + id + "/bitti", { op_id: op() }, P);
    esit(b2.status, 200, "sıra bitti " + id);
    if (yag !== null) {
      const y = await o.istek("POST", "/api/yaghane/sira/" + id + "/yag", { op_id: op(), yag_kg: yag }, P);
      esit(y.status, 200, "yağ yazıldı " + yag);
    }
    return id;
  };

  await ekleVeBitir(780, 150);
  await ekleVeBitir(3000, null);
  await ekleVeBitir(2000, null);
  const idSifirYag = await ekleVeBitir(1471, null);
  // Veritabanında yag_kg = 0 gibi bozuk/sıfır kayıt olsa bile yagli_kg'ye girmemeli ve yagsiz sayılmalı
  o.db.exec("UPDATE sira SET yag_kg = 0 WHERE id = " + idSifirYag);

  // 14 Aralık: 12.836 kg toplam işlenen zeytin
  // - 6.872 kg yağı yazılmış (1.660 lt → randıman 6872/1660 = 4,14)
  // - 2 kayıt yağı yazılmamış (3.500 + 2.464 = 5.964 kg)
  o.zaman(T14);
  await ekleVeBitir(6872, 1660);
  await ekleVeBitir(3500, null);
  await ekleVeBitir(2464, null);

  const rap = await o.istek("GET", "/api/yaghane/rapor?bas=2026-12-13&son=2026-12-14", undefined, P);
  esit(rap.status, 200, "P1: /rapor 200");
  const g14 = rap.body.gunler.find((x) => x.gun === "2026-12-14");
  const g13 = rap.body.gunler.find((x) => x.gun === "2026-12-13");
  esit([g13.islenen_kg, g13.yag_kg, g13.yagli_kg, g13.yagsiz], [7251, 150, 780, 3], "P1: 13 Aralık 7251 kg toplam, 780 kg yağlı / 150 lt, 3 yağsız");
  esit([g14.islenen_kg, g14.yag_kg, g14.yagli_kg, g14.yagsiz], [12836, 1660, 6872, 2], "P1: 14 Aralık 12836 kg toplam, 6872 kg yağlı / 1660 lt, 2 yağsız");
  esit(
    [rap.body.toplam.islenen_kg, rap.body.toplam.yag_kg, rap.body.toplam.yagli_kg, rap.body.toplam.yagsiz],
    [20087, 1810, 7652, 5],
    "P1: rapor toplamı tüm işlenen kg + yalnız yağlı kg + toplam yagsiz"
  );

  // /gun: kabul kapalıyken bile ozet.sezon_randiman ve ozet.sezon_yagsiz gelir; ayar.kabul.sezon_randiman null kalır
  const gun1 = await o.istek("GET", "/api/yaghane/gun", undefined, P);
  esit(gun1.status, 200, "P1: /gun 200 (kabul kapalı)");
  esit(gun1.body.ozet.sezon_randiman, 4.23, "P1: /gun ozet.sezon_randiman = 7652/1810 = 4,23");
  esit(gun1.body.ozet.sezon_yagsiz, 5, "P1: /gun ozet.sezon_yagsiz = 5");
  esit(gun1.body.ayar.kabul.sezon_randiman, null, "P1: kabul kapalıyken ayar.kabul.sezon_randiman null (eski sözleşme korunur)");

  // kabul açılınca Kantar'daki ayar.kabul.sezon_randiman ile ozet.sezon_randiman birebir aynı
  const ay = await o.istek("PUT", "/api/yaghane/ayar", { kabul_acik: 1 }, P);
  esit(ay.status, 200, "P1: kabul_acik=1 açıldı");
  const gun2 = await o.istek("GET", "/api/yaghane/gun", undefined, P);
  esit(gun2.body.ayar.kabul.sezon_randiman, gun2.body.ozet.sezon_randiman, "P1: Kantar sezon ortalaması ile Gösterge sezon ortalaması aynı kaynak");
  esit(gun2.body.ozet.sezon_yagsiz, 5, "P1: kabul açıkken de sezon_yagsiz = 5");
}

// ===================================================================== P5: Hak yağı deposu, goc-hak-tank.sql, karışık ödeme ve geri alma
{
  const T20 = Date.parse("2026-12-20T09:00:00Z");

  // 1) Göçsüz veritabanında varsayilan_hak_tank_id 503 GOC_GEREKLI döner, diğer ayarlar çalışır
  const o0 = await ortamKur(T20, []);
  const P0 = await o0.giris("patron1", "patron-sifresi-1");
  const r503 = await o0.istek("PUT", "/api/yaghane/ayar", { varsayilan_hak_tank_id: 1 }, P0);
  esit([r503.status, r503.body.hata], [503, "GOC_GEREKLI"], "P5 göçsüz: varsayilan_hak_tank_id 503 GOC_GEREKLI");

  // 2) goc-hak-tank.sql uygulanmış ortam + tekrar çalıştırma güvenliği
  const o = await ortamKur(T20, ["goc-hak-tank.sql"]);
  let ikinciHata = false;
  try {
    o.db.exec(readFileSync(join(dir, "goc-hak-tank.sql"), "utf8"));
  } catch {
    ikinciHata = true;
  }
  check(ikinciHata, "P5: goc-hak-tank.sql ikinci kez çalıştırıldığında duplicate column ile durur");

  const P = await o.giris("patron1", "patron-sifresi-1");
  const sir = A.yeniSir();
  const izDeger = await A.iz(sir, "ortahan");
  const vk = await A.veriAnahtari(sir, "ortahan");
  const hBaslik = { ...P, "X-Anahtar-Izi": izDeger };
  esit((await o.istek("PUT", "/api/yaghane/anahtar", { iz: izDeger }, P)).status, 200, "P5: anahtar izi yazıldı");
  esit((await o.istek("PUT", "/api/yaghane/ayar", { kasa_acik: 1, hak_orani: 10, ucret_kg: 5 }, P)).status, 200, "P5: kasa + hak %10 + 5 TL/kg açıldı");

  // Tanklar: 1 pasif HAK tankı, 1 aktif EMANET tankı, 1 aktif ALIM tankı (varsayılan seçilecek)
  const tHakPasif = await o.istek("POST", "/api/yaghane/depo", { islem: "tank_ekle", ad: "Eski Hak", tur: "HAK", kapasite_lt: 2000, aktif: 0 }, P);
  const tEmanet = await o.istek("POST", "/api/yaghane/depo", { islem: "tank_ekle", ad: "Emanet 1", tur: "EMANET", kapasite_lt: 2000, aktif: 1 }, P);
  const tVarsayilan = await o.istek("POST", "/api/yaghane/depo", { islem: "tank_ekle", ad: "Ana Tank", tur: "ALIM", kapasite_lt: 5000, aktif: 1 }, P);
  esit([tHakPasif.status, tEmanet.status, tVarsayilan.status], [201, 201, 201], "P5: 3 tank oluşturuldu");

  // Pasif veya EMANET tank varsayılan seçilemez
  esit((await o.istek("PUT", "/api/yaghane/ayar", { varsayilan_hak_tank_id: tHakPasif.body.tank.id }, P)).status, 409, "P5: pasif tank varsayılan seçilemez");
  esit((await o.istek("PUT", "/api/yaghane/ayar", { varsayilan_hak_tank_id: tEmanet.body.tank.id }, P)).status, 409, "P5: EMANET tankı varsayılan seçilemez");
  const aySec = await o.istek("PUT", "/api/yaghane/ayar", { varsayilan_hak_tank_id: tVarsayilan.body.tank.id }, P);
  esit([aySec.status, aySec.body.varsayilan_hak_tank_id], [200, tVarsayilan.body.tank.id], "P5: aktif Ana Tank varsayılan hak tankı seçildi");

  // Üretici aç
  const uOp = op();
  const uRes = await o.istek(
    "POST",
    "/api/yaghane/uretici",
    { op_id: uOp, veri_sifreli: await A.kayitSifrele(vk, "ortahan", "uretici", uOp, { ad: "Ali Çiftçi", koy: "Kırkağaç" }) },
    hBaslik
  );
  esit(uRes.status, 201, "P5: üretici açıldı");
  const uid = uRes.body.uretici.id;

  // Sıra 1: 450 lt yağ çıktı (teorik sira.hak_yag = 45 lt!), ama NAKİT ödendi (stok.hak_lt = 0)
  const s1 = await o.istek("POST", "/api/yaghane/sira", { op_id: op(), kap: "dokme", kasa: 0, kg: 2250 }, P);
  await o.istek("POST", "/api/yaghane/sira/" + s1.body.id + "/baslat", { op_id: op() }, P);
  await o.istek("POST", "/api/yaghane/sira/" + s1.body.id + "/bitti", { op_id: op() }, P);
  await o.istek("POST", "/api/yaghane/sira/" + s1.body.id + "/yag", { op_id: op(), yag_kg: 450 }, P);
  const t1Op = op();
  const c1Op = op();
  const tes1 = await o.istek(
    "POST",
    "/api/yaghane/sira/" + s1.body.id + "/teslim",
    {
      op_id: t1Op,
      uretici_id: uid,
      hareketler: [
        {
          op_id: c1Op,
          tahsilat: false,
          veri_sifreli: await A.kayitSifrele(vk, "ortahan", "cari_hareket", c1Op, {
            yon: "B",
            tur: "SIKIM",
            tutar_kurus: 1125000,
            kg: 2250,
            yag: 450,
            hak_lt: 0,
            ucret_sekli: "para",
          }),
        },
      ],
      kasa: [],
      stok: { hak_lt: 0, emanet_lt: 0, teneke16: 0, bidon5: 0 },
    },
    hBaslik
  );
  esit(tes1.status, 200, "P5: nakit/veresiye teslim başarılı");
  const gunNakit = await o.istek("GET", "/api/yaghane/gun", undefined, P);
  esit(gunNakit.body.ayar.bugun_hak_yag_lt, 0, "P5: teorik sira.hak_yag=45 olsa da para ödemesinde bugun_hak_yag_lt = 0");
  esit(gunNakit.body.ayar.varsayilan_hak_tank_id, tVarsayilan.body.tank.id, "P5: /gun varsayilan_hak_tank_id döndürür");

  // Sıra 2: karışık ödeme → 25 lt hak yağı alındı; aktif HAK tankı olmadığı için varsayılan Ana Tank'a girmeli!
  const s2 = await o.istek("POST", "/api/yaghane/sira", { op_id: op(), kap: "dokme", kasa: 0, kg: 1500 }, P);
  await o.istek("POST", "/api/yaghane/sira/" + s2.body.id + "/baslat", { op_id: op() }, P);
  await o.istek("POST", "/api/yaghane/sira/" + s2.body.id + "/bitti", { op_id: op() }, P);
  await o.istek("POST", "/api/yaghane/sira/" + s2.body.id + "/yag", { op_id: op(), yag_kg: 300 }, P);
  const t2Op = op();
  const c2Op = op();
  const tes2 = await o.istek(
    "POST",
    "/api/yaghane/sira/" + s2.body.id + "/teslim",
    {
      op_id: t2Op,
      uretici_id: uid,
      hareketler: [
        {
          op_id: c2Op,
          tahsilat: false,
          veri_sifreli: await A.kayitSifrele(vk, "ortahan", "cari_hareket", c2Op, {
            yon: "B",
            tur: "SIKIM",
            tutar_kurus: 125000,
            kg: 1500,
            yag: 300,
            hak_lt: 25,
            ucret_sekli: "karisik",
          }),
        },
      ],
      kasa: [],
      stok: { hak_lt: 25, hak_op_id: t2Op + "-sh", emanet_lt: 0, teneke16: 0, bidon5: 0 },
    },
    hBaslik
  );
  esit(tes2.status, 200, "P5: karışık teslim varsayılan tanka hak yağı yazdı");
  const depo2 = await o.istek("GET", "/api/yaghane/depo", undefined, P);
  const anaTank = depo2.body.tanklar.find((x) => x.id === tVarsayilan.body.tank.id);
  esit(anaTank.dolu_lt, 25, "P5: 25 lt hak yağı Ayarlar'daki varsayılan Ana Tank'a girdi");
  const gunKarisik = await o.istek("GET", "/api/yaghane/gun", undefined, P);
  esit(gunKarisik.body.ayar.bugun_hak_yag_lt, 25, "P5: /gun bugun_hak_yag_lt = 25 lt (varsayılan tanktan)");

  // 30 dk içinde teslimi geri alma: stok girişi geri alınır ve bugun_hak_yag_lt tekrar 0 olur!
  const geri = await o.istek("POST", "/api/yaghane/sira/" + s2.body.id + "/geri", { op_id: op(), beklenen: "teslim" }, P);
  esit(geri.status, 200, "P5: teslim geri alındı");
  const depoGeri = await o.istek("GET", "/api/yaghane/depo", undefined, P);
  esit(depoGeri.body.tanklar.find((x) => x.id === tVarsayilan.body.tank.id).dolu_lt, 0, "P5: teslim geri alınınca depodaki hak yağı 0 lt");
  const gunGeri = await o.istek("GET", "/api/yaghane/gun", undefined, P);
  esit(gunGeri.body.ayar.bugun_hak_yag_lt, 0, "P5: teslim geri alınınca /gun bugun_hak_yag_lt = 0 lt");
}

// ===================================================================== P6: "Kim ne yaptı" para işlemleri + goc-iz-para.sql (5 şart)
{
  const T20 = Date.parse("2026-12-20T09:00:00Z"); // 12:00 TR (2026-12-20)
  const GUN = "2026-12-20";
  const GUN_MS = 24 * 60 * 60 * 1000;

  // --- P6-A (Şart 2): En az 50 satırlı olay tablosunda goc-iz-para.sql öncesi/sonrası, indeksler, tetikleyiciler ve 2. çalıştırma
  {
    const o = await ortamKur(T20, ["goc-hak-tank.sql"]);
    const db = o.db;
    const sir = A.yeniSir();
    const vk = await A.veriAnahtari(sir, "ortahan");
    const kodHavuz = ["KILO_DEGISTI", "IPTAL", "TARIFE_ALTI", "YAG_GIRILDI", "DARA_ALINDI", "KAYIT_DUZELTILDI", "NOBET_BASLADI"];
    for (let i = 1; i <= 55; i++) {
      const kod = kodHavuz[i % kodHavuz.length];
      const sebepSif = kod === "KAYIT_DUZELTILDI"
        ? await A.kayitSifrele(vk, "ortahan", "olay", "sebep:" + i, { sira_id: i, kod: "tartim", not: "deneme " + i })
        : null;
      await db
        .prepare(
          "INSERT INTO olay (yaghane_id, zaman, kod, sira_id, kasa_id, kullanici_id, eski, yeni, destek, islem, cihaz_id, personel_id, kabul_id, sebep_sifreli) " +
            "VALUES (1, ?, ?, ?, NULL, 1, ?, ?, 0, ?, NULL, NULL, NULL, ?)"
        )
        .bind(T20 + i * 1000, kod, i, i * 10, i * 11, kod === "KAYIT_DUZELTILDI" ? "kilo" : null, sebepSif)
        .run();
    }
    const onceSatir = (await db.prepare("SELECT * FROM olay ORDER BY id").all()).results;
    const onceIndeks = (
      await db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'index' AND tbl_name = 'olay' ORDER BY name").all()
    ).results;
    const onceTetik = (
      await db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'olay' ORDER BY name").all()
    ).results;
    check(onceSatir.length === 55, "P6 Şart 2: göç öncesi 55 olay satırı hazır");
    esit(
      onceIndeks.map((x) => x.name),
      ["olay_destek", "olay_kim", "olay_yaghane", "olay_zaman"],
      "P6 Şart 2: göç öncesi 4 indeks"
    );

    // 1. çalıştırma: goc-iz-para.sql (sıra: goc-hak-tank.sql sonrası)
    S.sutunOnbellegiSifirla();
    const gocSql = readFileSync(join(dir, "goc-iz-para.sql"), "utf8");
    db.exec(gocSql);

    const sonraSatir = (await db.prepare("SELECT * FROM olay ORDER BY id").all()).results;
    const sonraIndeks = (
      await db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'index' AND tbl_name = 'olay' ORDER BY name").all()
    ).results;
    const sonraTetik = (
      await db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'olay' ORDER BY name").all()
    ).results;
    const geciciVar = (
      await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('goc_iz_para_tekrar', 'goc_iz_para_denetim', 'olay_yeni')").all()
    ).results;
    esit(sonraSatir, onceSatir, "P6 Şart 2: 55 satır 15 sütun (sebep_sifreli dahil) göç sonrası birebir aynı");
    esit(sonraIndeks, onceIndeks, "P6 Şart 2: 4 indeks adı ve tanımı göç sonrası birebir aynı");
    esit(sonraTetik, onceTetik, "P6 Şart 2: tetikleyiciler göç sonrası birebir aynı");
    esit(geciciVar, [], "P6 Şart 2: geçici göç tabloları temizlendi");

    // 2. çalıştırma: tekrar çalışınca hata ile durur ve mevcut 55 satır + indeksler bozulmaz!
    let ikinciHata = false;
    try {
      db.exec(gocSql);
    } catch {
      ikinciHata = true;
    }
    check(ikinciHata, "P6 Şart 2: goc-iz-para.sql ikinci kez çalıştırılınca bekçiyle durur");
    const ikinciSonra = (await db.prepare("SELECT * FROM olay ORDER BY id").all()).results;
    const ikinciIndeks = (
      await db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'index' AND tbl_name = 'olay' ORDER BY name").all()
    ).results;
    esit(ikinciSonra, onceSatir, "P6 Şart 2: ikinci çalıştırma sonrası 55 satır hiç bozulmadı");
    esit(ikinciIndeks, onceIndeks, "P6 Şart 2: ikinci çalıştırma sonrası 4 indeks hiç bozulmadı");
  }

  // --- P6-B (Şart 4): Göç uygulanmamış veritabanında sistem çalışır, yeni kodlar sessizce atlanır
  {
    const o = await ortamKur(T20, ["goc-hak-tank.sql"]);
    const P = await o.giris("patron1", "patron-sifresi-1");
    const sir = A.yeniSir();
    const iz = await A.iz(sir, "ortahan");
    const vk = await A.veriAnahtari(sir, "ortahan");
    const hBaslik = { ...P, "X-Anahtar-Izi": iz };
    await o.istek("PUT", "/api/yaghane/anahtar", { iz }, P);
    await o.istek("PUT", "/api/yaghane/ayar", { kasa_acik: 1, ucret_kg: 5 }, P);

    const uOp = op();
    const ur = await o.istek(
      "POST",
      "/api/yaghane/uretici",
      { op_id: uOp, veri_sifreli: await A.kayitSifrele(vk, "ortahan", "uretici", uOp, { ad: "Eski DB Ali" }) },
      hBaslik
    );
    const uid = ur.body.uretici.id;
    const s = await o.istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 5, kg: 500 }, P);
    await o.istek("POST", "/api/yaghane/sira/" + s.body.id + "/baslat", { op_id: op() }, P);
    await o.istek("POST", "/api/yaghane/sira/" + s.body.id + "/bitti", { op_id: op(), yag_kg: 100 }, P);

    const acOp = KH.acilisOpu(GUN);
    const rAc = await o.istek(
      "POST",
      "/api/yaghane/kasa-acilis",
      { gun: GUN, veri_sifreli: await A.kayitSifrele(vk, "ortahan", "kasa_acilis", acOp, { devir_kurus: 100000, kaynak: "elle" }) },
      hBaslik
    );
    esit(rAc.status, 201, "P6 Şart 4 (göçsüz): kasa-acilis 201");

    const mOp = op();
    const rMas = await o.istek(
      "POST",
      "/api/yaghane/kasa",
      {
        op_id: mOp,
        kaynak: "MASRAF",
        veri_sifreli: await A.kayitSifrele(vk, "ortahan", "kasa_hareket", mOp, {
          yon: "C",
          kategori: "bakim",
          tutar_kurus: 60000,
          sekil: "nakit",
          aciklama: "kayış",
        }),
      },
      hBaslik
    );
    esit(rMas.status, 201, "P6 Şart 4 (göçsüz): masraf 201");

    const cTahOp = op();
    const kTahOp = KH.kasaOpu(cTahOp);
    const rTes = await o.istek(
      "POST",
      "/api/yaghane/sira/" + s.body.id + "/teslim",
      {
        op_id: op(),
        uretici_id: uid,
        hareketler: [
          { op_id: cTahOp, tahsilat: true, veri_sifreli: await A.kayitSifrele(vk, "ortahan", "cari_hareket", cTahOp, { yon: "A", tur: "TAHSILAT", tutar_kurus: 250000, sekil: "nakit" }) },
        ],
        kasa: [
          { op_id: kTahOp, cari_op: cTahOp, veri_sifreli: await A.kayitSifrele(vk, "ortahan", "kasa_hareket", kTahOp, { yon: "G", kategori: "tahsilat", tutar_kurus: 250000, sekil: "nakit", aciklama: "teslim" }) },
        ],
      },
      hBaslik
    );
    esit(rTes.status, 200, "P6 Şart 4 (göçsüz): tahsilatlı teslim 200");

    const rGeri = await o.istek("POST", "/api/yaghane/sira/" + s.body.id + "/geri", { op_id: op(), beklenen: "teslim" }, P);
    esit(rGeri.status, 200, "P6 Şart 4 (göçsüz): teslim geri alma 200");

    const kapOp = KH.kapanisOpu(GUN);
    const rKap = await o.istek(
      "POST",
      "/api/yaghane/gun-kapanis",
      {
        gun: GUN,
        veri_sifreli: await A.kayitSifrele(vk, "ortahan", "gun_kapanis", kapOp, {
          devir_kurus: 100000,
          nakit_giris_kurus: 0,
          nakit_cikis_kurus: 60000,
          beklenen_kurus: 40000,
          sayilan_kurus: 40000,
          kart_kurus: 0,
          havale_kurus: 0,
          fark_kurus: 0,
          not: "",
          acilis: true,
        }),
      },
      hBaslik
    );
    esit(rKap.status, 201, "P6 Şart 4 (göçsüz): gün sonu kapatma 201");

    const yeniKodSayi = (
      await o.db
        .prepare("SELECT COUNT(*) AS n FROM olay WHERE kod IN ('TAHSILAT_ALINDI', 'MASRAF_EKLENDI', 'TESLIM_GERI_ALINDI', 'GUN_KAPATILDI', 'KASA_ACILIS')")
        .first()
    ).n;
    esit(yeniKodSayi, 0, "P6 Şart 4 (göçsüz): 5 yeni olay kodu sessizce atlandı");
  }

  // --- P6-C (Şart 1, 3, 5): Göçlü DB'de tüm para işlemleri, sıfır bilgi, tarayıcı çözümü, Android /olaylar uyumu ve temizlik
  {
    const o = await ortamKur(T20, ["goc-hak-tank.sql", "goc-iz-para.sql"]);
    const P = await o.giris("patron1", "patron-sifresi-1");
    const sir = A.yeniSir();
    const iz = await A.iz(sir, "ortahan");
    const vk = await A.veriAnahtari(sir, "ortahan");
    const hBaslik = { ...P, "X-Anahtar-Izi": iz };
    await o.istek("PUT", "/api/yaghane/anahtar", { iz }, P);
    await o.istek("PUT", "/api/yaghane/ayar", { kasa_acik: 1, ucret_kg: 5 }, P);

    const uOp = op();
    const ur = await o.istek(
      "POST",
      "/api/yaghane/uretici",
      { op_id: uOp, veri_sifreli: await A.kayitSifrele(vk, "ortahan", "uretici", uOp, { ad: "Mehmet Yılmaz" }) },
      hBaslik
    );
    const uid = ur.body.uretici.id;

    // 1) Dünden kalan para (2.175 TL)
    const acOp = KH.acilisOpu(GUN);
    const rAc = await o.istek(
      "POST",
      "/api/yaghane/kasa-acilis",
      { gun: GUN, veri_sifreli: await A.kayitSifrele(vk, "ortahan", "kasa_acilis", acOp, { devir_kurus: 217500, kaynak: "elle" }) },
      hBaslik
    );
    esit(rAc.status, 201, "P6: kasa-acilis 201");

    // 2) Teslim: tarife altı indirim (5 -> 4 TL/kg, 535 TL indirim) + 2.345 TL nakit tahsilat
    const s1 = await o.istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 5, kg: 500 }, P);
    await o.istek("POST", "/api/yaghane/sira/" + s1.body.id + "/baslat", { op_id: op() }, P);
    await o.istek("POST", "/api/yaghane/sira/" + s1.body.id + "/bitti", { op_id: op(), yag_kg: 100 }, P);
    const cS1 = op();
    const cT1 = op();
    const kT1 = KH.kasaOpu(cT1);
    const rTes1 = await o.istek(
      "POST",
      "/api/yaghane/sira/" + s1.body.id + "/teslim",
      {
        op_id: op(),
        uretici_id: uid,
        uygulanan_kg_ucret: 4,
        hareketler: [
          {
            op_id: cS1,
            tahsilat: false,
            veri_sifreli: await A.kayitSifrele(vk, "ortahan", "cari_hareket", cS1, {
              yon: "B",
              tur: "SIKIM",
              tutar_kurus: 234500,
              indirim_kurus: 53500,
              kg: 500,
              yag: 100,
            }),
          },
          {
            op_id: cT1,
            tahsilat: true,
            veri_sifreli: await A.kayitSifrele(vk, "ortahan", "cari_hareket", cT1, {
              yon: "A",
              tur: "TAHSILAT",
              tutar_kurus: 234500,
              sekil: "nakit",
            }),
          },
        ],
        kasa: [
          {
            op_id: kT1,
            cari_op: cT1,
            veri_sifreli: await A.kayitSifrele(vk, "ortahan", "kasa_hareket", kT1, {
              yon: "G",
              kategori: "tahsilat",
              tutar_kurus: 234500,
              sekil: "nakit",
              aciklama: "Cari tahsilat (teslim)",
            }),
          },
        ],
      },
      hBaslik
    );
    esit(rTes1.status, 200, "P6: tahsilatlı ve indirimli teslim 200");

    // 3) Cari kartından tahsilat (1.285 TL kart)
    const cT2 = op();
    const kT2 = KH.kasaOpu(cT2);
    const rCari = await o.istek(
      "POST",
      "/api/yaghane/cari",
      {
        op_id: cT2,
        uretici_id: uid,
        tahsilat: true,
        veri_sifreli: await A.kayitSifrele(vk, "ortahan", "cari_hareket", cT2, {
          yon: "A",
          tur: "TAHSILAT",
          tutar_kurus: 128500,
          sekil: "kart",
        }),
        kasa: {
          op_id: kT2,
          veri_sifreli: await A.kayitSifrele(vk, "ortahan", "kasa_hareket", kT2, {
            yon: "G",
            kategori: "tahsilat",
            tutar_kurus: 128500,
            sekil: "kart",
            aciklama: "Cari tahsilat",
          }),
        },
      },
      hBaslik
    );
    esit(rCari.status, 201, "P6: cari tahsilat 201");

    // 4) Masraf ekleme (645 TL bakım/arıza) ve masraf iptali
    const mOp = op();
    const rMas = await o.istek(
      "POST",
      "/api/yaghane/kasa",
      {
        op_id: mOp,
        kaynak: "MASRAF",
        veri_sifreli: await A.kayitSifrele(vk, "ortahan", "kasa_hareket", mOp, {
          yon: "C",
          kategori: "bakim",
          tutar_kurus: 64500,
          sekil: "nakit",
          aciklama: "kayış",
        }),
      },
      hBaslik
    );
    esit(rMas.status, 201, "P6: masraf 201");
    const masId = rMas.body.hareket.id;
    const rMasIptal = await o.istek(
      "POST",
      "/api/yaghane/kasa/" + masId + "/iptal",
      {
        veri_sifreli: await A.kayitSifrele(vk, "ortahan", "kasa_hareket", mOp, {
          yon: "C",
          kategori: "bakim",
          tutar_kurus: 64500,
          sekil: "nakit",
          aciklama: "kayış",
          iptal_sebep: "yanlış tutar",
        }),
      },
      hBaslik
    );
    esit(rMasIptal.status, 200, "P6: masraf iptal 200");

    // 5) Teslimi geri alma
    const rGeri = await o.istek("POST", "/api/yaghane/sira/" + s1.body.id + "/geri", { op_id: op(), beklenen: "teslim" }, P);
    esit(rGeri.status, 200, "P6: teslim geri alma 200");

    // 6) Gün sonu kapatma + yeniden kapatma
    const kapOp = KH.kapanisOpu(GUN);
    const rKap1 = await o.istek(
      "POST",
      "/api/yaghane/gun-kapanis",
      {
        gun: GUN,
        veri_sifreli: await A.kayitSifrele(vk, "ortahan", "gun_kapanis", kapOp, {
          devir_kurus: 217500,
          nakit_giris_kurus: 0,
          nakit_cikis_kurus: 0,
          beklenen_kurus: 217500,
          sayilan_kurus: 217500,
          kart_kurus: 128500,
          havale_kurus: 0,
          fark_kurus: 0,
          not: "",
          acilis: true,
        }),
      },
      hBaslik
    );
    esit(rKap1.status, 201, "P6: ilk gün sonu 201");
    const rKap2 = await o.istek(
      "POST",
      "/api/yaghane/gun-kapanis",
      {
        gun: GUN,
        surum: 1,
        veri_sifreli: await A.kayitSifrele(vk, "ortahan", "gun_kapanis", kapOp, {
          devir_kurus: 217500,
          nakit_giris_kurus: 0,
          nakit_cikis_kurus: 0,
          beklenen_kurus: 217500,
          sayilan_kurus: 212500,
          kart_kurus: 128500,
          havale_kurus: 0,
          fark_kurus: -5000,
          not: "50 TL bozuk eksik",
          acilis: true,
        }),
      },
      hBaslik
    );
    esit(rKap2.status, 200, "P6: yeniden gün sonu 200");

    // Şart 1: Sıfır bilgi — D1 olay tablosunda düz metin tutar ya da isim YOK!
    const tumOlaylar = (await o.db.prepare("SELECT * FROM olay").all()).results;
    const olayMetin = JSON.stringify(tumOlaylar);
    for (const yasak of ["Mehmet", "Yılmaz", "217500", "234500", "128500", "64500", "212500", "53500", "yanlış tutar", "bozuk eksik"]) {
      check(!olayMetin.includes(yasak), "P6 Şart 1 (sıfır bilgi): olay tablosunda düz veri yok: " + yasak);
    }

    // Şart 3: Android /api/yaghane/olaylar ve okunmamış sayacı eski gibi (5 yeni kod YOK!)
    const androidOl = await o.istek("GET", "/api/yaghane/olaylar?limit=200", undefined, P);
    esit(androidOl.status, 200, "P6 Şart 3: Android GET /olaylar 200");
    const aKodlar = new Set(androidOl.body.olaylar.map((x) => x.kod));
    for (const gizli of ["TAHSILAT_ALINDI", "MASRAF_EKLENDI", "TESLIM_GERI_ALINDI", "GUN_KAPATILDI", "KASA_ACILIS"]) {
      check(!aKodlar.has(gizli), "P6 Şart 3: Android /olaylar'da yeni iz kodu yok: " + gizli);
    }
    check(aKodlar.has("TARIFE_ALTI") && aKodlar.has("KASA_SILINDI") && aKodlar.has("KAPANIS_DEGISTI"), "P6 Şart 3: eski kritik uyarılar Android /olaylar'da durur");
    esit(
      Object.keys(androidOl.body.olaylar[0]).sort(),
      ["ad_sifreli", "eski", "id", "kod", "kullanici_adi", "sira_id", "sira_no", "yeni", "zaman"],
      "P6 Şart 3: Android /olaylar 9 anahtar şeması birebir aynı"
    );

    // GET /api/yaghane/iz: tüm para olayları listelenir ve tarayıcı şifreli zarfları çözerek tutarları gösterir!
    const izR = await o.istek("GET", "/api/yaghane/iz?gun=" + GUN + "&limit=200", undefined, P);
    esit(izR.status, 200, "P6: GET /iz 200");
    const kayitlar = izR.body.kayitlar;
    const izKodlar = new Set(kayitlar.map((x) => x.kod));
    for (const beklenenKod of [
      "KASA_ACILIS",
      "TAHSILAT_ALINDI",
      "TARIFE_ALTI",
      "MASRAF_EKLENDI",
      "KASA_SILINDI",
      "TESLIM_GERI_ALINDI",
      "GUN_KAPATILDI",
      "KAPANIS_DEGISTI",
    ]) {
      check(izKodlar.has(beklenenKod), "P6: GET /iz içinde " + beklenenKod + " listelenir");
    }

    // Tarayıcı çözümü: her şifreli zarf doğru tutara çözülür
    const masKayit = kayitlar.find((x) => x.kod === "MASRAF_EKLENDI");
    check(Boolean(masKayit && masKayit.kasa_veri_sifreli && masKayit.kasa_op_id), "P6: MASRAF_EKLENDI şifreli kasa zarfıyla döner");
    const masCoz = await A.kayitCoz(vk, "ortahan", "kasa_hareket", masKayit.kasa_op_id, masKayit.kasa_veri_sifreli);
    esit(IZ.izParaOzetMetni(masKayit, { kasa: masCoz }), "645 TL · Bakım/arıza · Nakit", "P6: MASRAF_EKLENDI tarayıcıda 645 TL · Bakım/arıza · Nakit çözülür");

    const tahTeslim = kayitlar.find((x) => x.kod === "TAHSILAT_ALINDI" && x.sira_id === s1.body.id);
    check(Boolean(tahTeslim && tahTeslim.sira_no === 1 && tahTeslim.sira_kod), "P6: teslim TAHSILAT_ALINDI sıra no ve kod taşır");
    const tahCoz = await A.kayitCoz(vk, "ortahan", "kasa_hareket", tahTeslim.kasa_op_id, tahTeslim.kasa_veri_sifreli);
    esit(IZ.izParaOzetMetni(tahTeslim, { kasa: tahCoz }), "2.345 TL · Nakit", "P6: TAHSILAT_ALINDI tarayıcıda 2.345 TL · Nakit çözülür");

    const acKayit = kayitlar.find((x) => x.kod === "KASA_ACILIS");
    const acCoz = await A.kayitCoz(vk, "ortahan", "kasa_acilis", KH.acilisOpu(acKayit.acilis_gun), acKayit.acilis_veri_sifreli);
    esit(IZ.izParaOzetMetni(acKayit, { acilis: acCoz }), "devir 2.175 TL", "P6: KASA_ACILIS tarayıcıda devir 2.175 TL çözülür");

    const kapKayit = kayitlar.find((x) => x.kod === "KAPANIS_DEGISTI");
    const kapCoz = await A.kayitCoz(vk, "ortahan", "gun_kapanis", KH.kapanisOpu(kapKayit.kapanis_gun), kapKayit.kapanis_veri_sifreli);
    esit(IZ.izParaOzetMetni(kapKayit, { kapanis: kapCoz }), "sayılan 2.125 TL · fark −50 TL", "P6: KAPANIS_DEGISTI tarayıcıda sayılan + fark çözülür");

    const geriKayit = kayitlar.find((x) => x.kod === "TESLIM_GERI_ALINDI");
    check(Boolean(geriKayit && geriKayit.sira_no === 1 && Array.isArray(geriKayit.cari_zarflar) && geriKayit.cari_zarflar.length === 2), "P6: TESLIM_GERI_ALINDI sıra no ve şifreli cari zarflarla döner");
    const geriCari = [];
    for (const z of geriKayit.cari_zarflar) {
      geriCari.push(await A.kayitCoz(vk, "ortahan", "cari_hareket", z.op_id, z.veri_sifreli));
    }
    esit(IZ.izParaOzetMetni(geriKayit, { cari: geriCari }), "tahsilat 2.345 TL · hesap 2.345 TL", "P6: TESLIM_GERI_ALINDI tarayıcıda geri alınan tahsilat + hesap çözülür");

    // Şart 5: Temizlik dosyası (goc-temizle-ortahan-deneme.sql) ve saatlik temizlik (temizle) yeniden kurulan olay tablosunda çalışır
    o.db.exec(readFileSync(join(dir, "goc-temizle-ortahan-deneme.sql"), "utf8"));
    const olayTemizSonra = (await o.db.prepare("SELECT COUNT(*) AS n FROM olay").first()).n;
    const fabrikaKaldi = (await o.db.prepare("SELECT COUNT(*) AS n FROM yaghane WHERE kisa_ad = 'ortahan'").first()).n;
    esit(olayTemizSonra, 0, "P6 Şart 5: goc-temizle-ortahan-deneme.sql yeniden kurulan olay tablosunu sıfırladı");
    esit(fabrikaKaldi, 1, "P6 Şart 5: temizlik sonrası fabrika satırı korundu");

    // Saatlik temizlik (90 gün) yeni kodlarda da çalışır
    await o.db
      .prepare("INSERT INTO olay (yaghane_id, zaman, kod, destek) VALUES (1, ?, 'TAHSILAT_ALINDI', 0)")
      .bind(T20)
      .run();
    await temizle(o.db, T20 + 95 * GUN_MS);
    esit((await o.db.prepare("SELECT COUNT(*) AS n FROM olay").first()).n, 0, "P6 Şart 5: saatlik temizle() 90 günlük yeni para olaylarını sildi");
  }
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD17.4 (sunucu)");
process.exit(bad ? 1 : 0);
