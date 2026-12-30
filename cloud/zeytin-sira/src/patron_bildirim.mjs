// Patron bildirimi (Faz 3, docs/yaghane-mimari.md "Bildirim ve zamanlama kuralları").
// Sunucu Google'a (FCM) yalnız İÇERİKSİZ bir "uyan" iletisi gönderir: data {type:"patron_olay"}, notification bloğu yok.
// İsim, kg, litre, sıra no, fabrika adı ve olay kodu Google'dan geçmez; uygulama olayları kendi oturumuyla
// /api/yaghane/olaylar'dan çeker ve bildirimi telefonda kurar. Log'a jeton, çerez ya da olay içeriği yazılmaz.
// Sunucunun yazdığı iki olay da buradadır: RANDIMAN (yağ yazılınca) ve HAT_DURDU (10 dakikalık cron).
import { bakimDenetle } from "./bakim.mjs";
import { stokDenetle } from "./stok.mjs";
import { fcmAcikMi, fcmGonder } from "./fcm.mjs";
import { gocKantarVar, gocDurakla2Var, gocIzVar, gocOlayVar, gocPatronVar, patronCihazVar } from "./sema.mjs";
import { islemEtiketi, olayKimlik } from "./iz.mjs";
import { DAKIKA, GUN_MS, geceMi } from "./zaman.mjs";

/** FCM iletisinin TEK veri alanı. Başka alan eklenmez (tests/patron_app/check_wiring.py denetler). */
export const PATRON_ITME_TURU = "patron_olay";

/** RANDIMAN eşiği: sıranın kg/lt değeri 7 günlük ortalamanın bu katı ya da üstüyse randıman düşük sayılır. */
export const RANDIMAN_ESIK = 1.2;
/** Karşılaştırma penceresi ve en az örnek sayısı. */
export const RANDIMAN_PENCERE_MS = 7 * GUN_MS;
export const RANDIMAN_EN_AZ_ORNEK = 5;

const AKTIF = "('sirada', 'isleniyor')";

function yuvarla2(n) {
  return Math.round(Number(n) * 100) / 100;
}

/** İçeriksiz iletinin gövdesi: yalnız type. fcmGonder veriYalniz ile notification bloğunu kaldırır. */
export function patronIletisi() {
  return { data: { type: PATRON_ITME_TURU }, veriYalniz: true };
}

/** Tek cihaza gönderim; hata yutulur, ölü kayıt (UNREGISTERED / 404) patron_cihaz'dan silinir. */
async function cihazaGonder(env, c, simdi) {
  try {
    const r = await fcmGonder(env, c.fcm, patronIletisi(), simdi);
    if (r.sil) {
      await env.DB.prepare("DELETE FROM patron_cihaz WHERE kullanici_id = ? AND fcm = ?")
        .bind(c.kullanici_id, c.fcm)
        .run()
        .catch(() => {});
    }
  } catch {
    // Bir cihaza ulaşılamaması ötekileri ve olay kaydını etkilemez. Ayrıntı loglanmaz.
  }
}

/**
 * O fabrikanın patron kullanıcılarının kayıtlı cihazlarına içeriksiz "uyan" iletisi gönderir.
 * Gece (22:00–05:00) yalnız gece=1 cihazlara gider; olay zaten yazılmıştır, patron sabah kokpitte görür.
 * kod yalnız çağrı yerini belgelemek içindir; iletide GÖNDERİLMEZ. Göç yoksa ya da FCM kapalıysa sessizce çıkar.
 */
export async function patronItele(env, yaghaneId, simdi, kod) {
  void kod;
  if (!fcmAcikMi(env)) {
    return 0;
  }
  if (!(await gocPatronVar(env.DB)) || !(await patronCihazVar(env.DB))) {
    return 0;
  }
  const sql =
    "SELECT pc.kullanici_id, pc.fcm, pc.gece FROM patron_cihaz pc " +
    "JOIN kullanici k ON k.id = pc.kullanici_id " +
    "WHERE k.yaghane_id = ? AND k.rol = 'ofis' AND k.patron = 1";
  const r = await env.DB.prepare(sql).bind(yaghaneId).all();
  const gece = geceMi(simdi);
  const isler = [];
  for (const c of r.results || []) {
    if (gece && Number(c.gece) !== 1) {
      continue;
    }
    isler.push(cihazaGonder(env, c, simdi));
  }
  await Promise.allSettled(isler);
  return isler.length;
}

/**
 * Bir sıraya yağ yazılınca (ilk yazım ya da düzeltme) randıman denetimi. Olay yazıldıysa true.
 * Randıman = zeytin kg ÷ yağ (kg/lt; büyük değer = kötü). Ortalama: aynı fabrikanın son 7 günde (bitis'e göre) biten,
 * yağı yazılmış ÖTEKİ sıralarının Σkg ÷ Σyağ değeri (kokpit özetindeki randımanla aynı tartılı hesap).
 * gun_ozet kullanılmaz: o tablo yalnız 90 günü dolan günler için yazılır, son 7 günde hep boştur.
 * Örnek 5'ten azsa karşılaştırma yapılmaz. Aynı sıra için ikinci RANDIMAN yazılmaz (sorgu içinde NOT EXISTS).
 */
export async function randimanDenetle(db, yaghaneId, siraId, simdi, oturum = null) {
  if (!(await gocOlayVar(db))) {
    return false;
  }
  const netKosulu = await gocKantarVar(db) ? " AND (brut_kg IS NULL OR dara_kg IS NOT NULL)" : "";
  const s = await db.prepare("SELECT kg, yag_kg, durum FROM sira WHERE id = ? AND yaghane_id = ?" + netKosulu)
    .bind(siraId, yaghaneId)
    .first();
  if (!s || s.durum !== "bitti" || !(Number(s.yag_kg) > 0)) {
    return false;
  }
  const ortSql =
    "SELECT COUNT(*) AS n, COALESCE(SUM(kg), 0) AS k, COALESCE(SUM(yag_kg), 0) AS y FROM sira " +
    "WHERE yaghane_id = ? AND durum = 'bitti' AND yag_kg > 0 AND bitis >= ? AND id != ?" + netKosulu;
  const o = await db.prepare(ortSql).bind(yaghaneId, simdi - RANDIMAN_PENCERE_MS, siraId).first();
  if (!o || Number(o.n) < RANDIMAN_EN_AZ_ORNEK || !(Number(o.y) > 0)) {
    return false;
  }
  const ortalama = yuvarla2(Number(o.k) / Number(o.y));
  const deger = yuvarla2(Number(s.kg) / Number(s.yag_kg));
  if (deger < yuvarla2(ortalama * RANDIMAN_ESIK)) {
    return false;
  }
  if (oturum && (await gocIzVar(db))) {
    const kim = olayKimlik(oturum);
    const ekleIz =
      "INSERT INTO olay (yaghane_id, zaman, kod, sira_id, kullanici_id, eski, yeni, destek, islem, cihaz_id, personel_id) " +
      "SELECT ?, ?, 'RANDIMAN', ?, ?, ?, ?, 0, ?, ?, ? " +
      "WHERE NOT EXISTS (SELECT 1 FROM olay WHERE yaghane_id = ? AND sira_id = ? AND kod = 'RANDIMAN')";
    const r = await db
      .prepare(ekleIz)
      .bind(
        yaghaneId,
        simdi,
        siraId,
        kim.kullanici_id,
        ortalama,
        deger,
        islemEtiketi(null, kim.nobetsiz),
        kim.cihaz_id,
        kim.personel_id,
        yaghaneId,
        siraId
      )
      .run();
    return r.meta.changes === 1;
  }
  const ekle =
    "INSERT INTO olay (yaghane_id, zaman, kod, sira_id, eski, yeni) " +
    "SELECT ?, ?, 'RANDIMAN', ?, ?, ? " +
    "WHERE NOT EXISTS (SELECT 1 FROM olay WHERE yaghane_id = ? AND sira_id = ? AND kod = 'RANDIMAN')";
  const r = await db.prepare(ekle).bind(yaghaneId, simdi, siraId, ortalama, deger, yaghaneId, siraId).run();
  return r.meta.changes === 1;
}

/** Duraklama anı ya da null; sütun yoksa (goc-durakla.sql uygulanmadıysa) null. */
async function duraklamaVar(db, yaghaneId) {
  try {
    const r = await db.prepare("SELECT duraklama FROM yaghane WHERE id = ?").bind(yaghaneId).first();
    return Boolean(r && r.duraklama);
  } catch {
    return false;
  }
}

/**
 * Tek fabrikanın hat denetimi. Olay yazıldıysa true.
 * Koşullar: aktif (sırada/işleniyor) satır var; duraklama yok; son hareket hat_esik_dk'dan eski; bu hareketten
 * sonra HAT_DURDU yazılmamış. Son hareket = en son baslama/bitis anı ile en eski aktif satırın geliş anından
 * yenisi (yeni günün ilk müşterisi dünkü son işten saymasın). Yağ yazma anı ayrı tutulmadığı için hesaba girmez.
 */
export async function hatDenetleTek(db, y, simdi) {
  if (await duraklamaVar(db, y.id)) {
    return false;
  }
  const aktif = await db.prepare(
    "SELECT id FROM sira WHERE yaghane_id = ? AND durum IN " + AKTIF + " ORDER BY gelis, id LIMIT 1"
  ).bind(y.id).first();
  if (!aktif) {
    return false;
  }
  // YD17: goc-durakla-2.sql varken baslama gerçek saattir; duraklama süresi (durak_ms) eklenerek eski davranışla aynı
  // "son hareket" bulunur (devamdan hemen sonra hat durdu sayılmasın).
  const basAlani = (await gocDurakla2Var(db)) ? "baslama + durak_ms" : "baslama";
  const h = await db.prepare(
    "SELECT MAX(COALESCE(" + basAlani + ", 0)) AS b, MAX(COALESCE(bitis, 0)) AS t, " +
      "(SELECT MIN(gelis) FROM sira WHERE yaghane_id = ? AND durum IN " + AKTIF + ") AS g " +
      "FROM sira WHERE yaghane_id = ?"
  ).bind(y.id, y.id).first();
  const hareket = Math.max(Number(h.b) || 0, Number(h.t) || 0, Number(h.g) || 0);
  const durusMs = simdi - hareket;
  if (durusMs < Number(y.hat_esik_dk) * DAKIKA) {
    return false;
  }
  const son = await db.prepare("SELECT MAX(zaman) AS z FROM olay WHERE yaghane_id = ? AND kod = 'HAT_DURDU'")
    .bind(y.id)
    .first();
  if (son && son.z !== null && son.z !== undefined && Number(son.z) >= hareket) {
    return false;
  }
  const dakika = Math.floor(durusMs / DAKIKA);
  await db.prepare("INSERT INTO olay (yaghane_id, zaman, kod, sira_id, eski) VALUES (?, ?, 'HAT_DURDU', ?, ?)")
    .bind(y.id, simdi, aktif.id, dakika)
    .run();
  return true;
}

/**
 * 10 dakikalık cron: hat_esik_dk'sı NULL olmayan (uyarısı açık) her fabrika denetlenir; olay yazılırsa patron itilir.
 * Göç yoksa sessizce çıkar. Bir fabrikanın hatası ötekileri durdurmaz. Yazılan olay sayısı döner.
 */
export async function hatDenetle(env, simdi) {
  if (!(await gocPatronVar(env.DB)) || !(await gocOlayVar(env.DB))) {
    return 0;
  }
  const r = await env.DB.prepare("SELECT id, hat_esik_dk FROM yaghane WHERE hat_esik_dk IS NOT NULL").all();
  let yazilan = 0;
  for (const y of r.results || []) {
    let yazildi = false;
    try {
      yazildi = await hatDenetleTek(env.DB, y, simdi);
    } catch {
      yazildi = false;
    }
    if (!yazildi) {
      continue;
    }
    yazilan++;
    await patronItele(env, y.id, simdi, "HAT_DURDU").catch(() => 0);
  }
  yazilan += await bakimDenetle(env, simdi, patronItele).catch(() => 0);
  yazilan += await stokDenetle(env, simdi, patronItele).catch(() => 0);
  return yazilan;
}
