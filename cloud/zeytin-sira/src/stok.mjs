import { gocBidonVar } from "./sema.mjs";
import { turBul } from "./bidon.mjs";
import { yonetimGerekli } from "./yetki.mjs";
// T5: Yağ deposu, ambalaj ve pirina takibi (docs/yaghane-mimari.md §K / Yol haritası T5).
// Litre, adet ve günlük pirina tonu düz (anonim işletme sayısı); açıklama, düzeltme sebebi, tedarikçi, birim fiyat,
// tutar ve not tarayıcıda fabrika anahtarıyla şifrelenir (aciklama_sifreli: "1." + b64u(iv || şifreli)).
// Sunucu şifreli içeriği okuyamaz ve hiçbir şeyi loglamaz. Telefon numarası kabul edilmez.
import { gocHakTankVar, gocOlayVar, gocSorguYukuHazir, gocStokVar, gocStokYesilVar, stokOzetiHazir, sutunVar } from "./sema.mjs";
import { veriSurumArtir, veriSurumSorgusu } from "./surum.mjs";
import { gunBasiMs, sonrakiGun, yaghaneGunu } from "./zaman.mjs";
import { anahtarIziDenetle } from "./cihaz.mjs";
import { izOlayi2Yaz } from "./iz.mjs";

export const TANK_TURLERI = ["HAK", "ALIM", "EMANET", "DIGER"];
export const AMBALAJ_TURLERI = ["TENEKE16", "BIDON5", "BIDON_YESIL", "DIGER"];
export const YONLER = ["GIRIS", "CIKIS"];
export const TANK_DOLULUK_UYARI_YUZDE = 90;
export const OLAY_KASA_TENEKE16 = -1;
export const OLAY_KASA_BIDON5 = -2;
export const OLAY_KASA_BIDON_YESIL = -3;
/** YD49: fabrikanın kendi bidon türü: −1000 − bidon_tur.id. */
export const OLAY_KASA_TUR = -1000;
export const HAREKET_LIMIT_VARSAYILAN = 100;
export const HAREKET_LIMIT_EN_COK = 500;
export const PIRINA_LIMIT_VARSAYILAN = 60;
export const PIRINA_LIMIT_EN_COK = 365;

const GOC_STOK = "Yağ deposu ve stok takibi için veritabanı güncellemesi (goc-stok.sql) henüz uygulanmadı.";
const GOC_STOK_YESIL = "Yeşil bidon stok takibi için veritabanı güncellemesi (goc-stok-2.sql) henüz uygulanmadı.";
const GOC_HAK_TANK = "Varsayılan hak yağı tankı için veritabanı güncellemesi (goc-hak-tank.sql) henüz uygulanmadı.";
const AD_EN_COK = 60;
const KAPASITE_EN_COK = 1000000;
const LITRE_EN_COK = 1000000;
const ADET_EN_COK = 1000000;
const ESIK_EN_COK = 100000;
const TON_EN_COK = 100000;
const VARSAYILAN_KAPASITE_LT = 5000;
const OP_DESENI = /^[A-Za-z0-9_-]{8,40}$/;
const VERI_DESENI = /^1\.[A-Za-z0-9_-]{30,1800}$/;
const GUN_DESENI = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const YASAKLI_DUZ_ALANLAR = [
  "aciklama", "sebep", "not", "fiyat", "fiyat_kurus", "tutar", "tutar_kurus", "tedarikci", "telefon", "tel", "tel_sifreli",
];

function yuvarla1(n) {
  return Math.round(Number(n) * 10) / 10;
}

function yuvarla2(n) {
  return Math.round(Number(n) * 100) / 100;
}

function bosIse(v) {
  return v === null || v === undefined || v === "";
}

function ikiliOku(deger) {
  if (deger === true || deger === 1) {
    return 1;
  }
  if (deger === false || deger === 0) {
    return 0;
  }
  return null;
}

function tamSayi(deger, alt, ust) {
  const n = Number(deger);
  return Number.isInteger(n) && n >= alt && n <= ust ? n : null;
}

function sayi(deger, alt, ust) {
  const n = Number(deger);
  return Number.isFinite(n) && n >= alt && n <= ust ? n : null;
}

function opOku(deger, Hata) {
  if (typeof deger !== "string" || !OP_DESENI.test(deger)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "İşlem kimliği eksik ya da geçersiz.");
  }
  return deger;
}

function veriOku(deger, zorunlu, Hata) {
  if (deger === undefined || deger === null) {
    if (zorunlu) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Açıklama ve sebep şifreli olarak zorunludur.");
    }
    return null;
  }
  if (typeof deger !== "string" || !VERI_DESENI.test(deger)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Şifreli açıklama geçersiz.");
  }
  return deger;
}

function gunOku(deger, Hata) {
  if (typeof deger !== "string" || !GUN_DESENI.test(deger)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Gün YYYY-AA-GG biçiminde olmalı.");
  }
  const ms = Date.parse(deger + "T00:00:00Z");
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== deger) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Gün geçersiz.");
  }
  return deger;
}

function sorguSayisi(url, ad, varsayilan, alt, ust, Hata) {
  const ham = url.searchParams.get(ad);
  if (ham === null || ham === "") {
    return varsayilan;
  }
  const n = tamSayi(ham, alt, ust);
  if (n === null) {
    throw new Hata(400, "GECERSIZ_ISTEK", ad + " " + alt + " ile " + ust + " arasında bir tam sayı olmalı.");
  }
  return n;
}

function gizlilikDenetle(veri, Hata) {
  if (!veri || typeof veri !== "object") {
    return;
  }
  for (const alan of YASAKLI_DUZ_ALANLAR) {
    if (veri[alan] !== undefined && veri[alan] !== null) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Açıklama ve fiyat yalnız şifreli gönderilebilir; telefon kabul edilmez.");
    }
  }
}

function kisitHatasi(e) {
  return /UNIQUE|constraint/i.test(String((e && e.message) || ""));
}

function tekrarDenetle(once, o, Hata) {
  if (Number(once.yaghane_id) !== Number(o.yaghane_id)) {
    throw new Hata(409, "CAKISMA", "Bu işlem kimliği kullanılmış; işlem uygulanmadı.");
  }
}

function sorguGunu(url, ad, Hata) {
  const ham = url.searchParams.get(ad);
  if (ham === null || ham === "") {
    return null;
  }
  return gunOku(ham, Hata);
}

async function gocStokGerekli(db, Hata) {
  if (!(await gocStokVar(db))) {
    throw new Hata(503, "GOC_GEREKLI", GOC_STOK);
  }
}

async function kasaAcikMi(db, yaghaneId) {
  if (!(await sutunVar(db, "yaghane", "kasa_acik"))) {
    return false;
  }
  const r = await db.prepare("SELECT kasa_acik FROM yaghane WHERE id = ?").bind(yaghaneId).first();
  return Boolean(r && Number(r.kasa_acik) === 1);
}

async function ureticiVarMi(db, yaghaneId, ureticiId) {
  if (!(await sutunVar(db, "uretici", "id"))) {
    return false;
  }
  const r = await db.prepare("SELECT 1 AS x FROM uretici WHERE id = ? AND yaghane_id = ?")
    .bind(ureticiId, yaghaneId)
    .first();
  return Boolean(r);
}

// ---------------------------------------------------------------- Hesaplar ve özet sorguları

function tankBakiyeDeltaSorgusu(db, yaghaneId, tankId, deltaLt) {
  return db
    .prepare(
      "INSERT INTO tank_bakiye (yaghane_id, tank_id, net_lt) VALUES (?, ?, ?) " +
        "ON CONFLICT(yaghane_id, tank_id) DO UPDATE SET net_lt = net_lt + excluded.net_lt"
    )
    .bind(yaghaneId, tankId, yuvarla2(deltaLt));
}

function ambalajBakiyeDeltaSorgusu(db, yaghaneId, tur, girisDelta, cikisDelta) {
  return db
    .prepare(
      "INSERT INTO ambalaj_bakiye (yaghane_id, tur, giris, cikis) VALUES (?, ?, ?, ?) " +
        "ON CONFLICT(yaghane_id, tur) DO UPDATE SET giris = giris + excluded.giris, cikis = cikis + excluded.cikis"
    )
    .bind(yaghaneId, tur, girisDelta, cikisDelta);
}

async function tanklariHesapla(db, yaghaneId) {
  const hazir = await gocSorguYukuHazir(db);
  const tr = hazir
    ? await db
        .prepare(
          "SELECT t.id, t.ad, t.tur, t.kapasite_lt, t.aktif, COALESCE(b.net_lt, 0) AS net_lt " +
            "FROM tank t LEFT JOIN tank_bakiye b ON b.yaghane_id = t.yaghane_id AND b.tank_id = t.id " +
            "WHERE t.yaghane_id = ? ORDER BY t.aktif DESC, t.id ASC"
        )
        .bind(yaghaneId)
        .all()
    : await db
        .prepare(
          "SELECT t.id, t.ad, t.tur, t.kapasite_lt, t.aktif, " +
            "COALESCE(SUM(CASE WHEN h.silindi = 0 AND h.yon = 'GIRIS' THEN h.lt " +
            "WHEN h.silindi = 0 AND h.yon = 'CIKIS' THEN -h.lt ELSE 0 END), 0) AS net_lt " +
            "FROM tank t LEFT JOIN stok_hareket h ON h.tank_id = t.id AND h.yaghane_id = t.yaghane_id " +
            "WHERE t.yaghane_id = ? GROUP BY t.id ORDER BY t.aktif DESC, t.id ASC"
        )
        .bind(yaghaneId)
        .all();
  const liste = [];
  for (const r of tr.results || []) {
    const kapasite = yuvarla2(Number(r.kapasite_lt));
    const hamLt = yuvarla2(Number(r.net_lt) || 0);
    const dolu = hamLt < 0 ? 0 : hamLt;
    const yuzde = kapasite > 0 ? yuvarla1((dolu / kapasite) * 100) : 0;
    const aktif = Number(r.aktif) === 1 ? 1 : 0;
    const uyari = aktif === 1 && yuzde > TANK_DOLULUK_UYARI_YUZDE;
    liste.push({
      id: r.id,
      ad: r.ad,
      tur: r.tur,
      kapasite_lt: kapasite,
      aktif,
      dolu_lt: dolu,
      net_lt: hamLt,
      doluluk_yuzde: yuzde,
      uyari,
    });
  }
  return liste;
}

async function emanetleriHesapla(db, yaghaneId) {
  const r = await db.prepare(
    "SELECT h.uretici_id, " +
      "COALESCE(SUM(CASE WHEN h.yon = 'GIRIS' THEN h.lt ELSE 0 END), 0) AS giris_lt, " +
      "COALESCE(SUM(CASE WHEN h.yon = 'CIKIS' THEN h.lt ELSE 0 END), 0) AS cikis_lt " +
      "FROM stok_hareket h JOIN tank t ON t.id = h.tank_id AND t.yaghane_id = h.yaghane_id " +
      "WHERE h.yaghane_id = ? AND h.silindi = 0 AND h.uretici_id IS NOT NULL AND t.tur = 'EMANET' " +
      "GROUP BY h.uretici_id ORDER BY h.uretici_id ASC"
  ).bind(yaghaneId).all();
  const emanetler = [];
  let toplam = 0;
  for (const x of r.results || []) {
    const giris = yuvarla2(Number(x.giris_lt) || 0);
    const cikis = yuvarla2(Number(x.cikis_lt) || 0);
    const bakiye = yuvarla2(giris - cikis);
    if (bakiye > 0.005) {
      emanetler.push({
        uretici_id: x.uretici_id,
        giris_lt: giris,
        cikis_lt: cikis,
        bakiye_lt: bakiye,
      });
      toplam = yuvarla2(toplam + bakiye);
    }
  }
  return { emanetler, emanet_toplam_lt: toplam };
}

async function ureticiEmanetBakiyesi(db, yaghaneId, ureticiId, tankId) {
  let sql =
    "SELECT COALESCE(SUM(CASE WHEN h.yon = 'GIRIS' THEN h.lt ELSE -h.lt END), 0) AS bakiye " +
    "FROM stok_hareket h JOIN tank t ON t.id = h.tank_id AND t.yaghane_id = h.yaghane_id " +
    "WHERE h.yaghane_id = ? AND h.uretici_id = ? AND h.silindi = 0 AND t.tur = 'EMANET'";
  const bag = [yaghaneId, ureticiId];
  if (tankId !== null && tankId !== undefined) {
    sql += " AND h.tank_id = ?";
    bag.push(tankId);
  }
  const r = await db.prepare(sql).bind(...bag).first();
  return yuvarla2(Number(r && r.bakiye) || 0);
}

async function ambalajDurumuHesapla(db, yaghaneId, ySatir = null) {
  const goc = await gocBidonVar(db);
  const tablo = goc ? "bidon_hareket" : "ambalaj_hareket";
  const yesilVar = await gocStokYesilVar(db);
  const yr =
    ySatir ||
    (await db.prepare(
      yesilVar
        ? "SELECT teneke16_esik, bidon5_esik, bidon_yesil_esik FROM yaghane WHERE id = ?"
        : "SELECT teneke16_esik, bidon5_esik FROM yaghane WHERE id = ?"
    ).bind(yaghaneId).first());
  const tenekeEsik = yr && !bosIse(yr.teneke16_esik) ? Number(yr.teneke16_esik) : 20;
  const bidonEsik = yr && !bosIse(yr.bidon5_esik) ? Number(yr.bidon5_esik) : 20;
  const yesilEsik = yesilVar && yr && !bosIse(yr.bidon_yesil_esik) ? Number(yr.bidon_yesil_esik) : 10;
  const hr = (await gocSorguYukuHazir(db))
    ? await db.prepare("SELECT tur, giris, cikis FROM ambalaj_bakiye WHERE yaghane_id = ?").bind(yaghaneId).all()
    : await db
        .prepare(
          "SELECT tur, " +
            "COALESCE(SUM(CASE WHEN yon = 'GIRIS' THEN adet ELSE 0 END), 0) AS giris, " +
            "COALESCE(SUM(CASE WHEN yon = 'CIKIS' THEN adet ELSE 0 END), 0) AS cikis " +
            "FROM " + tablo + " WHERE yaghane_id = ? AND silindi = 0 GROUP BY tur"
        )
        .bind(yaghaneId)
        .all();
  const harita = new Map();
  for (const x of hr.results || []) {
    harita.set(x.tur, { giris: Number(x.giris) || 0, cikis: Number(x.cikis) || 0 });
  }
  const stok = {};
  for (const tur of AMBALAJ_TURLERI) {
    const k = harita.get(tur) || { giris: 0, cikis: 0 };
    const mevcut = k.giris - k.cikis;
    const hareketVar = k.giris > 0 || k.cikis > 0;
    let esik = null;
    if (tur === "TENEKE16") {
      esik = tenekeEsik;
    } else if (tur === "BIDON5") {
      esik = bidonEsik;
    } else if (tur === "BIDON_YESIL" && yesilVar) {
      esik = yesilEsik;
    }
    const uyari = hareketVar && esik !== null && esik > 0 && mevcut < esik;
    stok[tur] = { giris: k.giris, cikis: k.cikis, mevcut, esik, uyari };
  }
  const esik = { teneke16_esik: tenekeEsik, bidon5_esik: bidonEsik };
  if (yesilVar) {
    esik.bidon_yesil_esik = yesilEsik;
  }
  if (!goc) return {esik,stok};
  const r = await db.prepare("SELECT id,ad,litre,esik,eski_tur FROM bidon_tur WHERE yaghane_id=? ORDER BY sira,id").bind(yaghaneId).all();
  for (const t of r.results) {
    if (t.eski_tur) continue;
    const key = "K"+t.id;
    const k = harita.get(key) || {giris:0,cikis:0};
    const mevcut = k.giris-k.cikis;
    stok[key] = {...k,mevcut,esik:t.esik,uyari:(k.giris>0 || k.cikis>0) && t.esik>0 && mevcut<t.esik};
  }
  return {esik,stok,bidonlar:r.results};
}

// ---------------------------------------------------------------- Uyarılar (STOK_UYARI — günde bir kez, kod + sayı)

export async function stokEsikDenetle(db, yaghaneId, gunBaslangic, simdi) {
  if (!(await gocStokVar(db)) || !(await gocOlayVar(db))) {
    return 0;
  }
  if (!(await kasaAcikMi(db, yaghaneId))) {
    return 0;
  }
  const gun = yaghaneGunu(simdi, gunBaslangic);
  const gunBasi = gunBasiMs(gun, gunBaslangic);
  const tanklar = await tanklariHesapla(db, yaghaneId);
  const ambalaj = await ambalajDurumuHesapla(db, yaghaneId);
  let yazilan = 0;
  const sql =
    "INSERT INTO olay (yaghane_id, zaman, kod, kasa_id, eski, yeni) " +
    "SELECT ?, ?, 'STOK_UYARI', ?, ?, ? " +
    "WHERE NOT EXISTS (SELECT 1 FROM olay WHERE yaghane_id = ? AND kod = 'STOK_UYARI' AND kasa_id = ? AND zaman >= ?)";
  for (const t of tanklar) {
    if (!t.uyari) {
      continue;
    }
    const res = await db.prepare(sql)
      .bind(yaghaneId, simdi, t.id, t.kapasite_lt, t.dolu_lt, yaghaneId, t.id, gunBasi)
      .run();
    if (res.meta && res.meta.changes === 1) {
      yazilan++;
    }
  }
  const kalemler = [
    ["TENEKE16", OLAY_KASA_TENEKE16],
    ["BIDON5", OLAY_KASA_BIDON5],
    ["BIDON_YESIL", OLAY_KASA_BIDON_YESIL],
  ];
  // YD49: fabrikanın kendi türleri de sınırın altına inince patrona bildirilir (olay.kasa_id = −1000 − tür no).
  for (const t of ambalaj.bidonlar || []) {
    if (!t.eski_tur) {
      kalemler.push(["K" + t.id, OLAY_KASA_TUR - t.id]);
    }
  }
  for (const [tur, kodId] of kalemler) {
    const s = ambalaj.stok[tur];
    if (!s || !s.uyari) {
      continue;
    }
    const res = await db.prepare(sql)
      .bind(yaghaneId, simdi, kodId, s.esik, s.mevcut, yaghaneId, kodId, gunBasi)
      .run();
    if (res.meta && res.meta.changes === 1) {
      yazilan++;
    }
  }
  return yazilan;
}

/** 10 dakikalık cron (hatDenetle): kasa_acik=1 fabrikalarda STOK_UYARI denetimi yapar ve olay yazılırsa patronu iter. */
export async function stokDenetle(env, simdi, patronIteleFn) {
  if (!(await gocStokVar(env.DB)) || !(await gocOlayVar(env.DB))) {
    return 0;
  }
  if (!(await sutunVar(env.DB, "yaghane", "kasa_acik"))) {
    return 0;
  }
  const r = await env.DB.prepare("SELECT id, gun_baslangic FROM yaghane WHERE kasa_acik = 1").all();
  let toplam = 0;
  for (const y of r.results || []) {
    try {
      const yazilan = await stokEsikDenetle(env.DB, y.id, y.gun_baslangic, simdi);
      if (yazilan > 0) {
        toplam += yazilan;
        if (patronIteleFn) {
          await patronIteleFn(env, y.id, simdi, "STOK_UYARI").catch(() => 0);
        }
      }
    } catch {
      // Bir fabrikanın hatası ötekileri durdurmaz.
    }
  }
  return toplam;
}

/** GET /api/yaghane/olaylar içinde STOK_UYARI satırlarına stok_tur ve (tank ise) tank_ad ekler. */
export async function stokOlayBilgisiEkle(db, o, liste) {
  const hedefler = liste.filter((x) => x.kod === "STOK_UYARI");
  if (!hedefler.length || !(await gocOlayVar(db))) {
    return;
  }
  const tankVar = await gocStokVar(db);
  const yerler = hedefler.map(() => "?").join(", ");
  const ids = hedefler.map((x) => x.id);
  let sql = "SELECT ol.id, ol.kasa_id, NULL AS tank_ad FROM olay ol WHERE ol.yaghane_id = ? AND ol.id IN (" + yerler + ")";
  if (tankVar) {
    sql =
      "SELECT ol.id, ol.kasa_id, t.ad AS tank_ad FROM olay ol " +
      "LEFT JOIN tank t ON t.id = ol.kasa_id AND t.yaghane_id = ol.yaghane_id " +
      "WHERE ol.yaghane_id = ? AND ol.id IN (" + yerler + ")";
  }
  const r = await db.prepare(sql).bind(o.yaghane_id, ...ids).all();
  const harita = new Map();
  for (const row of r.results || []) {
    harita.set(row.id, row);
  }
  for (const x of hedefler) {
    const bilgi = harita.get(x.id);
    if (!bilgi || bosIse(bilgi.kasa_id)) {
      continue;
    }
    const kid = Number(bilgi.kasa_id);
    if (kid === OLAY_KASA_TENEKE16) {
      x.stok_tur = "TENEKE16";
    } else if (kid === OLAY_KASA_BIDON5) {
      x.stok_tur = "BIDON5";
    } else if (kid === OLAY_KASA_BIDON_YESIL) {
      x.stok_tur = "BIDON_YESIL";
    } else if (kid < OLAY_KASA_TUR) {
      x.stok_tur = "DIGER";
      x.bidon_tur_id = OLAY_KASA_TUR - kid;
    } else if (kid > 0) {
      x.stok_tur = "TANK";
      x.tank_ad = bilgi.tank_ad || null;
    }
  }
}

async function bugunHakYagiHesapla(db, yaghaneId, gun, gunBaslangic) {
  if (!gun) {
    return 0;
  }
  const basMs = gunBasiMs(gun, gunBaslangic);
  const sonMs = gunBasiMs(sonrakiGun(gun), gunBaslangic);
  const indeks = (await gocSorguYukuHazir(db)) ? " INDEXED BY stok_yaghane_zaman" : "";
  const r = await db.prepare(
    "SELECT COALESCE(SUM(h.lt), 0) AS toplam FROM stok_hareket h" + indeks + " " +
      "LEFT JOIN tank t ON t.id = h.tank_id AND t.yaghane_id = h.yaghane_id " +
      "WHERE h.yaghane_id = ? AND h.silindi = 0 AND h.yon = 'GIRIS' " +
      "AND h.zaman >= ? AND h.zaman < ? " +
      "AND (t.tur = 'HAK' OR (h.sira_id IS NOT NULL AND h.op_id LIKE '%-sh'))"
  ).bind(yaghaneId, basMs, sonMs).first();
  return yuvarla2(Number(r && r.toplam) || 0);
}

/** PUT /api/yaghane/ayar: varsayilan_hak_tank_id (null | aktif EMANET olmayan tank kimliği). Göç yoksa 503 GOC_GEREKLI. */
export async function stokHakTankAyariYaz(db, o, veri, sonuc, Hata) {
  if (veri.varsayilan_hak_tank_id === undefined) {
    return;
  }
  if (!(await gocHakTankVar(db))) {
    throw new Hata(503, "GOC_GEREKLI", GOC_HAK_TANK);
  }
  if (!(await gocStokVar(db))) {
    throw new Hata(503, "GOC_GEREKLI", GOC_STOK);
  }
  let yeniId = null;
  if (veri.varsayilan_hak_tank_id !== null && veri.varsayilan_hak_tank_id !== "") {
    const tid = tamSayi(veri.varsayilan_hak_tank_id, 1, Number.MAX_SAFE_INTEGER);
    if (tid === null) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Varsayılan hak yağı tankı kimliği geçersiz.");
    }
    const tank = await db.prepare("SELECT id, tur, aktif FROM tank WHERE id = ? AND yaghane_id = ?")
      .bind(tid, o.yaghane_id)
      .first();
    if (!tank) {
      throw new Hata(404, "YOK", "Seçilen tank bulunamadı.");
    }
    if (Number(tank.aktif) !== 1) {
      throw new Hata(409, "PASIF_TANK", "Pasif tank varsayılan hak yağı tankı seçilemez.");
    }
    if (tank.tur === "EMANET") {
      throw new Hata(409, "TANK_UYGUN_DEGIL", "Üretici emanet tankı hak yağı tankı olarak seçilemez.");
    }
    yeniId = Number(tank.id);
  }
  await db.prepare("UPDATE yaghane SET varsayilan_hak_tank_id = ? WHERE id = ?")
    .bind(yeniId, o.yaghane_id)
    .run();
  sonuc.varsayilan_hak_tank_id = yeniId;
}

/** GET /api/yaghane/gun ayar.stok_* alanları (K10b: tek oturum, tek yaghane satırı ve paralel sorgu). */
export async function stokGunAlani(db, yaghaneId, kasaAcik, ySatir = null, gun = null, gunBaslangic = "05:00") {
  const acik = Boolean(kasaAcik && (await gocStokVar(db)));
  if (!acik) {
    return { stok_acik: false, depo_uyari_sayisi: 0, ambalaj_uyari_sayisi: 0 };
  }
  const hakTankGoc = ySatir
    ? Object.prototype.hasOwnProperty.call(ySatir, "varsayilan_hak_tank_id")
    : await gocHakTankVar(db);
  const [tanklar, ambalaj, bugunHakLt] = await Promise.all([
    tanklariHesapla(db, yaghaneId),
    ambalajDurumuHesapla(db, yaghaneId, ySatir),
    bugunHakYagiHesapla(db, yaghaneId, gun, gunBaslangic),
  ]);
  const depoUyari = tanklar.filter((t) => t.uyari).length;
  let ambUyari = 0;
  for (const kalem of Object.values(ambalaj.stok)) {
    if (kalem.uyari) {
      ambUyari++;
    }
  }
  const alan = {
    stok_acik: true,
    depo_uyari_sayisi: depoUyari,
    ambalaj_uyari_sayisi: ambUyari,
    bugun_hak_yag_lt: bugunHakLt,
  };
  if (hakTankGoc) {
    let varsayilan = null;
    if (ySatir && Object.prototype.hasOwnProperty.call(ySatir, "varsayilan_hak_tank_id")) {
      varsayilan = bosIse(ySatir.varsayilan_hak_tank_id) ? null : Number(ySatir.varsayilan_hak_tank_id);
    } else {
      const yr = await db.prepare("SELECT varsayilan_hak_tank_id FROM yaghane WHERE id = ?").bind(yaghaneId).first();
      varsayilan = yr && !bosIse(yr.varsayilan_hak_tank_id) ? Number(yr.varsayilan_hak_tank_id) : null;
    }
    alan.varsayilan_hak_tank_id = varsayilan;
  }
  return alan;
}

/** GET /api/yaghane/gun yanıtına ayar.stok_acik ve stok_uyari sayısını ekler (0 satır silme sarmalayıcısı). */
export async function stokGunYaniti(request, env, simdi, bakimGunYanitiFn, gunListesi, oturumGerekli, json) {
  const res = await bakimGunYanitiFn(request, env, simdi, gunListesi, oturumGerekli, json);
  if (res.status !== 200) {
    return res;
  }
  const o = await oturumGerekli(request, env, simdi);
  const body = await res.json();
  Object.assign(body.ayar, await stokGunAlani(env.DB, o.yaghane_id, Boolean(body.ayar && body.ayar.kasa_acik)));
  const cerez = res.headers.get("Set-Cookie");
  return json(body, 200, cerez ? { "Set-Cookie": cerez } : {});
}

// ---------------------------------------------------------------- Teslim ve 30 dk geri alma entegrasyonu

async function otomatikTankBulVeyaAc(db, yaghaneId, tur, istenenId, Hata) {
  let varsayilanHakId = null;
  if (tur === "HAK" && (await gocHakTankVar(db))) {
    const yr = await db.prepare("SELECT varsayilan_hak_tank_id FROM yaghane WHERE id = ?").bind(yaghaneId).first();
    if (yr && !bosIse(yr.varsayilan_hak_tank_id)) {
      varsayilanHakId = Number(yr.varsayilan_hak_tank_id);
    }
  }
  if (istenenId !== undefined && istenenId !== null) {
    const tid = tamSayi(istenenId, 1, Number.MAX_SAFE_INTEGER);
    if (tid === null) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Tank kimliği geçersiz.");
    }
    const secili = await db.prepare("SELECT id, tur, aktif FROM tank WHERE id = ? AND yaghane_id = ?")
      .bind(tid, yaghaneId)
      .first();
    const turUygun = secili && (secili.tur === tur || (tur === "HAK" && varsayilanHakId === tid && secili.tur !== "EMANET"));
    if (!secili || !turUygun || Number(secili.aktif) !== 1) {
      throw new Hata(409, "TANK_UYGUN_DEGIL", "Seçilen tank bu işlem için aktif değil.");
    }
    return Number(secili.id);
  }
  const mevcut = await db.prepare(
    "SELECT id FROM tank WHERE yaghane_id = ? AND tur = ? AND aktif = 1 ORDER BY id ASC LIMIT 1"
  ).bind(yaghaneId, tur).first();
  if (mevcut) {
    return Number(mevcut.id);
  }
  if (tur === "HAK" && varsayilanHakId !== null) {
    const varsayilan = await db.prepare(
      "SELECT id FROM tank WHERE id = ? AND yaghane_id = ? AND aktif = 1 AND tur != 'EMANET'"
    ).bind(varsayilanHakId, yaghaneId).first();
    if (varsayilan) {
      return Number(varsayilan.id);
    }
  }
  const hicVar = await db.prepare("SELECT 1 AS x FROM tank WHERE yaghane_id = ? AND tur = ? LIMIT 1")
    .bind(yaghaneId, tur)
    .first();
  if (hicVar) {
    throw new Hata(409, "PASIF_TANK", tur + " türünde aktif tank yok; Yağ deposu ekranından tankı aktifleştirin.");
  }
  const varsayilanAd = tur === "HAK" ? "Hak tankı" : "Emanet tankı";
  const ekle = await db.prepare(
    "INSERT INTO tank (yaghane_id, ad, tur, kapasite_lt, aktif) VALUES (?, ?, ?, ?, 1)"
  ).bind(yaghaneId, varsayilanAd, tur, VARSAYILAN_KAPASITE_LT).run();
  const yeniId = Number(ekle.meta.last_row_id);
  if (await stokOzetiHazir(db)) {
    await db
      .prepare("INSERT OR IGNORE INTO tank_bakiye (yaghane_id, tank_id, net_lt) VALUES (?, ?, 0)")
      .bind(yaghaneId, yeniId)
      .run();
  }
  return yeniId;
}

/**
 * Teslim (teslimKasali) sırasında hak yağı, emanet yağ ve teneke/bidon çıkış sorgularını aynı db.batch için hazırlar.
 * goc-stok.sql yoksa ya da istemci stok alanı göndermediyse boş döner (mevcut davranışı hiç bozmaz).
 */
export async function teslimStokHazirla(db, o, siraId, ureticiId, veri, digerOplar, simdi, Hata) {
  if (!(await gocStokVar(db)) || veri.stok === undefined || veri.stok === null) {
    return { aktif: false, sorgular: [], sayi: 0 };
  }
  if (typeof veri.stok !== "object" || Array.isArray(veri.stok)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Teslim stok bilgisi geçersiz.");
  }
  const st = veri.stok;
  gizlilikDenetle(st, Hata);
  const teslimOp = opOku(veri.op_id, Hata);
  const gorulen = new Set(digerOplar || []);
  const opSec = (ozel, ek) => {
    const aday = ozel !== undefined && ozel !== null ? opOku(ozel, Hata) : opOku(teslimOp.slice(0, 36) + ek, Hata);
    if (gorulen.has(aday)) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Stok işlem kimliği çakıştı.");
    }
    gorulen.add(aday);
    return aday;
  };
  const hakLt = st.hak_lt === undefined || st.hak_lt === null || st.hak_lt === 0 ? 0 : sayi(st.hak_lt, 0.01, LITRE_EN_COK);
  const emanetLt = st.emanet_lt === undefined || st.emanet_lt === null || st.emanet_lt === 0 ? 0 : sayi(st.emanet_lt, 0.01, LITRE_EN_COK);
  const teneke16 = st.teneke16 === undefined || st.teneke16 === null || st.teneke16 === 0 ? 0 : tamSayi(st.teneke16, 1, ADET_EN_COK);
  const bidon5 = st.bidon5 === undefined || st.bidon5 === null || st.bidon5 === 0 ? 0 : tamSayi(st.bidon5, 1, ADET_EN_COK);
  const bidonYesil = st.bidon_yesil === undefined || st.bidon_yesil === null || st.bidon_yesil === 0 ? 0 : tamSayi(st.bidon_yesil, 1, ADET_EN_COK);
  if (hakLt === null || emanetLt === null || teneke16 === null || bidon5 === null || bidonYesil === null) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Teslim stok miktarları geçersiz.");
  }
  // api.mjs teslim batch'i tamamlanana kadar anın negatifini tutar.
  const teslimSarti = "EXISTS (SELECT 1 FROM sira WHERE id = ? AND yaghane_id = ? AND teslim = -?)";
  const hazir = await stokOzetiHazir(db);
  const sorgular = [];
  let hareketSayisi = 0;
  if (hakLt > 0) {
    const op = opSec(st.hak_op_id, "-sh");
    if (await db.prepare("SELECT 1 AS x FROM stok_hareket WHERE op_id = ?").bind(op).first()) {
      throw new Hata(409, "CAKISMA", "Bu hak yağı hareketi daha önce yazılmış; teslim uygulanmadı.");
    }
    const tankId = await otomatikTankBulVeyaAc(db, o.yaghane_id, "HAK", st.hak_tank_id, Hata);
    const aciklama = veriOku(st.hak_aciklama_sifreli, false, Hata);
    const netHak = yuvarla2(hakLt);
    sorgular.push(
      db.prepare(
        "INSERT INTO stok_hareket (yaghane_id, tank_id, zaman, lt, yon, sira_id, uretici_id, aciklama_sifreli, op_id, silindi) " +
          "SELECT ?, ?, ?, ?, 'GIRIS', ?, ?, ?, ?, 0 WHERE " + teslimSarti
      ).bind(o.yaghane_id, tankId, simdi, netHak, siraId, ureticiId, aciklama, op, siraId, o.yaghane_id, simdi)
    );
    if (hazir) {
      sorgular.push(
        db
          .prepare(
            "INSERT INTO tank_bakiye (yaghane_id, tank_id, net_lt) SELECT ?, ?, ? WHERE " +
              teslimSarti +
              " ON CONFLICT(yaghane_id, tank_id) DO UPDATE SET net_lt = net_lt + excluded.net_lt"
          )
          .bind(o.yaghane_id, tankId, netHak, siraId, o.yaghane_id, simdi)
      );
    }
    hareketSayisi++;
  }
  if (emanetLt > 0) {
    const op = opSec(st.emanet_op_id, "-se");
    if (await db.prepare("SELECT 1 AS x FROM stok_hareket WHERE op_id = ?").bind(op).first()) {
      throw new Hata(409, "CAKISMA", "Bu emanet hareketi daha önce yazılmış; teslim uygulanmadı.");
    }
    const tankId = await otomatikTankBulVeyaAc(db, o.yaghane_id, "EMANET", st.emanet_tank_id, Hata);
    const aciklama = veriOku(st.emanet_aciklama_sifreli, false, Hata);
    const netEmanet = yuvarla2(emanetLt);
    sorgular.push(
      db.prepare(
        "INSERT INTO stok_hareket (yaghane_id, tank_id, zaman, lt, yon, sira_id, uretici_id, aciklama_sifreli, op_id, silindi) " +
          "SELECT ?, ?, ?, ?, 'GIRIS', ?, ?, ?, ?, 0 WHERE " + teslimSarti
      ).bind(o.yaghane_id, tankId, simdi, netEmanet, siraId, ureticiId, aciklama, op, siraId, o.yaghane_id, simdi)
    );
    if (hazir) {
      sorgular.push(
        db
          .prepare(
            "INSERT INTO tank_bakiye (yaghane_id, tank_id, net_lt) SELECT ?, ?, ? WHERE " +
              teslimSarti +
              " ON CONFLICT(yaghane_id, tank_id) DO UPDATE SET net_lt = net_lt + excluded.net_lt"
          )
          .bind(o.yaghane_id, tankId, netEmanet, siraId, o.yaghane_id, simdi)
      );
    }
    hareketSayisi++;
  }
  const ambalajKalemleri = [
    ["TENEKE16", teneke16, st.teneke16_op_id, "-at", st.teneke16_aciklama_sifreli],
    ["BIDON5", bidon5, st.bidon5_op_id, "-ab", st.bidon5_aciklama_sifreli],
  ];
  if (bidonYesil > 0 && (await gocStokYesilVar(db))) {
    ambalajKalemleri.push(["BIDON_YESIL", bidonYesil, st.bidon_yesil_op_id, "-ay", st.bidon_yesil_aciklama_sifreli]);
  }
  if (st.bidonlar!==undefined && await gocBidonVar(db)) {
    if (!Array.isArray(st.bidonlar) || teneke16 || bidon5 || bidonYesil) {
      throw new Hata(400,"GECERSIZ_ISTEK","Kap listesi geçersiz.");
    }
    const ids = new Set();
    for (const b of st.bidonlar) {
      const t = await turBul(db,o.yaghane_id,b?.tur_id??0,Hata);
      if (ids.has(t.id) || !Number.isInteger(b.adet) || b.adet<1 || b.adet>ADET_EN_COK) {
        throw new Hata(400,"GECERSIZ_ISTEK","Kap adedi geçersiz.");
      }
      ids.add(t.id);
      if ((!t.aktif || t.fiyat_kurus==null) && !await db.prepare("SELECT 1 FROM sira_bidon WHERE sira_id=? AND tur_id=? AND fabrika>=?").bind(siraId,t.id,b.adet).first()) {
        throw new Hata(409,"GECERSIZ_ISTEK","Bu kap satışa kapalı.");
      }
      const op = teslimOp.slice(0,30)+"-k"+t.id;
      ambalajKalemleri.push([t.eski_tur || "DIGER",b.adet,op,"",null,t.eski_tur?null:t.id]);
    }
  }
  for (const [tur, adet, ozelOp, ek, hamAciklama, turId] of ambalajKalemleri) {
    if (!(adet > 0)) {
      continue;
    }
    const op = opSec(ozelOp, ek);
    if (await db.prepare("SELECT 1 AS x FROM ambalaj_hareket WHERE op_id = ?").bind(op).first()) {
      throw new Hata(409, "CAKISMA", "Bu ambalaj hareketi daha önce yazılmış; teslim uygulanmadı.");
    }
    const aciklama = veriOku(hamAciklama, false, Hata);
    const key = turId ? "K"+turId : tur;
    if (turId) {
      sorgular.push(db.prepare("INSERT INTO ambalaj_hareket(yaghane_id,tur,tur_id,adet,yon,sira_id,zaman,op_id) "+
        "SELECT ?,'DIGER',?,?,'CIKIS',?,?,? WHERE "+teslimSarti)
        .bind(o.yaghane_id,turId,adet,siraId,simdi,op,siraId,o.yaghane_id,simdi));
    } else sorgular.push(
      db.prepare(
        "INSERT INTO ambalaj_hareket (yaghane_id, tur, adet, yon, sira_id, aciklama_sifreli, zaman, op_id, silindi) " +
          "SELECT ?, ?, ?, 'CIKIS', ?, ?, ?, ?, 0 WHERE " + teslimSarti
      ).bind(o.yaghane_id, tur, adet, siraId, aciklama, simdi, op, siraId, o.yaghane_id, simdi)
    );
    if (hazir) {
      sorgular.push(
        db
          .prepare(
            "INSERT INTO ambalaj_bakiye (yaghane_id, tur, giris, cikis) SELECT ?, ?, 0, ? WHERE " +
              teslimSarti +
              " ON CONFLICT(yaghane_id, tur) DO UPDATE SET cikis = cikis + excluded.cikis"
          )
          .bind(o.yaghane_id, key, adet, siraId, o.yaghane_id, simdi)
      );
    }
    hareketSayisi++;
  }
  return { aktif: true, sorgular, sayi: hareketSayisi };
}

export async function teslimStokSonrasi(db, o, simdi, stokPlan, yazilanOlaylar, sonuc) {
  if (!stokPlan || !stokPlan.aktif) {
    return;
  }
  sonuc.stok = stokPlan.sayi;
  if (stokPlan.sayi > 0) {
    const uyariSayisi = await stokEsikDenetle(db, o.yaghane_id, o.gun_baslangic, simdi);
    if (uyariSayisi > 0) {
      yazilanOlaylar.push("STOK_UYARI");
    }
  }
}

/**
 * 30 dk içindeki teslimi geri alma (teslimGeriAlKasali): o teslimle yazılan stok ve ambalaj hareketlerini aynı
 * db.batch içinde silindi = 1 yapar. Emanet yağı bu arada çıkış yapılmışsa bakiye eksiye düşmesin diye 409 döner.
 */
export async function teslimGeriAlStokSorgulari(db, o, siraId, teslimAni, Hata) {
  if (!(await gocStokVar(db))) {
    return [];
  }
  const emanetSatirlari = await db.prepare(
    "SELECT h.uretici_id, h.tank_id, SUM(h.lt) AS lt FROM stok_hareket h " +
      "JOIN tank t ON t.id = h.tank_id AND t.yaghane_id = h.yaghane_id " +
      "WHERE h.yaghane_id = ? AND h.sira_id = ? AND h.zaman = ? AND h.silindi = 0 AND h.yon = 'GIRIS' AND t.tur = 'EMANET' " +
      "GROUP BY h.uretici_id, h.tank_id"
  ).bind(o.yaghane_id, siraId, teslimAni).all();
  for (const e of emanetSatirlari.results || []) {
    if (bosIse(e.uretici_id)) {
      continue;
    }
    const mevcut = await ureticiEmanetBakiyesi(db, o.yaghane_id, e.uretici_id, e.tank_id);
    if (mevcut + 0.005 < Number(e.lt)) {
      throw new Hata(409, "EMANET_TESLIM_EDILMIS", "Bu teslimin emanet yağı çıkış yapılmış; teslim geri alınamaz.");
    }
  }
  const kosul = " AND EXISTS (SELECT 1 FROM sira WHERE id = ? AND yaghane_id = ? AND teslim IS NULL)";
  const sorgular = [];
  if (await stokOzetiHazir(db)) {
    const tablo = await gocBidonVar(db) ? "bidon_hareket" : "ambalaj_hareket";
    const [etkilenenTankR, etkilenenAmbR] = await Promise.all([
      db
        .prepare("SELECT DISTINCT tank_id FROM stok_hareket WHERE yaghane_id = ? AND sira_id = ? AND zaman = ? AND silindi = 0")
        .bind(o.yaghane_id, siraId, teslimAni)
        .all(),
      db
        .prepare("SELECT DISTINCT tur FROM " + tablo + " WHERE yaghane_id = ? AND sira_id = ? AND zaman = ? AND silindi = 0")
        .bind(o.yaghane_id, siraId, teslimAni)
        .all(),
    ]);
    for (const row of etkilenenTankR.results || []) {
      const tid = Number(row.tank_id);
      sorgular.push(
        db
          .prepare(
            "UPDATE tank_bakiye SET net_lt = net_lt - COALESCE((" +
              "SELECT SUM(CASE WHEN yon = 'GIRIS' THEN lt ELSE -lt END) FROM stok_hareket " +
              "WHERE yaghane_id = ? AND tank_id = ? AND sira_id = ? AND zaman = ? AND silindi = 0" +
              "), 0) WHERE yaghane_id = ? AND tank_id = ?" + kosul
          )
          .bind(o.yaghane_id, tid, siraId, teslimAni, o.yaghane_id, tid, siraId, o.yaghane_id)
      );
    }
    for (const row of etkilenenAmbR.results || []) {
      const tur = row.tur;
      sorgular.push(
        db
          .prepare(
            "UPDATE ambalaj_bakiye SET " +
              "giris = MAX(0, giris - COALESCE((SELECT SUM(CASE WHEN yon = 'GIRIS' THEN adet ELSE 0 END) FROM " + tablo + " WHERE yaghane_id = ? AND tur = ? AND sira_id = ? AND zaman = ? AND silindi = 0), 0)), " +
              "cikis = MAX(0, cikis - COALESCE((SELECT SUM(CASE WHEN yon = 'CIKIS' THEN adet ELSE 0 END) FROM " + tablo + " WHERE yaghane_id = ? AND tur = ? AND sira_id = ? AND zaman = ? AND silindi = 0), 0)) " +
              "WHERE yaghane_id = ? AND tur = ?" + kosul
          )
          .bind(o.yaghane_id, tur, siraId, teslimAni, o.yaghane_id, tur, siraId, teslimAni, o.yaghane_id, tur, siraId, o.yaghane_id)
      );
    }
  }
  sorgular.push(
    db.prepare(
      "UPDATE stok_hareket SET silindi = 1 WHERE yaghane_id = ? AND sira_id = ? AND zaman = ? AND silindi = 0" + kosul
    ).bind(o.yaghane_id, siraId, teslimAni, siraId, o.yaghane_id),
    db.prepare(
      "UPDATE ambalaj_hareket SET silindi = 1 WHERE yaghane_id = ? AND sira_id = ? AND zaman = ? AND silindi = 0" + kosul
    ).bind(o.yaghane_id, siraId, teslimAni, siraId, o.yaghane_id)
  );
  return sorgular;
}

// ---------------------------------------------------------------- HTTP uçları (/depo, /ambalaj, /pirina)

async function stokOturumu(request, env, simdi, yazma, y) {
  const o = await y.oturumGerekli(request, env, simdi);
  y.ofisGerekli(o);
  await gocStokGerekli(env.DB, y.Hata);
  if (yazma) {
    await y.kasaAcikGerekli(env.DB, o.yaghane_id);
  }
  return o;
}

const STOK_HAREKET_TABAN =
  "SELECT h.id, h.yaghane_id, h.tank_id, t.ad AS tank_ad, t.tur AS tank_tur, h.zaman, h.lt, h.yon, " +
  "h.sira_id, s.sira_no, h.uretici_id, h.aciklama_sifreli, h.op_id, h.silindi " +
  "FROM stok_hareket h " +
  "LEFT JOIN tank t ON t.id = h.tank_id AND t.yaghane_id = h.yaghane_id " +
  "LEFT JOIN sira s ON s.id = h.sira_id AND s.yaghane_id = h.yaghane_id";

function stokHareketSatiri(r) {
  return {
    id: r.id,
    tank_id: r.tank_id,
    tank_ad: r.tank_ad || null,
    tank_tur: r.tank_tur || null,
    zaman: r.zaman,
    lt: yuvarla2(Number(r.lt)),
    yon: r.yon,
    sira_id: bosIse(r.sira_id) ? null : r.sira_id,
    sira_no: bosIse(r.sira_no) ? null : r.sira_no,
    uretici_id: bosIse(r.uretici_id) ? null : r.uretici_id,
    aciklama_sifreli: r.aciklama_sifreli || null,
    op_id: r.op_id || null,
    silindi: Number(r.silindi) === 1 ? 1 : 0,
  };
}

async function depoGetir(request, env, simdi, y) {
  const o = await stokOturumu(request, env, simdi, false, y);
  const url = new URL(request.url);
  const limit = sorguSayisi(url, "limit", HAREKET_LIMIT_VARSAYILAN, 1, HAREKET_LIMIT_EN_COK, y.Hata);
  const tankFiltre = sorguSayisi(url, "tank_id", 0, 1, Number.MAX_SAFE_INTEGER, y.Hata);
  const bas = sorguGunu(url, "bas", y.Hata);
  const son = sorguGunu(url, "son", y.Hata);
  if (bas !== null && son !== null && bas > son) {
    throw new y.Hata(400, "GECERSIZ_ISTEK", "Başlangıç tarihi bitiş tarihinden sonra olamaz.");
  }
  const artimli = url.searchParams.has("sonra");
  const sonra = artimli ? sorguSayisi(url, "sonra", 0, 0, Number.MAX_SAFE_INTEGER, y.Hata) : 0;
  const kasaAcik = await kasaAcikMi(env.DB, o.yaghane_id);
  const tanklar = await tanklariHesapla(env.DB, o.yaghane_id);
  const { emanetler, emanet_toplam_lt } = await emanetleriHesapla(env.DB, o.yaghane_id);
  let sql = STOK_HAREKET_TABAN + " WHERE h.yaghane_id = ?";
  const bag = [o.yaghane_id];
  if (tankFiltre > 0) {
    sql += " AND h.tank_id = ?";
    bag.push(tankFiltre);
  }
  if (bas !== null) {
    sql += " AND h.zaman >= ?";
    bag.push(gunBasiMs(bas, o.gun_baslangic));
  }
  if (son !== null) {
    sql += " AND h.zaman < ?";
    bag.push(gunBasiMs(sonrakiGun(son), o.gun_baslangic));
  }
  if (artimli) {
    sql += " AND h.id > ? ORDER BY h.id ASC LIMIT ?";
    bag.push(sonra, limit);
  } else {
    sql += " ORDER BY h.zaman DESC, h.id DESC LIMIT ?";
    bag.push(limit);
  }
  const hr = await env.DB.prepare(sql).bind(...bag).all();
  return y.json({
    kasa_acik: kasaAcik,
    tanklar,
    emanetler,
    emanet_toplam_lt,
    hareketler: (hr.results || []).map(stokHareketSatiri),
  });
}

function tankAdiOku(deger, Hata) {
  const ad = String(deger || "").replace(/\s+/g, " ").trim();
  if (!ad || ad.length > AD_EN_COK) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Tank adı 1 ile 60 karakter arasında olmalı.");
  }
  return ad;
}

function tankTuruOku(deger, Hata) {
  if (!TANK_TURLERI.includes(deger)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Tank türü HAK, ALIM, EMANET ya da DIGER olmalı.");
  }
  return deger;
}

async function tankEkle(env, o, veri, y) {
  const ad = tankAdiOku(veri.ad, y.Hata);
  const tur = tankTuruOku(veri.tur, y.Hata);
  const kapasite = sayi(veri.kapasite_lt, 0.1, KAPASITE_EN_COK);
  if (kapasite === null) {
    throw new y.Hata(400, "GECERSIZ_ISTEK", "Tank kapasitesi 0'dan büyük geçerli bir litre olmalı.");
  }
  const aktif = veri.aktif === undefined ? 1 : ikiliOku(veri.aktif);
  if (aktif === null) {
    throw new y.Hata(400, "GECERSIZ_ISTEK", "aktif 0 ya da 1 olmalı.");
  }
  const r = await env.DB.prepare(
    "INSERT INTO tank (yaghane_id, ad, tur, kapasite_lt, aktif) VALUES (?, ?, ?, ?, ?)"
  ).bind(o.yaghane_id, ad, tur, yuvarla2(kapasite), aktif).run();
  const id = Number(r.meta.last_row_id);
  if (await stokOzetiHazir(env.DB)) {
    const surumSorgu = await veriSurumSorgusu(env.DB, o.yaghane_id);
    const toplu = [
      env.DB.prepare("INSERT OR IGNORE INTO tank_bakiye (yaghane_id, tank_id, net_lt) VALUES (?, ?, 0)").bind(o.yaghane_id, id),
    ];
    if (surumSorgu) {
      toplu.push(surumSorgu);
    }
    await env.DB.batch(toplu);
  }
  const tanklar = await tanklariHesapla(env.DB, o.yaghane_id);
  return y.json({ tank: tanklar.find((t) => t.id === id) || null }, 201);
}

async function tankDuzenle(env, o, veri, simdi, ctx, y) {
  const id = tamSayi(veri.id, 1, Number.MAX_SAFE_INTEGER);
  if (id === null) {
    throw new y.Hata(400, "GECERSIZ_ISTEK", "Tank kimliği gerekli.");
  }
  const mevcut = await env.DB.prepare("SELECT id, ad, tur, kapasite_lt, aktif FROM tank WHERE id = ? AND yaghane_id = ?")
    .bind(id, o.yaghane_id)
    .first();
  if (!mevcut) {
    throw new y.Hata(404, "YOK", "Tank bulunamadı.");
  }
  const ad = veri.ad === undefined ? mevcut.ad : tankAdiOku(veri.ad, y.Hata);
  const tur = veri.tur === undefined ? mevcut.tur : tankTuruOku(veri.tur, y.Hata);
  const kapasite = veri.kapasite_lt === undefined ? Number(mevcut.kapasite_lt) : sayi(veri.kapasite_lt, 0.1, KAPASITE_EN_COK);
  if (kapasite === null) {
    throw new y.Hata(400, "GECERSIZ_ISTEK", "Tank kapasitesi geçersiz.");
  }
  const aktif = veri.aktif === undefined ? Number(mevcut.aktif) : ikiliOku(veri.aktif);
  if (aktif === null) {
    throw new y.Hata(400, "GECERSIZ_ISTEK", "aktif 0 ya da 1 olmalı.");
  }
  await env.DB.prepare("UPDATE tank SET ad = ?, tur = ?, kapasite_lt = ?, aktif = ? WHERE id = ? AND yaghane_id = ?")
    .bind(ad, tur, yuvarla2(kapasite), aktif, id, o.yaghane_id)
    .run();
  await veriSurumArtir(env.DB, o.yaghane_id);
  const uyariSayisi = await stokEsikDenetle(env.DB, o.yaghane_id, o.gun_baslangic, simdi);
  if (uyariSayisi > 0) {
    y.patronIteleGuvenli(env, ctx, o.yaghane_id, simdi, "STOK_UYARI");
  }
  const tanklar = await tanklariHesapla(env.DB, o.yaghane_id);
  return y.json({ tank: tanklar.find((t) => t.id === id) || null });
}

async function depoHareketYaz(env, o, veri, simdi, ctx, y) {
  const op = opOku(veri.op_id, y.Hata);
  const once = await env.DB.prepare(STOK_HAREKET_TABAN + " WHERE h.op_id = ?").bind(op).first();
  if (once) {
    tekrarDenetle(once, o, y.Hata);
    return y.json({ hareket: stokHareketSatiri(once), tekrar: true });
  }
  const tankId = tamSayi(veri.tank_id, 1, Number.MAX_SAFE_INTEGER);
  if (tankId === null) {
    throw new y.Hata(400, "GECERSIZ_ISTEK", "Tank seçilmeli.");
  }
  if (!YONLER.includes(veri.yon)) {
    throw new y.Hata(400, "GECERSIZ_ISTEK", "Yön GIRIS ya da CIKIS olmalı.");
  }
  const lt = sayi(veri.lt, 0.01, LITRE_EN_COK);
  if (lt === null) {
    throw new y.Hata(400, "GECERSIZ_ISTEK", "Litre 0'dan büyük bir sayı olmalı.");
  }
  const aciklama = veriOku(veri.aciklama_sifreli, true, y.Hata);
  const tanklar = await tanklariHesapla(env.DB, o.yaghane_id);
  const tank = tanklar.find((t) => t.id === tankId);
  if (!tank) {
    throw new y.Hata(404, "YOK", "Tank bulunamadı.");
  }
  if (tank.aktif !== 1) {
    throw new y.Hata(409, "PASIF_TANK", "Pasif tanka hareket yazılamaz.");
  }
  let ureticiId = null;
  if (veri.uretici_id !== undefined && veri.uretici_id !== null) {
    ureticiId = tamSayi(veri.uretici_id, 1, Number.MAX_SAFE_INTEGER);
    if (ureticiId === null) {
      throw new y.Hata(400, "GECERSIZ_ISTEK", "Üretici kimliği geçersiz.");
    }
    if (!(await ureticiVarMi(env.DB, o.yaghane_id, ureticiId))) {
      throw new y.Hata(404, "YOK", "Üretici bulunamadı.");
    }
  }
  if (veri.yon === "CIKIS") {
    if (tank.tur === "EMANET" && ureticiId !== null) {
      const bakiye = await ureticiEmanetBakiyesi(env.DB, o.yaghane_id, ureticiId, null);
      if (lt > bakiye + 0.005) {
        throw new y.Hata(409, "YETERSIZ_EMANET", "Üreticinin bu kadar emanet yağı yok.");
      }
    }
    if (lt > tank.dolu_lt + 0.005) {
      throw new y.Hata(409, "YETERSIZ_STOK", "Tankta bu kadar yağ yok.");
    }
  }
  const hazir = await stokOzetiHazir(env.DB);
  const netLt = yuvarla2(lt);
  const sorgular = [
    env.DB.prepare(
      "INSERT INTO stok_hareket (yaghane_id, tank_id, zaman, lt, yon, sira_id, uretici_id, aciklama_sifreli, op_id, silindi) " +
        "VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, 0)"
    ).bind(o.yaghane_id, tankId, simdi, netLt, veri.yon, ureticiId, aciklama, op),
  ];
  if (hazir) {
    sorgular.push(tankBakiyeDeltaSorgusu(env.DB, o.yaghane_id, tankId, veri.yon === "GIRIS" ? netLt : -netLt));
  }
  if (veri.ambalaj && typeof veri.ambalaj === "object") {
    const t16 = veri.ambalaj.teneke16 ? tamSayi(veri.ambalaj.teneke16, 1, ADET_EN_COK) : 0;
    const b5 = veri.ambalaj.bidon5 ? tamSayi(veri.ambalaj.bidon5, 1, ADET_EN_COK) : 0;
    const by = veri.ambalaj.bidon_yesil ? tamSayi(veri.ambalaj.bidon_yesil, 1, ADET_EN_COK) : 0;
    if (t16 === null || b5 === null || by === null) {
      throw new y.Hata(400, "GECERSIZ_ISTEK", "Ambalaj adedi geçersiz.");
    }
    if (t16 > 0) {
      const aOp = opOku(op.slice(0, 36) + "-at", y.Hata);
      sorgular.push(
        env.DB.prepare(
          "INSERT INTO ambalaj_hareket (yaghane_id, tur, adet, yon, sira_id, aciklama_sifreli, zaman, op_id, silindi) " +
            "VALUES (?, 'TENEKE16', ?, 'CIKIS', NULL, ?, ?, ?, 0)"
        ).bind(o.yaghane_id, t16, veriOku(veri.ambalaj.teneke16_aciklama_sifreli, false, y.Hata), simdi, aOp)
      );
      if (hazir) {
        sorgular.push(ambalajBakiyeDeltaSorgusu(env.DB, o.yaghane_id, "TENEKE16", 0, t16));
      }
    }
    if (b5 > 0) {
      const bOp = opOku(op.slice(0, 36) + "-ab", y.Hata);
      sorgular.push(
        env.DB.prepare(
          "INSERT INTO ambalaj_hareket (yaghane_id, tur, adet, yon, sira_id, aciklama_sifreli, zaman, op_id, silindi) " +
            "VALUES (?, 'BIDON5', ?, 'CIKIS', NULL, ?, ?, ?, 0)"
        ).bind(o.yaghane_id, b5, veriOku(veri.ambalaj.bidon5_aciklama_sifreli, false, y.Hata), simdi, bOp)
      );
      if (hazir) {
        sorgular.push(ambalajBakiyeDeltaSorgusu(env.DB, o.yaghane_id, "BIDON5", 0, b5));
      }
    }
    if (by > 0 && (await gocStokYesilVar(env.DB))) {
      const yOp = opOku(op.slice(0, 36) + "-ay", y.Hata);
      sorgular.push(
        env.DB.prepare(
          "INSERT INTO ambalaj_hareket (yaghane_id, tur, adet, yon, sira_id, aciklama_sifreli, zaman, op_id, silindi) " +
            "VALUES (?, 'BIDON_YESIL', ?, 'CIKIS', NULL, ?, ?, ?, 0)"
        ).bind(o.yaghane_id, by, veriOku(veri.ambalaj.bidon_yesil_aciklama_sifreli, false, y.Hata), simdi, yOp)
      );
      if (hazir) {
        sorgular.push(ambalajBakiyeDeltaSorgusu(env.DB, o.yaghane_id, "BIDON_YESIL", 0, by));
      }
    }
  }
  const surumSorgu = await veriSurumSorgusu(env.DB, o.yaghane_id);
  if (surumSorgu) {
    sorgular.push(surumSorgu);
  }
  try {
    await env.DB.batch(sorgular);
  } catch (e) {
    if (!kisitHatasi(e)) {
      throw e;
    }
    const yarisan = await env.DB.prepare(STOK_HAREKET_TABAN + " WHERE h.op_id = ?").bind(op).first();
    if (yarisan) {
      tekrarDenetle(yarisan, o, y.Hata);
      return y.json({ hareket: stokHareketSatiri(yarisan), tekrar: true });
    }
    throw new y.Hata(409, "CAKISMA", "Stok hareketi çakıştı; işlem uygulanmadı.");
  }
  const uyariSayisi = await stokEsikDenetle(env.DB, o.yaghane_id, o.gun_baslangic, simdi);
  if (uyariSayisi > 0) {
    y.patronIteleGuvenli(env, ctx, o.yaghane_id, simdi, "STOK_UYARI");
  }
  await izOlayi2Yaz(env.DB, o, {
    simdi,
    kod: "DEPO_HAREKETI",
    islem: ureticiId !== null && tank.tur === "EMANET" ? "emanet" : "duzeltme",
    yeni: veri.yon === "GIRIS" ? netLt : -netLt,
  });
  const yeni = await env.DB.prepare(STOK_HAREKET_TABAN + " WHERE h.op_id = ?").bind(op).first();
  const guncelTanklar = await tanklariHesapla(env.DB, o.yaghane_id);
  const emanet = await emanetleriHesapla(env.DB, o.yaghane_id);
  return y.json({
    hareket: stokHareketSatiri(yeni),
    tank: guncelTanklar.find((t) => t.id === tankId) || null,
    emanetler: emanet.emanetler,
    emanet_toplam_lt: emanet.emanet_toplam_lt,
  }, 201);
}

async function depoYaz(request, env, simdi, ctx, y) {
  const o = await stokOturumu(request, env, simdi, true, y);
  const veri = await y.govdeOku(request);
  anahtarIziDenetle(request, o, veri, y.Hata);
  gizlilikDenetle(veri, y.Hata);
  const islem = veri.islem || "hareket";
  if (islem === "tank_ekle") {
    return await tankEkle(env, o, veri, y);
  }
  if (islem === "tank_duzenle") {
    return await tankDuzenle(env, o, veri, simdi, ctx, y);
  }
  if (islem === "hareket" || islem === "duzeltme" || islem === "emanet_cikis") {
    return await depoHareketYaz(env, o, veri, simdi, ctx, y);
  }
  throw new y.Hata(400, "GECERSIZ_ISTEK", "Geçersiz depo işlemi.");
}

async function ambTaban(db) {
  return await gocBidonVar(db) ? AMBALAJ_HAREKET_TABAN.replace("a.id,", "a.id,a.tur_id,") : AMBALAJ_HAREKET_TABAN;
}

const AMBALAJ_HAREKET_TABAN =
  "SELECT a.id, a.yaghane_id, a.tur, a.adet, a.yon, a.sira_id, s.sira_no, a.aciklama_sifreli, a.zaman, a.op_id, a.silindi " +
  "FROM ambalaj_hareket a LEFT JOIN sira s ON s.id = a.sira_id AND s.yaghane_id = a.yaghane_id";

function ambalajHareketSatiri(r) {
  return {
    tur_id:r.tur_id,
    id: r.id,
    tur: r.tur,
    adet: Number(r.adet),
    yon: r.yon,
    sira_id: bosIse(r.sira_id) ? null : r.sira_id,
    sira_no: bosIse(r.sira_no) ? null : r.sira_no,
    aciklama_sifreli: r.aciklama_sifreli || null,
    zaman: r.zaman,
    op_id: r.op_id || null,
    silindi: Number(r.silindi) === 1 ? 1 : 0,
  };
}

async function ambalajGetir(request, env, simdi, y) {
  const o = await stokOturumu(request, env, simdi, false, y);
  const url = new URL(request.url);
  const limit = sorguSayisi(url, "limit", HAREKET_LIMIT_VARSAYILAN, 1, HAREKET_LIMIT_EN_COK, y.Hata);
  const kasaAcik = await kasaAcikMi(env.DB, o.yaghane_id);
  const durum = await ambalajDurumuHesapla(env.DB, o.yaghane_id);
  const hr = await env.DB.prepare(await ambTaban(env.DB) + " WHERE a.yaghane_id = ? ORDER BY a.zaman DESC, a.id DESC LIMIT ?")
    .bind(o.yaghane_id, limit)
    .all();
  return y.json({
    kasa_acik: kasaAcik,
    bidonlar: durum.bidonlar,
    stok: durum.stok,
    esik: durum.esik,
    hareketler: (hr.results || []).map(ambalajHareketSatiri),
  });
}

async function ambalajEsikYaz(env, o, veri, simdi, ctx, y) {
  const yesilVar = await gocStokYesilVar(env.DB);
  if (veri.bidon_yesil_esik !== undefined && !yesilVar) {
    throw new y.Hata(503, "GOC_GEREKLI", GOC_STOK_YESIL);
  }
  const mevcut = await env.DB.prepare(
    yesilVar
      ? "SELECT teneke16_esik, bidon5_esik, bidon_yesil_esik FROM yaghane WHERE id = ?"
      : "SELECT teneke16_esik, bidon5_esik FROM yaghane WHERE id = ?"
  ).bind(o.yaghane_id).first();
  const tEsik = veri.teneke16_esik === undefined ? Number(mevcut.teneke16_esik) : tamSayi(veri.teneke16_esik, 0, ESIK_EN_COK);
  const bEsik = veri.bidon5_esik === undefined ? Number(mevcut.bidon5_esik) : tamSayi(veri.bidon5_esik, 0, ESIK_EN_COK);
  const yEsik = yesilVar
    ? (veri.bidon_yesil_esik === undefined ? Number(mevcut.bidon_yesil_esik) : tamSayi(veri.bidon_yesil_esik, 0, ESIK_EN_COK))
    : 10;
  if (tEsik === null || bEsik === null || yEsik === null) {
    throw new y.Hata(400, "GECERSIZ_ISTEK", "Eşik değeri 0 ile 100.000 arasında bir tam sayı olmalı.");
  }
  if (yesilVar) {
    await env.DB.prepare("UPDATE yaghane SET teneke16_esik = ?, bidon5_esik = ?, bidon_yesil_esik = ? WHERE id = ?")
      .bind(tEsik, bEsik, yEsik, o.yaghane_id)
      .run();
  } else {
    await env.DB.prepare("UPDATE yaghane SET teneke16_esik = ?, bidon5_esik = ? WHERE id = ?")
      .bind(tEsik, bEsik, o.yaghane_id)
      .run();
  }
  await veriSurumArtir(env.DB, o.yaghane_id);
  const uyariSayisi = await stokEsikDenetle(env.DB, o.yaghane_id, o.gun_baslangic, simdi);
  if (uyariSayisi > 0) {
    y.patronIteleGuvenli(env, ctx, o.yaghane_id, simdi, "STOK_UYARI");
  }
  const durum = await ambalajDurumuHesapla(env.DB, o.yaghane_id);
  return y.json({ esik: durum.esik, stok: durum.stok });
}

async function ambalajHareketYaz(env, o, veri, simdi, ctx, y) {
  const op = opOku(veri.op_id, y.Hata);
  const once = await env.DB.prepare(await ambTaban(env.DB) + " WHERE a.op_id = ?").bind(op).first();
  if (once) {
    tekrarDenetle(once, o, y.Hata);
    return y.json({ hareket: ambalajHareketSatiri(once), tekrar: true });
  }
  let turId = null;
  if (veri.tur_id!=null && await gocBidonVar(env.DB)) {
    const t = await turBul(env.DB,o.yaghane_id,veri.tur_id,y.Hata);
    veri.tur = t.eski_tur || "DIGER";
    if (!t.eski_tur) turId = t.id;
  }
  const kod = turId ? "K"+turId : veri.tur;
  if (!AMBALAJ_TURLERI.includes(veri.tur)) {
    throw new y.Hata(400, "GECERSIZ_ISTEK", "Ambalaj türü TENEKE16, BIDON5, BIDON_YESIL ya da DIGER olmalı.");
  }
  if (veri.tur === "BIDON_YESIL" && !(await gocStokYesilVar(env.DB))) {
    throw new y.Hata(503, "GOC_GEREKLI", GOC_STOK_YESIL);
  }
  const yon = veri.yon === undefined ? "GIRIS" : veri.yon;
  if (!YONLER.includes(yon)) {
    throw new y.Hata(400, "GECERSIZ_ISTEK", "Yön GIRIS ya da CIKIS olmalı.");
  }
  const adet = tamSayi(veri.adet, 1, ADET_EN_COK);
  if (adet === null) {
    throw new y.Hata(400, "GECERSIZ_ISTEK", "Adet pozitif bir tam sayı olmalı.");
  }
  const aciklama = veriOku(veri.aciklama_sifreli, yon === "CIKIS", y.Hata);
  if (yon === "CIKIS") {
    const durum = await ambalajDurumuHesapla(env.DB, o.yaghane_id);
    if (adet > durum.stok[kod].mevcut) {
      throw new y.Hata(409, "YETERSIZ_STOK", "Mevcut ambalaj stoğu yetersiz.");
    }
  }
  const hazir = await stokOzetiHazir(env.DB);
  try {
    const sorgular = [
      env.DB.prepare(
        "INSERT INTO ambalaj_hareket (yaghane_id, tur, adet, yon, sira_id, aciklama_sifreli, zaman, op_id, silindi) " +
          "VALUES (?, ?, ?, ?, NULL, ?, ?, ?, 0)"
      ).bind(o.yaghane_id, veri.tur, adet, yon, aciklama, simdi, op),
    ];
    if (turId) {
      sorgular[0] = env.DB.prepare("INSERT INTO ambalaj_hareket(yaghane_id,tur,tur_id,adet,yon,aciklama_sifreli,zaman,op_id) "+
        "VALUES(?,'DIGER',?,?,?,?,?,?)").bind(o.yaghane_id,turId,adet,yon,aciklama,simdi,op);
    }
    if (hazir) {
      sorgular.push(
        ambalajBakiyeDeltaSorgusu(env.DB, o.yaghane_id, kod, yon === "GIRIS" ? adet : 0, yon === "CIKIS" ? adet : 0)
      );
      const surumSorgu = await veriSurumSorgusu(env.DB, o.yaghane_id);
      if (surumSorgu) {
        sorgular.push(surumSorgu);
      }
      await env.DB.batch(sorgular);
    } else {
      await sorgular[0].run();
    }
  } catch (e) {
    if (!kisitHatasi(e)) {
      throw e;
    }
    const yarisan = await env.DB.prepare(await ambTaban(env.DB) + " WHERE a.op_id = ?").bind(op).first();
    if (yarisan) {
      tekrarDenetle(yarisan, o, y.Hata);
      return y.json({ hareket: ambalajHareketSatiri(yarisan), tekrar: true });
    }
    throw new y.Hata(409, "CAKISMA", "Ambalaj hareketi çakıştı; işlem uygulanmadı.");
  }
  const uyariSayisi = await stokEsikDenetle(env.DB, o.yaghane_id, o.gun_baslangic, simdi);
  if (uyariSayisi > 0) {
    y.patronIteleGuvenli(env, ctx, o.yaghane_id, simdi, "STOK_UYARI");
  }
  await izOlayi2Yaz(env.DB, o, {
    simdi,
    kod: "AMBALAJ_HAREKETI",
    islem: { TENEKE16: "teneke", BIDON5: "bidon", BIDON_YESIL: "yesil_bidon" }[veri.tur] || "diger",
    yeni: yon === "GIRIS" ? adet : -adet,
  });
  const yeni = await env.DB.prepare(await ambTaban(env.DB) + " WHERE a.op_id = ?").bind(op).first();
  const guncel = await ambalajDurumuHesapla(env.DB, o.yaghane_id);
  return y.json({ hareket: ambalajHareketSatiri(yeni), stok: guncel.stok, esik: guncel.esik }, 201);
}

async function ambalajYaz(request, env, simdi, ctx, y) {
  const o = await stokOturumu(request, env, simdi, true, y);
  const veri = await y.govdeOku(request);
  anahtarIziDenetle(request, o, veri, y.Hata);
  gizlilikDenetle(veri, y.Hata);
  const islem = veri.islem || "hareket";
  if (islem === "esik") {
    if (await gocBidonVar(env.DB)) await yonetimGerekli(env.DB,o,y.Hata);
    return await ambalajEsikYaz(env, o, veri, simdi, ctx, y);
  }
  if (islem === "hareket" || islem === "alim" || islem === "duzeltme") {
    return await ambalajHareketYaz(env, o, veri, simdi, ctx, y);
  }
  throw new y.Hata(400, "GECERSIZ_ISTEK", "Geçersiz ambalaj işlemi.");
}

async function pirinaGetir(request, env, simdi, y) {
  const o = await stokOturumu(request, env, simdi, false, y);
  const url = new URL(request.url);
  const limit = sorguSayisi(url, "limit", PIRINA_LIMIT_VARSAYILAN, 1, PIRINA_LIMIT_EN_COK, y.Hata);
  const bas = sorguGunu(url, "bas", y.Hata);
  const son = sorguGunu(url, "son", y.Hata);
  if (bas !== null && son !== null && bas > son) {
    throw new y.Hata(400, "GECERSIZ_ISTEK", "Başlangıç tarihi bitiş tarihinden sonra olamaz.");
  }
  const kasaAcik = await kasaAcikMi(env.DB, o.yaghane_id);
  const bugun = yaghaneGunu(simdi, o.gun_baslangic);
  let gunSql = "SELECT gun, ton FROM pirina WHERE yaghane_id = ?";
  const gunBag = [o.yaghane_id];
  if (bas !== null) {
    gunSql += " AND gun >= ?";
    gunBag.push(bas);
  }
  if (son !== null) {
    gunSql += " AND gun <= ?";
    gunBag.push(son);
  }
  gunSql += " ORDER BY gun DESC LIMIT ?";
  gunBag.push(limit);
  const gr = await env.DB.prepare(gunSql).bind(...gunBag).all();
  const tr = await env.DB.prepare("SELECT COALESCE(SUM(ton), 0) AS toplam FROM pirina WHERE yaghane_id = ?")
    .bind(o.yaghane_id)
    .first();
  const br = await env.DB.prepare("SELECT ton FROM pirina WHERE yaghane_id = ? AND gun = ?")
    .bind(o.yaghane_id, bugun)
    .first();
  const gunler = (gr.results || []).map((x) => ({ gun: x.gun, ton: yuvarla2(Number(x.ton)) }));
  return y.json({
    kasa_acik: kasaAcik,
    bugun,
    bugun_ton: br ? yuvarla2(Number(br.ton)) : 0,
    toplam_ton: yuvarla2(Number(tr && tr.toplam) || 0),
    gunler,
  });
}

async function pirinaYaz(request, env, simdi, y) {
  const o = await stokOturumu(request, env, simdi, true, y);
  const veri = await y.govdeOku(request);
  gizlilikDenetle(veri, y.Hata);
  const bugun = yaghaneGunu(simdi, o.gun_baslangic);
  const gun = veri.gun === undefined || veri.gun === null || veri.gun === "" ? bugun : gunOku(veri.gun, y.Hata);
  if (gun > bugun) {
    throw new y.Hata(400, "GECERSIZ_ISTEK", "İleri bir güne pirina yazılamaz.");
  }
  const ton = sayi(veri.ton, 0, TON_EN_COK);
  if (ton === null) {
    throw new y.Hata(400, "GECERSIZ_ISTEK", "Pirina miktarı 0 veya daha büyük bir ton değeri olmalı.");
  }
  const temizTon = yuvarla2(ton);
  const onceki = await env.DB.prepare("SELECT ton FROM pirina WHERE yaghane_id = ? AND gun = ?").bind(o.yaghane_id, gun).first();
  await env.DB.prepare(
    "INSERT INTO pirina (yaghane_id, gun, ton) VALUES (?, ?, ?) " +
      "ON CONFLICT(yaghane_id, gun) DO UPDATE SET ton = excluded.ton"
  ).bind(o.yaghane_id, gun, temizTon).run();
  await veriSurumArtir(env.DB, o.yaghane_id);
  await izOlayi2Yaz(env.DB, o, { simdi, kod: "PIRINA_YAZILDI", eski: onceki ? Number(onceki.ton) : null, yeni: temizTon });
  const tr = await env.DB.prepare("SELECT COALESCE(SUM(ton), 0) AS toplam FROM pirina WHERE yaghane_id = ?")
    .bind(o.yaghane_id)
    .first();
  return y.json({
    kayit: { gun, ton: temizTon },
    toplam_ton: yuvarla2(Number(tr && tr.toplam) || 0),
  });
}

/** /api/yaghane/{depo,ambalaj,pirina} isteklerini yönetir; eşleşmezse null döner. */
export async function stokIstegi(yol, yontem, request, env, simdi, ctx, y) {
  if (yol === "/api/yaghane/depo" && yontem === "GET") {
    return await depoGetir(request, env, simdi, y);
  }
  if (yol === "/api/yaghane/depo" && yontem === "POST") {
    return await depoYaz(request, env, simdi, ctx, y);
  }
  if (yol === "/api/yaghane/ambalaj" && yontem === "GET") {
    return await ambalajGetir(request, env, simdi, y);
  }
  if (yol === "/api/yaghane/ambalaj" && yontem === "POST") {
    return await ambalajYaz(request, env, simdi, ctx, y);
  }
  if (yol === "/api/yaghane/pirina" && yontem === "GET") {
    return await pirinaGetir(request, env, simdi, y);
  }
  if (yol === "/api/yaghane/pirina" && yontem === "POST") {
    return await pirinaYaz(request, env, simdi, y);
  }
  return null;
}
