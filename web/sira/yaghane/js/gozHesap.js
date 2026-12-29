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

export function ilerleme(s, goz) {
  if (s.goz_plan === null) {
    return (s.goz_dolum || 0) + " göz doldu · net bekleniyor";
  }
  if (!s.goz_dolum) {
    return s.goz_plan + " göz bekliyor";
  }
  const yer = gozYeri(s, goz);
  if (!yer) {
    return s.dokuldu_ms != null && s.goz_dolum >= s.goz_plan
      ? "Sıkım sürüyor"
      : s.goz_dolum + " göz boşaldı · yeni göz bekliyor";
  }
  const eksik = s.goz_plan - s.goz_dolum;
  const bos = s.goz_dolum - goz.atama.filter(a => a.sira_id === s.id).length;
  const ek = eksik > 0 ? eksik + " göz daha bekliyor" : bos ? bos + " göz boşaldı" : "";
  return yer + " dolu" + (ek ? " · " + ek : "");
}

export function gozAdaylari(isler) {
  return isler.filter(s => s.goz_plan === null || s.goz_dolum < s.goz_plan)
    .sort((a, b) => a.baslama - b.baslama || a.id - b.id);
}

// Dolum artışı ve yenileme, aynı işler aday kaldıkça ustanın seçimini bozmaz.
export function adayImzasi(adaylar) {
  return JSON.stringify(adaylar.map(s => [s.id, s.baslama]));
}

export function gidenIs(isler, secim, adaylar = gozAdaylari(isler)) {
  const ilk = adaylar[0];
  if (secim) {
    const secili = isler.find(s => s.id === secim.id && s.baslama === secim.baslama);
    if (secili && (adaylar.includes(secili) || secim.ekDolum === secili.goz_dolum)) {
      return secili;
    }
  }
  // Araç boşalmış olsa da havuzdaki son hamur hâlâ göze girebilir.
  if (adaylar.length > 1 && ilk.goz_plan === null && ilk.dokuldu_ms != null) {
    return undefined;
  }
  return ilk;
}

export function iyelikliAd(isim) {
  const ses = isim.toLocaleLowerCase("tr").match(/[aeıioöuü]/g)?.pop();
  const ek = { a: "ın", ı: "ın", o: "un", u: "un", ö: "ün", ü: "ün" }[ses] || "in";
  return isim + "'" + (/[aeıioöuü]$/i.test(isim) ? "n" : "") + ek;
}

export function bitisYazisi(a, simdi) {
  if (a.bitis_ms == null) {
    return "–";
  }
  const saat = new Date(a.bitis_ms + 10800000).toISOString().slice(11, 16);
  const dk = Math.ceil((a.bitis_ms - simdi) / 60000);
  return saat + " · " + (dk > 0 ? dk + " dk kaldı" : "Süresi doldu · boşaltılmayı bekliyor");
}

export function yagAkisiAcikMi(goz) {
  return Boolean(goz && goz.yag === true);
}

export function yagaGidenAtama(goz) {
  if (!goz || !Array.isArray(goz.atama)) {
    return null;
  }
  return goz.atama.find(a => a && a.yag_ms != null) || null;
}

export function yagaGidenGoz(goz, sira) {
  const atama = yagaGidenAtama(goz);
  if (!atama) {
    return null;
  }
  const liste = Array.isArray(sira) ? sira : [];
  const satir = liste.find(s => s && s.id === atama.sira_id && s.durum === "isleniyor");
  if (!satir) {
    return null;
  }
  return { atama, satir };
}

export function yagSureDakika(a, simdi) {
  if (!a || a.yag_ms == null) {
    return null;
  }
  return Math.max(0, Math.floor((simdi - a.yag_ms) / 60000));
}

export function yagSureYazisi(a, simdi) {
  const dk = yagSureDakika(a, simdi);
  if (dk == null) {
    return "";
  }
  return "Yağa gidiyor · " + dk + " dk";
}

// Her gözün son uyarılan dolumunu tutar. Sayfa yenilenince de aynı dolum sessiz kalır.
export function sureUyarisi(depo, fabrika, a, simdi) {
  if (a.yag_ms != null || a.bitis_ms == null || a.bitis_ms > simdi) {
    return false;
  }
  const anahtar = "zs_goz_ses_" + fabrika + "_" + a.goz_no;
  const dolum = a.sira_id + "-" + a.dolum_ms;
  if (depo.getItem(anahtar) === dolum) {
    return false;
  }
  depo.setItem(anahtar, dolum);
  return true;
}
