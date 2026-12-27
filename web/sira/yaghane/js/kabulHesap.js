// YD12 mal kabul akışı saf hesap modülü: box darası, tahmini yağ ve bidon uyarısı, isimli kayıt SMS'i ve sayfa sayısı,
// parça istek gövdesi, geldiği yere göre rapor gruplaması ve dara bekleyen kabuller.
// DOM, ağ ve depolama yok; Node testleri ve tarayıcı aynı kodu çalıştırır.
import { adSifrele, maskeSifrele, yerSifrele, yerTemizle } from "./anahtar.js";
import { acikTartimlar, sayiOku } from "./kantar.js";
import { adMaskele } from "./maske.js";
import { sonIki, telefonDuzelt } from "./telefon.js";

export const BIDON_LITRELERI = [5, 10, 16, 20, 30, 55];
export const KABUL_KAPLAR = ["box", "cuval", "kasa", "dokme"];
export const KABUL_KAP_ETIKET = {
  box: "Box",
  cuval: "Çuval",
  kasa: "Kasa",
  dokme: "Dökme",
};
export const SMS_AD_SINIR = 40;
export const SMS_TEK_SINIR = 155;
export const SMS_COKLU_SINIR = 149;

const TR_OFFSET_MS = 3 * 60 * 60 * 1000;

function yuvarla2(n) {
  return Math.round(Number(n) * 100) / 100;
}

function sayiYazi(n, enCokOndalik = 1) {
  return Number(n || 0).toLocaleString("tr-TR", { maximumFractionDigits: enCokOndalik });
}

function bosMu(deger) {
  return deger === null || deger === undefined || String(deger).trim() === "";
}

/**
 * Box darası hesabı: box seçiliyse net = tartılan − adet × birim box darası.
 * Çuval, kasa ve dökmede ek kap darası düşülmez (tartılan = net).
 */
export function boxDaraHesapla({ kap = "box", adet = 0, tartilanKg, boxDaraKg = null }) {
  const tartilan = sayiOku(tartilanKg);
  if (tartilan === null || tartilan < 1 || tartilan > 200000) {
    return { hata: "Tartılan kilo 1 ile 200.000 kg arasında olmalı." };
  }
  const tartilanTemiz = yuvarla2(tartilan);
  if (kap === "box") {
    const n = Number(adet);
    if (!Number.isInteger(n) || n < 1 || n > 500) {
      return { hata: "Box sayısı 1 ile 500 arasında tam sayı olmalı." };
    }
    let birim = 0;
    if (!bosMu(boxDaraKg)) {
      const okunan = sayiOku(boxDaraKg);
      if (okunan === null || okunan < 0 || okunan > 500) {
        return { hata: "Box darası 0 ile 500 kg arasında olmalı." };
      }
      birim = yuvarla2(okunan);
    }
    const daraKg = yuvarla2(n * birim);
    if (daraKg >= tartilanTemiz) {
      return { hata: "Box darası tartılan kilodan küçük olmalı." };
    }
    const netKg = yuvarla2(tartilanTemiz - daraKg);
    if (netKg < 1 || netKg > 100000) {
      return { hata: "Net zeytin kilosu 1 ile 100.000 kg arasında olmalı." };
    }
    const daraSatiri = birim > 0 ? n + " box × " + sayiYazi(birim) + " kg dara düşüldü" : "";
    return {
      tartilanKg: tartilanTemiz,
      daraKg,
      netKg,
      boxDaraBirim: birim > 0 ? birim : null,
      daraSatiri,
    };
  }
  if (tartilanTemiz < 1 || tartilanTemiz > 100000) {
    return { hata: "Net zeytin kilosu 1 ile 100.000 kg arasında olmalı." };
  }
  return {
    tartilanKg: tartilanTemiz,
    daraKg: 0,
    netKg: tartilanTemiz,
    boxDaraBirim: null,
    daraSatiri: "",
  };
}

/** Tahmini yağ (lt) = net kg ÷ fabrikanın sezon ortalama randımanı (kg/lt). Ortalama yoksa null. */
export function tahminiYagHesapla(netKg, sezonRandiman) {
  const net = Number(netKg);
  const rand = Number(sezonRandiman);
  if (!Number.isFinite(net) || !(net > 0) || !Number.isFinite(rand) || !(rand > 0)) {
    return null;
  }
  return Math.round(net / rand);
}

/** Satır kantarla brüt tartılmış ama dara henüz alınmamış mı (kabul/kantar açık tartım). */
export function satirDaraBekliyorMu(s) {
  if (!s) {
    return false;
  }
  const brutVar = s.brut_kg !== null && s.brut_kg !== undefined;
  const daraYok = s.dara_kg === null || s.dara_kg === undefined;
  return brutVar && daraYok;
}

/**
 * Getirilen bidon uyarısı:
 * - Yağ litresi girildiyse (gercekYagLt > 0) tahmin değil gerçek litre kullanılır (sezon randımanı gerekmez).
 * - Dara henüz alınmadıysa (daraBekliyor = true) ve gerçek yağ yoksa uyarı çıkmaz (brütten yanlış uyarı önlenir).
 * - Bidon alanları boşsa ya da getirilen toplam yeterliyse null döner; işlemi engellemez.
 */
export function bidonUyarisi({ netKg, bidonAdet, bidonLt, sezonRandiman, gercekYagLt, daraBekliyor }) {
  const adet = Number(bidonAdet);
  const lt = Number(bidonLt);
  if (!Number.isFinite(adet) || !(adet > 0) || !Number.isFinite(lt) || !(lt > 0)) {
    return null;
  }
  const getirilenLt = Math.round(adet * lt * 10) / 10;
  const gercek =
    gercekYagLt !== null && gercekYagLt !== undefined && gercekYagLt !== "" ? Number(gercekYagLt) : NaN;
  if (Number.isFinite(gercek) && gercek > 0) {
    if (getirilenLt >= gercek) {
      return null;
    }
    const eksikLt = Math.max(1, Math.round(gercek - getirilenLt));
    const metin =
      "Çıkan " +
      sayiYazi(gercek, 1) +
      " lt, getirilen bidon " +
      sayiYazi(getirilenLt) +
      " lt — " +
      sayiYazi(eksikLt, 0) +
      " lt eksik";
    return {
      tahminiLt: Math.round(gercek),
      gercekLt: gercek,
      gercekMi: true,
      getirilenLt,
      eksikLt,
      metin,
      etiketSatiri: "Bidon eksik " + sayiYazi(eksikLt, 0) + " lt",
    };
  }
  if (daraBekliyor) {
    return null;
  }
  const tahminiLt = tahminiYagHesapla(netKg, sezonRandiman);
  if (tahminiLt === null || !(tahminiLt > 0)) {
    return null;
  }
  if (getirilenLt >= tahminiLt) {
    return null;
  }
  const eksikLt = Math.max(1, Math.round(tahminiLt - getirilenLt));
  const metin =
    "Tahmini ~" +
    sayiYazi(tahminiLt, 0) +
    " lt, getirilen bidon " +
    sayiYazi(getirilenLt) +
    " lt — ~" +
    sayiYazi(eksikLt, 0) +
    " lt eksik";
  return {
    tahminiLt,
    gercekLt: null,
    gercekMi: false,
    getirilenLt,
    eksikLt,
    metin,
    etiketSatiri: "Bidon eksik ~" + sayiYazi(eksikLt, 0) + " lt",
  };
}

/** "2 bidon · 110 lt" biçimi (karışık bidonda lt ortalamadır, toplam doğrudur); boşsa "". */
export function bidonOzeti(bidonAdet, bidonLt) {
  const adet = Number(bidonAdet);
  const lt = Number(bidonLt);
  if (!Number.isFinite(adet) || !(adet > 0) || !Number.isFinite(lt) || !(lt > 0)) {
    return "";
  }
  const toplam = Math.round(adet * lt * 10) / 10;
  return Math.round(adet) + " bidon · " + sayiYazi(Math.round(toplam)) + " lt";
}

/** Fabrika kısa adını mevcut SMS şablonlarıyla aynı kuralda kısaltır (≤ 32 karakter). */
export function fabrikaKisalt(ad) {
  const temiz = String(ad || "Yağhane").replace(/\s+/g, " ").trim();
  if (temiz.length <= 32) {
    return temiz || "Yağhane";
  }
  return temiz.slice(0, 31) + "…";
}

/** İsimli kayıt SMS'i için ad temizleme: kontrol karakteri atılır, > 40 karakter kısaltılır. */
export function smsAdTemizle(ad) {
  const temiz = String(ad || "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!temiz) {
    return "";
  }
  if (temiz.length <= SMS_AD_SINIR) {
    return temiz;
  }
  return temiz.slice(0, SMS_AD_SINIR - 1) + "…";
}

/** "2026-12-12" → "12.12.2026"; yoksa simdi'nin Türkiye tarihini verir. */
export function smsTarihBicimi(gun, simdi) {
  if (typeof gun === "string" && /^\d{4}-\d{2}-\d{2}$/.test(gun)) {
    const [yil, ay, g] = gun.split("-");
    return g + "." + ay + "." + yil;
  }
  const ms = Number.isFinite(Number(simdi)) ? Number(simdi) : Date.now();
  const tr = new Date(ms + TR_OFFSET_MS);
  const g = String(tr.getUTCDate()).padStart(2, "0");
  const a = String(tr.getUTCMonth() + 1).padStart(2, "0");
  return g + "." + a + "." + tr.getUTCFullYear();
}

/** SMS içindeki net kg biçimi (tr-TR, en çok 1 ondalık). */
export function smsKgBicimi(kg) {
  const n = yuvarla2(kg || 0);
  return n.toLocaleString("tr-TR", { maximumFractionDigits: 1 });
}

/**
 * İsimli kayıt SMS'i (KAYIT_ALINDI) önizleme metni — Worker'daki sablonMetni ile birebir aynıdır.
 * ad boşsa (köprü modu) "Sayın" kısmı atlanır.
 */
export function kayitSmsMetni({ fabrika, ad, gun, simdi, netKg, siraNo, kod, link }) {
  const f = fabrikaKisalt(fabrika);
  const temizAd = smsAdTemizle(ad);
  const hitap = temizAd ? "Sayın " + temizAd + ", " : "";
  const tarih = smsTarihBicimi(gun, simdi);
  const kgYazi = smsKgBicimi(netKg);
  const no = siraNo ? String(siraNo) : "–";
  const k = kod ? String(kod) : "–";
  const l = link ? String(link) : "";
  return (
    f +
    ": " +
    hitap +
    tarih +
    " tarihinde toplam " +
    kgYazi +
    " kg hammaddeniz kabul edilmiştir. Üretiminiz tamamlanınca bilgilendirme yapılacaktır. Sıra no " +
    no +
    ", kod " +
    k +
    ". Takip: " +
    l
  );
}

/** TR GSM SMS sayfa sayısı: tek SMS 155 karakter, çok parçalıda parça başı 149 karakter. */
export function smsSayfaSayisi(metin) {
  const karakter = String(metin || "").length;
  if (karakter === 0) {
    return { karakter: 0, sayfa: 0, sinir: SMS_TEK_SINIR };
  }
  if (karakter <= SMS_TEK_SINIR) {
    return { karakter, sayfa: 1, sinir: SMS_TEK_SINIR };
  }
  return {
    karakter,
    sayfa: Math.ceil(karakter / SMS_COKLU_SINIR),
    sinir: SMS_COKLU_SINIR,
  };
}

/**
 * "Geldiği yere göre" rapor gruplaması (tarayıcıda çözülmüş veriden; sunucuya gitmez).
 * satirlar: [{ yer, kg, uretici_id }]. Dönen: [{ yer, musteriSayisi, netKg }] (netKg azalan, yer artan).
 */
export function yerRaporuHesapla(satirlar) {
  const kartlar = new Map();
  const harita = new Map();
  for (const s of Array.isArray(satirlar) ? satirlar : []) {
    if (!s) {
      continue;
    }
    const temiz = yerTemizle(s.yer);
    if (!temiz) {
      continue;
    }
    const anahtar = temiz.toLocaleLowerCase("tr-TR");
    const kg = Number(s.kg);
    const gecerliKg = Number.isFinite(kg) && kg > 0 ? kg : 0;
    const mevcut = harita.get(anahtar);
    if (mevcut) {
      if (!s.uretici_id || !kartlar.get(anahtar).has(Number(s.uretici_id))) {
        mevcut.musteriSayisi += 1;
      }
      mevcut.netKg = yuvarla2(mevcut.netKg + gecerliKg);
    } else {
      kartlar.set(anahtar, new Set());
      harita.set(anahtar, {
        yer: temiz,
        musteriSayisi: 1,
        netKg: yuvarla2(gecerliKg),
      });
    }
    if (s.uretici_id) {
      kartlar.get(anahtar).add(Number(s.uretici_id));
    }
  }
  return [...harita.values()].sort((a, b) => b.netKg - a.netKg || a.yer.localeCompare(b.yer, "tr"));
}

/** Son kullanılan geldiği yer önerileri (yalnız tarayıcı belleğindeki çözülmüş kayıtlardan). */
export function sonYerOnerileri(cozulmusYerler, ureticiler, enCok = 12) {
  const gorulen = new Set();
  const out = [];
  const ekle = (ham) => {
    const temiz = yerTemizle(ham);
    if (!temiz) {
      return;
    }
    const anahtar = temiz.toLocaleLowerCase("tr-TR");
    if (gorulen.has(anahtar)) {
      return;
    }
    gorulen.add(anahtar);
    out.push(temiz);
  };
  for (const y of Array.isArray(cozulmusYerler) ? cozulmusYerler : []) {
    ekle(y);
    if (out.length >= enCok) {
      return out;
    }
  }
  for (const u of Array.isArray(ureticiler) ? ureticiler : []) {
    if (u && !u.cozulemedi && u.koy) {
      ekle(u.koy);
      if (out.length >= enCok) {
        return out;
      }
    }
  }
  return out;
}

/** İsim bekleyen dökme kabullerden darası henüz alınmamış olanlar (çift sayım yok: sira satırı henüz yok). */
export function daraBekleyenKabuller(kabuller) {
  if (!Array.isArray(kabuller)) {
    return [];
  }
  return kabuller.filter(
    (k) =>
      k &&
      k.tur === "dokme" &&
      k.durum === "isim_bekliyor" &&
      k.brut_kg !== null &&
      k.brut_kg !== undefined &&
      (k.dara_kg === null || k.dara_kg === undefined)
  );
}

/** Tüm dara bekleyen araçlar: açık sira tartımları + henüz ismi girilmemiş dökme kabuller. */
export function tumDaraBekleyenler(sira, kabuller) {
  const siraAcik = acikTartimlar(sira).map((s) => ({
    kaynak: "sira",
    id: s.id,
    sira_no: s.sira_no,
    kod: s.kod,
    brut_kg: s.brut_kg,
    durum: s.durum,
    gelis: s.gelis,
    plaka_sifreli: s.plaka_sifreli || null,
    satir: s,
  }));
  const kabulAcik = daraBekleyenKabuller(kabuller).map((k) => ({
    kaynak: "kabul",
    id: k.id,
    sira_no: null,
    kod: null,
    brut_kg: k.brut_kg,
    durum: k.durum,
    gelis: k.olusturma,
    plaka_sifreli: k.plaka_sifreli || null,
    kabul: k,
  }));
  return [...siraAcik, ...kabulAcik];
}

/**
 * POST /api/yaghane/kabul/:id/parca gövdesi (saf, kriptolu).
 * Ad, plaka ve yer asla düz gitmez; telefonun yalnız son 2 hanesi gider.
 */
export async function kabulParcaGovdesi(form, anahtarlar, kisaAd, opId, boxDaraAyar = null) {
  const tur = form && form.tur === "dokme" ? "dokme" : "parcali";
  const ad = String((form && form.ad) || "").replace(/\s+/g, " ").trim();
  if (!ad) {
    return { hata: "Mal sahibinin adını yaz." };
  }
  if (!anahtarlar || !anahtarlar.ad) {
    return { hata: "Bu cihazda fabrika anahtarı yok; kayıt eklenemez." };
  }
  let tel = null;
  if (!bosMu(form && form.telefon)) {
    tel = telefonDuzelt(form.telefon);
    if (!tel) {
      return { hata: "Telefon numarası 05xx xxx xx xx biçiminde olmalı." };
    }
  }
  const yer = yerTemizle(form && form.yer);
  let yerSifreli = null;
  if (yer) {
    if (!anahtarlar.yer) {
      return { hata: "Geldiği yer anahtarı hazır değil; sayfayı yenile." };
    }
    yerSifreli = await yerSifrele(anahtarlar.yer, kisaAd, yer);
  }
  const bidonAdetBos = bosMu(form && form.bidonAdet);
  const bidonLtBos = bosMu(form && form.bidonLt);
  let bidonAdet = null;
  let bidonLt = null;
  if (!bidonAdetBos || !bidonLtBos) {
    if (bidonAdetBos || bidonLtBos) {
      return { hata: "Getirilen bidon için adet ve litre birlikte girilmeli." };
    }
    const adetN = Number(String(form.bidonAdet).trim());
    const ltN = sayiOku(form.bidonLt);
    if (!Number.isInteger(adetN) || adetN < 1 || adetN > 500) {
      return { hata: "Bidon adedi 1 ile 500 arasında tam sayı olmalı." };
    }
    if (ltN === null || ltN < 1 || ltN > 5000) {
      return { hata: "Bidon litresi 1 ile 5.000 arasında olmalı." };
    }
    bidonAdet = adetN;
    bidonLt = yuvarla2(ltN);
  }
  const govde = {
    op_id: opId,
    ad_sifreli: await adSifrele(anahtarlar.ad, kisaAd, ad),
  };
  const maske = adMaskele(ad);
  if (anahtarlar.liste && maske) {
    govde.ad_maske = await maskeSifrele(anahtarlar.liste, maske);
  }
  if (tel) {
    govde.son2 = sonIki(tel);
  }
  if (yerSifreli) {
    govde.yer_sifreli = yerSifreli;
  }
  if (bidonAdet !== null && bidonLt !== null) {
    govde.bidon_adet = bidonAdet;
    govde.bidon_lt = bidonLt;
  }
  if (form && !bosMu(form.ureticiId)) {
    const uid = Number(form.ureticiId);
    if (Number.isInteger(uid) && uid > 0) {
      govde.uretici_id = uid;
    }
  }
  let hesap = null;
  if (tur === "dokme") {
    govde.kap = "dokme";
    govde.kasa = 0;
  } else {
    const kap = KABUL_KAPLAR.includes(form.kap) ? form.kap : "box";
    let kasa = 0;
    if (kap !== "dokme") {
      const hamAdet = String(form.kasa ?? "").trim();
      const hataMesaji = kap === "box" ? "Box sayısını yaz." : kap === "cuval" ? "Çuval sayısını yaz." : "Kasa sayısını yaz.";
      if (!/^[0-9]+$/.test(hamAdet)) {
        return { hata: hataMesaji };
      }
      kasa = Number(hamAdet);
      if (!Number.isInteger(kasa) || kasa < 1 || kasa > 500) {
        return { hata: hataMesaji };
      }
    }
    const daraGirdisi = form.boxDaraKg !== undefined ? form.boxDaraKg : boxDaraAyar;
    hesap = boxDaraHesapla({
      kap,
      adet: kasa,
      tartilanKg: form.tartilanKg,
      boxDaraKg: daraGirdisi,
    });
    if (hesap.hata) {
      return { hata: hesap.hata };
    }
    govde.kap = kap;
    govde.kasa = kasa;
    govde.tartilan_kg = hesap.tartilanKg;
    govde.kg = hesap.netKg;
    if (kap === "box") {
      govde.box_dara_kg = hesap.boxDaraBirim === null ? 0 : hesap.boxDaraBirim;
    }
  }
  if (form && (form.tartimKaynak === "ELLE" || form.tartimKaynak === "KANTAR")) {
    govde.tartim_kaynak = form.tartimKaynak;
  }
  return { govde, tel, ad, yer, hesap };
}
