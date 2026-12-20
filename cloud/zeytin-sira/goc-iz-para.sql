-- YD17.4 (P6): "Kim ne yaptı" para ve gün sonu işlem izleri — olay.kod CHECK listesine 5 yeni kod ekler:
-- TAHSILAT_ALINDI, MASRAF_EKLENDI, TESLIM_GERI_ALINDI, GUN_KAPATILDI, KASA_ACILIS.
--
-- Ön koşul: goc-iz.sql, goc-dolum.sql ve goc-duzeltme-sebep.sql (olay.sebep_sifreli) uygulanmış olmalı.
-- Göç sırası (YD17.4): önce goc-hak-tank.sql, sonra goc-iz-para.sql.
--
-- SIFIR BİLGİ: Yeni olay satırlarına düz metin tutar ya da isim YAZILMAZ; yalnız kimlikler (sira_id, kasa_id,
-- cihaz_id, personel_id, kullanici_id) ve gün sonu/açılışta gün sayısı (YYYYAAGG) + sürüm durur. Tutarlar
-- tarayıcıda ilgili şifreli kasa/cari/kapanış/açılış satırı çözülerek gösterilir.
--
-- Korunanlar: mevcut 15 sütunun tamamı (sebep_sifreli dahil) ve 4 indeks (olay_yaghane, olay_destek,
-- olay_zaman, olay_kim). olay tablosuna bağlı yabancı anahtar veya tetikleyici yoktur.
--
-- Tekrar çalıştırma koruması: olay tablosu zaten TAHSILAT_ALINDI içeriyorsa ilk bekçi tablo CHECK hatasıyla
-- durur; olay tablosuna dokunulmaz, veri bozulmaz.
-- Yarıda kalma: olay_yeni oluşup DROP TABLE olay öncesinde yarıda kalırsa olay tablosu sağlamdır;
-- sayı bekçisi (goc_iz_para_denetim) kaynak ve hedef satır sayısı eşit değilse DROP öncesinde durur.

CREATE TABLE goc_iz_para_tekrar (yeni_mi INTEGER NOT NULL CHECK (yeni_mi = 1));
INSERT INTO goc_iz_para_tekrar (yeni_mi)
  SELECT CASE
    WHEN COALESCE((SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'olay'), '') LIKE '%TAHSILAT_ALINDI%'
    THEN 0
    ELSE 1
  END;
DROP TABLE goc_iz_para_tekrar;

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
    'YAG_GIRILDI', 'YAG_DUZELTILDI',
    'TAHSILAT_ALINDI', 'MASRAF_EKLENDI', 'TESLIM_GERI_ALINDI', 'GUN_KAPATILDI', 'KASA_ACILIS'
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
  kabul_id INTEGER,
  sebep_sifreli TEXT CHECK (sebep_sifreli IS NULL OR (length(sebep_sifreli) BETWEEN 40 AND 600 AND sebep_sifreli GLOB '1.*'))
);

INSERT INTO olay_yeni (
  id, yaghane_id, zaman, kod, sira_id, kasa_id, kullanici_id, eski, yeni,
  destek, islem, cihaz_id, personel_id, kabul_id, sebep_sifreli
)
  SELECT
    id, yaghane_id, zaman, kod, sira_id, kasa_id, kullanici_id, eski, yeni,
    destek, islem, cihaz_id, personel_id, kabul_id, sebep_sifreli
  FROM olay
  ORDER BY id;

SELECT (SELECT COUNT(*) FROM olay) AS once, (SELECT COUNT(*) FROM olay_yeni) AS sonra;

-- Sayı bekçisi: kopyalanan satır sayısı kaynakla eşit değilse DROP TABLE olay'dan önce durur.
CREATE TABLE goc_iz_para_denetim (esit INTEGER NOT NULL CHECK (esit = 1));
INSERT INTO goc_iz_para_denetim (esit)
  SELECT CASE WHEN (SELECT COUNT(*) FROM olay) = (SELECT COUNT(*) FROM olay_yeni) THEN 1 ELSE 0 END;
DROP TABLE goc_iz_para_denetim;

DROP TABLE olay;
ALTER TABLE olay_yeni RENAME TO olay;
CREATE INDEX IF NOT EXISTS olay_yaghane ON olay (yaghane_id, id);
CREATE INDEX IF NOT EXISTS olay_destek ON olay (yaghane_id, destek, id);
CREATE INDEX IF NOT EXISTS olay_zaman ON olay (yaghane_id, zaman, id);
CREATE INDEX IF NOT EXISTS olay_kim ON olay (yaghane_id, cihaz_id, personel_id, id);

SELECT COUNT(*) AS olay_sonra FROM olay;
