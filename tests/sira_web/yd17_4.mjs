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

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD17.4 (web)");
process.exit(bad ? 1 : 0);
