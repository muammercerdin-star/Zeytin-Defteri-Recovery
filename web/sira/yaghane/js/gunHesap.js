// YD19.3: Yağhane günü ve bitiş günü — saf yardımcılar (DOM, ağ, depolama yok). Sunucu eşi: cloud/zeytin-sira/src/zaman.mjs.
// Bitiş günü = yaghaneGunu(bitis, gun_baslangic); bitis boşsa sira.gun. İşlenen, kilo, yağ, randıman ve "bugün işlenen"
// sıkım ücreti bu güne yazılır. Gelen, iptal, bekleme, sıra no ve kod geliş gününde (sira.gun) kalır.

export const TR_OFFSET_MS = 3 * 60 * 60 * 1000;
export const DAKIKA_MS = 60 * 1000;

const SAAT_DESENI = /^([01][0-9]|2[0-3]):([0-5][0-9])$/;

/** "05:30" → 330 dakika; geçersizse varsayılan 05:00. */
export function baslangicDakikasi(baslangic) {
  const m = SAAT_DESENI.exec(String(baslangic || ""));
  if (!m) {
    return 5 * 60;
  }
  return Number(m[1]) * 60 + Number(m[2]);
}

/** Yağhane günü (YYYY-AA-GG): Europe/Istanbul (UTC+3) saatinden gün başlangıcı çıkarılır. */
export function yaghaneGunu(ms, baslangic) {
  const kaydir = baslangicDakikasi(baslangic) * DAKIKA_MS;
  return new Date(Number(ms) + TR_OFFSET_MS - kaydir).toISOString().slice(0, 10);
}

/** Bir sıranın bitiş günü; bitis boşsa geliş günü (sira.gun), o da yoksa null. */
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

/** Satır "gun" yağhane gününde mi bitti? gun boşsa ya da satırın günü bilinmiyorsa bugüne sayılır (eski davranış). */
export function gununBiteni(s, gun, baslangic) {
  if (!s || s.durum !== "bitti") {
    return false;
  }
  const bg = bitisGunu(s, baslangic);
  return !gun || !bg || bg === gun;
}

/** /gun cevabının gün başlangıcı (ayar.gun_baslangic); yoksa varsayılan. */
export function veriBaslangic(veri) {
  return veri && veri.ayar && veri.ayar.gun_baslangic ? veri.ayar.gun_baslangic : "05:00";
}
