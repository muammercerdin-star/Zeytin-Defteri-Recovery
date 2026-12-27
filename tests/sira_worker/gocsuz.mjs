// Faz 1 göçleri (goc-patron.sql, goc-olay.sql) uygulanmamış veritabanını taklit eder: schema.sql'den kurulan
// test veritabanından bu göçlerin eklediği sütun ve tablolar düşürülür.
export const GOC_PATRON_SUTUNLARI = [
  ["kullanici", "patron"],
  ["kullanici", "olay_son_okunan"],
  ["yaghane", "hat_esik_dk"],
  ["yaghane", "kantar_acik"],
  ["yaghane", "kasa_acik"],
];

export function gocsuzYap(db) {
  // Faz 1 göçleri yoksa T3a göçü (goc-cari.sql) ve T4a göçü (goc-kasa.sql) de yoktur.
  gocsuzGoz(db);
  gocsuzCari(db);
  gocsuzKantar(db);
  db.exec("DROP INDEX IF EXISTS olay_yaghane");
  db.exec("DROP TABLE IF EXISTS olay");
  db.exec("DROP TABLE IF EXISTS patron_cihaz");
  for (const [tablo, sutun] of GOC_PATRON_SUTUNLARI) {
    db.exec("ALTER TABLE " + tablo + " DROP COLUMN " + sutun);
  }
}

/** goc-cari.sql (T3a) uygulanmamış veritabanı: üretici / cari tabloları ve eklenen sütunlar düşürülür. */
export function gocsuzCari(db) {
  // goc-cari yoksa ondan sonra gelen goc-kasa da yoktur.
  gocsuzKasa(db);
  for (const indeks of ["uretici_yaghane", "cari_uretici", "cari_yaghane", "cari_sira"]) {
    db.exec("DROP INDEX IF EXISTS " + indeks);
  }
  db.exec("DROP TABLE IF EXISTS cari_hareket");
  db.exec("DROP TABLE IF EXISTS uretici");
  for (const [tablo, sutun] of [["sira", "uretici_id"], ["yaghane", "teneke16_kurus"], ["yaghane", "bidon5_kurus"]]) {
    db.exec("ALTER TABLE " + tablo + " DROP COLUMN " + sutun);
  }
}

/** goc-kasa.sql (T4a) uygulanmamış veritabanı: kasa defteri ve gün sonu tabloları düşürülür. */
export function gocsuzKasa(db) {
  gocsuzBakim(db);
  for (const indeks of ["kasa_gun", "kasa_yaghane", "kasa_cari"]) {
    db.exec("DROP INDEX IF EXISTS " + indeks);
  }
  db.exec("DROP TABLE IF EXISTS kasa_hareket");
  db.exec("DROP TABLE IF EXISTS gun_kapanis");
}

/** goc-kantar.sql (T8) uygulanmamış veritabanı: sira kantar sütunları düşürülür. */
export function gocsuzKantar(db) {
  for (const sutun of ["brut_kg", "ara_kg", "dara_kg", "plaka_sifreli", "tartim_kaynak"]) {
    db.exec("ALTER TABLE sira DROP COLUMN " + sutun);
  }
}

/** goc-bakim.sql (T13) uygulanmamış veritabanı: makine ve bakım tabloları düşürülür. */
export function gocsuzBakim(db) {
  for (const indeks of ["bakim_makine", "bakim_yaghane", "makine_yaghane"]) {
    db.exec("DROP INDEX IF EXISTS " + indeks);
  }
  db.exec("DROP TABLE IF EXISTS bakim_kayit");
  db.exec("DROP TABLE IF EXISTS makine");
  db.exec("ALTER TABLE yaghane DROP COLUMN bakim_acik");
}

/** goc-goz-panel.sql (YD65) uygulanmamış veritabanı: göz ayarı ve sıra-göz tabloları düşürülür. */
export function gocsuzGoz(db) {
  db.exec("DROP INDEX IF EXISTS sira_goz_sira");
  db.exec("DROP TABLE IF EXISTS sira_goz");
  db.exec("DROP TABLE IF EXISTS goz_ayar");
}
