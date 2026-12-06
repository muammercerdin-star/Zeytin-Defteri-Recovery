-- T8: İsteğe bağlı kantar tartımı (docs/yaghane-mimari.md §B, §D, §J). goc-patron.sql'den SONRA uygulanır.
-- Ne ekler: sira tablosuna brut_kg, ara_kg, dara_kg, plaka_sifreli ve tartim_kaynak sütunları.
-- yaghane.kantar_acik sütunu goc-patron.sql ile zaten eklendiği için burada yinelenmez (duplicate column önlemi).
-- KİŞİSEL VERİ ŞİFRELİ: plaka_sifreli tarayıcıda fabrika anahtarıyla (plaka anahtarı) şifrelenir; sunucu okuyamaz
-- ve 24 saat sonra temizlik.mjs ile silinir. Brüt / ara / dara sayıları anonim tartım ölçüsüdür, düz kalır.
-- Telefon numarası hiç tutulmaz. Mevcut veriye dokunmaz; göçsüz sistem kantar_acik=0 ile bugünkü gibi sürer.
ALTER TABLE sira ADD COLUMN brut_kg REAL CHECK (brut_kg IS NULL OR (brut_kg > 0 AND brut_kg <= 200000));
ALTER TABLE sira ADD COLUMN ara_kg REAL CHECK (ara_kg IS NULL OR (ara_kg >= 0 AND ara_kg <= 200000));
ALTER TABLE sira ADD COLUMN dara_kg REAL CHECK (dara_kg IS NULL OR (dara_kg >= 0 AND dara_kg <= 200000));
ALTER TABLE sira ADD COLUMN plaka_sifreli TEXT CHECK (plaka_sifreli IS NULL OR length(plaka_sifreli) <= 120);
ALTER TABLE sira ADD COLUMN tartim_kaynak TEXT CHECK (tartim_kaynak IS NULL OR tartim_kaynak IN ('ELLE', 'KANTAR'));
