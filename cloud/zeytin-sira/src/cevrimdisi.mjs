// YD19 — Çevrimdışı açılış: sunucu tarafı yardımcıları.
// - Çevrimdışı yazılan kayıt gövdede isteğe bağlı cevrimdisi: { gecen_ms, onay? } taşır. Cihaz mutlak saat göndermez
//   ("kaç ms önce yazıldı"); yanlış ayarlı cihaz saati sıra avantajı sağlamaz. Kayıt anı = sunucu saati - gecen_ms.
//   Göndermeyen istemci için hiçbir şey değişmez.
// - 48 saati geçen kayıt kâtip onayı (onay: true) olmadan alınmaz (409 CEVRIMDISI_ESKI, B-106).
// - Yedek kod havuzu (E2): cihaz başına en çok 20 kullanılabilir kod, 24 saat geçerli. Kodlar kişisel veri taşımaz
//   (4 haneli kod + rastgele token). Cihaz iptal edilince kullanılmayanları silinir.
//   Sahiplik sütunu (kod_yedegi.sahip) goc-yedek-sahip.sql ile gelir; hazır işareti ('yedek_sahip_hazir') yoksa
//   fabrika başına en çok 60 kod sınırı uygulanır ve iptal silmesi yapılmaz (göçsüz çalışma korunur).

export const CEVRIMDISI_EN_COK_MS = 48 * 60 * 60 * 1000;
export const YEDEK_GECERLILIK_MS = 24 * 60 * 60 * 1000;
/** İstemci kodu süresine 2 saatten az kala kullanmaz; sınır sayımı da bu payla yapılır. */
export const YEDEK_YENILEME_PAYI_MS = 2 * 60 * 60 * 1000;
export const YEDEK_CIHAZ_EN_COK = 20;
export const YEDEK_FABRIKA_EN_COK_GOCSUZ = 60;
export const YEDEK_SAHIP_HAZIR_ANAHTAR = "yedek_sahip_hazir";
const HAZIR_YOK_BEKLE_MS = 60 * 1000;

const hazirDb = new WeakSet();
const yokZaman = new WeakMap();

/** Sorgu sayan sarmalayıcıların altındaki asıl veritabanı (sema.mjs ile aynı kural). */
function hamDb(db) {
  return (db && db._hamDb) || db;
}

/**
 * Gövdedeki cevrimdisi alanını okur. Yoksa null. Varsa { kayitAni, gecenMs, onay }.
 * Geçersiz değer 400, 48 saati geçen onaysız kayıt 409 CEVRIMDISI_ESKI.
 */
export function cevrimdisiOku(veri, simdi, Hata) {
  if (!veri || veri.cevrimdisi === undefined || veri.cevrimdisi === null) {
    return null;
  }
  const c = veri.cevrimdisi;
  if (typeof c !== "object" || Array.isArray(c)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Çevrimdışı kayıt bilgisi geçersiz.");
  }
  const gecen = Number(c.gecen_ms);
  if (!Number.isInteger(gecen) || gecen < 0) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Çevrimdışı kayıt süresi geçersiz.");
  }
  const onay = c.onay === true;
  if (gecen > CEVRIMDISI_EN_COK_MS && !onay) {
    throw new Hata(409, "CEVRIMDISI_ESKI", "Bu kayıt 48 saatten önce internetsiz yazıldı; kâtip onayıyla yeniden gönderin.");
  }
  // Onaylı eski kayıt bile en çok 7 gün geriye yazılır (saklı veri ömrü).
  const sinirli = Math.min(gecen, 7 * 24 * 60 * 60 * 1000);
  return { kayitAni: Number(simdi) - sinirli, gecenMs: sinirli, onay, bugune: c.bugune === true };
}

/**
 * YD19 (Ç3, T4): para kaydının zamanı ve kasa günü. Çevrimdışı kayıtta zaman kayıt anı, kasa günü kayıt anının günü.
 * O gün kapatılmışsa 409 GUN_KAPANDI (V-204): kâtip "Bugünün kasasına yaz" derse (bugune: true) bugüne yazılır.
 * Bugün kapatılmışsa bugünkü davranış aynıdır (yazılır, kapanış yeniden yapılır). Alan yoksa {zaman: simdi, gun: bugün}.
 */
export async function paraZamani(db, o, veri, simdi, Hata, kasaGunuHesapla) {
  const c = cevrimdisiOku(veri, simdi, Hata);
  const bugun = kasaGunuHesapla(o, simdi);
  if (!c || c.bugune) {
    return { zaman: Number(simdi), gun: bugun, cevrimdisi: c };
  }
  const gun = kasaGunuHesapla(o, c.kayitAni);
  if (gun !== bugun) {
    let kapali = null;
    try {
      kapali = await db.prepare("SELECT 1 AS x FROM gun_kapanis WHERE yaghane_id = ? AND gun = ?").bind(o.yaghane_id, gun).first();
    } catch {
      kapali = null;
    }
    if (kapali) {
      throw new Hata(409, "GUN_KAPANDI", gun + " kasa günü kapatılmış; bu kayıt bugünün kasasına yazılabilir (kâtip onayıyla).", { gun });
    }
  }
  return { zaman: c.kayitAni, gun, cevrimdisi: c };
}

/** Yedek kodun sahibi: cihaz oturumunda "c:<cihaz_id>", kişisel oturumda "k:<kullanici_id>". Kişisel veri değil. */
export function yedekSahibi(o) {
  if (o && o.cihaz_id) {
    return "c:" + Number(o.cihaz_id);
  }
  return "k:" + Number((o && o.kullanici_id) || 0);
}

/** goc-yedek-sahip.sql uygulandı mı (son satırdaki hazır işareti). Yalnız true önbelleğe alınır. */
export async function gocYedekSahipHazir(db) {
  if (!db) {
    return false;
  }
  const ham = hamDb(db);
  if (hazirDb.has(ham)) {
    return true;
  }
  const son = yokZaman.get(ham) || 0;
  if (son > 0 && Date.now() - son < HAZIR_YOK_BEKLE_MS) {
    return false;
  }
  try {
    const r = await db.prepare("SELECT 1 AS ok FROM goc_durum WHERE ad = ?").bind(YEDEK_SAHIP_HAZIR_ANAHTAR).first();
    if (r && Number(r.ok) === 1) {
      hazirDb.add(ham);
      return true;
    }
  } catch {
    // goc_durum tablosu yok: göç uygulanmamış.
  }
  yokZaman.set(ham, Date.now());
  return false;
}

/** Testler için önbelleği sıfırlar. */
export function cevrimdisiOnbellekSifirla(db) {
  if (db) {
    hazirDb.delete(hamDb(db));
    yokZaman.delete(hamDb(db));
  }
}

/**
 * Bu oturumun daha kaç yedek kod alabileceği. Süresine 2 saatten az kalmış kodlar sayılmaz (istemci onları kullanmaz).
 * Dönen: { kalan, sahipli }.
 */
export async function yedekKalanHak(db, o, simdi) {
  const esik = Number(simdi) - (YEDEK_GECERLILIK_MS - YEDEK_YENILEME_PAYI_MS);
  if (await gocYedekSahipHazir(db)) {
    const r = await db
      .prepare("SELECT COUNT(*) AS n FROM kod_yedegi WHERE yaghane_id = ? AND sahip = ? AND ayrilma > ?")
      .bind(o.yaghane_id, yedekSahibi(o), esik)
      .first();
    return { kalan: Math.max(0, YEDEK_CIHAZ_EN_COK - Number((r && r.n) || 0)), sahipli: true };
  }
  const r = await db
    .prepare("SELECT COUNT(*) AS n FROM kod_yedegi WHERE yaghane_id = ? AND ayrilma > ?")
    .bind(o.yaghane_id, esik)
    .first();
  return { kalan: Math.max(0, YEDEK_FABRIKA_EN_COK_GOCSUZ - Number((r && r.n) || 0)), sahipli: false };
}

/** Cihaz iptal edilince kullanılmayan yedek kodları silinir (göç yoksa sorgu sırası; sahip yok, işlem yok). */
export async function cihazYedekleriniSil(db, yaghaneId, cihazId) {
  if (!(await gocYedekSahipHazir(db))) {
    return 0;
  }
  const r = await db
    .prepare("DELETE FROM kod_yedegi WHERE yaghane_id = ? AND sahip = ?")
    .bind(yaghaneId, "c:" + Number(cihazId))
    .run();
  return Number((r && r.meta && r.meta.changes) || 0);
}

/** Yedek kod, kayıt anında hâlâ geçerli miydi (ayrılmadan sonra 24 saat). */
export function yedekGecerliMi(ayrilma, kayitAni) {
  return Number(ayrilma) + YEDEK_GECERLILIK_MS >= Number(kayitAni);
}
