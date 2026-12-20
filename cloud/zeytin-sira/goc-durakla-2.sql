-- YD17 (M2): Duraklatma işlenen müşterinin GERÇEK başlama saatini değiştirmez. Önceden "Devam et" işlenen satırların
-- sira.baslama değerini duraklama süresi kadar ileri alıyordu (21.47 → 21.49 görünüyordu). Bu göçten sonra baslama
-- aynen kalır; duraklama süresi sira.durak_ms'te birikir ve tahmin, takılı uyarısı, makine saati ve hat denetiminde
-- düşülür (etkin başlama = baslama + durak_ms).
-- Ön koşul: goc-durakla.sql (yaghane.duraklama).
--
-- Kişisel veri yoktur: durak_ms anonim işletme sayısıdır (milisaniye).
-- D1 hepsi-ya-hiç güvencesi: tablo kopyalama yoktur; yalnız bir ALTER TABLE ADD COLUMN vardır, mevcut satırlar 0 alır.
-- Tekrar çalıştırma: tamamlanmış göçte ALTER satırı "duplicate column" ile durur ve veriye dokunmaz.
-- Uygulanmamışsa bugünkü davranış (baslama kaydırma) aynen sürer.

ALTER TABLE sira ADD COLUMN durak_ms INTEGER NOT NULL DEFAULT 0 CHECK (durak_ms >= 0);
