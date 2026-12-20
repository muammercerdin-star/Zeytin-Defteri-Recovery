-- YD17.1 (K1): Gün içi kasa açılış devri (dünden kalan para).
-- Sıra: goc-kasa.sql'den SONRA. Yalnız ekleme yapar (CREATE TABLE IF NOT EXISTS); mevcut veriye ve gun_kapanis
-- tablosuna dokunmaz. Tekrar çalıştırmak zararsızdır.
-- KİŞİSEL / TİCARİ VERİ ŞİFRELİ: tutar (devir_kurus) tarayıcıda fabrika veri anahtarıyla şifrelenir
-- (veri_sifreli: "1." + b64u(iv || şifreli), tablo "kasa_acilis", AAD op_id = "kasa_acilis|" + gun).
-- Sunucu tutar okuyamaz ve hesaplamaz. Yabancı anahtar (REFERENCES) bilerek yok (gun_kapanis ile aynı).
-- Uygulanmadan önce de sistem çalışır: /api/yaghane/kasa-acilis 503 GOC_GEREKLI döner, kasa defteri mevcut
-- önceki kapanış devriyle çalışmaya devam eder.
CREATE TABLE IF NOT EXISTS kasa_acilis (
  yaghane_id INTEGER NOT NULL,
  gun TEXT NOT NULL CHECK (length(gun) = 10),
  veri_sifreli TEXT NOT NULL CHECK (length(veri_sifreli) <= 2000),
  kullanici_id INTEGER,
  zaman INTEGER NOT NULL,
  surum INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (yaghane_id, gun)
);
