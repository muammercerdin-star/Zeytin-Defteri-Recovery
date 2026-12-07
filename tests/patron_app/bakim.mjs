// T13 JS -> Java ortak bakım testi: web'in gerçek anahtar.js koduyla "bakim_kayit" tablosu için şifreli
// /api/yaghane/bakim cevabı üretir; BakimModel.java bunu çözer ve her alanın eşleştiğini doğrular.
// Kullanım: node bakim.mjs <anahtar.js> <çıktı.json>
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [, , anahtarYolu, cikti] = process.argv;
if (!anahtarYolu || !cikti) {
  console.error("kullanım: node bakim.mjs <anahtar.js> <çıktı.json>");
  process.exit(2);
}
const A = await import(pathToFileURL(resolve(anahtarYolu)).href);
const sir = Uint8Array.from({ length: 20 }, (_, i) => i + 31);
const sirHex = Buffer.from(sir).toString("hex");
const kisaAd = "ortahan";
const anahtar = await A.veriAnahtari(sir, kisaAd);

let ivSayac = 0;
function sabitIv() {
  ivSayac++;
  const b = new Uint8Array(12);
  new DataView(b.buffer).setUint32(8, ivSayac);
  return b;
}

const k1 = {
  yapilan_is: "Ana rulman değişti",
  degisen_parca: "SKF 6312 rulman",
  usta_adi: "Hasan Usta",
  tutar_kurus: 145050,
  not: "Yağlandı ve test edildi",
};
const k2 = {
  yapilan_is: "Elek temizliği ve gres",
  degisen_parca: null,
  usta_adi: "Fabrika ekibi",
  tutar_kurus: null,
  not: null,
  iptal_sebep: "Yanlış makineye açılmış",
};

const veri = {
  bakim_acik: true,
  hat_calisma_saat: 482.5,
  makineler: [
    {
      id: 1,
      ad: "Dekantör 1",
      tur: "DEKANTOR",
      periyot_saat: 500,
      sayac_baz_saat: 480,
      son_bakim_saat: 0,
      guncel_saat: 480,
      kalan_saat: 20,
      doluluk_yuzde: 96,
      uyari: true,
      aktif: 1,
      surum: 2,
    },
    {
      id: 2,
      ad: "Kırıcı",
      tur: "KIRICI",
      periyot_saat: 300,
      sayac_baz_saat: 250,
      son_bakim_saat: 0,
      guncel_saat: 250,
      kalan_saat: 50,
      doluluk_yuzde: 83,
      uyari: false,
      aktif: 1,
      surum: 1,
    },
  ],
  kayitlar: [
    {
      id: 11,
      makine_id: 1,
      makine_ad: "Dekantör 1",
      tur: "ARIZA",
      durus_dk: 95,
      op_id: "op-bakim-java-1",
      zaman: 1764928800000,
      iptal: 0,
      kasa_op_id: "op-kasa-java-1",
      veri_sifreli: await A.kayitSifrele(anahtar, kisaAd, "bakim_kayit", "op-bakim-java-1", k1, sabitIv()),
    },
    {
      id: 10,
      makine_id: 2,
      makine_ad: "Kırıcı",
      tur: "PERIYODIK",
      durus_dk: 30,
      op_id: "op-bakim-java-2",
      zaman: 1764920000000,
      iptal: 1,
      kasa_op_id: null,
      veri_sifreli: await A.kayitSifrele(anahtar, kisaAd, "bakim_kayit", "op-bakim-java-2", k2, sabitIv()),
    },
    {
      id: 9,
      makine_id: 2,
      makine_ad: "Kırıcı",
      tur: "PARCA",
      durus_dk: 0,
      op_id: "op-bakim-java-3",
      zaman: 1764910000000,
      iptal: 0,
      kasa_op_id: null,
      veri_sifreli: await A.kayitSifrele(anahtar, kisaAd, "bakim_kayit", "baska-op-aad", k1, sabitIv()),
    },
  ],
};

writeFileSync(cikti, JSON.stringify({ sir_hex: sirHex, kisa_ad: kisaAd, json: veri, beklenen: { k1, k2 } }));
