// T9 ortak rapor testi: tests/sira_web/rapor-ornek.json verisini web'in GERÇEK anahtar.js + raporHesap.js koduyla
// şifreler ve 7 senaryoda beklenen rapor çıktılarını üretir. RaporModelTest.java aynı şifreli sunucu JSON'larını
// Java'da çözüp RaporModel ile hesaplar ve her alanın birebir eşit olduğunu doğrular.
// Kullanım: node rapor.mjs <anahtar.js> <raporHesap.js> <rapor-ornek.json> <cikti.json>
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [, , anahtarYolu, hesapYolu, ornekYolu, cikti] = process.argv;
if (!anahtarYolu || !hesapYolu || !ornekYolu || !cikti) {
  console.error("kullanım: node rapor.mjs <anahtar.js> <raporHesap.js> <rapor-ornek.json> <cikti.json>");
  process.exit(2);
}

const A = await import(pathToFileURL(resolve(anahtarYolu)).href);
const RH = await import(pathToFileURL(resolve(hesapYolu)).href);
const ornek = JSON.parse(readFileSync(ornekYolu, "utf8"));

const sirHex = "0102030405060708090a0b0c0d0e0f1011121314";
const kisaAd = "ortahan";
const sir = Uint8Array.from(Buffer.from(sirHex, "hex"));
const anahtar = await A.veriAnahtari(sir, kisaAd);

let ivSayac = 0;
function sabitIv() {
  ivSayac += 1;
  const iv = new Uint8Array(12);
  new DataView(iv.buffer).setUint32(8, ivSayac);
  return iv;
}

function zamanMs(deger) {
  return typeof deger === "string" ? Date.parse(deger) : Number(deger);
}

// Şifreli kasa, cari ve personel sunucu yanıtlarını üret (sabit IV + bozuk 1 kasa ve 1 cari satırı dahil)
const hamKasa = [];
const acikKasa = [];
for (const s of ornek.kasa_satirlari) {
  const opId = "op-rk-" + s.id;
  const z = zamanMs(s.zaman);
  const icerik = {
    yon: s.yon,
    kategori: s.kategori,
    tutar_kurus: s.tutar_kurus,
    sekil: s.sekil,
    aciklama: s.aciklama,
  };
  const veri = await A.kayitSifrele(anahtar, kisaAd, "kasa_hareket", opId, icerik, sabitIv());
  hamKasa.push({
    id: s.id,
    zaman: z,
    gun: s.gun,
    kaynak: s.kaynak,
    iptal: s.iptal,
    op_id: opId,
    veri_sifreli: veri,
  });
  acikKasa.push({ ...s, zaman: z });
}
// Çözülemeyen bozuk kasa satırı (yanlış AAD ile şifrelenmiş)
{
  const opId = "op-rk-bozuk";
  const bozukVeri = await A.kayitSifrele(anahtar, kisaAd, "kasa_hareket", "baska-op", { yon: "G", kategori: "giris", tutar_kurus: 100, sekil: "nakit" }, sabitIv());
  const z = zamanMs("2026-12-08T13:00:00+03:00");
  hamKasa.push({
    id: 901,
    zaman: z,
    gun: "2026-12-08",
    kaynak: "GIRIS",
    iptal: 0,
    op_id: opId,
    veri_sifreli: bozukVeri,
  });
  acikKasa.push({ id: 901, gun: "2026-12-08", zaman: z, kaynak: "GIRIS", iptal: 0, cozulemedi: true });
}

const hamCari = [];
const acikCari = [];
for (const h of ornek.cari_satirlari) {
  const opId = "op-rc-" + h.id;
  const z = zamanMs(h.zaman);
  const icerik = {
    yon: h.yon,
    tur: h.tur,
    tutar_kurus: h.tutar_kurus,
  };
  if (h.kilo_duzeltme) {
    icerik.kilo_duzeltme = true;
  }
  const veri = await A.kayitSifrele(anahtar, kisaAd, "cari_hareket", opId, icerik, sabitIv());
  const hamSatir = {
    id: h.id,
    zaman: z,
    silindi: h.silindi,
    op_id: opId,
    veri_sifreli: veri,
  };
  if (h.sira_id !== undefined) {
    hamSatir.sira_id = h.sira_id;
  }
  if (h.ters_id !== undefined) {
    hamSatir.ters_id = h.ters_id;
  }
  hamCari.push(hamSatir);
  acikCari.push({ ...h, zaman: z });
}
// Çözülemeyen bozuk cari satırı
{
  const opId = "op-rc-bozuk";
  const bozukVeri = await A.kayitSifrele(anahtar, kisaAd, "cari_hareket", "yanlis-op", { yon: "B", tur: "SIKIM", tutar_kurus: 500 }, sabitIv());
  const z = zamanMs("2026-12-08T14:00:00+03:00");
  hamCari.push({
    id: 902,
    zaman: z,
    silindi: 0,
    op_id: opId,
    veri_sifreli: bozukVeri,
  });
  acikCari.push({ id: 902, zaman: z, silindi: 0, cozulemedi: true });
}

const hamPersonel = [];
const acikPersonel = [];
for (const p of ornek.personel_odemeler) {
  const opId = "op-rp-" + p.id;
  const z = zamanMs(p.zaman);
  const veri = await A.kayitSifrele(anahtar, kisaAd, "personel_odeme", opId, { tutar_kurus: p.tutar_kurus }, sabitIv());
  hamPersonel.push({
    id: p.id,
    gun: p.gun,
    zaman: z,
    iptal: p.iptal,
    op_id: opId,
    veri_sifreli: veri,
  });
  acikPersonel.push({ ...p, zaman: z });
}

const hamDepoHareketler = ornek.depo_hareketler.map((h) => ({
  ...h,
  zaman: zamanMs(h.zaman),
}));

const senaryoTanimlari = [
  { ad: "gun_litre_0500", donem: "gun", bugun: ornek.bugun, gunBaslangic: "05:00", yagBirimi: "litre", paraAcik: true, stokAcik: true, personelAcik: true },
  { ad: "dun_litre_0500", donem: "dun", bugun: ornek.bugun, gunBaslangic: "05:00", yagBirimi: "litre", paraAcik: true, stokAcik: true, personelAcik: true },
  { ad: "hafta_litre_0500", donem: "hafta", bugun: ornek.bugun, gunBaslangic: "05:00", yagBirimi: "litre", paraAcik: true, stokAcik: true, personelAcik: true },
  { ad: "buay_litre_0500", donem: "buay", bugun: ornek.bugun, gunBaslangic: "05:00", yagBirimi: "litre", paraAcik: true, stokAcik: true, personelAcik: true },
  { ad: "gecenay_litre_0500", donem: "gecenay", bugun: ornek.bugun, gunBaslangic: "05:00", yagBirimi: "litre", paraAcik: true, stokAcik: true, personelAcik: true },
  { ad: "ay_litre_0500", donem: "ay", bugun: ornek.bugun, gunBaslangic: "05:00", yagBirimi: "litre", paraAcik: true, stokAcik: true, personelAcik: true },
  { ad: "sezon_litre_0500", donem: "sezon", bugun: ornek.bugun, gunBaslangic: "05:00", yagBirimi: "litre", paraAcik: true, stokAcik: true, personelAcik: true },
  { ad: "gun_kg_0630", donem: "gun", bugun: ornek.bugun, gunBaslangic: "06:30", yagBirimi: "kg", paraAcik: true, stokAcik: true, personelAcik: false },
  { ad: "bos_donem", donem: "gun", bugun: "2025-05-10", gunBaslangic: "05:00", yagBirimi: "litre", paraAcik: true, stokAcik: true, personelAcik: false },
  { ad: "ocak_sezon_gecisi", donem: "sezon", bugun: "2027-01-15", gunBaslangic: "05:00", yagBirimi: "litre", paraAcik: false, stokAcik: false, personelAcik: false },
];

const senaryolar = [];
for (const s of senaryoTanimlari) {
  const ar = RH.donemAraligi(s.bugun, s.donem);
  const beklenen = RH.raporHesapla({
    donem: s.donem,
    bugun: s.bugun,
    bas: ar.bas,
    son: ar.son,
    gunBaslangic: s.gunBaslangic,
    yagBirimi: s.yagBirimi,
    raporGunler: ornek.rapor_gunler,
    paraAcik: s.paraAcik,
    kasaSatirlari: acikKasa,
    cariSatirlari: acikCari,
    stokAcik: s.stokAcik,
    depoHareketler: hamDepoHareketler,
    tanklar: ornek.tanklar,
    pirinaGunler: ornek.pirina_gunler,
    personelAcik: s.personelAcik,
    personelOdemeler: acikPersonel,
  });

  const hamRapor = {
    bas: ar.bas,
    son: ar.son,
    bugun: s.bugun,
    gun_baslangic: s.gunBaslangic,
    yag_birimi: s.yagBirimi,
    kasa_acik: s.paraAcik,
    kasa_defteri: s.paraAcik,
    stok_acik: s.stokAcik,
    gunler: ornek.rapor_gunler.filter((g) => g.gun >= ar.bas && g.gun <= ar.son),
  };

  senaryolar.push({
    ad: s.ad,
    donem: s.donem,
    para_acik: s.paraAcik,
    stok_acik: s.stokAcik,
    personel_acik: s.personelAcik,
    ham_rapor: hamRapor,
    beklenen,
    bicimler: {
      islenen_kg: RH.kgYaz(beklenen.isletme.islenenKg),
      cikan_yag: RH.yagYaz(beklenen.isletme.yag, beklenen.yagBirimi),
      randiman: RH.randimanYaz(beklenen.isletme.ortalamaRandiman, beklenen.yagBirimi),
      bekleme: RH.beklemeYaz(beklenen.isletme.ortalamaBeklemeDk),
      kasa_net: beklenen.para ? RH.isaretliTlYaz(beklenen.para.netKurus) : null,
      veresiye: beklenen.para ? RH.isaretliTlYaz(beklenen.para.veresiyeDegisimi) : null,
    },
  });
}

const sinirTestleri = [
  {
    ms: Date.parse("2026-12-08T04:59:59+03:00"),
    baslangic: "05:00",
    gun: RH.yaghaneGunu(Date.parse("2026-12-08T04:59:59+03:00"), "05:00"),
  },
  {
    ms: Date.parse("2026-12-08T05:00:00+03:00"),
    baslangic: "05:00",
    gun: RH.yaghaneGunu(Date.parse("2026-12-08T05:00:00+03:00"), "05:00"),
  },
  {
    ms: Date.parse("2026-12-08T06:29:59+03:00"),
    baslangic: "06:30",
    gun: RH.yaghaneGunu(Date.parse("2026-12-08T06:29:59+03:00"), "06:30"),
  },
  {
    ms: Date.parse("2026-12-08T06:30:00+03:00"),
    baslangic: "06:30",
    gun: RH.yaghaneGunu(Date.parse("2026-12-08T06:30:00+03:00"), "06:30"),
  },
];

// YD42 İş 5: web DONEMLER (ozel hariç) düğme yazıları ve ayın 1'i / yılbaşı / Şubat aralık testleri.
const webDonemler = RH.DONEMLER.filter((d) => d.id !== "ozel");
const aralikGunleri = ["2026-12-01", "2027-01-01", "2027-03-01", "2028-03-01", ornek.bugun];
const aralikTestleri = [];
for (const bugun of aralikGunleri) {
  for (const d of webDonemler) {
    aralikTestleri.push({ bugun, donem: d.id, aralik: RH.donemAraligi(bugun, d.id) });
  }
}

const sonuc = {
  sir_hex: sirHex,
  kisa_ad: kisaAd,
  ham_kasa: { hareketler: hamKasa, devam: false },
  ham_cari: { hareketler: hamCari, devam: false },
  ham_depo: { tanklar: ornek.tanklar, hareketler: hamDepoHareketler },
  ham_pirina: { gunler: ornek.pirina_gunler },
  ham_personel: { odemeler: hamPersonel },
  donemler: webDonemler,
  aralik_testleri: aralikTestleri,
  senaryolar,
  sinir_testleri: sinirTestleri,
};

writeFileSync(cikti, JSON.stringify(sonuc, null, 2), "utf8");
