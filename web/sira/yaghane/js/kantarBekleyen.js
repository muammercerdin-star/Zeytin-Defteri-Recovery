// YD21 — ofisteki Kantar sayfasının saf hesapları (DOM yok; testler doğrudan sınar).
// Kaynak yalnız eldeki /api/yaghane/gun verisidir (sira + kabuller); yeni sunucu isteği yoktur. Plaka yalnız bu
// bilgisayarda çözülür; buradaki fonksiyonlar çözülmüş plakayı plakaOf(o) ile alır, hiçbir yere göndermez.
import { yaghaneGunu } from "./gunHesap.js";
import { daraBekleyenKabuller, satirDaraBekliyorMu } from "./kabulHesap.js";
import { MAX_KG, acikTartimlar, plakaAnahtar, plakaBicimle, sayiOku } from "./kantar.js";
import { kg, saat } from "./ortak.js";
import { kisaGunTarih } from "./ozet.js";

const DAKIKA_MS = 60 * 1000;
const GUN_MS = 24 * 60 * DAKIKA_MS;

/** Şifreli plaka bu süreden sonra sunucuda silinir (24 saat); daha eski araç plakasından bulunamaz. */
export const PLAKA_SAKLAMA_MS = GUN_MS;

function sayi(x) {
  const n = Number(x);
  return Number.isFinite(n) ? n : 0;
}

function bosMu(x) {
  return x === null || x === undefined || x === "";
}

/** İsim bekleyen (henüz mal sahibi girilmemiş) kabuller: dökme ve parçalı. */
export function isimBekleyenKabuller(kabuller) {
  if (!Array.isArray(kabuller)) {
    return [];
  }
  return kabuller.filter((k) => k && k.durum === "isim_bekliyor");
}

/**
 * A1: plaka → içerideki kayıt. Sıradaki açık tartımlara (dara bekleyen) ve isim bekleyen kabullere (dökme ve parçalı)
 * bakar. Boşluk, tire, nokta ve büyük/küçük harf farkı önemsizdir (plakaAnahtar). Bulamazsa null.
 * Dönen: { kaynak: "sira" | "kabul", id, kayit, plaka, brutKg, gelis, tur }.
 */
export function icerdekiAracBul(yazilan, sira, kabuller, plakaOf) {
  const anahtar = plakaAnahtar(yazilan);
  if (!anahtar || anahtar.length < 2 || typeof plakaOf !== "function") {
    return null;
  }
  const esit = (o) => {
    const p = plakaOf(o);
    return Boolean(p) && plakaAnahtar(p) === anahtar;
  };
  for (const s of acikTartimlar(sira)) {
    if (esit(s)) {
      return {
        kaynak: "sira",
        id: s.id,
        kayit: s,
        plaka: plakaBicimle(plakaOf(s)),
        brutKg: bosMu(s.brut_kg) ? null : Number(s.brut_kg),
        gelis: sayi(s.gelis) || null,
        tur: "sira",
      };
    }
  }
  for (const k of isimBekleyenKabuller(kabuller)) {
    if (esit(k)) {
      return {
        kaynak: "kabul",
        id: k.id,
        kayit: k,
        plaka: plakaBicimle(plakaOf(k)),
        brutKg: bosMu(k.brut_kg) ? null : Number(k.brut_kg),
        gelis: sayi(k.olusturma) || null,
        tur: k.tur === "parcali" ? "parcali" : "dokme",
      };
    }
  }
  return null;
}

/** Takvim günü (Türkiye saati, gece yarısında döner). */
function takvimGunu(ms) {
  return yaghaneGunu(ms, "00:00");
}

/** Geliş yazısı: bugünse "17:05", dünse "dün 16:20", daha eskiyse "20.12 09:10". */
export function gelisYazisi(ms, simdi = Date.now()) {
  const n = sayi(ms);
  if (!n) {
    return "";
  }
  const gun = takvimGunu(n);
  const bugun = takvimGunu(sayi(simdi) || Date.now());
  if (gun === bugun) {
    return saat(n);
  }
  const dun = new Date(Date.parse(bugun + "T00:00:00Z") - GUN_MS).toISOString().slice(0, 10);
  if (gun === dun) {
    return "dün " + saat(n);
  }
  return kisaGunTarih(gun) + " " + saat(n);
}

/** Bekleme süresi: "5 dk", "2 sa 15 dk", "1 gün 3 sa". */
export function beklemeYazisi(ms, simdi = Date.now()) {
  const n = sayi(ms);
  if (!n) {
    return "";
  }
  const dk = Math.max(0, Math.floor((sayi(simdi) - n) / DAKIKA_MS));
  if (dk < 60) {
    return dk + " dk";
  }
  const sa = Math.floor(dk / 60);
  if (sa < 24) {
    const kalan = dk % 60;
    return kalan ? sa + " sa " + kalan + " dk" : sa + " sa";
  }
  const gunSayi = Math.floor(sa / 24);
  const kalanSa = sa % 24;
  return kalanSa ? gunSayi + " gün " + kalanSa + " sa" : gunSayi + " gün";
}

/** A2: "Bu araç zaten içeride (00 TEST 02 · Brüt 2.500 kg · geliş 17:05)". */
export function icerdeMetni(b, simdi = Date.now()) {
  if (!b) {
    return "";
  }
  const parca = [b.plaka];
  if (b.brutKg !== null && b.brutKg !== undefined) {
    parca.push("Brüt " + kg(b.brutKg));
  }
  const gelis = gelisYazisi(b.gelis, simdi);
  if (gelis) {
    parca.push("geliş " + gelis);
  }
  return "Bu araç zaten içeride (" + parca.join(" · ") + ")";
}

/**
 * A4: listede plaka yazısı. Çözülmüş plaka varsa o; şifreli ama çözülemediyse "(kilitli plaka)"; şifreli plaka yok ve
 * araç 24 saatten eskiyse "plaka silindi" (sunucu 24 saatte siler); yoksa "Plakasız".
 */
export function plakaYazisi(o, plaka, simdi = Date.now()) {
  if (plaka) {
    return plaka;
  }
  if (o && o.plaka_sifreli) {
    return "(kilitli plaka)";
  }
  const zaman = o ? sayi(o.gelis) || sayi(o.olusturma) : 0;
  if (zaman && sayi(simdi) - zaman > PLAKA_SAKLAMA_MS) {
    return "plaka silindi";
  }
  return "Plakasız";
}

// ---------------------------------------------------------------- B1: BUGÜN şeridi

/**
 * YD22 (4): fabrika günü. /gun cevabının "gun" alanı (sunucu yaghaneGunu(simdi, gun_baslangic)); yoksa aynı hesap
 * cevaptaki simdi ve ayar.gun_baslangic'ten yapılır. İkisi de yoksa null (gün süzgeci uygulanmaz).
 */
export function fabrikaGunu(veri) {
  if (!veri) {
    return null;
  }
  if (veri.gun) {
    return veri.gun;
  }
  const simdi = Number(veri.simdi);
  if (!Number.isFinite(simdi) || simdi <= 0) {
    return null;
  }
  const baslangic = veri.ayar && veri.ayar.gun_baslangic ? veri.ayar.gun_baslangic : "05:00";
  return yaghaneGunu(simdi, baslangic);
}

/**
 * Bugün gelen araçlar (yalnız eldeki /gun verisinden). Araç = bugünkü kabul (iptal değil) ya da kabulsüz, brütü olan
 * sıra satırı (kantardan geçen). Kabulden sıraya geçmiş araç (sira.kabul_id) kabul olarak BİR kez sayılır; kabulü
 * listede olmayan aynı kabul_id'li satırlar da tek araçtır. Brütsüz (elle kilo girilen) satırlar araç sayılmaz.
 * Kilo: darası alınmışsa net; darası eksikse brüt (kesinDegil). Dönen: { arac, kg, daraEksik, kesinDegil }.
 */
export function bugunOzeti(veri) {
  const gun = fabrikaGunu(veri);
  const bugunMu = (o) => !gun || !o.gun || o.gun === gun;
  const sira = veri && Array.isArray(veri.sira) ? veri.sira.filter((s) => s && s.durum !== "iptal") : [];
  const kabuller = veri && Array.isArray(veri.kabuller) ? veri.kabuller.filter((k) => k && k.durum !== "iptal") : [];
  const parcalar = new Map();
  for (const s of sira) {
    if (!bosMu(s.kabul_id)) {
      const kid = Number(s.kabul_id);
      if (!parcalar.has(kid)) {
        parcalar.set(kid, []);
      }
      parcalar.get(kid).push(s);
    }
  }
  const sonuc = { arac: 0, kg: 0, daraEksik: 0, kesinDegil: false };
  const ekle = (kiloSonuc) => {
    sonuc.arac += 1;
    sonuc.kg += kiloSonuc.kg;
    if (kiloSonuc.daraEksik) {
      sonuc.daraEksik += 1;
      sonuc.kesinDegil = true;
    }
  };
  const satirlarKilosu = (liste) => {
    let toplam = 0;
    let eksik = false;
    for (const s of liste) {
      if (satirDaraBekliyorMu(s)) {
        toplam += sayi(s.brut_kg);
        eksik = true;
      } else {
        toplam += sayi(s.kg);
      }
    }
    return { kg: toplam, daraEksik: eksik };
  };
  const kabulIdleri = new Set();
  for (const k of kabuller) {
    kabulIdleri.add(Number(k.id));
    if (!bugunMu(k)) {
      continue;
    }
    const parca = parcalar.get(Number(k.id)) || [];
    if (parca.length) {
      ekle(satirlarKilosu(parca));
    } else if (!bosMu(k.net_kg)) {
      ekle({ kg: sayi(k.net_kg), daraEksik: false });
    } else if (!bosMu(k.brut_kg)) {
      ekle({ kg: sayi(k.brut_kg), daraEksik: k.tur === "dokme" && bosMu(k.dara_kg) });
    } else {
      ekle({ kg: 0, daraEksik: false });
    }
  }
  for (const [kid, liste] of parcalar) {
    if (!kabulIdleri.has(kid) && liste.some(bugunMu)) {
      ekle(satirlarKilosu(liste.filter(bugunMu)));
    }
  }
  for (const s of sira) {
    if (bosMu(s.kabul_id) && !bosMu(s.brut_kg) && bugunMu(s)) {
      ekle(satirlarKilosu([s]));
    }
  }
  sonuc.kg = Math.round(sonuc.kg * 100) / 100;
  return sonuc;
}

/** "Bugün gelen 3 araç · toplam 7.300 kg · darası eksik 1" (+ kesin değil notu ayrı). */
export function bugunMetni(o) {
  const ozet = o || { arac: 0, kg: 0, daraEksik: 0 };
  return "Bugün gelen " + ozet.arac + " araç · toplam " + kg(ozet.kg) + " · darası eksik " + ozet.daraEksik;
}

/** Darası eksik araç varken şeridin altına düşülen not. */
export const BUGUN_KESIN_DEGIL = "Darası eksik araçların kilosu brüt yazıldı; kesin değil.";

// ---------------------------------------------------------------- B2: tek giriş kartı

/**
 * Seçimler: "sira" (Hemen sıraya al, varsayılan), "dokme" (İsmi gelince sıraya al), "parcali" (Box / çuval, parçalı).
 * YD22 (9): yalnız seçim yazıları ve açıklamalar değişti; anahtarlar, formlar ve istekler aynı.
 */
export const GIRIS_SECIMLERI = {
  sira: {
    ad: "Hemen sıraya al",
    aciklama: "Brütü kaydet, araç hemen sıraya girer; isim, telefon ve kasa isteğe bağlı.",
  },
  dokme: {
    ad: "İsmi gelince sıraya al",
    aciklama: "Dökme araç: brütü şimdi kaydet; mal sahibinin ismi yazılınca araç sıraya girer.",
  },
  parcali: {
    ad: "Box / çuval, parçalı",
    aciklama: "Aynı araçta birden çok mal sahibi: aracı aç; box ya da çuval sayısı sonraki adımda, mal sahibi girilirken yazılır.",
  },
};

/** Görünen seçimler: kantar açıksa "sira"; kabul açıksa "dokme" ve "parcali". Kabul kapalıyken yalnız "sira". */
export function girisSecimleri(kantarAcik, kabulAcik) {
  const liste = [];
  if (kantarAcik) {
    liste.push("sira");
  }
  if (kabulAcik) {
    liste.push("dokme", "parcali");
  }
  return liste;
}

/** Geçerli seçim: istenen görünürse o, değilse ilk görünen (yoksa null). */
export function girisSecimiSec(istenen, secimler) {
  if (!Array.isArray(secimler) || !secimler.length) {
    return null;
  }
  return secimler.includes(istenen) ? istenen : secimler[0];
}

// ---------------------------------------------------------------- B6: brüt denetimi (iki formda aynı)

/** Bu kilonun üstündeki brüt bir kez daha sorulur. */
export const BRUT_ONAY_ESIGI = 20000;
export const BRUT_BOS_HATA = "Brüt kiloyu yaz (0'dan büyük olmalı).";
export const BRUT_UST_HATA = "Brüt kilo en çok 200.000 kg olabilir.";

/** "34.200 kg yazdın, doğru mu?" */
export function brutOnayMetni(deger) {
  return Number(deger).toLocaleString("tr-TR", { maximumFractionDigits: 2 }) + " kg yazdın, doğru mu?";
}

/**
 * Brüt denetimi. zorunlu=false (parçalı) iken boş brüt geçer. 0, boş (zorunluyken), sayı olmayan ve eksi aynı uyarıyı
 * verir. 20.000 kg'dan büyükse onaylanan aynı değer değilse onay istenir.
 * Dönen: { hata } | { deger, onayGerekli, metin } | { deger }.
 */
export function brutDenetle(ham, onaylanan = null, zorunlu = true) {
  const metin = String(ham === null || ham === undefined ? "" : ham).trim();
  if (!metin) {
    return zorunlu ? { hata: BRUT_BOS_HATA } : { deger: null };
  }
  const okunan = sayiOku(metin);
  if (okunan === null || !(okunan > 0)) {
    return { hata: BRUT_BOS_HATA };
  }
  if (okunan > MAX_KG) {
    return { hata: BRUT_UST_HATA };
  }
  const deger = Math.round(okunan * 100) / 100;
  if (deger > BRUT_ONAY_ESIGI && Number(onaylanan) !== deger) {
    return { deger, onayGerekli: true, metin: brutOnayMetni(deger) };
  }
  return { deger };
}

// ---------------------------------------------------------------- B3: tek bekleyen listesi

/** Dara denetimi (iki kaynakta aynı): dara ≥ brüt ya da eksi engellenir. Dönen: { durum: "bos"|"hata"|"tamam", ... }. */
export function daraDenetle(ham, brutKg, araKg = null) {
  const metin = String(ham === null || ham === undefined ? "" : ham).trim();
  if (!metin) {
    return { durum: "bos" };
  }
  const brut = Number(brutKg);
  const d = sayiOku(metin);
  if (d === null || d < 0) {
    return { durum: "hata", hata: "Dara 0 ya da daha büyük bir sayı olmalı." };
  }
  if (d >= brut) {
    return {
      durum: "hata",
      hata: "Dara brütten küçük olmalı: brüt " + kg(brut) + ", yazılan dara " + kg(d) + ". Kaydetmeden önce düzelt.",
    };
  }
  const dara = Math.round(d * 100) / 100;
  const ara = bosMu(araKg) ? 0 : sayi(araKg);
  const net = Math.round((brut - ara - dara) * 100) / 100;
  return { durum: "tamam", dara, net };
}

/**
 * Boş dönüşü beklenen araçlar ve isim bekleyenler (iki kaynaktan, en eski üstte). daraBekleyen: sıradaki açık tartımlar
 * + darası alınmamış isim bekleyen dökme kabuller; isimBekleyen: geri kalan isim bekleyen kabuller (darası girilmiş
 * dökme ve parçalı). Hiçbir araç iki listede birden olmaz. Satır: { kaynak, id, kayit, gelis }.
 */
export function bekleyenAraclar(sira, kabuller) {
  const siraliEkle = (a, b) => (a.gelis || Infinity) - (b.gelis || Infinity) || (a.kaynak === b.kaynak ? 0 : a.kaynak === "kabul" ? -1 : 1) || sayi(a.id) - sayi(b.id);
  const daraBekleyen = acikTartimlar(sira)
    .map((s) => ({ kaynak: "sira", id: s.id, kayit: s, gelis: sayi(s.gelis) }))
    .concat(daraBekleyenKabuller(kabuller).map((k) => ({ kaynak: "kabul", id: k.id, kayit: k, gelis: sayi(k.olusturma) })))
    .sort(siraliEkle);
  const daradaKabul = new Set(daraBekleyen.filter((x) => x.kaynak === "kabul").map((x) => Number(x.id)));
  const isimBekleyen = isimBekleyenKabuller(kabuller)
    .filter((k) => !daradaKabul.has(Number(k.id)))
    .map((k) => ({ kaynak: "kabul", id: k.id, kayit: k, gelis: sayi(k.olusturma) }))
    .sort(siraliEkle);
  return { daraBekleyen, isimBekleyen };
}
