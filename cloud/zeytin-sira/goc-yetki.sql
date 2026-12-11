-- YD1: Yönetim yetkisi (docs/yaghane-mimari.md → "Yönetim yetkisi").
-- Ne ekler: yaghane.yonetim_patron. 0 = ofis de yönetebilir (bugünkü davranış, varsayılan), 1 = kullanıcı ekleme/silme,
-- başkasının şifresi, ayar ve tarife, fabrika anahtarı, SMS ayarı ve makine tanımı yalnız patrona kalır.
-- KİŞİSEL VERİ YOK: yalnız 0/1 işareti.
-- Tablo yeniden KURULMAZ (yalnız ADD COLUMN); yine de öncesi ve sonrası satır sayıları yazdırılır, ikisi aynı olmalı.
-- Canlı D1'de bir kez, GitHub Actions "sira-goc" akışıyla çalıştırılır. Tekrar çalıştırmak ALTER satırında
-- "duplicate column" hatası verir; zararsızdır (göç zaten uygulanmıştır).
-- Uygulanmadan önce sistem bugünkü gibi çalışır; yalnız yonetim_patron ayarı 503 GOC_GEREKLI döner.
SELECT 'once' AS asama, (SELECT COUNT(*) FROM yaghane) AS yaghane_satir, (SELECT COUNT(*) FROM kullanici) AS kullanici_satir;
ALTER TABLE yaghane ADD COLUMN yonetim_patron INTEGER NOT NULL DEFAULT 0 CHECK (yonetim_patron IN (0, 1));
SELECT 'sonra' AS asama, (SELECT COUNT(*) FROM yaghane) AS yaghane_satir, (SELECT COUNT(*) FROM kullanici) AS kullanici_satir;
SELECT COUNT(*) AS yalniz_patron_fabrika FROM yaghane WHERE yonetim_patron != 0;
