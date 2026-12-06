-- UYARI: Bu göç olay tablosunu YENİDEN KURAR (SQLite'ta CHECK sonradan değiştirilemez). "IF NOT EXISTS" ile
-- korunmaz; bilerek öyle yazıldı. Sıra: önce goc-olay.sql ve goc-olay-kod.sql uygulanmış olmalı, sonra bu dosya.
-- (goc-olay-kod.sql bundan sonra çalıştırılırsa SMS_DURDU satırları varken hata verip durur.)
-- * Önceki çalıştırma olay aşamasında yarıda kaldıysa (olay_yeni duruyorsa) CREATE TABLE olay_yeni satırı
--   "table olay_yeni already exists" hatasıyla DURUR ve olay tablosuna dokunmaz; olay ve olay_yeni satır
--   sayıları karşılaştırılmadan yeniden denenmez.
-- * Tamamlanmış göçün tekrar çalıştırılması olay verisine dokunmaz; ilk ALTER satırı "duplicate column"
--   hatasıyla durur (yaghane sütunları zaten eklenmiş demektir).
--
-- T11 (docs/yaghane-mimari.md §K):
-- 1) olay.kod CHECK listesi: goc-olay-kod.sql'deki 11 kod + 'SMS_DURDU'. Kimlikler ve satırlar korunur.
-- 2) yaghane: sms_acik (varsayılan 0), sms_esik_kisi (1..10, varsayılan 2), sms_saglayici,
--    sms_gunluk_limit (varsayılan 200), sms_durdu_zaman.
-- 3) sms_kuyruk: şifreli geçici numara kuyruğu (gönderilince / iptalde / teslimde tel_sifreli NULL yapılır).
--    Yabancı anahtar yok, çünkü sıra satırları 90 günde silinir.
-- Canlı D1'de bir kez, GitHub Actions "sira-goc" akışıyla çalıştırılır.

SELECT COUNT(*) AS olay_once FROM olay;

CREATE TABLE olay_yeni (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL,
  zaman INTEGER NOT NULL,
  kod TEXT NOT NULL CHECK (kod IN (
    'IPTAL', 'KILO_DEGISTI', 'TARIFE_ALTI', 'KASA_SILINDI', 'HAT_DURDU', 'RANDIMAN',
    'CARI_DUZELTME', 'KASA_EZILDI', 'KAPANIS_DEGISTI', 'STOK_UYARI', 'TARTIM_DEGISTI',
    'SMS_DURDU'
  )),
  sira_id INTEGER,
  kasa_id INTEGER,
  kullanici_id INTEGER,
  eski REAL,
  yeni REAL
);

INSERT INTO olay_yeni (id, yaghane_id, zaman, kod, sira_id, kasa_id, kullanici_id, eski, yeni)
  SELECT id, yaghane_id, zaman, kod, sira_id, kasa_id, kullanici_id, eski, yeni FROM olay ORDER BY id;

SELECT (SELECT COUNT(*) FROM olay) AS once, (SELECT COUNT(*) FROM olay_yeni) AS sonra;

-- Sayı bekçisi: kopyalanan satır sayısı kaynakla eşit değilse DROP TABLE olay'dan önce durur.
CREATE TABLE goc_sms_denetim (esit INTEGER NOT NULL CHECK (esit = 1));
INSERT INTO goc_sms_denetim (esit)
  SELECT CASE WHEN (SELECT COUNT(*) FROM olay) = (SELECT COUNT(*) FROM olay_yeni) THEN 1 ELSE 0 END;
DROP TABLE goc_sms_denetim;

DROP TABLE olay;
ALTER TABLE olay_yeni RENAME TO olay;
CREATE INDEX IF NOT EXISTS olay_yaghane ON olay (yaghane_id, id);

SELECT COUNT(*) AS olay_sonra FROM olay;

ALTER TABLE yaghane ADD COLUMN sms_acik INTEGER NOT NULL DEFAULT 0 CHECK (sms_acik IN (0, 1));
ALTER TABLE yaghane ADD COLUMN sms_esik_kisi INTEGER NOT NULL DEFAULT 2 CHECK (sms_esik_kisi BETWEEN 1 AND 10);
ALTER TABLE yaghane ADD COLUMN sms_saglayici TEXT DEFAULT NULL;
ALTER TABLE yaghane ADD COLUMN sms_gunluk_limit INTEGER NOT NULL DEFAULT 200;
ALTER TABLE yaghane ADD COLUMN sms_durdu_zaman INTEGER DEFAULT NULL;

CREATE TABLE IF NOT EXISTS sms_kuyruk (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL,
  sira_id INTEGER NOT NULL,
  olay_tur TEXT NOT NULL CHECK (olay_tur IN ('SIRA_YAKLASTI', 'SIKIM_BITTI', 'RANDEVU_HATIRLATMA')),
  tel_sifreli TEXT,
  durum TEXT NOT NULL DEFAULT 'BEKLIYOR' CHECK (durum IN ('BEKLIYOR', 'GONDERILDI', 'HATA', 'IPTAL')),
  deneme INTEGER NOT NULL DEFAULT 0,
  hata_kod TEXT NULL,
  op_id TEXT UNIQUE,
  olusturma_zaman INTEGER NOT NULL,
  tetik_zaman INTEGER NULL,
  gonderim_zaman INTEGER NULL
);

CREATE INDEX IF NOT EXISTS sms_kuyruk_yaghane ON sms_kuyruk (yaghane_id, durum, tetik_zaman);
CREATE INDEX IF NOT EXISTS sms_kuyruk_sira ON sms_kuyruk (sira_id);
