-- YD16.1: Fabrikadan verilen yeşil bidon — ofis birim fiyatı (kuruş, boş = verilmiyor) ve
-- dolum kırılımındaki dolu/yarım yeşil bidonlardan fabrikaya ait adet (0–200).
-- (docs/yaghane-mimari.md → "Yağcı istasyonu (YD16)" / YD16.1).
-- Ön koşul: goc-dolum.sql uygulanmış olmalı (sira_dolum tablosu orada açılır).
--
-- D1 hepsi-ya-hiç güvencesi: tablo kopyalama yoktur; yalnız iki ALTER TABLE ADD COLUMN vardır.
-- Kişisel veri yoktur; bütün sütunlar anonim işletme sayısıdır.
-- Tekrar çalıştırma: tamamlanmış göçte ilk ALTER satırı "duplicate column" ile durur.

ALTER TABLE yaghane ADD COLUMN bidon_yesil_kurus INTEGER CHECK (bidon_yesil_kurus IS NULL OR (bidon_yesil_kurus >= 0 AND bidon_yesil_kurus <= 10000000));
ALTER TABLE sira_dolum ADD COLUMN yesil_fabrika_adet INTEGER NOT NULL DEFAULT 0 CHECK (yesil_fabrika_adet BETWEEN 0 AND 200);
