-- YD18 (D3 + D6): Destek talepleri, hata arıza kodu ve Cloudflare kota sayacı.
-- Sıra: goc-destek.sql (ve mevcut son göç goc-iz-para.sql) SONRASINDA uygulanır.
-- olay tablosu YENİDEN KURULMAZ ve yeni olay kodu eklenmez; talep kaydı destek_talep'in kendisidir.
--
-- Ne ekler (KİŞİSEL VERİ YOK):
-- 1) hata_kaydi.ariza_kodu: tek harf + tire + 3 rakam (örn. V-201, L-101).
--    İlk satır ALTER olduğu için ikinci kez çalıştırıldığında "duplicate column" ile güvenle durur.
-- 2) destek_talep: kâtibin açtığı destek talepleri (DT-xxxx, kategori, arıza kodu, iki kez temizlenmiş kısa not,
--    beyaz listeli teşhis JSON'u, durum, cevap). 90 gün sonra saatlik temizlikte silinir.
--    Fabrika deneme temizliğine eklenecek tablo: destek_talep.
-- 3) kota_sayac: global UTC günlük yaklaşık Cloudflare kota sayacı (istek, rows_read, rows_written, eşik bayrakları).
--    Global tablodur; fabrika temizliğinde ve saatlik temizlikte SİLİNMEZ.
--
-- Uygulanmadan önce sistem bugünkü gibi çalışır: talep uçları 503 GOC_GEREKLI döner, panel durum kartlarıyla
-- çalışır ve "Destek iste" gizlenir. Canlı D1'de yalnız elle tetiklenen sira-goc akışıyla çalıştırılır.

ALTER TABLE hata_kaydi ADD COLUMN ariza_kodu TEXT CHECK (ariza_kodu IS NULL OR length(ariza_kodu) <= 8);

CREATE TABLE IF NOT EXISTS destek_talep (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL,
  sira_no INTEGER NOT NULL CHECK (sira_no >= 1),
  kod TEXT NOT NULL CHECK (length(kod) BETWEEN 7 AND 12),
  kategori TEXT NOT NULL CHECK (kategori IN ('kantar', 'internet', 'yazici', 'ekran', 'rakam', 'kota', 'diger')),
  ariza_kodu TEXT NOT NULL CHECK (length(ariza_kodu) BETWEEN 5 AND 8),
  not_temiz TEXT CHECK (not_temiz IS NULL OR length(not_temiz) <= 200),
  teshis_json TEXT NOT NULL CHECK (length(teshis_json) <= 4096),
  durum TEXT NOT NULL CHECK (durum IN ('otomatik_cevap', 'insan_bekliyor', 'cozuldu', 'kapandi')),
  kaynak TEXT NOT NULL DEFAULT 'katip' CHECK (kaynak IN ('katip', 'sistem', 'ajan')),
  ajan_notu TEXT CHECK (ajan_notu IS NULL OR length(ajan_notu) <= 1000),
  olusturma INTEGER NOT NULL,
  guncelleme INTEGER NOT NULL,
  cevap_metni TEXT CHECK (cevap_metni IS NULL OR length(cevap_metni) <= 500),
  cevap_zamani INTEGER,
  UNIQUE (yaghane_id, sira_no),
  UNIQUE (yaghane_id, kod)
);
CREATE INDEX IF NOT EXISTS destek_talep_yaghane ON destek_talep (yaghane_id, durum, olusturma);
CREATE INDEX IF NOT EXISTS destek_talep_durum ON destek_talep (durum, guncelleme);
CREATE INDEX IF NOT EXISTS destek_talep_olusturma ON destek_talep (olusturma);

CREATE TABLE IF NOT EXISTS kota_sayac (
  gun TEXT PRIMARY KEY CHECK (length(gun) = 10),
  istek INTEGER NOT NULL DEFAULT 0,
  rows_read INTEGER NOT NULL DEFAULT 0,
  rows_written INTEGER NOT NULL DEFAULT 0,
  uyari_70 INTEGER NOT NULL DEFAULT 0 CHECK (uyari_70 IN (0, 1)),
  uyari_90 INTEGER NOT NULL DEFAULT 0 CHECK (uyari_90 IN (0, 1))
);
