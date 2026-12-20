// Makine ve bakım ekranı için saf hesap ve içerik yardımcıları (T13).
// DOM, istek, depolama ve şifreleme YOK; tarayıcıda bakim.js, Node'da tests/sira_web aynısını sınar.
//
// Şifreli içerik (bakim_kayit.veri_sifreli; sunucu görmez):
//   { yapilan_is, degisen_parca, usta_adi, tutar_kurus, not, iptal_sebep? }
import { masrafNesnesi } from "./kasaHesap.js";

export const MAKINE_TURLERI = {
  DEKANTOR: "Dekantör",
  MALAKSOR: "Malaksör",
  KIRICI: "Kırıcı",
  SEPARATOR: "Separatör",
  KANTAR: "Kantar",
  DIGER: "Diğer",
};

export const BAKIM_TURLERI = {
  PERIYODIK: "Periyodik",
  ARIZA: "Arıza",
  PARCA: "Parça değişimi",
};

export const BAKIM_SARI_ESIK = 80;
export const BAKIM_KIRMIZI_ESIK = 90;
export const BAKIM_UYARI_ORAN = 0.1;
export const BAKIM_METIN_EN_COK = 160;
const TR_OFFSET_MS = 3 * 60 * 60 * 1000;

function sayi(n) {
  const x = Number(n);
  return Number.isFinite(x) ? x : 0;
}

function metin(deger) {
  return String(deger === undefined || deger === null ? "" : deger)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, BAKIM_METIN_EN_COK);
}

/** %5'lik CSS genişlik basamağı (.panel-g-0..100). */
export function besBasamak(yuzde) {
  const y = Math.min(100, Math.max(0, sayi(yuzde)));
  const b = Math.round(y / 5) * 5;
  if (y > 0 && b === 0) {
    return 5;
  }
  return b;
}

export function makineTuruAdi(tur) {
  return MAKINE_TURLERI[tur] || "Diğer";
}

export function bakimTuruAdi(tur) {
  return BAKIM_TURLERI[tur] || String(tur || "");
}

/** Saat değeri tr-TR biçiminde ("480", "12,5"). */
export function saatSayi(deger) {
  const yuvarli = Math.round(sayi(deger) * 10) / 10;
  return yuvarli.toLocaleString("tr-TR", { maximumFractionDigits: 1 });
}

/** Dakikayı okunur duruş süresine çevirir ("0 dk", "45 dk", "3 sa 10 dk"). */
export function sureYazisi(dk) {
  const toplam = Math.max(0, Math.round(sayi(dk)));
  if (toplam < 60) {
    return toplam + " dk";
  }
  const saat = Math.floor(toplam / 60);
  const kalan = toplam % 60;
  if (kalan === 0) {
    return saat + " sa";
  }
  return saat + " sa " + kalan + " dk";
}

/** Türkiye takvimine göre sezon başlangıç günü (1 Eylül, YYYY-AA-GG). */
export function sezonBaslangicGunu(bugun) {
  if (typeof bugun === "string" && /^\d{4}-\d{2}-\d{2}$/.test(bugun)) {
    const d = new Date(bugun + "T12:00:00Z");
    const yil = d.getUTCMonth() >= 8 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
    return yil + "-09-01";
  }
  return "2026-09-01";
}

function trGun(ms) {
  return new Date(sayi(ms) + TR_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * Tek makinenin sayaç durumu:
 * bakimdanBeri = guncel_saat - son_bakim_saat
 * %80 üstü sarı, %90 üstü kırmızı; kalan <= periyot * 0.1 iken uyari=true.
 */
export function makineDurumu(m) {
  const periyot = Math.max(1, sayi((m && m.periyot_saat) || 500));
  const guncel = Math.max(0, sayi(m && m.guncel_saat));
  const sonBakim = Math.max(0, sayi(m && m.son_bakim_saat));
  const bakimdanBeri = Math.max(0, Math.round((guncel - sonBakim) * 10) / 10);
  const hamKalan = periyot - bakimdanBeri;
  const kalanSaat = Math.max(0, Math.round(hamKalan * 10) / 10);
  const yuzde = Math.round((bakimdanBeri / periyot) * 100);
  const cubukYuzde = Math.min(100, Math.max(0, yuzde));
  const basamak = besBasamak(cubukYuzde);
  const renk = yuzde >= BAKIM_KIRMIZI_ESIK ? "kirmizi" : (yuzde >= BAKIM_SARI_ESIK ? "sari" : "yesil");
  const aktif = m && m.aktif === undefined ? true : Number(m && m.aktif) === 1;
  const uyari = aktif && hamKalan <= periyot * BAKIM_UYARI_ORAN;
  let durumMetni = "Normal";
  if (hamKalan <= 0) {
    durumMetni = "Bakım süresi doldu";
  } else if (uyari) {
    durumMetni = "Bakıma " + saatSayi(kalanSaat) + " saat kaldı";
  } else if (renk === "sari") {
    durumMetni = "Bakım yaklaşıyor (" + saatSayi(kalanSaat) + " saat kaldı)";
  }
  return {
    periyot,
    guncel,
    sonBakim,
    bakimdanBeri,
    kalanSaat,
    yuzde,
    cubukYuzde,
    basamak,
    renk,
    uyari,
    durumMetni,
  };
}

/**
 * #bakim üstündeki 4 özet kartının saf hesabı.
 * YD17.4 (P7c): kasaSatirlari verilirse kasadan doğrudan "Bakım/arıza" (kategori: "bakim") olarak
 * girilmiş masraflar da sezon toplamına eklenir; bakım kaydıyla bağlı (kasa_op_id) satırlar iki kez sayılmaz.
 */
export function bakimOzeti(makineler, kayitlar, hatSaat, bugun, kasaSatirlari = null) {
  let yaklasanSayi = 0;
  for (const m of makineler || []) {
    if (Number(m.aktif) !== 1) {
      continue;
    }
    if (makineDurumu(m).uyari) {
      yaklasanSayi++;
    }
  }
  const sezonBas = sezonBaslangicGunu(bugun);
  let sezonDurusDk = 0;
  let sezonMasrafKurus = 0;
  let cozulemeyen = 0;
  const bagliKasaOplari = new Set();
  for (const k of kayitlar || []) {
    if (!k || Number(k.iptal) === 1) {
      continue;
    }
    if (k.kasa_op_id) {
      bagliKasaOplari.add(String(k.kasa_op_id));
    }
    if (trGun(k.zaman) < sezonBas) {
      continue;
    }
    sezonDurusDk += Math.max(0, Math.round(sayi(k.durus_dk)));
    if (k.cozulemedi) {
      cozulemeyen++;
      continue;
    }
    if (Number.isSafeInteger(k.tutar_kurus) && k.tutar_kurus > 0) {
      sezonMasrafKurus += k.tutar_kurus;
    }
  }
  for (const s of kasaSatirlari || []) {
    if (!s || Number(s.iptal) === 1) {
      continue;
    }
    if (s.kaynak !== "MASRAF") {
      continue;
    }
    if (s.op_id && bagliKasaOplari.has(String(s.op_id))) {
      continue;
    }
    const satirGun = typeof s.gun === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s.gun) ? s.gun : trGun(s.zaman);
    if (satirGun < sezonBas) {
      continue;
    }
    if (s.cozulemedi) {
      cozulemeyen++;
      continue;
    }
    if (s.yon !== "C" || s.kategori !== "bakim") {
      continue;
    }
    if (Number.isSafeInteger(s.tutar_kurus) && s.tutar_kurus > 0) {
      sezonMasrafKurus += s.tutar_kurus;
    }
  }
  return {
    yaklasanSayi,
    sezonDurusDk,
    sezonMasrafKurus,
    cozulemeyen,
    hatSaat: Math.round(sayi(hatSaat) * 10) / 10,
  };
}

/** Şifrelenecek bakım kaydı nesnesi kurar ve doğrular. */
export function bakimNesnesi(g) {
  const yapilanIs = metin(g && g.yapilanIs);
  if (!yapilanIs) {
    return { hata: "Yapılan işi yaz." };
  }
  const degisenParca = metin(g && g.degisenParca);
  const ustaAdi = metin(g && g.ustaAdi);
  const not = metin(g && g.not);
  let tutarKurus = null;
  if (g && g.tutarKurus !== null && g.tutarKurus !== undefined) {
    if (!Number.isSafeInteger(g.tutarKurus) || g.tutarKurus < 0) {
      return { hata: "Masraf tutarı 0 ya da pozitif TL olmalı." };
    }
    tutarKurus = g.tutarKurus > 0 ? g.tutarKurus : null;
  }
  return {
    nesne: {
      yapilan_is: yapilanIs,
      degisen_parca: degisenParca,
      usta_adi: ustaAdi,
      tutar_kurus: tutarKurus,
      not,
    },
  };
}

/** İptal edilen bakım kaydının yeni şifreli içeriği. */
export function bakimIptalNesnesi(eski, sebep) {
  const s = metin(sebep);
  if (!s) {
    return { hata: "İptal sebebi zorunlu." };
  }
  const { cozulemedi, ...temiz } = eski || {};
  void cozulemedi;
  return { nesne: { ...temiz, iptal_sebep: s } };
}

/** Bakım masrafı kasaya yazılacaksa "Bakım/arıza" (kategori: "bakim") kasa nesnesi kurar. */
export function bakimKasaNesnesi(makineAd, yapilanIs, tutarKurus, sekil) {
  const aciklama = metin((makineAd ? makineAd + " · " : "") + (yapilanIs || ""));
  return masrafNesnesi("bakim", tutarKurus, sekil || "nakit", aciklama);
}
