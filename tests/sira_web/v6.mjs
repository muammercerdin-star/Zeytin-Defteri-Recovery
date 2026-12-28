// YD5 web testleri: yeni panel düzeni (v6) "Günlük iş". Saf hesaplar (v6Hesap.js) sabit örneklerle; kabuk, sayfa
// yapıları, CSS kapsamı (yalnız html.yeni-panel), CSP, sw.js ve eski görünüm/havuzcu DOM'unun değişmediği kaynak
// üzerinden sınanır. Rastgele veri yok; her çalıştırmada aynı sonuç.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const web = join(root, "web/sira");
const yag = join(web, "yaghane");
const js = join(yag, "js");

const H = await import(pathToFileURL(join(js, "v6Hesap.js")).href);
const PM = await import(pathToFileURL(join(js, "panel-menu.js")).href);
const TV = await import(pathToFileURL(join(js, "tv.js")).href);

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
function oku(...yol) {
  return readFileSync(join(...yol), "utf8");
}
function sha(metin) {
  return createHash("sha256").update(metin).digest("hex");
}
/** CSS'teki seçiciler (yorumlar ve @media başlıkları atılır). */
function seciciler(css) {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/@media[^{]*\{/g, "")
    .split("}")
    .map((k) => k.split("{")[0].trim())
    .filter(Boolean)
    .flatMap((k) => k.split(",").map((x) => x.trim()))
    .filter(Boolean);
}

// Sabit örnek gün (v6 görsellerindeki durumun sayıları; isim yok).
const GUN = "2026-12-10";
const SIMDI = Date.parse("2026-12-10T22:25:00Z");
function ornek() {
  return {
    gun: GUN,
    simdi: SIMDI,
    ozet: { bekleyen: 1, bekleyen_kg: 2700, biter: "02:00", islenen_kg: 900, yag_kg: 150 },
    ayar: { ucret_kg: 5, hak_orani: 10, kasa_acik: 1, kasa_gunu: GUN, kapasite_kg_saat: 1000, yag_birimi: "litre" },
    isabet: {},
    sira: [
      { id: 1, sira_no: 1, kod: "8216", durum: "bitti", gun: GUN, kg: 900, yag_kg: 150, ucret_kg: 5, hak_yag: 15, teslim: null, gelis: SIMDI - 3 * 3600000 },
      { id: 2, sira_no: 2, kod: "1111", durum: "bitti", gun: GUN, kg: 0, yag_kg: null, ucret_kg: null, hak_yag: 0, teslim: SIMDI - 600000 },
      { id: 3, sira_no: 3, kod: "2222", durum: "iptal", gun: GUN, kg: 300 },
      { id: 4, sira_no: 4, kod: "2963", durum: "sirada", konum: 1, kg: 2700, tahmini: "01:30" },
    ],
  };
}

// ---------------------------------------------------------------- 1) Menü sırası ve kabuk
{
  const v6Menu = [
    // Fabrika akışı (11.12.2026): kantar → yeni müşteri → sıra → teslim; PARA, MÜŞTERİ'den önce; TV Yönetim'de.
    ["Günlük iş", ["ozet", "kantar", "yeni", "sira", "teslim", "bitenler"]],
    ["Para", ["kasa", "cari", "gunsonu"]],
    ["Müşteri ve stok", ["ureticiler", "depo", "ambalaj", "pirina"]],
    ["Rapor ve işletme", ["rapor", "masraflar", "kayitlar", "bakim", "iz"]],
    ["Yönetim", ["ayarlar", "anahtar", "kullanicilar", "tv", "kullanim"]],
  ];
  const gruplar = PM.menuGruplari(PM.MENU).map((g) => [g.grup, g.ogeler.map((o) => o.id)]);
  esit(gruplar, v6Menu, "menü grupları ve sırası fabrika akışına göre");
  esit(PM.MENU.find((o) => o.id === "yeni").kisayol, "F2", "Yeni müşteri F2");
  const kapali = PM.gorunurOgeler(PM.MENU, {}).map((o) => o.id);
  check(!kapali.includes("kantar") && !kapali.includes("kasa") && !kapali.includes("depo") && !kapali.includes("bakim"), "modül kapalıyken koşullu öğeler gizli (kosul kuralı korunur)");
  esit(PM.ogeAdi(PM.MENU.find((o) => o.id === "teslim"), { kasa_acik: 1 }), "Teslim ve tahsilat", "kosulAd korunur");
}

// ---------------------------------------------------------------- 2) HTML yapısı ve v6 kapsamı
{
  const ofis = oku(yag, "ofis.html");
  check(ofis.includes('<div id="acilis-ekran" class="acilis-ekran"'), "YD71: ofis.html açılış ekranını taşır");
  check(!ofis.includes('id="gorunum-dugme"') && !ofis.includes("Yeni görünüm solda menülü"), "YD71: ofis.html görünüm düğmesi kalktı");
  check(ofis.includes("Şifreli isimler teslimden 24 saat sonra (yağını almamış müşteride gelişten en çok 7 gün), maskeler 24 saat, sıra ve numarasız SMS durum satırları 90 gün sonra silinir."), "YD71: gizlilik ve saklama süresi paragrafı korundu");
  const havuzcu = oku(yag, "havuzcu.html");
  check(havuzcu.includes('<link rel="stylesheet" href="/yaghane/cihaz.css">') && havuzcu.includes('<script src="/yaghane/js/havuzcuAcilis.js"></script>'), "YD71: havuzcu.html cihaz.css ve havuzcuAcilis.js'i baştan yükler");
  check(!havuzcu.includes("v6"), "havuzcu v6 dosyalarını yüklemez");
  const bas = ofis.slice(0, ofis.indexOf("<body>"));
  check(bas.indexOf('href="/yaghane/panel.css"') < bas.indexOf('href="/yaghane/v6.css"') && bas.includes('<link rel="stylesheet" href="/yaghane/v6.css">'), "v6.css panel.css'ten sonra yüklenir");
  const css = oku(yag, "v6.css");
  const kapsamsiz = seciciler(css).filter((x) => !x.startsWith("html.yeni-panel"));
  esit(kapsamsiz, [], "v6.css'in her kuralı html.yeni-panel altında (eski görünümde hiçbir kural uygulanmaz)");
  check(!/!important/.test(css), "v6.css !important kullanmaz");
}

// ---------------------------------------------------------------- 3) panel.js bağlantıları yalnız yeni görünümde
{
  const pj = oku(js, "panel.js");
  check(pj.includes('import { v6Kur, v6Sayfa, v6Verisi } from "./v6Kabuk.js";'), "panel.js v6Kabuk'u içe aktarır");
  // YD18.2: tam kabuk tamKabuguKur() içinde; destek oturumundan dönüşte kantarKilitli sıfırlanır.
  check(pj.includes("  panel.kuruldu = true;\n  panel.kantarKilitli = false;\n  v6Kur(panel.kaplar);\n"), "v6Kur yalnız kur() içinde (eski görünümde kur çalışmaz)");
  check(/if \(typeof document !== "undefined"\) \{\s+document\.documentElement\.classList\.add\("yeni-panel"\);\s+kur\(\);/.test(pj), "YD71: kur her zaman yeni-panel ile çalışır");
  check(pj.includes("  raporPanelSayfa(panel.sayfa);\n  v6Sayfa(panel.sayfa);\n"), "v6Sayfa sayfaGoster sonunda");
  check(pj.includes("  raporPanelVerisi(veri, anahtarDurumu);\n  v6Verisi(veri, anahtarDurumu, cariV6Hareketleri());\n"), "v6Verisi panelVerisi içinde (kuruldu korumasının ardında)");
  const kb = oku(js, "v6Kabuk.js");
  check(/export function v6Sayfa\(sayfa\) \{\s+if \(!k\.kuruldu\) \{\s+return;/.test(kb), "v6Sayfa kurulmadan çalışmaz");
  check(/export function v6Verisi\(veri, anahtarDurumu, cariHareketler = null\) \{\s+if \(!k\.kuruldu\) \{\s+return;/.test(kb), "v6Verisi kurulmadan çalışmaz");
  check(kb.includes('document.querySelector(".panel-araclar .ara-kutu")') && kb.includes("satir.append(araKutu)"), "arama: mevcut .ara-kutu taşınır (yeni arama yok)");
  check(kb.includes('attributeFilter: ["class"]') && kb.includes('classList.toggle("v6-yeni-acik"'), "yeni müşteri modu formun görünürlüğünü izler");
}

// ---------------------------------------------------------------- 4) Yönetim sayfalarında yalnız Saha modu
{
  const css = oku(yag, "v6.css");
  esit(H.YONETIM_SAYFALARI, ["ayarlar", "anahtar", "kullanicilar", "kullanim"], "yönetim sayfaları");
  for (const s of H.YONETIM_SAYFALARI) {
    check(css.includes('html.yeni-panel.v6[data-sayfa="' + s + '"] .panel-araclar > :not(#saha-ust-dugme)'), s + ": üst barda yalnız Saha modu");
  }
  check(oku(js, "panel.js").includes('sahaAnahtariDugmesi("saha-ust-dugme")'), "Saha modu düğmesinin id'si saha-ust-dugme");
}

// ---------------------------------------------------------------- 5) CSP, ek istek ve iş mantığı yasakları
{
  const dosyalar = ["v6Hesap.js", "v6Kabuk.js", "v6Gosterge.js", "v6Gunluk.js", "tvV6.js"];
  for (const d of dosyalar) {
    const k = oku(js, d);
    check(!/style=|\.style\b|innerHTML|insertAdjacentHTML|outerHTML/.test(k), d + ": satır içi stil ve HTML yok (CSP)");
    check(!/fetch\(|\bapi\(|XMLHttpRequest|sendBeacon/.test(k), d + ": ek istek yok");
    check(!/kayitSifrele|kayitCoz|localStorage\.setItem|op_id|islemKimligi/.test(k), d + ": şifreleme, para yazımı, kuyruk yok");
  }
  const sw = oku(yag, "sw.js");
  check(/const SURUM = "zs-\d+";/.test(sw), "sw.js SURUM zs-NN (YD1 sonrası)");
  for (const d of ["/yaghane/v6.css", "/yaghane/js/v6Hesap.js", "/yaghane/js/v6Kabuk.js", "/yaghane/js/v6Gosterge.js", "/yaghane/js/v6Gunluk.js"]) {
    check(sw.includes('"' + d + '",'), "sw.js önbellek listesinde " + d);
  }
}

// ---------------------------------------------------------------- 6) Üç üst kart (Gösterge) sabit örnekle
{
  const v = ornek();
  const kartlar = H.v6UstKartlar(v, null, false);
  esit(kartlar.map((k) => k.id), ["sira", "uretim", "kasa"], "üç kart sırası");
  esit(kartlar.map((k) => k.etiket), ["Sıra & hat durumu", "Üretim & randıman", "Bugünkü para"], "kart başlıkları");
  esit([kartlar[0].deger, kartlar[0].alt, kartlar[0].satir], ["1 kişi bekliyor", "2.700 kg zeytin · tahmini bitiş: 02:00", "Hat boş · sıradaki başlatılabilir"], "sıra kartı (YD19.2: hat boş, bekleyen var)");
  esit([kartlar[1].deger, kartlar[1].satir, kartlar[1].satirAlt, kartlar[1].satirEk], ["900 kg zeytin → 150 lt yağ", "Ortalama randıman: 6 kg/lt", "2 müşteri · yağı yazılmamış 1 kayıt", "Sezon ortalaması: —"], "üretim kartı (P1: yağsız notu var, sezon verisi yok → —)");
  esit([kartlar[2].deger, kartlar[2].alt, kartlar[2].satir], ["—", "kasa okunamadı", "Alınan: —"], "kasa kartı: defter açık ama satır yok → — (P4)");
  const kasaSatir = [
    { yon: "G", tutar_kurus: 450000, sekil: "nakit", kaynak: "CARI", iptal: 0 },
    { yon: "G", tutar_kurus: 40000, sekil: "havale", kaynak: "GIRIS", iptal: 0 },
    { yon: "C", tutar_kurus: 10000, sekil: "nakit", kaynak: "MASRAF", iptal: 0 },
    { yon: "G", tutar_kurus: 99900, sekil: "nakit", kaynak: "CARI", iptal: 1 },
  ];
  const k2 = H.v6UstKartlar(v, kasaSatir, true)[2];
  // YD17.1 (K8b): Göstergede "Çekmecedeki nakit" ve "Kart" ayrı satır (4.500 nakit - 100 nakit masraf = 4.400; 0 kart; 400 havale).
  esit([k2.deger, k2.alt, k2.rozet, k2.baglanti.href], ["Bugünkü nakit: 4.400 TL", "Kart: 0 TL · Havale: 400 TL", "Gün sonu açık", "#kasa"], "kasa kartı (iptal sayılmaz, nakit ve kart ayrı)");
  esit(H.kasaSekilOzeti(kasaSatir), ["Nakit: 4.500 TL", "Kart: 0 TL", "IBAN / Havale: 400 TL", "Bugün alınan hak yağı: —"], "kasa şekil özeti (P5)");
  esit(H.kasaSekilOzeti(null), null, "kasa yoksa şekil özeti yok");
  const kapali = ornek();
  kapali.ayar.kasa_acik = 0;
  const k3 = H.v6UstKartlar(kapali, null, false)[2];
  esit([k3.deger, k3.alt, k3.baglanti], ["—", "kasa defteri kapalı", null], "kasa kapalıyken —, bağlantı yok");
  const islenen = ornek();
  islenen.sira[3].durum = "isleniyor";
  islenen.sira[3].baslama = SIMDI - 30 * 60000;
  esit([H.v6UstKartlar(islenen, null, false)[0].satir, H.v6UstKartlar(islenen, null, false)[0].satirEk], ["Hatta: Sıra 4 · Kod 2963", "biter ~01:30"], "hatta işlenen: ad yok, sıra no ve kod");
  const durakli = ornek();
  durakli.ayar.duraklama = SIMDI;
  esit(H.v6UstKartlar(durakli, null, false)[0].alt, "2.700 kg zeytin · tahmini bitiş: duraklatıldı", "duraklamada tahmin gizli");
  esit(H.v6UstKartlar(null, null, false), [], "veri yoksa kart yok");
}

// ---------------------------------------------------------------- 7) Dikkat şeridi ve randıman noktaları
{
  const v = ornek();
  const s = H.dikkatSeridi(v, "tamam", SIMDI);
  esit(s, null, "uyarı yoksa şerit yok");
  const a = H.dikkatSeridi(v, "yok", SIMDI);
  check(a && a.sayi === 1 && a.maddeler[0].startsWith("Fabrika anahtarı: ") && a.dugme.href === "#anahtar", "anahtar uyarısı şeritte, düğme #anahtar");
  const kantarli = ornek();
  kantarli.ayar.kantar_acik = 1;
  kantarli.sira[3].brut_kg = 4240;
  kantarli.sira[3].dara_kg = null;
  kantarli.sira[3].gelis = SIMDI - 2 * 3600000;
  const kd = H.dikkatSeridi(kantarli, "tamam", SIMDI);
  check(kd && kd.dugme.href === "#kantar" && kd.dugme.ad === "Darayı onayla →", "dara bekleyen varsa Darayı onayla → #kantar");
  esit(H.randimanSayisi("4,8"), 4.8, "randıman metni sayıya");
  esit(H.randimanSayisi(""), null, "boş randıman");
  const seri = { gunler: [{ gun: "a", etiket: "Per", randiman: "" }, { gun: "b", etiket: "Cum", randiman: "4,8" }, { gun: "c", etiket: "Çar", randiman: "6", bugun: true }] };
  esit(H.randimanNoktalari(seri).map((x) => x.basamak), [null, 80, 100], "randıman noktası basamakları (en büyük 100)");
  esit(H.randimanNoktalari(null), [], "seri yoksa nokta yok");
}

// ---------------------------------------------------------------- 8) Gösterge yapısı (v6-01)
{
  const gs = oku(js, "v6Gosterge.js");
  for (const id of ["v6-ust-kartlar", "v6-dikkat", "v6-bekleyenler", "v6-randiman", "v6-ozet-alt", "v6-ozet-stok"]) {
    check(gs.includes('"' + id + '"'), "gösterge kimliği " + id);
  }
  check(gs.includes('for (const id of ["sira", "uretim", "kasa"])') && gs.includes('kart.id = "v6-kart-" + id;'), "üç kart kimliği v6-kart-sira/uretim/kasa");
  check(!gs.includes('"Kasa & günlük hareketler"') && gs.includes('"Yağ deposu & stok durumu"') && gs.includes('"Son 7 gün · işlenen zeytin ve günlük randıman"'), "bölüm başlıkları");
  check(!gs.includes('$("ozet-kasa")') && gs.includes('$("ozet-depo")'), "YD19.2: kasa kartı taşınmaz (gizli kalır), stok kartı taşınır (yeniden yazılmaz)");
  check(gs.includes('"v6-nokta v6-r-" + n.basamak'), "randıman noktası basamak sınıfıyla (satır içi stil yok)");
  const css = oku(yag, "v6.css");
  const tvh = oku(yag, "tv.html");
  check(tvh.includes('<link rel="stylesheet" href="/yaghane/tv.css">\n<link rel="stylesheet" href="/yaghane/tv-v6.css">'), "tv-v6.css tv.css'ten sonra");
  const govde = tvh.slice(tvh.indexOf("<body"));
  esit(sha(govde), "1d0972110489e4495b83daa8430284b86e83eafec3bb62c185e69fa64632189d", "tv.html <body> origin/main (cbc1de3) ile aynı (varsayılan TV DOM'u)");
  check(!govde.includes("tv6") && govde.includes('id="ayar-tam-ad"'), "tv.html gövdesi değişmedi; Tam ad ayarı yerinde");
  const tvjs = oku(js, "tv.js");
  check(tvjs.includes('import { tvV6Ciz } from "./tvV6.js";') && tvjs.includes("  cagriCiz(v);\n  tvV6Ciz(v);\n}"), "tv.js yalnız ekranCiz sonunda tvV6Ciz çağırır");
  const sw = oku(yag, "sw.js");
  check(sw.includes('"/yaghane/tv-v6.css",') && sw.includes('"/yaghane/js/tvV6.js",'), "TV v6 dosyaları sw önbelleğinde");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD5 v6 yeni panel düzeni (web)");
process.exit(bad ? 1 : 0);
