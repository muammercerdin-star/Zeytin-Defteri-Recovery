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
const KS = await yukle("kasa.js");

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
      yagGovde.includes('const veri = { yag_kg: yag, asit, bitis: s.bitis, eski_yag: s.yag_kg ?? null, kg: s.kg };') &&
      yagGovde.includes('islem(yol + "yag", veri, "Yağ · kod " + s.kod, kaydet);'),
    "H3 yağ formunda Enter ve Kaydet aynı submit yolunu kullanır, gönderim öncesi input odağı kaldırılır"
  );
  check(
    /if \(iptal\.dataset\.emin === "1"\) \{\s*delete iptal\.dataset\.emin;\s*islem\(yol \+ "iptal"/.test(ofJs),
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
      ["Bugünkü toplam hesap", "10.900 TL"],
      ["Peşin alınan", "0 TL"],
      ["Veresiye yazılan", "10.900 TL"],
      ["Eski borçtan toplanan", "3.400 TL"],
      ["Veresiye arttı", "+7.500 TL"],
    ],
    "H4+P2 Gün sonu beş satır: 10.900 hesap, 0 peşin, 10.900 veresiye, 3.400 eski borç, +7.500 arttı"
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
      ["Bugünkü toplam hesap", "1.000 TL", ""],
      ["Peşin alınan", "0 TL", ""],
      ["Veresiye yazılan", "1.000 TL", ""],
      ["Eski borçtan toplanan", "3.500 TL", ""],
      ["Veresiye azaldı", "−2.500 TL", "azalis"],
    ],
    "H4+P2 Veresiye azaldı satırı doğru"
  );

  // Veresiye değişmedi (0 TL)
  const gsSifir = VP.gunSonuKartlari(veri, null, true, [])[3];
  esit(gsSifir.satirlar[4], { etiket: "Veresiye değişmedi", deger: "0 TL", sinif: "" }, "H4+P2 0 TL iken Veresiye değişmedi");

  // Ortak kaynak doğrulaması: v6ParaHesap raporHesap.cariDonemOzeti'ni çağırır (kopya döngü yok)
  const vphJs = oku(js, "v6ParaHesap.js");
  check(vphJs.includes('import { cariDonemOzeti, yaghaneGunu } from "./raporHesap.js";'), "H4 v6ParaHesap raporHesap.cariDonemOzeti ortak fonksiyonunu kullanır");
  check(oku(js, "raporHesap.js").includes("export function cariDonemOzeti("), "H4 cariDonemOzeti raporHesap.js'te tek kaynak");
}

// ---------------------------------------------------------------- H5: Sabit yükseklikli tek satır bildirim, üst üste binmeme ve düğme konumlarının değişmemesi
{
  esit(KS.teslimBildirimMetni(7), "Sıra 7 teslim edildi", "H5 teslim bildirimi kısa tek satır metin");
  const kasaJs = oku(js, "kasa.js");
  check(
    !kasaJs.includes("FISSIZ_NOT") &&
      !kasaJs.includes("Bitenler · Geri al") &&
      kasaJs.includes('etiket: "· Geri al"'),
    "H5 teslim sonrası bildirim 6 satırlık eski metin değil, tek satır ('Sıra N teslim edildi · Geri al')"
  );
  const ofJs = oku(js, "ofis.js");
  const mesajGovde = (ofJs.match(/function mesajGoster\([\s\S]*?\n\}/) || [""])[0];
  check(
    mesajGovde.includes("clearTimeout(durum.mesajZamanlayici)") &&
      mesajGovde.includes('hedef.textContent = "";'),
    "H5 yeni bildirim gelince önceki zamanlayıcı iptal edilir ve eski bildirim anında kalkar"
  );
  const panelJs = oku(js, "panel.js");
  check(
    panelJs.includes('mesajlar: $("mesajlar")') &&
      panelJs.includes("main.prepend(...[p.mesajlar, ust, uyarilar, ortak].filter(Boolean));"),
    "H5 #mesajlar panelin en üstünde, üst şeridin ve düğmelerin üstünde ayrı yer tutar"
  );

  // Gerçek panel.css kurallarından kutu geometrisi çıkarımı: bildirim öncesi ve sonrası düğme/hesap konumları aynı (0 px kayma)
  const panelCss = oku(yag, "panel.css");
  const kuralOku = (secici) => {
    const kacisli = secici.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const m = new RegExp(kacisli + "\\s*\\{([^}]*)\\}").exec(panelCss);
    return m ? m[1] : "";
  };
  const mesajKural = kuralOku("html.yeni-panel #mesajlar");
  const bosKural = kuralOku("html.yeni-panel #mesajlar:empty");
  const ogeKural = kuralOku("html.yeni-panel #mesajlar > .mesaj-oge");
  const metinKural = kuralOku("html.yeni-panel #mesajlar .mesaj-metin");

  check(mesajKural.includes("position: static;") && mesajKural.includes("height: 44px;") && mesajKural.includes("min-height: 44px;") && mesajKural.includes("max-height: 44px;") && mesajKural.includes("overflow: hidden;"), "H5 #mesajlar akışta sabit 44 px yükseklikli, position: fixed değil");
  check(bosKural.includes("display: flex;"), "H5 #mesajlar:empty gizlenmez (boşken de 44 px yerini korur)");
  check(ogeKural.includes("height: 44px;") && ogeKural.includes("max-height: 44px;"), "H5 .mesaj-oge tek satır 44 px sabit yükseklikli");
  check(metinKural.includes("white-space: nowrap;") && metinKural.includes("text-overflow: ellipsis;"), "H5 bildirim metni tek satırda kalır, alta sarıp büyümez");

  const pxAl = (blok, ozellik) => {
    const m = new RegExp(ozellik + ":\\s*(\\d+)px").exec(blok);
    return m ? Number(m[1]) : NaN;
  };
  const marjinAlt = (blok) => {
    const m = /margin:\s*0\s+0\s+(\d+)px/.exec(blok);
    return m ? Number(m[1]) : NaN;
  };
  const mesajYukseklik = pxAl(mesajKural, "height");
  const mesajAltBosluk = marjinAlt(mesajKural);
  const ogeYukseklik = pxAl(ogeKural, "height");
  const bosGosterim = /display:\s*flex/.test(bosKural);

  // Kutu konumu hesabı: main içinde sıra: [#mesajlar, .panel-ust (bağlantı rozeti, Duraklat, + Yeni müşteri), #v6-ara-satir, .panel-hesap]
  const konumHesapla = (mesajSayisi) => {
    const padUst = 12;
    const hMesaj = mesajSayisi === 0 ? (bosGosterim ? mesajYukseklik : 0) : Math.min(mesajYukseklik, ogeYukseklik * mesajSayisi);
    const ustTop = padUst + hMesaj + (hMesaj > 0 ? mesajAltBosluk : 0);
    const ustYukseklik = 52;
    const araTop = ustTop + ustYukseklik + 14;
    const hesapTop = araTop + 52 + 18;
    return {
      mesajBottom: padUst + hMesaj,
      rozetTop: ustTop,
      duraklatTop: ustTop,
      yeniMusteriTop: ustTop,
      araTop,
      hesapTop,
    };
  };
  const once = konumHesapla(0);
  const sonra1 = konumHesapla(1);
  // İkinci bildirim geldiğinde mesajGoster eskiyi sildiği için mesajSayisi yine 1 kalır
  const sonra2 = konumHesapla(1);
  const kapandi = konumHesapla(0);

  esit(sonra1, once, "H5 bildirim gelince bağlantı rozeti, Duraklat, + Yeni müşteri, arama ve hesap kutusu konumları birebir aynı (0 px kayma)");
  esit(sonra2, once, "H5 ikinci bildirim gelince de konumlar birebir aynı (üst üste binmez)");
  esit(kapandi, once, "H5 bildirim kapanınca da konumlar birebir aynı");
  check(
    sonra1.mesajBottom <= sonra1.rozetTop &&
      sonra1.mesajBottom <= sonra1.duraklatTop &&
      sonra1.mesajBottom <= sonra1.yeniMusteriTop &&
      sonra1.mesajBottom <= sonra1.araTop &&
      sonra1.mesajBottom <= sonra1.hesapTop,
    "H5 bildirim alanı hiçbir düğmeyi, aramayı ve hesap kutusunu örtmez (mesajBottom=" + sonra1.mesajBottom + " <= ustTop=" + sonra1.rozetTop + ")"
  );
}

// ================================================================ H6: Çiftçi bulma sayfası (web)
{
  const bulHtml = oku(siraKok, "bul/index.html");
  const bulJs = oku(siraKok, "js/bul.js");

  check(bulHtml.includes("Yağhanenin adı (ör. Ortahan)"), "H6: yağhane adı etiketi korunur");
  check(bulHtml.includes('id="ek-tur"'), "H6: ikinci bilgi türü seçici var");
  check(bulHtml.includes('value="tel"') && bulHtml.includes('value="kasa"') && bulHtml.includes('value="dokme"'), "H6: telefon, kasa/çuval ve dökme (kg) seçenekleri var");
  check(bulHtml.includes("Dökme (kg)"), "H6: dökme kilo seçeneği görünür");
  const ekInput = bulHtml.match(/<input id="ek"[^>]*>/);
  const ekMax = ekInput && ekInput[0].match(/maxlength="(\d+)"/);
  check(Boolean(ekMax) && Number(ekMax[1]) >= 4, "H6: #ek en az 4 haneli dökme kilosuna izin verir (maxlength=" + (ekMax ? ekMax[1] : "yok") + ")");
  check(!/style\s*=/.test(bulHtml) && !/<script(?![^>]*src=)/.test(bulHtml), "H6: bul/index.html CSP uyumlu (satır içi stil/betik yok)");
  check(bulJs.includes("fabrika: form.fabrika.value.trim(),"), "H6: bul.js yağhane adındaki boşluk ve Türkçe karakterleri kesmeden sunucuya gönderir");
  check(bulJs.includes('toLocaleLowerCase("tr-TR")'), "H6: bul.js Türkçe küçük harf desteği korunur");
  check(bulJs.includes("Dökme zeytin kilosu (kg)") && bulJs.includes('girisTipi: "decimal"'), "H6: dökme seçilince etiket ve decimal klavye güncellenir");
}

// ================================================================ H7: Bitenler kasayı kendisi okur + sürüm zs-54
{
  const ornekVeri = {
    gun: "2026-12-20",
    ayar: { yag_birim: "lt", kasa_acik: 1, kasa_gunu: "2026-12-20" },
    sira: [
      { id: 1, gun: "2026-12-20", sira_no: 1, kod: "4201", durum: "bitti", teslim: 1700000000000, kg: 600, yag_kg: 100, hak_yag: 10 },
    ],
  };

  // Okurken "Yükleniyor…" gösterir; eski "kasa defteri kapalı ya da okunamadı" yazmaz
  const yukleniyor = VH.bitenlerOzeti(ornekVeri, null, "yukleniyor");
  esit([yukleniyor[2].deger, yukleniyor[2].alt], ["Yükleniyor…", "kasa okunuyor"], "H7: Bitenler kasayı okurken Yükleniyor… yazar");
  const bekliyor = VH.bitenlerOzeti(ornekVeri, null, "bekliyor");
  esit([bekliyor[2].deger, bekliyor[2].alt], ["Yükleniyor…", "kasa okunuyor"], "H7: henüz başlanmamış okuma da Yükleniyor… yazar");
  const kapali = VH.bitenlerOzeti(ornekVeri, null, "kapali");
  esit([kapali[2].deger, kapali[2].alt], ["—", "kasa defteri kapalı"], "H7: defter kapalıysa açıkça söylenir");
  const anahtar = VH.bitenlerOzeti(ornekVeri, null, "anahtar");
  esit([anahtar[2].deger, anahtar[2].alt], ["—", "fabrika parolası gerekli"], "H7: parola yoksa açıkça söylenir");
  const hata = VH.bitenlerOzeti(ornekVeri, null, "hata");
  esit([hata[2].deger, hata[2].alt], ["—", "kasa okunamadı"], "H7: okuma hatasında açıkça söylenir");
  const dolu = VH.bitenlerOzeti(ornekVeri, [
    { yon: "G", tutar_kurus: 340000, sekil: "nakit", kaynak: "CARI", iptal: 0 },
    { yon: "G", tutar_kurus: 50000, sekil: "nakit", kaynak: "GIRIS", iptal: 0 },
  ], "hazir");
  esit([dolu[2].deger, dolu[2].alt], ["3.400 TL", "bugün kasaya giren tahsilat"], "H7: okuma bitince CARI girişleri toplanır");

  // Kaynak akışı: Canlı sıra → Bitenler doğrudan geçişinde kasaDefteri kendisi bugunKasaYukle tetikler
  const kd = oku(js, "kasaDefteri.js");
  check(kd.includes("export function kasaBugunDurumu()"), "H7: kasaDefteri salt okunur kasaBugunDurumu dışa aktarır");
  check(kd.includes("async function bugunKasaYukle("), "H7: kasaDefteri bugunKasaYukle tanımlı");
  check(
    /if \(sayfa === "bitenler"\) \{\s*void bugunKasaYukle\(true\);/.test(kd),
    "H7: kasaDefteriSayfa('bitenler') kasayı doğrudan okur"
  );
  check(
    /if \(d\.sayfa === "bitenler"\) \{\s*void bugunKasaYukle\(false\);/.test(kd),
    "H7: kasaDefteriVerisi Bitenler açıkken (/gun gelince) kasayı okur"
  );
  const kabuk = oku(js, "v6Kabuk.js");
  const gunluk = oku(js, "v6Gunluk.js");
  check(
    kabuk.includes('import { kasaBugunDurumu } from "./kasaDefteri.js";') &&
      kabuk.includes("v6GunlukSayfa(sayfa, kasaBugunDurumu())") &&
      // YD19.4 (B4): cari durumu da iletilir (Teslim kartı cari okunurken "Yükleniyor…").
      kabuk.includes("v6GunlukVerisi(veri, cariHareketler, kasaBugunDurumu(), cariV6Durumu())"),
    "H7: v6Kabuk kasaBugunDurumu'nu v6Gunluk'a iletir"
  );
  check(gunluk.includes("bitenlerOzeti(u.veri, kasaSatirlari, kasaDurum)"), "H7: v6Gunluk kasaDurum'u bitenlerOzeti'ne geçirir");

  // Sürüm zs-86
  const sw = oku(yag, "sw.js");
  const surumJs = oku(js, "surum.js");
  check(sw.includes('const SURUM = "zs-86";') && surumJs.includes('SURUM = "zs-86"'), "YD18.3 sürümü zs-86 (sw.js ve surum.js)");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD17.3 pilot öncesi düzeltmeler (web)");
process.exit(bad ? 1 : 0);
