// T9: Dönem raporları için saf hesap modülü (gün, hafta, ay, sezon).
// DOM, ağ isteği, depolama ve şifreleme içermez; tarayıcıda raporPanel.js, Node'da tests/sira_web çalıştırır.
// Android Patron uygulamasındaki RaporModel.java aynı hesapları yapar ve ortak örnek veriyle birebir eşlenir.
import { tlYaz } from "./cari.js";
import { KASA_SEKILLERI, kategoriAdi, sayilirMi } from "./kasaHesap.js";
import { randimanGunlerden, yagsizNotu } from "./ortak.js";
import { TANK_TURLERI, hakYagiHareketiMi } from "./stokHesap.js";
import { baslangicDakikasi, yaghaneGunu } from "./gunHesap.js";

export const DONEMLER = [
  // etiket: ekrandaki düğme yazısı. ad: çıktı ve Android ile ortak kısa ad (gun, hafta, ay, sezon değişmez).
  { id: "gun", ad: "Gün", etiket: "Bugün" },
  { id: "dun", ad: "Dün", etiket: "Dün" },
  { id: "hafta", ad: "Hafta", etiket: "Son 7 gün" },
  { id: "buay", ad: "Bu ay", etiket: "Bu ay" },
  { id: "gecenay", ad: "Geçen ay", etiket: "Geçen ay" },
  { id: "ay", ad: "Ay", etiket: "Son 30 gün" },
  { id: "sezon", ad: "Sezon", etiket: "Sezon" },
  { id: "ozel", ad: "Seçilen günler", etiket: "Tarih seç" },
];

export const TR_OFFSET_MS = 3 * 60 * 60 * 1000;
export const DAKIKA_MS = 60 * 1000;
export const GUN_MS = 24 * 60 * DAKIKA_MS;
export const VARSAYILAN_GUN_BASLANGIC = "05:00";

const SAAT_DESENI = /^([01][0-9]|2[0-3]):([0-5][0-9])$/;
const GRAFIK_EN_COK_GUN = 31;

function temizSaat(baslangic) {
  const metin = String(baslangic || "");
  if (SAAT_DESENI.test(metin)) {
    return metin;
  }
  return VARSAYILAN_GUN_BASLANGIC;
}

function yuvarla(n, carpan) {
  const sayi = Number(n);
  if (!Number.isFinite(sayi) || sayi === 0) {
    return 0;
  }
  const isaret = sayi < 0 ? -1 : 1;
  const sonuc = (isaret * Math.round(Math.abs(sayi) * carpan + 1e-9)) / carpan;
  return sonuc === 0 ? 0 : sonuc;
}

export function yuvarla1(n) {
  return yuvarla(n, 10);
}

export function yuvarla2(n) {
  return yuvarla(n, 100);
}

/** 0..100 arası yüzdeyi CSS panel-y-* / panel-g-* sınıfları için 5'lik basamağa yuvarlar. */
export function besBasamak(yuzde) {
  const n = Number(yuzde);
  if (!Number.isFinite(n) || n <= 0) {
    return 0;
  }
  const sinirli = Math.min(100, n);
  return Math.round(sinirli / 5) * 5;
}

/** Yağhane günü (YYYY-AA-GG): tek tanım gunHesap.js'de (YD19.3). */
export { yaghaneGunu };

/** Bir yağhane gününün başladığı an (ms): YYYY-AA-GG + gün başlangıcı (Europe/Istanbul). */
export function gunBasiMs(gun, baslangic) {
  const taban = Date.parse(gun + "T00:00:00Z");
  return taban - TR_OFFSET_MS + baslangicDakikasi(baslangic) * DAKIKA_MS;
}

/** n gün ileri/geri (YYYY-AA-GG). */
export function gunKaydir(gun, n) {
  const taban = Date.parse(gun + "T00:00:00Z");
  return new Date(taban + n * GUN_MS).toISOString().slice(0, 10);
}

function gunFarki(bas, son) {
  const fark = Date.parse(son + "T00:00:00Z") - Date.parse(bas + "T00:00:00Z");
  return Math.round(fark / GUN_MS) + 1;
}

export function donemNormalize(donem) {
  if (donem === "bugun") {
    return "gun";
  }
  for (const d of DONEMLER) {
    if (d.id === donem) {
      return d.id;
    }
  }
  return "gun";
}

export function donemAdi(donem) {
  const id = donemNormalize(donem);
  for (const d of DONEMLER) {
    if (d.id === id) {
      return d.ad;
    }
  }
  return "Gün";
}

/**
 * Yağhane gününe göre dönem aralığı: gün, dün, son 7 gün, bu ay, geçen ay, son 30 gün, sezon (1 Eylül başlangıcı).
 * "ozel" için ozel = { bas, son }; eksikse bugün.
 */
export function donemAraligi(bugun, donem, ozel = null) {
  const id = donemNormalize(donem);
  let bas = bugun;
  let son = bugun;
  if (id === "dun") {
    bas = gunKaydir(bugun, -1);
    son = bas;
  } else if (id === "buay") {
    bas = bugun.slice(0, 8) + "01";
  } else if (id === "gecenay") {
    son = gunKaydir(bugun.slice(0, 8) + "01", -1);
    bas = son.slice(0, 8) + "01";
  } else if (id === "ozel" && ozel && ozel.bas && ozel.son) {
    bas = ozel.bas;
    son = ozel.son;
  }
  if (id === "hafta") {
    bas = gunKaydir(bugun, -6);
  } else if (id === "ay") {
    bas = gunKaydir(bugun, -29);
  } else if (id === "sezon") {
    const yil = Number(bugun.slice(0, 4));
    const ay = Number(bugun.slice(5, 7));
    const sezonYili = ay >= 9 ? yil : yil - 1;
    bas = sezonYili + "-09-01";
  }
  return {
    donem: id,
    ad: donemAdi(id),
    bas,
    son,
    gunSayisi: gunFarki(bas, son),
  };
}

export const RAPOR_EN_COK_GUN = 400;

/** YD39: seçilen tarih aralığının hatası; sorun yoksa "". */
export function ozelAralikHatasi(bas, son, bugun) {
  const gunMu = (g) => /^\d{4}-\d{2}-\d{2}$/.test(String(g || "")) && !Number.isNaN(Date.parse(g));
  if (!gunMu(bas) || !gunMu(son)) {
    return "İlk ve son günü seç.";
  }
  if (bas > son) {
    return "İlk gün son günden sonra olamaz.";
  }
  if (bugun && son > bugun) {
    return "Bugünden sonraki gün seçilemez.";
  }
  if (gunFarki(bas, son) > RAPOR_EN_COK_GUN) {
    return "En çok " + RAPOR_EN_COK_GUN + " gün seçilebilir.";
  }
  return "";
}

/** Zaman damgasından (ms) dönem aralığı ve yarı açık [basMs, bitisMs) sınırları. */
export function donemAraligiMs(simdiMs, donem, gunBaslangic) {
  const saat = temizSaat(gunBaslangic);
  const bugun = yaghaneGunu(simdiMs, saat);
  const aralik = donemAraligi(bugun, donem);
  const sonraki = gunKaydir(aralik.son, 1);
  return {
    ...aralik,
    bugun,
    gunBaslangic: saat,
    basMs: gunBasiMs(aralik.bas, saat),
    bitisMs: gunBasiMs(sonraki, saat),
  };
}

// ---------------------------------------------------------------- biçimlendirme

export function birimKodu(yagBirimi) {
  return yagBirimi === "kg" ? "kg" : "litre";
}

export function birimEtiketi(yagBirimi) {
  return birimKodu(yagBirimi) === "kg" ? "kg" : "lt";
}

export function randimanBirimi(yagBirimi) {
  if (birimKodu(yagBirimi) === "kg") {
    return "kg / 1 kg yağ";
  }
  return "kg / 1 lt yağ";
}

function binlik(tamSayi) {
  return String(tamSayi).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** Türkçe sayı yazımı (yerel ayar bağımsız): binlik nokta, ondalık virgül. Sayı yoksa "—". */
export function sayiYaz(deger, maxOndalik = 0, minOndalik = 0) {
  if (deger === null || deger === undefined || deger === "") {
    return "—";
  }
  const n = Number(deger);
  if (!Number.isFinite(n)) {
    return "—";
  }
  const ondalikSinir = Number.isInteger(maxOndalik) && maxOndalik >= 0 ? maxOndalik : 0;
  const carpan = Math.pow(10, ondalikSinir);
  const yuvarlanmis = yuvarla(n, carpan);
  const negatif = yuvarlanmis < 0;
  const mutlak = Math.abs(yuvarlanmis);
  const sabit = mutlak.toFixed(ondalikSinir);
  const parca = sabit.split(".");
  const tam = binlik(parca[0]);
  let ondalik = parca[1] || "";
  while (ondalik.length > minOndalik && ondalik.endsWith("0")) {
    ondalik = ondalik.slice(0, -1);
  }
  const govde = ondalik ? tam + "," + ondalik : tam;
  return (negatif ? "−" : "") + govde;
}

export function kgYaz(kg) {
  return sayiYaz(kg, 1, 0) + " kg";
}

export function yagYaz(miktar, yagBirimi) {
  const kod = birimKodu(yagBirimi);
  if (kod === "kg") {
    return sayiYaz(miktar, 2, 0) + " kg";
  }
  return sayiYaz(miktar, 1, 0) + " lt";
}

export function ltYaz(miktar) {
  return sayiYaz(miktar, 2, 0) + " lt";
}

export function tonYaz(miktar) {
  return sayiYaz(miktar, 2, 0) + " ton";
}

export function randimanYaz(oran, yagBirimi) {
  if (oran === null || oran === undefined) {
    return "–";
  }
  const sayi = sayiYaz(oran, 2, 2);
  if (!yagBirimi) {
    return sayi;
  }
  return sayi + " " + randimanBirimi(yagBirimi);
}

export function beklemeYaz(dk) {
  if (dk === null || dk === undefined) {
    return "–";
  }
  const n = Math.round(Number(dk));
  if (!Number.isFinite(n)) {
    return "–";
  }
  if (n < 60) {
    return n + " dk";
  }
  const saat = Math.floor(n / 60);
  const kalan = n % 60;
  return saat + " sa " + kalan + " dk";
}

export function isaretliTlYaz(kurus) {
  const n = Math.round(Number(kurus) || 0);
  if (n === 0) {
    return "0 TL";
  }
  if (n > 0) {
    return "+" + tlYaz(n);
  }
  return "−" + tlYaz(-n);
}

export function tarihKisaYaz(gun) {
  if (typeof gun !== "string" || gun.length < 10) {
    return String(gun || "");
  }
  const ay = gun.slice(5, 7);
  const gunNo = gun.slice(8, 10);
  return gunNo + "." + ay;
}

export function tarihTamYaz(gun) {
  if (typeof gun !== "string" || gun.length < 10) {
    return String(gun || "");
  }
  return gun.slice(8, 10) + "." + gun.slice(5, 7) + "." + gun.slice(0, 4);
}

// ---------------------------------------------------------------- hesaplayıcılar

function aralikIcindeMi(gun, bas, son) {
  return typeof gun === "string" && gun >= bas && gun <= son;
}

function isletmeHesapla(gunlerHam, bas, son, bugun) {
  const gunler = [];
  for (const g of gunlerHam || []) {
    if (!g || !aralikIcindeMi(g.gun, bas, son)) {
      continue;
    }
    const ozet = Boolean(g.ozet);
    const gelen = g.gelen === null || g.gelen === undefined ? null : Math.round(Number(g.gelen) || 0);
    const iptal = g.iptal === null || g.iptal === undefined ? null : Math.round(Number(g.iptal) || 0);
    const gelenKg = g.gelen_kg === null || g.gelen_kg === undefined ? null : yuvarla1(g.gelen_kg);
    const islenen = Math.round(Number(g.islenen) || 0);
    const islenenKg = yuvarla1(g.islenen_kg || 0);
    const yag = yuvarla2(g.yag_kg || 0);
    const yagliKg = yuvarla1(g.yagli_kg || 0);
    const yagsizHam = g.yagsiz !== undefined && g.yagsiz !== null ? Math.round(Number(g.yagsiz) || 0) : (!ozet && islenen > 0 && !(yag > 0) ? islenen : 0);
    const yagsiz = Math.max(0, yagsizHam);
    const baslayan = Math.round(Number(g.baslayan) || 0);
    const beklemeMs = Math.round(Number(g.bekleme_ms) || 0);
    const gunRand = randimanGunlerden([{ islenen_kg: islenenKg, yag_kg: yag, yagli_kg: yagliKg, yagsiz }], { ondalik: 2 });
    const randiman = gunRand.deger;
    const beklemeDk = baslayan > 0 ? Math.round(beklemeMs / baslayan / 60000) : null;
    gunler.push({
      gun: g.gun,
      ozet,
      gelen,
      iptal,
      gelenKg,
      islenen,
      islenenKg,
      yag,
      yagliKg,
      yagsiz,
      baslayan,
      beklemeMs,
      randiman,
      beklemeDk,
    });
  }
  gunler.sort((a, b) => (a.gun < b.gun ? 1 : a.gun > b.gun ? -1 : 0));

  let gelenToplam = 0;
  let iptalToplam = 0;
  let gelenKgToplam = 0;
  let islenenToplam = 0;
  let islenenKgToplam = 0;
  let yagToplam = 0;
  let yagliKgToplam = 0;
  let yagsizToplam = 0;
  let baslayanToplam = 0;
  let beklemeMsToplam = 0;
  let musteriSayisi = 0;
  let eskiOzetVar = false;

  for (const g of gunler) {
    if (g.ozet) {
      eskiOzetVar = true;
    }
    if (g.gelen !== null) {
      gelenToplam += g.gelen;
      musteriSayisi += g.gelen;
    } else {
      musteriSayisi += g.islenen;
    }
    if (g.iptal !== null) {
      iptalToplam += g.iptal;
    }
    if (g.gelenKg !== null) {
      gelenKgToplam += g.gelenKg;
    }
    islenenToplam += g.islenen;
    islenenKgToplam += g.islenenKg;
    yagToplam += g.yag;
    yagliKgToplam += g.yagliKg;
    yagsizToplam += g.yagsiz;
    baslayanToplam += g.baslayan;
    beklemeMsToplam += g.beklemeMs;
  }

  islenenKgToplam = yuvarla1(islenenKgToplam);
  gelenKgToplam = yuvarla1(gelenKgToplam);
  yagToplam = yuvarla2(yagToplam);
  yagliKgToplam = yuvarla1(yagliKgToplam);
  const donemRand = randimanGunlerden(
    [{ islenen_kg: islenenKgToplam, yag_kg: yagToplam, yagli_kg: yagliKgToplam, yagsiz: yagsizToplam }],
    { ondalik: 2 }
  );
  const ortalamaRandiman = donemRand.deger;
  const ortalamaBeklemeDk = baslayanToplam > 0 ? Math.round(beklemeMsToplam / baslayanToplam / 60000) : null;

  const grafik = grafikGunleriKur(gunler, bugun);
  return {
    gunSayisi: gunler.length,
    eskiOzetVar,
    musteriSayisi,
    gelenSayisi: gelenToplam,
    iptalSayisi: iptalToplam,
    gelenKg: gelenKgToplam,
    islenenSayisi: islenenToplam,
    islenenKg: islenenKgToplam,
    yag: yagToplam,
    yagliKg: yagliKgToplam,
    yagsizSayisi: yagsizToplam,
    baslayanSayisi: baslayanToplam,
    beklemeMs: beklemeMsToplam,
    ortalamaRandiman,
    ortalamaBeklemeDk,
    gunler,
    grafikGunler: grafik,
  };
}

function grafikGunleriKur(gunlerAzalan, bugun) {
  const secilen = gunlerAzalan.slice(0, GRAFIK_EN_COK_GUN).reverse();
  let enBuyukKg = 0;
  let enBuyukRand = 0;
  for (const g of secilen) {
    if (g.islenenKg > enBuyukKg) {
      enBuyukKg = g.islenenKg;
    }
    if (g.randiman !== null && g.randiman > enBuyukRand) {
      enBuyukRand = g.randiman;
    }
  }
  const sonuc = [];
  for (const g of secilen) {
    const kgYuzde = enBuyukKg > 0 ? (g.islenenKg / enBuyukKg) * 100 : 0;
    const randYuzde = enBuyukRand > 0 && g.randiman !== null ? (g.randiman / enBuyukRand) * 100 : 0;
    sonuc.push({
      gun: g.gun,
      kisaTarih: tarihKisaYaz(g.gun),
      islenenKg: g.islenenKg,
      yag: g.yag,
      yagsiz: g.yagsiz,
      randiman: g.randiman,
      kgBasamak: besBasamak(kgYuzde),
      randimanBasamak: besBasamak(randYuzde),
      bugunMu: g.gun === bugun,
    });
  }
  return sonuc;
}

function paraHesapla(kasaSatirlari, cariSatirlari, bas, son, gunBaslangic) {
  const tahsilat = { toplam: 0, nakit: 0, kart: 0, havale: 0, duzeltme: 0, net: 0 };
  const masrafHarita = new Map();
  let digerGiris = 0;
  let masrafToplam = 0;
  let toplamCikis = 0;
  let kasaHareketSayisi = 0;
  let kasaIptal = 0;
  let kasaCozulemeyen = 0;
  const cozulemeyenGunler = new Set();

  for (const s of kasaSatirlari || []) {
    if (!s) {
      continue;
    }
    const satirGunu = s.gun || (s.zaman !== undefined && s.zaman !== null ? yaghaneGunu(s.zaman, gunBaslangic) : null);
    if (!aralikIcindeMi(satirGunu, bas, son)) {
      continue;
    }
    if (Number(s.iptal) === 1) {
      kasaIptal++;
      continue;
    }
    if (s.cozulemedi) {
      kasaCozulemeyen++;
      cozulemeyenGunler.add(satirGunu);
      continue;
    }
    if (!sayilirMi(s)) {
      continue;
    }
    kasaHareketSayisi++;
    const tutar = s.tutar_kurus;
    if (s.yon === "G") {
      if (s.kaynak === "CARI") {
        tahsilat.toplam += tutar;
        if (KASA_SEKILLERI[s.sekil]) {
          tahsilat[s.sekil] += tutar;
        }
      } else {
        digerGiris += tutar;
      }
    } else if (s.yon === "C") {
      toplamCikis += tutar;
      if (s.kaynak === "CARI") {
        tahsilat.duzeltme += tutar;
      } else {
        masrafToplam += tutar;
        const kat = s.kategori || "diger";
        masrafHarita.set(kat, (masrafHarita.get(kat) || 0) + tutar);
      }
    }
  }

  tahsilat.net = tahsilat.toplam - tahsilat.duzeltme;
  const toplamGiris = tahsilat.toplam + digerGiris;
  const netKurus = toplamGiris - toplamCikis;

  const masrafDagilimi = [];
  for (const [kategori, kurus] of masrafHarita.entries()) {
    const yuzde = masrafToplam > 0 ? yuvarla1((kurus / masrafToplam) * 100) : 0;
    masrafDagilimi.push({
      kategori,
      ad: kategoriAdi(kategori),
      kurus,
      yuzde,
      basamak: besBasamak(yuzde),
    });
  }
  masrafDagilimi.sort((a, b) => {
    if (b.kurus !== a.kurus) {
      return b.kurus - a.kurus;
    }
    if (a.kategori < b.kategori) {
      return -1;
    }
    if (a.kategori > b.kategori) {
      return 1;
    }
    return 0;
  });

  const cariOzet = cariDonemOzeti(cariSatirlari, bas, son, gunBaslangic);

  return {
    tahsilat,
    digerGiris,
    toplamGiris,
    masrafToplam,
    masrafDagilimi,
    toplamCikis,
    netKurus,
    donemBorc: cariOzet.donemBorc,
    donemAlacak: cariOzet.donemAlacak,
    toplamHesap: cariOzet.toplamHesap,
    pesinAlinan: cariOzet.pesinAlinan,
    veresiyeYazilan: cariOzet.veresiyeYazilan,
    eskiBorctanToplanan: cariOzet.eskiBorctanToplanan,
    veresiyeDegisimi: cariOzet.veresiyeDegisimi,
    kasaHareketSayisi,
    kasaIptal,
    kasaCozulemeyen,
    cariHareketSayisi: cariOzet.cariHareketSayisi,
    cariCozulemeyen: cariOzet.cariCozulemeyen,
    cozulemeyenGunler: [...new Set([...cozulemeyenGunler, ...cariOzet.cozulemeyenGunler])].sort(),
  };
}

/**
 * YD17.3 (H4) + YD17.4 (P2): Raporlar ve Gün sonu için tek ortak cari dönem hesabı.
 * Aynı teslimde (aynı sira_id) yazılan borç (SIKIM/TENEKE) ile hemen ödenen peşin tahsilatı (TAHSILAT) ayırır:
 * - toplamHesap: döneme yazılan net teslim/sıkım hesabı (peşin + veresiye)
 * - pesinAlinan: teslim sırasında hemen ödenen kısım
 * - veresiyeYazilan: teslimde ödenmeyip veresiyeye kalan kısım
 * - eskiBorctanToplanan: dönemin kendi hesabından fazla ya da bağımsız tahsil edilen eski borçlar
 * - veresiyeDegisimi: donemBorc − donemAlacak (her zaman veresiyeYazilan − eskiBorctanToplanan ile tutarlı)
 */
export function cariDonemOzeti(cariSatirlari, bas, son, gunBaslangic) {
  let donemBorc = 0;
  let donemAlacak = 0;
  let cariHareketSayisi = 0;
  let cariCozulemeyen = 0;
  const cozulemeyenGunler = [];
  const siraKova = new Map();
  let bagimsizHesap = 0;
  let bagimsizDigerBorc = 0;
  let bagimsizOdeme = 0;
  let tersSiraDisiBorc = 0;

  for (const h of cariSatirlari || []) {
    if (!h || Number(h.silindi) === 1) {
      continue;
    }
    const hGun = h.gun || (h.zaman !== undefined && h.zaman !== null ? yaghaneGunu(h.zaman, gunBaslangic) : null);
    if (!aralikIcindeMi(hGun, bas, son)) {
      continue;
    }
    if (h.cozulemedi) {
      cariCozulemeyen++;
      cozulemeyenGunler.push(hGun);
      continue;
    }
    const tutar = h.tutar_kurus;
    if (!Number.isSafeInteger(tutar) || tutar < 0) {
      continue;
    }
    if (h.yon !== "B" && h.yon !== "A") {
      continue;
    }
    cariHareketSayisi++;
    if (h.yon === "B") {
      donemBorc += tutar;
    } else {
      donemAlacak += tutar;
    }

    const siraVar = h.sira_id !== null && h.sira_id !== undefined && h.sira_id !== "";
    const tersVar = h.ters_id !== null && h.ters_id !== undefined && h.ters_id !== "";
    const kiloDuz = h.tur === "DUZELTME" && Boolean(h.kilo_duzeltme);
    const tersDuz = h.tur === "DUZELTME" && tersVar;

    if (siraVar) {
      const sid = Number(h.sira_id);
      let kova = siraKova.get(sid);
      if (!kova) {
        kova = { borc: 0, odeme: 0 };
        siraKova.set(sid, kova);
      }
      if (kiloDuz) {
        kova.borc += h.yon === "B" ? tutar : -tutar;
      } else if (tersDuz) {
        if (h.yon === "A") {
          kova.borc -= tutar;
        } else {
          kova.odeme -= tutar;
        }
      } else if (h.yon === "B") {
        kova.borc += tutar;
      } else {
        kova.odeme += tutar;
      }
    } else if (kiloDuz) {
      bagimsizHesap += h.yon === "B" ? tutar : -tutar;
    } else if (tersDuz) {
      if (h.yon === "A") {
        tersSiraDisiBorc += tutar;
      } else {
        bagimsizOdeme -= tutar;
      }
    } else if (h.yon === "B") {
      if (h.tur === "SIKIM" || h.tur === "TENEKE") {
        bagimsizHesap += tutar;
      } else {
        bagimsizDigerBorc += tutar;
      }
    } else {
      bagimsizOdeme += tutar;
    }
  }

  let toplamHesap = Math.max(0, bagimsizHesap);
  let pesinAlinan = 0;
  let veresiyeYazilan = Math.max(0, bagimsizHesap) + bagimsizDigerBorc;
  let eskiBorctanToplanan = Math.max(0, bagimsizOdeme) + tersSiraDisiBorc;
  if (bagimsizHesap < 0) {
    eskiBorctanToplanan += -bagimsizHesap;
  }
  if (bagimsizOdeme < 0) {
    veresiyeYazilan += -bagimsizOdeme;
  }

  for (const kova of siraKova.values()) {
    const b = kova.borc;
    const a = kova.odeme;
    if (b > 0 && a > 0) {
      const pesin = Math.min(b, a);
      toplamHesap += b;
      pesinAlinan += pesin;
      veresiyeYazilan += b - pesin;
      eskiBorctanToplanan += a - pesin;
    } else if (b > 0) {
      toplamHesap += b;
      veresiyeYazilan += b;
      if (a < 0) {
        veresiyeYazilan += -a;
      }
    } else if (a > 0) {
      eskiBorctanToplanan += a;
      if (b < 0) {
        eskiBorctanToplanan += -b;
      }
    } else {
      if (b < 0) {
        eskiBorctanToplanan += -b;
      }
      if (a < 0) {
        veresiyeYazilan += -a;
      }
    }
  }

  return {
    donemBorc,
    donemAlacak,
    toplamHesap,
    pesinAlinan,
    veresiyeYazilan,
    eskiBorctanToplanan,
    veresiyeDegisimi: donemBorc - donemAlacak,
    cariHareketSayisi,
    cariCozulemeyen,
    cozulemeyenGunler,
  };
}

function stokHesapla(depoHareketler, tanklar, pirinaGunler, bas, son, gunBaslangic) {
  const tankTurHarita = new Map();
  let depoMevcutLt = null;
  if (Array.isArray(tanklar)) {
    depoMevcutLt = 0;
    for (const t of tanklar) {
      if (!t) {
        continue;
      }
      tankTurHarita.set(t.id, t.tur || "DIGER");
      if (t.dolu_lt !== undefined && t.dolu_lt !== null) {
        depoMevcutLt += Number(t.dolu_lt) || 0;
      }
    }
    depoMevcutLt = yuvarla2(depoMevcutLt);
  }

  const turToplam = new Map();
  let tankGirisLt = 0;
  let tankCikisLt = 0;
  let hakYagGirisLt = 0;
  let tankHareketSayisi = 0;

  for (const h of depoHareketler || []) {
    if (!h || Number(h.silindi) === 1) {
      continue;
    }
    const hGun = h.gun || (h.zaman !== undefined && h.zaman !== null ? yaghaneGunu(h.zaman, gunBaslangic) : null);
    if (!aralikIcindeMi(hGun, bas, son)) {
      continue;
    }
    const lt = Number(h.lt);
    if (!Number.isFinite(lt) || lt <= 0) {
      continue;
    }
    if (h.yon !== "GIRIS" && h.yon !== "CIKIS") {
      continue;
    }
    const tur = h.tank_tur || tankTurHarita.get(h.tank_id) || "DIGER";
    const k = turToplam.get(tur) || { girisLt: 0, cikisLt: 0, hareketSayisi: 0 };
    if (h.yon === "GIRIS") {
      tankGirisLt += lt;
      k.girisLt += lt;
      if (hakYagiHareketiMi(h, tankTurHarita)) {
        hakYagGirisLt += lt;
      }
    } else {
      tankCikisLt += lt;
      k.cikisLt += lt;
    }
    k.hareketSayisi++;
    turToplam.set(tur, k);
    tankHareketSayisi++;
  }

  tankGirisLt = yuvarla2(tankGirisLt);
  tankCikisLt = yuvarla2(tankCikisLt);
  hakYagGirisLt = yuvarla2(hakYagGirisLt);
  const tankNetLt = yuvarla2(tankGirisLt - tankCikisLt);

  const tankTurleri = [];
  for (const [tur, ad] of TANK_TURLERI) {
    const k = turToplam.get(tur);
    if (!k) {
      continue;
    }
    const giris = yuvarla2(k.girisLt);
    const cikis = yuvarla2(k.cikisLt);
    tankTurleri.push({
      tur,
      ad,
      girisLt: giris,
      cikisLt: cikis,
      netLt: yuvarla2(giris - cikis),
      hareketSayisi: k.hareketSayisi,
    });
  }

  let pirinaTon = 0;
  let pirinaGunSayisi = 0;
  for (const p of pirinaGunler || []) {
    if (!p || !aralikIcindeMi(p.gun, bas, son)) {
      continue;
    }
    const ton = Number(p.ton);
    if (!Number.isFinite(ton) || ton <= 0) {
      continue;
    }
    pirinaTon += ton;
    pirinaGunSayisi++;
  }
  pirinaTon = yuvarla2(pirinaTon);

  return {
    tankGirisLt,
    tankCikisLt,
    tankNetLt,
    hakYagGirisLt,
    tankHareketSayisi,
    tankTurleri,
    depoMevcutLt,
    pirinaTon,
    pirinaGunSayisi,
  };
}

function personelHesapla(odemeler, bas, son, gunBaslangic) {
  let yevmiyeToplam = 0;
  let odemeSayisi = 0;
  let cozulemeyen = 0;
  for (const p of odemeler || []) {
    if (!p || Number(p.iptal) === 1 || Number(p.silindi) === 1) {
      continue;
    }
    const pGun = p.gun || (p.zaman !== undefined && p.zaman !== null ? yaghaneGunu(p.zaman, gunBaslangic) : null);
    if (!aralikIcindeMi(pGun, bas, son)) {
      continue;
    }
    if (p.cozulemedi) {
      cozulemeyen++;
      continue;
    }
    const tutar = p.tutar_kurus;
    if (!Number.isSafeInteger(tutar) || tutar < 0) {
      continue;
    }
    yevmiyeToplam += tutar;
    odemeSayisi++;
  }
  return {
    yevmiyeToplam,
    odemeSayisi,
    cozulemeyen,
  };
}

/**
 * Dönem raporunu tek yerden hesaplar.
 * girdi: {
 *   donem: "gun"|"hafta"|"ay"|"sezon",
 *   bugun: "YYYY-AA-GG",
 *   bas?: "YYYY-AA-GG",
 *   son?: "YYYY-AA-GG",
 *   gunBaslangic?: "05:00",
 *   yagBirimi?: "litre"|"kg",
 *   raporGunler: [...],
 *   paraAcik?: boolean,
 *   kasaSatirlari?: [...],
 *   cariSatirlari?: [...],
 *   stokAcik?: boolean,
 *   depoHareketler?: [...],
 *   tanklar?: [...],
 *   pirinaGunler?: [...],
 *   personelAcik?: boolean,
 *   personelOdemeler?: [...],
 * }
 */
export function raporHesapla(girdi) {
  const g = girdi || {};
  const gunBaslangic = temizSaat(g.gunBaslangic);
  const bugun = g.bugun || "1970-01-01";
  const aralik = donemAraligi(bugun, g.donem);
  const bas = g.bas || aralik.bas;
  const son = g.son || aralik.son;
  const yagBirimi = birimKodu(g.yagBirimi);
  const isletme = isletmeHesapla(g.raporGunler, bas, son, bugun);
  const para = g.paraAcik ? paraHesapla(g.kasaSatirlari, g.cariSatirlari, bas, son, gunBaslangic) : null;
  const stok = g.stokAcik ? stokHesapla(g.depoHareketler, g.tanklar, g.pirinaGunler, bas, son, gunBaslangic) : null;
  const personel = g.personelAcik ? personelHesapla(g.personelOdemeler, bas, son, gunBaslangic) : null;
  const bos =
    isletme.gunSayisi === 0 &&
    (!para || (para.kasaHareketSayisi === 0 && para.cariHareketSayisi === 0)) &&
    (!stok || (stok.tankHareketSayisi === 0 && stok.pirinaGunSayisi === 0)) &&
    (!personel || personel.odemeSayisi === 0);

  return {
    donem: aralik.donem,
    donemAdi: aralik.ad,
    bas,
    son,
    bugun,
    gunBaslangic,
    yagBirimi,
    bos,
    isletme,
    para,
    stok,
    personel,
  };
}

// ---------------------------------------------------------------- CSV ve A4 baskı verisi

function csvSayi(n, ondalik = 1) {
  if (n === null || n === undefined) {
    return "";
  }
  const carpan = Math.pow(10, ondalik);
  return String(yuvarla(n, carpan)).replace(".", ",");
}

function csvKurus(kurus) {
  const tl = (Math.round(Number(kurus) || 0) / 100).toFixed(2);
  return tl.replace(".", ",");
}

function csvMetin(deger) {
  let s = String(deger === undefined || deger === null ? "" : deger);
  s = s.replace(/\r?\n/g, " ");
  if (/^[=+\-@]/.test(s)) {
    s = "'" + s;
  }
  if (s.includes(";") || s.includes('"')) {
    return '"' + s.replaceAll('"', '""') + '"';
  }
  return s;
}

/** Excel (Türkçe) uyumlu CSV: UTF-8 BOM, noktalı virgül, ondalık virgül, CRLF. */
export function raporCsvOlustur(ozet, bilgi) {
  const b = bilgi || {};
  const etiket = birimEtiketi(ozet.yagBirimi);
  const randBirim = randimanBirimi(ozet.yagBirimi);
  const satirlar = [];
  if (b.fabrika) {
    satirlar.push(["Fabrika", csvMetin(b.fabrika)]);
  }
  satirlar.push(["Dönem", csvMetin(ozet.donemAdi), ozet.bas, ozet.son]);
  satirlar.push(["Gün başlangıcı", ozet.gunBaslangic, "Yağ birimi", etiket]);
  satirlar.push([]);

  satirlar.push(["ÖZET", "Değer"]);
  satirlar.push(["İşlenen zeytin (kg)", csvSayi(ozet.isletme.islenenKg, 1)]);
  satirlar.push(["Çıkan yağ (" + etiket + ")", csvSayi(ozet.isletme.yag, ozet.yagBirimi === "kg" ? 2 : 1)]);
  satirlar.push(["Ortalama randıman (" + randBirim + ")", csvSayi(ozet.isletme.ortalamaRandiman, 2)]);
  satirlar.push(["Müşteri sayısı", String(ozet.isletme.musteriSayisi)]);
  satirlar.push(["İşlenen müşteri", String(ozet.isletme.islenenSayisi)]);
  satirlar.push(["Ortalama bekleme (dk)", csvSayi(ozet.isletme.ortalamaBeklemeDk, 0)]);

  if (ozet.para) {
    satirlar.push([]);
    satirlar.push(["PARA VE CARİ (TL)", "Tutar"]);
    satirlar.push(["Net tahsilat", csvKurus(ozet.para.tahsilat.net)]);
    satirlar.push(["Tahsilat · Nakit", csvKurus(ozet.para.tahsilat.nakit)]);
    satirlar.push(["Tahsilat · Kart", csvKurus(ozet.para.tahsilat.kart)]);
    satirlar.push(["Tahsilat · Havale", csvKurus(ozet.para.tahsilat.havale)]);
    satirlar.push(["Diğer giriş", csvKurus(ozet.para.digerGiris)]);
    satirlar.push(["Toplam masraf", csvKurus(ozet.para.masrafToplam)]);
    satirlar.push(["Kasa net", csvKurus(ozet.para.netKurus)]);
    satirlar.push(["Toplam hesap", csvKurus(ozet.para.toplamHesap)]);
    satirlar.push(["Peşin alınan", csvKurus(ozet.para.pesinAlinan)]);
    satirlar.push(["Veresiye yazılan", csvKurus(ozet.para.veresiyeYazilan)]);
    satirlar.push(["Eski borçtan toplanan", csvKurus(ozet.para.eskiBorctanToplanan)]);
    satirlar.push(["Veresiye değişimi", csvKurus(ozet.para.veresiyeDegisimi)]);
    for (const m of ozet.para.masrafDagilimi) {
      satirlar.push(["Masraf · " + csvMetin(m.ad), csvKurus(m.kurus)]);
    }
  }

  if (ozet.stok) {
    satirlar.push([]);
    satirlar.push(["STOK VE PİRİNA", "Değer"]);
    satirlar.push(["Tank girişi (lt)", csvSayi(ozet.stok.tankGirisLt, 2)]);
    satirlar.push(["Alınan hak yağı (lt)", csvSayi(ozet.stok.hakYagGirisLt, 2)]);
    satirlar.push(["Tank çıkışı (lt)", csvSayi(ozet.stok.tankCikisLt, 2)]);
    satirlar.push(["Tank net değişim (lt)", csvSayi(ozet.stok.tankNetLt, 2)]);
    satirlar.push(["Pirina (ton)", csvSayi(ozet.stok.pirinaTon, 2)]);
  }

  if (ozet.personel) {
    satirlar.push([]);
    satirlar.push(["PERSONEL (TL)", "Tutar"]);
    satirlar.push(["Yevmiye toplamı", csvKurus(ozet.personel.yevmiyeToplam)]);
    satirlar.push(["Ödeme sayısı", String(ozet.personel.odemeSayisi)]);
  }

  satirlar.push([]);
  satirlar.push([
    "Gün",
    "Gelen müşteri",
    "Gelen zeytin kg",
    "İşlenen müşteri",
    "İşlenen zeytin kg",
    "Çıkan yağ " + etiket,
    "Randıman (" + randBirim + ")",
    "Ort. bekleme dk",
    "İptal",
  ]);
  const yagOndalik = ozet.yagBirimi === "kg" ? 2 : 1;
  for (const g of ozet.isletme.gunler) {
    satirlar.push([
      g.gun,
      csvSayi(g.gelen, 0),
      csvSayi(g.gelenKg, 1),
      String(g.islenen),
      csvSayi(g.islenenKg, 1),
      csvSayi(g.yag, yagOndalik),
      csvSayi(g.randiman, 2),
      csvSayi(g.beklemeDk, 0),
      csvSayi(g.iptal, 0),
    ]);
  }
  satirlar.push([
    "TOPLAM",
    String(ozet.isletme.gelenSayisi),
    csvSayi(ozet.isletme.gelenKg, 1),
    String(ozet.isletme.islenenSayisi),
    csvSayi(ozet.isletme.islenenKg, 1),
    csvSayi(ozet.isletme.yag, yagOndalik),
    csvSayi(ozet.isletme.ortalamaRandiman, 2),
    csvSayi(ozet.isletme.ortalamaBeklemeDk, 0),
    String(ozet.isletme.iptalSayisi),
  ]);

  return "\uFEFF" + satirlar.map((s) => s.join(";")).join("\r\n") + "\r\n";
}

/** A4 yazdırılabilir rapor için saf bölüm/satır verisi (fis.js a4RaporYazdir kullanır). */
export function a4RaporVerisi(ozet, bilgi) {
  const b = bilgi || {};
  const aralikMetni = ozet.bas === ozet.son ? tarihTamYaz(ozet.bas) : tarihTamYaz(ozet.bas) + " – " + tarihTamYaz(ozet.son);
  const baslik = b.gunSonu ? "Gün sonu raporu · " + tarihTamYaz(ozet.son) : ozet.donemAdi + " raporu · " + aralikMetni;
  const isletme = ozet.isletme;
  const donemYagsizNot = yagsizNotu(isletme.yagsizSayisi);
  const ozetSatirlari = [
    ["İşlenen zeytin", kgYaz(isletme.islenenKg)],
    ["Çıkan yağ", yagYaz(isletme.yag, ozet.yagBirimi)],
    [
      "Ortalama randıman",
      randimanYaz(isletme.ortalamaRandiman, ozet.yagBirimi) + (donemYagsizNot ? " (" + donemYagsizNot + ")" : ""),
    ],
    ["Müşteri sayısı", String(isletme.musteriSayisi) + " (" + isletme.islenenSayisi + " işlendi)"],
    ["Ortalama bekleme", beklemeYaz(isletme.ortalamaBeklemeDk)],
  ];

  const paraSatirlari = [];
  const masrafSatirlari = [];
  if (ozet.para) {
    const p = ozet.para;
    paraSatirlari.push(["Net tahsilat", tlYaz(p.tahsilat.net)]);
    paraSatirlari.push(["Tahsilat dağılımı", "Nakit " + tlYaz(p.tahsilat.nakit) + " · Kart " + tlYaz(p.tahsilat.kart) + " · Havale " + tlYaz(p.tahsilat.havale)]);
    if (p.digerGiris > 0) {
      paraSatirlari.push(["Diğer giriş", tlYaz(p.digerGiris)]);
    }
    paraSatirlari.push(["Toplam masraf", tlYaz(p.masrafToplam)]);
    paraSatirlari.push(["Kasa net", isaretliTlYaz(p.netKurus)]);
    paraSatirlari.push(["Toplam hesap", tlYaz(p.toplamHesap)]);
    paraSatirlari.push(["Peşin alınan", tlYaz(p.pesinAlinan)]);
    paraSatirlari.push(["Veresiye yazılan", tlYaz(p.veresiyeYazilan)]);
    paraSatirlari.push(["Eski borçtan toplanan", tlYaz(p.eskiBorctanToplanan)]);
    paraSatirlari.push(["Veresiye değişimi", isaretliTlYaz(p.veresiyeDegisimi)]);
    for (const m of p.masrafDagilimi) {
      masrafSatirlari.push([m.ad, tlYaz(m.kurus) + " (%" + sayiYaz(m.yuzde, 1, 0) + ")"]);
    }
  }

  const stokSatirlari = [];
  if (ozet.stok) {
    const s = ozet.stok;
    stokSatirlari.push(["Tank girişi", ltYaz(s.tankGirisLt)]);
    stokSatirlari.push(["Alınan hak yağı", ltYaz(s.hakYagGirisLt)]);
    stokSatirlari.push(["Tank çıkışı", ltYaz(s.tankCikisLt)]);
    stokSatirlari.push(["Tank net hareket", (s.tankNetLt > 0 ? "+" : "") + ltYaz(s.tankNetLt)]);
    for (const t of s.tankTurleri) {
      stokSatirlari.push(["Tank · " + t.ad, "+" + ltYaz(t.girisLt) + " / −" + ltYaz(t.cikisLt)]);
    }
    stokSatirlari.push(["Pirina", tonYaz(s.pirinaTon) + " (" + s.pirinaGunSayisi + " gün)"]);
  }

  const personelSatirlari = [];
  if (ozet.personel) {
    personelSatirlari.push(["Yevmiye toplamı", tlYaz(ozet.personel.yevmiyeToplam)]);
    personelSatirlari.push(["Ödeme sayısı", String(ozet.personel.odemeSayisi)]);
  }

  const gunBasliklari = [
    "Gün",
    "Müşteri",
    "İşlenen",
    "Yağ (" + birimEtiketi(ozet.yagBirimi) + ")",
    "Randıman",
    "Ort. bekleme",
  ];
  const gunSatirlari = isletme.gunler.map((g) => {
    const gunYagsiz = yagsizNotu(g.yagsiz);
    return [
      tarihTamYaz(g.gun),
      g.gelen === null ? String(g.islenen) : String(g.gelen),
      kgYaz(g.islenenKg),
      g.yag > 0 ? yagYaz(g.yag, ozet.yagBirimi) : "–",
      randimanYaz(g.randiman) + (gunYagsiz ? " (" + gunYagsiz + ")" : ""),
      beklemeYaz(g.beklemeDk),
    ];
  });

  return {
    fabrika: b.fabrika || "Yağhane",
    baslik,
    aralikMetni,
    gunBaslangic: ozet.gunBaslangic,
    kullanici: b.kullanici || "",
    zaman: b.zaman || null,
    ozetSatirlari,
    paraSatirlari,
    masrafSatirlari,
    stokSatirlari,
    personelSatirlari,
    gunBasliklari,
    gunSatirlari,
  };
}
