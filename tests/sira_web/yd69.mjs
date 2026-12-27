import assert from "node:assert/strict";
import { islemAsamasi } from "../../web/sira/yaghane/js/istasyon.js";
import { istasyonSecenekleri, istasyonOku, istasyonYaz } from "../../web/sira/yaghane/js/okutmaHesap.js";
import { gidenIs, ilerleme, sureUyarisi } from "../../web/sira/yaghane/js/gozHesap.js";
import { gunZamanGuncelle } from "../../web/sira/yaghane/js/gunOnbellek.js";
import { tahminEt } from "../../cloud/zeytin-sira/src/tahmin.mjs";

const is = { id: 1, goz_plan: 3, goz_dolum: 2, durum: "isleniyor", baslama: 100 };
const goz = { sure_dk: 75, atama: [{ sira_id: 1, goz_no: 2 }, { sira_id: 1, goz_no: 3 }] };
for (const asama of ["havuzda", "malaksorde"]) {
  const yenile = async () => ({ goz, sira: [{ ...is, asama }] });
  assert.equal(await islemAsamasi(is, yenile), asama === "havuzda" ? "zaten havuzda" : "zaten malaksörde");
}
assert.equal(await islemAsamasi(is, async () => null), "zaten işlemde");
for (const asama of [undefined, "bilinmiyor"]) {
  const yenile = async () => ({ goz, sira: [{ ...is, asama }] });
  assert.equal(await islemAsamasi(is, yenile), "zaten işlemde");
}
assert.equal(await islemAsamasi(is), "zaten işlemde");
assert.equal(await islemAsamasi(is, async () => {
  throw new Error("bağlantı yok");
}), "zaten işlemde");
assert.equal(ilerleme({ ...is, goz_dolum: 0 }, goz), "3 göz bekliyor");
assert.equal(ilerleme(is, goz), "Göz 2, 3 dolu · 1 göz daha bekliyor");
const b = { ...is, id: 2, baslama: 200 };
is.goz_dolum = 3;
assert.equal(ilerleme(is, goz), "Göz 2, 3 dolu · 1 göz boşaldı");
assert.equal(ilerleme(is, { atama: [] }), "3 göz boşaldı · yeni göz bekliyor");
assert.equal(gidenIs([is], is), undefined);
assert.equal(gidenIs([is, b], is), b);
assert.equal(gidenIs([b], is), b);
assert.equal(gidenIs([is], { ...is, ekDolum: 3 }), is);
const yeni = { ...b, id: 3, baslama: 300 };
assert.equal(gidenIs([yeni, is, b], is), b);
assert.equal(gidenIs([yeni, b], yeni), yeni);
assert.equal(gidenIs([yeni, b], { ...yeni, baslama: 99 }), b);

const an = Date.parse("2026-12-27T09:01:00Z");
const sira = [{ id: 2, durum: "sirada", kg: 100 }];
const ayar = { kapasite_kg_saat: 1200 };
const acik = tahminEt(sira, 1200, an, goz);
const kapali = tahminEt(sira, 1200, an);
assert.equal(acik.byId[2].bitis, an + 75 * 60000);
assert.equal(acik.panelSonu, acik.byId[2].bitis);
assert.equal(acik.kuyrukSonu, kapali.kuyrukSonu);
assert.equal(acik.byId[2].baslangic, kapali.byId[2].baslangic);
const gun = gunZamanGuncelle({ sira, goz, ayar }, an);
assert.equal(gun.ozet.biter, "13:20");
assert.equal(gun.ozet.kuyruk_sonu, "12:10");
assert.equal(gun.sira[0].tahmini, "12:10");
const uzun = tahminEt([{ ...sira[0], kg: 2400 }], 1200, an, goz);
assert.equal(uzun.panelSonu, an + 120 * 60000);
assert.equal(gunZamanGuncelle({ sira, ayar }, an).ozet.biter, "12:10");

const bellek = new Map();
const depo = { getItem: k => bellek.get(k), setItem: (k,v) => bellek.set(k,v) };
assert.deepEqual(istasyonSecenekleri(goz), ["liste", "havuz", "malaksor", "dolum"]);
assert.deepEqual(istasyonSecenekleri(goz, "havuz"), ["havuz", "malaksor"]);
assert.deepEqual(istasyonSecenekleri(null, "havuz"), ["havuz"]);
istasyonYaz(depo, "malaksor");
assert.equal(istasyonOku(depo, ayar, goz, "havuz"), "malaksor");
assert.equal(istasyonOku(depo, ayar, null, "havuz"), "havuz");
assert.equal(istasyonOku(depo, ayar, null), "liste");
assert.deepEqual(istasyonSecenekleri(null), ["liste", "havuz", "dolum"]);
assert.deepEqual(istasyonSecenekleri(goz, "dolum"), ["dolum"]);
istasyonYaz(depo, "havuz");
assert.equal(istasyonOku(depo, ayar, goz, "havuz"), "havuz");

const a = { goz_no: 2, sira_id: 1, dolum_ms: 100, bitis_ms: 200 };
assert.equal(sureUyarisi(depo, "test", a, 199), false);
assert.equal(sureUyarisi(depo, "test", a, 200), true);
assert.equal(sureUyarisi({ ...depo }, "test", a, 201), false);
assert.equal(sureUyarisi(depo, "test", { ...a, dolum_ms: 150 }, 202), true);
console.log("YD69 yerel web kontrolleri geçti");
