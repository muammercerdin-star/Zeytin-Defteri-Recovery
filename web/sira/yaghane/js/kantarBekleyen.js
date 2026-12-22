// YD21 — ofisteki Kantar sayfasının saf hesapları (DOM yok; testler doğrudan sınar).
// Kaynak yalnız eldeki /api/yaghane/gun verisidir (sira + kabuller); yeni sunucu isteği yoktur. Plaka yalnız bu
// bilgisayarda çözülür; buradaki fonksiyonlar çözülmüş plakayı plakaOf(o) ile alır, hiçbir yere göndermez.
import { yaghaneGunu } from "./gunHesap.js";
import { acikTartimlar, plakaAnahtar, plakaBicimle } from "./kantar.js";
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
