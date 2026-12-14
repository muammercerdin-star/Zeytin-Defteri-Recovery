-- YD15: İz kaydı ("kim yaptı": cihaz + personel), ortak cihaz nöbeti, personel QR kartları ve 10 dk düzeltme.
-- (docs/yaghane-mimari.md → "İz kaydı, ortak cihaz nöbeti ve 10 dk düzeltme (YD15)").
-- Ön koşul: goc-sms.sql, goc-istasyon.sql, goc-yetki.sql, goc-stok.sql, goc-destek.sql, goc-cihaz.sql,
-- goc-kabul.sql ve goc-arac.sql uygulanmış olmalı.
--
-- D1 hepsi-ya-hiç güvencesi: yeni tablolarda yalnız taban schema.sql içindeki yaghane(id) tablosuna
-- yabancı anahtar verilir; öteki tablolar arası DDL REFERENCES yoktur.
--
-- Ne ekler (KVKK / Sıfır Bilgi):
-- 1) cihaz.ortak (0/1, varsayılan 0): ortak kullanılan tablet/cihaz işareti.
-- 2) sira.olusturma, sira.olusturan_cihaz_id, sira.olusturan_personel_id, sira.duzeltme_no:
--    10 dakikalık kendi kaydını düzeltme kuralı ve ofiste yeniden etiket basımı için (kişisel veri yok).
-- 3) kabul.olusturan_cihaz_id, kabul.olusturan_personel_id: kabulü açan cihaz/personel kimliği.
-- 4) personel: çalışan adı (ad_sifreli) ve görev notu (gorev_sifreli) yalnız fabrika personel anahtarıyla şifreli.
-- 5) personel_kart: QR kart belirtecinin yalnız SHA-256 özeti (kart_ozet) ve 4 haneli kısa kart kodu (kisa_kod).
--    Düz belirteç sunucuda ASLA saklanmaz.
-- 6) nobet: ortak cihazda aktif/geçmiş nöbet kaydı (12 saat ya da gün başı 05:00'te kendiliğinden biter).
-- 7) olay YENİDEN KURULUR: cihaz_id, personel_id, kabul_id sütunları ve 9 yeni olay kodu eklenir.
--    Mevcut satırlar ve kimlikler korunur; goc_iz_denetim satır sayısı bekçisi DROP TABLE olay öncesi eşitliği zorlar.
--
-- Tekrar çalıştırma: tamamlanmış göçte ilk ALTER satırı "duplicate column" ile durur ve veriye dokunmaz.
-- Yarıda kalma: olay_yeni oluşup DROP TABLE olay öncesinde yarıda kalırsa olay tablosu sağlamdır; yeniden
-- çalıştırma hata verip durur. Önce SELECT COUNT(*) ile olay ve olay_yeni karşılaştırılmadan denenmez.
-- Göçten önce D1 Time Travel yedek noktası alınması önerilir.

ALTER TABLE cihaz ADD COLUMN ortak INTEGER NOT NULL DEFAULT 0 CHECK (ortak IN (0, 1));

ALTER TABLE sira ADD COLUMN olusturma INTEGER;
ALTER TABLE sira ADD COLUMN olusturan_cihaz_id INTEGER;
ALTER TABLE sira ADD COLUMN olusturan_personel_id INTEGER;
ALTER TABLE sira ADD COLUMN duzeltme_no INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS sira_olusturan ON sira (yaghane_id, olusturan_cihaz_id, id);

ALTER TABLE kabul ADD COLUMN olusturan_cihaz_id INTEGER;
ALTER TABLE kabul ADD COLUMN olusturan_personel_id INTEGER;

CREATE TABLE IF NOT EXISTS personel (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL REFERENCES yaghane(id),
  ad_sifreli TEXT NOT NULL CHECK (length(ad_sifreli) <= 160),
  gorev_sifreli TEXT CHECK (gorev_sifreli IS NULL OR length(gorev_sifreli) <= 240),
  anahtar_izi TEXT NOT NULL CHECK (length(anahtar_izi) BETWEEN 1 AND 32),
  aktif INTEGER NOT NULL DEFAULT 1 CHECK (aktif IN (0, 1)),
  olusturma INTEGER NOT NULL,
  guncelleme INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS personel_yaghane ON personel (yaghane_id, aktif, id);

CREATE TABLE IF NOT EXISTS personel_kart (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL REFERENCES yaghane(id),
  personel_id INTEGER NOT NULL,
  kart_ozet TEXT NOT NULL UNIQUE CHECK (length(kart_ozet) = 43),
  kisa_kod TEXT NOT NULL CHECK (kisa_kod GLOB '[0-9][0-9][0-9][0-9]'),
  olusturma INTEGER NOT NULL,
  iptal_zaman INTEGER
);
CREATE INDEX IF NOT EXISTS personel_kart_personel ON personel_kart (yaghane_id, personel_id, iptal_zaman);
CREATE UNIQUE INDEX IF NOT EXISTS personel_kart_kod ON personel_kart (yaghane_id, kisa_kod) WHERE iptal_zaman IS NULL;

CREATE TABLE IF NOT EXISTS nobet (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL REFERENCES yaghane(id),
  cihaz_id INTEGER NOT NULL,
  personel_id INTEGER NOT NULL,
  yontem TEXT NOT NULL CHECK (yontem IN ('qr', 'secim', 'kod')),
  baslama INTEGER NOT NULL,
  bitis_plan INTEGER NOT NULL,
  bitis INTEGER,
  bitis_sebep TEXT CHECK (bitis_sebep IS NULL OR bitis_sebep IN ('elle', 'yeni_nobet', 'sure', 'gun_basi', 'personel_pasif', 'cihaz_iptal'))
);
CREATE INDEX IF NOT EXISTS nobet_cihaz_acik ON nobet (cihaz_id, bitis);
CREATE INDEX IF NOT EXISTS nobet_yaghane_baslama ON nobet (yaghane_id, baslama);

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
    'KAYIT_DUZELTILDI', 'ARAC_EKLENDI', 'ARAC_SILINDI', 'NOBET_BASLADI', 'NOBET_BITTI'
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

INSERT INTO olay_yeni (id, yaghane_id, zaman, kod, sira_id, kasa_id, kullanici_id, eski, yeni, destek, islem)
  SELECT id, yaghane_id, zaman, kod, sira_id, kasa_id, kullanici_id, eski, yeni, destek, islem FROM olay ORDER BY id;

SELECT (SELECT COUNT(*) FROM olay) AS once, (SELECT COUNT(*) FROM olay_yeni) AS sonra;

-- Sayı bekçisi: kopyalanan satır sayısı kaynakla eşit değilse DROP TABLE olay'dan önce durur.
CREATE TABLE goc_iz_denetim (esit INTEGER NOT NULL CHECK (esit = 1));
INSERT INTO goc_iz_denetim (esit)
  SELECT CASE WHEN (SELECT COUNT(*) FROM olay) = (SELECT COUNT(*) FROM olay_yeni) THEN 1 ELSE 0 END;
DROP TABLE goc_iz_denetim;

DROP TABLE olay;
ALTER TABLE olay_yeni RENAME TO olay;
CREATE INDEX IF NOT EXISTS olay_yaghane ON olay (yaghane_id, id);
CREATE INDEX IF NOT EXISTS olay_destek ON olay (yaghane_id, destek, id);
CREATE INDEX IF NOT EXISTS olay_zaman ON olay (yaghane_id, zaman, id);
CREATE INDEX IF NOT EXISTS olay_kim ON olay (yaghane_id, cihaz_id, personel_id, id);

SELECT COUNT(*) AS olay_sonra FROM olay;
