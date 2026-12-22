// YD22 (10) — /kur/ oturum kapısı: tarayıcıda normal kullanıcı oturumu açıksa /api/kur/esles çağrılmadan ÖNCE sorulur.
// Yapıştırma, QR ve bağlantı yollarının üçü de kur.js'teki eslesmeyiBaslat içinden bu kapıdan geçer.
// Davetin gizli parçası buraya hiç gelmez; denetim yalnız GET /api/yaghane/gun yapar (gövdesiz, sorgusuz).

/** Davetteki rol bu aşamada bilinmez (belirteç rol taşımaz); bilinirse ekran adı yazılır. */
const EKRAN_ADLARI = {
  ofis: "ofis ekranına",
  kantar: "kantar ekranına",
  havuz: "havuz ekranına",
  dolum: "dolum ekranına",
  tv: "TV ekranına",
};

/** "Bu tarayıcıda kullanıcı girişi açık. Devam edersen bu cihaz [kurulacak ekrana] dönüşür ve kullanıcı oturumu kapanır." */
export function kurOturumSoruMetni(rol = null) {
  const hedef = (rol && EKRAN_ADLARI[rol]) || "kurulacak ekrana";
  return "Bu tarayıcıda kullanıcı girişi açık. Devam edersen bu cihaz " + hedef + " dönüşür ve kullanıcı oturumu kapanır.";
}

/**
 * Tarayıcıda normal kullanıcı oturumu (cihaz oturumu değil) açık mı? GET /api/yaghane/gun:
 * 200 + ben var + cihaz yok → true; 200 + cihaz → false (cihaz oturumu); 401 / başka durum → false.
 * Ağ hatası ya da okunamayan cevap → false: denetim hiçbir zaman kurulumu engellemez.
 */
export async function kullaniciOturumuVarMi(getir = typeof fetch === "function" ? fetch : null) {
  if (typeof getir !== "function") {
    return false;
  }
  try {
    const res = await getir("/api/yaghane/gun", { method: "GET", credentials: "same-origin", cache: "no-store" });
    if (!res || Number(res.status) !== 200) {
      return false;
    }
    const body = await res.json().catch(() => null);
    if (!body || !body.ben) {
      return false;
    }
    return !body.cihaz;
  } catch {
    return false;
  }
}

/**
 * Kapı: oturum yoksa (ya da denetim düştüyse) true; varsa sor(metin) sonucunu döner (true = "Bu cihazı kur",
 * false = "Vazgeç"). denetim: kullaniciOturumuVarMi sonucunun sözü (sayfa açılınca bir kez başlatılır).
 */
export async function kurKapisi({ denetim, sor, rol = null }) {
  let oturumVar = false;
  try {
    oturumVar = Boolean(await denetim);
  } catch {
    oturumVar = false;
  }
  if (!oturumVar) {
    return true;
  }
  if (typeof sor !== "function") {
    return true;
  }
  return Boolean(await sor(kurOturumSoruMetni(rol)));
}
