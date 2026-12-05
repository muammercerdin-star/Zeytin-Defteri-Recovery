// Yeni ofis paneli (T1, T2): menü verisi, sayfa yönlendirmesi, rozet sayıları ve klavye kısayolları.
// DOM'a dokunmaz; tarayıcıda panel.js kullanır, Node'da tests/sira_web aynısını sınar.

/**
 * Görünüm seçimi bu tarayıcıda bu anahtarla saklanır ("yeni" | "eski"; yoksa eski). Kişisel veri değildir:
 * "zd_" önekli olduğu için çıkışta silinmez (cikisYap yalnız "zs_" önekli anahtarları siler).
 */
export const GORUNUM_ANAHTARI = "zd_gorunum";

/** T1'deki eski ad: bir kez okunup GORUNUM_ANAHTARI'na aktarılır, sonra silinir. */
export const ESKI_GORUNUM_ANAHTARI = "zs_gorunum";

/**
 * Sol menü: tek dizi. Sıra = ekrandaki sıra; aynı "grup" değeri art arda gelen öğeleri tek başlık altında toplar.
 * Alanlar:
 *   id      — sayfa kimliği ve adres (#id). "yeni" sayfa değil, eylemdir (Yeni müşteri formunu açar).
 *   grup    — menüdeki başlık.
 *   ad      — menüde ve sayfa başlığında görünen ad.
 *   rozet   — sayı rozeti (rozetSayilari anahtarı); renk: "sari" ya da yok.
 *   kisayol — menüde sağda görünen kısayol yazısı.
 *   nokta   — uyarı noktası ("anahtar": fabrika anahtarı bu bilgisayarda yoksa).
 *   dis     — sayfa yerine açılan bağlantı (yeni sekmede).
 *   kosul   — ayar adı: /api/yaghane/gun cevabındaki ayar[kosul] doğru değilse öğe görünmez.
 * İleride örnek: { id: "kasa", grup: "Günlük iş", ad: "Kasa", kosul: "kasa_acik" } (tek satır + sayfası).
 */
export const MENU = [
  { id: "ozet", grup: "Günlük iş", ad: "Gösterge paneli" },
  { id: "sira", grup: "Günlük iş", ad: "Canlı sıra", rozet: "bekleyen" },
  { id: "yeni", grup: "Günlük iş", ad: "Yeni müşteri", kisayol: "F2" },
  { id: "teslim", grup: "Günlük iş", ad: "Teslim bekleyenler", rozet: "teslim", rozetRenk: "sari" },
  { id: "bitenler", grup: "Günlük iş", ad: "Bitenler", rozet: "bitenler" },
  { id: "tv", grup: "Yayın", ad: "TV ekranı", dis: "/yaghane/tv.html" },
  { id: "kayitlar", grup: "Raporlar", ad: "Kayıtlar" },
  { id: "ayarlar", grup: "Yönetim", ad: "Ayarlar ve tarife" },
  { id: "anahtar", grup: "Yönetim", ad: "Fabrika anahtarı", nokta: "anahtar" },
  { id: "kullanicilar", grup: "Yönetim", ad: "Kullanıcılar" },
  { id: "kullanim", grup: "Yönetim", ad: "Kullanım" },
];

/** Yeni görünümün sayfaları (ofis.html'deki mevcut bölümler bunların içine taşınır). */
export const SAYFALAR = ["ozet", "sira", "teslim", "bitenler", "kayitlar", "ayarlar", "anahtar", "kullanicilar", "kullanim"];

/** Yeni görünüm Gösterge paneli ile açılır (T2). Eski adresler (#sira, #yeni) aynen çalışır. */
export const VARSAYILAN_SAYFA = "ozet";

/** Canlı sıra: Yeni müşteri formu ve arama sonuçları bu sayfada açılır. */
export const SIRA_SAYFASI = "sira";

/** Arama kutusunun süzdüğü sayfalar: başka sayfada aranırsa Canlı sıra açılır. */
export const ARAMA_SAYFALARI = ["sira", "teslim", "bitenler"];

/** Ayar koşulu sağlanan öğeler (koşulsuz öğe her zaman görünür). */
export function gorunurOgeler(menu, ayar) {
  const a = ayar || {};
  return menu.filter((o) => {
    if (!o.kosul) {
      return true;
    }
    return Boolean(a[o.kosul]);
  });
}

/** Art arda aynı gruptaki öğeler tek başlık altında: [{ grup, ogeler: [...] }]. */
export function menuGruplari(ogeler) {
  const gruplar = [];
  for (const o of ogeler) {
    const son = gruplar[gruplar.length - 1];
    if (son && son.grup === o.grup) {
      son.ogeler.push(o);
      continue;
    }
    gruplar.push({ grup: o.grup, ogeler: [o] });
  }
  return gruplar;
}

/**
 * Adres parçasından (#teslim) sayfa ve eylem. Bilinmeyen ya da boş → varsayılan sayfa (Gösterge paneli).
 * "#yeni" → Canlı sıra sayfası + Yeni müşteri formu.
 */
export function sayfaCoz(hash) {
  const ad = String(hash || "").replace(/^#/, "").trim().toLowerCase();
  if (ad === "yeni") {
    return { sayfa: SIRA_SAYFASI, eylem: "yeni" };
  }
  if (SAYFALAR.includes(ad)) {
    return { sayfa: ad, eylem: null };
  }
  return { sayfa: VARSAYILAN_SAYFA, eylem: null };
}

/** Sayfa başlığı menüdeki addan gelir. */
export function sayfaBasligi(sayfa) {
  const o = MENU.find((m) => m.id === sayfa);
  return o ? o.ad : MENU[0].ad;
}

/** Teslim bekleyen: bitmiş, henüz teslim edilmemiş (yağı yazılmamış olan da dahil). */
export function teslimBekliyor(s) {
  return s.durum === "bitti" && !s.teslim;
}

/**
 * Rozet sayıları yalnız /api/yaghane/gun cevabından (ek istek yok).
 * bekleyen: özetteki bekleyen; teslim: bitip teslim edilmeyen; bitenler: Bitenler tablosundaki (bitti + iptal).
 */
export function rozetSayilari(veri) {
  const sayilar = { bekleyen: 0, teslim: 0, bitenler: 0 };
  if (!veri) {
    return sayilar;
  }
  const sira = Array.isArray(veri.sira) ? veri.sira : [];
  sayilar.bekleyen = Number((veri.ozet && veri.ozet.bekleyen) || 0);
  sayilar.teslim = sira.filter(teslimBekliyor).length;
  sayilar.bitenler = sira.filter((s) => s.durum === "bitti" || s.durum === "iptal").length;
  return sayilar;
}

/** Yazı girilen bir alanda mıyız (kısayollar orada çalışmaz). */
export function yaziAlaniMi(hedef) {
  if (!hedef) {
    return false;
  }
  if (hedef.isContentEditable) {
    return true;
  }
  const etiket = String(hedef.tagName || "").toUpperCase();
  return etiket === "INPUT" || etiket === "TEXTAREA" || etiket === "SELECT";
}

/**
 * Klavye kısayolu: F2 → "yeni" (Yeni müşteri), "/" → "ara". Bir alan odaktayken ya da Ctrl/Alt/Meta ile null.
 * olay: keydown olayı (ya da { key, target, ctrlKey, altKey, metaKey } taşıyan düz nesne).
 */
export function kisayolEylemi(olay) {
  if (!olay || olay.isComposing) {
    return null;
  }
  if (olay.ctrlKey || olay.altKey || olay.metaKey) {
    return null;
  }
  if (yaziAlaniMi(olay.target)) {
    return null;
  }
  if (olay.key === "F2") {
    return "yeni";
  }
  if (olay.key === "/") {
    return "ara";
  }
  return null;
}

/** "?gorunum=yeni|eski" adres seçimi; geçersizse null. */
export function adresGorunumu(arama) {
  let deger = null;
  try {
    deger = new URLSearchParams(String(arama || "")).get("gorunum");
  } catch {
    deger = null;
  }
  if (deger === "yeni" || deger === "eski") {
    return deger;
  }
  return null;
}

/**
 * Görünüm seçiminin T1 adından (zs_gorunum) yeni ada (zd_gorunum) bir kez aktarımı. Yeni adda değer varsa ona
 * dokunulmaz; eski ad her durumda silinir. Dönen: geçerli kayıtlı seçim ("yeni" | "eski" | null).
 * gorunum.js (modül değil, <head> içinde) aynı kuralı uygular; testler ikisini de sınar.
 */
export function gorunumAktar(depo) {
  if (!depo) {
    return null;
  }
  let yeniDeger = null;
  let eskiDeger = null;
  try {
    yeniDeger = depo.getItem(GORUNUM_ANAHTARI);
    eskiDeger = depo.getItem(ESKI_GORUNUM_ANAHTARI);
  } catch {
    return null;
  }
  try {
    if (yeniDeger === null && (eskiDeger === "yeni" || eskiDeger === "eski")) {
      depo.setItem(GORUNUM_ANAHTARI, eskiDeger);
      yeniDeger = eskiDeger;
    }
    if (eskiDeger !== null) {
      depo.removeItem(ESKI_GORUNUM_ANAHTARI);
    }
  } catch {
    // depolama yazılamıyorsa okunan değer bu açılış için geçerli
  }
  return yeniDeger === "yeni" || yeniDeger === "eski" ? yeniDeger : null;
}
