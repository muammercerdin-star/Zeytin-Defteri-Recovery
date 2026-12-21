-- YD19 (E2) — Yedek kod havuzu sahipliği: cihaz başına en çok 20 kod, cihaz iptal edilince kullanılmayanlar silinir.
-- Sıra: goc-sorgu-yuku.sql (YD18.1) SONRASINDA uygulanır.
-- YAYIN SIRASI: ÖNCE YENİ KOD (Worker) DAĞITILIR, SONRA BU GÖÇ ÇALIŞTIRILIR.
--   Yeni kod, bu dosyanın EN SON satırındaki goc_durum('yedek_sahip_hazir') işareti olmadan sahip sütununu kullanmaz:
--   fabrika başına en çok 60 kod sınırıyla eski yoldan doğru çalışır.
-- Tekrar çalıştırma koruması: ilk satır ALTER TABLE olduğu için ikinci kez "duplicate column" ile veriye dokunmadan durur.
-- Sıfır bilgi: sahip yalnız "c:<cihaz_id>" ya da "k:<kullanici_id>" taşır; isim, telefon, plaka yoktur.
-- Eski (sahipsiz) yedek kodlar NULL kalır; en çok 48 saatte temizlikte silinir.

ALTER TABLE kod_yedegi ADD COLUMN sahip TEXT;

CREATE INDEX IF NOT EXISTS kod_yedegi_sahip
  ON kod_yedegi (yaghane_id, sahip, ayrilma);

-- EN SON ADIM: hazır işareti.
CREATE TABLE IF NOT EXISTS goc_durum (
  ad TEXT PRIMARY KEY,
  zaman INTEGER NOT NULL
);

INSERT OR REPLACE INTO goc_durum (ad, zaman)
VALUES ('yedek_sahip_hazir', CAST(strftime('%s', 'now') AS INTEGER) * 1000);
