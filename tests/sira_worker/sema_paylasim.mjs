import assert from "node:assert/strict";
import { semaHazirla, sutunVar } from "../../cloud/zeytin-sira/src/sema.mjs";

const sonuc = { results: [{ name: "sira", sql: "CREATE TABLE sira (uretici_id INTEGER)" }] };
let tarama = 0;
const db = {
  prepare(sql) {
    assert.match(sql, /sqlite_master/);
    return {
      async all() {
        tarama++;
        if (tarama === 1) {
          return new Promise(() => {});
        }
        return sonuc;
      },
    };
  },
};

void semaHazirla({ _hamDb: db, prepare: db.prepare });
const sure = setTimeout(() => assert.fail("İkinci istek ilk taramayı bekledi"), 1000);
assert.equal(await sutunVar(db, "sira", "uretici_id"), true);
clearTimeout(sure);
await semaHazirla(db);
assert.equal(tarama, 2);

let deneme = 0;
const hatali = {
  prepare() {
    return {
      async all() {
        deneme++;
        if (deneme === 1) {
          throw new Error("Geçici okuma hatası");
        }
        return sonuc;
      },
    };
  },
};
await semaHazirla(hatali);
await semaHazirla(hatali);
assert.equal(deneme, 2);
assert.equal(await sutunVar(hatali, "sira", "uretici_id"), true);
console.log("PASS YD59 bağımsız şema taraması ve hata sonrası yeniden deneme");
