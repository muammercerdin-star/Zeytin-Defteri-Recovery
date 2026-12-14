// YD14 — Kayıtlı araçlar ve parçalı malda sıralı (fark) tartım saf hesap modülü.
// DOM, tarayıcı depolaması ve ağ isteği yoktur; Node testleri ve tarayıcı aynı kodu çalıştırır.
// KVKK / Sıfır Bilgi: plaka eşleştirmesi yalnız tarayıcıda çözülmüş yerel listeden yapılır.
import { aracTuruTemizle } from "./anahtar.js";
import { boxDaraHesapla } from "./kabulHesap.js";
import { acikTartimlar, plakaAnahtar, plakaBicimle, sayiOku } from "./kantar.js";

export const ARAC_TURLERI = ["Traktör", "Kamyon", "Pikap", "Transit", "Otomobil"];
export const ARAC_GELIS_SEKILLERI = ["dokme", "parcali"];
export const ARAC_NOT_EN_COK = 120;
export const BOS_AGIRLIK_FARK_ORANI = 0.03;
// Araç kantarları 10–20 kg bölmeli olduğundan tutarsızlık uyarısı eşiği max(20 kg, araç farkının %1'i).
export const TUTARSIZLIK_MIN_KG = 20;
export const TUTARSIZLIK_ORANI = 0.01;

const FABRIKA_TUR_ETIKET = {
  traktör: "Fabrika traktörü",
  kamyon: "Fabrika kamyonu",
  pikap: "Fabrika pikabı",
  transit: "Fabrika transiti",
  otomobil: "Fabrika otomobili",
};

function yuvarla2(n) {
  return Math.round(Number(n) * 100) / 100;
}

function bosMu(deger) {
  return deger === null || deger === undefined || String(deger).trim() === "";
}

function kgYaz(n) {
  return Number(n || 0).toLocaleString("tr-TR", { maximumFractionDigits: 1 });
}

function notTemizle(metin) {
  const temiz = String(metin || "").replace(/\s+/g, " ").trim();
  const harfler = Array.from(temiz);
  if (harfler.length > ARAC_NOT_EN_COK) {
    return harfler.slice(0, ARAC_NOT_EN_COK).join("").trim();
  }
  return temiz;
}

/** Kayıtlı araç form girdisini doğrular ve şifrelenecek düz v1 nesnesini üretir. */
export function aracKayitDogrula(girdi) {
  const g = girdi && typeof girdi === "object" ? girdi : {};
  const plaka = plakaBicimle(g.plaka);
  if (!plaka) {
    return { gecerli: false, hata: "Plaka zorunlu." };
  }
  const tur = aracTuruTemizle(g.tur);
  if (!tur) {
    return { gecerli: false, hata: "Araç türü seç ya da yaz." };
  }
  const gelisSekli = g.gelis_sekli === "parcali" ? "parcali" : g.gelis_sekli === "dokme" ? "dokme" : "";
  if (!gelisSekli) {
    return { gecerli: false, hata: "Geliş şekli Dökme ya da Parçalı olmalı." };
  }
  let bosKg = null;
  if (!bosMu(g.bos_kg)) {
    const okunan = sayiOku(g.bos_kg);
    if (okunan === null || okunan < 1 || okunan > 200000) {
      return { gecerli: false, hata: "Boş ağırlık 1 ile 200.000 kg arasında olmalı." };
    }
    bosKg = yuvarla2(okunan);
  }
  const not = notTemizle(g.not);
  return {
    gecerli: true,
    hata: "",
    nesne: {
      v: 1,
      plaka,
      tur,
      gelis_sekli: gelisSekli,
      fabrika_araci: Boolean(g.fabrika_araci),
      bos_kg: bosKg,
      not,
    },
  };
}

/** Çözülmüş araç nesnesinin görünecek tür adı ("Fabrika transiti", "Kamyon", "Fabrika aracı · İveco"). */
export function aracTurEtiketi(aracVeyaTur) {
  if (!aracVeyaTur) {
    return "";
  }
  if (typeof aracVeyaTur === "string") {
    return aracTuruTemizle(aracVeyaTur);
  }
  const tur = aracTuruTemizle(aracVeyaTur.tur);
  if (aracVeyaTur.fabrika_araci) {
    const anahtar = tur.toLocaleLowerCase("tr-TR");
    if (FABRIKA_TUR_ETIKET[anahtar]) {
      return FABRIKA_TUR_ETIKET[anahtar];
    }
    return tur ? "Fabrika aracı · " + tur : "Fabrika aracı";
  }
  return tur;
}

/** Kart ve başlıklar için birleşik araç etiketi: "Fabrika transiti · 45 ABC 467", "Kamyon · 45 ABC 467". */
export function aracBaslikEtiketi(aracVeyaTur, plaka, varsayilan = "Araç") {
  const turEtiket = aracTurEtiketi(aracVeyaTur);
  const p = plakaBicimle(plaka);
  if (turEtiket && p) {
    return turEtiket + " · " + p;
  }
  if (turEtiket) {
    return turEtiket;
  }
  if (p) {
    return p;
  }
  return varsayilan;
}

/** Kayıtlı araç kartı alt özeti: "Fabrika transiti · Parçalı · boş 1.850 kg". */
export function kayitliAracOzeti(arac) {
  if (!arac || arac.cozulemedi) {
    return "";
  }
  const parcalar = [];
  const tur = aracTurEtiketi(arac);
  if (tur) {
    parcalar.push(tur);
  }
  parcalar.push(arac.gelis_sekli === "parcali" ? "Parçalı" : "Dökme");
  if (Number(arac.bos_kg) > 0) {
    parcalar.push("boş " + kgYaz(arac.bos_kg) + " kg");
  }
  return parcalar.join(" · ");
}

/** Tarayıcı belleğindeki çözülmüş araç listesinden plaka eşleştirmesi (sunucuya gitmez). */
export function kayitliAracBul(araclar, plaka) {
  const hedef = plakaAnahtar(plaka);
  if (!hedef || !Array.isArray(araclar)) {
    return null;
  }
  for (const a of araclar) {
    if (!a || a.cozulemedi || !a.plaka) {
      continue;
    }
    if (plakaAnahtar(a.plaka) === hedef) {
      return a;
    }
  }
  return null;
}

/** Aynı plakada başka bir kayıtlı araç var mı (ekleme/düzenleme yinelenme kontrolü). */
export function plakaKayitliMi(araclar, plaka, haricId = null) {
  const eslesen = kayitliAracBul(araclar, plaka);
  if (!eslesen) {
    return false;
  }
  if (haricId !== null && haricId !== undefined && Number(eslesen.id) === Number(haricId)) {
    return false;
  }
  return true;
}

/**
 * Parçalı malda sıralı (fark) tartım hesabı:
 * - farkKg = oncekiKg - yeniKg (bu kişinin brüt/tartılan kilosu)
 * - box seçiliyse adet × boxDaraKg düşülür, netKg bulunur.
 */
export function farkTartimHesapla({ oncekiKg, yeniKg, kap = "box", adet = 1, boxDaraKg = null }) {
  const onceki = sayiOku(oncekiKg);
  if (onceki === null || !(onceki > 0)) {
    return { bos: false, hata: "Önceki araç ağırlığı bulunamadı." };
  }
  if (bosMu(yeniKg)) {
    return { bos: true, hata: "" };
  }
  const yeni = sayiOku(yeniKg);
  if (yeni === null || yeni < 0 || yeni > 200000) {
    return { bos: false, hata: "Yeni araç ağırlığı 0 ile 200.000 kg arasında olmalı." };
  }
  const oncekiTemiz = yuvarla2(onceki);
  const yeniTemiz = yuvarla2(yeni);
  if (yeniTemiz > oncekiTemiz) {
    return { bos: false, hata: "Yeni tartım önceki tartımdan büyük olamaz." };
  }
  const farkKg = yuvarla2(oncekiTemiz - yeniTemiz);
  if (!(farkKg > 0)) {
    return { bos: false, hata: "Fark 0 ya da eksi olamaz." };
  }
  const box = boxDaraHesapla({
    kap,
    adet: kap === "dokme" ? 0 : adet,
    tartilanKg: farkKg,
    boxDaraKg: kap === "box" ? boxDaraKg : null,
  });
  if (box.hata) {
    return { bos: false, hata: box.hata };
  }
  return {
    bos: false,
    hata: "",
    oncekiKg: oncekiTemiz,
    yeniKg: yeniTemiz,
    farkKg,
    tartilanKg: box.tartilanKg,
    daraKg: box.daraKg,
    netKg: box.netKg,
    boxDaraBirim: box.boxDaraBirim,
    daraSatiri: box.daraSatiri,
  };
}

/** Üst şerit için araçta kalan tahmini mal: sonTartimKg − kayitliBosKg (negatifse veya bilgi yoksa null). */
export function kalanMalTahmini(sonTartimKg, kayitliBosKg) {
  const son = Number(sonTartimKg);
  const bos = Number(kayitliBosKg);
  if (!Number.isFinite(son) || !(son > 0) || !Number.isFinite(bos) || !(bos > 0)) {
    return null;
  }
  if (son < bos) {
    return null;
  }
  return yuvarla2(son - bos);
}

/**
 * Kayıtlı boş ağırlıktan ±%3'ten fazla sapma var mı?
 * Yalnız gerçek boş tartım (yontem === "fark") için sorulur; kayıtlı boş ağırlıkla bitirmede çıkmaz.
 */
export function bosAgirlikSapmaKontrol(kayitliBosKg, olculenBosKg, yontem = "fark") {
  const kayitli = Number(kayitliBosKg);
  const olculen = Number(olculenBosKg);
  if (yontem !== "fark" || !Number.isFinite(kayitli) || !(kayitli > 0) || !Number.isFinite(olculen) || !(olculen > 0)) {
    return { sorulsun: false, oran: 0, yuzde: 0, kayitliBosKg: null, olculenBosKg: null, farkKg: 0, mesaj: "" };
  }
  const farkKg = yuvarla2(olculen - kayitli);
  const oran = Math.abs(farkKg) / kayitli;
  const sorulsun = oran > BOS_AGIRLIK_FARK_ORANI;
  const yuzde = Math.round(oran * 1000) / 10;
  const yuzdeYazi = yuzde.toLocaleString("tr-TR", { maximumFractionDigits: 1 });
  const mesaj = sorulsun
    ? "Ölçülen boş ağırlık (" +
      kgYaz(olculen) +
      " kg), kayıtlı " +
      kgYaz(kayitli) +
      " kg'dan %" +
      yuzdeYazi +
      " farklı. Boş ağırlığı güncelle?"
    : "";
  return {
    sorulsun,
    oran,
    yuzde,
    kayitliBosKg: yuvarla2(kayitli),
    olculenBosKg: yuvarla2(olculen),
    farkKg,
    mesaj,
  };
}

/**
 * Parça brüt toplamı ile (ilk dolu tartım − son tartım) arasındaki tutarlılık denetimi.
 * Eşik: max(20 kg, araç farkının %1'i). Uyarı işlemi engellemez, kaydetmeden önce onay ister.
 */
export function parcaliTutarlilikKontrol({ ilkTartimKg, sonTartimKg, parcaBrutler }) {
  const ilk = Number(ilkTartimKg);
  const son = Number(sonTartimKg);
  if (
    !Number.isFinite(ilk) ||
    !(ilk > 0) ||
    sonTartimKg === null ||
    sonTartimKg === undefined ||
    !Number.isFinite(son) ||
    son < 0 ||
    son >= ilk
  ) {
    return { uyari: false, toplamParcaBrut: 0, aracFarki: 0, sapmaKg: 0, esikKg: TUTARSIZLIK_MIN_KG, mesaj: "" };
  }
  const liste = Array.isArray(parcaBrutler) ? parcaBrutler : [];
  let toplam = 0;
  for (const x of liste) {
    const n = Number(x);
    if (Number.isFinite(n) && n > 0) {
      toplam += n;
    }
  }
  const toplamParcaBrut = yuvarla2(toplam);
  const aracFarki = yuvarla2(ilk - son);
  const sapmaKg = yuvarla2(Math.abs(toplamParcaBrut - aracFarki));
  const esikKg = Math.max(TUTARSIZLIK_MIN_KG, yuvarla2(aracFarki * TUTARSIZLIK_ORANI));
  const uyari = sapmaKg > esikKg;
  const mesaj = uyari
    ? "Parçaların brüt toplamı (" +
      kgYaz(toplamParcaBrut) +
      " kg) ile araç farkı (" +
      kgYaz(aracFarki) +
      " kg) arasında " +
      kgYaz(sapmaKg) +
      " kg fark var. Kontrol et veya yine de kaydet."
    : "";
  return {
    uyari,
    toplamParcaBrut,
    aracFarki,
    sapmaKg,
    esikKg,
    mesaj,
  };
}

function haritadanPlakaAl(nesne, plakaHarita) {
  if (!nesne) {
    return "";
  }
  if (nesne.plaka) {
    return String(nesne.plaka);
  }
  if (nesne.plaka_sifreli && plakaHarita && typeof plakaHarita.get === "function") {
    return String(plakaHarita.get(nesne.plaka_sifreli) || "");
  }
  return "";
}

/**
 * D2: Girilen plakanın zaten açık bir kabulü (isim_bekliyor) veya dara bekleyen sıra satırı var mı?
 * Yeni kabul açmak yerine mevcut kayda yönlendirmek için kullanılır.
 */
export function acikAracDurumuBul(plaka, kabuller, sira, plakaHarita) {
  const hedef = plakaAnahtar(plaka);
  if (!hedef) {
    return null;
  }
  for (const k of Array.isArray(kabuller) ? kabuller : []) {
    if (!k || k.durum !== "isim_bekliyor") {
      continue;
    }
    const p = haritadanPlakaAl(k, plakaHarita);
    if (p && plakaAnahtar(p) === hedef) {
      return { tur: "acik_kabul", kabul: k, plaka: plakaBicimle(p) };
    }
  }
  for (const s of acikTartimlar(sira)) {
    const p = haritadanPlakaAl(s, plakaHarita);
    if (p && plakaAnahtar(p) === hedef) {
      return { tur: "dara_bekliyor", satir: s, plaka: plakaBicimle(p) };
    }
  }
  return null;
}
