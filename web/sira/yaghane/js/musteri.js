// Yeni müşteri isteğinin gövdesi: sunucuya giden alanlar burada tek yerde kurulur.
// Ad yalnız şifreli; telefonun yalnız son 2 hanesi (sunucu tuzlu özetini saklar); numaranın kendisi hiç gitmez.
import { adSifrele, maskeSifrele, plakaSifrele } from "./anahtar.js";
import { netKiloHesapla, sayiOku } from "./kantar.js";
import { adMaskele } from "./maske.js";
import { sonIki, telefonDuzelt } from "./telefon.js";

export const IZINLI_ALANLAR = ["op_id", "ad_sifreli", "ad_maske", "son2", "kap", "kasa", "kg", "yedek"];
IZINLI_ALANLAR.push("brut_kg", "ara_kg", "dara_kg", "tahmini_dara", "plaka_sifreli", "tartim_kaynak", "uretici_id");
export const KAPLAR = ["kasa", "cuval", "dokme", "box"];

/** Kap ve adet: dökmede adet 0 (sorulmaz); kasa/çuvalda 0-500 tam sayı (boş bırakılamaz). Dönen {kap, kasa} ya da {hata}. */
export function kapVeAdet(form) {
  const kap = KAPLAR.includes(form.kap) ? form.kap : "kasa";
  if (kap === "dokme") {
    return { kap, kasa: 0 };
  }
  const ham = String(form.kasa ?? "").trim();
  const hataMesaji = kap === "cuval" ? "Çuval sayısını yaz." : kap === "box" ? "Box sayısını yaz." : "Kasa sayısını yaz.";
  if (ham === "" || !/^[0-9]+$/.test(ham)) {
    return { hata: hataMesaji };
  }
  const kasa = Number(ham);
  if (!Number.isInteger(kasa) || kasa < 0 || kasa > 500) {
    return { hata: hataMesaji };
  }
  return { kap, kasa };
}

/** form: {ad, telefon, kap, kasa, kg, ...kantar}. anahtar yoksa ad/plaka gönderilmez (hata döner). */
export async function yeniMusteriGovdesi(form, adAnahtari, kisaAd, opId, yedek, listeHam, plakaAnahtari) {
  const ka = kapVeAdet(form);
  if (ka.hata) {
    return { hata: ka.hata };
  }
  const kasa = ka.kasa;
  const plakaAnahtarEtkin = plakaAnahtari || form.plakaAnahtar || null;
  const kantarEk = await kantarAlanlariHazirla(form, plakaAnahtarEtkin, kisaAd);
  if (kantarEk.hata) {
    return { hata: kantarEk.hata };
  }
  const kgHam = String(form.kg || "").trim();
  const kg = kgHam ? (sayiOku(kgHam) ?? NaN) : (kantarEk.net !== null ? kantarEk.net : NaN);
  if (!Number.isFinite(kg) || kg < 1 || kg > 100000) {
    return { hata: "Kantar kilosunu yaz." };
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
    return { hata: "Kantar kilosunu yaz." };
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
