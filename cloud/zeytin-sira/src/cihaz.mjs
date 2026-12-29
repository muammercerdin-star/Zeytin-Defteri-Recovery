// YD11 — Cihaz kurulumu, davetle eşleşme, cihaz listesi, kurtarma kartı işareti ve anahtar uyuşmazlığı kilidi
// (docs/yaghane-mimari.md → "YD11 cihaz uçları").
// - KVKK / Sıfır Bilgi: fabrika anahtarı, parola, çözülmüş ad ve davet gizli parçası sunucuya ASLA gelmez.
// - S1: Davet bağlantısı /kur/#d=<belirteç>.<gizli>; belirteç yalnız SHA-256 özetiyle saklanır, gizli parça hiç gelmez.
//   patron_acik_anahtar davet oluştururken zorunludur; açık anahtarlar ve şifreli anahtar tamamlanınca/reddedilince silinir.
// - S2: İptal edilen cihazın oturumu hemen silinmez; iptal_zaman işaretli kalır (30 gün sonra temizlikte silinir) ki
//   cihazın bir sonraki isteği kesin olarak 401 CIHAZ_IPTAL alsın ve yerel anahtarını yalnız bu açık kodla silsin.
// - S3: Varsayılan ret rol kapısı (cihazKapisi): havuz ve dolum yalnız en az yetkili uçlara girer.
// - S4: X-Anahtar-Izi başlığı yaghane.anahtar_izi ile tam (slice olmadan) karşılaştırılır.
import {
  CIHAZ_OMUR_MS,
  b64u,
  cerezOku,
  cihazOturumCerezi,
  cihazOturumuAc,
  denemeSayisi,
  denemeYaz,
  esit,
  ipOzeti,
  rastgele,
  sha256,
  unb64u,
} from "./guvenlik.mjs";
import { SURUM_DESENI } from "./hata.mjs";
import { GOC_IZ, cihazNobetiniKapat } from "./iz.mjs";
import { cihazYedekleriniSil } from "./cevrimdisi.mjs";
import { veriSurumArtir, veriSurumSorgusu } from "./surum.mjs";
import { gocIzVar, gocOlayVar, sutunVar } from "./sema.mjs";
import { yonetimGerekli, yonetimPatronMu } from "./yetki.mjs";
import { DAKIKA, GUN_MS } from "./zaman.mjs";

export const CIHAZ_KULLANICI_ONEKI = "~cihaz-";
export const GIZLI_KULLANICI_LIKE = "~%";
export const CIHAZ_ROLLER = ["ofis", "kantar", "havuz", "dolum", "tv"];
export const ANAHTARLI_ROLLER = new Set(["ofis", "kantar", "dolum", "havuz"]);
export const DAVET_OMRU_MS = 10 * DAKIKA;
export const DAVET_TEMIZLIK_OMRU_MS = GUN_MS;
export const IPTAL_OTURUM_OMRU_MS = 30 * GUN_MS;
export const CIHAZ_GORULME_ARALIK_MS = 15 * DAKIKA;
export const KUR_PENCERE_MS = 10 * DAKIKA;
export const KUR_IP_SINIRI = 30;
export const CIHAZ_YASAK_MESAJ = "Bu cihaz bu işlemi yapamaz.";
export const ANAHTAR_UYUSMAZ_MESAJ = "Bu cihazın anahtarı eski. Patrondan yeniden eşleme isteyin.";
/** YD17 (M5-ii): cihaz oturumunda X-Anahtar-Izi başlığı olmadan şifreli yazım (eski sayfa sürümü). Eski sayfa bu metni gösterir. */
export const ANAHTAR_IZI_YOK_MESAJ = "Bu sayfa eski sürüm, sayfayı yenileyin.";
export const GOC_CIHAZ = "Cihaz kurulumu için veritabanı güncellemesi (goc-cihaz.sql) henüz uygulanmadı.";

const BELIRTEC_DESENI = /^[A-Za-z0-9_-]{43}$/;
const ACIK_ANAHTAR_DESENI = /^[A-Za-z0-9_-]{87}$/;
const SIFRELI_ANAHTAR_DESENI = /^1\.[A-Za-z0-9_-]{60,200}$/;
const KIMLIK = "([0-9]{1,12})";

/** K7: gövdede şifreli alan (ad_maske veya *_sifreli) doluysa X-Anahtar-Izi başlığı yaghane.anahtar_izi ile eşleşmelidir. */
function sifreliAlanAdiMi(ad) {
  return ad === "ad_maske" || ad.endsWith("_sifreli");
}

/** goc-cihaz.sql'in eklediği sütun ve tablolar. */
export const GOC_CIHAZ_SUTUNLARI = [
  ["yaghane", "kurtarma_karti_zaman"],
  ["oturum", "cihaz_id"],
  ["cihaz", "iptal_zaman"],
  ["davet", "ozet"],
];

/** goc-cihaz.sql tamamen uygulanmış mı. */
export async function gocCihazVar(db) {
  for (const [tablo, sutun] of GOC_CIHAZ_SUTUNLARI) {
    if (!(await sutunVar(db, tablo, sutun))) {
      return false;
    }
  }
  return true;
}

/** Cihaz rolüne göre kurulum sonrası açılış adresi. */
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
  return "/yaghane/tv.html";
}

// ===================================================================== VARSAYILAN RET ROL KAPISI (K1 + S3)

/**
 * Her cihaz rolünün açık beyaz listesi. Listede olmayan her /api/yaghane/* ucu 403 CIHAZ_YASAK alır.
 * Kullanıcı yönetimi, anahtar, kurtarma kartı, destek izni, cihaz yönetimi, patron uçları ve çıkış
 * tüm roller için listede yoktur (kesin yasak).
 */
export const CIHAZ_IZINLI = {
  ofis: [
    { yontem: "GET", desen: /^\/api\/yaghane\/gun$/ },
    { yontem: "GET", desen: /^\/api\/yaghane\/rapor$/ },
    { yontem: "POST", desen: /^\/api\/yaghane\/hata$/ },
    { yontem: "POST", desen: /^\/api\/yaghane\/sira$/ },
    { yontem: "POST", desen: /^\/api\/yaghane\/yedek$/ },
    { yontem: "PUT", desen: new RegExp("^/api/yaghane/sira/" + KIMLIK + "/maske$") },
    { yontem: "PUT", desen: new RegExp("^/api/yaghane/sira/" + KIMLIK + "/goz$") },
    { yontem: "POST", desen: new RegExp("^/api/yaghane/sira/" + KIMLIK + "/(goz/(doldur|yag|bosalt|geri)|dokuldu(/geri)?)$") },
    { yontem: "POST", desen: new RegExp("^/api/yaghane/sira/" + KIMLIK + "/(baslat|bitti|yag|iptal|tasi|geri|duzelt|teslim|tartim|parca|ekran-ad)$") },
    { yontem: "POST", desen: /^\/api\/yaghane\/durakla$/ },
    { yontem: "PUT", desen: /^\/api\/yaghane\/ayar$/ },
    { yontem: "GET", desen: /^\/api\/yaghane\/uretici$/ },
    { yontem: "POST", desen: /^\/api\/yaghane\/uretici$/ },
    { yontem: "PUT", desen: new RegExp("^/api/yaghane/uretici/" + KIMLIK + "$") },
    { yontem: "GET", desen: /^\/api\/yaghane\/cari$/ },
    { yontem: "POST", desen: /^\/api\/yaghane\/cari$/ },
    { yontem: "GET", desen: /^\/api\/yaghane\/kasa$/ },
    { yontem: "POST", desen: /^\/api\/yaghane\/kasa$/ },
    { yontem: "POST", desen: new RegExp("^/api/yaghane/kasa/" + KIMLIK + "/(duzelt|iptal)$") },
    { yontem: "GET", desen: /^\/api\/yaghane\/gun-kapanis$/ },
    { yontem: "POST", desen: /^\/api\/yaghane\/gun-kapanis$/ },
    { yontem: "GET", desen: /^\/api\/yaghane\/kasa-acilis$/ },
    { yontem: "POST", desen: /^\/api\/yaghane\/kasa-acilis$/ },
    { yontem: "GET", desen: /^\/api\/yaghane\/(depo|ambalaj|pirina)$/ },
    { yontem: "POST", desen: /^\/api\/yaghane\/(depo|ambalaj|pirina)$/ },
    { yontem: "GET", desen: /^\/api\/yaghane\/bakim$/ },
    { yontem: "POST", desen: /^\/api\/yaghane\/bakim\/makine$/ },
    { yontem: "PUT", desen: new RegExp("^/api/yaghane/bakim/makine/" + KIMLIK + "$") },
    { yontem: "POST", desen: new RegExp("^/api/yaghane/bakim/makine/" + KIMLIK + "/sayac$") },
    { yontem: "POST", desen: /^\/api\/yaghane\/bakim\/kayit$/ },
    { yontem: "POST", desen: new RegExp("^/api/yaghane/bakim/kayit/" + KIMLIK + "/iptal$") },
    { yontem: "GET", desen: /^\/api\/yaghane\/sms$/ },
    { yontem: "PUT", desen: /^\/api\/yaghane\/sms\/ayar$/ },
    { yontem: "POST", desen: /^\/api\/yaghane\/sms\/kayit$/ },
    { yontem: "GET", desen: /^\/api\/yaghane\/sms\/bekleyen$/ },
    { yontem: "POST", desen: /^\/api\/yaghane\/sms\/gonder$/ },
    { yontem: "POST", desen: /^\/api\/yaghane\/sms\/temizle$/ },
    { yontem: "GET", desen: /^\/api\/yaghane\/kabul$/ },
    { yontem: "POST", desen: /^\/api\/yaghane\/kabul$/ },
    { yontem: "POST", desen: new RegExp("^/api/yaghane/kabul/" + KIMLIK + "/(parca|dara|kapat|iptal|brut)$") },
    { yontem: "GET", desen: /^\/api\/yaghane\/arac$/ },
    { yontem: "POST", desen: /^\/api\/yaghane\/arac$/ },
    { yontem: "PUT", desen: new RegExp("^/api/yaghane/arac/" + KIMLIK + "$") },
    { yontem: "POST", desen: new RegExp("^/api/yaghane/arac/" + KIMLIK + "/bos-agirlik$") },
    { yontem: "DELETE", desen: new RegExp("^/api/yaghane/arac/" + KIMLIK + "$") },
    { yontem: "GET", desen: /^\/api\/yaghane\/nobet$/ },
    { yontem: "POST", desen: /^\/api\/yaghane\/nobet\/(baslat|bitir)$/ },
    { yontem: "GET", desen: /^\/api\/yaghane\/destek\/talep$/ },
    { yontem: "POST", desen: /^\/api\/yaghane\/destek\/talep$/ },
    { yontem: "PUT", desen: new RegExp("^/api/yaghane/destek/talep/" + KIMLIK + "/sonuc$") },
  ],
  kantar: [
    { yontem: "GET", desen: /^\/api\/yaghane\/gun$/ },
    { yontem: "POST", desen: /^\/api\/yaghane\/hata$/ },
    { yontem: "POST", desen: /^\/api\/yaghane\/sira$/ },
    { yontem: "POST", desen: /^\/api\/yaghane\/yedek$/ },
    { yontem: "PUT", desen: new RegExp("^/api/yaghane/sira/" + KIMLIK + "/maske$") },
    { yontem: "POST", desen: new RegExp("^/api/yaghane/sira/" + KIMLIK + "/(tartim|parca|duzelt|iptal|tasi|geri)$") },
    { yontem: "GET", desen: /^\/api\/yaghane\/uretici$/ },
    { yontem: "POST", desen: /^\/api\/yaghane\/uretici$/ },
    { yontem: "PUT", desen: new RegExp("^/api/yaghane/uretici/" + KIMLIK + "$") },
    { yontem: "POST", desen: /^\/api\/yaghane\/sms\/kayit$/ },
    { yontem: "GET", desen: /^\/api\/yaghane\/kabul$/ },
    { yontem: "POST", desen: /^\/api\/yaghane\/kabul$/ },
    { yontem: "POST", desen: new RegExp("^/api/yaghane/kabul/" + KIMLIK + "/(parca|dara|kapat|iptal|brut)$") },
    { yontem: "GET", desen: /^\/api\/yaghane\/arac$/ },
    { yontem: "POST", desen: /^\/api\/yaghane\/arac$/ },
    { yontem: "POST", desen: new RegExp("^/api/yaghane/arac/" + KIMLIK + "/bos-agirlik$") },
    { yontem: "GET", desen: /^\/api\/yaghane\/nobet$/ },
    { yontem: "POST", desen: /^\/api\/yaghane\/nobet\/(baslat|bitir)$/ },
  ],
  havuz: [
    { yontem: "GET", desen: /^\/api\/yaghane\/gun$/ },
    { yontem: "POST", desen: /^\/api\/yaghane\/hata$/ },
    { yontem: "PUT", desen: new RegExp("^/api/yaghane/sira/" + KIMLIK + "/goz$") },
    { yontem: "POST", desen: new RegExp("^/api/yaghane/sira/" + KIMLIK + "/(goz/(doldur|yag|bosalt|geri)|dokuldu(/geri)?)$") },
    { yontem: "POST", desen: new RegExp("^/api/yaghane/sira/" + KIMLIK + "/(baslat|bitti|geri)$") },
    { yontem: "GET", desen: /^\/api\/yaghane\/nobet$/ },
    { yontem: "POST", desen: /^\/api\/yaghane\/nobet\/(baslat|bitir)$/ },
  ],
  dolum: [
    { yontem: "GET", desen: /^\/api\/yaghane\/gun$/ },
    { yontem: "POST", desen: /^\/api\/yaghane\/hata$/ },
    { yontem: "PUT", desen: new RegExp("^/api/yaghane/sira/" + KIMLIK + "/maske$") },
    { yontem: "POST", desen: new RegExp("^/api/yaghane/sira/" + KIMLIK + "/(bitti|yag|duzelt|geri)$") },
    { yontem: "GET", desen: /^\/api\/yaghane\/nobet$/ },
    { yontem: "POST", desen: /^\/api\/yaghane\/nobet\/(baslat|bitir)$/ },
  ],
  tv: [
    { yontem: "GET", desen: /^\/api\/yaghane\/gun$/ },
    { yontem: "POST", desen: /^\/api\/yaghane\/hata$/ },
  ],
};

/** Saf denetim: verilen cihaz rolü bu yol + yönteme girebilir mi. */
export function cihazIzinli(cihazRol, yol, yontem) {
  const liste = CIHAZ_IZINLI[cihazRol];
  if (!liste) {
    return false;
  }
  if (yol === "/api/yaghane/bidon") {
    return yontem === "GET" || (cihazRol === "ofis" && yontem === "POST");
  }
  for (const k of liste) {
    if (k.yontem === yontem && k.desen.test(yol)) {
      return true;
    }
  }
  return false;
}

/** oturumGerekli içinden çağrılır: cihaz oturumu listede olmayan uca giremez (403, iş çalışmadan). */
export function cihazKapisi(o, request, Hata) {
  if (!o || !o.cihaz_id) {
    return;
  }
  const url = new URL(request.url);
  if (!cihazIzinli(o.cihaz_rol, url.pathname, request.method)) {
    throw new Hata(403, "CIHAZ_YASAK", CIHAZ_YASAK_MESAJ);
  }
}

const HAVUZ_BITIR_ALANLARI = new Set(["op_id", "baslama", "kg"]);
const DOLUM_DUZELT_ALANLARI = new Set(["yag_kg", "asit", "op_id"]);

/** S3 gövde denetimi: dolum /duzelt yalnız yağ/asit alanlarını kabul eder; havuz/dolum teslim/iptal geri alamaz. */
export function cihazGovdeDenetle(o, islem, veri, Hata) {
  if (!o || !o.cihaz_id || !veri || typeof veri !== "object") {
    return;
  }
  if (o.cihaz_rol === "havuz" && islem === "bitti") {
    const ekAlan = Object.keys(veri).some(k => !HAVUZ_BITIR_ALANLARI.has(k));
    const kontrol = "baslama" in veri || "kg" in veri;
    const sayisal = Number.isSafeInteger(veri.baslama) && Number.isFinite(veri.kg);
    if (ekAlan || (kontrol && !sayisal)) {
      throw new Hata(403, "CIHAZ_YASAK", CIHAZ_YASAK_MESAJ);
    }
    return;
  }
  if (o.cihaz_rol === "dolum" && islem === "duzelt") {
    for (const anahtar of Object.keys(veri)) {
      if (!DOLUM_DUZELT_ALANLARI.has(anahtar)) {
        throw new Hata(403, "CIHAZ_YASAK", CIHAZ_YASAK_MESAJ);
      }
    }
    return;
  }
  if (o.cihaz_rol === "havuz" && islem === "geri") {
    if (veri.beklenen !== "isleniyor") {
      throw new Hata(403, "CIHAZ_YASAK", CIHAZ_YASAK_MESAJ);
    }
    return;
  }
  if (o.cihaz_rol === "dolum" && islem === "geri") {
    if (veri.beklenen === "teslim" || veri.beklenen === "iptal") {
      throw new Hata(403, "CIHAZ_YASAK", CIHAZ_YASAK_MESAJ);
    }
  }
}

// ===================================================================== K7 + S4: ANAHTAR UYUŞMAZLIĞI KİLİDİ

/** Gövdede (en çok 3 derinlikte) dolu şifreli alan var mı. */
export function sifreliAlanVarMi(deger, derinlik = 0) {
  if (!deger || typeof deger !== "object" || derinlik > 3) {
    return false;
  }
  if (Array.isArray(deger)) {
    for (const oge of deger) {
      if (sifreliAlanVarMi(oge, derinlik + 1)) {
        return true;
      }
    }
    return false;
  }
  for (const [k, v] of Object.entries(deger)) {
    if (sifreliAlanAdiMi(k) && typeof v === "string" && v.trim() !== "") {
      return true;
    }
    if (v && typeof v === "object" && sifreliAlanVarMi(v, derinlik + 1)) {
      return true;
    }
  }
  return false;
}

/**
 * K7 + S4: Şifreli alan yazan istekte X-Anahtar-Izi başlığı varsa yaghane.anahtar_izi ile tam karşılaştırır
 * (slice yok). Şifreli alan yoksa bugünkü davranış sürer.
 * YD17 (M5-ii): başlık hiç gelmezse CİHAZ oturumunda (o.cihaz_id) şifreli yazım 409 ANAHTAR_IZI_YOK alır: eski sayfa
 * yanlış anahtarla şifreleyip veriyi okunamaz yapmasın. Parola oturumları (tarayıcıda kullanıcı adıyla giriş ve Android
 * Patron; ikisinde de cihaz_id yoktur) bugünkü gibi: başlıksız yazım denetlenmez.
 */
export function anahtarIziDenetle(request, o, veri, Hata) {
  if (!request || !o || !o.anahtar_izi) {
    return;
  }
  const gelen = request.headers.get("X-Anahtar-Izi");
  if (!gelen) {
    if (o.cihaz_id && sifreliAlanVarMi(veri)) {
      throw new Hata(409, "ANAHTAR_IZI_YOK", ANAHTAR_IZI_YOK_MESAJ);
    }
    return;
  }
  if (!sifreliAlanVarMi(veri)) {
    return;
  }
  if (!esit(String(gelen).trim(), String(o.anahtar_izi))) {
    throw new Hata(409, "ANAHTAR_UYUSMAZ", ANAHTAR_UYUSMAZ_MESAJ);
  }
}

// ===================================================================== DOĞRULAMA VE YARDIMCILAR

function cihazAdiOku(deger, Hata) {
  const temiz = String(deger || "").replace(/\s+/g, " ").trim();
  if (temiz.length < 1 || temiz.length > 40) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Cihaz adı 1 ile 40 karakter arasında olmalı.");
  }
  return temiz;
}

function cihazRoluOku(deger, Hata) {
  const rol = String(deger || "").trim().toLowerCase();
  if (!CIHAZ_ROLLER.includes(rol)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Cihaz rolü ofis, kantar, havuz, dolum ya da tv olmalı.");
  }
  return rol;
}

/** Ham sıkıştırılmamış P-256 açık anahtar mı (65 bayt, ilk bayt 0x04, 87 karakter b64u). */
export function acikAnahtarGecerliMi(metin) {
  if (typeof metin !== "string" || !ACIK_ANAHTAR_DESENI.test(metin)) {
    return false;
  }
  try {
    const bayt = unb64u(metin);
    return bayt.length === 65 && bayt[0] === 0x04;
  } catch {
    return false;
  }
}

function kaliciDegerOku(deger) {
  if (deger === true || deger === 1 || deger === "1") {
    return 1;
  }
  if (deger === false || deger === 0 || deger === "0") {
    return 0;
  }
  return null;
}

function surumDegerOku(deger) {
  if (typeof deger !== "string") {
    return null;
  }
  const temiz = deger.trim();
  return SURUM_DESENI.test(temiz) ? temiz : null;
}

async function gocCihazGerekli(db, Hata) {
  if (!(await gocCihazVar(db))) {
    throw new Hata(503, "GOC_GEREKLI", GOC_CIHAZ);
  }
}

async function cihazYonetimGerekli(db, o, Hata) {
  if (o.rol !== "ofis" || o.destek || o.cihaz_id) {
    throw new Hata(403, "YETKI_YOK", "Bu işlemi yalnız yetkili ofis ya da patron yapabilir.");
  }
  await yonetimGerekli(db, o, Hata);
}

/** Gizli cihaz kullanıcısı (~cihaz-<yaghane_id>): giriş yapılamaz, listede görünmez, kullanıcı silinince düşmez. */
async function gizliCihazKullanicisi(db, yaghaneId) {
  const ad = CIHAZ_KULLANICI_ONEKI + yaghaneId;
  const mevcut = await db.prepare("SELECT id FROM kullanici WHERE kullanici_adi = ?").bind(ad).first();
  if (mevcut) {
    return Number(mevcut.id);
  }
  const sahteOzet = "kullanilamaz$" + b64u(rastgele(24));
  await db
    .prepare("INSERT OR IGNORE INTO kullanici (yaghane_id, kullanici_adi, sifre_ozeti, rol) VALUES (?, ?, ?, 'ofis')")
    .bind(yaghaneId, ad, sahteOzet)
    .run();
  const r = await db.prepare("SELECT id FROM kullanici WHERE kullanici_adi = ?").bind(ad).first();
  return Number(r.id);
}

async function cihazOlayiYaz(db, yaghaneId, simdi, kod, kullaniciId, cihazId, islem) {
  if (!(await gocOlayVar(db))) {
    return;
  }
  if (await gocIzVar(db)) {
    await db
      .prepare(
        "INSERT INTO olay (yaghane_id, zaman, kod, kullanici_id, yeni, destek, islem, cihaz_id) VALUES (?, ?, ?, ?, ?, 0, ?, ?)"
      )
      .bind(yaghaneId, simdi, kod, kullaniciId, cihazId, islem || null, cihazId)
      .run();
    return;
  }
  const destekSutunu = await sutunVar(db, "olay", "destek");
  if (destekSutunu) {
    await db
      .prepare(
        "INSERT INTO olay (yaghane_id, zaman, kod, kullanici_id, yeni, destek, islem) VALUES (?, ?, ?, ?, ?, 0, ?)"
      )
      .bind(yaghaneId, simdi, kod, kullaniciId, cihazId, islem || null)
      .run();
    return;
  }
  await db
    .prepare("INSERT INTO olay (yaghane_id, zaman, kod, kullanici_id, yeni) VALUES (?, ?, ?, ?, ?)")
    .bind(yaghaneId, simdi, kod, kullaniciId, cihazId)
    .run();
}

// ===================================================================== YÖNETİM UÇLARI

async function cihazListesi(request, env, simdi, y) {
  const o = await y.oturumGerekli(request, env, simdi);
  await cihazYonetimGerekli(env.DB, o, y.Hata);
  await gocCihazGerekli(env.DB, y.Hata);
  const izVar = await gocIzVar(env.DB);
  const ortakAlan = izVar ? ", c.ortak" : "";
  const r = await env.DB.prepare(
    "SELECT c.id, c.ad, c.rol, c.anahtarli, c.kalici_depolama, c.olusturma, c.son_gorulme, c.son_surum, c.iptal_zaman" +
      ortakAlan +
      ", k.kullanici_adi AS ekleyen " +
      "FROM cihaz c LEFT JOIN kullanici k ON k.id = c.ekleyen_kullanici_id AND k.yaghane_id = c.yaghane_id " +
      "WHERE c.yaghane_id = ? ORDER BY (c.iptal_zaman IS NOT NULL) ASC, c.id DESC"
  )
    .bind(o.yaghane_id)
    .all();
  const cihazlar = (r.results || []).map((c) => {
    const satir = {
      id: Number(c.id),
      ad: c.ad,
      rol: c.rol,
      anahtarli: Number(c.anahtarli) === 1,
      kalici_depolama: c.kalici_depolama === null || c.kalici_depolama === undefined ? null : Number(c.kalici_depolama) === 1,
      olusturma: Number(c.olusturma),
      son_gorulme: Number(c.son_gorulme),
      son_surum: c.son_surum || null,
      iptal_zaman: c.iptal_zaman === null || c.iptal_zaman === undefined ? null : Number(c.iptal_zaman),
      ekleyen: c.ekleyen && !String(c.ekleyen).startsWith("~") ? c.ekleyen : null,
    };
    if (izVar) {
      satir.ortak = Number(c.ortak) === 1;
    }
    return satir;
  });
  return y.json({ cihazlar });
}

/** POST /api/yaghane/cihazlar/davet — S1: patron_acik_anahtar zorunlu; belirteç 32 bayt (D1'de yalnız özeti). */
async function davetOlustur(request, env, simdi, y) {
  const o = await y.oturumGerekli(request, env, simdi);
  await cihazYonetimGerekli(env.DB, o, y.Hata);
  await gocCihazGerekli(env.DB, y.Hata);
  const veri = await y.govdeOku(request);
  const ad = cihazAdiOku(veri.ad, y.Hata);
  const rol = cihazRoluOku(veri.rol, y.Hata);
  if (!acikAnahtarGecerliMi(veri.patron_acik_anahtar)) {
    throw new y.Hata(400, "GECERSIZ_ISTEK", "Geçerli geçici açık anahtar (patron_acik_anahtar) gerekli.");
  }
  const anahtarli = ANAHTARLI_ROLLER.has(rol);
  if (anahtarli && !o.anahtar_izi) {
    throw new y.Hata(409, "ANAHTAR_YOK", "Önce fabrika anahtarı oluşturulmalı.");
  }
  const belirtec = b64u(rastgele(32));
  const ozet = await sha256(belirtec);
  const bitis = simdi + DAVET_OMRU_MS;
  const r = await env.DB.prepare(
    "INSERT INTO davet (ozet, yaghane_id, rol, ad, olusturma, bitis, durum, ekleyen_kullanici_id, patron_acik_anahtar) " +
      "VALUES (?, ?, ?, ?, ?, ?, 'yeni', ?, ?)"
  )
    .bind(ozet, o.yaghane_id, rol, ad, simdi, bitis, o.kullanici_id, veri.patron_acik_anahtar)
    .run();
  await veriSurumArtir(env.DB, o.yaghane_id);
  const id = Number(r.meta.last_row_id);
  return y.json({ id, belirtec, rol, ad, anahtarli, bitis }, 201);
}

async function davetListesi(request, env, simdi, y) {
  const o = await y.oturumGerekli(request, env, simdi);
  await cihazYonetimGerekli(env.DB, o, y.Hata);
  await gocCihazGerekli(env.DB, y.Hata);
  const r = await env.DB.prepare(
    "SELECT id, ad, rol, durum, olusturma, bitis, patron_acik_anahtar, cihaz_acik_anahtar " +
      "FROM davet WHERE yaghane_id = ? AND durum IN ('yeni', 'bekliyor', 'onaylandi') AND bitis > ? ORDER BY id DESC"
  )
    .bind(o.yaghane_id, simdi)
    .all();
  const davetler = (r.results || []).map((d) => ({
    id: Number(d.id),
    ad: d.ad,
    rol: d.rol,
    anahtarli: ANAHTARLI_ROLLER.has(d.rol),
    durum: d.durum,
    olusturma: Number(d.olusturma),
    bitis: Number(d.bitis),
    patron_acik_anahtar: d.patron_acik_anahtar || null,
    cihaz_acik_anahtar: d.cihaz_acik_anahtar || null,
  }));
  return y.json({ davetler });
}

async function davetOnayla(request, env, simdi, id, y) {
  const o = await y.oturumGerekli(request, env, simdi);
  await cihazYonetimGerekli(env.DB, o, y.Hata);
  await gocCihazGerekli(env.DB, y.Hata);
  const veri = await y.govdeOku(request);
  const d = await env.DB.prepare(
    "SELECT id, yaghane_id, rol, ad, bitis, durum, patron_acik_anahtar, cihaz_acik_anahtar FROM davet WHERE id = ? AND yaghane_id = ?"
  )
    .bind(id, o.yaghane_id)
    .first();
  if (!d) {
    throw new y.Hata(404, "YOK", "Davet bulunamadı.");
  }
  if (d.durum !== "bekliyor" || Number(d.bitis) <= simdi) {
    throw new y.Hata(409, "DAVET_GECERSIZ", "Bu davet onaylanacak durumda değil ya da süresi dolmuş.");
  }
  if (typeof veri.patron_acik_anahtar !== "string" || !esit(veri.patron_acik_anahtar, String(d.patron_acik_anahtar || ""))) {
    throw new y.Hata(409, "ANAHTAR_UYUSMAZ", "Geçici açık anahtar davettekiyle uyuşmuyor; yeni davet açın.");
  }
  const anahtarli = ANAHTARLI_ROLLER.has(d.rol);
  let sifreliAnahtar = null;
  if (anahtarli) {
    if (typeof veri.sifreli_anahtar !== "string" || !SIFRELI_ANAHTAR_DESENI.test(veri.sifreli_anahtar)) {
      throw new y.Hata(400, "GECERSIZ_ISTEK", d.rol === "havuz" ? "Yeni davet açın." : "Anahtarlı cihaz için şifreli fabrika anahtarı gerekli.");
    }
    sifreliAnahtar = veri.sifreli_anahtar;
  } else if (veri.sifreli_anahtar !== undefined && veri.sifreli_anahtar !== null && veri.sifreli_anahtar !== "") {
    throw new y.Hata(400, "GECERSIZ_ISTEK", "Bu cihaz rolü fabrika anahtarı alamaz.");
  }
  const cRes = await env.DB.prepare(
    "INSERT INTO cihaz (yaghane_id, ad, rol, anahtarli, olusturma, son_gorulme, ekleyen_kullanici_id) " +
      "VALUES (?, ?, ?, ?, ?, ?, ?)"
  )
    .bind(o.yaghane_id, d.ad, d.rol, anahtarli ? 1 : 0, simdi, simdi, o.kullanici_id)
    .run();
  const cihazId = Number(cRes.meta.last_row_id);
  const uRes = await env.DB.prepare(
    "UPDATE davet SET durum = 'onaylandi', onaylayan_kullanici_id = ?, sifreli_anahtar = ?, cihaz_id = ?, onay_zaman = ? " +
      "WHERE id = ? AND yaghane_id = ? AND durum = 'bekliyor' AND bitis > ?"
  )
    .bind(o.kullanici_id, sifreliAnahtar, cihazId, simdi, id, o.yaghane_id, simdi)
    .run();
  if (uRes.meta.changes !== 1) {
    await env.DB.prepare("DELETE FROM cihaz WHERE id = ?").bind(cihazId).run();
    throw new y.Hata(409, "DAVET_GECERSIZ", "Davet zaten işlenmiş ya da süresi dolmuş.");
  }
  await cihazOlayiYaz(env.DB, o.yaghane_id, simdi, "CIHAZ_EKLENDI", o.kullanici_id, cihazId, d.rol);
  await veriSurumArtir(env.DB, o.yaghane_id);
  return y.json({ ok: true, id, cihaz_id: cihazId, durum: "onaylandi" });
}

async function davetReddet(request, env, simdi, id, y) {
  const o = await y.oturumGerekli(request, env, simdi);
  await cihazYonetimGerekli(env.DB, o, y.Hata);
  await gocCihazGerekli(env.DB, y.Hata);
  await y.govdeOku(request);
  const r = await env.DB.prepare(
    "UPDATE davet SET durum = 'reddedildi', patron_acik_anahtar = NULL, cihaz_acik_anahtar = NULL, sifreli_anahtar = NULL, eslesme_ozet = NULL " +
      "WHERE id = ? AND yaghane_id = ? AND durum IN ('yeni', 'bekliyor')"
  )
    .bind(id, o.yaghane_id)
    .run();
  if (r.meta.changes !== 1) {
    throw new y.Hata(404, "YOK", "Açık davet bulunamadı.");
  }
  await veriSurumArtir(env.DB, o.yaghane_id);
  return y.json({ ok: true, id, durum: "reddedildi" });
}

/** DELETE /api/yaghane/cihazlar/:id — S2: iptal_zaman yazılır; oturum satırı 30 gün kalır ki cihaz 401 CIHAZ_IPTAL alsın. */
async function cihazIptal(request, env, simdi, id, y) {
  const o = await y.oturumGerekli(request, env, simdi);
  await cihazYonetimGerekli(env.DB, o, y.Hata);
  await gocCihazGerekli(env.DB, y.Hata);
  const c = await env.DB.prepare("SELECT id, rol, iptal_zaman FROM cihaz WHERE id = ? AND yaghane_id = ?")
    .bind(id, o.yaghane_id)
    .first();
  if (!c) {
    throw new y.Hata(404, "YOK", "Cihaz bulunamadı.");
  }
  if (c.iptal_zaman !== null && c.iptal_zaman !== undefined) {
    return y.json({ ok: true, id, iptal_zaman: Number(c.iptal_zaman) });
  }
  const toplu = [
    env.DB.prepare("UPDATE cihaz SET iptal_zaman = ? WHERE id = ? AND yaghane_id = ? AND iptal_zaman IS NULL")
      .bind(simdi, id, o.yaghane_id),
    env.DB.prepare(
      "UPDATE davet SET durum = 'reddedildi', patron_acik_anahtar = NULL, cihaz_acik_anahtar = NULL, sifreli_anahtar = NULL, eslesme_ozet = NULL " +
        "WHERE cihaz_id = ? AND yaghane_id = ? AND durum = 'onaylandi'"
    ).bind(id, o.yaghane_id),
  ];
  const surumSorgu = await veriSurumSorgusu(env.DB, o.yaghane_id);
  if (surumSorgu) {
    toplu.push(surumSorgu);
  }
  await env.DB.batch(toplu);
  await cihazNobetiniKapat(env.DB, o.yaghane_id, id, simdi, "cihaz_iptal");
  // YD19 (E2): iptal edilen cihazın kullanılmamış yedek kodları geçersiz olur (göç yoksa sahip bilinmez, işlem yok).
  await cihazYedekleriniSil(env.DB, o.yaghane_id, id);
  await cihazOlayiYaz(env.DB, o.yaghane_id, simdi, "CIHAZ_IPTAL", o.kullanici_id, id, c.rol);
  return y.json({ ok: true, id, iptal_zaman: simdi });
}

/** PUT /api/yaghane/cihazlar/:id/ortak { ortak: 0|1|boolean } — YD15: ortak cihaz anahtarı (yonetimGerekli). */
async function cihazOrtakDegistir(request, env, simdi, id, y) {
  const o = await y.oturumGerekli(request, env, simdi);
  await cihazYonetimGerekli(env.DB, o, y.Hata);
  await gocCihazGerekli(env.DB, y.Hata);
  if (!(await gocIzVar(env.DB))) {
    throw new y.Hata(503, "GOC_GEREKLI", GOC_IZ);
  }
  const veri = await y.govdeOku(request);
  const val = kaliciDegerOku(veri.ortak);
  if (val === null) {
    throw new y.Hata(400, "GECERSIZ_ISTEK", "ortak 0 ya da 1 olmalı.");
  }
  const c = await env.DB.prepare("SELECT id, rol, iptal_zaman, ortak FROM cihaz WHERE id = ? AND yaghane_id = ?")
    .bind(id, o.yaghane_id)
    .first();
  if (!c) {
    throw new y.Hata(404, "YOK", "Cihaz bulunamadı.");
  }
  if (c.iptal_zaman !== null && c.iptal_zaman !== undefined) {
    throw new y.Hata(409, "CAKISMA", "İptal edilmiş cihaz değiştirilemez.");
  }
  if (c.rol === "tv" && val === 1) {
    throw new y.Hata(400, "GECERSIZ_ISTEK", "TV ekranı ortak cihaz yapılamaz.");
  }
  await env.DB.prepare("UPDATE cihaz SET ortak = ? WHERE id = ? AND yaghane_id = ?").bind(val, id, o.yaghane_id).run();
  if (val === 0 && Number(c.ortak) === 1) {
    await cihazNobetiniKapat(env.DB, o.yaghane_id, id, simdi, "elle");
  }
  await veriSurumArtir(env.DB, o.yaghane_id);
  return y.json({ ok: true, id, ortak: val === 1 });
}

/** POST /api/yaghane/kurtarma-karti — K6: yalnız zaman işareti saklanır, parola/anahtar gelmez. */
async function kurtarmaKartiOnayla(request, env, simdi, y) {
  const o = await y.oturumGerekli(request, env, simdi);
  await cihazYonetimGerekli(env.DB, o, y.Hata);
  await gocCihazGerekli(env.DB, y.Hata);
  await y.govdeOku(request);
  if (!o.anahtar_izi) {
    throw new y.Hata(409, "ANAHTAR_YOK", "Önce fabrika anahtarı oluşturulmalı.");
  }
  await env.DB.prepare("UPDATE yaghane SET kurtarma_karti_zaman = ? WHERE id = ?").bind(simdi, o.yaghane_id).run();
  await veriSurumArtir(env.DB, o.yaghane_id);
  return y.json({ ok: true, kurtarma_karti_zaman: simdi });
}

// ===================================================================== KURULUM UÇLARI (/api/kur/*, oturumsuz)

async function kurHizDenetle(request, env, simdi, y) {
  const ipKey = "c:" + (await ipOzeti(request, y.gizliTuz(), simdi));
  const d = await denemeSayisi(env.DB, ipKey, simdi, KUR_PENCERE_MS);
  if (d.n >= KUR_IP_SINIRI) {
    const bekle = Math.max(1, Math.ceil((d.ilk + KUR_PENCERE_MS - simdi) / 1000));
    throw new y.Hata(429, "COK_DENEME", "Çok fazla kurulum denemesi. Biraz bekle.", { bekle_sn: bekle });
  }
  await denemeYaz(env.DB, ipKey, simdi);
}

async function kurEsles(request, env, simdi, y) {
  await gocCihazGerekli(env.DB, y.Hata);
  await kurHizDenetle(request, env, simdi, y);
  const veri = await y.govdeOku(request);
  const belirtec = String(veri.belirtec || "");
  if (!BELIRTEC_DESENI.test(belirtec)) {
    throw new y.Hata(410, "DAVET_GECERSIZ", "Davet geçersiz ya da süresi dolmuş.");
  }
  if (!acikAnahtarGecerliMi(veri.cihaz_acik_anahtar)) {
    throw new y.Hata(400, "GECERSIZ_ISTEK", "Geçerli cihaz açık anahtarı gerekli.");
  }
  const ozet = await sha256(belirtec);
  const d = await env.DB.prepare(
    "SELECT d.id, d.yaghane_id, d.rol, d.ad, d.bitis, d.durum, d.patron_acik_anahtar, y.ad AS fabrika_ad, y.kisa_ad " +
      "FROM davet d JOIN yaghane y ON y.id = d.yaghane_id WHERE d.ozet = ?"
  )
    .bind(ozet)
    .first();
  if (!d || Number(d.bitis) <= simdi || d.durum === "reddedildi" || d.durum === "tamamlandi") {
    throw new y.Hata(410, "DAVET_GECERSIZ", "Davet geçersiz ya da süresi dolmuş.");
  }
  if (d.durum !== "yeni") {
    throw new y.Hata(409, "DAVET_KULLANILDI", "Bu davet başka bir cihaz tarafından kullanılıyor.");
  }
  const eslesmeJetonu = b64u(rastgele(32));
  const eslesmeOzet = await sha256(eslesmeJetonu);
  const r = await env.DB.prepare(
    "UPDATE davet SET durum = 'bekliyor', cihaz_acik_anahtar = ?, eslesme_ozet = ? WHERE id = ? AND durum = 'yeni' AND bitis > ?"
  )
    .bind(veri.cihaz_acik_anahtar, eslesmeOzet, d.id, simdi)
    .run();
  if (r.meta.changes !== 1) {
    throw new y.Hata(409, "DAVET_KULLANILDI", "Bu davet başka bir cihaz tarafından kullanılıyor.");
  }
  await veriSurumArtir(env.DB, Number(d.yaghane_id));
  return y.json({
    davet_id: Number(d.id),
    durum: "bekliyor",
    fabrika_ad: d.fabrika_ad,
    kisa_ad: d.kisa_ad,
    rol: d.rol,
    cihaz_ad: d.ad,
    anahtarli: ANAHTARLI_ROLLER.has(d.rol),
    patron_acik_anahtar: d.patron_acik_anahtar,
    eslesme_jetonu: eslesmeJetonu,
    bitis: Number(d.bitis),
  });
}

async function davetVeJetonBul(db, veri, Hata) {
  const belirtec = String(veri.belirtec || "");
  const jeton = String(veri.eslesme_jetonu || "");
  if (!BELIRTEC_DESENI.test(belirtec) || !BELIRTEC_DESENI.test(jeton)) {
    throw new Hata(410, "DAVET_GECERSIZ", "Davet geçersiz ya da süresi dolmuş.");
  }
  const ozet = await sha256(belirtec);
  const jetonOzet = await sha256(jeton);
  const d = await db
    .prepare(
      "SELECT d.id, d.yaghane_id, d.rol, d.ad, d.bitis, d.durum, d.patron_acik_anahtar, d.eslesme_ozet, " +
        "d.sifreli_anahtar, d.cihaz_id, y.kisa_ad, y.anahtar_izi " +
        "FROM davet d JOIN yaghane y ON y.id = d.yaghane_id WHERE d.ozet = ?"
    )
    .bind(ozet)
    .first();
  if (!d || d.durum === "reddedildi" || d.durum === "tamamlandi") {
    throw new Hata(410, "DAVET_GECERSIZ", "Davet geçersiz ya da süresi dolmuş.");
  }
  if (!d.eslesme_ozet || !esit(jetonOzet, String(d.eslesme_ozet))) {
    throw new Hata(403, "DAVET_YETKISIZ", "Bu eşleşme isteği başka bir cihaza ait.");
  }
  return d;
}

async function kurDurum(request, env, simdi, y) {
  await gocCihazGerekli(env.DB, y.Hata);
  const veri = await y.govdeOku(request);
  const d = await davetVeJetonBul(env.DB, veri, y.Hata);
  if (Number(d.bitis) <= simdi) {
    throw new y.Hata(410, "DAVET_GECERSIZ", "Davetin süresi doldu.");
  }
  if (d.durum === "bekliyor") {
    return y.json({
      durum: "bekliyor",
      patron_acik_anahtar: d.patron_acik_anahtar,
      anahtar_izi: null,
      sifreli_anahtar: null,
    });
  }
  if (d.durum === "onaylandi") {
    let anahtarli = ANAHTARLI_ROLLER.has(d.rol);
    if (d.cihaz_id) {
      const c = await env.DB.prepare("SELECT iptal_zaman, anahtarli FROM cihaz WHERE id = ?").bind(d.cihaz_id).first();
      if (!c || c.iptal_zaman !== null) {
        throw new y.Hata(410, "DAVET_GECERSIZ", "Cihaz iptal edildi.");
      }
      if (d.rol === "havuz") {
        anahtarli = Number(c.anahtarli) === 1;
      }
    }
    return y.json({
      durum: "onaylandi",
      ...(d.rol === "havuz" ? { anahtarli } : {}),
      patron_acik_anahtar: d.patron_acik_anahtar,
      anahtar_izi: d.anahtar_izi || null,
      sifreli_anahtar: anahtarli ? d.sifreli_anahtar : null,
    });
  }
  throw new y.Hata(410, "DAVET_GECERSIZ", "Davet geçersiz ya da süresi dolmuş.");
}

async function kurTamamla(request, env, simdi, y) {
  await gocCihazGerekli(env.DB, y.Hata);
  const veri = await y.govdeOku(request);
  const d = await davetVeJetonBul(env.DB, veri, y.Hata);
  if (d.durum !== "onaylandi" || Number(d.bitis) <= simdi || !d.cihaz_id) {
    throw new y.Hata(410, "DAVET_GECERSIZ", "Davet tamamlanacak durumda değil ya da süresi dolmuş.");
  }
  const c = await env.DB.prepare("SELECT id, iptal_zaman FROM cihaz WHERE id = ? AND yaghane_id = ?")
    .bind(d.cihaz_id, d.yaghane_id)
    .first();
  if (!c || c.iptal_zaman !== null) {
    await env.DB.prepare(
      "UPDATE davet SET durum = 'reddedildi', patron_acik_anahtar = NULL, cihaz_acik_anahtar = NULL, sifreli_anahtar = NULL, eslesme_ozet = NULL WHERE id = ?"
    )
      .bind(d.id)
      .run();
    throw new y.Hata(410, "DAVET_GECERSIZ", "Cihaz iptal edildi.");
  }
  const u = await env.DB.prepare(
    "UPDATE davet SET durum = 'tamamlandi', tamam_zaman = ?, patron_acik_anahtar = NULL, cihaz_acik_anahtar = NULL, sifreli_anahtar = NULL, eslesme_ozet = NULL " +
      "WHERE id = ? AND durum = 'onaylandi' AND bitis > ?"
  )
    .bind(simdi, d.id, simdi)
    .run();
  if (u.meta.changes !== 1) {
    throw new y.Hata(410, "DAVET_GECERSIZ", "Davet zaten tamamlanmış ya da süresi dolmuş.");
  }
  const kalici = kaliciDegerOku(veri.kalici_depolama);
  const surum = surumDegerOku(veri.surum);
  await env.DB.prepare("UPDATE cihaz SET kalici_depolama = ?, son_surum = ?, son_gorulme = ? WHERE id = ?")
    .bind(kalici, surum, simdi, d.cihaz_id)
    .run();
  const kullaniciId = await gizliCihazKullanicisi(env.DB, d.yaghane_id);
  const cerezDeger = await cihazOturumuAc(env.DB, kullaniciId, d.cihaz_id);
  return y.json(
    {
      ok: true,
      cihaz_id: Number(d.cihaz_id),
      rol: d.rol,
      kisa_ad: d.kisa_ad,
      hedef: cihazHedefi(d.rol),
    },
    200,
    { "Set-Cookie": cihazOturumCerezi(cerezDeger) }
  );
}

// ===================================================================== YÖNLENDİRME, /gun VE TEMİZLİK

/** /api/kur/*, /api/yaghane/cihazlar* ve /api/yaghane/kurtarma-karti uçlarını yönetir; eşleşmezse null. */
export async function cihazIstegi(yol, yontem, request, env, simdi, y) {
  if (yol === "/api/kur/esles" && yontem === "POST") {
    return await kurEsles(request, env, simdi, y);
  }
  if (yol === "/api/kur/durum" && yontem === "POST") {
    return await kurDurum(request, env, simdi, y);
  }
  if (yol === "/api/kur/tamamla" && yontem === "POST") {
    return await kurTamamla(request, env, simdi, y);
  }
  if (yol === "/api/yaghane/cihazlar" && yontem === "GET") {
    return await cihazListesi(request, env, simdi, y);
  }
  if (yol === "/api/yaghane/cihazlar/davet" && yontem === "POST") {
    return await davetOlustur(request, env, simdi, y);
  }
  if (yol === "/api/yaghane/cihazlar/davetler" && yontem === "GET") {
    return await davetListesi(request, env, simdi, y);
  }
  const onay = new RegExp("^/api/yaghane/cihazlar/davet/" + KIMLIK + "/onayla$").exec(yol);
  if (onay && yontem === "POST") {
    return await davetOnayla(request, env, simdi, Number(onay[1]), y);
  }
  const red = new RegExp("^/api/yaghane/cihazlar/davet/" + KIMLIK + "/reddet$").exec(yol);
  if (red && yontem === "POST") {
    return await davetReddet(request, env, simdi, Number(red[1]), y);
  }
  const ortakYol = new RegExp("^/api/yaghane/cihazlar/" + KIMLIK + "/ortak$").exec(yol);
  if (ortakYol && yontem === "PUT") {
    return await cihazOrtakDegistir(request, env, simdi, Number(ortakYol[1]), y);
  }
  const sil = new RegExp("^/api/yaghane/cihazlar/" + KIMLIK + "$").exec(yol);
  if (sil && yontem === "DELETE") {
    return await cihazIptal(request, env, simdi, Number(sil[1]), y);
  }
  if (yol === "/api/yaghane/kurtarma-karti" && yontem === "POST") {
    return await kurtarmaKartiOnayla(request, env, simdi, y);
  }
  return null;
}

/**
 * /api/yaghane/gun cevabına YD11 alanları ekler (göç yoksa boş döner):
 * - kurtarma_karti_zaman: number | null
 * - cihaz: yalnız cihaz oturumunda { id, ad, rol, anahtarli } + 15 dk aralıkla son_gorulme/son_surum ve çerez yenileme
 * - bekleyen_davetler: yalnız yetkili ofis/patron oturumunda eşleşme bekleyen davetler
 */
export async function cihazGunAlani(db, o, request, simdi, ySatir = null) {
  if (!(await gocCihazVar(db))) {
    return { ek: {}, cerez: null };
  }
  const ek = {};
  let cerez = null;
  const yOku = ySatir || (await db.prepare("SELECT kurtarma_karti_zaman FROM yaghane WHERE id = ?").bind(o.yaghane_id).first());
  ek.kurtarma_karti_zaman =
    yOku && yOku.kurtarma_karti_zaman !== null && yOku.kurtarma_karti_zaman !== undefined
      ? Number(yOku.kurtarma_karti_zaman)
      : null;
  if (o.cihaz_id) {
    ek.cihaz = {
      id: o.cihaz_id,
      ad: o.cihaz_ad,
      rol: o.cihaz_rol,
      anahtarli: Boolean(o.cihaz_anahtarli),
    };
    if (await gocIzVar(db)) {
      ek.cihaz.ortak = Boolean(o.cihaz_ortak);
      ek.cihaz.nobet = o.nobet || null;
    }
    const gelenSurum = surumDegerOku(request ? request.headers.get("X-ZS-Surum") : null);
    const sureDoldu = simdi - Number(o.cihaz_son_gorulme || 0) >= CIHAZ_GORULME_ARALIK_MS;
    const surumDegisti = Boolean(gelenSurum && gelenSurum !== o.cihaz_son_surum);
    if (sureDoldu || surumDegisti) {
      const yeniSurum = gelenSurum || o.cihaz_son_surum || null;
      await db
        .prepare("UPDATE cihaz SET son_gorulme = ?, son_surum = ? WHERE id = ?")
        .bind(simdi, yeniSurum, o.cihaz_id)
        .run()
        .catch(() => null);
      const mevcutCerez = request ? cerezOku(request) : "";
      if (mevcutCerez) {
        cerez = cihazOturumCerezi(mevcutCerez);
      }
    }
    return { ek, cerez };
  }
  if (o.rol === "ofis" && !o.destek) {
    const yetkili = o.patron || !(await yonetimPatronMu(db, o.yaghane_id));
    if (yetkili) {
      const r = await db
        .prepare(
          "SELECT id, ad, rol, olusturma, bitis, patron_acik_anahtar, cihaz_acik_anahtar " +
            "FROM davet WHERE yaghane_id = ? AND durum = 'bekliyor' AND bitis > ? ORDER BY id ASC"
        )
        .bind(o.yaghane_id, simdi)
        .all();
      ek.bekleyen_davetler = (r.results || []).map((d) => ({
        id: Number(d.id),
        ad: d.ad,
        rol: d.rol,
        anahtarli: ANAHTARLI_ROLLER.has(d.rol),
        olusturma: Number(d.olusturma),
        bitis: Number(d.bitis),
        patron_acik_anahtar: d.patron_acik_anahtar,
        cihaz_acik_anahtar: d.cihaz_acik_anahtar,
      }));
    }
  }
  return { ek, cerez };
}

/**
 * Saatlik temizlik (temizlik.mjs):
 * 1) Süresi dolan davetlerin açık/şifreli anahtar ve eşleşme özetini hemen NULL yapar; 24 saatlik eski davetleri siler.
 * 2) 60 gün görülmeyen etkin cihazları iptal eder ve olay tablosuna CIHAZ_IPTAL ('zaman_asimi') yazar.
 * 3) İptalinden 30 gün geçmiş cihazların ölü oturum satırlarını siler (ilk 30 gün 401 CIHAZ_IPTAL garantisi).
 */
export async function cihazTemizle(db, simdi) {
  if (!(await gocCihazVar(db))) {
    return;
  }
  await db
    .prepare(
      "UPDATE davet SET patron_acik_anahtar = NULL, cihaz_acik_anahtar = NULL, sifreli_anahtar = NULL, eslesme_ozet = NULL " +
        "WHERE bitis <= ? AND (patron_acik_anahtar IS NOT NULL OR cihaz_acik_anahtar IS NOT NULL OR sifreli_anahtar IS NOT NULL OR eslesme_ozet IS NOT NULL)"
    )
    .bind(simdi)
    .run();
  await db.prepare("DELETE FROM davet WHERE bitis <= ?").bind(simdi - DAVET_TEMIZLIK_OMRU_MS).run();
  const esik = simdi - CIHAZ_OMUR_MS;
  const eski = await db
    .prepare("SELECT id, yaghane_id FROM cihaz WHERE iptal_zaman IS NULL AND son_gorulme <= ?")
    .bind(esik)
    .all();
  for (const c of eski.results || []) {
    const r = await db
      .prepare("UPDATE cihaz SET iptal_zaman = ? WHERE id = ? AND iptal_zaman IS NULL")
      .bind(simdi, c.id)
      .run();
    if (r.meta.changes === 1) {
      await cihazNobetiniKapat(db, c.yaghane_id, Number(c.id), simdi, "cihaz_iptal");
      await cihazOlayiYaz(db, c.yaghane_id, simdi, "CIHAZ_IPTAL", null, Number(c.id), "zaman_asimi");
    }
  }
  await db
    .prepare(
      "DELETE FROM oturum WHERE cihaz_id IN (SELECT id FROM cihaz WHERE iptal_zaman IS NOT NULL AND iptal_zaman <= ?)"
    )
    .bind(simdi - IPTAL_OTURUM_OMRU_MS)
    .run();
}
