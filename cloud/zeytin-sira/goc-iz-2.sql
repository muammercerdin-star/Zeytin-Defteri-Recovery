-- YD39: "Kim ne yaptı" tamamlanır — olay.kod CHECK listesine 7 yeni kod: AYAR_DEGISTI, KULLANICI_EKLENDI,
-- KULLANICI_SILINDI, TESLIM_EDILDI, DEPO_HAREKETI, AMBALAJ_HAREKETI, PIRINA_YAZILDI. Ayrıca silinen_kullanici tablosu:
-- silinen personelin KULLANICI ADI (kullanici tablosunda zaten düz duran giriş adı) olaylarıyla aynı süre, 90 gün durur.
--
-- Ön koşul: goc-iz-para.sql uygulanmış olmalı. SIFIR BİLGİ: müşteri adı, telefon, tahsilat tutarı ve açıklama YAZILMAZ;
-- yalnız kimlikler, ayar değerleri, litre, adet ve ton durur.
-- Tekrar çalıştırma koruması: olay tablosu AYAR_DEGISTI içeriyorsa ilk bekçi CHECK hatasıyla durur, veriye dokunulmaz.
-- Yarıda kalma: DROP öncesi durursa olay sağlamdır. silinen_kullanici EN SON oluşur; yeni kod yalnız o varken yazar.

CREATE TABLE goc_iz_iki_tekrar (yeni_mi INTEGER NOT NULL CHECK (yeni_mi = 1));
INSERT INTO goc_iz_iki_tekrar (yeni_mi)
  SELECT CASE
    WHEN COALESCE((SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'olay'), '') LIKE '%AYAR_DEGISTI%'
    THEN 0
    ELSE 1
  END;
DROP TABLE goc_iz_iki_tekrar;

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
    'TAHSILAT_ALINDI', 'MASRAF_EKLENDI', 'TESLIM_GERI_ALINDI', 'GUN_KAPATILDI', 'KASA_ACILIS',
    'AYAR_DEGISTI', 'KULLANICI_EKLENDI', 'KULLANICI_SILINDI', 'TESLIM_EDILDI',
    'DEPO_HAREKETI', 'AMBALAJ_HAREKETI', 'PIRINA_YAZILDI'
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
CREATE TABLE goc_iz_iki_denetim (esit INTEGER NOT NULL CHECK (esit = 1));
INSERT INTO goc_iz_iki_denetim (esit)
  SELECT CASE WHEN (SELECT COUNT(*) FROM olay) = (SELECT COUNT(*) FROM olay_yeni) THEN 1 ELSE 0 END;
DROP TABLE goc_iz_iki_denetim;

DROP TABLE olay;
ALTER TABLE olay_yeni RENAME TO olay;
CREATE INDEX IF NOT EXISTS olay_yaghane ON olay (yaghane_id, id);
CREATE INDEX IF NOT EXISTS olay_destek ON olay (yaghane_id, destek, id);
CREATE INDEX IF NOT EXISTS olay_zaman ON olay (yaghane_id, zaman, id);
CREATE INDEX IF NOT EXISTS olay_kim ON olay (yaghane_id, cihaz_id, personel_id, id);

SELECT COUNT(*) AS olay_sonra FROM olay;

-- EN SON ADIM: bu tablo hem silinen adları tutar hem de "göç tamam" işaretidir.
CREATE TABLE IF NOT EXISTS silinen_kullanici (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL,
  kullanici_adi TEXT NOT NULL CHECK (length(kullanici_adi) BETWEEN 1 AND 60),
  zaman INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS silinen_kullanici_yaghane ON silinen_kullanici (yaghane_id, id);
