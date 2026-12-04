// Sıra listesinde başka çiftçilere gösterilen ad: "Ali Özdemir" → "Al* Özd**".
// Tarayıcıda (ismin zaten açık olduğu yerde) üretilir; sunucuya yalnız bu maske gider, tam ad gitmez.
// Kural: ilk ad 2 harf + "*", son kelime (soyad) 3 harf + "**"; ortadaki adlar gösterilmez. Yıldız sayısı sabit
// (adın uzunluğu sızmaz) ve her kelimede en az bir harf gizli kalır. Sunucu aynı biçimi MASKE_DESENI ile denetler.

export const MASKE_DESENI = /^\p{L}{1,2}\*( \p{L}{1,3}\*\*)?$/u;

function harfler(kelime) {
  return Array.from(kelime).filter((ch) => /\p{L}/u.test(ch));
}

function parca(kelime, enCok, yildiz) {
  const h = harfler(kelime);
  if (h.length === 0) {
    return "";
  }
  const gosterilen = h.length <= 1 ? 1 : Math.min(enCok, h.length - 1);
  const bas = h[0].toLocaleUpperCase("tr-TR");
  const kalan = h.slice(1, gosterilen).join("").toLocaleLowerCase("tr-TR");
  return bas + kalan + yildiz;
}

/** Tam addan maske; ad boşsa ya da harf yoksa "". */
export function adMaskele(ad) {
  const kelimeler = String(ad || "")
    .trim()
    .split(/\s+/)
    .filter((k) => harfler(k).length > 0);
  if (kelimeler.length === 0) {
    return "";
  }
  const ilk = parca(kelimeler[0], 2, "*");
  if (kelimeler.length === 1) {
    return ilk;
  }
  const son = parca(kelimeler[kelimeler.length - 1], 3, "**");
  return ilk + " " + son;
}
