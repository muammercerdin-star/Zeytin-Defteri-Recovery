import assert from "node:assert/strict";
import { bidonBilgisi, odemeUyarisi, teslimKartSecimi } from "../../web/sira/yaghane/js/kasa.js";
import { yesilBidonSorusu, yesilFabrikaSinirla } from "../../web/sira/yaghane/js/yagciHesap.js";
import { teslimKisaSonuc } from "../../web/sira/yaghane/js/ortak.js";

let n = 0;
function esit(a, b) {
  assert.deepEqual(a, b);
  n++;
}

const uyari = (alinan, veresiye = 0) => odemeUyarisi({ toplam: 420000, alinan, veresiye });
esit(uyari(0), "4.200 TL için ödeme türünü seçin.");
esit(uyari(300000, 40000), "800 TL kaldı. Ödeme girin ya da veresiye yazın.");
esit(uyari(430000), "100 TL fazla girdiniz.");

const dolum = { dolu_adet: 4, yarim_lt: 12, teneke16_adet: 2, bidon5_adet: 1, fark_onaylandi: 1 };
const s = { bidon_adet: 3, dolum };
esit(bidonBilgisi({}).uyari, "Yağcı bidon girmemiş, müşteriye sorun.");
esit(bidonBilgisi({ dolum }).satirlar[0], "Müşteri getirdi · yazılmamış");
esit(bidonBilgisi({ dolum }).uyari, "");
esit(bidonBilgisi(s).uyari, "2 bidon fazla dolmuş. Fabrikadan mı verildi?");
esit(bidonBilgisi(s).satirlar, ["Müşteri getirdi · 3", "Dolan yeşil bidon · 5", "Fabrikadan aldı · 0 · 0 TL", "12 lt yarım", "2 × 16 lt teneke", "1 × 5 lt bidon", "Tank farkı onaylı"]);
dolum.yarim_lt = 0;
esit(bidonBilgisi(s).satirlar[1], "Dolan yeşil bidon · 4");
esit(bidonBilgisi({ ...s, bidon_adet: 4 }).uyari, "");
dolum.yesil_fabrika_adet = 2;
esit(bidonBilgisi(s).uyari, "");
esit(bidonBilgisi(s, 25000).satirlar[2], "Fabrikadan aldı · 2 · 500 TL");
esit(bidonBilgisi(s, null).satirlar[2], "Fabrikadan aldı · 2 · tutar girin");

const soru = (ek) => yesilBidonSorusu({ doluAdet: 4, yarimLt: 1, bidonYesil: true, ...ek });
esit(soru().metin, "5 bidon doldu. Kaçı fabrikadan?");
esit(soru().cevapBekliyor, true);
esit(soru({ reddedildi: true }).cevapBekliyor, false);
esit(soru({ fabrikaAdet: 2 }).cevapBekliyor, false);
esit(soru({ getirilenAdet: 3 }).fark, 2);
esit(soru({ bidonYesil: false }).goster, false);
esit(soru({ doluAdet: 0, yarimLt: 0 }).goster, false);
esit(yesilFabrikaSinirla(9, 4, 1), 5);

const ad = "Muammer Çerdin";
const u = { id: 5, ad };
const sec = (liste, isim = ad, id = null, hazir = true) => teslimKartSecimi(liste, isim, id, hazir);
esit(sec([]), { otomatik: true });
esit(sec([u], "muammer cerdin"), { oneri: u });
esit(sec([u, { ...u, id: 6 }]), {});
esit(sec([{ ad: ad + " Ali" }]), {});
esit(sec([{ ad: "Muammer" }]), {});
esit(sec([], ""), {});
esit(sec([], ad, 7), {});
esit(sec([], ad, null, false), {});
esit(sec([u, { cozulemedi: true }]), { oneri: u });
esit(sec([{ cozulemedi: true }]), {});
// YD50: okunamayan eski kart, okunan kart varken yeni müşteriyi durdurmaz; benzer ad yine sorar.
esit(sec([{ ad: "Ayşe Kaya" }, { cozulemedi: true }, { ad: "" }]), { otomatik: true });
esit(sec([{ ad: ad + " Ali" }, { cozulemedi: true }]), {});
esit(sec([u], ad, 5), { oneri: u });
const is = { kg: 400, yag_kg: 80, ucret_kg: 4, hak_yag: 8 };
esit(teslimKisaSonuc(is), "80 lt · 1.600 TL");
esit(teslimKisaSonuc(is, "kg", true), "80 kg");
esit(teslimKisaSonuc({}), "yağ yazılmadı");

// Gerçek teslim kodu, bellek içi belge ve denetimli ağ yanıtları.
import "./teslim_dom.mjs";
import * as kasa from "../../web/sira/yaghane/js/kasa.js";
const anahtar = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
const kartlar = [];
const kartPost = [];
const teslimPost = [];
const mesajlar = [];
const cevap = (body, status = 200) => ({
  status,
  ok: status < 400,
  headers: { get: () => null },
  text: async () => JSON.stringify(body),
});
globalThis.window = { location: { hash: "#teslim/7" } };
globalThis.fetch = async (url, init) => {
  if (init.method === "GET") {
    return cevap(url.endsWith("/uretici") ? { ureticiler: kartlar } : { hareketler: [] });
  }
  const veri = JSON.parse(init.body);
  if (url.endsWith("/uretici")) {
    kartPost.push(veri);
    if (kartPost.length === 1) {
      throw new Error("Zaman aşımı");
    }
    const uretici = { ...veri, id: 17 };
    kartlar.push(uretici);
    return cevap({ uretici }, 201);
  }
  assert.equal(url, "/api/yaghane/sira/7/teslim");
  teslimPost.push(veri);
  return teslimPost.length === 1 ? cevap({ mesaj: "Yeniden deneyin" }, 409) : cevap({ teslim: Date.now() });
};
kasa.kasaYardimi({
  anahtarlar: () => ({ veri: anahtar }),
  adOf: async () => ad,
  mesaj: (m) => mesajlar.push(m),
});
const satir = { ...is, id: 7, sira_no: 3, kod: "1234", durum: "bitti", bitis: Date.now(), kap: "kasa", kasa: 12 };
const veri = { ayar: { kasa_acik: 1 }, yaghane: { kisa_ad: "f" }, sira: [satir] };
kasa.kasaVerisi(veri, "tamam");
const kap = kasa.kasaKabi("teslim-et");
const ac = async () => {
  await kasa.kasaSayfa("teslim-et", 7);
  await new Promise((r) => setImmediate(r));
};
await ac();
esit(kap.bul("teslim-uretici-ara"), null);
esit(kap.textContent.includes("kartı teslimde açılacak"), true);
await kasa.kasaSayfa("teslim", null);
esit(kartPost.length, 0);
veri.cevrimdisi = true;
await ac();
kap.bul("teslim-tamami-nakit").click();
esit(kap.bul("teslim-fissiz").disabled, true);
esit(kap.textContent.includes("internet gerekir"), true);
veri.cevrimdisi = false;
kap.bul("teslim-tamami-nakit").click();
const b = kap.bul("teslim-fissiz");
esit(b.disabled, false);
const ilk = b.click();
esit(kap.bul("teslim-fissiz").disabled, true);
await b.click();
await ilk;
esit(kartPost.length, 1);
esit(teslimPost.length, 0);
esit(mesajlar.at(-1).includes("Teslim başlatılmadı"), true);
await kap.bul("teslim-fissiz").click();
esit(kartPost[0].op_id, kartPost[1].op_id);
esit(kap.bul("teslim-uretici").textContent.includes(ad), true);
esit(teslimPost[0].uretici_id, 17);
await kap.bul("teslim-fissiz").click();
esit(kartlar.length, 1);
esit(teslimPost[0].op_id, teslimPost[1].op_id);
esit(teslimPost[0].hareketler.map((h) => h.op_id), teslimPost[1].hareketler.map((h) => h.op_id));
esit(JSON.stringify([kartPost, teslimPost]).includes(ad), false);
esit(window.location.hash, "#teslim");
console.log("PASS " + n + "/" + n + " YD48 teslim");
