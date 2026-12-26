-- YD49, zs-92 şemasından sonra bir kez çalıştırılır.
CREATE TABLE bidon_tur (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 yaghane_id INTEGER NOT NULL REFERENCES yaghane(id) ON DELETE CASCADE,
 ad TEXT NOT NULL CHECK(length(trim(ad)) BETWEEN 1 AND 40),
 litre REAL NOT NULL CHECK(litre BETWEEN 0.5 AND 250),
 fiyat_kurus INTEGER CHECK(fiyat_kurus BETWEEN 0 AND 10000000),
 esik INTEGER NOT NULL CHECK(esik BETWEEN 0 AND 100000),
 aktif INTEGER NOT NULL DEFAULT 1 CHECK(aktif IN (0,1)),
 sira INTEGER NOT NULL DEFAULT 10,
 eski_tur TEXT CHECK(eski_tur IN ('TENEKE16','BIDON5','BIDON_YESIL')),
 foto_surum INTEGER NOT NULL DEFAULT 0,
 kullanildi INTEGER NOT NULL DEFAULT 0,
 op_id TEXT NOT NULL,
 UNIQUE(yaghane_id,op_id),
 UNIQUE(yaghane_id,eski_tur),
 UNIQUE(yaghane_id,ad COLLATE NOCASE,litre)
);
CREATE TABLE bidon_foto (
 tur_id INTEGER PRIMARY KEY REFERENCES bidon_tur(id) ON DELETE CASCADE,
 mime TEXT NOT NULL,
 veri TEXT NOT NULL CHECK(length(veri)<=81920)
);
CREATE TABLE sira_bidon (
 sira_id INTEGER NOT NULL REFERENCES sira(id) ON DELETE CASCADE,
 tur_id INTEGER NOT NULL REFERENCES bidon_tur(id),
 getirilen INTEGER NOT NULL DEFAULT 0 CHECK(getirilen BETWEEN 0 AND 200),
 dolu INTEGER NOT NULL DEFAULT 0 CHECK(dolu BETWEEN 0 AND 200),
 yarim_lt REAL NOT NULL DEFAULT 0 CHECK(yarim_lt>=0 AND yarim_lt<litre),
 fabrika INTEGER NOT NULL DEFAULT 0 CHECK(fabrika BETWEEN 0 AND 200),
 litre REAL NOT NULL,
 PRIMARY KEY(sira_id,tur_id)
);
CREATE INDEX sb_tur ON sira_bidon(tur_id);
ALTER TABLE ambalaj_hareket ADD COLUMN tur_id INTEGER REFERENCES bidon_tur(id);
CREATE INDEX ah_tur ON ambalaj_hareket(yaghane_id,tur_id);
CREATE TRIGGER sb_kullanim AFTER INSERT ON sira_bidon BEGIN
 UPDATE bidon_tur SET kullanildi=1 WHERE id=NEW.tur_id;
END;
CREATE TRIGGER ah_kullanim AFTER INSERT ON ambalaj_hareket BEGIN
 UPDATE bidon_tur SET kullanildi=1 WHERE yaghane_id=NEW.yaghane_id AND (id=NEW.tur_id OR eski_tur=NEW.tur);
END;
CREATE TRIGGER bidon_litre BEFORE UPDATE OF litre ON bidon_tur
WHEN OLD.litre<>NEW.litre AND (OLD.kullanildi=1 OR OLD.eski_tur IN ('BIDON5','TENEKE16')) BEGIN
 SELECT RAISE(ABORT,'Litre farklıysa yeni bidon oluştur.');
END;
INSERT INTO bidon_tur(yaghane_id,ad,litre,fiyat_kurus,esik,sira,eski_tur,op_id)
 SELECT id,'Teneke',16,teneke16_kurus,teneke16_esik,0,'TENEKE16','TENEKE16' FROM yaghane;
UPDATE bidon_tur SET kullanildi=1 WHERE eski_tur='TENEKE16' AND
 (EXISTS(SELECT 1 FROM ambalaj_hareket a WHERE a.yaghane_id=bidon_tur.yaghane_id AND a.tur='TENEKE16')
 OR EXISTS(SELECT 1 FROM sira_dolum d WHERE d.yaghane_id=bidon_tur.yaghane_id AND teneke16_adet>0));
CREATE TRIGGER eski_teneke16 AFTER UPDATE OF teneke16_kurus,teneke16_esik ON yaghane BEGIN
 UPDATE bidon_tur SET fiyat_kurus=NEW.teneke16_kurus,esik=NEW.teneke16_esik
 WHERE yaghane_id=NEW.id AND eski_tur='TENEKE16';
END;
CREATE TRIGGER yeni_teneke16 AFTER UPDATE OF fiyat_kurus,esik,litre ON bidon_tur
 WHEN NEW.eski_tur='TENEKE16' AND (NEW.fiyat_kurus IS NOT OLD.fiyat_kurus OR NEW.esik<>OLD.esik OR NEW.litre<>OLD.litre) BEGIN
 UPDATE yaghane SET teneke16_kurus=NEW.fiyat_kurus,teneke16_esik=NEW.esik WHERE id=NEW.yaghane_id;
END;
INSERT INTO bidon_tur(yaghane_id,ad,litre,fiyat_kurus,esik,sira,eski_tur,op_id)
 SELECT id,'Bidon',5,bidon5_kurus,bidon5_esik,1,'BIDON5','BIDON5' FROM yaghane;
UPDATE bidon_tur SET kullanildi=1 WHERE eski_tur='BIDON5' AND
 (EXISTS(SELECT 1 FROM ambalaj_hareket a WHERE a.yaghane_id=bidon_tur.yaghane_id AND a.tur='BIDON5')
 OR EXISTS(SELECT 1 FROM sira_dolum d WHERE d.yaghane_id=bidon_tur.yaghane_id AND bidon5_adet>0));
CREATE TRIGGER eski_bidon5 AFTER UPDATE OF bidon5_kurus,bidon5_esik ON yaghane BEGIN
 UPDATE bidon_tur SET fiyat_kurus=NEW.bidon5_kurus,esik=NEW.bidon5_esik
 WHERE yaghane_id=NEW.id AND eski_tur='BIDON5';
END;
CREATE TRIGGER yeni_bidon5 AFTER UPDATE OF fiyat_kurus,esik,litre ON bidon_tur
 WHEN NEW.eski_tur='BIDON5' AND (NEW.fiyat_kurus IS NOT OLD.fiyat_kurus OR NEW.esik<>OLD.esik OR NEW.litre<>OLD.litre) BEGIN
 UPDATE yaghane SET bidon5_kurus=NEW.fiyat_kurus,bidon5_esik=NEW.esik WHERE id=NEW.yaghane_id;
END;
INSERT INTO bidon_tur(yaghane_id,ad,litre,fiyat_kurus,esik,sira,eski_tur,op_id)
 SELECT id,'Yeşil bidon',yesil_bidon_lt,bidon_yesil_kurus,bidon_yesil_esik,2,'BIDON_YESIL','BIDON_YESIL' FROM yaghane;
UPDATE bidon_tur SET kullanildi=1 WHERE eski_tur='BIDON_YESIL' AND
 (EXISTS(SELECT 1 FROM ambalaj_hareket a WHERE a.yaghane_id=bidon_tur.yaghane_id AND a.tur='BIDON_YESIL')
 OR EXISTS(SELECT 1 FROM sira_dolum d WHERE d.yaghane_id=bidon_tur.yaghane_id AND dolu_adet+yarim_lt>0));
CREATE TRIGGER eski_bidon_yesil AFTER UPDATE OF bidon_yesil_kurus,bidon_yesil_esik,yesil_bidon_lt ON yaghane BEGIN
 UPDATE bidon_tur SET fiyat_kurus=NEW.bidon_yesil_kurus,esik=NEW.bidon_yesil_esik,litre=NEW.yesil_bidon_lt
 WHERE yaghane_id=NEW.id AND eski_tur='BIDON_YESIL';
END;
CREATE TRIGGER yeni_bidon_yesil AFTER UPDATE OF fiyat_kurus,esik,litre ON bidon_tur
 WHEN NEW.eski_tur='BIDON_YESIL' AND (NEW.fiyat_kurus IS NOT OLD.fiyat_kurus OR NEW.esik<>OLD.esik OR NEW.litre<>OLD.litre) BEGIN
 UPDATE yaghane SET bidon_yesil_kurus=NEW.fiyat_kurus,bidon_yesil_esik=NEW.esik,yesil_bidon_lt=NEW.litre WHERE id=NEW.yaghane_id;
END;
CREATE TRIGGER bidon_baslangic AFTER INSERT ON yaghane BEGIN
INSERT INTO bidon_tur(yaghane_id,ad,litre,fiyat_kurus,esik,sira,eski_tur,op_id)
 SELECT id,'Teneke',16,teneke16_kurus,teneke16_esik,0,'TENEKE16','TENEKE16' FROM yaghane WHERE id=NEW.id;
INSERT INTO bidon_tur(yaghane_id,ad,litre,fiyat_kurus,esik,sira,eski_tur,op_id)
 SELECT id,'Bidon',5,bidon5_kurus,bidon5_esik,1,'BIDON5','BIDON5' FROM yaghane WHERE id=NEW.id;
INSERT INTO bidon_tur(yaghane_id,ad,litre,fiyat_kurus,esik,sira,eski_tur,op_id)
 SELECT id,'Yeşil bidon',yesil_bidon_lt,bidon_yesil_kurus,bidon_yesil_esik,2,'BIDON_YESIL','BIDON_YESIL' FROM yaghane WHERE id=NEW.id;
END;

-- Eski CHECK korunur. Bakiye ve onarım aynı mantıksal anahtarı okur.
CREATE VIEW bidon_hareket AS
 SELECT id,yaghane_id,CASE WHEN tur_id IS NULL THEN tur ELSE 'K'||tur_id END AS tur,
 tur_id,adet,yon,sira_id,aciklama_sifreli,zaman,op_id,silindi FROM ambalaj_hareket;
