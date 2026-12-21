// YD18 (D3) — Sunucu destek talepleri (/api/yaghane/destek/talep*).
// - Not ve cevap, src/hata.mjs → notTemizle ile istemcide ve sunucuda iki kez temizlenir.
// - teshis_json sıkı beyaz listelidir: yalnız sürüm, sayfa, görünüm, rol (sunucudan; kullanıcı adı yok),
//   bağlantı durumu, çevrimdışı kuyruk sayısı, son 10 hata imzası+kodu ve tarayıcı ailesi.
// - Fabrika başına saatte en çok 10 talep. Destek oturumu talep açamaz (403 DESTEK_YASAK).
// - Talepler 90 gün sonra saatlik temizlikte silinir. /gun'a yeni sorgu eklenmez (K10b korunur).
// - Göç (goc-destek-talep.sql) yoksa 503 GOC_GEREKLI döner (GET cevabında goc-destek varsa ekranlar eklenir).
import { GORUNUMLER, NOT_EN_COK, SAYFALAR, SURUM_DESENI, TURLER, mesajTemizle, notTemizle, oturumRolu } from "./hata.mjs";
import { KATEGORI_VARSAYILAN_KOD, gecerliArizaKodu } from "./hataKodlari.mjs";
import { gocDestekVar } from "./destek.mjs";
import { gocDestekTalepVar } from "./sema.mjs";
import { GUN_MS, SAAT } from "./zaman.mjs";

export const TALEP_KATEGORILER = ["kantar", "internet", "yazici", "ekran", "rakam", "kota", "diger"];
export const TALEP_DURUMLAR = ["otomatik_cevap", "insan_bekliyor", "cozuldu", "kapandi"];
export const BAGLANTI_DURUMLARI = ["bagli", "bayat", "kesinti", "cevrimdisi"];
export const SAATLIK_TALEP_SINIRI = 10;
export const TALEP_OMRU_MS = 90 * GUN_MS;
const TALEP_GOVDE_SINIRI = 4096;
const TESHIS_HATA_EN_COK = 10;
const KIMLIK = "([0-9]{1,12})";
const GOC_TALEP_MESAJ = "Destek talepleri için veritabanı güncellemesi (goc-destek-talep.sql) henüz uygulanmadı.";

let bildirimKancasi = null;

/** D4 (Telegram) yeni talep ve acil ("düzelmedi") uyarıları için kanca bağlar. */
export function talepBildirimBagla(fn) {
  bildirimKancasi = typeof fn === "function" ? fn : null;
}

function tarayiciGecerli(deger) {
  if (typeof deger !== "string") {
    return null;
  }
  return /^(Samsung|Edge|Firefox|Chrome|Safari|Diger)( [0-9]{1,4})?$/.test(deger) ? deger : null;
}

function listeden(deger, liste) {
  return liste.includes(deger) ? deger : null;
}

/**
 * Teşhis paketini katı beyaz listeye göre temizler. İsim, telefon, plaka, tutar, kullanıcı adı ve bilinmeyen
 * alanlar tamamen atılır. Rol her zaman sunucu oturumundan alınır.
 */
export function teshisTemizle(ham, o) {
  const g = ham && typeof ham === "object" && !Array.isArray(ham) ? ham : {};
  const kuyrukHam = Number(g.kuyruk_sayisi);
  const kuyrukSayisi = Number.isInteger(kuyrukHam) && kuyrukHam >= 0 && kuyrukHam <= 10000 ? kuyrukHam : 0;
  const hatalar = [];
  if (Array.isArray(g.son_hatalar)) {
    for (const h of g.son_hatalar.slice(0, TESHIS_HATA_EN_COK)) {
      if (!h || typeof h !== "object") {
        continue;
      }
      const hamImza = typeof h.imza === "string" ? h.imza.trim() : "";
      const imza = /^[a-f0-9]{16,64}$/i.test(hamImza) ? hamImza : mesajTemizle(hamImza).slice(0, 64);
      const kod = gecerliArizaKodu(h.kod) ? h.kod : "S-101";
      const tur = listeden(h.tur, TURLER);
      const zaman = Number.isFinite(Number(h.zaman)) && Number(h.zaman) > 0 ? Math.floor(Number(h.zaman)) : null;
      if (imza || kod) {
        hatalar.push({ imza: imza || kod, kod, tur, zaman });
      }
    }
  }
  return {
    surum: typeof g.surum === "string" && SURUM_DESENI.test(g.surum) ? g.surum : null,
    sayfa: listeden(g.sayfa, SAYFALAR),
    gorunum: listeden(g.gorunum, GORUNUMLER),
    rol: oturumRolu(o || {}),
    baglanti: listeden(g.baglanti, BAGLANTI_DURUMLARI) || "bagli",
    kuyruk_sayisi: kuyrukSayisi,
    son_hatalar: hatalar,
    tarayici: tarayiciGecerli(g.tarayici),
  };
}

/** Fabrika içi sıra numarasından "DT-0001" kodu üretir. */
export function talepKoduUret(siraNo) {
  return "DT-" + String(siraNo).padStart(4, "0");
}

/** Dışarı giden talep nesnesi (beyaz liste). */
export function talepDisari(satir) {
  if (!satir) {
    return null;
  }
  let teshis = null;
  try {
    teshis = satir.teshis_json ? JSON.parse(satir.teshis_json) : null;
  } catch {
    teshis = null;
  }
  return {
    id: Number(satir.id),
    yaghane_id: Number(satir.yaghane_id),
    sira_no: Number(satir.sira_no),
    kod: satir.kod,
    kategori: satir.kategori,
    ariza_kodu: satir.ariza_kodu,
    not_temiz: satir.not_temiz || null,
    teshis,
    durum: satir.durum,
    kaynak: satir.kaynak || "katip",
    olusturma: Number(satir.olusturma),
    guncelleme: Number(satir.guncelleme),
    cevap_metni: satir.cevap_metni || null,
    cevap_zamani: satir.cevap_zamani ? Number(satir.cevap_zamani) : null,
  };
}

/** ekran_surum tablosundan fabrikanın son 7 gündeki ekran son görülmeleri (sayfa başına en güncel satır). */
export async function ekranDurumlariOku(db, yaghaneId, simdi) {
  if (!(await gocDestekVar(db))) {
    return [];
  }
  const r = await db
    .prepare(
      "SELECT sayfa, surum, son_zaman FROM ekran_surum " +
        "WHERE yaghane_id = ? AND son_zaman > ? ORDER BY son_zaman DESC LIMIT 20"
    )
    .bind(yaghaneId, simdi - 7 * GUN_MS)
    .all()
    .catch(() => null);
  const gorulen = new Map();
  for (const s of (r && r.results) || []) {
    if (!gorulen.has(s.sayfa)) {
      gorulen.set(s.sayfa, {
        sayfa: s.sayfa,
        surum: s.surum,
        son_zaman: Number(s.son_zaman),
      });
    }
  }
  return [...gorulen.values()];
}

async function talepGetir(request, env, simdi, y) {
  const o = await y.oturumGerekli(request, env, simdi);
  const ekranlar = await ekranDurumlariOku(env.DB, o.yaghane_id, simdi);
  if (!(await gocDestekTalepVar(env.DB))) {
    throw new y.Hata(503, "GOC_GEREKLI", GOC_TALEP_MESAJ, { ekranlar });
  }
  const acik = await env.DB.prepare(
    "SELECT * FROM destek_talep WHERE yaghane_id = ? AND durum IN ('otomatik_cevap', 'insan_bekliyor') " +
      "ORDER BY id DESC LIMIT 1"
  )
    .bind(o.yaghane_id)
    .first();
  const sonlar = await env.DB.prepare(
    "SELECT * FROM destek_talep WHERE yaghane_id = ? ORDER BY id DESC LIMIT 5"
  )
    .bind(o.yaghane_id)
    .all();
  return y.json({
    talep: talepDisari(acik),
    son_talepler: (sonlar.results || []).map(talepDisari),
    ekranlar,
    destek_oturumu: Boolean(o.destek),
  });
}

async function talepOlustur(request, env, simdi, ctx, y) {
  const o = await y.oturumGerekli(request, env, simdi);
  if (o.destek) {
    throw new y.Hata(403, "DESTEK_YASAK", "Uzaktan destek oturumu talep açamaz.");
  }
  if (!(await gocDestekTalepVar(env.DB))) {
    throw new y.Hata(503, "GOC_GEREKLI", GOC_TALEP_MESAJ);
  }
  const veri = await y.govdeOku(request, TALEP_GOVDE_SINIRI);
  const kategori = listeden(veri.kategori, TALEP_KATEGORILER);
  if (!kategori) {
    throw new y.Hata(400, "GECERSIZ_ISTEK", "Geçerli bir sorun kategorisi seçin.");
  }
  const saatlik = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM destek_talep WHERE yaghane_id = ? AND olusturma > ?"
  )
    .bind(o.yaghane_id, simdi - SAAT)
    .first();
  if (Number(saatlik && saatlik.n) >= SAATLIK_TALEP_SINIRI) {
    throw new y.Hata(429, "COK_TALEP", "Bu saat içinde en fazla " + SAATLIK_TALEP_SINIRI + " destek talebi açılabilir. Biraz bekleyin.");
  }
  const arizaKodu = gecerliArizaKodu(veri.ariza_kodu)
    ? veri.ariza_kodu
    : (KATEGORI_VARSAYILAN_KOD[kategori] || "S-101");
  const notTemizHam = veri.not === undefined || veri.not === null ? "" : notTemizle(veri.not, NOT_EN_COK);
  const notTemiz = notTemizHam || null;
  const teshis = teshisTemizle(veri.teshis, o);
  const teshisJson = JSON.stringify(teshis);

  let eklenenId = null;
  for (let deneme = 0; deneme < 3; deneme++) {
    const maks = await env.DB.prepare("SELECT COALESCE(MAX(sira_no), 0) AS n FROM destek_talep WHERE yaghane_id = ?")
      .bind(o.yaghane_id)
      .first();
    const siraNo = Number(maks && maks.n) + 1;
    const kod = talepKoduUret(siraNo);
    try {
      const r = await env.DB.prepare(
        "INSERT INTO destek_talep (yaghane_id, sira_no, kod, kategori, ariza_kodu, not_temiz, teshis_json, durum, kaynak, olusturma, guncelleme) " +
          "VALUES (?, ?, ?, ?, ?, ?, ?, 'otomatik_cevap', 'katip', ?, ?)"
      )
        .bind(o.yaghane_id, siraNo, kod, kategori, arizaKodu, notTemiz, teshisJson, simdi, simdi)
        .run();
      eklenenId = Number(r.meta && r.meta.last_row_id);
      break;
    } catch (e) {
      if (deneme === 2) {
        throw e;
      }
    }
  }
  const satir = await env.DB.prepare("SELECT * FROM destek_talep WHERE id = ?").bind(eklenenId).first();
  const talep = talepDisari(satir);
  if (bildirimKancasi && talep) {
    const is = Promise.resolve()
      .then(() =>
        bildirimKancasi({
          tur: "yeni_talep",
          acil: false,
          yaghane_id: o.yaghane_id,
          kisa_ad: o.kisa_ad,
          talep,
          env,
          simdi,
        })
      )
      .catch(() => null);
    if (ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil(is);
    } else {
      await is;
    }
  }
  return y.json({ talep }, 201);
}

async function talepSonucu(request, env, simdi, ctx, id, y) {
  const o = await y.oturumGerekli(request, env, simdi);
  if (o.destek) {
    throw new y.Hata(403, "DESTEK_YASAK", "Uzaktan destek oturumu talep durumunu değiştiremez.");
  }
  if (!(await gocDestekTalepVar(env.DB))) {
    throw new y.Hata(503, "GOC_GEREKLI", GOC_TALEP_MESAJ);
  }
  const veri = await y.govdeOku(request, 1024);
  if (veri.sonuc !== "duzeldi" && veri.sonuc !== "duzelmedi") {
    throw new y.Hata(400, "GECERSIZ_ISTEK", "sonuc 'duzeldi' ya da 'duzelmedi' olmalı.");
  }
  const mevcut = await env.DB.prepare("SELECT * FROM destek_talep WHERE id = ? AND yaghane_id = ?")
    .bind(id, o.yaghane_id)
    .first();
  if (!mevcut) {
    throw new y.Hata(404, "YOK", "Destek talebi bulunamadı.");
  }
  if (mevcut.durum === "cozuldu" || mevcut.durum === "kapandi") {
    throw new y.Hata(409, "CAKISMA", "Bu talep zaten kapatılmış.");
  }
  const yeniDurum = veri.sonuc === "duzeldi" ? "cozuldu" : "insan_bekliyor";
  await env.DB.prepare("UPDATE destek_talep SET durum = ?, guncelleme = ? WHERE id = ? AND yaghane_id = ?")
    .bind(yeniDurum, simdi, id, o.yaghane_id)
    .run();
  const guncel = await env.DB.prepare("SELECT * FROM destek_talep WHERE id = ?").bind(id).first();
  const talep = talepDisari(guncel);
  if (yeniDurum === "insan_bekliyor" && bildirimKancasi && talep) {
    const is = Promise.resolve()
      .then(() =>
        bildirimKancasi({
          tur: "acil_talep",
          acil: true,
          yaghane_id: o.yaghane_id,
          kisa_ad: o.kisa_ad,
          talep,
          env,
          simdi,
        })
      )
      .catch(() => null);
    if (ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil(is);
    } else {
      await is;
    }
  }
  return y.json({ talep });
}

/** /api/yaghane/destek/talep* yönlendirmesi. Eşleşmezse null döner. */
export async function talepIstegi(yol, yontem, request, env, simdi, ctx, y) {
  if (yol === "/api/yaghane/destek/talep" && yontem === "GET") {
    return await talepGetir(request, env, simdi, y);
  }
  if (yol === "/api/yaghane/destek/talep" && yontem === "POST") {
    return await talepOlustur(request, env, simdi, ctx, y);
  }
  const sonuc = new RegExp("^/api/yaghane/destek/talep/" + KIMLIK + "/sonuc$").exec(yol);
  if (sonuc && yontem === "PUT") {
    return await talepSonucu(request, env, simdi, ctx, Number(sonuc[1]), y);
  }
  return null;
}

/** Saatlik temizlik: 90 günü dolan destek talepleri silinir. Göç yoksa sessizce geçer. */
export async function talepTemizle(db, simdi) {
  await db
    .prepare("DELETE FROM destek_talep WHERE olusturma <= ?")
    .bind(simdi - TALEP_OMRU_MS)
    .run()
    .catch(() => {});
}
