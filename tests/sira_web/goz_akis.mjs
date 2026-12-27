import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const kaynak = readFileSync("web/sira/js/ciftci.js", "utf8");
const alan = {};
function getElementById(id) {
  alan[id] ??= {
    children: [],
    classList: {
      toggle(ad, gizli) {
        alan[id].gizli = gizli;
      },
    },
  };
  return alan[id];
}
const ciz = runInNewContext(kaynak.slice(kaynak.indexOf("const YENILEME"), kaynak.indexOf("async function yukle")) + "\nciz", {
  document: { getElementById },
  window: { location: { pathname: "/" } },
  bildirimKur() {},
});
const is = { durum: "isleniyor", biter: null };
ciz({ ...is, asama: "havuzda" });
assert.equal(alan.baslik.textContent, "Zeytininiz havuzda");
assert.equal(alan["saat-kutu"].gizli, true);
assert.equal(alan.saat.textContent, "");
assert.match(alan.onunde.textContent, /tamamı malaksöre girince/);
ciz({ ...is, asama: "malaksorde", biter: "12:30" });
assert.equal(alan.baslik.textContent, "Zeytininiz malaksörde yoğruluyor");
assert.equal(alan["saat-kutu"].gizli, false);
assert.equal(alan.saat.textContent, "bugün 12:30 civarı");
ciz({ ...is, biter: "12:40" });
assert.equal(alan.baslik.textContent, "Zeytininiz şu an işleniyor");
console.log("PASS YD68 çiftçi saati");
