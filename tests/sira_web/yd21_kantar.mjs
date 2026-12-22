// YD21 — ofisteki Kantar sayfası sadeleşsin.
// A: aynı araç iki kez açılmasın — ortak saf denetim (sıradaki açık tartım + isim bekleyen kabul), iki giriş formu da
//    kullanır ve kaydet düğmesini kapatır; üst arama ve bekleyen listesi isim bekleyen kabulleri de bulur; destekte
//    plaka ve ad yok; 24 saatten eski plakasız araçta "plaka silindi".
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
  check(/icerdekiAracBul\(yazilan, veri\.sira, veri\.kabuller, kabulPlakasi\)/.test(islevGovdesi(kb, "kabulIcerdekiArac")), "kabul formu da aynı fonksiyonu kullanır");
  const arac = islevGovdesi(kb, "aracAcKarti");
  check(/gonderBtn\.disabled = gonderiliyor \|\| Boolean\(bulunan\);/.test(arac) && /plakaGiris\.addEventListener\("input", icerdeGuncelle\);/.test(arac), "kabul formu: plaka yazılırken uyarı, kaydet kapanır");
  const kabulGonder = arac.slice(arac.indexOf('form.addEventListener("submit"'));
  check(kabulGonder.indexOf("if (icerdeGuncelle())") > 0 && kabulGonder.indexOf("if (icerdeGuncelle())") < kabulGonder.indexOf('api("/api/yaghane/kabul"'), "kabul formu: gönderirken yeniden denetlenir");
  check(arac.includes("icerdeKutusuDoldur(icerdeKap, bulunan)"), "kabul formunda aynı uyarı kutusu");
  check(/\{ git: kabulKaydinaGit \}/.test(kb), "\"Kaydına git →\" kabul kaydını açar");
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
  const liste = islevGovdesi(kp, "acikTartimlarKarti");
  check(/const kabulBulunan = destek \? \[\] : aramaKabulSonuclari\(/.test(liste) && liste.includes('"Kantarda göster"'), "bekleyen listesindeki arama da kabulü bulur (destekte değil)");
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

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD21 kantar sayfası (web)");
if (bad) {
  process.exitCode = 1;
}
