-- YD17.4 (P5): Fabrikanın varsayılan hak yağı tankı (yaghane.varsayilan_hak_tank_id).
-- Uygulama sırası: goc-stok-2.sql'den SONRA, goc-iz-para.sql'den ÖNCE.
-- * Tek sütunlu ALTER TABLE; tekrar çalıştırıldığında "duplicate column" hatasıyla durur, veriye dokunmaz.
-- * Kişisel veri içermez (yalnız tank kimliği tamsayısı ya da NULL).

ALTER TABLE yaghane ADD COLUMN varsayilan_hak_tank_id INTEGER NULL;
