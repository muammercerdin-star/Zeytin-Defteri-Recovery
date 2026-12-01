-- İP9-C: çiftçinin gördüğü sıra listesindeki maskeli ad ("Al* Özd**"), liste anahtarıyla ŞİFRELİ.
-- Sunucu maskeyi okuyamaz; anahtar yalnız fiş QR'ının # parçasında çiftçiye gider. 24 saatte silinir (temizlik.mjs).
-- Canlı D1'de bir kez çalıştırılır. Yeniden çalıştırmak "duplicate column" hatası verir; zararsızdır.
ALTER TABLE sira ADD COLUMN ad_maske TEXT CHECK (ad_maske IS NULL OR length(ad_maske) <= 100);
