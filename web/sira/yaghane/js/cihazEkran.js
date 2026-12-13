// YD11 (K4 + S2 + S3 + K7) — Cihaz oturumu yönlendirmesi, iptal temizliği ve anahtar uyuşmazlığı kilidi.
// S2 kuralı: yerel anahtar (zs_anahtar_*) YALNIZ sunucu 401 + hata: "CIHAZ_IPTAL" döndüğünde silinir.
// Diğer 401'lerde, ağ hatalarında ve 5xx cevaplarında yerel anahtar ASLA silinmez.

export const ANAHTAR_UYUSMAZ_MESAJ = "Bu cihazın anahtarı eski. Patrondan yeniden eşleme isteyin.";
export const CIHAZ_ROLLER = ["ofis", "kantar", "havuz", "dolum", "tv"];
export const CIHAZ_ROL_ADLARI = {
  ofis: "Ofis",
  kantar: "Kantar",
  havuz: "Havuz",
  dolum: "Dolum",
  tv: "TV",
};

const CIHAZ_ANAHTAR_ONEK = "zs_anahtar_";
const CIHAZ_ISARET_ANAHTARLARI = ["zs_cihaz_kurulu", "zs_cihaz_kisa_ad", "zs_cihaz_rol"];

/** K4: cihaz rolüne göre açılacak ekran adresi. */
export function cihazHedefi(rol) {
  if (rol === "ofis") {
    return "/yaghane/ofis.html";
  }
  if (rol === "kantar") {
    return "/yaghane/ofis.html?gorunum=yeni#kantar";
  }
  if (rol === "havuz" || rol === "dolum") {
    return "/yaghane/havuzcu.html";
  }
  if (rol === "tv") {
    return "/yaghane/tv.html";
  }
  return "/yaghane/";
}

/** Bu sayfa verilen cihaz rolüne uygun mu. sayfa: "ofis" | "havuzcu" | "tv". */
export function cihazSayfaUygunMu(cihazRol, sayfa) {
  if (cihazRol === "ofis" || cihazRol === "kantar") {
    return sayfa === "ofis";
  }
  if (cihazRol === "havuz" || cihazRol === "dolum") {
    return sayfa === "havuzcu";
  }
  if (cihazRol === "tv") {
    return sayfa === "tv";
  }
  return false;
}

/** S2: sunucu cevabı açık cihaz iptali mi (yalnız HTTP 401 + hata === "CIHAZ_IPTAL"). */
export function cihazIptalCevabiMi(status, body) {
  return Number(status) === 401 && Boolean(body && body.hata === "CIHAZ_IPTAL");
}

/**
 * S2: Yalnız 401 CIHAZ_IPTAL cevabında çağrılır. Yerel fabrika anahtarlarını (zs_anahtar_*) ve cihaz
 * işaretlerini siler, hoş geldin ekranına (/kur/?iptal=1) döner. Başka 401/5xx/ağ hatasında çağrılmaz.
 */
export function cihazIptalTemizle(d, yonlendir) {
  const silinecek = [];
  if (d && typeof d.length === "number" && typeof d.key === "function") {
    for (let i = 0; i < d.length; i++) {
      const k = d.key(i);
      if (k && (k.startsWith(CIHAZ_ANAHTAR_ONEK) || CIHAZ_ISARET_ANAHTARLARI.includes(k))) {
        silinecek.push(k);
      }
    }
    for (const k of silinecek) {
      d.removeItem(k);
    }
  }
  if (typeof yonlendir === "function") {
    yonlendir("/kur/?iptal=1");
  } else if (typeof window !== "undefined" && window.location) {
    window.location.replace("/kur/?iptal=1");
  }
  return silinecek;
}

/**
 * S2: Her API cevabında ortak.js çağırır. Yalnız 401 + CIHAZ_IPTAL ise anahtarı silip /kur/?iptal=1'e döner;
 * öteki 401'lerde, 5xx'lerde ve ağ hatalarında hiçbir şeye dokunmaz ve false döner.
 */
export function apiCihazIptalDenetle(status, body, d, yonlendir) {
  if (!cihazIptalCevabiMi(status, body)) {
    return false;
  }
  cihazIptalTemizle(d, yonlendir);
  return true;
}

function cihazStilYukle() {
  if (typeof document === "undefined" || !document.head) {
    return;
  }
  if (document.querySelector('link[href="/yaghane/cihaz.css"]')) {
    return;
  }
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = "/yaghane/cihaz.css";
  document.head.append(link);
}

/** Cihaz oturumunu bu sayfaya uygular: sınıfları koyar, yanlış sayfadaysa doğru ekrana yönlendirir. */
export function cihazOturumuUygula(veri, sayfa, d) {
  const cihaz = veri && veri.cihaz;
  const kok = typeof document !== "undefined" ? document.documentElement : null;
  if (!cihaz || !cihaz.rol) {
    if (kok) {
      kok.classList.remove("cihaz-oturumu", "cihaz-rol-ofis", "cihaz-rol-kantar", "cihaz-rol-havuz", "cihaz-rol-dolum", "cihaz-rol-tv");
    }
    return null;
  }
  cihazStilYukle();
  if (d) {
    d.setItem("zs_cihaz_kurulu", "1");
    d.setItem("zs_cihaz_rol", String(cihaz.rol));
    if (veri.yaghane && veri.yaghane.kisa_ad) {
      d.setItem("zs_cihaz_kisa_ad", String(veri.yaghane.kisa_ad));
    }
  }
  if (kok) {
    kok.classList.add("cihaz-oturumu", "cihaz-rol-" + cihaz.rol);
  }
  if (sayfa && !cihazSayfaUygunMu(cihaz.rol, sayfa) && typeof window !== "undefined" && window.location) {
    window.location.replace(cihazHedefi(cihaz.rol));
  }
  return cihaz;
}

/** K7: 409 ANAHTAR_UYUSMAZ cevabında sabit uyarı şeridi gösterir ve yazım kilidini işaretler. */
export function anahtarUyusmazGoster(mesaj) {
  const metin = mesaj || ANAHTAR_UYUSMAZ_MESAJ;
  if (typeof document === "undefined") {
    return metin;
  }
  cihazStilYukle();
  document.documentElement.dataset.anahtarUyusmaz = "1";
  let serit = document.getElementById("anahtar-uyusmaz-serit");
  if (!serit) {
    serit = document.createElement("div");
    serit.className = "anahtar-uyusmaz-serit";
    serit.textContent = metin;
    serit.id = "anahtar-uyusmaz-serit";
    serit.setAttribute("role", "alert");
    const ana = document.querySelector("main") || document.body;
    ana.prepend(serit);
  } else {
    serit.textContent = metin;
    serit.classList.remove("gizli");
  }
  return metin;
}

/** K7: bu oturumda anahtar uyuşmazlığı kilidi aktif mi. */
export function anahtarUyusmazMi() {
  return typeof document !== "undefined" && document.documentElement.dataset.anahtarUyusmaz === "1";
}
