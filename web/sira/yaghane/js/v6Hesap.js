// YD5 — yeni panel düzeni (v6): saf hesaplar. DOM'a dokunmaz; tarayıcıda v6Kabuk/v6Gosterge/v6Gunluk/tvV6,
// Node'da tests/sira_web/v6.mjs kullanır. Yeni iş kuralı ya da para hesabı yoktur: değerler mevcut yardımcılardan
// (ozet.js, ortak.js, kantar.js, kasaHesap.js) gelir; burada yalnız ekrana yazılacak biçime getirilir.
// Veri yoksa değer "—" olur (uç uydurulmaz).
import { teslimBekliyor } from "./panel-menu.js";
import { beklenenUcret, besBasamak, bugunBitenler, bugunToplami, dikkatUyarilari, ilerlemeYuzdesi, kisaGunTarih, randimanEki, satirBeklenenUcret, siraCariHaritasi } from "./ozet.js";
import { kg, randimanGunlerden, randimanHesapla, sikimUcreti, tlYazi, yagMiktar, yagsizNotu } from "./ortak.js";
import { netKiloHesapla, sayiOku } from "./kantar.js";
import { gunToplami } from "./kasaHesap.js";
import { cariDonemOzeti, gunKaydir } from "./raporHesap.js";
import { tlYaz } from "./cari.js";

/** Veri olmayan alanın yazısı. */
export const YOK = "—";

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

function siraKarti(veri) {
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
  let hat = "Hatta: işlenen yok";
  let hatEk = "";
  if (islenenler.length) {
    const s = islenenler[0];
    hat = "Hatta: " + siraKimligi(s);
    hatEk = s.tahmini ? "~" + s.tahmini : "";
  }
  return {
    id: "sira",
    etiket: "Sıra & hat durumu",
    deger: sayi(o.bekleyen) + " kişi bekliyor",
    alt: kg(o.bekleyen_kg) + " zeytin · tahmini bitiş: " + bitis,
    rozet: "",
    satir: hat,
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
  const yagsiz = yagsizNotu(ozet.sezon_yagsiz);
  if (ham === null || !Number.isFinite(deger) || !(deger > 0)) {
    return yagsiz ? "Sezon ortalaması: " + YOK + " (" + yagsiz + ")" : "Sezon ortalaması: " + YOK;
  }
  const metin = deger.toLocaleString("tr-TR", { maximumFractionDigits: 2 });
  return "Sezon ortalaması: " + metin + randimanEki(veri) + (yagsiz ? " (" + yagsiz + ")" : "");
}

function uretimKarti(veri) {
  const birim = birimOf(veri);
  const t = bugunToplami(veri);
  const yag = t.yag_kg ? yagMiktar(t.yag_kg, birim) : YOK;
  const hesap = randimanGunlerden([t]);
  const ort = hesap.metin ? hesap.metin + randimanEki(veri) : YOK;
  const yagsiz = yagsizNotu(t.yagsiz);
  const satirAlt = yagsiz ? t.islenen + " müşteri · " + yagsiz : t.islenen + " müşteri";
  return {
    id: "uretim",
    etiket: "Üretim & randıman",
    deger: kg(t.islenen_kg) + " zeytin → " + yag + " yağ",
    alt: "",
    rozet: "",
    satir: "Ortalama randıman: " + ort,
    satirAlt,
    satirEk: sezonRandimanMetni(veri),
    baglanti: null,
  };
}

function kasaKarti(veri, kasaSatirlari, gunSonuAcik, gunDevri = null, cariHareketler = null) {
  const ayar = veri.ayar || {};
  const defter = Boolean(ayar.kasa_acik && ayar.kasa_gunu);
  let deger = YOK;
  let alt = defter ? "kasa okunamadı" : "kasa defteri kapalı";
  let satirEk = "";
  if (Array.isArray(kasaSatirlari)) {
    const t = gunToplami(kasaSatirlari);
    const nakitNet = t.nakitGiris - t.nakitCikis;
    const cekmece = gunDevri && !gunDevri.cozulemedi ? gunDevri.devir + nakitNet : nakitNet;
    deger = "Çekmecedeki nakit: " + tlYaz(cekmece);
    const kartParca = "Kart: " + tlYaz(t.giris.kart) + (t.cikis.kart > 0 ? " (çıkış " + tlYaz(t.cikis.kart) + ")" : "");
    const havaleParca = t.giris.havale > 0 || t.cikis.havale > 0 ? " · Havale: " + tlYaz(t.giris.havale) : "";
    alt = kartParca + havaleParca;
    satirEk = "Bugün giren − çıkan (kart dahil): " + tlYaz(t.net);
  }
  const ucret = beklenenUcret(veri, cariHareketler);
  let satir = "Beklenen sıkım ücreti: " + YOK;
  let satirAlt = "";
  if (ucret !== null) {
    satir = "Beklenen sıkım ücreti: " + tlYazi(ucret);
    satirAlt = Number(ayar.ucret_kg).toLocaleString("tr-TR", { maximumFractionDigits: 2 }) + " TL/kg · işlenen";
  }
  return {
    id: "kasa",
    etiket: "Bugünkü para",
    deger,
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
export function v6UstKartlar(veri, kasaSatirlari, gunSonuAcik, gunDevri = null, cariHareketler = null) {
  if (!veri || !veri.ozet) {
    return [];
  }
  return [siraKarti(veri), uretimKarti(veri), kasaKarti(veri, kasaSatirlari, gunSonuAcik, gunDevri, cariHareketler)];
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

export function patronTelefonOzeti({
  veri,
  rapor = null,
  kasaSatirlari = null,
  gunDevri = null,
  dunKasaSatirlari = null,
  dunKapanis = null,
  cariHareketler = null,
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

  let nakitDeger = YOK;
  let nakitKurus = null;
  let kartDeger = YOK;
  let kartKurus = null;
  let masrafDeger = YOK;
  let masrafKurus = null;
  if (Array.isArray(kasaSatirlari)) {
    const kt = gunToplami(kasaSatirlari);
    const nakitNet = kt.nakitGiris - kt.nakitCikis;
    nakitKurus = gunDevri && !gunDevri.cozulemedi ? gunDevri.devir + nakitNet : nakitNet;
    nakitDeger = tlYaz(nakitKurus);
    kartKurus = kt.giris.kart;
    kartDeger = tlYaz(kartKurus);
    masrafKurus = kasaMasrafKurus(kasaSatirlari);
    masrafDeger = tlYaz(masrafKurus);
  }

  let dunNakitKurus = null;
  if (dunKapanis && dun && dunKapanis.gun === dun && !dunKapanis.cozulemedi && Number.isSafeInteger(dunKapanis.sayilan_kurus)) {
    dunNakitKurus = dunKapanis.sayilan_kurus;
  } else if (Array.isArray(dunKasaSatirlari)) {
    const dt = gunToplami(dunKasaSatirlari);
    dunNakitKurus = dt.nakitGiris - dt.nakitCikis;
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

  const nakitFark = farkBicim(nakitKurus, dunNakitKurus, (v) => tlYaz(v), 0);
  const kartFark = farkBicim(kartKurus, dunKartKurus, (v) => tlYaz(v), 0);
  const veresiyeFark = farkBicim(veresiyeKurus, dunVeresiyeKurus, (v) => tlYaz(v), 0);
  const masrafFark = farkBicim(masrafKurus, dunMasrafKurus, (v) => tlYaz(v), 0);

  return [
    { id: "zeytin", etiket: "Bugünkü zeytin", deger: kg(t.islenen_kg), fark: zeytinFark.metin, yon: zeytinFark.yon, alt: "" },
    {
      id: "yag",
      etiket: "Çıkan yağ",
      deger: t.yag_kg ? yagMiktar(t.yag_kg, birim) : YOK,
      fark: yagFark.metin,
      yon: yagFark.yon,
      alt: "",
    },
    {
      id: "randiman",
      etiket: "Randıman",
      deger: bugunRand.metin ? bugunRand.metin + randimanEki(veri) : YOK,
      fark: randFark.metin,
      yon: randFark.yon,
      alt: yagsizNotu(t.yagsiz),
    },
    { id: "nakit", etiket: "Çekmecedeki nakit", deger: nakitDeger, fark: nakitFark.metin, yon: nakitFark.yon, alt: "" },
    { id: "kart", etiket: "Kart", deger: kartDeger, fark: kartFark.metin, yon: kartFark.yon, alt: "" },
    { id: "veresiye", etiket: "Veresiye yazılan", deger: veresiyeDeger, fark: veresiyeFark.metin, yon: veresiyeFark.yon, alt: "" },
    { id: "masraf", etiket: "Masraf", deger: masrafDeger, fark: masrafFark.metin, yon: masrafFark.yon, alt: "" },
  ];
}

/** Kasa kartının alt satırı: nakit / kart / havale girişleri (kuruş → TL); kasa yoksa null. */
export function kasaSekilOzeti(kasaSatirlari) {
  if (!Array.isArray(kasaSatirlari)) {
    return null;
  }
  const t = gunToplami(kasaSatirlari);
  return [
    "Nakit: " + tlYaz(t.giris.nakit),
    "Kart: " + tlYaz(t.giris.kart),
    "IBAN / Havale: " + tlYaz(t.giris.havale),
    "Hak yağı kesintisi: " + YOK,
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

function ucretToplami(liste, ayarUcret, cariHareketler) {
  const harita = siraCariHaritasi(cariHareketler);
  let toplam = 0;
  let bulundu = false;
  for (const s of liste) {
    const u = satirBeklenenUcret(s, ayarUcret, harita);
    if (u !== null && u !== undefined) {
      toplam += sayi(u);
      bulundu = true;
    }
  }
  return bulundu ? Math.round(toplam * 100) / 100 : null;
}

/**
 * Teslim sayfasının üç kartı: teslim bekleyen kişi, teslim edilecek yağ, beklenen sıkım ücreti.
 * YD17.2 (C12): yağı henüz yazılmamış satırlar da ayar TL/kg ile dahil edilir; ödenen satırlar düşülür.
 */
export function teslimOzeti(veri, cariHareketler = null) {
  const birim = birimOf(veri);
  const ayarUcret = veri && veri.ayar ? veri.ayar.ucret_kg : null;
  const bugun = veri && veri.gun ? veri.gun : null;
  const liste = satirlar(veri).filter(teslimBekliyor);
  const bugunMu = (s) => !bugun || !s.gun || s.gun === bugun;
  liste.sort((a, b) => {
    const ab = bugunMu(a);
    const bb = bugunMu(b);
    if (ab !== bb) {
      return ab ? -1 : 1;
    }
    if (!ab && !bb && a.gun !== b.gun) {
      return String(b.gun || "").localeCompare(String(a.gun || ""));
    }
    return sayi(a.sira_no) - sayi(b.sira_no);
  });
  const hesap = randimanHesapla(liste);
  const yag = hesap.yag;
  const toplamKg = hesap.toplamKg;
  const yagsiz = yagsizNotu(hesap.yagsiz);
  const ucret = ucretToplami(liste, ayarUcret, cariHareketler);
  let ilk = "teslim bekleyen yok";
  if (liste.length) {
    const s0 = liste[0];
    const eskiTarih = !bugunMu(s0) ? kisaGunTarih(s0.gun) : "";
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
    { id: "teslim-ucret", etiket: "Beklenen sıkım ücreti", deger: ucret === null ? YOK : tlYazi(ucret), alt: "" },
  ];
}

/**
 * Bitenler sayfasının dört kartı. Kapanan tahsilat: kasa defterinin bugünkü CARI kaynaklı girişleri (önbellekten;
 * yoksa "—"). Emanet verisi /gun'da yok → "—".
 */
export function bitenlerOzeti(veri, kasaSatirlari, kasaDurum = null) {
  const birim = birimOf(veri);
  const bitenler = bugunBitenler(veri);
  const teslimEdilen = bitenler.filter((s) => s.teslim).length;
  const t = bugunToplami(veri);
  let hak = 0;
  for (const s of bitenler) {
    hak += sayi(s.hak_yag);
  }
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
  const bitenAlt = "Ort. randıman: " + (tRand.metin ? tRand.metin + randimanEki(veri) : YOK) + (tYagsiz ? " · " + tYagsiz : "");
  return [
    { id: "biten-kisi", etiket: "Tamamlanan müşteri", deger: teslimEdilen + " kişi", alt: "teslimi yapılan · " + bitenler.length + " biten" },
    {
      id: "biten-yag",
      etiket: "Toplam işlenen & yağ",
      deger: kg(t.islenen_kg) + " → " + (t.yag_kg ? yagMiktar(t.yag_kg, birim) : YOK),
      alt: bitenAlt,
    },
    { id: "biten-tahsilat", etiket: "Kapanan tahsilat", deger: tahsilat, alt: tahsilatAlt },
    { id: "biten-hak", etiket: "Hak yağı / emanet", deger: yagMiktar(Math.round(hak * 100) / 100, birim), alt: "hak yağı · emanet: " + YOK },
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
