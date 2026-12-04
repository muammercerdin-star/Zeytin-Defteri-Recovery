-- İP9-I: sırayı duraklatma (arıza/mola). Duraklatıldığı an (ms); NULL = çalışıyor.
-- Kişisel veri değil. Canlı D1'de bir kez çalıştırılır. Yeniden çalıştırmak "duplicate column" hatası verir; zararsızdır.
-- Uygulanmadan önce panel ve çiftçi sayfası çalışmaya devam eder; yalnız "Duraklat" düğmesi hata verir.
ALTER TABLE yaghane ADD COLUMN duraklama INTEGER;
