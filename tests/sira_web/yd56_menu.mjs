import assert from "node:assert/strict";
import "./teslim_dom.mjs";
import { MENU, SAYFALAR, gorunurOgeler, menuGruplari, grupRozeti } from "../../web/sira/yaghane/js/panel-menu.js";
import { grupDugmesi } from "../../web/sira/yaghane/js/panel.js";
import { sabahKartlari } from "../../web/sira/yaghane/js/gosterge.js";

const ayar = {
  kasa_acik: true, kasa_gunu: "2026-12-25", kantar_acik: true,
  stok_acik: true, bakim_acik: true, iz: { goc: true },
};
const ogeler = gorunurOgeler(MENU, ayar);
assert.deepEqual(ogeler.map(o => o.id).sort(), [...SAYFALAR, "yeni", "tv"].sort());
const gruplar = menuGruplari(ogeler);
assert.deepEqual(gruplar[1].ogeler.map(o => o.id), ["kasa", "cari", "gunsonu"]);
const stok = gruplar.find(g => g.grup === "Müşteri ve stok");
assert.equal(grupRozeti(stok.ogeler, { depo: 3, ambalaj: 4, bakim: 6 }, false), 7);
assert.equal(grupRozeti(gruplar.at(-1).ogeler, {}, true), 1);
const depo = new Map();
globalThis.localStorage = {
  getItem: key => depo.get(key),
  setItem: (key, value) => depo.set(key, value),
};
const grup = () => grupDugmesi(stok, document.createElement("ul"));
const g = grup();
assert.equal(g.baslik.getAttribute("aria-expanded"), "false");
assert.equal(g.liste.hidden, true);
g.baslik.click();
assert.equal(g.rozet.hidden, true);
assert.equal(grup().liste.hidden, false);
const sira = [
  { id: 1, durum: "sirada", konum: 2 },
  { id: 2, durum: "sirada", konum: 1 },
  { id: 3, durum: "bitti", yag_kg: 30 },
];
const isler = [];
const yardim = {
  baslatYap: s => isler.push(s.id),
  teslimEt: s => isler.push(s.id),
};
const kartlar = sabahKartlari({ sira, ayar }, new Map(), yardim, false);
assert.equal(kartlar.length, 3);
const dugmeler = kartlar.flatMap(k => k.cocuklar.filter(e => e.tagName === "BUTTON"));
assert.deepEqual(dugmeler.map(e => e.textContent), ["Sıkımı başlat", "Teslim et"]);
dugmeler.forEach(d => d.click());
assert.deepEqual(isler, [2, 3]);
assert.ok(sabahKartlari({ sira }, new Map(), yardim, true).every(k => !k.textContent.includes("başlat")));
