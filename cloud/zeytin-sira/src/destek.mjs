// YD9 — Uzaktan destek (docs/yaghane-mimari.md → "Uzaktan destek (YD9)").
// - Destek konsolu (/api/destek/*): yalnız sistem sahibi, Worker secret DESTEK_ANAHTARI ile girer. Anahtar ya da
//   goc-destek.sql yoksa bütün uçlar 404 döner. Anahtarın değeri hiçbir yere yazılmaz.
// - Destek oturumu: patron "Uzaktan destek erişimi"ni açınca fabrikaya gizli bir destek kullanıcısı açılır (rol ofis,
//   patron 0, kullanılamaz şifre özeti; adı giriş desenine uymaz, Kullanıcılar listesinde görünmez). Konsol bu kullanıcıya
//   2 saatlik oturum açar (oturum.destek = 1). İzin kapanınca oturumları silinir; açık oturum sonraki istekte 401 alır.
// - Destek oturumu VARSAYILAN RET ile çalışır: yalnız DESTEK_IZINLI listesindeki uçlar açıktır, gerisi 403 DESTEK_YASAK.
//   Her izinli yazma, açılış ve kapanış olay tablosuna destek = 1 işaretiyle düşer; patron "Destek işlemleri"nde görür.
// - Kişisel veri yok: konsol listelerinde ad, plaka, telefon, tutar ve kullanıcı adı yoktur.
// - YD9.1: /gun'da destek_ekrani (fabrikanın normal ofis sekmesindeki terminal penceresi; yalnız sayılar ve sıra no),
//   tek sayısal ayar değişikliğinde önce → sonra (olay.eski / olay.yeni), konsolda "bu cihazı 30 gün hatırla",
//   DESTEK_ANAHTARI'ndan türetilen parmak izi (anahtar değişince bütün konsol oturumları düşer), "bütün cihazlardan çık".
import { b64u, denemeSayisi, denemeYaz, denemeleriSil, esit, hmac, ipOzeti, rastgele, sha256, OTURUM_CEREZI } from "./guvenlik.mjs";
import { gocDestekTalepVar, sutunVar } from "./sema.mjs";
import { saglayiciHazirMi } from "./sms_saglayici.mjs";
import { DAKIKA, GUN_MS, SAAT, yaghaneGunu } from "./zaman.mjs";
import { CEVAP_EN_COK, SAYFALAR, SURUM_DESENI, notTemizle } from "./hata.mjs";
import { kodBilgisi } from "./hataKodlari.mjs";
import { kotaOzetiOku } from "./kota.mjs";
import { TALEP_DURUMLAR, talepDisari } from "./talep.mjs";
import { veriSurumArtir, veriSurumSorgusu } from "./surum.mjs";

export const DESTEK_KULLANICI_ONEKI = "~destek-";
export const DESTEK_ADI_LIKE = "~destek-%";
export const DESTEK_OTURUM_MS = 2 * SAAT;
export const KONSOL_OMRU_MS = 8 * SAAT;
export const KONSOL_HATIRLA_MS = 30 * GUN_MS;
export const DESTEK_EKRANI_SATIR = 100;
export const KONSOL_CEREZI = "zs_destek";
export const DESTEK_ANAHTAR_EN_AZ = 32;
export const DESTEK_PENCERE_MS = 10 * DAKIKA;
export const DESTEK_IP_SINIRI = 5;
export const DESTEK_GENEL_SINIRI = 20;
export const EKRAN_SURUM_ARALIK_MS = 15 * DAKIKA;
export const EKRAN_SURUM_OMRU_MS = 14 * GUN_MS;
export const WEB_SURUM_ONBELLEK_MS = 5 * DAKIKA;
export const DESTEK_YASAK_MESAJ = "Uzaktan destek oturumu bu işlemi yapamaz.";
const DESTEK_IZNI_PATRON = "Uzaktan destek iznini yalnız patron değiştirebilir.";
const DEGER_DESENI = /^[A-Za-z0-9_-]{43}$/;
const KIMLIK = "([0-9]{1,12})";

/** goc-destek.sql'in eklediği sütun ve tablolar. */
export const GOC_DESTEK_SUTUNLARI = [
  ["yaghane", "yenile_zaman"],
  ["yaghane", "destek_izni"],
  ["oturum", "destek"],
  ["hata_kaydi", "imza"],
  ["ekran_surum", "surum"],
  ["destek_konsol", "ozet"],
  ["olay", "destek"],
];

/** goc-destek.sql tamamen uygulanmış mı. */
export async function gocDestekVar(db) {
  for (const [tablo, sutun] of GOC_DESTEK_SUTUNLARI) {
    if (!(await sutunVar(db, tablo, sutun))) {
      return false;
    }
  }
  return true;
}

/** Worker secret DESTEK_ANAHTARI tanımlı ve en az 32 karakter mi. Değer okunmaz, yalnız varlığına bakılır. */
export function destekAnahtariVar(env) {
  return Boolean(env) && typeof env.DESTEK_ANAHTARI === "string" && env.DESTEK_ANAHTARI.length >= DESTEK_ANAHTAR_EN_AZ;
}

// ===================================================================== DESTEK OTURUMU: BEYAZ LİSTE

/**
 * Destek oturumunun girebildiği uçlar. islem: olay tablosuna yazılan kısa ad; null = okuma ya da kayıt dışı.
 * Listede olmayan her uç (C8: kayıt, iptal, teslim, kasa/cari, kullanıcı, anahtar, SMS numarası, destek izni…) 403.
 */
export const DESTEK_IZINLI = [
  { yontem: "GET", desen: /^\/api\/yaghane\/gun$/, islem: null },
  { yontem: "GET", desen: /^\/api\/yaghane\/rapor$/, islem: null },
  { yontem: "GET", desen: /^\/api\/yaghane\/sms$/, islem: null },
  { yontem: "GET", desen: /^\/api\/yaghane\/bakim$/, islem: null },
  { yontem: "GET", desen: /^\/api\/yaghane\/(depo|ambalaj|pirina)$/, islem: null },
  { yontem: "GET", desen: /^\/api\/yaghane\/destek\/talep$/, islem: null },
  { yontem: "POST", desen: /^\/api\/yaghane\/hata$/, islem: null },
  { yontem: "PUT", desen: /^\/api\/yaghane\/ayar$/, islem: "ayar" },
  { yontem: "POST", desen: new RegExp("^/api/yaghane/sira/" + KIMLIK + "/(baslat|bitti|tasi|geri)$"), islem: 2 },
  { yontem: "POST", desen: /^\/api\/yaghane\/durakla$/, islem: "durakla" },
  { yontem: "PUT", desen: /^\/api\/yaghane\/sms\/ayar$/, islem: "sms_ayar" },
];

/** Uç destek oturumuna açık mı. Açıksa {islem, sira_id}, değilse null. Saf; testte doğrudan sınanır. */
export function destekIzinli(yol, yontem) {
  for (const k of DESTEK_IZINLI) {
    if (k.yontem !== yontem) {
      continue;
    }
    const m = k.desen.exec(yol);
    if (!m) {
      continue;
    }
    if (typeof k.islem === "number") {
      return { islem: m[k.islem], sira_id: Number(m[1]) };
    }
    return { islem: k.islem, sira_id: null };
  }
  return null;
}

// Bu istekte destek oturumunun yaptığı izinli iş: cevap başarılıysa olay tablosuna yazılır (destekIslemiKaydet).
const istekKaydi = new WeakMap();

// Önce → sonra karşılaştırması yapılan işler (YD9.1, A5): yazımdan önce fabrika satırının kopyası alınır.
const ONCESI_ALINAN = ["ayar", "sms_ayar"];

/**
 * oturumGerekli içinden çağrılır: destek oturumu listede olmayan uca giremez (403, iş çalışmadan).
 * Ayar işlerinde fabrika satırının yazımdan önceki hâli saklanır (db verilmişse).
 */
export async function destekKapisi(o, request, Hata, db) {
  if (!o || !o.destek) {
    return;
  }
  const url = new URL(request.url);
  const izin = destekIzinli(url.pathname, request.method);
  if (!izin) {
    throw new Hata(403, "DESTEK_YASAK", DESTEK_YASAK_MESAJ);
  }
  const kayit = { o, ...izin, once: null };
  istekKaydi.set(request, kayit);
  if (db && ONCESI_ALINAN.includes(izin.islem)) {
    kayit.once = await fabrikaSatiri(db, o.yaghane_id);
  }
}

async function fabrikaSatiri(db, yaghaneId) {
  return db.prepare("SELECT * FROM yaghane WHERE id = ?").bind(yaghaneId).first().catch(() => null);
}

// ===================================================================== A5: AYAR ÖNCE → SONRA

/**
 * Önce → sonra yazılan sayısal (kişisel ve parasal olmayan) alanlar: [sütun, islem]. islem GLOB '[a-z_]*', ≤ 24.
 * gun_baslangic dakikaya çevrilir ("05:00" → 300).
 */
export const AYAR_SAYISAL = {
  ayar: [
    ["kapasite_kg_saat", "ayar_kapasite"],
    ["gun_baslangic", "ayar_gun_baslangic"],
    ["hak_orani", "ayar_hak_orani"],
    ["havuz_sayisi", "ayar_havuz"],
    ["goz_sayisi", "ayar_goz"],
    ["kasa_acik", "ayar_kasa"],
    ["kantar_acik", "ayar_kantar"],
    ["bakim_acik", "ayar_bakim"],
    ["istasyon_acik", "ayar_istasyon"],
    ["kabul_acik", "ayar_kabul"],
    ["box_dara_kg", "ayar_box_dara"],
  ],
  sms_ayar: [
    ["sms_acik", "sms_ayar_acik"],
    ["sms_esik_kisi", "sms_ayar_esik"],
    ["sms_gunluk_limit", "sms_ayar_limit"],
  ],
};

/** Değeri sayılmakla birlikte hiçbir zaman yazılmayan alanlar (para / tutar ya da sayısal olmayan). */
export const AYAR_DIGER = {
  ayar: ["ucret_kg", "teneke16_kurus", "bidon5_kurus", "bidon_yesil_kurus", "yag_birimi", "fis_turu"],
  sms_ayar: ["sms_saglayici", "sms_kayit_acik", "sms_isleme_acik"],
};

function sayisalDeger(sutun, deger) {
  if (deger === undefined || deger === null || deger === "") {
    return null;
  }
  if (sutun === "gun_baslangic") {
    const m = /^(\d{2}):(\d{2})$/.exec(String(deger));
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  }
  const n = Number(deger);
  return Number.isFinite(n) ? n : null;
}

function farkli(a, b) {
  const x = a === undefined || a === "" ? null : a;
  const y = b === undefined || b === "" ? null : b;
  return String(x) !== String(y);
}

/**
 * Bir destek isteğinin olay satırı (saf): tek sayısal alan değiştiyse {islem: "ayar_kapasite", eski, yeni};
 * aksi hâlde {islem: "ayar" | "sms_ayar", eski: null, yeni: değişen alan sayısı (0 ise null)}.
 * Para alanlarının değeri hiçbir zaman dönmez. Satır yoksa (okunamadıysa) yalnız temel ad.
 */
export function ayarDegisimi(islem, once, sonra) {
  const temel = { islem, eski: null, yeni: null };
  if (!once || !sonra || !AYAR_SAYISAL[islem]) {
    return temel;
  }
  const degisen = [];
  for (const [sutun, ad] of AYAR_SAYISAL[islem]) {
    if (farkli(once[sutun], sonra[sutun])) {
      degisen.push({ sutun, ad });
    }
  }
  for (const sutun of AYAR_DIGER[islem]) {
    if (farkli(once[sutun], sonra[sutun])) {
      degisen.push({ sutun, ad: null });
    }
  }
  if (degisen.length === 1 && degisen[0].ad) {
    const eski = sayisalDeger(degisen[0].sutun, once[degisen[0].sutun]);
    const yeni = sayisalDeger(degisen[0].sutun, sonra[degisen[0].sutun]);
    if (eski !== null && yeni !== null) {
      return { islem: degisen[0].ad, eski, yeni };
    }
  }
  return { islem, eski: null, yeni: degisen.length || null };
}

function dolu(deger) {
  return deger !== undefined && deger !== null && String(deger).trim() !== "";
}

/**
 * Gövdeye bağlı ret: teslimi geri alma (kasa/cari yazar), "bitti" ile yağ/asit yazımı (sonuç/para),
 * ayarda yönetim yetkisi ya da destek izninin kendisi. Yazımdan ÖNCE çağrılır.
 */
export function destekGovdeDenetle(o, islem, veri, Hata) {
  if (!o || !o.destek) {
    return;
  }
  if (islem === "geri" && veri.beklenen === "teslim") {
    throw new Hata(403, "DESTEK_YASAK", DESTEK_YASAK_MESAJ);
  }
  if (islem === "bitti" && (dolu(veri.yag_kg) || dolu(veri.asit) || (veri.dolum !== undefined && veri.dolum !== null))) {
    throw new Hata(403, "DESTEK_YASAK", DESTEK_YASAK_MESAJ);
  }
  if (
    islem === "ayar" &&
    (veri.yonetim_patron !== undefined ||
      veri.destek_izni !== undefined ||
      veri.ad !== undefined ||
      veri.yesil_bidon_lt !== undefined ||
      veri.skt_ay !== undefined ||
      veri.bidon_yesil_kurus !== undefined)
  ) {
    throw new Hata(403, "DESTEK_YASAK", DESTEK_YASAK_MESAJ);
  }
}

function olayEkle(db, yaghaneId, simdi, kod, kullaniciId, siraId, islem, eski = null, yeni = null) {
  return db.prepare(
    "INSERT INTO olay (yaghane_id, zaman, kod, sira_id, kullanici_id, destek, islem, eski, yeni) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)"
  ).bind(yaghaneId, simdi, kod, siraId, kullaniciId, islem, eski, yeni);
}

/**
 * apiIstegi sonunda: destek oturumunun başarılı yazma işlemi DESTEK_ISLEM olarak kaydedilir (istek başına tek satır).
 * Ayar: tek sayısal alan değiştiyse önce → sonra; durakla: yeni = 1 (duraklatıldı) / 0 (devam). Hata yutulmaz.
 */
export async function destekIslemiKaydet(request, env, simdi, cevap) {
  const k = istekKaydi.get(request);
  if (!k || !k.islem || !cevap || cevap.status >= 300) {
    return;
  }
  let satir = { islem: k.islem, eski: null, yeni: null };
  if (ONCESI_ALINAN.includes(k.islem)) {
    satir = ayarDegisimi(k.islem, k.once, await fabrikaSatiri(env.DB, k.o.yaghane_id));
  } else if (k.islem === "durakla") {
    const y = await fabrikaSatiri(env.DB, k.o.yaghane_id);
    satir.yeni = y && y.duraklama ? 1 : 0;
  }
  await olayEkle(env.DB, k.o.yaghane_id, simdi, "DESTEK_ISLEM", k.o.kullanici_id, k.sira_id, satir.islem, satir.eski, satir.yeni).run();
}

// ===================================================================== GİZLİ DESTEK KULLANICISI

/** Fabrikanın gizli destek kullanıcısının adı: "~destek-<id>" (giriş deseni ^[a-z0-9._-]{3,40}$ buna uymaz). */
export function destekKullaniciAdi(yaghaneId) {
  return DESTEK_KULLANICI_ONEKI + yaghaneId;
}

/** Ad gizli destek kullanıcısına mı ait. */
export function destekKullanicisiMi(ad) {
  return typeof ad === "string" && ad.startsWith(DESTEK_KULLANICI_ONEKI);
}

/** Gizli destek kullanıcısının kimliği; yoksa ve olustur = true ise açılır (şifre özeti hiçbir şifreyle eşleşmez). */
export async function destekKullanicisi(db, yaghaneId, olustur) {
  const ad = destekKullaniciAdi(yaghaneId);
  const r = await db.prepare("SELECT id FROM kullanici WHERE yaghane_id = ? AND kullanici_adi = ?").bind(yaghaneId, ad).first();
  if (r) {
    return Number(r.id);
  }
  if (!olustur) {
    return null;
  }
  const ozet = "kullanilamaz$" + b64u(rastgele(24));
  const ek = await db.prepare("INSERT INTO kullanici (yaghane_id, kullanici_adi, sifre_ozeti, rol) VALUES (?, ?, ?, 'ofis')")
    .bind(yaghaneId, ad, ozet)
    .run();
  return Number(ek.meta.last_row_id);
}

/** Fabrikanın açık destek oturumlarının en geç bitişi (yoksa null). */
async function acikDestekBitisi(db, yaghaneId, simdi) {
  const r = await db.prepare(
    "SELECT MAX(o.bitis) AS bitis FROM oturum o JOIN kullanici k ON k.id = o.kullanici_id " +
      "WHERE k.yaghane_id = ? AND o.destek = 1 AND o.bitis > ?"
  ).bind(yaghaneId, simdi).first();
  return r && r.bitis ? Number(r.bitis) : null;
}

/** Fabrikanın destek oturumlarını siler; açık oturum vardıysa DESTEK_KAPANDI yazılır. Silinen sayı döner. */
async function destekOturumlariniKapat(db, yaghaneId, simdi) {
  const kullaniciId = await destekKullanicisi(db, yaghaneId, false);
  if (kullaniciId === null) {
    return 0;
  }
  const acik = await acikDestekBitisi(db, yaghaneId, simdi);
  const sorgular = [];
  if (acik) {
    sorgular.push(olayEkle(db, yaghaneId, simdi, "DESTEK_KAPANDI", kullaniciId, null, null));
  }
  sorgular.push(db.prepare("DELETE FROM oturum WHERE kullanici_id = ? AND destek = 1").bind(kullaniciId));
  const sonuc = await db.batch(sorgular);
  return Number(sonuc[sonuc.length - 1].meta.changes) || 0;
}

/** Fabrika panelinden "Çıkış" (destek oturumu): DESTEK_KAPANDI yazılır. */
export async function destekCikisKaydi(db, o, simdi) {
  if (!o || !o.destek) {
    return;
  }
  await olayEkle(db, o.yaghane_id, simdi, "DESTEK_KAPANDI", o.kullanici_id, null, null).run();
}

// ===================================================================== PATRON: DESTEK İZNİ

/** PUT /api/yaghane/ayar başında, yazımdan önce: destek_izni yalnız patron, 0/1, göç yoksa 503. */
export async function destekIzniDenetle(db, o, veri, Hata) {
  if (veri.destek_izni === undefined) {
    return;
  }
  if (!(await gocDestekVar(db))) {
    throw new Hata(503, "GOC_GEREKLI", "Uzaktan destek için veritabanı güncellemesi (goc-destek.sql) henüz uygulanmadı.");
  }
  if (veri.destek_izni !== 0 && veri.destek_izni !== 1 && veri.destek_izni !== true && veri.destek_izni !== false) {
    throw new Hata(400, "GECERSIZ_ISTEK", "destek_izni 0 ya da 1 olmalı.");
  }
  if (!o.patron || o.destek) {
    throw new Hata(403, "PATRON_GEREKLI", DESTEK_IZNI_PATRON);
  }
}

/** PUT /api/yaghane/ayar sonunda: izin açılınca gizli kullanıcı hazırlanır, kapanınca destek oturumları hemen düşer. */
export async function destekIzniYaz(db, o, veri, sonuc, simdi) {
  if (veri.destek_izni === undefined) {
    return;
  }
  const deger = veri.destek_izni === 1 || veri.destek_izni === true ? 1 : 0;
  if (deger === 1) {
    await destekKullanicisi(db, o.yaghane_id, true);
  } else {
    await destekOturumlariniKapat(db, o.yaghane_id, simdi);
  }
  await db.prepare("UPDATE yaghane SET destek_izni = ? WHERE id = ?").bind(deger, o.yaghane_id).run();
  sonuc.destek_izni = deger;
}

function bosMu(x) {
  return x === undefined || x === null;
}

/** Destek olay satırının dışarı giden biçimi (beyaz liste): ad, kod, kg, tutar, kullanıcı yoktur. */
function destekSatiri(x) {
  return {
    id: x.id,
    zaman: x.zaman,
    kod: x.kod,
    islem: x.islem || null,
    sira_no: bosMu(x.sira_no) ? null : x.sira_no,
    eski: bosMu(x.eski) ? null : Number(x.eski),
    yeni: bosMu(x.yeni) ? null : Number(x.yeni),
  };
}

/** GET /api/yaghane/destek-islemleri: yalnız patron. Destek oturumlarının açılış, kapanış ve işlemleri (son 100). */
export async function destekIslemleri(request, env, simdi, y) {
  const o = await y.oturumGerekli(request, env, simdi);
  if (!o.patron) {
    throw new y.Hata(403, "YETKI_YOK", "Bu bölümü yalnız patron görebilir.");
  }
  if (!(await gocDestekVar(env.DB))) {
    throw new y.Hata(503, "GOC_GEREKLI", "Uzaktan destek için veritabanı güncellemesi (goc-destek.sql) henüz uygulanmadı.");
  }
  const r = await env.DB.prepare(
    "SELECT ol.id, ol.zaman, ol.kod, ol.islem, ol.eski, ol.yeni, s.sira_no FROM olay ol " +
      "LEFT JOIN sira s ON s.id = ol.sira_id AND s.yaghane_id = ol.yaghane_id " +
      "WHERE ol.yaghane_id = ? AND ol.destek = 1 ORDER BY ol.id DESC LIMIT 100"
  ).bind(o.yaghane_id).all();
  const islemler = (r.results || []).map(destekSatiri);
  const y2 = await env.DB.prepare("SELECT destek_izni FROM yaghane WHERE id = ?").bind(o.yaghane_id).first();
  return y.json({
    destek_izni: Number(y2 && y2.destek_izni) === 1 ? 1 : 0,
    acik_bitis: await acikDestekBitisi(env.DB, o.yaghane_id, simdi),
    islemler,
  });
}

// ===================================================================== WEB SÜRÜMÜ VE EKRAN SÜRÜMLERİ

let surumOnbellek = { deger: null, zaman: -Infinity, sure: 0 };

/** Yalnız testler için. */
export function webSurumOnbellegiSifirla() {
  surumOnbellek = { deger: null, zaman: -Infinity, sure: 0 };
}

/** sw.js metnindeki SURUM ("zs-38"). Bulunamazsa null. Saf. */
export function surumOku(metin) {
  const m = /const\s+SURUM\s*=\s*"([^"]{1,16})"/.exec(String(metin || ""));
  return m && SURUM_DESENI.test(m[1]) ? m[1] : null;
}

/** Yayındaki web sürümü: ASSETS'teki /yaghane/sw.js'in SURUM'u, 5 dakika önbellekli. ASSETS yoksa null. */
export async function webSurum(env, origin, simdi) {
  if (simdi - surumOnbellek.zaman < surumOnbellek.sure) {
    return surumOnbellek.deger;
  }
  if (!env || !env.ASSETS || typeof env.ASSETS.fetch !== "function") {
    return null;
  }
  let deger = null;
  try {
    const r = await env.ASSETS.fetch(new Request(origin + "/yaghane/sw.js"));
    if (r.ok) {
      deger = surumOku(await r.text());
    }
  } catch {
    deger = null;
  }
  surumOnbellek = { deger, zaman: simdi, sure: deger ? WEB_SURUM_ONBELLEK_MS : DAKIKA };
  return deger;
}

/** Ekranın bildirdiği sürüm (X-ZS-Surum, X-ZS-Sayfa): en çok 15 dakikada bir yazılır. Geçersizse yazılmaz. */
function ekranSurumYaz(db, o, request, simdi) {
  const surum = request.headers.get("X-ZS-Surum") || "";
  const sayfa = request.headers.get("X-ZS-Sayfa") || "";
  if (!SURUM_DESENI.test(surum) || !SAYFALAR.includes(sayfa)) {
    return null;
  }
  return db.prepare(
    "INSERT INTO ekran_surum (yaghane_id, sayfa, surum, son_zaman) VALUES (?, ?, ?, ?) " +
      "ON CONFLICT(yaghane_id, sayfa, surum) DO UPDATE SET son_zaman = excluded.son_zaman " +
      "WHERE ekran_surum.son_zaman < excluded.son_zaman - ?"
  ).bind(o.yaghane_id, sayfa, surum, simdi, EKRAN_SURUM_ARALIK_MS).run().catch(() => null);
}

/**
 * GET /api/yaghane/gun ek alanları: web_surum (ASSETS varsa), göç varsa yenile_zaman ve destek_izni,
 * destek oturumunda destek: true ve destek_bitis. Göç yokken (ve ASSETS yokken) hiçbir alan eklenmez.
 */
export async function destekGunAlani(env, o, request, simdi, ctx, origin, ySatir = null) {
  const alan = {};
  const ws = await webSurum(env, origin, simdi);
  if (ws) {
    alan.web_surum = ws;
  }
  if (!(await gocDestekVar(env.DB))) {
    return alan;
  }
  const y = ySatir || (await env.DB.prepare("SELECT yenile_zaman, destek_izni FROM yaghane WHERE id = ?").bind(o.yaghane_id).first());
  alan.yenile_zaman = y && y.yenile_zaman ? Number(y.yenile_zaman) : null;
  alan.destek_izni = Number(y && y.destek_izni) === 1 ? 1 : 0;
  if (o.destek) {
    alan.destek = true;
    alan.destek_bitis = Number(o.oturum_bitis) || null;
  } else if (o.rol === "ofis") {
    alan.destek_ekrani = await destekEkrani(env.DB, o.yaghane_id, simdi);
  }
  const is = ekranSurumYaz(env.DB, o, request, simdi);
  if (is && ctx && typeof ctx.waitUntil === "function") {
    ctx.waitUntil(is);
  } else if (is) {
    await is;
  }
  return alan;
}

/**
 * YD9.1 — fabrikanın normal ofis sekmesindeki destek penceresi. Açık destek oturumu yoksa {acik: false} (tek sorgu).
 * Varsa bitiş, son 24 saatin hata sayısı ve son DESTEK_ACILDI'dan bu yana destek olayları (artan, en çok 100).
 * Satırlarda yalnız saat, olay kodu, işlem adı, sıra no ve sayısal ayar önce/sonra vardır.
 */
async function destekEkrani(db, yaghaneId, simdi) {
  const bitis = await acikDestekBitisi(db, yaghaneId, simdi);
  if (!bitis) {
    return { acik: false };
  }
  const ac = await db.prepare("SELECT MAX(id) AS id FROM olay WHERE yaghane_id = ? AND kod = 'DESTEK_ACILDI'").bind(yaghaneId).first();
  const r = await db.prepare(
    "SELECT ol.id, ol.zaman, ol.kod, ol.islem, ol.eski, ol.yeni, s.sira_no FROM olay ol " +
      "LEFT JOIN sira s ON s.id = ol.sira_id AND s.yaghane_id = ol.yaghane_id " +
      "WHERE ol.yaghane_id = ? AND ol.destek = 1 AND ol.id >= ? ORDER BY ol.id DESC LIMIT ?"
  ).bind(yaghaneId, Number(ac && ac.id) || 0, DESTEK_EKRANI_SATIR).all();
  const hata = await db.prepare("SELECT COALESCE(SUM(sayi), 0) AS n FROM hata_kaydi WHERE yaghane_id = ? AND son_zaman > ?")
    .bind(yaghaneId, simdi - GUN_MS)
    .first();
  return {
    acik: true,
    bitis,
    hata_24s: Number(hata && hata.n) || 0,
    satirlar: (r.results || []).map(destekSatiri).reverse(),
  };
}

// ===================================================================== DESTEK KONSOLU

function cerezDegeri(request, ad) {
  const header = request.headers.get("Cookie") || "";
  for (const parca of header.split(";")) {
    const [isim, ...deger] = parca.trim().split("=");
    if (isim === ad) {
      return deger.join("=");
    }
  }
  return "";
}

function konsolCerezi(deger, omur) {
  return KONSOL_CEREZI + "=" + deger + "; Path=/api/destek; Max-Age=" + omur / 1000 + "; HttpOnly; Secure; SameSite=Strict";
}

/**
 * DESTEK_ANAHTARI'nın parmak izi: HMAC-SHA256(anahtar, sabit metin) özetinin ilk 16 karakteri. Tek yönlüdür; anahtar
 * hiçbir yere yazılmaz. Konsol satırının özeti bu ize bağlıdır: anahtar değişince bütün konsol oturumları düşer.
 */
export async function anahtarIzi(env) {
  return (await hmac(env.DESTEK_ANAHTARI, "zs-destek-konsol")).slice(0, 16);
}

/** destek_konsol.ozet: parmak izi ve çerez değerinin SHA-256 özeti (çerez değeri düz durmaz). */
async function konsolOzeti(env, deger) {
  return sha256((await anahtarIzi(env)) + ":" + deger);
}

function konsolSilCerezi() {
  return KONSOL_CEREZI + "=; Path=/api/destek; Max-Age=0; HttpOnly; Secure; SameSite=Strict";
}

function destekOturumCerezi(deger) {
  return OTURUM_CEREZI + "=" + deger + "; Path=/; Max-Age=" + DESTEK_OTURUM_MS / 1000 + "; HttpOnly; Secure; SameSite=Strict";
}

function destekOturumSilCerezi() {
  return OTURUM_CEREZI + "=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict";
}

/** Sabit süreli karşılaştırma: iki değerin rastgele anahtarlı HMAC özetleri karşılaştırılır (uzunluk sızmaz). */
export async function anahtarDogru(verilen, gercek) {
  if (typeof verilen !== "string" || typeof gercek !== "string" || verilen.length > 512) {
    return false;
  }
  const k = b64u(rastgele(32));
  return esit(await hmac(k, verilen), await hmac(k, gercek));
}

async function konsolGiris(request, env, simdi, y) {
  const veri = await y.govdeOku(request);
  const ipKey = "d:" + (await ipOzeti(request, y.gizliTuz(), simdi));
  const genelKey = "d:hepsi";
  for (const [anahtar, sinir] of [[ipKey, DESTEK_IP_SINIRI], [genelKey, DESTEK_GENEL_SINIRI]]) {
    const d = await denemeSayisi(env.DB, anahtar, simdi, DESTEK_PENCERE_MS);
    if (d.n >= sinir) {
      const bekle = Math.max(1, Math.ceil((d.ilk + DESTEK_PENCERE_MS - simdi) / 1000));
      throw new y.Hata(429, "COK_DENEME", "Çok fazla hatalı deneme. Biraz bekle.", { bekle_sn: bekle });
    }
  }
  if (!(await anahtarDogru(veri.anahtar, env.DESTEK_ANAHTARI))) {
    await denemeYaz(env.DB, ipKey, simdi);
    await denemeYaz(env.DB, genelKey, simdi);
    throw new y.Hata(401, "GIRIS", "Destek anahtarı yanlış.");
  }
  await denemeleriSil(env.DB, ipKey);
  const omur = veri.hatirla === true ? KONSOL_HATIRLA_MS : KONSOL_OMRU_MS;
  const deger = b64u(rastgele(32));
  await env.DB.prepare("INSERT INTO destek_konsol (ozet, bitis) VALUES (?, ?)").bind(await konsolOzeti(env, deger), simdi + omur).run();
  return y.json({ ok: true, bitis: simdi + omur, hatirla: omur === KONSOL_HATIRLA_MS }, 200, { "Set-Cookie": konsolCerezi(deger, omur) });
}

async function konsolOturumu(request, env, simdi, y) {
  const deger = cerezDegeri(request, KONSOL_CEREZI);
  if (!DEGER_DESENI.test(deger)) {
    throw new y.Hata(401, "OTURUM_YOK", "Önce destek anahtarıyla gir.");
  }
  const ozet = await konsolOzeti(env, deger);
  const r = await env.DB.prepare("SELECT ozet, bitis FROM destek_konsol WHERE ozet = ? AND bitis > ?").bind(ozet, simdi).first();
  if (!r) {
    throw new y.Hata(401, "OTURUM_YOK", "Önce destek anahtarıyla gir.");
  }
  return r;
}

async function konsolCikis(request, env) {
  const deger = cerezDegeri(request, KONSOL_CEREZI);
  if (DEGER_DESENI.test(deger)) {
    await env.DB.prepare("DELETE FROM destek_konsol WHERE ozet = ?").bind(await konsolOzeti(env, deger)).run();
  }
  return new Response(null, { status: 204, headers: { "Set-Cookie": konsolSilCerezi(), "Cache-Control": "no-store" } });
}

/** "Bütün cihazlardan çık" (B3): bütün konsol oturumları silinir, bu tarayıcının çerezi de. */
async function konsolHepsindenCik(env, h) {
  const r = await env.DB.prepare("DELETE FROM destek_konsol").run();
  return h.json({ ok: true, silinen: Number(r.meta && r.meta.changes) || 0 }, 200, { "Set-Cookie": konsolSilCerezi() });
}

function ikili(deger) {
  return Number(deger) === 1 ? 1 : 0;
}

/** Fabrika özeti (C3 + YD18 D5). Beyaz liste: kısa ad, sayılar, 0/1 ayarlar, sürümler, açık talep özeti. */
async function fabrikaOzeti(env, y, simdi, talepGoc = false) {
  const db = env.DB;
  const gun = yaghaneGunu(simdi, y.gun_baslangic || "05:00");
  const sira = await db.prepare(
    "SELECT COUNT(CASE WHEN gun = ? AND durum != 'iptal' THEN 1 END) AS bugun, " +
      "MAX(MAX(COALESCE(gelis, 0)), MAX(COALESCE(baslama, 0)), MAX(COALESCE(bitis, 0))) AS son FROM sira WHERE yaghane_id = ?"
  ).bind(gun, y.id).first();
  const surumler = await db.prepare(
    "SELECT sayfa, surum, son_zaman FROM ekran_surum WHERE yaghane_id = ? AND son_zaman > ? ORDER BY son_zaman DESC LIMIT 20"
  ).bind(y.id, simdi - 7 * GUN_MS).all();
  const hata = await db.prepare("SELECT COALESCE(SUM(sayi), 0) AS n FROM hata_kaydi WHERE yaghane_id = ? AND son_zaman > ?")
    .bind(y.id, simdi - GUN_MS)
    .first();
  let acikTalep = 0;
  let enKotuDurum = null;
  let sonTalepKod = null;
  let sonTalepAriza = null;
  if (talepGoc) {
    const tr = await db.prepare(
      "SELECT kod, ariza_kodu, durum FROM destek_talep " +
        "WHERE yaghane_id = ? AND durum IN ('otomatik_cevap', 'insan_bekliyor') " +
        "ORDER BY CASE durum WHEN 'insan_bekliyor' THEN 0 ELSE 1 END ASC, guncelleme DESC"
    ).bind(y.id).all().catch(() => null);
    const aciklar = (tr && tr.results) || [];
    acikTalep = aciklar.length;
    if (aciklar.length > 0) {
      enKotuDurum = aciklar[0].durum;
      sonTalepKod = aciklar[0].kod;
      sonTalepAriza = aciklar[0].ariza_kodu;
    }
  }
  const ekranSon = (surumler.results || []).reduce((m, s) => Math.max(m, Number(s.son_zaman) || 0), 0);
  const son = Math.max(Number(sira && sira.son) || 0, ekranSon);
  const smsAcik = ikili(y.sms_acik);
  return {
    id: y.id,
    kisa_ad: y.kisa_ad,
    son_etkinlik: son || null,
    bugun_sira: Number(sira && sira.bugun) || 0,
    moduller: {
      kantar: ikili(y.kantar_acik),
      kasa: ikili(y.kasa_acik),
      bakim: ikili(y.bakim_acik),
      istasyon: ikili(y.istasyon_acik),
      sms: smsAcik,
    },
    sms: {
      acik: smsAcik,
      durdu: y.sms_durdu_zaman ? 1 : 0,
      saglayici_hazir: saglayiciHazirMi(env, y.sms_saglayici || null) ? 1 : 0,
    },
    surumler: (surumler.results || []).map((s) => ({ sayfa: s.sayfa, surum: s.surum, son_zaman: s.son_zaman })),
    hata_24s: Number(hata && hata.n) || 0,
    destek_izni: ikili(y.destek_izni),
    destek_oturum_bitis: await acikDestekBitisi(db, y.id, simdi),
    yenile_zaman: y.yenile_zaman ? Number(y.yenile_zaman) : null,
    acik_talep: acikTalep,
    en_kotu_durum: enKotuDurum,
    son_talep_kod: sonTalepKod,
    son_talep_ariza: sonTalepAriza,
  };
}

/** Son 7 günde hata_kaydi ve destek_talep içindeki en sık arıza kodları (en çok 10). */
async function enSikArizaKodlari(db, simdi, talepGoc) {
  const sayim = new Map();
  const sinir = simdi - 7 * GUN_MS;
  if (await sutunVar(db, "hata_kaydi", "ariza_kodu")) {
    const r = await db
      .prepare(
        "SELECT ariza_kodu AS kod, COALESCE(SUM(sayi), 0) AS n FROM hata_kaydi " +
          "WHERE ariza_kodu IS NOT NULL AND son_zaman > ? GROUP BY ariza_kodu"
      )
      .bind(sinir)
      .all()
      .catch(() => null);
    for (const s of (r && r.results) || []) {
      sayim.set(s.kod, (sayim.get(s.kod) || 0) + (Number(s.n) || 0));
    }
  }
  if (talepGoc) {
    const r = await db
      .prepare(
        "SELECT ariza_kodu AS kod, COUNT(*) AS n FROM destek_talep " +
          "WHERE olusturma > ? GROUP BY ariza_kodu"
      )
      .bind(sinir)
      .all()
      .catch(() => null);
    for (const s of (r && r.results) || []) {
      sayim.set(s.kod, (sayim.get(s.kod) || 0) + (Number(s.n) || 0));
    }
  }
  return [...sayim.entries()]
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .slice(0, 10)
    .map(([kod, sayi]) => {
      const bilgi = kodBilgisi(kod);
      return { kod, ad: bilgi ? bilgi.ad : kod, sayi };
    });
}

async function fabrikaBul(db, id, h) {
  const y = await db.prepare("SELECT * FROM yaghane WHERE id = ?").bind(id).first();
  if (!y) {
    throw new h.Hata(404, "YOK", "Bu fabrika bulunamadı.");
  }
  return y;
}

async function fabrikaListesi(env, simdi, h) {
  const talepGoc = await gocDestekTalepVar(env.DB);
  const r = await env.DB.prepare("SELECT * FROM yaghane ORDER BY kisa_ad").all();
  const liste = [];
  let acikToplam = 0;
  let insanBekleyen = 0;
  for (const y of r.results || []) {
    const oz = await fabrikaOzeti(env, y, simdi, talepGoc);
    liste.push(oz);
    acikToplam += oz.acik_talep;
  }
  if (talepGoc) {
    const ib = await env.DB.prepare("SELECT COUNT(*) AS n FROM destek_talep WHERE durum = 'insan_bekliyor'").first().catch(() => null);
    insanBekleyen = Number(ib && ib.n) || 0;
  }
  const hamDb = env.DB._hamDb || env.DB;
  const kota = await kotaOzetiOku(hamDb, simdi);
  const enSikKodlar = await enSikArizaKodlari(env.DB, simdi, talepGoc);
  return h.json({
    yaghaneler: liste,
    talep_goc: talepGoc,
    talep_ozet: { acik: acikToplam, insan_bekliyor: insanBekleyen },
    kota,
    en_sik_kodlar: enSikKodlar,
  });
}

async function fabrikaAyrintisi(env, simdi, id, h) {
  const y = await fabrikaBul(env.DB, id, h);
  const talepGoc = await gocDestekTalepVar(env.DB);
  const kodVar = await sutunVar(env.DB, "hata_kaydi", "ariza_kodu");
  const kodSutun = kodVar ? ", ariza_kodu" : ", NULL AS ariza_kodu";
  const r = await env.DB.prepare(
    "SELECT gun, sayfa, gorunum, rol, tur, mesaj, yer, tarayici, surum, uc, http, sayi, ilk_zaman, son_zaman" + kodSutun + " " +
      "FROM hata_kaydi WHERE yaghane_id = ? AND son_zaman > ? ORDER BY son_zaman DESC LIMIT 500"
  ).bind(id, simdi - 14 * GUN_MS).all();
  return h.json({ yaghane: await fabrikaOzeti(env, y, simdi, talepGoc), hatalar: r.results || [] });
}

async function konsolTalepler(request, env, h) {
  if (!(await gocDestekTalepVar(env.DB))) {
    throw new h.Hata(503, "GOC_GEREKLI", "Destek talepleri için veritabanı güncellemesi (goc-destek-talep.sql) henüz uygulanmadı.");
  }
  const url = new URL(request.url);
  const durum = url.searchParams.get("durum") || "hepsi";
  const yIdHam = url.searchParams.get("yaghane_id");
  const kosullar = [];
  const baglar = [];
  if (durum === "acik") {
    kosullar.push("t.durum IN ('insan_bekliyor', 'otomatik_cevap')");
  } else if (TALEP_DURUMLAR.includes(durum)) {
    kosullar.push("t.durum = ?");
    baglar.push(durum);
  }
  if (yIdHam && /^[0-9]{1,12}$/.test(yIdHam)) {
    kosullar.push("t.yaghane_id = ?");
    baglar.push(Number(yIdHam));
  }
  const where = kosullar.length ? "WHERE " + kosullar.join(" AND ") + " " : "";
  const sql =
    "SELECT t.*, y.kisa_ad FROM destek_talep t JOIN yaghane y ON y.id = t.yaghane_id " +
    where +
    "ORDER BY CASE t.durum WHEN 'insan_bekliyor' THEN 0 WHEN 'otomatik_cevap' THEN 1 WHEN 'cozuldu' THEN 2 ELSE 3 END ASC, " +
    "t.guncelleme DESC LIMIT 200";
  const r = await env.DB.prepare(sql).bind(...baglar).all();
  const talepler = (r.results || []).map((s) => ({ ...talepDisari(s), kisa_ad: s.kisa_ad }));
  return h.json({ talepler });
}

async function konsolTalepAyrinti(env, simdi, id, h) {
  if (!(await gocDestekTalepVar(env.DB))) {
    throw new h.Hata(503, "GOC_GEREKLI", "Destek talepleri için veritabanı güncellemesi (goc-destek-talep.sql) henüz uygulanmadı.");
  }
  const s = await env.DB.prepare(
    "SELECT t.*, y.kisa_ad FROM destek_talep t JOIN yaghane y ON y.id = t.yaghane_id WHERE t.id = ?"
  ).bind(id).first();
  if (!s) {
    throw new h.Hata(404, "YOK", "Destek talebi bulunamadı.");
  }
  const ySatir = await fabrikaBul(env.DB, Number(s.yaghane_id), h);
  const kodVar = await sutunVar(env.DB, "hata_kaydi", "ariza_kodu");
  const kodSutun = kodVar ? ", ariza_kodu" : ", NULL AS ariza_kodu";
  const hatalar = await env.DB.prepare(
    "SELECT sayfa, gorunum, rol, tur, mesaj, yer, uc, http, sayi, son_zaman" + kodSutun + " " +
      "FROM hata_kaydi WHERE yaghane_id = ? AND son_zaman > ? ORDER BY son_zaman DESC LIMIT 50"
  ).bind(Number(s.yaghane_id), simdi - GUN_MS).all();
  return h.json({
    talep: { ...talepDisari(s), kisa_ad: s.kisa_ad },
    yaghane: await fabrikaOzeti(env, ySatir, simdi, true),
    hatalar_24s: hatalar.results || [],
  });
}

async function konsolTalepGuncelle(request, env, simdi, id, h) {
  if (!(await gocDestekTalepVar(env.DB))) {
    throw new h.Hata(503, "GOC_GEREKLI", "Destek talepleri için veritabanı güncellemesi (goc-destek-talep.sql) henüz uygulanmadı.");
  }
  const mevcut = await env.DB.prepare("SELECT * FROM destek_talep WHERE id = ?").bind(id).first();
  if (!mevcut) {
    throw new h.Hata(404, "YOK", "Destek talebi bulunamadı.");
  }
  const veri = await h.govdeOku(request, 2048);
  const guncelAlanlar = [];
  const degerler = [];
  if (veri.cevap_metni !== undefined && veri.cevap_metni !== null) {
    const temiz = notTemizle(veri.cevap_metni, CEVAP_EN_COK);
    if (!temiz) {
      throw new h.Hata(400, "GECERSIZ_ISTEK", "Cevap metni boş olamaz.");
    }
    guncelAlanlar.push("cevap_metni = ?", "cevap_zamani = ?");
    degerler.push(temiz, simdi);
  }
  if (veri.durum !== undefined && veri.durum !== null) {
    if (!TALEP_DURUMLAR.includes(veri.durum)) {
      throw new h.Hata(400, "GECERSIZ_ISTEK", "Geçersiz talep durumu.");
    }
    guncelAlanlar.push("durum = ?");
    degerler.push(veri.durum);
  }
  if (guncelAlanlar.length === 0) {
    throw new h.Hata(400, "GECERSIZ_ISTEK", "Güncellenecek alan yok.");
  }
  guncelAlanlar.push("guncelleme = ?");
  degerler.push(simdi, id);
  await env.DB.prepare("UPDATE destek_talep SET " + guncelAlanlar.join(", ") + " WHERE id = ?")
    .bind(...degerler)
    .run();
  const s = await env.DB.prepare(
    "SELECT t.*, y.kisa_ad FROM destek_talep t JOIN yaghane y ON y.id = t.yaghane_id WHERE t.id = ?"
  ).bind(id).first();
  return h.json({ talep: { ...talepDisari(s), kisa_ad: s.kisa_ad } });
}

async function ekranlariYenile(env, simdi, id, h) {
  await fabrikaBul(env.DB, id, h);
  await env.DB.prepare("UPDATE yaghane SET yenile_zaman = ? WHERE id = ?").bind(simdi, id).run();
  await veriSurumArtir(env.DB, id);
  return h.json({ id, yenile_zaman: simdi });
}

async function destekOturumuAc(env, ctx, simdi, id, h) {
  const y = await fabrikaBul(env.DB, id, h);
  if (ikili(y.destek_izni) !== 1) {
    throw new h.Hata(403, "DESTEK_IZNI_YOK", "Fabrika uzaktan destek iznini açmadı.");
  }
  const kullaniciId = await destekKullanicisi(env.DB, id, true);
  await destekOturumlariniKapat(env.DB, id, simdi);
  const deger = b64u(rastgele(32));
  const bitis = simdi + DESTEK_OTURUM_MS;
  const toplu = [
    env.DB.prepare("INSERT INTO oturum (ozet, kullanici_id, bitis, destek) VALUES (?, ?, ?, 1)").bind(await sha256(deger), kullaniciId, bitis),
    olayEkle(env.DB, id, simdi, "DESTEK_ACILDI", kullaniciId, null, null),
  ];
  const surumSorgu = await veriSurumSorgusu(env.DB, id);
  if (surumSorgu) {
    toplu.push(surumSorgu);
  }
  await env.DB.batch(toplu);
  h.patronIteleGuvenli(env, ctx, id, simdi, "DESTEK_ACILDI");
  const govde = { yaghane: { id, kisa_ad: y.kisa_ad }, bitis, panel: "/yaghane/ofis.html" };
  return h.json(govde, 201, { "Set-Cookie": destekOturumCerezi(deger) });
}

async function destekOturumuKapat(env, simdi, id, h) {
  await fabrikaBul(env.DB, id, h);
  const silinen = await destekOturumlariniKapat(env.DB, id, simdi);
  await veriSurumArtir(env.DB, id);
  return h.json({ id, kapanan: silinen }, 200, { "Set-Cookie": destekOturumSilCerezi() });
}

/**
 * /api/destek/* yönlendirmesi. DESTEK_ANAHTARI ya da goc-destek.sql yoksa 404 (uç yokmuş gibi).
 * h: { Hata, json, govdeOku, gizliTuz, patronIteleGuvenli }.
 */
export async function destekIstegi(yol, yontem, request, env, simdi, ctx, h) {
  if (!yol.startsWith("/api/destek/")) {
    return null;
  }
  if (!destekAnahtariVar(env) || !(await gocDestekVar(env.DB))) {
    throw new h.Hata(404, "YOK", "Bulunamadı.");
  }
  if (yol === "/api/destek/giris" && yontem === "POST") {
    return await konsolGiris(request, env, simdi, h);
  }
  if (yol === "/api/destek/cikis" && yontem === "POST") {
    return await konsolCikis(request, env);
  }
  const konsol = await konsolOturumu(request, env, simdi, h);
  if (yol === "/api/destek/durum" && yontem === "GET") {
    return h.json({ ok: true, bitis: konsol.bitis });
  }
  if (yol === "/api/destek/cikis-hepsi" && yontem === "POST") {
    return await konsolHepsindenCik(env, h);
  }
  if (yol === "/api/destek/yaghaneler" && yontem === "GET") {
    return await fabrikaListesi(env, simdi, h);
  }
  if (yol === "/api/destek/talepler" && yontem === "GET") {
    return await konsolTalepler(request, env, h);
  }
  const talepYol = new RegExp("^/api/destek/talep/" + KIMLIK + "$").exec(yol);
  if (talepYol && yontem === "GET") {
    return await konsolTalepAyrinti(env, simdi, Number(talepYol[1]), h);
  }
  if (talepYol && yontem === "PUT") {
    return await konsolTalepGuncelle(request, env, simdi, Number(talepYol[1]), h);
  }
  const ayrinti = new RegExp("^/api/destek/yaghane/" + KIMLIK + "$").exec(yol);
  if (ayrinti && yontem === "GET") {
    return await fabrikaAyrintisi(env, simdi, Number(ayrinti[1]), h);
  }
  const yenile = new RegExp("^/api/destek/yaghane/" + KIMLIK + "/yenile$").exec(yol);
  if (yenile && yontem === "POST") {
    return await ekranlariYenile(env, simdi, Number(yenile[1]), h);
  }
  const oturum = new RegExp("^/api/destek/yaghane/" + KIMLIK + "/oturum$").exec(yol);
  if (oturum && yontem === "POST") {
    return await destekOturumuAc(env, ctx, simdi, Number(oturum[1]), h);
  }
  if (oturum && yontem === "DELETE") {
    return await destekOturumuKapat(env, simdi, Number(oturum[1]), h);
  }
  throw new h.Hata(404, "YOK", "Bulunamadı.");
}

/** Saatlik temizlik: 14 günü geçen hata ve ekran sürümü satırları, süresi biten konsol oturumları; süresi biten destek
 * oturumları için DESTEK_KAPANDI (oturum satırı mevcut temizlikte silinmeden ÖNCE). Göç yoksa sessizce geçer. */
export async function destekTemizle(db, simdi) {
  await db.prepare(
    "INSERT INTO olay (yaghane_id, zaman, kod, kullanici_id, destek) " +
      "SELECT k.yaghane_id, ?, 'DESTEK_KAPANDI', k.id, 1 FROM oturum o JOIN kullanici k ON k.id = o.kullanici_id " +
      "WHERE o.destek = 1 AND o.bitis <= ?"
  ).bind(simdi, simdi).run().catch(() => {});
  await db.prepare("DELETE FROM oturum WHERE destek = 1 AND bitis <= ?").bind(simdi).run().catch(() => {});
  await db.prepare("DELETE FROM hata_kaydi WHERE son_zaman <= ?").bind(simdi - 14 * GUN_MS).run().catch(() => {});
  await db.prepare("DELETE FROM ekran_surum WHERE son_zaman <= ?").bind(simdi - EKRAN_SURUM_OMRU_MS).run().catch(() => {});
  await db.prepare("DELETE FROM destek_konsol WHERE bitis <= ?").bind(simdi).run().catch(() => {});
}
