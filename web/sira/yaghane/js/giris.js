import { api, depo, qrAnahtariniAl } from "./ortak.js";
import { cihazHedefi } from "./cihazEkran.js";
import { CIKIS_BILGI_ANAHTARI } from "./anahtarGuvenlik.js";
import { sonGunOku } from "./cevrimdisi.js";

/**
 * YD19 (Ç1): İnternet yokken giriş sayfası açılırsa (ana ekran kısayolu) kurulu cihaz kendi ekranına, son verisi
 * saklı oturum son ekranına gider; orada saklı veriyle çalışır. Oturum yoksa sunucu bağlantı gelince yine sorar.
 * Dönen: gidilecek adres ya da null (giriş formu gösterilir).
 */
export function cevrimdisiHedef(d, arama = "", simdi = Date.now()) {
  if (!d) {
    return null;
  }
  const rol = d.getItem("zs_cihaz_rol");
  if (d.getItem("zs_cihaz_kurulu") === "1" && rol) {
    const hedef = cihazHedefi(rol);
    return hedef === "/yaghane/" ? null : hedef;
  }
  const kayit = sonGunOku(d, simdi);
  if (kayit && kayit.govde.ben && kayit.govde.ben.rol) {
    return girisHedefi(kayit.govde.ben.rol, arama, kayit.govde.cihaz || null);
  }
  return null;
}

const IZINLI_DON = new Set(["/yaghane/tv.html", "/yaghane/ofis.html"]);

/** Giriş sonrası güvenli hedef: cihaz oturumunda rol ekranına, normal oturumda mevcut kurallara gider. */
export function girisHedefi(rol, arama = "", cihaz = null) {
  if (cihaz && cihaz.rol) {
    return cihazHedefi(cihaz.rol);
  }
  if (rol !== "ofis") {
    return "/yaghane/havuzcu.html";
  }
  try {
    const don = new URLSearchParams(String(arama || "")).get("don");
    if (don && IZINLI_DON.has(don)) {
      return don;
    }
  } catch {
    // geçersiz sorgu parametresi varsayılana düşer
  }
  return "/yaghane/ofis.html";
}

/** YD22 (11): iptal sayfasındaki "Kullanıcı girişi yap" bağlantısı (/yaghane/?kullanici=1). */
export function kullaniciGirisiIstendiMi(arama = "") {
  try {
    return new URLSearchParams(String(arama || "")).get("kullanici") === "1";
  } catch {
    return false;
  }
}

/**
 * YD22 (11): /gun'u ortak api() yerine düz fetch ile sorar; 401 CIHAZ_IPTAL'da /kur/?iptal=1'e YÖNLENDİRMEZ.
 * Dönen: { status, body } ya da ağ hatasında null. (İptalde yerel anahtar zaten /kur'a düşülmeden önce silinmişti.)
 */
export async function gunYonlendirmesizSor(getir = typeof fetch === "function" ? fetch : null) {
  if (typeof getir !== "function") {
    return null;
  }
  try {
    const res = await getir("/api/yaghane/gun", { method: "GET", credentials: "same-origin", cache: "no-store" });
    let body = null;
    try {
      body = await res.json();
    } catch {
      body = null;
    }
    return { status: Number(res.status), body };
  } catch {
    return null;
  }
}

/** YD17 (M5): çıkıştan sonra bir kez "Çıkış yapıldı. Fabrika anahtarı bu cihazdan silindi." (sessionStorage; sunucuya gitmez). */
function cikisBilgisiGoster(form) {
  let metin = null;
  try {
    metin = window.sessionStorage.getItem(CIKIS_BILGI_ANAHTARI);
    window.sessionStorage.removeItem(CIKIS_BILGI_ANAHTARI);
  } catch {
    metin = null;
  }
  if (!metin || !form) {
    return;
  }
  const p = document.createElement("p");
  p.className = "bilgilendirme";
  p.id = "cikis-bilgi";
  p.setAttribute("role", "status");
  p.textContent = metin;
  form.before(p);
}

async function basla() {
  qrAnahtariniAl();
  const arama = window.location.search;
  // YD22 (11): ?kullanici=1 ile açılınca iptal edilmiş cihaz çerezi /kur'a geri atmaz: 200 → bugünkü hedef, 401 → form.
  const acik = kullaniciGirisiIstendiMi(arama)
    ? await gunYonlendirmesizSor()
    : await api("/api/yaghane/gun").catch(() => null);
  if (acik && acik.status === 200 && acik.body && acik.body.ben) {
    window.location.replace(girisHedefi(acik.body.ben.rol, arama, acik.body.cihaz));
    return;
  }
  if (!acik) {
    const hedef = cevrimdisiHedef(depo(), arama);
    if (hedef) {
      window.location.replace(hedef);
      return;
    }
  }
  const form = document.getElementById("form");
  const mesaj = document.getElementById("mesaj");
  const gir = document.getElementById("gir");
  cikisBilgisiGoster(form);
  form.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    mesaj.classList.add("gizli");
    gir.disabled = true;
    const bas = performance.now();
    const govde = { kullanici_adi: form.ad.value.trim().toLocaleLowerCase("tr-TR"), sifre: form.sifre.value };
    let r = null;
    try {
      r = await api("/api/yaghane/giris", "POST", govde);
    } catch {
      r = { status: 0, body: { mesaj: "İnternet bağlantısı yok. Giriş için bağlantı gerekir." } };
    }
    gir.disabled = false;
    if (r.status === 200) {
      // Manuel kullanıcı girişi: varsa eski cihaz işareti temizlenir.
      const d = depo();
      d.removeItem("zs_cihaz_kurulu");
      d.removeItem("zs_cihaz_rol");
      d.removeItem("zs_cihaz_kisa_ad");
      // Pilot ölçümü: giriş süresi (şifre özeti + ağ). Yalnız bu tarayıcıda, ofis panelinde gösterilir.
      try {
        window.localStorage.setItem("zs_giris_ms", String(Math.round(performance.now() - bas)));
      } catch {
        // ölçü işi bozmaz
      }
      window.location.replace(girisHedefi(r.body.rol, arama));
      return;
    }
    let metin = (r.body && r.body.mesaj) || "Giriş yapılamadı.";
    if (r.status === 429 && r.body.bekle_sn) {
      metin += " (" + Math.ceil(r.body.bekle_sn / 60) + " dk)";
    }
    if (r.status === 503 || r.status >= 520) {
      metin = "Sunucu şu an cevap vermedi. Biraz sonra tekrar dene.";
    }
    mesaj.textContent = metin;
    mesaj.classList.remove("gizli");
  });
}

if (typeof document !== "undefined") {
  basla();
}
