-- T4a: Kasa defteri, masraf ve gün sonu kapanışı (docs/yaghane-mimari.md §J, "T4a uygulama kararları").
-- goc-cari.sql'den SONRA. Yalnız ekleme yapar: iki yeni tablo ve indeksleri. Mevcut veriye dokunmaz; olay tablosu
-- değişmez (KASA_SILINDI, KASA_EZILDI, KAPANIS_DEGISTI goc-olay-kod.sql'de zaten izinli).
-- KİŞİSEL VERİ ŞİFRELİ: her kasa satırının yönü (G/C), kategorisi, tutarı (kuruş), ödeme şekli, açıklaması ve iptal
-- sebebi; her kapanışın devri, girişleri, çıkışları, beklenen ve sayılan nakdi, kart, havale, farkı ve notu tarayıcıda
-- fabrika anahtarıyla şifrelenir (veri_sifreli: "1." + b64u(iv || şifreli)). Sunucu toplam ya da fark HESAPLAMAZ.
-- Düz duranlar: kimlikler, zaman, kasa günü (YYYY-AA-GG), kaynak (CARI / MASRAF / GIRIS), iptal işareti ve sürüm.
-- Bilinçli sızıntı (kullanıcı onayı, T4a): kaynak = 'CARI' ve cari_id düz olduğu için sunucu, hangi cari satırının
-- nakit/kart/havale ile ödenmiş bir tahsilat olduğunu görür; tutarını ve ödeme şeklini göremez.
-- Yabancı anahtar (REFERENCES) bilerek yok: cari_id yalnız kimliktir (cari_hareket kalıcıdır, kasa da kalır).
-- Canlı D1'de bir kez, GitHub Actions "sira-goc" akışıyla çalıştırılır. Her şey IF NOT EXISTS ile korunur; tekrar
-- çalıştırmak zararsızdır. Uygulanmadan önce de sistem bugünkü gibi çalışır: kasa uçları 503 GOC_GEREKLI döner,
-- teslim ve tahsilat T3a'daki gibi kasa satırı yazmadan sürer.
CREATE TABLE IF NOT EXISTS kasa_hareket (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL,
  zaman INTEGER NOT NULL,
  gun TEXT NOT NULL CHECK (length(gun) = 10),
  veri_sifreli TEXT NOT NULL CHECK (length(veri_sifreli) <= 2000),
  kaynak TEXT NOT NULL CHECK (kaynak IN ('CARI', 'MASRAF', 'GIRIS')),
  cari_id INTEGER,
  kullanici_id INTEGER,
  iptal INTEGER NOT NULL DEFAULT 0 CHECK (iptal IN (0, 1)),
  surum INTEGER NOT NULL DEFAULT 1,
  op_id TEXT UNIQUE
);
CREATE TABLE IF NOT EXISTS gun_kapanis (
  yaghane_id INTEGER NOT NULL,
  gun TEXT NOT NULL CHECK (length(gun) = 10),
  veri_sifreli TEXT NOT NULL CHECK (length(veri_sifreli) <= 2000),
  kullanici_id INTEGER,
  zaman INTEGER NOT NULL,
  surum INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (yaghane_id, gun)
);
CREATE INDEX IF NOT EXISTS kasa_gun ON kasa_hareket (yaghane_id, gun);
CREATE INDEX IF NOT EXISTS kasa_yaghane ON kasa_hareket (yaghane_id, id);
CREATE INDEX IF NOT EXISTS kasa_cari ON kasa_hareket (cari_id);
