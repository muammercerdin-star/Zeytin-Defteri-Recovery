// YD17.2 web testleri:
// 1) A listesindeki eski kelimelerin panel kodunda kullanıcıya görünen metin olarak kalmadığının taraması
// 2) B3, B8, C3, C6, C8, C12 (ve C7, C10, C11, D, zs-53) davranış ve metin testleri.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, extname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const siraKok = join(root, "web/sira");
const yag = join(siraKok, "yaghane");
const js = join(yag, "js");
const yukle = (d) => import(pathToFileURL(join(js, d)).href);
const oku = (...yol) => readFileSync(join(...yol), "utf8");

const PM = await yukle("panel-menu.js");
const AH = await yukle("aramaHesap.js");
const KH = await yukle("kabulHesap.js");
const VP = await yukle("v6ParaHesap.js");
const OZ = await yukle("ozet.js");
const VH = await yukle("v6Hesap.js");
const RH = await yukle("raporHesap.js");
const CR = await yukle("cari.js");
const KSH = await yukle("kasaHesap.js");
const IZ = await yukle("izHesap.js");
const VYH = await yukle("v6YonetimHesap.js");
const TV = await yukle("tv.js");
const SR = await yukle("surum.js");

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

function dosyalariTopla(dizin) {
  const sonuc = [];
  for (const e of readdirSync(dizin, { withFileTypes: true })) {
    const tam = join(dizin, e.name);
    if (e.isDirectory()) {
      sonuc.push(...dosyalariTopla(tam));
    } else if (/\.(js|html|css)$/.test(e.name)) {
      sonuc.push(tam);
    }
  }
  return sonuc;
}

function yorumlariTemizle(kaynak, uzanti) {
  if (uzanti === ".html") {
    return kaynak.replace(/<!--[\s\S]*?-->/g, "");
  }
  const bloksuz = kaynak.replace(/\/\*[\s\S]*?\*\//g, "");
  return bloksuz.replace(/(^|[^:\\])\/\/[^\n]*/g, "$1");
}

// ---------------------------------------------------------------- 1) A, C ve D metin taraması
{
  // Panel ve çiftçi sayfası kaynakları (havuzcu.html eski SHA korumalı olduğu için ve destek/kvkk hariç).
  const dosyalar = dosyalariTopla(siraKok).filter((f) => {
    const goreli = relative(siraKok, f);
    if (goreli.startsWith("destek/")) {
      return false;
    }
    if (goreli === "kvkk.html" || goreli === "yaghane/havuzcu.html") {
      return false;
    }
    return true;
  });

  const yasakMetinler = [
    "Açılış devri",
    "açılış devri",
    "Cari hesaplar",
    "cari hesaplar",
    "Cariye yazılacak",
    "cariye yazılacak",
    "Cari ekstre",
    "cari ekstre",
    "CARİ EKSTRE",
    "Düzeltme (ters kayıt)",
    "Tahmini dara",
    "şifreli gider · hafızadan tanır",
    "hafızadan tanır",
    "Sistem beklenenleri",
    "Beklenen nakit",
    "Fiziksel sayım ve fark",
    "Günlük kasa & hak ediş",
    "satırda dondurulan",
    "Ambalaj alım girişi",
    "elle düzeltme",
    "Elle düşüm / fire",
    "Hepsini basıldı say",
    "Araç kabulü aç",
    "Araç kabulünü aç",
    "İz kaydı",
    "(okunamadı)",
    "Yağhanenin kısa adı",
    "Dökme (traktör)",
    "YD4 ile gelecek",
    "Hakkı yağ",
    "hakkı yağ",
    "İşlevler aynıdır",
    "işlevler aynıdır",
    "Telefon numaraları sunucuya gitmez",
    "hangi cihazlara aktarıldığı hiçbir yerde kaydedilmez",
  ];

  const ihlaller = [];
  for (const f of dosyalar) {
    const ham = readFileSync(f, "utf8");
    const temiz = yorumlariTemizle(ham, extname(f));
    const goreli = relative(root, f);
    for (const yasak of yasakMetinler) {
      if (temiz.includes(yasak)) {
        ihlaller.push(goreli + " -> " + yasak);
      }
    }
  }
  esit(ihlaller, [], "A/C/D eski metinleri panel ve çiftçi kaynaklarında kullanıcıya görünen metin olarak kalmadı");

  // A: "4.800 B" / "2.400 A" yerine "4.800 borçlu" / "2.400 alacaklı"
  esit(CR.bakiyeYaz(480000), "4.800 borçlu", "A bakiyeYaz borçlu biçimi");
  esit(CR.bakiyeYaz(-240000), "2.400 alacaklı", "A bakiyeYaz alacaklı biçimi");
  esit(CR.bakiyeYaz(0), "0", "A bakiyeYaz sıfır");

  // A: Fabrika anahtarı sayfası ofiste teknik ayrıntı (parmak izi / sıfır bilgi / AES-GCM) göstermez;
  // patronda kapalı "Ayrıntı" altında gösterir ve kart başlığı "İsim kilidi"dir.
  esit(VYH.anahtarTeknikAyrinti(false, "abcdEFGH123"), null, "A ofis rolünde teknik ayrıntı gizli");
  const patronAyrinti = VYH.anahtarTeknikAyrinti(true, "abcdEFGH123");
  check(Boolean(patronAyrinti), "A patron rolünde teknik ayrıntı üretilir");
  esit(patronAyrinti.baslik, "Ayrıntı", "A patron teknik ayrıntı başlığı 'Ayrıntı'");
  check(patronAyrinti.aciklama.includes("AES-GCM"), "A patron teknik ayrıntısı AES-GCM bilgisini içerir");
  esit(patronAyrinti.parmakIzi, "abcd EFGH 123", "A patron teknik ayrıntı parmak izi biçimi");
  const guvKaynak = oku(js, "v6Guvenlik.js");
  check(guvKaynak.includes('"İsim kilidi"'), "A fabrika anahtarı kart başlığı 'İsim kilidi'");
  check(guvKaynak.includes('el("details", "v6-anahtar-ayrinti gizli")'), "A teknik ayrıntı kapalı <details> öğesi içinde");

  // A: Teneke ve bidon eşik etiketi sadeleşti
  const stokKaynak = oku(js, "stok.js");
  check(stokKaynak.includes("Şu kadar kalınca uyar"), "A stok.js içinde 'Şu kadar kalınca uyar' kullanılır");
  check(!yorumsuzMetinVarMi(stokKaynak, "Eşik:"), "A stok.js içinde eski 'Eşik:' etiketi yok");

  // A: Çiftçi sayfası yağhane adı alanı
  const bulHtml = oku(siraKok, "bul/index.html");
  check(bulHtml.includes("Yağhanenin adı (ör. Ortahan)"), "A bul/index.html 'Yağhanenin adı (ör. Ortahan)'");
}

function yorumsuzMetinVarMi(kaynak, aranan) {
  return yorumlariTemizle(kaynak, ".js").includes(aranan);
}

// ---------------------------------------------------------------- 2) B3: Arama davranışı
{
  // YD19.5 (1): arama hiçbir sayfada sayfayı değiştirmez (eski aramaHedefSayfa kalktı); başka sayfada sonuç listesi açılır.
  esit(typeof PM.aramaHedefSayfa, "undefined", "B3/YD19.5 aramayla sayfa değiştiren yardımcı yok");
  const bitenSonuc = { satirlar: [{ durum: "teslimEdildi" }] };
  esit(AH.aramaListesiAcilirMi("ahmet", "ozet", { satirlar: [] }, false), true, "YD19.5 özet sayfasında liste açılır (sonuç yoksa da)");
  esit(AH.aramaListesiAcilirMi("ahmet", "bitenler", bitenSonuc, false), false, "B3 Bitenler'de tablo süzülür; sonuç oradaysa liste yok");
  esit(AH.aramaListesiAcilirMi("ahmet", "teslim", { satirlar: [{ durum: "teslim" }] }, false), false, "B3 Teslim'de tablo süzülür");
  esit(AH.aramaListesiAcilirMi("", "kasa", bitenSonuc, false), false, "B3 arama boşaltılınca liste kapanır");
  esit(AH.aramaListesiAcilirMi("   ", "ozet", bitenSonuc, false), false, "B3 arama boşlukken liste yok");
  esit(AH.aramaListesiAcilirMi("ahmet", "kantar", bitenSonuc, true), false, "B3 kantar kilitliyken liste açılmaz");

  esit(PM.sayfaDegisinceAramaTemizlenirMi("sira", "kasa", "ali", false), true, "B3 başka sayfaya geçince arama temizlenir");
  esit(PM.sayfaDegisinceAramaTemizlenirMi("sira", "sira", "ali", false), false, "B3 aynı sayfada arama korunur");
  esit(PM.sayfaDegisinceAramaTemizlenirMi("ozet", "sira", "ali", true), false, "B3 arama yazarak geçerken kutu temizlenmez");
  esit(PM.sayfaDegisinceAramaTemizlenirMi("sira", "kasa", "", false), false, "B3 zaten boş kutuda temizleme gerekmez");
}

// ---------------------------------------------------------------- 3) B8: Bidon uyarısı (gerçek yağ + dara bekleyen kabul)
{
  // Dara bekleniyorsa brüt üzerinden sahte uyarı çıkmaz
  esit(KH.satirDaraBekliyorMu({ brut_kg: 3200, dara_kg: null }), true, "B8 brüt var dara yok -> dara bekliyor");
  esit(KH.satirDaraBekliyorMu({ brut_kg: 3200, dara_kg: 2000 }), false, "B8 brüt ve dara tamam -> beklemiyor");
  esit(KH.satirDaraBekliyorMu({ brut_kg: null, dara_kg: null }), false, "B8 brüt yoksa -> beklemiyor");

  const daraUyari = KH.bidonUyarisi({
    netKg: 3200,
    bidonAdet: 4,
    bidonLt: 50,
    sezonRandiman: 5,
    daraBekliyor: true,
  });
  esit(daraUyari, null, "B8 kabulde dara alınana kadar bidon uyarısı çıkmaz");

  // Yağ litresi girildiyse tahmin değil gerçek litre kullanılır (sezonRandiman olmasa bile)
  const gercekUyari = KH.bidonUyarisi({
    netKg: 500,
    bidonAdet: 2,
    bidonLt: 50,
    sezonRandiman: null,
    gercekYagLt: 130,
  });
  check(Boolean(gercekUyari), "B8 gerçek yağ bidon kapasitesini aşınca uyarı verir");
  esit(gercekUyari.gercekMi, true, "B8 gerçek yağ kullanıldığı işaretlenir");
  esit(gercekUyari.gercekLt, 130, "B8 gerçek litre (130 lt) esas alınır");
  esit(gercekUyari.getirilenLt, 100, "B8 bidon kapasitesi 100 lt");
  esit(gercekUyari.eksikLt, 30, "B8 eksik 30 lt");
  check(!gercekUyari.metin.includes("tahmini"), "B8 gerçek yağ uyarısında 'tahmini' yazmaz");

  // Gerçek yağ bidona sığıyorsa, tahmini yüksek olsa bile uyarı çıkmaz
  const gercekYeter = KH.bidonUyarisi({
    netKg: 2000,
    bidonAdet: 3,
    bidonLt: 50,
    sezonRandiman: 4,
    gercekYagLt: 120,
  });
  esit(gercekYeter, null, "B8 gerçek yağ (120 lt) kapasiteye (150 lt) sığıyorsa tahmin yüzünden uyarı çıkmaz");

  // Yağ henüz girilmemişse ve dara tamamsa tahminle çalışmaya devam eder
  const tahminiUyari = KH.bidonUyarisi({
    netKg: 1000,
    bidonAdet: 2,
    bidonLt: 50,
    sezonRandiman: 5,
  });
  check(Boolean(tahminiUyari) && !tahminiUyari.gercekMi, "B8 yağ girilmeden net kg üzerinden tahmin uyarısı verir");
  esit(tahminiUyari.tahminiLt, 200, "B8 1000 kg / 5 = 200 lt tahmin");
}

// ---------------------------------------------------------------- 4) C3: Sıfır olan ambalaj kalemleri gösterilmez
{
  const kalemler = [
    { ad: "16 lt teneke", adet: 2 },
    { ad: "5 lt bidon", adet: 0 },
    { ad: "Yeşil bidon", adet: 1 },
  ];
  esit(VP.ambalajKalemOzeti(kalemler), "16 lt teneke: 2 · Yeşil bidon: 1", "C3 sıfır olan tür atlanır");
  esit(VP.ambalajKalemOzeti([{ ad: "16 lt teneke", adet: 0 }, { ad: "5 lt bidon", adet: 0 }], "stok yok"), "stok yok", "C3 hepsi sıfırsa boş metin döner");

  const ambKart = VP.ambalajKartlari(
    {
      stok: {
        TENEKE16: { mevcut: 2, esik: 10 },
        BIDON5: { mevcut: 1, esik: 10 },
        BIDON_YESIL: { mevcut: 0, esik: 5 },
      },
      hareketler: [],
    },
    {},
    "2026-12-20",
  );
  const topKart = ambKart.kartlar.find((k) => k.id === "amb-toplam");
  esit(topKart.alt, "16 lt teneke: 2 · 5 lt bidon: 1", "C3 ambalajKartlari yalnız sıfır olmayanları listeler");
  check(!topKart.alt.includes("0 "), "C3 ambalajKartlari içinde '0 ' kalmaz");

  const gsKart = VP.gunSonuKartlari(
    { gun: "2026-12-20", ayar: {}, sira: [] },
    { ambalaj: { hareketler: [{ tur: "TENEKE16", yon: "CIKIS", adet: 3, sira_no: 1, zaman: Date.parse("2026-12-20T10:00:00Z") }] } },
    true,
    null,
  );
  const ambGs = gsKart.find((k) => k.id === "gs-ambalaj");
  esit(ambGs.alt, "16 lt teneke: 3 · tutar: —", "C3 gunSonuKartlari sıfır bidon yazmaz");
}

// ---------------------------------------------------------------- 5) C6: Bitenler bugün / önceki günler ayrımı ve tarih
{
  const liste = [
    // YD19.3: bitis gerçek an; grup bitiş gününe göre.
    { id: 1, gun: "2026-12-20", bitis: Date.parse("2026-12-20T10:00:00+03:00") },
    { id: 2, gun: "2026-12-19", bitis: Date.parse("2026-12-19T10:00:00+03:00") },
    { id: 3, gun: "2026-12-18", bitis: Date.parse("2026-12-18T10:00:00+03:00") },
    { id: 4, bitis: Date.parse("2026-12-20T12:00:00+03:00") },
  ];
  const gr = OZ.bitenleriGrupla(liste, "2026-12-20");
  esit(gr.bugunkuler.map((x) => x.id), [1, 4], "C6 bugün satırları (ve gunsüz kayıtlar) üst grupta");
  esit(gr.oncekiler.map((x) => x.id), [2, 3], "C6 önceki gün satırları ayrı grupta");
  esit(OZ.kisaGunTarih("2026-12-19"), "19.12", "C6 tarih GG.AA biçiminde");
  esit(OZ.kisaGunTarih(""), "", "C6 boş gün boş metin");
}

// ---------------------------------------------------------------- 6) C8: Raporlar sayiYaz NaN üretmez
{
  esit(RH.sayiYaz(3), "3", "C8 tek parametreli sayiYaz(3) NaN değil '3' döner");
  esit(RH.sayiYaz(0), "0", "C8 sayiYaz(0) -> '0'");
  esit(RH.sayiYaz(null), "—", "C8 sayiYaz(null) -> '—'");
  esit(RH.sayiYaz(undefined), "—", "C8 sayiYaz(undefined) -> '—'");
  esit(RH.sayiYaz(Number.NaN), "—", "C8 sayiYaz(NaN) -> '—'");
  esit(RH.sayiYaz(12.34, 1), "12,3", "C8 ondalıklı sayiYaz çalışır");
}

// ---------------------------------------------------------------- 7) C12: Beklenen sıkım ücreti (ödemeler + yağsız kayıtlar)
{
  const veri = {
    gun: "2026-12-20",
    ayar: { ucret_kg: 5 },
    sira: [
      // Bitti ama yağı henüz yazılmamış (ucret_kg null), 400 kg -> ayar 5 TL/kg ile 2.000 TL beklenir
      { id: 10, durum: "bitti", gun: "2026-12-20", kg: 400, yag_kg: null, ucret_kg: null, teslim: null },
      // Bitti, 200 kg * 5 = 1.000 TL ama teslim edilmemiş; 400 TL tahsil edilmiş -> 600 TL kalır
      { id: 11, durum: "bitti", gun: "2026-12-20", kg: 200, yag_kg: 40, ucret_kg: 5, teslim: null },
      // Bitti, 300 kg * 5 = 1.500 TL, tamamı cari tahsilatla ödenmiş -> 0 TL
      { id: 12, durum: "bitti", gun: "2026-12-20", kg: 300, yag_kg: 60, ucret_kg: 5, teslim: null },
      // Teslim edilmiş -> beklenen ücretten düşer
      { id: 13, durum: "bitti", gun: "2026-12-20", kg: 500, yag_kg: 100, ucret_kg: 5, teslim: 1700000000000 },
    ],
  };

  // Ödeme kaydı yoksa: 2000 + 1000 + 1500 = 4500 TL (teslim edilen 13 hariç)
  esit(OZ.beklenenUcret(veri), 4500, "C12 yağsız kayıt ayar.ucret_kg ile dahil, teslim edilen hariç");

  const cariHareketler = [
    { id: 1, sira_id: 11, tur: "SIKIM", yon: "B", tutar_kurus: 100000, silindi: 0 },
    { id: 2, sira_id: 11, tur: "TAHSILAT", yon: "A", tutar_kurus: 40000, silindi: 0 },
    { id: 3, sira_id: 12, tur: "SIKIM", yon: "B", tutar_kurus: 150000, silindi: 0 },
    { id: 4, sira_id: 12, tur: "TAHSILAT", yon: "A", tutar_kurus: 150000, silindi: 0 },
  ];
  // Ödemelerden sonra: 2000 (id 10) + 600 (id 11) + 0 (id 12) = 2600 TL
  esit(OZ.beklenenUcret(veri, cariHareketler), 2600, "C12 ödemelerden sonra beklenen sıkım ücreti güncellenir");

  // YD19.4 (B1): Teslim kartı "Henüz ödenmeyen" ile aynı hesabı kullanır: cariye yazılmış iş (id 11 kalanı 600 TL
  // "Toplam veresiye"de, id 12 tam ödenmiş) burada sayılmaz → yalnız id 10: 2.000 TL, 1 iş.
  const teslimKartlar = VH.teslimOzeti(veri, cariHareketler);
  const ucretKart = teslimKartlar.find((k) => k.id === "teslim-ucret");
  esit([ucretKart.deger, ucretKart.alt], ["2.000 TL", "1 işin sıkım ücreti"], "C12/YD19.4 teslimOzeti cariye yazılanı düşer, yağsız kaydı gösterir");

  // Yağı henüz yazılmamış ama teslim bekleyen listedeki bir satırda da ayar.ucret_kg kullanılır
  const yagsizBitti = {
    gun: "2026-12-20",
    ayar: { ucret_kg: 4 },
    sira: [{ id: 20, durum: "bitti", kg: 250, yag_kg: null, ucret_kg: null, teslim: null }],
  };
  const yagsizKart = VH.teslimOzeti(yagsizBitti, []).find((k) => k.id === "teslim-ucret");
  esit(yagsizKart.deger, "1.000 TL", "C12 teslimOzeti ucret_kg boşsa ayar.ucret_kg ile hesaplar");
}

// ---------------------------------------------------------------- 8) C7, C10, C11, D ve zs-53 ek doğrulamaları
{
  // C7: TV eski günleri dışlar ve aynı kısaltmalı iki ismi ayırır
  const tvSira = [
    { id: 1, gun: "2026-12-20", durum: "bitti", yag_kg: 50, teslim: null, bitis: Date.parse("2026-12-20T10:00:00+03:00") },
    { id: 2, gun: "2026-12-19", durum: "bitti", yag_kg: 40, teslim: null, bitis: Date.parse("2026-12-19T11:00:00+03:00") },
  ];
  esit(TV.hazirlar(tvSira, "2026-12-20").map((x) => x.id), [1], "C7 TV hazırlar eski günleri dışlar");
  const ayrik = TV.ayniAdlariAyirt([
    { ad: "TEST A.", kod: "1111", no: 1 },
    { ad: "TEST A.", kod: "2222", no: 2 },
    { ad: "Ali K.", kod: "3333", no: 3 },
  ]);
  esit(ayrik.map((x) => x.ad), ["TEST A. · Kod 1111", "TEST A. · Kod 2222", "Ali K."], "C7 aynı kısaltmalı iki isim kodla ayrılır");

  // B4: TV şerit notunda yağhane kısa adı yer alır
  const serit = TV.seritMaddeleri({ duyuru: "Hoş geldiniz" }, "ortahan");
  check(serit.some((m) => m.includes("Yağhane adı: ortahan")), "B4 TV çiftçi şeridinde kısa ad yazıyor");

  // C10: Kasa Kart süzgeci ve 'Gün sonuna git' düğmesi
  esit(KSH.KASA_FILTRELERI.kart, "Kart", "C10 KASA_FILTRELERI içinde Kart süzgeci var");
  const kasaSatir = [
    { id: 1, sekil: "nakit", yon: "GIRIS" },
    { id: 2, sekil: "kart", yon: "GIRIS" },
    { id: 3, sekil: "havale", yon: "CIKIS" },
  ];
  esit(KSH.kasaSuz(kasaSatir, "kart").map((x) => x.id), [2], "C10 kasaSuz('kart') yalnız kart satırlarını süzer");
  check(oku(js, "kasaDefteri.js").includes('"Gün sonuna git"'), "C10 yeşil düğme 'Gün sonuna git'");

  // C11: İz kaydı çift satır birleştirme ve kod/sıra no
  const izHam = [
    { id: 1, kod: "KAYIT_DUZELTILDI", zaman: 1000, sira_id: 50, sira_no: 7, sira_kod: "4821", eski: 100, yeni: 120 },
    { id: 2, kod: "KILO_DEGISTI", zaman: 1000, sira_id: 50, sira_no: 7, sira_kod: "4821", eski: 100, yeni: 120 },
    { id: 3, kod: "KILO_DEGISTI", zaman: 2000, sira_id: 51, sira_no: 8, sira_kod: "9912", eski: 200, yeni: 210 },
  ];
  const izTemiz = IZ.izSatirlariBirlestir(izHam);
  esit(izTemiz.map((x) => x.id), [1, 3], "C11 aynı düzeltmedeki yinelenen KILO_DEGISTI birleştirilir");
  check(IZ.izAyrintiMetni(izTemiz[0]).includes("Sıra 7 · Kod 4821"), "C11 KAYIT_DUZELTILDI sıra no ve kod gösterir");
  check(IZ.izAyrintiMetni(izTemiz[1]).includes("Sıra 8 · Kod 9912"), "C11 KILO_DEGISTI sıra no ve kod gösterir");

  // D: Onaylı gizlilik metinleri yerinde
  const ofisHtml = oku(yag, "ofis.html");
  check(
    ofisHtml.includes("Otomatik SMS açıksa numara, mesaj gönderilebilsin diye sunucuda şifreli bekletilir"),
    "D Taslak 1 ofis.html içinde",
  );
  check(
    ofisHtml.includes("sıra ve numarasız SMS durum satırları 90 gün sonra silinir."),
    "D Taslak 1 90 gün SMS durum satırı doğruluğu",
  );
  const guvJs = oku(js, "v6Guvenlik.js");
  check(
    guvJs.includes("Davetle kurulan cihazların anahtarlı/anahtarsız durumu Cihazlar listesinde görünür."),
    "D Taslak 2 v6Guvenlik.js içinde",
  );

  // Sürüm zs-65
  esit(SR.SURUM, "zs-65", "surum.js SURUM = zs-65");
  check(oku(yag, "sw.js").includes('const SURUM = "zs-65";'), "sw.js SURUM = zs-65");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD17.2 metin sadeleştirme, hızlı kazanımlar ve düzeltmeler");
process.exit(bad ? 1 : 0);
