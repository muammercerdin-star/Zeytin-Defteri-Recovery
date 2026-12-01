-- Sıkım (çıkartma) ücreti: fabrikanın zeytin kilosu başına TL fiyatı; satırda o anki fiyat dondurulur.
-- Kişisel veri değil. Canlı D1'de bir kez çalıştırılır; tekrar çalıştırmak "duplicate column" verir, zararsızdır.
-- Uygulanmadan önce de sistem çalışır; yalnız ücret gösterilmez.
ALTER TABLE yaghane ADD COLUMN ucret_kg REAL CHECK (ucret_kg IS NULL OR (ucret_kg >= 0 AND ucret_kg <= 1000));
ALTER TABLE sira ADD COLUMN ucret_kg REAL CHECK (ucret_kg IS NULL OR (ucret_kg >= 0 AND ucret_kg <= 1000));
