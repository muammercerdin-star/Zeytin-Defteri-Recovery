-- YD3: Tek etiket, üç istasyon (docs/yaghane-mimari.md → "Üç istasyon (YD3)").
-- Ön koşul: goc-sms.sql uygulanmış olmalı (sms_kuyruk tablosu ve yaghane.sms_* sütunları onunla gelir).
-- Yeni kurulumda sıra: schema.sql → goc-sms.sql → goc-istasyon.sql (schema.sql değişmez).
--
-- Ne ekler (KİŞİSEL VERİ YOK: havuz/göz numarası, 0/1 ayarlar ve sayı ayarları):
-- 1) sira.havuz_no (1..5), sira.goz_no (1..9): mal havuza okutulunca seçilen havuz ve malaksör gözü; NULL = seçilmedi.
-- 2) yaghane.istasyon_acik (0/1, varsayılan 0 = bugünkü ekranlar), havuz_sayisi (1..5, varsayılan 1),
--    goz_sayisi (0..9, varsayılan 0 = göz seçimi kapalı), fis_turu ('fis' = bugünkü sıra fişi, 'etiket58'),
--    sms_kayit_acik ve sms_isleme_acik (0/1, varsayılan 0): KAYIT_ALINDI ve ISLEME_BASLADI SMS'leri.
-- 3) sms_kuyruk YENİDEN KURULUR: SQLite'ta CHECK sonradan değişmediği için olay_tur listesine 'KAYIT_ALINDI' ve
--    'ISLEME_BASLADI' eklenerek tablo kopyalanır. Satırlar ve kimlikler korunur; satır sayısı bekçisi vardır.
--
-- Tekrar çalıştırma: tamamlanmış göçte ilk ALTER satırı "duplicate column" hatasıyla durur ve hiçbir şeye dokunmaz.
-- Yarıda kalırsa (sms_kuyruk_yeni duruyorsa) CREATE TABLE sms_kuyruk_yeni satırı "already exists" ile durur ve
-- sms_kuyruk'a dokunmaz; sms_kuyruk ve sms_kuyruk_yeni satır sayıları karşılaştırılmadan yeniden denenmez.
-- Uygulanmadan önce sistem bugünkü gibi çalışır; yalnız yeni ayarların yazımı 503 GOC_GEREKLI döner.
-- Canlı D1'de bir kez, GitHub Actions "sira-goc" akışıyla çalıştırılır.

ALTER TABLE sira ADD COLUMN havuz_no INTEGER CHECK (havuz_no IS NULL OR havuz_no BETWEEN 1 AND 5);
ALTER TABLE sira ADD COLUMN goz_no INTEGER CHECK (goz_no IS NULL OR goz_no BETWEEN 1 AND 9);
ALTER TABLE yaghane ADD COLUMN istasyon_acik INTEGER NOT NULL DEFAULT 0 CHECK (istasyon_acik IN (0, 1));
ALTER TABLE yaghane ADD COLUMN havuz_sayisi INTEGER NOT NULL DEFAULT 1 CHECK (havuz_sayisi BETWEEN 1 AND 5);
ALTER TABLE yaghane ADD COLUMN goz_sayisi INTEGER NOT NULL DEFAULT 0 CHECK (goz_sayisi BETWEEN 0 AND 9);
ALTER TABLE yaghane ADD COLUMN fis_turu TEXT NOT NULL DEFAULT 'fis' CHECK (fis_turu IN ('fis', 'etiket58'));
ALTER TABLE yaghane ADD COLUMN sms_kayit_acik INTEGER NOT NULL DEFAULT 0 CHECK (sms_kayit_acik IN (0, 1));
ALTER TABLE yaghane ADD COLUMN sms_isleme_acik INTEGER NOT NULL DEFAULT 0 CHECK (sms_isleme_acik IN (0, 1));

SELECT COUNT(*) AS kuyruk_once FROM sms_kuyruk;

CREATE TABLE sms_kuyruk_yeni (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL,
  sira_id INTEGER NOT NULL,
  olay_tur TEXT NOT NULL CHECK (olay_tur IN (
    'SIRA_YAKLASTI', 'SIKIM_BITTI', 'RANDEVU_HATIRLATMA', 'KAYIT_ALINDI', 'ISLEME_BASLADI'
  )),
  tel_sifreli TEXT,
  durum TEXT NOT NULL DEFAULT 'BEKLIYOR' CHECK (durum IN ('BEKLIYOR', 'GONDERILDI', 'HATA', 'IPTAL')),
  deneme INTEGER NOT NULL DEFAULT 0,
  hata_kod TEXT NULL,
  op_id TEXT UNIQUE,
  olusturma_zaman INTEGER NOT NULL,
  tetik_zaman INTEGER NULL,
  gonderim_zaman INTEGER NULL
);

INSERT INTO sms_kuyruk_yeni (id, yaghane_id, sira_id, olay_tur, tel_sifreli, durum, deneme, hata_kod, op_id, olusturma_zaman, tetik_zaman, gonderim_zaman)
  SELECT id, yaghane_id, sira_id, olay_tur, tel_sifreli, durum, deneme, hata_kod, op_id, olusturma_zaman, tetik_zaman, gonderim_zaman
  FROM sms_kuyruk ORDER BY id;

SELECT (SELECT COUNT(*) FROM sms_kuyruk) AS once, (SELECT COUNT(*) FROM sms_kuyruk_yeni) AS sonra;

-- Sayı bekçisi: kopyalanan satır sayısı kaynakla eşit değilse DROP TABLE sms_kuyruk'tan önce durur.
CREATE TABLE goc_istasyon_denetim (esit INTEGER NOT NULL CHECK (esit = 1));
INSERT INTO goc_istasyon_denetim (esit)
  SELECT CASE WHEN (SELECT COUNT(*) FROM sms_kuyruk) = (SELECT COUNT(*) FROM sms_kuyruk_yeni) THEN 1 ELSE 0 END;
DROP TABLE goc_istasyon_denetim;

DROP TABLE sms_kuyruk;
ALTER TABLE sms_kuyruk_yeni RENAME TO sms_kuyruk;
CREATE INDEX IF NOT EXISTS sms_kuyruk_yaghane ON sms_kuyruk (yaghane_id, durum, tetik_zaman);
CREATE INDEX IF NOT EXISTS sms_kuyruk_sira ON sms_kuyruk (sira_id);

SELECT COUNT(*) AS kuyruk_sonra FROM sms_kuyruk;
