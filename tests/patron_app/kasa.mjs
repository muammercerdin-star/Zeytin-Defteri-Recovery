// T4b ortak kasa testi: tests/sira_web/kasa-ornek.json verisini web'in GERÇEK anahtar.js + kasaHesap.js koduyla işler.
// 1) Sabit sayaçlı IV ile kasa_hareket ve gun_kapanis satırlarını şifreler (rastgelelik yok).
// 2) kasaHesap.js'ten gün toplamları, kategori listesi, devir zinciri, gün sınırları ve süzgeç sonuçlarını üretir.
// Kullanım: node kasa.mjs <anahtar.js> <kasaHesap.js> <kasa-ornek.json> <cikti.json>
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [, , anahtarYolu, hesapYolu, ornekYolu, cikti] = process.argv;
if (!anahtarYolu || !hesapYolu || !ornekYolu || !cikti) {
  console.error("kullanım: node kasa.mjs <anahtar.js> <kasaHesap.js> <kasa-ornek.json> <cikti.json>");
  process.exit(2);
}
const A = await import(pathToFileURL(resolve(anahtarYolu)).href);
const KH = await import(pathToFileURL(resolve(hesapYolu)).href);
const ornek = JSON.parse(readFileSync(ornekYolu, "utf8"));

const sirHex = "0102030405060708090a0b0c0d0e0f1011121314";
const kisaAd = "ortahan";
const sir = Uint8Array.from(Buffer.from(sirHex, "hex"));
const anahtar = await A.veriAnahtari(sir, kisaAd);

let sayac = 0;
function sabitIv() {
  sayac += 1;
  const iv = new Uint8Array(12);
  new DataView(iv.buffer).setUint32(8, sayac);
  return iv;
}

function kurGunler() {
  return ornek.gunler.map((g, gi) => {
    const bazMs = Date.parse(g.gun + "T09:00:00+03:00");
    return {
      ...g,
      zamanMs: bazMs + 1800000,
      satirlar: g.satirlar.map((s, si) => ({
        ...s,
        id: gi * 100 + si + 1,
        zaman: bazMs + si * 300000,
        op_id: "op-" + g.gun + "-" + (si + 1),
        uretici_id: s.kaynak === "CARI" ? 7 : null,
        cari_id: s.kaynak === "CARI" ? 20 + si : null,
        kullanici_adi: "ofis1",
      })),
    };
  });
}

const gunler = kurGunler();
const hamGunler = [];
const acikSatirlarGunler = [];

for (let i = 0; i < gunler.length; i++) {
  const g = gunler[i];
  const hamHareketler = [];
  for (const s of g.satirlar) {
    const icerik = { yon: s.yon, kategori: s.kategori, tutar_kurus: s.tutar_kurus, sekil: s.sekil, aciklama: s.aciklama };
    if (s.iptal_sebep !== undefined) {
      icerik.iptal_sebep = s.iptal_sebep;
    }
    const sifreli = await A.kayitSifrele(anahtar, kisaAd, "kasa_hareket", s.op_id, icerik, sabitIv());
    hamHareketler.push({
      id: s.id,
      zaman: s.zaman,
      gun: g.gun,
      veri_sifreli: sifreli,
      kaynak: s.kaynak,
      cari_id: s.cari_id,
      uretici_id: s.uretici_id,
      sira_id: null,
      iptal: s.iptal,
      surum: 1,
      op_id: s.op_id,
      kullanici_adi: s.kullanici_adi,
    });
  }

  const t = KH.gunToplami(g.satirlar);
  const oncekiZincir = i === 0 ? ornek.acilis_devri_kurus : gunler[i - 1].sayilan_kurus;
  const kpNesne = {
    devir_kurus: oncekiZincir,
    nakit_giris_kurus: t.nakitGiris,
    nakit_cikis_kurus: t.nakitCikis,
    beklenen_kurus: KH.beklenenNakit(oncekiZincir, t),
    sayilan_kurus: g.sayilan_kurus,
    kart_kurus: g.kart_kurus || 0,
    havale_kurus: g.havale_kurus || 0,
    fark_kurus: KH.nakitFarki(g.sayilan_kurus, KH.beklenenNakit(oncekiZincir, t)),
    not: i === gunler.length - 1 ? "50 TL bozuk para eksik" : "",
    acilis: i === 0,
  };
  const kpSifreli = await A.kayitSifrele(anahtar, kisaAd, "gun_kapanis", KH.kapanisOpu(g.gun), kpNesne, sabitIv());
  const kpHam = { gun: g.gun, veri_sifreli: kpSifreli, zaman: g.zamanMs, surum: 1, kullanici_adi: "ofis1" };

  const oncekiKapanis = i === 0 ? [] : [hamGunler[i - 1].kapanis_satir];
  hamGunler.push({
    gun: g.gun,
    ham_kasa: { hareketler: hamHareketler, devam: false, kasa_gunu: g.gun },
    ham_kapanis: { kapanis: kpHam, kasa_gunu: g.gun },
    ham_onceki: { kapanislar: oncekiKapanis, kasa_gunu: g.gun },
    kapanis_satir: kpHam,
    beklenen_toplam: {
      giris: t.giris,
      cikis: t.cikis,
      kategoriler: KH.kategoriListesi(t.kategoriler),
      net: t.net,
      nakit_giris: t.nakitGiris,
      nakit_cikis: t.nakitCikis,
      sayilan: t.sayilan,
      iptal: t.iptal,
      cozulemeyen: t.cozulemeyen,
    },
  });
  acikSatirlarGunler.push({ gun: g.gun, sayilan_kurus: g.sayilan_kurus, satirlar: g.satirlar });
}

const sonHam = hamGunler[hamGunler.length - 1];
const bozukSatir = {
  id: 999,
  zaman: gunler[gunler.length - 1].zamanMs,
  gun: sonHam.gun,
  veri_sifreli: await A.kayitSifrele(anahtar, kisaAd, "kasa_hareket", "op-yanlis-aad", { yon: "G", kategori: "giris", tutar_kurus: 100, sekil: "nakit", aciklama: "x" }, sabitIv()),
  kaynak: "GIRIS",
  cari_id: null,
  uretici_id: null,
  sira_id: null,
  iptal: 0,
  surum: 1,
  op_id: "op-asil",
  kullanici_adi: "ofis1",
};
const bozukKapanis = {
  gun: "2026-12-04",
  veri_sifreli: await A.kayitSifrele(anahtar, kisaAd, "gun_kapanis", "kapanis|2026-12-01", { devir_kurus: 0, sayilan_kurus: 0 }, sabitIv()),
  zaman: gunler[gunler.length - 1].zamanMs,
  surum: 1,
  kullanici_adi: "ofis1",
};

const sz = gunler[gunler.length - 1].satirlar;
const filtreSayilari = {
  hepsi: KH.kasaSuz(sz, "hepsi").length,
  girisler: KH.kasaSuz(sz, "girisler").length,
  masraflar: KH.kasaSuz(sz, "masraflar").length,
  nakit: KH.kasaSuz(sz, "nakit").length,
};

const sonuc = {
  kaynak: "web/sira/yaghane/js/kasaHesap.js + anahtar.js + tests/sira_web/kasa-ornek.json",
  sir_hex: sirHex,
  kisa_ad: kisaAd,
  acilis_devri_kurus: ornek.acilis_devri_kurus,
  gunler: hamGunler,
  beklenen_zincir: KH.devirZinciri(ornek.acilis_devri_kurus, acikSatirlarGunler),
  son_gun_beklenen: ornek.beklenen.son_gun_toplami,
  gun_siniri: ornek.gun_siniri,
  filtre_sayilari: filtreSayilari,
  bozuk_satir: bozukSatir,
  bozuk_kapanis: bozukKapanis,
};
writeFileSync(cikti, JSON.stringify(sonuc, null, 1) + "\n", "utf8");
console.log("kasa örneği: " + hamGunler.length + " gün, son gün net " + sonHam.beklenen_toplam.net + " kuruş");
