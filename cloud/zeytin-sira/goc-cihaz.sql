-- YD11: Cihaz kurulumu, davetle eşleşme, cihaz listesi ve kurtarma kartı işareti
-- (docs/yaghane-mimari.md → "YD11 cihaz uçları").
-- Sıra: goc-destek.sql'den SONRA (olay tablosu 11 sütun ve 17 kod ile goc-destek.sql sonrası hâlindedir).
--
-- Ne ekler (KİŞİSEL VERİ YOK; fabrika anahtarı/parola ve davet gizli parçası sunucuda ASLA tutulmaz):
-- 1) yaghane.kurtarma_karti_zaman (ms; NULL = alınmadı): patronun kurtarma kartını yazdırıp onayladığı an.
-- 2) oturum.cihaz_id (INTEGER; NULL = kullanıcı oturumu): cihaz oturumunun bağlı olduğu cihaz kimliği.
--    oturum YENİDEN KURULMAZ (yalnız ADD COLUMN); var olan kullanıcı oturumları NULL kalır ve bozulmaz.
-- 3) cihaz: fabrikaya eşlenmiş cihazlar (ad ≤ 40, kişisel veri değil, rol, anahtarlı, kalıcı depolama,
--    son görülme, son sürüm, iptal zamanı).
-- 4) davet: 10 dk geçerli, tek kullanımlık eşleşme davetleri. Belirteç ve eşleşme jetonu yalnız SHA-256
--    özetiyle saklanır. Açık anahtarlar ve AES-GCM şifreli anahtar tamamlanınca/reddedilince/süre dolunca silinir.
-- 5) olay YENİDEN KURULUR: kod listesine 'CIHAZ_EKLENDI' ve 'CIHAZ_IPTAL' eklenir. 11 sütun ve tüm satırlar
--    korunur; satır sayısı bekçisi (goc_cihaz_denetim) DROP TABLE olay öncesinde eşitliği zorlar.
--
-- Tekrar çalıştırma: tamamlanmış göçte ilk ALTER satırı "duplicate column" hatasıyla durur ve hiçbir şeye dokunmaz.
-- Göçten önce D1 yedeği (Time Travel noktası) alınması önerilir.
-- Canlı D1'de bir kez, GitHub Actions "sira-goc" akışıyla çalıştırılır; kendiniz çalıştırmayın.

ALTER TABLE yaghane ADD COLUMN kurtarma_karti_zaman INTEGER;
ALTER TABLE oturum ADD COLUMN cihaz_id INTEGER;
CREATE INDEX IF NOT EXISTS oturum_cihaz ON oturum (cihaz_id);

CREATE TABLE IF NOT EXISTS cihaz (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL REFERENCES yaghane(id),
  ad TEXT NOT NULL CHECK (length(ad) BETWEEN 1 AND 40),
  rol TEXT NOT NULL CHECK (rol IN ('ofis', 'kantar', 'havuz', 'dolum', 'tv')),
  anahtarli INTEGER NOT NULL DEFAULT 0 CHECK (anahtarli IN (0, 1)),
  kalici_depolama INTEGER CHECK (kalici_depolama IS NULL OR kalici_depolama IN (0, 1)),
  olusturma INTEGER NOT NULL,
  son_gorulme INTEGER NOT NULL,
  son_surum TEXT CHECK (son_surum IS NULL OR length(son_surum) <= 16),
  iptal_zaman INTEGER,
  ekleyen_kullanici_id INTEGER
);
CREATE INDEX IF NOT EXISTS cihaz_yaghane ON cihaz (yaghane_id, iptal_zaman, id);
CREATE INDEX IF NOT EXISTS cihaz_gorulme ON cihaz (iptal_zaman, son_gorulme);

CREATE TABLE IF NOT EXISTS davet (
  id INTEGER PRIMARY KEY,
  ozet TEXT NOT NULL UNIQUE CHECK (length(ozet) = 43),
  yaghane_id INTEGER NOT NULL REFERENCES yaghane(id),
  rol TEXT NOT NULL CHECK (rol IN ('ofis', 'kantar', 'havuz', 'dolum', 'tv')),
  ad TEXT NOT NULL CHECK (length(ad) BETWEEN 1 AND 40),
  olusturma INTEGER NOT NULL,
  bitis INTEGER NOT NULL,
  durum TEXT NOT NULL CHECK (durum IN ('yeni', 'bekliyor', 'onaylandi', 'tamamlandi', 'reddedildi')),
  ekleyen_kullanici_id INTEGER NOT NULL,
  onaylayan_kullanici_id INTEGER,
  patron_acik_anahtar TEXT CHECK (patron_acik_anahtar IS NULL OR length(patron_acik_anahtar) <= 128),
  cihaz_acik_anahtar TEXT CHECK (cihaz_acik_anahtar IS NULL OR length(cihaz_acik_anahtar) <= 128),
  eslesme_ozet TEXT CHECK (eslesme_ozet IS NULL OR length(eslesme_ozet) = 43),
  sifreli_anahtar TEXT CHECK (sifreli_anahtar IS NULL OR length(sifreli_anahtar) <= 512),
  cihaz_id INTEGER,
  onay_zaman INTEGER,
  tamam_zaman INTEGER
);
CREATE INDEX IF NOT EXISTS davet_yaghane ON davet (yaghane_id, durum, bitis);
CREATE INDEX IF NOT EXISTS davet_bitis ON davet (bitis);

SELECT COUNT(*) AS olay_kopya_oncesi FROM olay;

CREATE TABLE olay_yeni (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL,
  zaman INTEGER NOT NULL,
  kod TEXT NOT NULL CHECK (kod IN (
    'IPTAL', 'KILO_DEGISTI', 'TARIFE_ALTI', 'KASA_SILINDI', 'HAT_DURDU', 'RANDIMAN',
    'CARI_DUZELTME', 'KASA_EZILDI', 'KAPANIS_DEGISTI', 'STOK_UYARI', 'TARTIM_DEGISTI',
    'SMS_DURDU', 'BAKIM_UYARI', 'ARIZA_KAYDI',
    'DESTEK_ACILDI', 'DESTEK_KAPANDI', 'DESTEK_ISLEM',
    'CIHAZ_EKLENDI', 'CIHAZ_IPTAL'
  )),
  sira_id INTEGER,
  kasa_id INTEGER,
  kullanici_id INTEGER,
  eski REAL,
  yeni REAL,
  destek INTEGER NOT NULL DEFAULT 0 CHECK (destek IN (0, 1)),
  islem TEXT CHECK (islem IS NULL OR (islem GLOB '[a-z_]*' AND length(islem) BETWEEN 1 AND 24))
);

INSERT INTO olay_yeni (id, yaghane_id, zaman, kod, sira_id, kasa_id, kullanici_id, eski, yeni, destek, islem)
  SELECT id, yaghane_id, zaman, kod, sira_id, kasa_id, kullanici_id, eski, yeni, destek, islem FROM olay ORDER BY id;

SELECT (SELECT COUNT(*) FROM olay) AS once, (SELECT COUNT(*) FROM olay_yeni) AS sonra;

-- Sayı bekçisi: kopyalanan satır sayısı kaynakla eşit değilse DROP TABLE olay'dan önce durur.
CREATE TABLE goc_cihaz_denetim (esit INTEGER NOT NULL CHECK (esit = 1));
INSERT INTO goc_cihaz_denetim (esit)
  SELECT CASE WHEN (SELECT COUNT(*) FROM olay) = (SELECT COUNT(*) FROM olay_yeni) THEN 1 ELSE 0 END;
DROP TABLE goc_cihaz_denetim;

DROP TABLE olay;
ALTER TABLE olay_yeni RENAME TO olay;
CREATE INDEX IF NOT EXISTS olay_yaghane ON olay (yaghane_id, id);
CREATE INDEX IF NOT EXISTS olay_destek ON olay (yaghane_id, destek, id);

SELECT COUNT(*) AS olay_sonra FROM olay;
