-- Sıkım sonucu: fabrikanın yağ birimi ve hak yağı oranı; satırda asit, hak yağı ve teslim saati.
-- Hiçbiri kişisel veri değil. Canlı D1'de bir kez çalıştırılır. Yeniden çalıştırmak "duplicate column" hatası verir;
-- zararsızdır. Uygulanmadan önce de sistem çalışır; yalnız bu bilgiler saklanmaz.
ALTER TABLE yaghane ADD COLUMN yag_birimi TEXT CHECK (yag_birimi IS NULL OR yag_birimi IN ('litre', 'kg'));
ALTER TABLE yaghane ADD COLUMN hak_orani REAL CHECK (hak_orani IS NULL OR (hak_orani >= 0 AND hak_orani <= 50));
ALTER TABLE sira ADD COLUMN asit REAL CHECK (asit IS NULL OR (asit >= 0 AND asit <= 10));
ALTER TABLE sira ADD COLUMN hak_yag REAL CHECK (hak_yag IS NULL OR hak_yag >= 0);
ALTER TABLE sira ADD COLUMN teslim INTEGER;
