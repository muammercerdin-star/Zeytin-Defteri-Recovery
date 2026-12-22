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
export const CIHAZ_AYAR_ANAHTARI = "zs_cihaz_ayar";
const CIHAZ_ISARET_ANAHTARLARI = ["zs_cihaz_kurulu", "zs_cihaz_kisa_ad", "zs_cihaz_rol", CIHAZ_AYAR_ANAHTARI];
export const KILITLI_CIHAZ_ROLLERI = ["kantar", "havuz", "dolum"];

/**
 * YD12.1 (S7): Kantar cihazında eski ve yeni (v6) görünümde DOM'da kesinlikle bulunmayacak menü ve ofis öğeleri.
 * Gizlemek yetmez; DOM'a hiç eklenmez ya da ilk tanımada sökülür.
 */
export const KANTAR_YASAK_SECICILER = [
  "#panel-yan",
  "#panel-nav",
  ".panel-telefon-cubuk",
  "#panel-menu-dugme",
  ".panel-ust",
  "#saha-ust-dugme",
  "#saha-kullanim-dugme",
  ".panel-kasa-kisayol",
  "#durakla-yer",
  "#durakla-bant",
  "#yeni-ac",
  "#yeni-form",
  "#cikis",
  "#ayar-form",
  "#anahtar-kart",
  "#kullanici-kart",
  "#kasa-ayar-kart",
  "#dolum-ayar-kart",
  "#dolum-ayar-kart-eski",
  "#kantar-ayar-kart",
  "#kantar-ayar-kart-eski",
  "#kabul-ayar-kart",
  "#kabul-ayar-kart-eski",
  "#arac-ayar-kart",
  "#arac-ayar-kart-eski",
  "#sms-ayar-kart",
  "#bakim-ayar-kart",
  "#yetki-kart",
  "#cihazlar-kart",
  "#personel-kart",
  "#personel-kart-eski",
  "#iz-sayfa",
  "#iz-kart-eski",
  "#destek-izni-kart",
  "#yardim-destek-dugme",
  "#yardim-panel",
  "#yardim-perde",
  ".rapor-kart",
  "#gorunum-dugme",
  'a[href="/yaghane/tv.html"]',
  "#v6-ara-satir",
  "#zs-destek-ekrani",
  ".panel-artik",
  '.panel-sayfa:not([data-sayfa="kantar"])',
  ".ofis-ust",
  ".sira-baslik",
  "#ara-sonuc",
  "#ara-liste",
  "#bitenler",
  "#qr-panel",
  "#takili-uyari",
  "#kabul-bolum",
  "main.genis > .ust",
  "main.genis > .tablo-kutu",
  "main.genis > .ayarlar",
  "main.genis > h2",
];

/** YD12.1 (S7): Havuz ve dolum cihazlarında DOM'da kesinlikle bulunmayacak liste/yeni/çıkış/seçici öğeleri. */
export const HAVUZ_DOLUM_YASAK_SECICILER = [
  "#yeni-ac",
  "#yeni-form",
  "#eklendi",
  "#durakla-yer",
  "#durakla-bant",
  "#cikis",
  "#isleniyor",
  "#sirada",
  "#biten",
  ".kutular",
  "#istasyon-sec",
  ".istasyon-sec",
  "#istasyon-secici",
  "#istasyon-liste-dugme",
  "#yardim-destek-dugme",
  "#yardim-panel",
  "#yardim-perde",
  "main > h2",
];

/** Yerel depoda kayıtlı kilitli cihaz rolü ("kantar" | "havuz" | "dolum") varsa döner; yoksa null. */
export function kilitliCihazRoluOku(d) {
  const depo = yerelDepoAl(d);
  if (!depo || typeof depo.getItem !== "function") {
    return null;
  }
  let rol = null;
  try {
    rol = depo.getItem("zs_cihaz_rol");
  } catch {
    rol = null;
  }
  return KILITLI_CIHAZ_ROLLERI.includes(rol) ? rol : null;
}

function yerelDepoAl(d) {
  if (d) {
    return d;
  }
  if (typeof window === "undefined") {
    return null;
  }
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * YD18.3 (Ç1'): Son başarılı /gun cevabından yalnız kişisel verisiz modül bayraklarını ayıklar.
 * İsim, plaka, tutar, telefon, kayıt, anahtar veya destek oturumu bilgisi ASLA girmez.
 */
export function cihazModulBayraklariAyikla(veri) {
  if (!veri || typeof veri !== "object" || veri.destek === true) {
    return null;
  }
  const ayar = veri.ayar;
  if (!ayar || typeof ayar !== "object") {
    return null;
  }
  return {
    kantar_acik: Boolean(ayar.kantar_acik),
    kabul_acik: Boolean(ayar.kabul && ayar.kabul.acik),
  };
}

/** YD18.3 (Ç1'): Kişisel verisiz modül bayraklarını cihazda (zs_cihaz_ayar) saklar; destek oturumunda yazmaz. */
export function cihazModulBayraklariKaydet(veri, d) {
  const bayraklar = cihazModulBayraklariAyikla(veri);
  if (!bayraklar) {
    return null;
  }
  const depo = yerelDepoAl(d);
  if (depo && typeof depo.setItem === "function") {
    try {
      depo.setItem(CIHAZ_AYAR_ANAHTARI, JSON.stringify(bayraklar));
    } catch {
      // depolama kapalıysa sessiz devam edilir
    }
  }
  return bayraklar;
}

/** YD18.3 (Ç1'): Cihazda saklı modül bayraklarını okur; yoksa ya da bozuksa null döner. */
export function cihazModulBayraklariOku(d) {
  const depo = yerelDepoAl(d);
  if (!depo || typeof depo.getItem !== "function") {
    return null;
  }
  let ham = null;
  try {
    ham = depo.getItem(CIHAZ_AYAR_ANAHTARI);
  } catch {
    return null;
  }
  if (!ham) {
    return null;
  }
  try {
    const parsed = JSON.parse(ham);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    return {
      kantar_acik: Boolean(parsed.kantar_acik),
      kabul_acik: Boolean(parsed.kabul_acik),
    };
  } catch {
    return null;
  }
}

/**
 * YD12.1 (S7): Verilen kilitli cihaz rolü için yasak menü ve ofis/liste öğelerini DOM'dan tamamen kaldırır.
 * Kaldırılan düğüm sayısını döner. Ofis/patron/tv için hiçbir öğeye dokunmaz.
 */
export function cihazDomKilitle(rol, doc) {
  const belge = doc || (typeof document !== "undefined" ? document : null);
  if (!belge || typeof belge.querySelectorAll !== "function") {
    return 0;
  }
  let seciciler = null;
  if (rol === "kantar") {
    seciciler = KANTAR_YASAK_SECICILER;
  } else if (rol === "havuz" || rol === "dolum") {
    seciciler = HAVUZ_DOLUM_YASAK_SECICILER;
  }
  if (!seciciler) {
    return 0;
  }
  let silinen = 0;
  for (const secici of seciciler) {
    let liste = [];
    try {
      liste = Array.from(belge.querySelectorAll(secici));
    } catch {
      liste = [];
    }
    for (const oge of liste) {
      if (oge && typeof oge.remove === "function") {
        oge.remove();
        silinen += 1;
      }
    }
  }
  if (rol === "kantar" && belge.documentElement && belge.documentElement.classList) {
    belge.documentElement.classList.remove("saha-modu", "v6");
    if (belge.body && belge.body.classList) {
      belge.body.classList.remove("panel-menu-acik");
    }
  }
  return silinen;
}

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

/**
 * YD18.2: /gun cevabındaki etkin cihaz bilgisi. Sunucunun doğruladığı destek oturumunda (veri.destek === true)
 * cihaz kilidi uygulanmaz → null döner.
 */
export function etkinCihaz(veri) {
  if (!veri || typeof veri !== "object" || veri.destek === true) {
    return null;
  }
  return veri.cihaz && veri.cihaz.rol ? veri.cihaz : null;
}

/** YD18.2: /gun cevabındaki etkin cihaz rolü; destek oturumunda null. */
export function etkinCihazRolu(veri) {
  const c = etkinCihaz(veri);
  return c ? String(c.rol) : null;
}

/**
 * YD18.2: Destek oturumu kapandığında, süresi dolduğunda veya ağ erişilemezken kilitli cihazı (kantar/havuz/dolum)
 * eski kilitli haline geri döndürür; localStorage'daki cihaz işaretlerine dokunmaz.
 */
export function cihazKilidiGeriKoy(rol, doc) {
  if (!KILITLI_CIHAZ_ROLLERI.includes(rol)) {
    return 0;
  }
  const belge = doc || (typeof document !== "undefined" ? document : null);
  cihazStilYukle();
  if (belge && belge.documentElement && belge.documentElement.classList) {
    belge.documentElement.classList.add("cihaz-oturumu", "cihaz-rol-" + rol);
  }
  return cihazDomKilitle(rol, belge);
}

/** Cihaz oturumunu bu sayfaya uygular: sınıfları koyar, yanlış sayfadaysa doğru ekrana yönlendirir. */
export function cihazOturumuUygula(veri, sayfa, d) {
  const cihaz = etkinCihaz(veri);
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
    cihazModulBayraklariKaydet(veri, d);
  }
  if (kok) {
    kok.classList.add("cihaz-oturumu", "cihaz-rol-" + cihaz.rol);
  }
  if (KILITLI_CIHAZ_ROLLERI.includes(cihaz.rol)) {
    cihazDomKilitle(cihaz.rol);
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
