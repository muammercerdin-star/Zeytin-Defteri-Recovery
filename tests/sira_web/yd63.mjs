import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { SahteEl } from "./teslim_dom.mjs";
import { bitenRozetleri, siraKoyleri, tutarOnayla, veresiyeSatirlari } from "../../web/sira/yaghane/js/kasa.js";
import { hesapOzeti } from "../../web/sira/yaghane/js/cari.js";
import { yerRaporuHesapla } from "../../web/sira/yaghane/js/kabulHesap.js";
import { hatKilitle, hatDurumuSimdi } from "../../web/sira/yaghane/js/tazelik.js";

for (const kasa of [true, false]) {
  const form = new SahteEl("form");
  form.classList.toggle("kasa-tutar-form", kasa);
  const kaydet = new SahteEl("button");
  kaydet.after = (...oge) => form.append(...oge);
  const onay = dugme => tutarOnayla(form, kaydet, 18000000, "Doğru mu?", dugme);
  assert.equal(onay(kaydet), false);
  const [vazgec, soru, evet] = kasa ? form.cocuklar : [form.cocuklar[1], form.cocuklar[0], form.cocuklar[2]];
  assert.equal(vazgec.dataset.tutarVazgec, "1");
  assert.equal(evet.dataset.tutarEvet, "1");
  form.querySelector = sec => sec === "[data-tutar-onay]" ? soru : evet;
  assert.equal(onay(evet), false);
  soru.dataset.zaman = String(Date.now() - 701);
  assert.equal(onay(kaydet), false);
  assert.equal(onay(undefined), false);
  assert.equal(onay(evet), true);
}

// Ofisin açılışını ve ağ işlemlerini çalıştırmadan form işlevlerini dene.
const ofis = readFileSync(new URL("../../web/sira/yaghane/js/ofis.js", import.meta.url), "utf8");
const alan = new Map();
function $(id) {
  if (!alan.has(id)) {
    alan.set(id, new SahteEl("input"));
  }
  return alan.get(id);
}
const bos = () => {};
const durum = { kapSecim: { sifirla: bos } };
const ortam = {
  $, durum, Event, document, el: bos, dugme: bos, yeniAdOneriKur: bos, kantarSeciminiBirak: bos, ureticiListesiAl: () => [],
  ayniIsimNotuCiz: bos, onerileriKapat: bos, yeniBoxSifirla: bos, yeniKap: bos, kantarFormSifirla: bos,
};
const islevler = ["yeniFormKapat", "yeniAlanlariTemizle", "yeniUreticiTemizle", "yeniUreticiSec",
  "yeniUreticiRozetCiz", "adGizliSifirla"];
for (const ad of islevler) {
  const bas = ofis.indexOf("function " + ad + "(");
  runInNewContext(ofis.slice(bas, ofis.indexOf("\n}", bas) + 2), ortam);
}
$("yeni-form").reset = bos;
$("yeni-form").dispatchEvent = () => {
  $("kayit-bilgi").textContent = $("y-ad").value;
};
$("y-ad").value = "Rıza";
ortam.yeniUreticiSec({ id: 1, ad: "Rıza Taşkın", koy: "Killik" });
assert.equal($("kayit-bilgi").textContent, "Rıza Taşkın");
assert.equal($("y-koy").value, "Killik");
$("y-kasa").value = "16";
$("y-kg").value = "320";
$("y-ad-gizli").checked = true;
$("y-hata").textContent = "Hata";
ortam.yeniFormKapat();
for (const id of ["y-ad", "y-koy", "y-kasa", "y-kg"]) {
  assert.equal($(id).value, "");
}
assert.equal(durum.yeniUretici, null);
assert.equal($("y-ad-gizli").checked, false);
assert.equal($("y-hata").textContent, "");
assert.equal($("kayit-bilgi").textContent, "");

for (const [tl, yeni, eski] of [[1280, "0", "1.920"], [500, "780", "1.920"], [3200, "0"], [0, "1.280", "1.920"]]) {
  const ozet = hesapOzeti(128000, 0, 192000, { nakit: tl * 100, veresiye: (3200 - tl) * 100 });
  const beklenen = [["Veresiye yazılacak", yeni + " TL"]];
  if (eski) {
    beklenen.push(["Eski borç kalıyor", eski + " TL"]);
  }
  assert.deepEqual(veresiyeSatirlari({ once: 192000, ozet }), beklenen);
}
const ozet = { veresiye: 50000 };
assert.deepEqual(veresiyeSatirlari({ once: 0, ozet }), [["Veresiye yazılacak", "500 TL"]]);
assert.deepEqual(veresiyeSatirlari({ once: 1, onceEksik: 1, ozet }), [["Veresiye yazılacak", "Bilinmiyor"]]);
const eski = ["Teslim edildi", "Veresiye"];
for (const kurus of [0, -100]) {
  assert.deepEqual(bitenRozetleri(eski, { kurus, eksik: 0 }), ["Teslim edildi", "Veresiyeydi, ödendi"]);
}
for (const borc of [null, { kurus: 0, eksik: 1 }, { kurus: 1, eksik: 0 }]) {
  assert.deepEqual(bitenRozetleri(eski, borc), eski);
}
const satirlar = [1, 1, 2, null, null].map(uretici_id => ({ yer: "Killik", kg: 25, uretici_id }));
assert.deepEqual(yerRaporuHesapla(satirlar), [{ yer: "Killik", musteriSayisi: 4, netKg: 125 }]);
// İlk çizimde kartlar henüz hazır olmasa da kasada aynı adlı müşteriler ayırt edilmeli.
const ortakAdlar = new Set();
const koyler = siraKoyleri([{ id: 1 }, { id: 2 }, { id: 3 }], ["Rıza Taşkın", "RIZA TAŞKIN", "Ali"], ortakAdlar);
assert.deepEqual([...ortakAdlar], ["riza taskin"]);
assert.equal(koyler.size, 0);
hatKilitle(1000);
assert.equal(hatDurumuSimdi(1699).pasif, true);
assert.equal(hatDurumuSimdi(1700).pasif, false);
console.log("PASS YD63 kâtip düzeltmeleri");
