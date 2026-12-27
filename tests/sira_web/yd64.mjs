import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "./teslim_dom.mjs";
import { islemlerKarti } from "../../web/sira/yaghane/js/kasa.js";
import { hatKilitle, hatDurumuSimdi, okumaBasarili } from "../../web/sira/yaghane/js/tazelik.js";

const zamanlayicilar = [];
const asil = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms) => zamanlayicilar.push({ fn, ms });
try {
  const kart = islemlerKarti({ tahsilat: true }, {}, { bakiye: 160000 }, []);
  const kaydet = kart.bul("tahsilat-kaydet");
  const tutar = kart.bul("tahsilat-tutar");
  const form = kaydet.parentNode;
  assert.equal(kaydet.disabled, true);
  for (const submitter of [kaydet, undefined]) {
    await form.submit({ submitter, preventDefault() {} });
  }
  tutar.input();
  assert.equal(kaydet.disabled, true);
  const kilit = zamanlayicilar.pop();
  assert.equal(kilit.ms, 700);
  tutar.value = "0";
  kilit.fn();
  assert.equal(kaydet.disabled, true);
  tutar.value = "1600";
  tutar.input();
  assert.equal(kaydet.disabled, false);
  const ikinci = islemlerKarti({ tahsilat: true }, {}, { bakiye: 160000 }, []);
  zamanlayicilar.pop().fn();
  assert.equal(ikinci.bul("tahsilat-kaydet").disabled, false);

  okumaBasarili(10000);
  hatKilitle(10000);
  assert.equal(hatDurumuSimdi(10699).pasif, true);
  assert.equal(hatDurumuSimdi(10700).pasif, false);
  assert.equal(zamanlayicilar.pop().ms, 750);
} finally {
  globalThis.setTimeout = asil;
}
for (const ad of ["rapor", "raporHesap", "raporPanel"]) {
  const kaynak = readFileSync(new URL("../../web/sira/yaghane/js/" + ad + ".js", import.meta.url), "utf8");
  assert.match(kaynak, /"Gelen iş"/);
  assert.doesNotMatch(kaynak, /Gelen müşteri/);
  if (ad === "raporPanel") {
    assert.match(kaynak, /"Köy \/ Mevki", "Müşteri"/);
  }
}
console.log("PASS YD64 tahsilat, hat kilidi ve rapor adları");
