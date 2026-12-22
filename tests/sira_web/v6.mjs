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
    ["Para", ["kasa", "masraflar", "gunsonu"]],
    ["Müşteri", ["ureticiler", "cari"]],
    ["Stok", ["depo", "ambalaj", "pirina"]],
    ["Rapor ve işletme", ["rapor", "kayitlar", "bakim", "iz"]],
    ["Yönetim", ["ayarlar", "anahtar", "kullanicilar", "tv", "kullanim"]],
  ];
  const gruplar = PM.menuGruplari(PM.MENU).map((g) => [g.grup, g.ogeler.map((o) => o.id)]);
  esit(gruplar, v6Menu, "menü grupları ve sırası fabrika akışına göre");
  esit(PM.MENU.find((o) => o.id === "yeni").kisayol, "F2", "Yeni müşteri F2");
  const kapali = PM.gorunurOgeler(PM.MENU, {}).map((o) => o.id);
  check(!kapali.includes("kantar") && !kapali.includes("kasa") && !kapali.includes("depo") && !kapali.includes("bakim"), "modül kapalıyken koşullu öğeler gizli (kosul kuralı korunur)");
  esit(PM.ogeAdi(PM.MENU.find((o) => o.id === "teslim"), { kasa_acik: 1 }), "Teslim ve tahsilat", "kosulAd korunur");
}

// ---------------------------------------------------------------- 2) Eski görünüm ve havuzcu değişmez
{
  const ofis = oku(yag, "ofis.html");
  const govde = ofis.slice(ofis.indexOf("<body>"));
  // Bu özetler origin/main cbc1de3'ten alındı; eski görünümün DOM'u (body) ve havuzcu ekranı birebir aynı kalmalı.
  esit(sha(govde), "3a5daec4bb674e3e0c7204f5053fa5d8d2c861b99c5c28050bd0825348eb0de6", "ofis.html <body> (eski görünüm DOM) değişmedi (YD17.2-C4/D ve YD19.4: yalnız gizlilik notundaki saklama süresi güncellendi)");
  esit(sha(oku(yag, "havuzcu.html")), "686a9535aebf250aa2b194711b0b40b2f7314ff339ed74683cfe109e197b7efe", "havuzcu.html değişmedi");
  check(!oku(yag, "havuzcu.html").includes("v6"), "havuzcu v6 dosyalarını yüklemez");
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
  check(/if \(yeniGorunumMu\(\)\) \{\s+kur\(\);/.test(pj), "kur yalnız yeni görünümde");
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
  esit([k2.deger, k2.alt, k2.rozet, k2.baglanti.href], ["Çekmecedeki nakit: 4.400 TL", "Kart: 0 TL · Havale: 400 TL", "Gün sonu açık", "#kasa"], "kasa kartı (iptal sayılmaz, nakit ve kart ayrı)");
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
  for (let i = 0; i <= 100; i += 5) {
    check(css.includes("html.yeni-panel.v6 .v6-r-" + i + " { bottom: " + i + "%; }"), "randıman basamağı " + i);
  }
  check(css.includes("html.yeni-panel.v6 #ozet-kartlar { display: none; }"), "T2'nin altı küçük kartı yalnız v6'da gizli (DOM'da kalır)");
  check(!/#ozet-hat \{[^}]*display: none/.test(css) && !/#ozet-hat( [^,{]*)?(\.panel-hat|panel-ilerleme|panel-siradaki|panel-hat-bitti)/.test(css), "hat durumu (Bitti · yağı yaz, ilerleme, sıradakiler) görünür kalır");
  check(css.includes("html.yeni-panel.v6 #ozet-dikkat { display: none; }"), "YD19.2: T2 Dikkat kutusu yeni görünümde gizli (uyarılar üstte tek yerde)");
  const go = oku(js, "gosterge.js");
  const getir = go.slice(go.indexOf("export function gostergeHaftaSerisi"));
  check(getir.length > 0 && !/api\(|await|g\.[a-z]+ =/.test(getir), "gostergeHaftaSerisi salt okunur (istek ve atama yok)");
  const kd = oku(js, "kasaDefteri.js");
  const kg = kd.slice(kd.indexOf("export function kasaBugunSatirlari"), kd.indexOf("// ---------------------------------------------------------------- panel bağlantısı"));
  check(kg.includes("export function kasaBugunSatirlari") && !/api\(|await|d\.[a-z]+ =|\.set\(|\.delete\(|kayit/.test(kg), "kasaBugunSatirlari salt okunur (istek, yazma, şifreleme yok)");
  check(kg.includes("b.satirlar.slice()"), "kasa satırlarının kopyası döner");
}

// ---------------------------------------------------------------- 9) Yeni müşteri & tartım (v6-02; YD17.1 K5)
{
  const gu = oku(js, "v6Gunluk.js");
  for (const id of ["v6-yeni-onizleme", "v6-yeni-net", "v6-sira-ozeti"]) {
    check(gu.includes('"' + id + '"'), "yeni müşteri kimliği " + id);
  }
  check(!gu.includes('"v6-yeni-sira"') && !gu.includes("VERİLECEK SIRA:"), "K5: Verilecek sıra #N kaldırıldı");
  check(!/\.value\s*=[^=]|\.checked\s*=[^=]|\.click\(\)|requestSubmit|\.submit\(|dispatchEvent/.test(gu), "v6Gunluk form alanlarına yazmaz, göndermez, tıklamaz");
  check(!/\.append\(\$\(|\.prepend\(\$\(|insertBefore|replaceWith|\.remove\(\)/.test(gu), "mevcut form alanları yerinden oynatılmaz (#y-kg üst kutusu .ayarlar'ın doğrudan çocuğu kalır)");
  check(gu.includes('form.addEventListener("input", onizlemeCiz);'), "önizleme yalnız alan değişince okunur");
  const ofis = oku(yag, "ofis.html");
  check(ofis.includes("Telefon (isteğe bağlı — sırası gelince aramak için; bu cihazda kalır)"), "telefon: bu cihazda kalır notu yerinde");
  check(oku(js, "kantarPanel.js").includes("kgKutu.after(kutu);"), "K5: kantarPanel #yk-kutu'yu #y-kg kutusunun sonrasına ekler");
  const css = oku(yag, "v6.css");
  check(css.includes('html.yeni-panel.v6.v6-yeni-acik .panel-sayfa[data-sayfa="sira"] { display: none; }'), "form açıkken sıra içeriği gizli");
  check(css.includes('html.yeni-panel.v6:not(.saha-modu):not([data-sayfa="sira"]) #yeni-form { display: none; }'), "başka sayfada yeni müşteri formu gizli");
  check(
    css.includes("> div:has(#y-ad) { order: 1; }") &&
      css.includes("> div:has(.kap-sec) { order: 2; }") &&
      css.includes("> #y-kasa-kutu { order: 3; }") &&
      css.includes("> div:has(#y-kg) { order: 4; }") &&
      css.includes("> #yk-kutu { order: 5; }"),
    "K5: yeni müşteri form alanları doğal sırada (İsim → nasıl geldi → çuval → kilo → araçla tartılacak)"
  );
  // Önizleme hesapları (kantar.js netKiloHesapla ile aynı kural)
  const n1 = H.netOnizleme({ brut: "4240", dara: "1540" });
  esit([n1.kg, n1.gecici, n1.metin], [2700, false, "(4.240 kg brüt − 1.540 kg dara)"], "net = brüt − dara");
  const n2 = H.netOnizleme({ brut: "3420", tahminiDara: "1450" });
  esit([n2.kg, n2.gecici, n2.metin], [1970, true, "(3.420 kg brüt − 1.450 kg yaklaşık boş araç)"], "tahmini dara ile geçici net");
  esit(H.netOnizleme({ brut: "100", dara: "200" }).hata, "Dara 0 ile brüt kilo arasında olmalı.", "hatalı darada kantar.js hatası");
  esit([H.netOnizleme({ kg: "850" }).kg, H.netOnizleme({ kg: "850" }).metin], [850, "(elle girilen kilo)"], "kantar kapalıyken Kilo alanı");
  esit(H.netOnizleme({}).kg, null, "boş form → net yok");
  esit(H.siraOnizleme(ornek()), { no: 5, sonTahmini: "~02:00" }, "verilecek sıra: en büyük no + 1, sıra sonu tahmini");
  const d = ornek();
  d.ayar.duraklama = SIMDI;
  esit(H.siraOnizleme(d).sonTahmini, "", "duraklamada tahmin yok");
  esit(H.siraOnizleme(null), { no: 1, sonTahmini: "" }, "veri yokken sıra 1");
  esit(H.siraOzetiMetni(ornek()), "1 kişi bekliyor (2.700 kg) · Sıradaki: #4 Kod 2963", "bugünkü sıra özeti (isim yok)");
  esit(H.siraOzetiMetni(null), "—", "veri yokken —");
}

// ---------------------------------------------------------------- 10) Kantar (v6-03): yalnız CSS
{
  const css = oku(yag, "v6.css");
  const kantarKurallari = seciciler(css).filter((x) => x.includes("panel-kantar"));
  check(kantarKurallari.length >= 10 && kantarKurallari.every((x) => x.startsWith("html.yeni-panel.v6 ")), "kantar görünümü yalnız v6 CSS kurallarıyla");
  check(css.includes('content: "● STABİL"') && css.includes(".panel-kantar-deger.kararli::after"), "STABİL göstergesi mevcut kararli sınıfına bağlı");
  for (const d of ["v6Hesap.js", "v6Kabuk.js", "v6Gosterge.js", "v6Gunluk.js"]) {
    const k = oku(js, d);
    check(!/from "\.\/kantarPanel\.js"|"F4"|"F5"|"F8"|"F9"|serialSupported|navigator\.serial/.test(k), d + ": kantar mantığına ve F4/F5/F8/F9 kısayollarına dokunmaz");
  }
  check(!/"F4"|"F8"/.test(oku(js, "panel-menu.js")), "F4/F8 kısayolu eklenmedi (iş emri: mevcut değilse ekleme)");
}

// ---------------------------------------------------------------- 11) Teslim ve tahsilat (v6-04)
{
  const gu = oku(js, "v6Gunluk.js");
  for (const id of ["v6-teslim-ust", "v6-teslim-cipler", "v6-teslim-kartlar", "v6-teslim-liste-baslik"]) {
    check(gu.includes('"' + id + '"'), "teslim kimliği " + id);
  }
  check(gu.includes('ozetKarti("teslim-kisi"), ozetKarti("teslim-yag"), ozetKarti("teslim-ucret")'), "üç teslim kartı");
  check(gu.includes('"Teslimat bekleyenler listesi"'), "liste başlığı");
  check(!/from "\.\/kasa\.js"|from "\.\/cari\.js"|from "\.\/stok\.js"/.test(gu), "v6Gunluk kasa/cari/stok modüllerini içe aktarmaz (para formlarına dokunmaz)");
  const kasaIthal = gu.match(/import \{[^}]*\} from "\.\/kasaDefteri\.js";/g) || [];
  esit(kasaIthal, ['import { kasaBugunSatirlari } from "./kasaDefteri.js";'], "kasaDefteri'nden yalnız salt okunur kasaBugunSatirlari");
  esit(H.TESLIM_CIPLERI.map((c) => c.href), ["#teslim", "#bitenler", "#cari"], "teslim çipleri mevcut sayfalara gider");
  esit(H.TESLIM_CIPLERI.find((c) => c.sayfa === "cari").kosul, "kasa_acik", "Cari hesaplar çipi yalnız kasa açıkken");
  const kartlar = H.teslimOzeti(ornek());
  esit(kartlar.map((k) => k.id), ["teslim-kisi", "teslim-yag", "teslim-ucret"], "teslim kart sırası");
  esit(kartlar.map((k) => k.deger), ["1 kişi", "150 lt", "4.500 TL"], "teslim kartları (yalnız bitmiş ve teslim edilmemiş)");
  esit(kartlar[0].alt, "Sıra 1 · Kod 8216", "teslim bekleyen kimliği (isim yok)");
  esit(kartlar[1].alt, "Randıman: 6 kg/lt · 900 kg zeytin", "yağ kartı alt satırı");
  const fiyatsiz = ornek();
  fiyatsiz.sira[0].ucret_kg = null;
  fiyatsiz.sira[0].yag_kg = null;
  esit(H.teslimOzeti(fiyatsiz)[2].deger, "4.500 TL", "yağı yazılmamış (dondurulmuş fiyatsız) kayıt ayar TL/kg ile dahil (C12)");
  fiyatsiz.ayar.ucret_kg = null;
  esit(H.teslimOzeti(fiyatsiz)[2].deger, "—", "ayar ve satır fiyatı ikisi de yoksa ücret —");
  const bos = ornek();
  bos.sira = [];
  esit(H.teslimOzeti(bos).map((k) => k.deger), ["0 kişi", "—", "—"], "teslim bekleyen yoksa");
  const css = oku(yag, "v6.css");
  check(css.includes('html.yeni-panel.v6:not([data-sayfa="teslim"]) #v6-teslim-ust'), "teslim üst bölümü yalnız teslim sayfasında");
  check(css.includes("html.yeni-panel.v6 .panel-teslim {") && css.includes("html.yeni-panel.v6 .panel-teslim-sag {"), "#teslim/ID iki sütun düzeni yalnız CSS ile");
}

// ---------------------------------------------------------------- 12) Bitenler (v6-05)
{
  const gu = oku(js, "v6Gunluk.js");
  for (const id of ["v6-bitenler-ust", "v6-bitenler-cipler", "v6-bitenler-kartlar", "v6-bitenler-liste-baslik", "v6-gunsonu-git"]) {
    check(gu.includes('"' + id + '"'), "bitenler kimliği " + id);
  }
  check(gu.includes('ozetKarti("biten-kisi"), ozetKarti("biten-yag"), ozetKarti("biten-tahsilat"), ozetKarti("biten-hak")'), "dört bitenler kartı");
  check(gu.includes('"Tamamlanan işlemler arşivi · Bugün"'), "arşiv başlığı");
  esit(H.BITENLER_SUZGECLERI.map((c) => c.deger), ["", "teslim", "bitti", "iptal"], "bitenler süzgeç değerleri (yalnız /gun durumu)");
  esit([H.suzgecDegeri("teslim"), H.suzgecDegeri("nakit"), H.suzgecDegeri(undefined)], ["teslim", "", ""], "bilinmeyen süzgeç → Tümü");
  const css = oku(yag, "v6.css");
  for (const [d, sinif] of [["teslim", "teslim"], ["bitti", "bitti"], ["iptal", "iptal"]]) {
    check(css.includes('html.yeni-panel.v6[data-sayfa="bitenler"][data-v6-suzgec="' + d + '"] #biten-tablo tr:not(:has(.durum.' + sinif + '))'), "süzgeç CSS: " + d);
  }
  const of = oku(js, "ofis.js");
  check(of.includes('el("span", "durum teslim", "Teslim edildi")') && of.includes('el("span", "durum " + s.durum, adlar[s.durum])'), "süzgecin dayandığı durum sınıfları ofis.js'te");
  const v = ornek();
  const k = H.bitenlerOzeti(v, null);
  esit(k.map((x) => x.id), ["biten-kisi", "biten-yag", "biten-tahsilat", "biten-hak"], "bitenler kart sırası");
  esit(k.map((x) => x.deger), ["1 kişi", "900 kg → 150 lt", "—", "—"], "bitenler kartları (P5: kasa ve stok yok → tahsilat ve hak yağı —)");
  esit(k[3].alt, "alınan hak yağı · emanet: —", "emanet verisi yok → — (P5)");
  const kasa = [
    { yon: "G", tutar_kurus: 490000, sekil: "nakit", kaynak: "CARI", iptal: 0 },
    { yon: "G", tutar_kurus: 20000, sekil: "nakit", kaynak: "GIRIS", iptal: 0 },
    { yon: "C", tutar_kurus: 5000, sekil: "nakit", kaynak: "CARI", iptal: 0 },
  ];
  esit(H.bitenlerOzeti(v, kasa)[2].deger, "4.900 TL", "kapanan tahsilat: yalnız CARI kaynaklı girişler");
}

// ---------------------------------------------------------------- 13) TV (v6-13): yalnız ?gorunum=yeni, isim kısaltılmış
{
  esit(H.tvGorunumu("", null), { secim: "eski", kaydet: false }, "TV varsayılanı bugünkü düzen");
  esit(H.tvGorunumu("", "yeni"), { secim: "yeni", kaydet: false }, "kayıtlı zd_gorunum=yeni ile v6");
  esit(H.tvGorunumu("?gorunum=yeni", null), { secim: "yeni", kaydet: true }, "?gorunum=yeni açar ve kaydeder");
  esit(H.tvGorunumu("?gorunum=eski", "yeni"), { secim: "eski", kaydet: true }, "?gorunum=eski kapatır");
  esit(H.tvGorunumu("?gorunum=x", "baska"), { secim: "eski", kaydet: false }, "geçersiz değer → bugünkü düzen");
  // İsim varsayılanı: kısaltılmış; tam ad yalnız mevcut "Tam ad göster" ayarıyla (tv.js aynı; v6 isim yazmaz).
  esit(TV.adSecimi("Mehmet Yılmaz", false, "3041"), "Mehmet Y.", "TV varsayılanı kısaltılmış ad");
  esit(TV.adSecimi("Mehmet Yılmaz", true, "3041"), "Mehmet Yılmaz", "tam ad yalnız ayar açıkken");
  esit(TV.adSecimi("", true, "3041"), "Kod 3041", "ad çözülemezse kod");
  esit(TV.tvAyarOku(null).tamAd, false, "Tam ad göster varsayılan kapalı");
  esit(TV.tvAyarOku('{"tamAd":"evet"}').tamAd, false, "tam ad yalnız açıkça true ise");
  const tvj = oku(js, "tvV6.js");
  check(!/adSecimi|adCoz|kisalt|gosterilenAd|ad_sifreli/.test(tvj), "tvV6 isim çözmez ve yazmaz (isimler tv.js'te kısaltılmış)");
  check(!/Ortehan|ORTEHAN/i.test(tvj + oku(yag, "tv-v6.css")), "fabrika adı sabit yazılmaz");
  check(/if \(!t\.acik \|\| !t\.kuruldu \|\| !v\) \{\s+return;/.test(tvj), "varsayılan TV'de tvV6Ciz hiçbir şey yapmaz");
  check(tvj.includes('document.documentElement.classList.add("tv-v6");') && /if \(t\.acik\) \{/.test(tvj), "html.tv-v6 yalnız seçimle");
  const tvCss = oku(yag, "tv-v6.css");
  const kapsamsiz = seciciler(tvCss).filter((x) => !x.startsWith("html.tv-v6"));
  esit(kapsamsiz, [], "tv-v6.css'in her kuralı html.tv-v6 altında (varsayılan TV aynı)");
  for (let i = 0; i <= 100; i += 5) {
    check(tvCss.includes("html.tv-v6 .tv6-g-" + i + " { width: " + i + "%; }"), "TV ilerleme basamağı " + i);
  }
  const tvh = oku(yag, "tv.html");
  check(tvh.includes('<link rel="stylesheet" href="/yaghane/tv.css">\n<link rel="stylesheet" href="/yaghane/tv-v6.css">'), "tv-v6.css tv.css'ten sonra");
  const govde = tvh.slice(tvh.indexOf("<body"));
  esit(sha(govde), "1d0972110489e4495b83daa8430284b86e83eafec3bb62c185e69fa64632189d", "tv.html <body> origin/main (cbc1de3) ile aynı (varsayılan TV DOM'u)");
  check(!govde.includes("tv6") && govde.includes('id="ayar-tam-ad"'), "tv.html gövdesi değişmedi; Tam ad ayarı yerinde");
  const tvjs = oku(js, "tv.js");
  check(tvjs.includes('import { tvV6Ciz } from "./tvV6.js";') && tvjs.includes(" : \"\");\n  tvV6Ciz(v);\n}"), "tv.js yalnız ekranCiz sonunda tvV6Ciz çağırır");
  const v = ornek();
  esit(H.tvBilgi(v), { tarife: "5,00 TL / kg (veya %10 hak yağı)", tamamlanan: "2 üretici · 900 kg zeytin", hatAktif: true }, "TV bilgilendirme (isim yok)");
  esit(H.tvBilgi({ ayar: {} }).tarife, "—", "tarife yoksa —");
  const isl = ornek();
  isl.sira[3].durum = "isleniyor";
  isl.sira[3].baslama = SIMDI - 81 * 60000;
  esit(H.tvIlerleme(isl, SIMDI), { yuzde: 50, basamak: 50, tahmini: "~01:30" }, "TV ilerlemesi (2700 kg / 1000 kg/sa, 81 dk)");
  esit(H.tvIlerleme(ornek(), SIMDI), null, "işlenen yoksa ilerleme yok");
  const sw = oku(yag, "sw.js");
  check(sw.includes('"/yaghane/tv-v6.css",') && sw.includes('"/yaghane/js/tvV6.js",'), "TV v6 dosyaları sw önbelleğinde");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD5 v6 yeni panel düzeni (web)");
process.exit(bad ? 1 : 0);
