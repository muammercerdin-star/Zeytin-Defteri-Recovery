// YD21 — ofisteki Kantar sayfası sadeleşsin.
// A: aynı araç iki kez açılmasın — ortak saf denetim (sıradaki açık tartım + isim bekleyen kabul), iki giriş formu da
//    kullanır ve kaydet düğmesini kapatır; üst arama ve bekleyen listesi isim bekleyen kabulleri de bulur; destekte
//    plaka ve ad yok; 24 saatten eski plakasız araçta "plaka silindi".
// B: sade sayfa — BUGÜN şeridi (çift sayım yok), tek giriş kartı (üç seçim, plaka/brüt korunur, kabul kapalıyken
//    seçim yok), tek bekleyen listesi (en eski üstte, kayıp/tekrar yok, "Dara gir" aynı, dara ≥ brüt engellenir),
//    brüt 20.000 kg üstü onay, 0/boş brüt aynı uyarı, destekte plaka yok, zs-110. DOM bölümü gerçek panel kodunu çizer.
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

/** Kaynaktaki bir işlevin gövdesi (bir sonraki üst düzey "function"a kadar). */
function islevGovdesi(kaynak, ad) {
  const bas = kaynak.search(new RegExp("(async )?function " + ad + "\\("));
  if (bas < 0) {
    return "";
  }
  const sonraki = kaynak.slice(bas + 10).search(/\n(async )?function |\nexport |\n\/\*\*|\n\/\/ -{5}/);
  return sonraki < 0 ? kaynak.slice(bas) : kaynak.slice(bas, bas + 10 + sonraki);
}

const KB = await import(pathToFileURL(join(js, "kantarBekleyen.js")).href);
const AH = await import(pathToFileURL(join(js, "aramaHesap.js")).href);

const SIMDI = Date.parse("2026-12-22T18:00:00+03:00");
const SAAT_1705 = Date.parse("2026-12-22T17:05:00+03:00");
const DUN_1620 = Date.parse("2026-12-21T16:20:00+03:00");
const ESKI_0910 = Date.parse("2026-12-20T09:10:00+03:00");

// Çözülmüş plakalar (yalnız bu bilgisayarda; şifreli alan anahtarıyla).
const plakalar = new Map([
  ["p-sira", "34 ABC 123"],
  ["p-kabul-dokme", "00 TEST 02"],
  ["p-kabul-parca", "45 TR 101"],
  ["p-biten", "35 XY 99"],
]);
const plakaOf = (o) => (o && o.plaka_sifreli ? plakalar.get(o.plaka_sifreli) || "" : "");

const sira = [
  { id: 11, sira_no: 3, kod: "4811", durum: "sirada", brut_kg: 3420, dara_kg: null, gelis: DUN_1620, plaka_sifreli: "p-sira" },
  { id: 12, sira_no: 4, kod: "4812", durum: "bitti", brut_kg: 2000, dara_kg: 500, kg: 1500, gelis: SAAT_1705, plaka_sifreli: "p-biten" },
];
const kabuller = [
  { id: 7, tur: "dokme", durum: "isim_bekliyor", brut_kg: 2500, dara_kg: null, net_kg: null, olusturma: SAAT_1705, plaka_sifreli: "p-kabul-dokme" },
  { id: 8, tur: "parcali", durum: "isim_bekliyor", brut_kg: null, dara_kg: null, net_kg: null, parca_sayisi: 0, olusturma: ESKI_0910, plaka_sifreli: "p-kabul-parca" },
  { id: 9, tur: "dokme", durum: "tamam", brut_kg: 1800, dara_kg: 300, net_kg: 1500, olusturma: SAAT_1705, plaka_sifreli: "p-biten" },
];

// ===================================================================== A1 ortak saf denetim
{
  const k = KB.icerdekiAracBul("00 test-02", sira, kabuller, plakaOf);
  esit(k && [k.kaynak, k.id, k.plaka, k.brutKg, k.tur], ["kabul", 7, "00 TEST 02", 2500, "dokme"], "kabulde açık (isim bekliyor) araç bulunur → 1. Tartım engellenir");
  esit(KB.icerdekiAracBul("00TEST02", sira, kabuller, plakaOf).id, 7, "\"00TEST02\" = \"00 TEST 02\"");
  esit(KB.icerdekiAracBul("00 test-02", sira, kabuller, plakaOf).id, KB.icerdekiAracBul("00 TEST 02", sira, kabuller, plakaOf).id, "\"00 test-02\" = \"00 TEST 02\" (boşluk, tire, harf farkı önemsiz)");
  const s = KB.icerdekiAracBul("34abc123", sira, kabuller, plakaOf);
  esit(s && [s.kaynak, s.id, s.brutKg], ["sira", 11, 3420], "sırada açık (dara bekleyen) araç bulunur → kabul formu engellenir");
  const p = KB.icerdekiAracBul("45-tr-101", sira, kabuller, plakaOf);
  esit(p && [p.kaynak, p.id, p.tur, p.brutKg], ["kabul", 8, "parcali", null], "isim bekleyen parçalı kabul de bulunur");
  esit(KB.icerdekiAracBul("35 XY 99", sira, kabuller, plakaOf), null, "darası alınmış sıra satırı ve tamamlanmış kabul içeride sayılmaz");
  esit(KB.icerdekiAracBul("", sira, kabuller, plakaOf), null, "boş plaka: denetim yok");
  esit(KB.icerdekiAracBul("06 AB 1", sira, kabuller, plakaOf), null, "bilinmeyen plaka: yeni araç");
  esit(KB.icerdekiAracBul("00 TEST 02", sira, kabuller, () => ""), null, "plaka çözülemiyorsa (silinmiş / destek) bulunamaz");
  esit(KB.icerdekiAracBul("00 TEST 02", null, null, plakaOf), null, "veri yokken güvenli");
}

// ===================================================================== A2 uyarı metni ve formlar
{
  const k = KB.icerdekiAracBul("00 TEST 02", sira, kabuller, plakaOf);
  esit(KB.icerdeMetni(k, SIMDI), "Bu araç zaten içeride (00 TEST 02 · Brüt 2.500 kg · geliş 17:05)", "uyarı metni (bugün)");
  const s = KB.icerdekiAracBul("34 ABC 123", sira, kabuller, plakaOf);
  esit(KB.icerdeMetni(s, SIMDI), "Bu araç zaten içeride (34 ABC 123 · Brüt 3.420 kg · geliş dün 16:20)", "uyarı metni (dün)");
  const p = KB.icerdekiAracBul("45 TR 101", sira, kabuller, plakaOf);
  esit(KB.icerdeMetni(p, SIMDI), "Bu araç zaten içeride (45 TR 101 · geliş 20.12 09:10)", "brütsüz parçalı: brüt yazılmaz, eski gün tarihli");

  const kp = oku(js, "kantarPanel.js");
  const eslesme = islevGovdesi(kp, "girisEslesmeKutusuGuncelle");
  check(/const icerde = girisIcerdekiArac\(eslesme\);/.test(eslesme), "1. Tartım: plaka yazılırken ortak denetim");
  check(/kaydetDugme\.disabled = g\.gonderiliyor \|\| Boolean\(icerde\);/.test(eslesme), "1. Tartım: içerideyse kaydet kapanır");
  const icerdeYeri = eslesme.indexOf("if (icerde) {");
  const yeniPlakaYeri = eslesme.indexOf("Yeni plaka");
  check(icerdeYeri > 0 && yeniPlakaYeri > icerdeYeri && /if \(icerde\) \{[^}]*icerdeKutusuDoldur\(eslesmeKap, icerde\);\s*return eslesme;/.test(eslesme), "\"Yeni plaka\" yazısı içerideki araçta çıkmaz (önce dönülür)");
  check(/kantarIcerdekiArac\(kp\.giris\.plaka\)/.test(islevGovdesi(kp, "girisIcerdekiArac")), "1. Tartım ortak fonksiyonu kullanır (sıra + kabul)");
  check(/icerdekiAracBul\(yazilan, veri\.sira, veri\.kabuller, kantarPlakasi\)/.test(islevGovdesi(kp, "kantarIcerdekiArac")), "kantarIcerdekiArac → icerdekiAracBul(sira, kabuller)");
  const giris = islevGovdesi(kp, "girisTartimKarti");
  const gonder = giris.slice(giris.indexOf('form.addEventListener("submit"'));
  check(/const icerde = girisIcerdekiArac\(plakaEslesmeBul\(kp\.indeks, g\.plaka\)\);\s*if \(icerde\) \{/.test(gonder) && gonder.indexOf("girisIcerdekiArac") < gonder.indexOf('api("/api/yaghane/sira"'), "1. Tartım: gönderirken yeniden denetlenir (istekten önce)");
  const kutu = islevGovdesi(kp, "icerdeKutusuDoldur");
  check(kutu.includes("icerdeMetni(bulunan") && kutu.includes('"Kaydına git →"'), "uyarı + \"Kaydına git →\" ortak kutu");

  const kb = oku(js, "kabulPanel.js");
  check(/icerdekiAracBul\(yazilan, veri\.sira, veri\.kabuller, \(o\) => kabulPlakasi\(o\) \|\| kantarPlakasi\(o\)\)/.test(islevGovdesi(kb, "kabulIcerdekiArac")), "kabul formu da aynı fonksiyonu kullanır");
  const arac = islevGovdesi(kb, "aracAcKarti");
  check(/gonderBtn\.disabled = gonderiliyor \|\| Boolean\(bulunan\);/.test(arac) && /plakaGiris\.addEventListener\("input", icerdeGuncelle\);/.test(arac), "kabul formu: plaka yazılırken uyarı, kaydet kapanır");
  const kabulGonder = arac.slice(arac.indexOf('form.addEventListener("submit"'));
  check(kabulGonder.indexOf("if (icerdeGuncelle())") > 0 && kabulGonder.indexOf("if (icerdeGuncelle())") < kabulGonder.indexOf('api("/api/yaghane/kabul"'), "kabul formu: gönderirken yeniden denetlenir");
  check(arac.includes("icerdeKutusuDoldur(icerdeKap, bulunan)"), "kabul formunda aynı uyarı kutusu");
  check(/git: \(id\) => kabulKaydinaGit\(id\)/.test(kb), "\"Kaydına git →\" kabul kaydını açar");
}

// ===================================================================== A3 arama
{
  const sonuc = AH.aramaSonuclari(sira, () => "", "00 test", plakaOf, undefined, kabuller);
  esit(sonuc.satirlar.map((x) => [x.s.id, x.durum, x.durumAd]), [[7, "kantar", "Kantarda · isim bekliyor"]], "üst arama isim bekleyen kabulü bulur");
  const erisim = { sayfalar: ["sira", "kantar", "bitenler"], teslimEkrani: false };
  esit(AH.aramaDugmesi("kantar", kabuller[0], erisim), { ad: "Kantarda göster", sayfa: "kantar", href: "#kantar", goster: true }, "düğme \"Kantarda göster\"");
  esit(AH.aramaDugmesi("kantar", kabuller[0], { sayfalar: ["sira"] }), null, "Kantar sayfasına gidilemiyorsa düğme yok");
  esit(AH.aramaSatirKimligi(kabuller[0]), "Kantar · Dökme", "kabul satırı kimliği (sıra no ve kod yok)");
  esit(AH.aramaSatirEki(kabuller[0], { gun: "2026-12-22" }), "Brüt 2.500 kg", "kabul satırı eki");
  esit(AH.aramaSonuclari(sira, () => "", "35 xy", plakaOf, undefined, kabuller).satirlar.map((x) => x.s.id), [12], "tamamlanmış kabul aramada kabul olarak çıkmaz");
  const iki = AH.aramaSonuclari(sira, () => "", "1", plakaOf, undefined, kabuller);
  check(!iki.satirlar.some((x) => x.s.id === 7 && x.durum !== "kantar"), "kabul satırı sıra durumuyla karışmaz");
  esit(AH.aramaSonuclari(sira, () => "", "00 test", () => "", undefined, kabuller).toplam, 0, "plaka yokken (destek) kabul bulunmaz");
  esit(AH.aramaSonuclari(sira, () => "", "00 test", plakaOf).toplam, 0, "kabuller verilmezse eski davranış");
  esit(AH.aramaGorunduguSayfalar("kantar"), ["kantar"], "kabul sonucu Kantar sayfasında");
  check(AH.aramaListesiAcilirMi("00 test", "sira", { satirlar: [{ durum: "kantar" }] }, false), "Canlı sıradayken kabul sonucu için liste açılır");
  esit(AH.ARAMA_DURUM_SIRASI, ["teslim", "isleniyor", "sirada", "yagsiz", "teslimEdildi", "iptal"], "sıra durumlarının sırası değişmedi");

  const panel = oku(js, "panel.js");
  const ciz = islevGovdesi(panel, "aramaListesiCiz");
  check(/const kabuller = !destek && panel\.veri && Array\.isArray\(panel\.veri\.kabuller\) \? panel\.veri\.kabuller : \[\];/.test(ciz), "destek oturumunda kabul aranmaz");
  check(/const plakaOf = destek \? \(\) => "" : kantarPlakasi;/.test(ciz), "destek oturumunda plaka aranmaz");
  check(ciz.includes('const ad = destek ? "" : adHarita.get(x.s);') && ciz.includes('const kabulPlaka = destek || !aramaKabulMu(x.s) ? "" : kantarPlakasi(x.s);'), "destek oturumunda plaka ve ad gösterilmez");
  check(/hedef\.sayfa === "kantar"[\s\S]*kantarKaydinaGit\(\{ kaynak: "kabul", id: s\.id \}\)/.test(islevGovdesi(panel, "aramaSec")), "\"Kantarda göster\" kabul kaydını açar");

  const kp = oku(js, "kantarPanel.js");
  const filtre = islevGovdesi(kp, "bekleyenFiltreEslesir");
  check(/if \(destekOturumuMu\(\)\) \{\s*return false;\s*\}\s*return aramaKabulSonuclari\(\[x\.kayit\], aranan, kantarPlakasi\)\.length > 0;/.test(filtre), "bekleyen listesindeki arama da kabulü bulur (destekte değil)");
}

// ===================================================================== A4 plaka silindi
{
  esit(KB.plakaYazisi({ olusturma: SIMDI - 25 * 3600000 }, "", SIMDI), "plaka silindi", "24 saatten eski, şifreli plakası olmayan araç: plaka silindi");
  esit(KB.plakaYazisi({ gelis: SIMDI - 3600000 }, "", SIMDI), "Plakasız", "yeni plakasız araç");
  esit(KB.plakaYazisi({ plaka_sifreli: "x" }, "", SIMDI), "(kilitli plaka)", "çözülemeyen plaka");
  esit(KB.plakaYazisi({ plaka_sifreli: "x" }, "34 AB 1", SIMDI), "34 AB 1", "çözülen plaka");
  esit(KB.PLAKA_SAKLAMA_MS, 24 * 3600000, "plaka saklama süresi 24 saat (değişmedi)");
  check(oku(js, "kabulPanel.js").includes("plakaYazisi(k, kabulPlakasi(k))"), "isim bekleyen listesi plaka silindi yazar");
}

// ===================================================================== B saf hesaplar
{
  // B1: bugün sayımı çift saymaz (kabulden sıraya geçen araç kabul olarak bir kez).
  const veri = {
    gun: "2026-12-22",
    sira: [
      { id: 1, gun: "2026-12-22", durum: "sirada", brut_kg: 3000, dara_kg: 1000, kg: 2000, kabul_id: null },
      { id: 2, gun: "2026-12-22", durum: "sirada", brut_kg: 2500, dara_kg: null, kg: 2500, kabul_id: null },
      { id: 3, gun: "2026-12-22", durum: "sirada", brut_kg: 1800, dara_kg: 300, kg: 1500, kabul_id: 9 },
      { id: 4, gun: "2026-12-22", durum: "sirada", brut_kg: 600, dara_kg: 70, kg: 530, kabul_id: 10 },
      { id: 5, gun: "2026-12-22", durum: "sirada", brut_kg: 400, dara_kg: 70, kg: 330, kabul_id: 10 },
      { id: 6, gun: "2026-12-22", durum: "iptal", brut_kg: 5000, dara_kg: null, kabul_id: null },
      { id: 7, gun: "2026-12-22", durum: "sirada", brut_kg: null, dara_kg: null, kg: 900, kabul_id: null },
      { id: 8, gun: "2026-12-21", durum: "bitti", brut_kg: 4000, dara_kg: 1000, kg: 3000, kabul_id: null },
    ],
    kabuller: [
      { id: 9, gun: "2026-12-22", tur: "dokme", durum: "tamam", brut_kg: 1800, dara_kg: 300, net_kg: 1500 },
      { id: 10, gun: "2026-12-22", tur: "parcali", durum: "tamam", brut_kg: null, net_kg: 860 },
      { id: 11, gun: "2026-12-22", tur: "dokme", durum: "isim_bekliyor", brut_kg: 2200, dara_kg: null, net_kg: null },
      { id: 12, gun: "2026-12-22", tur: "dokme", durum: "iptal", brut_kg: 9999 },
      { id: 13, gun: "2026-12-20", tur: "dokme", durum: "isim_bekliyor", brut_kg: 1000, dara_kg: null },
    ],
  };
  const o = KB.bugunOzeti(veri);
  // Araçlar: sıra 1, sıra 2 (dara eksik), kabul 9 (=sıra 3), kabul 10 (=sıra 4+5), kabul 11 (dara eksik). Elle kilo (7),
  // iptaller, dünkü satır (8) ve dünkü kabul (13) sayılmaz.
  esit([o.arac, o.kg, o.daraEksik, o.kesinDegil], [5, 2000 + 2500 + 1500 + 860 + 2200, 2, true], "bugün: 5 araç, kabulden sıraya geçen bir kez");
  esit(KB.bugunMetni(o), "Bugün gelen 5 araç · toplam 9.060 kg · darası eksik 2", "bugün şeridi metni");
  esit(KB.bugunOzeti({ gun: "2026-12-22", sira: [], kabuller: [] }), { arac: 0, kg: 0, daraEksik: 0, kesinDegil: false }, "boş gün");
  const yalnizSira = KB.bugunOzeti({ gun: "2026-12-22", sira: [{ id: 3, gun: "2026-12-22", durum: "sirada", brut_kg: 1800, dara_kg: 300, kg: 1500, kabul_id: 9 }] });
  esit(yalnizSira.arac, 1, "kabulü listede olmayan kabul_id'li satır tek araç");

  // B2: seçimler
  esit(KB.girisSecimleri(true, true), ["sira", "dokme", "parcali"], "kantar + kabul açık: üç seçim");
  esit(KB.girisSecimleri(true, false), ["sira"], "kabul kapalı: yalnız 1. Tartım (seçim düğmesi yok)");
  esit(KB.girisSecimiSec(undefined, ["sira", "dokme", "parcali"]), "sira", "varsayılan Sıraya al");
  esit(KB.girisSecimiSec("parcali", ["sira"]), "sira", "kabul kapanınca seçim Sıraya al'a döner");
  esit(Object.keys(KB.GIRIS_SECIMLERI).map((x) => KB.GIRIS_SECIMLERI[x].ad), ["Hemen sıraya al", "İsmi gelince sıraya al", "Box / çuval, parçalı"], "seçim adları (YD22)");
  check(/sonraki adımda, mal sahibi girilirken/.test(KB.GIRIS_SECIMLERI.parcali.aciklama), "parçalı açıklaması: box sayısı sonraki adımda");

  // B6: brüt
  esit(KB.brutDenetle("34200"), { deger: 34200, onayGerekli: true, metin: "34.200 kg yazdın, doğru mu?" }, "34200 onay ister");
  esit(KB.brutDenetle("34200", 34200), { deger: 34200 }, "onaylanınca kaydedilir");
  esit(KB.brutDenetle("34300", 34200).onayGerekli, true, "değer değişince yeniden sorar");
  esit(KB.brutDenetle("20000"), { deger: 20000 }, "20.000 kg sorulmaz");
  esit([KB.brutDenetle("0").hata, KB.brutDenetle("").hata, KB.brutDenetle("abc").hata], [KB.BRUT_BOS_HATA, KB.BRUT_BOS_HATA, KB.BRUT_BOS_HATA], "0 ve boş brüt aynı uyarı");
  esit(KB.brutDenetle("", null, false), { deger: null }, "parçalıda boş brüt geçer");
  esit(KB.brutDenetle("0", null, false).hata, KB.BRUT_BOS_HATA, "parçalıda 0 brüt aynı uyarı");

  // B3: dara
  esit(KB.daraDenetle("2500", 2500).durum, "hata", "dara = brüt engellenir");
  esit(KB.daraDenetle("2600", 2500).durum, "hata", "dara > brüt engellenir");
  esit(KB.daraDenetle("700", 2500), { durum: "tamam", dara: 700, net: 1800 }, "net hesap");
  esit(KB.daraDenetle("", 2500).durum, "bos", "boş dara");
  esit(KB.daraDenetle("-5", 2500).durum, "hata", "eksi dara");

  // B3: birleşik liste en eski üstte, kayıp ve tekrar yok
  const s = [
    { id: 21, durum: "sirada", brut_kg: 3000, dara_kg: null, gelis: DUN_1620 },
    { id: 22, durum: "bitti", brut_kg: 2000, dara_kg: null, gelis: SAAT_1705 },
    { id: 23, durum: "sirada", brut_kg: 2000, dara_kg: 400, gelis: ESKI_0910 },
    { id: 24, durum: "iptal", brut_kg: 2000, dara_kg: null, gelis: ESKI_0910 },
  ];
  const k = [
    { id: 31, tur: "dokme", durum: "isim_bekliyor", brut_kg: 2500, dara_kg: null, olusturma: ESKI_0910 },
    { id: 32, tur: "dokme", durum: "isim_bekliyor", brut_kg: 2500, dara_kg: 600, net_kg: 1900, olusturma: DUN_1620 },
    { id: 33, tur: "parcali", durum: "isim_bekliyor", brut_kg: null, parca_sayisi: 1, olusturma: SAAT_1705 },
    { id: 34, tur: "dokme", durum: "tamam", brut_kg: 2500, dara_kg: null, olusturma: ESKI_0910 },
  ];
  const b = KB.bekleyenAraclar(s, k);
  esit(b.daraBekleyen.map((x) => x.kaynak + x.id), ["kabul31", "sira21", "sira22"], "boş dönüşü beklenenler: iki kaynak, en eski üstte");
  esit(b.isimBekleyen.map((x) => x.kaynak + x.id), ["kabul32", "kabul33"], "isim bekleyenler: darası girilmiş dökme ve parçalı");
  const hepsi = [...b.daraBekleyen, ...b.isimBekleyen].map((x) => x.kaynak + x.id);
  esit(new Set(hepsi).size, hepsi.length, "hiçbir araç iki listede birden yok");
  const beklenen = ["sira21", "sira22", "kabul31", "kabul32", "kabul33"];
  check(beklenen.every((x) => hepsi.includes(x)), "hiçbir araç kaybolmaz");
  esit(KB.gelisYazisi(DUN_1620, SIMDI), "dün 16:20", "geliş dün");
  esit(KB.gelisYazisi(ESKI_0910, SIMDI), "20.12 09:10", "geliş eski gün");
  esit(KB.beklemeYazisi(SIMDI - 135 * 60000, SIMDI), "2 sa 15 dk", "bekleme süresi");
}

// ===================================================================== B DOM: gerçek kantarPanel + kabulPanel, sahte belge
function sahteBelge() {
  const dinleyiciler = new WeakMap();
  const yap = (etiket, tur = 1) => {
    const d = {
      nodeType: tur,
      tagName: String(etiket).toUpperCase(),
      parentNode: null,
      childNodes: [],
      _text: "",
      id: "",
      value: "",
      disabled: false,
      type: "",
      dataset: {},
      attrs: {},
      get textContent() {
        return this.childNodes.length ? this.childNodes.map((c) => c.textContent).join("") : this._text;
      },
      set textContent(v) {
        for (const c of this.childNodes) {
          c.parentNode = null;
        }
        this.childNodes = [];
        this._text = String(v ?? "");
      },
      get className() {
        return [...this.classList._s].join(" ");
      },
      set className(v) {
        this.classList._s = new Set(String(v || "").split(/\s+/).filter(Boolean));
      },
      setAttribute(a, v) {
        this.attrs[a] = String(v);
      },
      getAttribute(a) {
        return a in this.attrs ? this.attrs[a] : null;
      },
      removeAttribute(a) {
        delete this.attrs[a];
      },
      append(...xs) {
        for (const x of xs) {
          if (x === null || x === undefined) {
            continue;
          }
          const n = typeof x === "string" ? belge.createTextNode(x) : x;
          if (n.parentNode) {
            n.parentNode.childNodes.splice(n.parentNode.childNodes.indexOf(n), 1);
          }
          n.parentNode = this;
          this.childNodes.push(n);
        }
      },
      after() {},
      contains(h) {
        for (let c = h; c; c = c.parentNode) {
          if (c === this) {
            return true;
          }
        }
        return false;
      },
      addEventListener(ad, fn) {
        const l = dinleyiciler.get(this) || {};
        (l[ad] = l[ad] || []).push(fn);
        dinleyiciler.set(this, l);
      },
      _ates(ad, olay = {}) {
        const l = (dinleyiciler.get(this) || {})[ad] || [];
        return Promise.all(l.map((fn) => fn({ preventDefault() {}, target: this, ...olay })));
      },
      dispatchEvent(o) {
        this._ates(o.type);
        return true;
      },
      click() {
        return this._ates("click");
      },
      focus() {},
      select() {},
      querySelectorAll(sec) {
        const out = [];
        const gez = (x) => {
          for (const c of x.childNodes) {
            if (c.nodeType === 1) {
              if (eslesir(c, sec)) {
                out.push(c);
              }
              gez(c);
            }
          }
        };
        gez(this);
        return out;
      },
      querySelector(sec) {
        return this.querySelectorAll(sec)[0] || null;
      },
    };
    d.classList = {
      _s: new Set(),
      add(...a) { a.forEach((x) => this._s.add(x)); },
      remove(...a) { a.forEach((x) => this._s.delete(x)); },
      toggle(a, z) { const v = z === undefined ? !this._s.has(a) : Boolean(z); if (v) this._s.add(a); else this._s.delete(a); return v; },
      contains(a) { return this._s.has(a); },
    };
    return d;
  };
  const eslesir = (d, sec) => {
    let k = sec;
    for (const m of k.matchAll(/\[([a-z-]+)(?:="([^"]*)")?\]/g)) {
      const ad = m[1];
      const deger = ad.startsWith("data-") ? d.dataset[ad.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] : d.getAttribute(ad);
      if (deger === undefined || deger === null || (m[2] !== undefined && String(deger) !== m[2])) {
        return false;
      }
    }
    k = k.replace(/\[[^\]]*\]/g, "");
    const id = k.match(/#([\w-]+)/);
    if (id && d.id !== id[1]) {
      return false;
    }
    for (const c of k.matchAll(/\.([\w-]+)/g)) {
      if (!d.classList.contains(c[1])) {
        return false;
      }
    }
    const tag = k.replace(/[#.][\w-]+/g, "");
    return !tag || d.tagName === tag.toUpperCase();
  };
  const belge = yap("#document", 9);
  belge.createElement = (t) => yap(t);
  belge.createTextNode = (t) => {
    const x = yap("#text", 3);
    x._text = String(t ?? "");
    return x;
  };
  belge.documentElement = yap("html");
  belge.body = yap("body");
  belge.append(belge.body);
  belge.getElementById = (id) => belge.querySelector("#" + id);
  belge.activeElement = null;
  return belge;
}

const belge = sahteBelge();
globalThis.document = belge;
const istekler = [];
globalThis.fetch = async (url, init) => {
  istekler.push({ url: String(url), yontem: init && init.method, govde: init && init.body ? JSON.parse(init.body) : null });
  return { status: 201, ok: true, headers: new Headers(), json: async () => ({ sira_no: 5, kod: "4999", token: "t", kg: 34200 }), text: async () => "{}" };
};
globalThis.window = { location: { hash: "", origin: "https://sira.zeytindefteri.tr", pathname: "/yaghane/ofis.html", search: "" }, setTimeout: () => 0, print() {} };
globalThis.location = globalThis.window.location;
const zamanlayici = globalThis.setTimeout;
globalThis.setTimeout = () => 0;
const KPm = await import(pathToFileURL(join(js, "kantarPanel.js")).href);
const KBm = await import(pathToFileURL(join(js, "kabulPanel.js")).href);
const yerelDepo = { getItem: () => null, setItem() {}, removeItem() {} };
KPm.kantarBagla({ durum: {}, d: yerelDepo, mesajGoster() {}, yukle: async () => {} });
KBm.kabulBagla({ durum: {}, mesajGoster() {}, yukle: async () => {} });
const kap = KPm.kantarSayfaKabi();
belge.body.append(kap);

const BUGUN = "2026-12-22";
function gunVerisi({ kabulAcik = true, destek = false } = {}) {
  return {
    gun: BUGUN,
    destek,
    yaghane: { id: 1, ad: "Deneme", kisa_ad: "deneme" },
    ayar: { kantar_acik: 1, kabul: { goc: true, acik: kabulAcik, box_dara_kg: 35 } },
    sira: [
      { id: 21, gun: BUGUN, sira_no: 3, kod: "4821", durum: "sirada", brut_kg: 3420, dara_kg: null, kg: 3420, gelis: DUN_1620, plaka: "34 ABC 123" },
      { id: 22, gun: BUGUN, sira_no: 4, kod: "4822", durum: "sirada", brut_kg: 2000, dara_kg: 500, kg: 1500, gelis: SAAT_1705, plaka: "35 XY 99" },
    ],
    kabuller: kabulAcik && !destek
      ? [
          { id: 31, gun: BUGUN, tur: "dokme", durum: "isim_bekliyor", brut_kg: 2500, dara_kg: null, net_kg: null, olusturma: ESKI_0910, plaka: "00 TEST 02", parca_sayisi: 0 },
          { id: 32, gun: BUGUN, tur: "dokme", durum: "isim_bekliyor", brut_kg: 2400, dara_kg: 400, net_kg: 2000, olusturma: SAAT_1705, plaka: "16 AB 77", parca_sayisi: 0 },
          { id: 33, gun: BUGUN, tur: "parcali", durum: "isim_bekliyor", brut_kg: null, olusturma: DUN_1620, plaka: "45 TR 101", parca_sayisi: 1 },
        ]
      : [],
  };
}
async function yukle(veri) {
  await KBm.kabulVerisi(veri, "tamam");
  await KPm.kantarVerisi(veri, "tamam");
  KPm.kantarSayfa("kantar");
}
const $ = (sec) => kap.querySelector(sec);
async function yaz(girdi, deger) {
  girdi.value = deger;
  await girdi._ates("input");
}

await yukle(gunVerisi());
{
  esit(kap.querySelectorAll("[data-secim]").map((b) => b.dataset.secim), ["sira", "dokme", "parcali"], "DOM: üç seçim");
  esit(kap.querySelectorAll("[data-secim]").map((b) => b.getAttribute("aria-pressed")), ["true", "false", "false"], "DOM: varsayılan Sıraya al, aynı anda biri açık");
  check(Boolean($("#kantar-giris-form")) && !$("#kkabul-plaka"), "DOM: Sıraya al → 1. Tartım formu (kabul formu yok)");
  check($("#kantar-bugun").textContent.includes("Bugün gelen 5 araç") && $("#kantar-bugun").textContent.includes("kesin değil"), "DOM: BUGÜN şeridi ve kesin değil notu");
  check(!kap.textContent.includes("Sezon ort. randıman") && !kap.textContent.includes("Box darası"), "DOM: sezon randımanı yok, box darası Sıraya al'da görünmez");
  check(kap.textContent.includes("Kantar bağlı değil, elle yaz"), "DOM: kantar bağlı değilken tek satır");
  const kartlar = kap.childNodes.map((c) => c.id || c.className);
  check(kartlar[kartlar.length - 1].includes("panel-kantar-alt-ayar"), "DOM: seri ayarları en altta");
  check(kartlar.indexOf("kantar-bugun") < kartlar.indexOf("kantar-giris-kart") && kartlar.indexOf("kantar-giris-kart") < kartlar.indexOf("kantar-bekleyenler"), "DOM: sıra BUGÜN → giriş kartı → liste");

  // A2 DOM: kabulde açık plaka 1. Tartım'ı kapatır
  await yaz($("#kantar-plaka"), "00 test-02");
  check($("#kantar-giris-kaydet").disabled === true && $("#kantar-eslesme").textContent.includes("Bu araç zaten içeride (00 TEST 02 · Brüt 2.500 kg"), "DOM: kabulde isim bekleyen araç → 1. Tartım kaydet kapalı + uyarı");
  check(!$("#kantar-eslesme").textContent.includes("Yeni plaka") && $("#kantar-eslesme").textContent.includes("Kaydına git →"), "DOM: \"Yeni plaka\" yok, \"Kaydına git →\" var");

  // B2: seçim değişince plaka ve brüt korunur
  await yaz($("#kantar-plaka"), "06 YD 21");
  await yaz($("#kantar-brut"), "3150");
  await $('[data-secim="dokme"]').click();
  check(Boolean($("#kkabul-plaka")) && !$("#kantar-giris-form"), "DOM: İsmi sonra → dökme kabul formu");
  esit([$("#kkabul-plaka").value, $("#kkabul-brut").value], ["06 YD 21", "3150"], "DOM: seçim değişince plaka ve brüt korunur (dökme)");
  await $('[data-secim="parcali"]').click();
  esit([$("#kkabul-plaka").value, $("#kkabul-brut").value], ["06 YD 21", "3150"], "DOM: parçalıda da korunur");
  check(kap.textContent.includes("Box darası: 35 kg"), "DOM: box darası yalnız Parçalı seçiliyken");
  await yaz($("#kkabul-brut"), "3200");
  await $('[data-secim="sira"]').click();
  esit([$("#kantar-plaka").value, $("#kantar-brut").value], ["06 YD 21", "3200"], "DOM: kabul formunda yazılan 1. Tartım'a geçer");

  // A2 DOM: sırada açık plaka kabul formunu kapatır
  await $('[data-secim="dokme"]').click();
  await yaz($("#kkabul-plaka"), "34abc123");
  const kabulKaydet = $("#kkabul-plaka").parentNode.parentNode.querySelectorAll("button").find((x) => x.type === "submit");
  check(kabulKaydet && kabulKaydet.disabled === true && !$("#kkabul-icerde").classList.contains("gizli"), "DOM: sırada açık araç → kabul formu kaydet kapalı + uyarı");

  // B6: 0 ve boş brüt iki formda aynı uyarı
  await yaz($("#kkabul-plaka"), "");
  await yaz($("#kkabul-brut"), "0");
  istekler.length = 0;
  await $("#kkabul-plaka").parentNode.parentNode._ates("submit");
  const kabulUyari = $("#kkabul-plaka").parentNode.parentNode.querySelector(".panel-kantar-brut-onay");
  esit(kabulUyari.textContent, KB.BRUT_BOS_HATA, "DOM: dökme formu 0 brüt uyarısı");
  await $('[data-secim="sira"]').click();
  await yaz($("#kantar-plaka"), "");
  await yaz($("#kantar-brut"), "0");
  await $("#kantar-giris-form")._ates("submit");
  esit($("#kantar-giris-hata").textContent, KB.BRUT_BOS_HATA, "DOM: 1. Tartım 0 brüt aynı uyarı");
  await yaz($("#kantar-brut"), "");
  await $("#kantar-giris-form")._ates("submit");
  esit($("#kantar-giris-hata").textContent, KB.BRUT_BOS_HATA, "DOM: 1. Tartım boş brüt aynı uyarı");
  esit(istekler.length, 0, "DOM: hatalı brütte istek gitmez");

  // B6: 34200 onay ister, onaylanınca kaydeder
  await yaz($("#kantar-brut"), "34200");
  await $("#kantar-giris-form")._ates("submit");
  check(!$("#kantar-brut-onay").classList.contains("gizli") && $("#kantar-brut-onay").textContent.includes("34.200 kg yazdın, doğru mu?"), "DOM: 34200 → doğru mu sorusu");
  esit(istekler.length, 0, "DOM: onaysız istek gitmez");
  const evet = $("#kantar-brut-onay").querySelectorAll("button").find((x) => x.textContent.startsWith("Evet"));
  await evet.click();
  for (let i = 0; i < 20 && !istekler.some((x) => x.url === "/api/yaghane/sira"); i++) {
    await new Promise((r) => setImmediate(r));
  }
  const sira = istekler.find((x) => x.url === "/api/yaghane/sira");
  check(Boolean(sira) && sira.yontem === "POST" && sira.govde.brut_kg === 34200, "DOM: onaylanınca /sira ile kaydedilir (brüt 34200)");
}

// B3 DOM: birleşik liste ("dün" sabit SIMDI'ye göre; test takvim ilerleyince kırılmasın).
Date.now = () => SIMDI;
await yukle(gunVerisi());
{
  const liste = $("#kantar-bekleyenler");
  const ustListe = liste.querySelector(".panel-kantar-acik-liste").querySelectorAll("article").map((a) => (a.dataset.kabulId ? "k" + a.dataset.kabulId : "s" + a.dataset.siraId));
  esit(ustListe, ["k31", "s21"], "DOM: boş dönüşü beklenenler en eski üstte (kabul 20.12, sıra dün)");
  check(liste.textContent.includes("Boş dönüşü beklenen araçlar (2)"), "DOM: başlık sayısı");
  const isim = liste.querySelector(".panel-kantar-isim-bekleyen").querySelectorAll("article").map((a) => "k" + a.dataset.kabulId);
  esit(isim, ["k33", "k32"], "DOM: isim bekleyenler ayrı grup, en eski üstte");
  check(liste.textContent.includes("İsim bekleyenler (2)"), "DOM: isim bekleyenler başlığı");
  const dugmeAdlari = liste.querySelectorAll("button").map((b) => b.textContent);
  check(dugmeAdlari.filter((x) => x === "Dara gir").length === 2 && !dugmeAdlari.includes("Ön dara"), "DOM: iki kaynakta \"Dara gir\", \"Ön dara\" yok");
  check(dugmeAdlari.includes("Mal sahibi gir") && dugmeAdlari.includes("Aracı tamamla") && dugmeAdlari.includes("İptal"), "DOM: Mal sahibi gir, Aracı tamamla, İptal duruyor");
  check(liste.textContent.includes("isim bekliyor") && liste.textContent.includes("geliş dün 16:20") || liste.textContent.includes("geliş dün"), "DOM: satırda isim bekliyor ve geliş");

  // Dara ≥ brüt engellenir (kabul satırı)
  const kabulSatir = liste.querySelectorAll("article").find((a) => a.dataset.kabulId === "31");
  await kabulSatir.querySelectorAll("button").find((b) => b.textContent === "Dara gir").click();
  const daraGiris = $("#kantar-kabul-dara-31");
  await yaz(daraGiris, "2500");
  const daraForm = daraGiris.parentNode.parentNode.parentNode;
  const daraKaydet = daraForm.querySelectorAll("button").find((b) => b.type === "submit");
  check(daraKaydet.disabled === true && daraForm.textContent.includes("Dara brütten küçük olmalı"), "DOM: kabulde dara = brüt → uyarı, kaydet kapalı");
  await yaz(daraGiris, "600");
  check(daraKaydet.disabled === false && daraForm.textContent.includes("Net (zeytin)") && daraForm.textContent.includes("1.900 kg"), "DOM: net büyük yazılır, kaydet açılır");
  // Sıra satırı aynı form
  const siraSatir = $("#kantar-bekleyenler").querySelectorAll("article").find((a) => a.dataset.siraId === "21");
  await siraSatir.querySelectorAll("button").find((b) => b.textContent === "Dara gir").click();
  const siraDara = $("#kantar-dara-21");
  await yaz(siraDara, "3500");
  const siraForm = siraDara.parentNode.parentNode.parentNode;
  check(siraForm.querySelectorAll("button").find((b) => b.type === "submit").disabled === true && siraForm.textContent.includes("Dara brütten küçük olmalı"), "DOM: sırada dara > brüt → uyarı, kaydet kapalı");
}

// Kabul kapalıyken seçim yok
await yukle(gunVerisi({ kabulAcik: false }));
{
  esit(kap.querySelectorAll("[data-secim]").length, 0, "DOM: kabul kapalı → seçim yok");
  check(Boolean($("#kantar-giris-form")), "DOM: kabul kapalı → yalnız 1. Tartım");
}

// Destek oturumunda plaka ve ad yok
await yukle(gunVerisi({ destek: true }));
{
  const metin = $("#kantar-bekleyenler").textContent;
  check(!metin.includes("34 ABC 123") && metin.includes("Plaka gizli"), "DOM: destek oturumunda listede plaka yok");
  esit(kap.querySelectorAll("[data-secim]").length, 0, "DOM: destek oturumunda kabul seçimi yok");
}
globalThis.setTimeout = zamanlayici;

// ===================================================================== B kaynak denetimleri
{
  const kpK = oku(js, "kantarPanel.js");
  const kbK = oku(js, "kabulPanel.js");
  check(kpK.includes('api("/api/yaghane/sira", "POST", govdeSonuc.govde)'), "1. Tartım API çağrısı değişmedi");
  check(kbK.includes('api("/api/yaghane/kabul", "POST", govde, secenek)'), "kabul API çağrısı değişmedi");
  check(kbK.split('yol: "/api/yaghane/kabul/" + k.id + "/dara",').length === 3, "kabul dara ucu değişmedi");
  const css = oku(yag, "panel.css");
  check(/#kantar-sayfa-kap label[^{]*\{[^}]*font-size: 16px/.test(css), "alan adları en az 16 px");
  check(/#kantar-sayfa-kap button[^{]*\{[^}]*min-height: 48px/.test(css), "düğmeler en az 48 px");
  const SR = await import(pathToFileURL(join(js, "surum.js")).href);
  esit(SR.SURUM, "zs-111", "surum.js zs-111");
  check(oku(yag, "sw.js").includes('const SURUM = "zs-111";') && oku(yag, "sw.js").includes('"/yaghane/js/kantarBekleyen.js"'), "sw.js zs-111 ve yeni dosya listede");
}

// Denetim (tarayıcıda bulundu): açık dara formu her çizimde odağı çekerse yeni aracın kilosu yanlış araca yazılabilir.
{
  const kpKod = oku(js, "kantarPanel.js");
  check(/if \(y\.daraOdakAl\(\)\) \{\s*setTimeout\(\(\) => dara\.giris\.focus\(\), 0\);/.test(kpKod), "kabul dara formu yalnız yeni açıldığında odaklanır");
  check((kpKod.match(/dara\.giris\.focus\(\)/g) || []).length === 2, "dara odağı başka yerde koşulsuz verilmez");
  check((kpKod.match(/kabulDarasiniKapat\(\);/g) || []).length === 2 && (oku(js, "kabulPanel.js").match(/kantarSiraDarasiniKapat\(\);/g) || []).length === 2, "aynı anda yalnız bir aracın dara formu açık (sıra ↔ kabul)");
  check(!oku(js, "kabulPanel.js").includes("Ön dara"), "her yerde aynı ad: Dara gir");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD21 kantar sayfası (web)");
if (bad) {
  process.exitCode = 1;
}
