import assert from "node:assert/strict";
import "./teslim_dom.mjs";
import { teslimGeriSorusu } from "../../web/sira/yaghane/js/cari.js";
import { makbuzSatirlari } from "../../web/sira/yaghane/js/fis.js";
import { kontrolSeridi } from "../../web/sira/yaghane/js/v6ParaHesap.js";
import { acilisDevriKarti, hizliMasraf, kasaDefteriYardimi } from "../../web/sira/yaghane/js/kasaDefteri.js";

const odeme = { okunabilir: true, alinanKurus: 320000, sonradanKurus: 90000 };
assert.equal(teslimGeriSorusu(odeme), "3.200 TL nakit kasadan çıkacak. Geri alınsın mı?");
assert.equal(teslimGeriSorusu({ ...odeme, okunabilir: false }), "Teslim geri alınsın mı?");
const makbuz = makbuzSatirlari({
  fabrika: "Fabrika", ad: "Üretici", zaman: 1798000000000,
  kurus: 320000, sekil: "Kart", bakiye: 25000,
}).map(s => s.metin);
assert.ok(makbuz.includes("Alınan: 3.200 TL"));
assert.ok(makbuz.includes("Ödeme şekli: Kart"));
assert.ok(makbuz.includes("Kalan borç: 250 TL"));
const sira = kontrolSeridi({ sira: [{ durum: "sirada" }, { durum: "bitti" }] }).find(o => o.id === "sira");
assert.equal(sira.metin, "Sırada bekleyen: 1 kişi");
assert.ok(sira.uyari);
let mesaj;
kasaDefteriYardimi({ mesaj: m => {
  mesaj = m;
} });
const form = hizliMasraf("2026-12-25").bul("kasa-masraf-kaydet").parentNode;
await form.submit({ preventDefault() {} });
assert.equal(mesaj, "Önce masraf türünü seçin.");
const gun = "2026-12-25";
const acilis = { gun, zaman: 1798000000000, devir_kurus: 250000 };
const kutu = acilisDevriKarti({ acilis, kapanis: {} }, gun, true);
assert.match(kutu.textContent, /Dünden kalan: 2.500 TL · Düzelt/);
const kaydet = kutu.bul("kasa-acilis-kaydet");
assert.equal(kaydet.textContent, "Devri kaydet");
assert.ok(kaydet.parentNode.classList.contains("gizli"));
kutu.cocuklar[0].cocuklar[1].click();
assert.ok(!kaydet.parentNode.classList.contains("gizli"));
