// YD19.4 (C) — yazı ve görünüm:
// C1 Teslim'de bugün biten iş "bugün 09:09 · geliş 20.12". C2 gece yarısından sonraki işlemde takvim tarihi ("22.12 00:17"),
// gruplama aynı. C3 "Tüm işlemleri gör →" Kim ne yaptı'ya (yetkiliyse), yoksa "Gün toplamları →". C4 "Bugün yok · önceki
// günlerden N kişi →" (#teslim). C5 7 basamaklı tutar ve randıman notu sığar. C6 telefonda hat özetten hemen sonra.
// C7 Sistem & Kullanım'da gerçek sürüm. C8 zs-64.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const yag = join(root, "web/sira/yaghane");
const js = join(yag, "js");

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
  const ok = JSON.stringify(a) === JSON.stringify(b);
  check(ok, ok ? m : m + " (beklenen " + JSON.stringify(b) + ", gelen " + JSON.stringify(a) + ")");
}
const oku = (...yol) => readFileSync(join(...yol), "utf8");

const O = await import(pathToFileURL(join(js, "ozet.js")).href);
const H = await import(pathToFileURL(join(js, "v6Hesap.js")).href);
const OH = await import(pathToFileURL(join(js, "okutmaHesap.js")).href);
const SI = await import(pathToFileURL(join(js, "v6Sistem.js")).href);
const { SURUM } = await import(pathToFileURL(join(js, "surum.js")).href);
const { saat } = await import(pathToFileURL(join(js, "ortak.js")).href);

const tr = (metin) => Date.parse(metin + "+03:00");

// ===================================================================== C1
{
  const A = { durum: "bitti", gun: "2026-12-20", gelis: tr("2026-12-20T10:00:00"), bitis: tr("2026-12-22T09:09:00") };
  esit(O.bitisSatirYazisi(O.bitenTarihYazilari(A, "2026-12-22", "05:00", saat)), "bugün 09:09 · geliş 20.12", "bugün biten, önceki gün gelmiş iş");
  esit(O.bitisSatirYazisi(O.bitenTarihYazilari(A, "2026-12-23", "05:00", saat)), "22.12 · 09:09 · geliş 20.12", "ertesi gün: bitiş tarihiyle");
  const B = { durum: "bitti", gun: "2026-12-22", gelis: tr("2026-12-22T08:00:00"), bitis: tr("2026-12-22T09:09:00") };
  esit(O.bitisSatirYazisi(O.bitenTarihYazilari(B, "2026-12-22", "05:00", saat)), "09:09", "aynı gün gelip biten: yalnız saat");
  check(oku(js, "ofis.js").includes("const bitisYazi = bitisSatirYazisi(t);"), "Teslim/Bitenler tablosu bu yazıyı kullanır");
}

// ===================================================================== C2
{
  esit(O.takvimTarihliSaat(tr("2026-12-22T00:17:00"), "2026-12-21", saat), "22.12 00:17", "gece yarısından sonra: takvim tarihi");
  esit(O.takvimTarihliSaat(tr("2026-12-21T23:50:00"), "2026-12-21", saat), "23:50", "gece yarısından önce: yalnız saat");
  esit(O.takvimTarihliSaat(tr("2026-12-22T09:00:00"), "2026-12-22", saat), "09:00", "gündüz: yalnız saat");
  const olaylar = [
    { zaman: tr("2026-12-22T00:17:00"), saat: "00:17", metin: "a" },
    { zaman: tr("2026-12-21T23:50:00"), saat: "23:50", metin: "b" },
  ];
  const gruplar = O.islemGunGruplari(olaylar, "2026-12-21", "05:00");
  esit(gruplar.map((g) => [g.gun, g.olaylar.length]), [["2026-12-21", 2]], "gruplama değişmedi: ikisi de 21.12 fabrika gününde");
  check(oku(js, "gosterge.js").includes("takvimTarihliSaat(o.zaman, grup.gun)"), "Son işlemler saatinde takvim tarihi");
  const C = { durum: "bitti", gun: "2026-12-22", gelis: tr("2026-12-22T21:00:00"), bitis: tr("2026-12-23T02:00:00") };
  esit(O.bitenTarihYazilari(C, "2026-12-22", "05:00", saat).bitis, "23.12 02:00", "Bitenler: gece bitişinde takvim tarihi");
}

// ===================================================================== C3
{
  const yetkili = { ayar: { iz_acik: 1 }, yetki: { goc: 1, yonetim_patron: 1, ben_patron: true } };
  const kisitli = { ayar: { iz_acik: 1 }, yetki: { goc: 1, yonetim_patron: 1, ben_patron: false } };
  const izsiz = { ayar: { iz_acik: 0 } };
  esit(H.islemlerBaglantisi(yetkili), { href: "#iz", ad: "Tüm işlemleri gör →" }, "yetkili ve iz açık: Kim ne yaptı");
  esit(H.islemlerBaglantisi(kisitli), { href: "#kayitlar", ad: "Gün toplamları →" }, "yetkisiz kullanıcıda Kim ne yaptı bağlantısı yok");
  esit(H.islemlerBaglantisi(izsiz), { href: "#kayitlar", ad: "Gün toplamları →" }, "iz kapalı: adı Gün toplamları");
  const g6 = oku(js, "v6Gosterge.js");
  check(!g6.includes('baglanti("#kayitlar", "Tüm işlemleri gör →")'), "gün toplamlarına 'Tüm işlemleri gör' adıyla giden bağlantı kalmadı");
}

// ===================================================================== C4
{
  const sira = [
    { durum: "bitti", gun: "2026-12-20", bitis: tr("2026-12-20T12:00:00"), yag_kg: 40, teslim: null },
    { durum: "bitti", gun: "2026-12-21", bitis: tr("2026-12-21T12:00:00"), yag_kg: null, teslim: null },
    { durum: "bitti", gun: "2026-12-21", bitis: tr("2026-12-21T13:00:00"), yag_kg: 30, teslim: tr("2026-12-21T14:00:00") },
    { durum: "sirada", gun: "2026-12-22" },
  ];
  esit(OH.odemeBekleyenler(sira, "2026-12-22", "05:00").length, 0, "bugün ödeme bekleyen yok");
  esit(OH.oncekiGunTeslimBekleyenSayisi(sira, "2026-12-22", "05:00"), 2, "önceki günlerden teslim bekleyen 2 (teslim edilen sayılmaz)");
  esit(OH.odemeBekleyenYokMetni(2), "Bugün yok · önceki günlerden 2 kişi →", "metin");
  esit(OH.odemeBekleyenYokMetni(0), "Ödeme bekleyen yok.", "önceki gün de yoksa eski metin");
  const oi = oku(js, "ofisIstasyon.js");
  check(oi.includes('a.href = "#teslim"') && oi.includes("oncekiGunTeslimBekleyenSayisi(v.sira"), "bağlantı Teslim'e gider");
}

// ===================================================================== C5
{
  const v6 = oku(yag, "v6.css");
  check(/\.v6-rapor \.panel-ozet-kart \{ container-type: inline-size;/.test(v6) && /\.v6-rapor \.panel-ozet-deger \{ font-size: 20px; font-size: clamp\(15px, 11\.5cqi, 30px\); \}/.test(v6), "Raporlar tutarı kutu genişliğine göre küçülür");
  // 1366 px: sağ sütunda iki kutulu para ızgarası. Kutunun iç genişliği ≈ 150 px; 11,5cqi ≈ 17 px; "1.245.610 TL" 12 karakter × ~0,6 em ≈ 124 px.
  const icGenislik = 150;
  const yazi = Math.max(15, Math.min(30, icGenislik * 0.115));
  check("1.245.610 TL".length * 0.62 * yazi <= icGenislik, "7 basamaklı tutar 1366 px'teki kutuya sığar (tahmini " + Math.round("1.245.610 TL".length * 0.62 * yazi) + " px)");
  const rapor = oku(js, "rapor.js");
  check(rapor.includes('kutu("Randıman", tRandMetin, tYagsiz)') && rapor.includes('el("div", "kutu-not", not)'), "Kayıtlar randıman notu değerin altında ayrı satır");
  check(/\.ofis-ust\.rapor-ust \.kutu \.kutu-not \{[^}]*white-space: normal;/.test(oku(root, "web/sira/stil.css")), "not satırı kaydırılır (kesilmez)");
}

// ===================================================================== C6
{
  const v6 = oku(yag, "v6.css");
  check(v6.includes('.panel-sayfa[data-sayfa="ozet"] > #patron-telefon-ozet { order: 1; }') && v6.includes('.panel-sayfa[data-sayfa="ozet"] #ozet-hat { order: 2; margin: 0; }'), "telefonda hat durumu özetten hemen sonra");
  check(v6.includes('.panel-sayfa[data-sayfa="ozet"]:not([hidden]) { display: flex;'), "gizli sayfa açılmaz ([hidden] korunur)");
}

// ===================================================================== C7 + C8
{
  esit(SI.surumKarti(null).deger, SURUM, "önbellek yokken de gerçek sürüm (— değil)");
  esit(SI.surumKarti("—").deger, SURUM, "önbellek okunamadıysa da gerçek sürüm");
  esit(SI.surumKarti(SURUM).alt, "Bu tarayıcının önbelleği güncel", "önbellek aynıysa güncel");
  esit(SURUM, "zs-104", "surum.js zs-104");
  check(oku(yag, "sw.js").includes('const SURUM = "zs-104";'), "sw.js zs-104");
}

if (bad) {
  console.log("FAIL " + (n - bad) + "/" + n + " YD19.4 yazı ve görünüm (web)");
  process.exit(1);
}
console.log("PASS " + n + "/" + n + " YD19.4 yazı ve görünüm (web)");
