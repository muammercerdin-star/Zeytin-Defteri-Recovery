-- Faz 1: Denetim olayları (docs/yaghane-mimari.md §D goc-olay.sql).
-- Ne ekler: olay tablosu. Sunucu, ofis/havuzcu işlemlerinden patronun görmesi gerekenleri buraya yazar
-- (bu fazda yalnız IPTAL ve KILO_DEGISTI). Patron /api/yaghane/olaylar ile okur.
-- KİŞİSEL VERİ YOK: yalnız kod, satır/kullanıcı kimliği (sayı) ve eski/yeni sayı (kg). İsim, telefon, plaka ya da
-- tutar yazılmaz. Satırlar 90 gün sonra silinir (temizlik.mjs).
-- Canlı D1'de bir kez, GitHub Actions "sira-goc" akışıyla çalıştırılır. Tekrar çalıştırmak güvenlidir
-- (IF NOT EXISTS). Uygulanmadan önce de sistem bugünkü gibi çalışır; olaylar sessizce yazılmaz.
CREATE TABLE IF NOT EXISTS olay (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL,
  zaman INTEGER NOT NULL,
  kod TEXT NOT NULL CHECK (kod IN ('IPTAL', 'KILO_DEGISTI', 'TARIFE_ALTI', 'KASA_SILINDI', 'HAT_DURDU', 'RANDIMAN')),
  sira_id INTEGER,
  kasa_id INTEGER,
  kullanici_id INTEGER,
  eski REAL,
  yeni REAL
);
CREATE INDEX IF NOT EXISTS olay_yaghane ON olay (yaghane_id, id);
