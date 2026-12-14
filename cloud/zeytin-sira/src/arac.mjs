// YD14 — Kayıtlı araçlar uçları (GET/POST /api/yaghane/arac, PUT/DELETE /api/yaghane/arac/:id,
// POST /api/yaghane/arac/:id/bos-agirlik).
// - KVKK / Sıfır Bilgi: plaka, araç türü, geliş şekli, fabrika aracı, boş ağırlık ve not tarayıcıda fabrika
//   araç anahtarıyla tek AES-GCM-256 şifreli nesne (veri_sifreli) olarak gelir. Sunucu içeriği okuyamaz.
//   Sunucuda düz yalnız id, yaghane_id, anahtar_izi, olusturma ve guncelleme durur.
// - Yetki:
//   - GET /arac: ofis, patron ve kantar cihazı.
//   - POST /arac: ofis, patron ve kantar cihazı ("Bu aracı kaydet").
//   - PUT /arac/:id ve DELETE /arac/:id: yalnız ofis ve patron (kantar cihazı cihazKapisi'nda 403 CIHAZ_YASAK).
//   - POST /arac/:id/bos-agirlik: ofis, patron ve kantar cihazı (yalnız mevcut kaydın boş ağırlık güncellemesi).
//   - havuz/dolum/tv cihazı 403 CIHAZ_YASAK, havuzcu 403 YETKI_YOK, destek oturumu 403 DESTEK_YASAK.
//   - yonetim_patron = 1 iken de ofis kullanıcısı kayıtlı araç yönetebilir (günlük iş, üretici kartı gibi).
// - Göç (goc-arac.sql) yoksa tüm /api/yaghane/arac* uçları 503 GOC_GEREKLI döner.
import { anahtarIziDenetle } from "./cihaz.mjs";
import { izOlayiYaz } from "./iz.mjs";
import { gocAracVar } from "./sema.mjs";

export const GOC_ARAC = "Kayıtlı araçlar için veritabanı güncellemesi (goc-arac.sql) henüz uygulanmadı.";

// AES-GCM-256: "1." + b64u(iv(12) || ct || tag(16)); düz JSON ≤ 1000 bayt → şifreli metin ≤ 1500 karakter.
export const ARAC_VERI_DESENI = /^1\.[A-Za-z0-9_-]{36,1490}$/;
export const ARAC_TURU_DESENI = /^1\.[A-Za-z0-9_-]{24,158}$/;

const KIMLIK_DESENI = /^\/api\/yaghane\/arac\/([0-9]{1,12})$/;
const BOS_AGIRLIK_DESENI = /^\/api\/yaghane\/arac\/([0-9]{1,12})\/bos-agirlik$/;

async function gocAracGerekli(db, Hata) {
  if (!(await gocAracVar(db))) {
    throw new Hata(503, "GOC_GEREKLI", GOC_ARAC);
  }
}

function aracSatiri(r) {
  return {
    id: Number(r.id),
    veri_sifreli: r.veri_sifreli,
    anahtar_izi: r.anahtar_izi,
    olusturma: Number(r.olusturma),
    guncelleme: Number(r.guncelleme),
  };
}

function veriSifreliOku(deger, Hata) {
  if (typeof deger !== "string" || !ARAC_VERI_DESENI.test(deger)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Araç bilgisi şifreli gelmeli.");
  }
  return deger;
}

function anahtarGerekli(o, Hata) {
  if (!o.anahtar_izi) {
    throw new Hata(409, "ANAHTAR_YOK", "Önce fabrika anahtarı oluşturulmalı.");
  }
}

/** /api/yaghane/gun → ayar.arac: { goc: true | false }. Kişisel veri yok. */
export async function aracAyari(db) {
  const goc = await gocAracVar(db);
  return { goc };
}

async function aracListele(env, o, json) {
  const r = await env.DB.prepare(
    "SELECT id, veri_sifreli, anahtar_izi, olusturma, guncelleme FROM arac WHERE yaghane_id = ? ORDER BY id ASC"
  )
    .bind(o.yaghane_id)
    .all();
  const araclar = (r.results || []).map(aracSatiri);
  return json({ araclar });
}

async function aracEkle(env, o, veri, simdi, Hata) {
  anahtarGerekli(o, Hata);
  const veriSifreli = veriSifreliOku(veri.veri_sifreli, Hata);
  const r = await env.DB.prepare(
    "INSERT INTO arac (yaghane_id, veri_sifreli, anahtar_izi, olusturma, guncelleme) VALUES (?, ?, ?, ?, ?)"
  )
    .bind(o.yaghane_id, veriSifreli, o.anahtar_izi, simdi, simdi)
    .run();
  const id = Number(r.meta.last_row_id);
  await izOlayiYaz(env.DB, o, { simdi, kod: "ARAC_EKLENDI", yeni: id });
  const arac = {
    id,
    veri_sifreli: veriSifreli,
    anahtar_izi: o.anahtar_izi,
    olusturma: simdi,
    guncelleme: simdi,
  };
  return { durum: 201, sonuc: { arac } };
}

async function aracGuncelleIc(env, o, id, veri, simdi, Hata) {
  anahtarGerekli(o, Hata);
  const veriSifreli = veriSifreliOku(veri.veri_sifreli, Hata);
  const mevcut = await env.DB.prepare("SELECT id, olusturma FROM arac WHERE id = ? AND yaghane_id = ?")
    .bind(id, o.yaghane_id)
    .first();
  if (!mevcut) {
    throw new Hata(404, "YOK", "Kayıtlı araç bulunamadı.");
  }
  await env.DB.prepare(
    "UPDATE arac SET veri_sifreli = ?, anahtar_izi = ?, guncelleme = ? WHERE id = ? AND yaghane_id = ?"
  )
    .bind(veriSifreli, o.anahtar_izi, simdi, id, o.yaghane_id)
    .run();
  const arac = {
    id,
    veri_sifreli: veriSifreli,
    anahtar_izi: o.anahtar_izi,
    olusturma: Number(mevcut.olusturma),
    guncelleme: simdi,
  };
  return { durum: 200, sonuc: { arac } };
}

async function aracSil(env, o, id, simdi, Hata, json) {
  const r = await env.DB.prepare("DELETE FROM arac WHERE id = ? AND yaghane_id = ?")
    .bind(id, o.yaghane_id)
    .run();
  if (!r.meta || r.meta.changes !== 1) {
    throw new Hata(404, "YOK", "Kayıtlı araç bulunamadı.");
  }
  await izOlayiYaz(env.DB, o, { simdi, kod: "ARAC_SILINDI", eski: id });
  return json({ ok: true, id });
}

/** Tüm /api/yaghane/arac* isteklerini yönlendirir; eşleşmezse null döner. */
export async function aracIstegi(yol, yontem, request, env, simdi, baglam) {
  if (!yol.startsWith("/api/yaghane/arac")) {
    return null;
  }
  const { Hata, govdeOku, json, ofisGerekli, oturumGerekli, tekSefer } = baglam;
  const o = await oturumGerekli(request, env, simdi);
  ofisGerekli(o);
  await gocAracGerekli(env.DB, Hata);
  if (yol === "/api/yaghane/arac" && yontem === "GET") {
    return aracListele(env, o, json);
  }
  if (yol === "/api/yaghane/arac" && yontem === "POST") {
    const veri = await govdeOku(request);
    anahtarIziDenetle(request, o, veri, Hata);
    return tekSefer(env, o, veri, simdi, () => aracEkle(env, o, veri, simdi, Hata));
  }
  const bosMatch = BOS_AGIRLIK_DESENI.exec(yol);
  if (bosMatch && yontem === "POST") {
    const id = Number(bosMatch[1]);
    const veri = await govdeOku(request);
    anahtarIziDenetle(request, o, veri, Hata);
    return tekSefer(env, o, veri, simdi, () => aracGuncelleIc(env, o, id, veri, simdi, Hata));
  }
  const idMatch = KIMLIK_DESENI.exec(yol);
  if (idMatch && yontem === "PUT") {
    const id = Number(idMatch[1]);
    const veri = await govdeOku(request);
    anahtarIziDenetle(request, o, veri, Hata);
    const r = await aracGuncelleIc(env, o, id, veri, simdi, Hata);
    return json(r.sonuc, r.durum);
  }
  if (idMatch && yontem === "DELETE") {
    const id = Number(idMatch[1]);
    return aracSil(env, o, id, simdi, Hata, json);
  }
  throw new Hata(404, "YOK", "Bulunamadı.");
}
