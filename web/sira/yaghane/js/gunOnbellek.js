// YD18.1 (S1) — /api/yaghane/gun istemci ETag / 304 önbelleği ve zamana bağlı alanların yerel hesabı.
// - Değişmediyse sunucudan 304 döner (~3-5 satır okuma); simdi, saat, sira[].tahmini ve ozet.biter burada
//   sunucudaki tahmin.mjs / zaman.mjs ile bire bir aynı saf kuralla yeniden hesaplanır.
// - Güvenlik ağı: her ekran en geç 5 dakikada bir tam /gun (If-None-Match olmadan) alır.
// - Destek oturumu, aktif destek penceresi, süresi dolmuş bekleyen davet veya gün dönümünde 304 atlanır.

const TR_OFFSET_MS = 3 * 60 * 60 * 1000;
const DAKIKA = 60 * 1000;
const SAAT = 60 * DAKIKA;
const GUN_MS = 24 * SAAT;
const YUVARLAMA_MS = 10 * DAKIKA;
const SAAT_DESENI = /^([01][0-9]|2[0-3]):([0-5][0-9])$/;
const GUNLER = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];
const AYLAR = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];

/** En geç 5 dakikada bir tam /gun alma güvenlik ağı (ekran_surum ve cihaz.son_gorulme kalp atışlarını da taşır). */
export const GUVENLIK_AGI_MS = 5 * DAKIKA;

const durum = {
  etag: null,
  veri: null,
  sonTamZaman: 0,
};

function dakikaOf(text) {
  const m = SAAT_DESENI.exec(text);
  if (!m) {
    return 5 * 60;
  }
  return Number(m[1]) * 60 + Number(m[2]);
}

function trSaatDakika(ms) {
  return new Date(ms + TR_OFFSET_MS).toISOString().slice(11, 16);
}

function yaghaneGunuYerel(ms, baslangic) {
  const kaydir = dakikaOf(baslangic) * DAKIKA;
  return new Date(ms + TR_OFFSET_MS - kaydir).toISOString().slice(0, 10);
}

function kapasiteOf(kapasite) {
  const k = Number(kapasite);
  if (!Number.isFinite(k) || k <= 0) {
    return 1200;
  }
  return k;
}

function etkinBaslama(satir, simdi) {
  const bas = Number(satir.baslama || simdi);
  return bas + Math.max(0, Number(satir.durak_ms) || 0);
}

function kalanKg(satir, kapasite, simdi) {
  const k = kapasiteOf(kapasite);
  const gecen = Math.max(0, simdi - etkinBaslama(satir, simdi));
  const islenen = (gecen / SAAT) * k;
  return Math.max(0, Number(satir.kg) - islenen);
}

function tahminEtYerel(satirlar, kapasite, simdi, goz) {
  const k = kapasiteOf(kapasite);
  const isleniyor = satirlar.filter((s) => s.durum === "isleniyor");
  const sirada = satirlar.filter((s) => s.durum === "sirada");
  sirada.sort((a, b) => Number(a.konum) - Number(b.konum));
  const byId = {};
  let kalan = 0;
  for (const s of isleniyor) {
    kalan += kalanKg(s, k, simdi);
    if (s.goz_bitis_ms === null) {
      byId[s.id] = { bitis: null };
      continue;
    }
    const bitis = s.goz_bitis_ms ?? (etkinBaslama(s, simdi) + (Number(s.kg) / k) * SAAT);
    byId[s.id] = { baslangic: Number(s.baslama || simdi), bitis: Math.max(simdi, bitis) };
  }
  let imlec = simdi + (kalan / k) * SAAT;
  for (const s of sirada) {
    const sure = (Number(s.kg) / k) * SAAT;
    const bitis = imlec + Math.max(sure, (goz?.sure_dk || 0) * DAKIKA);
    byId[s.id] = { baslangic: imlec, bitis };
    imlec += sure;
  }
  return { byId, kuyrukSonu: imlec, bekleyen: sirada.length };
}

function gosterilenGunYerel(ms, simdi) {
  const yuvar = Math.ceil(ms / YUVARLAMA_MS) * YUVARLAMA_MS;
  const saat = trSaatDakika(yuvar);
  const a = new Date(yuvar + TR_OFFSET_MS).toISOString().slice(0, 10);
  const b = new Date(simdi + TR_OFFSET_MS).toISOString().slice(0, 10);
  const fark = Math.round((Date.parse(a + "T00:00:00Z") - Date.parse(b + "T00:00:00Z")) / GUN_MS);
  if (fark <= 0) {
    return saat;
  }
  if (fark === 1) {
    return "yarın " + saat;
  }
  const tr = new Date(yuvar + TR_OFFSET_MS);
  if (fark < 7) {
    return GUNLER[tr.getUTCDay()] + " " + saat;
  }
  return tr.getUTCDate() + " " + AYLAR[tr.getUTCMonth()] + " " + saat;
}

/**
 * 304 Not Modified sonrasında önbellekteki /gun verisinin dakika/saatle değişen alanlarını
 * (simdi, saat, sira[].tahmini, ozet.biter) sunucu zamanına göre yerel olarak yeniler.
 */
export function gunZamanGuncelle(veri, simdi) {
  if (!veri || typeof veri !== "object") {
    return null;
  }
  const an = Number(simdi);
  if (!Number.isFinite(an)) {
    return veri;
  }
  const ayar = veri.ayar || {};
  const duraklama = ayar.duraklama;
  const kapasite = ayar.kapasite_kg_saat;
  const satirlar = Array.isArray(veri.sira) ? veri.sira : [];
  const t = tahminEtYerel(satirlar, kapasite, an, veri.goz);
  const yeniSira = satirlar.map((s) => {
    const tah = duraklama ? null : t.byId[s.id];
    let tahmini = null;
    if (tah && s.durum === "sirada") {
      tahmini = gosterilenGunYerel(tah.baslangic, an);
    }
    if (tah?.bitis != null && s.durum === "isleniyor") {
      tahmini = gosterilenGunYerel(tah.bitis, an);
    }
    return { ...s, tahmini };
  });
  const isleniyorVar = satirlar.some((s) => s.durum === "isleniyor");
  const ozet = { ...veri.ozet, biter: null };
  if (!duraklama && (t.bekleyen > 0 || isleniyorVar)) {
    let son = t.kuyrukSonu;
    if (veri.goz || (isleniyorVar && satirlar.some(s => s.goz_bitis_ms !== undefined))) {
      const akis = veri.goz?.akis || satirlar.some(s => s.goz_bitis_ms === null);
      if (akis && !t.bekleyen) {
        son = null;
      }
      ozet.kuyruk_sonu = gosterilenGunYerel(t.kuyrukSonu, an);
      for (const s of satirlar) {
        if (t.byId[s.id] && t.byId[s.id].bitis != null) {
          son = Math.max(son ?? an, t.byId[s.id].bitis);
        }
      }
    }
    const belirsiz = satirlar.some(s => s.durum === "isleniyor" && s.goz_plan === null);
    ozet.biter = belirsiz || son == null ? null : gosterilenGunYerel(son, an);
  }
  return {
    ...veri,
    simdi: an,
    saat: trSaatDakika(an),
    ozet,
    sira: yeniSira,
  };
}

/**
 * Son tam /gun yanıtını ve ETag değerini belleğe kaydeder.
 * YD18.2 güvenlik: destek: true oturumu önbelleğe "kilit açık" anlamında yazılmaz; önbellek temizlenir.
 */
export function gunOnbellekKaydet(etag, veri, simdi = Date.now()) {
  if (!etag || !veri || typeof veri !== "object" || veri.destek === true) {
    durum.etag = null;
    durum.veri = null;
    durum.sonTamZaman = 0;
    return;
  }
  const temiz = { ...veri };
  delete temiz.destek;
  delete temiz.destek_bitis;
  durum.etag = String(etag);
  durum.veri = temiz;
  durum.sonTamZaman = Number(simdi) || Date.now();
}

/**
 * Bir sonraki /gun isteğinde If-None-Match gönderilsin mi?
 * 5 dk güvenlik ağı, destek oturumu, açık destek penceresi, süresi dolan bekleyen davet veya gün dönümünde null döner.
 */
export function gunIfNoneMatch(simdi = Date.now()) {
  if (!durum.etag || !durum.veri) {
    return null;
  }
  const an = Number(simdi) || Date.now();
  if (an - durum.sonTamZaman >= GUVENLIK_AGI_MS) {
    return null;
  }
  const v = durum.veri;
  if (v.destek) {
    return null;
  }
  if (v.destek_ekrani && v.destek_ekrani.acik) {
    return null;
  }
  if (Array.isArray(v.bekleyen_davetler) && v.bekleyen_davetler.some((d) => Number(d.bitis) <= an)) {
    return null;
  }
  const baslangic = (v.ayar && v.ayar.gun_baslangic) || "05:00";
  if (v.gun && yaghaneGunuYerel(an, baslangic) !== v.gun) {
    return null;
  }
  return durum.etag;
}

/** Sunucudan 304 gelince önbellekteki veriyi yeni sunucu zamanıyla günceller; destek alanını asla taşımaz. */
export function gunOtuzDortUygula(yeniEtag, sunucuSimdi) {
  if (!durum.veri) {
    return null;
  }
  if (yeniEtag) {
    durum.etag = String(yeniEtag);
  }
  const taze = gunZamanGuncelle(durum.veri, sunucuSimdi);
  if (taze && typeof taze === "object") {
    delete taze.destek;
    delete taze.destek_bitis;
  }
  durum.veri = taze;
  return taze;
}

/** Oturum çıkışı, 401 veya testler için önbelleği sıfırlar. */
export function gunOnbellekTemizle() {
  durum.etag = null;
  durum.veri = null;
  durum.sonTamZaman = 0;
}

/** Testler için mevcut önbellek özeti. */
export function gunOnbellekDurumu() {
  return { etag: durum.etag, sonTamZaman: durum.sonTamZaman, dolu: Boolean(durum.veri) };
}
