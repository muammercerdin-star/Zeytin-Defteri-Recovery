// YD50 — TEST70 raporundaki düzeltmeler: stok uyarısı, taşan yarım litre, kritik stok sayısı, Tamamı kart, fiyat izi.
import assert from "node:assert/strict";
import { kapStokMetni } from "../../web/sira/yaghane/js/stok.js";
import { kirilimHesapla } from "../../web/sira/yaghane/js/yagciHesap.js";
import { ambalajKartlari } from "../../web/sira/yaghane/js/v6ParaHesap.js";
import { tamamiOdeme } from "../../web/sira/yaghane/js/cari.js";
import { ayarDegisikligiMetni } from "../../web/sira/yaghane/js/izHesap.js";

const stok = {
  BIDON_YESIL: { giris: 5, cikis: 4, mevcut: 1, esik: 0, uyari: false },
  K7: { giris: 0, cikis: 3, mevcut: -3, esik: 0, uyari: false },
  K8: { giris: 2, cikis: 2, mevcut: 0, esik: 5, uyari: true },
  K9: { giris: 0, cikis: 0, mevcut: 0, esik: 5, uyari: false },
};
const yesil = { id: 3, eski_tur: "BIDON_YESIL" };
assert.equal(kapStokMetni(stok, yesil, "2"), "Stokta 1 adet görünüyor. Adedi kontrol edin.");
assert.equal(kapStokMetni(stok, yesil, 1), "");
assert.equal(kapStokMetni(stok, { id: 8 }, 1), "Stokta görünmüyor. Adedi kontrol edin.");
assert.equal(kapStokMetni(stok, { id: 7 }, 1), "Bu bidonun alımı girilmemiş, stok eksiye düşer.", "YD58: alımı girilmemiş türde uyarı");
assert.equal(kapStokMetni(stok, { id: 7 }, 0), "", "satış yoksa uyarı yok");
assert.equal(kapStokMetni(undefined, yesil, 2), "", "stok okunamadıysa uyarı yok");

const kap = (yarim_lt) => ({ ad: "Kap", litre: 20, dolu: 2, yarim_lt, fabrika: 0 });
const tasan = kirilimHesapla({ tankLt: 65, bidonlar: [kap(25)], zeytinKg: 300 });
assert.equal(tasan.tutar, false, "toplam tutsa da 20 lt kaba 25 lt yazılamaz");
assert.equal(tasan.ozetMetni, "Kap 20 lt alır; yarımına 25 lt yazılamaz.");
assert.equal(kirilimHesapla({ tankLt: 55, bidonlar: [kap(15)], zeytinKg: 300 }).tutar, true);

const bidonlar = [{ id: 8, ad: "Mavi", litre: 30 }, { id: 9, ad: "Kap", litre: 20 }];
const k = ambalajKartlari({ stok, hareketler: [], bidonlar }, {});
assert.ok(k.kartlar.find((x) => x.id === "amb-kritik").deger.startsWith("1 "), "kritik sayısı menüyle aynı");
assert.equal(k.rozetler.find((r) => r.tur === "K9").durum.ad, "Alım girilmedi", "hiç alınıp satılmamış kap tükendi sayılmaz");

assert.deepEqual(tamamiOdeme(270000, "kart"), { nakit: 0, kart: 270000, havale: 0, veresiye: 0 });
assert.equal(ayarDegisikligiMetni({ islem: "kap_fiyat", eski: 40000, yeni: 45000 }), "Kap fiyatı: 400 TL → 450 TL");
console.log("PASS YD50 düzeltmeler");
