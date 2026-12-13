// YD11 (K3 + S1) — Cihazdan cihaza uçtan uca şifreli fabrika anahtarı aktarımı.
// Saf WebCrypto: ağ, DOM ve harici kütüphane yoktur (tarayıcı ve Node testleri aynı kodu çalıştırır).
// S1 güvenliği: davet bağlantısındaki 32 baytlık gizli parça (#d=<belirteç>.<gizli>) sunucuya HİÇ gitmez;
// HKDF tuzudur (salt). Sunucu açık anahtarları değiştirse bile aktarım anahtarını türetemez.
import { SIR_BAYT, b64u, iz, unb64u } from "./anahtar.js";

export const AKTARIM_SURUM = "1";
export const PARCA_BAYT = 32;
const PARCA_DESENI = /^[A-Za-z0-9_-]{43}$/;
const ACIK_DESENI = /^[A-Za-z0-9_-]{87}$/;
const enc = new TextEncoder();

/** S1: sunucuya hiç gitmeyen 32 baytlık rastgele davet gizli parçası (43 karakter b64u). */
export function yeniGizliParca() {
  return b64u(crypto.getRandomValues(new Uint8Array(PARCA_BAYT)));
}

/** Davet bağlantısı: <taban>/kur/#d=<belirteç>.<gizli>. # parçası sunucuya gitmez. */
export function davetBaglantisi(taban, belirtec, gizli) {
  const kok = String(taban || "").replace(/\/+$/, "");
  return kok + "/kur/#d=" + belirtec + "." + gizli;
}

/**
 * Bağlantıdan, #d= parçasından ya da doğrudan "<belirteç>.<gizli>" metninden iki 32 baytlık parçayı okur.
 * Geçersizse null.
 */
export function davetParcala(metin) {
  if (typeof metin !== "string") {
    return null;
  }
  let ham = metin.trim();
  const isaret = ham.indexOf("#");
  if (isaret !== -1) {
    ham = ham.slice(isaret + 1);
  }
  if (ham.startsWith("d=")) {
    ham = ham.slice(2);
  } else {
    const esit = /(?:^|&)d=([^&]+)/.exec(ham);
    if (esit) {
      ham = esit[1];
    }
  }
  const parcalar = ham.split(".");
  if (parcalar.length !== 2) {
    return null;
  }
  const [belirtec, gizli] = parcalar;
  if (!PARCA_DESENI.test(belirtec) || !PARCA_DESENI.test(gizli)) {
    return null;
  }
  return { belirtec, gizli };
}

/** Dışa aktarılamaz geçici ECDH P-256 anahtar çifti üretir; açık anahtar 65 bayt ham b64u (87 krk). */
export async function ecdhAnahtarUret() {
  const cift = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"]);
  const ham = new Uint8Array(await crypto.subtle.exportKey("raw", cift.publicKey));
  return { gizli: cift.privateKey, acik: b64u(ham) };
}

async function acikAnahtarAl(acikB64u) {
  if (typeof acikB64u !== "string" || !ACIK_DESENI.test(acikB64u)) {
    throw new Error("ACIK_ANAHTAR_GECERSIZ");
  }
  const bayt = unb64u(acikB64u);
  if (bayt.length !== 65 || bayt[0] !== 0x04) {
    throw new Error("ACIK_ANAHTAR_GECERSIZ");
  }
  return crypto.subtle.importKey("raw", bayt, { name: "ECDH", namedCurve: "P-256" }, false, []);
}

/**
 * K3 eşleşme kodu (SAS): iki açık anahtarın SHA-256 özetinden 4 hane, "47 · 19" biçiminde.
 * İki cihaz aynı açık anahtar çiftini gördüğünde birebir aynı kodu üretir.
 */
export async function eslesmeKodu(patronAcik, cihazAcik) {
  const girdi = enc.encode("zeytin-sira-eslesme|" + patronAcik + "|" + cihazAcik);
  const ozet = new Uint8Array(await crypto.subtle.digest("SHA-256", girdi));
  const sayi = (((ozet[0] << 24) | (ozet[1] << 16) | (ozet[2] << 8) | ozet[3]) >>> 0) % 10000;
  const metin = String(sayi).padStart(4, "0");
  return metin.slice(0, 2) + " · " + metin.slice(2, 4);
}

function hkdfBilgi(kisaAd, davetId, patronAcik, cihazAcik) {
  return enc.encode("zeytin-sira/eslesme/" + kisaAd + "/" + davetId + "|" + patronAcik + "|" + cihazAcik);
}

function paketEkVeri(kisaAd, davetId, patronAcik, cihazAcik) {
  return enc.encode("zeytin-sira-anahtar|" + kisaAd + "|" + davetId + "|" + patronAcik + "|" + cihazAcik);
}

async function aktarimAnahtari(kendiGizli, karsiAcikB64u, baglam) {
  if (!baglam || !PARCA_DESENI.test(String(baglam.gizliParca || ""))) {
    throw new Error("GIZLI_PARCA_GECERSIZ");
  }
  const tuz = unb64u(baglam.gizliParca);
  if (tuz.length !== PARCA_BAYT) {
    throw new Error("GIZLI_PARCA_GECERSIZ");
  }
  const karsiKey = await acikAnahtarAl(karsiAcikB64u);
  const ortak = await crypto.subtle.deriveBits({ name: "ECDH", public: karsiKey }, kendiGizli, 256);
  const hkdfKey = await crypto.subtle.importKey("raw", ortak, "HKDF", false, ["deriveKey"]);
  const info = hkdfBilgi(baglam.kisaAd, baglam.davetId, baglam.patronAcik, baglam.cihazAcik);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: tuz, info },
    hkdfKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

/**
 * Patron tarayıcısı: 20 baytlık fabrika sırrını ECDH + HKDF(salt=gizliParca) + AES-GCM-256 ile şifreler.
 * Dönen biçim: "1." + b64u(iv(12) || şifreli(20) || etiket(16)).
 */
export async function anahtarPaketle(patronGizli, cihazAcik, sir, baglam) {
  if (!(sir instanceof Uint8Array) || sir.length !== SIR_BAYT) {
    throw new Error("FABRIKA_SIR_GECERSIZ");
  }
  const tam = { ...baglam, cihazAcik };
  const anahtar = await aktarimAnahtari(patronGizli, cihazAcik, tam);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const aad = paketEkVeri(tam.kisaAd, tam.davetId, tam.patronAcik, cihazAcik);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: aad }, anahtar, sir));
  const birlesik = new Uint8Array(iv.length + ct.length);
  birlesik.set(iv, 0);
  birlesik.set(ct, iv.length);
  return AKTARIM_SURUM + "." + b64u(birlesik);
}

/**
 * Yeni cihaz: şifreli fabrika anahtarını çözer; beklenenIz verilmişse iz(sir, kisaAd) ile doğrular.
 * Gizli parça, açık anahtar, davetId, kisaAd ya da iz uyuşmazsa null döner.
 */
export async function anahtarPaketiAc(cihazGizli, patronAcik, sifreliMetin, baglam) {
  if (typeof sifreliMetin !== "string" || !sifreliMetin.startsWith(AKTARIM_SURUM + ".")) {
    return null;
  }
  try {
    const birlesik = unb64u(sifreliMetin.slice(2));
    if (birlesik.length < 12 + SIR_BAYT + 16) {
      return null;
    }
    const iv = birlesik.slice(0, 12);
    const ct = birlesik.slice(12);
    const tam = { ...baglam, patronAcik };
    const anahtar = await aktarimAnahtari(cihazGizli, patronAcik, tam);
    const aad = paketEkVeri(tam.kisaAd, tam.davetId, patronAcik, tam.cihazAcik);
    const duz = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData: aad }, anahtar, ct));
    if (duz.length !== SIR_BAYT) {
      return null;
    }
    if (baglam.beklenenIz) {
      const hesapIz = await iz(duz, baglam.kisaAd);
      if (hesapIz !== baglam.beklenenIz) {
        return null;
      }
    }
    return duz;
  } catch {
    return null;
  }
}

/** K4 hoş geldin ekranının 3 adım metni (saf; DOM ve testlerde ortak). */
export function kurAdimMetinleri(bilgi) {
  const fabrika = bilgi && bilgi.fabrikaAd ? String(bilgi.fabrikaAd) : "Fabrika";
  const ad = bilgi && bilgi.cihazAd ? String(bilgi.cihazAd) : "Cihaz";
  const kod = bilgi && bilgi.kod ? String(bilgi.kod) : "–";
  return {
    adim1: "Davet okundu: " + fabrika + " · " + ad,
    adim2: "Eşleşme kodu " + kod + ". Patronun onayı bekleniyor…",
    adim3: "Kurulum tamam. Ana ekrana ekle.",
  };
}
