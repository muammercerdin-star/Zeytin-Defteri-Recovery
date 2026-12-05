-- UYARI: Bu göç olay tablosunu YENİDEN KURAR (SQLite'ta CHECK sonradan değiştirilemez). "IF NOT EXISTS" ile
-- korunmaz; bilerek öyle yazıldı. Sıra: önce goc-olay.sql uygulanmış olmalı, sonra bu dosya, sonra goc-cari.sql.
-- * Temiz ikinci çalıştırma zararsızdır: tablo aynı CHECK ile yeniden kurulur, satırlar ve kimlikleri korunur.
-- * Önceki çalıştırma yarıda kaldıysa (olay_yeni tablosu duruyorsa) ilk satır "table olay_yeni already exists"
--   hatasıyla DURUR ve hiçbir şeye dokunmaz. O durumda veriye bakmadan yeniden denenmez; önce olay ve olay_yeni
--   tablolarının satır sayıları karşılaştırılır.
--
-- T3a (docs/yaghane-mimari.md §J): olay.kod CHECK listesi sonraki fazların kodlarıyla genişler:
-- mevcut 6 kod + CARI_DUZELTME, KASA_EZILDI, KAPANIS_DEGISTI, STOK_UYARI, TARTIM_DEGISTI.
-- KİŞİSEL VERİ YOK: sütunlar aynen kalır (kod, kimlikler, eski/yeni sayı). İsim, telefon, plaka ya da tutar yazılmaz.
-- Kimlik sayacı: olay.id INTEGER PRIMARY KEY'dir (AUTOINCREMENT yok, sqlite_sequence kullanılmaz). Satırlar
-- kimlikleriyle kopyalandığı için en büyük kimlik aynı kalır; yeni olay eski bir kimliği almaz.
-- Canlı D1'de bir kez, GitHub Actions "sira-goc" akışıyla çalıştırılır.
CREATE TABLE olay_yeni (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL,
  zaman INTEGER NOT NULL,
  kod TEXT NOT NULL CHECK (kod IN (
    'IPTAL', 'KILO_DEGISTI', 'TARIFE_ALTI', 'KASA_SILINDI', 'HAT_DURDU', 'RANDIMAN',
    'CARI_DUZELTME', 'KASA_EZILDI', 'KAPANIS_DEGISTI', 'STOK_UYARI', 'TARTIM_DEGISTI'
  )),
  sira_id INTEGER,
  kasa_id INTEGER,
  kullanici_id INTEGER,
  eski REAL,
  yeni REAL
);
INSERT INTO olay_yeni (id, yaghane_id, zaman, kod, sira_id, kasa_id, kullanici_id, eski, yeni)
  SELECT id, yaghane_id, zaman, kod, sira_id, kasa_id, kullanici_id, eski, yeni FROM olay ORDER BY id;
DROP TABLE olay;
ALTER TABLE olay_yeni RENAME TO olay;
CREATE INDEX IF NOT EXISTS olay_yaghane ON olay (yaghane_id, id);
