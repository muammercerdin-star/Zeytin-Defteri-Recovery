// YD3 — Tek etiket, üç istasyon: saf hesaplar (DOM yok; testler doğrudan sınar).
// Etiket okutma tamamen tarayıcıda çözülür: QR linkinden yalnız token alınır ya da 4 haneli kod okunur, /gun
// listesindeki satırla eşleştirilir. QR'ın # parçası (liste anahtarı) daha ilk adımda atılır; hiçbir yere
// (sunucuya, günlüğe, ekrana) geçirilmez.

import { gununBiteni } from "./gunHesap.js";
import { sayiOku } from "./kantar.js";
import { KAP_ADI, satirKg } from "./ortak.js";

export const ISTASYONLAR = ["liste", "havuz", "malaksor", "dolum"];
export const ISTASYON_ANAHTARI = "zd_istasyon";
export const HAVUZ_ANAHTARI = "zd_istasyon_havuz";
export const HER_SEFER = "sor";
export const TABLET_ESIK_PX = 760;

const TOKEN_DESENI = /^[A-Za-z0-9_-]{22}$/;
const KOD_DESENI = /^[0-9]{4}$/;

/**
 * Okutulan ya da yazılan metni çözer: {tur: "token", token} | {tur: "kod", kod} | null.
 * Kabul: "https://site/s/<token>#l=…", "https://site/<token>", çıplak 22 karakter token, 4 haneli kod
 * (USB okuyucunun eklediği satır sonu ve boşluklar atılır).
 */
export function okutulanCoz(metin) {
  if (typeof metin !== "string") {
    return null;
  }
  // # ve sonrası (liste anahtarı) burada atılır; aşağıdaki hiçbir adım onu görmez.
  const yalin = metin.split("#")[0].split("?")[0].trim();
  if (KOD_DESENI.test(yalin)) {
    return { tur: "kod", kod: yalin };
  }
  if (TOKEN_DESENI.test(yalin)) {
    return { tur: "token", token: yalin };
  }
  const parcalar = yalin.split("/").filter((p) => p !== "");
  if (parcalar.length < 2) {
    return null;
  }
  const son = parcalar[parcalar.length - 1];
  if (TOKEN_DESENI.test(son)) {
    return { tur: "token", token: son };
  }
  return null;
}

function aktifMi(s) {
  return s.durum === "sirada" || s.durum === "isleniyor";
}

/**
 * Okunanı listedeki satırla eşleştirir. Token tekildir. Kod yalnız gün içinde tekildir; dünden kalan aktif satır
 * aynı kodu taşıyabilir: önce bugünün iptal olmayan satırı, yoksa aktif satır seçilir. Bulunamazsa null.
 */
export function satirBul(sira, okunan, gun) {
  if (!okunan || !Array.isArray(sira)) {
    return null;
  }
  if (okunan.tur === "token") {
    return sira.find((s) => s.token && s.token === okunan.token) || null;
  }
  const adaylar = sira.filter((s) => String(s.kod) === okunan.kod && s.durum !== "iptal");
  const bugun = adaylar.find((s) => s.gun === gun);
  if (bugun) {
    return bugun;
  }
  return adaylar.find(aktifMi) || adaylar[0] || null;
}

/** Bu satırın önünde sırada bekleyenler (konuma göre; önden arkaya). */
export function onundekiler(sira, satir) {
  if (!satir || satir.durum !== "sirada") {
    return [];
  }
  return sira
    .filter((s) => s.durum === "sirada" && s.id !== satir.id && Number(s.konum) < Number(satir.konum))
    .sort((a, b) => Number(a.konum) - Number(b.konum));
}

/**
 * Havuz okutmasının kararı:
 * {tur: "yok"} | {tur: "iptal"} | {tur: "zaten_islemde"} | {tur: "zaten_bitti"} | {tur: "baslat", onunde: [..]}.
 * Önünde bekleyen varsa ekran sorar ama engellemez.
 */
export function havuzKarari(sira, satir) {
  if (!satir) {
    return { tur: "yok" };
  }
  if (satir.durum === "iptal") {
    return { tur: "iptal" };
  }
  if (satir.durum === "isleniyor") {
    return { tur: "zaten_islemde" };
  }
  if (satir.durum === "bitti") {
    return { tur: "zaten_bitti" };
  }
  return { tur: "baslat", onunde: onundekiler(sira, satir) };
}

/** Anahtarsız cihazda veya çözülemeyen adda gösterilen yedek etiket: "Sıra 12 · Kod 1234". */
export function havuzYedekAd(satir) {
  const no = satir && satir.sira_no ? satir.sira_no : "–";
  const kod = satir && satir.kod ? satir.kod : "····";
  return "Sıra " + no + " · Kod " + kod;
}

/** Havuz ekranı için kap ve adet yazısı (dört kap türü; adet bilinmiyorsa yalnız kap türü). */
export function havuzKapYazisi(satir) {
  if (!satir) {
    return "";
  }
  const tur = Object.hasOwn(KAP_ADI, satir.kap) ? KAP_ADI[satir.kap] : "";
  if (!tur) {
    return "";
  }
  const adet = Number(satir.kasa);
  if (satir.kap !== "dokme" && Number.isFinite(adet) && adet > 0) {
    return adet + " " + tur;
  }
  return tur;
}

/** Havuz ekranı için kap/adet · kilo (brüt/net) yazısı. */
export function havuzKapKiloYazisi(satir) {
  if (!satir) {
    return "";
  }
  const kap = havuzKapYazisi(satir);
  const kilo = satirKg(satir);
  return [kap, kilo].filter(Boolean).join(" · ");
}

/** Ad karşılaştırması için normalize edilmiş Türkçe küçük harf. */
export function normalAd(ad) {
  return String(ad || "").trim().replace(/\s+/g, " ").toLocaleLowerCase("tr-TR");
}

/**
 * Havuz canlı listesindeki bekleyenler (konum sırasıyla):
 * - yerelListe'de durum === "sirada" olanlar (gonderilecek: false),
 * - veriSira'da durum === "sirada" olup çevrimdışı kuyrukla yerelListe'de "isleniyor" + bekliyor olanlar (gonderilecek: true).
 */
export function havuzBekleyenler(veriSira, yerelListe) {
  const yerel = Array.isArray(yerelListe) ? yerelListe : [];
  const ham = Array.isArray(veriSira) ? veriSira : [];
  const yerelHarita = new Map();
  for (const s of yerel) {
    if (s && s.id !== undefined && s.id !== null) {
      yerelHarita.set(s.id, s);
    }
  }
  const sonuc = [];
  const eklenen = new Set();
  for (const s of yerel) {
    if (s && s.durum === "sirada") {
      sonuc.push({ satir: s, gonderilecek: false });
      eklenen.add(s.id);
    }
  }
  for (const s of ham) {
    if (!s || s.durum !== "sirada" || eklenen.has(s.id)) {
      continue;
    }
    const y = yerelHarita.get(s.id);
    if (y && y.durum === "isleniyor" && y.bekliyor) {
      sonuc.push({ satir: s, gonderilecek: true });
      eklenen.add(s.id);
    }
  }
  sonuc.sort((a, b) => Number(a.satir.konum) - Number(b.satir.konum) || Number(a.satir.id) - Number(b.satir.id));
  return sonuc;
}

/** Bekleyenler içinde birden çok geçen normalize adların kümesi (yer ve plaka eklemek için). */
export function ayniAdKumesi(ogeler, adGetir) {
  const sayim = new Map();
  const liste = Array.isArray(ogeler) ? ogeler : [];
  for (const o of liste) {
    const s = o && o.satir ? o.satir : o;
    if (!s) {
      continue;
    }
    const raw = typeof adGetir === "function" ? adGetir(s) : adGetir instanceof Map ? adGetir.get(s.id) : "";
    const norm = normalAd(raw);
    if (!norm) {
      continue;
    }
    sayim.set(norm, (sayim.get(norm) || 0) + 1);
  }
  const coklu = new Set();
  for (const [ad, n] of sayim) {
    if (n > 1) {
      coklu.add(ad);
    }
  }
  return coklu;
}

/** Geri alınabilir (30 dk içi, teslim/iptal edilmemiş) döküldü işaretli satırlar. */
export function havuzGeriDokuldu(veriSira, simdi) {
  const liste = Array.isArray(veriSira) ? veriSira : [];
  return liste.filter((s) =>
    s &&
    s.dokuldu_ms != null &&
    !s.teslim &&
    !s.teslim_edildi &&
    s.durum !== "iptal" &&
    simdi - s.dokuldu_ms <= 1800000
  );
}

function uyariAdOku(adlar, satir) {
  if (!adlar || !satir) {
    return "";
  }
  if (adlar instanceof Map) {
    return String(adlar.get(satir.id) || "").trim();
  }
  if (typeof adlar === "function") {
    return String(adlar(satir) || "").trim();
  }
  return String(adlar[satir.id] || "").trim();
}

/**
 * Önünde bekleyen uyarısı.
 * İsim verilmezse: "Önünde 2 kişi var (ilk sıra: 21). Yine de 23 numarayı başlatayım mı?"
 * İsim varsa isimle gösterir.
 */
export function onundeUyarisi(satir, onunde, adlar = null) {
  if (!onunde || onunde.length === 0) {
    return "";
  }
  const ilk = onunde[0];
  const ilkNo = ilk.sira_no || "–";
  const satirNo = satir.sira_no || "–";
  const ilkAd = uyariAdOku(adlar, ilk);
  const satirAd = uyariAdOku(adlar, satir);
  if (!ilkAd && !satirAd) {
    return "Önünde " + onunde.length + " kişi var (ilk sıra: " + ilkNo + "). Yine de " + satirNo + " numarayı başlatayım mı?";
  }
  const ilkYazi = ilkAd ? ilkAd + " (Sıra " + ilkNo + ")" : "Sıra " + ilkNo;
  const satirYazi = satirAd ? satirAd + " için" : satirNo + " numarayı";
  return "Önünde " + onunde.length + " kişi var (ilk sıra: " + ilkYazi + "). Yine de " + satirYazi + " başlatayım mı?";
}

/**
 * Dolum okutmasının kararı:
 * {tur: "yok"|"iptal"|"teslim_edildi"} | {tur: "havuzsuz"} (sırada; uyarıyla geçer) | {tur: "bitir"} (işleniyor) |
 * {tur: "duzelt", mevcut} (bitti; yağ yazılmışsa mevcut değer, SMS yeniden gitmez).
 */
export function dolumKarari(satir) {
  if (!satir) {
    return { tur: "yok" };
  }
  if (satir.durum === "iptal") {
    return { tur: "iptal" };
  }
  if (satir.durum === "sirada") {
    return { tur: "havuzsuz" };
  }
  if (satir.durum === "isleniyor") {
    return { tur: "bitir" };
  }
  if (satir.teslim) {
    return { tur: "teslim_edildi" };
  }
  if (satir.durum === "bitti" && satir.yag_kg == null) {
    return { tur: "yag_yaz" };
  }
  const mevcut = Number(satir.yag_kg);
  return { tur: "duzelt", mevcut };
}

/**
 * Dolum onayının mevcut uçlara çevrilmesi (sırası korunarak çevrimdışı kuyruğa girer):
 * sırada → başlat + bitti(yağ), işleniyor → bitti(yağ) (tek işlem), bitti → yag (düzeltme).
 * YD16: isteğe bağlı dolum kırılım nesnesi varsa bitti/yag gövdesine eklenir.
 */
export function dolumIslemleri(satir, yag, dolum) {
  const yol = "/api/yaghane/sira/" + satir.id + "/";
  const yagGovde = dolum && typeof dolum === "object" ? { yag_kg: yag, dolum } : { yag_kg: yag };
  if (satir.durum === "sirada") {
    return [
      { tur: "baslat", yol: yol + "baslat", govde: {} },
      { tur: "bitti", yol: yol + "bitti", govde: yagGovde },
    ];
  }
  if (satir.durum === "isleniyor") {
    return [{ tur: "bitti", yol: yol + "bitti", govde: yagGovde }];
  }
  if (dolumKarari(satir).tur === "yag_yaz") {
    yagGovde.bitis = satir.bitis;
    yagGovde.eski_yag = null;
    yagGovde.kg = satir.kg;
  }
  return [{ tur: "yag", yol: yol + "yag", govde: yagGovde }];
}

/** Rakam tuş takımı: "0"–"9", "," ve "⌫". En çok bir virgül, virgülden sonra en çok 2 hane, en çok 7 karakter. */
export function tusEkle(metin, tus) {
  const m = String(metin || "");
  if (tus === "⌫") {
    return m.slice(0, -1);
  }
  if (tus === ",") {
    if (m.includes(",")) {
      return m;
    }
    return (m === "" ? "0" : m) + ",";
  }
  if (!/^[0-9]$/.test(tus) || m.length >= 7) {
    return m;
  }
  const virgul = m.indexOf(",");
  if (virgul >= 0 && m.length - virgul > 2) {
    return m;
  }
  if (m === "0") {
    return tus;
  }
  return m + tus;
}

/** Tuş takımı metnini sayıya çevirir; 0 < yağ ≤ zeytin kilosu değilse null. */
export function yagOku(metin, kg) {
  const n = sayiOku(String(metin || "").replace(/,$/, "")) ?? NaN;
  if (!Number.isFinite(n) || n <= 0 || n > Number(kg)) {
    return null;
  }
  return n;
}

/**
 * "Ödeme bekliyor": bugün yağı yazılmış ve teslim edilmemiş biten satırlar (önce biten önde).
 * YD19.3: "bugün" bitiş günüdür. (Kod eşleştiren satirBul geliş gününde kalır: kod gün içinde tekildir.)
 */
export function odemeBekleyenler(sira, gun, baslangic = "05:00") {
  if (!Array.isArray(sira)) {
    return [];
  }
  return sira
    .filter((s) => gun && gununBiteni(s, gun, baslangic) && s.yag_kg !== null && s.yag_kg !== undefined && Number(s.yag_kg) > 0 && !s.teslim)
    .sort((a, b) => Number(a.bitis || 0) - Number(b.bitis || 0));
}

/** YD19.4 (C4): önceki günlerde bitmiş, hâlâ teslim edilmemiş işler (Teslim sayfasında "Önceki günler"de görünenler). */
export function oncekiGunTeslimBekleyenler(sira, gun, baslangic = "05:00") {
  if (!Array.isArray(sira) || !gun) {
    return [];
  }
  return sira.filter((s) => s && s.durum === "bitti" && !s.teslim && !gununBiteni(s, gun, baslangic));
}

/** YD19.5 (4): bugün bitmiş, yağı yazılmamış ve teslim edilmemiş işler ("Bugün 1 (yağ yazılmadı)"). */
export function bugunYagsizBekleyenler(sira, gun, baslangic = "05:00") {
  if (!Array.isArray(sira) || !gun) {
    return [];
  }
  return sira.filter((s) => s && s.durum === "bitti" && !s.teslim && gununBiteni(s, gun, baslangic) && !(Number(s.yag_kg) > 0));
}

/**
 * YD19.4 (C4) + YD19.5 (4): önceki günlerden ödeme bekleyen iş sayısı. odenmeyenSayisi(liste) → sayı: "Henüz ödenmeyen"
 * ile AYNI işleri sayan işlev (ofisIstasyon.js: ozet.odenmeyenHesabi(...).sayi); ödenmiş ve veresiyeye yazılmış iş
 * sayılmaz. Bu dosya TV/havuzcu sayfasına da yüklendiği için hesap dışarıdan verilir; verilmezse teslim bekleyenlerin
 * hepsi sayılır (eski davranış).
 */
export function oncekiGunTeslimBekleyenSayisi(sira, gun, baslangic = "05:00", odenmeyenSayisi = null) {
  const liste = oncekiGunTeslimBekleyenler(sira, gun, baslangic);
  return typeof odenmeyenSayisi === "function" ? odenmeyenSayisi(liste) : liste.length;
}

/**
 * "Ödeme bekliyor" listesi boşken yazan metin. oncekiSayi: önceki günlerden, bugunYagsiz: bugün biten ama yağı
 * yazılmamış ödenmemiş iş. "Bugün yok · önceki günlerden 3 kişi →", "Bugün 1 (yağ yazılmadı) · önceki günlerden 9 kişi →",
 * "Bugün 1 (yağ yazılmadı) →" ya da ikisi de yoksa "Ödeme bekleyen yok.".
 */
export function odemeBekleyenYokMetni(oncekiSayi, bugunYagsiz = 0) {
  const k = Math.max(0, Math.floor(Number(oncekiSayi) || 0));
  const b = Math.max(0, Math.floor(Number(bugunYagsiz) || 0));
  if (!k && !b) {
    return "Ödeme bekleyen yok.";
  }
  const bugun = b > 0 ? "Bugün " + b + " (yağ yazılmadı)" : "Bugün yok";
  return k > 0 ? bugun + " · önceki günlerden " + k + " kişi →" : bugun + " →";
}

/** İstasyon akışı açık mı (/gun → ayar.istasyon.acik). Göç yoksa ya da alan yoksa kapalı. */
export function istasyonAcikMi(ayar) {
  return Boolean(ayar && ayar.istasyon && ayar.istasyon.acik);
}

function oku(depo, anahtar) {
  try {
    return depo ? depo.getItem(anahtar) : null;
  } catch {
    return null;
  }
}

function yaz(depo, anahtar, deger) {
  try {
    if (depo) {
      depo.setItem(anahtar, deger);
    }
    return true;
  } catch {
    return false;
  }
}

/** Bu tabletin istasyonu. Ayar kapalıysa, kayıt yoksa, bozuksa ya da depo erişilemezse "liste" (bugünkü ekran). */
export function istasyonSecenekleri(goz, rol) {
  if (rol === "dolum") {
    return ["dolum"];
  }
  if (rol === "havuz") {
    return goz ? ["havuz", "malaksor"] : ["havuz"];
  }
  return ISTASYONLAR.filter(m => goz || m !== "malaksor");
}

export function istasyonOku(depo, ayar, goz = null, rol = null) {
  if (!rol && !istasyonAcikMi(ayar) && !goz) {
    return "liste";
  }
  const v = oku(depo, ISTASYON_ANAHTARI);
  const secenekler = istasyonSecenekleri(goz, rol);
  return secenekler.includes(v) ? v : secenekler[0];
}

export function istasyonYaz(depo, deger) {
  return yaz(depo, ISTASYON_ANAHTARI, ISTASYONLAR.includes(deger) ? deger : "liste");
}

/**
 * Tabletin havuzu: tek havuzlu fabrikada 1; kayıtlı 1..N ise o; "sor" = her okutmada sor; kayıt yoksa null (bir kez sor).
 */
export function havuzOku(depo, havuzSayisi) {
  const n = Number(havuzSayisi) || 1;
  if (n <= 1) {
    return 1;
  }
  const v = oku(depo, HAVUZ_ANAHTARI);
  if (v === HER_SEFER) {
    return HER_SEFER;
  }
  const no = Number(v);
  if (Number.isInteger(no) && no >= 1 && no <= n) {
    return no;
  }
  return null;
}

export function havuzYaz(depo, deger) {
  return yaz(depo, HAVUZ_ANAHTARI, String(deger));
}

/** Okutmadan sonra sorulacak adımlar: havuz (birden çok havuz ve tablet sabit değilse), göz (göz seçimi açıksa). */
export function yerAdimlari(ayar, tabletHavuzu) {
  const ist = (ayar && ayar.istasyon) || {};
  const havuzSayisi = Number(ist.havuz_sayisi) || 1;
  return {
    havuz: havuzSayisi > 1 && (tabletHavuzu === null || tabletHavuzu === HER_SEFER),
    goz: Number(ist.goz_sayisi) > 0,
  };
}

/** Panel satırı: "Havuz 2 · Göz 3" (yalnız olanlar); hiçbiri yoksa "". */
export function yerYazisi(s) {
  const parca = [];
  if (s && s.havuz_no) {
    parca.push("Havuz " + s.havuz_no);
  }
  if (s && s.goz_no) {
    parca.push("Göz " + s.goz_no);
  }
  return parca.join(" · ");
}

/** Tablet genişliğinde mi (>= 760 px). */
export function tabletGenisMi(genislik) {
  return Number(genislik) >= TABLET_ESIK_PX;
}

/**
 * Tablet iki sütun (solda havuz, sağda malaksör) açık mı:
 * genişlik >= 760 px, göz akışı açık ve geçerli göz adedi (1..12) var, ve istasyon havuz/malaksör tarafında.
 */
export function tabletCiftSutunMu(genislik, veri, mod, kilitliRol = null) {
  if (!tabletGenisMi(genislik)) {
    return false;
  }
  const goz = veri && veri.goz;
  const adet = goz ? Math.trunc(Number(goz.adet)) : 0;
  if (!goz || goz.akis !== true || !(adet >= 1 && adet <= 12)) {
    return false;
  }
  if (kilitliRol === "dolum") {
    return false;
  }
  return kilitliRol === "havuz" || mod === "havuz" || mod === "malaksor";
}

/** TV: yalnız havuz numarası ("Havuz 2"); göz ve ad gösterilmez. */
export function tvYerYazisi(s) {
  return s && s.havuz_no ? "Havuz " + s.havuz_no : "";
}
