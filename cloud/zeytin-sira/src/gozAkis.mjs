// YD68-A. Her koşul aynı batch içinde sınanır. Geçersiz göz CHECK'i tüm yazıları geri alır.
function denetle(db, kosul, ...bag) {
  return db.prepare(
    "INSERT INTO sira_goz (yaghane_id, goz_no, sira_id, baslama) " +
    "SELECT 1, 0, 1, 1 WHERE NOT (" + kosul + ")"
  ).bind(...bag);
}

const alanlar = "yaghane_id, sira_id, baslama, goz_no, dolum_ms, durak_baz_ms";
const arsiv = "INSERT INTO goz_gecmis (" + alanlar + ", kapanis_ms, neden) ";
const secilen = " IN (SELECT value FROM json_each(?))";

function kaldir(db, y, id, bas, kosul, liste, simdi, neden) {
  const filtre = " WHERE yaghane_id=? AND sira_id=? AND baslama=? AND goz_no " + kosul + secilen;
  const bag = [y, id, bas, liste];
  return [
    db.prepare(arsiv + "SELECT " + alanlar + ", ?, ? FROM sira_goz" + filtre).bind(simdi, neden, ...bag),
    db.prepare("DELETE FROM sira_goz" + filtre).bind(...bag),
  ];
}

function ekle(db, y, id, bas, liste, simdi, tek) {
  // PUT kendi açık gözünü tutar. POST aynı işe ait olsa bile dolu göz kabul etmez.
  const baska = tek ? "" : " AND g.sira_id<>?";
  const bag = tek ? [y, liste] : [y, liste, id];
  return [
    db.prepare(
      "INSERT INTO sira_goz (yaghane_id, goz_no, sira_id, baslama) " +
      "SELECT ?, NULL, ?, ? WHERE EXISTS (" +
      "SELECT 1 FROM sira_goz g JOIN sira s ON s.id=g.sira_id AND s.yaghane_id=g.yaghane_id " +
      "WHERE s.durum='isleniyor' AND s.baslama=g.baslama AND g.yaghane_id=? AND g.goz_no" + secilen + baska + ")"
    ).bind(y, id, bas, ...bag),
    db.prepare(arsiv +
      "SELECT g.yaghane_id, g.sira_id, g.baslama, g.goz_no, g.dolum_ms, g.durak_baz_ms, " +
      "s.bitis, CASE s.durum WHEN 'bitti' THEN 'bitir' ELSE 'iptal' END " +
      "FROM sira_goz g JOIN sira s ON s.id=g.sira_id AND s.yaghane_id=g.yaghane_id " +
      "WHERE s.baslama=g.baslama AND s.durum IN ('bitti','iptal') AND g.yaghane_id=? AND g.goz_no" + secilen
    ).bind(y, liste),
    // Başlatması geri alınan eski satır da bu noktada yerini yeni doluma bırakır.
    db.prepare(
      "INSERT INTO sira_goz (" + alanlar + ") " +
      "SELECT y.id, s.id, s.baslama, j.value, ?, s.durak_ms + " +
      "CASE WHEN y.duraklama IS NULL THEN 0 ELSE MAX(0, ? - MAX(y.duraklama, s.baslama)) END " +
      "FROM sira s JOIN yaghane y ON y.id=s.yaghane_id CROSS JOIN json_each(?) j " +
      "WHERE y.id=? AND s.id=? " +
      "ON CONFLICT(yaghane_id, goz_no) DO UPDATE SET sira_id=excluded.sira_id, baslama=excluded.baslama, " +
      "dolum_ms=excluded.dolum_ms, durak_baz_ms=excluded.durak_baz_ms " +
      "WHERE sira_goz.sira_id<>excluded.sira_id OR sira_goz.baslama<>excluded.baslama"
    ).bind(simdi, simdi, liste, y, id),
  ];
}

const sonId = "SELECT MAX(id) FROM goz_gecmis WHERE yaghane_id=? AND goz_no=?";

export async function akisYazilari(db, y, id, bas, gozler, tur, simdi) {
  const liste = JSON.stringify(gozler);
  if (tur === "doldur") {
    return ekle(db, y, id, bas, liste, simdi, true);
  }
  if (!tur) {
    return [
      ...kaldir(db, y, id, bas, "NOT", liste, simdi, "geri"),
      ...ekle(db, y, id, bas, liste, simdi, false),
    ];
  }

  // Boşalt ve geri yarışında ön okumadaki çevrimin hâlâ aynı olduğunu batch içinde doğrula.
  const no = gozler[0];
  const an = await db.prepare(
    "SELECT g.dolum_ms, g.sira_id, x.id AS son FROM (SELECT (" + sonId + ") AS id) x " +
    "LEFT JOIN sira_goz g ON g.yaghane_id=? AND g.goz_no=?"
  ).bind(y, no, y, no).first();
  const koru = denetle(db, "(" + sonId + ") IS ?", y, no, an.son);
  const sinir = simdi - 30 * 60000;
  if (tur === "geri" && an.sira_id == null) {
    return [
      koru,
      denetle(db,
        "NOT EXISTS (SELECT 1 FROM sira_goz WHERE yaghane_id=? AND goz_no=?) AND " +
        "EXISTS (SELECT 1 FROM goz_gecmis WHERE id=? AND sira_id=? AND baslama=? " +
        "AND neden='bosaldi' AND kapanis_ms BETWEEN ? AND ?)", y, no, an.son, id, bas, sinir, simdi),
      db.prepare("INSERT INTO sira_goz (" + alanlar + ") SELECT " + alanlar + " FROM goz_gecmis WHERE id=?").bind(an.son),
      db.prepare("UPDATE goz_gecmis SET neden='geri', bosaltma_geri_ms=? WHERE id=?").bind(simdi, an.son),
    ];
  }
  const geri = tur === "geri";
  // Boşaltmayı geri alan ikinci dokunuş, geri gelen dolumu da kaldırmasın.
  const zaman = geri
    ? " AND COALESCE(dolum_ms, baslama) BETWEEN ? AND ? AND NOT EXISTS (" +
      "SELECT 1 FROM goz_gecmis WHERE id=? AND sira_id=? AND baslama=? AND bosaltma_geri_ms IS NOT NULL)"
    : "";
  const bag = geri ? [sinir, simdi, an.son, id, bas] : [];
  return [
    koru,
    denetle(db,
      "EXISTS (SELECT 1 FROM sira_goz WHERE yaghane_id=? AND goz_no=? AND sira_id=? AND baslama=? " +
      "AND dolum_ms IS ?" + zaman + ")", y, no, id, bas, an.dolum_ms, ...bag),
    ...kaldir(db, y, id, bas, "", liste, simdi, geri ? "geri" : "bosaldi"),
  ];
}
