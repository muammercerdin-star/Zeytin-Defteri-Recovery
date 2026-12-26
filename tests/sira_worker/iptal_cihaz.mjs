// goc-iptal-cihaz-temizle.sql: yalnız iptal edilenler gider; satırı silinen tabletin oturumu yine CIHAZ_IPTAL sayılır.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { D1 } from "./d1.mjs";
import { cihazOturumuIptalMi, oturumBul } from "../../cloud/zeytin-sira/src/guvenlik.mjs";

const oku = (ad) => readFileSync(new URL("../../cloud/zeytin-sira/" + ad, import.meta.url), "utf8");
const db = new D1();
db.exec(oku("schema.sql"));
for (const g of ["sms", "istasyon", "yetki", "stok", "destek", "cihaz"]) {
  db.exec(oku("goc-" + g + ".sql"));
}
const T = Date.now();
db.exec("INSERT INTO yaghane (id, ad, kisa_ad, kapasite_kg_saat, gun_baslangic, olusturma) VALUES (1,'O','ortahan',1000,'05:00',1),(2,'B','baska',1000,'05:00',1)");
db.exec("INSERT INTO kullanici (id, yaghane_id, kullanici_adi, sifre_ozeti, rol) VALUES (1,1,'a','x','ofis')");
const cihaz = (id, y, iptal) => db.exec("INSERT INTO cihaz (id, yaghane_id, ad, rol, anahtarli, olusturma, son_gorulme, iptal_zaman) VALUES (" + [id, y, "'C" + id + "'", "'dolum'", 1, T, T, iptal].join(",") + ")");
cihaz(1, 1, T);
cihaz(2, 2, T);
cihaz(3, 1, "NULL");
const deger = (id) => String(id).repeat(43);
const istek = (id) => new Request("https://x/", { headers: { Cookie: "zs_oturum=" + deger(id) } });
for (const id of [1, 3]) {
  const ozet = createHash("sha256").update(deger(id)).digest("base64url");
  db.exec("INSERT INTO oturum (ozet, kullanici_id, bitis, cihaz_id) VALUES ('" + ozet + "',1," + (T + 1e9) + "," + id + ")");
}
const sql = oku("goc-iptal-cihaz-temizle.sql");
const kalan = async () => (await db.prepare("SELECT id FROM cihaz ORDER BY id").all()).results.map((x) => x.id);
db.exec(sql);
assert.deepEqual(await kalan(), [2, 3], "öteki fabrika ve bağlı cihaz kalır");
assert.equal(await cihazOturumuIptalMi(db, istek(1), T), true, "silinen cihazın tableti yine iptal cevabı alır");
assert.equal(await oturumBul(db, istek(1), T), null, "silinen cihaz giriş yapamaz");
assert.equal(await cihazOturumuIptalMi(db, istek(3), T), false);
cihaz(4, 1, T);
db.exec(sql);
assert.deepEqual(await kalan(), [2, 3, 4], "en büyük numara yeniden kullanılmasın diye kalır");
console.log("PASS iptal edilen cihaz temizliği");
