// YD16 web testleri: Yağcı istasyonu saf hesapları, 0–9 randıman eki, kırılım ve eşik,
// Y1 sıralama ve rozetler ("Yağ hazır" yok), Y3 görünürlüğü, SMS önizlemesi = sunucu sablonMetni,
// 7 kap bidon etiketi ve adsız/URL'siz QR, etiket kuyruğu anahtar çakışmasızlığı, TV 60 sn sıralı çağrı,
// ofis teslim ön doldurma, izHesap 30 olay kodu, çevrimdışı kuyrukta 400 FARK_ONAY_GEREKLI ve
// 403 DUZELTME_SURESI_DOLDU görünür hata + yeniden deneme (sahte DOM), zs-49 ve CSP.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const yag = join(root, "web/sira/yaghane");
const js = join(yag, "js");
const workerDir = join(root, "cloud/zeytin-sira");

const yukle = (dosya) => import(pathToFileURL(join(js, dosya)).href);

const YH = await yukle("yagciHesap.js");
const YI = await yukle("yagciIstasyon.js");
const EK = await yukle("etiketKuyrugu.js");
const FS = await yukle("fis.js");
const CR = await yukle("cari.js");
const IZ = await yukle("izHesap.js");
const KR = await yukle("kuyruk.js");
const OH = await yukle("okutmaHesap.js");
const KH = await yukle("kabulHesap.js");
const { SURUM } = await yukle("surum.js");
const SM = await import(pathToFileURL(join(workerDir, "src/sms.mjs")).href);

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

// ================================================================ 1) Hasat kuralı (yagciIstasyonAcikMi)
{
  check(YH.yagciIstasyonAcikMi({ cihaz: { rol: "dolum" }, ayar: { kabul: { acik: true } } }), "dolum + kabul açık → Yağcı istasyonu AÇIK");
  check(!YH.yagciIstasyonAcikMi({ cihaz: { rol: "dolum" }, ayar: { kabul: { acik: false } } }), "dolum + kabul kapalı → KAPALI (eski YD3 Dolum)");
  check(!YH.yagciIstasyonAcikMi({ cihaz: { rol: "havuz" }, ayar: { kabul: { acik: true } } }), "havuz cihazı → KAPALI");
  check(!YH.yagciIstasyonAcikMi({ cihaz: { rol: "kantar" }, ayar: { kabul: { acik: true } } }), "kantar cihazı → KAPALI");
  check(!YH.yagciIstasyonAcikMi({ cihaz: null, ayar: { kabul: { acik: true } } }), "normal havuzcu oturumu → KAPALI");
}

// ================================================================ 2) Randıman yazısı ve 0–9 Türkçe ekleri
{
  const beklenenEkler = [
    [500, 100, "5,0'dan çıktı"],
    [510, 100, "5,1'den çıktı"],
    [520, 100, "5,2'den çıktı"],
    [530, 100, "5,3'ten çıktı"],
    [540, 100, "5,4'ten çıktı"],
    [550, 100, "5,5'ten çıktı"],
    [560, 100, "5,6'dan çıktı"],
    [570, 100, "5,7'den çıktı"],
    [580, 100, "5,8'den çıktı"],
    [590, 100, "5,9'dan çıktı"],
  ];
  for (const [z, y, beklenen] of beklenenEkler) {
    esit(YH.randimanYazisi(z, y), beklenen, "randıman yazısı (" + z + "/" + y + ")");
  }
  esit(YH.randimanYazisi(0, 100), "", "zeytin 0 → boş");
  esit(YH.randimanYazisi(500, 0), "", "yağ 0 → boş");
}

// ================================================================ 3) Kırılım ve tank farkı eşiği
{
  const tutan = YH.kirilimHesapla({
    tankLt: 280,
    bidonLt: 55,
    doluAdet: 4,
    yarimLt: 28,
    teneke16Adet: 2,
    bidon5Adet: 0,
    zeytinKg: 1400,
  });
  esit([tutan.toplamLt, tutan.farkLt, tutan.tutar, tutan.esikAsildi, tutan.kapSayisi], [280, 0, true, false, 7], "4×55 + 28 + 2×16 = 280, 7 kap, tutar");
  esit(tutan.ozetMetni, "4 × 55 + 28 + 32 = 280 lt · tank ile tutuyor · 5,0'dan çıktı", "yeşil kutu özeti");

  const sinirda = YH.kirilimHesapla({
    tankLt: 280,
    bidonLt: 55,
    doluAdet: 4,
    yarimLt: 26,
    teneke16Adet: 2,
    bidon5Adet: 0,
    zeytinKg: 1400,
  });
  esit([sinirda.farkLt, sinirda.tutar, sinirda.esikAsildi], [2, true, false], "2 lt fark <= 2.8 lt eşiği → tutar");

  const farkli = YH.kirilimHesapla({
    tankLt: 280,
    bidonLt: 55,
    doluAdet: 4,
    yarimLt: 28,
    teneke16Adet: 0,
    bidon5Adet: 0,
    zeytinKg: 1400,
  });
  esit([farkli.toplamLt, farkli.farkLt, farkli.tutar, farkli.esikAsildi], [248, 32, false, true], "32 lt fark > 2.8 lt → sarı uyarı");
  check(farkli.ozetMetni.includes("tank ile 32 lt fark var"), "sarı kutu özeti farkı yazar");

  const bos = YH.kirilimHesapla({
    tankLt: 140,
    bidonLt: 55,
    doluAdet: 0,
    yarimLt: 0,
    teneke16Adet: 0,
    bidon5Adet: 0,
    zeytinKg: 700,
  });
  esit([bos.kirilimGirildi, bos.farkLt, bos.esikAsildi, bos.ozetMetni], [false, 0, false, ""], "hepsi 0 kırılımda uyarı yok, fark=0");
}

// ================================================================ 4) Y1 sıralama, rozetler ("Yağ hazır" yok) ve Y3 görünürlüğü
{
  const acik = [
    { id: 1, durum: "isleniyor" },
    { id: 2, durum: "isleniyor" },
    { id: 3, durum: "isleniyor" },
    { id: 4, durum: "sirada" },
    { id: 5, durum: "bitti", bitis: 200 },
    { id: 6, durum: "bitti", bitis: 100, gun: "2026-12-13" },
    { id: 7, durum: "bitti", teslim: 100 },
    { id: 8, durum: "bitti", yag_kg: 400 },
  ];
  const goz = { yag: true, adet: 5, atama: [
    { sira_id: 1, goz_no: 1, yag_ms: 0 },
    { sira_id: 1, goz_no: 3 },
    { sira_id: 2, goz_no: 5, bitis_ms: 1200000 },
    { sira_id: 2, goz_no: 2, bitis_ms: 1500000 },
  ] };
  const bol = YH.yagciBolumleri(acik, goz, 120000);
  const kim = liste => liste.map(x => x.satir.id);
  esit([bol.akan.satir.id, bol.akan.dakika, bol.akan.diger], [1, 2, 1], "YD72 akan ve kalan gözler");
  esit([kim(bol.olculecek), kim(bol.malaksor), kim(bol.bekleyen)], [[6, 5], [2], [3, 4]], "YD72 sıra ve tekillik");
  esit(bol.malaksor[0].rozet, "Göz 2, 5 · 18 dk kaldı", "YD72 en yakın boşalma");
  const kapali = YH.yagciBolumleri(acik, null, 120000);
  esit([kapali.akisAcik, kim(kapali.olculecek), kim(kapali.bekleyen)], [false, [6, 5], [1, 2, 3, 4]], "YD72 gözsüz fabrika");
  const t1 = Date.parse("2026-12-14T07:15:00Z"); // 10:15 TR
  const t2 = Date.parse("2026-12-14T08:05:00Z"); // 11:05 TR
  const liste = YH.yagciBekleyenListesi([
    { id: 3, sira_no: 15, durum: "sirada", konum: 2, kg: 500 },
    { id: 2, sira_no: 13, durum: "isleniyor", baslama: t2, kg: 800 },
    { id: 4, sira_no: 14, durum: "sirada", konum: 1, kg: 600 },
    { id: 1, sira_no: 12, durum: "isleniyor", baslama: t1, kg: 900 },
    { id: 5, sira_no: 11, durum: "bitti", yag_kg: 180, kg: 900 },
  ]);
  esit(liste.map((x) => x.satir.id), [1, 2, 4, 3], "Y1: en eski başlayan işleniyor üstte, ardından konuma göre sırada");
  esit(liste[0].rozet, "Makinede · 10:15'ten beri", "Y1 rozet 1");
  esit(liste[1].rozet, "Makinede · 11:05'ten beri", "Y1 rozet 2");
  esit(liste[2].rozet, "Sırada", "Y1 sırada rozeti");
  check(liste[0].acilabilir && liste[1].acilabilir && !liste[2].acilabilir && !liste[3].acilabilir, "Y1: tüm işleniyor açılır, sırada açılmaz");
  check(liste.every((x) => !x.rozet.includes("Yağ hazır")), "Y1: tahmine dayalı 'Yağ hazır' rozeti YOK");

  const ozet = YH.yagciGunOzeti(
    [
      { id: 1, gun: "2026-12-14", durum: "bitti", kg: 1000, yag_kg: 200, teslim: 12345 },
      { id: 2, gun: "2026-12-14", durum: "bitti", kg: 600, yag_kg: 120, teslim: null },
      { id: 3, gun: "2026-12-14", durum: "isleniyor", kg: 500, yag_kg: null, teslim: null },
    ],
    "2026-12-14"
  );
  esit([ozet.toplamYagLt, ozet.ortalamaRandimanMetni, ozet.teslimSayisi], [320, "5,0", 1], "Y1 gün özeti: toplam lt, ort. randıman, teslim");

  esit(
    YH.fabrikaAmbalajSecenekleri({ dolum: { teneke16_var: false, bidon5_var: false, bidon_yesil_var: false } }),
    { teneke16: false, bidon5: false, bidonYesil: false, herhangiBiri: false },
    "Y3: fiyat yoksa görünmez"
  );
  esit(
    YH.fabrikaAmbalajSecenekleri({ dolum: { teneke16_var: true, bidon5_var: false, bidon_yesil_var: false } }),
    { teneke16: true, bidon5: false, bidonYesil: false, herhangiBiri: true },
    "Y3: yalnız teneke16 ayarlı"
  );
  esit(
    YH.fabrikaAmbalajSecenekleri({ dolum: { teneke16_var: true, bidon5_var: true, bidon_yesil_var: true } }),
    { teneke16: true, bidon5: true, bidonYesil: true, herhangiBiri: true },
    "Y3: üçü de ayarlı"
  );

  // YD16.1: Y2 otomatik yeşil bidon sorusu (saf hesaplar)
  const s7 = YH.yesilBidonSorusu({ getirilenAdet: 6, doluAdet: 6, yarimLt: 55, reddedildi: false, fabrikaAdet: 0 });
  esit(
    s7,
    {
      goster: true,
      getirilen: 6,
      dolanKap: 7,
      fark: 1,
      metin: "Çiftçi 6 bidon getirmiş, 7 kap doldu. 1 bidon fabrikadan mı verildi?",
    },
    "otomatik soru: 6 getirildi, 6 dolu + 55 yarım = 7 kap → 1 bidon sorusu"
  );
  const s8 = YH.yesilBidonSorusu({ getirilenAdet: 6, doluAdet: 7, yarimLt: 20, reddedildi: false, fabrikaAdet: 0 });
  esit([s8.goster, s8.fark, s8.dolanKap], [true, 2, 8], "otomatik soru: 6 getirildi, 8 kap → 2 bidon sorusu");
  esit(
    YH.yesilBidonSorusu({ getirilenAdet: 6, doluAdet: 6, yarimLt: 0, reddedildi: false, fabrikaAdet: 0 }).goster,
    false,
    "eşit kapta (6 getirildi, 6 kap) soru yok"
  );
  esit(
    YH.yesilBidonSorusu({ getirilenAdet: 6, doluAdet: 5, yarimLt: 0, reddedildi: false, fabrikaAdet: 0 }).goster,
    false,
    "az kapta (6 getirildi, 5 kap) soru yok"
  );
  esit(
    YH.yesilBidonSorusu({ getirilenAdet: null, doluAdet: 7, yarimLt: 55, reddedildi: false, fabrikaAdet: 0 }).goster,
    false,
    "getirilen bilgisi yoksa (null) soru yok"
  );
  esit(
    YH.yesilBidonSorusu({ getirilenAdet: 0, doluAdet: 7, yarimLt: 55, reddedildi: false, fabrikaAdet: 0 }).goster,
    false,
    "getirilen bilgisi 0 ise soru yok"
  );
  esit(
    YH.yesilBidonSorusu({ getirilenAdet: 6, doluAdet: 6, yarimLt: 55, reddedildi: true, fabrikaAdet: 0 }).goster,
    false,
    "Hayır denince o kayıt için soru kapanır"
  );
  esit(
    YH.yesilBidonSorusu({ getirilenAdet: 6, doluAdet: 6, yarimLt: 55, reddedildi: false, fabrikaAdet: 1 }).goster,
    false,
    "Evet denince soru kapanır"
  );
  esit(YH.yesilKapSayisi(6, 55), 7, "yesilKapSayisi: 6 dolu + 55 yarım = 7");
  esit(YH.yesilKapSayisi(6, 0), 6, "yesilKapSayisi: 6 dolu + 0 yarım = 6");
  esit(YH.yesilFabrikaSinirla(9, 6, 55), 7, "yesilFabrikaSinirla üst sınırda kırpar (9 → 7)");
  esit(YH.yesilFabrikaSinirla(-2, 6, 55), 0, "yesilFabrikaSinirla alt sınır 0");
}

// ================================================================ 5) SMS önizlemesi === sunucu sablonMetni (2 sayfa smsSayfaSayisi)
{
  const tartim = { kg: 4600, brut_kg: 4600, dara_kg: null, yag_kg: 400, durum: "bitti", gun: "2026-12-14", teslim: 1 };
  const ozet = () => YH.yagciGunOzeti([tartim], tartim.gun);
  esit([ozet().toplamYagLt, ozet().ortalamaRandiman, ozet().teslimSayisi], [400, null, 1], "YD72 brüt yalnız orandan çıkar");
  const karisik = YH.yagciGunOzeti([tartim, { ...tartim, brut_kg: null, kg: 500, yag_kg: 100 }], tartim.gun);
  esit([karisik.toplamYagLt, karisik.ortalamaRandiman], [500, 5], "YD72 yalnız net yağ oranı");
  tartim.dara_kg = 2600;
  tartim.kg = 2000;
  esit(ozet().ortalamaRandiman, 5, "YD72 dara sonrası oran");
  const envOrnek = { SITE_ORIGIN: "https://sira.zeytindefteri.tr" };
  const ornek = { ad: "Deneme", fabrika: "Örnek", kg: 4600, yagLt: 400, kod: "1234", kabulAcik: true, brut_kg: 4600 };
  const vakalar = [
    { ...ornek, dara_kg: null, istasyonAcik: true },
    { ...ornek, dara_kg: null, istasyonAcik: false, kopru: true },
    { ...ornek, kg: 2000, dara_kg: 2600 },
    { ad: "Ahmet Yılmaz", fabrika: "Ege Zeytin Yağhanesi", kg: 1400, yagLt: 280, kod: "4821", kabulAcik: true, istasyonAcik: true, kopru: false },
    { ad: "Şükriye Çağlayan Öğütçüoğlu ".repeat(8).trim(), fabrika: "Çok Uzun Örnek Zeytin Yağhanesi", kg: 2450, yagLt: 490, kod: "9102", kabulAcik: true, istasyonAcik: true, kopru: false },
    { ad: "Fatma Demir", fabrika: "Ege Zeytin Yağhanesi", kg: 900, yagLt: 180, kod: "1122", kabulAcik: true, istasyonAcik: true, kopru: true },
    { ad: "Fatma Demir", fabrika: "Ege Zeytin Yağhanesi", kg: 900, yagLt: 180, kod: "1122", kabulAcik: false, istasyonAcik: true, kopru: false },
    { ad: "Fatma Demir", fabrika: "Ege Zeytin Yağhanesi", kg: 900, yagLt: 180, kod: "1122", kabulAcik: false, istasyonAcik: false, kopru: false },
  ];
  for (const v of vakalar) {
    const webMetin = YH.sikimBittiSmsMetni(v);
    const sunucuMetin = SM.sablonMetni(
      envOrnek,
      { ad: v.fabrika, kabul_acik: v.kabulAcik ? 1 : 0, istasyon_acik: v.istasyonAcik ? 1 : 0 },
      { ...v, yag_kg: v.yagLt },
      "SIKIM_BITTI",
      0,
      { ad: v.kopru ? "" : v.ad }
    );
    if (v.brut_kg) {
      check(v.dara_kg == null ? !/ kg| lt/.test(webMetin) : webMetin.includes("2.000 kg zeytininizden 400 lt"), "YD72 net SMS");
    }
    esit(webMetin, sunucuMetin, "SMS önizleme = sunucu sablonMetni (kabul=" + v.kabulAcik + ", kopru=" + v.kopru + ", adLen=" + v.ad.length + ")");
    check(KH.smsSayfaSayisi(webMetin).sayfa <= 2, "SMS <= 2 sayfa (smsSayfaSayisi)");
  }
}

// ================================================================ 6) Bidon etiketi (7 kap), Parti/SKT, adsız/URL'siz QR ve kuyruk anahtarları
{
  const bitis = Date.parse("2026-12-14T11:30:00Z"); // 14.12.2026 14:30 TR
  esit(YH.partiNoOlustur(bitis, 14), "P-141226-14", "Parti no biçimi P-GGAAYY-sira_no");
  esit(YH.uretimTarihiYaz(bitis), "14.12.2026", "Üretim tarihi GG.AA.YYYY");
  esit(YH.sktTarihiHesapla(bitis, 12), "14.12.2027", "SKT +12 ay");
  esit(YH.sktTarihiHesapla(Date.parse("2026-01-31T10:00:00Z"), 1), "28.02.2026", "SKT ay sonu taşma koruması (31.01 + 1 ay → 28.02)");

  const satir = {
    id: 50,
    sira_no: 14,
    kod: "4821",
    token: "Ab3dEf6hIj9kLm2nOp5qRs",
    durum: "bitti",
    bitis,
    gun: "2026-12-14",
    ad: "Fatma Demir",
    dolum: { bidon_lt: 55, dolu_adet: 4, yarim_lt: 28, teneke16_adet: 2, bidon5_adet: 0 },
  };
  const etiketler = YH.yagEtiketleriOlustur(satir, { dolum: { yesil_bidon_lt: 55, skt_ay: 12 } }, "Ege Zeytin Yağhanesi");
  esit(etiketler.length, 7, "4 dolu + 1 yarım + 2 teneke = 7 ayrı yağ etiketi");
  esit(etiketler[0].siraKapMetni, "14 · 1 / 7", "1. kap: 14 · 1 / 7");
  esit(etiketler[4].netMetni, "28 lt", "5. kap (yarım): 28 lt");
  esit(etiketler[6].siraKapMetni, "14 · 7 / 7", "7. kap: 14 · 7 / 7");
  esit(etiketler[6].netMetni, "16 lt", "7. kap (teneke): 16 lt");

  for (const e of etiketler) {
    esit(e.qrMetni, "ZD:P-141226-14", "QR yalnız ZD:P-<GGAAYY>-<sira_no>");
    const fisSatir = FS.yagEtiketSatirlari({ ...e, ad: "Fatma Demir" });
    const hepsi = JSON.stringify(fisSatir);
    check(!hepsi.includes("Fatma") && !hepsi.includes("Demir"), "yağ etiketinde müşteri adı ASLA basılmaz");
    check(!hepsi.includes("http") && !hepsi.includes("Ab3dEf6hIj9kLm2nOp5qRs"), "yağ etiketinde URL ya da takip belirteci YOK");
    check(fisSatir.some((x) => x.tur === "qr" && x.metin === "ZD:P-141226-14"), "fiş satırlarında QR yalnız parti kodu");
  }

  // Kantar anahtarı (kod:duzeltme_no) ile yağ etiketi anahtarı (kod:yag:kapNo) çakışmaz
  const kantarKey = EK.etiketAnahtari({ kod: "4821", duzeltme_no: 0 });
  const yagKey1 = EK.yagEtiketAnahtari("4821", 1);
  esit([kantarKey, yagKey1], ["4821:0", "4821:yag:1"], "kantar ve yağ etiketi anahtarları ayrı ad alanında");
  const basilan = new Set([kantarKey, "4821:yag:1"]);
  const bekleyenYag = EK.yagEtiketBekleyenler([satir], basilan, { dolum: { yesil_bidon_lt: 55, skt_ay: 12 } }, "Ege Zeytin Yağhanesi");
  esit(bekleyenYag.length, 6, "kantar etiketi basılıyken yağ etiketleri düşmez; basılan 1. kap düşer (6 kalır)");
}

// ================================================================ 8) Ofis teslim ön doldurma (cari.js varsayilanDagitim, ambalajHesabi ve teslimHareketleri)
{
  esit(
    CR.varsayilanDagitim({ dolum: { teneke16_adet: 2, bidon5_adet: 1 } }, 280),
    { teneke: 2, bidon: 1, yesilBidon: 0, yesilBidonTutarKurus: 0, kendi: 243, emanet: 0 },
    "teslim ön doldurma: 2 teneke (32) + 1 bidon (5) + 243 kendi = 280 lt"
  );
  esit(
    CR.varsayilanDagitim({ dolum: null }, 280),
    { teneke: 0, bidon: 0, yesilBidon: 0, yesilBidonTutarKurus: 0, kendi: 280, emanet: 0 },
    "dolum yokken teslim dağıtımı bugünkü gibi (tamamı kendi)"
  );
  // YD16.1: yeşil bidon fiyatlı ve fiyatsız ön doldurma (teslim yağ litresinden düşülmez)
  esit(
    CR.varsayilanDagitim({ dolum: { teneke16_adet: 0, bidon5_adet: 0, yesil_fabrika_adet: 1 } }, 385, 25000),
    { teneke: 0, bidon: 0, yesilBidon: 1, yesilBidonTutarKurus: 25000, kendi: 385, emanet: 0 },
    "YD16.1 fiyatlı varsayilanDagitim: 1 yeşil bidon, 25000 kuruş, kendi 385 lt korunur"
  );
  esit(
    CR.varsayilanDagitim({ dolum: { teneke16_adet: 0, bidon5_adet: 0, yesil_fabrika_adet: 2 } }, 385, null),
    { teneke: 0, bidon: 0, yesilBidon: 2, yesilBidonTutarKurus: null, kendi: 385, emanet: 0 },
    "YD16.1 fiyatsız varsayilanDagitim: 2 yeşil bidon, tutar null (ofis elle yazar)"
  );
  // ambalajHesabi ve teslimHareketleri (kap: "bidon_yesil")
  const ambFiyatli = CR.ambalajHesabi(0, 0, 10000, 4000, 1, 25000);
  esit([ambFiyatli.yesilBidon, ambFiyatli.yesilBidonKurus, ambFiyatli.toplamKurus, ambFiyatli.yesilFiyatYok], [1, 25000, 25000, false], "ambalajHesabi yeşil bidon fiyatlı");
  const ambFiyatsiz = CR.ambalajHesabi(0, 0, 10000, 4000, 1, null);
  esit([ambFiyatsiz.yesilBidon, ambFiyatsiz.yesilBidonKurus, ambFiyatsiz.yesilFiyatYok], [1, 0, true], "ambalajHesabi yeşil bidon fiyatsız → yesilFiyatYok=true");
  const ambElle = CR.ambalajHesabi(0, 0, 10000, 4000, 1, null, 30000);
  esit([ambElle.yesilBidonKurus, ambElle.toplamKurus, ambElle.yesilFiyatYok], [30000, 30000, false], "ambalajHesabi yeşil bidon elle tutar 300 TL");
  const ambUcretsiz = CR.ambalajHesabi(0, 0, 10000, 4000, 1, null, 0);
  esit([ambUcretsiz.yesilBidonKurus, ambUcretsiz.yesilFiyatYok], [0, false], "ambalajHesabi yeşil bidon ücretsiz (0 TL) kabul");
  const ucretOrnek = CR.ucretHesabi({ kg: 1925, ucretKg: 5, yag: 385, sekil: "para" });
  const ozOrnek = CR.hesapOzeti(ucretOrnek.paraKurus, ambFiyatli.toplamKurus, 0, CR.tamamiOdeme(ucretOrnek.paraKurus + ambFiyatli.toplamKurus, "nakit"));
  const cariSatirlar = CR.teslimHareketleri({
    siraNo: 14,
    kg: 1925,
    ucretKg: 5,
    yag: 385,
    ucret: ucretOrnek,
    ambalaj: ambFiyatli,
    dagitim: { kendi: 385, emanet: 0 },
    odeme: ozOrnek,
  });
  const yesilSatir = cariSatirlar.find((x) => x.kap === "bidon_yesil");
  esit(
    yesilSatir,
    { tur: "TENEKE", tutar_kurus: 25000, yon: "B", sekil: null, aciklama: "Yeşil bidon · 1 adet", kap: "bidon_yesil", adet: 1 },
    "teslimHareketleri: kap='bidon_yesil', tur='TENEKE', aciklama='Yeşil bidon · 1 adet'"
  );
  esit(
    OH.dolumIslemleri({ id: 9, durum: "isleniyor" }, 280, { tank_lt: 280, dolu_adet: 4 }),
    [{ tur: "bitti", yol: "/api/yaghane/sira/9/bitti", govde: { yag_kg: 280, dolum: { tank_lt: 280, dolu_adet: 4 } } }],
    "dolumIslemleri dolum nesnesini bitti gövdesine ekler"
  );
}

// ================================================================ 9) İz kaydı: goc-dolum.sql 30 olay kodunun tamamı Türkçe adla
{
  const sql = readFileSync(join(workerDir, "goc-dolum.sql"), "utf8");
  const blok = (sql.match(/CHECK\s*\(kod IN\s*\(([\s\S]*?)\)\)/) || ["", ""])[1];
  const kodlar = [...blok.matchAll(/'([A-Z0-9_]+)'/g)].map((m) => m[1]);
  esit(kodlar.length, 30, "goc-dolum.sql olay CHECK listesinde 30 kod var");
  for (const kod of kodlar) {
    const ad = IZ.OLAY_ADLARI[kod];
    check(Boolean(ad) && ad !== kod && !/^[A-Z0-9_]+$/.test(ad), "izHesap.OLAY_ADLARI Türkçe ad (" + kod + "): " + ad);
  }
  esit(IZ.izAyrintiMetni({ kod: "YAG_GIRILDI", yeni: 280 }), "280 lt", "YAG_GIRILDI ayrıntı");
  esit(IZ.izAyrintiMetni({ kod: "YAG_GIRILDI", eski: 6, yeni: 280, islem: "fark_onay" }), "280 lt · tank farkı 6 lt (onaylandı)", "YAG_GIRILDI fark onay ayrıntısı");
  esit(IZ.izAyrintiMetni({ kod: "YAG_DUZELTILDI", eski: 280, yeni: 276 }), "280 → 276 lt", "YAG_DUZELTILDI ayrıntı");
}

// ================================================================ 10) Çevrimdışı kuyruk 400 FARK_ONAY_GEREKLI ve 403 DUZELTME_SURESI_DOLDU görünür hata + yeniden deneme (sahte DOM)
{
  function sahteDomKur() {
    const sinifKur = (oge) => {
      const s = new Set();
      return {
        add(...a) { a.forEach((x) => s.add(x)); },
        remove(...a) { a.forEach((x) => s.delete(x)); },
        toggle(x, z) { const ac = z === undefined ? !s.has(x) : Boolean(z); if (ac) s.add(x); else s.delete(x); return ac; },
        contains(x) { return s.has(x); },
        setFrom(str) { s.clear(); String(str || "").split(/\s+/).filter(Boolean).forEach((x) => s.add(x)); },
        toString() { return [...s].join(" "); },
      };
    };
    const esles = (el, sel) => {
      for (const parca of sel.split(",").map((x) => x.trim())) {
        let ok = true;
        const attrs = [...parca.matchAll(/\[([^\]=]+)(?:="([^"]*)")?\]/g)];
        let yalin = parca.replace(/\[[^\]]+\]/g, "");
        const idM = yalin.match(/#([a-zA-Z0-9_-]+)/);
        if (idM && el.id !== idM[1]) ok = false;
        yalin = yalin.replace(/#[a-zA-Z0-9_-]+/g, "");
        for (const cm of yalin.matchAll(/\.([a-zA-Z0-9_-]+)/g)) {
          if (!el.classList.contains(cm[1])) ok = false;
        }
        for (const a of attrs) {
          const v = el.getAttribute(a[1]);
          if (v === null || (a[2] !== undefined && v !== a[2])) ok = false;
        }
        if (ok) return true;
      }
      return false;
    };
    const dugum = (tag, nodeType = 1) => {
      const listeners = new Map();
      const attrs = new Map();
      let text = "";
      const o = {
        tagName: tag.toUpperCase(),
        nodeType,
        childNodes: [],
        parentNode: null,
        id: "",
        type: "",
        value: "",
        disabled: false,
        dataset: new Proxy({}, {
          set(t, k, v) {
            t[k] = String(v);
            const attrName = "data-" + String(k).replace(/[A-Z]/g, (c) => "-" + c.toLowerCase());
            attrs.set(attrName, String(v));
            return true;
          },
          get(t, k) { return t[k]; },
        }),
        get className() { return o.classList.toString(); },
        set className(v) { o.classList.setFrom(v); },
        get textContent() { return o.childNodes.length ? o.childNodes.map((c) => c.textContent).join("") : text; },
        set textContent(v) { text = String(v ?? ""); o.childNodes = []; },
        setAttribute(k, v) {
          attrs.set(k, String(v));
          if (k === "id") o.id = String(v);
        },
        getAttribute(k) {
          if (k === "id") return o.id || null;
          return attrs.has(k) ? attrs.get(k) : null;
        },
        append(...items) {
          for (const it of items) {
            const c = typeof it === "string" ? dugum("#text", 3) : it;
            if (typeof it === "string") c.textContent = it;
            c.parentNode = o;
            o.childNodes.push(c);
          }
        },
        remove() {
          if (!o.parentNode) return;
          o.parentNode.childNodes = o.parentNode.childNodes.filter((x) => x !== o);
          o.parentNode = null;
        },
        querySelectorAll(sel) {
          const out = [];
          const gez = (d) => {
            for (const c of d.childNodes) {
              if (c.nodeType === 1) {
                if (esles(c, sel)) out.push(c);
                gez(c);
              }
            }
          };
          gez(o);
          return out;
        },
        querySelector(sel) { return o.querySelectorAll(sel)[0] || null; },
        addEventListener(ad, fn) { if (!listeners.has(ad)) listeners.set(ad, []); listeners.get(ad).push(fn); },
        click() { if (o.disabled) return; for (const fn of listeners.get("click") || []) fn({ preventDefault() {}, target: o }); },
        trigger(ad) { for (const fn of listeners.get(ad) || []) fn({ preventDefault() {}, target: o }); },
        showModal() {},
        close() {},
        focus() {},
      };
      o.classList = sinifKur(o);
      return o;
    };
    const doc = dugum("#document", 9);
    const html = dugum("html");
    const head = dugum("head");
    const body = dugum("body");
    doc.documentElement = html;
    doc.head = head;
    doc.body = body;
    doc.activeElement = null;
    doc.createElement = (t) => dugum(t, 1);
    doc.createTextNode = (t) => { const x = dugum("#text", 3); x.textContent = t; return x; };
    doc.getElementById = (id) => doc.querySelector("#" + id);
    doc.append(html);
    html.append(head, body);
    return doc;
  }

  const eskiDoc = globalThis.document;
  const eskiWin = globalThis.window;
  globalThis.document = sahteDomKur();
  globalThis.window = { navigator: {}, addEventListener() {}, removeEventListener() {} };

  try {
    const depoHarita = new Map();
    const depo = {
      getItem: (k) => (depoHarita.has(k) ? depoHarita.get(k) : null),
      setItem: (k, v) => depoHarita.set(k, String(v)),
      removeItem: (k) => depoHarita.delete(k),
    };
    const kuyruk = new KR.Kuyruk(depo);
    const gonderilenler = [];
    const veri = {
      simdi: Date.parse("2026-12-14T10:00:00Z"),
      gun: "2026-12-14",
      yaghane: { id: 1, ad: "Ege Zeytin Yağhanesi", kisa_ad: "egeyag" },
      cihaz: { id: 7, rol: "dolum", ad: "Dolum 1", ortak: false },
      ayar: { kabul: { goc: true, acik: true }, dolum: { goc: true, yesil_bidon_lt: 55, skt_ay: 12, teneke16_var: true, bidon5_var: false } },
      sms: { acik: true },
      sira: [{ id: 11, sira_no: 14, kod: "4821", durum: "isleniyor", baslama: Date.parse("2026-12-14T09:00:00Z"), kg: 1400, kap: "kasa", kasa: 30 }],
    };
    const yi = YI.yagciIstasyonKur({
      veri: () => veri,
      liste: () => veri.sira,
      adOf: async () => "Fatma Demir",
      islem: (tur, id, yol, govde, ozet, secenek) => gonderilenler.push({ tur, id, yol, govde, ozet, secenek }),
      kuyrukSayisi: () => kuyruk.sayi(),
      cevrimici: () => true,
    });
    yi.ciz();

    // 10a) Çevrimdışı kuyruktaki bitti → sunucu 400 FARK_ONAY_GEREKLI döndürür → sessizce kaybolmaz!
    kuyruk.ekle({
      tur: "bitti",
      id: 11,
      yol: "/api/yaghane/sira/11/bitti",
      govde: {
        op_id: "op-kuyruk-fark-1",
        yag_kg: 280,
        dolum: { tank_lt: 280, bidon_lt: 55, dolu_adet: 4, yarim_lt: 28, teneke16_adet: 0, bidon5_adet: 0, fark_onaylandi: 0 },
      },
      ozet: "Yağ · kod 4821",
    });
    const sonuc1 = await kuyruk.gonderHepsi(async () => ({
      status: 400,
      body: { hata: "FARK_ONAY_GEREKLI", mesaj: "Tank ile kırılım arasında 32 lt fark var; \"Tank doğru\" onayı gerekli." },
    }));
    yi.kuyrukSonucu(sonuc1.sonuclar);

    const farkKart = globalThis.document.querySelector('[data-hata-kod="FARK_ONAY_GEREKLI"]');
    check(Boolean(farkKart), "400 FARK_ONAY_GEREKLI ekranda görünür hata kartı olarak kalır (sessizce kaybolmaz)");
    check(Boolean(farkKart) && farkKart.textContent.includes("32 lt fark"), "400 FARK_ONAY_GEREKLI hata metni ekranda görünür");
    const farkTekrarBtn = globalThis.document.querySelector('[data-yi-kuyruk-tekrar="FARK_ONAY_GEREKLI"]');
    check(Boolean(farkTekrarBtn) && farkTekrarBtn.textContent.includes("Tank doğru"), "400 FARK_ONAY_GEREKLI için 'Tank doğru · yeniden gönder' düğmesi var");
    farkTekrarBtn.click();
    esit(gonderilenler.length, 1, "yeniden gönder tıklanınca b.islem çağrıldı");
    esit(gonderilenler[0].govde.dolum.fark_onaylandi, 1, "yeniden gönderimde fark_onaylandi = 1");
    check(!gonderilenler[0].govde.op_id, "yeniden gönderimde eski op_id temizlendi (yeni op_id üretilsin)");
    esit(globalThis.document.querySelector('[data-hata-kod="FARK_ONAY_GEREKLI"]'), null, "yeniden gönderim sonrası hata kartı temizlendi");

    // 10b) Çevrimdışı kuyruktaki yag → sunucu 403 DUZELTME_SURESI_DOLDU döndürür → sessizce kaybolmaz!
    kuyruk.ekle({
      tur: "yag",
      id: 11,
      yol: "/api/yaghane/sira/11/yag",
      govde: { op_id: "op-kuyruk-sure-1", yag_kg: 276, dolum: { tank_lt: 276, bidon_lt: 55, dolu_adet: 4, yarim_lt: 24 } },
      ozet: "Yağ düzelt · kod 4821",
    });
    const sonuc2 = await kuyruk.gonderHepsi(async () => ({
      status: 403,
      body: { hata: "DUZELTME_SURESI_DOLDU", mesaj: "10 dakika geçti; düzeltmeyi ofis yapar." },
    }));
    yi.kuyrukSonucu(sonuc2.sonuclar);

    const sureKart = globalThis.document.querySelector('[data-hata-kod="DUZELTME_SURESI_DOLDU"]');
    check(Boolean(sureKart), "403 DUZELTME_SURESI_DOLDU ekranda görünür hata kartı olarak kalır (sessizce kaybolmaz)");
    check(Boolean(sureKart) && sureKart.textContent.includes("10 dakika geçti"), "403 DUZELTME_SURESI_DOLDU hata metni ekranda görünür");
    const sureTekrarBtn = globalThis.document.querySelector('[data-yi-kuyruk-tekrar="DUZELTME_SURESI_DOLDU"]');
    check(Boolean(sureTekrarBtn), "403 DUZELTME_SURESI_DOLDU için yeniden dene düğmesi var");
    sureTekrarBtn.click();
    esit(gonderilenler.length, 2, "403 yeniden dene tıklandı ve işlem tekrar gönderildi");
    esit(gonderilenler[1].tur, "yag", "403 yeniden dene doğru işlem türünü gönderdi");

    // 10c) YD16.1: Sahte DOM ile Y2 otomatik soru (Evet / Hayır), Y3 sınırı, Y4 fiyatsız notu ve Y5 aktarımı
    veri.ayar.dolum = {
      goc: true,
      goc2: true,
      yesil_bidon_lt: 55,
      skt_ay: 12,
      teneke16_var: false,
      bidon5_var: false,
      bidon_yesil_var: false,
    };
    veri.sira = [
      {
        id: 21,
        sira_no: 18,
        kod: "6611",
        durum: "isleniyor",
        baslama: Date.parse("2026-12-14T09:10:00Z"),
        kg: 1925,
        kap: "kasa",
        kasa: 40,
        bidon_adet: 6,
        bidon_lt: 55,
      },
      {
        id: 22,
        sira_no: 19,
        kod: "6612",
        durum: "isleniyor",
        baslama: Date.parse("2026-12-14T09:20:00Z"),
        kg: 1925,
        kap: "kasa",
        kasa: 40,
        bidon_adet: 6,
        bidon_lt: 55,
      },
    ];
    yi.ciz();
    globalThis.document.querySelector('[data-yi-satir="21"]').click();
    // Tank 385, 6 dolu → 6 kap: soru gizli
    for (const t of ["3", "8", "5"]) {
      globalThis.document.querySelector('[data-yi-tus="' + t + '"]').click();
    }
    for (let i = 0; i < 6; i++) {
      globalThis.document.querySelector("[data-yi-dolu-arti]").click();
    }
    const soruOnce = globalThis.document.querySelector("#yi-yesil-soru");
    check(Boolean(soruOnce) && soruOnce.classList.contains("gizli"), "6 getirildi + 6 kap: soru kutusu gizli");
    // #yi-yarim kutusuna 55 yaz → 7 kap: soru kutusu anında açılır (fiyat ayarı boş olsa da!)
    const yarimEl = globalThis.document.querySelector("#yi-yarim");
    yarimEl.value = "55";
    yarimEl.trigger("input");
    const soruAcik = globalThis.document.querySelector("#yi-yesil-soru");
    check(
      Boolean(soruAcik) &&
        !soruAcik.classList.contains("gizli") &&
        soruAcik.textContent.includes("Çiftçi 6 bidon getirmiş, 7 kap doldu. 1 bidon fabrikadan mı verildi?"),
      "6 getirildi + 6 dolu + 55 yarım = 7 kap: otomatik soru metni çıktı"
    );
    // "Evet, fabrikadan" tıkla → yesilFabrikaAdet = 1, soru kapanır, Y3 düğmesi açılır
    globalThis.document.querySelector("[data-yi-yesil-evet]").click();
    esit(yi.durumAl().yesilFabrikaAdet, 1, "Evet tıklanınca yesilFabrikaAdet = 1");
    check(globalThis.document.querySelector("#yi-yesil-soru").classList.contains("gizli"), "Evet sonrası soru kutusu kapandı");
    const fabAc = globalThis.document.querySelector("#yi-fabrika-ac");
    check(Boolean(fabAc) && fabAc.textContent.includes("1 × 55 lt yeşil bidon"), "fiyat ayarı boşken Evet sonrası Y3 düğmesi açıldı");

    // Y3'e gir ve üst sınırı (7) test et
    fabAc.click();
    esit(globalThis.document.querySelector("#yi-yesil-adet").textContent, "1", "Y3 açılışta yeşil bidon adedi 1");
    for (let i = 0; i < 10; i++) {
      globalThis.document.querySelector("[data-yi-yesil-arti]").click();
    }
    esit(yi.durumAl().yesilFabrikaAdet, 7, "Y3 yeşil bidon üst sınırı 7 (dolu 6 + yarım 1); 8 olamaz");
    check(globalThis.document.querySelector("[data-yi-yesil-arti]").disabled, "üst sınırda + düğmesi pasif");
    for (let i = 0; i < 6; i++) {
      globalThis.document.querySelector("[data-yi-yesil-eksi]").click();
    }
    esit(yi.durumAl().yesilFabrikaAdet, 1, "Y3 azaltma ile tekrar 1");
    globalThis.document.querySelector("#yi-y3-don").click();

    // Y4'te kırılım ve fiyatsız notu görünür, etiket sayısı 7
    globalThis.document.querySelector("#yi-y2-devam").click();
    const y4Metin = globalThis.document.querySelector("#yagci-istasyon").textContent;
    check(y4Metin.includes("1'i fabrikadan"), "Y4 kırılım satırında \"1'i fabrikadan\" görünür");
    check(y4Metin.includes("fiyat ayarlı değil, ofis elle girer"), "Y4'te fiyat ayarı boş notu görünür");
    check(y4Metin.includes("7 adet etiket"), "bidon etiketi sayısı değişmez (7)");

    veri.goz = { atama: [{ sira_id: 21, goz_no: 1, yag_ms: 123 }, { sira_id: 21, goz_no: 2 }] };
    const once = gonderilenler.length;
    document.querySelector("#yi-onayla-gonder").click();
    await new Promise(resolve => setTimeout(resolve, 10));
    const soru = document.querySelector(".bitir-onay");
    check(soru.textContent.includes("2 numaralı gözü") && soru.textContent.includes("HAYIR, BEKLE"), "YD72 diğer göz sorulur");
    soru.childNodes[1].click();
    esit(gonderilenler.length, once, "YD72 hayır kuyruğa girmez");
    veri.goz.atama.pop();
    // Onayla ve Y5 doğrulaması
    const gonderOnce = gonderilenler.length;
    globalThis.document.querySelector("#yi-onayla-gonder").click();
    esit(gonderilenler.length, gonderOnce + 1, "onayla bitti isteğini gönderdi");
    esit(gonderilenler[gonderOnce].govde.dolum.yesil_fabrika_adet, 1, "bitti gövdesinde yesil_fabrika_adet = 1");
    const y5Metin = globalThis.document.querySelector("#yagci-istasyon").textContent;
    check(y5Metin.includes("1 × 55 lt yeşil bidon → ofise aktarıldı"), "Y5: 1 × 55 lt yeşil bidon → ofise aktarıldı");
    globalThis.document.querySelector("#yi-y5-siradaki").click();

    const gec = { id: 23, kod: "2300", durum: "bitti", bitis: Date.now(), kg: 4600, brut_kg: 4600 };
    veri.sira.push(gec);
    yi.ciz();
    const etiket = OH.satirBul(veri.sira, OH.okutulanCoz("2300"), veri.gun);
    esit(OH.dolumKarari(etiket).tur, "yag_yaz", "YD72 yağsız etiket");
    document.querySelector('[data-yi-satir="23"]').click();
    esit(yi.durumAl().adim, "y2", "YD72 yağsız satır açılır");
    gec.durum = "isleniyor";
    for (const t of ["4", "0", "0"]) {
      document.querySelector('[data-yi-tus="' + t + '"]').click();
    }
    gec.durum = "bitti";
    yi.ciz();
    check(document.querySelector("#yi-randiman").textContent.includes("Net tartım bekleniyor"), "YD72 bekleyen net");
    document.querySelector("#yi-y2-devam").click();
    if (yi.durumAl().adim === "y2") {
      document.querySelector("#yi-y2-devam").click();
    }
    document.querySelector("#yi-onayla-gonder").click();
    const son = gonderilenler.at(-1);
    esit([son.tur, son.govde.yag_kg, son.govde.eski_yag], ["yag", 400, null], "YD72 usta bitirdi litre korundu");
    document.querySelector("#yi-y5-siradaki").click();
    const cakisma = {
      status: 409,
      body: { hata: "CAKISMA" },
      islem: { ...son, tur: "bitti", yol: "/api/yaghane/sira/23/bitti" },
    };
    yi.kuyrukSonucu([cakisma]);
    document.querySelector('[data-yi-kuyruk-tekrar="CAKISMA"]').click();
    const tekrar = gonderilenler.at(-1);
    esit([tekrar.yol, tekrar.govde.yag_kg, tekrar.govde.eski_yag], ["/api/yaghane/sira/23/yag", 400, null], "YD72 geciken kuyruk ilk yağ");
    gec.yag_kg = 410;
    yi.kuyrukSonucu([cakisma]);
    check(!document.querySelector('[data-yi-kuyruk-tekrar="CAKISMA"]') &&
      document.querySelector(".yi-kuyruk-hata").textContent.includes("Üzerine yazılmadı"), "YD72 başka yağın üstüne yazılmaz");
    document.querySelector('[data-yi-kuyruk-kapat="CAKISMA"]').click();
    // "Hayır, çiftçinin" davranışı: 0 bırakır ve kutuyu o kayıt için kapatır
    globalThis.document.querySelector('[data-yi-satir="22"]').click();
    for (let i = 0; i < 7; i++) {
      globalThis.document.querySelector("[data-yi-dolu-arti]").click();
    }
    check(!globalThis.document.querySelector("#yi-yesil-soru").classList.contains("gizli"), "2. kayıtta 7 dolu ile soru çıktı");
    globalThis.document.querySelector("[data-yi-yesil-hayir]").click();
    esit([yi.durumAl().yesilFabrikaAdet, yi.durumAl().yesilSoruRed], [0, true], "Hayır: yesilFabrikaAdet=0 ve yesilSoruRed=true");
    check(globalThis.document.querySelector("#yi-yesil-soru").classList.contains("gizli"), "Hayır sonrası soru kutusu kapandı");
    globalThis.document.querySelector("[data-yi-dolu-arti]").click();
    check(globalThis.document.querySelector("#yi-yesil-soru").classList.contains("gizli"), "Hayır sonrası aynı kayıtta soru tekrar açılmaz");
    globalThis.document.querySelector("#yi-y2-geri").click();

    // 10d) YD16.1 denetim: gerçek Worker POST /sira + dolum /gun yanıtıyla sahte DOM E2E yeniden üretimi
    // + arka planda bidon_adet güncellendikten sonra #yi-yarim input'unda soru kutusunun anında açılması
    {
      const { D1 } = await import(pathToFileURL(join(root, "tests/sira_worker/d1.mjs")).href);
      const { handle } = await import(pathToFileURL(join(workerDir, "worker.js")).href);
      const Sema = await import(pathToFileURL(join(workerDir, "src/sema.mjs")).href);
      const tohumMod = await import(pathToFileURL(join(workerDir, "tohum.mjs")).href);
      const Esleme = await import(pathToFileURL(join(root, "web/sira/yaghane/js/eslesme.js")).href);
      const Anahtar = await import(pathToFileURL(join(root, "web/sira/yaghane/js/anahtar.js")).href);
      Sema.sutunOnbellegiSifirla();
      const tDb = new D1();
      tDb.exec(readFileSync(join(workerDir, "schema.sql"), "utf8"));
      for (const g of [
        "goc-sms.sql",
        "goc-istasyon.sql",
        "goc-yetki.sql",
        "goc-stok.sql",
        "goc-destek.sql",
        "goc-cihaz.sql",
        "goc-kabul.sql",
        "goc-arac.sql",
        "goc-iz.sql",
        "goc-dolum.sql",
        "goc-dolum-2.sql",
      ]) {
        tDb.exec(readFileSync(join(workerDir, g), "utf8"));
      }
      const T0 = Date.parse("2026-12-14T09:00:00Z");
      const arg = tohumMod.argumanlar(["--fabrika", "Ege Yağ", "--kisa", "egeyag", "--ofis", "ofis1", "--havuzcu", "havuz1", "--tekrar", "2000"]);
      tDb.exec(await tohumMod.tohumSql(arg, { ofis: "ofis-sifresi-1", havuzcu: "havuz-sifresi-1" }, T0));
      tDb.exec("UPDATE kullanici SET patron = 1 WHERE kullanici_adi = 'ofis1'");
      const tEnv = { DB: tDb, GIZLI_TUZ: "yd16-1b-web-test-tuz-0123456789abcdef0123456789", SITE_ORIGIN: "https://sira.zeytindefteri.tr" };
      const req = async (m, p, b, c) => {
        const headers = { "CF-Connecting-IP": "198.51.100.19", Origin: tEnv.SITE_ORIGIN, ...(c || {}) };
        const init = { method: m, headers };
        if (b !== undefined) {
          headers["Content-Type"] = "application/json";
          init.body = JSON.stringify(b);
        }
        const r = await handle(new Request(tEnv.SITE_ORIGIN + p, init), tEnv, { waitUntil() {} }, T0);
        const txt = await r.text();
        return { status: r.status, body: txt ? JSON.parse(txt) : null, cerez: r.headers.get("set-cookie") || "" };
      };
      const gir = await req("POST", "/api/yaghane/giris", { kullanici_adi: "ofis1", sifre: "ofis-sifresi-1" });
      const P = { Cookie: gir.cerez.split(";")[0] };
      const tSir = Uint8Array.from({ length: 20 }, (_, i) => i + 11);
      await req("PUT", "/api/yaghane/anahtar", { iz: await Anahtar.iz(tSir, "egeyag") }, P);
      await req("PUT", "/api/yaghane/ayar", { kabul_acik: 1, istasyon_acik: 1, bidon_yesil_kurus: 25000 }, P);

      // Gerçek dolum cihazı eşleştirip /gun yanıtını dolum rolüyle çek (Chrome E2E ile birebir)
      const pCift = await Esleme.ecdhAnahtarUret();
      const dCift = await Esleme.ecdhAnahtarUret();
      const gParca = Esleme.yeniGizliParca();
      const dav = await req("POST", "/api/yaghane/cihazlar/davet", { ad: "Dolum E2E", rol: "dolum", patron_acik_anahtar: pCift.acik }, P);
      const es = await req("POST", "/api/kur/esles", { belirtec: dav.body.belirtec, cihaz_acik_anahtar: dCift.acik });
      const sAnahtar = await Esleme.anahtarPaketle(pCift.gizli, dCift.acik, tSir, {
        gizliParca: gParca,
        kisaAd: "egeyag",
        davetId: dav.body.id,
        patronAcik: pCift.acik,
      });
      await req("POST", "/api/yaghane/cihazlar/davet/" + dav.body.id + "/onayla", { patron_acik_anahtar: pCift.acik, sifreli_anahtar: sAnahtar }, P);
      const tam = await req("POST", "/api/kur/tamamla", { belirtec: dav.body.belirtec, eslesme_jetonu: es.body.eslesme_jetonu, kalici_depolama: true, surum: "zs-50" });
      const D = { Cookie: tam.cerez.split(";")[0] };

      const sYeni = await req("POST", "/api/yaghane/sira", { op_id: "yd16-1b-s4", kasa: 40, kg: 1925, bidon_adet: 6, bidon_lt: 55 }, P);
      await req("POST", "/api/yaghane/sira/" + sYeni.body.id + "/baslat", { op_id: "yd16-1b-b4" }, P);
      const gunYanit = await req("GET", "/api/yaghane/gun", undefined, D);
      const gunSatir = gunYanit.body.sira.find((x) => x.id === sYeni.body.id);
      esit(gunSatir && gunSatir.bidon_adet, 6, "denetim yeniden üretim: POST /sira + dolum /gun satırında bidon_adet = 6");

      // Gerçek dolum /gun yanıtını sahte DOM'lu Yağcı istasyonuna besle (tank 385, 6 dolu, #yi-yarim = "55")
      veri.ayar = gunYanit.body.ayar;
      veri.sira = gunYanit.body.sira;
      yi.ciz();
      globalThis.document.querySelector('[data-yi-satir="' + sYeni.body.id + '"]').click();
      for (const t of ["3", "8", "5"]) {
        globalThis.document.querySelector('[data-yi-tus="' + t + '"]').click();
      }
      for (let i = 0; i < 6; i++) {
        globalThis.document.querySelector("[data-yi-dolu-arti]").click();
      }
      const yarim2 = globalThis.document.querySelector("#yi-yarim");
      yarim2.value = "55";
      yarim2.trigger("input");
      const soru2 = globalThis.document.querySelector("#yi-yesil-soru");
      check(
        Boolean(soru2) &&
          !soru2.classList.contains("gizli") &&
          soru2.textContent.includes("Çiftçi 6 bidon getirmiş, 7 kap doldu. 1 bidon fabrikadan mı verildi?"),
        "denetim yeniden üretim (sahte DOM): gerçek POST /sira → dolum /gun → 385 lt / 6 dolu / 55 yarım sonrası soru görünür"
      );
      globalThis.document.querySelector("#yi-y2-geri").click();

      // Arka planda bidon_adet güncellenince #yi-yarim input olayında güncel satır okunur
      veri.sira = [
        { id: 33, sira_no: 25, kod: "7788", durum: "isleniyor", baslama: T0, kg: 1925, kap: "kasa", kasa: 40, bidon_adet: null, bidon_lt: null },
      ];
      yi.ciz();
      globalThis.document.querySelector('[data-yi-satir="33"]').click();
      for (let i = 0; i < 6; i++) {
        globalThis.document.querySelector("[data-yi-dolu-arti]").click();
      }
      for (const tus of ["3", "3", "0"]) {
        globalThis.document.querySelector('[data-yi-tus="' + tus + '"]').click();
      }
      globalThis.document.querySelector("#yi-y2-devam").click();
      esit(yi.durumAl().adim, "y2", "YD48 seçim olmadan ilerlenmez");
      globalThis.document.querySelector("#yi-y2-arti").click();
      esit(yi.durumAl().yesilFabrikaAdet, 1, "YD48 sayaç");
      globalThis.document.querySelector("#yi-y2-hicbiri").click();
      esit(yi.durumAl().yesilFabrikaAdet, 0, "YD48 hiçbiri");
      globalThis.document.querySelector("#yi-y2-devam").click();
      esit(yi.durumAl().adim, "y4", "YD48 sıfır seçimiyle ilerlenir");
      globalThis.document.querySelector("#yi-y4-geri").click();
      globalThis.document.querySelector("#yi-y2-geri").click();
      globalThis.document.querySelector('[data-yi-satir="33"]').click();
      for (let i = 0; i < 6; i++) {
        globalThis.document.querySelector("[data-yi-dolu-arti]").click();
      }
      // Y2 açıkken arka plan yoklaması bidon_adet = 6 getirdi
      veri.sira = [
        { id: 33, sira_no: 25, kod: "7788", durum: "isleniyor", baslama: T0, kg: 1925, kap: "kasa", kasa: 40, bidon_adet: 6, bidon_lt: 55 },
      ];
      const yarim3 = globalThis.document.querySelector("#yi-yarim");
      yarim3.value = "55";
      yarim3.trigger("input");
      const soru3 = globalThis.document.querySelector("#yi-yesil-soru");
      check(
        Boolean(soru3) && !soru3.classList.contains("gizli"),
        "denetim: Y2 açıkken arka planda gelen bidon_adet #yi-yarim input olayında soru kutusunu açar"
      );
      globalThis.document.querySelector("#yi-y2-geri").click();

      // YD70-B1: Yağcı istasyonunda üstte sakin şerit (yalnız yağa giden göz varken)
      veri.sira = [
        { id: 41, sira_no: 30, kod: "8811", durum: "isleniyor", baslama: T0, kg: 900, kap: "kasa", kasa: 18, ad_sifreli: "1.sifre41" },
      ];
      veri.goz = { akis: true, yag: true, adet: 8, hedef_kg: 700, en_cok_kg: 1000, sure_dk: 75, atama: [{ goz_no: 3, sira_id: 41, dolum_ms: T0, bitis_ms: T0 + 75 * 60000, yag_ms: null }] };
      yi.ciz();
      esit(globalThis.document.querySelector("#yi-yag-serit"), null, "YD70-B1 yağa giden yoksa şerit yok");
      veri.goz.atama[0].yag_ms = T0 + 1000;
      yi.ciz();
      await new Promise((r) => setTimeout(r, 10));
      const ekran = document.querySelector("#yagci-istasyon");
      check(ekran.textContent.includes("ŞU AN YAĞI GELEN") && ekran.textContent.includes("Fatma Demir"), "YD72 akan kart");
      document.querySelector("#yi-okut-ac").click();
      const giris = document.querySelector(".okutma-giris");
      giris.value = "88";
      document.activeElement = giris;
      ekran.scrollTop = 122;
      yi.ciz();
      check(document.querySelector(".okutma-giris") === giris && giris.value === "88" && ekran.scrollTop === 122, "YD72 yenileme");
      document.activeElement = null;
      document.querySelector(".yi-gir").click();
      esit(yi.durumAl().adim, "y2", "YD72 akan kart yağ girişine gider");
      const serit = globalThis.document.querySelector("#yi-yag-serit");
      check(Boolean(serit) && serit.textContent === "Şu an yağı gelen: Fatma Demir · göz 3", "YD70-B1 yağcı üst şeridi doğru: " + (serit && serit.textContent));
      delete veri.goz;
      yi.ciz();
      esit(globalThis.document.querySelector("#yi-yag-serit"), null, "YD70-B1 eski sunucuda (goz yok) şerit yok");
    }
  } finally {
    globalThis.document = eskiDoc;
    globalThis.window = eskiWin;
  }
}

// ================================================================ 11) Sürüm zs-50, sw.js önbellek ve CSP / sıfır fiyat kaynak denetimi
{
  const sw = readFileSync(join(yag, "sw.js"), "utf8");
  const swSurum = (/const SURUM = "(zs-[0-9]+)";/.exec(sw) || [])[1];
  esit(SURUM, "zs-111", "surum.js SURUM = zs-111");
  esit(swSurum, "zs-111", "sw.js SURUM = zs-111");
  for (const dosya of [
    "/yaghane/yagci-istasyon.css",
    "/yaghane/js/yagciHesap.js",
    "/yaghane/js/yagciIstasyon.js",
    "/yaghane/js/dolumAyar.js",
  ]) {
    check(sw.includes('"' + dosya + '"'), "sw.js DOSYALAR içinde: " + dosya);
  }
  const yiKaynak = readFileSync(join(js, "yagciIstasyon.js"), "utf8");
  const yhKaynak = readFileSync(join(js, "yagciHesap.js"), "utf8");
  const daKaynak = readFileSync(join(js, "dolumAyar.js"), "utf8");
  for (const [ad, src] of [["yagciIstasyon.js", yiKaynak], ["yagciHesap.js", yhKaynak], ["dolumAyar.js", daKaynak]]) {
    check(!/innerHTML|insertAdjacentHTML|style\s*=/.test(src), "CSP temiz (innerHTML / inline style yok): " + ad);
  }
  check(!/teneke16_kurus|bidon5_kurus|bidon_yesil_kurus|ucret_kg/.test(yiKaynak), "yagciIstasyon.js içinde hiçbir fiyat/ücret alanı kullanılmaz");
}

console.log((bad === 0 ? "PASS " : "FAIL ") + (n - bad) + "/" + n + " YD16 yağcı istasyonu (web)");
process.exit(bad === 0 ? 0 : 1);
