// Saatlik temizlik (Cloudflare zamanlanmış tetikleyici). KVKK §3: elle giriş özeti, maske ve plaka 24 saat; şifreli ad
// (YD19.4) teslimden 24 saat sonra, iptalde gelişten 24 saat sonra, yağını almamış müşteride gelişten 7 gün sonra
// (her durumda üst sınır gelişten 7 gün); satırlar 90 gün; ondan sonra yalnız isimsiz gün toplamı kalır.
// Loga kişisel veri yazılmaz.
import { GUN_MS } from "./zaman.mjs";
import { destekTemizle } from "./destek.mjs";
import { talepTemizle } from "./talep.mjs";
import { cihazTemizle } from "./cihaz.mjs";
import { izTemizle } from "./iz.mjs";
import { topluVeriSurumArtir } from "./surum.mjs";
import { ozetleriDenetle, siraGunOzetSilinenleriYenile } from "./ozet.mjs";
import { sutunVar } from "./sema.mjs";

export const AD_OMRU_MS = GUN_MS;
/** YD19.4: yağını almamış müşterinin şifreli adı için üst sınır (gelişten). */
export const AD_SIFRELI_UST_OMUR_MS = 7 * GUN_MS;
export const BILDIRIM_OMRU_MS = GUN_MS;
export const SATIR_OMRU_MS = 90 * GUN_MS;
export const ISLEM_KAYDI_OMRU_MS = 3 * GUN_MS;
export const YEDEK_OMRU_MS = 2 * GUN_MS;
export const SAYAC_OMRU_GUN = 30;
export const OLAY_OMRU_MS = 90 * GUN_MS;

/**
 * YD19.4: şifreli ad ve elle giriş özeti (bul_*) tek UPDATE'te ama ayrı kuralla temizlenir. Tek sorgu kalması bilerek:
 * okunan satır aynı sira_gelis aralığıdır (gelis <= 24 saat önce), ikinci bir tarama eklenmez.
 * - bul_tuz / bul_ozet: gelişten 24 saat sonra (değişmedi).
 * - ad_sifreli: teslimden 24 saat sonra; iptalde gelişten 24 saat sonra; diğerlerinde gelişten 7 gün sonra.
 *   Teslim gelişten önce olamayacağı için bütün koşullar gelis <= 24 saat önce aralığının içindedir.
 * sira.teslim yoksa (goc-sonuc.sql uygulanmamış düzen) eski kural: ad da 24 saatte silinir.
 */
export async function adVeBulTemizlikSorgusu(db, simdi) {
  const sinirAd = simdi - AD_OMRU_MS;
  if (!(await sutunVar(db, "sira", "teslim"))) {
    return db
      .prepare(
        "UPDATE sira SET ad_sifreli = NULL, bul_tuz = NULL, bul_ozet = NULL " +
          "WHERE gelis <= ? AND (ad_sifreli IS NOT NULL OR bul_ozet IS NOT NULL)"
      )
      .bind(sinirAd);
  }
  const sinirUst = simdi - AD_SIFRELI_UST_OMUR_MS;
  const adSilinir = "(gelis <= ?2 OR durum = 'iptal' OR teslim <= ?1)";
  return db
    .prepare(
      "UPDATE sira SET ad_sifreli = CASE WHEN " + adSilinir + " THEN NULL ELSE ad_sifreli END, " +
        "bul_tuz = NULL, bul_ozet = NULL " +
        "WHERE gelis <= ?1 AND (bul_ozet IS NOT NULL OR (ad_sifreli IS NOT NULL AND " + adSilinir + "))"
    )
    .bind(sinirAd, sinirUst);
}

export async function temizle(db, simdi, env = null, ctx = null) {
  const sinirAd = simdi - AD_OMRU_MS;
  const sinirSatir = simdi - SATIR_OMRU_MS;
  // Gün toplamı, o günün ilk satırı 90 günü doldurduğunda bir kez yazılır (o an günün bütün satırları duruyor).
  // Sonraki saatlerde kalan satırlarla yeniden yazılmaz: yoksa silinenler toplamdan düşerdi.
  const ozet =
    "INSERT INTO gun_ozet (yaghane_id, gun, toplam_kg, toplam_yag_kg, islem_sayisi) " +
    "SELECT yaghane_id, gun, COALESCE(SUM(kg), 0), COALESCE(SUM(yag_kg), 0), COUNT(*) FROM sira " +
    "WHERE durum = 'bitti' AND gun IN (SELECT DISTINCT gun FROM sira WHERE gelis <= ?) GROUP BY yaghane_id, gun " +
    "ON CONFLICT(yaghane_id, gun) DO NOTHING";
  // YD9: süresi biten destek oturumları DESTEK_KAPANDI ile oturum silinmeden ÖNCE kapanır; 14 günlük hata/ekran sürümü
  // satırları ve konsol oturumları silinir. Göç (goc-destek.sql) yoksa sessizce geçer.
  await destekTemizle(db, simdi);
  // YD11: 60 gün görülmeyen cihazlar iptal edilir; süresi dolan davetlerin anahtar alanları silinir.
  await cihazTemizle(db, simdi);
  // YD15: süresi dolan açık nöbetler kapatılır (NOBET_BITTI); 90 günü dolan nöbet ve iptal kartları silinir.
  await izTemizle(db, simdi);
  const topluSonuc = await db.batch([
    db.prepare(ozet).bind(sinirSatir),
    await adVeBulTemizlikSorgusu(db, simdi),
    db.prepare("DELETE FROM sira WHERE gelis <= ?").bind(sinirSatir),
    db.prepare("DELETE FROM oturum WHERE bitis <= ?").bind(simdi),
    db.prepare("DELETE FROM giris_deneme WHERE zaman <= ?").bind(simdi - GUN_MS),
    db.prepare("DELETE FROM islem_kaydi WHERE zaman <= ?").bind(simdi - ISLEM_KAYDI_OMRU_MS),
    db.prepare("DELETE FROM kod_yedegi WHERE ayrilma <= ?").bind(simdi - YEDEK_OMRU_MS),
    db.prepare("DELETE FROM sayac WHERE gun < ?").bind(new Date(simdi - SAYAC_OMRU_GUN * GUN_MS).toISOString().slice(0, 10)),
  ]);
  const siraSilindi = Number((topluSonuc[2] && topluSonuc[2].meta && topluSonuc[2].meta.changes) || 0) > 0;
  const siraDegisti =
    Number((topluSonuc[1] && topluSonuc[1].meta && topluSonuc[1].meta.changes) || 0) > 0 || siraSilindi;
  if (siraSilindi) {
    await siraGunOzetSilinenleriYenile(db, sinirSatir);
  }
  // Şifreli liste maskesi 24 saatte silinir (YD19.4: şifreli adın uzayan ömrü maskeye uygulanmaz); göç uygulanmadıysa sessizce geçer.
  await db
    .prepare("UPDATE sira SET ad_maske = NULL WHERE gelis <= ? AND ad_maske IS NOT NULL")
    .bind(sinirAd)
    .run()
    .catch(() => {});
  // Bildirim aboneleri ayrı silinir: göç henüz uygulanmadıysa (tablo yoksa) yukarıdaki toplu temizlik etkilenmesin.
  await db
    .prepare("DELETE FROM bildirim_abone WHERE olusturma <= ?")
    .bind(simdi - BILDIRIM_OMRU_MS)
    .run()
    .catch(() => {});
  // FCM aboneleri (İP9-B) de aynı ömürle, aynı sebeple ayrı silinir.
  await db
    .prepare("DELETE FROM fcm_abone WHERE olusturma <= ?")
    .bind(simdi - BILDIRIM_OMRU_MS)
    .run()
    .catch(() => {});
  // Denetim olayları (goc-olay.sql) personel işlem izi sayılabilir; süresiz tutulmaz, 90 gün sonra silinir.
  // Tablo yoksa (göç uygulanmadıysa) sessizce geçer.
  await db
    .prepare("DELETE FROM olay WHERE zaman <= ?")
    .bind(simdi - OLAY_OMRU_MS)
    .run()
    .catch(() => {});
  // YD39 (goc-iz-2.sql): silinen kullanıcının giriş adı, son olayı silinince gider.
  await db
    .prepare("DELETE FROM silinen_kullanici WHERE zaman <= ?")
    .bind(simdi - OLAY_OMRU_MS)
    .run()
    .catch(() => {});
  // Şifreli plaka (goc-kantar.sql) 24 saatte silinir (YD19.4: şifreli adın uzayan ömrü plakaya uygulanmaz); göç uygulanmadıysa sessizce geçer.
  await db
    .prepare("UPDATE sira SET plaka_sifreli = NULL WHERE gelis <= ? AND plaka_sifreli IS NOT NULL")
    .bind(sinirAd)
    .run()
    .catch(() => {});
  // YD12 (goc-kabul.sql): kabul plakası 24 saatte temizlenir, kabul satırları 90 günde silinir.
  // sira.yer_sifreli satırla birlikte 90 gün şifreli tutulur ve DELETE FROM sira ile silinir.
  await db
    .prepare("UPDATE kabul SET plaka_sifreli = NULL WHERE olusturma <= ? AND plaka_sifreli IS NOT NULL")
    .bind(sinirAd)
    .run()
    .catch(() => {});
  await db
    .prepare("DELETE FROM kabul WHERE olusturma <= ?")
    .bind(sinirSatir)
    .run()
    .catch(() => {});
  // YD14 (goc-arac.sql): kabul_meta.arac_turu_sifreli 24 saatte NULL, kabul_meta ve kabul_tartim 90 günde silinir.
  // Kayıtlı arac tablosu kalıcıdır; saatlik temizlik silmez.
  await db
    .prepare("UPDATE kabul_meta SET arac_turu_sifreli = NULL WHERE olusturma <= ? AND arac_turu_sifreli IS NOT NULL")
    .bind(sinirAd)
    .run()
    .catch(() => {});
  await db
    .prepare("DELETE FROM kabul_meta WHERE olusturma <= ?")
    .bind(sinirSatir)
    .run()
    .catch(() => {});
  await db
    .prepare("DELETE FROM kabul_tartim WHERE zaman <= ?")
    .bind(sinirSatir)
    .run()
    .catch(() => {});
  // YD18 (D3): 90 günü dolan destek talepleri silinir. kota_sayac global tablodur, silinmez.
  await talepTemizle(db, simdi);
  // YD16 (goc-dolum.sql): sira_dolum satırları FK CASCADE ile silinir; göç varsa 90 gün üstü artıklar da temizlenir.
  await db
    .prepare("DELETE FROM sira_dolum WHERE zaman <= ?")
    .bind(sinirSatir)
    .run()
    .catch(() => {});
  if (siraDegisti) {
    await topluVeriSurumArtir(db, null);
  }
  // YD18.1 (Ek 2): saatlik kendini düzelten özet kontrolü (dün+bugün sira_gun_ozet, tank_bakiye, ambalaj_bakiye).
  await ozetleriDenetle(db, simdi, env, ctx);
}
