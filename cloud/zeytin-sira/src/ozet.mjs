import { gocBidonVar } from "./sema.mjs";
// YD18.1 (S3 + S5) — Günlük biten sıra özeti (sira_gun_ozet), geçmiş gün bellek önbelleği ve sezon randımanı.
// - Geçmiş günler (gun < bugun) sira_gun_ozet + gun_ozet tablolarından tek sorguda okunup Worker belleğinde
//   3 dakika önbelleklenir; anahtar (db, yaghane_id, bugun, ozet_surum) olduğu için başka bir Worker örneği
//   geçmiş günü düzeltirse ozet_surum artar ve önbellek 0 sn gecikmeyle yenilenir.
// - Bugün (gun === bugun) /gun içinde gorunenSatirlar sonucundan bellekte hesaplanır (0 ek DB sorgusu).
// - Göç hazır işareti (goc_durum: 'sorgu_yuku_hazir') yoksa hiçbir özet sorgusu çalıştırılmaz.
import { sha256 } from "./guvenlik.mjs";
import { gocDurakla2Var, gocSorguYukuHazir, gocStokVar, sutunVar } from "./sema.mjs";
import { telegramBildir } from "./telegram.mjs";
import { GUN_MS, yaghaneGunu } from "./zaman.mjs";

export const OZET_ONBELLEK_TTL_MS = 3 * 60 * 1000;
const GUN_DESENI = /^\d{4}-\d{2}-\d{2}$/;

let gecmisOnbellek = new WeakMap();

function hamDb(db) {
  return (db && db._hamDb) || db;
}

function yuvarla2(n) {
  return Math.round(Number(n) * 100) / 100;
}

/** 1 Eylül sezon başlangıcı ("YYYY-09-01"). */
export function sezonBaslangiciOzet(bugun) {
  const yil = Number(String(bugun).slice(0, 4));
  const ay = Number(String(bugun).slice(5, 7));
  const sezonYili = ay >= 9 ? yil : yil - 1;
  return sezonYili + "-09-01";
}

/** Yalnız testler için: tüm Worker bellek önbelleğini temizler. */
export function siraGunOzetOnbellegiSifirla() {
  gecmisOnbellek = new WeakMap();
}

export function fabrikaOzetOnbellekTemizle(db, yaghaneId) {
  const anahtar = hamDb(db);
  if (!anahtar) {
    return;
  }
  const harita = gecmisOnbellek.get(anahtar);
  if (harita) {
    harita.delete(Number(yaghaneId));
  }
}

/**
 * Tek bir fabrika ve gün için sira tablosundan (sira_gun indeksiyle) sira_gun_ozet satırını yeniden hesaplar.
 * bitti_sayisi === 0 ise sira_gun_ozet satırı silinir (gun_ozet varsa otomatik devreye girer).
 */
export async function tekGunOzetHesapla(db, yaghaneId, gun) {
  const durakIfade = (await gocDurakla2Var(db))
    ? "(CASE WHEN COALESCE(durak_ms, 0) > 0 THEN durak_ms ELSE 0 END)"
    : "0";
  const etkinBas = "baslama + " + durakIfade;
  const gecerliKosul = "baslama IS NOT NULL AND bitis IS NOT NULL AND bitis > " + etkinBas;
  const r = await db
    .prepare(
      "SELECT " +
        "COUNT(*) AS bitti_sayisi, " +
        "COALESCE(SUM(CASE WHEN yag_kg IS NOT NULL AND yag_kg > 0 THEN kg ELSE 0 END), 0) AS yagli_kg, " +
        "COALESCE(SUM(CASE WHEN yag_kg IS NOT NULL AND yag_kg > 0 THEN yag_kg ELSE 0 END), 0) AS yag_kg, " +
        "COALESCE(SUM(CASE WHEN yag_kg IS NULL OR yag_kg <= 0 THEN 1 ELSE 0 END), 0) AS yagsiz, " +
        "COALESCE(SUM(CASE WHEN " + gecerliKosul + " THEN bitis - (" + etkinBas + ") ELSE 0 END), 0) AS calisma_ms, " +
        "MIN(CASE WHEN " + gecerliKosul + " THEN " + etkinBas + " END) AS min_etkin_bas, " +
        "MAX(CASE WHEN " + gecerliKosul + " THEN bitis END) AS max_bitis " +
        "FROM sira WHERE yaghane_id = ? AND gun = ? AND durum = 'bitti'"
    )
    .bind(yaghaneId, gun)
    .first();
  const bittiSayisi = Math.round(Number((r && r.bitti_sayisi) || 0));
  return {
    bitti_sayisi: bittiSayisi,
    yagli_kg: Number((r && r.yagli_kg) || 0),
    yag_kg: Number((r && r.yag_kg) || 0),
    yagsiz: Math.round(Number((r && r.yagsiz) || 0)),
    calisma_ms: Math.round(Number((r && r.calisma_ms) || 0)),
    min_etkin_bas: r && r.min_etkin_bas !== null && r.min_etkin_bas !== undefined ? Math.round(Number(r.min_etkin_bas)) : null,
    max_bitis: r && r.max_bitis !== null && r.max_bitis !== undefined ? Math.round(Number(r.max_bitis)) : null,
  };
}

/**
 * Bir sira satırının 'bitti' durumuna girmesi, çıkması veya kg/yag_kg değişikliği sonrası o günün sira_gun_ozet
 * satırını günceller.
 * - secenek.veriSurum === true: aynı db.batch içinde yaghane.veri_surum (+ geçmiş günse ozet_surum) 1 artırılır.
 * - secenek.veriSurum === false: yaghane.veri_surum'a dokunmaz, yalnız geçmiş günse ozet_surum 1 artırılır.
 */
export async function siraGunOzetGuncelle(db, yaghaneId, gun, bugun = null, secenek = {}) {
  if (!db || !yaghaneId || !gun || !(await gocSorguYukuHazir(db))) {
    return false;
  }
  const oz = await tekGunOzetHesapla(db, yaghaneId, gun);
  const yazma = oz.bitti_sayisi === 0
    ? db.prepare("DELETE FROM sira_gun_ozet WHERE yaghane_id = ? AND gun = ?").bind(yaghaneId, gun)
    : db
        .prepare(
          "INSERT OR REPLACE INTO sira_gun_ozet " +
            "(yaghane_id, gun, bitti_sayisi, yagli_kg, yag_kg, yagsiz, calisma_ms, min_etkin_bas, max_bitis) " +
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
        )
        .bind(
          yaghaneId,
          gun,
          oz.bitti_sayisi,
          oz.yagli_kg,
          oz.yag_kg,
          oz.yagsiz,
          oz.calisma_ms,
          oz.min_etkin_bas,
          oz.max_bitis
        );
  const gecmisGun = secenek.ozetSurumArtir === true || !bugun || String(gun) < String(bugun);
  const veriArtir = secenek.veriSurum === true;
  const sorgular = [yazma];
  if (veriArtir && gecmisGun) {
    sorgular.push(
      db.prepare("UPDATE yaghane SET veri_surum = veri_surum + 1, ozet_surum = ozet_surum + 1 WHERE id = ?").bind(yaghaneId)
    );
  } else if (veriArtir) {
    sorgular.push(db.prepare("UPDATE yaghane SET veri_surum = veri_surum + 1 WHERE id = ?").bind(yaghaneId));
  } else if (gecmisGun) {
    sorgular.push(db.prepare("UPDATE yaghane SET ozet_surum = ozet_surum + 1 WHERE id = ?").bind(yaghaneId));
  }
  if (sorgular.length === 1) {
    await sorgular[0].run();
  } else {
    await db.batch(sorgular);
  }
  fabrikaOzetOnbellekTemizle(db, yaghaneId);
  return true;
}

/**
 * 90 günlük saatlik temizlik (DELETE FROM sira WHERE gelis <= ?) sonrasında etkilenen eski sira_gun_ozet
 * satırlarını yeniler (tüm satırları silinen günler sira_gun_ozet'ten kalkar, gun_ozet devralır).
 */
export async function siraGunOzetSilinenleriYenile(db, sinirSatir) {
  if (!db || !(await gocSorguYukuHazir(db))) {
    return 0;
  }
  const ustGun = new Date(sinirSatir + 2 * GUN_MS).toISOString().slice(0, 10);
  const r = await db.prepare("SELECT yaghane_id, gun FROM sira_gun_ozet WHERE gun <= ?").bind(ustGun).all();
  const liste = r.results || [];
  for (const a of liste) {
    await siraGunOzetGuncelle(db, Number(a.yaghane_id), a.gun, null, { veriSurum: false, ozetSurumArtir: true });
  }
  return liste.length;
}

/**
 * Fabrikanın geçmiş gün özetlerini (sira_gun_ozet WHERE gun < bugun + gun_ozet WHERE gun >= sezonBas AND gun <= bugun)
 * tek sorguda okur ve (db, yaghane_id, bugun, ozet_surum) anahtarıyla Worker belleğinde 3 dk önbellekler.
 * Hem S3 (sezonRandimanOzeti) hem S5 (bakimAyari) bu önbelleği paylaşır.
 */
export async function gecmisGunOzetleriOku(db, yaghaneId, bugun, ozetSurum = null, simdi = Date.now()) {
  const anahtar = hamDb(db);
  const yid = Number(yaghaneId);
  const bas = sezonBaslangiciOzet(bugun);
  let surum = ozetSurum !== null && ozetSurum !== undefined ? Number(ozetSurum) : null;
  if (surum === null) {
    const yr = await db.prepare("SELECT ozet_surum FROM yaghane WHERE id = ?").bind(yid).first();
    surum = Number((yr && yr.ozet_surum) || 1);
  }
  let harita = anahtar ? gecmisOnbellek.get(anahtar) : null;
  if (harita) {
    const girdi = harita.get(yid);
    if (
      girdi &&
      girdi.bugun === bugun &&
      girdi.ozetSurum === surum &&
      girdi.bas === bas &&
      Math.abs(simdi - girdi.zaman) < OZET_ONBELLEK_TTL_MS
    ) {
      return girdi;
    }
  }
  const r = await db
    .prepare(
      "SELECT 'sira' AS kaynak, gun, bitti_sayisi, yagli_kg, yag_kg, yagsiz, calisma_ms, min_etkin_bas, max_bitis " +
        "FROM sira_gun_ozet WHERE yaghane_id = ? AND gun < ? " +
        "UNION ALL " +
        "SELECT 'arsiv' AS kaynak, gun, 0 AS bitti_sayisi, toplam_kg AS yagli_kg, toplam_yag_kg AS yag_kg, " +
        "0 AS yagsiz, 0 AS calisma_ms, NULL AS min_etkin_bas, NULL AS max_bitis " +
        "FROM gun_ozet WHERE yaghane_id = ? AND gun >= ? AND gun <= ? AND toplam_yag_kg > 0"
    )
    .bind(yid, bugun, yid, bas, bugun)
    .all();
  const siraGunler = [];
  const arsivGunler = [];
  for (const row of r.results || []) {
    if (row.kaynak === "sira") {
      siraGunler.push({
        gun: row.gun,
        bitti_sayisi: Math.round(Number(row.bitti_sayisi || 0)),
        yagli_kg: Number(row.yagli_kg || 0),
        yag_kg: Number(row.yag_kg || 0),
        yagsiz: Math.round(Number(row.yagsiz || 0)),
        calisma_ms: Math.round(Number(row.calisma_ms || 0)),
        min_etkin_bas: row.min_etkin_bas !== null && row.min_etkin_bas !== undefined ? Math.round(Number(row.min_etkin_bas)) : null,
        max_bitis: row.max_bitis !== null && row.max_bitis !== undefined ? Math.round(Number(row.max_bitis)) : null,
      });
    } else if (row.kaynak === "arsiv") {
      arsivGunler.push({
        gun: row.gun,
        yagli_kg: Number(row.yagli_kg || 0),
        yag_kg: Number(row.yag_kg || 0),
      });
    }
  }
  const sonuc = { bugun, ozetSurum: surum, bas, zaman: simdi, siraGunler, arsivGunler };
  if (anahtar) {
    if (!harita) {
      harita = new Map();
      gecmisOnbellek.set(anahtar, harita);
    }
    harita.set(yid, sonuc);
  }
  return sonuc;
}

/**
 * Önbellekten gelen geçmiş özet + bugünün satırları (gorunenSatirlar) ile 0 ek DB sorgusunda sezon randımanı hesaplar.
 */
export function sezonRandimanHesaplaBellek(gecmis, bugun, bugunSatirlar) {
  const bas = gecmis.bas;
  const gunler = new Map();
  for (const a of gecmis.arsivGunler) {
    gunler.set(a.gun, { k: a.yagli_kg, y: a.yag_kg, yagsiz: 0 });
  }
  for (const g of gecmis.siraGunler) {
    if (g.gun >= bas && g.gun < bugun && g.bitti_sayisi > 0) {
      gunler.set(g.gun, { k: g.yagli_kg, y: g.yag_kg, yagsiz: g.yagsiz });
    }
  }
  let bittiSay = 0;
  let bk = 0;
  let by = 0;
  let byagsiz = 0;
  for (const s of bugunSatirlar || []) {
    if (s.gun === bugun && s.durum === "bitti") {
      bittiSay++;
      const yag = s.yag_kg === null || s.yag_kg === undefined ? null : Number(s.yag_kg);
      if (yag !== null && yag > 0) {
        bk += Number(s.kg || 0);
        by += yag;
      } else {
        byagsiz++;
      }
    }
  }
  if (bittiSay > 0) {
    gunler.set(bugun, { k: bk, y: by, yagsiz: byagsiz });
  }
  let topKg = 0;
  let topYag = 0;
  let topYagsiz = 0;
  for (const g of gunler.values()) {
    topKg += g.k;
    topYag += g.y;
    topYagsiz += g.yagsiz;
  }
  const randiman = topKg > 0 && topYag > 0 ? yuvarla2(topKg / topYag) : null;
  return {
    randiman,
    yagsiz: topYagsiz,
    yagli_kg: yuvarla2(topKg),
    yag_kg: yuvarla2(topYag),
  };
}

/**
 * Tekil çağrılar (kabulAyari vb.) için sezon randımanı: geçmiş günler önbellekten, bugün yalnız sira_gun indeksiyle.
 */
export async function sezonRandimanHesaplaOzet(db, yaghaneId, bugun, secenek = {}) {
  if (!bugun || !GUN_DESENI.test(bugun)) {
    return { randiman: null, yagsiz: 0, yagli_kg: 0, yag_kg: 0 };
  }
  const gecmis = await gecmisGunOzetleriOku(
    db,
    yaghaneId,
    bugun,
    secenek.ozetSurum !== undefined ? secenek.ozetSurum : null,
    secenek.simdi !== undefined ? secenek.simdi : Date.now()
  );
  if (Array.isArray(secenek.bugunSatirlar)) {
    return sezonRandimanHesaplaBellek(gecmis, bugun, secenek.bugunSatirlar);
  }
  const br = await db
    .prepare(
      "SELECT COUNT(*) AS n, " +
        "COALESCE(SUM(CASE WHEN yag_kg IS NOT NULL AND yag_kg > 0 THEN kg ELSE 0 END), 0) AS k, " +
        "COALESCE(SUM(CASE WHEN yag_kg IS NOT NULL AND yag_kg > 0 THEN yag_kg ELSE 0 END), 0) AS y, " +
        "COALESCE(SUM(CASE WHEN yag_kg IS NULL OR yag_kg <= 0 THEN 1 ELSE 0 END), 0) AS yagsiz " +
        "FROM sira WHERE yaghane_id = ? AND gun = ? AND durum = 'bitti'"
    )
    .bind(yaghaneId, bugun)
    .first();
  const gunler = new Map();
  for (const a of gecmis.arsivGunler) {
    gunler.set(a.gun, { k: a.yagli_kg, y: a.yag_kg, yagsiz: 0 });
  }
  for (const g of gecmis.siraGunler) {
    if (g.gun >= gecmis.bas && g.gun < bugun && g.bitti_sayisi > 0) {
      gunler.set(g.gun, { k: g.yagli_kg, y: g.yag_kg, yagsiz: g.yagsiz });
    }
  }
  if (br && Number(br.n || 0) > 0) {
    gunler.set(bugun, {
      k: Number(br.k || 0),
      y: Number(br.y || 0),
      yagsiz: Math.round(Number(br.yagsiz || 0)),
    });
  }
  let topKg = 0;
  let topYag = 0;
  let topYagsiz = 0;
  for (const g of gunler.values()) {
    topKg += g.k;
    topYag += g.y;
    topYagsiz += g.yagsiz;
  }
  const randiman = topKg > 0 && topYag > 0 ? yuvarla2(topKg / topYag) : null;
  return {
    randiman,
    yagsiz: topYagsiz,
    yagli_kg: yuvarla2(topKg),
    yag_kg: yuvarla2(topYag),
  };
}

function esitSayi(a, b, eps = 0.005) {
  return Math.abs(Number(a || 0) - Number(b || 0)) <= eps;
}

function esitOpsiyonel(a, b) {
  const bosA = a === null || a === undefined;
  const bosB = b === null || b === undefined;
  if (bosA && bosB) {
    return true;
  }
  if (bosA !== bosB) {
    return false;
  }
  return Math.round(Number(a)) === Math.round(Number(b));
}

function gunOzetAyniMi(ham, mevcut) {
  if (ham.bitti_sayisi === 0) {
    return !mevcut;
  }
  if (!mevcut) {
    return false;
  }
  return (
    Math.round(Number(mevcut.bitti_sayisi || 0)) === ham.bitti_sayisi &&
    esitSayi(mevcut.yagli_kg, ham.yagli_kg) &&
    esitSayi(mevcut.yag_kg, ham.yag_kg) &&
    Math.round(Number(mevcut.yagsiz || 0)) === ham.yagsiz &&
    Math.round(Number(mevcut.calisma_ms || 0)) === ham.calisma_ms &&
    esitOpsiyonel(mevcut.min_etkin_bas, ham.min_etkin_bas) &&
    esitOpsiyonel(mevcut.max_bitis, ham.max_bitis)
  );
}

async function ozetHataKaydiYaz(db, yaghaneId, tablolar, simdi) {
  const ham = hamDb(db);
  if (!ham) {
    return;
  }
  try {
    if (!(await sutunVar(ham, "hata_kaydi", "imza"))) {
      return;
    }
    const kodVar = await sutunVar(ham, "hata_kaydi", "ariza_kodu");
    const gun = yaghaneGunu(simdi, "00:00");
    const mesaj = ("Özet tutarsızlığı düzeltildi (" + tablolar.join(",") + ")").slice(0, 200);
    const imza = await sha256("cron|ozet|" + mesaj + "|");
    if (kodVar) {
      await ham
        .prepare(
          "INSERT INTO hata_kaydi (yaghane_id, gun, imza, sayfa, gorunum, rol, tur, mesaj, yer, tarayici, surum, uc, http, ariza_kodu, sayi, ilk_zaman, son_zaman) " +
            "VALUES (?, ?, ?, 'panel', null, 'ofis', 'hata', ?, null, null, null, '/cron/ozet-denetle', null, 'V-301', 1, ?, ?) " +
            "ON CONFLICT(yaghane_id, gun, imza) DO UPDATE SET sayi = sayi + 1, son_zaman = excluded.son_zaman"
        )
        .bind(yaghaneId, gun, imza, mesaj, simdi, simdi)
        .run();
    } else {
      await ham
        .prepare(
          "INSERT INTO hata_kaydi (yaghane_id, gun, imza, sayfa, gorunum, rol, tur, mesaj, yer, tarayici, surum, uc, http, sayi, ilk_zaman, son_zaman) " +
            "VALUES (?, ?, ?, 'panel', null, 'ofis', 'hata', ?, null, null, null, '/cron/ozet-denetle', null, 1, ?, ?) " +
            "ON CONFLICT(yaghane_id, gun, imza) DO UPDATE SET sayi = sayi + 1, son_zaman = excluded.son_zaman"
        )
        .bind(yaghaneId, gun, imza, mesaj, simdi, simdi)
        .run();
    }
  } catch {
    // Hata kaydı yazılamazsa saatlik temizlik durmaz.
  }
}

/**
 * YD18.1 (Ek 2) — Saatlik kendini düzelten özet kontrolü.
 * Hazır işareti ('sorgu_yuku_hazir') varsa her fabrika için:
 * - dün ve bugün sira_gun_ozet
 * - tank_bakiye ve ambalaj_bakiye (goc-stok varsa)
 * ham kayıtlardan yeniden hesaplanır. Tutarsızlık yoksa HİÇBİR YAZMA yapılmaz.
 * Fark varsa yalnız tutarsız satırlar düzeltilir, veri_surum + ozet_surum 1 artırılır,
 * hata_kaydi'na V-301 yazılır ve Telegram'a (fabrika başına saatte en çok 1) haber gider.
 */
export async function ozetleriDenetle(db, simdi, env = null, ctx = null) {
  if (!db || !(await gocSorguYukuHazir(db))) {
    return { kontrolEdildi: 0, duzeltilenFabrika: 0, detay: [] };
  }
  const stokVar = await gocStokVar(db);
  const fabrikalar = (
    await db.prepare("SELECT id, kisa_ad, gun_baslangic FROM yaghane ORDER BY id ASC").all()
  ).results || [];
  const detay = [];
  for (const y of fabrikalar) {
    const yid = Number(y.id);
    const bugun = yaghaneGunu(simdi, y.gun_baslangic);
    const dun = yaghaneGunu(simdi - GUN_MS, y.gun_baslangic);
    const gunler = dun === bugun ? [bugun] : [dun, bugun];
    const onarim = [];
    const bozukTablolar = new Set();

    // 1) Dün ve bugün sira_gun_ozet
    const mevcutGunR = await db
      .prepare(
        "SELECT gun, bitti_sayisi, yagli_kg, yag_kg, yagsiz, calisma_ms, min_etkin_bas, max_bitis " +
          "FROM sira_gun_ozet WHERE yaghane_id = ? AND gun IN (" + gunler.map(() => "?").join(", ") + ")"
      )
      .bind(yid, ...gunler)
      .all();
    const mevcutGunMap = new Map((mevcutGunR.results || []).map((r) => [r.gun, r]));
    for (const g of gunler) {
      const ham = await tekGunOzetHesapla(db, yid, g);
      const mevcut = mevcutGunMap.get(g) || null;
      if (!gunOzetAyniMi(ham, mevcut)) {
        bozukTablolar.add("sira_gun_ozet");
        if (ham.bitti_sayisi === 0) {
          onarim.push(db.prepare("DELETE FROM sira_gun_ozet WHERE yaghane_id = ? AND gun = ?").bind(yid, g));
        } else {
          onarim.push(
            db
              .prepare(
                "INSERT OR REPLACE INTO sira_gun_ozet " +
                  "(yaghane_id, gun, bitti_sayisi, yagli_kg, yag_kg, yagsiz, calisma_ms, min_etkin_bas, max_bitis) " +
                  "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
              )
              .bind(
                yid,
                g,
                ham.bitti_sayisi,
                ham.yagli_kg,
                ham.yag_kg,
                ham.yagsiz,
                ham.calisma_ms,
                ham.min_etkin_bas,
                ham.max_bitis
              )
          );
        }
      }
    }

    // 2) tank_bakiye ve ambalaj_bakiye (goc-stok varsa)
    if (stokVar) {
      const tablo = await gocBidonVar(db) ? "bidon_hareket" : "ambalaj_hareket";
      const [hamTankR, mevTankR, hamAmbR, mevAmbR] = await Promise.all([
        db
          .prepare(
            "SELECT t.id AS tank_id, COALESCE(SUM(CASE " +
              "WHEN h.silindi = 0 AND h.yon = 'GIRIS' THEN h.lt " +
              "WHEN h.silindi = 0 AND h.yon = 'CIKIS' THEN -h.lt ELSE 0 END), 0) AS net_lt " +
              "FROM tank t LEFT JOIN stok_hareket h ON h.tank_id = t.id AND h.yaghane_id = t.yaghane_id " +
              "WHERE t.yaghane_id = ? GROUP BY t.id"
          )
          .bind(yid)
          .all(),
        db.prepare("SELECT tank_id, net_lt FROM tank_bakiye WHERE yaghane_id = ?").bind(yid).all(),
        db
          .prepare(
            "SELECT tur, " +
              "COALESCE(SUM(CASE WHEN yon = 'GIRIS' THEN adet ELSE 0 END), 0) AS giris, " +
              "COALESCE(SUM(CASE WHEN yon = 'CIKIS' THEN adet ELSE 0 END), 0) AS cikis " +
              "FROM " + tablo + " WHERE yaghane_id = ? AND silindi = 0 GROUP BY tur"
          )
          .bind(yid)
          .all(),
        db.prepare("SELECT tur, giris, cikis FROM ambalaj_bakiye WHERE yaghane_id = ?").bind(yid).all(),
      ]);
      const hamTankMap = new Map((hamTankR.results || []).map((r) => [Number(r.tank_id), Number(r.net_lt || 0)]));
      const mevTankMap = new Map((mevTankR.results || []).map((r) => [Number(r.tank_id), Number(r.net_lt || 0)]));
      for (const [tid, netLt] of hamTankMap.entries()) {
        if (!mevTankMap.has(tid) || !esitSayi(mevTankMap.get(tid), netLt)) {
          bozukTablolar.add("tank_bakiye");
          onarim.push(
            db
              .prepare(
                // YD39: toplam yazma anında yeniden alınır; okuma ile yazma arasında gelen teslim ezilmesin.
                "INSERT OR REPLACE INTO tank_bakiye (yaghane_id, tank_id, net_lt) SELECT ?, ?, COALESCE((SELECT SUM(CASE WHEN yon = 'GIRIS' THEN lt ELSE -lt END) " +
                  "FROM stok_hareket WHERE yaghane_id = ? AND tank_id = ? AND silindi = 0), 0)"
              )
              .bind(yid, tid, yid, tid)
          );
        }
      }
      for (const tid of mevTankMap.keys()) {
        if (!hamTankMap.has(tid)) {
          bozukTablolar.add("tank_bakiye");
          onarim.push(db.prepare("DELETE FROM tank_bakiye WHERE yaghane_id = ? AND tank_id = ?").bind(yid, tid));
        }
      }

      const hamAmbMap = new Map(
        (hamAmbR.results || []).map((r) => [r.tur, { giris: Math.round(Number(r.giris || 0)), cikis: Math.round(Number(r.cikis || 0)) }])
      );
      const mevAmbMap = new Map(
        (mevAmbR.results || []).map((r) => [r.tur, { giris: Math.round(Number(r.giris || 0)), cikis: Math.round(Number(r.cikis || 0)) }])
      );
      for (const [tur, h] of hamAmbMap.entries()) {
        const m = mevAmbMap.get(tur);
        if (!m || m.giris !== h.giris || m.cikis !== h.cikis) {
          bozukTablolar.add("ambalaj_bakiye");
          onarim.push(
            db
              .prepare(
                "INSERT OR REPLACE INTO ambalaj_bakiye (yaghane_id, tur, giris, cikis) SELECT ?, ?, " +
                  "COALESCE(SUM(CASE WHEN yon = 'GIRIS' THEN adet ELSE 0 END), 0), COALESCE(SUM(CASE WHEN yon = 'CIKIS' THEN adet ELSE 0 END), 0) " +
                  "FROM " + tablo + " WHERE yaghane_id = ? AND tur = ? AND silindi = 0"
              )
              .bind(yid, tur, yid, tur)
          );
        }
      }
      for (const [tur, m] of mevAmbMap.entries()) {
        if (!hamAmbMap.has(tur) && (m.giris !== 0 || m.cikis !== 0)) {
          bozukTablolar.add("ambalaj_bakiye");
          onarim.push(db.prepare("DELETE FROM ambalaj_bakiye WHERE yaghane_id = ? AND tur = ?").bind(yid, tur));
        }
      }
    }

    if (onarim.length === 0) {
      continue;
    }

    const tablolar = [...bozukTablolar];
    onarim.push(
      db.prepare("UPDATE yaghane SET veri_surum = veri_surum + 1, ozet_surum = ozet_surum + 1 WHERE id = ?").bind(yid)
    );
    await db.batch(onarim);
    fabrikaOzetOnbellekTemizle(db, yid);
    await ozetHataKaydiYaz(db, yid, tablolar, simdi);
    if (env) {
      const bildirim = telegramBildir({
        env,
        simdi,
        tur: "ozet_tutarsiz",
        yaghane_id: yid,
        kisa_ad: y.kisa_ad,
        ariza_kodu: "V-301",
        tablolar,
      }).catch(() => {});
      if (ctx && typeof ctx.waitUntil === "function") {
        ctx.waitUntil(bildirim);
      } else {
        await bildirim;
      }
    }
    detay.push({ yaghane_id: yid, tablolar });
  }
  return { kontrolEdildi: fabrikalar.length, duzeltilenFabrika: detay.length, detay };
}
