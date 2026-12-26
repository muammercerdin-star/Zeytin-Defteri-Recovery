-- İptal edilmiş cihaz satırlarını listeden siler — yalnız kisa_ad = 'ortahan'. Bağlı (iptal edilmemiş) cihazlara dokunmaz.
-- Çalıştırma: GitHub → Actions → sira-goc → goc_dosyasi: goc-iptal-cihaz-temizle.sql, onay: ONAYLIYORUM.
-- Oturum satırları bilerek kalır: satırı silinen tablet yeniden açılırsa sunucu yine CIHAZ_IPTAL der, tablet anahtarı siler.
-- En büyük numaralı cihaz silinmez; yoksa yeni cihaz aynı numarayı alır ve eski oturum ona bağlanırdı.
DELETE FROM cihaz
WHERE yaghane_id = (SELECT id FROM yaghane WHERE kisa_ad = 'ortahan')
  AND iptal_zaman IS NOT NULL
  AND id < (SELECT MAX(id) FROM cihaz);
