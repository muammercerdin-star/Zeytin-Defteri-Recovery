// Şifre özeti, oturum, deneme sınırı, token ve kod üretimi. Yalnız WebCrypto; loga hiçbir şey yazılmaz.
import { DAKIKA, GUN_MS } from "./zaman.mjs";
import { gocSorguYukuHazir, sutunVar } from "./sema.mjs";

const encoder = new TextEncoder();

/** Cloudflare Workers PBKDF2'yi en çok 100.000 tekrarla çalıştırır. Tekrar sayısı özetin içinde saklanır. */
export const PBKDF2_EN_COK = 100000;
export const PBKDF2_VARSAYILAN = 100000;
export const OTURUM_GUN = 30;
export const OTURUM_CEREZI = "zs_oturum";
export const CIHAZ_OTURUM_BITIS = 4102444800000;
export const CIHAZ_CEREZ_SN = 400 * 24 * 60 * 60;
export const CIHAZ_OMUR_MS = 60 * GUN_MS;
export const GIRIS_PENCERE_MS = 10 * DAKIKA;
export const GIRIS_HATA_SINIRI = 5;
export const BUL_PENCERE_MS = 10 * DAKIKA;
export const BUL_SINIRI = 10;

export function b64u(bytes) {
  let s = "";
  for (const b of bytes) {
    s += String.fromCharCode(b);
  }
  return btoa(s).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

export function unb64u(text) {
  const padded = text.replaceAll("-", "+").replaceAll("_", "/");
  const raw = atob(padded);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export function rastgele(n) {
  return crypto.getRandomValues(new Uint8Array(n));
}

export async function sha256(text) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(text));
  return b64u(new Uint8Array(digest));
}

export async function hmac(anahtar, text) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(anahtar), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(text));
  return b64u(new Uint8Array(sig));
}

/** Sabit süreli karşılaştırma (özetler aynı uzunlukta). */
export function esit(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) {
    return false;
  }
  let fark = 0;
  for (let i = 0; i < a.length; i++) {
    fark |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return fark === 0;
}

async function pbkdf2(sifre, tuz, tekrar) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(sifre), "PBKDF2", false, ["deriveBits"]);
  const params = { name: "PBKDF2", hash: "SHA-256", salt: tuz, iterations: tekrar };
  const bits = await crypto.subtle.deriveBits(params, key, 256);
  return b64u(new Uint8Array(bits));
}

/** "pbkdf2-sha256$<tekrar>$<tuz>$<özet>" */
export async function sifreOzeti(sifre, tekrar = PBKDF2_VARSAYILAN) {
  if (!Number.isInteger(tekrar) || tekrar < 1000 || tekrar > PBKDF2_EN_COK) {
    throw new Error("PBKDF2_TEKRAR");
  }
  const tuz = rastgele(16);
  const ozet = await pbkdf2(sifre, tuz, tekrar);
  return "pbkdf2-sha256$" + tekrar + "$" + b64u(tuz) + "$" + ozet;
}

export async function sifreDogru(sifre, kayit) {
  if (typeof sifre !== "string" || typeof kayit !== "string") {
    return false;
  }
  const parca = kayit.split("$");
  if (parca.length !== 4 || parca[0] !== "pbkdf2-sha256") {
    return false;
  }
  const tekrar = Number(parca[1]);
  if (!Number.isInteger(tekrar) || tekrar < 1000 || tekrar > PBKDF2_EN_COK) {
    return false;
  }
  const ozet = await pbkdf2(sifre, unb64u(parca[2]), tekrar);
  return esit(ozet, parca[3]);
}

/** Çiftçi linkindeki token: 128 bit, 22 karakter. Tahmin edilemez. */
export function yeniToken() {
  return b64u(rastgele(16));
}

export function tokenBicimi(text) {
  return typeof text === "string" && /^[A-Za-z0-9_-]{22}$/.test(text);
}

/** 4 haneli RASTGELE kod (ardışık değil). Tekilliği veritabanı sağlar. */
export function yeniKod() {
  const sayi = new Uint32Array(1);
  crypto.getRandomValues(sayi);
  const n = 1000 + (sayi[0] % 9000);
  return String(n);
}

export function kodBicimi(text) {
  return typeof text === "string" && /^[0-9]{4}$/.test(text);
}

/** IP saklanmaz: gizli tuz + günle HMAC'lenmiş özeti yalnız deneme sınırı için 1 gün durur. */
export async function ipOzeti(request, gizliTuz, simdi) {
  const ip = request.headers.get("CF-Connecting-IP") || "yerel";
  const gun = Math.floor(simdi / GUN_MS);
  return hmac(gizliTuz, "ip|" + gun + "|" + ip);
}

/** Elle girişin ikinci bilgisi (telefonun son 2 hanesi): satıra özel tuz + gizli tuzla HMAC. Düz yazı saklanmaz. */
export async function bulOzeti(gizliTuz, satirTuzu, kod, ek) {
  return hmac(gizliTuz, "bul|" + satirTuzu + "|" + kod + "|" + ek);
}

/** Son pencerede kaç hata/deneme var? */
export async function denemeSayisi(db, anahtar, simdi, pencere) {
  const row = await db
    .prepare("SELECT COUNT(*) AS n, MIN(zaman) AS ilk FROM giris_deneme WHERE anahtar = ? AND zaman > ?")
    .bind(anahtar, simdi - pencere)
    .first();
  return { n: Number(row?.n || 0), ilk: Number(row?.ilk || simdi) };
}

export async function denemeYaz(db, anahtar, simdi) {
  await db.prepare("INSERT INTO giris_deneme (anahtar, zaman) VALUES (?, ?)").bind(anahtar, simdi).run();
}

export async function denemeleriSil(db, anahtar) {
  await db.prepare("DELETE FROM giris_deneme WHERE anahtar = ?").bind(anahtar).run();
}

export function oturumCerezi(deger, simdi) {
  const yas = OTURUM_GUN * 24 * 60 * 60;
  void simdi;
  return OTURUM_CEREZI + "=" + deger + "; Path=/; Max-Age=" + yas + "; HttpOnly; Secure; SameSite=Strict";
}

export function oturumSilCerezi() {
  return OTURUM_CEREZI + "=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict";
}

/** Cihaz oturumu çerezi: tarayıcı tavanı 400 gün, etkin kullanımda /gun ile kayarak yenilenir. */
export function cihazOturumCerezi(deger) {
  return OTURUM_CEREZI + "=" + deger + "; Path=/; Max-Age=" + CIHAZ_CEREZ_SN + "; HttpOnly; Secure; SameSite=Strict";
}

export function cerezOku(request) {
  const header = request.headers.get("Cookie") || "";
  for (const parca of header.split(";")) {
    const [ad, ...deger] = parca.trim().split("=");
    if (ad === OTURUM_CEREZI) {
      return deger.join("=");
    }
  }
  return "";
}

/** Oturum açar: tarayıcıya rastgele değer, veritabanına yalnız özeti. */
export async function oturumAc(db, kullaniciId, simdi) {
  const deger = b64u(rastgele(32));
  const ozet = await sha256(deger);
  const bitis = simdi + OTURUM_GUN * GUN_MS;
  await db.prepare("INSERT INTO oturum (ozet, kullanici_id, bitis) VALUES (?, ?, ?)").bind(ozet, kullaniciId, bitis).run();
  return deger;
}

/** Cihaz oturumu açar: süre bitmez (2100); cihaz iptal edilince ya da 60 gün görülmeyince düşer. */
export async function cihazOturumuAc(db, kullaniciId, cihazId) {
  const deger = b64u(rastgele(32));
  const ozet = await sha256(deger);
  await db
    .prepare("INSERT INTO oturum (ozet, kullanici_id, bitis, cihaz_id) VALUES (?, ?, ?, ?)")
    .bind(ozet, kullaniciId, CIHAZ_OTURUM_BITIS, cihazId)
    .run();
  return deger;
}

function cihazSunucuRolu(cihazRol) {
  if (cihazRol === "ofis" || cihazRol === "kantar") {
    return "ofis";
  }
  if (cihazRol === "havuz" || cihazRol === "dolum") {
    return "havuzcu";
  }
  return "tv";
}

/**
 * Çerezden oturum: kullanıcı, rol, patron işareti ve yağhane ayarları. Yoksa null.
 * patron: rol 'ofis' ve kullanici.patron = 1 (goc-patron.sql). Sütun yoksa false; oturum hiç bozulmaz.
 */
export async function oturumBul(db, request, simdi) {
  const deger = cerezOku(request);
  if (!/^[A-Za-z0-9_-]{43}$/.test(deger)) {
    return null;
  }
  const ozet = await sha256(deger);
  const patronVar = await sutunVar(db, "kullanici", "patron");
  const patronAlani = patronVar ? "k.patron" : "0";
  // YD9 (goc-destek.sql): destek oturumu (oturum.destek = 1) yalnız fabrikanın destek izni açıkken geçerlidir.
  const destekVar = (await sutunVar(db, "oturum", "destek")) && (await sutunVar(db, "yaghane", "destek_izni"));
  const destekAlani = destekVar ? ", o.destek AS destek_oturum, y.destek_izni AS destek_izni, o.bitis AS oturum_bitis" : "";
  // YD11 (goc-cihaz.sql): cihaz oturumu (oturum.cihaz_id). Göç yoksa sorgu değişmez.
  const cihazVar = (await sutunVar(db, "oturum", "cihaz_id")) && (await sutunVar(db, "cihaz", "iptal_zaman"));
  const cihazAlani = cihazVar ? ", o.cihaz_id AS cihaz_id" : "";
  // YD18.1 (goc-sorgu-yuku.sql): hazır işareti varsa veri_surum ve ozet_surum tek oturum sorgusundan okunur.
  const sorguYukuHazir = await gocSorguYukuHazir(db);
  const surumAlani = sorguYukuHazir ? ", y.veri_surum AS veri_surum, y.ozet_surum AS ozet_surum" : "";
  const sql =
    "SELECT o.ozet, k.id AS kullanici_id, k.kullanici_adi, k.rol, " + patronAlani + " AS patron, " +
    "y.id AS yaghane_id, y.ad, y.kisa_ad, " +
    "y.kapasite_kg_saat, y.gun_baslangic, y.anahtar_izi" + destekAlani + cihazAlani + surumAlani + " " +
    "FROM oturum o JOIN kullanici k ON k.id = o.kullanici_id JOIN yaghane y ON y.id = k.yaghane_id " +
    "WHERE o.ozet = ? AND o.bitis > ?";
  const o = await db.prepare(sql).bind(ozet, simdi).first();
  if (!o) {
    return null;
  }
  o.destek = Number(o.destek_oturum) === 1;
  if (o.destek && Number(o.destek_izni) !== 1) {
    return null;
  }
  if (o.destek) {
    o.kullanici_adi = "destek";
    o.rol = "ofis";
    o.patron = false;
    return o;
  }
  if (cihazVar && o.cihaz_id !== null && o.cihaz_id !== undefined) {
    const ortakVar = await sutunVar(db, "cihaz", "ortak");
    const ortakAlan = ortakVar ? ", ortak" : "";
    const c = await db
      .prepare("SELECT id, ad, rol, anahtarli, son_gorulme, son_surum, iptal_zaman" + ortakAlan + " FROM cihaz WHERE id = ? AND yaghane_id = ?")
      .bind(o.cihaz_id, o.yaghane_id)
      .first();
    if (!c || c.iptal_zaman !== null || Number(c.son_gorulme) <= simdi - CIHAZ_OMUR_MS) {
      return null;
    }
    o.cihaz_id = Number(c.id);
    o.cihaz_ad = c.ad;
    o.cihaz_rol = c.rol;
    o.cihaz_anahtarli = Number(c.anahtarli) === 1;
    o.cihaz_ortak = ortakVar && Number(c.ortak) === 1;
    o.cihaz_son_gorulme = Number(c.son_gorulme);
    o.cihaz_son_surum = c.son_surum || null;
    o.nobet = null;
    o.personel_id = null;
    o.kullanici_adi = "cihaz:" + c.rol;
    o.rol = cihazSunucuRolu(c.rol);
    o.patron = false;
    return o;
  }
  o.cihaz_id = null;
  o.cihaz_ortak = false;
  o.nobet = null;
  o.personel_id = null;
  o.patron = o.rol === "ofis" && Number(o.patron) === 1;
  return o;
}

/**
 * S2: Oturum reddedildiğinde bu çerezin iptal edilmiş ya da 60 gün görülmemiş bir cihaza ait olup olmadığını
 * ayırır. Yalnız bu durumda 401 CIHAZ_IPTAL döner; cihaz yerel anahtarı yalnız bu açık kodla siler.
 */
export async function cihazOturumuIptalMi(db, request, simdi) {
  const deger = cerezOku(request);
  if (!/^[A-Za-z0-9_-]{43}$/.test(deger)) {
    return false;
  }
  if (!(await sutunVar(db, "oturum", "cihaz_id")) || !(await sutunVar(db, "cihaz", "iptal_zaman"))) {
    return false;
  }
  const ozet = await sha256(deger);
  const r = await db
    .prepare("SELECT o.cihaz_id, c.iptal_zaman, c.son_gorulme FROM oturum o LEFT JOIN cihaz c ON c.id = o.cihaz_id WHERE o.ozet = ?")
    .bind(ozet)
    .first();
  if (!r || r.cihaz_id === null || r.cihaz_id === undefined) {
    return false;
  }
  if (r.iptal_zaman !== null && r.iptal_zaman !== undefined) {
    return true;
  }
  if (r.son_gorulme === null || r.son_gorulme === undefined) {
    return true;
  }
  return Number(r.son_gorulme) <= simdi - CIHAZ_OMUR_MS;
}

export async function oturumKapat(db, request) {
  const deger = cerezOku(request);
  if (!deger) {
    return;
  }
  const ozet = await sha256(deger);
  await db.prepare("DELETE FROM oturum WHERE ozet = ?").bind(ozet).run();
}
