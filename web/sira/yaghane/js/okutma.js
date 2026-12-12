// YD3 — Etiket okutma (tarayıcı parçaları): büyük 4 haneli kod kutusu (her zaman görünür; kirli etiket ve klavye gibi
// yazan USB barkod okuyucu için), Android Chrome BarcodeDetector ile kamera, ekranı açık tutma (Wake Lock), ses ve
// titreşim. Okunan metin yalnız çağırana verilir; sunucuya gönderilmez. Çözüm (# parçasının atılması dahil)
// okutmaHesap.js → okutulanCoz'da yapılır.
import { dugme, el } from "./ortak.js";

const KOD_BEKLE_MS = 400;
const KAMERA_ARALIK_MS = 250;

/**
 * Büyük okutma kutusu. Enter (USB okuyucu satır sonu dahil) ya da 4 hane yazılıp kısa bir duraksama okutmayı başlatır.
 * secenek: { etiket, ipucu, okut(metin) }. Dönen: { kutu, giris, odakla() }.
 */
export function okutmaKutusu(secenek) {
  const kutu = el("form", "okutma-kutu");
  kutu.noValidate = true;
  const etiket = el("label", "okutma-etiket", secenek.etiket || "Etiketi okut ya da 4 haneli kodu yaz");
  const giris = el("input", "okutma-giris");
  giris.id = "okutma-" + Math.random().toString(36).slice(2, 8);
  etiket.htmlFor = giris.id;
  giris.autocomplete = "off";
  giris.spellcheck = false;
  giris.setAttribute("autocapitalize", "off");
  giris.inputMode = secenek.sayisal ? "numeric" : "text";
  giris.placeholder = secenek.ipucu || "Kod";
  let zaman = null;
  const gonder = () => {
    if (zaman) {
      clearTimeout(zaman);
      zaman = null;
    }
    const metin = giris.value;
    giris.value = "";
    if (metin.trim() !== "") {
      secenek.okut(metin);
    }
  };
  kutu.addEventListener("submit", (olay) => {
    olay.preventDefault();
    gonder();
  });
  giris.addEventListener("input", () => {
    if (zaman) {
      clearTimeout(zaman);
      zaman = null;
    }
    // Elle yazılan 4 hane: kısa bir duraksamadan sonra okutulur (okuyucunun uzun linki bu sürede bitmiş olur).
    if (/^[0-9]{4}$/.test(giris.value.trim())) {
      zaman = setTimeout(gonder, KOD_BEKLE_MS);
    }
  });
  const tamam = el("button", "ana okutma-tamam", "Bul");
  tamam.type = "submit";
  kutu.append(etiket, giris, tamam);
  return {
    kutu,
    giris,
    odakla() {
      try {
        giris.focus({ preventScroll: true });
      } catch {
        // odak verilemedi
      }
    },
  };
}

/** Bu tarayıcıda kamerayla QR okunabilir mi (BarcodeDetector + getUserMedia). Kamera izni ayrıca sorulur. */
export function kameraVarMi() {
  return typeof window !== "undefined" &&
    "BarcodeDetector" in window &&
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices) &&
    typeof navigator.mediaDevices.getUserMedia === "function";
}

async function qrDestekli() {
  try {
    const bicimler = await window.BarcodeDetector.getSupportedFormats();
    return Array.isArray(bicimler) && bicimler.includes("qr_code");
  } catch {
    return false;
  }
}

/**
 * Kamera okuyucusu. Destek yoksa null döner (kod kutusu yeter). Dönen düğme kamerayı açar; ilk QR okununca kamera
 * kapanır ve okut(metin) çağrılır. İzin yoksa ya da açılamazsa hata(metin) çağrılır; kod kutusu çalışmaya devam eder.
 */
export function kameraDugmesi(okut, hata) {
  if (!kameraVarMi()) {
    return null;
  }
  const kap = el("div", "kamera-kap");
  const video = el("video", "kamera-goruntu gizli");
  video.muted = true;
  video.setAttribute("playsinline", "");
  let akis = null;
  let zaman = null;
  const kapat = () => {
    if (zaman) {
      clearTimeout(zaman);
      zaman = null;
    }
    if (akis) {
      for (const iz of akis.getTracks()) {
        iz.stop();
      }
      akis = null;
    }
    video.srcObject = null;
    video.classList.add("gizli");
    ac.textContent = "📷 Kamerayla okut";
  };
  const ac = dugme("📷 Kamerayla okut", "okutma-kamera", async () => {
    if (akis) {
      kapat();
      return;
    }
    if (!(await qrDestekli())) {
      hata("Bu tarayıcı QR okuyamıyor; kodu kutuya yaz.");
      return;
    }
    try {
      akis = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
    } catch {
      akis = null;
      hata("Kamera açılamadı (izin verilmedi ya da kamera yok); kodu kutuya yaz.");
      return;
    }
    const algilayici = new window.BarcodeDetector({ formats: ["qr_code"] });
    video.srcObject = akis;
    video.classList.remove("gizli");
    ac.textContent = "Kamerayı kapat";
    try {
      await video.play();
    } catch {
      // otomatik oynatma reddedildi; kare yine okunabilir
    }
    const dongu = async () => {
      if (!akis) {
        return;
      }
      let bulunan = null;
      try {
        const sonuc = await algilayici.detect(video);
        bulunan = sonuc && sonuc[0] ? sonuc[0].rawValue : null;
      } catch {
        bulunan = null;
      }
      if (bulunan) {
        kapat();
        okut(bulunan);
        return;
      }
      zaman = setTimeout(dongu, KAMERA_ARALIK_MS);
    };
    dongu();
  });
  kap.append(ac, video);
  return { kap, kapat };
}

/** Ekranı açık tutar (Wake Lock). Desteklenmezse ya da izin verilmezse sessizce geçer; sekme dönünce yeniden alır. */
export function ekranUyanik() {
  const durum = { kilit: null, istendi: false };
  const al = async () => {
    if (!durum.istendi || durum.kilit || typeof navigator === "undefined" || !navigator.wakeLock) {
      return;
    }
    if (document.visibilityState && document.visibilityState !== "visible") {
      return;
    }
    try {
      const kilit = await navigator.wakeLock.request("screen");
      durum.kilit = kilit;
      kilit.addEventListener("release", () => {
        if (durum.kilit === kilit) {
          durum.kilit = null;
        }
      });
    } catch {
      durum.kilit = null;
    }
  };
  document.addEventListener("visibilitychange", al);
  return {
    ac() {
      durum.istendi = true;
      al();
    },
    birak() {
      durum.istendi = false;
      if (durum.kilit) {
        durum.kilit.release().catch(() => {});
        durum.kilit = null;
      }
    },
  };
}

/** Kısa ses + titreşim. tur: "tamam" (iki yükselen ton) ya da "uyari" (tek pes ton). Desteklenmezse sessiz. */
export function haberVer(tur) {
  try {
    if (navigator.vibrate) {
      navigator.vibrate(tur === "tamam" ? [120] : [80, 60, 80]);
    }
  } catch {
    // titreşim yok
  }
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) {
      return;
    }
    const ctx = haberVer.ctx || (haberVer.ctx = new Ctx());
    const t = ctx.currentTime;
    const tonlar = tur === "tamam" ? [[0, 660], [0.12, 990]] : [[0, 330]];
    for (const [gecikme, frekans] of tonlar) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = frekans;
      g.gain.setValueAtTime(0.2, t + gecikme);
      g.gain.exponentialRampToValueAtTime(0.001, t + gecikme + 0.25);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(t + gecikme);
      o.stop(t + gecikme + 0.26);
    }
  } catch {
    // ses yok
  }
}
