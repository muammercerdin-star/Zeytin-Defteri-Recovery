-- YD9: Uzaktan destek (docs/yaghane-mimari.md → "Uzaktan destek (YD9)").
-- Sıra: goc-sms.sql, goc-istasyon.sql, goc-yetki.sql ve goc-stok.sql'den SONRA (olay CHECK'inin son hâli goc-stok'tadır).
-- Yeni kurulumda: schema.sql → … → goc-istasyon.sql → goc-yetki.sql → goc-stok.sql → goc-destek.sql (schema.sql değişmez).
--
-- Ne ekler (KİŞİSEL VERİ YOK):
-- 1) yaghane.yenile_zaman (ms; NULL = yok): destek konsolundan "Ekranları yenile" anı. Ekranlar /gun'da görür.
-- 2) yaghane.destek_izni (0/1, varsayılan 0 = KAPALI): patronun verdiği uzaktan destek izni.
-- 3) oturum.destek (0/1, varsayılan 0): 1 = fabrikanın gizli destek kullanıcısına bağlı, 2 saatlik destek oturumu.
--    Tablo YENİDEN KURULMAZ (yalnız ADD COLUMN); var olan oturumlar 0 olur ve bugünkü gibi sürer.
-- 4) hata_kaydi: ekran hataları. Yalnız sürüm, sayfa, görünüm, rol, tür, temizlenmiş kısa mesaj (en çok 200), dosya:satır,
--    tarayıcı ailesi, uç adı ve HTTP kodu. Ad, plaka, telefon, tutar, token, kullanıcı adı ve IP YAZILMAZ. 14 gün durur.
-- 5) ekran_surum: ekranların son bildirdiği web sürümü (fabrika, sayfa, sürüm, zaman). 14 gün durur.
-- 6) destek_konsol: destek konsolu oturumları (tarayıcıdaki rastgele değerin yalnız SHA-256 özeti, 8 saat).
-- 7) olay YENİDEN KURULUR: kod listesine 'DESTEK_ACILDI', 'DESTEK_KAPANDI', 'DESTEK_ISLEM' eklenir; yeni sütunlar
--    destek (0/1) ve islem (kısa işlem adı, ör. 'baslat', 'ayar'). Satırlar ve kimlikler korunur; satır sayısı bekçisi var.
--
-- Tekrar çalıştırma: tamamlanmış göçte ilk ALTER satırı "duplicate column" hatasıyla durur ve hiçbir şeye dokunmaz.
-- Yarıda kalırsa (olay_yeni duruyorsa) CREATE TABLE olay_yeni satırı "already exists" ile durur ve olay'a dokunmaz;
-- olay ve olay_yeni satır sayıları karşılaştırılmadan yeniden denenmez.
-- Uygulanmadan önce sistem bugünkü gibi çalışır: hata ucu sessizce 503, destek uçları 404 döner.
-- Göçten önce D1 yedeği (Time Travel noktası) alınması önerilir.
-- Canlı D1'de bir kez, GitHub Actions "sira-goc" akışıyla çalıştırılır; kendiniz çalıştırmayın.

ALTER TABLE yaghane ADD COLUMN yenile_zaman INTEGER;
ALTER TABLE yaghane ADD COLUMN destek_izni INTEGER NOT NULL DEFAULT 0 CHECK (destek_izni IN (0, 1));
ALTER TABLE oturum ADD COLUMN destek INTEGER NOT NULL DEFAULT 0 CHECK (destek IN (0, 1));

CREATE TABLE IF NOT EXISTS hata_kaydi (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL,
  gun TEXT NOT NULL CHECK (length(gun) = 10),
  imza TEXT NOT NULL CHECK (length(imza) <= 64),
  sayfa TEXT NOT NULL CHECK (sayfa IN ('ofis', 'panel', 'havuzcu', 'istasyon', 'tv')),
  gorunum TEXT CHECK (gorunum IS NULL OR gorunum IN ('eski', 'yeni', 'saha')),
  rol TEXT CHECK (rol IS NULL OR rol IN ('ofis', 'havuzcu', 'patron', 'destek')),
  tur TEXT NOT NULL CHECK (tur IN ('hata', 'soz', 'api', 'cevap')),
  mesaj TEXT NOT NULL CHECK (length(mesaj) <= 200),
  yer TEXT CHECK (yer IS NULL OR length(yer) <= 80),
  tarayici TEXT CHECK (tarayici IS NULL OR length(tarayici) <= 24),
  surum TEXT CHECK (surum IS NULL OR length(surum) <= 16),
  uc TEXT CHECK (uc IS NULL OR length(uc) <= 60),
  http INTEGER CHECK (http IS NULL OR http BETWEEN 0 AND 599),
  sayi INTEGER NOT NULL DEFAULT 1,
  ilk_zaman INTEGER NOT NULL,
  son_zaman INTEGER NOT NULL,
  UNIQUE (yaghane_id, gun, imza)
);
CREATE INDEX IF NOT EXISTS hata_kaydi_yaghane ON hata_kaydi (yaghane_id, son_zaman);

CREATE TABLE IF NOT EXISTS ekran_surum (
  yaghane_id INTEGER NOT NULL,
  sayfa TEXT NOT NULL CHECK (sayfa IN ('ofis', 'panel', 'havuzcu', 'istasyon', 'tv')),
  surum TEXT NOT NULL CHECK (length(surum) <= 16),
  son_zaman INTEGER NOT NULL,
  PRIMARY KEY (yaghane_id, sayfa, surum)
);

CREATE TABLE IF NOT EXISTS destek_konsol (
  ozet TEXT PRIMARY KEY,
  bitis INTEGER NOT NULL
);

SELECT COUNT(*) AS olay_kopya_oncesi FROM olay;

CREATE TABLE olay_yeni (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL,
  zaman INTEGER NOT NULL,
  kod TEXT NOT NULL CHECK (kod IN (
    'IPTAL', 'KILO_DEGISTI', 'TARIFE_ALTI', 'KASA_SILINDI', 'HAT_DURDU', 'RANDIMAN',
    'CARI_DUZELTME', 'KASA_EZILDI', 'KAPANIS_DEGISTI', 'STOK_UYARI', 'TARTIM_DEGISTI',
    'SMS_DURDU', 'BAKIM_UYARI', 'ARIZA_KAYDI',
    'DESTEK_ACILDI', 'DESTEK_KAPANDI', 'DESTEK_ISLEM'
  )),
  sira_id INTEGER,
  kasa_id INTEGER,
  kullanici_id INTEGER,
  eski REAL,
  yeni REAL,
  destek INTEGER NOT NULL DEFAULT 0 CHECK (destek IN (0, 1)),
  islem TEXT CHECK (islem IS NULL OR (islem GLOB '[a-z_]*' AND length(islem) BETWEEN 1 AND 24))
);

INSERT INTO olay_yeni (id, yaghane_id, zaman, kod, sira_id, kasa_id, kullanici_id, eski, yeni)
  SELECT id, yaghane_id, zaman, kod, sira_id, kasa_id, kullanici_id, eski, yeni FROM olay ORDER BY id;

SELECT (SELECT COUNT(*) FROM olay) AS once, (SELECT COUNT(*) FROM olay_yeni) AS sonra;

-- Sayı bekçisi: kopyalanan satır sayısı kaynakla eşit değilse DROP TABLE olay'dan önce durur.
CREATE TABLE goc_destek_denetim (esit INTEGER NOT NULL CHECK (esit = 1));
INSERT INTO goc_destek_denetim (esit)
  SELECT CASE WHEN (SELECT COUNT(*) FROM olay) = (SELECT COUNT(*) FROM olay_yeni) THEN 1 ELSE 0 END;
DROP TABLE goc_destek_denetim;

DROP TABLE olay;
ALTER TABLE olay_yeni RENAME TO olay;
CREATE INDEX IF NOT EXISTS olay_yaghane ON olay (yaghane_id, id);
CREATE INDEX IF NOT EXISTS olay_destek ON olay (yaghane_id, destek, id);

SELECT COUNT(*) AS olay_sonra FROM olay;
