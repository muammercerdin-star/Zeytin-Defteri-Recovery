import assert from "node:assert/strict";
import { islemlerKarti } from "../../web/sira/yaghane/js/kasa.js";
import { patronTelefonOzeti, v6UstKartlar } from "../../web/sira/yaghane/js/v6Hesap.js";
import { ambalajKartlari, kritikSayisi } from "../../web/sira/yaghane/js/v6ParaHesap.js";

import "./teslim_dom.mjs";
function gez(node) {
  return [node, ...node.cocuklar.flatMap(gez)];
}
const kart = gez(islemlerKarti({ tahsilat: true }, {}, { bakiye: 40000 }, []));
assert.equal(kart.some(e => e.id === "kart-tahsilat"), false);
assert.equal(kart.find(e => e.id === "tahsilat-kaydet").textContent, "400 TL tahsil et");
assert.ok(kart.some(e => e.textContent === "Vazgeç"));
for (const devir of [null, { cozulemedi: true }]) {
  const kasa = v6UstKartlar({ ozet: {}, ayar: {} }, [{ yon: "G", sekil: "nakit", tutar_kurus: 410000 }], true, devir)[2];
  const telefon = patronTelefonOzeti({ veri: { ozet: {}, ayar: {} }, kasaSatirlari: [], gunDevri: devir });
  assert.equal(telefon.find(x => x.id === "nakit").etiket, "Bugünkü nakit");
  assert.equal(kasa.deger, "Bugünkü nakit: 4.100 TL");
  assert.equal(kasa.devir, "dünden kalan para yazılmadı");
}
const veri = { stok: {
  TENEKE16: { mevcut: 0, giris: 0, cikis: 0, esik: 20, uyari: true },
  BIDON5: { mevcut: 0, giris: 1, cikis: 1, esik: 10, uyari: true },
} };
const stok = ambalajKartlari(veri);
assert.equal(stok.rozetler[0].durum.ad, "Alım girilmedi");
assert.equal(kritikSayisi(veri), 1);
assert.equal(stok.kartlar[1].deger, kritikSayisi(veri) + " çeşit kritik");
