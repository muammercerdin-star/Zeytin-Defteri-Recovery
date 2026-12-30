import { satirDaraBekliyorMu } from "./kantar.js";
import { baslangicDakikasi, DAKIKA_MS, TR_OFFSET_MS } from "./gunHesap.js";
// Teslim ve tahsilat, üretici kartı ve cari hesabın SAF hesapları (T3a). DOM yok: tarayıcıda kasa ekranları,
// Node'da tests/sira_web aynı fonksiyonları çalıştırır.
// Para her yerde KURUŞ cinsinden tamsayıdır; ondalıklı TL hiçbir yerde saklanmaz, yalnız ekrana yazılırken oluşur.
// Yön: B = üretici fabrikaya borçlandı (bakiyeyi artırır), A = alacak (bakiyeyi azaltır). Bakiye > 0 → "B" (üretici
// borçlu), < 0 → "A" (fabrika borçlu). Kayıt silinmez; düzeltme ters kayıttır (aynı tutar, ters yön).
import { telefonAramasi } from "./telefonHesap.js";
import { kisaGunTarih } from "./ozet.js";
import { sayiOku } from "./kantar.js";
import { asitYazi, randiman, randimanHesapla, yagMiktar } from "./ortak.js";

/** Hareket türleri (şifreli içerikte). TENEKE fabrikadan verilen kabın (16 lt teneke ya da 5 lt bidon) ücretidir. */
export const TURLER = ["SIKIM", "TENEKE", "TAHSILAT", "ODEME", "DUZELTME"];
/** Ödeme şekilleri: veresiye satır açmaz, cariye kalır. */
export const ODEME_SEKILLERI = { nakit: "Nakit", kart: "Kart (POS)", havale: "Havale / EFT" };
/** Ekstre süzgeçleri. */
export const FILTRELER = { hepsi: "Hepsi", sikimlar: "Sıkımlar", odemeler: "Ödemeler", duzeltmeler: "Düzeltmeler" };
/** 16 lt teneke ve 5 lt bidon. */
export const TENEKE_LT = 16;
export const BIDON_LT = 5;
/** Yağ dağıtımı denetiminde litre payı (yuvarlama). */
const YAG_PAYI = 0.05;

// ---------------------------------------------------------------- para

/**
 * Kullanıcının yazdığı TL'yi kuruşa çevirir: "3.000" → 300000, "3.000,50" → 300050, "2350" → 235000, "" → 0.
 * Nokta binlik ayırıcıdır, virgül ondalık. Eksi, harf ya da üç ondalık null.
 */
export function kurusOku(metin) {
  const temiz = String(metin === undefined || metin === null ? "" : metin).replace(/\s|TL|₺/gi, "");
  if (temiz === "") {
    return 0;
  }
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(temiz)) {
    return null;
  }
  const [tam, ondalik] = temiz.replaceAll(".", "").split(",");
  const kurus = Number(tam) * 100 + Number((ondalik || "").padEnd(2, "0") || 0);
  return Number.isSafeInteger(kurus) ? kurus : null;
}

function binlik(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** Kuruş → "2.350" (kuruş varsa "2.350,50"). İşaretsiz yazar; eksi için önüne "−" koyar. */
export function tutarYaz(kurus) {
  const n = Math.round(Number(kurus) || 0);
  const mutlak = Math.abs(n);
  let metin = binlik(Math.floor(mutlak / 100));
  const artik = mutlak % 100;
  if (artik) {
    metin += "," + String(artik).padStart(2, "0");
  }
  return (n < 0 ? "−" : "") + metin;
}

/** Kuruş → "2.350 TL". */
export function tlYaz(kurus) {
  return tutarYaz(kurus) + " TL";
}

/** Bakiye yazısı: 235000 → "2.350 borçlu", −50000 → "500 alacaklı", 0 → "0". */
export function bakiyeYaz(kurus) {
  const n = Math.round(Number(kurus) || 0);
  if (n === 0) {
    return "0";
  }
  return tutarYaz(Math.abs(n)) + (n > 0 ? " borçlu" : " alacaklı");
}

/** Bakiye kartı: "2.350 TL borçlu" / "500 TL alacaklı" / "Borcu yok". */
export function bakiyeCumlesi(kurus) {
  const n = Math.round(Number(kurus) || 0);
  if (n === 0) {
    return "Borcu yok";
  }
  return tlYaz(Math.abs(n)) + (n > 0 ? " borçlu" : " alacaklı");
}

/** TL/kg fiyatı (REAL, örn. 5 ya da 4,75) kuruş/kg tamsayısına. */
export function fiyatKurus(tlKg) {
  if (tlKg === null || tlKg === undefined || !Number.isFinite(Number(tlKg))) {
    return null;
  }
  return Math.round(Number(tlKg) * 100);
}

/** Sıkım ücreti kuruş = kg × fiyat (kuruş/kg), kuruşa yuvarlanır. Fiyat yoksa null. 850 kg × 5 TL = 425000. */
export function sikimUcretiKurus(kg, tlKg) {
  const fiyat = fiyatKurus(tlKg);
  if (fiyat === null) {
    return null;
  }
  return Math.round(Number(kg) * fiyat);
}

/** İki ondalığa yuvarlama (TL/kg ve litre). */
export function yuvarla2(n) {
  return Math.round(Number(n) * 100) / 100;
}

// ---------------------------------------------------------------- hareketler ve bakiye

/** Hareketin bakiyeye etkisi (kuruş, işaretli): B artı, A eksi. Geri alınmış (silindi) ya da çözülemeyen 0. */
export function etki(h) {
  if (!h || h.silindi || h.cozulemedi) {
    return 0;
  }
  const tutar = Math.round(Number(h.tutar_kurus) || 0);
  return h.yon === "A" ? -tutar : tutar;
}

/** Ekstreye giren hareketler: geri alınmış (silindi) satırlar hariç, zamana (sonra kimliğe) göre. */
export function gecerliHareketler(hareketler) {
  return (hareketler || [])
    .filter((h) => h && !h.silindi)
    .slice()
    .sort((a, b) => Number(a.zaman) - Number(b.zaman) || Number(a.id) - Number(b.id));
}

/** Bakiye (kuruş, işaretli). eksik: çözülemeyen satır sayısı (o zaman bakiye kesin değildir). */
export function bakiye(hareketler) {
  let toplam = 0;
  let eksik = 0;
  for (const h of gecerliHareketler(hareketler)) {
    if (h.cozulemedi) {
      eksik++;
      continue;
    }
    toplam += etki(h);
  }
  return { kurus: toplam, eksik };
}

export const ROZET_ODENMEDI = "Ödenmedi";
export const ROZET_ODENDI_YAG_BEKLIYOR = "Ödendi · yağ bekliyor";
export const ROZET_VERESIYE = "Veresiye";
export const ROZET_TESLIM = "Teslim edildi";
export const ROZET_PARASIZ = "Parası yazılmadı";

/**
 * YD17 (M3): biten sıranın ödeme rozetleri; tarayıcıda, sıranın çözülmüş cari satırlarından (sunucuya alan gitmez).
 * teslim: sıra teslim edilmiş mi. siraHareketleri: o sıranın cari satırları; null = bilinmiyor (kasa kapalı, anahtar yok,
 * cari yüklenmedi). Çözülemeyen satır varsa da bilinmiyor sayılır (yanlış "Ödendi" yazılmasın).
 * Dönen dizi boşsa ekran bugünkü "Bitti" yazısını kullanır.
 *   teslim yok + satır yok              → ["Ödenmedi"]
 *   teslim yok + borç yok (ödeme yazılı) → ["Ödendi · yağ bekliyor"]
 *   teslim yok + borç kalmış             → ["Veresiye"]
 *   teslim var + satır yok               → ["Teslim edildi", "Parası yazılmadı"] (YD36; teslim ekranı en az bir satır yazar)
 *   teslim var + borç yok                → ["Teslim edildi"]
 *   teslim var + borç kalmış             → ["Teslim edildi", "Veresiye"]
 *   bilinmiyor                           → teslim varsa ["Teslim edildi"], yoksa []
 */
export function odemeRozetleri(teslim, siraHareketleri) {
  const bilinmiyor = teslim ? [ROZET_TESLIM] : [];
  if (!Array.isArray(siraHareketleri)) {
    return bilinmiyor;
  }
  const gecerli = gecerliHareketler(siraHareketleri);
  const b = bakiye(gecerli);
  if (b.eksik > 0) {
    return bilinmiyor;
  }
  const borc = b.kurus > 0;
  if (teslim && !gecerli.length) {
    return [ROZET_TESLIM, ROZET_PARASIZ];
  }
  if (teslim) {
    return borc ? [ROZET_TESLIM, ROZET_VERESIYE] : [ROZET_TESLIM];
  }
  if (!gecerli.length) {
    return [ROZET_ODENMEDI];
  }
  return borc ? [ROZET_VERESIYE] : [ROZET_ODENDI_YAG_BEKLIYOR];
}

/** Bir üreticinin hareketleri. */
export function ureticininHareketleri(hareketler, ureticiId) {
  return (hareketler || []).filter((h) => Number(h.uretici_id) === Number(ureticiId));
}

/**
 * Ekstre satırları: tarih sırasıyla, her satırda borç / alacak ve yürüyen bakiye. ters: bu satır bir düzeltmedir;
 * duzeltildi: bu satır sonradan ters kayıtla düzeltilmiştir (düzeltme kimliği).
 */
export function ekstre(hareketler) {
  const satirlar = gecerliHareketler(hareketler);
  const tersler = new Map();
  for (const h of satirlar) {
    if (h.ters_id) {
      tersler.set(Number(h.ters_id), h.id);
    }
  }
  let yuruyen = 0;
  return satirlar.map((h) => {
    yuruyen += etki(h);
    const tutar = h.cozulemedi ? null : Math.round(Number(h.tutar_kurus) || 0);
    return {
      h,
      borc: !h.cozulemedi && h.yon === "B" && tutar ? tutar : null,
      alacak: !h.cozulemedi && h.yon === "A" && tutar ? tutar : null,
      bakiye: yuruyen,
      ters: Boolean(h.ters_id),
      duzeltildi: tersler.get(Number(h.id)) || null,
    };
  });
}

/** Ekstre süzgeci: sıkımlar (sıkım + teneke), ödemeler (tahsilat + ödeme), düzeltmeler (ters kayıtlar ve düzeltilenler). */
export function ekstreSuz(satirlar, filtre) {
  if (filtre === "sikimlar") {
    return satirlar.filter((s) => s.h.tur === "SIKIM" || s.h.tur === "TENEKE");
  }
  if (filtre === "odemeler") {
    return satirlar.filter((s) => s.h.tur === "TAHSILAT" || s.h.tur === "ODEME");
  }
  if (filtre === "duzeltmeler") {
    return satirlar.filter((s) => s.ters || s.duzeltildi || s.h.kilo_duzeltme);
  }
  return satirlar;
}

/** Düzeltme açıklamasında düzeltilen kaydın adı ("Düzeltme: 01.12 tahsilatın tersi"). */
const TERS_ADI = { SIKIM: "sıkım ücretinin", TENEKE: "kap ücretinin", TAHSILAT: "tahsilatın", ODEME: "ödemenin" };

/**
 * Ters kayıt içeriği: aynı tutar, ters yön. Sebep zorunlu. Düzeltme kaydı ve geri alınmış satır düzeltilmez.
 * Dönen: { nesne } ya da { hata }. tarihMetni: ekstrede görünecek kısa tarih ("01.12").
 */
export function tersKaydi(h, sebep, tarihMetni) {
  const neden = String(sebep || "").replace(/\s+/g, " ").trim();
  if (!h || h.cozulemedi) {
    return { hata: "Bu satır okunamadı; düzeltilemez." };
  }
  if (h.silindi) {
    return { hata: "Geri alınmış satır düzeltilmez." };
  }
  if (h.ters_id || h.tur === "DUZELTME") {
    return { hata: "Düzeltme kaydı yeniden düzeltilmez; gerekirse yeni bir kayıt gir." };
  }
  if (neden.length < 3) {
    return { hata: "Düzeltme sebebi zorunlu (en az 3 harf)." };
  }
  const ad = TERS_ADI[h.tur] || "kaydın";
  return {
    nesne: {
      tur: "DUZELTME",
      tutar_kurus: Math.round(Number(h.tutar_kurus) || 0),
      yon: h.yon === "A" ? "B" : "A",
      sekil: null,
      aciklama: "Düzeltme: " + (tarihMetni ? tarihMetni + " " : "") + ad + " tersi",
      sebep: neden.slice(0, 120),
    },
  };
}

/** Ekstre satırının "İşlem" metni: düzeltmede "Düzeltme: … tersi (sebep: …)". */
export function islemMetni(h) {
  if (!h || h.cozulemedi) {
    return "(okunamadı: fabrika anahtarı farklı)";
  }
  let metin = h.aciklama || h.tur;
  if ((h.ters_id || h.kilo_duzeltme) && h.sebep) {
    metin += " (sebep: " + h.sebep + ")";
  }
  return metin;
}

// ---------------------------------------------------------------- borçlular ve üretici özeti

const TAKVIM_GUN_MS = 24 * 60 * 60 * 1000;
/** Veresiye defteri "30 günü geçenler" süzgeç eşiği (YD17.4 P7b). */
export const BORC_YASI_ESIK_GUN = 30;

function fabrikaGunu(ms, baslangic) {
  return Math.floor((Number(ms) + TR_OFFSET_MS - baslangicDakikasi(baslangic) * DAKIKA_MS) / TAKVIM_GUN_MS);
}

/**
 * YD17.4 (P7b): Tek bir üreticinin ödenmemiş en eski borcunun yaşı (gün, ≥ 0) — FIFO hesabı.
 * Ters kayıtla düzeltilmiş satırlar ve karşılıkları dışlanır; kalan ödemeler en eski borçtan düşülür.
 * Borç yoksa (bakiye ≤ 0) ya da geçerli borç zamanı yoksa null.
 */
export function borcYasi(hareketler, simdi = Date.now(), baslangic) {
  const gecerli = gecerliHareketler(hareketler);
  if (!gecerli.length) {
    return null;
  }
  const terslenenler = new Set();
  for (const h of gecerli) {
    if (h.ters_id) {
      terslenenler.add(Number(h.ters_id));
    }
  }
  const sirali = [...gecerli].sort((a, b) => Number(a.zaman || 0) - Number(b.zaman || 0) || Number(a.id || 0) - Number(b.id || 0));
  const borcParcalari = [];
  let alacakToplam = 0;
  for (const h of sirali) {
    if (h.ters_id || terslenenler.has(Number(h.id))) {
      continue;
    }
    const e = etki(h);
    if (e > 0) {
      borcParcalari.push({ zaman: Number(h.zaman || 0), kalan: e });
    } else if (e < 0) {
      alacakToplam += -e;
    }
  }
  let kalanAlacak = alacakToplam;
  let enEskiBorc = null;
  for (const p of borcParcalari) {
    if (kalanAlacak >= p.kalan) {
      kalanAlacak -= p.kalan;
      continue;
    }
    if (p.zaman > 0) {
      enEskiBorc = p.zaman;
      break;
    }
  }
  if (enEskiBorc === null) {
    return null;
  }
  return Math.max(0, fabrikaGunu(simdi, baslangic) - fabrikaGunu(enEskiBorc, baslangic));
}

/**
 * Borçlular: bakiyesi B (> 0) olan üreticiler, büyükten küçüğe. toplam: toplam veresiye (kuruş).
 * ureticiler: [{id, ad, ...}]; hareketler: çözülmüş bütün hareketler; simdi: borç yaşı hesabı için an (ms).
 */
export function borclular(ureticiler, hareketler, simdi = Date.now(), baslangic) {
  const bakiyeler = new Map();
  const gruplar = new Map();
  for (const h of gecerliHareketler(hareketler)) {
    const id = Number(h.uretici_id);
    bakiyeler.set(id, (bakiyeler.get(id) || 0) + etki(h));
    let dizi = gruplar.get(id);
    if (!dizi) {
      dizi = [];
      gruplar.set(id, dizi);
    }
    dizi.push(h);
  }
  const liste = [];
  for (const u of ureticiler || []) {
    const uid = Number(u.id);
    const b = bakiyeler.get(uid) || 0;
    if (b > 0) {
      liste.push({
        uretici: u,
        bakiye: b,
        borcYasiGun: borcYasi(gruplar.get(uid) || [], simdi, baslangic),
      });
    }
  }
  liste.sort((a, b) => b.bakiye - a.bakiye || String(a.uretici.ad || "").localeCompare(String(b.uretici.ad || ""), "tr"));
  return { liste, toplam: liste.reduce((t, x) => t + x.bakiye, 0) };
}

/** YD17.4 (P7b): Veresiye defteri borçlu listesini süzer ("hepsi" | "otuz": 30 günü geçenler). */
export function borclulariSuz(liste, filtre) {
  const hepsi = Array.isArray(liste) ? liste : [];
  if (filtre === "otuz") {
    return hepsi.filter((x) => x && x.borcYasiGun !== null && x.borcYasiGun !== undefined && x.borcYasiGun > BORC_YASI_ESIK_GUN);
  }
  return hepsi;
}

/** Bir üreticinin bakiye haritası (id → kuruş). */
export function bakiyeHaritasi(hareketler) {
  const harita = new Map();
  for (const h of gecerliHareketler(hareketler)) {
    const id = Number(h.uretici_id);
    harita.set(id, (harita.get(id) || 0) + etki(h));
  }
  return harita;
}

/** YD32: borcu kesin olmayan üreticiler (id → bu cihazda açılmayan satır sayısı). Bunların borcu "0" yazılmaz. */
export function okunamayanHaritasi(hareketler) {
  const harita = new Map();
  for (const h of gecerliHareketler(hareketler)) {
    if (h.cozulemedi) {
      const id = Number(h.uretici_id);
      harita.set(id, (harita.get(id) || 0) + 1);
    }
  }
  return harita;
}

/** YD32: aynı adlı (büyük-küçük ve Türkçe harf duyarsız) kartlar; ikinci kart açılmadan sorulur. */
export function ayniAdliUreticiler(ureticiler, ad) {
  const a = aramaAnahtari(ad);
  if (!a) {
    return [];
  }
  return (ureticiler || []).filter((u) => u && !u.cozulemedi && aramaAnahtari(u.ad) === a);
}

/** Zeytin sezonu 1 Eylül'de başlar: Eylül 2026 – Ağustos 2027 = "2026 sezonu". */
export function sezonBaslangici(ms) {
  const t = new Date(Number(ms) + 3 * 3600 * 1000);
  const yil = t.getUTCMonth() >= 8 ? t.getUTCFullYear() : t.getUTCFullYear() - 1;
  return { yil, ms: Date.UTC(yil, 8, 1) - 3 * 3600 * 1000 };
}

/**
 * Üretici kartı özetleri: bakiye, son ödeme, bu sezon sıkım sayısı ve kilosu, toplam yağ ve ortalama randıman,
 * ödeme şekli dağılımı (para / yağ / karışık) ve yağ ile ödenen hak yağı. Düzeltilmiş sıkım sayılmaz.
 */
export function ureticiOzeti(hareketler, simdi) {
  const satirlar = ekstre(hareketler);
  const sezon = sezonBaslangici(simdi);
  const oz = {
    bakiye: 0,
    sonOdeme: null,
    sikim: 0,
    kg: 0,
    yag: 0,
    yagsiz: 0,
    randiman: null,
    para: 0,
    yagIle: 0,
    karisik: 0,
    hakYag: 0,
    sezon: sezon.yil,
    eksik: 0,
  };
  const sikimKayitlari = [];
  const kiloFarklari = new Map();
  let siraDisiFark = 0;
  for (const s of satirlar) {
    const h = s.h;
    if (h.cozulemedi) {
      oz.eksik++;
      continue;
    }
    if (h.tur === "TAHSILAT" && !s.duzeltildi && (oz.sonOdeme === null || Number(h.zaman) > oz.sonOdeme)) {
      oz.sonOdeme = Number(h.zaman);
    }
    // YD17: kilo düzeltmesi sezonun zeytin kilosunu da düzeltir (sıkım satırı değişmez, fark ayrı satırdadır).
    if (h.tur === "DUZELTME" && h.kilo_duzeltme && Number(h.zaman) >= sezon.ms) {
      const fark = Number(h.kg_fark) || 0;
      oz.kg += fark;
      if (h.sira_id !== null && h.sira_id !== undefined) {
        const sid = Number(h.sira_id);
        kiloFarklari.set(sid, (kiloFarklari.get(sid) || 0) + fark);
      } else {
        siraDisiFark += fark;
      }
      continue;
    }
    if (h.tur !== "SIKIM" || s.duzeltildi || Number(h.zaman) < sezon.ms) {
      continue;
    }
    oz.sikim++;
    oz.kg += Number(h.kg) || 0;
    oz.yag += Number(h.yag) || 0;
    oz.hakYag += Number(h.hak_lt) || 0;
    sikimKayitlari.push({ sira_id: h.sira_id, kg: Number(h.kg) || 0, yag: Number(h.yag) || 0 });
    if (h.ucret_sekli === "yag") {
      oz.yagIle++;
    } else if (h.ucret_sekli === "karisik") {
      oz.karisik++;
    } else {
      oz.para++;
    }
  }
  const randKayit = sikimKayitlari.map((k) => {
    const ek = k.sira_id !== null && k.sira_id !== undefined ? kiloFarklari.get(Number(k.sira_id)) || 0 : 0;
    return { kg: k.kg + ek, yag_kg: k.yag };
  });
  if (siraDisiFark !== 0 && randKayit.length > 0 && randKayit.every((k) => k.yag_kg > 0)) {
    randKayit[0].kg += siraDisiFark;
  }
  const rand = randimanHesapla(randKayit, { ondalik: 1 });
  oz.bakiye = bakiye(hareketler).kurus;
  oz.kg = yuvarla2(oz.kg);
  oz.yag = yuvarla2(oz.yag);
  oz.hakYag = yuvarla2(oz.hakYag);
  oz.yagsiz = rand.yagsiz;
  oz.randiman = rand.deger;
  return oz;
}

/** "2 kez parayla · 1 kez yağla" (sıfır olanlar yazılmaz); hiç sıkım yoksa "–". */
export function odemeSekliYazi(oz) {
  const parca = [];
  if (oz.para) {
    parca.push(oz.para + " kez parayla");
  }
  if (oz.yagIle) {
    parca.push(oz.yagIle + " kez yağla");
  }
  if (oz.karisik) {
    parca.push(oz.karisik + " kez karışık");
  }
  return parca.length ? parca.join(" · ") : "–";
}

// ---------------------------------------------------------------- arama ve öneri

/** Türkçe duyarsız arama anahtarı: "Hasan ÇELİK" → "hasan celik". */
export function aramaAnahtari(metin) {
  const harf = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u", â: "a", î: "i", û: "u" };
  return String(metin || "")
    .toLocaleLowerCase("tr-TR")
    .replace(/[çğıöşüâîû]/g, (c) => harf[c])
    .replace(/\s+/g, " ")
    .trim();
}

/** Üretici listesinde istemci tarafı arama (ad ya da köy). Boş arama → hepsi. */
export function ureticiAra(ureticiler, aranan) {
  const telBulunan = telefonAramasi(ureticiler, aranan);
  if (telBulunan) {
    return telBulunan;
  }
  const a = aramaAnahtari(aranan);
  if (!a) {
    return (ureticiler || []).slice();
  }
  return (ureticiler || []).filter((u) => aramaAnahtari(u.ad + " " + (u.koy || "")).includes(a));
}

/**
 * YD17.1 (K2): Yeni müşteri formu ve üst aramada 2 harften sonra tarayıcı içi eski müşteri önerileri.
 * Sunucuya isim gitmez; yalnız çözülmüş (cozulemedi !== true) üreticiler taranır.
 */
export function eskiMusteriOnerileri(ureticiler, aranan, enCok = 6) {
  const temiz = String(aranan || "").trim();
  if (temiz.length < 2) {
    return [];
  }
  const okunur = (ureticiler || []).filter((u) => u && !u.cozulemedi && u.ad);
  return ureticiAra(okunur, temiz).slice(0, Math.max(1, Number(enCok) || 6));
}

/** YD46: Üretici kartı önerileri ve dörtten çok eşleşmede "+N kart daha" özeti. */
export function eskiMusteriOneriOzeti(ureticiler, aranan, enCok = 4) {
  const temiz = String(aranan || "").trim();
  if (temiz.length < 2) {
    return { satirlar: [], fazla: 0, toplam: 0, fazlaMetni: "" };
  }
  const okunur = (ureticiler || []).filter((u) => u && !u.cozulemedi && u.ad);
  const tumu = ureticiAra(okunur, temiz);
  const sinir = Math.max(1, Number(enCok) || 4);
  const fazla = Math.max(0, tumu.length - sinir);
  return {
    satirlar: tumu.slice(0, sinir),
    fazla,
    toplam: tumu.length,
    fazlaMetni: fazla > 0 ? "+" + fazla + " kart daha" : "",
  };
}

/**
 * Sıradaki çözülmüş addan üretici önerisi: sıraya daha önce üretici yazıldıysa o; yoksa adı birebir (Türkçe duyarsız)
 * tutan TEK üretici. Birden çok aynı adlı üretici varsa öneri yok (yanlış kişiye yazılmasın). Bulunamazsa null.
 */
export function ureticiOner(ureticiler, siraAdi, siraUreticiId) {
  const liste = ureticiler || [];
  if (siraUreticiId) {
    const kayitli = liste.find((u) => Number(u.id) === Number(siraUreticiId));
    if (kayitli) {
      return kayitli;
    }
  }
  const a = aramaAnahtari(siraAdi);
  if (!a) {
    return null;
  }
  const tutan = liste.filter((u) => aramaAnahtari(u.ad) === a);
  return tutan.length === 1 ? tutan[0] : null;
}

// ---------------------------------------------------------------- teslim hesabı

/**
 * Sıkım ücretinin ödenişi. Girdi:
 *   kg, ucretKg (sıkımda dondurulan TL/kg; null = ücret yok), yag (çıkan yağ lt), hakYag (sırada dondurulan hak yağı),
 *   hakOrani (%; hakYag yoksa yedek), sekil "para" | "yag" | "karisik", yagLt (karışıkta yağla ödenen lt),
 *   indirimKurus (yalnız para kısmından; yağ ile ödemede yok).
 * Çıktı (kuruş ve litre):
 *   tarifeKurus  — kg × tarife (indirimsiz),
 *   paraKurus    — alınacak para (indirim düşülmüş, yağla ödenen kısım hariç),
 *   yagOdeme     — ücrete karşılık fabrikada kalan yağ (lt),
 *   teslimYag    — üreticiye teslim edilecek yağ (lt),
 *   uygulananKgUcret — TL/kg (iki ondalık): yağla ödenen kısım tam değerinden sayılır, indirim düşürür,
 *   tarifeAlti   — uygulanan < tarife,
 *   hatalar      — boşsa geçerli.
 */
/** YD17.1 (K9): hak yağı oranı boşken "Yağ ile" ve "Karışık" kutularının üstünde gösterilen mesaj. */
export const YAGLA_ODEME_KAPALI_MESAJ =
  "Yağla ödeme kapalı. Patronun oranı girmesi lazım. Şimdilik para ya da veresiye seçin.";

/** Hak yağı oranı ya da sırada dondurulmuş hak yağı varsa yağ ile / karışık ödeme açılır. */
export function yaglaOdemeAcikMi(hakYag, hakOrani) {
  return Number(hakYag) > 0 || Number(hakOrani) > 0;
}

export function ucretHesabi(g) {
  const kg = Number(g.kg) || 0;
  const yag = Number(g.yag) || 0;
  const tarifeKurus = sikimUcretiKurus(kg, g.ucretKg);
  const indirim = Math.max(0, Math.round(Number(g.indirimKurus) || 0));
  let hak = g.hakYag !== null && g.hakYag !== undefined ? Number(g.hakYag) : null;
  if ((hak === null || !(hak > 0)) && Number(g.hakOrani) > 0) {
    hak = yuvarla2((yag * Number(g.hakOrani)) / 100);
  }
  const sekil = g.sekil === "yag" || g.sekil === "karisik" ? g.sekil : "para";
  const sonuc = {
    sekil,
    tarifeKurus: tarifeKurus || 0,
    paraKurus: 0,
    yagKurus: 0,
    yagOdeme: 0,
    teslimYag: yuvarla2(yag),
    hakYag: hak,
    uygulananKgUcret: null,
    tarifeAlti: false,
    indirimKurus: 0,
    hatalar: [],
  };
  if (tarifeKurus === null) {
    // Fabrikada sıkım ücreti tanımlı değil: para alınmaz, tarife denetimi de yok.
    if (sekil !== "para") {
      sonuc.hatalar.push("Sıkım ücreti tanımlı değil; yağ ile ödeme hesaplanamaz.");
    }
    return sonuc;
  }
  if (sekil === "yag") {
    if (!(hak > 0)) {
      sonuc.hatalar.push(YAGLA_ODEME_KAPALI_MESAJ);
      return sonuc;
    }
    if (indirim > 0) {
      sonuc.hatalar.push("Yağ ile ödemede para indirimi uygulanmaz.");
    }
    sonuc.yagKurus = tarifeKurus;
    sonuc.yagOdeme = yuvarla2(hak);
    sonuc.teslimYag = yuvarla2(yag - hak);
    sonuc.uygulananKgUcret = yuvarla2(Number(g.ucretKg));
    return sonuc;
  }
  let oran = 0;
  if (sekil === "karisik") {
    const lt = Number(g.yagLt);
    if (!(hak > 0)) {
      sonuc.hatalar.push(YAGLA_ODEME_KAPALI_MESAJ);
      return sonuc;
    }
    if (!(lt > 0) || lt >= hak) {
      sonuc.hatalar.push("Karışıkta yağla ödenen litre 0'dan büyük, hak yağından (" + String(yuvarla2(hak)).replace(".", ",") + " lt) küçük olmalı.");
      return sonuc;
    }
    oran = lt / hak;
    sonuc.yagOdeme = yuvarla2(lt);
    sonuc.teslimYag = yuvarla2(yag - lt);
  }
  const paraTarife = Math.round(tarifeKurus * (1 - oran));
  sonuc.yagKurus = Math.max(0, tarifeKurus - paraTarife);
  if (indirim > paraTarife) {
    sonuc.hatalar.push("İndirim alınacak sıkım ücretinden büyük olamaz.");
  }
  sonuc.indirimKurus = Math.min(indirim, paraTarife);
  sonuc.paraKurus = paraTarife - sonuc.indirimKurus;
  // Uygulanan kilo başı ücret: yağla ödenen kısım tarifeden sayılır; indirim yalnız düşürür.
  sonuc.uygulananKgUcret = kg > 0 ? yuvarla2((tarifeKurus - sonuc.indirimKurus) / kg / 100) : null;
  sonuc.tarifeAlti = sonuc.uygulananKgUcret !== null && sonuc.uygulananKgUcret < yuvarla2(Number(g.ucretKg));
  return sonuc;
}

/** Fabrikadan verilen kapların ücreti (kuruş). Fiyat tanımsızsa 0 ve fiyatYok / yesilFiyatYok = true. */
export function ambalajHesabi(
  teneke,
  bidon,
  tenekeKurus,
  bidonKurus,
  yesilBidon = 0,
  yesilBidonKurus = null,
  yesilOzelTutarKurus = null
) {
  const t = Math.max(0, Math.floor(Number(teneke) || 0));
  const b = Math.max(0, Math.floor(Number(bidon) || 0));
  const y = Math.max(0, Math.floor(Number(yesilBidon) || 0));
  const tf = tenekeKurus === null || tenekeKurus === undefined ? null : Number(tenekeKurus);
  const bf = bidonKurus === null || bidonKurus === undefined ? null : Number(bidonKurus);
  const yf = yesilBidonKurus === null || yesilBidonKurus === undefined ? null : Number(yesilBidonKurus);
  const ozelVar = yesilOzelTutarKurus !== null && yesilOzelTutarKurus !== undefined;
  const yesilTutar = y === 0 ? 0 : ozelVar ? Math.max(0, Math.round(Number(yesilOzelTutarKurus) || 0)) : y * (yf || 0);
  return {
    teneke: t,
    bidon: b,
    yesilBidon: y,
    tenekeKurus: t * (tf || 0),
    bidonKurus: b * (bf || 0),
    yesilBidonKurus: yesilTutar,
    toplamKurus: t * (tf || 0) + b * (bf || 0) + yesilTutar,
    fiyatYok: (t > 0 && tf === null) || (b > 0 && bf === null),
    yesilFiyatYok: y > 0 && !ozelVar && yf === null,
  };
}

/** YD49: fabrikadan verilen kapların kalemleri, tutarı ve içlerindeki yağ (yarım dolan son kap kendi litresiyle). */
export function turAmbalaj(kaplar, teslimYag = Infinity) {
  const kalemler = [];
  let toplamKurus = 0;
  let kapLt = 0;
  let hata = false;
  for (const b of kaplar) {
    const adet = Number(b.adet);
    if (!Number.isInteger(adet) || adet<0 || adet>200) {
      hata = true;
      continue;
    }
    if (!adet) continue;
    const kurus = kurusOku(String(b.tutar));
    if (kurus===null || kurus<0 || !String(b.tutar).trim()) {
      hata = true;
      continue;
    }
    const ad = b.ad+" "+String(b.litre).replace(".",",")+" lt × "+adet;
    kalemler.push({tur_id:b.id,eski_tur:b.eski_tur,ad,kap_adi:b.ad,litre:b.litre,adet,kurus});
    toplamKurus += kurus;
    kapLt += adet*b.litre;
    if (b.yarim_lt && adet>b.dolu) kapLt -= b.litre-b.yarim_lt;
  }
  // Yağdan çok hacimli bidon da alınabilir (80 lt yağ, 2 × 55 lt bidon): dağıtımda teslim edilecek yağı aşmaz.
  return {kalemler,toplamKurus,kapLt:yuvarla2(Math.min(kapLt,Math.max(0,teslimYag))),hata};
}

/**
 * Yağ dağıtımı denetimi: 16 lt teneke × adet + 5 lt bidon × adet + kendi kabına + depoda emanet = teslim edilecek yağ.
 * Dönen: { toplam, fark (teslim − toplam), tamam }.
 */
export function yagDagitimi(d, teslimYag) {
  const sayi = (x) => Math.max(0, sayiOku(x) || 0);
  const toplam = yuvarla2(sayi(d.kapLt) + Math.floor(sayi(d.teneke)) * TENEKE_LT + Math.floor(sayi(d.bidon)) * BIDON_LT + sayi(d.kendi) + sayi(d.emanet));
  const fark = yuvarla2(Number(teslimYag) - toplam);
  return { toplam, fark, tamam: Math.abs(fark) < YAG_PAYI };
}

/**
 * YD16 + YD16.1: Teslim ekranının varsayılan yağ dağıtımı ve fabrikadan yeşil bidon ön doldurması.
 * Yağcı fabrikadan teneke/bidon girdiyse hazır doldurulur; kalanı kendi kabına yazılır.
 * Yeşil bidon yalnız ambalaj/ücret satırıdır; teslim edilecek yağ litresinden düşülmez.
 * bidonYesilKurus tanımlıysa yesilBidonTutarKurus = yesilBidon × bidonYesilKurus, değilse null (ofis elle yazar).
 */
export function varsayilanDagitim(satir, teslimYag, bidonYesilKurus = null) {
  const yag = Math.max(0, yuvarla2(Number(teslimYag) || 0));
  const d = satir && satir.dolum && typeof satir.dolum === "object" ? satir.dolum : null;
  const teneke = d ? Math.max(0, Math.floor(Number(d.teneke16_adet) || 0)) : 0;
  const bidon = d ? Math.max(0, Math.floor(Number(d.bidon5_adet) || 0)) : 0;
  const yesilBidon = d ? Math.max(0, Math.floor(Number(d.yesil_fabrika_adet) || 0)) : 0;
  const kendi = Math.max(0, yuvarla2(yag - teneke * TENEKE_LT - bidon * BIDON_LT));
  const fiyatVar =
    bidonYesilKurus !== null && bidonYesilKurus !== undefined && Number.isFinite(Number(bidonYesilKurus));
  const yesilBidonTutarKurus = yesilBidon > 0 ? (fiyatVar ? yesilBidon * Number(bidonYesilKurus) : null) : 0;
  return { teneke, bidon, yesilBidon, yesilBidonTutarKurus, kendi, emanet: 0 };
}

/**
 * Hesap özeti: toplam = sıkım (para) + kaplar + önceki bakiye (işaretli). Ödenenler + veresiye = toplam olmalı.
 * odeme: { nakit, kart, havale, veresiye } kuruş. Toplam eksiyse (fabrika borçlu) ödeme alınmaz, fark cariye kalır.
 */
export function hesapOzeti(paraKurus, ambalajKurus, oncekiBakiye, odeme) {
  const toplam = Math.round(Number(paraKurus) || 0) + Math.round(Number(ambalajKurus) || 0) + Math.round(Number(oncekiBakiye) || 0);
  const o = odeme || {};
  const nakit = Math.max(0, Math.round(Number(o.nakit) || 0));
  const kart = Math.max(0, Math.round(Number(o.kart) || 0));
  const havale = Math.max(0, Math.round(Number(o.havale) || 0));
  const alinan = nakit + kart + havale;
  let veresiye = Math.max(0, Math.round(Number(o.veresiye) || 0));
  let tamam = alinan + veresiye === toplam;
  if (toplam < 0) {
    veresiye = toplam;
    tamam = alinan === 0;
  }
  return { toplam, alinan, veresiye, nakit, kart, havale, tamam, yeniBakiye: toplam - alinan };
}

/** "Tamamı nakit" / "Tamamı veresiye" düğmeleri: ödeme alanlarının yeni değerleri. */
export function tamamiOdeme(toplam, sekil) {
  const t = Math.max(0, Math.round(Number(toplam) || 0));
  if (sekil === "veresiye") {
    return { nakit: 0, kart: 0, havale: 0, veresiye: t };
  }
  if (sekil === "havale") {
    return { nakit: 0, kart: 0, havale: t, veresiye: 0 };
  }
  if (sekil === "kart") {
    return { nakit: 0, kart: t, havale: 0, veresiye: 0 };
  }
  return { nakit: t, kart: 0, havale: 0, veresiye: 0 };
}

/**
 * Teslimde yazılacak cari satırlarının içeriği (şifrelenmeden önce). Sırası: SIKIM, TENEKE (teneke), TENEKE (bidon),
 * TAHSILAT (nakit, kart, havale; tutarı olanlar). Veresiye satır açmaz: borç cariye kalır.
 * g: { siraNo, kg, ucretKg, yag, ucret (ucretHesabi), ambalaj (ambalajHesabi), dagitim {kendi, emanet},
 *      odeme (hesapOzeti), indirimSebep }.
 */
export function teslimHareketleri(g) {
  const u = g.ucret;
  const a = g.ambalaj;
  const fiyat = String(yuvarla2(g.ucretKg || 0)).replace(".", ",");
  const kgYazi = Number(g.kg).toLocaleString("tr-TR", { maximumFractionDigits: 1 });
  const lt = (n) => String(yuvarla2(n)).replace(".", ",") + " lt";
  let aciklama = "Sıkım ücreti · Sıra " + g.siraNo + " · " + kgYazi + " kg × " + fiyat + " TL";
  if (u.sekil === "yag") {
    aciklama = "Sıkım · Sıra " + g.siraNo + " · " + kgYazi + " kg · yağ ile ödendi (" + lt(u.yagOdeme) + ")";
  } else if (u.sekil === "karisik") {
    aciklama += " · " + lt(u.yagOdeme) + " yağ ile";
  }
  if (u.indirimKurus > 0) {
    aciklama += " · indirim " + tlYaz(u.indirimKurus) + " (" + String(g.indirimSebep || "").trim() + ")";
  }
  const sikim = {
    tur: "SIKIM",
    tutar_kurus: u.sekil === "yag" ? 0 : u.paraKurus,
    yon: "B",
    sekil: null,
    aciklama,
    sira_no: g.siraNo,
    kg: Number(g.kg),
    yag: yuvarla2(g.yag),
    ucret_sekli: u.sekil,
    hak_lt: u.yagOdeme,
    uygulanan_kg: u.uygulananKgUcret,
  };
  if (u.indirimKurus > 0) {
    sikim.indirim_kurus = u.indirimKurus;
    const sebepTemiz = String(g.indirimSebep || "").trim();
    if (sebepTemiz) {
      sikim.indirim_sebep = sebepTemiz;
    }
  }
  if (u.yagKurus > 0) {
    sikim.yag_kurus = u.yagKurus;
  }
  if (u.tarifeKurus > 0) {
    sikim.tarife_kurus = u.tarifeKurus;
  }
  const dagitim = g.dagitim || {};
  if (Number(dagitim.kendi) > 0) {
    sikim.kendi_lt = yuvarla2(dagitim.kendi);
  }
  if (Number(dagitim.emanet) > 0) {
    sikim.emanet_lt = yuvarla2(dagitim.emanet);
  }
  const liste = [sikim];
  for (const b of a?.kalemler || []) {
    liste.push({tur:"TENEKE",kap:"tur",tur_id:b.tur_id,eski_tur:b.eski_tur,kap_adi:b.kap_adi,litre:b.litre,
      adet:b.adet,tutar_kurus:b.kurus,yon:"B",sekil:null,aciklama:b.ad});
  }
  if (a && a.teneke > 0) {
    liste.push({ tur: "TENEKE", tutar_kurus: a.tenekeKurus, yon: "B", sekil: null, aciklama: "Teneke · " + a.teneke + " adet", kap: "teneke16", adet: a.teneke });
  }
  if (a && a.bidon > 0) {
    liste.push({ tur: "TENEKE", tutar_kurus: a.bidonKurus, yon: "B", sekil: null, aciklama: "Bidon · " + a.bidon + " adet", kap: "bidon5", adet: a.bidon });
  }
  if (a && a.yesilBidon > 0) {
    liste.push({
      tur: "TENEKE",
      tutar_kurus: a.yesilBidonKurus,
      yon: "B",
      sekil: null,
      aciklama: "Yeşil bidon · " + a.yesilBidon + " adet",
      kap: "bidon_yesil",
      adet: a.yesilBidon,
    });
  }
  for (const sekil of Object.keys(ODEME_SEKILLERI)) {
    const tutar = g.odeme ? g.odeme[sekil] : 0;
    if (tutar > 0) {
      liste.push({ tur: "TAHSILAT", tutar_kurus: tutar, yon: "A", sekil, aciklama: ODEME_SEKILLERI[sekil] + " tahsilat" });
    }
  }
  return liste;
}

/** Elle tahsilat (üretici kartından). Tutar > 0 ve şekil geçerli olmalı. */
export function tahsilatKaydi(tutarKurus, sekil, not) {
  if (!(tutarKurus > 0)) {
    return { hata: "Tutar 0'dan büyük olmalı." };
  }
  if (!ODEME_SEKILLERI[sekil]) {
    return { hata: "Ödeme şekli seç." };
  }
  const ek = String(not || "").replace(/\s+/g, " ").trim().slice(0, 120);
  return { nesne: { tur: "TAHSILAT", tutar_kurus: tutarKurus, yon: "A", sekil, aciklama: ODEME_SEKILLERI[sekil] + " tahsilat" + (ek ? " — " + ek : "") } };
}

/** Üretici kartında saklanan en çok araç sayısı (LRU; 1000 bayt şifreleme sınırını korur). */
export const ARAC_EN_COK = 6;
const URETICI_EN_COK_BAYT = 980;
const utf8Boyut = (metin) => new TextEncoder().encode(metin).length;

function plakaAnahtarYerel(plaka) {
  return String(plaka || "").toLocaleUpperCase("tr-TR").replace(/[\s._/-]+/g, "").trim().slice(0, 20);
}

function plakaYazimTemizle(plaka) {
  const ham = String(plaka || "").replace(/\s+/g, " ").trim().toLocaleUpperCase("tr-TR");
  const sikisik = ham.replace(/[\s-]+/g, "");
  const m = /^(\d{2})([A-ZÇĞİÖŞÜ]{1,3})(\d{2,4})$/.exec(sikisik);
  if (m) {
    return m[1] + " " + m[2] + " " + m[3];
  }
  return ham.slice(0, 20);
}

/** Üretici kartındaki araclar[] dizisini doğrular, tekilleştirir ve son kullanım sırasıyla en çok 6 kayıt döner. */
export function araclariTemizle(araclar) {
  if (!Array.isArray(araclar)) {
    return [];
  }
  const harita = new Map();
  for (const a of araclar) {
    if (!a || typeof a !== "object") {
      continue;
    }
    const anahtar = plakaAnahtarYerel(a.plaka);
    if (!anahtar) {
      continue;
    }
    const plaka = plakaYazimTemizle(a.plaka);
    const daraHam = a.son_dara_kg === null || a.son_dara_kg === undefined || a.son_dara_kg === "" ? null : Number(a.son_dara_kg);
    const dara = daraHam !== null && Number.isFinite(daraHam) && daraHam > 0 && daraHam <= 200000 ? yuvarla2(daraHam) : null;
    const zamanHam = Number(a.son_zaman);
    const zaman = Number.isFinite(zamanHam) && zamanHam > 0 ? Math.round(zamanHam) : 0;
    const onceki = harita.get(anahtar);
    if (!onceki || zaman >= onceki.son_zaman) {
      harita.set(anahtar, {
        plaka,
        son_dara_kg: dara !== null ? dara : (onceki ? onceki.son_dara_kg : null),
        son_zaman: zaman,
      });
    }
  }
  return [...harita.values()]
    .sort((a, b) => b.son_zaman - a.son_zaman || a.plaka.localeCompare(b.plaka, "tr"))
    .slice(0, ARAC_EN_COK);
}

/** Üreticinin araç listesine plakayı ve (varsa) son darayı ekler / günceller (LRU, en çok ARAC_EN_COK). */
export function aracHafizaGuncelle(araclar, plaka, daraKg, zaman) {
  const anahtar = plakaAnahtarYerel(plaka);
  const mevcut = araclariTemizle(araclar);
  if (!anahtar) {
    return mevcut;
  }
  const yeniPlaka = plakaYazimTemizle(plaka);
  const daraHam = daraKg === null || daraKg === undefined || daraKg === "" ? null : Number(daraKg);
  const yeniDara = daraHam !== null && Number.isFinite(daraHam) && daraHam > 0 && daraHam <= 200000 ? yuvarla2(daraHam) : null;
  const yeniZaman = Number.isFinite(Number(zaman)) && Number(zaman) > 0 ? Math.round(Number(zaman)) : Date.now();
  const diger = [];
  let eskiDara = null;
  for (const a of mevcut) {
    if (plakaAnahtarYerel(a.plaka) === anahtar) {
      eskiDara = a.son_dara_kg;
      continue;
    }
    diger.push(a);
  }
  const birlesik = [
    { plaka: yeniPlaka, son_dara_kg: yeniDara !== null ? yeniDara : eskiDara, son_zaman: yeniZaman },
    ...diger,
  ];
  return araclariTemizle(birlesik);
}

// YD2: tel / tel_onay bu fonksiyonda kurulmaz; mevcut kayıttaki telefon telefonHesap.js telefonuKoru ile taşınır.
/** Üretici kaydı içeriği: ad zorunlu; köy, not ve araçlar (plaka/dara) isteğe bağlı. Telefon alanı YOK. */
export function ureticiKaydi(ad, koy, not, araclar) {
  const temiz = (x, n) => String(x || "").replace(/\s+/g, " ").trim().slice(0, n);
  const a = temiz(ad, 60);
  if (a.length < 2) {
    return { hata: "Üretici adı en az 2 harf olmalı." };
  }
  const nesne = { ad: a, koy: temiz(koy, 40), not: String(not || "").trim().slice(0, 400) };
  const temizAraclar = araclariTemizle(araclar);
  if (temizAraclar.length > 0) {
    nesne.araclar = temizAraclar;
    while (nesne.araclar.length > 1 && utf8Boyut(JSON.stringify(nesne)) > URETICI_EN_COK_BAYT) {
      nesne.araclar.pop();
    }
    while (nesne.not.length > 0 && utf8Boyut(JSON.stringify(nesne)) > URETICI_EN_COK_BAYT) {
      nesne.not = nesne.not.slice(0, -10);
    }
    if (utf8Boyut(JSON.stringify(nesne)) > URETICI_EN_COK_BAYT) {
      delete nesne.araclar;
    }
  }
  return { nesne };
}

/** Kısa tarih "22.11" (Türkiye saati). Tarayıcıdan bağımsız: bazı ICU sürümleri gün/ayı "22/11" yazıyor. */
export function kisaTarih(ms) {
  const parcalar = new Intl.DateTimeFormat("tr-TR", { day: "2-digit", month: "2-digit", timeZone: "Europe/Istanbul" }).formatToParts(new Date(Number(ms)));
  const bul = (tur) => (parcalar.find((p) => p.type === tur) || { value: "" }).value;
  return bul("day") + "." + bul("month");
}

/** Uzun tarih "4 Aralık" (Türkiye saati). */
export function uzunTarih(ms) {
  return new Date(Number(ms)).toLocaleDateString("tr-TR", { day: "numeric", month: "long", timeZone: "Europe/Istanbul" });
}

// ---------------------------------------------------------------- YD17: ödemeli kayıtta kilo düzeltmesi

/** Kilo düzeltme sebebinin hazır seçenekleri (kod → ekranda görünen ad). "diger"de kısa metin zorunludur. */
export const SEBEP_SECENEKLERI = [
  ["yazim", "Yazım hatası"],
  ["yeniden_tartim", "Yeniden tartıldı"],
  ["diger", "Diğer"],
];
export const SEBEP_METIN_EN_COK = 80;

/**
 * Sebep seçimini doğrular ve şifrelenecek nesneyi kurar. Dönen: { nesne, yazi } ya da { hata }.
 * nesne: { sira_id, kod, not } (not yalnız "diger"de); yazi: ekranda ve cari satırında görünen metin.
 */
export function sebepNesnesi(siraId, kod, not) {
  const secenek = SEBEP_SECENEKLERI.find(([k]) => k === kod);
  if (!secenek) {
    return { hata: "Kilo değişti: düzeltme sebebini seç." };
  }
  const temiz = String(not || "").replace(/\s+/g, " ").trim().slice(0, SEBEP_METIN_EN_COK);
  if (kod === "diger" && temiz.length < 3) {
    return { hata: "\"Diğer\" sebep için kısa bir açıklama yaz (en az 3 harf)." };
  }
  const nesne = { sira_id: Number(siraId), kod };
  if (kod === "diger") {
    nesne.not = temiz;
  }
  return { nesne, yazi: sebepYazisi(nesne) };
}

/** Çözülmüş sebep nesnesinin okunur metni ("Yeniden tartıldı", "Diğer: çuval eksik sayılmış"). */
export function sebepYazisi(n) {
  if (!n || typeof n !== "object") {
    return "";
  }
  const secenek = SEBEP_SECENEKLERI.find(([k]) => k === n.kod);
  if (!secenek) {
    return "";
  }
  if (n.kod === "diger" && n.not) {
    return "Diğer: " + String(n.not);
  }
  return secenek[1];
}

/**
 * Sıranın bugünkü sıkım ücreti (kuruş): geri alınmamış, ters kayıtla düzeltilmemiş SIKIM satırları + daha önceki
 * kilo düzeltmeleri. Teneke / tahsilat kiloya bağlı değildir, girmez. hareketler: o sıranın çözülmüş satırları.
 * okunamadi: çözülemeyen satır varsa true (o zaman tutar hesaplanmaz).
 */
export function siraSikimUcreti(hareketler) {
  const satirlar = ekstre(hareketler || []);
  let kurus = 0;
  let sikimVar = false;
  for (const s of satirlar) {
    if (s.h.cozulemedi) {
      return { kurus: 0, sikimVar: false, okunamadi: true };
    }
    if (s.h.tur === "SIKIM" && !s.duzeltildi) {
      kurus += etki(s.h);
      sikimVar = true;
    } else if (s.h.tur === "DUZELTME" && s.h.kilo_duzeltme) {
      kurus += etki(s.h);
    }
  }
  return { kurus, sikimVar, okunamadi: false };
}

/**
 * Kilo düzeltmesinin cari farkı: ücret kiloyla orantılı ölçeklenir (indirim ve yağla ödenen pay oranıyla korunur).
 * Dönen: { eskiKurus, yeniKurus, farkKurus, yon "B"|"A"|null } ya da { hata }.
 */
export function kiloDuzeltmeHesabi(hareketler, eskiKg, yeniKg) {
  const eski = Number(eskiKg);
  const yeni = Number(yeniKg);
  if (!(eski > 0) || !(yeni > 0)) {
    return { hata: "Kilo geçersiz." };
  }
  const u = siraSikimUcreti(hareketler);
  if (u.okunamadi) {
    return { hata: "Bu kaydın cari satırları okunamadı (fabrika anahtarı farklı); kilo düzeltilemez." };
  }
  const eskiKurus = u.kurus;
  const yeniKurus = Math.round((eskiKurus * yeni) / eski);
  const fark = yeniKurus - eskiKurus;
  let yon = null;
  if (fark > 0) {
    yon = "B";
  } else if (fark < 0) {
    yon = "A";
  }
  return { eskiKurus, yeniKurus, farkKurus: fark, yon, sikimVar: u.sikimVar };
}

/** Onay metni: "Ücret 2.400 → 2.640 TL. +240 TL müşterinin carisine borç yazılacak." */
export function kiloDuzeltmeOnayMetni(h) {
  if (h.farkKurus === 0) {
    return "Kilo değişiyor; ücret değişmiyor (" + tlYaz(h.eskiKurus) + "). Kilo farkı cariye not olarak yazılacak.";
  }
  const bas = "Ücret " + tutarYaz(h.eskiKurus) + " → " + tlYaz(h.yeniKurus) + ". ";
  if (h.farkKurus > 0) {
    return bas + "+" + tlYaz(h.farkKurus) + " müşterinin carisine borç yazılacak.";
  }
  return bas + "−" + tlYaz(-h.farkKurus) + " müşterinin carisine alacak yazılacak.";
}

/** Cariye yazılacak düzeltme satırının içeriği (şifrelenmeden önce). Eski satırlar değişmez. */
export function kiloDuzeltmeKaydi(g) {
  const kgYazi = (n) => Number(n).toLocaleString("tr-TR", { maximumFractionDigits: 2 });
  const fark = Math.round(Number(g.farkKurus) || 0);
  return {
    tur: "DUZELTME",
    tutar_kurus: Math.abs(fark),
    yon: fark < 0 ? "A" : "B",
    sekil: null,
    aciklama: "Kilo düzeltmesi · Sıra " + g.siraNo + " · " + kgYazi(g.eskiKg) + " → " + kgYazi(g.yeniKg) + " kg",
    sebep: String(g.sebep || "").slice(0, 120),
    kilo_duzeltme: true,
    sira_no: g.siraNo,
    kg_eski: Number(g.eskiKg),
    kg_yeni: Number(g.yeniKg),
    kg_fark: yuvarla2(Number(g.yeniKg) - Number(g.eskiKg)),
  };
}

// ---------------------------------------------------------------- YD17.3 (H2): aynı kişinin diğer bekleyen kayıtları

/**
 * Teslim ekranında aynı kişinin teslim bekleyen başka kayıtlarını bulur (yalnız tarayıcıda çözülmüş ad ve
 * uretici_id ile; sunucuya isim gitmez). Önce bugünküler, sonra önceki günler (tarih yeniden eskiye).
 */
export function ayniKisininDigerBekleyenleri(siraListesi, mevcutSira, { ureticiId = null, ad = "", adlar = null, bugun = null } = {}) {
  if (!Array.isArray(siraListesi) || !mevcutSira) {
    return [];
  }
  const hedefUretici = Number(ureticiId || mevcutSira.uretici_id || 0);
  const hedefAd = aramaAnahtari(ad);
  if (!hedefUretici && !hedefAd) {
    return [];
  }
  const bulunan = [];
  for (const s of siraListesi) {
    if (!s || Number(s.id) === Number(mevcutSira.id)) {
      continue;
    }
    if (s.durum !== "bitti" || s.teslim) {
      continue;
    }
    const ikiKart = Boolean(hedefUretici && s.uretici_id);
    if (ikiKart && Number(s.uretici_id) !== hedefUretici) {
      continue;
    }
    const satirAd = adlar && adlar.get ? adlar.get(s.id) : "";
    const ayniAd = Boolean(hedefAd && satirAd && aramaAnahtari(satirAd) === hedefAd);
    if (!ikiKart && !ayniAd) {
      continue;
    }
    const eskiGun = Boolean(bugun && s.gun && s.gun !== bugun);
    const tarihYazi = eskiGun ? kisaGunTarih(s.gun) : (s.gun ? kisaGunTarih(s.gun) : "bugün");
    bulunan.push({
      id: s.id,
      siraNo: s.sira_no,
      kod: s.kod,
      gun: s.gun || null,
      eskiGun,
      tarihYazi: eskiGun ? tarihYazi : "bugün",
      tamTarih: tarihYazi,
      yalnizAd: !ikiKart,
      yagVar: Boolean(s.yag_kg),
    });
  }
  bulunan.sort((a, b) => {
    if (a.eskiGun !== b.eskiGun) {
      return a.eskiGun ? 1 : -1;
    }
    if (a.gun !== b.gun) {
      return String(b.gun || "").localeCompare(String(a.gun || ""));
    }
    return Number(a.siraNo || 0) - Number(b.siraNo || 0);
  });
  return bulunan;
}

/**
 * Aynı kişinin bekleyen başka kayıtları için uyarı metni.
 * 1 kayıt: "Bu kişinin bekleyen bir kaydı daha var (Kod 9259, 19.12)"
 */
export function bekleyenDigerKayitUyarisi(digerler) {
  if (!Array.isArray(digerler) || !digerler.length) {
    return "";
  }
  const etiket = (x) => "Kod " + x.kod + ", " + (x.tarihYazi || x.tamTarih || "bugün");
  if (digerler.some((x) => x.yalnizAd)) {
    const adet = digerler.length === 1 ? "bir" : digerler.length;
    return "Aynı adla bekleyen " + adet + " kayıt daha var (" + digerler.map(etiket).join(" · ") + ")";
  }
  if (digerler.length === 1) {
    return "Bu kişinin bekleyen bir kaydı daha var (" + etiket(digerler[0]) + ")";
  }
  return "Bu kişinin bekleyen " + digerler.length + " kaydı daha var (" + digerler.map(etiket).join(" · ") + ")";
}

// ---------------------------------------------------------------- YD46: teslim edilen işin gerçek ödeme özeti (Bitenler ve sıkım fişi ortak)

const ODEME_KISA_AD = { nakit: "nakit", kart: "kart", havale: "havale" };
const ODEME_FIS_AD = { nakit: "Nakit", kart: "Kart", havale: "Havale / EFT" };

function payBirimYazi(n, birim) {
  return Number(n || 0).toLocaleString("tr-TR", { maximumFractionDigits: 2 }) + (birim === "kg" ? " kg" : " lt");
}

function aciklamadanIndirimKurus(aciklama) {
  const m = /indirim\s+([0-9.,]+)\s*TL/i.exec(String(aciklama || ""));
  if (!m) {
    return 0;
  }
  const okunan = kurusOku(m[1]);
  return okunan && okunan > 0 ? okunan : 0;
}

function ambalajEtiketleri(h) {
  if (h.kap==="tur") return {ad:h.aciklama,kisaAd:h.kap_adi,tur:h.kap};
  const adet = Math.max(0, Math.floor(Number(h.adet) || 0));
  if (h.kap === "teneke16") {
    return { ad: adet > 0 ? "Teneke (" + adet + " adet)" : "Teneke", kisaAd: "teneke", tur: "teneke" };
  }
  if (h.kap === "bidon5") {
    return { ad: adet > 0 ? "Bidon (" + adet + " adet)" : "Bidon", kisaAd: "bidon", tur: "bidon" };
  }
  if (h.kap === "bidon_yesil") {
    return { ad: adet > 0 ? "Yeşil bidon · " + adet + " adet" : "Yeşil bidon", kisaAd: "bidon", tur: "bidon_yesil" };
  }
  const ac = String(h.aciklama || "");
  if (/teneke/i.test(ac)) {
    return { ad: ac || "Teneke", kisaAd: "teneke", tur: "teneke" };
  }
  if (/bidon/i.test(ac)) {
    return { ad: ac || "Bidon", kisaAd: "bidon", tur: "bidon" };
  }
  return { ad: ac || "Ambalaj", kisaAd: "ambalaj", tur: "diger" };
}

function teslimAmbalajOzeti(ambalajlar) {
  const parcalar = [];
  const gruplar = new Map();
  for (const a of ambalajlar) {
    if (!(a.kurus > 0)) {
      continue;
    }
    gruplar.set(a.kisaAd, (gruplar.get(a.kisaAd) || 0) + a.kurus);
  }
  for (const [kisaAd, kurus] of gruplar.entries()) {
    parcalar.push(tlYaz(kurus) + " " + kisaAd);
  }
  return parcalar;
}

function odemeGrupla(satirlar) {
  const toplamlar = new Map();
  for (const h of satirlar) {
    const tutar = Math.round(Number(h.tutar_kurus) || 0);
    if (!(tutar > 0)) {
      continue;
    }
    const sekil = ODEME_KISA_AD[h.sekil] ? h.sekil : "diger";
    toplamlar.set(sekil, (toplamlar.get(sekil) || 0) + tutar);
  }
  const liste = [];
  for (const sekil of [...Object.keys(ODEME_KISA_AD), "diger"]) {
    const kurus = toplamlar.get(sekil) || 0;
    if (kurus > 0) {
      liste.push({
        sekil,
        ad: ODEME_FIS_AD[sekil] || "Ödeme",
        kisaAd: ODEME_KISA_AD[sekil] || "ödeme",
        kurus,
      });
    }
  }
  return liste;
}

/**
 * YD46: Teslim edilmiş bir işin gerçek ödeme bilgisini çözülmüş cari hareketlerinden kurar.
 * Hem Bitenler tablosu (İş 2) hem sonradan basılan sıkım fişi (İş 3) tek ortak kaynak olarak bunu kullanır.
 * İptal edilmiş (silindi) ve ters kayıtla düzeltilmiş satırlar sayılmaz.
 * Sonradan alınan tahsilat, teslim anındaki ödeme gibi gösterilmez; ayrı `sonradanKurus` alanında döner.
 */
export function siraOdemeBilgisi(s, siraHareketleri, secenek = {}) {
  const birim = secenek.birim === "kg" ? "kg" : "litre";
  const bosSonuc = (durum, ozet) => ({
    durum,
    okunabilir: false,
    ozet,
    ucretSekli: null,
    hakYag: 0,
    sikimBrutKurus: 0,
    sikimNetKurus: 0,
    yagKurus: 0,
    indirimKurus: 0,
    ambalaj: [],
    ambalajKurus: 0,
    oncekiKurus: 0,
    oncekiBiliniyor: false,
    toplamKurus: 0,
    odemeler: [],
    alinanKurus: 0,
    veresiyeKurus: 0,
    sonradanOdemeler: [],
    sonradanKurus: 0,
    guncelBakiyeKurus: null,
    bakiyeTarihi: secenek.bakiyeTarihi || null,
    dagitim: null,
    hesap: null,
  });
  if (secenek.destek) {
    return bosSonuc("destek", "");
  }
  if (secenek.kasaAcik === false) {
    return bosSonuc("yok", "Ödeme bilgisi yok");
  }
  if (secenek.okunamadi) {
    return bosSonuc("okunamadi", "Ödeme bilgisi okunamadı");
  }
  if (!Array.isArray(siraHareketleri)) {
    return bosSonuc("yok", "Ödeme bilgisi yok");
  }
  const gecerliSira = gecerliHareketler(siraHareketleri);
  if (gecerliSira.some((h) => h.cozulemedi)) {
    return bosSonuc("okunamadi", "Ödeme bilgisi okunamadı");
  }
  const ureticiVar = Array.isArray(secenek.ureticiHareketleri);
  const gecerliUretici = ureticiVar ? gecerliHareketler(secenek.ureticiHareketleri) : [];
  const ureticiEksik = ureticiVar && gecerliUretici.some((h) => h.cozulemedi);
  const siraIdler = new Set(gecerliSira.map((h) => Number(h.id)).filter((id) => Number.isFinite(id) && id > 0));
  const terslenenler = new Set();
  for (const h of [...gecerliSira, ...gecerliUretici]) {
    if (h.ters_id) {
      const tid = Number(h.ters_id);
      if (h.cozulemedi && siraIdler.has(tid)) {
        return bosSonuc("okunamadi", "Ödeme bilgisi okunamadı");
      }
      terslenenler.add(tid);
    }
  }
  const aktifler = gecerliSira.filter((h) => !h.ters_id && !terslenenler.has(Number(h.id)));
  const sikimlar = aktifler.filter((h) => h.tur === "SIKIM");
  const kiloDuzeltmeler = aktifler.filter((h) => h.tur === "DUZELTME" && h.kilo_duzeltme);
  const ambalajSatirlari = aktifler.filter((h) => h.tur === "TENEKE");
  const siraTahsilatlari = aktifler.filter((h) => h.tur === "TAHSILAT");
  if (!sikimlar.length && !ambalajSatirlari.length && !siraTahsilatlari.length) {
    return bosSonuc("yok", "Ödeme bilgisi yok");
  }
  const sikimZaman = [...sikimlar, ...ambalajSatirlari].reduce((en, h) => Math.max(en, Number(h.zaman || 0)), 0);
  const teslimSayi = s ? Number(s.teslim || 0) : 0;
  const teslimRef = teslimSayi > 0 && teslimSayi >= sikimZaman ? teslimSayi : sikimZaman;
  const teslimTahsilat = siraTahsilatlari.filter((h) => !(teslimRef > 0 && Number(h.zaman || 0) > teslimRef));
  const sonradanSiraTahsilat = siraTahsilatlari.filter((h) => teslimRef > 0 && Number(h.zaman || 0) > teslimRef);
  const sonSikim = sikimlar[sikimlar.length - 1] || null;
  let hakYag = 0;
  let sikimNetKurus = 0;
  let indirimKurus = 0;
  let yagKurus = 0;
  let tarifeKurus = 0;
  let kendiLt = 0;
  let emanetLt = 0;
  for (const h of sikimlar) {
    hakYag += Number(h.hak_lt || 0);
    sikimNetKurus += etki(h);
    const ind = Number.isSafeInteger(h.indirim_kurus) && h.indirim_kurus >= 0 ? h.indirim_kurus : aciklamadanIndirimKurus(h.aciklama);
    indirimKurus += ind;
    if (Number.isSafeInteger(h.yag_kurus) && h.yag_kurus > 0) {
      yagKurus += h.yag_kurus;
    }
    if (Number.isSafeInteger(h.tarife_kurus) && h.tarife_kurus > 0) {
      tarifeKurus += h.tarife_kurus;
    }
    if (Number(h.kendi_lt) > 0) {
      kendiLt += Number(h.kendi_lt);
    }
    if (Number(h.emanet_lt) > 0) {
      emanetLt += Number(h.emanet_lt);
    }
  }
  for (const h of kiloDuzeltmeler) {
    sikimNetKurus += etki(h);
  }
  hakYag = yuvarla2(Math.max(0, hakYag));
  sikimNetKurus = Math.max(0, Math.round(sikimNetKurus));
  const ucretSekli = sonSikim
    ? sonSikim.ucret_sekli || (hakYag > 0 && sikimNetKurus === 0 ? "yag" : hakYag > 0 ? "karisik" : "para")
    : "para";
  if (ucretSekli === "karisik" && yagKurus === 0) {
    const bazTarife = tarifeKurus > 0 ? tarifeKurus : s ? sikimUcretiKurus(s.kg, s.ucret_kg) || 0 : 0;
    if (bazTarife > sikimNetKurus + indirimKurus) {
      yagKurus = bazTarife - sikimNetKurus - indirimKurus;
    }
  }
  const sikimBrutKurus = ucretSekli === "yag" ? 0 : ucretSekli === "karisik" ? sikimNetKurus + indirimKurus + yagKurus : sikimNetKurus + indirimKurus;
  let tenekeAdet = 0;
  let bidonAdet = 0;
  const ambalaj = [];
  for (const h of ambalajSatirlari) {
    const kurus = Math.max(0, Math.round(Number(h.tutar_kurus) || 0));
    const bilgi = ambalajEtiketleri(h);
    const adet = Math.max(0, Math.floor(Number(h.adet) || 0));
    if (h.kap === "teneke16") {
      tenekeAdet += adet;
    } else if (h.kap === "bidon5") {
      bidonAdet += adet;
    }
    ambalaj.push({ kap: h.kap || null, adet, ad: bilgi.ad, kisaAd: bilgi.kisaAd, kurus });
  }
  const ambalajKurus = ambalaj.reduce((t, a) => t + a.kurus, 0);
  const buIsToplamKurus = sikimNetKurus + ambalajKurus;
  const odemeler = odemeGrupla(teslimTahsilat);
  const alinanKurus = odemeler.reduce((t, o) => t + o.kurus, 0);
  let oncekiKurus = 0;
  let oncekiBiliniyor = false;
  let guncelBakiyeKurus = null;
  if (ureticiVar && !ureticiEksik) {
    oncekiBiliniyor = true;
    for (const h of gecerliUretici) {
      const ayniSira = s && h.sira_id !== null && h.sira_id !== undefined && Number(h.sira_id) === Number(s.id);
      if (ayniSira) {
        continue;
      }
      if (teslimRef > 0 && Number(h.zaman || 0) < teslimRef) {
        oncekiKurus += etki(h);
      }
    }
    guncelBakiyeKurus = bakiye(gecerliUretici).kurus;
  }
  const teslimToplamKurus = buIsToplamKurus + oncekiKurus;
  const veresiyeKurus = Math.max(0, teslimToplamKurus - alinanKurus);
  const buIsVeresiyeKurus = oncekiKurus > 0 ? Math.max(0, buIsToplamKurus - alinanKurus) : veresiyeKurus;
  const sonradanHam = [...sonradanSiraTahsilat];
  if (veresiyeKurus > 0 && ureticiVar && !ureticiEksik && teslimRef > 0) {
    const ureticiId = sonSikim ? sonSikim.uretici_id : aktifler[0] ? aktifler[0].uretici_id : null;
    for (const h of gecerliUretici) {
      if (h.tur !== "TAHSILAT" || h.ters_id || terslenenler.has(Number(h.id))) {
        continue;
      }
      if (h.sira_id !== null && h.sira_id !== undefined) {
        continue;
      }
      if (ureticiId !== null && ureticiId !== undefined && Number(h.uretici_id) !== Number(ureticiId)) {
        continue;
      }
      if (Number(h.zaman || 0) > teslimRef) {
        sonradanHam.push(h);
      }
    }
  }
  const sonradanOdemeler = odemeGrupla(sonradanHam);
  const sonradanKurus = sonradanOdemeler.reduce((t, o) => t + o.kurus, 0);
  const odemeParcalari = [];
  if (hakYag > 0 && !(ambalajKurus > 0 && sikimNetKurus === 0)) {
    odemeParcalari.push(payBirimYazi(hakYag, birim) + " yağ ile");
  }
  for (const o of odemeler) {
    odemeParcalari.push(tlYaz(o.kurus) + " " + o.kisaAd);
  }
  if (buIsVeresiyeKurus > 0) {
    odemeParcalari.push(tlYaz(buIsVeresiyeKurus) + " veresiye");
  }
  if (indirimKurus > 0) {
    odemeParcalari.push(tlYaz(indirimKurus) + " indirim");
  }
  let ozet = "";
  if (ambalajKurus > 0) {
    const kalemler = [];
    if (sikimNetKurus > 0) {
      kalemler.push(tlYaz(sikimNetKurus) + " ücret");
    } else if (hakYag > 0) {
      kalemler.push(payBirimYazi(hakYag, birim) + " yağ ile");
    }
    kalemler.push(...teslimAmbalajOzeti(ambalaj));
    const kalemYazi = kalemler.join(" + ");
    ozet = odemeParcalari.length ? kalemYazi + " · " + odemeParcalari.join(" · ") : kalemYazi;
  } else if (buIsVeresiyeKurus > 0) {
    ozet = odemeParcalari.join(" · ");
  } else if (odemeParcalari.length) {
    ozet = "Ödendi: " + odemeParcalari.join(" · ");
  } else {
    ozet = "Ödendi: 0 TL";
  }
  const kgDeger = s && Number(s.kg) > 0 ? Number(s.kg) : sonSikim ? Number(sonSikim.kg || 0) : 0;
  const ucretKg = s && s.ucret_kg !== null && s.ucret_kg !== undefined ? Number(s.ucret_kg) : null;
  const kgYazi = Number(kgDeger || 0).toLocaleString("tr-TR", { maximumFractionDigits: 1 }) + " kg";
  const sikimYazi =
    ucretKg !== null && Number.isFinite(ucretKg) && ucretKg > 0
      ? "Sıkım ücreti (" + kgYazi + " × " + String(yuvarla2(ucretKg)).replace(".", ",") + " TL)"
      : "Sıkım ücreti";
  const dagitimVar = tenekeAdet > 0 || bidonAdet > 0 || kendiLt > 0 || emanetLt > 0;
  const dagitim = dagitimVar ? { teneke: tenekeAdet, bidon: bidonAdet, kendi: yuvarla2(kendiLt), emanet: yuvarla2(emanetLt) } : null;
  const hesap = {
    sikimYazi,
    sikimKurus: sikimBrutKurus,
    yagOdeme: hakYag,
    yagKurus,
    indirimKurus,
    ambalaj: ambalaj.map((a) => ({ ad: a.ad, kurus: a.kurus })),
    oncekiKurus,
    toplamKurus: teslimToplamKurus,
    odemeler: odemeler.map((o) => ({ ad: o.ad, kurus: o.kurus })),
    cariyeKurus: veresiyeKurus,
    sonradanKurus,
    // Sıraya bağlı olmayan tahsilat üreticinin bütün borcuna sayılır; fiş bunu "hesaba" diye söyler.
    sonradanGenel: sonradanHam.length > sonradanSiraTahsilat.length,
    sonradanOdemeler: sonradanOdemeler.map((o) => ({ ad: o.ad, kurus: o.kurus })),
    yeniBakiyeKurus: guncelBakiyeKurus,
    bakiyeTarihi: guncelBakiyeKurus !== null && secenek.bakiyeTarihi ? secenek.bakiyeTarihi : null,
  };
  return {
    durum: "tamam",
    okunabilir: true,
    ozet,
    ucretSekli,
    hakYag,
    sikimBrutKurus,
    sikimNetKurus,
    yagKurus,
    indirimKurus,
    ambalaj,
    ambalajKurus,
    oncekiKurus,
    oncekiBiliniyor,
    toplamKurus: teslimToplamKurus,
    odemeler,
    alinanKurus,
    veresiyeKurus,
    buIsVeresiyeKurus,
    sonradanOdemeler,
    sonradanKurus,
    guncelBakiyeKurus,
    bakiyeTarihi: hesap.bakiyeTarihi,
    dagitim,
    hesap,
  };
}

/**
 * YD46: Bitenler tablosunda teslim edilmiş işin Sonuç hücresi metni.
 * Teslim edilmemiş işte mevcut ortak.sonucOzeti kullanılır; havuzcu.js bu fonksiyonu çağırmaz.
 */
export function bitenTeslimOzeti(s, birim, odemeBilgisi) {
  if (!s || s.yag_kg === null || s.yag_kg === undefined) {
    return "";
  }
  const parca = [yagMiktar(s.yag_kg, birim) + " · " + (satirDaraBekliyorMu(s) ? "Net tartım bekleniyor" : randiman(s.kg, s.yag_kg) + (birim === "kg" ? " kg/kg" : " kg/lt"))];
  if (s.asit !== null && s.asit !== undefined) {
    parca.push("asit " + asitYazi(s.asit));
  }
  if (odemeBilgisi && odemeBilgisi.durum !== "destek" && odemeBilgisi.ozet) {
    parca.push(odemeBilgisi.ozet);
  }
  return parca.join(" · ");
}

/**
 * YD46: "Yağ ile" seçiliyken ambalaj parası ve eski borç yoksa para ödeme kutuları (nakit/kart/havale/veresiye)
 * gizlenir ve gizli kutulardaki eski değerler hesaba girmez.
 */
export function yagIleParaKutulariGizliMi(sekil, ambalajKurus, oncekiBakiye) {
  return sekil === "yag" && !(Math.round(Number(ambalajKurus) || 0) > 0) && !(Math.round(Number(oncekiBakiye) || 0) > 0);
}

/**
 * YD46: Teslim hesap özetindeki "Teslim edilecek yağ" satırı.
 * Depoda emanet varsa müşteriye verilecek miktarla emaneti ayırır: "Müşteriye 70 lt · depoda emanet 20 lt".
 */
export function teslimYagSatirMetni(teslimYag, emanet, birim = "litre") {
  const toplam = yuvarla2(Math.max(0, Number(teslimYag) || 0));
  const emanetSayi = yuvarla2(Math.max(0, Number(emanet) || 0));
  if (emanetSayi > 0) {
    const musteriye = yuvarla2(Math.max(0, toplam - emanetSayi));
    return "Müşteriye " + payBirimYazi(musteriye, birim) + " · depoda emanet " + payBirimYazi(emanetSayi, birim);
  }
  return payBirimYazi(toplam, birim);
}

// ---------------------------------------------------------------- YD46 (İş 5): küsurat yuvarlama ve indirim sebebi

/** 100 TL = 10.000 kuruş (yuvarlama adımı ve sebepsiz indirim sınırı). */
export const KUSURAT_ADIM_KURUS = 10000;
export const KUSURAT_SEBEP = "küsurat";

/**
 * YD46: Küsurat yuvarlama hesabı (tüm hesap kuruş tamsayı).
 * Bu işin para sıkım ücreti + ambalaj toplamı alttaki 100 TL'ye iner; eski borç hesaba katılmaz.
 * Fark 0 ise, sonuç 100 TL altına inerse, fark para ücretinden büyükse ya da "yağ ile" seçiliyse düğme çıkmaz.
 */
export function kusuratYuvarlamaHesabi(g) {
  const sekil = g && g.sekil ? g.sekil : "para";
  const para = Math.max(0, Math.round(Number(g && g.paraTarifeKurus) || 0));
  const ambalaj = Math.max(0, Math.round(Number(g && g.ambalajKurus) || 0));
  if (sekil === "yag" || !(para > 0)) {
    return { uygun: false, bazKurus: para + ambalaj, hedefKurus: 0, farkKurus: 0, etiket: "" };
  }
  const bazKurus = para + ambalaj;
  const hedefKurus = Math.floor(bazKurus / KUSURAT_ADIM_KURUS) * KUSURAT_ADIM_KURUS;
  const farkKurus = bazKurus - hedefKurus;
  if (!(farkKurus > 0) || hedefKurus < KUSURAT_ADIM_KURUS || farkKurus > para) {
    return { uygun: false, bazKurus, hedefKurus, farkKurus, etiket: "" };
  }
  return {
    uygun: true,
    bazKurus,
    hedefKurus,
    farkKurus,
    etiket: tlYaz(hedefKurus) + "'ye yuvarla (−" + tlYaz(farkKurus) + ")",
  };
}

/** YD47: düz hesap adımı 500 TL; indirim en çok 200 TL ve hesabın %10'u olabilir. */
export const DUZ_HESAP_ADIM_KURUS = 50000;
export const DUZ_HESAP_EN_COK_KURUS = 20000;
export const DUZ_HESAP_SEBEP = "düz hesap";

/**
 * YD47: Düz hesap (3.600 → 3.500, 4.200 → 4.000). Bu işin tutarı alttaki 500 TL'nin katına iner.
 * İndirim sınırı aşılırsa ya da 100 TL'lik yuvarlama zaten aynı tutara iniyorsa düğme çıkmaz.
 */
export function duzHesapHesabi(g) {
  const yakin = kusuratYuvarlamaHesabi(g);
  const bazKurus = yakin.bazKurus;
  const hedefKurus = Math.floor(bazKurus / DUZ_HESAP_ADIM_KURUS) * DUZ_HESAP_ADIM_KURUS;
  const farkKurus = bazKurus - hedefKurus;
  const para = Math.max(0, Math.round(Number(g && g.paraTarifeKurus) || 0));
  const sinirKurus = Math.min(DUZ_HESAP_EN_COK_KURUS, Math.floor(bazKurus / 10), para);
  const yok = { uygun: false, bazKurus, hedefKurus, farkKurus, etiket: "" };
  if ((g && g.sekil === "yag") || !(para > 0) || !(hedefKurus > 0) || !(farkKurus > 0) || farkKurus > sinirKurus) {
    return yok;
  }
  if (yakin.uygun && yakin.hedefKurus === hedefKurus) {
    return yok;
  }
  return {
    uygun: true,
    bazKurus,
    hedefKurus,
    farkKurus,
    etiket: tlYaz(hedefKurus) + "'ye yuvarla (−" + tlYaz(farkKurus) + ")",
  };
}

/**
 * YD46: İndirim sebebi kuralı.
 * 100 TL'nin (10.000 kuruş) altındaki indirimde sebep boşsa "küsurat" sayılır; 100 TL ve üstünde en az 3 harf zorunlu.
 */
export function indirimSebepCoz(indirimKurus, yazilanSebep) {
  const tutar = Math.max(0, Math.round(Number(indirimKurus) || 0));
  const temiz = String(yazilanSebep || "").replace(/\s+/g, " ").trim();
  if (!(tutar > 0)) {
    return { gecerli: true, sebep: "", otomatik: false, hata: "" };
  }
  if (tutar < KUSURAT_ADIM_KURUS) {
    if (!temiz) {
      return { gecerli: true, sebep: KUSURAT_SEBEP, otomatik: true, hata: "" };
    }
    if (temiz.length < 3) {
      return { gecerli: false, sebep: temiz, otomatik: false, hata: "İndirim sebebi en az 3 harf olmalı (boş bırakırsan \"küsurat\" sayılır)." };
    }
    return { gecerli: true, sebep: temiz, otomatik: false, hata: "" };
  }
  if (temiz.length < 3) {
    return { gecerli: false, sebep: temiz, otomatik: false, hata: "İndirim sebebi zorunlu." };
  }
  return { gecerli: true, sebep: temiz, otomatik: false, hata: "" };
}

/**
 * YD46: Yuvarlama uygulanınca ya da kaldırılınca tek ödeme kutusu tam doluysa yeni toplama günceller;
 * kısmi dağıtılmışsa ya da boşsa kutulara dokunmaz.
 */
export function yuvarlamaOdemeGuncelle(odeme, eskiToplamKurus, yeniToplamKurus) {
  const o = odeme || {};
  const kopya = {
    nakit: Math.max(0, Math.round(Number(o.nakit) || 0)),
    kart: Math.max(0, Math.round(Number(o.kart) || 0)),
    havale: Math.max(0, Math.round(Number(o.havale) || 0)),
    veresiye: Math.max(0, Math.round(Number(o.veresiye) || 0)),
  };
  const eski = Math.round(Number(eskiToplamKurus) || 0);
  const yeni = Math.max(0, Math.round(Number(yeniToplamKurus) || 0));
  const dolular = Object.keys(kopya).filter((ad) => kopya[ad] > 0);
  if (dolular.length === 1 && kopya[dolular[0]] === eski) {
    kopya[dolular[0]] = yeni;
    return { guncellendi: true, alan: dolular[0], odeme: kopya };
  }
  return { guncellendi: false, alan: null, odeme: kopya };
}

/** YD46: Üretici kartında tahsilat düğmesinin yazısı ("100 TL tahsil et") ve geçerliliği. */
export function tahsilatDugmeDurumu(tutarMetin) {
  const kurus = kurusOku(tutarMetin);
  if (kurus !== null && kurus > 0) {
    return { gecerli: true, kurus, metin: tlYaz(kurus) + " tahsil et" };
  }
  return { gecerli: false, kurus: null, metin: "Tahsilatı kaydet" };
}

export function teslimGeriSorusu(odeme) {
  const kurus = odeme?.alinanKurus;
  if (!odeme?.okunabilir || !Number.isSafeInteger(kurus) || kurus <= 0) {
    return "Teslim geri alınsın mı?";
  }
  const odemeler = odeme.odemeler ?? [{ sekil: "nakit", kurus }];
  const cumleler = odemeler.map(o => {
    const tutar = tlYaz(o.kurus);
    if (o.sekil === "nakit") {
      return tutar + " nakit kasadan çıkacak.";
    }
    const tur = ODEME_KISA_AD[o.sekil];
    return tutar + (tur ? " " + tur : "") + " tahsilatı geri alınacak.";
  });
  cumleler.push("Geri alınsın mı?");
  return cumleler.join(" ");
}
