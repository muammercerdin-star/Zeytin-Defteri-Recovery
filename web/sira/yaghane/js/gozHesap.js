// YD65 — Makine gözleri için saf hesap işlevleri (öneri, süre, duraklatma, pay, doluluk, özet ve gözsüz işler).
// DOM, ağ ve tarayıcı yan etkisi içermez; hem ekran hem birim testleri doğrudan kullanır.

export const VARSAYILAN_GOZ = {
  adet: 8,
  hedef_kg: 700,
  en_cok_kg: 1000,
  sure_dk: 75,
};

export const RENK_SAYISI = 6;
const DAKIKA_MS = 60 * 1000;

function tamSayi(deger, varsayilan) {
  const n = Number(deger);
  if (!Number.isFinite(n)) {
    return varsayilan;
  }
  return Math.trunc(n);
}

export function kgMetni(deger) {
  const n = Math.round(Number(deger) || 0);
  return n.toLocaleString("tr-TR") + " kg";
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

/** Sıra numarasına göre sabit 6 çerçeve rengi sınıfı (1..6). */
export function gozRenkNo(siraNo) {
  const n = Math.abs(tamSayi(siraNo, 0));
  return (n % RENK_SAYISI) + 1;
}

/** Üst özet metni: "8 göz · 5 dolu · 3 boş". */
export function gozUstOzetMetni(adet, doluSayi) {
  const toplam = Math.max(1, tamSayi(adet, VARSAYILAN_GOZ.adet));
  const dolu = Math.max(0, Math.min(toplam, tamSayi(doluSayi, 0)));
  const bos = Math.max(0, toplam - dolu);
  return toplam + " göz · " + dolu + " dolu · " + bos + " boş";
}

/** Göz başına kilo payı ve metni (pay veritabanında saklanmaz, kilo / göz sayısı olarak hesaplanır). */
export function gozPayHesabi(toplamKg, gozSayisi, enCokKg) {
  const kgDeger = Math.max(0, Number(toplamKg) || 0);
  const bolen = Math.max(1, tamSayi(gozSayisi, 1));
  const tavan = Math.max(1, Number(enCokKg) || VARSAYILAN_GOZ.en_cok_kg);
  const payKg = kgDeger / bolen;
  const yuvarlak = Math.round(payKg);
  const tamBolundu = Math.abs(payKg - yuvarlak) < 0.05;
  const onEk = tamBolundu ? "" : "~";
  const metin = onEk + yuvarlak.toLocaleString("tr-TR") + " kg";
  const hamOran = payKg / tavan;
  const oran = Math.max(0, Math.min(1, hamOran));
  const seviye = Math.round((oran * 100) / 5) * 5;
  return {
    payKg,
    metin,
    oran,
    seviye,
  };
}

/**
 * Boş göz numaralarını (1..adet arasında, küçükten büyüğe) döner.
 * atamaHaritasi: Map<gozNo, siraSatiri>
 */
export function bosGozNumaralari(adet, atamaHaritasi) {
  const toplam = Math.max(1, Math.min(12, tamSayi(adet, VARSAYILAN_GOZ.adet)));
  const sonuc = [];
  for (let no = 1; no <= toplam; no++) {
    if (!atamaHaritasi || !atamaHaritasi.has(no)) {
      sonuc.push(no);
    }
  }
  return sonuc;
}

/**
 * Öneri hesabı:
 * Göz sayısı = en az 1, kilo / en_cok_kg sınırını aşmayan ve hedef_kg'ye en yakın bölüm;
 * boş ve küçük numaralı gözler seçilir.
 * Örnekler (hedef=700, en_cok=1000): 300 kg -> 1 göz, 1.400 kg -> 2 göz, 1.800 kg -> 3 göz.
 * Yer yetmezse gozler: [] ve açık Türkçe neden döner.
 */
export function gozOnerisi(zeytinKg, gozAyar, bosGozler) {
  const kgDeger = Number(zeytinKg) || 0;
  const ayar = gozAyar || VARSAYILAN_GOZ;
  const adet = Math.max(1, Math.min(12, tamSayi(ayar.adet, VARSAYILAN_GOZ.adet)));
  const hedef = Math.max(1, Number(ayar.hedef_kg) || VARSAYILAN_GOZ.hedef_kg);
  const enCok = Math.max(1, Number(ayar.en_cok_kg) || VARSAYILAN_GOZ.en_cok_kg);
  const siraliBos = Array.isArray(bosGozler)
    ? [...bosGozler].map((x) => Number(x)).filter((x) => Number.isInteger(x) && x >= 1 && x <= adet).sort((a, b) => a - b)
    : [];

  if (kgDeger <= 0) {
    return {
      gozSayisi: 0,
      gozler: [],
      neden: "Kilo bilgisi bekleniyor.",
    };
  }

  const gerekliEnAz = Math.max(1, Math.ceil(kgDeger / enCok));
  if (gerekliEnAz > adet) {
    return {
      gozSayisi: 0,
      gozler: [],
      neden: kgMetni(kgDeger) + " için en az " + gerekliEnAz + " göz gerekir; makinede " + adet + " göz var.",
    };
  }

  if (siraliBos.length === 0) {
    return {
      gozSayisi: 0,
      gozler: [],
      neden: "Boş göz yok; tüm gözler dolu.",
    };
  }

  if (gerekliEnAz > siraliBos.length) {
    return {
      gozSayisi: 0,
      gozler: [],
      neden: "Yer yetmiyor: " + kgMetni(kgDeger) + " için en az " + gerekliEnAz + " boş göz gerekir, şu an " + siraliBos.length + " göz boş.",
    };
  }

  let enIyiN = gerekliEnAz;
  let enIyiFark = Infinity;
  for (let n = gerekliEnAz; n <= siraliBos.length; n++) {
    const pay = kgDeger / n;
    if (pay > enCok) {
      continue;
    }
    const fark = Math.abs(pay - hedef);
    if (fark < enIyiFark) {
      enIyiFark = fark;
      enIyiN = n;
    }
  }

  return {
    gozSayisi: enIyiN,
    gozler: siraliBos.slice(0, enIyiN),
    neden: "",
  };
}

/**
 * Süre ve ilerleme hesabı:
 * baslama + sure_dk toplam süresinden birikmiş durak_ms ve varsa açık ara (duraklama) düşülür.
 * Süre dolunca "Süresi doldu" döner (kendiliğinden bitirmez). Açık arada "Duraklatıldı" döner.
 */
export function gozSureHesabi(satir, sureDk, duraklama, simdiMs) {
  const baslama = Number(satir && satir.baslama) || 0;
  const dakika = Math.max(1, Number(sureDk) || VARSAYILAN_GOZ.sure_dk);
  const toplamMs = dakika * DAKIKA_MS;
  const birikmisDurak = Math.max(0, Number(satir && satir.durak_ms) || 0);
  const simdi = Number(simdiMs) || 0;
  const araBas = duraklama ? Number(duraklama) : 0;
  const arada = araBas > 0;
  let acikAraMs = 0;
  if (arada && simdi > baslama) {
    const baslangicSiniri = Math.max(baslama, araBas);
    acikAraMs = Math.max(0, simdi - baslangicSiniri);
  }
  const hamGecen = baslama > 0 ? Math.max(0, simdi - baslama) : 0;
  const gecenMs = Math.max(0, hamGecen - birikmisDurak - acikAraMs);
  const kalanMs = !arada && satir?.goz_bitis_ms ? satir.goz_bitis_ms - simdi : toplamMs - gecenMs;
  const suresiDoldu = kalanMs <= 0;
  const hamYuzde = toplamMs > 0 ? Math.round((gecenMs / toplamMs) * 100) : 0;
  const ilerleme = Math.max(0, Math.min(100, hamYuzde));
  const kalanDk = suresiDoldu ? 0 : Math.max(1, Math.ceil(kalanMs / DAKIKA_MS));

  let durumMetni = "İşleniyor";
  let sureMetni = (satir?.tahmini ? "Bitiş ~" + satir.tahmini + " · " : "Kalan ~") + kalanDk + " dk";
  if (arada) {
    durumMetni = "Duraklatıldı";
    sureMetni = "Duraklatıldı";
  } else if (suresiDoldu) {
    durumMetni = "Süresi doldu";
    sureMetni = "Süresi doldu";
  }

  return {
    gecenMs,
    kalanMs: Math.max(0, kalanMs),
    kalanDk,
    ilerleme,
    arada,
    suresiDoldu,
    durumMetni,
    sureMetni,
  };
}

/** Gözsüz iş uyarı satırı metni: "Sıra 17 · Nihat Sezer · gözü seçilmedi" (ad yoksa adsız). */
export function gozsuzIsMetni(satir, ad) {
  const no = satir && satir.sira_no ? "Sıra " + satir.sira_no : "Sıra";
  const temizAd = typeof ad === "string" ? ad.trim() : "";
  if (temizAd) {
    return no + " · " + temizAd + " · gözü seçilmedi";
  }
  return no + " · gözü seçilmedi";
}

/**
 * /gun verisinden aktif işleniyor satırlarını, göz atamalarını, gözsüz işleri ve sıradaki ilk müşteriyi çıkarır.
 * Yalnız hâlâ 'isleniyor' olan sıraların gözleri dolu sayılır.
 */
export function gozDurumuCoz(veri) {
  if (!gozPaneliAcikMi(veri)) {
    return null;
  }
  const goz = veri.goz;
  const adet = Math.max(1, Math.min(12, tamSayi(goz.adet, VARSAYILAN_GOZ.adet)));
  const sira = Array.isArray(veri.sira) ? veri.sira : [];
  const islenenler = sira.filter((x) => x && x.durum === "isleniyor");
  islenenler.sort((a, b) => (Number(a.baslama) || 0) - (Number(b.baslama) || 0));
  const islenenHarita = new Map();
  for (const s of islenenler) {
    islenenHarita.set(s.id, s);
  }

  const gozdenSiraya = new Map();
  const siradanGozlere = new Map();
  const atamaListesi = Array.isArray(goz.atama) ? goz.atama : [];
  for (const kayit of atamaListesi) {
    const no = tamSayi(kayit && kayit.goz_no, 0);
    const sid = kayit ? kayit.sira_id : null;
    if (no < 1 || no > adet || !islenenHarita.has(sid) || gozdenSiraya.has(no)) {
      continue;
    }
    const bagli = islenenHarita.get(sid);
    gozdenSiraya.set(no, bagli);
    let liste = siradanGozlere.get(sid);
    if (!liste) {
      liste = [];
      siradanGozlere.set(sid, liste);
    }
    liste.push(no);
  }
  for (const liste of siradanGozlere.values()) {
    liste.sort((a, b) => a - b);
  }

  const gozsuzler = islenenler.filter((s) => !siradanGozlere.has(s.id));
  const gozluler = islenenler.filter((s) => siradanGozlere.has(s.id));

  const bekleyenler = sira.filter((x) => x && x.durum === "sirada");
  bekleyenler.sort((a, b) => (Number(a.konum) || 0) - (Number(b.konum) || 0));
  const siradaki = bekleyenler.length > 0 ? bekleyenler[0] : null;
  const bosGozler = bosGozNumaralari(adet, gozdenSiraya);

  return {
    adet,
    hedefKg: Math.max(1, Number(goz.hedef_kg) || VARSAYILAN_GOZ.hedef_kg),
    enCokKg: Math.max(1, Number(goz.en_cok_kg) || VARSAYILAN_GOZ.en_cok_kg),
    sureDk: Math.max(1, Number(goz.sure_dk) || VARSAYILAN_GOZ.sure_dk),
    duraklama: veri.ayar && veri.ayar.duraklama ? Number(veri.ayar.duraklama) : null,
    doluSayi: gozdenSiraya.size,
    bosGozler,
    gozdenSiraya,
    siradanGozlere,
    islenenler,
    gozsuzler,
    gozluler,
    siradaki,
  };
}
