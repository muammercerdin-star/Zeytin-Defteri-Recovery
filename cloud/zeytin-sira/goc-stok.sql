-- T5: Yağ deposu, ambalaj ve pirina takibi (docs/yaghane-mimari.md §K / Yol haritası T5).
-- Sıra: goc-olay.sql, goc-olay-kod.sql, goc-cari.sql, goc-kasa.sql, goc-sms.sql ve goc-bakim.sql'den SONRA.
-- UYARI: Bu göç olay tablosunu CHECK listesini doğrulayarak YENİDEN KURAR (SQLite'ta CHECK sonradan değiştirilemez).
-- * Tamamlanmış göçün tekrar çalıştırılması ilk ALTER satırında "duplicate column" hatasıyla durur; olay verisine dokunmaz.
-- * Önceki çalıştırma yarıda kaldıysa (olay_yeni duruyorsa) CREATE TABLE olay_yeni satırı hatayla durur.
-- * Satır sayısı bekçisi (goc_stok_denetim) kopyalama öncesi ve sonrası sayı eşit değilse DROP TABLE olay'dan önce durur.
-- KİŞİSEL VERİ VE FİYAT ŞİFRELİ: stok_hareket.aciklama_sifreli ve ambalaj_hareket.aciklama_sifreli (sebep, tedarikçi,
-- birim fiyat, tutar, not) tarayıcıda fabrika anahtarıyla şifrelenir ("1." + b64u(iv || şifreli)). Sunucu okuyamaz.
-- Düz duranlar: tank adı/türü/kapasitesi, litre, ambalaj adedi, günlük pirina tonu, sıra ve üretici kimlikleri, op_id.
-- Telefon numarası hiçbir sütunda yoktur.
-- Canlı D1'de bir kez GitHub Actions "sira-goc" akışıyla çalıştırılır; kendiniz çalıştırmayın.

ALTER TABLE yaghane ADD COLUMN teneke16_esik INTEGER NOT NULL DEFAULT 20 CHECK (teneke16_esik >= 0 AND teneke16_esik <= 100000);
ALTER TABLE yaghane ADD COLUMN bidon5_esik INTEGER NOT NULL DEFAULT 20 CHECK (bidon5_esik >= 0 AND bidon5_esik <= 100000);

CREATE TABLE IF NOT EXISTS tank (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL,
  ad TEXT NOT NULL CHECK (length(ad) BETWEEN 1 AND 60),
  tur TEXT NOT NULL CHECK (tur IN ('HAK', 'ALIM', 'EMANET', 'DIGER')),
  kapasite_lt REAL NOT NULL CHECK (kapasite_lt > 0 AND kapasite_lt <= 1000000),
  aktif INTEGER NOT NULL DEFAULT 1 CHECK (aktif IN (0, 1))
);

CREATE TABLE IF NOT EXISTS stok_hareket (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL,
  tank_id INTEGER NOT NULL,
  zaman INTEGER NOT NULL,
  lt REAL NOT NULL CHECK (lt > 0 AND lt <= 1000000),
  yon TEXT NOT NULL CHECK (yon IN ('GIRIS', 'CIKIS')),
  sira_id INTEGER NULL,
  uretici_id INTEGER NULL,
  aciklama_sifreli TEXT NULL CHECK (aciklama_sifreli IS NULL OR length(aciklama_sifreli) <= 2000),
  op_id TEXT UNIQUE,
  silindi INTEGER NOT NULL DEFAULT 0 CHECK (silindi IN (0, 1))
);

CREATE TABLE IF NOT EXISTS ambalaj_hareket (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL,
  tur TEXT NOT NULL CHECK (tur IN ('TENEKE16', 'BIDON5', 'DIGER')),
  adet INTEGER NOT NULL CHECK (adet > 0 AND adet <= 1000000),
  yon TEXT NOT NULL CHECK (yon IN ('GIRIS', 'CIKIS')),
  sira_id INTEGER NULL,
  aciklama_sifreli TEXT NULL CHECK (aciklama_sifreli IS NULL OR length(aciklama_sifreli) <= 2000),
  zaman INTEGER NOT NULL,
  op_id TEXT UNIQUE,
  silindi INTEGER NOT NULL DEFAULT 0 CHECK (silindi IN (0, 1))
);

CREATE TABLE IF NOT EXISTS pirina (
  yaghane_id INTEGER NOT NULL,
  gun TEXT NOT NULL,
  ton REAL NOT NULL CHECK (ton >= 0 AND ton <= 100000),
  PRIMARY KEY (yaghane_id, gun)
);

CREATE INDEX IF NOT EXISTS tank_yaghane ON tank (yaghane_id, aktif, id);
CREATE INDEX IF NOT EXISTS stok_yaghane ON stok_hareket (yaghane_id, id);
CREATE INDEX IF NOT EXISTS stok_tank ON stok_hareket (yaghane_id, tank_id, silindi);
CREATE INDEX IF NOT EXISTS stok_sira ON stok_hareket (yaghane_id, sira_id, zaman);
CREATE INDEX IF NOT EXISTS stok_uretici ON stok_hareket (yaghane_id, uretici_id, silindi);
CREATE INDEX IF NOT EXISTS ambalaj_yaghane ON ambalaj_hareket (yaghane_id, id);
CREATE INDEX IF NOT EXISTS ambalaj_tur ON ambalaj_hareket (yaghane_id, tur, silindi);
CREATE INDEX IF NOT EXISTS ambalaj_sira ON ambalaj_hareket (yaghane_id, sira_id, zaman);
CREATE INDEX IF NOT EXISTS pirina_yaghane ON pirina (yaghane_id, gun);

SELECT COUNT(*) AS olay_kopya_oncesi FROM olay;

CREATE TABLE olay_yeni (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL,
  zaman INTEGER NOT NULL,
  kod TEXT NOT NULL CHECK (kod IN (
    'IPTAL', 'KILO_DEGISTI', 'TARIFE_ALTI', 'KASA_SILINDI', 'HAT_DURDU', 'RANDIMAN',
    'CARI_DUZELTME', 'KASA_EZILDI', 'KAPANIS_DEGISTI', 'STOK_UYARI', 'TARTIM_DEGISTI',
    'SMS_DURDU', 'BAKIM_UYARI', 'ARIZA_KAYDI'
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

CREATE TABLE goc_stok_denetim (esit INTEGER NOT NULL CHECK (esit = 1));
INSERT INTO goc_stok_denetim (esit)
  SELECT CASE WHEN (SELECT COUNT(*) FROM olay) = (SELECT COUNT(*) FROM olay_yeni) THEN 1 ELSE 0 END;
DROP TABLE goc_stok_denetim;

DROP TABLE olay;
ALTER TABLE olay_yeni RENAME TO olay;
CREATE INDEX IF NOT EXISTS olay_yaghane ON olay (yaghane_id, id);

SELECT COUNT(*) AS olay_son_sayi FROM olay;
