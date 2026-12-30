// İsteğe bağlı kantar tartımı (T8): brüt / ara / dara tartım, net kilo hesabı ve fabrika anahtarıyla şifreli plaka.
// kantar_acik = 0 veya goc-kantar.sql uygulanmamışken mevcut elle kilo girişi ve tüm eski akışlar aynen çalışır.
import { bulOzeti, b64u, kodBicimi, rastgele, tokenBicimi, yeniToken } from "./guvenlik.mjs";
import { durakSutunu, gocCariVar, gocIzVar, gocKabulVar, gocKantarVar, gocPatronVar, sutunVar } from "./sema.mjs";
import { veriSurumArtir } from "./surum.mjs";
import { siraGunOzetGuncelle } from "./ozet.mjs";
import { izOlayiYaz, olayKimlik } from "./iz.mjs";
import { tahminEt } from "./tahmin.mjs";
import { yaghaneGunu } from "./zaman.mjs";
import { anahtarIziDenetle } from "./cihaz.mjs";
import { kabulAcikMi, kabulDaraGuncelle } from "./kabul.mjs";
import { patronItele, randimanDenetle } from "./patron_bildirim.mjs";
import { smsNetKesinlesti } from "./sms.mjs";
import { CARI_DUZELTME_GEREKLI_MESAJI, kiloFarkli, siraCariSatiriVar } from "./kiloCari.mjs";

export const GOC_KANTAR = "Kantar tartımı için veritabanı güncellemesi (goc-kantar.sql) henüz uygulanmadı.";
const GOC_PATRON_MESAJ = "Bu özellik için veritabanı güncellemesi (goc-patron.sql) henüz uygulanmadı.";
const PLAKA_DESENI = /^1\.[A-Za-z0-9_-]{24,110}$/;
const AD_DESENI = /^1\.[A-Za-z0-9_-]{24,150}$/;
const MASKE_DESENI = /^1\.[A-Za-z0-9_-]{36,96}$/;
const OP_DESENI = /^[A-Za-z0-9_-]{8,40}$/;
const AKTIF = "('sirada', 'isleniyor')";
const KAPLAR = ["kasa", "cuval", "dokme"];
const KAYNAKLAR = ["ELLE", "KANTAR"];

export class KantarHata extends Error {
  constructor(durum, kod, mesaj, ek) {
    super(kod);
    this.kantarHata = true;
    this.durum = durum;
    this.kod = kod;
    this.mesaj = mesaj;
    this.ek = ek || {};
  }
}

function bosIse(deger) {
  return deger === undefined || deger === null;
}

function yuvarla2(n) {
  return Math.round(Number(n) * 100) / 100;
}

function sayi(deger, alt, ust) {
  if (typeof deger !== "number" || !Number.isFinite(deger)) {
    return null;
  }
  if (deger < alt || deger > ust) {
    return null;
  }
  return yuvarla2(deger);
}

function tamSayi(deger, alt, ust) {
  if (typeof deger !== "number" || !Number.isInteger(deger)) {
    return null;
  }
  if (deger < alt || deger > ust) {
    return null;
  }
  return deger;
}

function ikiliOku(deger) {
  if (deger === true || deger === 1) {
    return 1;
  }
  if (deger === false || deger === 0) {
    return 0;
  }
  return null;
}

function plakaOku(deger) {
  if (deger === undefined || deger === null || deger === "") {
    return null;
  }
  if (typeof deger !== "string" || !PLAKA_DESENI.test(deger)) {
    throw new KantarHata(400, "GECERSIZ_ISTEK", "Plaka şifreli gelmeli.");
  }
  return deger;
}

function kaynakOku(deger) {
  if (deger === undefined || deger === null || deger === "") {
    return "ELLE";
  }
  if (!KAYNAKLAR.includes(deger)) {
    throw new KantarHata(400, "GECERSIZ_ISTEK", "Tartım kaynağı ELLE ya da KANTAR olmalı.");
  }
  return deger;
}

export async function gocKantarGerekli(db) {
  if (!(await gocKantarVar(db))) {
    throw new KantarHata(503, "GOC_GEREKLI", GOC_KANTAR);
  }
}

export async function kantarAcikMi(db, yaghaneId) {
  if (!(await sutunVar(db, "yaghane", "kantar_acik"))) {
    return false;
  }
  const r = await db.prepare("SELECT kantar_acik FROM yaghane WHERE id = ?").bind(yaghaneId).first();
  return Boolean(r && Number(r.kantar_acik) === 1);
}

export async function kantarAcikGerekli(db, yaghaneId) {
  if (!(await kantarAcikMi(db, yaghaneId))) {
    throw new KantarHata(409, "KANTAR_KAPALI", "Kantar tartımı bu fabrikada kapalı (Ayarlar → Kantar).");
  }
}

/** Panelin (/gun) kantar ayarı: yalnız hem goc-patron hem goc-kantar varsa true olabilir. */
export async function kantarAyari(db, yaghaneId, ySatir = null) {
  if (!(await gocKantarVar(db))) {
    return { kantar_acik: false };
  }
  if (ySatir) {
    const patronVar = await gocPatronVar(db);
    return { kantar_acik: Boolean(patronVar && Number(ySatir.kantar_acik) === 1) };
  }
  return { kantar_acik: await kantarAcikMi(db, yaghaneId) };
}

/** Ayar ucunda yaghane.kantar_acik yazımı: yalnız ofis, açarken goc-patron + goc-kantar şart. */
export async function kantarAyariYaz(db, o, veri, sonuc) {
  if (veri.kantar_acik === undefined) {
    return;
  }
  const acik = ikiliOku(veri.kantar_acik);
  if (acik === null) {
    throw new KantarHata(400, "GECERSIZ_ISTEK", "kantar_acik 0 ya da 1 olmalı.");
  }
  if (!(await gocPatronVar(db))) {
    throw new KantarHata(503, "GOC_GEREKLI", GOC_PATRON_MESAJ);
  }
  if (acik === 1) {
    await gocKantarGerekli(db);
  }
  await db.prepare("UPDATE yaghane SET kantar_acik = ? WHERE id = ?").bind(acik, o.yaghane_id).run();
  sonuc.kantar_acik = acik === 1;
}

function kantarAlaniVarMi(veri) {
  const alanlar = ["brut_kg", "ara_kg", "dara_kg", "tahmini_dara", "plaka_sifreli", "tartim_kaynak"];
  return alanlar.some((a) => veri[a] !== undefined);
}

/** Yeni müşteri isteğinden kantar alanlarını okur ve net kiloyu hesaplar. Kantar alanı yoksa null döner. */
export async function kantarYeniMusteriHazirla(db, o, veri) {
  if (!kantarAlaniVarMi(veri)) {
    return null;
  }
  if (o.rol !== "ofis") {
    throw new KantarHata(403, "YETKI_YOK", "Kantar tartımı yalnız ofisten girilebilir.");
  }
  if (!(await gocPatronVar(db))) {
    throw new KantarHata(503, "GOC_GEREKLI", GOC_PATRON_MESAJ);
  }
  await gocKantarGerekli(db);
  await kantarAcikGerekli(db, o.yaghane_id);
  const plaka = plakaOku(veri.plaka_sifreli);
  const kaynak = kaynakOku(veri.tartim_kaynak);
  if (bosIse(veri.brut_kg)) {
    if (!bosIse(veri.ara_kg) || !bosIse(veri.dara_kg) || !bosIse(veri.tahmini_dara)) {
      throw new KantarHata(400, "GECERSIZ_ISTEK", "Ara ya da dara tartımı için brüt kilo gerekli.");
    }
    const elleKg = sayi(veri.kg, 1, 100000);
    if (elleKg === null) {
      throw new KantarHata(400, "GECERSIZ_ISTEK", "Kantar kilosu gerekli.");
    }
    return { brut_kg: null, ara_kg: null, dara_kg: null, plaka_sifreli: plaka, tartim_kaynak: kaynak, kg: elleKg };
  }
  const brut = sayi(veri.brut_kg, 1, 200000);
  if (brut === null) {
    throw new KantarHata(400, "GECERSIZ_ISTEK", "Brüt kilo 1 ile 200.000 kg arasında olmalı.");
  }
  let ara = null;
  if (!bosIse(veri.ara_kg)) {
    ara = sayi(veri.ara_kg, 0, brut);
    if (ara === null) {
      throw new KantarHata(400, "GECERSIZ_ISTEK", "Ara tartım 0 ile brüt kilo arasında olmalı.");
    }
  }
  let dara = null;
  if (!bosIse(veri.dara_kg)) {
    dara = sayi(veri.dara_kg, 0, brut);
    if (dara === null) {
      throw new KantarHata(400, "GECERSIZ_ISTEK", "Dara kilosu 0 ile brüt kilo arasında olmalı.");
    }
  }
  let tahmini = null;
  if (!bosIse(veri.tahmini_dara)) {
    tahmini = sayi(veri.tahmini_dara, 0, brut);
    if (tahmini === null) {
      throw new KantarHata(400, "GECERSIZ_ISTEK", "Tahmini dara 0 ile brüt kilo arasında olmalı.");
    }
  }
  let hesapKg;
  if (dara !== null) {
    hesapKg = yuvarla2(brut - dara);
  } else if (ara !== null) {
    hesapKg = yuvarla2(brut - ara);
  } else if (tahmini !== null) {
    hesapKg = yuvarla2(brut - tahmini);
  } else {
    hesapKg = yuvarla2(brut);
  }
  const netKg = sayi(hesapKg, 1, 100000);
  if (netKg === null) {
    throw new KantarHata(400, "GECERSIZ_ISTEK", "Net zeytin kilosu 1 ile 100.000 kg arasında olmalı.");
  }
  if (veri.kg !== undefined) {
    const gelenKg = sayi(veri.kg, 1, 100000);
    if (gelenKg === null || Math.abs(gelenKg - netKg) > 0.05) {
      throw new KantarHata(400, "GECERSIZ_ISTEK", "Net kilo brüt ve dara ile uyuşmuyor.");
    }
  }
  return { brut_kg: brut, ara_kg: ara, dara_kg: dara, plaka_sifreli: plaka, tartim_kaynak: kaynak, kg: netKg };
}

export async function kantarSatirKaydet(db, yaghaneId, siraId, k) {
  await db.prepare(
    "UPDATE sira SET brut_kg = ?, ara_kg = ?, dara_kg = ?, plaka_sifreli = ?, tartim_kaynak = ? WHERE id = ? AND yaghane_id = ?"
  ).bind(k.brut_kg, k.ara_kg, k.dara_kg, k.plaka_sifreli, k.tartim_kaynak, siraId, yaghaneId).run();
}

export function kantarSonucEkle(sonuc, k) {
  sonuc.kg = k.kg;
  sonuc.brut_kg = k.brut_kg;
  sonuc.ara_kg = k.ara_kg;
  sonuc.dara_kg = k.dara_kg;
  sonuc.tartim_kaynak = k.tartim_kaynak;
}

/** /gun satırlarına (göç varsa) kantar sütunlarını ekler; hamHarita verilirse ek sira sorgusu atmaz. */
export async function kantarBilgisiEkle(db, satirlar, hamHarita = null) {
  if (!Array.isArray(satirlar) || satirlar.length === 0) {
    return;
  }
  if (!(await gocKantarVar(db))) {
    return;
  }
  let harita = hamHarita;
  if (!harita) {
    const ids = satirlar.map((s) => Number(s.id)).filter((id) => Number.isInteger(id) && id > 0);
    if (ids.length === 0) {
      return;
    }
    const yerler = ids.map(() => "?").join(", ");
    const r = await db.prepare(
      "SELECT id, brut_kg, ara_kg, dara_kg, plaka_sifreli, tartim_kaynak FROM sira WHERE id IN (" + yerler + ")"
    ).bind(...ids).all();
    harita = new Map((r.results || []).map((x) => [Number(x.id), x]));
  }
  for (const s of satirlar) {
    const k = harita.get(Number(s.id));
    if (!k) {
      continue;
    }
    s.brut_kg = bosIse(k.brut_kg) ? null : Number(k.brut_kg);
    s.ara_kg = bosIse(k.ara_kg) ? null : Number(k.ara_kg);
    s.dara_kg = bosIse(k.dara_kg) ? null : Number(k.dara_kg);
    s.plaka_sifreli = k.plaka_sifreli || null;
    s.tartim_kaynak = k.tartim_kaynak || null;
  }
}

/**
 * Kokpit satırlarına yalnız kantar_acik=1 ve göç varken kantar sayılarını bağlar (plaka_sifreli kokpite girmez;
 * kantar_acik=0 iken beyaz liste ve mevcut patron.mjs testi birebir korunur).
 */
export async function kokpitKantarEkle(db, kantarAcik, satirlar) {
  if (!kantarAcik || !Array.isArray(satirlar) || satirlar.length === 0) {
    return;
  }
  if (!(await gocKantarVar(db))) {
    return;
  }
  await kantarBilgisiEkle(db, satirlar);
  for (const s of satirlar) {
    s._kantar = {
      brut_kg: bosIse(s.brut_kg) ? null : s.brut_kg,
      ara_kg: bosIse(s.ara_kg) ? null : s.ara_kg,
      dara_kg: bosIse(s.dara_kg) ? null : s.dara_kg,
      tartim_kaynak: s.tartim_kaynak || null,
    };
  }
}

export function kantarSatiriEkle(satir, s) {
  if (s && s._kantar) {
    Object.assign(satir, s._kantar);
  }
}

/**
 * POST /api/yaghane/sira/:id/tartim: 2. tartım (dara) ya da brüt/ara tamamlama.
 * Yalnız ofis, kantar_acik=1 ve göç varken; KILO_DEGISTI olayı üretmez (yalnız elle düzeltmede üretilir).
 */
/**
 * YD17 (M1): cari satırı yazılmış sırada tartım kiloyu değiştiremez (fark cariye sessizce kaybolmasın); 409
 * CARI_DUZELTME_GEREKLI, hiçbir şey yazılmaz. Kilo değişmiyorsa (yalnız plaka, isim, üretici) tartım bugünkü gibi.
 */
async function kiloCariKoru(db, yaghaneId, siraId, eskiKg, yeniKg) {
  if (!kiloFarkli(eskiKg, yeniKg)) {
    return;
  }
  if (await siraCariSatiriVar(db, yaghaneId, siraId)) {
    throw new KantarHata(409, "CARI_DUZELTME_GEREKLI", CARI_DUZELTME_GEREKLI_MESAJI);
  }
}

async function daraRandimani(env, o, s, simdi, ctx) {
  if (s.dara_kg != null || s.yag_kg == null) {
    return;
  }
  const yazildi = await randimanDenetle(env.DB, o.yaghane_id, s.id, simdi, o).catch(() => false);
  if (yazildi) {
    const is = patronItele(env, o.yaghane_id, simdi, "RANDIMAN").catch(() => 0);
    ctx?.waitUntil?.(is);
  }
}

export async function kantarTartimYaz(env, o, id, veri, simdi, ctx) {
  if (o.rol !== "ofis") {
    throw new KantarHata(403, "YETKI_YOK", "Kantar tartımı yalnız ofisten yapılır.");
  }
  if (!(await gocPatronVar(env.DB))) {
    throw new KantarHata(503, "GOC_GEREKLI", GOC_PATRON_MESAJ);
  }
  await gocKantarGerekli(env.DB);
  const kantarAcik = await kantarAcikMi(env.DB, o.yaghane_id);
  const kabulAcik = !kantarAcik && (await kabulAcikMi(env.DB, o.yaghane_id));
  if (!kantarAcik && !kabulAcik) {
    throw new KantarHata(409, "KANTAR_KAPALI", "Kantar tartımı bu fabrikada kapalı (Ayarlar → Kantar).");
  }
  const kabulSutunu = (await gocKabulVar(env.DB)) ? ", kabul_id" : "";
  const s = await env.DB.prepare(
    "SELECT id, gun, durum, kg, yag_kg, teslim, brut_kg, ara_kg, dara_kg, plaka_sifreli, tartim_kaynak" + kabulSutunu + " FROM sira WHERE id = ? AND yaghane_id = ?"
  ).bind(id, o.yaghane_id).first();
  if (!s) {
    throw new KantarHata(404, "YOK", "Bu müşteri bulunamadı.");
  }
  if (!kantarAcik && bosIse(s.kabul_id)) {
    throw new KantarHata(409, "KANTAR_KAPALI", "Kantar tartımı bu fabrikada kapalı (Ayarlar → Kantar).");
  }
  if (s.durum === "iptal") {
    throw new KantarHata(409, "CAKISMA", "İptal edilen müşteride tartım güncellenmez.");
  }
  if (!bosIse(s.teslim)) {
    throw new KantarHata(409, "CAKISMA", "Teslim edilmiş müşteride tartım değiştirilmez.");
  }
  const brut = veri.brut_kg !== undefined ? sayi(veri.brut_kg, 1, 200000) : (bosIse(s.brut_kg) ? null : Number(s.brut_kg));
  if (brut === null) {
    throw new KantarHata(400, "GECERSIZ_ISTEK", "Önce brüt kilo girilmeli.");
  }
  let ara = s.ara_kg === null || s.ara_kg === undefined ? null : Number(s.ara_kg);
  if (Object.prototype.hasOwnProperty.call(veri, "ara_kg")) {
    if (veri.ara_kg === null || veri.ara_kg === "") {
      ara = null;
    } else {
      ara = sayi(veri.ara_kg, 0, brut);
      if (ara === null) {
        throw new KantarHata(400, "GECERSIZ_ISTEK", "Ara tartım 0 ile brüt kilo arasında olmalı.");
      }
    }
  }
  let dara = s.dara_kg === null || s.dara_kg === undefined ? null : Number(s.dara_kg);
  if (Object.prototype.hasOwnProperty.call(veri, "dara_kg")) {
    if (veri.dara_kg === null || veri.dara_kg === "") {
      dara = null;
    } else {
      dara = sayi(veri.dara_kg, 0, brut);
      if (dara === null) {
        throw new KantarHata(400, "GECERSIZ_ISTEK", "Dara kilosu 0 ile brüt kilo arasında olmalı.");
      }
    }
  }
  let adDegisti = false;
  let adSifreli = null;
  let adMaske = null;
  if (Object.prototype.hasOwnProperty.call(veri, "ad_sifreli")) {
    adDegisti = true;
    if (!bosIse(veri.ad_sifreli) && veri.ad_sifreli !== "") {
      if (typeof veri.ad_sifreli !== "string" || !AD_DESENI.test(veri.ad_sifreli)) {
        throw new KantarHata(400, "GECERSIZ_ISTEK", "İsim şifreli gelmeli.");
      }
      adSifreli = veri.ad_sifreli;
    }
    if (Object.prototype.hasOwnProperty.call(veri, "ad_maske") && !bosIse(veri.ad_maske) && veri.ad_maske !== "") {
      if (typeof veri.ad_maske !== "string" || !MASKE_DESENI.test(veri.ad_maske)) {
        throw new KantarHata(400, "GECERSIZ_ISTEK", "Liste maskesi şifreli gelmeli.");
      }
      adMaske = veri.ad_maske;
    }
  }
  let ureticiDegisti = false;
  let ureticiId = null;
  if (Object.prototype.hasOwnProperty.call(veri, "uretici_id")) {
    ureticiDegisti = true;
    if (!bosIse(veri.uretici_id) && veri.uretici_id !== "") {
      ureticiId = tamSayi(veri.uretici_id, 1, Number.MAX_SAFE_INTEGER);
      if (ureticiId === null) {
        throw new KantarHata(400, "GECERSIZ_ISTEK", "Üretici geçersiz.");
      }
      if (!(await sutunVar(env.DB, "sira", "uretici_id")) || !(await gocCariVar(env.DB))) {
        throw new KantarHata(503, "GOC_GEREKLI", "Üretici bağı için veritabanı güncellemesi (goc-cari.sql) henüz uygulanmadı.");
      }
      const u = await env.DB.prepare("SELECT id FROM uretici WHERE id = ? AND yaghane_id = ?")
        .bind(ureticiId, o.yaghane_id)
        .first();
      if (!u) {
        throw new KantarHata(404, "YOK", "Üretici bulunamadı.");
      }
    }
  }
  const alanDegisti =
    veri.brut_kg !== undefined ||
    Object.prototype.hasOwnProperty.call(veri, "ara_kg") ||
    Object.prototype.hasOwnProperty.call(veri, "dara_kg") ||
    Object.prototype.hasOwnProperty.call(veri, "plaka_sifreli") ||
    adDegisti ||
    ureticiDegisti;
  if (!alanDegisti) {
    throw new KantarHata(400, "GECERSIZ_ISTEK", "Dara ya da ara tartım kilosu gerekli.");
  }
  let plaka = s.plaka_sifreli || null;
  if (Object.prototype.hasOwnProperty.call(veri, "plaka_sifreli")) {
    plaka = plakaOku(veri.plaka_sifreli);
  }
  const kaynak = veri.tartim_kaynak !== undefined ? kaynakOku(veri.tartim_kaynak) : (s.tartim_kaynak || "ELLE");
  let hesapKg;
  if (dara !== null) {
    hesapKg = yuvarla2(brut - dara);
  } else if (ara !== null) {
    hesapKg = yuvarla2(brut - ara);
  } else {
    hesapKg = Number(s.kg);
  }
  const netKg = sayi(hesapKg, 1, 100000);
  if (netKg === null) {
    throw new KantarHata(400, "GECERSIZ_ISTEK", "Net zeytin kilosu 1 ile 100.000 kg arasında olmalı.");
  }
  if (!bosIse(s.yag_kg) && Number(s.yag_kg) > netKg) {
    throw new KantarHata(400, "GECERSIZ_ISTEK", "Net zeytin kilosu yazılan yağdan az olamaz.");
  }
  await kiloCariKoru(env.DB, o.yaghane_id, id, s.kg, netKg);
  const ilkDara = s.brut_kg != null && veri.dara_kg != null && dara != null;
  if (ilkDara && (s.dara_kg != null || Number(veri.beklenen_brut_kg ?? brut) !== Number(s.brut_kg))) {
    throw new KantarHata(409, "CAKISMA", "Dara zaten alındı veya brüt değişti. Listeyi yenileyin.");
  }
  const kosul = ilkDara ? " AND dara_kg IS NULL AND brut_kg = ?" : " AND dara_kg IS ? AND brut_kg IS ?";
  const bag = ilkDara ? [s.brut_kg] : [s.dara_kg, s.brut_kg];
  const yazim = await env.DB.prepare(
    "UPDATE sira SET kg = ?, brut_kg = ?, ara_kg = ?, dara_kg = ?, plaka_sifreli = ?, tartim_kaynak = ? " +
    "WHERE id = ? AND yaghane_id = ? AND teslim IS NULL AND durum <> 'iptal'" + kosul
  ).bind(netKg, brut, ara, dara, plaka, kaynak, id, o.yaghane_id, ...bag).run();
  if (yazim.meta.changes !== 1) {
    throw new KantarHata(409, "CAKISMA", "Dara zaten alındı veya brüt değişti. Listeyi yenileyin.");
  }
  if (adDegisti) {
    await env.DB.prepare("UPDATE sira SET ad_sifreli = ? WHERE id = ? AND yaghane_id = ?")
      .bind(adSifreli, id, o.yaghane_id)
      .run();
    if (await sutunVar(env.DB, "sira", "ad_maske")) {
      await env.DB.prepare("UPDATE sira SET ad_maske = ? WHERE id = ? AND yaghane_id = ?")
        .bind(adMaske, id, o.yaghane_id)
        .run();
    }
  }
  if (ureticiDegisti && (await sutunVar(env.DB, "sira", "uretici_id"))) {
    await env.DB.prepare("UPDATE sira SET uretici_id = ? WHERE id = ? AND yaghane_id = ?")
      .bind(ureticiId, id, o.yaghane_id)
      .run();
  }
  if (dara !== null) {
    const an = simdi || Date.now();
    await kabulDaraGuncelle(env.DB, o.yaghane_id, id, dara, netKg, an);
    await izOlayiYaz(env.DB, o, {
      simdi: an,
      kod: "DARA_ALINDI",
      sira_id: id,
      kabul_id: bosIse(s.kabul_id) ? null : Number(s.kabul_id),
      eski: netKg,
      yeni: dara,
      islem: "sira",
    });
    await daraRandimani(env, o, s, an, ctx);
    await smsNetKesinlesti(env, ctx, o.yaghane_id, id, an).catch(() => 0);
  }
  const sonuc = { id, kg: netKg, brut_kg: brut, ara_kg: ara, dara_kg: dara, tartim_kaynak: kaynak };
  if (ureticiDegisti) {
    sonuc.uretici_id = ureticiId;
  }
  if (s.durum === "bitti" && kiloFarkli(s.kg, netKg) && s.gun) {
    await siraGunOzetGuncelle(env.DB, o.yaghane_id, s.gun, yaghaneGunu(simdi || Date.now(), o.gun_baslangic), { veriSurum: true });
  } else {
    await veriSurumArtir(env.DB, o.yaghane_id);
  }
  return {
    durum: 200,
    sonuc,
  };
}

async function kodKullanildiYerel(db, yaghaneId, gun, kod) {
  const a = await db.prepare("SELECT 1 AS x FROM sira WHERE yaghane_id = ? AND gun = ? AND kod = ?").bind(yaghaneId, gun, kod).first();
  if (a) {
    return true;
  }
  const b = await db.prepare("SELECT 1 AS x FROM kod_yedegi WHERE yaghane_id = ? AND gun = ? AND kod = ?").bind(yaghaneId, gun, kod).first();
  return Boolean(b);
}

async function bosKodYerel(db, yaghaneId, gun) {
  for (let i = 0; i < 40; i++) {
    const num = crypto.getRandomValues(new Uint32Array(1))[0] % 9000;
    const kod = String(1000 + num);
    if (!(await kodKullanildiYerel(db, yaghaneId, gun, kod))) {
      return kod;
    }
  }
  throw new KantarHata(503, "KOD_YOK", "Bugün için boş kod kalmadı.");
}

/**
 * POST /api/yaghane/sira/:id/parca: parçalı araç ara tartımı.
 * Mevcut satırı dara = ara_kg ve kg = brut_kg - ara_kg ile kapatır; sonraki nesnesi verilmişse kalan ara_kg'yi
 * brüt alarak yeni müşteriyi sıraya açar.
 */
export async function kantarParcaYaz(request, env, o, id, veri, simdi, ekYardim) {
  if (o.rol !== "ofis") {
    throw new KantarHata(403, "YETKI_YOK", "Parçalı tartım yalnız ofisten yapılır.");
  }
  if (!(await gocPatronVar(env.DB))) {
    throw new KantarHata(503, "GOC_GEREKLI", GOC_PATRON_MESAJ);
  }
  await gocKantarGerekli(env.DB);
  await kantarAcikGerekli(env.DB, o.yaghane_id);
  const s = await env.DB.prepare(
    "SELECT id, gun, durum, kg, yag_kg, teslim, brut_kg, ara_kg, dara_kg, plaka_sifreli, tartim_kaynak FROM sira WHERE id = ? AND yaghane_id = ?"
  ).bind(id, o.yaghane_id).first();
  if (!s) {
    throw new KantarHata(404, "YOK", "Bu müşteri bulunamadı.");
  }
  if (s.durum === "iptal" || !bosIse(s.teslim)) {
    throw new KantarHata(409, "CAKISMA", "Bu kayıtta parçalı tartım yapılamaz.");
  }
  if (bosIse(s.brut_kg)) {
    throw new KantarHata(400, "GECERSIZ_ISTEK", "Parçalı tartım için önce brüt kilo gerekli.");
  }
  if (!bosIse(s.dara_kg)) {
    throw new KantarHata(409, "CAKISMA", "Bu satırın darası zaten girilmiş.");
  }
  const brut = Number(s.brut_kg);
  const ara = sayi(veri.ara_kg, 1, brut - 1);
  if (ara === null) {
    throw new KantarHata(400, "GECERSIZ_ISTEK", "Ara tartım 1 ile brüt kilo arasında olmalı.");
  }
  const netKg = sayi(yuvarla2(brut - ara), 1, 100000);
  if (netKg === null) {
    throw new KantarHata(400, "GECERSIZ_ISTEK", "İlk parçanın net kilosu 1 ile 100.000 kg arasında olmalı.");
  }
  if (!bosIse(s.yag_kg) && Number(s.yag_kg) > netKg) {
    throw new KantarHata(400, "GECERSIZ_ISTEK", "Net zeytin kilosu yazılan yağdan az olamaz.");
  }
  await kiloCariKoru(env.DB, o.yaghane_id, id, s.kg, netKg);
  const kaynak = veri.tartim_kaynak !== undefined ? kaynakOku(veri.tartim_kaynak) : (s.tartim_kaynak || "ELLE");
  const ilkGuncelle = env.DB.prepare(
    "UPDATE sira SET kg = ?, ara_kg = ?, dara_kg = ?, tartim_kaynak = ? WHERE id = ? AND yaghane_id = ? AND dara_kg IS NULL"
  ).bind(netKg, ara, ara, kaynak, id, o.yaghane_id);
  const sonraki = veri.sonraki;
  if (!sonraki || typeof sonraki !== "object" || Array.isArray(sonraki)) {
    await ilkGuncelle.run();
    await daraRandimani(env, o, s, simdi, ekYardim.ctx);
    await izOlayiYaz(env.DB, o, {
      simdi,
      kod: "DARA_ALINDI",
      sira_id: id,
      eski: netKg,
      yeni: ara,
      islem: "parca",
    });
    if (s.durum === "bitti" && kiloFarkli(s.kg, netKg) && s.gun) {
      await siraGunOzetGuncelle(env.DB, o.yaghane_id, s.gun, yaghaneGunu(simdi, o.gun_baslangic), { veriSurum: true });
    } else {
      await veriSurumArtir(env.DB, o.yaghane_id);
    }
    return { durum: 200, sonuc: { id, kg: netKg, brut_kg: brut, ara_kg: ara, dara_kg: ara, kalan_brut_kg: ara } };
  }
  const kasaGelen = tamSayi(sonraki.kasa === undefined && sonraki.kap === "dokme" ? 0 : sonraki.kasa, 0, 500);
  if (kasaGelen === null) {
    throw new KantarHata(400, "GECERSIZ_ISTEK", "Sonraki müşteri için kasa sayısı gerekli.");
  }
  const kap = sonraki.kap === undefined || sonraki.kap === null || sonraki.kap === "" ? "kasa" : sonraki.kap;
  if (!KAPLAR.includes(kap)) {
    throw new KantarHata(400, "GECERSIZ_ISTEK", "Kap kasa, çuval ya da dökme olmalı.");
  }
  const kasa = kap === "dokme" ? 0 : kasaGelen;
  let adSifreli = null;
  if (!bosIse(sonraki.ad_sifreli) && sonraki.ad_sifreli !== "") {
    if (typeof sonraki.ad_sifreli !== "string" || !AD_DESENI.test(sonraki.ad_sifreli)) {
      throw new KantarHata(400, "GECERSIZ_ISTEK", "İsim şifreli gelmeli.");
    }
    adSifreli = sonraki.ad_sifreli;
  }
  let adMaske = null;
  if (!bosIse(sonraki.ad_maske) && sonraki.ad_maske !== "") {
    if (typeof sonraki.ad_maske !== "string" || !MASKE_DESENI.test(sonraki.ad_maske)) {
      throw new KantarHata(400, "GECERSIZ_ISTEK", "Liste maskesi şifreli gelmeli.");
    }
    adMaske = sonraki.ad_maske;
  }
  let son2 = null;
  if (!bosIse(sonraki.son2) && sonraki.son2 !== "") {
    if (typeof sonraki.son2 !== "string" || !/^[0-9]{2}$/.test(sonraki.son2)) {
      throw new KantarHata(400, "GECERSIZ_ISTEK", "Telefonun son iki hanesi geçersiz.");
    }
    son2 = sonraki.son2;
  }
  let tahminiDara = null;
  if (!bosIse(sonraki.tahmini_dara)) {
    tahminiDara = sayi(sonraki.tahmini_dara, 0, ara - 1);
    if (tahminiDara === null) {
      throw new KantarHata(400, "GECERSIZ_ISTEK", "Tahmini dara 0 ile kalan brüt arasında olmalı.");
    }
  }
  const sonrakiKg = sayi(tahminiDara !== null ? yuvarla2(ara - tahminiDara) : ara, 1, 100000);
  if (sonrakiKg === null) {
    throw new KantarHata(400, "GECERSIZ_ISTEK", "Sonraki kilo 1 ile 100.000 kg arasında olmalı.");
  }
  const sonrakiPlaka = Object.prototype.hasOwnProperty.call(sonraki, "plaka_sifreli")
    ? plakaOku(sonraki.plaka_sifreli)
    : (s.plaka_sifreli || null);
  const gun = yaghaneGunu(simdi, o.gun_baslangic);
  const kuyruk = await env.DB.prepare("SELECT id, durum, konum, kg, baslama" + (await durakSutunu(env.DB)) + " FROM sira WHERE yaghane_id = ? AND durum IN " + AKTIF)
    .bind(o.yaghane_id)
    .all();
  const durakli = await ekYardim.duraklamaOku(env.DB, o.yaghane_id);
  const tahminBaslama = durakli ? null : Math.round(tahminEt(kuyruk.results || [], o.kapasite_kg_saat, simdi).kuyrukSonu);
  let bulTuz = null;
  let bulOz = null;
  const kod = await bosKodYerel(env.DB, o.yaghane_id, gun);
  const token = yeniToken();
  if (son2) {
    bulTuz = b64u(rastgele(16));
    bulOz = await bulOzeti(ekYardim.gizliTuz(), bulTuz, kod, son2);
  }
  const ust = await env.DB.prepare(
    "SELECT COALESCE(MAX(sira_no), 0) + 1 AS no, " +
      "(SELECT COALESCE(MAX(konum), 0) + 1 FROM sira WHERE yaghane_id = ? AND durum IN " + AKTIF + ") AS konum " +
      "FROM sira WHERE yaghane_id = ? AND gun = ?"
  ).bind(o.yaghane_id, o.yaghane_id, gun).first();
  const ilkSonuc = await ilkGuncelle.run();
  if (!ilkSonuc.meta || ilkSonuc.meta.changes !== 1) {
    throw new KantarHata(409, "CAKISMA", "Bu satırın darası az önce güncellendi.");
  }
  const ekleSonuc = await ekYardim.satirEkle(
    env.DB,
    [o.yaghane_id, gun, ust.no, ust.konum, kod, token, adSifreli, bulTuz, bulOz, kasa, sonrakiKg, simdi, tahminBaslama],
    adMaske
  );
  const yeniId = ekleSonuc.meta.last_row_id;
  if (kap !== "kasa") {
    await ekYardim.kapYaz(env.DB, o.yaghane_id, yeniId, kap);
  }
  await env.DB.prepare(
    "UPDATE sira SET brut_kg = ?, ara_kg = NULL, dara_kg = NULL, plaka_sifreli = ?, tartim_kaynak = ? WHERE id = ? AND yaghane_id = ?"
  ).bind(ara, sonrakiPlaka, kaynak, yeniId, o.yaghane_id).run();
  if (await gocIzVar(env.DB)) {
    const kim = olayKimlik(o);
    await env.DB.prepare(
      "UPDATE sira SET olusturma = ?, olusturan_cihaz_id = ?, olusturan_personel_id = ? WHERE id = ? AND yaghane_id = ?"
    )
      .bind(simdi, kim.cihaz_id, kim.personel_id, yeniId, o.yaghane_id)
      .run();
    await izOlayiYaz(env.DB, o, {
      simdi,
      kod: "DARA_ALINDI",
      sira_id: id,
      eski: netKg,
      yeni: ara,
      islem: "parca",
    });
    await izOlayiYaz(env.DB, o, {
      simdi,
      kod: "PARCA_KAYDEDILDI",
      sira_id: yeniId,
      yeni: sonrakiKg,
      islem: "parca",
    });
  }
  await daraRandimani(env, o, s, simdi, ekYardim.ctx);
  if (s.durum === "bitti" && kiloFarkli(s.kg, netKg) && s.gun) {
    await siraGunOzetGuncelle(env.DB, o.yaghane_id, s.gun, gun, { veriSurum: true });
  } else {
    await veriSurumArtir(env.DB, o.yaghane_id);
  }
  return {
    durum: 200,
    sonuc: {
      id,
      kg: netKg,
      brut_kg: brut,
      ara_kg: ara,
      dara_kg: ara,
      sonraki: { id: yeniId, sira_no: ust.no, kod, token, link: ekYardim.origin + "/" + token, gun, brut_kg: ara, kg: sonrakiKg },
    },
  };
}

export async function kantarIstegi(request, env, simdi, id, tur, baglam) {
  const o = await baglam.oturumGerekli(request, env, simdi);
  const veri = await baglam.govdeOku(request);
  anahtarIziDenetle(request, o, veri, baglam.Hata);
  return baglam.tekSefer(env, o, veri, simdi, async () => {
    try {
      if (tur === "parca") {
        const yardim = {
          duraklamaOku: baglam.duraklamaOku,
          gizliTuz: baglam.gizliTuz,
          satirEkle: baglam.satirEkle,
          kapYaz: baglam.kapYaz,
          origin: baglam.origin,
          ctx: baglam.ctx,
        };
        return await kantarParcaYaz(request, env, o, id, veri, simdi, yardim);
      }
      return await kantarTartimYaz(env, o, id, veri, simdi, baglam.ctx);
    } catch (e) {
      if (e && e.kantarHata) {
        throw new baglam.Hata(e.durum, e.kod, e.mesaj, e.ek);
      }
      throw e;
    }
  });
}

export async function kantarCagir(HataSinifi, is) {
  try {
    return await is();
  } catch (e) {
    if (e && e.kantarHata) {
      throw new HataSinifi(e.durum, e.kod, e.mesaj, e.ek);
    }
    throw e;
  }
}
