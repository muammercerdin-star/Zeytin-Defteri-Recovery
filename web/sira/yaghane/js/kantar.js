// İsteğe bağlı kantar tartımı (T8): genel ve yapılandırılabilir Web Serial okuyucu, satır ayrıştırıcı,
// ardışık kararlı okuma eşiği (N), net kilo hesabı ve tarayıcı bazlı ayar deposu (localStorage).
// Kantar verisi yalnız bu sayfanın belleğinde durur; hiçbir zaman otomatik kaydedilmez ya da sunucuya atılmaz.
// Web Serial desteklemeyen tarayıcıda ("serial" in navigator yoksa) bağlan düğmesi gizlenir, elle giriş yedektir.

export const KANTAR_AYAR_ANAHTARI = "zd_kantar_ayar";
export const KANTAR_SES_ANAHTARI = "zd_kantar_ses";
export const KANTAR_OTO_FIS_ANAHTARI = "zd_kantar_oto_fis";
export const MAX_SATIR = 120;
export const MAX_KG = 200000;
export const BAUD_SECENEKLERI = [1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200];
export const VERI_BIT_SECENEKLERI = [8, 7];
export const DUR_BIT_SECENEKLERI = [1, 2];
export const ESLIK_SECENEKLERI = ["none", "even", "odd"];
export const AYRAC_SECENEKLERI = ["auto", "crlf", "cr", "lf"];

export const VARSAYILAN_KANTAR_AYAR = {
  baudRate: 9600,
  dataBits: 8,
  stopBits: 1,
  parity: "none",
  ayrac: "auto",
  regex: "",
  kararliEsik: 3,
};

function yuvarla2(n) {
  return Math.round(Number(n) * 100) / 100;
}

/**
 * YD38: elle yazılan miktar (kilo, litre, adet, ton). "1.000" ve "12.345,5" binlik noktadır (ekran da böyle yazar);
 * "12,5" ve "12.5" ondalıktır. Boş ya da okunamayan yazı null'dır, sessizce 0 ya da 1 olmaz.
 */
export function sayiOku(deger) {
  if (typeof deger === "string" && /^\s*[+-]?[1-9]\d{0,2}(?:\.\d{3})+\s*$/.test(deger)) {
    return Number(deger.replace(/[\s.]/g, ""));
  }
  return hamSayi(deger);
}

/** Tartı cihazından gelen metin: "12.345" on iki kilo 345 gramdır, binlik sayılmaz. */
function hamSayi(deger) {
  if (deger === null || deger === undefined) {
    return null;
  }
  if (typeof deger === "number") {
    return Number.isFinite(deger) ? deger : null;
  }
  let s = String(deger).trim().replace(/\s+/g, "");
  if (!s) {
    return null;
  }
  if (s.includes(",") && s.includes(".")) {
    if (s.lastIndexOf(",") > s.lastIndexOf(".")) {
      s = s.replaceAll(".", "").replace(",", ".");
    } else {
      s = s.replaceAll(",", "");
    }
  } else if (s.includes(",")) {
    s = s.replace(",", ".");
  }
  if (!/^[+-]?\d+(?:\.\d+)?$/.test(s)) {
    return null;
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Özel regex ifadesinin geçerli olup olmadığını denetler; geçerliyse RegExp, boşsa null, hatalıysa { hata }. */
export function regexDerle(ifade) {
  const metin = String(ifade || "").trim();
  if (!metin) {
    return { regex: null };
  }
  if (metin.length > 160) {
    return { hata: "Düzenli ifade en çok 160 karakter olabilir." };
  }
  try {
    return { regex: new RegExp(metin, "i") };
  } catch {
    return { hata: "Düzenli ifade (regex) geçersiz." };
  }
}

/** Kantar port/ayrıştırıcı ayarlarını güvenli varsayılanlarla temizler. */
export function kantarAyarTemizle(ham) {
  const a = ham && typeof ham === "object" ? ham : {};
  const baud = Number(a.baudRate);
  const dataBits = Number(a.dataBits);
  const stopBits = Number(a.stopBits);
  const esik = Number(a.kararliEsik);
  const ayrac = typeof a.ayrac === "string" && a.ayrac.length <= 8 ? a.ayrac : VARSAYILAN_KANTAR_AYAR.ayrac;
  const regexMetni = typeof a.regex === "string" ? a.regex.trim() : "";
  const derlenen = regexDerle(regexMetni);
  return {
    baudRate: BAUD_SECENEKLERI.includes(baud) ? baud : VARSAYILAN_KANTAR_AYAR.baudRate,
    dataBits: VERI_BIT_SECENEKLERI.includes(dataBits) ? dataBits : VARSAYILAN_KANTAR_AYAR.dataBits,
    stopBits: DUR_BIT_SECENEKLERI.includes(stopBits) ? stopBits : VARSAYILAN_KANTAR_AYAR.stopBits,
    parity: ESLIK_SECENEKLERI.includes(a.parity) ? a.parity : VARSAYILAN_KANTAR_AYAR.parity,
    ayrac: ayrac || "auto",
    regex: derlenen.hata ? "" : regexMetni,
    kararliEsik: Number.isInteger(esik) && esik >= 1 && esik <= 20 ? esik : VARSAYILAN_KANTAR_AYAR.kararliEsik,
  };
}

/** Tarayıcı bazlı kantar ayarını localStorage'dan okur (kişisel veri yoktur). */
export function kantarAyarOku(depo) {
  if (!depo) {
    return { ...VARSAYILAN_KANTAR_AYAR };
  }
  try {
    const ham = depo.getItem(KANTAR_AYAR_ANAHTARI);
    if (!ham) {
      return { ...VARSAYILAN_KANTAR_AYAR };
    }
    return kantarAyarTemizle(JSON.parse(ham));
  } catch {
    return { ...VARSAYILAN_KANTAR_AYAR };
  }
}

/** Ayarı doğrular ve localStorage'a kaydeder; regex hatalıysa { hata } döner. */
export function kantarAyarKaydet(depo, ham) {
  const regexKontrol = regexDerle(ham && ham.regex);
  if (regexKontrol.hata) {
    return { hata: regexKontrol.hata };
  }
  const temiz = kantarAyarTemizle(ham);
  if (depo) {
    try {
      depo.setItem(KANTAR_AYAR_ANAHTARI, JSON.stringify(temiz));
    } catch {
      // Depolama kapalıysa yalnız bu oturum için geçerlidir.
    }
  }
  return { ayar: temiz };
}

/** Sesli kantar uyarısı açık mı (varsayılan açık; kişisel veri değildir, çıkışta silinmez). */
export function kantarSesAcikOku(depo) {
  if (!depo) {
    return true;
  }
  try {
    return depo.getItem(KANTAR_SES_ANAHTARI) !== "0";
  } catch {
    return true;
  }
}

/** Sesli kantar uyarısı tercihini tarayıcı deposuna yazar. */
export function kantarSesAcikKaydet(depo, acik) {
  if (!depo) {
    return;
  }
  try {
    depo.setItem(KANTAR_SES_ANAHTARI, acik ? "1" : "0");
  } catch {
    // Depolama kapalıysa yalnız bu oturumda geçerlidir.
  }
}

/** Giriş fişi otomatik yazdırma tercihi (varsayılan kapalı). */
export function kantarOtoFisOku(depo) {
  if (!depo) {
    return false;
  }
  try {
    return depo.getItem(KANTAR_OTO_FIS_ANAHTARI) === "1";
  } catch {
    return false;
  }
}

/** Giriş fişi otomatik yazdırma tercihini kaydeder. */
export function kantarOtoFisKaydet(depo, acik) {
  if (!depo) {
    return;
  }
  try {
    depo.setItem(KANTAR_OTO_FIS_ANAHTARI, acik ? "1" : "0");
  } catch {
    // Depolama kapalıysa yalnız bu oturumda geçerlidir.
  }
}

// ---------------------------------------------------------------- plaka hafızası ve eşleştirme (saf)

/** Plaka karşılaştırma anahtarı: boşluk/tire/nokta atılır, Türkçe büyük harfe çevrilir ("45 abc-123" → "45ABC123"). */
export function plakaAnahtar(plaka) {
  const temiz = String(plaka || "")
    .toLocaleUpperCase("tr-TR")
    .replace(/[\s._/-]+/g, "")
    .trim();
  return temiz.slice(0, 20);
}

/** Okunaklı plaka biçimi: "45abc123" → "45 ABC 123"; standart dışındaysa büyük harf tek boşluk. */
export function plakaBicimle(plaka) {
  const ham = String(plaka || "").replace(/\s+/g, " ").trim().toLocaleUpperCase("tr-TR");
  if (!ham) {
    return "";
  }
  const sikisik = ham.replace(/[\s-]+/g, "");
  const m = /^(\d{2})([A-ZÇĞİÖŞÜ]{1,3})(\d{2,4})$/.exec(sikisik);
  if (m) {
    return m[1] + " " + m[2] + " " + m[3];
  }
  return ham.slice(0, 20);
}

/** Dara bekleyen (açık) kantar tartımları: iptal değil, brüt var, dara henüz yok. */
export function acikTartimlar(sira) {
  if (!Array.isArray(sira)) {
    return [];
  }
  return sira.filter(
    (s) => s && s.durum !== "iptal" && satirDaraBekliyorMu(s)
  );
}

function plakaKaydiAl(indeks, anahtar, plakaMetni) {
  if (!indeks.has(anahtar)) {
    indeks.set(anahtar, {
      anahtar,
      plaka: plakaBicimle(plakaMetni),
      ureticiler: [],
      sonDaraKg: null,
      sonDaraZaman: 0,
      acikTartim: null,
    });
  }
  return indeks.get(anahtar);
}

/**
 * Üretici kartlarındaki şifreli araclar[] geçmişi ile bugünkü çözülmüş sıra satırlarından plaka indeksi kurar.
 * Dönen: Map(plakaAnahtar → { anahtar, plaka, ureticiler[], sonDaraKg, sonDaraZaman, acikTartim }).
 */
export function plakaIndeksiKur(ureticiler, bugunSira, plakaHarita, adHarita) {
  const indeks = new Map();
  for (const u of Array.isArray(ureticiler) ? ureticiler : []) {
    if (!u || u.cozulemedi || !Array.isArray(u.araclar)) {
      continue;
    }
    for (const a of u.araclar) {
      if (!a || !a.plaka) {
        continue;
      }
      const anahtar = plakaAnahtar(a.plaka);
      if (!anahtar) {
        continue;
      }
      const kayit = plakaKaydiAl(indeks, anahtar, a.plaka);
      const dara = Number(a.son_dara_kg);
      const daraGecerli = Number.isFinite(dara) && dara > 0 && dara <= MAX_KG ? yuvarla2(dara) : null;
      const zaman = Number(a.son_zaman) || 0;
      const mevcut = kayit.ureticiler.find((x) => Number(x.id) === Number(u.id));
      if (!mevcut) {
        kayit.ureticiler.push({
          id: u.id,
          ad: String(u.ad || ""),
          koy: String(u.koy || ""),
          sonDaraKg: daraGecerli,
          sonZaman: zaman,
        });
      } else if (zaman >= mevcut.sonZaman) {
        mevcut.sonZaman = zaman;
        if (daraGecerli !== null) {
          mevcut.sonDaraKg = daraGecerli;
        }
      }
      if (daraGecerli !== null && (kayit.sonDaraKg === null || zaman >= kayit.sonDaraZaman)) {
        kayit.sonDaraKg = daraGecerli;
        kayit.sonDaraZaman = zaman;
      }
    }
  }
  for (const kayit of indeks.values()) {
    kayit.ureticiler.sort((a, b) => b.sonZaman - a.sonZaman || a.ad.localeCompare(b.ad, "tr"));
  }
  for (const s of Array.isArray(bugunSira) ? bugunSira : []) {
    if (!s || s.durum === "iptal") {
      continue;
    }
    let plaka = s.plaka || "";
    if (!plaka && s.plaka_sifreli && plakaHarita && typeof plakaHarita.get === "function") {
      plaka = plakaHarita.get(s.plaka_sifreli) || "";
    }
    const anahtar = plakaAnahtar(plaka);
    if (!anahtar) {
      continue;
    }
    const kayit = plakaKaydiAl(indeks, anahtar, plaka);
    const zaman = Number(s.bitis || s.gelis || 0);
    if (satirDaraBekliyorMu(s)) {
      const ad = adHarita && typeof adHarita.get === "function"
        ? (adHarita.get(s.id) || (s.ad_sifreli ? adHarita.get(s.ad_sifreli) : "") || "")
        : "";
      if (!kayit.acikTartim || Number(s.gelis || 0) >= Number(kayit.acikTartim.gelis || 0)) {
        kayit.acikTartim = {
          id: s.id,
          siraNo: s.sira_no,
          kod: s.kod,
          brutKg: Number(s.brut_kg),
          kg: Number(s.kg),
          gelis: Number(s.gelis || 0),
          ad,
          ureticiId: s.uretici_id || null,
          plaka: kayit.plaka,
        };
      }
    } else if (s.dara_kg !== null && s.dara_kg !== undefined) {
      const dara = Number(s.dara_kg);
      if (Number.isFinite(dara) && dara > 0 && (kayit.sonDaraKg === null || zaman >= kayit.sonDaraZaman)) {
        kayit.sonDaraKg = yuvarla2(dara);
        kayit.sonDaraZaman = zaman;
      }
    }
  }
  return indeks;
}

/**
 * Yazılan plakaya göre indeks eşleşmesi döndürür:
 * - "bos": plaka girilmedi / çok kısa
 * - "acik": bu plakanın bugün darası alınmamış açık tartımı var (çift girişi engelle!)
 * - "tek": tam 1 üretici eşleşti (uretici + sonDaraKg)
 * - "coklu": birden fazla üretici kayıtlı (otomatik seçilmez, seçim düğmeleri gösterilir + sonDaraKg)
 * - "dara": üretici bağı yok ama bugünden sonDaraKg biliniyor
 * - "yeni": tam eşleşme yok (oneriler[] ile önek eşleşmeleri)
 */
export function plakaEslesmeBul(indeks, yazilan) {
  const anahtar = plakaAnahtar(yazilan);
  const plaka = plakaBicimle(yazilan);
  if (!anahtar || anahtar.length < 2) {
    return { durum: "bos", anahtar, plaka, uretici: null, ureticiler: [], sonDaraKg: null, acikTartim: null, oneriler: [] };
  }
  const harita = indeks instanceof Map ? indeks : new Map();
  const tam = harita.get(anahtar);
  if (tam) {
    if (tam.acikTartim) {
      return {
        durum: "acik",
        anahtar,
        plaka: tam.plaka,
        uretici: tam.ureticiler.length === 1 ? tam.ureticiler[0] : null,
        ureticiler: tam.ureticiler.slice(),
        sonDaraKg: tam.sonDaraKg,
        acikTartim: tam.acikTartim,
        oneriler: [],
      };
    }
    if (tam.ureticiler.length === 1) {
      return {
        durum: "tek",
        anahtar,
        plaka: tam.plaka,
        uretici: tam.ureticiler[0],
        ureticiler: tam.ureticiler.slice(),
        sonDaraKg: tam.sonDaraKg,
        acikTartim: null,
        oneriler: [],
      };
    }
    if (tam.ureticiler.length > 1) {
      return {
        durum: "coklu",
        anahtar,
        plaka: tam.plaka,
        uretici: null,
        ureticiler: tam.ureticiler.slice(),
        sonDaraKg: tam.sonDaraKg,
        acikTartim: null,
        oneriler: [],
      };
    }
    if (tam.sonDaraKg !== null) {
      return {
        durum: "dara",
        anahtar,
        plaka: tam.plaka,
        uretici: null,
        ureticiler: [],
        sonDaraKg: tam.sonDaraKg,
        acikTartim: null,
        oneriler: [],
      };
    }
  }
  const oneriler = [];
  for (const kayit of harita.values()) {
    if (kayit.anahtar.startsWith(anahtar) || kayit.anahtar.includes(anahtar)) {
      oneriler.push({
        anahtar: kayit.anahtar,
        plaka: kayit.plaka,
        ureticiSayisi: kayit.ureticiler.length,
        ilkUretici: kayit.ureticiler[0] || null,
        sonDaraKg: kayit.sonDaraKg,
        acikTartim: kayit.acikTartim,
      });
    }
  }
  oneriler.sort((a, b) => {
    const aBas = a.anahtar.startsWith(anahtar) ? 0 : 1;
    const bBas = b.anahtar.startsWith(anahtar) ? 0 : 1;
    return aBas - bBas || a.plaka.localeCompare(b.plaka, "tr");
  });
  return {
    durum: "yeni",
    anahtar,
    plaka,
    uretici: null,
    ureticiler: [],
    sonDaraKg: null,
    acikTartim: null,
    oneriler: oneriler.slice(0, 6),
  };
}

/** Kayıtlı önceki dara ile yeni dara arasında >%15 veya >150 kg sapma varsa uyarı metni döner; olağansa "". */
export function daraFarkUyarisi(yeniDara, oncekiDara) {
  const y = sayiOku(yeniDara);
  const o = sayiOku(oncekiDara);
  if (y === null || o === null || !(y > 0) || !(o > 0)) {
    return "";
  }
  const fark = yuvarla2(y - o);
  const mutlak = Math.abs(fark);
  const oran = mutlak / o;
  if (oran <= 0.15 && mutlak <= 150) {
    return "";
  }
  const bicim = (n) => Number(n).toLocaleString("tr-TR", { maximumFractionDigits: 1 });
  const isaret = fark > 0 ? "+" : "−";
  return "Önceki dara " + bicim(o) + " kg idi (fark " + isaret + bicim(mutlak) + " kg); araçta yük ya da ekipman kalmış olabilir.";
}

/**
 * "[Başka üretici / Değiştir]" geçişi (saf): önceki üretici bağını ve adını kesin olarak siler,
 * aracın bilinen son dara önerisini korur.
 */
export function baskaUreticiSecimi(mevcut) {
  const ham = mevcut && mevcut.sonDaraKg !== null && mevcut.sonDaraKg !== undefined ? Number(mevcut.sonDaraKg) : NaN;
  const oncekiDara = Number.isFinite(ham) && ham > 0 ? yuvarla2(ham) : null;
  return {
    ureticiId: null,
    ad: "",
    koy: "",
    sonDaraKg: oncekiDara,
    degistirildi: true,
  };
}

/**
 * Net zeytin kilosu hesabı (saf):
 * - dara varsa: net = brüt - dara (kesin)
 * - ara varsa (dara henüz yoksa): geçici net = brüt - ara
 * - tahminiDara varsa (dara/ara yoksa): geçici net = brüt - tahminiDara
 * - hiçbiri yoksa: geçici net = brüt
 */
export function netKiloHesapla({ brut, dara = null, ara = null, tahminiDara = null }) {
  const b = sayiOku(brut);
  if (b === null || b < 1 || b > MAX_KG) {
    return { hata: "Brüt kilo 1 ile 200.000 kg arasında olmalı." };
  }
  const d = dara === null || dara === undefined || dara === "" ? null : sayiOku(dara);
  if (dara !== null && dara !== undefined && dara !== "" && (d === null || d < 0 || d >= b)) {
    return { hata: "Dara 0 ile brüt kilo arasında olmalı." };
  }
  const a = ara === null || ara === undefined || ara === "" ? null : sayiOku(ara);
  if (ara !== null && ara !== undefined && ara !== "" && (a === null || a < 0 || a >= b)) {
    return { hata: "Ara tartım 0 ile brüt kilo arasında olmalı." };
  }
  const t = tahminiDara === null || tahminiDara === undefined || tahminiDara === "" ? null : sayiOku(tahminiDara);
  if (tahminiDara !== null && tahminiDara !== undefined && tahminiDara !== "" && (t === null || t < 0 || t >= b)) {
    return { hata: "Boş araç kilosu (yaklaşık) 0 ile brüt kilo arasında olmalı." };
  }
  let net;
  let gecici = true;
  if (d !== null) {
    net = yuvarla2(b - d);
    gecici = false;
  } else if (a !== null) {
    net = yuvarla2(b - a);
  } else if (t !== null) {
    net = yuvarla2(b - t);
  } else {
    net = yuvarla2(b);
  }
  if (net < 1 || net > 100000) {
    return { hata: "Net zeytin kilosu 1 ile 100.000 kg arasında olmalı." };
  }
  return { kg: net, brut: yuvarla2(b), ara: a === null ? null : yuvarla2(a), dara: d === null ? null : yuvarla2(d), gecici };
}

function birimDonustur(deger, birim) {
  if (birim === "T") {
    return deger * 1000;
  }
  if (birim === "G") {
    return deger / 1000;
  }
  return deger;
}

/**
 * Ham RS-232 / ASCII kantar satırını ayrıştırır.
 * Varsayılan modda "ST,GS,+00014520 kg", "US,GS,+00014490 kg", "  3420", "-12,5 kg" satırlarını okur.
 * Özel regex verilmişse ilk yakalama grubu (yoksa eşleşmenin tamamı) kilo sayısı olarak okunur.
 * Dönüş: { kg, stable, negative } ya da anlaşılamayan / aşırı yük / hata satırında null.
 */
export function kantarSatirAyristir(satir, ayar = null) {
  if (typeof satir !== "string") {
    return null;
  }
  const temiz = satir.replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  if (!temiz || temiz.length > MAX_SATIR) {
    return null;
  }
  const ust = temiz.toUpperCase();
  if (/\b(OL|OVER|ERR|ERROR)\b/.test(ust)) {
    return null;
  }
  let stable = null;
  if (/(^|[\s,])(ST|S S)([\s,]|$)/.test(ust)) {
    stable = true;
  }
  if (/(^|[\s,])(US|S D|MO|MOT)([\s,]|$)/.test(ust)) {
    stable = false;
  }
  const regexMetni = ayar && typeof ayar.regex === "string" ? ayar.regex.trim() : "";
  if (regexMetni) {
    const derlenen = regexDerle(regexMetni);
    if (derlenen.hata || !derlenen.regex) {
      return null;
    }
    const m = derlenen.regex.exec(temiz);
    if (!m) {
      return null;
    }
    const parca = m[1] !== undefined ? m[1] : m[0];
    const deger = hamSayi(parca);
    if (deger === null || Math.abs(deger) > MAX_KG) {
      return null;
    }
    const kg = Math.round(deger * 100) / 100;
    return { kg: Object.is(kg, -0) ? 0 : kg, stable, negative: kg < 0 };
  }
  const eslesmeler = [...ust.matchAll(/([+-])?\s*(\d{1,9}(?:[.,]\d{1,3})?)\s*(KG|K|G|T)?(?=[^0-9]|$)/g)];
  if (eslesmeler.length === 0) {
    return null;
  }
  const son = eslesmeler[eslesmeler.length - 1];
  const isaret = son[1] === "-" ? -1 : 1;
  const rakam = son[2].replace(",", ".");
  let deger = Number(rakam);
  if (!Number.isFinite(deger)) {
    return null;
  }
  deger = birimDonustur(deger, son[3]);
  deger = (Math.round(deger * 100) / 100) * isaret;
  if (Math.abs(deger) > MAX_KG) {
    return null;
  }
  return { kg: Object.is(deger, -0) ? 0 : deger, stable, negative: deger < 0 };
}

function bolucuDeseni(ayrac) {
  if (ayrac === "crlf") {
    return "\r\n";
  }
  if (ayrac === "cr") {
    return "\r";
  }
  if (ayrac === "lf") {
    return "\n";
  }
  if (ayrac && ayrac !== "auto") {
    return ayrac;
  }
  return /\r\n|\r|\n/;
}

/** Akış parçalarını yapılandırılan ayraçla satırlara böler; yarım satır bir sonraki parçaya kalır. */
export class SatirBolucu {
  constructor(ayrac = "auto") {
    this.ayrac = ayrac || "auto";
    this.tampon = "";
  }

  ayracAyarla(ayrac) {
    this.ayrac = ayrac || "auto";
  }

  push(parca) {
    this.tampon += parca;
    const bolum = this.tampon.split(bolucuDeseni(this.ayrac));
    this.tampon = bolum.pop() ?? "";
    if (this.tampon.length > MAX_SATIR * 4) {
      this.tampon = "";
    }
    return bolum.filter((s) => s.trim() !== "");
  }
}

/**
 * Aynı kilo değeri ardışık N kez geldiğinde (ve gösterge hareketli demiyorsa) okumayı kararlı/sabitler.
 * Ölçüm 0 veya negatifse kararlı sayılmaz (boş kantar / sıfırlama hatası).
 */
export class KararliOkuyucu {
  constructor(esik = 3) {
    this.esik = Math.max(1, Math.min(20, Number(esik) || 3));
    this.sonKg = null;
    this.sayac = 0;
  }

  esikAyarla(esik) {
    this.esik = Math.max(1, Math.min(20, Number(esik) || 3));
    this.sifirla();
  }

  sifirla() {
    this.sonKg = null;
    this.sayac = 0;
  }

  ekle(okuma) {
    if (!okuma || okuma.negative || !(okuma.kg > 0)) {
      this.sifirla();
      return { kg: okuma ? okuma.kg : 0, kararli: false, sayac: 0, esik: this.esik, stable: okuma ? okuma.stable : null };
    }
    if (okuma.stable === false) {
      this.sonKg = okuma.kg;
      this.sayac = 0;
      return { kg: okuma.kg, kararli: false, sayac: 0, esik: this.esik, stable: false };
    }
    if (this.sonKg !== null && Math.abs(this.sonKg - okuma.kg) <= 0.05) {
      this.sayac += 1;
    } else {
      this.sonKg = okuma.kg;
      this.sayac = 1;
    }
    const kararli = this.sayac >= this.esik;
    return { kg: okuma.kg, kararli, sayac: this.sayac, esik: this.esik, stable: okuma.stable };
  }
}

/** Tarayıcı Web Serial API'yi destekliyor mu (Chrome / Edge masaüstü, güvenli bağlam). */
export function serialSupported(nav = globalThis.navigator) {
  return Boolean(nav && typeof nav === "object" && "serial" in nav);
}

/** Genel Web Serial kantar okuyucu: kullanıcı tıklamasıyla port seçilir, okumalar onReading'e verilir. */
export class KantarOkuyucu {
  constructor({ nav = globalThis.navigator, ayar = VARSAYILAN_KANTAR_AYAR, onReading = () => {}, onState = () => {} } = {}) {
    this.nav = nav;
    this.ayar = kantarAyarTemizle(ayar);
    this.onReading = onReading;
    this.onState = onState;
    this.port = null;
    this.reader = null;
    this.calisiyor = false;
    this.son = null;
    this.kararli = new KararliOkuyucu(this.ayar.kararliEsik);
    this.bolucu = new SatirBolucu(this.ayar.ayrac);
  }

  supported() {
    return serialSupported(this.nav);
  }

  ayarUygula(yeniAyar) {
    this.ayar = kantarAyarTemizle(yeniAyar);
    this.kararli.esikAyarla(this.ayar.kararliEsik);
    this.bolucu.ayracAyarla(this.ayar.ayrac);
  }

  async connect(geciciAyar = null) {
    if (!this.supported()) {
      throw new Error("Bu tarayıcı kablo ile kantar bağlantısını desteklemiyor. Elle giriş yapın.");
    }
    if (geciciAyar) {
      this.ayarUygula(geciciAyar);
    }
    await this.disconnect();
    const port = await this.nav.serial.requestPort();
    await port.open({
      baudRate: this.ayar.baudRate,
      dataBits: this.ayar.dataBits,
      stopBits: this.ayar.stopBits,
      parity: this.ayar.parity,
    });
    this.port = port;
    this.calisiyor = true;
    this.kararli.sifirla();
    this.onState("bagli");
    void this.loop();
  }

  async loop() {
    const decoder = new TextDecoder("ascii");
    let hata = 0;
    while (this.calisiyor && this.port?.readable && hata < 5) {
      const reader = this.port.readable.getReader();
      this.reader = reader;
      try {
        let bitti = false;
        while (this.calisiyor && !bitti) {
          const parca = await reader.read();
          bitti = parca.done;
          if (!bitti) {
            this.receive(decoder.decode(parca.value, { stream: true }));
          }
        }
        this.calisiyor = false;
      } catch {
        hata += 1;
      } finally {
        reader.releaseLock();
        this.reader = null;
      }
    }
    const koptu = this.calisiyor;
    this.calisiyor = false;
    if (koptu) {
      this.onState("koptu");
    }
  }

  receive(metin) {
    for (const satir of this.bolucu.push(metin)) {
      const okuma = kantarSatirAyristir(satir, this.ayar);
      if (!okuma) {
        continue;
      }
      const durum = this.kararli.ekle(okuma);
      const birlesik = { ...okuma, ...durum, satir };
      this.son = birlesik;
      this.onReading(birlesik);
    }
  }

  async disconnect() {
    this.calisiyor = false;
    try {
      await this.reader?.cancel();
    } catch {
      // Okuyucu zaten kapanmış olabilir.
    }
    try {
      await this.port?.close();
    } catch {
      // Port zaten kapalı.
    }
    this.port = null;
    this.son = null;
    this.kararli.sifirla();
    this.onState("kapali");
  }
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
