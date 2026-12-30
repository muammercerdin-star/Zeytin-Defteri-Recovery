import { satirKg } from "./ortak.js";
// Gösterge paneli (T2): günün tek bakışlık özeti. SAF hesaplar; DOM yok, istek yok.
// Bütün sayılar ofis.js'in zaten çektiği /api/yaghane/gun cevabından (ve haftalık grafik için Kayıtlar'ın
// /api/yaghane/rapor cevabından) gelir. Biçimler ortak.js'teki yardımcılarla yazılır: Canlı sıra ve Kayıtlar
// ekranındaki sayıyla birebir aynı çıksın diye hiçbir hesap burada yeniden yazılmaz.
import { teslimBekliyor } from "./panel-menu.js";
import { acikTartimlar } from "./kantar.js";
import { daraBekleyenKabuller } from "./kabulHesap.js";
import { aralikHesapla } from "./rapor.js";
import { gunKaydir, yaghaneGunu } from "./raporHesap.js";
import { bitisGunu, gununBiteni, veriBaslangic } from "./gunHesap.js";
import { TAKILI_EN_AZ_DK, beklenenDakika, darasizNotuSayi, kg, randimanGunlerden, randimanHesapla, saat, takiliDakika, tlYazi, yagMiktar, yagsizNotu } from "./ortak.js";
import { smsDikkatUyarilari } from "./smsHesap.js";

/** Dikkat kartı: tahmin isabeti en az bu kadar işlemde ölçülmüş olmalı (azında ortalama gürültüdür). */
export const ISABET_EN_AZ_N = 10;
/** Dikkat kartı: ortalama mutlak sapma bu kadar dakikayı geçerse "Tahminler tutmuyor". */
export const ISABET_ESIK_DK = 45;
/** Ölçülen hız ve sapma uyarısı için en az bu kadar bugün bitmiş sıra ve 2 saat işleme süresi gerekir (YD17.4 P7a). */
export const HIZ_EN_AZ_SIRA = 5;
export const HIZ_EN_AZ_MS = 2 * 60 * 60 * 1000;
/** Ölçülen hız ayardan bu orandan fazla farklıysa Ayarlar bağlantısı önerilir (0,5 = %50). */
export const HIZ_FARK_ORANI = 0.5;
/** Son işlemler kartında en çok bu kadar satır. */
export const SON_ISLEM_EN_COK = 8;
/** Hat durumunda sıradaki en çok bu kadar kişi. */
export const SIRADAKI_EN_COK = 3;

const SAAT_MS = 60 * 60 * 1000;
const GUN_MS = 24 * SAAT_MS;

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

/** Randıman birimi: Bitenler'deki sonucOzeti ile aynı ("kg/lt" ya da "kg/kg"). */
function randimanBirimi(birim) {
  return birim === "kg" ? " kg/kg" : " kg/lt";
}

/** Randıman eki fabrikanın yağ birimiyle (" kg/lt" ya da " kg/kg"). */
export function randimanEki(veri) {
  return randimanBirimi(birimOf(veri));
}

/**
 * Bugün (yağhane günü) bitmiş satırlar: sunucunun islenen_kg toplamıyla aynı süzgeç.
 * YD19.3: bitiş gününe göre (gunHesap.bitisGunu; bitis yoksa sira.gun) — dün gelip bugün biten bugündedir.
 */
export function bugunBitenler(veri) {
  const gun = veri ? veri.gun : null;
  const baslangic = veriBaslangic(veri);
  return satirlar(veri).filter((s) => gununBiteni(s, gun, baslangic));
}

/**
 * YD17.2 (C6): Bitenleri bugünküler ve önceki günler olarak ayırır (tarih bilgisi olmayan bugüne düşer).
 * YD19.3: grup bitiş gününe göredir (iptal ve bitişi olmayan satırda geliş günü).
 */
export function bitenleriGrupla(bitenler, bugun, baslangic = "05:00") {
  const bugunkuler = [];
  const oncekiler = [];
  for (const s of Array.isArray(bitenler) ? bitenler : []) {
    if (!s) {
      continue;
    }
    const gun = bitisGunu(s, baslangic);
    if (bugun && gun && gun !== bugun) {
      oncekiler.push(s);
    } else {
      bugunkuler.push(s);
    }
  }
  return { bugunkuler, oncekiler };
}

/**
 * YD19.3: Bitenler satırının tarih yazıları. Saatin yanındaki tarih kendi gününden: bitiş saatinin yanında bitiş
 * günü ("22.12 · 09:09"), geliş saatinin yanında geliş günü; bugünse yalnız saat. Geliş günü bitiş gününden farklıysa
 * kısa not ("geliş 20.12"). saatYaz: ms → "SS:DD".
 */
export function bitenTarihYazilari(s, bugun, baslangic, saatYaz) {
  const bitisG = bitisGunu(s, baslangic);
  const gelisTarih = s && s.gun && s.gun !== bugun ? kisaGunTarih(s.gun) : "";
  const bitisTarih = bitisG && bitisG !== bugun ? kisaGunTarih(bitisG) : "";
  // YD19.4 (C2): gece yarısından sonra (gün başlangıcından önce) olan saatin yanında gerçek takvim tarihi.
  const gelisGece = s && s.gun ? geceTarihi(s.gelis, s.gun) : "";
  const bitisGece = s && s.bitis && bitisG ? geceTarihi(s.bitis, bitisG) : "";
  let gelis = gelisTarih ? gelisTarih + " · " + saatYaz(s.gelis) : saatYaz(s.gelis);
  let bitis = bitisTarih && s.bitis ? bitisTarih + " · " + saatYaz(s.bitis) : saatYaz(s.bitis);
  if (gelisGece) {
    gelis = gelisGece + " " + saatYaz(s.gelis);
  }
  if (bitisGece) {
    bitis = bitisGece + " " + saatYaz(s.bitis);
  }
  // Not, fabrika günleri farklıysa yazılır (gruplama ve hesap aynı); tarih geliş saatinin GERÇEK takvim tarihidir
  // (YD19.5: aynı satırda "Geliş 21.12 00:34" ile "geliş 20.12" yazıyordu).
  const farkli = Boolean(s && s.durum === "bitti" && s.bitis && s.gun && bitisG && s.gun !== bitisG);
  return { gelis, bitis, gelisTarih, bitisTarih, gelisNotu: farkli ? "geliş " + gelisTakvimTarihi(s) : "" };
}

/** YD19.5 (3): gelişin takvim tarihi ("21.12"); geliş saati yoksa fabrika günü. */
export function gelisTakvimTarihi(s) {
  const n = Number(s && s.gelis);
  if (Number.isFinite(n) && n > 0) {
    return kisaGunTarih(yaghaneGunu(n, "00:00"));
  }
  return kisaGunTarih(s ? s.gun : "");
}

/**
 * YD19.4 (C2): Fabrika günü 05:00'te başlar; gece 00:00–05:00 arasındaki işlem önceki fabrika gününe yazılır ama takvimde
 * ertesi gündür. Takvim günü fabrika gününden farklıysa kısa takvim tarihi ("22.12"), değilse "". Gruplama değişmez.
 */
export function geceTarihi(ms, fabrikaGunu) {
  const n = Number(ms);
  if (!fabrikaGunu || !Number.isFinite(n) || n <= 0) {
    return "";
  }
  const takvim = yaghaneGunu(n, "00:00");
  return takvim !== fabrikaGunu ? kisaGunTarih(takvim) : "";
}

/** "00:17" ya da gece yarısından sonraysa "22.12 00:17" (fabrika günü 21.12 iken). */
export function takvimTarihliSaat(ms, fabrikaGunu, saatYaz = saat) {
  const tarih = geceTarihi(ms, fabrikaGunu);
  return tarih ? tarih + " " + saatYaz(ms) : saatYaz(ms);
}

/**
 * YD19.4 (C1): Teslim/Bitenler satırındaki bitiş yazısı. t: bitenTarihYazilari sonucu. Bugün biten ama önceki gün
 * gelmiş iş "bugün 09:09 · geliş 20.12"; başka gün biten "21.12 · 09:09 · geliş 20.12"; aynı gün "09:09".
 */
export function bitisSatirYazisi(t) {
  if (!t) {
    return "";
  }
  if (!t.gelisNotu) {
    return t.bitis;
  }
  return (t.bitisTarih ? t.bitis : "bugün " + t.bitis) + " · " + t.gelisNotu;
}

/** YD17.2 (C6): "2026-12-19" → "19.12". Geçersizse "". */
export function kisaGunTarih(gun) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(gun || ""));
  if (!m) {
    return "";
  }
  return m[3] + "." + m[2];
}

/** YD17.2 (C12): Çözülmüş cari hareketlerini sira_id'ye göre toplar (geri alınmamışlar). Dizi değilse null. */
export function siraCariHaritasi(cariHareketler) {
  if (!Array.isArray(cariHareketler)) {
    return null;
  }
  const harita = new Map();
  for (const h of cariHareketler) {
    if (!h || h.silindi || h.sira_id === null || h.sira_id === undefined) {
      continue;
    }
    const id = Number(h.sira_id);
    let g = harita.get(id);
    if (!g) {
      g = { kurus: 0, eksik: 0, sayi: 0 };
      harita.set(id, g);
    }
    g.sayi += 1;
    if (h.cozulemedi) {
      g.eksik += 1;
      continue;
    }
    const t = Math.round(Number(h.tutar_kurus) || 0);
    g.kurus += h.yon === "A" ? -t : t;
  }
  return harita;
}

/**
 * YD17.2 (C12): Bir biten satırın beklenen sıkım ücreti (TL).
 * - Teslim edildiyse 0 TL (ödemesi/devri tamamlandı).
 * - Cari hareketi çözülmüşse kalan borç (tam ödendiyse veya yağla ödendiyse 0 TL).
 * - Aksi hâlde kg × (satırda dondurulan fiyat ?? ayar ücreti): yağı yazılmamış kayıtlar da dahildir.
 */
export function satirBeklenenUcret(s, ayarUcret, siraHarita) {
  if (!s) {
    return null;
  }
  if (s.teslim) {
    return 0;
  }
  if (siraHarita && siraHarita.has(Number(s.id))) {
    const g = siraHarita.get(Number(s.id));
    if (g.eksik === 0 && g.sayi > 0) {
      return g.kurus > 0 ? Math.round(g.kurus) / 100 : 0;
    }
  }
  const fiyat = !bosMu(s.ucret_kg) ? sayi(s.ucret_kg) : !bosMu(ayarUcret) ? sayi(ayarUcret) : 0;
  if (!(fiyat > 0)) {
    return null;
  }
  return Math.round(sayi(s.kg) * fiyat * 100) / 100;
}

// ---------------------------------------------------------------- YD19.4 (B1, B2): ödenmeyen ve dara notu

/** Darası alınmamış (brüt var, dara yok) ve iptal olmayan satır: kilosu ve ücreti kesin değil. */
export function darasizMi(s) {
  return acikTartimlar([s]).length === 1;
}

// "2 aracın darası bekliyor, kesin değil": tek tanım ortak.js'te (YD19.5: Kayıtlar da kullanır; döngüsel içe aktarma olmasın).
export { darasizNotuSayi };

/** Bugün biten ve darası alınmamış araç sayısı (Kantar rozetiyle aynı süzgeç). */
export function bugunDarasizSayisi(veri) {
  return acikTartimlar(bugunBitenler(veri)).length;
}

/**
 * YD19.4 (B1): "Henüz ödenmeyen" ve Teslim sayfasındaki "Beklenen sıkım ücreti"nin ORTAK hesabı.
 * - Teslim edilen satır sayılmaz.
 * - Cari hareketi olan (hepsi okunabilen) satır sayılmaz: kalan borcu "Toplam veresiye"de, tam ödendiyse borç yok.
 *   Böylece aynı alacak iki toplamda birden görünmez.
 * - Cari kaydı okunamayan satır ATILMAZ: kg × fiyat ile sayılır ve "okunamayan" olarak ayrıca bildirilir (gerçekte
 *   veresiyeye yazılmış olabilir; bu bilgisayarda doğrulanamadığı için tahmini sayılır).
 * - Diğerleri kg × (satırda dondurulan fiyat ?? ayar ücreti). Darası alınmamışsa kg brüttür; "darasiz" sayılır.
 * Dönen: { tl (null: hiçbir satırın fiyatı yok), sayi (tutara giren iş), cariye, okunamayan, darasiz }.
 */
export function odenmeyenHesabi(liste, ayarUcret, cariHareketler) {
  const harita = siraCariHaritasi(cariHareketler);
  let toplam = 0;
  let bulundu = false;
  const sonuc = { tl: null, sayi: 0, cariye: 0, okunamayan: 0, darasiz: 0 };
  for (const s of Array.isArray(liste) ? liste : []) {
    if (!s || s.teslim) {
      continue;
    }
    const g = harita ? harita.get(Number(s.id)) : null;
    if (g && g.sayi > 0 && g.eksik === 0) {
      sonuc.cariye += 1;
      continue;
    }
    const fiyat = !bosMu(s.ucret_kg) ? sayi(s.ucret_kg) : !bosMu(ayarUcret) ? sayi(ayarUcret) : 0;
    if (!(fiyat > 0)) {
      continue;
    }
    toplam += Math.round(sayi(s.kg) * fiyat * 100) / 100;
    bulundu = true;
    sonuc.sayi += 1;
    if (g && g.eksik > 0) {
      sonuc.okunamayan += 1;
    }
    if (darasizMi(s)) {
      sonuc.darasiz += 1;
    }
  }
  sonuc.tl = bulundu ? Math.round(toplam * 100) / 100 : null;
  return sonuc;
}

/** odenmeyenHesabi'nın açıklama notları: okunamayan cari ve dara. Boşsa "". */
export function odenmeyenNotu(h) {
  const parca = [];
  if (h && h.okunamayan > 0) {
    parca.push(h.okunamayan + " işin cari kaydı okunamadı, tahmini sayıldı");
  }
  const dara = darasizNotuSayi(h ? h.darasiz : 0);
  if (dara) {
    parca.push(dara);
  }
  return parca.join(" · ");
}

/** Bugünün işlenen, yağ, yağı yazılmış zeytin toplamı ve yağı yazılmamış kayıt sayısı (Kayıtlar'la aynı alanlar). */
export function bugunToplami(veri) {
  const bitenler = bugunBitenler(veri);
  const hesap = randimanHesapla(bitenler);
  const ozet = (veri && veri.ozet) || {};
  return {
    islenen: bitenler.length,
    islenen_kg: sayi(ozet.islenen_kg),
    yag_kg: sayi(ozet.yag_kg),
    yagli_kg: hesap.yagliKg,
    ...(hesap.netYag !== hesap.yag ? { netYag: hesap.netYag } : {}),
    yagsiz: hesap.yagsiz,
  };
}

// ---------------------------------------------------------------- a) özet kartları

function kart(id, baslik, deger, alt) {
  return { id, baslik, deger, alt: alt || "" };
}

/**
 * Beklenen sıkım ücreti: bugün bitmiş ama henüz ödenmemiş/teslim edilmemiş kayıtların kilosu × fiyatı
 * (yağı henüz yazılmamış satırlar da ayar ücretiyle dahildir; ödenen/teslim edilenler düşülür).
 */
export function beklenenUcret(veri, cariHareketler = null) {
  const ayarUcret = veri && veri.ayar ? veri.ayar.ucret_kg : null;
  if (bosMu(ayarUcret) || !(sayi(ayarUcret) > 0)) {
    return null;
  }
  const harita = siraCariHaritasi(cariHareketler);
  let toplam = 0;
  for (const s of bugunBitenler(veri)) {
    const u = satirBeklenenUcret(s, ayarUcret, harita);
    if (u !== null) {
      toplam += u;
    }
  }
  return Math.round(toplam * 100) / 100;
}

/**
 * Altı özet kartı (sırasıyla): bekleyen, sıra biter, bugün işlenen, çıkan yağ, beklenen sıkım ücreti, teslim bekleyen.
 * Ücret ayarı yoksa ücret kartı hiç yoktur. Dönen: [{ id, baslik, deger, alt }].
 */
export function ozetKartlari(veri, cariHareketler = null) {
  if (!veri || !veri.ozet) {
    return [];
  }
  const o = veri.ozet;
  const ayar = veri.ayar || {};
  const birim = birimOf(veri);
  const kartlar = [];
  kartlar.push(kart("bekleyen", "Bekleyen", sayi(o.bekleyen) + " kişi", kg(o.bekleyen_kg) + " zeytin"));
  let biter = "–";
  let biterAlt = "";
  if (ayar.duraklama) {
    biter = "Duraklatıldı";
    biterAlt = "tahmini saatler gizli";
  } else if (o.biter) {
    biter = String(o.biter);
    biterAlt = "tahmini";
  }
  kartlar.push(kart("biter", "Sıra biter", biter, biterAlt));
  const bugun = bugunToplami(veri);
  kartlar.push(kart("islenen", "Bugün işlenen", kg(bugun.islenen_kg), bugun.islenen + " müşteri"));
  let yag = "–";
  let yagAlt = "";
  const bugunRand = randimanGunlerden([bugun]);
  const yagsiz = yagsizNotu(bugun.yagsiz);
  if (bugun.yag_kg) {
    yag = yagMiktar(bugun.yag_kg, birim);
    yagAlt = bugunRand.metin ? "randıman " + bugunRand.metin + randimanBirimi(birim) : "";
    if (yagsiz) {
      yagAlt = yagAlt ? yagAlt + " · " + yagsiz : yagsiz;
    }
  } else if (yagsiz) {
    yagAlt = yagsiz;
  }
  kartlar.push(kart("yag", "Çıkan yağ", yag, yagAlt));
  const ucret = beklenenUcret(veri, cariHareketler);
  if (ucret !== null) {
    const fiyat = Number(ayar.ucret_kg).toLocaleString("tr-TR", { maximumFractionDigits: 2 });
    kartlar.push(kart("ucret", "Beklenen sıkım ücreti", tlYazi(ucret), fiyat + " TL/kg · işlenen"));
  }
  const teslimler = satirlar(veri).filter(teslimBekliyor);
  let teslimAlt = "";
  if (!bosMu(ayar.hak_orani) && sayi(ayar.hak_orani) > 0) {
    let hak = 0;
    for (const s of teslimler) {
      hak += sayi(s.hak_yag);
    }
    teslimAlt = "hak yağı " + yagMiktar(Math.round(hak * 100) / 100, birim);
  }
  kartlar.push(kart("teslim", "Teslim bekleyen", teslimler.length + " kişi", teslimAlt));
  return kartlar;
}

// ---------------------------------------------------------------- b) hat durumu

/** İlerleme yüzdesi = geçen süre / tahmini süre (kg / kapasite), 0–100 arasında; tam sayı. */
export function ilerlemeYuzdesi(s, kapasite, simdi) {
  if (!s || !s.baslama) {
    return 0;
  }
  const tahminiMs = beklenenDakika(s.kg, kapasite) * 60 * 1000;
  if (!(tahminiMs > 0)) {
    return 0;
  }
  // YD17 (M2): duraklama süresi (durak_ms) düşülür; baslama gerçek başlama saatidir.
  const gecen = sayi(simdi) - sayi(s.baslama) - sayi(s.durak_ms);
  const yuzde = Math.round((gecen / tahminiMs) * 100);
  return Math.min(100, Math.max(0, yuzde));
}

/** %5'lik basamak (CSS sınıfı için): 0, 5, …, 100. Sıfırdan büyük değer en az 5 olur (görünsün). */
export function besBasamak(yuzde) {
  const y = Math.min(100, Math.max(0, sayi(yuzde)));
  const basamak = Math.round(y / 5) * 5;
  if (y > 0 && basamak === 0) {
    return 5;
  }
  return basamak;
}

/** Ad çözülmüşse ad, değilse "kod 1234". */
function kimlik(s, adlar) {
  const ad = adlar && adlar.get ? adlar.get(s.id) : "";
  if (ad) {
    return ad;
  }
  return "kod " + s.kod;
}

/**
 * Hat durumu: şimdi işlenen (en erken başlayan), varsa ayrıca işlenen sayısı ve sıradaki en çok 3 kişi.
 * adlar: Map(id → ad) — yalnız bu bilgisayarda çözülmüş adlar.
 */
export function hatDurumu(veri, adlar, simdi) {
  const hepsi = satirlar(veri);
  const kapasite = veri && veri.ayar ? veri.ayar.kapasite_kg_saat : null;
  const islenenler = hepsi.filter((s) => s.durum === "isleniyor");
  islenenler.sort((a, b) => sayi(a.baslama) - sayi(b.baslama));
  const sirada = hepsi.filter((s) => s.durum === "sirada");
  sirada.sort((a, b) => sayi(a.konum) - sayi(b.konum));
  let islenen = null;
  if (islenenler.length) {
    const s = islenenler[0];
    islenen = {
      id: s.id,
      siraNo: s.sira_no,
      kod: s.kod,
      ad: kimlik(s, adlar),
      kg: satirKg(s),
      baslama: saat(s.baslama),
      bitis: s.tahmini ? String(s.tahmini) : "",
      yuzde: ilerlemeYuzdesi(s, kapasite, simdi),
    };
  }
  const siradakiler = sirada.slice(0, SIRADAKI_EN_COK).map((s) => ({
    id: s.id,
    siraNo: s.sira_no,
    ad: kimlik(s, adlar),
    kg: satirKg(s),
    tahmini: s.tahmini ? "~" + s.tahmini : "",
  }));
  return {
    islenen,
    ayricaIslenen: Math.max(0, islenenler.length - 1),
    islenenYok: islenen ? "" : "Şu an işlenen yok",
    siradakiler,
    siradaYok: sirada.length ? "" : "Sırada bekleyen yok",
  };
}

// ---------------------------------------------------------------- c) son 7 gün

function gunEtiketi(gun) {
  const t = new Date(gun + "T12:00:00Z");
  return t.toLocaleDateString("tr-TR", { weekday: "short", timeZone: "UTC" });
}

function gunEkle(gun, fark) {
  return new Date(Date.parse(gun + "T00:00:00Z") + fark * GUN_MS).toISOString().slice(0, 10);
}

/** Grafiğin isteyeceği aralık (Kayıtlar'daki "Son 7 gün" ile aynı). */
export function haftaAraligi(bugun) {
  return aralikHesapla(bugun, "hafta");
}

/**
 * Son 7 günün çubukları. rapor: /api/yaghane/rapor cevabı (gunler[]), bugun: yağhane günü, canli: bugunToplami().
 * Bugünün çubuğu canlı gün verisinden gelir (rapor 30 sn döngüsüne bağlı değil; bugün Canlı sıra ile aynı kalsın).
 * Eksik gün 0 kg; yağ yazılmamış günün randımanı boştur. Dönen: { gunler: [...], toplamKg, toplamYazi, ortalama }.
 */
export function haftalikSeri(rapor, bugun, canli) {
  if (!bugun) {
    return null;
  }
  const a = haftaAraligi(bugun);
  const kayit = new Map();
  for (const g of (rapor && Array.isArray(rapor.gunler)) ? rapor.gunler : []) {
    kayit.set(g.gun, g);
  }
  if (canli) {
    kayit.set(bugun, { gun: bugun, ...canli });
  }
  const gunler = [];
  const hamGunler = [];
  for (let gun = a.bas; gun <= a.son; gun = gunEkle(gun, 1)) {
    // YD19.2: raporda satırı olmayan gün "Kayıt yok" (kapalı mıydı bilinmiyor); bugün her zaman canlı veriden.
    const kayitYok = !kayit.has(gun);
    const g = kayit.get(gun) || {};
    const kgDeger = sayi(g.islenen_kg);
    const gunRand = randimanGunlerden([g]);
    hamGunler.push(g);
    // YD19.4 (B2): bugün canlıdan (canli.darasiz), geçmiş gün raporun isteğe bağlı darasiz_gunler alanından.
    const darasiz = gun === bugun && canli ? sayi(canli.darasiz) : sayi(rapor && rapor.darasiz_gunler ? rapor.darasiz_gunler[gun] : 0);
    gunler.push({
      gun,
      darasiz,
      darasizNotu: darasizNotuSayi(darasiz),
      etiket: gunEtiketi(gun),
      kg: kgDeger,
      kgYazi: kayitYok ? KAYIT_YOK : kg(kgDeger),
      kayitYok,
      randiman: gunRand.metin,
      yagsiz: gunRand.yagsiz,
      bugun: gun === bugun,
      yukseklik: 0,
    });
  }
  const toplamRand = randimanGunlerden(hamGunler);
  const enCok = Math.max(0, ...gunler.map((g) => g.kg));
  for (const g of gunler) {
    g.yukseklik = enCok > 0 ? besBasamak((g.kg / enCok) * 100) : 0;
  }
  return {
    gunler,
    toplamKg: toplamRand.toplamKg,
    toplamYazi: kg(toplamRand.toplamKg),
    ortalama: toplamRand.metin,
    yagsiz: toplamRand.yagsiz,
  };
}

/** Haftalık grafikte raporda satırı olmayan günün yazısı (fabrika kapalı mıydı bilinmiyor). */
export const KAYIT_YOK = "Kayıt yok";

// ---------------------------------------------------------------- d) son işlemler

/**
 * YD19.2: Son işlemler gün başlıklarıyla: "Bugün", "Dün" ya da "20.12". Gün, olayın anından fabrikanın gün
 * başlangıcı ayarıyla (raporHesap.yaghaneGunu) bulunur. Sıra korunur (yeniden eskiye). Dönen: [{ gun, baslik, olaylar }].
 */
export function islemGunGruplari(olaylar, bugun, gunBaslangic = "05:00") {
  const gruplar = [];
  const dun = bugun ? gunKaydir(bugun, -1) : null;
  for (const o of Array.isArray(olaylar) ? olaylar : []) {
    if (!o || !o.zaman) {
      continue;
    }
    const gun = yaghaneGunu(o.zaman, gunBaslangic || "05:00");
    let son = gruplar[gruplar.length - 1];
    if (!son || son.gun !== gun) {
      let baslik = kisaGunTarih(gun);
      if (gun === bugun) {
        baslik = "Bugün";
      } else if (gun === dun) {
        baslik = "Dün";
      }
      son = { gun, baslik, olaylar: [] };
      gruplar.push(son);
    }
    son.olaylar.push(o);
  }
  return gruplar;
}

// Aynı dakikadaki olaylar: sonra olan üstte (teslim > bitti/iptal > başladı > eklendi).
const OLAY_SIRASI = { teslim: 4, bitti: 3, iptal: 3, basladi: 2, eklendi: 1 };

/**
 * Bugünkü sıra satırlarından olay listesi (yeni uç yok): eklendi (gelis), başladı (baslama), bitti (bitis),
 * iptal (iptalde bitis), teslim. Yeniden eskiye, en çok 8. Dönen: [{ zaman, saat, tur, metin, iptal }].
 */
export function sonIslemler(veri, adlar, enCok = SON_ISLEM_EN_COK) {
  const birim = birimOf(veri);
  const olaylar = [];
  const ekle = (zaman, tur, s, metin) => {
    if (!zaman) {
      return;
    }
    olaylar.push({ zaman: sayi(zaman), saat: saat(zaman), tur, siraNo: sayi(s.sira_no), metin, iptal: tur === "iptal" });
  };
  for (const s of satirlar(veri)) {
    const no = "Sıra " + s.sira_no;
    const ad = adlar && adlar.get ? adlar.get(s.id) : "";
    ekle(s.gelis, "eklendi", s, no + " eklendi" + (ad ? " · " + ad : ""));
    if (s.durum !== "iptal") {
      ekle(s.baslama, "basladi", s, no + " başladı");
    }
    if (s.durum === "bitti") {
      const yag = bosMu(s.yag_kg) ? "" : " · " + yagMiktar(s.yag_kg, birim);
      ekle(s.bitis, "bitti", s, no + " bitti" + yag);
      ekle(s.teslim, "teslim", s, no + " teslim edildi");
    }
    if (s.durum === "iptal") {
      ekle(s.bitis, "iptal", s, no + " iptal edildi · " + satirKg(s));
    }
  }
  olaylar.sort((a, b) => {
    if (b.zaman !== a.zaman) {
      return b.zaman - a.zaman;
    }
    if (OLAY_SIRASI[b.tur] !== OLAY_SIRASI[a.tur]) {
      return OLAY_SIRASI[b.tur] - OLAY_SIRASI[a.tur];
    }
    return b.siraNo - a.siraNo;
  });
  return olaylar.slice(0, enCok);
}

// ---------------------------------------------------------------- e) dikkat

/**
 * Bugün ölçülen hız (kg/saat) = bugün bitmiş sıraların toplam kilosu / toplam (bitis − baslama) saati.
 * YD17.4 (P7a): En az 5 tamamlanmış kayıt VE toplam en az 2 saat işleme süresi gerekir; yoksa null.
 * 10 kg'a yuvarlanır.
 */
export function olculenHiz(veri) {
  let toplamKg = 0;
  let toplamMs = 0;
  let adet = 0;
  for (const s of bugunBitenler(veri)) {
    const sure = sayi(s.bitis) - sayi(s.baslama) - sayi(s.durak_ms);
    if (!s.baslama || !s.bitis || sure <= 0) {
      continue;
    }
    toplamKg += sayi(s.kg);
    toplamMs += sure;
    adet += 1;
  }
  if (adet < HIZ_EN_AZ_SIRA || toplamMs < HIZ_EN_AZ_MS) {
    return null;
  }
  return Math.round(toplamKg / (toplamMs / SAAT_MS) / 10) * 10;
}

function kgSaat(n) {
  return Number(n).toLocaleString("tr-TR", { maximumFractionDigits: 0 }) + " kg/saat";
}

function anahtarUyarisi(anahtarDurumu) {
  if (anahtarDurumu === "kurulmadi") {
    return "Fabrika anahtarı oluşturulmadı: isimler girilemez, sıra kodlarla çalışır.";
  }
  if (anahtarDurumu === "eski") {
    return "Bu cihazdaki fabrika anahtarı eski. Açmak için güncel fabrika parolasını girin.";
  }
  return "Müşteri isimleri bu cihazda kapalı. Açmak için fabrika parolasını girin.";
}

/**
 * Dikkat kartının uyarıları (yalnız gerekiyorsa). Dönen: [{ tur, baslik, metin, baglanti? }] — baglanti:
 * { href, ad, son } ("ad" bağlantı yazısı, "son" ardından gelen metin). Boş dizi → "dikkat gerektiren bir şey yok".
 * Duraklama burada tekrar edilmez (üstte şerit olarak görünür); duraklamada takılı uyarısı da verilmez (ofis gibi).
 */
export function dikkatUyarilari(veri, anahtarDurumu, simdi) {
  if (!veri) {
    return [];
  }
  const ayar = veri.ayar || {};
  const uyarilar = [];
  if (!ayar.duraklama) {
    const takililar = satirlar(veri)
      .map((s) => ({ s, dk: takiliDakika(s, ayar.kapasite_kg_saat, simdi) }))
      .filter((x) => x.dk >= TAKILI_EN_AZ_DK);
    if (takililar.length) {
      const enUzun = Math.max(...takililar.map((x) => x.dk));
      uyarilar.push({
        tur: "takili",
        baslik: "Takılı sıra",
        metin: takililar.length + " müşteri uzun süredir “İşleniyor” görünüyor (en uzun " + enUzun + " dk). Bittiyse “Bitti”ye bas.",
        baglanti: { href: "#sira", ad: "Canlı sıraya git", son: "" },
      });
    }
  }
  if (anahtarDurumu !== "tamam") {
    uyarilar.push({
      tur: "anahtar",
      baslik: "Fabrika anahtarı",
      metin: anahtarUyarisi(anahtarDurumu),
      baglanti: { href: "#anahtar", ad: "Fabrika anahtarı", son: " sayfasından düzelt." },
    });
  }
  const benPatron = Boolean(veri.yetki && veri.yetki.ben_patron === true);
  if (benPatron && ayar.anahtar_izi && veri.kurtarma_karti_zaman === null && !veri.cihaz) {
    uyarilar.push({
      tur: "kurtarma",
      baslik: "Kurtarma kartı alınmadı",
      metin: "Fabrika anahtarının kurtarma kartı henüz yazdırılmadı.",
      baglanti: { href: "#anahtar", ad: "Fabrika anahtarı", son: " sayfasından yazdır." },
    });
  }
  const isabet = veri.isabet || {};
  const hiz = olculenHiz(veri);
  if (hiz !== null && sayi(isabet.n) >= ISABET_EN_AZ_N && sayi(isabet.ort_mutlak_dk) >= ISABET_ESIK_DK) {
    let metin = "Son 7 günde " + sayi(isabet.n) + " işlemde ortalama ±" + sayi(isabet.ort_mutlak_dk) + " dk sapma.";
    const kapasite = sayi(ayar.kapasite_kg_saat);
    let baglanti = null;
    metin += " Bugün ölçülen hız ≈ " + kgSaat(hiz) + ", ayar " + kgSaat(kapasite) + ".";
    if (kapasite > 0 && Math.abs(hiz - kapasite) / kapasite > HIZ_FARK_ORANI) {
      baglanti = { href: "#ayarlar", ad: "Ayarlar ve tarife", son: " sayfasından kapasiteyi gözden geçir." };
    }
    const uyari = { tur: "isabet", baslik: "Tahminler tutmuyor", metin };
    if (baglanti) {
      uyari.baglanti = baglanti;
    }
    uyarilar.push(uyari);
  }
  if (ayar.kantar_acik || (ayar.kabul && ayar.kabul.acik)) {
    const aciklar = acikTartimlar(satirlar(veri));
    const kabulAcik = daraBekleyenKabuller(veri.kabuller);
    const toplamAcik = aciklar.length + kabulAcik.length;
    if (toplamAcik > 0) {
      const bitmisAcik = aciklar.filter((s) => s.durum === "bitti").length;
      const zamanlar = aciklar
        .map((s) => sayi(s.gelis) || sayi(simdi))
        .concat(kabulAcik.map((k) => sayi(k.olusturma) || sayi(simdi)));
      const enEskiMs = Math.min(...zamanlar);
      const gecenDk = Math.max(0, Math.floor((sayi(simdi) - enEskiMs) / 60000));
      let metin = toplamAcik + " aracın boş darası henüz alınmadı.";
      if (bitmisAcik > 0) {
        metin += " (" + bitmisAcik + " tanesinin sıkımı bitti!)";
      } else if (gecenDk >= 60) {
        metin += " (en eski " + Math.floor(gecenDk / 60) + " saat önce geldi)";
      }
      uyarilar.push({
        tur: "kantar",
        baslik: "Dara bekleyen araçlar",
        metin,
        baglanti: { href: "#kantar", ad: "Kantar", son: " ekranından darayı kesinleştir." },
      });
    }
  }
  uyarilar.push(...smsDikkatUyarilari(veri));
  if (ayar.bakim_acik && Array.isArray(ayar.bakim_uyari) && ayar.bakim_uyari.length) {
    for (const m of ayar.bakim_uyari) {
      const kalan = Number(m.kalan_saat || 0).toLocaleString("tr-TR", { maximumFractionDigits: 1 });
      uyarilar.push({
        tur: "bakim",
        baslik: (m.ad || "Makine") + " bakımı",
        metin: kalan + " saat kaldı.",
        baglanti: { href: "#bakim", ad: "Makine ve bakım", son: " sayfasına git." },
      });
    }
  }
  return uyarilar;
}

/** "Tahminler tutmuyor: …" tek satırlık metin (ekran okuyucu ve test için). */
export function uyariMetni(u) {
  let metin = u.baslik + ": " + u.metin;
  if (u.baglanti) {
    metin += " " + u.baglanti.ad + u.baglanti.son;
  }
  return metin;
}

export const DIKKAT_YOK = "Şu an dikkat gerektiren bir şey yok";
