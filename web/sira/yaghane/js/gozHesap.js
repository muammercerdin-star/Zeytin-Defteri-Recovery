export const VARSAYILAN_GOZ = {
  adet: 8,
  hedef_kg: 700,
  en_cok_kg: 1000,
  sure_dk: 75,
};

function tamSayi(deger, varsayilan) {
  const n = Number(deger);
  if (!Number.isFinite(n)) {
    return varsayilan;
  }
  return Math.trunc(n);
}

/** Göz paneli açık mı: /gun cevabında goz nesnesi varsa açıktır. */
export function gozPaneliAcikMi(veri) {
  if (!veri || !veri.goz || typeof veri.goz !== "object") {
    return false;
  }
  const adet = tamSayi(veri.goz.adet, 0);
  return adet >= 1 && adet <= 12;
}

/** Yalnız patron (cihaz ve destek oturumu hariç) göz ayarını görür ve değiştirir. */
export function patronGozYetkiliMi(veri, destek = false) {
  if (!veri || destek || veri.destek || veri.cihaz) {
    return false;
  }
  return Boolean(veri.yetki && veri.yetki.ben_patron === true);
}

/** Sıra çevrimdışı kuyrukta gönderim bekliyor mu. */
export function cevrimdisiIsMi(satir, veri = null) {
  if (veri && veri.cevrimdisi) {
    return true;
  }
  if (!satir) {
    return false;
  }
  return Boolean(satir.gecici || satir.bekliyor);
}

export function asama(s) {
  return s.asama === "malaksorde" ? "Malaksörde" : "Havuzda";
}

export function gozYeri(s, goz) {
  const liste = goz.atama.filter(a => a.sira_id === s.id);
  return liste.length ? "Göz " + liste.map(a => a.goz_no).join(", ") : "";
}

export function hatOzeti(isler) {
  const sayi = isler.filter(s => s.asama === "malaksorde").length;
  return "Havuzda " + (isler.length - sayi) + " · Malaksörde " + sayi;
}

export function ilerleme(s) {
  if (!s.goz_dolum) {
    return s.goz_plan + " göz bekliyor";
  }
  if (s.goz_dolum === s.goz_plan) {
    return s.goz_plan + " göz doldu";
  }
  if (s.goz_dolum > s.goz_plan) {
    return s.goz_dolum + " dolum · plan " + s.goz_plan;
  }
  const ek = ["ı", "i", "si", "ü", "ü", "i", "sı", "si", "i", "u"];
  const n = s.goz_dolum;
  const onlar = ["ı", "u", "si", "u", "ı", "si", "ı", "i", "i", "ı"];
  const son = n % 10 ? ek[n % 10] : onlar[Math.floor(n / 10) % 10];
  return s.goz_plan + " gözün " + n + "'" + son + " doldu";
}

export function gidenIs(isler, secim) {
  const sirali = [...isler].sort((a, b) => a.baslama - b.baslama || a.id - b.id);
  return sirali.find(s => s.id === secim?.id && s.baslama === secim.baslama)
    || sirali.find(s => s.goz_dolum < s.goz_plan)
    || sirali[0];
}

export function bitisYazisi(a, simdi) {
  if (a.bitis_ms == null) {
    return "–";
  }
  const saat = new Date(a.bitis_ms + 10800000).toISOString().slice(11, 16);
  const dk = Math.ceil((a.bitis_ms - simdi) / 60000);
  return saat + " · " + (dk > 0 ? dk + " dk kaldı" : "Süresi doldu · boşaltılmayı bekliyor");
}
