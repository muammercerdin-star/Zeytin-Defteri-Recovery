// goc-sifirla-ortahan.sql — her tabloya iki fabrikanın satırı konur; yalnız 'ortahan' kayıtları silinir, ayar ve kimlikler kalır.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const kok = new URL("../../cloud/zeytin-sira/", import.meta.url);
const oku = (ad) => readFileSync(new URL(ad, kok), "utf8");
const db = new DatabaseSync(":memory:");
db.exec("PRAGMA foreign_keys = ON");
db.exec(oku("schema.sql"));
// Canlıda uygulanan göçler, uygulama sırasıyla (goc-bildirim canlıda yok).
for (const g of ["sms", "istasyon", "yetki", "stok", "destek", "cihaz", "kabul", "arac", "iz", "dolum", "dolum-2", "duzeltme-sebep",
  "durakla-2", "kasa-acilis", "stok-2", "hak-tank", "iz-para", "destek-talep", "sorgu-yuku", "yedek-sahip", "ad-gizli", "iz-2", "bidon", "goz-panel"]) {
  db.exec(oku("goc-" + g + ".sql"));
}
db.exec("DROP TABLE IF EXISTS bildirim_abone");
const satirlar = (sql, ...p) => db.prepare(sql).all(...p);
const say = (t, kosul) => satirlar("SELECT COUNT(*) AS n FROM " + t + " WHERE " + kosul)[0].n;
const tablolar = satirlar("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").map((x) => x.name);

// Her tabloya iki fabrika için birer satır (denetim kuralları doldururken kapalı; sıfırlama kuralları açıkken çalışır).
db.exec("PRAGMA foreign_keys = OFF; PRAGMA ignore_check_constraints = ON");
for (const y of [1, 2]) {
  for (const t of ["yaghane", ...tablolar.filter((x) => x !== "yaghane")]) {
    const s = satirlar("PRAGMA table_info(" + t + ")");
    if (t !== "yaghane" && !s.some((k) => k.name === "yaghane_id") && !["sira_bidon", "bidon_foto"].includes(t)) {
      continue;
    }
    const deger = {};
    for (const k of s) {
      if (k.name === "id" || k.name === "yaghane_id") {
        deger[k.name] = k.name === "id" && t !== "yaghane" ? 100 + y : y;
      } else if (/_id$/.test(k.name)) {
        deger[k.name] = 100 + y;
      } else if (k.name === "eski_tur") {
        deger[k.name] = null;
      } else {
        deger[k.name] = /INT|REAL/i.test(k.type) ? 7 : t + "-" + k.name + y;
      }
    }
    if (t === "yaghane") {
      deger.kisa_ad = y === 1 ? "ortahan" : "baska";
    }
    db.prepare("INSERT INTO " + t + " (" + Object.keys(deger).join(",") + ") VALUES (" + Object.keys(deger).map(() => "?").join(",") + ")")
      .run(...Object.values(deger));
  }
  db.exec("UPDATE bidon_tur SET ad = 'TEST70 Mavi' WHERE id = " + (100 + y));
  db.exec("UPDATE tank SET ad = 'TEST Tank' WHERE id = " + (100 + y));
  db.exec("INSERT INTO tank (id, yaghane_id, ad, tur, kapasite_lt, aktif) SELECT 200 + " + y + ", yaghane_id, 'Testi 1', tur, 500, 1 FROM tank WHERE id = " + (100 + y));
  db.exec("INSERT INTO bidon_tur (id, yaghane_id, ad, litre, fiyat_kurus, esik, kullanildi, op_id) VALUES (" + (300 + y * 10) + "," + y + ",'Bidon',25,25000,5,1,'gercek" + y + "')");
  db.exec("INSERT INTO bidon_foto SELECT " + (300 + y * 10) + ", mime, veri FROM bidon_foto WHERE tur_id = " + (100 + y));
}
db.exec("PRAGMA ignore_check_constraints = OFF; PRAGMA foreign_keys = ON");

const kalir = ["bidon_foto", "bidon_tur", "cihaz", "davet", "ekran_surum", "fcm_abone", "goz_ayar", "kullanici", "makine", "personel", "personel_kart", "tank", "yaghane"];
const fabrikali = tablolar.filter((t) => t !== "yaghane" && satirlar("PRAGMA table_info(" + t + ")").some((k) => k.name === "yaghane_id"));
const baskaOnce = JSON.stringify(fabrikali.map((t) => satirlar("SELECT * FROM " + t + " WHERE yaghane_id = 2")));
const kimlikOnce = JSON.stringify(["kullanici", "cihaz", "personel", "personel_kart"].map((t) => satirlar("SELECT * FROM " + t + " WHERE yaghane_id = 1").map((x) => ({ ...x, olay_son_okunan: 0 }))));
const ayarOnce = satirlar("SELECT * FROM yaghane WHERE id = 1")[0];
assert.ok(fabrikali.every((t) => say(t, "yaghane_id = 1") > 0), "her tabloda silinecek satır var");

const sql = oku("goc-sifirla-ortahan.sql");
db.exec("BEGIN; " + sql + " COMMIT;");
for (const t of fabrikali) {
  const n = say(t, "yaghane_id = 1");
  assert.equal(n > 0, kalir.includes(t), t + ": " + n);
}
assert.equal(say("sira_bidon", "sira_id = 101"), 0);
assert.equal(say("sira_bidon", "sira_id = 102"), 1);
assert.deepEqual(satirlar("SELECT ad FROM tank WHERE yaghane_id = 1").map((x) => x.ad), ["Testi 1"], "yalnız TEST tankı gider");
assert.ok(!satirlar("SELECT ad FROM bidon_tur WHERE yaghane_id = 1").some((x) => x.ad.startsWith("TEST")));
assert.equal(say("bidon_foto", "tur_id = 310"), 1, "gerçek bidonun fotoğrafı kalır");
assert.equal(say("bidon_foto", "tur_id = 101"), 0);
assert.equal(say("bidon_tur", "yaghane_id = 1 AND eski_tur IS NOT NULL"), 3);
assert.equal(JSON.stringify(fabrikali.map((t) => satirlar("SELECT * FROM " + t + " WHERE yaghane_id = 2"))), baskaOnce, "öteki fabrika aynen");
assert.equal(JSON.stringify(["kullanici", "cihaz", "personel", "personel_kart"].map((t) => satirlar("SELECT * FROM " + t + " WHERE yaghane_id = 1").map((x) => ({ ...x, olay_son_okunan: 0 })))), kimlikOnce, "kullanıcı, cihaz, personel aynen");
const ayar = satirlar("SELECT * FROM yaghane WHERE id = 1")[0];
assert.deepEqual({ ...ayar }, { ...ayarOnce, duraklama: null, varsayilan_hak_tank_id: null, veri_surum: ayarOnce.veri_surum + 1, ozet_surum: ayarOnce.ozet_surum + 1 }, "ayarlar aynen");
assert.equal(satirlar("PRAGMA foreign_key_check").filter((x) => !["oturum", "patron_cihaz"].includes(x.table) && !String(x.table).includes("goc")).filter((x) => say(x.table, "rowid = " + x.rowid + (fabrikali.includes(x.table) ? " AND yaghane_id = 1" : "")) > 0 && x.table !== "sira_bidon").length, 0);
db.exec(sql);
console.log("PASS sıfırlama: " + (fabrikali.length - kalir.length + 2) + " tablo silinir, ayar ve kimlikler kalır, öteki fabrika değişmez");
