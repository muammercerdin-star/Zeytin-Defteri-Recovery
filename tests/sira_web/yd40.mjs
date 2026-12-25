import assert from "node:assert/strict";
import { siraGruplari } from "../../web/sira/yaghane/js/panel-menu.js";
import { aramaEslesir } from "../../web/sira/yaghane/js/ortak.js";
import { yeniMusteriGovdesi } from "../../web/sira/yaghane/js/musteri.js";
import { sayiOku } from "../../web/sira/yaghane/js/kantar.js";
import { satirBeklenenUcret } from "../../web/sira/yaghane/js/ozet.js";

const liste = [
  { id: 4, durum: "isleniyor" },
  { id: 3, durum: "sirada" },
  { id: 1, durum: "sirada" },
  { id: 2, durum: "bitti", yag_kg: 30 },
  { id: 5, durum: "bitti" },
  { id: 6, durum: "bitti", teslim: 1 },
  { id: 7, durum: "iptal" },
];
const once = structuredClone(liste);
const gruplar = siraGruplari(liste, s => s.id === 2 ? ["Veresiye"] : ["Ödendi · yağ bekliyor"]);
const ids = ad => gruplar[ad].map(x => x.id);
assert.deepEqual(ids("Tümü"), [4,3,1]);
assert.deepEqual(ids("Bekleyen"), [3,1]);
assert.deepEqual(ids("İşleniyor"), [4]);
assert.deepEqual(ids("Yağ bekleyen"), [5]);
assert.deepEqual(ids("Ödeme bekleyen"), [2]);
assert.equal(siraGruplari(liste, null)["Ödeme bekleyen"], null);
assert.equal(siraGruplari(liste, () => [])["Ödeme bekleyen"], null);
assert.deepEqual(liste, once);
assert.ok(aramaEslesir({}, "İğdeli   Şen", "  iğdeli ŞEN "));
assert.ok(aramaEslesir({}, "", "35 zz 09", "35-ZZ-09"));
assert.ok(aramaEslesir({sira_no: 17}, "", "17"));
assert.ok(aramaEslesir({kod: "8012"}, "", "801"));
assert.deepEqual(["1.000", "1.500", "1,5"].map(sayiOku), [1000,1500,1.5]);
assert.equal(satirBeklenenUcret({kg:500}, null), null);
assert.equal(satirBeklenenUcret({kg:500}, 5), 2500);
console.log("PASS 15/15 YD40 sıra filtreleri, arama ve tahmini ücret");

const arac = { kap: "dokme", brutKg: "1.500", daraKg: "500" };
const kaydet = form => yeniMusteriGovdesi(form, null, "ornek", "op-ornek-yd40");
assert.equal((await kaydet(arac)).govde.kg, 1000);
assert.match((await kaydet({ ...arac, kg: 500 })).hata, /uyuşmuyor/);
assert.ok((await kaydet({ ...arac, daraKg: 1501 })).hata);
assert.ok((await kaydet({ kap: "cuval", kasa: 10, kg: "-2" })).hata);
assert.equal((await kaydet({ kap: "cuval", kasa: 10, kg: "350,5" })).govde.kg, 350.5);
console.log("PASS 5/5 YD40 brüt, dara, net ve çuval");
