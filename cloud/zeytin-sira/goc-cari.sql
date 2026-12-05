-- T3a: Teslim ve tahsilat, üretici kartı, cari hesap (docs/yaghane-mimari.md §B, §J). goc-olay-kod.sql'den SONRA.
-- Ne ekler: uretici ve cari_hareket tabloları, sira.uretici_id, yaghane.teneke16_kurus / bidon5_kurus.
-- Mevcut veriye dokunmaz.
-- KİŞİSEL VERİ ŞİFRELİ: üreticinin adı, köyü, notu ve her hareketin türü, tutarı (kuruş), yönü (B/A), ödeme şekli
-- ve açıklaması tarayıcıda fabrika anahtarıyla şifrelenir (veri_sifreli: "1." + b64u(iv || şifreli)). Sunucu
-- bunları okuyamaz ve bakiye HESAPLAMAZ. Düz duranlar yalnız kimlikler (sayı), zaman ve silindi işaretidir.
-- Telefon numarası hiç tutulmaz. Teneke / bidon fiyatı (kuruş) tarife gibi anonim işletme sayısıdır, düz durur.
-- Yabancı anahtar (REFERENCES) bilerek yok: sira satırları 90 gün sonra silinir (temizlik.mjs), cari kalır.
-- Canlı D1'de bir kez, GitHub Actions "sira-goc" akışıyla çalıştırılır. Tablolar ve indeksler IF NOT EXISTS ile
-- korunur; tekrar çalıştırmak ilk ALTER satırında "duplicate column" hatası verir, zararsızdır (göç zaten
-- uygulanmıştır). Uygulanmadan önce de sistem bugünkü gibi çalışır; yalnız kasa / cari uçları 503 GOC_GEREKLI döner.
CREATE TABLE IF NOT EXISTS uretici (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL,
  veri_sifreli TEXT NOT NULL CHECK (length(veri_sifreli) <= 2000),
  olusturma INTEGER NOT NULL,
  op_id TEXT UNIQUE
);
CREATE TABLE IF NOT EXISTS cari_hareket (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL,
  uretici_id INTEGER NOT NULL,
  sira_id INTEGER,
  zaman INTEGER NOT NULL,
  veri_sifreli TEXT NOT NULL CHECK (length(veri_sifreli) <= 2000),
  ters_id INTEGER UNIQUE,
  kullanici_id INTEGER,
  silindi INTEGER NOT NULL DEFAULT 0 CHECK (silindi IN (0, 1)),
  op_id TEXT UNIQUE
);
CREATE INDEX IF NOT EXISTS uretici_yaghane ON uretici (yaghane_id, id);
CREATE INDEX IF NOT EXISTS cari_uretici ON cari_hareket (yaghane_id, uretici_id);
CREATE INDEX IF NOT EXISTS cari_yaghane ON cari_hareket (yaghane_id, id);
CREATE INDEX IF NOT EXISTS cari_sira ON cari_hareket (sira_id);
ALTER TABLE sira ADD COLUMN uretici_id INTEGER;
ALTER TABLE yaghane ADD COLUMN teneke16_kurus INTEGER CHECK (teneke16_kurus IS NULL OR (teneke16_kurus >= 0 AND teneke16_kurus <= 10000000));
ALTER TABLE yaghane ADD COLUMN bidon5_kurus INTEGER CHECK (bidon5_kurus IS NULL OR (bidon5_kurus >= 0 AND bidon5_kurus <= 10000000));
