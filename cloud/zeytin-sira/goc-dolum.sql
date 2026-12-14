-- YD16: Yağcı istasyonu — tank sayacı, bidon kırılımı, fabrikadan teneke/bidon adedi,
-- yeşil bidon litresi ve SKT ay ayarı, YAG_GIRILDI / YAG_DUZELTILDI denetim olayları.
-- (docs/yaghane-mimari.md → "Yağcı istasyonu (YD16)").
-- Ön koşul: goc-sms.sql, goc-istasyon.sql, goc-yetki.sql, goc-stok.sql, goc-destek.sql,
-- goc-cihaz.sql, goc-kabul.sql, goc-arac.sql ve goc-iz.sql uygulanmış olmalı.
--
-- D1 hepsi-ya-hiç güvencesi: yeni tabloda yalnız taban schema.sql içinde her zaman bulunan
-- sira(id) (ON DELETE CASCADE — 90 gün temizliği için) ve yaghane(id) tablolarına başvurulur.
-- Kişisel veri yoktur; bütün sütunlar sayıdır.
--
-- Tekrar çalıştırma: tamamlanmış göçte ilk ALTER satırı "duplicate column" ile durur.
-- Yarıda kalma: olay_yeni oluşup DROP TABLE olay öncesinde yarıda kalırsa olay tablosu sağlamdır;
-- yeniden çalıştırmadan önce SELECT COUNT(*) karşılaştırılmalıdır.

ALTER TABLE yaghane ADD COLUMN yesil_bidon_lt INTEGER NOT NULL DEFAULT 55 CHECK (yesil_bidon_lt BETWEEN 1 AND 250);
ALTER TABLE yaghane ADD COLUMN skt_ay INTEGER NOT NULL DEFAULT 12 CHECK (skt_ay BETWEEN 1 AND 36);

CREATE TABLE IF NOT EXISTS sira_dolum (
  sira_id INTEGER PRIMARY KEY REFERENCES sira(id) ON DELETE CASCADE,
  yaghane_id INTEGER NOT NULL REFERENCES yaghane(id),
  tank_lt REAL NOT NULL CHECK (tank_lt > 0 AND tank_lt <= 100000),
  bidon_lt REAL NOT NULL CHECK (bidon_lt >= 1 AND bidon_lt <= 250),
  dolu_adet INTEGER NOT NULL DEFAULT 0 CHECK (dolu_adet BETWEEN 0 AND 200),
  yarim_lt REAL NOT NULL DEFAULT 0 CHECK (yarim_lt >= 0 AND yarim_lt <= 1000),
  teneke16_adet INTEGER NOT NULL DEFAULT 0 CHECK (teneke16_adet BETWEEN 0 AND 200),
  bidon5_adet INTEGER NOT NULL DEFAULT 0 CHECK (bidon5_adet BETWEEN 0 AND 200),
  fark_lt REAL NOT NULL DEFAULT 0,
  fark_onaylandi INTEGER NOT NULL DEFAULT 0 CHECK (fark_onaylandi IN (0, 1)),
  cihaz_id INTEGER,
  personel_id INTEGER,
  zaman INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sira_dolum_yaghane ON sira_dolum (yaghane_id, sira_id);

SELECT COUNT(*) AS olay_kopya_oncesi FROM olay;

CREATE TABLE olay_yeni (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL,
  zaman INTEGER NOT NULL,
  kod TEXT NOT NULL CHECK (kod IN (
    'IPTAL', 'KILO_DEGISTI', 'TARIFE_ALTI', 'KASA_SILINDI', 'HAT_DURDU', 'RANDIMAN',
    'CARI_DUZELTME', 'KASA_EZILDI', 'KAPANIS_DEGISTI', 'STOK_UYARI', 'TARTIM_DEGISTI',
    'SMS_DURDU', 'BAKIM_UYARI', 'ARIZA_KAYDI',
    'DESTEK_ACILDI', 'DESTEK_KAPANDI', 'DESTEK_ISLEM',
    'CIHAZ_EKLENDI', 'CIHAZ_IPTAL',
    'KABUL_ACILDI', 'PARCA_KAYDEDILDI', 'DARA_ALINDI', 'KABUL_IPTAL',
    'KAYIT_DUZELTILDI', 'ARAC_EKLENDI', 'ARAC_SILINDI', 'NOBET_BASLADI', 'NOBET_BITTI',
    'YAG_GIRILDI', 'YAG_DUZELTILDI'
  )),
  sira_id INTEGER,
  kasa_id INTEGER,
  kullanici_id INTEGER,
  eski REAL,
  yeni REAL,
  destek INTEGER NOT NULL DEFAULT 0 CHECK (destek IN (0, 1)),
  islem TEXT CHECK (islem IS NULL OR (islem GLOB '[a-z_]*' AND length(islem) BETWEEN 1 AND 24)),
  cihaz_id INTEGER,
  personel_id INTEGER,
  kabul_id INTEGER
);

INSERT INTO olay_yeni (id, yaghane_id, zaman, kod, sira_id, kasa_id, kullanici_id, eski, yeni, destek, islem, cihaz_id, personel_id, kabul_id)
  SELECT id, yaghane_id, zaman, kod, sira_id, kasa_id, kullanici_id, eski, yeni, destek, islem, cihaz_id, personel_id, kabul_id FROM olay ORDER BY id;

SELECT (SELECT COUNT(*) FROM olay) AS once, (SELECT COUNT(*) FROM olay_yeni) AS sonra;

-- Sayı bekçisi: kopyalanan satır sayısı kaynakla eşit değilse DROP TABLE olay'dan önce durur.
CREATE TABLE goc_dolum_denetim (esit INTEGER NOT NULL CHECK (esit = 1));
INSERT INTO goc_dolum_denetim (esit)
  SELECT CASE WHEN (SELECT COUNT(*) FROM olay) = (SELECT COUNT(*) FROM olay_yeni) THEN 1 ELSE 0 END;
DROP TABLE goc_dolum_denetim;

DROP TABLE olay;
ALTER TABLE olay_yeni RENAME TO olay;
CREATE INDEX IF NOT EXISTS olay_yaghane ON olay (yaghane_id, id);
CREATE INDEX IF NOT EXISTS olay_destek ON olay (yaghane_id, destek, id);
CREATE INDEX IF NOT EXISTS olay_zaman ON olay (yaghane_id, zaman, id);
CREATE INDEX IF NOT EXISTS olay_kim ON olay (yaghane_id, cihaz_id, personel_id, id);

SELECT COUNT(*) AS olay_sonra FROM olay;
