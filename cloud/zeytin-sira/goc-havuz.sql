-- YD70-B1 / YD70-B2: havuz dokuldu_ms, havuz_rev ve malaksör yağa verme (yag_ms).
-- goc-goz-akis.sql sonrasında bir kez uygulanır. Canlı D1'de yalnız kullanıcı uygular.
ALTER TABLE sira ADD COLUMN dokuldu_ms INTEGER;
ALTER TABLE sira ADD COLUMN havuz_rev INTEGER NOT NULL DEFAULT 0;
ALTER TABLE sira_goz ADD COLUMN yag_ms INTEGER;
ALTER TABLE goz_gecmis ADD COLUMN yag_ms INTEGER;
