// YD68-A + YD70-B1. Her koşul aynı batch içinde sınanır. Geçersiz göz CHECK'i tüm yazıları geri alır.
function denetle(db, kosul, ...bag) {
  return db.prepare(
    "INSERT INTO sira_goz (yaghane_id, goz_no, sira_id, baslama) " +
    "SELECT 1, 0, 1, 1 WHERE NOT (" + kosul + ")"
  ).bind(...bag);
}

const TEMEL_ALANLAR = "yaghane_id, sira_id, baslama, goz_no, dolum_ms, durak_baz_ms";
const YAG_ALANLAR = TEMEL_ALANLAR + ", yag_ms";
const SECILEN = " IN (SELECT value FROM json_each(?))";
const AKTIF_YAG_VAR =
  "EXISTS (SELECT 1 FROM sira_goz g " +
  "JOIN sira s ON s.id=g.sira_id AND s.yaghane_id=g.yaghane_id " +
  "JOIN goz_ayar a ON a.yaghane_id=g.yaghane_id " +
  "WHERE g.yaghane_id=? AND g.goz_no<=a.adet AND g.yag_ms IS NOT NULL " +
  "AND s.durum='isleniyor' AND s.baslama=g.baslama)";

function kaldir(db, y, id, bas, kosul, liste, simdi, neden, yagHazir) {
  const alanlar = yagHazir ? YAG_ALANLAR : TEMEL_ALANLAR;
  const arsiv = "INSERT INTO goz_gecmis (" + alanlar + ", kapanis_ms, neden) ";
  const filtre = " WHERE yaghane_id=? AND sira_id=? AND baslama=? AND goz_no " + kosul + SECILEN;
  const bag = [y, id, bas, liste];
  return [
    db.prepare(arsiv + "SELECT " + alanlar + ", ?, ? FROM sira_goz" + filtre).bind(simdi, neden, ...bag),
    db.prepare("DELETE FROM sira_goz" + filtre).bind(...bag),
  ];
}

function ekle(db, y, id, bas, liste, simdi, tek, yagHazir) {
  // PUT kendi açık gözünü tutar. POST aynı işe ait olsa bile dolu göz kabul etmez.
  const baska = tek ? "" : " AND g.sira_id<>?";
  const bag = tek ? [y, liste] : [y, liste, id];
  const arsivAlan = yagHazir ? YAG_ALANLAR : TEMEL_ALANLAR;
  const arsiv = "INSERT INTO goz_gecmis (" + arsivAlan + ", kapanis_ms, neden) ";
  const gAlan = yagHazir
    ? "g.yaghane_id, g.sira_id, g.baslama, g.goz_no, g.dolum_ms, g.durak_baz_ms, g.yag_ms"
    : "g.yaghane_id, g.sira_id, g.baslama, g.goz_no, g.dolum_ms, g.durak_baz_ms";
  const yagTemizle = yagHazir ? ", yag_ms=NULL" : "";
  return [
    db.prepare(
      "INSERT INTO sira_goz (yaghane_id, goz_no, sira_id, baslama) " +
      "SELECT ?, NULL, ?, ? WHERE EXISTS (" +
      "SELECT 1 FROM sira_goz g JOIN sira s ON s.id=g.sira_id AND s.yaghane_id=g.yaghane_id " +
      "WHERE s.durum='isleniyor' AND s.baslama=g.baslama AND g.yaghane_id=? AND g.goz_no" + SECILEN + baska + ")"
    ).bind(y, id, bas, ...bag),
    db.prepare(arsiv +
      "SELECT " + gAlan + ", " +
      "s.bitis, CASE s.durum WHEN 'bitti' THEN 'bitir' ELSE 'iptal' END " +
      "FROM sira_goz g JOIN sira s ON s.id=g.sira_id AND s.yaghane_id=g.yaghane_id " +
      "WHERE s.baslama=g.baslama AND s.durum IN ('bitti','iptal') AND g.yaghane_id=? AND g.goz_no" + SECILEN
    ).bind(y, liste),
    // Başlatması geri alınan eski satır da bu noktada yerini yeni doluma bırakır.
    db.prepare(
      "INSERT INTO sira_goz (" + TEMEL_ALANLAR + ") " +
      "SELECT y.id, s.id, s.baslama, j.value, ?, s.durak_ms + " +
      "CASE WHEN y.duraklama IS NULL THEN 0 ELSE MAX(0, ? - MAX(y.duraklama, s.baslama)) END " +
      "FROM sira s JOIN yaghane y ON y.id=s.yaghane_id CROSS JOIN json_each(?) j " +
      "WHERE y.id=? AND s.id=? " +
      "ON CONFLICT(yaghane_id, goz_no) DO UPDATE SET sira_id=excluded.sira_id, baslama=excluded.baslama, " +
      "dolum_ms=excluded.dolum_ms, durak_baz_ms=excluded.durak_baz_ms" + yagTemizle + " " +
      "WHERE sira_goz.sira_id<>excluded.sira_id OR sira_goz.baslama<>excluded.baslama"
    ).bind(simdi, simdi, liste, y, id),
  ];
}

const sonId = "SELECT MAX(id) FROM goz_gecmis WHERE yaghane_id=? AND goz_no=?";

export async function akisYazilari(db, y, id, bas, gozler, tur, simdi, yagHazir = false) {
  const liste = JSON.stringify(gozler);
  if (tur === "doldur") {
    return ekle(db, y, id, bas, liste, simdi, true, yagHazir);
  }
  if (!tur) {
    return [
      ...kaldir(db, y, id, bas, "NOT", liste, simdi, "geri", yagHazir),
      ...ekle(db, y, id, bas, liste, simdi, false, yagHazir),
    ];
  }

  const no = gozler[0];
  if (tur === "yag") {
    return [
      denetle(db,
        "EXISTS (SELECT 1 FROM sira_goz WHERE yaghane_id=? AND goz_no=? AND sira_id=? AND baslama=?)",
        y, no, id, bas),
      db.prepare(
        "INSERT INTO sira_goz (yaghane_id, goz_no, sira_id, baslama) " +
        "SELECT ?, NULL, ?, ? WHERE " + AKTIF_YAG_VAR
      ).bind(y, id, bas, y),
      db.prepare(
        "UPDATE sira_goz SET yag_ms=? WHERE yaghane_id=? AND goz_no=? AND sira_id=? AND baslama=? AND yag_ms IS NULL"
      ).bind(simdi, y, no, id, bas),
    ];
  }

  // Boşalt ve geri yarışında ön okumadaki çevrimin hâlâ aynı olduğunu batch içinde doğrula.
  const yagSec = yagHazir ? ", g.yag_ms" : "";
  const an = await db.prepare(
    "SELECT g.dolum_ms, g.sira_id" + yagSec + ", x.id AS son FROM (SELECT (" + sonId + ") AS id) x " +
    "LEFT JOIN sira_goz g ON g.yaghane_id=? AND g.goz_no=?"
  ).bind(y, no, y, no).first();
  const koru = denetle(db, "(" + sonId + ") IS ?", y, no, an.son);
  const sinir = simdi - 30 * 60000;
  if (tur === "geri" && an.sira_id == null) {
    const geriYaz = yagHazir
      ? db.prepare(
          "INSERT INTO sira_goz (" + YAG_ALANLAR + ") " +
          "SELECT " + TEMEL_ALANLAR + ", CASE WHEN " + AKTIF_YAG_VAR + " THEN NULL ELSE yag_ms END " +
          "FROM goz_gecmis WHERE id=?"
        ).bind(y, an.son)
      : db.prepare(
          "INSERT INTO sira_goz (" + TEMEL_ALANLAR + ") SELECT " + TEMEL_ALANLAR + " FROM goz_gecmis WHERE id=?"
        ).bind(an.son);
    return [
      koru,
      denetle(db,
        "NOT EXISTS (SELECT 1 FROM sira_goz WHERE yaghane_id=? AND goz_no=?) AND " +
        "EXISTS (SELECT 1 FROM goz_gecmis WHERE id=? AND sira_id=? AND baslama=? " +
        "AND neden='bosaldi' AND kapanis_ms BETWEEN ? AND ?)", y, no, an.son, id, bas, sinir, simdi),
      geriYaz,
      db.prepare("UPDATE goz_gecmis SET neden='geri', bosaltma_geri_ms=? WHERE id=?").bind(simdi, an.son),
    ];
  }
  if (tur === "geri" && yagHazir && an.sira_id != null && an.yag_ms != null) {
    return [
      koru,
      denetle(db,
        "EXISTS (SELECT 1 FROM sira_goz WHERE yaghane_id=? AND goz_no=? AND sira_id=? AND baslama=? " +
        "AND dolum_ms IS ? AND yag_ms IS ? AND yag_ms BETWEEN ? AND ?)",
        y, no, id, bas, an.dolum_ms, an.yag_ms, sinir, simdi),
      db.prepare(
        "INSERT INTO goz_gecmis (" + YAG_ALANLAR + ", kapanis_ms, bosaltma_geri_ms, neden) " +
        "SELECT " + YAG_ALANLAR + ", ?, ?, 'geri' FROM sira_goz " +
        "WHERE yaghane_id=? AND goz_no=? AND sira_id=? AND baslama=? AND yag_ms IS ?"
      ).bind(simdi, simdi, y, no, id, bas, an.yag_ms),
      db.prepare(
        "UPDATE sira_goz SET yag_ms=NULL WHERE yaghane_id=? AND goz_no=? AND sira_id=? AND baslama=? AND yag_ms IS ?"
      ).bind(y, no, id, bas, an.yag_ms),
    ];
  }
  const geri = tur === "geri";
  // Boşaltmayı ya da yağa vermeyi geri alan ikinci dokunuş, dolumu kaldırmasın.
  const yagBos = geri && yagHazir ? " AND yag_ms IS NULL" : "";
  const zaman = geri
    ? " AND COALESCE(dolum_ms, baslama) BETWEEN ? AND ? AND NOT EXISTS (" +
      "SELECT 1 FROM goz_gecmis WHERE id=? AND sira_id=? AND baslama=? AND bosaltma_geri_ms IS NOT NULL)"
    : "";
  const bag = geri ? [sinir, simdi, an.son, id, bas] : [];
  return [
    koru,
    denetle(db,
      "EXISTS (SELECT 1 FROM sira_goz WHERE yaghane_id=? AND goz_no=? AND sira_id=? AND baslama=? " +
      "AND dolum_ms IS ?" + yagBos + zaman + ")", y, no, id, bas, an.dolum_ms, ...bag),
    ...kaldir(db, y, id, bas, "", liste, simdi, geri ? "geri" : "bosaldi", yagHazir),
  ];
}
