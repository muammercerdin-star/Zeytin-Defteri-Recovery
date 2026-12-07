-- T13: Makine ve bakım takibi (docs/yaghane-mimari.md §K). goc-kasa.sql ve goc-sms.sql'den SONRA.
-- UYARI: Bu göç olay tablosunu yeni CHECK listesiyle YENİDEN KURAR (goc-olay-kod.sql deseni; SQLite'ta CHECK sonradan
-- değiştirilemez). Olay satırları ve kimlikleri korunur; olay_yeni tablosu duruyorsa ilk adımda hatayla DURUR.
-- KİŞİSEL VERİ ŞİFRELİ: bakim_kayit içindeki yapılan iş, değişen parça, usta adı, tutar (kuruş) ve not tarayıcıda
-- fabrika anahtarıyla şifrelenir (veri_sifreli: "1." + b64u(iv || şifreli)). Sunucu bunları okuyamaz.
-- Düz duranlar: makine adı ve türü (işletme ekipmanı), çalışma saati, duruş dakikası, kasa işlem bağlantısı, zaman,
-- op_id ve iptal işareti. Telefon numarası yoktur.
-- Canlı D1'de bir kez GitHub Actions "sira-goc" akışıyla çalıştırılır; kendiniz çalıştırmayın.

CREATE TABLE IF NOT EXISTS makine (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL,
  ad TEXT NOT NULL CHECK (length(ad) BETWEEN 1 AND 60),
  tur TEXT NOT NULL CHECK (tur IN ('KIRICI', 'MALAKSOR', 'DEKANTOR', 'SEPARATOR', 'KANTAR', 'DIGER')),
  periyot_saat REAL NOT NULL DEFAULT 500 CHECK (periyot_saat > 0 AND periyot_saat <= 100000),
  sayac_baz_saat REAL NOT NULL DEFAULT 0 CHECK (sayac_baz_saat >= 0),
  sayac_baz_zaman INTEGER,
  son_bakim_saat REAL NOT NULL DEFAULT 0 CHECK (son_bakim_saat >= 0),
  aktif INTEGER NOT NULL DEFAULT 1 CHECK (aktif IN (0, 1)),
  surum INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS bakim_kayit (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL,
  makine_id INTEGER NOT NULL,
  tur TEXT NOT NULL CHECK (tur IN ('PERIYODIK', 'ARIZA', 'PARCA')),
  calisma_saati REAL NOT NULL CHECK (calisma_saati >= 0),
  durus_dk INTEGER NOT NULL DEFAULT 0 CHECK (durus_dk >= 0 AND durus_dk <= 100000),
  kasa_op_id TEXT,
  veri_sifreli TEXT NOT NULL CHECK (length(veri_sifreli) <= 2000),
  zaman INTEGER NOT NULL,
  op_id TEXT UNIQUE,
  iptal INTEGER NOT NULL DEFAULT 0 CHECK (iptal IN (0, 1))
);

CREATE INDEX IF NOT EXISTS makine_yaghane ON makine (yaghane_id, aktif, id);
CREATE INDEX IF NOT EXISTS bakim_yaghane ON bakim_kayit (yaghane_id, id);
CREATE INDEX IF NOT EXISTS bakim_makine ON bakim_kayit (yaghane_id, makine_id, id);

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
SELECT COUNT(*) AS olay_kopya_sonrasi FROM olay_yeni;
DROP TABLE olay;
ALTER TABLE olay_yeni RENAME TO olay;
SELECT COUNT(*) AS olay_son_sayi FROM olay;
CREATE INDEX IF NOT EXISTS olay_yaghane ON olay (yaghane_id, id);

ALTER TABLE yaghane ADD COLUMN bakim_acik INTEGER NOT NULL DEFAULT 0 CHECK (bakim_acik IN (0, 1));
