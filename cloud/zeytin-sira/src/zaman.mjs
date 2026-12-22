// Türkiye saati: 2016'dan beri yıl boyu UTC+3, yaz saati yok.
// Yağhane günü ayarlanabilir bir saatte başlar (varsayılan 05:00): gece mesaisi bir önceki güne yazılır.

export const TR_OFFSET_MS = 3 * 60 * 60 * 1000;
export const DAKIKA = 60 * 1000;
export const SAAT = 60 * DAKIKA;
export const GUN_MS = 24 * SAAT;

const SAAT_DESENI = /^([01][0-9]|2[0-3]):([0-5][0-9])$/;

/** "05:00" gibi bir saat mi? */
export function gecerliSaat(text) {
  return typeof text === "string" && SAAT_DESENI.test(text);
}

/** "05:30" → 330 dakika. */
export function dakikaOf(text) {
  const m = SAAT_DESENI.exec(text);
  if (!m) {
    return 5 * 60;
  }
  return Number(m[1]) * 60 + Number(m[2]);
}

function isoTarih(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Yağhane günü (YYYY-AA-GG): Türkiye saatinden gün başlangıcı çıkarılınca kalan takvim günü. */
export function yaghaneGunu(ms, baslangic) {
  const kaydir = dakikaOf(baslangic) * DAKIKA;
  return isoTarih(ms + TR_OFFSET_MS - kaydir);
}

/**
 * YD19.3: Bir sıranın BİTİŞ günü (YYYY-AA-GG) = yaghaneGunu(bitis, gun_baslangic); bitis boşsa sira.gun.
 * İşlenen, işlenen kg, yağ, yağlı kg, yağsız, günlük randıman ve "bugün işlenen" sıkım ücreti bu güne yazılır.
 * Gelen, gelen kg, iptal, bekleme, sıra no ve kod geliş gününde (sira.gun) kalır. Web eşi: web/sira/yaghane/js/gunHesap.js.
 */
export function bitisGunu(s, baslangic) {
  if (!s) {
    return null;
  }
  const ms = Number(s.bitis);
  if (s.bitis !== null && s.bitis !== undefined && s.bitis !== "" && Number.isFinite(ms) && ms > 0) {
    return yaghaneGunu(ms, baslangic);
  }
  return s.gun || null;
}

/** YD19.3: Bir sıra o yağhane gününde mi bitti (durum bitti ve bitiş günü = gun)? */
export function gununBiteni(s, gun, baslangic) {
  return Boolean(s) && s.durum === "bitti" && bitisGunu(s, baslangic) === gun;
}

/** YD19.3: yaghaneGunu'nun SQL karşılığı için bitis'e eklenecek kaydırma (ms): Türkiye saati − gün başlangıcı. */
export function gunKaydirmaMs(baslangic) {
  return TR_OFFSET_MS - dakikaOf(baslangic) * DAKIKA;
}

/** Bir önceki yağhane günü. */
export function oncekiGun(gun) {
  const ms = Date.parse(gun + "T00:00:00Z");
  return isoTarih(ms - GUN_MS);
}

/** n gün önceki yağhane günü (YYYY-AA-GG). */
export function gunGeri(gun, n) {
  const ms = Date.parse(gun + "T00:00:00Z");
  return isoTarih(ms - n * GUN_MS);
}

/** Bir sonraki yağhane günü (YYYY-AA-GG). */
export function sonrakiGun(gun) {
  const ms = Date.parse(gun + "T00:00:00Z");
  return isoTarih(ms + GUN_MS);
}

/** Bir yağhane gününün başladığı an (ms): Türkiye saatiyle gün başlangıcı (varsayılan 05:00). */
export function gunBasiMs(gun, baslangic) {
  const ms = Date.parse(gun + "T00:00:00Z");
  return ms - TR_OFFSET_MS + dakikaOf(baslangic) * DAKIKA;
}

/** Türkiye saatiyle "SS:DD". */
export function saatDakika(ms) {
  return new Date(ms + TR_OFFSET_MS).toISOString().slice(11, 16);
}

/** Gece aralığı (Türkiye saati): 22:00 dahil, 05:00 hariç. */
export const GECE_BASLANGIC_SAAT = 22;
export const GECE_BITIS_SAAT = 5;

/** Türkiye saatiyle gece mi (22:00–05:00)? Patron bildiriminin gece kuralı buna bakar. */
export function geceMi(ms) {
  const saat = new Date(ms + TR_OFFSET_MS).getUTCHours();
  return saat >= GECE_BASLANGIC_SAAT || saat < GECE_BITIS_SAAT;
}

/** Bulut kotası UTC gece yarısı sıfırlanır: istek sayacı UTC takvim gününe göre tutulur. */
export function utcGunu(ms) {
  return isoTarih(ms);
}
