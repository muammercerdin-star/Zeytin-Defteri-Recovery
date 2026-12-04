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
  db.exec("DROP INDEX IF EXISTS olay_yaghane");
  db.exec("DROP TABLE IF EXISTS olay");
  db.exec("DROP TABLE IF EXISTS patron_cihaz");
  for (const [tablo, sutun] of GOC_PATRON_SUTUNLARI) {
    db.exec("ALTER TABLE " + tablo + " DROP COLUMN " + sutun);
  }
}
