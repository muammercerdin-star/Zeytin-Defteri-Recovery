-- YD65: Makine göz paneli ayarı ve aktif sıkım gözü ataması.
-- KİŞİSEL VERİ YOK: yalnız fabrika kimliği, göz numarası (1–12), sıra kimliği ve başlama zamanı (ms).
-- Göz, yalnız bağlı sıra hâlâ 'isleniyor' ve baslama aynıysa dolu sayılır; bitir ve iptalde silme yazılmaz.
-- Pay saklanmaz: kilo / göz sayısı ekranda hesaplanır. Yabancı anahtar yok (sira 90 günde silinir).
-- Canlı D1'de yalnız kullanıcı tarafından uygulanır; uygulanmadan önce uçlar 503 GOC_GEREKLI döner, akışlar değişmez.

CREATE TABLE IF NOT EXISTS goz_ayar (
  yaghane_id INTEGER PRIMARY KEY CHECK (yaghane_id > 0),
  acik INTEGER NOT NULL DEFAULT 0 CHECK (acik IN (0, 1)),
  adet INTEGER NOT NULL DEFAULT 8 CHECK (adet BETWEEN 1 AND 12),
  hedef_kg INTEGER NOT NULL DEFAULT 700 CHECK (hedef_kg BETWEEN 1 AND 100000),
  en_cok_kg INTEGER NOT NULL DEFAULT 1000 CHECK (en_cok_kg BETWEEN 1 AND 100000),
  sure_dk INTEGER NOT NULL DEFAULT 75 CHECK (sure_dk BETWEEN 1 AND 1440),
  CHECK (hedef_kg <= en_cok_kg)
);

CREATE TABLE IF NOT EXISTS sira_goz (
  yaghane_id INTEGER NOT NULL CHECK (yaghane_id > 0),
  goz_no INTEGER NOT NULL CHECK (goz_no BETWEEN 1 AND 12),
  sira_id INTEGER NOT NULL CHECK (sira_id > 0),
  baslama INTEGER NOT NULL CHECK (baslama > 0),
  PRIMARY KEY (yaghane_id, goz_no)
);

CREATE INDEX IF NOT EXISTS sira_goz_sira ON sira_goz (yaghane_id, sira_id);
