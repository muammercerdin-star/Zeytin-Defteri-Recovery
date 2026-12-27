// YD46 web birim ve statik denetimleri:
// - İş 1: teslim geri al bildirimi başka işte kalkar, uyarılar doğru temizlenir
// - İş 2: Bitenler'de teslim edilen işin gerçek ödemesi (tek ortak saf yardımcı siraOdemeBilgisi)
// - İş 3: sonradan basılan sıkım fişi gerçek ödemeyi yazar, teslim anı fişiyle aynı, açık randıman
// - İş 4: 1366x768 & 900px altı teslim düzeni, yağ ile kutu gizleme, emanet kırılımı
// - İş 5: küsurat yuvarlama (kuruş tamsayı), tek ödeme güncelleme/geri alma, 100 TL altı küsurat sebebi, şifreli istek
// - İş 6: arama özet gizleme, liste kendiliğinden açılmaz, teslim dönüşünde arama korunur, odak koruma, +N kart daha
// - İş 7: Kasa Tutar/sıra, Yeni müşteri Ek bilgi & Sıra no / önünde kişi, menü İptal, üretici tahsilat düğmesi
// - Sürüm zs-103, CSP ve güvenlik
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const kok = join(dirname(fileURLToPath(import.meta.url)), "../..");
const yag = join(kok, "web/sira/yaghane");
const js = join(yag, "js");

const oku = (...parca) => readFileSync(join(...parca), "utf8");
const yukle = (ad) => import(pathToFileURL(join(js, ad)).href);

const A = await yukle("anahtar.js");
const AH = await yukle("aramaHesap.js");
const C = await yukle("cari.js");
const F = await yukle("fis.js");
const M = await yukle("musteri.js");
const PM = await yukle("panel-menu.js");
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
  const ok = JSON.stringify(a) === JSON.stringify(b);
  check(ok, m + (ok ? "" : " — gelen: " + JSON.stringify(a) + " beklenen: " + JSON.stringify(b)));
}

// ===================================================================== 1) İş 5: Küsurat yuvarlama & elle indirim
{
  const y1 = C.kusuratYuvarlamaHesabi({ sekil: "para", paraTarifeKurus: 294800, ambalajKurus: 0 });
  esit(y1.uygun, true, "2.948 TL yuvarlanır");
  esit(y1.hedefKurus, 290000, "2.948 → 2.900 TL");
  esit(y1.farkKurus, 4800, "2.948 → −48 TL");
  esit(y1.etiket, "2.900 TL'ye yuvarla (−48 TL)", "yuvarla düğme yazısı");

  const y2 = C.kusuratYuvarlamaHesabi({ sekil: "para", paraTarifeKurus: 300000, ambalajKurus: 0 });
  esit(y2.uygun, false, "3.000 TL tam yüzlük: düğme yok");

  const y3 = C.kusuratYuvarlamaHesabi({ sekil: "para", paraTarifeKurus: 400000, ambalajKurus: 55000 });
  esit(y3.uygun, true, "4.000 + 550 bidon yuvarlanır");
  esit(y3.hedefKurus, 450000, "4.000 + 550 → 4.500 TL");
  esit(y3.farkKurus, 5000, "4.000 + 550 → −50 TL");
  esit(y3.etiket, "4.500 TL'ye yuvarla (−50 TL)", "ambalajlı yuvarla düğme yazısı");

  const y4 = C.kusuratYuvarlamaHesabi({ sekil: "para", paraTarifeKurus: 8000, ambalajKurus: 0 });
  esit(y4.uygun, false, "80 TL: 100 TL altına iner, düğme yok");

  const y5 = C.kusuratYuvarlamaHesabi({ sekil: "yag", paraTarifeKurus: 294800, ambalajKurus: 0 });
  esit(y5.uygun, false, "yağ ile: düğme yok");

  const y6 = C.kusuratYuvarlamaHesabi({ sekil: "karisik", paraTarifeKurus: 234800, ambalajKurus: 0 });
  esit(y6.uygun, true, "karışıkta para kısmından yuvarlanır");
  esit([y6.hedefKurus, y6.farkKurus], [230000, 4800], "karışık 2.348 → 2.300 / 48");

  const y7 = C.kusuratYuvarlamaHesabi({ sekil: "karisik", paraTarifeKurus: 3000, ambalajKurus: 55000 });
  esit(y7.uygun, false, "fark (80 TL) para ücretinden (30 TL) büyükse düğme yok");

  // Eski borç 1.000 TL hesaba katılmaz ve değişmez
  const ucretYuv = C.ucretHesabi({ kg: 737, ucretKg: 4, yag: 147, hakYag: 14.7, sekil: "para", indirimKurus: y1.farkKurus });
  const ozBorclu = C.hesapOzeti(ucretYuv.paraKurus, 0, 100000, { nakit: 390000, kart: 0, havale: 0, veresiye: 0 });
  esit(ucretYuv.paraKurus, 290000, "bu işin ücreti 2.900 TL");
  esit(ozBorclu.toplam, 390000, "eski borç 1.000 TL değişmez, toplam 3.900 TL");

  // YD47: düz hesap (alttaki 500 TL; en çok 200 TL ve hesabın %10'u)
  const duz = (tl, ek = {}) => C.duzHesapHesabi({ sekil: "para", paraTarifeKurus: tl * 100, ambalajKurus: 0, ...ek });
  esit(duz(3600).etiket, "3.500 TL'ye yuvarla (−100 TL)", "3.600 → 3.500");
  esit(duz(4200).etiket, "4.000 TL'ye yuvarla (−200 TL)", "4.200 → 4.000");
  esit(duz(1100).hedefKurus, 100000, "1.100 → 1.000 (tam %10)");
  esit(duz(4190).farkKurus, 19000, "4.190 → 4.000 (100'lük düğmenin yanında)");
  esit([4300, 1200, 600, 4000, 500, 300, 0].map((x) => duz(x).uygun).join(","), Array(7).fill("false").join(","), "çok indirim, düz tutar ve küçük hesapta düğme yok");
  esit(duz(4090).uygun, false, "100'lük düğme de 4.000'e iniyorsa ikinci düğme çıkmaz");
  esit(duz(3600, { sekil: "yag" }).uygun, false, "yağ ile ödemede düz hesap yok");
  esit(duz(3600, { ambalajKurus: 55000 }).hedefKurus, 400000, "3.600 + 550 bidon → 4.000");
  esit(duz(50, { ambalajKurus: 360000 }).uygun, false, "indirim para ücretini aşamaz");
  esit(C.indirimSebepCoz(20000, C.DUZ_HESAP_SEBEP).gecerli, true, "düz hesap sebebi 100 TL üstünde geçerli");

  // Tamamı nakit + yuvarla → 2.900; geri alınca 2.948
  const g1 = C.yuvarlamaOdemeGuncelle({ nakit: 294800, kart: 0, havale: 0, veresiye: 0 }, 294800, 290000);
  esit(g1.guncellendi, true, "tek ödeme tam doluysa güncellenir");
  esit(g1.odeme.nakit, 290000, "nakit 2.900 TL olur");
  const g2 = C.yuvarlamaOdemeGuncelle(g1.odeme, 290000, 294800);
  esit(g2.guncellendi, true, "geri alınca tek ödeme eski toplama döner");
  esit(g2.odeme.nakit, 294800, "nakit 2.948 TL'ye döner");

  // Kısmi dağıtılmışsa kutulara dokunulmaz
  const g3 = C.yuvarlamaOdemeGuncelle({ nakit: 100000, kart: 194800, havale: 0, veresiye: 0 }, 294800, 290000);
  esit(g3.guncellendi, false, "parçalı ödemede kutulara dokunulmaz");
  esit([g3.odeme.nakit, g3.odeme.kart], [100000, 194800], "parçalı tutarlar korunur");

  // Elle indirim: 99,99 sebepsiz geçer ("küsurat"), 100 sebepsiz geçmez
  const e99 = C.indirimSebepCoz(9999, "");
  esit(e99.gecerli, true, "elle 99,99 TL sebepsiz geçer");
  esit(e99.sebep, "küsurat", "elle 99,99 TL sebebi küsurat olur");
  const e100 = C.indirimSebepCoz(10000, "");
  esit(e100.gecerli, false, "elle 100 TL sebepsiz geçmez");
  const e100Ok = C.indirimSebepCoz(10000, "eski müşteri");
  esit(e100Ok.gecerli, true, "elle 100 TL sebeple geçer");
  const e48Ozel = C.indirimSebepCoz(4800, "eski müşteri");
  esit(e48Ozel.sebep, "eski müşteri", "elle 48 TL yazılı sebebi korur");

  // Yuvarlanmış teslimden sonra kasa +2.900, borç 0, cari dökümde indirim 48 "küsurat", sunucu isteği şifreli
  const uYuv = C.ucretHesabi({ kg: 737, ucretKg: 4, yag: 147, hakYag: 14.7, sekil: "para", indirimKurus: 4800 });
  esit(uYuv.tarifeAlti, true, "yuvarlama tarife altı uyarısını korur");
  const odYuv = C.hesapOzeti(uYuv.paraKurus, 0, 0, { nakit: 290000, kart: 0, havale: 0, veresiye: 0 });
  const hareketler = C.teslimHareketleri({
    siraNo: 12,
    kg: 737,
    ucretKg: 4,
    yag: 147,
    ucret: uYuv,
    ambalaj: C.ambalajHesabi(0, 0, null, null),
    dagitim: { kendi: 147, emanet: 0 },
    odeme: odYuv,
    indirimSebep: C.KUSURAT_SEBEP,
  });
  esit(hareketler[0].tur, "SIKIM", "ilk hareket SIKIM");
  esit(hareketler[0].tutar_kurus, 290000, "SIKIM tutarı 2.900 TL");
  esit(hareketler[0].indirim_kurus, 4800, "SIKIM indirim 48 TL");
  esit(hareketler[0].indirim_sebep, "küsurat", "SIKIM indirim sebebi küsurat");
  check(hareketler[0].aciklama.includes("indirim 48 TL (küsurat)"), "cari döküm açıklamasında indirim 48 TL (küsurat)");
  esit(hareketler[1].tur, "TAHSILAT", "ikinci hareket TAHSILAT");
  esit(hareketler[1].tutar_kurus, 290000, "kasa tahsilatı +2.900 TL");
  esit(C.bakiye(hareketler.map((h, i) => ({ ...h, id: i + 1, zaman: 1000 }))).kurus, 0, "yuvarlanmış teslim sonrası borç 0");

  // Sunucuya giden şifreli istekte ad ve tutar açık metin olarak YOK
  const sir = A.yeniSir();
  const vAnahtar = await A.veriAnahtari(sir, "ornek");
  const sifreli = await Promise.all(hareketler.map((h, i) => A.kayitSifrele(vAnahtar, "ornek", "cari_hareket", "op-" + i, h)));
  const istekMetni = JSON.stringify({ op_id: "teslim-1", uretici_id: 5, hareketler: sifreli.map((s, i) => ({ op_id: "op-" + i, veri_sifreli: s })) });
  check(!istekMetni.includes("2900") && !istekMetni.includes("2948") && !istekMetni.includes("4800") && !istekMetni.includes("küsurat"), "şifreli sunucu isteğinde tutar ve indirim açık metin olarak yok");
}

// ===================================================================== 2) İş 2 & İş 3: Bitenler ve Sıkım Fişi (10 durum + teslim edilmemiş + birebir eşitlik)
{
  const Z0 = Date.parse("2026-12-25T10:00:00+03:00");
  const Z1 = Date.parse("2026-12-25T10:30:00+03:00");
  const Z2 = Date.parse("2026-12-25T14:00:00+03:00");
  const satir = (ek = {}) => ({
    id: 100,
    sira_no: 7,
    kod: "4821",
    kap: "kasa",
    kasa: 25,
    kg: 1050,
    yag_kg: 250,
    asit: 0.4,
    hak_yag: 25,
    ucret_kg: 4,
    bitis: Z0,
    teslim: Z1,
    uretici_id: 9,
    ...ek,
  });

  const teslimFisKur = (s, hs, uhs = null, ucretSecenek = {}) => {
    const bilgi = C.siraOdemeBilgisi(s, hs, {
      birim: "litre",
      kasaAcik: true,
      destek: false,
      ureticiHareketleri: uhs || hs,
      ...ucretSecenek,
    });
    const fis = F.sonucFisSatirlari({
      fabrika: "Örnek Yağhane",
      kisaAd: "ornek",
      siraNo: s.sira_no,
      kod: s.kod,
      ad: "Deneme Üretici",
      koy: "Yukarıköy",
      kap: s.kap,
      kasa: s.kasa,
      kg: s.kg,
      yag: s.yag_kg,
      birim: "litre",
      asit: s.asit,
      hakYag: bilgi.okunabilir ? bilgi.hakYag : 0,
      ucretKg: s.ucret_kg,
      teslim: s.teslim,
      zaman: s.bitis,
      dagitim: bilgi.okunabilir ? bilgi.dagitim : null,
      hesap: bilgi.okunabilir ? bilgi.hesap : null,
      odemeDurum: bilgi.durum,
      odemeMesaj: !bilgi.okunabilir ? bilgi.ozet : null,
    });
    return { bilgi, ozet: C.bitenTeslimOzeti(s, "litre", bilgi), fisMetin: fis.map((x) => x.metin) };
  };

  // Durum 1: Nakit (yağ 250, hak 25 → fişte 250 lt, hak yağı düşülmez!)
  const sNakit = satir();
  const hNakit = [
    { id: 1, uretici_id: 9, sira_id: 100, zaman: Z1, tur: "SIKIM", yon: "B", tutar_kurus: 420000, ucret_sekli: "para", hak_lt: 0, kendi_lt: 250 },
    { id: 2, uretici_id: 9, sira_id: 100, zaman: Z1, tur: "TAHSILAT", yon: "A", sekil: "nakit", tutar_kurus: 420000 },
  ];
  const r1 = teslimFisKur(sNakit, hNakit);
  check(r1.ozet.includes("Ödendi: 4.200 TL nakit") && !r1.ozet.includes("hak "), "Bitenler nakit: gerçek ödeme yazar, hak yazmaz: " + r1.ozet);
  check(r1.fisMetin.includes("250 lt") && !r1.fisMetin.some((m) => m.startsWith("Hak yağı:")) && r1.fisMetin.includes("Size teslim edilecek yağ"), "fiş nakit: hak düşülmez, 250 lt");
  check(r1.fisMetin.includes("1 litre yağ 4,2 kilo zeytinden") && r1.fisMetin.includes("Asit 0,40"), "fiş açık randıman ve ayrı satırda asit");

  // Durum 2: Yağ ile (yağ 250, hak 25 → 225 lt)
  const hYag = [
    { id: 3, uretici_id: 9, sira_id: 100, zaman: Z1, tur: "SIKIM", yon: "B", tutar_kurus: 0, ucret_sekli: "yag", hak_lt: 25, kendi_lt: 225 },
  ];
  const r2 = teslimFisKur(sNakit, hYag);
  check(r2.ozet.includes("Ödendi: 25 lt yağ ile"), "Bitenler yağ ile: " + r2.ozet);
  check(r2.fisMetin.includes("Hak yağı: 25 lt") && r2.fisMetin.includes("225 lt") && r2.fisMetin.includes("Size kalan yağ"), "fiş yağ ile: 25 lt hak, 225 lt kalan");

  // Durum 3: Karışık (10 lt yağ + 2.520 TL nakit)
  const hKarisik = [
    { id: 4, uretici_id: 9, sira_id: 100, zaman: Z1, tur: "SIKIM", yon: "B", tutar_kurus: 252000, ucret_sekli: "karisik", hak_lt: 10, yag_kurus: 168000, tarife_kurus: 420000, kendi_lt: 240 },
    { id: 5, uretici_id: 9, sira_id: 100, zaman: Z1, tur: "TAHSILAT", yon: "A", sekil: "nakit", tutar_kurus: 252000 },
  ];
  const r3 = teslimFisKur(sNakit, hKarisik);
  check(r3.ozet.includes("10 lt yağ ile") && r3.ozet.includes("2.520 TL nakit"), "Bitenler karışık: " + r3.ozet);
  check(r3.fisMetin.includes("Hak yağı: 10 lt") && r3.fisMetin.includes("240 lt") && r3.fisMetin.includes("Yağ ile ödenen: 10 lt (−1.680 TL)"), "fiş karışık: 10 lt hak, 240 lt kalan");

  // Durum 4: Kart + bidon ("3.400 TL ücret + 550 TL bidon · 3.950 TL kart")
  const sBidon = satir({ kg: 850, ucret_kg: 4 });
  const hBidon = [
    { id: 6, uretici_id: 9, sira_id: 100, zaman: Z1, tur: "SIKIM", yon: "B", tutar_kurus: 340000, ucret_sekli: "para", hak_lt: 0, kendi_lt: 195 },
    { id: 7, uretici_id: 9, sira_id: 100, zaman: Z1, tur: "TENEKE", yon: "B", tutar_kurus: 55000, kap: "bidon5", adet: 11, aciklama: "Bidon · 11 adet" },
    { id: 8, uretici_id: 9, sira_id: 100, zaman: Z1, tur: "TAHSILAT", yon: "A", sekil: "kart", tutar_kurus: 395000 },
  ];
  const r4 = teslimFisKur(sBidon, hBidon);
  check(r4.ozet.includes("3.400 TL ücret + 550 TL bidon · 3.950 TL kart"), "Bitenler kart+bidon: " + r4.ozet);
  check(r4.fisMetin.includes("Bidon (11 adet): 550 TL") && r4.fisMetin.includes("Toplam: 3.950 TL") && r4.fisMetin.includes("Kart alınan: 3.950 TL"), "fiş kart+bidon");

  // Durum 5: Veresiye ("6.000 TL veresiye")
  const sVer = satir({ kg: 1500, ucret_kg: 4 });
  const hVer = [
    { id: 9, uretici_id: 9, sira_id: 100, zaman: Z1, tur: "SIKIM", yon: "B", tutar_kurus: 600000, ucret_sekli: "para", hak_lt: 0 },
  ];
  const r5 = teslimFisKur(sVer, hVer);
  check(r5.ozet.includes("6.000 TL veresiye"), "Bitenler veresiye: " + r5.ozet);
  check(r5.fisMetin.includes("Veresiye yazılan: 6.000 TL") && r5.fisMetin.includes("Güncel bakiye: 6.000 borçlu"), "fiş veresiye");

  // Durum 6: Kısmi ("1.072 TL nakit · 1.072 TL veresiye")
  const sKismi = satir({ kg: 536, ucret_kg: 4 });
  const hKismi = [
    { id: 10, uretici_id: 9, sira_id: 100, zaman: Z1, tur: "SIKIM", yon: "B", tutar_kurus: 214400, ucret_sekli: "para", hak_lt: 0 },
    { id: 11, uretici_id: 9, sira_id: 100, zaman: Z1, tur: "TAHSILAT", yon: "A", sekil: "nakit", tutar_kurus: 107200 },
  ];
  const r6 = teslimFisKur(sKismi, hKismi);
  check(r6.ozet.includes("1.072 TL nakit · 1.072 TL veresiye"), "Bitenler kısmi: " + r6.ozet);
  check(r6.fisMetin.includes("Nakit alınan: 1.072 TL") && r6.fisMetin.includes("Veresiye yazılan: 1.072 TL"), "fiş kısmi");

  // Durum 7: İndirimli ("Ödendi: 2.900 TL nakit · 48 TL indirim")
  const sInd = satir({ kg: 737, ucret_kg: 4, yag_kg: 147, hak_yag: 14.7 });
  const hInd = [
    { id: 12, uretici_id: 9, sira_id: 100, zaman: Z1, tur: "SIKIM", yon: "B", tutar_kurus: 290000, ucret_sekli: "para", hak_lt: 0, indirim_kurus: 4800, indirim_sebep: "küsurat" },
    { id: 13, uretici_id: 9, sira_id: 100, zaman: Z1, tur: "TAHSILAT", yon: "A", sekil: "nakit", tutar_kurus: 290000 },
  ];
  const r7 = teslimFisKur(sInd, hInd);
  check(r7.ozet.includes("Ödendi: 2.900 TL nakit · 48 TL indirim"), "Bitenler indirimli: " + r7.ozet);
  check(r7.fisMetin.includes("İndirim: −48 TL") && r7.fisMetin.includes("Toplam: 2.900 TL"), "fiş indirimli");

  // Durum 8: Düzeltilmiş kayıt (iptal edilmiş ve ters kayıt sayılmaz)
  const hDuz = [
    { id: 14, uretici_id: 9, sira_id: 100, zaman: Z1, tur: "SIKIM", yon: "B", tutar_kurus: 420000, ucret_sekli: "para", hak_lt: 0 },
    { id: 15, uretici_id: 9, sira_id: 100, zaman: Z1, tur: "TAHSILAT", yon: "A", sekil: "nakit", tutar_kurus: 420000 },
    { id: 16, uretici_id: 9, sira_id: null, zaman: Z2, tur: "DUZELTME", yon: "B", tutar_kurus: 420000, ters_id: 15 },
    { id: 17, uretici_id: 9, sira_id: 100, zaman: Z1, tur: "TAHSILAT", yon: "A", sekil: "kart", tutar_kurus: 999900, silindi: 1 },
  ];
  const r8 = teslimFisKur(sNakit, hDuz.filter((x) => x.sira_id === 100), hDuz);
  check(r8.ozet.includes("4.200 TL veresiye") && !r8.ozet.includes("nakit") && !r8.ozet.includes("9.999"), "Bitenler düzeltilmiş/silinmiş satırı saymaz: " + r8.ozet);
  check(r8.fisMetin.includes("Veresiye yazılan: 4.200 TL") && !r8.fisMetin.some((m) => m.includes("Nakit alınan")), "fiş ters kayıtlı tahsilatı saymaz");

  // Durum 9: Okunamayan kayıt, kasa kapalı, cari kaydı yok, destek oturumu
  const hBozuk = [{ id: 18, uretici_id: 9, sira_id: 100, zaman: Z1, cozulemedi: true }];
  const rBozuk = teslimFisKur(sNakit, hBozuk);
  check(rBozuk.ozet.includes("Ödeme bilgisi okunamadı"), "Bitenler okunamayan: " + rBozuk.ozet);
  check(rBozuk.fisMetin.includes("Ödeme bilgisi okunamadı") && rBozuk.fisMetin.includes("250 lt") && !rBozuk.fisMetin.some((m) => m.startsWith("Hak yağı:")), "fiş okunamayan: hak düşülmez, tahmin yok");

  const rKapali = teslimFisKur(sNakit, [], [], { kasaAcik: false });
  check(rKapali.ozet.includes("Ödeme bilgisi yok") && rKapali.fisMetin.includes("Ödeme bilgisi yok") && rKapali.fisMetin.includes("250 lt"), "kasa kapalı: hak düşülmez, Ödeme bilgisi yok");

  const rDestek = C.siraOdemeBilgisi(sNakit, hNakit, { birim: "litre", destek: true });
  check(!C.bitenTeslimOzeti(sNakit, "litre", rDestek).includes("TL"), "destek oturumunda tutar gösterilmez");

  // Durum 10: Sonradan alınan tahsilat (teslim anında gibi gösterilmez, ayrı "Sonradan ödenen" satırı)
  const hSonra = [
    { id: 19, uretici_id: 9, sira_id: 100, zaman: Z1, tur: "SIKIM", yon: "B", tutar_kurus: 420000, ucret_sekli: "para", hak_lt: 0 },
    { id: 20, uretici_id: 9, sira_id: null, zaman: Z2, tur: "TAHSILAT", yon: "A", sekil: "havale", tutar_kurus: 200000 },
  ];
  const r10 = teslimFisKur(sNakit, [hSonra[0]], hSonra, { bakiyeTarihi: Z2 });
  check(r10.ozet.includes("4.200 TL veresiye") && !r10.ozet.includes("havale"), "Bitenler: sonradan tahsilat teslim ödemesi gibi yazılmaz: " + r10.ozet);
  check(r10.fisMetin.includes("Veresiye yazılan: 4.200 TL") && r10.fisMetin.includes("Sonradan hesaba ödenen: 2.000 TL (Havale / EFT)"), "fiş: Sonradan ödenen ayrı satır");
  check(r10.fisMetin.some((m) => m.startsWith("Güncel bakiye (") && m.includes("2.200 borçlu")), "fiş: tarihli güncel bakiye");

  // Güncel bakiye bilinmiyorsa (üretici hareketleri eksik) yazılmaz
  const bEksik = C.siraOdemeBilgisi(sNakit, hNakit, { birim: "litre", kasaAcik: true, ureticiHareketleri: [...hNakit, { id: 99, uretici_id: 9, zaman: Z0 - 1000, cozulemedi: true }] });
  const fisEksik = F.sonucFisSatirlari({ fabrika: "F", kisaAd: "f", siraNo: 7, kod: "4821", kg: 1050, yag: 250, birim: "litre", teslim: Z1, zaman: Z0, hesap: bEksik.hesap }).map((x) => x.metin);
  check(!fisEksik.some((m) => m.startsWith("Güncel bakiye")), "üretici bakiyesi kesin değilse Güncel bakiye yazılmaz");

  // Durum 11: Teslim edilmemiş iş (iki seçenek, tek seçenek, havuzcu)
  const fisTeslimsiz = F.sonucFisSatirlari({
    fabrika: "F", kisaAd: "f", siraNo: 7, kod: "4821", kg: 1050, yag: 250, birim: "litre", asit: 0.4, hakYag: 25, ucretKg: 4, teslim: null, zaman: Z0,
  }).map((x) => x.metin);
  check(
    fisTeslimsiz.includes("Çıkan yağ: 250 lt") &&
      fisTeslimsiz.includes("Parayla: 4.200 TL · size 250 lt") &&
      fisTeslimsiz.includes("Yağ ile: 25 lt hak · size 225 lt") &&
      !fisTeslimsiz.some((m) => m.startsWith("Hak yağı:")),
    "teslim edilmemiş fişte iki seçenek ayrı yazılır, hak düşülmez"
  );
  const fisYalnizPara = F.sonucFisSatirlari({
    fabrika: "F", kisaAd: "f", siraNo: 7, kod: "4821", kg: 1050, yag: 250, birim: "litre", hakYag: null, ucretKg: 4, teslim: null, zaman: Z0,
  }).map((x) => x.metin);
  check(fisYalnizPara.includes("Parayla: 4.200 TL · size 250 lt") && !fisYalnizPara.some((m) => m.startsWith("Yağ ile:")), "yalnız para tanımlıysa yalnız Parayla yazar");
  const fisYalnizYag = F.sonucFisSatirlari({
    fabrika: "F", kisaAd: "f", siraNo: 7, kod: "4821", kg: 1050, yag: 250, birim: "litre", hakYag: 25, ucretKg: null, teslim: null, zaman: Z0,
  }).map((x) => x.metin);
  check(fisYalnizYag.includes("Yağ ile: 25 lt hak · size 225 lt") && !fisYalnizYag.some((m) => m.startsWith("Parayla:")), "yalnız hak yağı tanımlıysa yalnız Yağ ile yazar");
  const fisHavuz = F.sonucFisSatirlari({
    fabrika: "F", kisaAd: "f", siraNo: 7, kod: "4821", kg: 1050, yag: 250, birim: "litre", hakYag: 25, ucretKg: 4, yalnizYag: true, teslim: null, zaman: Z0,
  }).map((x) => x.metin);
  check(fisHavuz.includes("250 lt") && !fisHavuz.some((m) => /TL|Hak|Parayla|Yağ ile/.test(m)), "havuzcu fişi para ve hak yağı göstermez");

  // Teslim anında basılan fiş ile sonradan basılan fişin yağ ve tutar satırları BİREBİR AYNI
  const senaryolar = [
    { ad: "nakit", sekil: "para", indirim: 0, teneke: 0, bidon: 0, nakit: 420000, kart: 0, veresiye: 0 },
    { ad: "yağ ile", sekil: "yag", indirim: 0, teneke: 0, bidon: 0, nakit: 0, kart: 0, veresiye: 0 },
    { ad: "karışık", sekil: "karisik", yagLt: 10, indirim: 0, teneke: 0, bidon: 0, nakit: 252000, kart: 0, veresiye: 0 },
    { ad: "kart+bidon", sekil: "para", indirim: 0, teneke: 0, bidon: 11, bidonFiyat: 5000, nakit: 0, kart: 475000, veresiye: 0 },
    { ad: "indirimli", sekil: "para", indirim: 4800, teneke: 0, bidon: 0, nakit: 415200, kart: 0, veresiye: 0 },
    { ad: "veresiye", sekil: "para", indirim: 0, teneke: 0, bidon: 0, nakit: 0, kart: 0, veresiye: 420000 },
  ];
  for (const sc of senaryolar) {
    const s = satir();
    const u = C.ucretHesabi({ kg: s.kg, ucretKg: s.ucret_kg, yag: s.yag_kg, hakYag: s.hak_yag, sekil: sc.sekil, yagLt: sc.yagLt || 0, indirimKurus: sc.indirim });
    const amb = C.ambalajHesabi(sc.teneke, sc.bidon, 10000, sc.bidonFiyat || 5000);
    const kendi = Math.round((u.teslimYag - sc.bidon * 5) * 100) / 100;
    const oz = C.hesapOzeti(u.sekil === "yag" ? 0 : u.paraKurus, amb.toplamKurus, 0, { nakit: sc.nakit, kart: sc.kart, havale: 0, veresiye: sc.veresiye });
    const nesneler = C.teslimHareketleri({ siraNo: s.sira_no, kg: s.kg, ucretKg: s.ucret_kg, yag: s.yag_kg, ucret: u, ambalaj: amb, dagitim: { kendi, emanet: 0 }, odeme: oz, indirimSebep: "küsurat" });
    const ambalajList = sc.bidon ? [{ ad: "Bidon (" + sc.bidon + " adet)", kurus: amb.bidonKurus }] : [];
    const odemelerList = [];
    if (sc.nakit) {
      odemelerList.push({ ad: "Nakit", kurus: sc.nakit });
    }
    if (sc.kart) {
      odemelerList.push({ ad: "Kart", kurus: sc.kart });
    }
    const teslimAniHesap = {
      sikimYazi: "Sıkım ücreti (1.050 kg × 4 TL)",
      sikimKurus: u.sekil === "yag" ? 0 : u.sekil === "karisik" ? u.tarifeKurus : u.paraKurus + u.indirimKurus,
      yagOdeme: u.yagOdeme,
      yagKurus: u.yagKurus || 0,
      indirimKurus: u.indirimKurus,
      ambalaj: ambalajList,
      oncekiKurus: 0,
      toplamKurus: oz.toplam,
      odemeler: odemelerList,
      cariyeKurus: oz.veresiye > 0 ? oz.veresiye : 0,
      yeniBakiyeKurus: oz.yeniBakiye,
    };
    const anFis = F.sonucFisSatirlari({
      fabrika: "Örnek Yağhane", kisaAd: "ornek", siraNo: s.sira_no, kod: s.kod, ad: "Deneme Üretici", koy: "Yukarıköy",
      kap: s.kap, kasa: s.kasa, kg: s.kg, yag: s.yag_kg, birim: "litre", asit: s.asit, hakYag: u.yagOdeme, ucretKg: s.ucret_kg,
      teslim: s.teslim, zaman: s.bitis, dagitim: { teneke: sc.teneke, bidon: sc.bidon, kendi, emanet: 0 }, hesap: teslimAniHesap,
    }).map((x) => x.metin);
    const cariSatirlar = nesneler.map((h, i) => ({ ...h, id: 200 + i, uretici_id: 9, sira_id: s.id, zaman: s.teslim }));
    const sonradan = teslimFisKur(s, cariSatirlar, cariSatirlar);
    esit(sonradan.fisMetin, anFis, "teslim anı ve sonradan basılan fiş birebir aynı (" + sc.ad + ")");
  }
}

// ===================================================================== 3) İş 4, 6, 7 saf yardımcıları
{
  // İş 4: yağ ile kutu gizleme + emanet kırılımı
  esit(C.yagIleParaKutulariGizliMi("yag", 0, 0), true, "yağ ile + ambalaj 0 + borç 0 → kutular gizli");
  esit(C.yagIleParaKutulariGizliMi("yag", 55000, 0), false, "yağ ile + ambalaj var → kutular açık");
  esit(C.yagIleParaKutulariGizliMi("yag", 0, 100000), false, "yağ ile + eski borç var → kutular açık");
  esit(C.yagIleParaKutulariGizliMi("para", 0, 0), false, "para ile → kutular açık");
  esit(C.teslimYagSatirMetni(90, 20, "litre"), "Müşteriye 70 lt · depoda emanet 20 lt", "emanet varsa teslim yağ satırı ayrılır");
  esit(C.teslimYagSatirMetni(90, 0, "litre"), "90 lt", "emanet yoksa tek sayı");

  // İş 6: arama kuralları
  esit(PM.sayfaDegisinceAramaTemizlenirMi("teslim-et", "teslim", "mehmet", false), false, "teslimden listeye dönerken arama korunur");
  esit(PM.sayfaDegisinceAramaTemizlenirMi("sira", "kasa", "mehmet", false), true, "başka sayfaya geçerken arama yine temizlenir");
  esit(AH.aramaYenilemedeAcilirMi(false), false, "kapalı arama listesi yenilemede açılmaz");
  esit(AH.aramaYenilemedeAcilirMi(true), true, "açık arama listesi yenilemede güncellenir");
  esit(AH.aramaSeciliKoruma("sira:42", ["sira:10", "sira:42", "sira:50"], 0), 1, "açık listede seçili satır kimliğiyle korunur");
  const ureticiler = Array.from({ length: 7 }, (_, i) => ({ id: i + 1, ad: "Deneme Üretici " + (i + 1) }));
  const uOzet = C.eskiMusteriOneriOzeti(ureticiler, "Deneme", 4);
  esit(uOzet.satirlar.length, 4, "en çok 4 üretici kartı gösterilir");
  esit(uOzet.fazlaMetni, "+3 kart daha", "7 eşleşmede +3 kart daha yazar");

  // İş 7: üretici kartı tahsilat düğmesi + Yeni müşteri sıra no / önünde kişi
  esit(C.tahsilatDugmeDurumu("100"), { gecerli: true, kurus: 10000, metin: "100 TL tahsil et" }, "100 TL tahsil et yazısı");
  esit(C.tahsilatDugmeDurumu("0").gecerli, false, "0 TL geçersiz, düğme kilitli");
  esit(C.tahsilatDugmeDurumu("abc").gecerli, false, "harf geçersiz, düğme kilitli");
  esit(M.yeniSiraSonucMetni(8, 10, "Ali Y.", "4821"), "✓ Sıra no 8 · önünde 10 kişi · Ali Y. · kod 4821 ", "Sıra no 8 · önünde 10 kişi");
}

// ===================================================================== 4) Statik CSP, sürüm zs-103 ve kaynak denetimleri
{
  const kasaJs = oku(js, "kasa.js");
  const ofisJs = oku(js, "ofis.js");
  const panelJs = oku(js, "panel.js");
  const havJs = oku(js, "havuzcu.js");
  const kdJs = oku(js, "kasaDefteri.js");
  const v6GunlukJs = oku(js, "v6Gunluk.js");
  const panelCss = oku(yag, "panel.css");
  const v6Css = oku(yag, "v6.css");
  const stilCss = oku(kok, "web/sira/stil.css");
  const swJs = oku(yag, "sw.js");

  for (const [ad, icerik] of [
    ["kasa.js", kasaJs],
    ["ofis.js", ofisJs],
    ["panel.js", panelJs],
    ["havuzcu.js", havJs],
    ["kasaDefteri.js", kdJs],
    ["v6Gunluk.js", v6GunlukJs],
  ]) {
    check(!/innerHTML|insertAdjacentHTML|\.style\.|style=/.test(icerik), ad + ": satır içi stil ve innerHTML yok (CSP)");
  }
  check(havJs.includes("yalnizYag: true") && !havJs.includes("hakYag: s.hak_yag"), "havuzcu.js sonucFisBas yalnız çıkan yağı basar");
  check(kasaJs.includes("teslim-yuvarla") && kasaJs.includes("Yuvarlamayı kaldır") && kasaJs.includes("yuvarlamaImzasi"), "kasa.js yuvarlama düğmesi ve değişimde kaldırma");
  check(ofisJs.includes("tabloOdakKaydet") && ofisJs.includes("tabloOdakYukle"), "ofis.js tablo odak koruması");
  check(ofisJs.includes("menu-iptal-satir") && stilCss.includes("margin-top: 16px;"), "Canlı sıra menüsünde İptal ayrı satırda ve >= 16 px boşluklu");
  check(panelJs.includes("aramaYenilemedeAcilirMi") && panelJs.includes('v6-yeni-acik'), "panel.js arama listesi kendiliğinden açılmaz ve Yeni müşteride çalışır");
  check(v6GunlukJs.includes('ekBilgi.id = "y-ek-bilgi"') && v6GunlukJs.includes("ekDoluMu"), "Yeni müşteri Ek bilgi kapalı ve doluysa açık kalır");
  check(kdJs.includes('baglanti("#gunsonu", "Gün sonuna git", "dugme-bag panel-gunsonu-bag")') && !kdJs.includes('"Gün sonuna git", "dugme-bag ana"'), "Kasa Gün sonuna git ana renk değil");
  check(panelCss.includes('html.yeni-panel[data-sayfa="teslim-et"] .panel-hesap-alt') && panelCss.includes("min-height: 48px"), "900 px altı sabit teslim çubuğu ve >= 48 px dokunma hedefi");
  check(v6Css.includes('data-arama-aktif="1"') && v6Css.includes("#v6-teslim-ust") && v6Css.includes("#v6-bitenler-ust"), "arama aktifken Teslim ve Bitenler özeti gizlenir");
  esit(SR.SURUM, "zs-103", "surum.js = zs-103");
  check(swJs.includes('const SURUM = "zs-103";'), "sw.js = zs-103");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD46 teslim hız, fiş, yuvarlama, arama ve ekranlar (web)");
if (bad) {
  process.exit(1);
}
