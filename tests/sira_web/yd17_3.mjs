// YD17.3 web testleri: 20 Aralık pilot öncesi 7 kritik düzeltme (H1–H7).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const siraKok = join(root, "web/sira");
const yag = join(siraKok, "yaghane");
const js = join(yag, "js");
const yukle = (d) => import(pathToFileURL(join(js, d)).href);
const oku = (...yol) => readFileSync(join(...yol), "utf8");

const PM = await yukle("panel-menu.js");
const VH = await yukle("v6Hesap.js");
const SH = await yukle("sahaHesap.js");
const CR = await yukle("cari.js");
const OR = await yukle("ortak.js");
const VP = await yukle("v6ParaHesap.js");
const RH = await yukle("raporHesap.js");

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
  const es = JSON.stringify(a) === JSON.stringify(b);
  check(es, m + ": " + JSON.stringify(a) + " beklenen " + JSON.stringify(b));
}

// ---------------------------------------------------------------- H1: Büyük düğmeli ekranda üst sırada yeşil "+ Yeni müşteri"
{
  const panelCss = oku(yag, "panel.css");
  const v6Css = oku(yag, "v6.css");
  check(
    !panelCss.includes("html.yeni-panel.saha-modu .panel-araclar #yeni-ac { display: none; }"),
    "H1 panel.css büyük düğmeli ekranda üst sıradaki #yeni-ac düğmesini gizlemiyor"
  );
  check(
    v6Css.includes("html.yeni-panel.v6 .panel-araclar #yeni-ac { background: var(--p-yesil); border-color: var(--p-yesil); color: #FFFFFF; }"),
    "H1 üst sıradaki #yeni-ac yeşil renk kuralını koruyor"
  );
  // Günlük iş, para, müşteri ve stok sayfalarında görünür; yönetim ve Raporlar'da gizli
  const gorunurSayfalar = [
    "ozet", "sira", "teslim", "teslim-et", "bitenler", "kantar",
    "kasa", "masraflar", "gunsonu",
    "ureticiler", "cari", "uretici",
    "depo", "ambalaj", "pirina",
  ];
  const gizliSayfalar = ["ayarlar", "anahtar", "kullanicilar", "kullanim", "rapor", "kayitlar", "bakim", "iz"];
  for (const s of gorunurSayfalar) {
    esit(PM.yeniAcGorunurMu(s), true, "H1 " + s + " sayfasında + Yeni müşteri görünür");
    esit(PM.yeniAcHedefSayfa(s, true), null, "H1 büyük düğmeli ekranda " + s + " sayfasında form yerinde açılır");
  }
  for (const s of gizliSayfalar) {
    esit(PM.yeniAcGorunurMu(s), false, "H1 " + s + " sayfasında + Yeni müşteri gizli");
  }
  for (const s of VH.YONETIM_SAYFALARI) {
    check(
      v6Css.includes('html.yeni-panel.v6[data-sayfa="' + s + '"] .panel-araclar > :not(#saha-ust-dugme)'),
      "H1 yönetim sayfası (" + s + ") üst barda yalnız Saha modu kuralı korunur"
    );
  }
  for (const s of ["rapor", "kayitlar", "bakim", "iz"]) {
    check(
      v6Css.includes('html.yeni-panel.v6[data-sayfa="' + s + '"] .panel-araclar #yeni-ac'),
      "H1 " + s + " sayfasında #yeni-ac CSS ile gizli"
    );
  }
}

// ---------------------------------------------------------------- H2: Teslim bekleyen sırası/kod/tarih, diğer kayıt uyarısı ve önceki bakiye
{
  const veri = {
    gun: "2026-12-20",
    ayar: { kasa_acik: 1, kasa_gunu: "2026-12-20", ucret_kg: 5 },
    sira: [
      // Dünkü kayıt: sıra no küçük ama önceki gün (19.12)
      { id: 101, sira_no: 1, kod: "9259", gun: "2026-12-19", kap: "kasa", kasa: 6, kg: 300, durum: "bitti", yag_kg: 60, teslim: null, uretici_id: 5 },
      // İki gün önceki kayıt (18.12)
      { id: 102, sira_no: 2, kod: "7111", gun: "2026-12-18", kap: "kasa", kasa: 4, kg: 200, durum: "bitti", yag_kg: 40, teslim: null, uretici_id: 6 },
      // Bugünkü kayıt: sıra no daha büyük ama BUGÜN (20.12)
      { id: 103, sira_no: 7, kod: "4102", gun: "2026-12-20", kap: "cuval", kasa: 8, kg: 400, durum: "bitti", yag_kg: 80, teslim: null, uretici_id: 5 },
      // Bugünkü yağsız kayıt: bugünküler içinde hazırdan sonra, ama dünkülerden önce
      { id: 104, sira_no: 8, kod: "4103", gun: "2026-12-20", kap: "kasa", kasa: 5, kg: 250, durum: "bitti", yag_kg: null, teslim: null },
      // Teslim edilmiş kayıt: bekleyenlere girmez
      { id: 105, sira_no: 3, kod: "4100", gun: "2026-12-20", kap: "kasa", kasa: 3, kg: 150, durum: "bitti", yag_kg: 30, teslim: 1700000000000, uretici_id: 5 },
    ],
  };
  const adlar = new Map([
    [101, "TEST Ahmet"],
    [102, "Mehmet Kaya"],
    [103, "TEST Ahmet"],
    [104, "Ayşe Yılmaz"],
    [105, "TEST Ahmet"],
  ]);
  const kv = SH.sahaKartVerisi(veri, adlar);
  esit(kv.teslim.toplam, 4, "H2 teslim bekleyen toplam 4 (teslim edilen hariç)");
  esit(
    kv.teslim.liste.map((x) => [x.id, x.kod, x.eskiTarih]),
    [
      [103, "4102", ""],
      [104, "4103", ""],
      [101, "9259", "19.12"],
      [102, "7111", "18.12"],
    ],
    "H2 kartta önce bugünküler (hazır→yağsız), sonra eskiler (yeniden eskiye); her satırda kod, eskilerde tarih"
  );
  esit(kv.teslim.ilk.kod, "4102", "H2 bugünkü TEST Ahmet (4102) dünkü TEST Ahmet (9259) yerine öne çıkar");
  esit(kv.teslim.ilk.eskiTarih, "", "H2 bugünkü kayıtta eski tarih yok");

  // v6 teslimOzeti de önce bugünkünü seçer; yalnız eski kayıt varsa tarih yazar
  const tOzet = VH.teslimOzeti(veri);
  esit(tOzet[0].alt, "Sıra 7 · Kod 4102 · +3 kişi", "H2 v6 teslimOzeti önce bugünkü sırayı gösterir");
  const yalnizEski = { ...veri, sira: [veri.sira[0]] };
  esit(VH.teslimOzeti(yalnizEski)[0].alt, "Sıra 1 · Kod 9259 · 19.12", "H2 yalnız eski bekleyen varsa kod ve tarih yazılır");

  // Aynı kişinin bekleyen başka kaydı uyarısı (ad ile ve uretici_id ile)
  const diger1 = CR.ayniKisininDigerBekleyenleri(veri.sira, veri.sira[2], {
    ureticiId: 5,
    ad: "TEST Ahmet",
    adlar,
    bugun: "2026-12-20",
  });
  esit(diger1.map((x) => [x.id, x.kod, x.tarihYazi]), [[101, "9259", "19.12"]], "H2 bugünkü 4102 tesliminde dünkü 9259 bulunur (teslim edilen 105 hariç)");
  esit(
    CR.bekleyenDigerKayitUyarisi(diger1),
    "Bu kişinin bekleyen bir kaydı daha var (Kod 9259, 19.12)",
    "H2 tek bekleyen diğer kayıt için istenen uyarı metni"
  );

  // uretici_id boş olsa bile tarayıcıda çözülmüş adla (Türkçe duyarsız) bulunur
  const adla = CR.ayniKisininDigerBekleyenleri(
    [{ id: 201, sira_no: 2, kod: "8888", gun: "2026-12-19", durum: "bitti", yag_kg: 50, teslim: null }],
    { id: 202 },
    { ureticiId: null, ad: "test ahmet", adlar: new Map([[201, "TEST Ahmet"]]), bugun: "2026-12-20" }
  );
  esit(CR.bekleyenDigerKayitUyarisi(adla), "Bu kişinin bekleyen bir kaydı daha var (Kod 8888, 19.12)", "H2 ad eşleşmesiyle diğer bekleyen kayıt uyarısı");

  // Çoklu diğer kayıt uyarısı
  const coklu = CR.bekleyenDigerKayitUyarisi([
    { kod: "9259", tarihYazi: "19.12" },
    { kod: "7111", tarihYazi: "18.12" },
  ]);
  esit(coklu, "Bu kişinin bekleyen 2 kaydı daha var (Kod 9259, 19.12 · Kod 7111, 18.12)", "H2 çoklu bekleyen kayıt uyarısı");

  // Kaynak doğrulaması: saha.js kod+tarih, kasa.js taze cari yükleme + üretici seçilmedi + 1-2-3 korunumu
  const sahaJs = oku(js, "saha.js");
  check(sahaJs.includes('"Kod " + ilk.kod') && sahaJs.includes("ilk.eskiTarih") && sahaJs.includes("panel-saha-teslim-diger"), "H2 saha.js teslim kartında kod ve eski tarih yazılır");
  const kasaJs = oku(js, "kasa.js");
  check(kasaJs.includes('const yeniTeslim = sayfa === "teslim-et" && onceki !== sayfa + "|" + k.kimlik;'), "H2 teslim sayfasına her girişte taze cari yüklenir (bayat önbellek düzeltmesi)");
  check(kasaJs.includes('id = "teslim-diger-kayit-uyari"') && kasaJs.includes("ayniKisininDigerBekleyenleri("), "H2 teslim ekranında diğer bekleyen kayıt uyarısı bağlı");
  check(kasaJs.includes('"— (üretici seçilmedi)"') && kasaJs.includes("onceEksik"), "H2 üretici seçilmeden 0 TL demez ve çözülemeyen kayıt uyarısı verir");
  check(
    kasaJs.includes('"1 · Sıkım ücreti nasıl ödenecek?"') &&
      kasaJs.includes('"2 · Yağ nasıl teslim edilecek?"') &&
      kasaJs.includes('"3 · Ödeme"'),
    "H2 teslim ekranındaki 1-2-3 düzeni korunur"
  );
}

// ---------------------------------------------------------------- H3: Yağ yazıp Enter ve ⋯ → Evet, iptal anında yenileme
{
  const ofJs = oku(js, "ofis.js");
  check(
    ofJs.includes("zorla = Boolean(zorla || durum.zorlaCiz);") && ofJs.includes("durum.zorlaCiz = false;"),
    "H3 ciz() tek seferlik zorlaCiz bayrağını işler; periyodik yenilemede false (E1 korunur)"
  );
  const islemGovde = (ofJs.match(/async function islem\([\s\S]*?\n\}/) || [""])[0];
  check(
    islemGovde.includes("durum.acik = null;") &&
      islemGovde.includes("durum.menu = null;") &&
      islemGovde.includes("durum.zorlaCiz = true;") &&
      islemGovde.includes("await yukle();"),
    "H3 islem() sonrası durum kapanır ve zorlaCiz ile tablo anında yenilenir"
  );
  const yagGovde = (ofJs.match(/function yagFormu\(s, yol\) \{[\s\S]*?\n\}/) || [""])[0];
  check(
    yagGovde.includes('form.addEventListener("submit"') &&
      yagGovde.includes("aktifEl.blur()") &&
      yagGovde.includes('islem(yol + "yag", { yag_kg: yag, asit }, "Yağ · kod " + s.kod, kaydet);'),
    "H3 yağ formunda Enter ve Kaydet aynı submit yolunu kullanır, gönderim öncesi input odağı kaldırılır"
  );
  check(
    ofJs.includes('if (iptal.dataset.emin === "1") {\n        delete iptal.dataset.emin;\n        islem(yol + "iptal"'),
    "H3 Evet, iptal tıklandığında data-emin temizlenir, satır kilitte kalmaz"
  );
  check(
    ofJs.includes('if (b.dataset.emin === "1") {\n      delete b.dataset.emin;\n      islem(yol + "geri"') &&
      ofJs.includes('if (b.dataset.emin === "1") {\n      delete b.dataset.emin;\n      const r = await islem(yol + "geri"'),
    "H3 geri al onay düğmelerinde de data-emin temizlenir"
  );
  // Enter sonrası blur + durum.acik=null iken cizimKilitleri biten tablosunu kilitlemez; arka plan yenileme hâlâ kilitler
  const sira = [{ id: 1, durum: "bitti" }, { id: 2, durum: "sirada" }];
  esit(OR.cizimKilitleri({ sira, acik: 1, odak: { aktif: false, biten: true } }), { aktif: false, biten: true }, "H3 yazarken arka plan yenilemesi hâlâ Bitenler'i korur");
  esit(OR.cizimKilitleri({ sira, acik: null, odak: { aktif: false, biten: false } }), { aktif: false, biten: false }, "H3 submit + blur sonrası Bitenler kilitsiz yenilenir");
  esit(OR.cizimKilitleri({ sira, menu: null, onay: { aktif: false, biten: false } }), { aktif: false, biten: false }, "H3 iptal + data-emin temizliği sonrası Canlı sıra kilitsiz yenilenir");
}

// ---------------------------------------------------------------- H4: Gün sonu üç satırlı veresiye kutusu ve Raporlar ile ortak kaynak
{
  const GUN = "2026-12-20";
  const MS = Date.parse("2026-12-20T09:00:00Z"); // 12:00 İstanbul
  const veri = {
    gun: GUN,
    ozet: { islenen_kg: 1000, yag_kg: 200 },
    ayar: { kasa_acik: 1, kasa_gunu: GUN, gun_baslangic: "05:00" },
    sira: [],
  };
  // 20 Aralık gerçek senaryosu: yazılan 10.900 TL, toplanan 3.400 TL → arttı +7.500 TL
  const cariArtis = [
    { id: 1, tur: "SIKIM", yon: "B", tutar_kurus: 1090000, zaman: MS, silindi: 0 },
    { id: 2, tur: "TAHSILAT", yon: "A", tutar_kurus: 340000, zaman: MS, silindi: 0 },
    { id: 3, tur: "SIKIM", yon: "B", tutar_kurus: 500000, zaman: MS - 86400000, silindi: 0 }, // dün hariç
    { id: 4, tur: "SIKIM", yon: "B", tutar_kurus: 900000, zaman: MS, silindi: 1 }, // geri alınmış hariç
  ];
  const rapor = RH.raporHesapla({
    donem: "gun",
    bugun: GUN,
    gunBaslangic: "05:00",
    raporGunler: [],
    paraAcik: true,
    kasaSatirlari: [],
    cariSatirlari: cariArtis,
  });
  const gsArtis = VP.gunSonuKartlari(veri, null, true, cariArtis)[3];
  esit([rapor.para.donemBorc, rapor.para.donemAlacak, rapor.para.veresiyeDegisimi], [1090000, 340000, 750000], "H4 Raporlar hesabı değişmedi");
  esit(
    gsArtis.satirlar.map((s) => [s.etiket, s.deger]),
    [
      ["Bugün yazılan veresiye", "10.900 TL"],
      ["Bugün toplanan borç", "3.400 TL"],
      ["Veresiye arttı", "+7.500 TL"],
    ],
    "H4 Gün sonu üç satır: 10.900 yazılan, 3.400 toplanan, +7.500 arttı"
  );

  // Veresiye azaldı senaryosu: yazılan 1.000, toplanan 3.500 → azaldı −2.500 TL
  const cariAzalis = [
    { id: 10, tur: "SIKIM", yon: "B", tutar_kurus: 100000, zaman: MS, silindi: 0 },
    { id: 11, tur: "TAHSILAT", yon: "A", tutar_kurus: 350000, zaman: MS, silindi: 0 },
  ];
  const gsAzalis = VP.gunSonuKartlari(veri, null, true, cariAzalis)[3];
  esit(
    gsAzalis.satirlar.map((s) => [s.etiket, s.deger, s.sinif]),
    [
      ["Bugün yazılan veresiye", "1.000 TL", ""],
      ["Bugün toplanan borç", "3.500 TL", ""],
      ["Veresiye azaldı", "−2.500 TL", "azalis"],
    ],
    "H4 Veresiye azaldı satırı doğru"
  );

  // Veresiye değişmedi (0 TL)
  const gsSifir = VP.gunSonuKartlari(veri, null, true, [])[3];
  esit(gsSifir.satirlar[2], { etiket: "Veresiye değişmedi", deger: "0 TL", sinif: "" }, "H4 0 TL iken Veresiye değişmedi");

  // Ortak kaynak doğrulaması: v6ParaHesap raporHesap.cariDonemOzeti'ni çağırır (kopya döngü yok)
  const vphJs = oku(js, "v6ParaHesap.js");
  check(vphJs.includes('import { cariDonemOzeti, yaghaneGunu } from "./raporHesap.js";'), "H4 v6ParaHesap raporHesap.cariDonemOzeti ortak fonksiyonunu kullanır");
  check(oku(js, "raporHesap.js").includes("export function cariDonemOzeti("), "H4 cariDonemOzeti raporHesap.js'te tek kaynak");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD17.3 pilot öncesi düzeltmeler (web)");
process.exit(bad ? 1 : 0);
