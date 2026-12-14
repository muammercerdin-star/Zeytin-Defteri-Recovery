// YD12 mal kabul akışı web testleri:
// yer kripto ayrımı, parça formu gövdesi, box darası satırı ve elle değiştirme,
// tahmini yağ ve bidon uyarısı, isimli kayıt SMS'i (tarih, kg, TR karakter, kısaltma, 155/149 sayfa),
// 58 mm etiket satırları (kap × adet · net kg, bidon uyarısı, yer yok),
// "Geldiği yere göre" raporu, kabul kapalıyken eski ekranın değişmemesi, sw/surum zs-41 ve CSP.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const web = join(root, "web/sira");
const yag = join(web, "yaghane");
const js = join(yag, "js");

const A = await import(join(js, "anahtar.js"));
const K = await import(join(js, "kabulHesap.js"));
const F = await import(join(js, "fis.js"));
const O = await import(join(js, "ortak.js"));
const Z = await import(join(js, "ozet.js"));
const PM = await import(join(js, "panel-menu.js"));
const V6P = await import(join(js, "v6ParaHesap.js"));
const { SURUM } = await import(join(js, "surum.js"));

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
  const sa = JSON.stringify(a);
  const sb = JSON.stringify(b);
  check(sa === sb, m + (sa === sb ? "" : ": " + sa + " beklenen " + sb));
}

const SIR = new Uint8Array([3, 7, 11, 15, 19, 23, 27, 31, 35, 39, 43, 47, 51, 55, 59, 63, 67, 71, 75, 79]);
const KISA = "ortahan";
const adKey = await A.adAnahtari(SIR, KISA);
const listeHam = await A.listeAnahtariHam(SIR, KISA);
const plakaKey = await A.plakaAnahtari(SIR, KISA);
const yerKey = await A.yerAnahtari(SIR, KISA);

// ---------------------------------------------------------------- 1) Geldiği yer kripto (ayrı HKDF + AAD)
{
  const sifreli = await A.yerSifrele(yerKey, KISA, "  Girelli   Köyü  ");
  check(sifreli && sifreli.startsWith("1.") && !sifreli.includes("Girelli"), "yer şifreli biçimde ve düz köy adı yok");
  esit(await A.yerCoz(yerKey, KISA, sifreli), "Girelli Köyü", "yer doğru anahtar ve kısa adla çözülür");
  esit(await A.yerCoz(yerKey, "baska", sifreli), null, "yer başka fabrika kısa adıyla çözülmez");
  esit(await A.adCoz(adKey, KISA, sifreli), null, "yer ad anahtarıyla çözülmez");
  esit(await A.plakaCoz(plakaKey, KISA, sifreli), null, "yer plaka anahtarıyla çözülmez");
  esit(await A.yerSifrele(yerKey, KISA, "   "), null, "boş yer null");
  const uzun = "Ç".repeat(50);
  check(Array.from(A.yerTemizle(uzun)).length <= 40, "yerTemizle 40 karaktere kısaltır");
}

// ---------------------------------------------------------------- 2) Box darası hesabı ve dara satırı
{
  const b1 = K.boxDaraHesapla({ kap: "box", adet: 2, tartilanKg: 600, boxDaraKg: 35 });
  esit([b1.tartilanKg, b1.daraKg, b1.netKg, b1.daraSatiri], [600, 70, 530, "2 box × 35 kg dara düşüldü"], "2 box × 35 kg dara satırı ve net 530");
  const bElle = K.boxDaraHesapla({ kap: "box", adet: 3, tartilanKg: "950,5", boxDaraKg: "32,5" });
  esit([bElle.daraKg, bElle.netKg, bElle.daraSatiri], [97.5, 853, "3 box × 32,5 kg dara düşüldü"], "ondalıklı elle box darası doğru hesaplanır");
  const bBos = K.boxDaraHesapla({ kap: "box", adet: 2, tartilanKg: 500, boxDaraKg: "" });
  esit([bBos.daraKg, bBos.netKg, bBos.daraSatiri], [0, 500, ""], "box darası boşsa dara 0, satır boş");
  const bCuval = K.boxDaraHesapla({ kap: "cuval", adet: 15, tartilanKg: 450, boxDaraKg: 35 });
  esit([bCuval.daraKg, bCuval.netKg, bCuval.daraSatiri], [0, 450, ""], "çuvalda box darası düşülmez");
  const bKasa = K.boxDaraHesapla({ kap: "kasa", adet: 20, tartilanKg: 400, boxDaraKg: 35 });
  esit([bKasa.daraKg, bKasa.netKg, bKasa.daraSatiri], [0, 400, ""], "kasada box darası düşülmez");
  const bAsiri = K.boxDaraHesapla({ kap: "box", adet: 10, tartilanKg: 300, boxDaraKg: 35 });
  check(Boolean(bAsiri.hata), "dara >= tartılan olunca hata");
  esit(O.tartimYazi("box", 2, 530), "2 box · 530 kg", "ortak.tartimYazi box desteği");
  esit(O.kasaUyarisi(2, 600, "box"), "", "kasaUyarisi box için yanlış uyarı üretmez");
}

// ---------------------------------------------------------------- 3) Tahmini yağ ve bidon uyarısı
{
  esit(K.tahminiYagHesapla(900, 5), 180, "900 kg ÷ 5 kg/lt = 180 lt tahmini yağ");
  esit(K.tahminiYagHesapla(900, null), null, "sezon randımanı yoksa tahmini yağ null");
  const uy = K.bidonUyarisi({ netKg: 900, bidonAdet: 2, bidonLt: 55, sezonRandiman: 5 });
  esit(
    [uy.tahminiLt, uy.getirilenLt, uy.eksikLt, uy.metin, uy.etiketSatiri],
    [180, 110, 70, "Tahmini ~180 lt, getirilen bidon 110 lt — ~70 lt eksik", "Bidon eksik ~70 lt"],
    "bidon uyarısı metni ve etiket satırı örnekle birebir"
  );
  esit(K.bidonUyarisi({ netKg: 900, bidonAdet: 4, bidonLt: 55, sezonRandiman: 5 }), null, "getirilen bidon yeterli olunca uyarı yok");
  esit(K.bidonUyarisi({ netKg: 900, bidonAdet: null, bidonLt: null, sezonRandiman: 5 }), null, "bidon alanları boşsa uyarı yok (Soru 3)");
  esit(K.bidonUyarisi({ netKg: 900, bidonAdet: 2, bidonLt: 55, sezonRandiman: null }), null, "randıman yoksa uyarı yok");
  esit(K.bidonOzeti(2, 55), "2 bidon · 110 lt", "bidonOzeti biçimi");
  esit(K.bidonOzeti(3, 45), "3 bidon · 135 lt", "bidonOzeti: karışık bidon (2×55 + 25) toplamı");
}

// ---------------------------------------------------------------- 4) Parça formu gövdesi (kripto + doğrulama)
{
  const anahtarlar = { ad: adKey, liste: listeHam, yer: yerKey };
  const bosAd = await K.kabulParcaGovdesi({ tur: "dokme", ad: "" }, anahtarlar, KISA, "op-1");
  check(Boolean(bosAd.hata), "parça formunda ad soyad zorunlu");

  const eksikBidon = await K.kabulParcaGovdesi(
    { tur: "dokme", ad: "Ali Kaya", bidonAdet: "2", bidonLt: "" },
    anahtarlar,
    KISA,
    "op-2"
  );
  check(Boolean(eksikBidon.hata), "bidon adet ve litre birlikte girilmeli");

  const parcali = await K.kabulParcaGovdesi(
    {
      tur: "parcali",
      ad: "Muammer Çerdin",
      telefon: "0532 111 22 33",
      yer: "Girelli",
      kap: "box",
      kasa: "2",
      tartilanKg: "600",
      bidonAdet: "2",
      bidonLt: "55",
    },
    anahtarlar,
    KISA,
    "op-3",
    35
  );
  check(!parcali.hata, "parçalı parça gövdesi hatasız kurulur");
  esit([parcali.govde.kap, parcali.govde.kasa, parcali.govde.tartilan_kg, parcali.govde.kg, parcali.govde.box_dara_kg], ["box", 2, 600, 530, 35], "parça gövdesi box darasını doğru taşır");
  esit([parcali.govde.son2, parcali.govde.bidon_adet, parcali.govde.bidon_lt], ["33", 2, 55], "son2 ve bidon alanları doğru");
  const hamJson = JSON.stringify(parcali.govde);
  check(
    !hamJson.includes("Muammer") && !hamJson.includes("Girelli") && !hamJson.includes("5321112233"),
    "parça gövdesinde düz ad, yer ve tam telefon yok"
  );
  esit(await A.adCoz(adKey, KISA, parcali.govde.ad_sifreli), "Muammer Çerdin", "gövdedeki ad_sifreli çözülür");
  esit(await A.yerCoz(yerKey, KISA, parcali.govde.yer_sifreli), "Girelli", "gövdedeki yer_sifreli çözülür");
}

// ---------------------------------------------------------------- 5) SMS metni (tarih, kg, TR karakter, kısaltma, 155/149 sayfa)
{
  const metin = K.kayitSmsMetni({
    fabrika: "Ortahan Yağhane",
    ad: "Muammer Çerdin",
    gun: "2026-12-12",
    netKg: 914,
    siraNo: 23,
    kod: "4821",
    link: "https://sira.zeytindefteri.tr/ornek-kod",
  });
  esit(
    metin,
    "Ortahan Yağhane: Sayın Muammer Çerdin, 12.12.2026 tarihinde toplam 914 kg hammaddeniz kabul edilmiştir. Üretiminiz tamamlanınca bilgilendirme yapılacaktır. Sıra no 23, kod 4821. Takip: https://sira.zeytindefteri.tr/ornek-kod",
    "isimli kayıt SMS'i tarih/kg/TR karakterlerle birebir"
  );
  const binlik = K.kayitSmsMetni({
    fabrika: "Örnek Yağhane",
    ad: "Şükrü İğdeci",
    gun: "2026-12-12",
    netKg: 1250.5,
    siraNo: 5,
    kod: "1234",
    link: "https://sira.zeytindefteri.tr/abc",
  });
  check(binlik.includes("Sayın Şükrü İğdeci, 12.12.2026 tarihinde toplam 1.250,5 kg"), "binlik/ondalık kg ve Türkçe karakterler doğru");

  const uzunAd = "Abdurrahman Çelikbilekoğlu Karahüseyinoğulları";
  const kisaltilmis = K.smsAdTemizle(uzunAd);
  esit(kisaltilmis.length, 40, "40 karakterden uzun ad 40 karaktere kısaltılır");
  check(kisaltilmis.endsWith("…"), "kısaltılmış ad … ile biter");

  const adsiz = K.kayitSmsMetni({
    fabrika: "Ortahan Yağhane",
    ad: "",
    gun: "2026-12-12",
    netKg: 914,
    siraNo: 23,
    kod: "4821",
    link: "https://sira.zeytindefteri.tr/ornek-kod",
  });
  check(!adsiz.includes("Sayın") && adsiz.startsWith("Ortahan Yağhane: 12.12.2026 tarihinde toplam 914 kg"), "köprü/adsız metinde 'Sayın' atlanır");

  // TR GSM 155 / 149 sayfa hesabı (Soru 5)
  esit(K.smsSayfaSayisi("a".repeat(155)), { karakter: 155, sayfa: 1, sinir: 155 }, "155 karakter = 1 SMS");
  esit(K.smsSayfaSayisi("a".repeat(156)), { karakter: 156, sayfa: 2, sinir: 149 }, "156 karakter = 2 SMS (149 eşiği)");
  esit(K.smsSayfaSayisi("a".repeat(298)), { karakter: 298, sayfa: 2, sinir: 149 }, "298 karakter = 2 SMS");
  esit(K.smsSayfaSayisi("a".repeat(299)), { karakter: 299, sayfa: 3, sinir: 149 }, "299 karakter = 3 SMS");
  esit(K.smsSayfaSayisi(metin).sayfa, 2, "örnek kayıt SMS'i 2 SMS sayfası olarak gösterilir");
}

// ---------------------------------------------------------------- 6) 58 mm etiket satırları (kap × adet · net kg, bidon eksik, yer YOK)
{
  const etiket = F.etiketSatirlari({
    kisaAd: "ortahan",
    siraNo: 14,
    kod: "4821",
    zaman: Date.parse("2026-12-12T08:05:00Z"),
    ad: "Muammer Çerdin",
    link: "https://sira.zeytindefteri.tr/s/tok",
    kap: "box",
    kasa: 2,
    kg: 530,
    bidonEksikLt: 70,
    yer: "Girelli",
    koy: "Girelli",
  });
  esit(
    etiket.map((x) => x.tur),
    ["etiket-ad", "etiket-no", "etiket-kod", "qr", "etiket-tartim", "etiket-bidon", "etiket-alt"],
    "etikette kap×adet·net ve bidon eksik satırları yer alır"
  );
  esit(etiket.find((x) => x.tur === "etiket-tartim").metin, "2 box · 530 kg", "etiket tartım satırı: 2 box · 530 kg");
  esit(etiket.find((x) => x.tur === "etiket-bidon").metin, "Bidon eksik ~70 lt", "etiket bidon uyarısı: Bidon eksik ~70 lt");
  check(!etiket.some((x) => x.metin.includes("Girelli")), "geldiği yer 58 mm etikete yazılmaz");
}

// ---------------------------------------------------------------- 7) "Geldiği yere göre" raporu ve dara bekleyenler
{
  const rapor = K.yerRaporuHesapla([
    { yer: "Girelli", kg: 530 },
    { yer: "girelli ", kg: 400 },
    { yer: "Beyoba", kg: 1200 },
    { yer: "", kg: 300 },
    { yer: null, kg: 100 },
  ]);
  esit(
    rapor,
    [
      { yer: "Beyoba", musteriSayisi: 1, netKg: 1200 },
      { yer: "Girelli", musteriSayisi: 2, netKg: 930 },
    ],
    "Geldiği yere göre raporu büyük/küçük harf duyarsız gruplar ve netKg azalan sıralar"
  );
  esit(
    K.sonYerOnerileri(["Girelli", "girelli", "Beyoba"], [{ id: 1, koy: "Kavak" }, { id: 2, koy: "Girelli" }]),
    ["Girelli", "Beyoba", "Kavak"],
    "sonYerOnerileri tekrarları eler"
  );
  esit(V6P.raporBolumu("Geldiği yere göre", false), { anahtar: "yer", sekmeler: ["genel", "randiman"] }, "v6 rapor sekmelerinde Geldiği yere göre sınıflanır");

  // Dikkat uyarısı ve menü rozeti: kabul_acik=1 iken isim bekleyen dökme kabul de dara uyarısına girer
  const veriKabul = {
    ayar: { kantar_acik: false, kabul: { goc: true, acik: true } },
    sira: [],
    kabuller: [{ id: 7, tur: "dokme", durum: "isim_bekliyor", brut_kg: 2500, dara_kg: null, olusturma: 1000 }],
  };
  const dikkat = Z.dikkatUyarilari(veriKabul, "tamam", 1000 + 90 * 60000);
  check(dikkat.some((u) => u.tur === "kantar" && u.metin.includes("1 aracın boş darası henüz alınmadı")), "Dikkat kartı isim bekleyen dökme kabulü dara uyarısına ekler");
  esit(PM.ayarKosulu(veriKabul.ayar, "kantar_acik"), true, "kabul_acik=1 iken kantar sayfası koşulu açık");
  esit(PM.rozetSayilari(veriKabul).kantar, 1, "kantar rozeti dara bekleyen kabulü sayar");
}

// ---------------------------------------------------------------- 8) Kabul kapalıyken eski ekran değişmez + SW/SURUM zs-41 + CSP
{
  const veriKapali = {
    ayar: { kantar_acik: false, kabul: { goc: true, acik: false } },
    sira: [],
  };
  esit(Z.dikkatUyarilari(veriKapali, "tamam", 5000), [], "kabul kapalıyken Dikkat uyarısı eklenmez");
  esit(PM.ayarKosulu(veriKapali.ayar, "kantar_acik"), false, "kabul kapalıyken kantar koşulu kapalı kalır");
  esit(PM.rozetSayilari(veriKapali).kantar, undefined, "kabul kapalıyken kantar rozeti eklenmez");

  const sw = readFileSync(join(yag, "sw.js"), "utf8");
  const swSurum = (/const SURUM = "(zs-[0-9]+)";/.exec(sw) || [])[1];
  check(Boolean(swSurum) && Number(swSurum.slice(3)) >= 41, "sw.js SURUM zs-41 veya üstü: " + swSurum);
  esit(SURUM, swSurum, "surum.js ve sw.js SURUM aynı");
  for (const dosya of ["/yaghane/kabul.css", "/yaghane/js/kabulHesap.js", "/yaghane/js/kabulPanel.js"]) {
    check(sw.includes('"' + dosya + '"'), "sw.js DOSYALAR içinde: " + dosya);
  }
  const khKaynak = readFileSync(join(js, "kabulHesap.js"), "utf8");
  const kpKaynak = readFileSync(join(js, "kabulPanel.js"), "utf8");
  check(!/document|window|localStorage|fetch\(/.test(khKaynak), "kabulHesap.js saf (DOM/depolama/fetch yok)");
  check(!/style=|\.style\b|innerHTML|insertAdjacentHTML|outerHTML/.test(kpKaynak), "kabulPanel.js CSP uyumlu (satır içi stil ve HTML yok)");
  check(!/localStorage|sessionStorage/.test(kpKaynak), "kabulPanel.js tarayıcı depolamasına kişisel veri yazmaz");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD12 mal kabul akışı (web)");
process.exit(bad ? 1 : 0);
