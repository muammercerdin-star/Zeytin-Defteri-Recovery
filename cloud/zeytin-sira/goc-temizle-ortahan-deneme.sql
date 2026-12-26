-- ESKİ DOSYA, KULLANMA: stok bakiyelerini ve kabulleri silmez. Yerine goc-sifirla-ortahan.sql.
-- Not: bildirim_abone canlıda yok (goc-bildirim hiç uygulanmadı); bu yüzden dosyada yer almaz.
-- Pilot öncesi DENEME VERİSİ TEMİZLİĞİ — yalnız kisa_ad = 'ortahan' olan fabrika.
-- Çalıştırma: GitHub → Actions → sira-goc → goc_dosyasi: goc-temizle-ortahan-deneme.sql, onay: ONAYLIYORUM.
--
-- SİLİNENLER (yalnız bu fabrikanın): sıra satırları, üreticiler, cari, kasa, gün kapanışları, stok/ambalaj/pirina
-- hareketleri, bakım kayıtları, SMS kuyruğu, olay günlüğü, işlem kaydı, tahmin isabeti, gün özetleri, çevrimdışı kod
-- yedekleri, çiftçi bildirim abonelikleri.
-- KALANLAR: fabrika ve ayarları (kapasite, tarife, modüller, yönetim yetkisi), fabrika anahtarının parmak izi,
-- kullanıcılar ve oturumları, tank ve makine TANIMLARI (seviyeler sıfırlanır), patron telefonu bildirim kaydı.
--
-- Güvenlik: Fabrika kısa adı yanlışsa hiçbir satır silinmez (bütün silmeler bu ada bağlı). Önce ve sonra sayılar
-- yazdırılır; günlükte "once" ve "sonra" satırlarına bak. Tablo yeniden kurulmaz, şema değişmez.
-- Bir kez çalıştırmak yeterli; ikinci kez çalışırsa silecek bir şey bulamaz (zararsız).

SELECT 'fabrika' AS asama, id, ad, kisa_ad FROM yaghane WHERE kisa_ad = 'ortahan';

SELECT 'once' AS asama,
  (SELECT COUNT(*) FROM sira WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan')) AS sira,
  (SELECT COUNT(*) FROM uretici WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan')) AS uretici,
  (SELECT COUNT(*) FROM cari_hareket WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan')) AS cari,
  (SELECT COUNT(*) FROM kasa_hareket WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan')) AS kasa,
  (SELECT COUNT(*) FROM stok_hareket WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan')) AS stok,
  (SELECT COUNT(*) FROM olay WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan')) AS olay,
  (SELECT COUNT(*) FROM kullanici WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan')) AS kullanici_kalir,
  (SELECT COUNT(*) FROM yaghane) AS fabrika_toplam_kalir;

DELETE FROM sms_kuyruk WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM olay WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM islem_kaydi WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM isabet WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM gun_ozet WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM kod_yedegi WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM cari_hareket WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM kasa_hareket WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM gun_kapanis WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM bakim_kayit WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM stok_hareket WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM ambalaj_hareket WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM pirina WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM sira WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM uretici WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
UPDATE yaghane SET duraklama = NULL WHERE kisa_ad = 'ortahan';

SELECT 'sonra' AS asama,
  (SELECT COUNT(*) FROM sira WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan')) AS sira,
  (SELECT COUNT(*) FROM uretici WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan')) AS uretici,
  (SELECT COUNT(*) FROM cari_hareket WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan')) AS cari,
  (SELECT COUNT(*) FROM kasa_hareket WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan')) AS kasa,
  (SELECT COUNT(*) FROM stok_hareket WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan')) AS stok,
  (SELECT COUNT(*) FROM olay WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan')) AS olay,
  (SELECT COUNT(*) FROM kullanici WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan')) AS kullanici_kalir,
  (SELECT COUNT(*) FROM yaghane) AS fabrika_toplam_kalir;
