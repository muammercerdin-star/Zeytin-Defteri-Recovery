// YD12.1 — Kantar istasyon ekranı (K1–K5) saf hesap ve durum makinesi modülü.
// DOM, tarayıcı depolaması ve ağ isteği yoktur; Node testleri ve tarayıcı aynı kodu çalıştırır.
// KVKK / Sıfır Bilgi: plaka, müşteri ve köy önerileri yalnız tarayıcıda çözülmüş yerel veriden üretilir.
import {
  KABUL_KAPLAR,
  boxDaraHesapla,
  sonYerOnerileri,
  tumDaraBekleyenler,
  satirDaraBekliyorMu,
} from "./kabulHesap.js";
import { farkTartimHesapla } from "./aracHesap.js";
import { bugunOzeti } from "./kantarBekleyen.js";
import { acikTartimlar, plakaAnahtar, plakaBicimle, plakaEslesmeBul, sayiOku } from "./kantar.js";
import { telefonDuzelt } from "./telefon.js";
import { sonIslemZamani } from "./telefonHesap.js";

export const ISTASYON_BIDON_LT = [16, 20, 25, 30, 55];
export const ONERI_EN_COK = 3;
export const K5_DONUS_SN = 5;
export const KANTAR_YENILEME_MS = 10000;

function yuvarla2(n) {
  return Math.round(Number(n) * 100) / 100;
}

function bosMu(deger) {
  return deger === null || deger === undefined || String(deger).trim() === "";
}

function kgYaz(n) {
  return Number(n || 0).toLocaleString("tr-TR", { maximumFractionDigits: 1 });
}

/**
 * Hasat kuralı: kantar istasyon ekranı (K1–K5) yalnız iki koşul birlikteyken açılır:
 * 1) Cihaz oturumunun rolü "kantar".
 * 2) Fabrika ayarlarında "Kabul akışı" açık (ayar.kabul.acik === true).
 */
export function kantarIstasyonAcikMi(veri) {
  return Boolean(
    veri &&
      veri.destek !== true &&
      veri.cihaz &&
      veri.cihaz.rol === "kantar" &&
      veri.ayar &&
      veri.ayar.kabul &&
      veri.ayar.kabul.acik
  );
}

/**
 * K2/K3/K4 büyük rakam tuşları için girdi güncellemesi (0–9, ⌫, temizle).
 * En çok 6 hane (200.000 kg üst sınırı); baştaki gereksiz sıfır atılır.
 */
export function kiloTusEkle(mevcut, tus) {
  const ham = String(mevcut || "").replace(/\D/g, "");
  if (tus === "temizle" || tus === "Temizle") {
    return "";
  }
  if (tus === "⌫" || tus === "sil") {
    return ham.slice(0, -1);
  }
  if (!/^[0-9]$/.test(String(tus))) {
    return ham;
  }
  if (ham === "" && tus === "0") {
    return "";
  }
  const yeni = (ham + tus).slice(0, 6);
  return yeni;
}

/**
 * K1 Bekleyenler listesi (en eski üstte, mükerrer kart yok):
 * - isim_bekliyor dökme kabuller (tur: "isim_bekliyor")
 * - açık (tamamlanmamış) parçalı kabuller (tur: "transit_acik")
 * - ismi girilmiş ama darası henüz alınmamış sıra satırları (tur: "dara_bekliyor")
 */
export function k1Bekleyenler(sira, kabuller) {
  const ogeler = [];
  for (const k of Array.isArray(kabuller) ? kabuller : []) {
    if (!k || k.durum !== "isim_bekliyor") {
      continue;
    }
    if (k.tur === "dokme") {
      ogeler.push({
        tur: "isim_bekliyor",
        kaynak: "kabul",
        id: Number(k.id),
        kabulId: Number(k.id),
        plaka_sifreli: k.plaka_sifreli || null,
        arac_turu_sifreli: k.arac_turu_sifreli || null,
        brut_kg: k.brut_kg ?? null,
        dara_kg: k.dara_kg ?? null,
        net_kg: k.net_kg ?? null,
        parca_sayisi: Number(k.parca_sayisi || 0),
        iptalEdilebilir: Number(k.parca_sayisi || 0) === 0,
        zaman: Number(k.olusturma || 0),
        kabul: k,
      });
    } else if (k.tur === "parcali") {
      const parcaSayisi = Number(k.parca_sayisi || 0);
      ogeler.push({
        tur: "transit_acik",
        kaynak: "kabul",
        id: Number(k.id),
        kabulId: Number(k.id),
        plaka_sifreli: k.plaka_sifreli || null,
        arac_turu_sifreli: k.arac_turu_sifreli || null,
        brut_kg: k.brut_kg ?? null,
        son_tartim_kg: k.son_tartim_kg ?? k.brut_kg ?? null,
        parca_sayisi: parcaSayisi,
        iptalEdilebilir: parcaSayisi === 0,
        zaman: Number(k.olusturma || 0),
        kabul: k,
      });
    }
  }
  for (const s of acikTartimlar(sira)) {
    ogeler.push({
      tur: "dara_bekliyor",
      kaynak: "sira",
      id: Number(s.id),
      siraId: Number(s.id),
      kabulId: s.kabul_id ? Number(s.kabul_id) : null,
      sira_no: s.sira_no || null,
      kod: s.kod || "",
      plaka_sifreli: s.plaka_sifreli || null,
      brut_kg: s.brut_kg ?? null,
      zaman: Number(s.gelis || 0),
      satir: s,
    });
  }
  ogeler.sort((a, b) => a.zaman - b.zaman || a.id - b.id);
  return ogeler;
}

/** K4 Dara bekleyen araçlar listesi (en eski üstte): hem açık sira hem darasız isim_bekliyor dökme kabuller. */
export function k4DaraListesi(sira, kabuller) {
  return tumDaraBekleyenler(sira, kabuller).sort(
    (a, b) => Number(a.gelis || 0) - Number(b.gelis || 0) || Number(a.id || 0) - Number(b.id || 0)
  );
}

/**
 * K1 alt özet (YD22 (4)): ofis Kantar sayfasıyla aynı hesap (bugunOzeti) — yalnız bugünün fabrika gününde kantardan
 * geçen araçlar; kabulden sıraya geçen araç bir kez; darası eksik araç brütle sayılır ve etiket "Bugün kilo" olur.
 * veri: /gun cevabı (gun, sira, kabuller, ozet). Dönen: { bugunArac, bugunKg, daraEksik, kgEtiket, siradaKisi }.
 */
export function k1GunOzeti(veri) {
  const o = bugunOzeti(veri || null);
  const daraEksik = Number(o.daraEksik || 0);
  return {
    bugunArac: o.arac,
    bugunKg: Number(o.kg || 0),
    daraEksik,
    kgEtiket: daraEksik > 0 ? "Bugün kilo" : "Bugün net",
    siradaKisi: Number((veri && veri.ozet && veri.ozet.bekleyen) || 0),
  };
}

function haritadanPlaka(nesne, plakaHarita) {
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
 * S3 + YD14: Plaka öneri çipleri — yalnız tarayıcıda çözülmüş yerel veriden, en çok 3 çip.
 * - Kayıtlı araçlar önce gelir, ardından eski müşteri plaka hafızası.
 * - D3: Yazılan plakanın kendisi (plakaAnahtar eşitse) öneri çipi olarak tekrar gösterilmez.
 */
export function sonPlakaOnerileri({ kayitliAraclar, indeks, kabuller, sira, plakaHarita, yazilan = "", enCok = ONERI_EN_COK }) {
  const sinir = Math.max(1, Math.min(ONERI_EN_COK, Number(enCok) || ONERI_EN_COK));
  const adaylar = new Map();
  const ekle = (hamPlaka, zaman, uretici, sonDaraKg, kayitliArac = null) => {
    const anahtar = plakaAnahtar(hamPlaka);
    if (!anahtar) {
      return;
    }
    const bicimli = plakaBicimle(hamPlaka);
    const t = Number(zaman) || 0;
    const mevcut = adaylar.get(anahtar);
    if (!mevcut) {
      adaylar.set(anahtar, {
        anahtar,
        plaka: bicimli,
        zaman: t,
        kayitli: Boolean(kayitliArac),
        kayitliArac: kayitliArac || null,
        ad: uretici ? String(uretici.ad || "") : "",
        koy: uretici ? String(uretici.koy || "") : "",
        ureticiId: uretici && uretici.id ? Number(uretici.id) : null,
        sonDaraKg: sonDaraKg ?? null,
      });
      return;
    }
    if (kayitliArac && !mevcut.kayitli) {
      mevcut.kayitli = true;
      mevcut.kayitliArac = kayitliArac;
    }
    if (t > mevcut.zaman) {
      mevcut.zaman = t;
    }
    if (!mevcut.ad && uretici && uretici.ad) {
      mevcut.ad = String(uretici.ad);
      mevcut.koy = String(uretici.koy || "");
      mevcut.ureticiId = uretici.id ? Number(uretici.id) : null;
    }
    if (mevcut.sonDaraKg === null && sonDaraKg !== null && sonDaraKg !== undefined) {
      mevcut.sonDaraKg = sonDaraKg;
    }
  };

  for (const a of Array.isArray(kayitliAraclar) ? kayitliAraclar : []) {
    if (!a || a.cozulemedi || !a.plaka) {
      continue;
    }
    ekle(a.plaka, a.guncelleme || a.olusturma || 0, null, a.bos_kg ?? null, a);
  }
  for (const k of Array.isArray(kabuller) ? kabuller : []) {
    if (!k || k.durum === "iptal") {
      continue;
    }
    const p = haritadanPlaka(k, plakaHarita);
    if (p) {
      ekle(p, k.olusturma, null, k.dara_kg ?? null);
    }
  }
  for (const s of Array.isArray(sira) ? sira : []) {
    if (!s || s.durum === "iptal") {
      continue;
    }
    const p = haritadanPlaka(s, plakaHarita);
    if (p) {
      ekle(p, s.gelis, null, s.dara_kg ?? null);
    }
  }
  if (indeks instanceof Map) {
    for (const kayit of indeks.values()) {
      const ilk = Array.isArray(kayit.ureticiler) && kayit.ureticiler.length ? kayit.ureticiler[0] : null;
      const z = Math.max(Number(kayit.sonDaraZaman || 0), ilk ? Number(ilk.sonZaman || 0) : 0);
      ekle(kayit.plaka, z, ilk, kayit.sonDaraKg);
    }
  }

  const q = plakaAnahtar(yazilan);
  let liste = [...adaylar.values()];
  if (q) {
    // D3: yazılan plakanın kendisi öneri çipi olarak tekrar gösterilmez.
    liste = liste.filter((x) => x.anahtar !== q && x.anahtar.includes(q));
  }
  liste.sort((a, b) => {
    if (a.kayitli !== b.kayitli) {
      return a.kayitli ? -1 : 1;
    }
    if (q) {
      const aBas = a.anahtar.startsWith(q) ? 0 : 1;
      const bBas = b.anahtar.startsWith(q) ? 0 : 1;
      if (aBas !== bBas) {
        return aBas - bBas;
      }
    }
    return b.zaman - a.zaman || a.plaka.localeCompare(b.plaka, "tr");
  });
  return liste.slice(0, sinir);
}

/** Seçilen plakanın "Geçen sefer: <isim> · <köy>" eşleşmesi (yalnız çözülmüş yerel indeksten). */
export function plakaGecenSefer(indeks, plaka) {
  const es = plakaEslesmeBul(indeks, plaka);
  if (!es || es.durum === "bos") {
    return null;
  }
  const u = es.uretici || (Array.isArray(es.ureticiler) && es.ureticiler.length ? es.ureticiler[0] : null);
  return {
    durum: es.durum,
    plaka: es.plaka,
    ad: u ? String(u.ad || "") : "",
    koy: u ? String(u.koy || "") : "",
    ureticiId: u && u.id ? Number(u.id) : null,
    sonDaraKg: es.sonDaraKg ?? null,
    acikTartim: es.acikTartim || null,
  };
}

/**
 * S3: K3 eski müşteri önerileri ("Ad · Köy") — yalnız tarayıcıda çözülmüş üreticilerden, son kullanılan önce, en çok 3.
 */
export function eskiMusteriOnerileri(ureticiler, aranan, enCok = ONERI_EN_COK) {
  const sinir = Math.max(1, Math.min(ONERI_EN_COK, Number(enCok) || ONERI_EN_COK));
  const q = String(aranan || "").trim().toLocaleLowerCase("tr-TR");
  if (!q) {
    return [];
  }
  const eslesen = [];
  for (const u of Array.isArray(ureticiler) ? ureticiler : []) {
    if (!u || u.cozulemedi || !u.ad) {
      continue;
    }
    const ad = String(u.ad).trim();
    const koy = String(u.koy || "").trim();
    const adKucuk = ad.toLocaleLowerCase("tr-TR");
    const koyKucuk = koy.toLocaleLowerCase("tr-TR");
    if (!adKucuk.includes(q) && !koyKucuk.includes(q)) {
      continue;
    }
    const bas = adKucuk.startsWith(q) ? 0 : 1;
    eslesen.push({
      id: Number(u.id),
      ad,
      koy,
      etiket: koy ? ad + " · " + koy : ad,
      bas,
      zaman: sonIslemZamani(u, []),
    });
  }
  eslesen.sort((a, b) => a.bas - b.bas || b.zaman - a.zaman || a.ad.localeCompare(b.ad, "tr"));
  return eslesen.slice(0, sinir).map(({ id, ad, koy, etiket }) => ({ id, ad, koy, etiket }));
}

/** S3: K3 son köy öneri çipleri — yalnız tarayıcıda çözülmüş veriden, son kullanılan önce, en çok 3. */
export function sonKoyOnerileri(cozulmusYerler, ureticiler, enCok = ONERI_EN_COK) {
  const sinir = Math.max(1, Math.min(ONERI_EN_COK, Number(enCok) || ONERI_EN_COK));
  return sonYerOnerileri(cozulmusYerler, ureticiler, sinir);
}

/** K3 üst çipleri ve K5 çoklu mal sahibi listesi (E1) için bu araçta kaydedilenler. */
export function aracKaydedilenler(sira, kabulId, adCozum) {
  const kid = Number(kabulId);
  if (!kid) {
    return [];
  }
  const satirlar = (Array.isArray(sira) ? sira : [])
    .filter((s) => s && s.durum !== "iptal" && Number(s.kabul_id) === kid)
    .sort((a, b) => Number(a.sira_no || 0) - Number(b.sira_no || 0) || Number(a.id || 0) - Number(b.id || 0));
  return satirlar.map((s) => {
    let ad = "";
    if (typeof adCozum === "function") {
      ad = String(adCozum(s) || "");
    } else if (adCozum && typeof adCozum.get === "function") {
      ad = String(adCozum.get(s.id) || (s.ad_sifreli ? adCozum.get(s.ad_sifreli) : "") || "");
    }
    return {
      id: Number(s.id),
      siraNo: Number(s.sira_no || 0),
      kod: String(s.kod || ""),
      ad,
      kap: s.kap || "kasa",
      kasa: Number(s.kasa || 0),
      kg: Number(s.kg || 0),
      brutKg: Number(s.brut_kg || s.kg || 0),
      daraBekliyor: satirDaraBekliyorMu(s),
      token: s.token || "",
      zaman: Number(s.gelis || 0),
      bidon_adet: s.bidon_adet ?? null,
      bidon_lt: s.bidon_lt ?? null,
    };
  });
}

/**
 * K3 karışık bidon seçimi: her çip kendi adedini tutar (ör. 55 lt ×2 + 25 lt ×1).
 * Sunucuya göç olmadan gider: bidon_adet = toplam adet, bidon_lt = ortalama litre
 * (adet × lt = toplam litre; eksik bidon hesabı aynen doğru kalır).
 * fark: +1 ekler, -1 azaltır. lt null ise seçim temizlenir.
 */
export function bidonSecimGuncelle(mevcut, lt, fark = 1) {
  const secim = {};
  const onceki = mevcut && mevcut.secim ? mevcut.secim : {};
  for (const [k, v] of Object.entries(onceki)) {
    if (Number(v) > 0) {
      secim[k] = Number(v);
    }
  }
  if (lt === null || lt === undefined) {
    return bidonToplami({});
  }
  const hedefLt = Number(lt);
  if (!Number.isFinite(hedefLt) || hedefLt <= 0) {
    return bidonToplami(secim);
  }
  const anahtar = String(hedefLt);
  const yeni = Math.max(0, Math.min(200, Number(secim[anahtar] || 0) + Number(fark)));
  if (yeni > 0) {
    secim[anahtar] = yeni;
  } else {
    delete secim[anahtar];
  }
  return bidonToplami(secim);
}

/** Seçimden toplam adet, toplam litre ve sunucuya gidecek ortalama litre. */
export function bidonToplami(secim) {
  let adet = 0;
  let toplamLt = 0;
  for (const [k, v] of Object.entries(secim || {})) {
    adet += Number(v);
    toplamLt += Number(k) * Number(v);
  }
  if (!(adet > 0)) {
    return { secim: {}, adet: 0, lt: null, toplamLt: 0 };
  }
  const ortalama = Math.round((toplamLt / adet) * 100) / 100;
  return { secim: { ...secim }, adet: Math.min(200, adet), lt: ortalama, toplamLt };
}

/** S6: K4 dara doğrulaması (dara > brüt veya dara >= brüt ise onay kapalı ve uyarı). */
export function daraOnayKontrol(brutKg, daraGirdi) {
  const brut = sayiOku(brutKg);
  if (brut === null || !(brut > 0)) {
    return { gecerli: false, bos: true, brutKg: null, daraKg: null, netKg: null, hata: "Brüt kilo bulunamadı." };
  }
  if (bosMu(daraGirdi)) {
    return { gecerli: false, bos: true, brutKg: yuvarla2(brut), daraKg: null, netKg: null, hata: "" };
  }
  const dara = sayiOku(daraGirdi);
  if (dara === null || dara < 0) {
    return { gecerli: false, bos: false, brutKg: yuvarla2(brut), daraKg: null, netKg: null, hata: "Dara 0 veya pozitif bir sayı olmalı." };
  }
  if (dara >= brut) {
    return {
      gecerli: false,
      bos: false,
      brutKg: yuvarla2(brut),
      daraKg: yuvarla2(dara),
      netKg: null,
      hata: "Dara brüt kilodan (" + kgYaz(brut) + " kg) büyük ya da eşit olamaz.",
    };
  }
  const net = yuvarla2(brut - dara);
  if (net < 1 || net > 100000) {
    return {
      gecerli: false,
      bos: false,
      brutKg: yuvarla2(brut),
      daraKg: yuvarla2(dara),
      netKg: null,
      hata: "Net zeytin kilosu 1 ile 100.000 kg arasında olmalı.",
    };
  }
  return {
    gecerli: true,
    bos: false,
    brutKg: yuvarla2(brut),
    daraKg: yuvarla2(dara),
    netKg: net,
    hata: "",
  };
}

/**
 * S6 + YD14: K3 mal sahibi formu ön doğrulaması (ad zorunlu, telefon yazıldıysa YD2 biçimi,
 * fark tartımı veya küçük kantar + box darası < tartılan).
 */
export function k3KayitKontrol({
  dokme,
  ad,
  telefon,
  kap,
  adet,
  tartilanKg,
  boxDaraKg,
  tartimYontemi = "kucuk_kantar",
  oncekiKg = null,
  yeniKg = null,
}) {
  const temizAd = String(ad || "").replace(/\s+/g, " ").trim();
  if (!temizAd) {
    return { gecerli: false, hata: "Mal sahibinin adını yaz." };
  }
  let temizTel = null;
  if (!bosMu(telefon)) {
    temizTel = telefonDuzelt(telefon);
    if (!temizTel) {
      return { gecerli: false, hata: "Telefon numarası 05xx xxx xx xx biçiminde olmalı." };
    }
  }
  if (dokme) {
    return { gecerli: true, ad: temizAd, telefon: temizTel, hesap: null, hata: "" };
  }
  const secKap = KABUL_KAPLAR.includes(kap) ? kap : "box";
  if (secKap !== "dokme") {
    const n = Number(adet);
    if (!Number.isInteger(n) || n < 1 || n > 500) {
      return { gecerli: false, hata: "Kap adedi en az 1 olmalı." };
    }
  }
  if (tartimYontemi === "fark" || tartimYontemi === "kayitli_bos") {
    const fh = farkTartimHesapla({
      oncekiKg,
      yeniKg,
      kap: secKap,
      adet: secKap === "dokme" ? 0 : Number(adet),
      boxDaraKg: secKap === "box" ? boxDaraKg : null,
    });
    if (fh.bos) {
      return { gecerli: false, hata: "Yeni araç ağırlığını gir." };
    }
    if (fh.hata) {
      return { gecerli: false, hata: fh.hata };
    }
    return { gecerli: true, ad: temizAd, telefon: temizTel, hesap: fh, hata: "" };
  }
  const h = boxDaraHesapla({
    kap: secKap,
    adet: secKap === "dokme" ? 0 : Number(adet),
    tartilanKg,
    boxDaraKg: secKap === "box" ? boxDaraKg : null,
  });
  if (h.hata) {
    return { gecerli: false, hata: h.hata };
  }
  return { gecerli: true, ad: temizAd, telefon: temizTel, hesap: h, hata: "" };
}

/**
 * K4 SMS bilgi kutusu metni (Karar 3: "gider" yerine "sıraya alınır").
 */
export function k4SmsBilgiMetni({ secili, veri, ad, netKg }) {
  if (!secili) {
    return "";
  }
  const sms = veri && veri.sms;
  const smsKapali = smsKayitKapaliMi(veri);
  if (secili.kaynak === "kabul") {
    // YD22 (7): SMS kapalıyken "SMS sıraya alınır" yazılmaz.
    if (smsKapali) {
      return "İsim henüz girilmedi. Onaylayınca yalnız boş araç darası kaydedilir; isim girilince araç sıraya alınır.";
    }
    return "İsim henüz girilmedi. Onaylayınca yalnız boş araç darası kaydedilir; isim girilince sıra ve SMS sıraya alınır.";
  }
  if (smsKapali) {
    return "Otomatik kayıt SMS'i kapalı; onaylayınca yalnız net kilo kesinleşir.";
  }
  if (!(sms.saglayici_hazir || sms.kopru) || sms.durdu) {
    return "SMS sağlayıcısı hazır değil; onaylayınca yalnız net kilo kesinleşir.";
  }
  const kisi = ad ? ad + " için" : "üretici için";
  if (Number(netKg) > 0 && secili.sira_no) {
    return (
      "Onaylayınca " +
      kisi +
      ' "malınız kabul edildi, net ' +
      kgYaz(netKg) +
      " kg, sıranız " +
      secili.sira_no +
      '" SMS\'i (onayı varsa) sıraya alınır.'
    );
  }
  return "Onaylayınca " + kisi + " (onayı varsa) mal kabul SMS'i sıraya alınır.";
}

/** YD22 (7): otomatik kayıt SMS'i kapalı mı (SMS kapalı ya da kayıt SMS'i kapalı ya da /gun'da sms yok). */
export function smsKayitKapaliMi(veri) {
  const sms = veri && veri.sms;
  return !sms || !sms.acik || !sms.kayit_acik;
}

/**
 * K5 SMS durum satırı (S5 + Karar 3):
 * Kantar cihazı SMS'i yalnız kuyruğa alır → yeşil "✓ SMS sıraya alındı".
 * Kuyruğa alınmadıysa turuncu neden: "SMS kapalı" / "sağlayıcı hazır değil" / "telefon yok".
 */
export function k5SmsDurumu({ tur, veri, telGirildi, smsOnayli, smsSonuc, daraBekliyor }) {
  const sms = veri && veri.sms;
  const smsKapali = smsKayitKapaliMi(veri);
  // YD22 (7): SMS kapalıyken isim bekleyen araçta (isim_bekliyor / on_dara) SMS satırı hiç çıkmaz.
  if (tur === "isim_bekliyor") {
    return smsKapali ? { renk: "", metin: "" } : { renk: "turuncu", metin: "İsim ve dara sonrası SMS sıraya alınır" };
  }
  if (tur === "on_dara") {
    return smsKapali ? { renk: "", metin: "" } : { renk: "turuncu", metin: "İsim girilince SMS sıraya alınır" };
  }
  if (smsKapali) {
    return { renk: "turuncu", metin: "SMS sıraya alınmadı · SMS kapalı" };
  }
  if (!(sms.saglayici_hazir || sms.kopru) || sms.durdu) {
    return { renk: "turuncu", metin: "SMS sıraya alınmadı · sağlayıcı hazır değil" };
  }
  if (tur === "dara") {
    if (telGirildi === false) {
      return { renk: "turuncu", metin: "SMS sıraya alınmadı · telefon yok" };
    }
    if (smsOnayli === false) {
      return { renk: "turuncu", metin: "SMS sıraya alınmadı · SMS onayı yok" };
    }
    return { renk: "yesil", metin: "✓ SMS sıraya alındı" };
  }
  if (!telGirildi) {
    return { renk: "turuncu", metin: "SMS sıraya alınmadı · telefon yok" };
  }
  if (!smsOnayli) {
    return { renk: "turuncu", metin: "SMS sıraya alınmadı · SMS onayı yok" };
  }
  if (daraBekliyor) {
    return { renk: "turuncu", metin: "Dara alınınca SMS sıraya alınır" };
  }
  if (smsSonuc && smsSonuc.ok) {
    return { renk: "yesil", metin: "✓ SMS sıraya alındı" };
  }
  return { renk: "turuncu", metin: "SMS sıraya alınamadı" };
}

/** S1: Alt ekranda yarım kalan/kirli veri var mı (Vazgeç onayı için). */
export function formKirliMi(ekran, durum) {
  if (!durum) {
    return false;
  }
  if (ekran === "K_PLAKA") {
    return Boolean(String(durum.plaka || "").trim());
  }
  if (ekran === "K2") {
    return Boolean(String(durum.plaka || "").trim() || String(durum.brut || "").trim());
  }
  if (ekran === "K3_PLAKA") {
    return Boolean(String(durum.plaka || "").trim());
  }
  if (ekran === "K3") {
    return Boolean(
      String(durum.ad || "").trim() ||
        String(durum.tel || "").trim() ||
        String(durum.yer || "").trim() ||
        String(durum.tartilan || "").trim() ||
        String(durum.yeniAgirlik || "").trim() ||
        Boolean(durum.kayitliBosKullan) ||
        Number(durum.bidonAdet || 0) > 0
    );
  }
  if (ekran === "K4") {
    return Boolean(String(durum.dara || "").trim());
  }
  return false;
}

/**
 * YD44 (1): K4 araç seçimi. Farklı araca geçilince yazılan dara ve tartım kaynağı sıfırlanır;
 * aynı araca yeniden dokunulursa yazılan değer korunur.
 */
export function k4AracSecimiUygula(mevcut, yeniAnahtar) {
  const onceki = mevcut || { secimAnahtari: null, dara: "", tartimKaynak: "ELLE" };
  const hedef = yeniAnahtar || null;
  if (onceki.secimAnahtari === hedef) {
    return { k4: onceki, degisti: false };
  }
  // Araç seçilmeden yazılan ya da kantardan alınan kilo hiçbir araca ait değildir; ilk seçimde korunur.
  if (!onceki.secimAnahtari) {
    return { k4: { ...onceki, secimAnahtari: hedef }, degisti: false };
  }
  return {
    k4: {
      ...onceki,
      secimAnahtari: hedef,
      dara: "",
      tartimKaynak: "ELLE",
    },
    degisti: true,
  };
}

/**
 * YD44 (1): K4 onay düğmesinde seçili aracın kimliğini yazar.
 * Plaka varsa plaka, yoksa "Sıra N", o da yoksa "Plakasız araç".
 */
export function k4OnayEtiketi(secili, plaka) {
  if (!secili) {
    return "Darayı onayla";
  }
  const temizPlaka = plakaBicimle(plaka);
  if (temizPlaka) {
    return "Darayı onayla · " + temizPlaka;
  }
  if (secili.sira_no) {
    return "Darayı onayla · Sıra " + secili.sira_no;
  }
  return "Darayı onayla · Plakasız araç";
}

/**
 * YD44 (1): K2'den "Değiştir" ile dönüldüğünde brüt ve onayı yalnız aynı plaka ve aynı akışta taşınır.
 */
export function k2TasinanEslesirMi(yeniK2, tasinan) {
  if (!yeniK2 || !tasinan) {
    return false;
  }
  const eskiPlaka = plakaAnahtar(tasinan.plaka || "");
  const yeniPlaka = plakaAnahtar(yeniK2.plaka || "");
  const eskiAkis = tasinan.akis === "parcali" ? "parcali" : "dokme";
  const yeniAkis = yeniK2.akis === "parcali" ? "parcali" : "dokme";
  return eskiPlaka === yeniPlaka && eskiAkis === yeniAkis;
}

export function bosCagrilari(sira = []) {
  return sira.filter(s => s.dokuldu_ms != null && s.durum !== "iptal" &&
    s.teslim == null && satirDaraBekliyorMu(s)).sort((a, b) => a.dokuldu_ms - b.dokuldu_ms);
}

export function kayitliBosKg(araclar, plaka, brut) {
  const anahtar = plakaAnahtar(plaka);
  if (!anahtar) {
    return null;
  }
  const uygun = araclar.filter(a => !a.cozulemedi && plakaAnahtar(a.plaka) === anahtar);
  if (uygun.length !== 1 || !(uygun[0].bos_kg >= 1 && uygun[0].bos_kg <= 200000)) {
    return null;
  }
  const kontrol = daraOnayKontrol(brut, uygun[0].bos_kg);
  return kontrol.gecerli ? kontrol.daraKg : null;
}
