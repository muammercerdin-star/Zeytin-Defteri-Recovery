-- Zeytinin geldiği kap: kasa, çuval ya da dökme (traktör/römork). NULL = kasa (eski satırlar).
-- Kişisel veri değil. Canlı D1'de bir kez çalıştırılır. Yeniden çalıştırmak "duplicate column" hatası verir; zararsızdır.
-- Uygulanmadan önce de sistem çalışır; yalnız çuval/dökme bilgisi saklanmaz (kilo ve adet yine kaydedilir).
ALTER TABLE sira ADD COLUMN kap TEXT CHECK (kap IS NULL OR kap IN ('kasa', 'cuval', 'dokme'));
