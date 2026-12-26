// Yeni müşteri isteğinin gövdesi: sunucuya giden alanlar burada tek yerde kurulur.
// Ad yalnız şifreli; telefonun yalnız son 2 hanesi (sunucu tuzlu özetini saklar); numaranın kendisi hiç gitmez.
import { adSifrele, maskeSifrele, plakaSifrele } from "./anahtar.js";
import { boxDaraHesapla } from "./kabulHesap.js";
import { netKiloHesapla, sayiOku } from "./kantar.js";
import { adMaskele } from "./maske.js";
import { sonIki, telefonDuzelt } from "./telefon.js";

export const IZINLI_ALANLAR = ["op_id", "ad_sifreli", "ad_maske", "son2", "kap", "kasa", "kg", "yedek"];
IZINLI_ALANLAR.push("brut_kg", "ara_kg", "dara_kg", "tahmini_dara", "plaka_sifreli", "tartim_kaynak", "uretici_id");
export const KAPLAR = ["kasa", "cuval", "dokme", "box"];

export const BOX_ARAC_ENGEL_HATA = "Araçla tartılan box için Kantar sayfasındaki araç kabulünü kullan.";
export const BOX_SECIM_HATA = "Kilo kutularla mı, net mi? Seç.";
export const BOX_DARA_BOS_UYARI = "Box darası ayarlarda girilmemiş; dara düşülmedi.";
export const BOX_DARA_SIFIR_UYARI = "Box darası ayarlarda 0 kg; dara düşülmedi.";

function boxSayiYazi(n) {
  return Number(n).toLocaleString("tr-TR", { maximumFractionDigits: 2 });
}

/** Kap ve adet: dökmede adet 0 (sorulmaz); box'ta 1-500, kasa/çuvalda 0-500 tam sayı. Dönen {kap, kasa} ya da {hata}. */
export function kapVeAdet(form) {
  const kap = KAPLAR.includes(form.kap) ? form.kap : "kasa";
  if (kap === "dokme") {
    return { kap, kasa: 0 };
  }
  const ham = String(form.kasa ?? "").trim();
  const hataMesaji =
    kap === "cuval"
      ? "Çuval sayısını yaz."
      : kap === "box"
        ? "Box sayısı 1 ile 500 arasında tam sayı olmalı."
        : "Kasa sayısını yaz.";
  if (ham === "" || !/^[0-9]+$/.test(ham)) {
    return { hata: hataMesaji };
  }
  const kasa = Number(ham);
  const enAz = kap === "box" ? 1 : 0;
  if (!Number.isInteger(kasa) || kasa < enAz || kasa > 500) {
    return { hata: hataMesaji };
  }
  return { kap, kasa };
}

/**
 * YD44 (6): Ofis Yeni müşteri ekranında Box tartım hesabı.
 * Dara hesabını yeniden yazmaz; kabulHesap.js içindeki boxDaraHesapla'yı kullanır.
 * Araç brüt/dara alanları doluysa box ile birlikte kaydetmeye izin vermez.
 */
export function yeniMusteriBoxHesapla({
  kasa = "",
  kg = "",
  boxTartim = "",
  boxDaraKg = null,
  brutKg = "",
  daraKg = "",
} = {}) {
  if (String(brutKg ?? "").trim() !== "" || String(daraKg ?? "").trim() !== "") {
    return { hata: BOX_ARAC_ENGEL_HATA };
  }
  const ka = kapVeAdet({ kap: "box", kasa });
  if (ka.hata) {
    return { hata: ka.hata };
  }
  if (boxTartim !== "brut" && boxTartim !== "net") {
    return { hata: BOX_SECIM_HATA };
  }
  if (boxTartim === "net") {
    const net = sayiOku(String(kg ?? ""));
    if (net === null || net < 1 || net > 100000) {
      return { hata: net > 100000 ? "Kilo en çok 100.000 olabilir." : "Kantar kilosunu yaz." };
    }
    const netTemiz = Math.round(net * 100) / 100;
    return {
      mod: "net",
      adet: ka.kasa,
      tartilanKg: netTemiz,
      daraKg: 0,
      netKg: netTemiz,
      birimDara: null,
      daraSatiri: "",
      bilgi: "Kutusuz net kilo · dara düşülmedi · Net " + boxSayiYazi(netTemiz) + " kg",
      uyari: "",
    };
  }
  const hesap = boxDaraHesapla({
    kap: "box",
    adet: ka.kasa,
    tartilanKg: kg,
    boxDaraKg,
  });
  if (hesap.hata) {
    return { hata: hesap.hata };
  }
  const daraBos = boxDaraKg === null || boxDaraKg === undefined || String(boxDaraKg).trim() === "";
  const daraSifir = !daraBos && Number(hesap.daraKg) === 0;
  let uyari = "";
  let bilgi = "";
  if (daraBos) {
    uyari = BOX_DARA_BOS_UYARI;
    bilgi = BOX_DARA_BOS_UYARI;
  } else if (daraSifir) {
    uyari = BOX_DARA_SIFIR_UYARI;
    bilgi = BOX_DARA_SIFIR_UYARI;
  } else {
    bilgi = hesap.daraSatiri + " · Net " + boxSayiYazi(hesap.netKg) + " kg";
  }
  return {
    mod: "brut",
    adet: ka.kasa,
    tartilanKg: hesap.tartilanKg,
    daraKg: hesap.daraKg,
    netKg: hesap.netKg,
    birimDara: hesap.boxDaraBirim,
    daraSatiri: hesap.daraSatiri,
    bilgi,
    uyari,
  };
}

/** form: {ad, telefon, kap, kasa, kg, ...kantar}. anahtar yoksa ad/plaka gönderilmez (hata döner). */
export async function yeniMusteriGovdesi(form, adAnahtari, kisaAd, opId, yedek, listeHam, plakaAnahtari) {
  const ka = kapVeAdet(form);
  if (ka.hata) {
    return { hata: ka.hata };
  }
  const kasa = ka.kasa;
  let boxHesap = null;
  if (ka.kap === "box") {
    const brutDolu = String(form.brutKg ?? "").trim() !== "";
    const daraDolu = String(form.daraKg ?? "").trim() !== "";
    if (brutDolu || daraDolu) {
      return { hata: BOX_ARAC_ENGEL_HATA };
    }
    if (form.boxTartim !== undefined) {
      boxHesap = yeniMusteriBoxHesapla({
        kasa: form.kasa,
        kg: form.kg,
        boxTartim: form.boxTartim,
        boxDaraKg: form.boxDaraKg,
        brutKg: form.brutKg,
        daraKg: form.daraKg,
      });
      if (boxHesap.hata) {
        return { hata: boxHesap.hata };
      }
    }
  }
  const plakaAnahtarEtkin = plakaAnahtari || form.plakaAnahtar || null;
  const kantarEk = await kantarAlanlariHazirla(form, plakaAnahtarEtkin, kisaAd);
  if (kantarEk.hata) {
    return { hata: kantarEk.hata };
  }
  const kgHam = String(form.kg || "").trim();
  const kg = boxHesap
    ? boxHesap.netKg
    : kgHam
      ? (sayiOku(kgHam) ?? NaN)
      : (kantarEk.net !== null ? kantarEk.net : NaN);
  if (!Number.isFinite(kg) || kg < 1 || kg > 100000) {
    return { hata: kg > 100000 ? "Kilo en çok 100.000 olabilir." : "Kantar kilosunu yaz." };
  }
  if (kantarEk.net !== null && kg !== kantarEk.net) {
    return { hata: "Kilo, brüt ve dara ile uyuşmuyor. Tartımı kontrol edin." };
  }
  let tel = null;
  if (String(form.telefon || "").trim()) {
    tel = telefonDuzelt(form.telefon);
    if (!tel) {
      return { hata: "Telefon numarası 05xx xxx xx xx biçiminde olmalı." };
    }
  }
  const govde = { op_id: opId, kap: ka.kap, kasa, kg, ...kantarEk.alanlar };
  const ad = String(form.ad || "").trim();
  if (ad) {
    if (!adAnahtari) {
      return { hata: "Bu cihazda fabrika anahtarı yok; ismi boş bırak ya da ofisten anahtarı aktar." };
    }
    govde.ad_sifreli = await adSifrele(adAnahtari, kisaAd, ad);
    // Sıra listesinde başka çiftçilere görünen maske ("Al* Özd**") da şifreli gider; liste anahtarı yoksa gönderilmez.
    const maske = adMaskele(ad);
    if (listeHam && maske) {
      govde.ad_maske = await maskeSifrele(listeHam, maske);
    }
  }
  if (tel) {
    govde.son2 = sonIki(tel);
  }
  if (yedek) {
    govde.yedek = { kod: yedek.kod, token: yedek.token };
  }
  if (form.ureticiId !== undefined && form.ureticiId !== null && form.ureticiId !== "") {
    const uid = Number(form.ureticiId);
    if (Number.isInteger(uid) && uid > 0) {
      govde.uretici_id = uid;
    }
  }
  return { govde, tel };
}

async function kantarAlanlariHazirla(form, plakaAnahtari, kisaAd) {
  const alanlar = {};
  let net = null;
  const brutDolu = String(form.brutKg ?? "").trim() !== "";
  if (brutDolu) {
    const hesap = netKiloHesapla({
      brut: form.brutKg,
      dara: form.daraKg,
      ara: form.araKg,
      tahminiDara: form.tahminiDara,
    });
    if (hesap.hata) {
      return { hata: hesap.hata };
    }
    alanlar.brut_kg = hesap.brut;
    if (hesap.ara !== null) {
      alanlar.ara_kg = hesap.ara;
    }
    if (hesap.dara !== null) {
      alanlar.dara_kg = hesap.dara;
    }
    if (String(form.tahminiDara ?? "").trim() !== "") {
      alanlar.tahmini_dara = sayiOku(String(form.tahminiDara));
    }
    net = hesap.kg;
  }
  const plaka = String(form.plaka || "").trim();
  if (plaka) {
    if (!plakaAnahtari) {
      return { hata: "Bu cihazda fabrika anahtarı yok; plakayı boş bırak ya da anahtarı gir." };
    }
    alanlar.plaka_sifreli = await plakaSifrele(plakaAnahtari, kisaAd, plaka);
  }
  if (form.tartimKaynak === "ELLE" || form.tartimKaynak === "KANTAR") {
    alanlar.tartim_kaynak = form.tartimKaynak;
  }
  return { alanlar, net };
}

/**
 * Kayıt düzeltme gövdesi: kasa ve kilo her zaman; isim yalnız değiştiyse (ad_degisti) şifreli gider, maske de
 * yeniden şifrelenir. Boş isim = isim silinir. Anahtar yoksa isim değiştirilemez.
 */
export async function duzeltGovdesi(form, eskiAd, adAnahtari, kisaAd, opId, listeHam) {
  const ka = kapVeAdet(form);
  if (ka.hata) {
    return { hata: ka.hata };
  }
  const kasa = ka.kasa;
  const kg = sayiOku(String(form.kg || "")) ?? NaN;
  if (!Number.isFinite(kg) || kg < 1 || kg > 100000) {
    return { hata: kg > 100000 ? "Kilo en çok 100.000 olabilir." : "Kantar kilosunu yaz." };
  }
  const govde = { op_id: opId, kap: ka.kap, kasa, kg };
  const ad = String(form.ad || "").trim();
  if (ad === String(eskiAd || "").trim()) {
    return { govde };
  }
  if (!adAnahtari) {
    return { hata: "Bu bilgisayarda fabrika anahtarı yok; isim değiştirilemez." };
  }
  govde.ad_degisti = true;
  govde.ad_sifreli = null;
  govde.ad_maske = null;
  if (ad) {
    govde.ad_sifreli = await adSifrele(adAnahtari, kisaAd, ad);
    const maske = adMaskele(ad);
    if (listeHam && maske) {
      govde.ad_maske = await maskeSifrele(listeHam, maske);
    }
  }
  return { govde };
}

/**
 * YD46: Yeni müşteri kaydından sonra sıra numarası ile önünde bekleyen kişi sayısı karışmasın:
 * "Sıra no 8 · önünde 10 kişi".
 */
export function yeniSiraSonucMetni(siraNo, onundekiSayi, adKisa, kod) {
  let metin = "✓ Sıra no " + siraNo;
  if (onundekiSayi !== null && onundekiSayi !== undefined && Number.isFinite(Number(onundekiSayi)) && Number(onundekiSayi) >= 0) {
    metin += " · önünde " + Math.floor(Number(onundekiSayi)) + " kişi";
  }
  if (adKisa) {
    metin += " · " + adKisa;
  }
  if (kod) {
    metin += " · kod " + kod;
  }
  return metin + " ";
}
