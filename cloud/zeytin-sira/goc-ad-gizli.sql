-- YD29: "TV'de adı görünmesin" işareti (sira.ad_gizli; 1 = salondaki ekranda ad yerine yalnız kod yazar, NULL = görünür).
-- Kişisel veri değildir. Sıra: goc-sorgu-yuku.sql SONRASINDA (veri_surum gerekir), yeni kod yayına girdikten sonra.
-- Uygulanmadan önce sistem çalışır: işaret düğmesi görünmez ve TV'de "Tam ad göster" açılamaz (adlar kısaltılmış kalır).
-- Tekrar çalıştırma: ilk satır "duplicate column" ile durur, veriye dokunmaz.
ALTER TABLE sira ADD COLUMN ad_gizli INTEGER CHECK (ad_gizli IS NULL OR ad_gizli = 1);
UPDATE yaghane SET veri_surum = veri_surum + 1;
