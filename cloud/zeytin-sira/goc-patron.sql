-- Faz 1: Patron temeli (docs/yaghane-mimari.md §C, §D).
-- Ne ekler: kullanici.patron (patron = bu işareti taşıyan ofis kullanıcısı), kullanici.olay_son_okunan (patronun
-- okuduğu son olay kimliği), yağhane ayarları hat_esik_dk / kantar_acik / kasa_acik ve patron_cihaz tablosu
-- (patronun telefon bildirim kaydı; uçları Faz 3'te gelir).
-- KİŞİSEL VERİ YOK: yalnız işaret, sayı ve cihaz kayıt anahtarı; isim, telefon, plaka ya da tutar tutulmaz.
-- Canlı D1'de bir kez, GitHub Actions "sira-goc" akışıyla çalıştırılır. Tekrar çalıştırmak ilk satırda
-- "duplicate column" hatası verir; zararsızdır (göç zaten uygulanmıştır).
-- Uygulanmadan önce de sistem bugünkü gibi çalışır; yalnız patron uçları 503 GOC_GEREKLI döner.
ALTER TABLE kullanici ADD COLUMN patron INTEGER NOT NULL DEFAULT 0;
ALTER TABLE kullanici ADD COLUMN olay_son_okunan INTEGER NOT NULL DEFAULT 0;
ALTER TABLE yaghane ADD COLUMN hat_esik_dk INTEGER CHECK (hat_esik_dk IS NULL OR hat_esik_dk BETWEEN 15 AND 600);
ALTER TABLE yaghane ADD COLUMN kantar_acik INTEGER NOT NULL DEFAULT 0;
ALTER TABLE yaghane ADD COLUMN kasa_acik INTEGER NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS patron_cihaz (
  kullanici_id INTEGER NOT NULL REFERENCES kullanici(id),
  fcm TEXT NOT NULL,
  gece INTEGER NOT NULL DEFAULT 1,
  olusturma INTEGER NOT NULL,
  PRIMARY KEY (kullanici_id, fcm)
);
