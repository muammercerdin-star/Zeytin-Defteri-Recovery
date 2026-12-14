-- YD14: Kayıtlı araçlar + tek "Araç geldi" + parçalı malda sıralı (fark) tartım.
-- Salt eklemeli ve tekrar çalıştırmaya tamamen dayanıklıdır (yalnız CREATE TABLE/INDEX IF NOT EXISTS).
-- D1 hepsi-ya-hiç güvencesi: yalnız taban schema.sql içinde her zaman bulunan yaghane(id) tablosuna başvurulur;
-- kabul tablosuna DDL içinde yabancı anahtar verilmez.
--
-- Gizlilik (KVKK / Sıfır Bilgi):
-- 1) arac: kayıtlı araç bilgileri (plaka, tür, geliş şekli, fabrika aracı, boş ağırlık, not) tarayıcıda fabrika
--    araç anahtarıyla tek AES-GCM-256 şifreli nesne (veri_sifreli) olarak saklanır. Sunucuda düz yalnız
--    id, yaghane_id, anahtar_izi, olusturma ve guncelleme durur. Kalıcıdır; saatlik temizlik silmez.
-- 2) kabul_tartim: parçalı malda sıralı ara tartım geçmişi. Yalnız isimsiz kilolar ve yöntem/kaynak kodları durur;
--    90 gün sonra kabul satırlarıyla birlikte temizlikte silinir.
-- 3) kabul_meta: kayıtsız açılan aracın şifreli araç türü (arac_turu_sifreli, 24 saatte NULL olur, 90 günde silinir).
--
-- Canlı D1'de GitHub Actions "sira-goc" akışıyla çalıştırılır.

CREATE TABLE IF NOT EXISTS arac (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL REFERENCES yaghane(id),
  veri_sifreli TEXT NOT NULL CHECK (length(veri_sifreli) <= 1500),
  anahtar_izi TEXT NOT NULL CHECK (length(anahtar_izi) BETWEEN 1 AND 32),
  olusturma INTEGER NOT NULL,
  guncelleme INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS arac_yaghane ON arac (yaghane_id, id);

CREATE TABLE IF NOT EXISTS kabul_tartim (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL REFERENCES yaghane(id),
  kabul_id INTEGER NOT NULL,
  sira_id INTEGER,
  sira_no INTEGER NOT NULL CHECK (sira_no >= 1 AND sira_no <= 200),
  onceki_kg REAL CHECK (onceki_kg IS NULL OR (onceki_kg > 0 AND onceki_kg <= 200000)),
  yeni_kg REAL CHECK (yeni_kg IS NULL OR (yeni_kg >= 0 AND yeni_kg <= 200000)),
  fark_kg REAL NOT NULL CHECK (fark_kg > 0 AND fark_kg <= 200000),
  yontem TEXT NOT NULL CHECK (yontem IN ('fark', 'kucuk_kantar', 'kayitli_bos')),
  tartim_kaynak TEXT NOT NULL DEFAULT 'ELLE' CHECK (tartim_kaynak IN ('ELLE', 'KANTAR')),
  zaman INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS kabul_tartim_kabul ON kabul_tartim (yaghane_id, kabul_id, sira_no);
CREATE INDEX IF NOT EXISTS kabul_tartim_zaman ON kabul_tartim (zaman);

CREATE TABLE IF NOT EXISTS kabul_meta (
  kabul_id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL REFERENCES yaghane(id),
  arac_turu_sifreli TEXT CHECK (arac_turu_sifreli IS NULL OR length(arac_turu_sifreli) <= 160),
  olusturma INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS kabul_meta_yaghane ON kabul_meta (yaghane_id, olusturma);
