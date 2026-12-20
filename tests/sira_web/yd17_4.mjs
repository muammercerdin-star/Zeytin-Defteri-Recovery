// YD17.4 web testleri (P1..P7).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const js = join(root, "web/sira/yaghane/js");

const O = await import(join(js, "ortak.js"));
const Z = await import(join(js, "ozet.js"));
const V6 = await import(join(js, "v6Hesap.js"));
const VP = await import(join(js, "v6ParaHesap.js"));
const RH = await import(join(js, "raporHesap.js"));
const C = await import(join(js, "cari.js"));
const YH = await import(join(js, "yagciHesap.js"));

let n = 0;
let bad = 0;
function check(ok, m) {
  n++;
  if (!ok) {
    bad++;
    console.log("FAIL " + m);
  }
}
function esit(a, b, m) {
  check(JSON.stringify(a) === JSON.stringify(b), m + ": " + JSON.stringify(a) + " beklenen " + JSON.stringify(b));
}

// ===================================================================== P1: Tek ortak randıman fonksiyonu ve tüm ekranlar
{
  // 13 Aralık: 7.251 kg toplam zeytin (780 kg yağlı / 150 lt yağ + 6.471 kg yağı yazılmamış 3 kayıt)
  const aralik13 = [
    { id: 1, durum: "bitti", gun: "2026-12-13", kg: 780, yag_kg: 150 },
    { id: 2, durum: "bitti", gun: "2026-12-13", kg: 3000, yag_kg: null },
    { id: 3, durum: "bitti", gun: "2026-12-13", kg: 2000, yag_kg: undefined },
    { id: 4, durum: "bitti", gun: "2026-12-13", kg: 1471, yag_kg: 0 },
  ];
  const r13 = O.randimanHesapla(aralik13, { ondalik: 2 });
  esit([r13.toplamKg, r13.yagliKg, r13.yag, r13.deger, r13.yagsiz], [7251, 780, 150, 5.2, 3], "P1: 13 Aralık tek ortak hesap");
  esit(O.yagsizNotu(r13.yagsiz), "yağı yazılmamış 3 kayıt", "P1: yagsizNotu 3 kayıt");
  esit(O.yagsizNotu(0), "", "P1: yagsizNotu 0 boş");

  // 14 Aralık: 12.836 kg toplam zeytin (6.872 kg yağlı / 1.660 lt yağ + 5.964 kg yağı yazılmamış 2 kayıt)
  const aralik14 = [
    { id: 5, durum: "bitti", gun: "2026-12-14", kg: 6872, yag_kg: 1660 },
    { id: 6, durum: "bitti", gun: "2026-12-14", kg: 3500, yag_kg: null },
    { id: 7, durum: "bitti", gun: "2026-12-14", kg: 2464, yag_kg: 0 },
  ];
  const r14 = O.randimanHesapla(aralik14, { ondalik: 2 });
  esit([r14.toplamKg, r14.yagliKg, r14.yag, r14.deger, r14.yagsiz], [12836, 6872, 1660, 4.14, 2], "P1: 14 Aralık tek ortak hesap");

  // Gün toplam satırları (rapor ve haftalık grafik)
  const raporGunler = [
    { gun: "2026-12-13", ozet: false, gelen: 4, iptal: 0, gelen_kg: 7251, islenen: 4, islenen_kg: 7251, yag_kg: 150, yagli_kg: 780, yagsiz: 3, baslayan: 4, bekleme_ms: 0 },
    { gun: "2026-12-14", ozet: false, gelen: 3, iptal: 0, gelen_kg: 12836, islenen: 3, islenen_kg: 12836, yag_kg: 1660, yagli_kg: 6872, yagsiz: 2, baslayan: 3, bekleme_ms: 0 },
  ];

  // 1) Raporlar (raporHesap)
  const rap = RH.raporHesapla({
    donem: "sezon",
    bugun: "2026-12-14",
    yagBirimi: "litre",
    raporGunler,
  });
  esit(rap.isletme.islenenKg, 20087, "P1 Raporlar: toplam işlenen kilo korunur");
  esit(rap.isletme.yag, 1810, "P1 Raporlar: toplam yağ");
  esit(rap.isletme.ortalamaRandiman, 4.23, "P1 Raporlar: sezon randımanı yalnız yağlı kayıtlardan (7652/1810=4,23)");
  esit(rap.isletme.yagsizSayisi, 5, "P1 Raporlar: yağı yazılmamış 5 kayıt");
  const g13r = rap.isletme.gunler.find((g) => g.gun === "2026-12-13");
  const g14r = rap.isletme.gunler.find((g) => g.gun === "2026-12-14");
  esit([g13r.randiman, g13r.yagsiz], [5.2, 3], "P1 Raporlar: 13 Aralık 5,20 + 3 yağsız");
  esit([g14r.randiman, g14r.yagsiz], [4.14, 2], "P1 Raporlar: 14 Aralık 4,14 + 2 yağsız");
  const a4 = RH.a4RaporVerisi(rap, { fabrika: "Ortahan" });
  const a4Rand = a4.ozetSatirlari.find((x) => x[0] === "Ortalama randıman");
  check(a4Rand && a4Rand[1].includes("yağı yazılmamış 5 kayıt"), "P1 A4 rapor: ortalama randımanda yağsız notu var");

  // 2) Gösterge (v6UstKartlar + ozetKartlari + haftalikSeri)
  const gunVeri = {
    gun: "2026-12-14",
    simdi: Date.parse("2026-12-14T12:00:00Z"),
    ayar: { yag_birimi: "litre", kabul: { goc: true, acik: true, box_dara_kg: null, sezon_randiman: 4.23 } },
    ozet: { bekleyen: 0, bekleyen_kg: 0, islenen_kg: 12836, yag_kg: 1660, biter: null, sezon_randiman: 4.23, sezon_yagsiz: 5 },
    sira: aralik14,
  };
  const v6Uretim = V6.v6UstKartlar(gunVeri, null, false)[1];
  esit(v6Uretim.deger, "12.836 kg zeytin → 1.660 lt yağ", "P1 Gösterge: toplam işlenen kilo ve yağ korunur");
  esit(v6Uretim.satir, "Ortalama randıman: 4,1 kg/lt", "P1 Gösterge: bugünkü randıman yalnız yağlılardan");
  check(v6Uretim.satirAlt.includes("yağı yazılmamış 2 kayıt"), "P1 Gösterge: bugünkü yağsız notu");
  esit(v6Uretim.satirEk, "Sezon ortalaması: 4,23 kg/lt (yağı yazılmamış 5 kayıt)", "P1 Gösterge: sezon ortalaması + yağsız notu");

  const t2Yag = Z.ozetKartlari(gunVeri).find((k) => k.id === "yag");
  esit(t2Yag.alt, "randıman 4,1 kg/lt · yağı yazılmamış 2 kayıt", "P1 T2 Gösterge: randıman + yağsız notu");

  const seri = Z.haftalikSeri({ gunler: raporGunler }, "2026-12-14", Z.bugunToplami(gunVeri));
  esit(seri.toplamKg, 20087, "P1 Günlük grafik: toplam işlenen kilo korunur");
  esit(seri.ortalama, "4,2", "P1 Günlük grafik: ortalama randıman yalnız yağlılardan");
  esit(seri.yagsiz, 5, "P1 Günlük grafik: haftalık yağsız sayısı");

  // 3) Gün sonu ve Bitenler
  const gs = VP.gunSonuKartlari(gunVeri, null, true, null)[0];
  check(gs.alt.includes("Ort. randıman: 4,1 kg/lt") && gs.alt.includes("yağı yazılmamış 2 kayıt"), "P1 Gün sonu: randıman + yağsız notu");
  const biten = V6.bitenlerOzeti(gunVeri, null)[1];
  check(biten.alt.includes("Ort. randıman: 4,1 kg/lt") && biten.alt.includes("yağı yazılmamış 2 kayıt"), "P1 Bitenler: randıman + yağsız notu");

  // 4) Üretici kartı (cari.js): yağı yazılmamış sıkımın kilosu randımana girmez
  const ts = Date.parse("2026-12-14T10:00:00Z");
  const oz = C.ureticiOzeti(
    [
      { id: 1, uretici_id: 1, sira_id: 10, zaman: ts, silindi: 0, yon: "B", tur: "SIKIM", kg: 500, yag: 100, tutar_kurus: 250000, ucret_sekli: "para" },
      { id: 2, uretici_id: 1, sira_id: 11, zaman: ts + 1000, silindi: 0, yon: "B", tur: "SIKIM", kg: 2000, yag: 0, tutar_kurus: 1000000, ucret_sekli: "para" },
    ],
    ts + 2000
  );
  esit([oz.kg, oz.yag, oz.randiman, oz.yagsiz], [2500, 100, 5, 1], "P1 Üretici özeti: toplam kg 2500 ama randıman 500/100=5 ve yagsiz=1");

  // 5) Yağcı istasyonu
  const yg = YH.yagciGunOzeti(aralik14, "2026-12-14");
  esit([yg.toplamYagLt, yg.ortalamaRandiman, yg.yagsiz], [1660, 4.1, 2], "P1 Yağcı özeti: randıman yalnız yağlılardan ve yagsiz=2");

  // 6) Tek ortak fonksiyon denetimi: ekran modülleri ortak.js randıman yardımcılarını kullanır
  for (const dosya of ["ozet.js", "v6Hesap.js", "v6ParaHesap.js", "raporHesap.js", "rapor.js", "cari.js", "kasa.js", "yagciHesap.js"]) {
    const icerik = readFileSync(join(js, dosya), "utf8");
    check(/randimanHesapla|randimanGunlerden/.test(icerik), "P1 tek ortak fonksiyon: " + dosya);
  }
}

// ===================================================================== P2: Gün sonu ve Raporlar veresiye ayrımı (20 Aralık birebir rakamlar)
{
  const GUN = "2026-12-20";
  const MS = Date.parse("2026-12-20T09:00:00Z"); // 12:00 TR
  const gunVeri = {
    gun: GUN,
    ozet: { islenen_kg: 9440, yag_kg: 1888 },
    ayar: { kasa_acik: 1, kasa_gunu: GUN, gun_baslangic: "05:00" },
    sira: [],
  };
  // 20 Aralık gerçek senaryosu:
  // - Sıra 101: 20.000 TL sıkım, tamamı teslimde peşin ödendi
  // - Sıra 102: 12.000 TL sıkım, tamamı teslimde peşin ödendi
  // - Sıra 103: 8.300 TL sıkım (4.300 TL peşin + 4.000 TL veresiye)
  // - Sıra 104: 6.900 TL sıkım (tamamı veresiye)
  // - Sıra 105: 1.500 TL sıkım yazıldı ama aynı gün ters kayıtla (DUZELTME) iptal edildi (net 0)
  // - Bağımsız eski borç tahsilatı (sira_id: null): 3.400 TL
  // - Dünkü kayıt ve silindi=1 satır hariç
  // Beklenen: toplam hesap 47.200 · peşin 36.300 · veresiye yazılan 10.900 · eski borçtan toplanan 3.400 · arttı +7.500
  const cari20Aralik = [
    { id: 1, sira_id: 101, tur: "SIKIM", yon: "B", tutar_kurus: 2000000, zaman: MS, silindi: 0 },
    { id: 2, sira_id: 101, tur: "TAHSILAT", yon: "A", tutar_kurus: 2000000, zaman: MS + 1000, silindi: 0 },
    { id: 3, sira_id: 102, tur: "SIKIM", yon: "B", tutar_kurus: 1200000, zaman: MS + 2000, silindi: 0 },
    { id: 4, sira_id: 102, tur: "TAHSILAT", yon: "A", tutar_kurus: 1200000, zaman: MS + 3000, silindi: 0 },
    { id: 5, sira_id: 103, tur: "SIKIM", yon: "B", tutar_kurus: 830000, zaman: MS + 4000, silindi: 0 },
    { id: 6, sira_id: 103, tur: "TAHSILAT", yon: "A", tutar_kurus: 430000, zaman: MS + 5000, silindi: 0 },
    { id: 7, sira_id: 104, tur: "SIKIM", yon: "B", tutar_kurus: 690000, zaman: MS + 6000, silindi: 0 },
    { id: 8, sira_id: 105, tur: "SIKIM", yon: "B", tutar_kurus: 150000, zaman: MS + 7000, silindi: 0 },
    { id: 9, sira_id: 105, ters_id: 8, tur: "DUZELTME", yon: "A", tutar_kurus: 150000, zaman: MS + 8000, silindi: 0 },
    { id: 10, sira_id: null, tur: "TAHSILAT", yon: "A", tutar_kurus: 340000, zaman: MS + 9000, silindi: 0 },
    { id: 11, sira_id: 90, tur: "SIKIM", yon: "B", tutar_kurus: 990000, zaman: MS - 86400000, silindi: 0 },
    { id: 12, sira_id: 106, tur: "SIKIM", yon: "B", tutar_kurus: 770000, zaman: MS + 10000, silindi: 1 },
  ];

  const rap = RH.raporHesapla({
    donem: "gun",
    bugun: GUN,
    gunBaslangic: "05:00",
    raporGunler: [],
    paraAcik: true,
    kasaSatirlari: [],
    cariSatirlari: cari20Aralik,
  });
  esit(
    [
      rap.para.toplamHesap,
      rap.para.pesinAlinan,
      rap.para.veresiyeYazilan,
      rap.para.eskiBorctanToplanan,
      rap.para.veresiyeDegisimi,
    ],
    [4720000, 3630000, 1090000, 340000, 750000],
    "P2 Raporlar: 47.200 hesap / 36.300 peşin / 10.900 veresiye / 3.400 eski borç / +7.500 arttı"
  );
  esit(rap.para.toplamHesap, rap.para.pesinAlinan + rap.para.veresiyeYazilan, "P2 muhasebe denkliği: toplam hesap = peşin + veresiye");
  esit(rap.para.veresiyeDegisimi, rap.para.veresiyeYazilan - rap.para.eskiBorctanToplanan, "P2 muhasebe denkliği: değişim = veresiye - eski borç");

  const gsCari = VP.gunSonuKartlari(gunVeri, null, true, cari20Aralik)[3];
  esit(gsCari.deger, "10.900 TL", "P2 Gün sonu ana değeri peşin dahil 47.200 değil, veresiye 10.900 TL");
  esit(
    gsCari.satirlar.map((s) => [s.etiket, s.deger, s.sinif]),
    [
      ["Bugünkü toplam hesap", "47.200 TL", ""],
      ["Peşin alınan", "36.300 TL", ""],
      ["Veresiye yazılan", "10.900 TL", ""],
      ["Eski borçtan toplanan", "3.400 TL", ""],
      ["Veresiye arttı", "+7.500 TL", "artis"],
    ],
    "P2 Gün sonu 5 satır (20 Aralık birebir rakamlar)"
  );

  // Teslimde bugünkü hesabından fazla ödeme: fazlası eski borçtan toplanana yazılır
  const fazlaOdeme = [
    { id: 21, sira_id: 201, tur: "SIKIM", yon: "B", tutar_kurus: 300000, zaman: MS, silindi: 0 },
    { id: 22, sira_id: 201, tur: "TAHSILAT", yon: "A", tutar_kurus: 500000, zaman: MS + 1000, silindi: 0 },
  ];
  const ozFazla = RH.cariDonemOzeti(fazlaOdeme, GUN, GUN, "05:00");
  esit(
    [ozFazla.toplamHesap, ozFazla.pesinAlinan, ozFazla.veresiyeYazilan, ozFazla.eskiBorctanToplanan, ozFazla.veresiyeDegisimi],
    [300000, 300000, 0, 200000, -200000],
    "P2 fazla ödeme: 3.000 peşin, 2.000 eski borçtan toplanan, -2.000 azaldı"
  );

  // raporPanel.js cariCoz sira_id, ters_id ve kilo_duzeltme alanlarını kaybetmez
  const rpJs = readFileSync(join(js, "raporPanel.js"), "utf8");
  check(
    rpJs.includes("sira_id: h.sira_id") && rpJs.includes("ters_id: h.ters_id") && rpJs.includes("kilo_duzeltme: Boolean(ic.kilo_duzeltme)"),
    "P2 raporPanel.js cariCoz sira_id, ters_id ve kilo_duzeltme korur"
  );
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD17.4 (web)");
process.exit(bad ? 1 : 0);
