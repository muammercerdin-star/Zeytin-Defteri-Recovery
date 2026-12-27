-- YD68-A. goc-goz-panel.sql ve goc-durakla-2.sql sonrasında bir kez.
ALTER TABLE sira_goz ADD COLUMN dolum_ms INTEGER;
ALTER TABLE sira_goz ADD COLUMN durak_baz_ms INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS goz_gecmis (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL,
  sira_id INTEGER NOT NULL REFERENCES sira(id) ON DELETE CASCADE,
  baslama INTEGER NOT NULL,
  goz_no INTEGER NOT NULL CHECK (goz_no BETWEEN 1 AND 12),
  dolum_ms INTEGER,
  durak_baz_ms INTEGER NOT NULL,
  kapanis_ms INTEGER NOT NULL,
  bosaltma_geri_ms INTEGER,
  neden TEXT NOT NULL CHECK (neden IN ('bosaldi','bitir','iptal','geri'))
);
CREATE INDEX IF NOT EXISTS goz_gecmis_is ON goz_gecmis(sira_id, yaghane_id, baslama);
CREATE INDEX IF NOT EXISTS goz_gecmis_son ON goz_gecmis(yaghane_id, goz_no, id);
