// Kasa defteri, masraf ve gün sonu için saf fonksiyonlar (T4a). DOM, istek ve şifreleme YOK; para kuruş tamsayı.
// Tarayıcıda kasa.js / kasaEkran.js kullanır; Node'da tests/sira_web aynı fonksiyonları çalıştırır. Android (T4b)
// aynı hesabı tests/sira_web/kasa-ornek.json'daki sabit örnekle sınar.
//
// Şifreli içerik (sunucu göremez):
//   kasa_hareket: { yon: "G" | "C", kategori, tutar_kurus, sekil: "nakit" | "kart" | "havale", aciklama, sebep?,
//                   iptal_sebep? }
//   gun_kapanis:  { devir_kurus, nakit_giris_kurus, nakit_cikis_kurus, beklenen_kurus, sayilan_kurus, kart_kurus,
//                   havale_kurus, fark_kurus, not, acilis }

/** Hızlı masraf kategorileri (görseldeki sıra). */
export const MASRAF_KATEGORILERI = {
  mazot: "Mazot",
  elektrik: "Elektrik",
  su: "Su",
  bakim: "Bakım/arıza",
  yedek_parca: "Yedek parça",
  yevmiye: "Yevmiye",
  kira: "Kira",
  nakliye: "Nakliye",
  ambalaj: "Ambalaj alımı",
  diger: "Diğer",
};
/** Masraf dışı kategoriler: cari tahsilatı, tahsilat düzeltmesi ve diğer giriş. */
export const OZEL_KATEGORILER = { tahsilat: "Tahsilat", duzeltme: "Düzeltme", giris: "Diğer giriş" };
/** Kasadaki ödeme şekilleri (kısa adlar; cari.js'teki ODEME_SEKILLERI ile aynı anahtarlar). */
export const KASA_SEKILLERI = { nakit: "Nakit", kart: "Kart", havale: "Havale" };
/** Not ve açıklama üst sınırı (şifreli içerik 1000 baytı geçmesin). */
export const KASA_METIN_EN_COK = 160;

/** Cari satırından türeyen kasa satırının op_id'si: aynı cari kaydı yeniden denenince aynı kasa kaydı (tekrar yok). */
export function kasaOpu(cariOp) {
  return String(cariOp) + "-k";
}

/** Kapanış satırının AAD op_id'si. */
export function kapanisOpu(gun) {
  return "kapanis|" + gun;
}

/** Gün içi açılış devri (kasa_acilis) satırının AAD op_id'si (YD17.1 K1). */
export function acilisOpu(gun) {
  return "kasa_acilis|" + gun;
}

function metin(deger) {
  return String(deger === undefined || deger === null ? "" : deger).replace(/\s+/g, " ").trim().slice(0, KASA_METIN_EN_COK);
}

function kurus(deger) {
  const n = Math.round(Number(deger));
  return Number.isFinite(n) ? n : 0;
}

/** Bu cari içeriği kasaya yazılan (nakit / kart / havale ile ödenen) bir tahsilat mı. Veresiye ve borç değil. */
export function kasaliTahsilatMi(nesne) {
  return Boolean(nesne && nesne.tur === "TAHSILAT" && KASA_SEKILLERI[nesne.sekil] && kurus(nesne.tutar_kurus) > 0);
}

/** Cari tahsilatının kasa satırı içeriği (yön G). kaynakYazi: "teslim" gibi kısa bir not. */
export function cariKasaNesnesi(cariNesne, kaynakYazi) {
  const ek = metin(kaynakYazi);
  return {
    yon: "G",
    kategori: "tahsilat",
    tutar_kurus: kurus(cariNesne.tutar_kurus),
    sekil: cariNesne.sekil,
    aciklama: "Cari tahsilat" + (ek ? " (" + ek + ")" : ""),
  };
}

/** Kasaya yazılmış bir tahsilatın ters kaydının karşı kasa satırı (yön C, kategori düzeltme). */
export function tersKasaNesnesi(hedefCari, sebep) {
  return {
    yon: "C",
    kategori: "duzeltme",
    tutar_kurus: kurus(hedefCari.tutar_kurus),
    sekil: hedefCari.sekil,
    aciklama: "Tahsilat düzeltmesi",
    sebep: metin(sebep),
  };
}

// ---------------------------------------------------------------- kasa günü (sunucu ve ozet.js ile aynı tanım)

const TR_OFFSET_MS = 3 * 60 * 60 * 1000;
const DAKIKA_MS = 60 * 1000;
const GUN_MS = 24 * 60 * DAKIKA_MS;
const SAAT_DESENI = /^([01][0-9]|2[0-3]):([0-5][0-9])$/;

function baslangicDakikasi(baslangic) {
  const m = SAAT_DESENI.exec(String(baslangic || ""));
  if (!m) {
    return 5 * 60;
  }
  return Number(m[1]) * 60 + Number(m[2]);
}

/** Kasa günü (YYYY-AA-GG): Türkiye saatinden gün başlangıcı (varsayılan 05:00) çıkarılınca kalan takvim günü. */
export function kasaGunu(ms, baslangic) {
  const kaydir = baslangicDakikasi(baslangic) * DAKIKA_MS;
  return new Date(Number(ms) + TR_OFFSET_MS - kaydir).toISOString().slice(0, 10);
}

/** Bir kasa gününün başladığı an (ms): "2026-12-05" + 05:00 Türkiye. */
export function kasaGunuBasi(gun, baslangic) {
  return Date.parse(gun + "T00:00:00Z") - TR_OFFSET_MS + baslangicDakikasi(baslangic) * DAKIKA_MS;
}

/** n gün önceki / sonraki kasa günü. */
export function gunKaydir(gun, n) {
  return new Date(Date.parse(gun + "T00:00:00Z") + n * GUN_MS).toISOString().slice(0, 10);
}

// ---------------------------------------------------------------- günlük toplamlar

function sifirSekiller() {
  return { nakit: 0, kart: 0, havale: 0 };
}

/** Hesaba giren satır mı: çözülebilmiş, iptal edilmemiş, yönü ve tutarı geçerli. */
export function sayilirMi(s) {
  if (!s || s.cozulemedi || Number(s.iptal) === 1) {
    return false;
  }
  return (s.yon === "G" || s.yon === "C") && Number.isSafeInteger(s.tutar_kurus) && s.tutar_kurus >= 0 && Boolean(KASA_SEKILLERI[s.sekil]);
}

/**
 * Bir günün kasa toplamları (iptaller ve çözülemeyenler hariç; kuruş tamsayı):
 * { giris: {toplam, nakit, kart, havale}, cikis: {toplam, nakit, kart, havale}, kategoriler: {kategori: kuruş} (yalnız
 *   çıkışlar), net, nakitGiris, nakitCikis, sayilan: satır sayısı, iptal: iptal sayısı, cozulemeyen }.
 */
export function gunToplami(satirlar) {
  const t = { giris: { toplam: 0, ...sifirSekiller() }, cikis: { toplam: 0, ...sifirSekiller() }, kategoriler: {}, net: 0, nakitGiris: 0, nakitCikis: 0, sayilan: 0, iptal: 0, cozulemeyen: 0 };
  for (const s of satirlar || []) {
    if (s && Number(s.iptal) === 1) {
      t.iptal++;
      continue;
    }
    if (s && s.cozulemedi) {
      t.cozulemeyen++;
      continue;
    }
    if (!sayilirMi(s)) {
      continue;
    }
    const taraf = s.yon === "G" ? t.giris : t.cikis;
    taraf.toplam += s.tutar_kurus;
    taraf[s.sekil] += s.tutar_kurus;
    if (s.yon === "C") {
      const kat = s.kategori || "diger";
      t.kategoriler[kat] = (t.kategoriler[kat] || 0) + s.tutar_kurus;
    }
    t.sayilan++;
  }
  t.net = t.giris.toplam - t.cikis.toplam;
  t.nakitGiris = t.giris.nakit;
  t.nakitCikis = t.cikis.nakit;
  return t;
}

/** Kategori toplamları büyükten küçüğe [{kategori, ad, kurus}]. */
export function kategoriListesi(kategoriler) {
  return Object.entries(kategoriler || {})
    .map(([kategori, kurusu]) => ({ kategori, ad: kategoriAdi(kategori), kurus: kurusu }))
    .sort((a, b) => b.kurus - a.kurus || a.ad.localeCompare(b.ad, "tr"));
}

/** Kategorinin ekrandaki adı. */
export function kategoriAdi(kategori) {
  return MASRAF_KATEGORILERI[kategori] || OZEL_KATEGORILER[kategori] || "Diğer";
}

// ---------------------------------------------------------------- devir, beklenen nakit, fark

/**
 * Devir: seçilen günden ÖNCEKİ en yeni kapanışın sayılan nakdi. kapanislar: çözülmüş [{gun, sayilan_kurus}] (sıra
 * önemsiz). Hiç kapanış yoksa null (ilk kullanım: "Açılış devri" elle girilir). Çözülemeyen kapanış atlanmaz:
 * { cozulemedi: true } döner ki ekran yanlış devirle hesap yapmasın.
 */
export function devirBul(kapanislar, gun) {
  let en = null;
  for (const k of kapanislar || []) {
    if (!k || !(k.gun < gun)) {
      continue;
    }
    if (en === null || k.gun > en.gun) {
      en = k;
    }
  }
  if (en === null) {
    return null;
  }
  if (en.cozulemedi || !Number.isSafeInteger(en.sayilan_kurus)) {
    return { gun: en.gun, cozulemedi: true, devir: null };
  }
  return { gun: en.gun, cozulemedi: false, devir: en.sayilan_kurus };
}

/**
 * YD23: son kapatılan gün ile seçilen gün arasında kapatılmamış günler ("YYYY-AA-GG", eskiden yeniye). O günlerin
 * nakdi devre girmez; ekran bunu söyler. Okunamayan tarihte boş.
 */
export function atlananGunler(oncekiGun, gun) {
  const liste = [];
  const bas = Date.parse(String(oncekiGun) + "T12:00:00Z");
  const son = Date.parse(String(gun) + "T12:00:00Z");
  if (!Number.isFinite(bas) || !Number.isFinite(son)) {
    return liste;
  }
  const GUN_MS = 24 * 60 * 60 * 1000;
  for (let t = bas + GUN_MS; t < son && liste.length < 400; t += GUN_MS) {
    liste.push(new Date(t).toISOString().slice(0, 10));
  }
  return liste;
}

/** YD23: bu tutarın üstündeki elle yazılan masraf ve giriş bir kez sorulur (fazla sıfır). */
export const BUYUK_TUTAR_KURUS = 50000 * 100;

/** YD23: büyük tutar sorusu ya da null. tutarYazi: "180.000 TL". */
export function buyukTutarSorusu(tutarKurus, tutarYazi) {
  return Number(tutarKurus) > BUYUK_TUTAR_KURUS ? tutarYazi + " yazdın, doğru mu?" : null;
}

/** YD23: borçtan fazla tahsilat sorusu ya da null (fazlası üreticinin alacağına yazılır). */
export function fazlaTahsilatSorusu(tutarKurus, bakiyeKurus, yaz) {
  const borc = Math.max(0, Number(bakiyeKurus) || 0);
  if (!(Number(tutarKurus) > borc)) {
    return null;
  }
  return (borc > 0 ? "Borcu " + yaz(borc) : "Borcu yok") + ", " + yaz(tutarKurus) + " yazdın. Fazlası müşterinin alacağına yazılır. Doğru mu?";
}

/** Beklenen nakit = devir + nakit giriş − nakit çıkış (iptaller hariç). */
export function beklenenNakit(devirKurus, toplam) {
  return kurus(devirKurus) + toplam.nakitGiris - toplam.nakitCikis;
}

/** Nakit farkı = sayılan − beklenen (eksi: kasada eksik var). */
export function nakitFarki(sayilanKurus, beklenenKurus) {
  return kurus(sayilanKurus) - kurus(beklenenKurus);
}

/** Kasadaki nakit (tahmini) kartı: devir + bugünkü nakit giriş − nakit çıkış; devir bilinmiyorsa null. */
export function kasadakiNakit(devir, toplam) {
  if (!devir || devir.cozulemedi || devir.devir === null) {
    return null;
  }
  return beklenenNakit(devir.devir, toplam);
}

/**
 * Gün içi şifreli açılış devri (dünden kalan para) içeriği (YD17.1 K1).
 * Tutar 0 veya daha büyük kuruş tamsayısı olmalıdır.
 */
export function acilisDevriNesnesi(devirKurus, kaynak) {
  if (!(Number.isSafeInteger(devirKurus) && devirKurus >= 0)) {
    return { hata: "Dünden kalan parayı TL olarak yaz (0 veya daha büyük)." };
  }
  const tur = kaynak === "onay" ? "onay" : "elle";
  return { nesne: { devir_kurus: devirKurus, kaynak: tur } };
}

/**
 * Bir günün geçerli açılış devri (YD17.1 K1): önce o gün için kasa_acilis tablosuna kaydedilmiş açılış devri;
 * yoksa bir önceki gün kapanışının (devirBul) sayılan nakdi. Hiçbiri yoksa null.
 */
export function gunDevriBul(acilis, oncekiKapanislar, gun) {
  if (acilis && acilis.gun === gun) {
    if (acilis.cozulemedi || !Number.isSafeInteger(acilis.devir_kurus)) {
      return { gun, cozulemedi: true, devir: null, kaynak: "acilis" };
    }
    return { gun, cozulemedi: false, devir: acilis.devir_kurus, kaynak: "acilis", acilisKaydi: acilis };
  }
  const onceki = devirBul(oncekiKapanislar, gun);
  if (!onceki) {
    return null;
  }
  return { ...onceki, kaynak: "kapanis" };
}

/**
 * Devir zinciri: açılış devrinden başlayıp günleri sırayla hesaplar. Her günün devri bir önceki günün SAYILAN
 * nakdidir (beklenen değil). gunler: [{gun, satirlar, sayilan_kurus}] gün sırasıyla. Sonuç: [{gun, devir, nakitGiris,
 * nakitCikis, beklenen, sayilan, fark}].
 */
export function devirZinciri(acilisDevriKurus, gunler) {
  const sonuc = [];
  let devir = kurus(acilisDevriKurus);
  for (const g of gunler || []) {
    const t = gunToplami(g.satirlar);
    const beklenen = beklenenNakit(devir, t);
    const sayilan = kurus(g.sayilan_kurus);
    sonuc.push({ gun: g.gun, devir, nakitGiris: t.nakitGiris, nakitCikis: t.nakitCikis, beklenen, sayilan, fark: nakitFarki(sayilan, beklenen) });
    devir = sayilan;
  }
  return sonuc;
}

// ---------------------------------------------------------------- şifrelenecek içerikler (doğrulamalı)

/** Masraf (yön C). kategori MASRAF_KATEGORILERI'nden; tutar > 0; şekil nakit/kart/havale; not isteğe bağlı. */
export function masrafNesnesi(kategori, tutarKurus, sekil, not) {
  if (!MASRAF_KATEGORILERI[kategori]) {
    return { hata: "Kategori seç." };
  }
  if (!(Number.isSafeInteger(tutarKurus) && tutarKurus > 0)) {
    return { hata: "Tutar 0'dan büyük olmalı." };
  }
  if (!KASA_SEKILLERI[sekil]) {
    return { hata: "Ödeme şekli seç." };
  }
  return { nesne: { yon: "C", kategori, tutar_kurus: tutarKurus, sekil, aciklama: metin(not) } };
}

/** Diğer giriş (yön G): ör. pirina peşin, eski alacak. Açıklama zorunlu. */
export function girisNesnesi(tutarKurus, sekil, aciklama) {
  if (!(Number.isSafeInteger(tutarKurus) && tutarKurus > 0)) {
    return { hata: "Tutar 0'dan büyük olmalı." };
  }
  if (!KASA_SEKILLERI[sekil]) {
    return { hata: "Ödeme şekli seç." };
  }
  const a = metin(aciklama);
  if (!a) {
    return { hata: "Açıklama zorunlu (örn. pirina peşin)." };
  }
  return { nesne: { yon: "G", kategori: "giris", tutar_kurus: tutarKurus, sekil, aciklama: a } };
}

/** Düzeltilmiş masraf / giriş: yön ve kaynak aynı kalır; kategori yalnız masrafta değişir. */
export function duzeltilmisNesne(eski, kategori, tutarKurus, sekil, aciklama) {
  if (eski.yon === "G") {
    return girisNesnesi(tutarKurus, sekil, aciklama);
  }
  return masrafNesnesi(kategori, tutarKurus, sekil, aciklama);
}

/** İptal edilen satırın yeni içeriği: eski içerik + zorunlu sebep. */
export function iptalNesnesi(eski, sebep) {
  const s = metin(sebep);
  if (!s) {
    return { hata: "İptal sebebi zorunlu." };
  }
  const { cozulemedi, ...temiz } = eski || {};
  void cozulemedi;
  return { nesne: { ...temiz, iptal_sebep: s } };
}

/**
 * Gün sonu kapanışı içeriği. g: { devir (kuruş), acilis (ilk kullanımda elle girilen devir mi), toplam (gunToplami),
 * sayilan, kart, havale (kuruş), not }. Fark ≠ 0 ise not zorunlu.
 */
export function kapanisNesnesi(g) {
  for (const [ad, deger] of [["Devir", g.devir], ["Sayılan nakit", g.sayilan], ["Kart", g.kart], ["Havale", g.havale]]) {
    if (!(Number.isSafeInteger(deger) && deger >= 0)) {
      return { hata: ad + " TL olarak yazılmalı." };
    }
  }
  const beklenen = beklenenNakit(g.devir, g.toplam);
  const fark = nakitFarki(g.sayilan, beklenen);
  const not = metin(g.not);
  if (fark !== 0 && !not) {
    return { hata: "Fark var; not zorunlu.", fark };
  }
  return {
    fark,
    nesne: {
      devir_kurus: g.devir,
      nakit_giris_kurus: g.toplam.nakitGiris,
      nakit_cikis_kurus: g.toplam.nakitCikis,
      beklenen_kurus: beklenen,
      sayilan_kurus: g.sayilan,
      kart_kurus: g.kart,
      havale_kurus: g.havale,
      fark_kurus: fark,
      not,
      acilis: Boolean(g.acilis),
    },
  };
}

// ---------------------------------------------------------------- liste süzgeçleri ve dönemler

/** Kasa tablosu süzgeçleri. */
export const KASA_FILTRELERI = { hepsi: "Hepsi", girisler: "Girişler", masraflar: "Masraflar", nakit: "Nakit", kart: "Kart" };
// YD6: IBAN / Banka süzgeci (havale ve kart). Yalnız ekleme; düğmesi yalnız v6'da görünür (v6.css).
KASA_FILTRELERI.banka = "IBAN / Banka";

/** Süzgeç: hepsi; girisler (yön G); masraflar (MASRAF kaynaklı); nakit; kart; banka (havale + kart). İptaller "hepsi"de görünür. */
export function kasaSuz(satirlar, filtre) {
  const liste = satirlar || [];
  if (filtre === "girisler") {
    return liste.filter((s) => s.yon === "G");
  }
  if (filtre === "masraflar") {
    return liste.filter((s) => s.kaynak === "MASRAF");
  }
  if (filtre === "nakit") {
    return liste.filter((s) => s.sekil === "nakit");
  }
  if (filtre === "kart") {
    return liste.filter((s) => s.sekil === "kart");
  }
  if (filtre === "banka") {
    return liste.filter((s) => s.sekil === "havale" || s.sekil === "kart");
  }
  return liste;
}

/** Masraflar sayfası dönemleri: bu hafta (Pazartesi'den), bu ay, sezon (1 Eylül'den). {bas, bit} kasa günleri. */
export function donemAraligi(bugun, donem) {
  const d = new Date(bugun + "T00:00:00Z");
  if (donem === "ay") {
    return { bas: bugun.slice(0, 8) + "01", bit: bugun };
  }
  if (donem === "sezon") {
    const yil = d.getUTCMonth() >= 8 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
    return { bas: yil + "-09-01", bit: bugun };
  }
  const haftaGunu = (d.getUTCDay() + 6) % 7;
  return { bas: gunKaydir(bugun, -haftaGunu), bit: bugun };
}

/** Dönem içindeki masraflar (MASRAF kaynaklı, iptaller hariç) ve kategori toplamları. */
export function donemMasraflari(satirlar, aralik) {
  const liste = (satirlar || []).filter((s) => s.kaynak === "MASRAF" && s.gun >= aralik.bas && s.gun <= aralik.bit);
  const t = gunToplami(liste);
  return { liste, toplam: t.cikis.toplam, kategoriler: kategoriListesi(t.kategoriler), iptal: t.iptal, cozulemeyen: t.cozulemeyen };
}
