-- YD18.1 — Sorgu yükü optimizasyonu: veri_surum / ozet_surum, indeksler, özet tabloları ve hazır işareti.
-- Sıra: goc-destek-talep.sql (YD18) SONRASINDA uygulanır.
-- YAYIN SIRASI: ÖNCE YENİ KOD (Worker) DAĞITILIR, SONRA BU GÖÇ ÇALIŞTIRILIR!
--   Neden: Göç önce çalışırsa canlıdaki eski kod özet tablolarını güncellemeden yazar ve özet sessizce bozulur.
--   Yeni kod, bu dosyanın EN SON satırındaki goc_durum('sorgu_yuku_hazir') işareti olmadan özetleri ve 304 yolunu
--   kullanmaz; göç yarıda kalırsa sistem eski sorgularla doğru çalışmaya devam eder.
--
-- Tekrar çalıştırma koruması: ilk satır ALTER TABLE olduğu için ikinci kez çalıştırıldığında "duplicate column" ile
-- veriye dokunmadan durur. olay tablosu YENİDEN KURULMAZ.
--
-- Sıfır bilgi: özet tablolarında kişisel veri (ad, telefon, plaka, tutar, açıklama) YOKTUR; yalnız anonim sayılar durur.
-- Fabrika deneme temizliğine eklenecek tablolar: sira_gun_ozet, tank_bakiye, ambalaj_bakiye.
-- Global tablo, temizlenmez: goc_durum.

ALTER TABLE yaghane ADD COLUMN veri_surum INTEGER NOT NULL DEFAULT 1;
ALTER TABLE yaghane ADD COLUMN ozet_surum INTEGER NOT NULL DEFAULT 1;

-- S2: gorunenSatirlar (durum = 'bitti' AND teslim IS NULL) için kısmi indeks.
CREATE INDEX IF NOT EXISTS sira_teslim_bekleyen
  ON sira (yaghane_id, id)
  WHERE durum = 'bitti' AND teslim IS NULL;

-- S4: kabulGunAlani için isim_bekliyor kısmi indeksi ve sira (yaghane_id, kabul_id) indeksi.
CREATE INDEX IF NOT EXISTS kabul_isim_bekliyor
  ON kabul (yaghane_id, id)
  WHERE durum = 'isim_bekliyor';

CREATE INDEX IF NOT EXISTS sira_yaghane_kabul
  ON sira (yaghane_id, kabul_id)
  WHERE kabul_id IS NOT NULL;

-- S5: bakimAyari sınır günü taramaları ve bugunHakYagiHesapla günlük zaman aralığı indeksi.
CREATE INDEX IF NOT EXISTS sira_durum_bitis
  ON sira (yaghane_id, durum, bitis)
  WHERE durum = 'bitti';

CREATE INDEX IF NOT EXISTS stok_yaghane_zaman
  ON stok_hareket (yaghane_id, zaman)
  WHERE silindi = 0;

-- Ek indeks: destekEkrani açık destek oturumu sorgusunda oturum tam taramasını önler.
CREATE INDEX IF NOT EXISTS oturum_destek
  ON oturum (destek, bitis)
  WHERE destek = 1;

-- S3 + S5: fabrika ve yağhane günü bazında biten sıra özeti (sezon randımanı + makine çalışma süresi).
CREATE TABLE IF NOT EXISTS sira_gun_ozet (
  yaghane_id INTEGER NOT NULL,
  gun TEXT NOT NULL,
  bitti_sayisi INTEGER NOT NULL DEFAULT 0,
  yagli_kg REAL NOT NULL DEFAULT 0,
  yag_kg REAL NOT NULL DEFAULT 0,
  yagsiz INTEGER NOT NULL DEFAULT 0,
  calisma_ms INTEGER NOT NULL DEFAULT 0,
  min_etkin_bas INTEGER,
  max_bitis INTEGER,
  PRIMARY KEY (yaghane_id, gun)
);

INSERT OR REPLACE INTO sira_gun_ozet
  (yaghane_id, gun, bitti_sayisi, yagli_kg, yag_kg, yagsiz, calisma_ms, min_etkin_bas, max_bitis)
SELECT
  yaghane_id,
  gun,
  COUNT(*) AS bitti_sayisi,
  COALESCE(SUM(CASE WHEN yag_kg IS NOT NULL AND yag_kg > 0 THEN kg ELSE 0 END), 0) AS yagli_kg,
  COALESCE(SUM(CASE WHEN yag_kg IS NOT NULL AND yag_kg > 0 THEN yag_kg ELSE 0 END), 0) AS yag_kg,
  COALESCE(SUM(CASE WHEN yag_kg IS NULL OR yag_kg <= 0 THEN 1 ELSE 0 END), 0) AS yagsiz,
  COALESCE(SUM(CASE
    WHEN baslama IS NOT NULL AND bitis IS NOT NULL
      AND bitis > baslama + (CASE WHEN COALESCE(durak_ms, 0) > 0 THEN durak_ms ELSE 0 END)
    THEN bitis - (baslama + (CASE WHEN COALESCE(durak_ms, 0) > 0 THEN durak_ms ELSE 0 END))
    ELSE 0
  END), 0) AS calisma_ms,
  MIN(CASE
    WHEN baslama IS NOT NULL AND bitis IS NOT NULL
      AND bitis > baslama + (CASE WHEN COALESCE(durak_ms, 0) > 0 THEN durak_ms ELSE 0 END)
    THEN baslama + (CASE WHEN COALESCE(durak_ms, 0) > 0 THEN durak_ms ELSE 0 END)
  END) AS min_etkin_bas,
  MAX(CASE
    WHEN baslama IS NOT NULL AND bitis IS NOT NULL
      AND bitis > baslama + (CASE WHEN COALESCE(durak_ms, 0) > 0 THEN durak_ms ELSE 0 END)
    THEN bitis
  END) AS max_bitis
FROM sira
WHERE durum = 'bitti'
GROUP BY yaghane_id, gun;

-- S5: tank başına anlık net yağ bakiyesi (yazma anında güncellenir).
CREATE TABLE IF NOT EXISTS tank_bakiye (
  yaghane_id INTEGER NOT NULL,
  tank_id INTEGER NOT NULL,
  net_lt REAL NOT NULL DEFAULT 0,
  PRIMARY KEY (yaghane_id, tank_id)
);

INSERT OR REPLACE INTO tank_bakiye (yaghane_id, tank_id, net_lt)
SELECT
  t.yaghane_id,
  t.id,
  COALESCE(SUM(CASE
    WHEN h.silindi = 0 AND h.yon = 'GIRIS' THEN h.lt
    WHEN h.silindi = 0 AND h.yon = 'CIKIS' THEN -h.lt
    ELSE 0
  END), 0)
FROM tank t
LEFT JOIN stok_hareket h ON h.tank_id = t.id AND h.yaghane_id = t.yaghane_id
GROUP BY t.yaghane_id, t.id;

-- S5: ambalaj türü başına giriş / çıkış toplamı (yazma anında güncellenir).
CREATE TABLE IF NOT EXISTS ambalaj_bakiye (
  yaghane_id INTEGER NOT NULL,
  tur TEXT NOT NULL,
  giris INTEGER NOT NULL DEFAULT 0,
  cikis INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (yaghane_id, tur)
);

INSERT OR REPLACE INTO ambalaj_bakiye (yaghane_id, tur, giris, cikis)
SELECT
  yaghane_id,
  tur,
  COALESCE(SUM(CASE WHEN yon = 'GIRIS' THEN adet ELSE 0 END), 0),
  COALESCE(SUM(CASE WHEN yon = 'CIKIS' THEN adet ELSE 0 END), 0)
FROM ambalaj_hareket
WHERE silindi = 0
GROUP BY yaghane_id, tur;

-- EN SON ADIM: hazır işareti. Yeni kod özetleri ve 304 yolunu YALNIZ bu satır yazıldıktan sonra açar.
CREATE TABLE IF NOT EXISTS goc_durum (
  ad TEXT PRIMARY KEY,
  zaman INTEGER NOT NULL
);

INSERT OR REPLACE INTO goc_durum (ad, zaman)
VALUES ('sorgu_yuku_hazir', CAST(strftime('%s', 'now') AS INTEGER) * 1000);
