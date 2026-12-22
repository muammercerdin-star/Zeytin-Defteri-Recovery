// YD5 — yeni panel düzeni (v6): saf hesaplar. DOM'a dokunmaz; tarayıcıda v6Kabuk/v6Gosterge/v6Gunluk/tvV6,
// Node'da tests/sira_web/v6.mjs kullanır. Yeni iş kuralı ya da para hesabı yoktur: değerler mevcut yardımcılardan
// (ozet.js, ortak.js, kantar.js, kasaHesap.js) gelir; burada yalnız ekrana yazılacak biçime getirilir.
// Veri yoksa değer "—" olur (uç uydurulmaz).
import { rozetSayilari, teslimBekliyor } from "./panel-menu.js";
import { beklenenUcret, besBasamak, bugunBitenler, bugunDarasizSayisi, bugunToplami, darasizNotuSayi, dikkatUyarilari, ilerlemeYuzdesi, kisaGunTarih, odenmeyenHesabi, odenmeyenNotu, randimanEki } from "./ozet.js";
import { kg, randimanGunlerden, randimanHesapla, sikimUcreti, tlYazi, yagMiktar, yagsizNotu } from "./ortak.js";
import { netKiloHesapla, sayiOku } from "./kantar.js";
import { gunToplami } from "./kasaHesap.js";
import { cariDonemOzeti, gunKaydir, yaghaneGunu } from "./raporHesap.js";
import { bitisGunu } from "./gunHesap.js";
import { gercekHakYagiLt } from "./stokHesap.js";
import { tlYaz, tutarYaz } from "./cari.js";
import { yetkiKisitliMi } from "./yetki.js";

/** Veri olmayan alanın yazısı. */
export const YOK = "—";
/** YD19.4 (B4): veri gelmeden "0 TL" ya da "okunamadı" yerine. */
export const YUKLENIYOR = "Yükleniyor…";

/** Yönetim sayfaları: üst barda yalnız Saha modu görünür (CSS bu listeyle aynı; test ikisini karşılaştırır). */
export const YONETIM_SAYFALARI = ["ayarlar", "anahtar", "kullanicilar", "kullanim"];

/** Bitenler süzgeç çipleri: değer → { ad, durum sınıfı }. "" = hepsi. Yalnız /gun'daki durumla süzülür. */
export const BITENLER_SUZGECLERI = [
  { deger: "", ad: "Tümü" },
  { deger: "teslim", ad: "Teslim edildi" },
  { deger: "bitti", ad: "Teslim bekleyen" },
  { deger: "iptal", ad: "İptal" },
];

/** Teslim sayfasının çipleri: mevcut sayfalara giden bağlantılar (yeni süzgeç yok). */
export const TESLIM_CIPLERI = [
  { href: "#teslim", ad: "Teslim bekleyen", sayfa: "teslim" },
  { href: "#bitenler", ad: "Teslim edilenler", sayfa: "bitenler" },
  { href: "#cari", ad: "Veresiye defteri", sayfa: "cari", kosul: "kasa_acik" },
];

/** YD23: Teslim listesinin süzgeci (yalnız görünüm). Yağı yazılan iş teslim edilebilir. */
export const TESLIM_SUZGECLERI = [
  { deger: "", ad: "Hepsi" },
  { deger: "hazir", ad: "Yağı hazır" },
  { deger: "yagsiz", ad: "Yağı yazılmamış" },
];

/** YD23: teslim bekleyenlerin süzgeç sayıları { "", hazir, yagsiz }. */
export function teslimSuzgecSayilari(veri) {
  const liste = satirlar(veri).filter(teslimBekliyor);
  const hazir = liste.filter((s) => sayi(s.yag_kg) > 0).length;
  return { "": liste.length, hazir, yagsiz: liste.length - hazir };
}

function sayi(n) {
  const x = Number(n);
  return Number.isFinite(x) ? x : 0;
}

function bosMu(deger) {
  return deger === null || deger === undefined || deger === "";
}

function satirlar(veri) {
  if (!veri || !Array.isArray(veri.sira)) {
    return [];
  }
  return veri.sira;
}

function birimOf(veri) {
  return veri && veri.ayar && veri.ayar.yag_birimi === "kg" ? "kg" : "litre";
}

/** Satırın kimliği (ad yok; ad yalnız ekranda çözülür): "Sıra 4 · Kod 2963". */
function siraKimligi(s) {
  return "Sıra " + s.sira_no + " · Kod " + s.kod;
}

// ---------------------------------------------------------------- Gösterge: üç üst kart

/** YD19.2: Sıradaki müşterinin satırı: çözülmüş ad (yalnız bu bilgisayarda) ve kilo; ad yoksa sıra no ve kod. */
export function siradakiMetni(veri, adlar = null) {
  const sirada = satirlar(veri).filter((s) => s.durum === "sirada");
  sirada.sort((a, b) => sayi(a.konum) - sayi(b.konum));
  if (!sirada.length) {
    return "";
  }
  const s = sirada[0];
  const ad = adlar && typeof adlar.get === "function" ? adlar.get(s.id) : "";
  const kimlik = ad ? String(ad) : siraKimligi(s);
  return "Sıradaki: " + kimlik + " · " + kg(s.kg);
}

function siraKarti(veri, adlar = null) {
  const o = veri.ozet || {};
  const ayar = veri.ayar || {};
  let bitis = YOK;
  if (ayar.duraklama) {
    bitis = "duraklatıldı";
  } else if (o.biter) {
    bitis = String(o.biter);
  }
  const islenenler = satirlar(veri).filter((s) => s.durum === "isleniyor");
  islenenler.sort((a, b) => sayi(a.baslama) - sayi(b.baslama));
  const siradaVar = satirlar(veri).some((s) => s.durum === "sirada");
  let hat = "Hatta: işlenen yok";
  let hatEk = "";
  if (!islenenler.length && siradaVar) {
    hat = ayar.duraklama ? "Hat boş · sıra duraklatıldı" : "Hat boş · sıradaki başlatılabilir";
  }
  if (islenenler.length) {
    const s = islenenler[0];
    hat = "Hatta: " + siraKimligi(s);
    hatEk = s.tahmini ? "biter ~" + s.tahmini : "";
  }
  return {
    id: "sira",
    etiket: "Sıra & hat durumu",
    deger: sayi(o.bekleyen) + " kişi bekliyor",
    alt: kg(o.bekleyen_kg) + " zeytin · tahmini bitiş: " + bitis,
    rozet: "",
    satir: hat,
    satirAlt: siradakiMetni(veri, adlar),
    satirEk: hatEk,
    baglanti: { href: "#sira", ad: "Canlı sıraya git →" },
  };
}

function sezonRandimanMetni(veri) {
  const ozet = (veri && veri.ozet) || {};
  const kabul = veri && veri.ayar && veri.ayar.kabul ? veri.ayar.kabul : null;
  const ham =
    ozet.sezon_randiman !== undefined && ozet.sezon_randiman !== null
      ? ozet.sezon_randiman
      : kabul && kabul.sezon_randiman !== undefined && kabul.sezon_randiman !== null
        ? kabul.sezon_randiman
        : null;
  const deger = Number(ham);
  const yagsizHam = yagsizNotu(ozet.sezon_yagsiz);
  const yagsiz = yagsizHam ? yagsizHam + " · sezon" : "";
  if (ham === null || !Number.isFinite(deger) || !(deger > 0)) {
    return yagsiz ? "Sezon ortalaması: " + YOK + " (" + yagsiz + ")" : "Sezon ortalaması: " + YOK;
  }
  const metin = deger.toLocaleString("tr-TR", { maximumFractionDigits: 2 });
  return "Sezon ortalaması: " + metin + randimanEki(veri) + (yagsiz ? " (" + yagsiz + ")" : "");
}

/** YD17.4 (P5): Bugün gerçekten depoya giren hak yağı (lt), geri almalar düşülmüş. Teorik sira.hak_yag kullanılmaz. */
export function bugunAlinanHakYagi(veri, stok = null) {
  const gun = veri && veri.gun ? veri.gun : null;
  const gunBaslangic = veri && veri.ayar && veri.ayar.gun_baslangic ? veri.ayar.gun_baslangic : "05:00";
  if (stok && stok.depo && Array.isArray(stok.depo.hareketler)) {
    return gercekHakYagiLt(stok.depo.hareketler, gun, gun, gunBaslangic, stok.depo.tanklar);
  }
  const ayar = veri && veri.ayar ? veri.ayar : null;
  if (ayar && ayar.bugun_hak_yag_lt !== undefined && ayar.bugun_hak_yag_lt !== null) {
    return Math.round(sayi(ayar.bugun_hak_yag_lt) * 100) / 100;
  }
  return null;
}

function uretimKarti(veri, stok = null) {
  const birim = birimOf(veri);
  const t = bugunToplami(veri);
  const yag = t.yag_kg ? yagMiktar(t.yag_kg, birim) : YOK;
  const hesap = randimanGunlerden([t]);
  const ort = hesap.metin ? hesap.metin + randimanEki(veri) : YOK;
  const yagsiz = yagsizNotu(t.yagsiz);
  const satirAlt = yagsiz ? t.islenen + " müşteri · " + yagsiz : t.islenen + " müşteri";
  const hakLt = bugunAlinanHakYagi(veri, stok);
  // YD19.2: kaldırılan Kasa & günlük hareketler kutusundaki hak yağı bilgisi burada her zaman görünür.
  const alt = "Bugün alınan hak yağı: " + (hakLt !== null ? yagMiktar(hakLt, birim) : YOK);
  return {
    id: "uretim",
    etiket: "Üretim & randıman",
    deger: kg(t.islenen_kg) + " zeytin → " + yag + " yağ",
    not: darasizNotu(veri),
    alt,
    rozet: "",
    satir: "Ortalama randıman: " + ort,
    ipucu: randimanAciklamasi(veri),
    satirAlt,
    satirEk: sezonRandimanMetni(veri),
    baglanti: null,
  };
}

/** YD19.4 (B4): kasa okunurken (ya da henüz istenmemişken) yazılan; "okunamadı" yalnız gerçek hatada. */
function okumaBekleniyor(durum) {
  return durum === "yukleniyor" || durum === "bekliyor";
}

function kasaKarti(veri, kasaSatirlari, gunSonuAcik, gunDevri = null, cariHareketler = null, kasaDurum = null) {
  const ayar = veri.ayar || {};
  const defter = Boolean(ayar.kasa_acik && ayar.kasa_gunu);
  const bekleniyor = defter && okumaBekleniyor(kasaDurum);
  let deger = bekleniyor ? YUKLENIYOR : YOK;
  let alt = defter ? (bekleniyor ? "kasa okunuyor" : kasaDurum === "anahtar" ? "fabrika anahtarı gerekli" : "kasa okunamadı") : "kasa defteri kapalı";
  let satir = "Alınan: " + (bekleniyor ? YUKLENIYOR : YOK);
  let satirAlt = "";
  let satirEk = "";
  let devir = "";
  if (Array.isArray(kasaSatirlari)) {
    const t = gunToplami(kasaSatirlari);
    const nakitNet = t.nakitGiris - t.nakitCikis;
    const cekmece = gunDevri && !gunDevri.cozulemedi ? gunDevri.devir + nakitNet : nakitNet;
    deger = "Çekmecedeki nakit: " + tlYaz(cekmece);
    devir = kasaDevirMetni(gunDevri, nakitNet);
    const kartParca = "Kart: " + tlYaz(t.giris.kart) + (t.cikis.kart > 0 ? " (çıkış " + tlYaz(t.cikis.kart) + ")" : "");
    // YD19.2: havale (eski Kasa & günlük hareketler kutusundaki IBAN / Havale) burada her zaman görünür.
    const havaleParca = " · Havale: " + tlYaz(t.giris.havale);
    alt = kartParca + havaleParca;
    const gunOz = gunKazancHesapla({
      gun: veri.gun,
      veri,
      kasaSatirlari,
      cariHareketler,
      bugunMu: true,
    });
    satir = "Alınan: " + tlYaz(gunOz.alinanKurus);
    satirAlt = "Masraf: " + tlYaz(gunOz.masrafKurus);
    satirEk = "Net (alınan − masraf): " + tlYaz(gunOz.netKurus);
  }
  return {
    id: "kasa",
    etiket: "Bugünkü para",
    deger,
    devir,
    alt,
    rozet: gunSonuAcik ? "Gün sonu açık" : "",
    satir,
    satirAlt,
    satirEk,
    baglanti: defter ? { href: "#kasa", ad: "Kasa →" } : null,
  };
}

/**
 * Göstergenin üç üst kartı (sırasıyla sira, uretim, kasa). kasaSatirlari: kasa defterinin bugünkü çözülmüş satırları
 * (önbellekten; yoksa null → "—"). gunSonuAcik: kasaDefteri.gunSonuAcikMi(). gunDevri: kasaDefteri.kasaBugunDevri().
 */
export function v6UstKartlar(veri, kasaSatirlari, gunSonuAcik, gunDevri = null, cariHareketler = null, stok = null, adlar = null, kasaDurum = null) {
  if (!veri || !veri.ozet) {
    return [];
  }
  return [siraKarti(veri, adlar), uretimKarti(veri, stok), kasaKarti(veri, kasaSatirlari, gunSonuAcik, gunDevri, cariHareketler, kasaDurum)];
}

// ---------------------------------------------------------------- YD19.2: patronun ve kâtibin soruları

/**
 * Çekmece tutarının nereden geldiği: "Devir 24.900 + bugün 0" (bugünkü nakit net eksiyse "− bugün 500").
 * gunDevri: kasaDefteri.kasaBugunDevri() (null → önceki kapanış yok; cozulemedi → okunamadı). Yeni hesap yok:
 * çekmece = devir + bugünkü nakit giriş − çıkış (kasa kartıyla aynı).
 */
export function kasaDevirMetni(gunDevri, nakitNetKurus) {
  const net = Math.round(sayi(nakitNetKurus));
  const bugunParca = net < 0 ? "− bugün " + tutarYaz(-net) : "+ bugün " + tutarYaz(net);
  if (gunDevri && !gunDevri.cozulemedi && Number.isSafeInteger(gunDevri.devir)) {
    return "Devir " + tutarYaz(gunDevri.devir) + " " + bugunParca;
  }
  const tekBasina = net < 0 ? "bugün −" + tutarYaz(-net) : "bugün " + tutarYaz(net);
  if (gunDevri && gunDevri.cozulemedi) {
    return "Devir okunamadı · " + tekBasina;
  }
  return "Önceki kapanış yok · " + tekBasina;
}

/**
 * Toplam veresiye satırı. oz: kasa.js kasaVeresiyeOzeti() — Veresiye defteri sayfasının AYNI hesabı
 * (borclular().toplam, borçlu kişi sayısı, okunamayan kayıt sayısı); yüklenmediyse null.
 */
export function veresiyeToplamMetni(oz) {
  if (!oz || !Number.isFinite(Number(oz.toplamKurus))) {
    return null;
  }
  const okunamayan = Math.max(0, Math.floor(sayi(oz.okunamayan)));
  return {
    metin: "Toplam veresiye " + tlYaz(oz.toplamKurus) + " · " + Math.max(0, Math.floor(sayi(oz.kisi))) + " kişi",
    deger: tlYaz(oz.toplamKurus),
    kisi: Math.max(0, Math.floor(sayi(oz.kisi))) + " kişi",
    not: okunamayan > 0 ? okunamayan + " kayıt okunamadı" : "",
  };
}

/** YD19.4 (B4): veresiye toplamı yokken alt satır; "okunamadı" yalnız gerçek hatada. */
function veresiyeBosAlt(cariDurum) {
  if (cariDurum === "hata") {
    return "veresiye defteri okunamadı";
  }
  if (cariDurum === "kapali") {
    return "fabrika anahtarı gerekli";
  }
  return "veresiye defteri okunuyor";
}

/** Teslim bekleyen sayısı: menü rozetiyle AYNI kaynak (panel-menu.rozetSayilari().teslim). */
export function teslimBekleyenSayisi(veri) {
  if (!veri) {
    return 0;
  }
  return rozetSayilari(veri, null).teslim;
}

/**
 * Henüz ödenmeyen: teslim edilmemiş biten işlerin sıkım ücreti. YD19.4 (B1): ozet.odenmeyenHesabi — cariye
 * (veresiyeye) yazılmış iş burada sayılmaz (kalanı "Toplam veresiye"de); iş sayısı yalnız tutara girenleri gösterir.
 * Teslim sayfasındaki "Beklenen sıkım ücreti" aynı hesabı kullanır. Ücret bilinmiyorsa deger "—".
 */
export function henuzOdenmeyen(veri, cariHareketler = null, cariDurum = null) {
  const ayarUcret = veri && veri.ayar ? veri.ayar.ucret_kg : null;
  const liste = satirlar(veri).filter(teslimBekliyor);
  // YD19.4 (B4): cari okunurken tutar yazılmaz (cariye yazılanlar düşülmeden yanlış tutar görünürdü).
  if (!Array.isArray(cariHareketler) && cariDurum === "yukleniyor") {
    return { tl: null, sayi: 0, deger: YUKLENIYOR, alt: "", not: "" };
  }
  const h = odenmeyenHesabi(liste, ayarUcret, cariHareketler);
  return {
    tl: h.tl,
    sayi: h.sayi,
    deger: h.tl === null ? YOK : tlYazi(h.tl),
    alt: "teslim edilmemiş " + h.sayi + " işin sıkım ücreti",
    not: odenmeyenNotu(h),
  };
}

/**
 * Gösterge "bekleyenler" şeridi: teslim bekleyen (#teslim), henüz ödenmeyen, toplam veresiye (kasa açıkken, #cari).
 * Her kalem ayrı satırdır; tutarlar birbirine eklenmez.
 */
export function bekleyenlerSeridi(veri, cariHareketler = null, veresiyeOz = null, cariDurum = null) {
  if (!veri || !veri.ozet) {
    return [];
  }
  const ayar = veri.ayar || {};
  const n = teslimBekleyenSayisi(veri);
  const kalemler = [
    { id: "teslim", metin: "Teslim bekleyen " + n, alt: "", not: "", href: "#teslim", ad: "Teslim bekleyen " + n + " →" },
  ];
  const od = henuzOdenmeyen(veri, cariHareketler, cariDurum);
  kalemler.push({ id: "odenmeyen", metin: "Henüz ödenmeyen " + od.deger, alt: od.alt, not: od.not, href: "", ad: "" });
  if (ayar.kasa_acik) {
    const v = veresiyeToplamMetni(veresiyeOz);
    kalemler.push({
      id: "veresiye",
      metin: v ? v.metin : "Toplam veresiye " + (okumaBekleniyor(cariDurum) ? YUKLENIYOR : YOK),
      alt: v ? "" : veresiyeBosAlt(cariDurum),
      not: v ? v.not : "",
      href: "#cari",
      ad: "Veresiye defteri →",
    });
  }
  return kalemler;
}

/**
 * YD19.4 (C3): Son işlemler altındaki bağlantı. Gerçek işlem listesi "Kim ne yaptı" (#iz) sayfasıdır: iz kaydı açık
 * ve kullanıcının yetkisi varsa "Tüm işlemleri gör →". Yoksa bağlantı oraya gitmez; Kayıtlar gün toplamlarını
 * gösterdiği için adı "Gün toplamları →".
 */
export function islemlerBaglantisi(veri) {
  const ayar = (veri && veri.ayar) || {};
  if (ayar.iz_acik && !yetkiKisitliMi(veri)) {
    return { href: "#iz", ad: "Tüm işlemleri gör →" };
  }
  return { href: "#kayitlar", ad: "Gün toplamları →" };
}

/** Randımanın kısa açıklaması; birim fabrikanın yağ birimine göre (lt ya da kg). */
export function randimanAciklamasi(veri) {
  return "Randıman: 1 " + (birimOf(veri) === "kg" ? "kg" : "lt") + " yağ için kaç kg zeytin";
}

/** Darası (boş araç tartısı) alınmamış bugün biten araç sayısı: kantar.acikTartimlar (Kantar rozetiyle aynı süzgeç). */
export function darasizBitenSayisi(veri) {
  return bugunDarasizSayisi(veri);
}

/** "2 aracın darası bekliyor, kesin değil" ya da "". */
export function darasizNotu(veri) {
  return darasizNotuSayi(darasizBitenSayisi(veri));
}

/** Varsayılan düğmesi olmayan uyarı türleri için gidilecek sayfa (her uyarının kendi düğmesi olsun). */
const UYARI_VARSAYILAN_DUGME = {
  isabet: { href: "#ayarlar", ad: "Ayarlar ve tarife →" },
  takili: { href: "#sira", ad: "Canlı sıraya git →" },
};

/**
 * YD19.2: Göstergenin tek uyarı yeri (üstte). ozet.dikkatUyarilari'nın her maddesi ayrı satır ve KENDİ düğmesiyle:
 * { tur, baslik, metin, dugme: { href, ad } }. Dara uyarısının başlığına kısa açıklama eklenir.
 */
export function v6Uyarilar(veri, anahtarDurumu, simdi) {
  return dikkatUyarilari(veri, anahtarDurumu, simdi).map((u) => {
    let dugme = null;
    if (u.tur === "kantar") {
      dugme = { href: "#kantar", ad: "Darayı onayla →" };
    } else if (u.baglanti) {
      dugme = { href: u.baglanti.href, ad: u.baglanti.ad + " →" };
    } else {
      dugme = UYARI_VARSAYILAN_DUGME[u.tur] || { href: "#sira", ad: "Canlı sıraya git →" };
    }
    const baslik = u.tur === "kantar" ? "Dara (boş araç tartısı) bekleyen araçlar" : u.baslik;
    return { tur: u.tur, baslik, metin: u.metin, dugme };
  });
}

/** YD19.5 (7): telefon özetinin "Çıkan yağ" satırı. İşlenen zeytin var, yağ yok → "Yağ yazılmadı", dünle fark yok. */
export function yagKalemi(t, birim, yagFark) {
  const yagsizIslendi = sayi(t && t.islenen_kg) > 0 && !(sayi(t && t.yag_kg) > 0);
  if (yagsizIslendi) {
    return { id: "yag", etiket: "Çıkan yağ", deger: "Yağ yazılmadı", fark: "", yon: "", alt: "" };
  }
  return {
    id: "yag",
    etiket: "Çıkan yağ",
    deger: t && t.yag_kg ? yagMiktar(t.yag_kg, birim) : YOK,
    fark: yagFark ? yagFark.metin : "",
    yon: yagFark ? yagFark.yon : "",
    alt: "",
  };
}

/**
 * YD17.4 (P3): Patron telefonu (≤ 600 px) Gösterge en üstündeki tek özet kart.
 * 7 kalem: bugünkü zeytin (kg), yağ (lt/kg), randıman (P1), çekmecedeki nakit, kart, veresiye yazılan (P2), masraf.
 * Her birinin yanında dünle fark (↑ / ↓ / dünle aynı).
 */
function farkBicim(bugunVal, dunVal, bicimle, esik = 0) {
  if (bugunVal === null || bugunVal === undefined || dunVal === null || dunVal === undefined) {
    return { metin: "", yon: "" };
  }
  const fark = bugunVal - dunVal;
  if (Math.abs(fark) <= esik) {
    return { metin: "dünle aynı", yon: "ayni" };
  }
  if (fark > 0) {
    return { metin: "↑ " + bicimle(fark), yon: "artis" };
  }
  return { metin: "↓ " + bicimle(-fark), yon: "azalis" };
}

function kasaMasrafKurus(satirlar) {
  if (!Array.isArray(satirlar)) {
    return null;
  }
  let top = 0;
  for (const s of satirlar) {
    if (!s || Number(s.iptal) === 1 || s.cozulemedi) {
      continue;
    }
    if (s.yon === "C" && s.kaynak !== "CARI" && Number.isSafeInteger(s.tutar_kurus) && s.tutar_kurus > 0) {
      top += s.tutar_kurus;
    }
  }
  return top;
}

/**
 * YD17.4 (P4): Tek bir günün kasa defterinden net alınan (nakit+kart+havale, CARI düzeltme düşülmüş) ve masrafı.
 * YALNIZ kasa satırlarından okur: cari TAHSILAT satırları ile çifte sayım asla yapılmaz.
 */
function kasaKazancKurus(satirlar) {
  if (!Array.isArray(satirlar)) {
    return { alinanKurus: null, masrafKurus: null, netKurus: null };
  }
  let giris = 0;
  let cariDuzeltme = 0;
  let masraf = 0;
  for (const s of satirlar) {
    if (!s || Number(s.iptal) === 1 || s.cozulemedi) {
      continue;
    }
    const t = s.tutar_kurus;
    if (!Number.isSafeInteger(t) || t < 0) {
      continue;
    }
    if (s.yon === "G") {
      giris += t;
    } else if (s.yon === "C") {
      if (s.kaynak === "CARI") {
        cariDuzeltme += t;
      } else {
        masraf += t;
      }
    }
  }
  const alinan = giris - cariDuzeltme;
  return {
    alinanKurus: alinan,
    masrafKurus: masraf,
    netKurus: alinan - masraf,
  };
}

/**
 * YD17.4 (P4): Bir günde işlenen sıkım ücreti (kuruş).
 * Her sira_id en çok bir kez sayılır: caride net SIKIM kaydı varsa o (indirim/yağla ödeme dahil),
 * yoksa bugünün canlı biten satırından kg × (satır fiyatı ?? ayar fiyatı). Çifte sayım olmaz.
 */
function gunSikimUcretiKurus({ gun, veri, rapor, cariHareketler, bugunMu, raporBekleniyor = false }) {
  const ayar = (veri && veri.ayar) || {};
  const gunBaslangic = ayar.gun_baslangic || "05:00";
  const ayarFiyat = !bosMu(ayar.ucret_kg) && sayi(ayar.ucret_kg) > 0 ? sayi(ayar.ucret_kg) : null;
  const cariVar = Array.isArray(cariHareketler);
  const siraSikim = new Map();
  let bagimsizSikim = 0;
  if (cariVar && gun) {
    const tersler = new Set();
    for (const h of cariHareketler) {
      if (h && Number(h.silindi) !== 1 && h.ters_id) {
        tersler.add(Number(h.ters_id));
      }
    }
    for (const h of cariHareketler) {
      if (!h || Number(h.silindi) === 1 || h.cozulemedi) {
        continue;
      }
      if (h.id !== undefined && tersler.has(Number(h.id))) {
        continue;
      }
      const hGun = h.gun || (h.zaman !== undefined && h.zaman !== null ? yaghaneGunu(h.zaman, gunBaslangic) : null);
      if (hGun !== gun) {
        continue;
      }
      const tutar = h.tutar_kurus;
      if (!Number.isSafeInteger(tutar) || tutar < 0) {
        continue;
      }
      const kiloDuz = h.tur === "DUZELTME" && Boolean(h.kilo_duzeltme);
      const sikimMi = h.tur === "SIKIM" && h.yon === "B";
      if (!sikimMi && !kiloDuz) {
        continue;
      }
      const ek = kiloDuz ? (h.yon === "B" ? tutar : -tutar) : tutar;
      if (h.sira_id !== null && h.sira_id !== undefined && h.sira_id !== "") {
        const sid = Number(h.sira_id);
        siraSikim.set(sid, (siraSikim.get(sid) || 0) + ek);
      } else {
        bagimsizSikim += ek;
      }
    }
  }
  if (bugunMu && veri) {
    const bitenler = bugunBitenler(veri);
    let toplam = Math.max(0, bagimsizSikim);
    const sayilanSira = new Set();
    let herhangiFiyat = siraSikim.size > 0 || bagimsizSikim > 0 || ayarFiyat !== null;
    for (const s of bitenler) {
      const sid = Number(s.id);
      if (siraSikim.has(sid)) {
        toplam += Math.max(0, siraSikim.get(sid));
        sayilanSira.add(sid);
        continue;
      }
      const fiyat = !bosMu(s.ucret_kg) && sayi(s.ucret_kg) > 0 ? sayi(s.ucret_kg) : ayarFiyat;
      if (fiyat !== null) {
        toplam += Math.round(sayi(s.kg) * fiyat * 100);
        herhangiFiyat = true;
      }
    }
    for (const [sid, val] of siraSikim.entries()) {
      if (!sayilanSira.has(sid) && val > 0) {
        toplam += val;
      }
    }
    return herhangiFiyat ? toplam : null;
  }
  if (cariVar) {
    let toplam = Math.max(0, bagimsizSikim);
    for (const val of siraSikim.values()) {
      if (val > 0) {
        toplam += val;
      }
    }
    if (toplam > 0) {
      return toplam;
    }
  }
  // YD19.4 (B4): rapor henüz gelmediyse geçmiş günün ücreti bilinmiyor; "0 TL" yazılmaz.
  if (raporBekleniyor && !(rapor && Array.isArray(rapor.gunler))) {
    return null;
  }
  const raporGun =
    rapor && Array.isArray(rapor.gunler) && gun
      ? rapor.gunler.find((g) => g && g.gun === gun) || null
      : null;
  if (raporGun && ayarFiyat !== null) {
    return Math.round(sayi(raporGun.islenen_kg) * ayarFiyat * 100);
  }
  return cariVar ? 0 : null;
}

function gunKazancHesapla({ gun, veri, rapor = null, kasaSatirlari = null, cariHareketler = null, bugunMu = false, raporBekleniyor = false }) {
  const gunBaslangic = veri && veri.ayar && veri.ayar.gun_baslangic ? veri.ayar.gun_baslangic : "05:00";
  const sikimUcretiKurus = gunSikimUcretiKurus({ gun, veri, rapor, cariHareketler, bugunMu, raporBekleniyor });
  const kasa = kasaKazancKurus(kasaSatirlari);
  const veresiyeKurus =
    Array.isArray(cariHareketler) && gun
      ? cariDonemOzeti(cariHareketler, gun, gun, gunBaslangic).veresiyeYazilan
      : null;
  return {
    gun,
    sikimUcretiKurus,
    alinanKurus: kasa.alinanKurus,
    veresiyeKurus,
    masrafKurus: kasa.masrafKurus,
    netKurus: kasa.netKurus,
  };
}

function paraYazi(kurus, durum = null) {
  if (kurus === null || kurus === undefined) {
    return okumaBekleniyor(durum) ? YUKLENIYOR : YOK;
  }
  return tlYaz(kurus);
}

/**
 * YD17.4 (P4): Gösterge tek satır özet:
 * "Sıkım ücreti (bugün işlenen) · Alınan (nakit + kart + havale) · Veresiyede kalan · Masraf · Net (alınan − masraf)"
 * yanında dün ve geçen haftanın aynı günü. Aynı para iki kez sayılmaz.
 */
export function bugunKazancOzeti({
  veri,
  rapor = null,
  bugunKasa = null,
  dunKasa = null,
  haftaKasa = null,
  cariHareketler = null,
  durumlar = null,
} = {}) {
  if (!veri || !veri.gun) {
    return null;
  }
  // YD19.4 (B4): durumlar { bugun, dun, hafta (kasa okuma durumu), rapor, cari }; verilmezse eski davranış ("—").
  const dr = durumlar || {};
  const raporBekleniyor = okumaBekleniyor(dr.rapor);
  const gun = veri.gun;
  const dunGun = gunKaydir(gun, -1);
  const haftaGun = gunKaydir(gun, -7);
  const bugun = gunKazancHesapla({ gun, veri, rapor, kasaSatirlari: bugunKasa, cariHareketler, bugunMu: true });
  const dun = gunKazancHesapla({ gun: dunGun, veri, rapor, kasaSatirlari: dunKasa, cariHareketler, bugunMu: false, raporBekleniyor });
  const gecenHafta = gunKazancHesapla({
    gun: haftaGun,
    veri,
    rapor,
    kasaSatirlari: haftaKasa,
    cariHareketler,
    bugunMu: false,
    raporBekleniyor,
  });
  const sikimDurum = okumaBekleniyor(dr.cari) || raporBekleniyor ? "yukleniyor" : null;
  const kalemler = [
    {
      id: "sikim",
      etiket: "Sıkım ücreti (bugün işlenen)",
      deger: paraYazi(bugun.sikimUcretiKurus, dr.cari),
      dun: paraYazi(dun.sikimUcretiKurus, sikimDurum),
      gecenHafta: paraYazi(gecenHafta.sikimUcretiKurus, sikimDurum),
      // YD19.4 (B2): darası alınmamış işin ücreti brüt kiloyla hesaplanır.
      not: darasizNotu(veri),
    },
    {
      id: "alinan",
      etiket: "Alınan (nakit + kart + havale)",
      deger: paraYazi(bugun.alinanKurus, dr.bugun),
      dun: paraYazi(dun.alinanKurus, dr.dun),
      gecenHafta: paraYazi(gecenHafta.alinanKurus, dr.hafta),
    },
    {
      id: "veresiye",
      etiket: "Veresiyede kalan",
      deger: paraYazi(bugun.veresiyeKurus, dr.cari),
      dun: paraYazi(dun.veresiyeKurus, dr.cari),
      gecenHafta: paraYazi(gecenHafta.veresiyeKurus, dr.cari),
    },
    {
      id: "masraf",
      etiket: "Masraf",
      deger: paraYazi(bugun.masrafKurus, dr.bugun),
      dun: paraYazi(dun.masrafKurus, dr.dun),
      gecenHafta: paraYazi(gecenHafta.masrafKurus, dr.hafta),
    },
    {
      id: "net",
      etiket: "Net (alınan − masraf)",
      deger: paraYazi(bugun.netKurus, dr.bugun),
      dun: paraYazi(dun.netKurus, dr.dun),
      gecenHafta: paraYazi(gecenHafta.netKurus, dr.hafta),
    },
  ];
  return { bugun, dun, gecenHafta, kalemler };
}

// YD19.2: artışı patron için iyi olmayan kalemler (randıman = 1 lt yağ için kg zeytin; yüksekse verim düşük).
const ARTISI_KOTU = new Set(["randiman", "veresiye", "masraf"]);

/** Farkın rengi, okun yönüne göre değil patron için anlamına göre: "iyi" | "kotu" | "" (değişmedi ya da fark yok). */
export function farkAnlami(id, yon) {
  if (yon !== "artis" && yon !== "azalis") {
    return "";
  }
  const artti = yon === "artis";
  return artti === ARTISI_KOTU.has(id) ? "kotu" : "iyi";
}

export function patronTelefonOzeti({
  veri,
  rapor = null,
  kasaSatirlari = null,
  gunDevri = null,
  dunKasaSatirlari = null,
  dunKapanis = null,
  cariHareketler = null,
  veresiyeOzeti = null,
  kasaDurum = null,
} = {}) {
  if (!veri || !veri.ozet) {
    return [];
  }
  const birim = birimOf(veri);
  const bugun = veri.gun || null;
  const dun = bugun ? gunKaydir(bugun, -1) : null;
  const gunBaslangic = veri.ayar && veri.ayar.gun_baslangic ? veri.ayar.gun_baslangic : "05:00";

  const t = bugunToplami(veri);
  const bugunRand = randimanGunlerden([t]);
  const dunGun =
    rapor && Array.isArray(rapor.gunler) && dun
      ? rapor.gunler.find((g) => g && g.gun === dun) || null
      : null;
  const dunRand = dunGun ? randimanGunlerden([dunGun]) : null;

  const zeytinFark = farkBicim(t.islenen_kg, dunGun ? sayi(dunGun.islenen_kg) : null, (v) => kg(v), 0.05);
  const yagFark = farkBicim(
    t.yag_kg,
    dunGun ? sayi(dunGun.yag_kg) : null,
    (v) => yagMiktar(Math.round(v * 100) / 100, birim),
    0.05
  );
  const randFark = farkBicim(
    bugunRand.deger,
    dunRand ? dunRand.deger : null,
    (v) => Number(v).toLocaleString("tr-TR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
    0.04
  );

  // YD19.4 (B4): kasa okunurken "—" yerine "Yükleniyor…".
  const kasaBos = okumaBekleniyor(kasaDurum) ? YUKLENIYOR : YOK;
  let nakitDeger = kasaBos;
  let nakitKurus = null;
  let kartDeger = kasaBos;
  let kartKurus = null;
  let masrafDeger = kasaBos;
  let masrafKurus = null;
  let nakitAlt = "";
  if (Array.isArray(kasaSatirlari)) {
    const kt = gunToplami(kasaSatirlari);
    const nakitNet = kt.nakitGiris - kt.nakitCikis;
    nakitKurus = gunDevri && !gunDevri.cozulemedi ? gunDevri.devir + nakitNet : nakitNet;
    nakitDeger = tlYaz(nakitKurus);
    nakitAlt = kasaDevirMetni(gunDevri, nakitNet);
    kartKurus = kt.giris.kart;
    kartDeger = tlYaz(kartKurus);
    masrafKurus = kasaMasrafKurus(kasaSatirlari);
    masrafDeger = tlYaz(masrafKurus);
  }

  // YD19.2: çekmece devri içerir; dünle "↑" artış gibi gösterilmez. Dünkü kapanış (sayılan nakit) varsa yalnız
  // yansız bilgi olarak yazılır; yoksa fark hiç yazılmaz (dünün hareket toplamı devirsiz olduğu için karşılaştırılmaz).
  let dunKapanisKurus = null;
  if (dunKapanis && dun && dunKapanis.gun === dun && !dunKapanis.cozulemedi && Number.isSafeInteger(dunKapanis.sayilan_kurus)) {
    dunKapanisKurus = dunKapanis.sayilan_kurus;
  }
  const dunKartKurus = Array.isArray(dunKasaSatirlari) ? gunToplami(dunKasaSatirlari).giris.kart : null;
  const dunMasrafKurus = kasaMasrafKurus(dunKasaSatirlari);

  let veresiyeDeger = YOK;
  let veresiyeKurus = null;
  let dunVeresiyeKurus = null;
  if (Array.isArray(cariHareketler) && bugun) {
    veresiyeKurus = cariDonemOzeti(cariHareketler, bugun, bugun, gunBaslangic).veresiyeYazilan;
    veresiyeDeger = tlYaz(veresiyeKurus);
    if (dun) {
      dunVeresiyeKurus = cariDonemOzeti(cariHareketler, dun, dun, gunBaslangic).veresiyeYazilan;
    }
  }

  const nakitFark = { metin: dunKapanisKurus !== null && nakitKurus !== null ? "dünkü kapanış " + tlYaz(dunKapanisKurus) : "", yon: "" };
  const kartFark = farkBicim(kartKurus, dunKartKurus, (v) => tlYaz(v), 0);
  const veresiyeFark = farkBicim(veresiyeKurus, dunVeresiyeKurus, (v) => tlYaz(v), 0);
  const masrafFark = farkBicim(masrafKurus, dunMasrafKurus, (v) => tlYaz(v), 0);

  const randAlt = [yagsizNotu(t.yagsiz), randimanAciklamasi(veri).replace(/^Randıman: /, "")].filter(Boolean).join(" · ");
  const kalemler = [
    { id: "zeytin", etiket: "Bugünkü zeytin", deger: kg(t.islenen_kg), fark: zeytinFark.metin, yon: zeytinFark.yon, alt: darasizNotu(veri) },
    // YD19.5 (7): bugün zeytin işlendi ama yağ yazılmadıysa "— dünle aynı" değil "Yağ yazılmadı" (fark yazılmaz).
    yagKalemi(t, birim, yagFark),
    {
      id: "randiman",
      etiket: "Randıman",
      deger: bugunRand.metin ? bugunRand.metin + randimanEki(veri) : YOK,
      fark: randFark.metin,
      yon: randFark.yon,
      alt: randAlt,
    },
    { id: "nakit", etiket: "Çekmecedeki nakit", deger: nakitDeger, fark: nakitFark.metin, yon: nakitFark.yon, alt: nakitAlt },
    { id: "kart", etiket: "Kart", deger: kartDeger, fark: kartFark.metin, yon: kartFark.yon, alt: "" },
    { id: "veresiye", etiket: "Veresiye yazılan", deger: veresiyeDeger, fark: veresiyeFark.metin, yon: veresiyeFark.yon, alt: "" },
    { id: "masraf", etiket: "Masraf", deger: masrafDeger, fark: masrafFark.metin, yon: masrafFark.yon, alt: "" },
  ];
  if (veri.ayar && veri.ayar.kasa_acik) {
    const v = veresiyeToplamMetni(veresiyeOzeti);
    kalemler.push({
      id: "toplam-veresiye",
      etiket: "Toplam veresiye",
      deger: v ? v.deger : YOK,
      fark: "",
      yon: "",
      alt: v ? [v.kisi, v.not].filter(Boolean).join(" · ") : "",
    });
  }
  return kalemler;
}

/** Kasa kartının alt satırı: nakit / kart / havale girişleri ve bugün alınan gerçek hak yağı; kasa yoksa null. */
export function kasaSekilOzeti(kasaSatirlari, bugunHakLt = null, birim = "litre") {
  if (!Array.isArray(kasaSatirlari)) {
    return null;
  }
  const t = gunToplami(kasaSatirlari);
  const hakMetin = bugunHakLt !== null && bugunHakLt !== undefined ? yagMiktar(bugunHakLt, birim) : YOK;
  return [
    "Nakit: " + tlYaz(t.giris.nakit),
    "Kart: " + tlYaz(t.giris.kart),
    "IBAN / Havale: " + tlYaz(t.giris.havale),
    "Bugün alınan hak yağı: " + hakMetin,
  ];
}

// ---------------------------------------------------------------- Gösterge: dikkat şeridi

/**
 * Dikkat şeridi: ozet.js'teki uyarılar tek satırda ("Başlık: metin" • …). dugme: ilk bağlantılı uyarının adresi
 * (kantar uyarısı varsa "Darayı onayla →"). Uyarı yoksa null (şerit görünmez).
 */
export function dikkatSeridi(veri, anahtarDurumu, simdi) {
  const uyarilar = dikkatUyarilari(veri, anahtarDurumu, simdi);
  if (!uyarilar.length) {
    return null;
  }
  const maddeler = uyarilar.map((u) => u.baslik + ": " + u.metin);
  const kantar = uyarilar.find((u) => u.tur === "kantar");
  let dugme = null;
  if (kantar) {
    dugme = { href: "#kantar", ad: "Darayı onayla →" };
  } else {
    const ilk = uyarilar.find((u) => u.baglanti);
    if (ilk) {
      dugme = { href: ilk.baglanti.href, ad: ilk.baglanti.ad + " →" };
    }
  }
  return { maddeler, sayi: uyarilar.length, dugme };
}

// ---------------------------------------------------------------- Gösterge: randıman noktaları

/** "4,8" → 4.8 (randiman() çıktısı); boş → null. */
export function randimanSayisi(metin) {
  if (bosMu(metin)) {
    return null;
  }
  const x = Number(String(metin).replace(/\./g, "").replace(",", "."));
  return Number.isFinite(x) && x > 0 ? x : null;
}

/**
 * Haftalık serinin (ozet.haftalikSeri) günlük randımanları için nokta yükseklikleri: en büyük randıman 100,
 * öteki günler orantılı, %5'lik basamakla (CSS sınıfı v6-r-<basamak>). Randımanı olmayan gün basamak null.
 */
export function randimanNoktalari(seri) {
  if (!seri || !Array.isArray(seri.gunler)) {
    return [];
  }
  const degerler = seri.gunler.map((g) => randimanSayisi(g.randiman));
  const enCok = Math.max(0, ...degerler.filter((x) => x !== null));
  return seri.gunler.map((g, i) => {
    const r = degerler[i];
    return {
      gun: g.gun,
      etiket: g.etiket,
      randiman: g.randiman || "",
      bugun: Boolean(g.bugun),
      basamak: r === null || enCok <= 0 ? null : besBasamak((r / enCok) * 100),
    };
  });
}

// ---------------------------------------------------------------- Yeni müşteri: önizleme

/**
 * Net zeytin önizlemesi. Kantar alanları doluysa kantar.js → netKiloHesapla (aynı kural); değilse "Kilo" alanı.
 * Dönen: { kg, gecici, brut, dara, metin, hata } (kg null → gösterilecek net yok).
 */
export function netOnizleme(alanlar) {
  const a = alanlar || {};
  const bos = { kg: null, gecici: false, brut: null, dara: null, metin: "", hata: "" };
  if (!bosMu(a.brut)) {
    const sonuc = netKiloHesapla({ brut: a.brut, dara: a.dara || null, tahminiDara: a.tahminiDara || null });
    if (sonuc.hata) {
      return { ...bos, hata: sonuc.hata };
    }
    const brut = sayiOku(a.brut);
    const daraMetin = !bosMu(a.dara) ? a.dara : a.tahminiDara;
    const dara = bosMu(daraMetin) ? null : sayiOku(daraMetin);
    let metin = "(" + kg(brut) + " brüt";
    if (dara !== null) {
      metin += " − " + kg(dara) + (bosMu(a.dara) ? " yaklaşık boş araç" : " dara");
    }
    metin += ")";
    return { kg: sonuc.kg, gecici: Boolean(sonuc.gecici), brut, dara, metin, hata: "" };
  }
  if (!bosMu(a.kg)) {
    const k = sayiOku(a.kg);
    if (k === null || k <= 0) {
      return bos;
    }
    return { ...bos, kg: k, metin: "(elle girilen kilo)" };
  }
  return bos;
}

/**
 * Verilecek sıra önizlemesi: bugünkü en büyük sıra no + 1 (sunucu yazınca kesinleşir; kod sunucuda üretildiği için
 * önizlenmez). sonTahmini: kuyruğun bitiş tahmini (yeni müşteri bundan sonra başlar); duraklamada boş.
 */
export function siraOnizleme(veri) {
  let enBuyuk = 0;
  for (const s of satirlar(veri)) {
    enBuyuk = Math.max(enBuyuk, sayi(s.sira_no));
  }
  const ayar = (veri && veri.ayar) || {};
  const o = (veri && veri.ozet) || {};
  return {
    no: enBuyuk + 1,
    sonTahmini: !ayar.duraklama && o.biter ? "~" + o.biter : "",
  };
}

/** Yeni müşteri sayfasının altındaki "Bugünkü sıra özeti" satırı. */
export function siraOzetiMetni(veri) {
  if (!veri || !veri.ozet) {
    return YOK;
  }
  const o = veri.ozet;
  let metin = sayi(o.bekleyen) + " kişi bekliyor (" + kg(o.bekleyen_kg) + ")";
  const sirada = satirlar(veri).filter((s) => s.durum === "sirada");
  sirada.sort((a, b) => sayi(a.konum) - sayi(b.konum));
  if (sirada.length) {
    metin += " · Sıradaki: #" + sirada[0].sira_no + " Kod " + sirada[0].kod;
  }
  return metin;
}

// ---------------------------------------------------------------- Teslim ve Bitenler: özet kartları

/**
 * Teslim sayfasının üç kartı: teslim bekleyen kişi, teslim edilecek yağ, beklenen sıkım ücreti.
 * YD17.2 (C12): yağı henüz yazılmamış satırlar da ayar TL/kg ile dahil edilir; ödenen satırlar düşülür.
 */
export function teslimOzeti(veri, cariHareketler = null, cariDurum = null) {
  // YD19.5 (6): /gun gelmeden "0 kişi" ve "teslim bekleyen yok" yazılmaz.
  if (!veri) {
    return [
      { id: "teslim-kisi", etiket: "Teslim bekleyen", deger: YUKLENIYOR, alt: "" },
      { id: "teslim-yag", etiket: "Teslim edilecek yağ", deger: YUKLENIYOR, alt: "" },
      { id: "teslim-ucret", etiket: "Beklenen sıkım ücreti", deger: YUKLENIYOR, alt: "" },
    ];
  }
  const birim = birimOf(veri);
  const ayarUcret = veri && veri.ayar ? veri.ayar.ucret_kg : null;
  const bugun = veri && veri.gun ? veri.gun : null;
  const liste = satirlar(veri).filter(teslimBekliyor);
  // YD19.3: gün bitiş günüdür (dün gelip bugün biten bugünküler arasında; tarih bitiş günü).
  const baslangic = veri && veri.ayar && veri.ayar.gun_baslangic ? veri.ayar.gun_baslangic : "05:00";
  const gunOf = (s) => bitisGunu(s, baslangic);
  const bugunMu = (s) => !bugun || !gunOf(s) || gunOf(s) === bugun;
  liste.sort((a, b) => {
    const ab = bugunMu(a);
    const bb = bugunMu(b);
    if (ab !== bb) {
      return ab ? -1 : 1;
    }
    if (!ab && !bb && gunOf(a) !== gunOf(b)) {
      return String(gunOf(b) || "").localeCompare(String(gunOf(a) || ""));
    }
    return sayi(a.sira_no) - sayi(b.sira_no);
  });
  const hesap = randimanHesapla(liste);
  const yag = hesap.yag;
  const toplamKg = hesap.toplamKg;
  const yagsiz = yagsizNotu(hesap.yagsiz);
  // YD19.4 (B1): "Henüz ödenmeyen" ile aynı hesap ve sayı (cariye yazılmış iş sayılmaz).
  const od = odenmeyenHesabi(liste, ayarUcret, cariHareketler);
  const ucretBekleniyor = !Array.isArray(cariHareketler) && cariDurum === "yukleniyor";
  const ucret = od.tl;
  const ucretAlt = ucretBekleniyor ? "" : [od.tl === null ? "" : od.sayi + " işin sıkım ücreti", odenmeyenNotu(od)].filter(Boolean).join(" · ");
  let ilk = "teslim bekleyen yok";
  if (liste.length) {
    const s0 = liste[0];
    const eskiTarih = !bugunMu(s0) ? kisaGunTarih(gunOf(s0)) : "";
    ilk = siraKimligi(s0) + (eskiTarih ? " · " + eskiTarih : "") + (liste.length > 1 ? " · +" + (liste.length - 1) + " kişi" : "");
  }
  const yagAltParca = [];
  if (hesap.metin) {
    yagAltParca.push("Randıman: " + hesap.metin + randimanEki(veri));
  }
  yagAltParca.push(kg(toplamKg) + " zeytin");
  if (yagsiz) {
    yagAltParca.push(yagsiz);
  }
  return [
    { id: "teslim-kisi", etiket: "Teslim bekleyen", deger: liste.length + " kişi", alt: ilk },
    {
      id: "teslim-yag",
      etiket: "Teslim edilecek yağ",
      deger: yag ? yagMiktar(Math.round(yag * 100) / 100, birim) : YOK,
      alt: yagAltParca.join(" · "),
    },
    { id: "teslim-ucret", etiket: "Beklenen sıkım ücreti", deger: ucretBekleniyor ? YUKLENIYOR : ucret === null ? YOK : tlYazi(ucret), alt: ucretAlt },
  ];
}

/**
 * Bitenler sayfasının dört kartı. Kapanan tahsilat: kasa defterinin bugünkü CARI kaynaklı girişleri.
 * Hak yağı (P5): teorik sira.hak_yag değil, gerçek stok_hareket hak yağı girişleri (geri almalar düşülmüş).
 */
export function bitenlerOzeti(veri, kasaSatirlari, kasaDurum = null, stok = null) {
  // YD19.5 (6): /gun gelmeden "0 kişi" yazılmaz (Teslim'deki sorunun aynısı).
  if (!veri) {
    return [
      { id: "biten-kisi", etiket: "Tamamlanan müşteri", deger: YUKLENIYOR, alt: "" },
      { id: "biten-yag", etiket: "Toplam işlenen & yağ", deger: YUKLENIYOR, alt: "" },
      { id: "biten-tahsilat", etiket: "Kapanan tahsilat", deger: YUKLENIYOR, alt: "" },
      { id: "biten-hak", etiket: "Hak yağı / emanet", deger: YUKLENIYOR, alt: "" },
    ];
  }
  const birim = birimOf(veri);
  const bitenler = bugunBitenler(veri);
  const teslimEdilen = bitenler.filter((s) => s.teslim).length;
  const t = bugunToplami(veri);
  const gercekHak = bugunAlinanHakYagi(veri, stok);
  let tahsilat = YOK;
  let tahsilatAlt = "kasa defteri kapalı ya da okunamadı";
  if (Array.isArray(kasaSatirlari)) {
    const cari = kasaSatirlari.filter((s) => s && s.kaynak === "CARI" && s.yon === "G");
    tahsilat = tlYaz(gunToplami(cari).giris.toplam);
    tahsilatAlt = "bugün kasaya giren tahsilat";
  } else if (kasaDurum === "yukleniyor" || kasaDurum === "bekliyor") {
    tahsilat = "Yükleniyor…";
    tahsilatAlt = "kasa okunuyor";
  } else if (kasaDurum === "kapali") {
    tahsilatAlt = "kasa defteri kapalı";
  } else if (kasaDurum === "anahtar") {
    tahsilatAlt = "fabrika parolası gerekli";
  } else if (kasaDurum === "hata") {
    tahsilatAlt = "kasa okunamadı";
  }
  const tRand = randimanGunlerden([t]);
  const tYagsiz = yagsizNotu(t.yagsiz);
  // YD19.5 (2): bugün biten darasız iş varsa "N aracın darası bekliyor, kesin değil".
  const bitenAlt = ["Ort. randıman: " + (tRand.metin ? tRand.metin + randimanEki(veri) : YOK), tYagsiz, darasizNotu(veri)].filter(Boolean).join(" · ");
  const emanetMetin = stok && stok.depo ? yagMiktar(stok.depo.emanet_toplam_lt, birim) : YOK;
  return [
    { id: "biten-kisi", etiket: "Tamamlanan müşteri", deger: teslimEdilen + " kişi", alt: "teslimi yapılan · " + bitenler.length + " biten" },
    {
      id: "biten-yag",
      etiket: "Toplam işlenen & yağ",
      deger: kg(t.islenen_kg) + " → " + (t.yag_kg ? yagMiktar(t.yag_kg, birim) : YOK),
      alt: bitenAlt,
    },
    { id: "biten-tahsilat", etiket: "Kapanan tahsilat", deger: tahsilat, alt: tahsilatAlt },
    {
      id: "biten-hak",
      etiket: "Hak yağı / emanet",
      deger: gercekHak !== null ? yagMiktar(gercekHak, birim) : YOK,
      alt: "alınan hak yağı · emanet: " + emanetMetin,
    },
  ];
}

/** Bitenler süzgecinin geçerli değeri (bilinmeyen → ""). */
export function suzgecDegeri(deger) {
  const d = String(deger || "");
  return BITENLER_SUZGECLERI.some((s) => s.deger === d) ? d : "";
}

// ---------------------------------------------------------------- TV (yalnız ?gorunum=yeni)

/** TV görünümü: ?gorunum=yeni|eski > kayıtlı "zd_gorunum" > eski. Varsayılan bugünkü TV. */
export function tvGorunumu(arama, kayitli) {
  let deger = null;
  try {
    deger = new URLSearchParams(String(arama || "")).get("gorunum");
  } catch {
    deger = null;
  }
  if (deger === "yeni" || deger === "eski") {
    return { secim: deger, kaydet: true };
  }
  return { secim: kayitli === "yeni" ? "yeni" : "eski", kaydet: false };
}

/** TV kahramanının ilerlemesi: tv.js'teki "son giren" kuralıyla (en yeni başlama) işlenen satır; yoksa null. */
export function tvIlerleme(veri, simdi) {
  const islenenler = satirlar(veri).filter((s) => s.durum === "isleniyor");
  if (!islenenler.length) {
    return null;
  }
  let son = null;
  for (const s of islenenler) {
    if (!son || sayi(s.baslama) >= sayi(son.baslama)) {
      son = s;
    }
  }
  const kapasite = veri.ayar ? veri.ayar.kapasite_kg_saat : null;
  const yuzde = ilerlemeYuzdesi(son, kapasite, simdi);
  return { yuzde, basamak: besBasamak(yuzde), tahmini: son.tahmini ? "~" + son.tahmini : "" };
}

/** TV bilgilendirme paneli: tarife (ayar), bugün tamamlanan, hat durumu. İsim yok. */
export function tvBilgi(veri) {
  const ayar = (veri && veri.ayar) || {};
  const ucret = sayi(ayar.ucret_kg);
  const hak = sayi(ayar.hak_orani);
  let tarife = YOK;
  if (ucret > 0) {
    tarife = ucret.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " TL / kg";
  }
  if (hak > 0) {
    const hakYazi = "%" + hak.toLocaleString("tr-TR", { maximumFractionDigits: 2 }) + " hak yağı";
    tarife = ucret > 0 ? tarife + " (veya " + hakYazi + ")" : hakYazi;
  }
  const t = bugunToplami(veri);
  return {
    tarife,
    tamamlanan: t.islenen + " üretici · " + kg(t.islenen_kg) + " zeytin",
    hatAktif: !ayar.duraklama,
  };
}
