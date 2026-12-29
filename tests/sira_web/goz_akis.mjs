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
ciz({ ...is, asama: "malaksorde", yag_akiyor: true, biter: "12:30" });
assert.equal(alan.baslik.textContent, "Yağınız akıyor");
ciz({ ...is, asama: "malaksorde", yag_akiyor: false, biter: "12:30" });
assert.equal(alan.baslik.textContent, "Zeytininiz malaksörde yoğruluyor");
ciz({ ...is, biter: "12:40" });
assert.equal(alan.baslik.textContent, "Zeytininiz şu an işleniyor");
console.log("PASS YD68–70B1 çiftçi saati");

import { gunZamanGuncelle } from "../../web/sira/yaghane/js/gunOnbellek.js";
import { tahminEt } from "../../cloud/zeytin-sira/src/tahmin.mjs";
const an = Date.parse("2026-12-27T09:01:00Z");
const satir = { ...is, id: 1, kg: 700, baslama: an - 1000, goz_bitis_ms: null };
const goz = { akis: true, hedef_kg: 700, en_cok_kg: 1000, atama: [] };
const veri = { goz, sira: [satir] };
const bos = gunZamanGuncelle(veri, an);
assert.equal(bos.sira[0].tahmini, null);
assert.equal(bos.ozet.biter, null);
const ham = an - 3600000;
goz.atama.push({ sira_id: 1, bitis_ms: ham });
const t = tahminEt([satir], 1200, an, goz, new Map());
assert.equal(t.byId[1].bitis, an);
assert.equal(t.panelSonu, an);
assert.equal(t.byId[1].akis.goz_bitis_ms, ham);
satir.goz_bitis_ms = ham;
const gec = gunZamanGuncelle(veri, an);
assert.equal(gec.ozet.biter, "12:10");
assert.equal(gec.sira[0].tahmini, "12:10");

import { gidenIs, ilerleme } from "../../web/sira/yaghane/js/gozHesap.js";
import { satirKg } from "../../web/sira/yaghane/js/ortak.js";
const gecici = { ...satir, brut_kg: 3400, ara_kg: 2700, goz_plan: null, goz_dolum: 2 };
assert.equal(satirKg(gecici), "3.400 kg brüt");
assert.equal(satirKg({ ...gecici, dara_kg: 0 }), "700 kg");
assert.equal(ilerleme(gecici, goz), "2 göz doldu · net bekleniyor");
assert.equal(gidenIs([gecici]), gecici);
const dokuldu = { ...gecici, dokuldu_ms: an };
assert.equal(gidenIs([dokuldu]), dokuldu);
const sonra = { ...satir, id: 2, baslama: an, goz_plan: 2, goz_dolum: 0 };
const eksik = { ...dokuldu, goz_plan: 3 };
const dolu = { ...eksik, goz_dolum: 3 };
assert.equal(gidenIs([sonra, eksik]), eksik);
assert.equal(gidenIs([sonra, dolu]), sonra);
assert.equal(gidenIs([sonra, dokuldu]), undefined);
assert.equal(gidenIs([dokuldu, { ...dolu, id: 3 }]), dokuldu);
assert.equal(gidenIs([sonra, gecici]), gecici);
assert.equal(gidenIs([sonra, { ...dokuldu, baslama: an + 1 }]), sonra);
assert.equal(ilerleme(eksik, { atama: [] }), "2 göz boşaldı · yeni göz bekliyor");
assert.equal(ilerleme(dolu, { atama: [] }), "Sıkım sürüyor");
assert.equal(gidenIs([dokuldu], { id: 1, baslama: satir.baslama }), dokuldu);
assert.equal(gunZamanGuncelle({ goz, sira: [gecici] }, an).ozet.biter, null);
ciz(gecici);
assert.match(alan.teslim.textContent, /3.400 kg brüt · net bekleniyor/);
console.log("PASS YD70-B2 brüt, plansız dolum ve çiftçi takibi");
