-- YD17.1 (K8d): Ambalaj stoğuna ayrı tür olarak yeşil bidon (BIDON_YESIL) ve düşük stok eşiği eklenmesi.
-- Sıra: goc-stok.sql ve goc-kasa-acilis.sql'den SONRA.
-- UYARI: SQLite'ta CHECK kısıtı sonradan değiştirilemediği için ambalaj_hareket tablosu yeniden kurulur.
-- * Tamamlanmış göçün tekrar çalıştırılması ilk ALTER satırında "duplicate column" hatasıyla durur; ambalaj verisine dokunmaz.
-- * Önceki çalıştırma yarıda kaldıysa (ambalaj_hareket_yeni duruyorsa) CREATE TABLE satırı hatayla durur.
-- * Satır sayısı bekçisi (goc_stok2_denetim) kopyalama öncesi ve sonrası sayı eşit değilse DROP TABLE'dan önce durur.
-- * ambalaj_hareket tablosuna bağlı yabancı anahtar (FOREIGN KEY) veya tetikleyici (TRIGGER) yoktur; 3 indeks korunur.
-- KİŞİSEL VERİ VE FİYAT ŞİFRELİ: aciklama_sifreli sütunu aynen korunur; düz metin kişisel ya da ticari alan eklenmez.

ALTER TABLE yaghane ADD COLUMN bidon_yesil_esik INTEGER NOT NULL DEFAULT 10 CHECK (bidon_yesil_esik >= 0 AND bidon_yesil_esik <= 100000);

SELECT COUNT(*) AS ambalaj_kopya_oncesi FROM ambalaj_hareket;

CREATE TABLE ambalaj_hareket_yeni (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL,
  tur TEXT NOT NULL CHECK (tur IN ('TENEKE16', 'BIDON5', 'BIDON_YESIL', 'DIGER')),
  adet INTEGER NOT NULL CHECK (adet > 0 AND adet <= 1000000),
  yon TEXT NOT NULL CHECK (yon IN ('GIRIS', 'CIKIS')),
  sira_id INTEGER NULL,
  aciklama_sifreli TEXT NULL CHECK (aciklama_sifreli IS NULL OR length(aciklama_sifreli) <= 2000),
  zaman INTEGER NOT NULL,
  op_id TEXT UNIQUE,
  silindi INTEGER NOT NULL DEFAULT 0 CHECK (silindi IN (0, 1))
);

INSERT INTO ambalaj_hareket_yeni (id, yaghane_id, tur, adet, yon, sira_id, aciklama_sifreli, zaman, op_id, silindi)
  SELECT id, yaghane_id, tur, adet, yon, sira_id, aciklama_sifreli, zaman, op_id, silindi
  FROM ambalaj_hareket
  ORDER BY id;

SELECT (SELECT COUNT(*) FROM ambalaj_hareket) AS once, (SELECT COUNT(*) FROM ambalaj_hareket_yeni) AS sonra;

CREATE TABLE goc_stok2_denetim (esit INTEGER NOT NULL CHECK (esit = 1));
INSERT INTO goc_stok2_denetim (esit)
  SELECT CASE WHEN (SELECT COUNT(*) FROM ambalaj_hareket) = (SELECT COUNT(*) FROM ambalaj_hareket_yeni) THEN 1 ELSE 0 END;
DROP TABLE goc_stok2_denetim;

DROP TABLE ambalaj_hareket;
ALTER TABLE ambalaj_hareket_yeni RENAME TO ambalaj_hareket;

CREATE INDEX IF NOT EXISTS ambalaj_yaghane ON ambalaj_hareket (yaghane_id, id);
CREATE INDEX IF NOT EXISTS ambalaj_tur ON ambalaj_hareket (yaghane_id, tur, silindi);
CREATE INDEX IF NOT EXISTS ambalaj_sira ON ambalaj_hareket (yaghane_id, sira_id, zaman);
