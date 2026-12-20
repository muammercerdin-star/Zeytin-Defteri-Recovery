-- Pilot öncesi DENEME VERİSİ TEMİZLİĞİ — Ortahan Zeytin Yağı Fabrikası.
-- Bu dosya şema göçü değil, tek seferlik temizlik dosyasıdır; canlı D1'de yalnız pilot sabahı
-- kullanıcının açık onayıyla GitHub → Actions → "sira-goc" akışıyla çalıştırılır:
--   goc_dosyasi: goc-temizle-ortahan-deneme.sql   onay: ONAYLIYORUM
--
-- Onaylanan kapsam (ortahan-temizlik-plan.md — Kararlar: 1A, 2A, 3A, 4A, 5A, 6B, 7B):
-- * HEDEF VE BEKÇİ: Ortahan yaghane tablosundan adıyla bulunur (kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%').
--   Eşleşen fabrika sayısı tam 1 değilse (0 veya 2+) CHECK bekçi tablosu TEK SATIR SİLMEDEN hata verip durur.
--   Veritabanındaki başka fabrikaların tek bir satırına bile dokunulmaz.
-- * SİLİNENLER (25 tablo, FK çocuk → ebeveyn sırasıyla, yalnız Ortahan):
--   sira_dolum, kabul_tartim, kabul_meta, sms_kuyruk, olay, kasa_hareket, gun_kapanis, kasa_acilis, cari_hareket,
--   stok_hareket, ambalaj_hareket, pirina, bakim_kayit, nobet, kod_yedegi, islem_kaydi, isabet,
--   gun_ozet, hata_kaydi, sira, kabul, uretici, personel_kart, personel, arac.
--   İE-1: arac (veri_sifreli), personel (ad_sifreli, gorev_sifreli) ve personel_kart eklendi. Pilot sabahı yeni
--   fabrika anahtarı oluşturulacağı için eski anahtarlarla şifrelenmiş bu satırlar okunamaz; 19 Aralık
--   denemesindeki test araçları (45 TST 101–105) da bunlarla gider. personel_kart, personel'den önce silinir
--   (nobet, sira_dolum, sira, kabul ve olay'daki personel_id başvuruları zaten önce silinmiştir). arac'a başvuran
--   tablo yoktur. Bu üç tabloda DDL yabancı anahtarı yalnız yaghane(id)'ye gider; tetikleyici yoktur.
--   YD17.1: kasa_acilis (goc-kasa-acilis.sql; gün içi şifreli "dünden kalan para") eklendi; yabancı anahtarı ve
--   tetikleyicisi yoktur, gun_kapanis'ten sonra silinir. ambalaj_hareket silmesi goc-stok-2.sql ile gelen
--   BIDON_YESIL (yeşil bidon) satırlarını da kapsar (tür süzgeci yok; yalnız yaghane_id).
--   ÖN KOŞUL: goc-kasa-acilis.sql bu dosyadan ÖNCE uygulanmış olmalı. Uygulanmadıysa 3. adımdaki sayım sorgusu
--   "no such table: kasa_acilis" hatasıyla, TEK SATIR SİLİNMEDEN durur.
-- * SIFIRLANANLAR (Karar 7B, yalnız Ortahan): yaghane.duraklama = NULL, kullanici.olay_son_okunan = 0.
--   Başka hiçbir yaghane veya kullanici sütununa dokunulmaz.
-- * KALANLAR (tek satır silinmez): yaghane (tüm ayarlar, anahtar_izi, tarife/fiyatlar, SMS), kullanici, oturum,
--   patron_cihaz, cihaz, davet, makine, tank, ekran_surum ve global sistem tabloları
--   (destek_konsol, giris_deneme, sayac).
--   Not: davet.sifreli_anahtar eşleşme sırasında geçici tutulur; saatlik temizlik süresi dolan davette NULL yapar.
-- * CANLI UYUM NOTU (Karar 6B): bildirim_abone (goc-bildirim) canlıda yok (f8dc614); fcm_abone (goc-fcm)
--   canlıda uygulanmamış olabileceği için dosyaya eklenmemiştir (satırları zaten 24 saatte otomatik silinir).
--   kantar adlı ayrı bir tablo şemada yoktur (kantar sütunları sira tablosundadır).

-- 1) Günlükte eşleşen hedef fabrikayı göster
SELECT 'hedef_fabrika' AS asama, id, ad, kisa_ad
FROM yaghane
WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%';

-- 2) CHECK bekçisi: eşleşen fabrika sayısı tam 1 değilse (0 veya 2+) hiçbir satır silmeden durur
DROP TABLE IF EXISTS goc_temizle_ortahan_bekci;
CREATE TABLE goc_temizle_ortahan_bekci (
  eslesen INTEGER NOT NULL CHECK (eslesen = 1)
);
INSERT INTO goc_temizle_ortahan_bekci (eslesen)
  SELECT COUNT(*)
  FROM yaghane
  WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%';
DROP TABLE goc_temizle_ortahan_bekci;

-- 3) SİLMEDEN ÖNCE — tablo tablo satır sayıları (sira-goc günlüğü için)
SELECT 'once_silinecek' AS asama, 'sira_dolum' AS tablo, COUNT(*) AS satir FROM sira_dolum WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'once_silinecek', 'kabul_tartim', COUNT(*) FROM kabul_tartim WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'once_silinecek', 'kabul_meta', COUNT(*) FROM kabul_meta WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'once_silinecek', 'sms_kuyruk', COUNT(*) FROM sms_kuyruk WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'once_silinecek', 'olay', COUNT(*) FROM olay WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'once_silinecek', 'kasa_hareket', COUNT(*) FROM kasa_hareket WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'once_silinecek', 'gun_kapanis', COUNT(*) FROM gun_kapanis WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'once_silinecek', 'kasa_acilis', COUNT(*) FROM kasa_acilis WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'once_silinecek', 'cari_hareket', COUNT(*) FROM cari_hareket WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'once_silinecek', 'stok_hareket', COUNT(*) FROM stok_hareket WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'once_silinecek', 'ambalaj_hareket', COUNT(*) FROM ambalaj_hareket WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'once_silinecek', 'ambalaj_hareket_bidon_yesil', COUNT(*) FROM ambalaj_hareket WHERE tur = 'BIDON_YESIL' AND yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'once_silinecek', 'pirina', COUNT(*) FROM pirina WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'once_silinecek', 'bakim_kayit', COUNT(*) FROM bakim_kayit WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'once_silinecek', 'nobet', COUNT(*) FROM nobet WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'once_silinecek', 'kod_yedegi', COUNT(*) FROM kod_yedegi WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'once_silinecek', 'islem_kaydi', COUNT(*) FROM islem_kaydi WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'once_silinecek', 'isabet', COUNT(*) FROM isabet WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'once_silinecek', 'gun_ozet', COUNT(*) FROM gun_ozet WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'once_silinecek', 'hata_kaydi', COUNT(*) FROM hata_kaydi WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'once_silinecek', 'sira', COUNT(*) FROM sira WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'once_silinecek', 'kabul', COUNT(*) FROM kabul WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'once_silinecek', 'uretici', COUNT(*) FROM uretici WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'once_silinecek', 'personel_kart', COUNT(*) FROM personel_kart WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'once_silinecek', 'personel', COUNT(*) FROM personel WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'once_silinecek', 'arac', COUNT(*) FROM arac WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%');

SELECT 'once_kalacak' AS asama, 'yaghane_toplam' AS tablo, COUNT(*) AS satir FROM yaghane
UNION ALL SELECT 'once_kalacak', 'kullanici', COUNT(*) FROM kullanici WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'once_kalacak', 'oturum', COUNT(*) FROM oturum WHERE kullanici_id IN (SELECT id FROM kullanici WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%'))
UNION ALL SELECT 'once_kalacak', 'patron_cihaz', COUNT(*) FROM patron_cihaz WHERE kullanici_id IN (SELECT id FROM kullanici WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%'))
UNION ALL SELECT 'once_kalacak', 'cihaz', COUNT(*) FROM cihaz WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'once_kalacak', 'davet', COUNT(*) FROM davet WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'once_kalacak', 'makine', COUNT(*) FROM makine WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'once_kalacak', 'tank', COUNT(*) FROM tank WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'once_kalacak', 'ekran_surum', COUNT(*) FROM ekran_surum WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'once_kalacak', 'destek_konsol_global', COUNT(*) FROM destek_konsol
UNION ALL SELECT 'once_kalacak', 'giris_deneme_global', COUNT(*) FROM giris_deneme
UNION ALL SELECT 'once_kalacak', 'sayac_global', COUNT(*) FROM sayac;

SELECT 'once_durum' AS asama,
  (SELECT duraklama FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%') AS duraklama,
  (SELECT COALESCE(MAX(olay_son_okunan), 0) FROM kullanici WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')) AS en_yuksek_olay_son_okunan;

-- 4) SİLME İŞLEMLERİ — FK çocuk → ebeveyn sırasıyla, yalnız Ortahan (çift emniyet: COUNT(*) = 1)
DELETE FROM sira_dolum
WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
  AND (SELECT COUNT(*) FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%') = 1;

DELETE FROM kabul_tartim
WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
  AND (SELECT COUNT(*) FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%') = 1;

DELETE FROM kabul_meta
WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
  AND (SELECT COUNT(*) FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%') = 1;

DELETE FROM sms_kuyruk
WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
  AND (SELECT COUNT(*) FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%') = 1;

DELETE FROM olay
WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
  AND (SELECT COUNT(*) FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%') = 1;

DELETE FROM kasa_hareket
WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
  AND (SELECT COUNT(*) FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%') = 1;

DELETE FROM gun_kapanis
WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
  AND (SELECT COUNT(*) FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%') = 1;

-- YD17.1: gün içi şifreli açılış devri (dünden kalan para); yabancı anahtarı yok.
DELETE FROM kasa_acilis
WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
  AND (SELECT COUNT(*) FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%') = 1;

DELETE FROM cari_hareket
WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
  AND (SELECT COUNT(*) FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%') = 1;

DELETE FROM stok_hareket
WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
  AND (SELECT COUNT(*) FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%') = 1;

DELETE FROM ambalaj_hareket
WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
  AND (SELECT COUNT(*) FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%') = 1;

DELETE FROM pirina
WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
  AND (SELECT COUNT(*) FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%') = 1;

DELETE FROM bakim_kayit
WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
  AND (SELECT COUNT(*) FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%') = 1;

DELETE FROM nobet
WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
  AND (SELECT COUNT(*) FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%') = 1;

DELETE FROM kod_yedegi
WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
  AND (SELECT COUNT(*) FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%') = 1;

DELETE FROM islem_kaydi
WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
  AND (SELECT COUNT(*) FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%') = 1;

DELETE FROM isabet
WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
  AND (SELECT COUNT(*) FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%') = 1;

DELETE FROM gun_ozet
WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
  AND (SELECT COUNT(*) FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%') = 1;

DELETE FROM hata_kaydi
WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
  AND (SELECT COUNT(*) FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%') = 1;

DELETE FROM sira
WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
  AND (SELECT COUNT(*) FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%') = 1;

DELETE FROM kabul
WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
  AND (SELECT COUNT(*) FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%') = 1;

DELETE FROM uretici
WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
  AND (SELECT COUNT(*) FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%') = 1;

DELETE FROM personel_kart
WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
  AND (SELECT COUNT(*) FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%') = 1;

DELETE FROM personel
WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
  AND (SELECT COUNT(*) FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%') = 1;

DELETE FROM arac
WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
  AND (SELECT COUNT(*) FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%') = 1;

-- 5) Karar 7B: yalnız Ortahan'da duraklama = NULL ve olay_son_okunan = 0 sıfırlanır (diğer tüm alanlar korunur)
UPDATE yaghane
SET duraklama = NULL
WHERE (kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
  AND (SELECT COUNT(*) FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%') = 1;

UPDATE kullanici
SET olay_son_okunan = 0
WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
  AND (SELECT COUNT(*) FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%') = 1;

-- 6) SİLDİKTEN SONRA — tablo tablo satır sayıları (tüm silinecekler 0, tüm kalacaklar değişmemiş olmalı)
SELECT 'sonra_silinecek' AS asama, 'sira_dolum' AS tablo, COUNT(*) AS satir FROM sira_dolum WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'sonra_silinecek', 'kabul_tartim', COUNT(*) FROM kabul_tartim WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'sonra_silinecek', 'kabul_meta', COUNT(*) FROM kabul_meta WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'sonra_silinecek', 'sms_kuyruk', COUNT(*) FROM sms_kuyruk WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'sonra_silinecek', 'olay', COUNT(*) FROM olay WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'sonra_silinecek', 'kasa_hareket', COUNT(*) FROM kasa_hareket WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'sonra_silinecek', 'gun_kapanis', COUNT(*) FROM gun_kapanis WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'sonra_silinecek', 'kasa_acilis', COUNT(*) FROM kasa_acilis WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'sonra_silinecek', 'cari_hareket', COUNT(*) FROM cari_hareket WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'sonra_silinecek', 'stok_hareket', COUNT(*) FROM stok_hareket WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'sonra_silinecek', 'ambalaj_hareket', COUNT(*) FROM ambalaj_hareket WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'sonra_silinecek', 'ambalaj_hareket_bidon_yesil', COUNT(*) FROM ambalaj_hareket WHERE tur = 'BIDON_YESIL' AND yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'sonra_silinecek', 'pirina', COUNT(*) FROM pirina WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'sonra_silinecek', 'bakim_kayit', COUNT(*) FROM bakim_kayit WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'sonra_silinecek', 'nobet', COUNT(*) FROM nobet WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'sonra_silinecek', 'kod_yedegi', COUNT(*) FROM kod_yedegi WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'sonra_silinecek', 'islem_kaydi', COUNT(*) FROM islem_kaydi WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'sonra_silinecek', 'isabet', COUNT(*) FROM isabet WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'sonra_silinecek', 'gun_ozet', COUNT(*) FROM gun_ozet WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'sonra_silinecek', 'hata_kaydi', COUNT(*) FROM hata_kaydi WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'sonra_silinecek', 'sira', COUNT(*) FROM sira WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'sonra_silinecek', 'kabul', COUNT(*) FROM kabul WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'sonra_silinecek', 'uretici', COUNT(*) FROM uretici WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'sonra_silinecek', 'personel_kart', COUNT(*) FROM personel_kart WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'sonra_silinecek', 'personel', COUNT(*) FROM personel WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'sonra_silinecek', 'arac', COUNT(*) FROM arac WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%');

SELECT 'sonra_kalacak' AS asama, 'yaghane_toplam' AS tablo, COUNT(*) AS satir FROM yaghane
UNION ALL SELECT 'sonra_kalacak', 'kullanici', COUNT(*) FROM kullanici WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'sonra_kalacak', 'oturum', COUNT(*) FROM oturum WHERE kullanici_id IN (SELECT id FROM kullanici WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%'))
UNION ALL SELECT 'sonra_kalacak', 'patron_cihaz', COUNT(*) FROM patron_cihaz WHERE kullanici_id IN (SELECT id FROM kullanici WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%'))
UNION ALL SELECT 'sonra_kalacak', 'cihaz', COUNT(*) FROM cihaz WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'sonra_kalacak', 'davet', COUNT(*) FROM davet WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'sonra_kalacak', 'makine', COUNT(*) FROM makine WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'sonra_kalacak', 'tank', COUNT(*) FROM tank WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'sonra_kalacak', 'ekran_surum', COUNT(*) FROM ekran_surum WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')
UNION ALL SELECT 'sonra_kalacak', 'destek_konsol_global', COUNT(*) FROM destek_konsol
UNION ALL SELECT 'sonra_kalacak', 'giris_deneme_global', COUNT(*) FROM giris_deneme
UNION ALL SELECT 'sonra_kalacak', 'sayac_global', COUNT(*) FROM sayac;

SELECT 'sonra_durum' AS asama,
  (SELECT duraklama FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%') AS duraklama,
  (SELECT COALESCE(MAX(olay_son_okunan), 0) FROM kullanici WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan' OR lower(ad) LIKE '%ortahan%')) AS en_yuksek_olay_son_okunan;
