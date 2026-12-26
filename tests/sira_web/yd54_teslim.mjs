import assert from "node:assert/strict";
import "./teslim_dom.mjs";
globalThis.matchMedia = () => ({ matches: true });
const kasa = await import("../../web/sira/yaghane/js/kasa.js");
const anahtar = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
globalThis.window = { location: { hash: "#teslim/7" } };
globalThis.fetch = async () => ({
  status: 200,
  ok: true,
  headers: { get: () => null },
  text: async () => JSON.stringify({ ureticiler: [], hareketler: [] }),
});
kasa.kasaYardimi({
  anahtarlar: () => ({ veri: anahtar }),
  adOf: async () => "Deneme",
});
const satir = {
  id: 7, sira_no: 3, kod: "1234", durum: "bitti", bitis: Date.now(),
  kg: 800, yag_kg: 270, hak_yag: 27, ucret_kg: 4, bidon_adet: 2,
};
const ayar = { kasa_acik: 1, bidon_yesil_kurus: 25000 };
kasa.kasaVerisi({ ayar, yaghane: { kisa_ad: "f" }, sira: [satir] }, "tamam");
const kap = kasa.kasaKabi("teslim-et");
await kasa.kasaSayfa("teslim-et", 7);
await new Promise(r => setImmediate(r));
assert.match(kap.textContent, /Müşteri 2 bidon getirdi. Yağcı dolanı girmemiş/);
const nakit = kap.bul("teslim-tamami-nakit");
assert.ok(nakit.parentNode.parentNode.parentNode.classList.contains("panel-hesap-govde"));
nakit.click();
assert.equal(nakit.getAttribute("aria-pressed"), "true");
const bidon = kap.bul("teslim-yesil-bidon");
bidon.value = "1";
bidon.input();
assert.equal(kap.bul("teslim-tamami-nakit"), nakit);
assert.equal(nakit.getAttribute("aria-pressed"), "false");
assert.equal(kap.bul("teslim-nakit").value, "3.200");
assert.match(kap.textContent, /250 TL kaldı/);
function tara(e) {
  return [e, ...(e.cocuklar || []).flatMap(tara)];
}
const sec = tur => tara(kap).find(e => e.type === "radio" && e.value === tur).change();
sec("yag");
assert.match(kap.textContent, /Teslim 243 ltçıkan 270 − hak 27/);
sec("karisik");
assert.match(kap.textContent, /Toplam—/);
assert.match(kap.bul("teslim-litre-uyari").textContent, /Karışıkta/);
const litre = kap.bul("teslim-karisik-lt");
litre.value = "28";
litre.input();
assert.match(kap.textContent, /Toplam—/);
