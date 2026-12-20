-- YD17 (M1): Kilo düzeltmesinin sebebi iz kaydında (olay) ŞİFRELİ durur.
-- Ön koşul: goc-iz.sql ve goc-dolum.sql uygulanmış olmalı (olay tablosunu son yeniden kuran göç goc-dolum.sql'dir;
-- bu göç ondan SONRA çalışır). İleride olay tablosunu yeniden kuran her göç sebep_sifreli sütununu da taşımalıdır.
--
-- KİŞİSEL VERİ ŞİFRELİ: sebep (hazır seçenek + "Diğer"de kısa metin) tarayıcıda fabrika veri anahtarıyla
-- şifrelenir (AES-GCM, AAD "zeytin-sira-veri|kısa ad|olay|sebep:<sira_id>", biçim "1." + b64u(iv || şifreli)).
-- Sunucu sebebi okuyamaz; düz sebep sütunu yoktur.
--
-- D1 hepsi-ya-hiç güvencesi: tablo kopyalama yoktur; yalnız bir ALTER TABLE ADD COLUMN vardır, mevcut satırlar korunur.
-- Tekrar çalıştırma: tamamlanmış göçte ALTER satırı "duplicate column" ile durur ve veriye dokunmaz.
-- Uygulanmamışsa sistem bugünkü gibi çalışır; düzeltme sebebi iz kaydına yazılmaz (cari düzeltme satırında yine durur).

ALTER TABLE olay ADD COLUMN sebep_sifreli TEXT CHECK (sebep_sifreli IS NULL OR (length(sebep_sifreli) BETWEEN 40 AND 600 AND sebep_sifreli GLOB '1.*'));
