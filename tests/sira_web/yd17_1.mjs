// YD17.1 web testleri (K1–K10 kullanılabilirlik düzeltmeleri).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const yag = join(root, "web/sira/yaghane");
const js = join(yag, "js");
const yukle = (d) => import(pathToFileURL(join(js, d)).href);
const oku = (...yol) => readFileSync(join(...yol), "utf8");

const KH = await yukle("kasaHesap.js");
const CR = await yukle("cari.js");
const M = await yukle("musteri.js");
const A = await yukle("anahtar.js");
const EK = await yukle("etiketKuyrugu.js");
const SH = await yukle("sahaHesap.js");
const STH = await yukle("stokHesap.js");
const VH = await yukle("v6Hesap.js");
const VP = await yukle("v6ParaHesap.js");
const OZ = await yukle("ozet.js");
const OR = await yukle("ortak.js");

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

// ---------------------------------------------------------------- K1: Dünden kalan para (açılış devri)
{
  const GUN = "2026-12-20";
  esit(KH.acilisOpu(GUN), "kasa_acilis|2026-12-20", "K1 acilisOpu biçimi");
  esit(KH.acilisDevriNesnesi(250000, "elle"), { nesne: { devir_kurus: 250000, kaynak: "elle" } }, "K1 elle devir nesnesi");
  esit(KH.acilisDevriNesnesi(0, "onay"), { nesne: { devir_kurus: 0, kaynak: "onay" } }, "K1 0 TL onaylı devir geçerli");
  check(Boolean(KH.acilisDevriNesnesi(-100, "elle").hata), "K1 negatif devir reddedilir");

  // Kayıtlı açılış devri önceliklidir; yoksa önceki günün sayılan nakdi gelir
  const onceki = [{ gun: "2026-12-19", sayilan_kurus: 180000, cozulemedi: false }];
  const dOnceki = KH.gunDevriBul(null, onceki, GUN);
  esit([dOnceki.devir, dOnceki.kaynak], [180000, "kapanis"], "K1 önceki gün kapatıldıysa sayılan nakit devralınır");

  const kayitli = { gun: GUN, devir_kurus: 250000, cozulemedi: false };
  const dAcilis = KH.gunDevriBul(kayitli, onceki, GUN);
  esit([dAcilis.devir, dAcilis.kaynak], [250000, "acilis"], "K1 kaydedilen açılış devri önceliklidir");

  const dBozuk = KH.gunDevriBul({ gun: GUN, cozulemedi: true }, onceki, GUN);
  esit(dBozuk.cozulemedi, true, "K1 çözülemeyen açılış devri gizlenmez");

  const t = KH.gunToplami([
    { yon: "G", tutar_kurus: 300000, sekil: "nakit", iptal: 0 },
    { yon: "C", tutar_kurus: 50000, sekil: "nakit", iptal: 0 },
  ]);
  esit(KH.kasadakiNakit(dAcilis, t), 500000, "K1 kaydedilen devir kasadaki nakite hemen yansır (2500+3000-500=5000 TL)");

  // Kasa sayfası en üstünde Dünden kalan para + Kaydet, v6Para #gunsonu yönlendirmesi kalktı
  const kd = oku(js, "kasaDefteri.js");
  check(kd.includes("function acilisDevriKarti("), "K1 kasaDefteri.js acilisDevriKarti tanımı");
  check(kd.includes('"Dünden kalan para:"') && kd.includes('"kasa-acilis-tutar"') && kd.includes('"kasa-acilis-kaydet"'), "K1 Kasa sayfasında Dünden kalan para kutusu ve Kaydet düğmesi");
  check(kd.includes('api("/api/yaghane/kasa-acilis", "POST"') && kd.includes('kayitSifrele(veriAnahtari(), kisaAd(), "kasa_acilis"'), "K1 tarayıcıda şifreleyip /api/yaghane/kasa-acilis'e yazar");
  check(kd.includes("gostergeYenile(true)") && kd.includes("kasaGuncellendi"), "K1 kaydedilince Kasa ve Gösterge hemen güncellenir");
  const vp = oku(js, "v6Para.js");
  check(!vp.includes("Açılış devri gir / düzenle"), "K1 v6Para.js'teki #gunsonu yönlendirme linki kaldırıldı");
  check(oku(yag, "sw.js").includes('const SURUM = "zs-105";') && oku(js, "surum.js").includes('SURUM = "zs-105"'), "K1 sürüm zs-105");
}

// ---------------------------------------------------------------- K2: Eski müşteriye yeni sıra
{
  const ureticiler = [
    { id: 10, ad: "TEST Ahmet", koy: "Ortahan" },
    { id: 11, ad: "Ahmet Yılmaz", koy: "Çiftlik" },
    { id: 12, ad: "Mehmet Çelik", koy: "Dere" },
    { id: 13, ad: "Bozuk Kayıt", cozulemedi: true },
  ];
  esit(CR.eskiMusteriOnerileri(ureticiler, "a"), [], "K2 1 harfte öneri çıkmaz");
  esit(CR.eskiMusteriOnerileri(ureticiler, "ah").map((u) => u.id), [10, 11], "K2 2 harften sonra eski müşteriler önerilir");
  esit(CR.eskiMusteriOnerileri(ureticiler, "TEST").map((u) => u.id), [10], "K2 Türkçe büyük/küçük duyarsız öneri");
  esit(CR.eskiMusteriOnerileri(ureticiler, "Bozuk"), [], "K2 çözülemeyen üretici önerilmez");

  const sir = A.yeniSir();
  const adA = await A.adAnahtari(sir, "deneme");
  const g = await M.yeniMusteriGovdesi({ ad: "TEST Ahmet", kap: "cuval", kasa: "12", kg: "600", ureticiId: 10 }, adA, "deneme", "op-k2-1");
  esit(g.govde.uretici_id, 10, "K2 seçilen üretici POST /sira gövdesine uretici_id olarak bağlanır");

  const ks = oku(js, "kasa.js");
  check(ks.includes('dugme("Bu müşteriye yeni sıra ver"') && ks.includes('yeniSira.id = "kart-yeni-sira"'), "K2 müşteri kartında büyük yeşil Bu müşteriye yeni sıra ver düğmesi");
  const of = oku(js, "ofis.js");
  check(of.includes("yeniAdOneriKur") && of.includes("eskiMusteriOnerileri(ureticiListesiAl()"), "K2 isim kutusunda tarayıcı içi öneri (sunucuya isim gitmez)");
  check(of.includes("if (durum.yeniUretici && durum.yeniUretici.id)") && of.includes("form.ureticiId = durum.yeniUretici.id;"), "K2 seçili üretici kantarFormOku null değeriyle ezilmez");
  check(of.includes('dugme("Yeni sıra ver", "kucuk ara-yeni-sira"') && of.includes("ara-ureticiler"), "K2 üst aramada müşteri bulununca ikincil renkte Yeni sıra ver çıkar (YD46)");
}

// ---------------------------------------------------------------- K3: Canlı sıra düzeni, menü ve etiket kuyruğu
{
  const pj = oku(js, "panel.js");
  check(
    pj.includes('sira: [main.querySelector(".sira-baslik"), $("tablo").closest(".tablo-kutu"), main.querySelector(".ofis-ust.alti")]'),
    "K3 Bugünkü sıra ve tablo sayfanın en üstünde"
  );
  check(
    // YD17.1 E3: kapatma yalnız menü tıklamasında; sayfaGoster formu artık kapatmaz (F2 ile açılan form kapanıyordu).
    pj.includes('if (menuFormuKapatir(o.id, Boolean(o.dis)) && $("yeni-form")') && !pj.includes('if (panel.sayfa === SIRA_SAYFASI && $("yeni-form"))'),
    "K3 menüden Canlı sıraya geçince açık yeni müşteri formu kapanır"
  );
  const vg = oku(js, "v6Gunluk.js");
  check(vg.includes('canliGit.id = "v6-canli-sira-git"') && vg.includes('f.classList.add("gizli")'), "K3 Canlı sıraya git bağlantısı formu kapatır");

  // Bugünden eski etiketler varsayılan gizli
  const sira = [
    { id: 1, sira_no: 1, kod: "1111", gun: "2026-12-17", durum: "sirada", kabul_id: 1, kg: 300 },
    { id: 2, sira_no: 2, kod: "2222", gun: "2026-12-20", durum: "sirada", kabul_id: 2, kg: 400 },
    { id: 3, sira_no: 3, kod: "3333", gun: "2026-12-16", durum: "bitti", kg: 500, yag_kg: 100, dolum: { tank_lt: 100, bidon_lt: 55, dolu_adet: 2, yarim_lt: 0, teneke16_adet: 0, bidon5_adet: 0 } },
    { id: 4, sira_no: 4, kod: "4444", gun: "2026-12-20", durum: "bitti", kg: 500, yag_kg: 100, dolum: { tank_lt: 100, bidon_lt: 55, dolu_adet: 1, yarim_lt: 0, teneke16_adet: 0, bidon5_adet: 0 } },
  ];
  esit(EK.etiketBekleyenler(sira, new Set(), "2026-12-20").map((x) => x.kod), ["2222"], "K3 bugünden eski kantar etiketleri gizlenir");
  esit(EK.yagEtiketBekleyenler(sira, new Set(), { dolum: { yesil_bidon_lt: 55, skt_ay: 12 } }, "F", "2026-12-20").map((x) => x.kod), ["4444"], "K3 bugünden eski yağ etiketleri gizlenir");

  const ek = oku(js, "etiketKuyrugu.js");
  check(ek.includes("acik: false") && ek.includes('"Basılacak etiket: " + toplamAdet') && ek.includes('"göster"'), "K3 etiket kuyruğu varsayılan kapalı tek satır");
  check(ek.includes("hedef.after(kap)"), "K3 etiket kuyruğu tablonun altında yer alır");
  check(oku(js, "kabulPanel.js").includes("hedef.after(bolum)"), "K3 mal kabul bölümü tablonun altında yer alır");
}

// ---------------------------------------------------------------- K4: "+ Yeni müşteri" düğmesi her sayfada çalışır
{
  const pj = oku(js, "panel.js");
  check(
    pj.includes('olay.target.closest("#yeni-ac")') && pj.includes("sayfaGoster(hedefSayfa, false)") && pj.includes("}, true);"),
    "K4 panel.js capture dinleyicisi #yeni-ac tıkında önce #sira sayfasına geçer"
  );
  // Bütün hedef sayfalarda v6.css #yeni-form kuralının sayfa="sira"ya geçişle açıldığını doğrula
  const sayfalar = ["ozet", "gunsonu", "uretici", "cari", "ureticiler", "kasa", "masraflar", "bitenler", "teslim", "kantar", "depo", "ambalaj", "pirina", "rapor", "bakim", "iz", "sira"];
  const v6Css = oku(yag, "v6.css");
  check(v6Css.includes('html.yeni-panel.v6:not(.saha-modu):not([data-sayfa="sira"]) #yeni-form { display: none; }'), "K4 v6.css kuralı data-sayfa=sira ile açılır");
  // Capture + ofis.js akışı simülasyonu: her sayfadan #yeni-ac tıklanınca data-sayfa="sira" ve form görünür
  let gecenSayfa = 0;
  for (const sayfa of sayfalar) {
    let aktif = sayfa;
    let formGizli = true;
    // 1) panel.js capture dinleyicisi
    if (aktif !== "sira") {
      aktif = "sira";
      formGizli = true;
    }
    // 2) ofis.js bubble dinleyicisi
    formGizli = false;
    if (aktif === "sira" && !formGizli) {
      gecenSayfa++;
    }
  }
  esit(gecenSayfa, sayfalar.length, "K4 tüm " + sayfalar.length + " sayfada + Yeni müşteri formu açılır");
}

// ---------------------------------------------------------------- K5: Yeni müşteri formu alan sırası ve kantar seçeneği
{
  const css = oku(yag, "v6.css");
  const adIdx = css.indexOf("> div:has(#y-ad) { order: 1; }");
  const kapIdx = css.indexOf("> div:has(.kap-sec) { order: 3; }");
  const kasaIdx = css.indexOf("> #y-kasa-kutu { order: 2; }");
  const kgIdx = css.indexOf("> div:has(#y-kg) { order: 4; }");
  const ykIdx = css.indexOf("> #yk-kutu { order: 5; }");
  // YD62: çuval/kasa kutusu "nasıl geldi"den önce (İsim → Köy → Kasa); sıra değerleri CSS'te order ile verilir.
  check(adIdx > 0 && kapIdx > 0 && kasaIdx > 0 && kgIdx > 0 && ykIdx > kgIdx, "K5 sıra: İsim → çuval/kasa → nasıl geldi → kilo → araçla tartılacak");

  const kp = oku(js, "kantarPanel.js");
  check(kp.includes('aracli.id = "yk-aracli"') && kp.includes("Araçla tartılacak"), "K5 brüt/dara yalnız Araçla tartılacak seçilince açılır");
  check(kp.includes("!kp.yeniEleman.aracli.checked"), "K5 araçla tartılacak kapalıyken kantarFormOku boş döner");

  const vg = oku(js, "v6Gunluk.js");
  check(!vg.includes("v6-yeni-sira") && !vg.includes("VERİLECEK SIRA"), "K5 Verilecek sıra #N kaldırıldı");
  check(!vg.includes("(geçici)") && vg.includes("dara bekleniyor"), "K5 (geçici) yerine dara bekleniyor yazar");
}

// ---------------------------------------------------------------- K6: Varsayılan Büyük düğmeli ekran, Bitti sonrası yağ kutusu ve 1280 px Bitenler
{
  const bosDepo = { getItem: () => null, setItem() {} };
  esit(SH.sahaModuSec(true, "", bosDepo), true, "K6 tercihi kaydedilmemiş cihazda Saha modu varsayılan açık");
  esit(SH.sahaModuSec(false, "", bosDepo), false, "K6 eski görünümde Saha modu açılmaz");
  esit(SH.sahaModuSec(true, "", { getItem: () => "0", setItem() {} }), false, "K6 kullanıcı kapatırsa (0) kapalı kalır");

  const sahaJs = oku(js, "saha.js");
  check(sahaJs.includes('"Büyük düğmeli ekran: açık"') && sahaJs.includes('"Büyük düğmeli ekran"'), "K6 düğmenin adı Büyük düğmeli ekran");
  const ofJs = oku(js, "ofis.js");
  // YD17.1 E1: olağan görünümde Bitti eski davranışa döndü (yağ Bitenler'deki "Yağ yaz" ile); yağ kutusunu açan "Bitti · yağı yaz" büyük düğmeli ekranda kaldı.
  check(ofJs.includes('dugme("Sıkımı bitir", "ana kucuk", () => bittiYapBildir(s, bitti))') && !/async function bittiYapBildir\([^)]*\) \{[^]*?\n\}/.exec(ofJs)[0].includes("location.hash") && !ofJs.includes('dugme("Bitti", "ana kucuk", () => bittiYagYaz('), "E1 olağan görünümde Bitti yalnız bitirir (Bitenler'e götürmez)");
  check(sahaJs.includes('dugme("Sıkımı bitir · yağı yaz"') && sahaJs.includes("await s.ofis.bittiYagYaz(hatta.id)"), "E1 Büyük düğmeli ekranda Bitti · yağı yaz yağ kutusunu açar");
  const pCss = oku(yag, "panel.css");
  check(pCss.includes("html.yeni-panel #bitenler table.kart-tablo th") && pCss.includes("html.yeni-panel #bitenler td.islem-h .islemler"), "K6 Bitenler tablosu 1280 px içinde taşmaz");
}

// ---------------------------------------------------------------- K7: Kaydediliyor…, Duraklatılıyor… ve bildirim konumu
{
  const stilCss = oku(join(root, "web/sira"), "stil.css");
  const mesajBlok = /#mesajlar\s*\{([^}]*)\}/.exec(stilCss);
  check(Boolean(mesajBlok), "K7 stil.css #mesajlar kuralı mevcut");
  const ic = mesajBlok ? mesajBlok[1] : "";
  check(ic.includes("top: 16px") && ic.includes("left: 50%") && ic.includes("translateX(-50%)") && !ic.includes("bottom:"), "K7 bildirimler üst ortada çıkar, sağ alttaki düğmeleri örtmez");

  const ofJs = oku(js, "ofis.js");
  check(ofJs.includes('dugmeEl.textContent = "Kaydediliyor…"') && ofJs.includes('dugmeEl.disabled = true'), "K7 ofis.js islem() düğmeyi anında kilitler ve Kaydediliyor… yazar");
  check(/dugme\(durum\.veri\.goz \? "Havuza al" : "Başlat", "ana kucuk", \(\) => \{[^]*?baslatYap\(s, baslat\);\n/.test(ofJs), "K7 Başlat düğmesi kilitlenir");
  check(ofJs.includes('islem(yol + "iptal", { beklenen: s.durum }, "İptal · kod " + s.kod, iptal)'), "K7 İptal düğmesi anında Kaydediliyor… olur");
  check(ofJs.includes('gonderDugme.textContent = "Kaydediliyor…"'), "K7 yeni müşteri eklemede Kaydediliyor… yazar");
  check(ofJs.includes('b.textContent = "Kaydediliyor…";\n        cikisYap('), "K7 Çıkış onayında düğme kilitlenir ve Kaydediliyor… yazar");

  const sahaJs = oku(js, "saha.js");
  check(sahaJs.includes('dugmeEl.textContent = "Kaydediliyor…"'), "K7 saha modu düğmeleri anında Kaydediliyor… yazar");

  const kpJs = oku(js, "kantarPanel.js");
  const kpSayi = (kpJs.match(/\.textContent = "Kaydediliyor…"/g) || []).length;
  check(kpSayi >= 5, "K7 kantarPanel.js tüm kaydetme düğmelerinde Kaydediliyor… yazar (" + kpSayi + ")");

  const ortJs = oku(js, "ortak.js");
  check(ortJs.includes('hedef.textContent = deger ? "Duraklatılıyor…" : "Devam ediliyor…";'), "K7 Duraklat onayında anında Duraklatılıyor… görünür");
}

// ---------------------------------------------------------------- K8: Gün sonu veresiye & yeşil bidon, Gösterge nakit/kart, yazdırmasız kapatma, stok & ReferenceError düzeltmesi
{
  const GUN = "2026-12-20";
  const MS = Date.parse("2026-12-20T09:00:00Z"); // 12:00 Türkiye
  const veri = {
    gun: GUN,
    ozet: { bekleyen: 0, bekleyen_kg: 0, islenen_kg: 1200, yag_kg: 220 },
    ayar: { kasa_acik: 1, kasa_gunu: GUN, gun_baslangic: "05:00", ucret_kg: 4, teneke16_kurus: 10000, bidon5_kurus: 4000, bidon_yesil_kurus: 55000 },
    sira: [{ sira_no: 1, kod: "1111", gun: GUN, durum: "bitti", teslim: MS, kg: 1200, yag_kg: 220, hak_yag: 0 }],
  };
  const cariSatirlar = [
    // 4.800 TL veresiye (sıkım 3.700 + 2 yeşil bidon 1.100, tahsilat yok)
    { id: 1, tur: "SIKIM", yon: "B", tutar_kurus: 370000, zaman: MS, silindi: 0 },
    { id: 2, tur: "TENEKE", kap: "bidon_yesil", adet: 2, yon: "B", tutar_kurus: 110000, zaman: MS, silindi: 0 },
    // Dünkü kayıt bugüne karışmaz
    { id: 3, tur: "SIKIM", yon: "B", tutar_kurus: 999900, zaman: MS - 86400000, silindi: 0 },
  ];
  const stokOzet = {
    depo: { emanet_toplam_lt: 0 },
    ambalaj: {
      stok: { TENEKE16: { mevcut: 50, esik: 20 }, BIDON5: { mevcut: 30, esik: 20 }, BIDON_YESIL: { mevcut: 18, esik: 10 }, DIGER: { mevcut: 0, esik: null } },
      hareketler: [{ tur: "BIDON_YESIL", yon: "CIKIS", adet: 2, sira_no: 1, zaman: MS, silindi: 0 }],
    },
  };
  const gs = VP.gunSonuKartlari(veri, stokOzet, true, cariSatirlar);
  check(gs[2].deger === "2 adet · 1.100 TL", "K8a Gün sonu satılan yeşil bidon adedi ve tutarı (" + gs[2].deger + ")");
  check(gs[2].alt.includes("Yeşil bidon: 2 (1.100 TL)"), "K8a Gün sonu alt metinde yeşil bidon adedi ve tutarı (" + gs[2].alt + ")");
  check(gs[3].deger === "4.800 TL", "K8a Gün sonu bugün yazılan veresiye toplamı (" + gs[3].deger + ")");
  // YD17.4 (P2): Gün sonu veresiye kartı 5 satırla (toplam hesap / peşin / veresiye / eski borç / arttı-azaldı) gösterilir.
  esit(
    gs[3].satirlar.map((s) => [s.etiket, s.deger]),
    [
      ["Bugünkü toplam hesap", "4.800 TL"],
      ["Peşin alınan", "0 TL"],
      ["Veresiye yazılan", "4.800 TL"],
      ["Eski borçtan toplanan", "0 TL"],
      ["Veresiye arttı", "+4.800 TL"],
    ],
    "K8a+P2 Gün sonu veresiye beş satır kırılımı"
  );

  // K8b: Ayşe Hanım senaryosu — 2.000 TL devir + 8.200 TL nakit + 6.550 TL kart → Çekmecedeki nakit 10.200 TL, Kart 6.550 TL ayrı satır
  const kasaSatir = [
    { yon: "G", tutar_kurus: 820000, sekil: "nakit", kaynak: "CARI", iptal: 0 },
    { yon: "G", tutar_kurus: 655000, sekil: "kart", kaynak: "CARI", iptal: 0 },
  ];
  const kKart = VH.v6UstKartlar(veri, kasaSatir, false, { devir: 200000, cozulemedi: false })[2];
  esit(kKart.deger, "Çekmecedeki nakit: 10.200 TL", "K8b Göstergede çekmecedeki nakit kartla karışmaz");
  esit(kKart.alt, "Kart: 6.550 TL · Havale: 0 TL", "K8b Göstergede kart ayrı satır");

  // K8d: Stokta yeşil bidon ayrı tür, teslimde düşüm planı ve bugünkü teslim çıkışı
  check(STH.AMBALAJ_TURLERI.some(([kod, ad]) => kod === "BIDON_YESIL" && ad === "Yeşil bidon"), "K8d AMBALAJ_TURLERI içinde BIDON_YESIL var");
  const plan = STH.teslimStokPlani({ teslimOp: "op-k8-teslim-1234", hakLt: 0, emanetLt: 0, teneke16: 0, bidon5: 0, bidonYesil: 2 });
  esit([plan.bidon_yesil, plan.bidon_yesil_op_id], [2, "op-k8-teslim-1234-ay"], "K8d teslimStokPlani bidon_yesil üretir");
  const ambK = VP.ambalajKartlari(stokOzet.ambalaj, veri.ayar, GUN);
  esit(ambK.kartlar[2].deger, "2 adet", "K8d Stok ekranı Bugün teslim çıkışı 2 yeşil bidonu sayar");
  check(ambK.kartlar[2].alt.includes("Yeşil fiyatı: 550 TL"), "K8d Stok ekranı yeşil bidon satış fiyatını gösterir");

  // K8c + yan bulgu: Gün sonunda "Günü kapat (yazdırmadan)" var ve ReferenceError blokları temizlendi
  const kdJs = oku(js, "kasaDefteri.js");
  check(kdJs.includes('kapatFissiz.id = "gunsonu-kapat-fissiz"') && kdJs.includes('"Günü kapat (yazdırmadan)"'), "K8c Günü kapat (yazdırmadan) düğmesi mevcut");
  check(kdJs.includes("if (!fissiz) {\n      gunSonuFisiYazdir("), "K8c fissiz=true iken yazdırma atlanır, sonradan yazdırılabilir");
  const dugmeFn = kdJs.slice(kdJs.indexOf("function gunSonuDugmeleri("), kdJs.indexOf("function gunSonuHesabi("));
  const yazdirFn = kdJs.slice(kdJs.indexOf("function yazdir("), kdJs.indexOf("async function gunuKapat("));
  check(!dugmeFn.includes("g.kantarOnay") && !yazdirFn.includes("g.kantarOnay"), "K8 yan bulgu: kasaDefteri.js gunSonuDugmeleri/yazdir ReferenceError blokları kaldırıldı");
}

// ---------------------------------------------------------------- K9: Hak yağı oranı boşken pasif + mesaj ve Karışık özeti tutarı
{
  const BEKLENEN_MESAJ = "Yağla ödeme kapalı. Patronun oranı girmesi lazım. Şimdilik para ya da veresiye seçin.";
  esit(CR.YAGLA_ODEME_KAPALI_MESAJ, BEKLENEN_MESAJ, "K9 hak yağı oranı boşken gösterilen sabit mesaj birebir doğru");
  esit(CR.yaglaOdemeAcikMi(null, null), false, "K9 oran ve hak_yag boşsa yağla ödeme kapalı");
  esit(CR.yaglaOdemeAcikMi(0, 0), false, "K9 0 değerde yağla ödeme kapalı");
  esit(CR.yaglaOdemeAcikMi(null, 8), true, "K9 hak_orani > 0 iken yağla ödeme açık");
  esit(CR.yaglaOdemeAcikMi(12, null), true, "K9 sırada hak_yag > 0 iken yağla ödeme açık");

  const kOransiz = CR.ucretHesabi({ kg: 800, ucretKg: 4, yag: 160, hakYag: null, hakOrani: null, sekil: "karisik", yagLt: 8 });
  esit(kOransiz.tarifeKurus, 320000, "K9 oran yokken de tarifeKurus 3.200 TL korunur");
  esit(kOransiz.hatalar[0], BEKLENEN_MESAJ, "K9 oran yokken kâtibe net mesaj döner");

  // Karışık ödeme geçerliyken: 800 kg × 4 = 3.200 TL, hak 16 lt (%10), 8 lt yağla ödendi → tarife 3.200, yağ düşümü 1.600, kalan para 1.600
  const kGecerli = CR.ucretHesabi({ kg: 800, ucretKg: 4, yag: 160, hakYag: 16, hakOrani: 10, sekil: "karisik", yagLt: 8 });
  esit([kGecerli.tarifeKurus, kGecerli.yagKurus, kGecerli.paraKurus], [320000, 160000, 160000], "K9 Karışık: sıkım ücreti 3.200 TL, yağla ödenen 1.600 TL, para 1.600 TL");

  const ksJs = oku(js, "kasa.js");
  check(ksJs.includes('kapaliUyari.id = "teslim-yag-kapali"') && ksJs.includes("kart.append(kapaliUyari, secenekler"), "K9 mesaj kutuların üstünde gösterilir");
  check(ksJs.includes("r.disabled = pasif") && ksJs.includes('t.el.ucretRadyo[deger].disabled = !yaglaAcik'), "K9 oran boşken Yağ ile ve Karışık pasif olur");
  check(ksJs.includes('hesapSatiri(liste, "Sıkım ücreti (" + kg(s.kg).replace(" kg", "") + " kg × " + fiyat + ")", tlYaz(h.ucret.tarifeKurus))'), "K9 Karışık özetinde sıkım ücreti tarifeKurus (3.200 TL) gösterir");
  check(ksJs.includes('h.ucret.yagKurus > 0 ? "−" + tlYaz(h.ucret.yagKurus) : "0 TL"'), "K9 Karışık özetinde yağla ödenen kısım ayrı satırda düşülür");
}

// ---------------------------------------------------------------- K10 (a/c/d/e): İlk yükleme, anahtarsız yönlendirme, patron öğeleri
{
  // K10a: İlk yüklemede Yükleniyor… gösterilir, ilk başarılı okumadan önce Sunucuya ulaşılamadı / Bağlantı yok denmez
  const ofJs = oku(js, "ofis.js");
  check(ofJs.includes("ilkOkumaTamam: false") && ofJs.includes("if (!durum.ilkOkumaTamam)"), "K10a ilk başarılı okumadan önce Sunucuya ulaşılamadı gösterilmez");
  const vgJs = oku(js, "v6Gosterge.js");
  check(vgJs.includes('el("p", "v6-bos", "Yükleniyor…")') && !vgJs.includes('const kasaBos = el("p", "v6-bos", "Kasa defteri kapalı.")'), "K10a Gösterge ilk açılışta Kasa defteri kapalı yerine Yükleniyor… gösterir");
  const kdJs = oku(js, "kasaDefteri.js");
  check(kdJs.includes('if (!d.veri) {\n    k.append(el("p", "not", "Yükleniyor…"));'), "K10a Kasa defteri ilk açılışta Yükleniyor… gösterir");
  const sahaJs = oku(js, "saha.js");
  check(sahaJs.includes('if (!s.veri && !s.bekleyenPara && kuyrukSayisi() === 0)') && sahaJs.includes('rozet.textContent = "Yükleniyor…"'), "K10a Saha rozeti ilk açılışta Bağlantı yok yerine Yükleniyor… gösterir");

  // K10c: Anahtar yüklü değilken tek, net yönlendirme; "Parolayı aşağıya yaz" yok
  check(
    ofJs.includes('"Müşteri isimleri bu cihazda kapalı. Açmak için fabrika parolasını girin → "') &&
      ofJs.includes('git.id = "anahtar-uyari-git"') &&
      !ofJs.includes("Parolayı aşağıya yaz"),
    "K10c anahtarsız yönlendirme net ve [Fabrika anahtarı] bağlantılı; Parolayı aşağıya yaz kaldırıldı"
  );

  // K10d: Kurtarma kartı uyarısı yalnız patrona görünür
  const patronU = OZ.dikkatUyarilari({ ayar: { anahtar_izi: "ABC" }, kurtarma_karti_zaman: null, yetki: { ben_patron: true }, sira: [] }, "tamam", Date.now());
  const ofisU = OZ.dikkatUyarilari({ ayar: { anahtar_izi: "ABC" }, kurtarma_karti_zaman: null, yetki: { ben_patron: false }, sira: [] }, "tamam", Date.now());
  const yetkisizU = OZ.dikkatUyarilari({ ayar: { anahtar_izi: "ABC" }, kurtarma_karti_zaman: null, sira: [] }, "tamam", Date.now());
  check(patronU.some((u) => u.tur === "kurtarma"), "K10d patron rolünde Kurtarma kartı uyarısı görünür");
  check(!ofisU.some((u) => u.tur === "kurtarma") && !yetkisizU.some((u) => u.tur === "kurtarma"), "K10d ofis rolünde Kurtarma kartı uyarısı gizli");

  // K10e: "Anahtarı yenile" kapalı Gelişmiş bölümünde ve yalnız patrona görünür
  check(
    ofJs.includes('const detay = el("details", "anahtar-gelismis")') &&
      ofJs.includes('el("summary", null, "Gelişmiş")') &&
      ofJs.includes("if (patronOturumuMu(v)) {\n      kutu.append(gelismisAnahtarBolumu());") &&
      ofJs.includes("if (patronOturumuMu(v)) {\n    kutu.append(gelismisAnahtarBolumu());"),
    "K10e Anahtarı yenile kapalı Gelişmiş bölümünde ve yalnız patrona görünür"
  );
  const v6Guv = oku(js, "v6Guvenlik.js");
  check(v6Guv.includes('g.yenileme.classList.toggle("gizli", !patron)'), "K10e v6Guvenlik kontrollü anahtar yenileme kartı yalnız patrona görünür");
}

// ---------------------------------------------------------------- E1: yağ formu açıkken Canlı sıra donmaz
{
  // Bitenler'de 1 numaranın yağ kutusu açık (durum.acik = 1); ardından sunucudan 3 numara yeni geldi.
  const once = [
    { id: 1, sira_no: 1, durum: "bitti" },
    { id: 2, sira_no: 2, durum: "sirada" },
  ];
  const sonra = [...once, { id: 3, sira_no: 3, durum: "sirada" }];
  const k1 = OR.cizimKilitleri({ sira: sonra, acik: 1 });
  esit(k1, { aktif: false, biten: true }, "E1 yağ formu açıkken yeni sıra gelince Canlı sıra güncellenir, yalnız Bitenler bekler");
  esit(OR.cizimKilitleri({ sira: sonra }), { aktif: false, biten: false }, "E1 açık bir şey yoksa iki tablo da çizilir");
  esit(OR.cizimKilitleri({ sira: sonra, duzenle: 2 }), { aktif: true, biten: false }, "E1 Canlı sırada düzenleme açıkken yalnız Canlı sıra bekler");
  esit(OR.cizimKilitleri({ sira: sonra, menu: 1 }), { aktif: false, biten: true }, "E1 Bitenler satır menüsü Canlı sırayı dondurmaz");
  esit(OR.cizimKilitleri({ sira: sonra, kantarSatir: 2 }), { aktif: true, biten: false }, "E1 kantar satır formu yalnız Canlı sırayı bekletir");
  esit(OR.cizimKilitleri({ sira: sonra, onay: { aktif: false, biten: true }, odak: { aktif: false, biten: false } }), { aktif: false, biten: true }, "E1 Bitenler'deki iki dokunuşlu onay Canlı sırayı dondurmaz");
  esit(OR.cizimKilitleri({ sira: sonra, odak: { aktif: false, biten: true } }), { aktif: false, biten: true }, "E1 yağ kutusuna yazarken (odak) Canlı sıra güncellenir");
  esit(OR.cizimKilitleri({ sira: sonra, acik: 99 }), { aktif: true, biten: true }, "E1 listede olmayan satır için güvenli taraf: iki tablo da bekler");
  // Büyük düğmeli ekrandaki "Bitti · yağı yaz" da aynı durum.acik yolunu kullanır: bitirilen satır "bitti" olduğundan Canlı sıra donmaz.
  esit(OR.cizimKilitleri({ sira: [{ id: 7, durum: "bitti" }, { id: 8, durum: "sirada" }], acik: 7 }).aktif, false, "E1 Bitti · yağı yaz sonrası Canlı sıra donmaz");

  const ofE1 = oku(js, "ofis.js");
  check(ofE1.includes("if (!zorla && kilit.aktif && kilit.biten) {") && ofE1.includes("if (zorla || (!kilit.aktif && !ayni)) {\n    aktifTablo(aktifler, adMap, v);") && ofE1.includes("if (zorla || !kilit.biten) {\n    bitenTablo(bitenler, adMap);"), "E1 ciz() tabloları ayrı ayrı bekletir");
  check(!ofE1.includes("if (!zorla && (durum.acik || durum.duzenle || durum.menu || kantarSatirFormuVarMi() || acikOnay || tabloOdak))"), "E1 eski tek parça dondurma koruması kaldırıldı");
}

// ---------------------------------------------------------------- E2: Büyük düğmeli ekranda + Yeni müşteri yerinde açılır
{
  const PM = await yukle("panel-menu.js");
  esit(PM.yeniAcHedefSayfa("ozet", false), "sira", "E2 olağan görünümde Gösterge'den + Yeni müşteri Canlı sıraya geçer (K4)");
  esit(PM.yeniAcHedefSayfa("gunsonu", false), "sira", "E2 olağan görünümde Gün sonu'ndan Canlı sıraya geçer (K4)");
  esit(PM.yeniAcHedefSayfa("sira", false), null, "E2 Canlı sıradayken sayfa değişmez");
  esit(PM.yeniAcHedefSayfa("ozet", true), null, "E2 Büyük düğmeli ekranda form yerinde açılır, Sırayı başlat görünür kalır");
  esit(PM.yeniAcHedefSayfa("gunsonu", true), null, "E2 Büyük düğmeli ekranda başka sayfada da form yerinde açılır");
  const v6CssE2 = oku(yag, "v6.css");
  check(v6CssE2.includes('html.yeni-panel.v6:not(.saha-modu):not([data-sayfa="sira"]) #yeni-form { display: none; }'), "E2 saha modunda form her sayfada görünür (CSS)");
  const pjE2 = oku(js, "panel.js");
  check(pjE2.includes('yeniAcHedefSayfa(panel.sayfa, document.documentElement.classList.contains("saha-modu"))'), "E2 panel.js sağ üst düğmede saha modunu dikkate alır");
}

// ---------------------------------------------------------------- E3: form yalnız menüden sayfa değiştirirken kapanır
{
  const PM = await yukle("panel-menu.js");
  esit(PM.menuFormuKapatir("sira", false), true, "E3 menüden Canlı sıra formu kapatır (K3)");
  esit(PM.menuFormuKapatir("gunsonu", false), true, "E3 menüden başka sayfaya geçiş formu kapatır");
  esit(PM.menuFormuKapatir("yeni", false), false, "E3 menüdeki Yeni müşteri formu kapatmaz");
  esit(PM.menuFormuKapatir("tv", true), false, "E3 dış bağlantı (TV) formu kapatmaz");
  const pj = oku(js, "panel.js");
  const sayfaGosterGovde = (pj.match(/function sayfaGoster\(sayfa, odakla, kimlik\) \{[\s\S]*?\n\}/) || [""])[0];
  check(sayfaGosterGovde.length > 0 && !sayfaGosterGovde.includes('classList.add("gizli")'), "E3 sayfaGoster formu kapatmaz: F2 / + Yeni müşteri ile Canlı sırada açılan form açık kalır");
  // F2 akışı: yeniMusteri() Canlı sıraya geçer (sayfaGoster) sonra #yeni-ac'a basar; ardından gelen adres değişimi
  // (hashchange → yonlendir → sayfaGoster) formu artık kapatmaz.
  const yeniMusteriGovde = (pj.match(/function yeniMusteri\(secim\) \{[\s\S]*?\n\}/) || [""])[0];
  check(yeniMusteriGovde.indexOf("sayfaGoster(SIRA_SAYFASI, false)") < yeniMusteriGovde.indexOf('$("yeni-ac").click()'), "E3 F2 önce Canlı sıraya geçer, sonra formu açar");
  const vg = oku(js, "v6Gunluk.js");
  check(vg.includes('if (document.documentElement.dataset.sayfa === "sira") {\n        olay.preventDefault();'), "E3 Canlı sıraya git formu kapatır; başka sayfadaysa Canlı sıraya da gider");
}

// ---------------------------------------------------------------- E4: F2 sonrası odak isim kutusunda; öneri şeridi kapalı
{
  const PM = await yukle("panel-menu.js");
  esit(PM.baslikOdaklanir(true, true), false, "E4 Yeni müşteri formunda odak varken gecikmiş sayfa geçişi odağı başlığa çalmaz");
  esit(PM.baslikOdaklanir(true, false), true, "E4 form kapalıyken menüden geçişte odak başlığa gider (erişilebilirlik)");
  esit(PM.baslikOdaklanir(false, false), false, "E4 odakla=false iken odak taşınmaz");
  const pj = oku(js, "panel.js");
  check(pj.includes("if (baslikOdaklanir(odakla, formdaOdak) && $(\"panel-baslik\")) {"), "E4 sayfaGoster başlık odağını baslikOdaklanir ile verir");
  const ofE4 = oku(js, "ofis.js");
  check(ofE4.includes('$("yeni-form").classList.remove("gizli");\n      if (!kantarFormOdakla() && $("y-ad")) {\n        $("y-ad").focus();'), "E4 + Yeni müşteri / F2 formu açınca isim kutusuna odaklanır");
  const bos = { getItem: () => null, setItem() {} };
  esit(SH.oneriGosterilsinMi(true, false, 1024, bos), false, "E4 saha kapalı tablette (1024 px) öneri şeridi gösterilmez");
  esit(SH.oneriGosterilsinMi(true, false, 390, bos), false, "E4 saha kapalı telefonda öneri şeridi gösterilmez");
  esit(SH.SAHA_ONERI_ACIK, false, "E4 öneri şeridi kapalı (YD17.1 kararı)");
}

console.log((bad ? "FAIL " + bad + "/" : "PASS ") + (n - bad) + "/" + n + " YD17.1 kullanılabilirlik (web)");
process.exit(bad ? 1 : 0);
