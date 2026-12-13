-- YD12: Mal kabul akışı (araç → mal sahipleri, box ve dara, geldiği yer, getirilen bidon, isimli kayıt SMS'i).
-- Ön koşul: goc-kantar.sql, goc-sms.sql, goc-istasyon.sql ve goc-cihaz.sql uygulanmış olmalı.
--
-- Ne ekler (KİŞİSEL VERİ DÜZ TUTULMAZ):
-- 1) yaghane.kabul_acik (0/1, varsayılan 0 = hasat kuralı: mevcut ekranlar değişmez),
--    yaghane.box_dara_kg (varsayılan NULL = boş; doluysa box darası kg/box).
-- 2) kabul tablosu: araç bazlı kabul kaydı (dokme | parcali). Plaka yalnız fabrika plaka anahtarıyla
--    şifreli (plaka_sifreli, 24 saat sonra temizlenir); satırlar 90 gün sonra silinir. Şoför bilgisi yoktur.
-- 3) sira tablosu YENİDEN KURULMAZ; yalnız yeni sütunlar eklenir:
--    - kabul_id: bağlı kabul kaydı (NULL = eski / doğrudan sıra girişi).
--    - kap_turu: 'box' desteği dahil kap CHECK listesi (sira.kap CHECK'i değişmediği için 'box' burada tutulur,
--      okumada COALESCE(kap_turu, kap) kullanılır).
--    - yer_sifreli: geldiği yer (köy/mevki), ayrı fabrika yer anahtarıyla AES-GCM şifreli; sunucu düz görmez.
--      Raporlar (Geldiği yere göre) için sira satırıyla birlikte 90 gün şifreli tutulur, satırla birlikte silinir.
--    - bidon_adet, bidon_lt: müşterinin getirdiği bidon adedi ve litresi (kişisel veri değil, düz sayı).
--
-- Tekrar çalıştırma: tamamlanmış göçte ilk ALTER satırı "duplicate column" ile durur; hiçbir veriye dokunmaz.
-- Canlı D1'de bir kez, GitHub Actions "sira-goc" akışıyla çalıştırılır.

ALTER TABLE yaghane ADD COLUMN kabul_acik INTEGER NOT NULL DEFAULT 0 CHECK (kabul_acik IN (0, 1));
ALTER TABLE yaghane ADD COLUMN box_dara_kg REAL CHECK (box_dara_kg IS NULL OR (box_dara_kg >= 0 AND box_dara_kg <= 500));

CREATE TABLE IF NOT EXISTS kabul (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL REFERENCES yaghane(id),
  gun TEXT NOT NULL CHECK (length(gun) = 10),
  plaka_sifreli TEXT CHECK (plaka_sifreli IS NULL OR length(plaka_sifreli) <= 120),
  tur TEXT NOT NULL CHECK (tur IN ('dokme', 'parcali')),
  brut_kg REAL CHECK (brut_kg IS NULL OR (brut_kg > 0 AND brut_kg <= 200000)),
  dara_kg REAL CHECK (dara_kg IS NULL OR (dara_kg >= 0 AND dara_kg <= 200000)),
  net_kg REAL CHECK (net_kg IS NULL OR (net_kg > 0 AND net_kg <= 100000)),
  tartim_kaynak TEXT CHECK (tartim_kaynak IS NULL OR tartim_kaynak IN ('ELLE', 'KANTAR')),
  durum TEXT NOT NULL DEFAULT 'isim_bekliyor' CHECK (durum IN ('isim_bekliyor', 'tamam', 'iptal')),
  olusturma INTEGER NOT NULL,
  kapanis INTEGER
);
CREATE INDEX IF NOT EXISTS kabul_yaghane_gun ON kabul (yaghane_id, gun, id);
CREATE INDEX IF NOT EXISTS kabul_durum ON kabul (yaghane_id, durum, id);
CREATE INDEX IF NOT EXISTS kabul_olusturma ON kabul (olusturma);

ALTER TABLE sira ADD COLUMN kabul_id INTEGER;
ALTER TABLE sira ADD COLUMN kap_turu TEXT CHECK (kap_turu IS NULL OR kap_turu IN ('kasa', 'cuval', 'dokme', 'box'));
ALTER TABLE sira ADD COLUMN yer_sifreli TEXT CHECK (yer_sifreli IS NULL OR length(yer_sifreli) <= 160);
ALTER TABLE sira ADD COLUMN bidon_adet INTEGER CHECK (bidon_adet IS NULL OR bidon_adet BETWEEN 0 AND 200);
ALTER TABLE sira ADD COLUMN bidon_lt REAL CHECK (bidon_lt IS NULL OR (bidon_lt > 0 AND bidon_lt <= 1000));
CREATE INDEX IF NOT EXISTS sira_kabul ON sira (kabul_id);
