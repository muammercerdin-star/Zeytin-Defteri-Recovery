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
const SH = await import(join(js, "stokHesap.js"));
const IZ = await import(join(js, "izHesap.js"));
const BH = await import(join(js, "bakimHesap.js"));
const TV = await import(join(js, "tv.js"));
const SR = await import(join(js, "surum.js"));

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
  const gun = "2026-12-13";
  const sira = [
    { gun, durum: "bitti", kg: 4600, brut_kg: 4600, yag_kg: 400 },
    { gun, durum: "bitti", kg: 500, yag_kg: 100 },
  ];
  const canli = Z.bugunToplami({ gun, sira, ozet: { yag_kg: 500 } });
  esit([canli.yag_kg, O.randimanGunlerden([canli]).deger], [500, 5], "YD72 gösterge karışık gün");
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
  esit(v6Uretim.satirEk, "Sezon ortalaması: 4,23 kg/lt (yağı yazılmamış 5 kayıt · sezon)", "P1 Gösterge: sezon ortalaması + yağsız notu");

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

// ===================================================================== P3: Patron telefonu ilk ekranı (≤ 600 px)
{
  const BUGUN = "2026-12-20";
  const DUN = "2026-12-19";
  const MS_BUGUN = Date.parse("2026-12-20T09:00:00Z");
  const MS_DUN = Date.parse("2026-12-19T09:00:00Z");
  const veri = {
    gun: BUGUN,
    ayar: { yag_birimi: "litre", gun_baslangic: "05:00", kasa_acik: 1, kasa_gunu: BUGUN },
    ozet: { bekleyen: 2, bekleyen_kg: 900, islenen_kg: 6000, yag_kg: 1000, biter: "18:00" },
    sira: [
      { id: 1, durum: "bitti", gun: BUGUN, kg: 5000, yag_kg: 1000 },
      { id: 2, durum: "bitti", gun: BUGUN, kg: 1000, yag_kg: null }, // yağı yazılmamış 1 kayıt
    ],
  };
  const rapor = {
    gunler: [
      { gun: DUN, islenen_kg: 4800, yag_kg: 1000, yagli_kg: 4800, yagsiz: 0 },
      { gun: BUGUN, islenen_kg: 6000, yag_kg: 1000, yagli_kg: 5000, yagsiz: 1 },
    ],
  };
  const kasaBugun = [
    { yon: "G", kaynak: "CARI", sekil: "nakit", tutar_kurus: 1500000, iptal: 0 },
    { yon: "G", kaynak: "CARI", sekil: "kart", tutar_kurus: 800000, iptal: 0 },
    { yon: "C", kaynak: "MASRAF", sekil: "nakit", tutar_kurus: 200000, iptal: 0 },
  ];
  const kasaDun = [
    { yon: "G", kaynak: "CARI", sekil: "nakit", tutar_kurus: 1000000, iptal: 0 },
    { yon: "G", kaynak: "CARI", sekil: "kart", tutar_kurus: 900000, iptal: 0 },
    { yon: "C", kaynak: "MASRAF", sekil: "nakit", tutar_kurus: 150000, iptal: 0 },
  ];
  const cari = [
    // Bugün: 20.000 peşin + 5.000 veresiye
    { id: 1, sira_id: 1, tur: "SIKIM", yon: "B", tutar_kurus: 2000000, zaman: MS_BUGUN, silindi: 0 },
    { id: 2, sira_id: 1, tur: "TAHSILAT", yon: "A", tutar_kurus: 2000000, zaman: MS_BUGUN, silindi: 0 },
    { id: 3, sira_id: 2, tur: "SIKIM", yon: "B", tutar_kurus: 500000, zaman: MS_BUGUN, silindi: 0 },
    // Dün: 7.000 veresiye
    { id: 4, sira_id: 90, tur: "SIKIM", yon: "B", tutar_kurus: 700000, zaman: MS_DUN, silindi: 0 },
  ];

  const oz = V6.patronTelefonOzeti({
    veri,
    rapor,
    kasaSatirlari: kasaBugun,
    gunDevri: { devir: 100000, cozulemedi: false }, // çekmece: 1.000 + 15.000 - 2.000 = 14.000 TL
    dunKasaSatirlari: kasaDun,
    dunKapanis: { gun: DUN, sayilan_kurus: 1200000, cozulemedi: false }, // dün çekmece: 12.000 TL
    cariHareketler: cari,
  });
  esit(oz.map((x) => x.id), ["zeytin", "yag", "randiman", "nakit", "kart", "veresiye", "masraf", "toplam-veresiye"], "P3: 7 özet kalemi sırası (+ YD19.2 toplam veresiye, kasa açık)");
  const bul = (id) => oz.find((x) => x.id === id);
  esit([bul("zeytin").deger, bul("zeytin").fark, bul("zeytin").yon], ["6.000 kg", "↑ 1.200 kg", "artis"], "P3: bugünkü zeytin ve dünle fark ↑");
  esit([bul("yag").deger, bul("yag").fark, bul("yag").yon], ["1.000 lt", "dünle aynı", "ayni"], "P3: çıkan yağ dünle aynı");
  esit(
    [bul("randiman").deger, bul("randiman").alt, bul("randiman").fark, bul("randiman").yon],
    ["5 kg/lt", "yağı yazılmamış 1 kayıt · 1 lt yağ için kaç kg zeytin", "↑ 0,2", "artis"],
    "P3: randıman P1'e göre (5000/1000=5,0; dün 4,8 → ↑ 0,2) + yağsız notu"
  );
  esit([bul("nakit").deger, bul("nakit").fark, bul("nakit").yon, bul("nakit").alt], ["14.000 TL", "dünkü kapanış 12.000 TL", "", "Devir 1.000 + bugün 13.000"], "P3/YD19.2: çekmecedeki nakit; devir yeşil ↑ gibi gösterilmez, dünkü kapanış yansız");
  esit([bul("kart").deger, bul("kart").fark, bul("kart").yon], ["8.000 TL", "↓ 1.000 TL", "azalis"], "P3: kart ve dünle fark ↓");
  esit([bul("veresiye").deger, bul("veresiye").fark, bul("veresiye").yon], ["5.000 TL", "↓ 2.000 TL", "azalis"], "P3: veresiye P2'ye göre (peşin hariç 5.000 TL; dün 7.000 → ↓ 2.000)");
  esit([bul("masraf").deger, bul("masraf").fark, bul("masraf").yon], ["2.000 TL", "↑ 500 TL", "artis"], "P3: masraf ve dünle fark");

  // Rol ve mobil medya sorgusu kontrolleri (masaüstü ve kâtip ekranları değişmez)
  const panelJs = readFileSync(join(js, "panel.js"), "utf8");
  const v6Css = readFileSync(join(root, "web/sira/yaghane/v6.css"), "utf8");
  check(panelJs.includes('classList.toggle("rol-patron", patronMu)'), "P3: panel.js yalnız patrona rol-patron sınıfı verir");
  check(panelJs.includes('islemlerBtn.id = "patron-islemler-ac"') && panelJs.includes('setAttribute("aria-expanded", "false")'), "P3: İşlemler düğmesi kapalı başlar");
  check(v6Css.includes("html.yeni-panel .patron-islemler-dugme { display: none; }") && v6Css.includes("html.yeni-panel #patron-telefon-ozet { display: none; }"), "P3: masaüstünde ve kâtipte gizli");
  check(
    v6Css.includes("@media (max-width: 600px)") &&
      v6Css.includes("html.yeni-panel.rol-patron:not(.saha-modu) .panel-ust:not(.patron-islemler-acik) .panel-araclar { display: none; }") &&
      v6Css.includes("html.yeni-panel.v6.rol-patron:not(.saha-modu) #patron-telefon-ozet"),
    "P3: ≤ 600 px patron telefonunda İşlemler kapalı ve tek özet kart üstte"
  );
}

// ===================================================================== P4: Bugün ne kazandım tek satır özeti (çifte sayım yok, "Kâr" yok)
{
  const BUGUN = "2026-12-20";
  const DUN = "2026-12-19";
  const HAFTA = "2026-12-13";
  const MS_BUGUN = Date.parse("2026-12-20T09:00:00Z");
  const MS_DUN = Date.parse("2026-12-19T09:00:00Z");
  const MS_HAFTA = Date.parse("2026-12-13T09:00:00Z");

  const veri = {
    gun: BUGUN,
    ayar: { yag_birimi: "litre", gun_baslangic: "05:00", kasa_acik: 1, kasa_gunu: BUGUN, ucret_kg: 5 },
    ozet: { bekleyen: 0, bekleyen_kg: 0, islenen_kg: 3800, yag_kg: 760, biter: null },
    sira: [
      { id: 1, durum: "bitti", gun: BUGUN, kg: 2000, yag_kg: 400, ucret_kg: 5, teslim: MS_BUGUN },
      { id: 2, durum: "bitti", gun: BUGUN, kg: 1000, yag_kg: 200, ucret_kg: 5, teslim: MS_BUGUN },
      { id: 3, durum: "bitti", gun: BUGUN, kg: 800, yag_kg: 160, ucret_kg: 5, teslim: null },
    ],
  };

  // Aynı teslimin hem cari hem kasa kaydı var: aynı para ASLA iki kez sayılmamalı!
  const cari = [
    // Bugün: Sıra 1 (10.000 peşin), Sıra 2 (5.000: 2.000 kart + 3.000 veresiye)
    { id: 1, sira_id: 1, tur: "SIKIM", yon: "B", tutar_kurus: 1000000, zaman: MS_BUGUN, silindi: 0 },
    { id: 2, sira_id: 1, tur: "TAHSILAT", yon: "A", tutar_kurus: 1000000, zaman: MS_BUGUN, silindi: 0 },
    { id: 3, sira_id: 2, tur: "SIKIM", yon: "B", tutar_kurus: 500000, zaman: MS_BUGUN, silindi: 0 },
    { id: 4, sira_id: 2, tur: "TAHSILAT", yon: "A", tutar_kurus: 200000, zaman: MS_BUGUN, silindi: 0 },
    // Dün: 12.000 sıkım (9.000 peşin + 3.000 veresiye)
    { id: 10, sira_id: 50, tur: "SIKIM", yon: "B", tutar_kurus: 1200000, zaman: MS_DUN, silindi: 0 },
    { id: 11, sira_id: 50, tur: "TAHSILAT", yon: "A", tutar_kurus: 900000, zaman: MS_DUN, silindi: 0 },
    // Geçen hafta aynı gün (13 Aralık): 8.000 sıkım (6.000 peşin + 2.000 veresiye)
    { id: 20, sira_id: 40, tur: "SIKIM", yon: "B", tutar_kurus: 800000, zaman: MS_HAFTA, silindi: 0 },
    { id: 21, sira_id: 40, tur: "TAHSILAT", yon: "A", tutar_kurus: 600000, zaman: MS_HAFTA, silindi: 0 },
  ];

  const bugunKasa = [
    { yon: "G", kaynak: "CARI", sekil: "nakit", tutar_kurus: 1000000, iptal: 0 },
    { yon: "G", kaynak: "CARI", sekil: "kart", tutar_kurus: 200000, iptal: 0 },
    { yon: "C", kaynak: "CARI", sekil: "nakit", tutar_kurus: 50000, iptal: 0 }, // tahsilat düzeltme iadesi: Alınan'dan düşülür, Masraf'a girmez
    { yon: "C", kaynak: "MASRAF", sekil: "nakit", tutar_kurus: 150000, iptal: 0 },
    { yon: "G", kaynak: "CARI", sekil: "nakit", tutar_kurus: 999900, iptal: 1 }, // iptal sayılmaz
  ];
  const dunKasa = [
    { yon: "G", kaynak: "CARI", sekil: "nakit", tutar_kurus: 900000, iptal: 0 },
    { yon: "C", kaynak: "MASRAF", sekil: "nakit", tutar_kurus: 100000, iptal: 0 },
  ];
  const haftaKasa = [
    { yon: "G", kaynak: "CARI", sekil: "havale", tutar_kurus: 600000, iptal: 0 },
    { yon: "C", kaynak: "MASRAF", sekil: "nakit", tutar_kurus: 50000, iptal: 0 },
  ];

  const kz = V6.bugunKazancOzeti({
    veri,
    rapor: { gunler: [] },
    bugunKasa,
    dunKasa,
    haftaKasa,
    cariHareketler: cari,
  });
  esit(
    kz.kalemler.map((k) => k.etiket),
    [
      "Sıkım ücreti (bugün işlenen)",
      "Alınan (nakit + kart + havale)",
      "Bugün yazılan veresiye",
      "Masraf",
      "Net (alınan − masraf)",
    ],
    "P4: tek satırdaki 5 etiket birebir doğru"
  );
  // Çifte sayım yok:
  // - Sıkım ücreti: Sıra 1 (10.000) + Sıra 2 (5.000) + Sıra 3 (4.000) = 19.000 TL (Sıra 1 & 2 iki kez sayılmaz)
  // - Alınan: Kasa giriş 12.000 − CARI iade 500 = 11.500 TL (cari TAHSILAT iki kez eklenmez)
  // - Bugün yazılan veresiye: 3.000 TL (Alınan veya Net'e eklenmez)
  // - Masraf: 1.500 TL (CARI iade 500 masrafa ikinci kez girmez)
  // - Net: 11.500 − 1.500 = 10.000 TL
  esit(
    [
      kz.bugun.sikimUcretiKurus,
      kz.bugun.alinanKurus,
      kz.bugun.veresiyeKurus,
      kz.bugun.masrafKurus,
      kz.bugun.netKurus,
    ],
    [1900000, 1150000, 300000, 150000, 1000000],
    "P4: çifte sayım yok (19.000 sıkım / 11.500 alınan / 3.000 veresiye / 1.500 masraf / 10.000 net)"
  );
  esit(
    kz.kalemler.map((k) => [k.deger, k.dun, k.gecenHafta]),
    [
      ["19.000 TL", "12.000 TL", "8.000 TL"],
      ["11.500 TL", "9.000 TL", "6.000 TL"],
      ["3.000 TL", "3.000 TL", "2.000 TL"],
      ["1.500 TL", "1.000 TL", "500 TL"],
      ["10.000 TL", "8.000 TL", "5.500 TL"],
    ],
    "P4: Bugün, Dün ve Geçen hafta aynı gün birlikte doğru"
  );

  // "Kâr" kelimesi HİÇBİR yerde kullanılmaz; eski çelişkili ifadeler Gösterge'den kaldırıldı
  const v6hJs = readFileSync(join(js, "v6Hesap.js"), "utf8");
  const v6gJs = readFileSync(join(js, "v6Gosterge.js"), "utf8");
  const kdJs = readFileSync(join(js, "kasaDefteri.js"), "utf8");
  check(!/\bkâr\b/i.test(v6hJs) && !/\bkâr\b/i.test(v6gJs) && !/\bkâr\b/i.test(kdJs), 'P4: "Kâr" kelimesi kullanılmaz');
  check(!v6hJs.includes("Bugün giren − çıkan (kart dahil)"), 'P4: eski "Bugün giren − çıkan (kart dahil)" Gösterge kasa kartından kaldırıldı');
  check(!kdJs.includes("Bugün giren − çıkan (kart dahil)"), 'P4: eski "Bugün giren − çıkan (kart dahil)" kasaDefteri Gösterge kartından kaldırıldı');
  check(!v6hJs.includes('"Beklenen sıkım ücreti: "'), 'P4: Gösterge kasa kartından eski "Beklenen sıkım ücreti" kaldırıldı');
  check(v6gJs.includes('serit.id = "v6-bugun-kazanc"'), "P4: Gösterge tek satır kazanç şeridi (#v6-bugun-kazanc) eklendi");
}

// ===================================================================== P5: Hak yağı gerçek stok hareketinden (teorik sira.hak_yag değil)
{
  const GUN = "2026-12-20";
  const MS = Date.parse("2026-12-20T09:00:00Z");
  // Sırada teorik hak_yag = 45 lt görünüyor, ama nakit ödendiği için depoya giren 0 lt!
  const veriTeorik = {
    gun: GUN,
    ayar: { yag_birimi: "litre", gun_baslangic: "05:00", kasa_acik: 1, kasa_gunu: GUN, stok_acik: true, bugun_hak_yag_lt: 0 },
    ozet: { bekleyen: 0, bekleyen_kg: 0, islenen_kg: 2250, yag_kg: 450, biter: null },
    sira: [{ id: 1, sira_no: 1, kod: "1111", gun: GUN, durum: "bitti", teslim: MS, kg: 2250, yag_kg: 450, hak_yag: 45 }],
  };
  const bosDepo = { depo: { tanklar: [{ id: 1, ad: "Hak Tankı", tur: "HAK", dolu_lt: 0, kapasite_lt: 5000, aktif: 1 }], hareketler: [], emanet_toplam_lt: 0 } };

  const gsBos = VP.gunSonuKartlari(veriTeorik, bosDepo, true, []);
  esit(gsBos[1].deger, "0 lt hak yağı", "P5 Gün sonu: teorik sira.hak_yag=45 olsa da gerçek giriş 0 → 0 lt hak yağı");
  const bitenBos = V6.bitenlerOzeti(veriTeorik, [], "hazir", bosDepo);
  esit(bitenBos[3].deger, "0 lt", "P5 Bitenler: teorik 45 değil gerçek 0 lt");
  esit(V6.kasaSekilOzeti([], 0, "litre")[3], "Bugün alınan hak yağı: 0 lt", "P5 Gösterge: Bugün alınan hak yağı 0 lt");

  // Gerçek hak yağı girişleri: 25 lt HAK tankına + 20 lt varsayılan ALIM tankına (-sh) + 10 lt geri alınmış (silindi=1) + 50 lt emanet (sayılmaz)
  const hareketler = [
    { id: 1, tank_id: 1, tank_tur: "HAK", yon: "GIRIS", lt: 25, sira_id: 1, op_id: "op-t1-sh", zaman: MS, silindi: 0 },
    { id: 2, tank_id: 2, tank_tur: "ALIM", yon: "GIRIS", lt: 20, sira_id: 2, op_id: "op-t2-sh", zaman: MS + 1000, silindi: 0 },
    { id: 3, tank_id: 1, tank_tur: "HAK", yon: "GIRIS", lt: 10, sira_id: 3, op_id: "op-t3-sh", zaman: MS + 2000, silindi: 1 }, // geri alınmış
    { id: 4, tank_id: 3, tank_tur: "EMANET", yon: "GIRIS", lt: 50, sira_id: 4, op_id: "op-t4-se", zaman: MS + 3000, silindi: 0 }, // emanet, hak değil
    { id: 5, tank_id: 1, tank_tur: "HAK", yon: "GIRIS", lt: 30, sira_id: 5, op_id: "op-dun-sh", zaman: MS - 86400000, silindi: 0 }, // dün hariç
  ];
  const tanklar = [
    { id: 1, ad: "Hak Tankı", tur: "HAK", dolu_lt: 55, kapasite_lt: 5000, aktif: 1 },
    { id: 2, ad: "Ana Tank", tur: "ALIM", dolu_lt: 20, kapasite_lt: 5000, aktif: 1 },
    { id: 3, ad: "Emanet", tur: "EMANET", dolu_lt: 50, kapasite_lt: 5000, aktif: 1 },
  ];
  const doluStok = { depo: { tanklar, hareketler, emanet_toplam_lt: 50 } };

  esit(SH.gercekHakYagiLt(hareketler, GUN, GUN, "05:00", tanklar), 45, "P5 gercekHakYagiLt: 25 + 20 = 45 lt (geri alınan 10 ve dün 30 hariç)");
  esit(VP.gunSonuKartlari(veriTeorik, doluStok, true, [])[1].deger, "45 lt hak yağı", "P5 Gün sonu: gerçek 45 lt hak yağı");
  esit(V6.bitenlerOzeti(veriTeorik, [], "hazir", doluStok)[3].deger, "45 lt", "P5 Bitenler: gerçek 45 lt");
  esit(V6.v6UstKartlar(veriTeorik, [], false, null, null, doluStok)[1].alt, "Bugün alınan hak yağı: 45 lt", "P5 Gösterge üst kart: Bugün alınan hak yağı 45 lt");
  const rap = RH.raporHesapla({
    donem: "gun",
    bugun: GUN,
    gunBaslangic: "05:00",
    raporGunler: [],
    stokAcik: true,
    depoHareketler: hareketler,
    tanklar,
    pirinaGunler: [],
  });
  esit(rap.stok.hakYagGirisLt, 45, "P5 Raporlar: gerçek alınan hak yağı 45 lt");
}

// ===================================================================== P6: "Kim ne yaptı" para işlemleri, sıra no/kod ve "Yalnız para işlemleri" süzgeci
{
  const yagSatir = IZ.izSatirMetni(
    { zaman: Date.parse("2026-12-20T09:15:00Z"), kod: "YAG_GIRILDI", sira_no: 14, sira_kod: "4821", yeni: 85, kullanici_adi: "patron1" },
    new Map()
  );
  check(yagSatir.includes("Sıra 14") && yagSatir.includes("Kod 4821") && yagSatir.includes("85 lt"), "P6: YAG_GIRILDI satırında Sıra 14 · Kod 4821 · 85 lt görünür");

  const iptalSatir = IZ.izAyrintiMetni({ kod: "IPTAL", sira_no: 7, sira_kod: "3310" });
  esit(iptalSatir, "Sıra 7 · Kod 3310", "P6: IPTAL satırında sıra no ve kod görünür");

  const randSatir = IZ.izAyrintiMetni({ kod: "RANDIMAN", sira_no: 9, yeni: 8.5 });
  esit(randSatir, "Sıra 9 · 8,5 kg/lt", "P6: RANDIMAN satırında sıra no ve randıman görünür");

  const tahSatir = IZ.izSatirMetni(
    { zaman: Date.parse("2026-12-20T10:00:00Z"), kod: "TAHSILAT_ALINDI", sira_no: 5, sira_kod: "1234", tutar_yazi: "2.500 TL · Nakit", kullanici_adi: "ofis1" },
    new Map()
  );
  check(
    tahSatir.includes("Tahsilat alındı") && tahSatir.includes("Sıra 5 · Kod 1234") && tahSatir.includes("2.500 TL · Nakit"),
    "P6: TAHSILAT_ALINDI satırında sıra, kod ve çözülmüş tutar"
  );

  const masSatir = IZ.izSatirMetni(
    { zaman: Date.parse("2026-12-20T10:05:00Z"), kod: "MASRAF_EKLENDI", islem: "masraf", tutar_yazi: "600 TL · Bakım/arıza · Nakit", kullanici_adi: "ofis1" },
    new Map()
  );
  check(masSatir.includes("Masraf eklendi") && masSatir.includes("600 TL · Bakım/arıza · Nakit"), "P6: MASRAF_EKLENDI satırında tutar ve kategori");

  const girisSatir = IZ.izSatirMetni(
    { zaman: Date.parse("2026-12-20T10:06:00Z"), kod: "MASRAF_EKLENDI", islem: "giris", tutar_yazi: "500 TL · Diğer giriş · Nakit", kullanici_adi: "ofis1" },
    new Map()
  );
  check(girisSatir.includes("Kasa girişi eklendi"), "P6: GIRIS kaynaklı ekleme 'Kasa girişi eklendi' adıyla görünür");

  const kapSatir = IZ.izSatirMetni(
    { zaman: Date.parse("2026-12-20T18:00:00Z"), kod: "GUN_KAPATILDI", eski: 20261220, yeni: 1, tutar_yazi: "sayılan 14.000 TL", kullanici_adi: "patron1" },
    new Map()
  );
  check(kapSatir.includes("Gün sonu kapatıldı") && kapSatir.includes("20.12.2026") && kapSatir.includes("sayılan 14.000 TL"), "P6: GUN_KAPATILDI gün ve sayılan tutar gösterir");

  const acSatir = IZ.izSatirMetni(
    { zaman: Date.parse("2026-12-20T05:30:00Z"), kod: "KASA_ACILIS", eski: 20261220, yeni: 1, tutar_yazi: "devir 2.000 TL", kullanici_adi: "patron1" },
    new Map()
  );
  check(acSatir.includes("Dünden kalan para yazıldı") && acSatir.includes("devir 2.000 TL"), "P6: KASA_ACILIS devir tutarını gösterir");

  // "Yalnız para işlemleri" süzgeci
  const karisik = [
    { id: 1, kod: "YAG_GIRILDI" },
    { id: 2, kod: "TAHSILAT_ALINDI" },
    { id: 3, kod: "DARA_ALINDI" },
    { id: 4, kod: "MASRAF_EKLENDI" },
    { id: 5, kod: "KASA_SILINDI" },
    { id: 6, kod: "TESLIM_GERI_ALINDI" },
    { id: 7, kod: "GUN_KAPATILDI" },
    { id: 8, kod: "KAPANIS_DEGISTI" },
    { id: 9, kod: "KASA_ACILIS" },
    { id: 10, kod: "TARIFE_ALTI" },
    { id: 11, kod: "NOBET_BASLADI" },
  ];
  esit(
    IZ.izSatirSuz(karisik, { yalnizPara: true }).map((x) => x.id),
    [2, 4, 5, 6, 7, 8, 9, 10],
    'P6: "Yalnız para işlemleri" süzgeci yalnız para/gün sonu kodlarını bırakır'
  );

  // goc-iz-para.sql'deki 5 yeni kodun tamamının Türkçe adı var
  const gocPara = readFileSync(join(root, "cloud/zeytin-sira/goc-iz-para.sql"), "utf8");
  for (const k of ["TAHSILAT_ALINDI", "MASRAF_EKLENDI", "TESLIM_GERI_ALINDI", "GUN_KAPATILDI", "KASA_ACILIS"]) {
    check(gocPara.includes("'" + k + "'"), "P6: goc-iz-para.sql içinde " + k);
    check(typeof IZ.OLAY_ADLARI[k] === "string" && !/^[A-Z_]+$/.test(IZ.OLAY_ADLARI[k]), "P6: OLAY_ADLARI Türkçe ad: " + k);
  }
  const izPanelJs = readFileSync(join(js, "izPanel.js"), "utf8");
  check(izPanelJs.includes("Yalnız para işlemleri") && izPanelJs.includes("iz-yalniz-para"), 'P6: izPanel.js içinde "Yalnız para işlemleri" süzgeci var');
}

// ===================================================================== P7: Küçükler (a..e) + sürüm zs-55
{
  const DK = 60 * 1000;
  const GUN_MS = 24 * 60 * DK;
  const T = Date.parse("2026-12-20T12:00:00Z");

  // P7(a): Ölçülen hız ve ±N dk sapma uyarısı en az 5 kayıt VE 2 saat gerektirir
  const bitmisKur = (adet, kg, dk) => Array.from({ length: adet }, (_, i) => ({
    id: i + 1,
    sira_no: i + 1,
    gun: "2026-12-20",
    durum: "bitti",
    kg,
    baslama: T - (i + 1) * 100 * DK,
    bitis: T - (i + 1) * 100 * DK + dk * DK,
  }));
  const isabetVeri = (sira) => ({
    gun: "2026-12-20",
    ayar: { kapasite_kg_saat: 5000, yag_birimi: "litre" },
    isabet: { n: 20, ort_mutlak_dk: 90, ort_isaretli_dk: 90 },
    sira,
  });
  esit(Z.HIZ_EN_AZ_SIRA, 5, "P7a: HIZ_EN_AZ_SIRA = 5");
  esit(Z.HIZ_EN_AZ_MS, 2 * 60 * DK, "P7a: HIZ_EN_AZ_MS = 2 saat");
  esit(Z.olculenHiz(isabetVeri(bitmisKur(4, 1000, 60))), null, "P7a: 4 kayıt (4 saat) → hız yok");
  esit(Z.dikkatUyarilari(isabetVeri(bitmisKur(4, 1000, 60)), "tamam", T), [], "P7a: 4 kayıt → ±90 dk sapma uyarısı yok");
  esit(Z.olculenHiz(isabetVeri(bitmisKur(5, 1000, 20))), null, "P7a: 5 kayıt ama 100 dk (<2 saat) → hız yok");
  esit(Z.dikkatUyarilari(isabetVeri(bitmisKur(5, 1000, 20)), "tamam", T), [], "P7a: 5 kayıt ama <2 saat → sapma uyarısı yok");
  esit(Z.olculenHiz(isabetVeri(bitmisKur(5, 1000, 24))), 2500, "P7a: 5 kayıt × 24 dk = tam 2 saat → ölçülen hız 2.500 kg/saat");
  esit(Z.dikkatUyarilari(isabetVeri(bitmisKur(5, 1000, 24)), "tamam", T).length, 1, "P7a: 5 kayıt ve 2 saat dolunca sapma uyarısı gösterilir");

  // P7(b): Veresiye defterinde FIFO borç yaşı ve "30 günü geçenler" süzgeci
  const ureticiler = [
    { id: 1, ad: "Eski Borçlu", koy: "Ortahan" },
    { id: 2, ad: "Yeni Borçlu", koy: "Dere" },
    { id: 3, ad: "Eski Ödedi Yeni Kaldı", koy: "Tepe" },
  ];
  const hareketler = [
    // Üretici 1: 45 gün önceki 1.000 TL borç hâlâ duruyor
    { id: 1, uretici_id: 1, zaman: T - 45 * GUN_MS, tur: "SIKIM", yon: "B", tutar_kurus: 100000, silindi: 0 },
    // Üretici 2: 12 gün önceki 2.000 TL borç
    { id: 2, uretici_id: 2, zaman: T - 12 * GUN_MS, tur: "SIKIM", yon: "B", tutar_kurus: 200000, silindi: 0 },
    // Üretici 3: 40 gün önce 1.000 TL borç, 35 gün önce 1.000 TL ödedi (eski borç kapandı), 5 gün önce 500 TL yeni borç
    { id: 3, uretici_id: 3, zaman: T - 40 * GUN_MS, tur: "SIKIM", yon: "B", tutar_kurus: 100000, silindi: 0 },
    { id: 4, uretici_id: 3, zaman: T - 35 * GUN_MS, tur: "TAHSILAT", yon: "A", tutar_kurus: 100000, sekil: "nakit", silindi: 0 },
    { id: 5, uretici_id: 3, zaman: T - 5 * GUN_MS, tur: "SIKIM", yon: "B", tutar_kurus: 50000, silindi: 0 },
  ];
  const b = C.borclular(ureticiler, hareketler, T);
  const byId = new Map(b.liste.map((x) => [x.uretici.id, x]));
  esit(byId.get(1).borcYasiGun, 45, "P7b: Eski Borçlu borç yaşı 45 gün");
  esit(byId.get(2).borcYasiGun, 12, "P7b: Yeni Borçlu borç yaşı 12 gün");
  esit(byId.get(3).borcYasiGun, 5, "P7b: FIFO — 40 günlük borç ödendiği için kalan borç yaşı 5 gün");
  esit(C.borclulariSuz(b.liste, "otuz").map((x) => x.uretici.id), [1], 'P7b: "30 günü geçenler" süzgeci yalnız 45 günlük borçluyu döner');
  esit(C.borclulariSuz(b.liste, "hepsi").length, 3, 'P7b: "hepsi" tüm borçluları döner');
  const kasaJs = readFileSync(join(js, "kasa.js"), "utf8");
  check(kasaJs.includes('"Kaç gündür borçlu"') && kasaJs.includes("30 günü geçenler"), 'P7b: kasa.js Veresiye defterinde "Borç yaşı" ve "30 günü geçenler" var');

  // P7(c): Makine ve bakım sayfası, kasadaki "bakim" (Bakım/arıza) masraflarını çifte saymadan toplar
  const bakimKayitlar = [
    { id: 1, zaman: T, durus_dk: 30, tutar_kurus: 40000, iptal: 0, kasa_op_id: "op-bagli-1" },
  ];
  const kasaMasraflar = [
    // Kasadan doğrudan girilen 600 TL bakım/arıza masrafı → toplama GİRMELİ
    { id: 10, gun: "2026-12-20", zaman: T, kaynak: "MASRAF", yon: "C", kategori: "bakim", tutar_kurus: 60000, iptal: 0, op_id: "op-kasa-bakim" },
    // Bakım ekranından "Kasaya yaz" ile girilen 400 TL → kasa_op_id eşleştiği için iki kez SAYILMAMALI
    { id: 11, gun: "2026-12-20", zaman: T, kaynak: "MASRAF", yon: "C", kategori: "bakim", tutar_kurus: 40000, iptal: 0, op_id: "op-bagli-1" },
    // Mazot masrafı → bakım toplamına GİRMEMELİ
    { id: 12, gun: "2026-12-20", zaman: T, kaynak: "MASRAF", yon: "C", kategori: "mazot", tutar_kurus: 90000, iptal: 0, op_id: "op-mazot" },
    // İptal edilmiş bakım masrafı → GİRMEMELİ
    { id: 13, gun: "2026-12-20", zaman: T, kaynak: "MASRAF", yon: "C", kategori: "bakim", tutar_kurus: 50000, iptal: 1, op_id: "op-iptal" },
  ];
  const oz0 = BH.bakimOzeti([], [], 10, "2026-12-20", [kasaMasraflar[0]]);
  esit(oz0.sezonMasrafKurus, 60000, "P7c: bakım kaydı 0 iken kasadaki 600 TL bakım/arıza masrafı 600 TL görünür");
  const oz1 = BH.bakimOzeti([], bakimKayitlar, 10, "2026-12-20", kasaMasraflar);
  esit(oz1.sezonMasrafKurus, 100000, "P7c: 400 TL bakım kaydı + 600 TL kasa bakım masrafı = 1.000 TL (bağlı 400 TL çifte sayılmaz, mazot/iptal hariç)");

  // P7(d) & (e): TV düğme otomatik gizleme (BOSTA_MS <= 5000, touchstart, blur) ve sade imza (QR yok, tv.html değişmez)
  check(TV.BOSTA_MS >= 2000 && TV.BOSTA_MS <= 5000, "P7d: TV BOSTA_MS 2–5 sn aralığında (" + TV.BOSTA_MS + " ms)");
  esit(TV.TV_IMZA_METNI, "Bu sıra ekranı Zeytin Defteri ile", 'P7e: TV imza metni "Bu sıra ekranı Zeytin Defteri ile"');
  const tvJs = readFileSync(join(js, "tv.js"), "utf8");
  const tvCss = readFileSync(join(root, "web/sira/yaghane/tv.css"), "utf8");
  check(tvJs.includes('"touchstart"') && tvJs.includes("aktif.blur()"), "P7d: tv.js touchstart dinler ve boşta düğme odağını bırakır");
  check(tvCss.includes("visibility: hidden"), "P7d: tv.css bosta durumunda düğmeleri tamamen gizler");
  check(tvJs.includes("imzaCiz()") && tvCss.includes(".tv2-imza"), "P7e: tv.js sade imzayı dinamik ekler ve tv.css biçimlendirir");

  // Sürüm zs-110
  const sw = readFileSync(join(root, "web/sira/yaghane/sw.js"), "utf8");
  esit(SR.SURUM, "zs-111", "YD18.3 sürüm: surum.js = zs-111");
  check(sw.includes('const SURUM = "zs-111";'), "YD18.3 sürüm: sw.js = zs-111");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD17.4 (web)");
process.exit(bad ? 1 : 0);
