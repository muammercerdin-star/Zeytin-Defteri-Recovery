-- TAM SIFIRLAMA — yalnız kisa_ad = 'ortahan' olan fabrikanın deneme KAYITLARI silinir. Geri alınamaz.
-- Çalıştırma: GitHub → Actions → sira-goc → goc_dosyasi: goc-sifirla-ortahan.sql, onay: ONAYLIYORUM.
-- Pilot başladıktan sonra ÇALIŞTIRILMAZ. (Eski goc-temizle-ortahan-deneme.sql stok bakiyelerini silmez, kullanılmaz.)
--
-- SİLİNENLER: sıra ve teslimler, üreticiler, cari/veresiye, kasa ve gün kapanışları, yağ deposu / bidon / pirina hareketleri
-- ve bakiyeleri, araç kabulleri ve kayıtlı araçlar, bakım kayıtları, nöbetler, SMS kuyruğu, "Kim ne yaptı", destek talepleri,
-- hata kayıtları, adı TEST ile başlayan tanklar ve bidon türleri.
-- KALANLAR: fabrika ve ayarları, tarife, fabrika anahtarının izi, kullanıcılar ve oturumları, cihazlar, personel ve kartları,
-- öteki tank, makine ve bidon tanımları (fotoğraflarıyla), patron telefonunun bildirim kaydı.
--
-- Güvenlik: bütün satırlar kısa ada bağlıdır; ad bulunmazsa hiçbir şey silinmez. Yarıda kalırsa D1 eski hâline döner.
-- İkinci kez çalışırsa silecek kayıt bulamaz. Tablo yapısı değişmez.

DELETE FROM sms_kuyruk WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM olay WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM islem_kaydi WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM isabet WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM gun_ozet WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM sira_gun_ozet WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM kod_yedegi WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM cari_hareket WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM kasa_hareket WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM kasa_acilis WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM gun_kapanis WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM bakim_kayit WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM stok_hareket WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM ambalaj_hareket WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM tank_bakiye WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM ambalaj_bakiye WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM pirina WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM kabul_tartim WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM kabul_meta WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM kabul WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM arac WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM nobet WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM destek_talep WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM hata_kaydi WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM silinen_kullanici WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM sira_dolum WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM goz_gecmis WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM sira_goz WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM sira_bidon WHERE sira_id IN (SELECT id FROM sira WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan'));
DELETE FROM sira WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
DELETE FROM uretici WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
UPDATE yaghane SET varsayilan_hak_tank_id = NULL WHERE kisa_ad = 'ortahan'
  AND varsayilan_hak_tank_id IN (SELECT id FROM tank WHERE yaghane_id = yaghane.id AND ad GLOB 'TEST*');
DELETE FROM tank WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan') AND ad GLOB 'TEST*';
DELETE FROM bidon_foto WHERE tur_id IN (SELECT id FROM bidon_tur WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan') AND eski_tur IS NULL AND ad GLOB 'TEST*');
DELETE FROM bidon_tur WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan') AND eski_tur IS NULL AND ad GLOB 'TEST*';
UPDATE bidon_tur SET kullanildi = 0 WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
-- Çalışma saati biten işlerden hesaplanır; işler silinince son bakım saati sayacın başlangıcını aşmasın.
UPDATE makine SET son_bakim_saat = MIN(son_bakim_saat, sayac_baz_saat) WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
-- Olay numaraları baştan başlar; eski "okundu" işareti yeni uyarıları gizlemesin.
UPDATE kullanici SET olay_son_okunan = 0 WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan');
-- Sürüm artınca açık ekranlar boş listeyi kendiliğinden alır.
UPDATE yaghane SET duraklama = NULL, veri_surum = veri_surum + 1, ozet_surum = ozet_surum + 1 WHERE kisa_ad = 'ortahan';
