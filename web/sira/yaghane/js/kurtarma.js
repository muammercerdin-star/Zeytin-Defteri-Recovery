// YD11 (K6 + S4) — Kurtarma kartı (tarayıcıda tek sayfalık baskı; sunucuya parola/anahtar HİÇ gitmez)
// ve S4 "Kurtarma kartını okut" (YD3 okutma modülüyle QR/parola okut → parolaOku → iz doğrula → kaydet).
import { parolaOku, parolaYaz } from "./anahtar.js";
import { qrTuvali } from "./fis.js";
import { kameraDugmesi, okutmaKutusu } from "./okutma.js";
import { api, dugme, el, parolaKaydet } from "./ortak.js";

export const KURTARMA_UYARI =
  "Kasada saklayın. Bu kart kaybolur ve bütün cihazlar sıfırlanırsa isimler geri getirilemez.";

function tarihMetni(zaman) {
  const d = new Date(Number(zaman || Date.now()));
  try {
    return d.toLocaleDateString("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Istanbul" });
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

/**
 * K6 + S4: Kurtarma kartının saf içeriği (testlerde ve baskıda ortak).
 * QR metni ham parolaYaz biçimidir (URL değil).
 */
export function kurtarmaKartiVerisi({ fabrikaAd, sir, parola, zaman }) {
  const temizParola = sir ? parolaYaz(sir) : String(parola || "").trim();
  return {
    fabrikaAd: String(fabrikaAd || "Yağhane").trim(),
    tarih: tarihMetni(zaman),
    parola: temizParola,
    qrMetin: temizParola,
    uyari: KURTARMA_UYARI,
  };
}

function a4SayfaKuraliKur() {
  try {
    if (!a4SayfaKuraliKur.sayfa) {
      a4SayfaKuraliKur.sayfa = new CSSStyleSheet();
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, a4SayfaKuraliKur.sayfa];
    }
    a4SayfaKuraliKur.sayfa.replaceSync("@media print { @page { size: A4; margin: 12mm; } }");
  } catch {
    // eski tarayıcı varsayılan sayfa boyunu kullanır
  }
}

/** Kartın DOM içeriğini kurar (hem sayfa içi önizleme hem #fis-alan baskısı için). */
export function kurtarmaKartiDom(veri) {
  const kap = el("div", "kurtarma-kart-onizleme");
  kap.append(el("h3", null, veri.fabrikaAd + " · Kurtarma Kartı"));
  kap.append(el("p", "not", "Oluşturulma tarihi: " + veri.tarih));
  const qr = qrTuvali(veri.qrMetin);
  qr.className = "kurtarma-kart-qr";
  qr.setAttribute("aria-label", "Fabrika anahtarı kurtarma QR kodu");
  kap.append(qr);
  kap.append(el("p", "not", "Anahtar parolası (elle giriş için):"));
  const p = el("p", "kurtarma-kart-parola", veri.parola);
  kap.append(p);
  kap.append(el("p", "kurtarma-kart-uyari", veri.uyari));
  return kap;
}

/** Tek sayfalık A4 kurtarma kartını #fis-alan üzerinden yazdırır; sonrasında DOM temizlenir. */
export function kurtarmaKartiYazdir(veri) {
  let alan = document.getElementById("fis-alan");
  if (!alan) {
    alan = el("div", "fis-alan");
    alan.id = "fis-alan";
    document.body.append(alan);
  }
  alan.textContent = "";
  alan.classList.remove("etiket", "rapor-a4");
  alan.classList.add("a4", "kurtarma-baski");
  const baslik = el("h1", null, veri.fabrikaAd + " — Fabrika Anahtarı Kurtarma Kartı");
  const tarih = el("p", null, "Tarih: " + veri.tarih);
  const qr = qrTuvali(veri.qrMetin);
  qr.className = "kurtarma-kart-qr";
  qr.setAttribute("aria-label", "Fabrika anahtarı kurtarma QR kodu");
  const parolaEtiket = el("p", null, "Anahtar parolası:");
  const parola = el("p", "kurtarma-kart-parola", veri.parola);
  const uyari = el("p", "kurtarma-kart-uyari", veri.uyari);
  alan.append(baslik, tarih, qr, parolaEtiket, parola, uyari);
  a4SayfaKuraliKur();
  const temizle = () => {
    alan.textContent = "";
    alan.classList.remove("a4", "kurtarma-baski");
    window.removeEventListener("afterprint", temizle);
  };
  window.addEventListener("afterprint", temizle);
  window.print();
}

/**
 * Fabrika anahtarı kartına "Kurtarma kartı" düğmesini ve önizleme/yazdır/"Kartı aldım" akışını ekler.
 * Yalnız bu cihazda geçerli fabrika anahtarı varken ve yönetim yetkisi olan normal oturumda gösterilir.
 */
export function kurtarmaKartiBolumuEkle(kap, secenek) {
  const { fabrikaAd, parola, kartAlindi, gocVar, onAlindi, mesajGoster } = secenek;
  const sir = parolaOku(parola);
  if (!sir) {
    return;
  }
  const sarmal = el("div", "kurtarma-bolum");
  const onizleme = el("div", "gizli");
  let acik = false;
  const goster = () => {
    acik = !acik;
    onizleme.classList.toggle("gizli", !acik);
    if (!acik) {
      onizleme.textContent = "";
      return;
    }
    onizleme.textContent = "";
    const veri = kurtarmaKartiVerisi({ fabrikaAd, sir, zaman: Date.now() });
    onizleme.append(kurtarmaKartiDom(veri));
    const dugmeler = el("div", "dugmeler");
    dugmeler.append(dugme("Yazdır (tek sayfa)", "ana", () => kurtarmaKartiYazdir(veri)));
    if (gocVar && !kartAlindi) {
      const aldim = dugme("Kartı aldım", "", async () => {
        aldim.disabled = true;
        const r = await api("/api/yaghane/kurtarma-karti", "POST", {}).catch(() => null);
        aldim.disabled = false;
        if (!r || r.status !== 200) {
          mesajGoster((r && r.body && r.body.mesaj) || "Kurtarma kartı onayı kaydedilemedi.", "hata");
          return;
        }
        mesajGoster("Kurtarma kartı alındı olarak işaretlendi.");
        if (onAlindi) {
          await onAlindi();
        }
      });
      dugmeler.append(aldim);
    } else if (kartAlindi) {
      dugmeler.append(el("span", "not", "Kurtarma kartı alındı."));
    }
    onizleme.append(dugmeler);
  };
  const acDugme = dugme("Kurtarma kartı", "", goster);
  acDugme.id = "kurtarma-karti-dugme";
  const satir = el("div", "dugmeler");
  satir.append(acDugme);
  sarmal.append(satir, onizleme);
  kap.append(sarmal);
}

/**
 * S4: Fabrika anahtarı sayfasında "Kurtarma kartını okut" düğmesi.
 * YD3 okutma modülüyle QR ya da parola metnini okur → parolaOku → iz doğrula → zs_anahtar_<kisaAd> kaydet.
 */
export function kurtarmaKartiOkutEkle(kap, secenek) {
  const { d, kisaAd, sunucuIzi, onKaydedildi, mesajGoster } = secenek;
  if (!sunucuIzi) {
    return;
  }
  const sarmal = el("div", "kurtarma-okut-sarmal");
  const panel = el("div", "kurtarma-okut-kutu gizli");
  let kamera = null;
  const kapat = () => {
    if (kamera) {
      kamera.kapat();
      kamera = null;
    }
    panel.classList.add("gizli");
    panel.textContent = "";
  };
  const isle = async (metin) => {
    const hata = await parolaKaydet(d, kisaAd, sunucuIzi, metin);
    if (hata) {
      mesajGoster(hata, "hata");
      return;
    }
    kapat();
    mesajGoster("Kurtarma kartı doğrulandı ve anahtar bu cihaza kaydedildi.");
    if (onKaydedildi) {
      await onKaydedildi();
    }
  };
  const dugmeSatir = el("div", "dugmeler");
  const okutDugme = dugme("Kurtarma kartını okut", "", () => {
    if (!panel.classList.contains("gizli")) {
      kapat();
      return;
    }
    panel.textContent = "";
    panel.classList.remove("gizli");
    panel.append(el("p", "not", "Kurtarma kartındaki QR kodu kamerayla okutun ya da parolayı yapıştırın:"));
    kamera = kameraDugmesi(
      (metin) => isle(metin),
      (hata) => mesajGoster(hata, "hata")
    );
    if (kamera) {
      panel.append(kamera.kap);
    }
    const kutu = okutmaKutusu({
      etiket: "Kurtarma kartı parolası",
      ipucu: "ABCD-EFGH-…",
      okut: (metin) => isle(metin),
    });
    const tamam = kutu.kutu.querySelector("button[type=submit]");
    if (tamam) {
      tamam.textContent = "Doğrula ve kaydet";
    }
    panel.append(kutu.kutu);
    kutu.odakla();
  });
  okutDugme.id = "kurtarma-kart-okut-dugme";
  dugmeSatir.append(okutDugme);
  sarmal.append(dugmeSatir, panel);
  kap.append(sarmal);
}
