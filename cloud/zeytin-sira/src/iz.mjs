// YD15 — İz kaydı ("kim yaptı": cihaz + personel), personel kartları, ortak cihaz nöbeti ve Patron "İz kaydı" ucu
// (docs/yaghane-mimari.md → "İz kaydı, ortak cihaz nöbeti ve 10 dk düzeltme (YD15)").
// - KVKK / Sıfır Bilgi: personel adı ve görev notu yalnız fabrika personel anahtarıyla şifreli (ad_sifreli,
//   gorev_sifreli). Kart belirteci sunucuda saklanmaz; yalnız SHA-256 özeti (kart_ozet) ve 4 haneli kısa kart kodu
//   (kisa_kod) tutulur. İz kaydında müşteri adı, telefon ve plaka düz yazılmaz.
// - Yetki:
//   - Personel yönetimi ve İz kaydı: ofis/patron + yonetimGerekli (yonetim_patron = 1 iken yalnız patron);
//     tüm cihazlar 403 CIHAZ_YASAK, havuzcu 403 YETKI_YOK, destek 403 DESTEK_YASAK.
//   - Nöbet uçları: yalnız ortak işaretli cihaz (ofis/kantar/havuz/dolum); kişisel cihaz 409 ORTAK_CIHAZ_DEGIL,
//     tv 403 CIHAZ_YASAK, kullanıcı oturumu 403 YETKI_YOK, destek 403 DESTEK_YASAK.
//   - Ortak kantar/ofis cihazında aktif nöbet olmadan çevrimiçi yazma 409 NOBET_GEREKLI; ortak havuz/dolum cihazında
//     çevrimdışı kuyruktan nöbet sonrası gelen istekler reddedilmez, yalnız cihaz_id ile kabul edilip islem='nobetsiz'
//     yazılır.
import {
  b64u,
  denemeSayisi,
  denemeYaz,
  denemeleriSil,
  rastgele,
  sha256,
} from "./guvenlik.mjs";
import { destekKullanicisiMi } from "./destek.mjs";
import { veriSurumArtir } from "./surum.mjs";
import {
  gocCariVar,
  gocDuzeltmeSebepVar,
  gocIzParaVar,
  gocIz2Var,
  gocIzVar,
  gocKasaAcilisVar,
  gocKasaVar,
  gocOlayVar,
  sutunVar,
} from "./sema.mjs";
import { yonetimGerekli } from "./yetki.mjs";
import {
  DAKIKA,
  GUN_MS,
  SAAT,
  gunBasiMs,
  oncekiGun,
  sonrakiGun,
  yaghaneGunu,
} from "./zaman.mjs";

export const GOC_IZ = "İz kaydı ve nöbet için veritabanı güncellemesi (goc-iz.sql) henüz uygulanmadı.";
export const DUZELTME_SURESI_MS = 10 * DAKIKA;
export const DUZELTME_SURESI_MESAJ = "10 dakika geçti; düzeltmeyi ofis yapar.";
export const NOBET_EN_COK_MS = 12 * SAAT;
export const NOBET_DENEME_PENCERE_MS = 10 * DAKIKA;
export const NOBET_DENEME_SINIRI = 15;
export const NOBET_GEREKLI_MESAJ = "Önce nöbet başlatın (kartınızı okutun).";
export const ORTAK_CIHAZ_DEGIL_MESAJ = "Bu cihaz ortak cihaz olarak işaretli değil.";
export const KART_GECERSIZ_MESAJ = "Kart geçersiz ya da iptal edilmiş.";
const NOBET_OMRU_MS = 90 * GUN_MS;
const IZ_LIMIT_VARSAYILAN = 200;
const IZ_LIMIT_EN_COK = 500;

const PERSONEL_AD_DESENI = /^1\.[A-Za-z0-9_-]{24,158}$/;
const PERSONEL_GOREV_DESENI = /^1\.[A-Za-z0-9_-]{24,238}$/;
const BELIRTEC_DESENI = /^[A-Za-z0-9_-]{43}$/;
const KISA_KOD_DESENI = /^[0-9]{4}$/;
const GUN_DESENI = /^\d{4}-\d{2}-\d{2}$/;
const KIMLIK_PERSONEL = /^\/api\/yaghane\/personel\/([0-9]{1,12})$/;
const KIMLIK_KART_YENILE = /^\/api\/yaghane\/personel\/([0-9]{1,12})\/kart-yenile$/;

/**
 * Android /api/yaghane/olaylar ve okunmamış sayacı için SQL süzgeci (goc-iz.sql varken):
 * Yalnız kritik uyarılar (+ SMS gitmişken yapılan KAYIT_DUZELTILDI) döner.
 * Normal operasyon izleri yalnız GET /api/yaghane/iz ekranında görünür.
 */
export const UYARI_OLAY_KOSULU =
  "ol.kod NOT IN ('KABUL_ACILDI', 'PARCA_KAYDEDILDI', 'DARA_ALINDI', 'KABUL_IPTAL', " +
  "'ARAC_EKLENDI', 'ARAC_SILINDI', 'NOBET_BASLADI', 'NOBET_BITTI', 'YAG_GIRILDI', 'YAG_DUZELTILDI', " +
  "'TAHSILAT_ALINDI', 'MASRAF_EKLENDI', 'TESLIM_GERI_ALINDI', 'GUN_KAPATILDI', 'KASA_ACILIS', 'AYAR_DEGISTI', 'KULLANICI_EKLENDI', 'KULLANICI_SILINDI', 'TESLIM_EDILDI', 'DEPO_HAREKETI', 'AMBALAJ_HAREKETI', 'PIRINA_YAZILDI') " +
  "AND (ol.kod != 'KAYIT_DUZELTILDI' OR (ol.islem IS NOT NULL AND ol.islem LIKE '%sms%'))";

export const UYARI_OLAY_KOSULU_YALIN =
  "kod NOT IN ('KABUL_ACILDI', 'PARCA_KAYDEDILDI', 'DARA_ALINDI', 'KABUL_IPTAL', " +
  "'ARAC_EKLENDI', 'ARAC_SILINDI', 'NOBET_BASLADI', 'NOBET_BITTI', 'YAG_GIRILDI', 'YAG_DUZELTILDI', " +
  "'TAHSILAT_ALINDI', 'MASRAF_EKLENDI', 'TESLIM_GERI_ALINDI', 'GUN_KAPATILDI', 'KASA_ACILIS', 'AYAR_DEGISTI', 'KULLANICI_EKLENDI', 'KULLANICI_SILINDI', 'TESLIM_EDILDI', 'DEPO_HAREKETI', 'AMBALAJ_HAREKETI', 'PIRINA_YAZILDI') " +
  "AND (kod != 'KAYIT_DUZELTILDI' OR (islem IS NOT NULL AND islem LIKE '%sms%'))";

function bosIse(deger) {
  return deger === undefined || deger === null;
}

function tamSayi(deger, alt, ust) {
  const n = typeof deger === "string" && /^[0-9]{1,15}$/.test(deger) ? Number(deger) : deger;
  if (typeof n !== "number" || !Number.isInteger(n) || n < alt || n > ust) {
    return null;
  }
  return n;
}

function ikiliOku(deger) {
  if (deger === true || deger === 1 || deger === "1") {
    return 1;
  }
  if (deger === false || deger === 0 || deger === "0") {
    return 0;
  }
  return null;
}

/** Olay yazımı için oturumdan tek tip kimlik çıkarır. Cihaz oturumunda kullanici_id yazılmaz. */
export function olayKimlik(o) {
  if (!o) {
    return { kullanici_id: null, cihaz_id: null, personel_id: null, nobetsiz: false };
  }
  if (o.cihaz_id) {
    return {
      kullanici_id: null,
      cihaz_id: Number(o.cihaz_id),
      personel_id: o.personel_id ? Number(o.personel_id) : null,
      nobetsiz: Boolean(o.cihaz_ortak && !o.personel_id),
    };
  }
  return {
    kullanici_id: o.kullanici_id ? Number(o.kullanici_id) : null,
    cihaz_id: null,
    personel_id: null,
    nobetsiz: false,
  };
}

/** Olay islem etiketine ortak havuz/dolum nöbetsiz işareti ekler (CHECK ^[a-z_]{1,24}$ korunur). */
export function islemEtiketi(islem, nobetsiz) {
  const temel = typeof islem === "string" && /^[a-z_]{1,24}$/.test(islem) ? islem : null;
  if (!nobetsiz) {
    return temel;
  }
  if (!temel) {
    return "nobetsiz";
  }
  if (temel.includes("nobetsiz")) {
    return temel;
  }
  const birlesik = temel + "_nobetsiz";
  if (birlesik.length <= 24) {
    return birlesik;
  }
  return "nobetsiz";
}

/**
 * Tek satırlı olay INSERT sorgusu üretir. goc-iz.sql varsa cihaz_id, personel_id, kabul_id sütunlarını yazar;
 * göç yoksa eski sütunlarla geriye dönük çalışır.
 */
export async function olayEkleSorgusu(db, o, a) {
  const izVar = await gocIzVar(db);
  const kim = olayKimlik(o);
  const yaghaneId = a.yaghane_id !== undefined ? a.yaghane_id : o.yaghane_id;
  if (izVar) {
    const islem = islemEtiketi(a.islem || null, kim.nobetsiz);
    // YD17: şifreli düzeltme sebebi yalnız çağıran verdiyse (goc-duzeltme-sebep.sql denetimi çağıranda).
    if (a.sebep_sifreli) {
      return db
        .prepare(
          "INSERT INTO olay (yaghane_id, zaman, kod, sira_id, kasa_id, kullanici_id, eski, yeni, destek, islem, cihaz_id, personel_id, kabul_id, sebep_sifreli) " +
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
        )
        .bind(
          yaghaneId,
          a.simdi,
          a.kod,
          bosIse(a.sira_id) ? null : a.sira_id,
          bosIse(a.kasa_id) ? null : a.kasa_id,
          kim.kullanici_id,
          bosIse(a.eski) ? null : a.eski,
          bosIse(a.yeni) ? null : a.yeni,
          a.destek ? 1 : 0,
          islem,
          kim.cihaz_id,
          kim.personel_id,
          bosIse(a.kabul_id) ? null : a.kabul_id,
          a.sebep_sifreli
        );
    }
    return db
      .prepare(
        "INSERT INTO olay (yaghane_id, zaman, kod, sira_id, kasa_id, kullanici_id, eski, yeni, destek, islem, cihaz_id, personel_id, kabul_id) " +
          "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      )
      .bind(
        yaghaneId,
        a.simdi,
        a.kod,
        bosIse(a.sira_id) ? null : a.sira_id,
        bosIse(a.kasa_id) ? null : a.kasa_id,
        kim.kullanici_id,
        bosIse(a.eski) ? null : a.eski,
        bosIse(a.yeni) ? null : a.yeni,
        a.destek ? 1 : 0,
        islem,
        kim.cihaz_id,
        kim.personel_id,
        bosIse(a.kabul_id) ? null : a.kabul_id
      );
  }
  const eskiKullanici = o && o.kullanici_id ? o.kullanici_id : null;
  return db
    .prepare(
      "INSERT INTO olay (yaghane_id, zaman, kod, sira_id, kasa_id, kullanici_id, eski, yeni) " +
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    )
    .bind(
      yaghaneId,
      a.simdi,
      a.kod,
      bosIse(a.sira_id) ? null : a.sira_id,
      bosIse(a.kasa_id) ? null : a.kasa_id,
      eskiKullanici,
      bosIse(a.eski) ? null : a.eski,
      bosIse(a.yeni) ? null : a.yeni
    );
}

/** Yalnız goc-iz.sql uygulanmışsa yeni iz olayını yazar; göçsüz şemada sessizce geçer. */
export async function izOlayiYaz(db, o, a) {
  if (!(await gocIzVar(db))) {
    return false;
  }
  const sorgu = await olayEkleSorgusu(db, o, a);
  await sorgu.run();
  return true;
}

/**
 * YD17.4 (P6): Para / gün sonu iz olayını yazar. Yalnız goc-iz.sql ve goc-iz-para.sql uygulanmışsa yazar;
 * göç uygulanmamış veritabanında sessizce atlar. Olay satırına düz tutar/isim yazılmaz, yalnız kimlikler.
 */
export async function izOlayiParaYaz(db, o, a) {
  if (!(await gocIzVar(db))) {
    return false;
  }
  if (!(await gocIzParaVar(db))) {
    return false;
  }
  const sorgu = await olayEkleSorgusu(db, o, a);
  await sorgu.run();
  return true;
}

/** YD39: ayar, kullanıcı, teslim ve stok izi. Yalnız goc-iz-2.sql uygulanmışsa yazar; müşteri adı ve tutar yazılmaz. */
export async function izOlayi2Yaz(db, o, a) {
  if (!(await gocIzVar(db)) || !(await gocIz2Var(db))) {
    return false;
  }
  // Asıl iş zaten kaydedildi: iz yazılamadı diye kullanıcıya "olmadı" denmez (yoksa teslimi ikinci kez dener).
  try {
    const sorgu = await olayEkleSorgusu(db, o, a);
    await sorgu.run();
    return true;
  } catch {
    return false;
  }
}

/** Ayar sütunu → olay.islem etiketi (yalnız a-z ve alt çizgi). Metin ayarlar sayıya çevrilir. */
const AYAR_IZLERI = [
  ["ucret_kg", "ucret"], ["hak_orani", "hak_orani"], ["kapasite_kg_saat", "kapasite"],
  ["teneke16_kurus", "teneke_fiyat"], ["bidon5_kurus", "bidon_fiyat"], ["bidon_yesil_kurus", "yesil_fiyat"],
  ["yesil_bidon_lt", "yesil_litre"], ["skt_ay", "skt_ay"], ["varsayilan_hak_tank_id", "hak_tank"],
  ["kasa_acik", "kasa_acik"], ["kantar_acik", "kantar_acik"], ["bakim_acik", "bakim_acik"],
  ["istasyon_acik", "istasyon_acik"], ["kabul_acik", "kabul_acik"], ["yonetim_patron", "yonetim_patron"],
  ["havuz_sayisi", "havuz_sayisi"], ["goz_sayisi", "goz_sayisi"], ["box_dara_kg", "box_dara"],
  ["gun_baslangic", "gun_baslangic"], ["yag_birimi", "yag_birimi"],
];

function ayarSayisi(sutun, deger) {
  if (sutun === "yag_birimi") {
    return deger === "kg" ? 1 : 0;
  }
  if (bosIse(deger)) {
    return null;
  }
  if (sutun === "gun_baslangic") {
    const m = /^(\d\d):(\d\d)$/.exec(String(deger));
    return m ? Number(m[1]) * 100 + Number(m[2]) : null;
  }
  const n = Number(deger);
  return Number.isFinite(n) ? n : null;
}

/** Değişen her ayar için bir AYAR_DEGISTI (eski, yeni). */
export async function ayarIziYaz(db, o, once, sonra, simdi) {
  if (!once || !sonra || !(await gocIz2Var(db))) {
    return;
  }
  for (const [sutun, etiket] of AYAR_IZLERI) {
    const eski = ayarSayisi(sutun, once[sutun]);
    const yeni = ayarSayisi(sutun, sonra[sutun]);
    if (eski !== yeni) {
      await izOlayi2Yaz(db, o, { simdi, kod: "AYAR_DEGISTI", islem: etiket, eski, yeni });
    }
  }
}

/**
 * Nöbetin planlanan bitişi: başlama + 12 saat ile bir sonraki yağhane gün başından (varsayılan 05:00)
 * hangisi daha erken ise o an.
 */
export function nobetBitisPlani(baslama, gunBaslangic) {
  const onIkiSaat = Number(baslama) + NOBET_EN_COK_MS;
  const bugun = yaghaneGunu(Number(baslama), gunBaslangic);
  const sonraki = gunBasiMs(sonrakiGun(bugun), gunBaslangic);
  return Math.min(onIkiSaat, sonraki);
}

function sureBitisSebebi(baslama, bitisPlan) {
  return Number(bitisPlan) < Number(baslama) + NOBET_EN_COK_MS ? "gun_basi" : "sure";
}

/** Bir cihazın açık nöbetini kapatır ve NOBET_BITTI yazar. Kapanan satır sayısını döner. */
export async function cihazNobetiniKapat(db, yaghaneId, cihazId, simdi, sebep) {
  if (!(await gocIzVar(db))) {
    return 0;
  }
  const acik = await db
    .prepare("SELECT id, personel_id FROM nobet WHERE yaghane_id = ? AND cihaz_id = ? AND bitis IS NULL ORDER BY id DESC LIMIT 1")
    .bind(yaghaneId, cihazId)
    .first();
  if (!acik) {
    return 0;
  }
  const r = await db
    .prepare("UPDATE nobet SET bitis = ?, bitis_sebep = ? WHERE id = ? AND bitis IS NULL")
    .bind(simdi, sebep, acik.id)
    .run();
  if (r.meta && r.meta.changes === 1) {
    await db
      .prepare(
        "INSERT INTO olay (yaghane_id, zaman, kod, destek, islem, cihaz_id, personel_id) " +
          "VALUES (?, ?, 'NOBET_BITTI', 0, ?, ?, ?)"
      )
      .bind(yaghaneId, simdi, sebep, cihazId, Number(acik.personel_id))
      .run();
    return 1;
  }
  return 0;
}

/** Bir personelin tüm cihazlardaki açık nöbetlerini kapatır (pasif yapma veya silme anında). */
async function personelNobetleriniKapat(db, yaghaneId, personelId, simdi, sebep) {
  const aciklar = (
    await db
      .prepare("SELECT id, cihaz_id FROM nobet WHERE yaghane_id = ? AND personel_id = ? AND bitis IS NULL")
      .bind(yaghaneId, personelId)
      .all()
  ).results || [];
  for (const n of aciklar) {
    const r = await db
      .prepare("UPDATE nobet SET bitis = ?, bitis_sebep = ? WHERE id = ? AND bitis IS NULL")
      .bind(simdi, sebep, n.id)
      .run();
    if (r.meta && r.meta.changes === 1) {
      await db
        .prepare(
          "INSERT INTO olay (yaghane_id, zaman, kod, destek, islem, cihaz_id, personel_id) " +
            "VALUES (?, ?, 'NOBET_BITTI', 0, ?, ?, ?)"
        )
        .bind(yaghaneId, simdi, sebep, Number(n.cihaz_id), personelId)
        .run();
    }
  }
}

/**
 * oturumBul içinden çağrılır: ortak cihazın etkin nöbetini okur.
 * 12 saat ya da gün başı (05:00) dolduysa ya da personel pasif/silindiyse nöbeti anında kapatıp NOBET_BITTI yazar.
 */
export async function aktifNobetiCoz(db, cihazId, yaghaneId, anahtarli, simdi) {
  if (!(await gocIzVar(db))) {
    return null;
  }
  const n = await db
    .prepare(
      "SELECT n.id, n.personel_id, n.yontem, n.baslama, n.bitis_plan, p.ad_sifreli, p.aktif " +
        "FROM nobet n LEFT JOIN personel p ON p.id = n.personel_id AND p.yaghane_id = n.yaghane_id " +
        "WHERE n.cihaz_id = ? AND n.yaghane_id = ? AND n.bitis IS NULL ORDER BY n.id DESC LIMIT 1"
    )
    .bind(cihazId, yaghaneId)
    .first();
  if (!n) {
    return null;
  }
  const pasif = !n.ad_sifreli || Number(n.aktif) !== 1;
  const doldu = Number(n.bitis_plan) <= simdi;
  if (pasif || doldu) {
    const sebep = pasif ? "personel_pasif" : sureBitisSebebi(n.baslama, n.bitis_plan);
    const bitisZamani = pasif ? simdi : Math.min(simdi, Number(n.bitis_plan));
    const r = await db
      .prepare("UPDATE nobet SET bitis = ?, bitis_sebep = ? WHERE id = ? AND bitis IS NULL")
      .bind(bitisZamani, sebep, n.id)
      .run();
    if (r.meta && r.meta.changes === 1) {
      await db
        .prepare(
          "INSERT INTO olay (yaghane_id, zaman, kod, destek, islem, cihaz_id, personel_id) " +
            "VALUES (?, ?, 'NOBET_BITTI', 0, ?, ?, ?)"
        )
        .bind(yaghaneId, bitisZamani, sebep, cihazId, Number(n.personel_id))
        .run();
    }
    return null;
  }
  return {
    id: Number(n.id),
    personel_id: Number(n.personel_id),
    ad_sifreli: anahtarli ? n.ad_sifreli : null,
    yontem: n.yontem,
    baslama: Number(n.baslama),
    bitis_plan: Number(n.bitis_plan),
  };
}

/**
 * oturumGerekli içinden çağrılır: ortak cihaz oturumuna aktif nöbet ve personel_id bilgisini bağlar.
 * Süresi dolmuşsa nöbeti kapatıp NOBET_BITTI yazar.
 */
export async function nobetYukle(db, o, simdi) {
  if (!o || !o.cihaz_id || !o.cihaz_ortak) {
    return;
  }
  const nobet = await aktifNobetiCoz(db, o.cihaz_id, o.yaghane_id, Boolean(o.cihaz_anahtarli), simdi);
  o.nobet = nobet;
  o.personel_id = nobet ? nobet.personel_id : null;
}

/**
 * oturumGerekli içinden çağrılır (Karar 5):
 * Ortak işaretli kantar/ofis cihazında aktif nöbet yokken çevrimiçi yazma istekleri 409 NOBET_GEREKLI alır.
 * Havuz/dolum çevrimdışı kuyruğundan geç ulaşan istekler reddedilmez; yalnız cihaz_id ile işlenir (islem='nobetsiz').
 */
export function nobetKapisi(o, request, Hata) {
  if (!o || !o.cihaz_id || !o.cihaz_ortak || o.personel_id) {
    return;
  }
  if (o.cihaz_rol !== "kantar" && o.cihaz_rol !== "ofis") {
    return;
  }
  if (request.method === "GET") {
    return;
  }
  const yol = new URL(request.url).pathname;
  if (yol === "/api/yaghane/hata" || yol === "/api/yaghane/nobet/baslat" || yol === "/api/yaghane/nobet/bitir") {
    return;
  }
  throw new Hata(409, "NOBET_GEREKLI", NOBET_GEREKLI_MESAJ);
}

/** /gun → ayar.iz: { goc: true | false }. Kişisel veri yok. */
export async function izAyari(db) {
  return { goc: await gocIzVar(db) };
}

/** /gun satırlarına (göç varsa) olusturma, olusturan_*, duzeltme_no ve sms_gonderildi ekler; hamHarita verilirse sira sorgusu atmaz. */
export async function izBilgisiEkle(db, satirlar, o, hamHarita = null) {
  if (!Array.isArray(satirlar) || satirlar.length === 0) {
    return;
  }
  if (!(await gocIzVar(db))) {
    return;
  }
  const ids = satirlar.map((s) => Number(s.id)).filter((id) => Number.isInteger(id) && id > 0);
  if (ids.length === 0) {
    return;
  }
  const yerler = ids.map(() => "?").join(", ");
  let harita = hamHarita;
  if (!harita) {
    const r = await db
      .prepare("SELECT id, olusturma, olusturan_cihaz_id, olusturan_personel_id, duzeltme_no FROM sira WHERE id IN (" + yerler + ")")
      .bind(...ids)
      .all();
    harita = new Map((r.results || []).map((x) => [Number(x.id), x]));
  }
  const smsGiden = new Set();
  if (o && o.rol === "ofis" && (await sutunVar(db, "sms_kuyruk", "durum"))) {
    const sr = await db
      .prepare(
        "SELECT DISTINCT sira_id FROM sms_kuyruk WHERE yaghane_id = ? AND durum = 'GONDERILDI' AND sira_id IN (" + yerler + ")"
      )
      .bind(o.yaghane_id, ...ids)
      .all();
    for (const x of sr.results || []) {
      smsGiden.add(Number(x.sira_id));
    }
  }
  for (const s of satirlar) {
    const k = harita.get(Number(s.id));
    if (!k) {
      continue;
    }
    s.olusturma = bosIse(k.olusturma) ? Number(s.gelis) : Number(k.olusturma);
    s.olusturan_cihaz_id = bosIse(k.olusturan_cihaz_id) ? null : Number(k.olusturan_cihaz_id);
    s.olusturan_personel_id = bosIse(k.olusturan_personel_id) ? null : Number(k.olusturan_personel_id);
    s.duzeltme_no = Number(k.duzeltme_no || 0);
    if (o && o.rol === "ofis") {
      s.sms_gonderildi = smsGiden.has(Number(s.id));
    }
  }
}

// ===================================================================== PERSONEL YÖNETİMİ

async function gocIzGerekli(db, Hata) {
  if (!(await gocIzVar(db))) {
    throw new Hata(503, "GOC_GEREKLI", GOC_IZ);
  }
}

async function izYonetimGerekli(db, o, Hata) {
  if (o.rol !== "ofis" || o.destek || o.cihaz_id) {
    throw new Hata(403, "YETKI_YOK", "Bu işlemi yalnız yetkili ofis ya da patron yapabilir.");
  }
  await yonetimGerekli(db, o, Hata);
}

function personelAdOku(deger, Hata) {
  if (typeof deger !== "string" || !PERSONEL_AD_DESENI.test(deger)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Personel adı şifreli olarak gerekli.");
  }
  return deger;
}

function personelGorevOku(deger, Hata) {
  if (bosIse(deger) || deger === "") {
    return null;
  }
  if (typeof deger !== "string" || !PERSONEL_GOREV_DESENI.test(deger)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Görev notu şifreli gelmeli.");
  }
  return deger;
}

async function benzersizKisaKod(db, yaghaneId, Hata) {
  for (let i = 0; i < 40; i++) {
    const num = crypto.getRandomValues(new Uint32Array(1))[0] % 9000;
    const kod = String(1000 + num);
    const varMi = await db
      .prepare("SELECT 1 AS x FROM personel_kart WHERE yaghane_id = ? AND kisa_kod = ? AND iptal_zaman IS NULL")
      .bind(yaghaneId, kod)
      .first();
    if (!varMi) {
      return kod;
    }
  }
  throw new Hata(503, "KOD_YOK", "Boş kısa kart kodu üretilemedi; tekrar deneyin.");
}

function personelSatiri(r) {
  return {
    id: Number(r.id),
    ad_sifreli: r.ad_sifreli,
    gorev_sifreli: r.gorev_sifreli || null,
    anahtar_izi: r.anahtar_izi,
    aktif: Number(r.aktif) === 1,
    kisa_kod: r.kisa_kod || null,
    olusturma: Number(r.olusturma),
    guncelleme: Number(r.guncelleme),
  };
}

async function personelListesi(request, env, simdi, y) {
  const o = await y.oturumGerekli(request, env, simdi);
  await izYonetimGerekli(env.DB, o, y.Hata);
  await gocIzGerekli(env.DB, y.Hata);
  const r = await env.DB.prepare(
    "SELECT p.id, p.ad_sifreli, p.gorev_sifreli, p.anahtar_izi, p.aktif, p.olusturma, p.guncelleme, k.kisa_kod " +
      "FROM personel p " +
      "LEFT JOIN personel_kart k ON k.personel_id = p.id AND k.yaghane_id = p.yaghane_id AND k.iptal_zaman IS NULL " +
      "WHERE p.yaghane_id = ? ORDER BY p.aktif DESC, p.id ASC"
  )
    .bind(o.yaghane_id)
    .all();
  return y.json({ personeller: (r.results || []).map(personelSatiri) });
}

async function personelEkle(request, env, simdi, y) {
  const o = await y.oturumGerekli(request, env, simdi);
  await izYonetimGerekli(env.DB, o, y.Hata);
  await gocIzGerekli(env.DB, y.Hata);
  if (!o.anahtar_izi) {
    throw new y.Hata(409, "ANAHTAR_YOK", "Önce fabrika anahtarı oluşturulmalı.");
  }
  const veri = await y.govdeOku(request);
  y.anahtarIziDenetle(request, o, veri, y.Hata);
  const adSifreli = personelAdOku(veri.ad_sifreli, y.Hata);
  const gorevSifreli = personelGorevOku(veri.gorev_sifreli, y.Hata);
  const belirtec = b64u(rastgele(32));
  const ozet = await sha256(belirtec);
  const kisaKod = await benzersizKisaKod(env.DB, o.yaghane_id, y.Hata);
  const pRes = await env.DB.prepare(
    "INSERT INTO personel (yaghane_id, ad_sifreli, gorev_sifreli, anahtar_izi, aktif, olusturma, guncelleme) " +
      "VALUES (?, ?, ?, ?, 1, ?, ?)"
  )
    .bind(o.yaghane_id, adSifreli, gorevSifreli, o.anahtar_izi, simdi, simdi)
    .run();
  const id = Number(pRes.meta.last_row_id);
  await env.DB.prepare(
    "INSERT INTO personel_kart (yaghane_id, personel_id, kart_ozet, kisa_kod, olusturma) VALUES (?, ?, ?, ?, ?)"
  )
    .bind(o.yaghane_id, id, ozet, kisaKod, simdi)
    .run();
  return y.json(
    {
      personel: {
        id,
        ad_sifreli: adSifreli,
        gorev_sifreli: gorevSifreli,
        anahtar_izi: o.anahtar_izi,
        aktif: true,
        kisa_kod: kisaKod,
        olusturma: simdi,
        guncelleme: simdi,
      },
      kart: {
        belirtec,
        kisa_kod: kisaKod,
      },
    },
    201
  );
}

async function personelGuncelle(request, env, simdi, id, y) {
  const o = await y.oturumGerekli(request, env, simdi);
  await izYonetimGerekli(env.DB, o, y.Hata);
  await gocIzGerekli(env.DB, y.Hata);
  const veri = await y.govdeOku(request);
  y.anahtarIziDenetle(request, o, veri, y.Hata);
  const mevcut = await env.DB.prepare(
    "SELECT id, ad_sifreli, gorev_sifreli, anahtar_izi, aktif, olusturma FROM personel WHERE id = ? AND yaghane_id = ?"
  )
    .bind(id, o.yaghane_id)
    .first();
  if (!mevcut) {
    throw new y.Hata(404, "YOK", "Personel bulunamadı.");
  }
  const adSifreli = veri.ad_sifreli !== undefined ? personelAdOku(veri.ad_sifreli, y.Hata) : mevcut.ad_sifreli;
  const gorevSifreli = Object.prototype.hasOwnProperty.call(veri, "gorev_sifreli")
    ? personelGorevOku(veri.gorev_sifreli, y.Hata)
    : mevcut.gorev_sifreli;
  let aktif = Number(mevcut.aktif);
  if (veri.aktif !== undefined) {
    const ok = ikiliOku(veri.aktif);
    if (ok === null) {
      throw new y.Hata(400, "GECERSIZ_ISTEK", "aktif 0 ya da 1 olmalı.");
    }
    aktif = ok;
  }
  const yeniIz = veri.ad_sifreli !== undefined && o.anahtar_izi ? o.anahtar_izi : mevcut.anahtar_izi;
  await env.DB.prepare(
    "UPDATE personel SET ad_sifreli = ?, gorev_sifreli = ?, anahtar_izi = ?, aktif = ?, guncelleme = ? WHERE id = ? AND yaghane_id = ?"
  )
    .bind(adSifreli, gorevSifreli, yeniIz, aktif, simdi, id, o.yaghane_id)
    .run();
  if (aktif === 0 && Number(mevcut.aktif) === 1) {
    await personelNobetleriniKapat(env.DB, o.yaghane_id, id, simdi, "personel_pasif");
  }
  const k = await env.DB.prepare(
    "SELECT kisa_kod FROM personel_kart WHERE yaghane_id = ? AND personel_id = ? AND iptal_zaman IS NULL LIMIT 1"
  )
    .bind(o.yaghane_id, id)
    .first();
  return y.json({
    personel: {
      id,
      ad_sifreli: adSifreli,
      gorev_sifreli: gorevSifreli || null,
      anahtar_izi: yeniIz,
      aktif: aktif === 1,
      kisa_kod: k ? k.kisa_kod : null,
      olusturma: Number(mevcut.olusturma),
      guncelleme: simdi,
    },
  });
}

async function personelSil(request, env, simdi, id, y) {
  const o = await y.oturumGerekli(request, env, simdi);
  await izYonetimGerekli(env.DB, o, y.Hata);
  await gocIzGerekli(env.DB, y.Hata);
  const mevcut = await env.DB.prepare("SELECT id FROM personel WHERE id = ? AND yaghane_id = ?")
    .bind(id, o.yaghane_id)
    .first();
  if (!mevcut) {
    throw new y.Hata(404, "YOK", "Personel bulunamadı.");
  }
  await personelNobetleriniKapat(env.DB, o.yaghane_id, id, simdi, "personel_pasif");
  await env.DB.batch([
    env.DB.prepare("DELETE FROM personel_kart WHERE yaghane_id = ? AND personel_id = ?").bind(o.yaghane_id, id),
    env.DB.prepare("DELETE FROM personel WHERE id = ? AND yaghane_id = ?").bind(id, o.yaghane_id),
  ]);
  return y.json({ ok: true, id });
}

async function personelKartYenile(request, env, simdi, id, y) {
  const o = await y.oturumGerekli(request, env, simdi);
  await izYonetimGerekli(env.DB, o, y.Hata);
  await gocIzGerekli(env.DB, y.Hata);
  await y.govdeOku(request);
  const mevcut = await env.DB.prepare("SELECT id FROM personel WHERE id = ? AND yaghane_id = ?")
    .bind(id, o.yaghane_id)
    .first();
  if (!mevcut) {
    throw new y.Hata(404, "YOK", "Personel bulunamadı.");
  }
  const belirtec = b64u(rastgele(32));
  const ozet = await sha256(belirtec);
  const kisaKod = await benzersizKisaKod(env.DB, o.yaghane_id, y.Hata);
  await env.DB.batch([
    env.DB.prepare(
      "UPDATE personel_kart SET iptal_zaman = ? WHERE yaghane_id = ? AND personel_id = ? AND iptal_zaman IS NULL"
    ).bind(simdi, o.yaghane_id, id),
    env.DB.prepare(
      "INSERT INTO personel_kart (yaghane_id, personel_id, kart_ozet, kisa_kod, olusturma) VALUES (?, ?, ?, ?, ?)"
    ).bind(o.yaghane_id, id, ozet, kisaKod, simdi),
  ]);
  return y.json({ ok: true, personel_id: id, kart: { belirtec, kisa_kod: kisaKod } });
}

// ===================================================================== ORTAK CİHAZ NÖBET UÇLARI

async function ortakCihazGerekli(env, o, Hata) {
  if (!o.cihaz_id || o.destek) {
    throw new Hata(403, "YETKI_YOK", "Nöbet yalnız eşlenmiş ortak cihazdan yönetilir.");
  }
  await gocIzGerekli(env.DB, Hata);
  if (!o.cihaz_ortak) {
    throw new Hata(409, "ORTAK_CIHAZ_DEGIL", ORTAK_CIHAZ_DEGIL_MESAJ);
  }
}

function kartBelirteciCoz(ham) {
  if (typeof ham !== "string") {
    return null;
  }
  const temiz = ham.trim();
  const m = /^zd-kart:1:([A-Za-z0-9_-]{43})$/.exec(temiz);
  if (m) {
    return m[1];
  }
  return BELIRTEC_DESENI.test(temiz) ? temiz : null;
}

async function nobetDurum(request, env, simdi, y) {
  const o = await y.oturumGerekli(request, env, simdi);
  await ortakCihazGerekli(env, o, y.Hata);
  let personeller = [];
  if (o.cihaz_anahtarli) {
    const r = await env.DB.prepare(
      "SELECT id, ad_sifreli FROM personel WHERE yaghane_id = ? AND aktif = 1 ORDER BY id ASC"
    )
      .bind(o.yaghane_id)
      .all();
    personeller = (r.results || []).map((p) => ({ id: Number(p.id), ad_sifreli: p.ad_sifreli }));
  }
  return y.json({
    nobet: o.nobet || null,
    cihaz: {
      id: o.cihaz_id,
      ad: o.cihaz_ad,
      rol: o.cihaz_rol,
      anahtarli: Boolean(o.cihaz_anahtarli),
      ortak: true,
    },
    personeller,
  });
}

async function nobetHizDenetle(db, cihazId, simdi, Hata) {
  const anahtar = "nb:" + cihazId;
  const d = await denemeSayisi(db, anahtar, simdi, NOBET_DENEME_PENCERE_MS);
  if (d.n >= NOBET_DENEME_SINIRI) {
    const bekle = Math.max(1, Math.ceil((d.ilk + NOBET_DENEME_PENCERE_MS - simdi) / 1000));
    throw new Hata(429, "COK_DENEME", "Çok fazla geçersiz kart denemesi. Biraz bekle.", { bekle_sn: bekle });
  }
  return anahtar;
}

async function nobetBaslat(request, env, simdi, y) {
  const o = await y.oturumGerekli(request, env, simdi);
  await ortakCihazGerekli(env, o, y.Hata);
  const veri = await y.govdeOku(request);
  const anahtar = await nobetHizDenetle(env.DB, o.cihaz_id, simdi, y.Hata);
  let hedef = null;
  let yontem = null;

  if (veri.kart_belirtec !== undefined && veri.kart_belirtec !== null && String(veri.kart_belirtec).trim() !== "") {
    const belirtec = kartBelirteciCoz(String(veri.kart_belirtec));
    if (!belirtec) {
      await denemeYaz(env.DB, anahtar, simdi);
      throw new y.Hata(401, "KART_GECERSIZ", KART_GECERSIZ_MESAJ);
    }
    const ozet = await sha256(belirtec);
    hedef = await env.DB.prepare(
      "SELECT p.id, p.ad_sifreli, p.aktif FROM personel_kart k " +
        "JOIN personel p ON p.id = k.personel_id AND p.yaghane_id = k.yaghane_id " +
        "WHERE k.yaghane_id = ? AND k.kart_ozet = ? AND k.iptal_zaman IS NULL"
    )
      .bind(o.yaghane_id, ozet)
      .first();
    if (!hedef || Number(hedef.aktif) !== 1) {
      await denemeYaz(env.DB, anahtar, simdi);
      throw new y.Hata(401, "KART_GECERSIZ", KART_GECERSIZ_MESAJ);
    }
    yontem = "qr";
  } else if (veri.kisa_kod !== undefined && veri.kisa_kod !== null && String(veri.kisa_kod).trim() !== "") {
    const kod = String(veri.kisa_kod).trim();
    if (!KISA_KOD_DESENI.test(kod)) {
      await denemeYaz(env.DB, anahtar, simdi);
      throw new y.Hata(401, "KART_GECERSIZ", KART_GECERSIZ_MESAJ);
    }
    hedef = await env.DB.prepare(
      "SELECT p.id, p.ad_sifreli, p.aktif FROM personel_kart k " +
        "JOIN personel p ON p.id = k.personel_id AND p.yaghane_id = k.yaghane_id " +
        "WHERE k.yaghane_id = ? AND k.kisa_kod = ? AND k.iptal_zaman IS NULL"
    )
      .bind(o.yaghane_id, kod)
      .first();
    if (!hedef || Number(hedef.aktif) !== 1) {
      await denemeYaz(env.DB, anahtar, simdi);
      throw new y.Hata(401, "KART_GECERSIZ", KART_GECERSIZ_MESAJ);
    }
    yontem = "kod";
  } else if (veri.personel_id !== undefined && veri.personel_id !== null) {
    if (!o.cihaz_anahtarli) {
      throw new y.Hata(403, "YETKI_YOK", "Bu cihazda nöbet kart okutarak ya da 4 haneli kart numarasıyla başlatılır.");
    }
    const pid = tamSayi(veri.personel_id, 1, Number.MAX_SAFE_INTEGER);
    if (pid === null) {
      throw new y.Hata(400, "GECERSIZ_ISTEK", "Personel geçersiz.");
    }
    hedef = await env.DB.prepare(
      "SELECT id, ad_sifreli, aktif FROM personel WHERE id = ? AND yaghane_id = ? AND aktif = 1"
    )
      .bind(pid, o.yaghane_id)
      .first();
    if (!hedef) {
      throw new y.Hata(404, "YOK", "Etkin personel bulunamadı.");
    }
    yontem = "secim";
  } else {
    throw new y.Hata(400, "GECERSIZ_ISTEK", "Kart belirteci, kısa kod ya da personel seçimi gerekli.");
  }

  await denemeleriSil(env.DB, anahtar);
  await cihazNobetiniKapat(env.DB, o.yaghane_id, o.cihaz_id, simdi, "yeni_nobet");
  const bitisPlan = nobetBitisPlani(simdi, o.gun_baslangic);
  const nRes = await env.DB.prepare(
    "INSERT INTO nobet (yaghane_id, cihaz_id, personel_id, yontem, baslama, bitis_plan) VALUES (?, ?, ?, ?, ?, ?)"
  )
    .bind(o.yaghane_id, o.cihaz_id, Number(hedef.id), yontem, simdi, bitisPlan)
    .run();
  const nobetId = Number(nRes.meta.last_row_id);
  await env.DB.prepare(
    "INSERT INTO olay (yaghane_id, zaman, kod, destek, islem, cihaz_id, personel_id) " +
      "VALUES (?, ?, 'NOBET_BASLADI', 0, ?, ?, ?)"
  )
    .bind(o.yaghane_id, simdi, yontem, o.cihaz_id, Number(hedef.id))
    .run();
  await veriSurumArtir(env.DB, o.yaghane_id);
  return y.json({
    ok: true,
    nobet: {
      id: nobetId,
      personel_id: Number(hedef.id),
      ad_sifreli: o.cihaz_anahtarli ? hedef.ad_sifreli : null,
      yontem,
      baslama: simdi,
      bitis_plan: bitisPlan,
    },
  });
}

async function nobetBitir(request, env, simdi, y) {
  const o = await y.oturumGerekli(request, env, simdi);
  await ortakCihazGerekli(env, o, y.Hata);
  await y.govdeOku(request);
  const kapandi = (await cihazNobetiniKapat(env.DB, o.yaghane_id, o.cihaz_id, simdi, "elle")) > 0;
  await veriSurumArtir(env.DB, o.yaghane_id);
  return y.json({ ok: true, kapandi });
}

// ===================================================================== PATRON "İZ KAYDI" EKRANI

function gunSayisindanTarih(n) {
  const s = String(Math.round(Number(n) || 0));
  if (!/^[0-9]{8}$/.test(s)) {
    return null;
  }
  const gun = s.slice(0, 4) + "-" + s.slice(4, 6) + "-" + s.slice(6, 8);
  return GUN_DESENI.test(gun) ? gun : null;
}

/**
 * YD17.4 (P6): Para/gün sonu iz satırlarına ilgili şifreli zarfları bağlar (sunucu çözmez, düz tutar dönmez).
 * Tarayıcı fabrika veri anahtarıyla çözüp satırın tutar ayrıntısını gösterir.
 */
async function paraZarflariEkle(db, yaghaneId, kayitlar) {
  if (!kayitlar.length) {
    return;
  }
  const [kasaVar, cariVar, acilisVar] = await Promise.all([
    gocKasaVar(db),
    gocCariVar(db),
    gocKasaAcilisVar(db),
  ]);

  if (kasaVar) {
    const kapanisGunler = new Set();
    for (const k of kayitlar) {
      if (k.kod === "GUN_KAPATILDI" || k.kod === "KAPANIS_DEGISTI") {
        const g = gunSayisindanTarih(k.eski);
        if (g) {
          kapanisGunler.add(g);
        }
      }
    }
    if (kapanisGunler.size > 0) {
      const gunler = [...kapanisGunler];
      const yer = gunler.map(() => "?").join(", ");
      const kr = await db
        .prepare("SELECT gun, veri_sifreli FROM gun_kapanis WHERE yaghane_id = ? AND gun IN (" + yer + ")")
        .bind(yaghaneId, ...gunler)
        .all();
      const harita = new Map((kr.results || []).map((r) => [String(r.gun), r.veri_sifreli]));
      for (const k of kayitlar) {
        if (k.kod === "GUN_KAPATILDI" || k.kod === "KAPANIS_DEGISTI") {
          const g = gunSayisindanTarih(k.eski);
          if (g && harita.has(g)) {
            k.kapanis_gun = g;
            k.kapanis_veri_sifreli = harita.get(g);
          }
        }
      }
    }
  }

  if (acilisVar) {
    const acilisGunler = new Set();
    for (const k of kayitlar) {
      if (k.kod === "KASA_ACILIS") {
        const g = gunSayisindanTarih(k.eski);
        if (g) {
          acilisGunler.add(g);
        }
      }
    }
    if (acilisGunler.size > 0) {
      const gunler = [...acilisGunler];
      const yer = gunler.map(() => "?").join(", ");
      const ar = await db
        .prepare("SELECT gun, veri_sifreli FROM kasa_acilis WHERE yaghane_id = ? AND gun IN (" + yer + ")")
        .bind(yaghaneId, ...gunler)
        .all();
      const harita = new Map((ar.results || []).map((r) => [String(r.gun), r.veri_sifreli]));
      for (const k of kayitlar) {
        if (k.kod === "KASA_ACILIS") {
          const g = gunSayisindanTarih(k.eski);
          if (g && harita.has(g)) {
            k.acilis_gun = g;
            k.acilis_veri_sifreli = harita.get(g);
          }
        }
      }
    }
  }

  if (cariVar) {
    const cariSiraIdler = new Set();
    const cariZamanlar = new Set();
    for (const k of kayitlar) {
      if (k.kod === "TESLIM_GERI_ALINDI" || k.kod === "TARIFE_ALTI") {
        if (k.sira_id) {
          cariSiraIdler.add(k.sira_id);
        }
      } else if (k.kod === "CARI_DUZELTME") {
        cariZamanlar.add(k.zaman);
        if (k.sira_id) {
          cariSiraIdler.add(k.sira_id);
        }
      } else if (k.kod === "TAHSILAT_ALINDI" && !k.kasa_id) {
        cariZamanlar.add(k.zaman);
        if (k.sira_id) {
          cariSiraIdler.add(k.sira_id);
        }
      }
    }
    if (cariSiraIdler.size > 0 || cariZamanlar.size > 0) {
      const kosullar = [];
      const bag = [yaghaneId];
      if (cariSiraIdler.size > 0) {
        const idler = [...cariSiraIdler];
        kosullar.push("sira_id IN (" + idler.map(() => "?").join(", ") + ")");
        bag.push(...idler);
      }
      if (cariZamanlar.size > 0) {
        const zList = [...cariZamanlar];
        kosullar.push("zaman IN (" + zList.map(() => "?").join(", ") + ")");
        bag.push(...zList);
      }
      const cr = await db
        .prepare(
          "SELECT id, sira_id, zaman, op_id, veri_sifreli, ters_id, silindi FROM cari_hareket " +
            "WHERE yaghane_id = ? AND (" + kosullar.join(" OR ") + ") ORDER BY id ASC"
        )
        .bind(...bag)
        .all();
      const satirlar = cr.results || [];
      for (const k of kayitlar) {
        let eslesen = [];
        if (k.kod === "CARI_DUZELTME") {
          eslesen = satirlar.filter(
            (c) => Number(c.zaman) === k.zaman && !bosIse(c.ters_id) && (k.sira_id === null || Number(c.sira_id) === k.sira_id)
          );
        } else if (k.kod === "TESLIM_GERI_ALINDI" && k.sira_id) {
          const silinenler = satirlar.filter(
            (c) => Number(c.sira_id) === k.sira_id && Number(c.silindi) === 1 && Number(c.zaman) <= k.zaman
          );
          if (silinenler.length > 0) {
            const sonZaman = Math.max(...silinenler.map((c) => Number(c.zaman)));
            eslesen = silinenler.filter((c) => Number(c.zaman) === sonZaman);
          }
        } else if (k.kod === "TARIFE_ALTI" && k.sira_id) {
          const aktifler = satirlar.filter((c) => Number(c.sira_id) === k.sira_id && Number(c.silindi) === 0);
          eslesen = aktifler.length > 0 ? aktifler : satirlar.filter((c) => Number(c.sira_id) === k.sira_id);
        } else if (k.kod === "TAHSILAT_ALINDI" && !k.kasa_id) {
          eslesen = satirlar.filter(
            (c) => Number(c.zaman) === k.zaman && bosIse(c.ters_id) && (k.sira_id === null || Number(c.sira_id) === k.sira_id)
          );
        }
        if (eslesen.length > 0) {
          k.cari_zarflar = eslesen.map((c) => ({
            op_id: c.op_id,
            veri_sifreli: c.veri_sifreli,
          }));
        }
      }
    }
  }
}

/** KULLANICI_EKLENDI / KULLANICI_SILINDI satırına hangi kullanıcı olduğu (yeni = kullanıcı kimliği). */
async function hedefKullanicilariEkle(db, yaghaneId, kayitlar, iz2Var) {
  const hedefli = kayitlar.filter((k) => k.kod === "KULLANICI_EKLENDI" || k.kod === "KULLANICI_SILINDI");
  if (!hedefli.length || !iz2Var) {
    return;
  }
  const r = await db
    .prepare("SELECT id, kullanici_adi FROM silinen_kullanici WHERE yaghane_id = ? UNION ALL SELECT id, kullanici_adi FROM kullanici WHERE yaghane_id = ?")
    .bind(yaghaneId, yaghaneId)
    .all();
  const adlar = new Map((r.results || []).map((x) => [Number(x.id), x.kullanici_adi]));
  for (const k of hedefli) {
    k.hedef_adi = adlar.get(Number(k.yeni)) || null;
  }
}

/**
 * YD39: sırasız tahsilat (eski borç) satırına müşterinin ŞİFRELİ kartı eklenir; ad yalnız tarayıcıda çözülür.
 */
async function tahsilatMusterisiEkle(db, yaghaneId, kayitlar) {
  const hedefler = kayitlar.filter((k) => (k.kod === "TAHSILAT_ALINDI" || k.kod === "CARI_DUZELTME") && !k.sira_id);
  if (hedefler.length === 0 || !(await gocCariVar(db))) {
    return;
  }
  const oku = async (alan, kaynak, degerler) => {
    const harita = new Map();
    const liste = [...new Set(degerler)];
    for (let i = 0; i < liste.length; i += 80) {
      const dilim = liste.slice(i, i + 80);
      const r = await db
        .prepare(
          "SELECT " + alan + " AS anahtar, u.id, u.op_id, u.veri_sifreli FROM " + kaynak +
            " WHERE ch.yaghane_id = ? AND " + alan + " IN (" + dilim.map(() => "?").join(", ") + ")"
        )
        .bind(yaghaneId, ...dilim)
        .all();
      for (const x of r.results || []) {
        const n = Number(x.anahtar);
        // Aynı anda iki farklı müşteri varsa yanlış ad yazmaktansa boş bırakılır.
        harita.set(n, harita.has(n) && harita.get(n) && harita.get(n).id !== x.id ? null : x);
      }
    }
    return harita;
  };
  const uretici = "cari_hareket ch JOIN uretici u ON u.id = ch.uretici_id AND u.yaghane_id = ch.yaghane_id";
  const kasali = hedefler.filter((k) => k.kasa_id);
  const kasasiz = hedefler.filter((k) => !k.kasa_id);
  const kasaHarita = kasali.length && (await gocKasaVar(db))
    ? await oku("kh.id", uretici + " JOIN kasa_hareket kh ON kh.cari_id = ch.id AND kh.yaghane_id = ch.yaghane_id", kasali.map((k) => k.kasa_id))
    : new Map();
  const zamanHarita = kasasiz.length ? await oku("ch.zaman", uretici, kasasiz.map((k) => k.zaman)) : new Map();
  for (const k of hedefler) {
    const u = k.kasa_id ? kasaHarita.get(k.kasa_id) : zamanHarita.get(k.zaman);
    if (u && u.op_id) {
      k.uretici_op_id = String(u.op_id);
      k.uretici_veri_sifreli = String(u.veri_sifreli);
    }
  }
}

async function izListesi(request, env, simdi, y) {
  const o = await y.oturumGerekli(request, env, simdi);
  await izYonetimGerekli(env.DB, o, y.Hata);
  await gocIzGerekli(env.DB, y.Hata);
  const url = new URL(request.url);
  const bugun = yaghaneGunu(simdi, o.gun_baslangic);
  const gun = url.searchParams.get("gun") || bugun;
  if (!GUN_DESENI.test(gun) || Number.isNaN(Date.parse(gun + "T00:00:00Z"))) {
    throw new y.Hata(400, "GECERSIZ_ISTEK", "Gün YYYY-AA-GG biçiminde olmalı.");
  }
  const basMs = gunBasiMs(gun, o.gun_baslangic);
  const sonMs = gunBasiMs(sonrakiGun(gun), o.gun_baslangic);
  const limitHam = url.searchParams.get("limit");
  const limit = limitHam ? tamSayi(limitHam, 1, IZ_LIMIT_EN_COK) : IZ_LIMIT_VARSAYILAN;
  if (limit === null) {
    throw new y.Hata(400, "GECERSIZ_ISTEK", "limit 1 ile " + IZ_LIMIT_EN_COK + " arasında olmalı.");
  }
  const cihazHam = url.searchParams.get("cihaz_id");
  const personelHam = url.searchParams.get("personel_id");
  const kullaniciHam = url.searchParams.get("kullanici_id");
  const cihazId = cihazHam ? tamSayi(cihazHam, 1, Number.MAX_SAFE_INTEGER) : null;
  const personelId = personelHam ? tamSayi(personelHam, 1, Number.MAX_SAFE_INTEGER) : null;
  const kullaniciId = kullaniciHam ? tamSayi(kullaniciHam, 1, Number.MAX_SAFE_INTEGER) : null;
  if ((cihazHam && cihazId === null) || (personelHam && personelId === null) || (kullaniciHam && kullaniciId === null)) {
    throw new y.Hata(400, "GECERSIZ_ISTEK", "Süzgeç kimliği geçersiz.");
  }

  // YD17: şifreli kilo düzeltme sebebi (goc-duzeltme-sebep.sql); sunucu okuyamaz, tarayıcı çözer.
  // YD17.4 (P6): kasa_id bağlantılı olaylarda kasa_hareket şifreli zarfı da gelir; düz tutar yoktur.
  const [sebepVar, kasaVar, iz2Var] = await Promise.all([
    gocDuzeltmeSebepVar(env.DB),
    gocKasaVar(env.DB),
    gocIz2Var(env.DB),
  ]);
  let sql =
    "SELECT ol.id, ol.zaman, ol.kod, ol.sira_id, s.sira_no, s.kod AS sira_kod, ol.kabul_id, ol.kasa_id, ol.eski, ol.yeni, " +
    (sebepVar ? "ol.sebep_sifreli, " : "") +
    (kasaVar ? "kh.op_id AS kasa_op_id, kh.veri_sifreli AS kasa_veri_sifreli, kh.kaynak AS kasa_kaynak, kh.iptal AS kasa_iptal, " : "") +
    "ol.destek, ol.islem, ol.kullanici_id, k.kullanici_adi, " +
    (iz2Var ? "sk.kullanici_adi AS silinen_adi, " : "") +
    "ol.cihaz_id, c.ad AS cihaz_ad, c.rol AS cihaz_rol, c.ortak AS cihaz_ortak, " +
    "ol.personel_id, p.ad_sifreli AS personel_ad_sifreli, p.id AS personel_var " +
    "FROM olay ol " +
    "LEFT JOIN sira s ON s.id = ol.sira_id AND s.yaghane_id = ol.yaghane_id " +
    (kasaVar ? "LEFT JOIN kasa_hareket kh ON kh.id = ol.kasa_id AND kh.yaghane_id = ol.yaghane_id " : "") +
    "LEFT JOIN kullanici k ON k.id = ol.kullanici_id AND k.yaghane_id = ol.yaghane_id " +
    (iz2Var ? "LEFT JOIN silinen_kullanici sk ON sk.id = ol.kullanici_id AND sk.yaghane_id = ol.yaghane_id " : "") +
    "LEFT JOIN cihaz c ON c.id = ol.cihaz_id AND c.yaghane_id = ol.yaghane_id " +
    "LEFT JOIN personel p ON p.id = ol.personel_id AND p.yaghane_id = ol.yaghane_id " +
    "WHERE ol.yaghane_id = ? AND ol.zaman >= ? AND ol.zaman < ?";
  const bag = [o.yaghane_id, basMs, sonMs];
  if (cihazId !== null) {
    sql += " AND ol.cihaz_id = ?";
    bag.push(cihazId);
  }
  if (personelId !== null) {
    sql += " AND ol.personel_id = ?";
    bag.push(personelId);
  }
  if (kullaniciId !== null) {
    sql += " AND ol.kullanici_id = ?";
    bag.push(kullaniciId);
  }
  sql += " ORDER BY ol.zaman DESC, ol.id DESC LIMIT ?";
  bag.push(limit);

  const r = await env.DB.prepare(sql).bind(...bag).all();
  const kayitlar = (r.results || []).map((x) => {
    let kullaniciAdi = null;
    if (x.kullanici_adi) {
      if (destekKullanicisiMi(x.kullanici_adi)) {
        kullaniciAdi = "Destek";
      } else if (!String(x.kullanici_adi).startsWith("~")) {
        kullaniciAdi = x.kullanici_adi;
      }
    } else if (!bosIse(x.kullanici_id)) {
      // YD39: hesabı silinmiş kişinin işi "Sistem" diye görünmez.
      kullaniciAdi = x.silinen_adi ? x.silinen_adi + " (silindi)" : "Silinen kullanıcı";
    }
    const pId = bosIse(x.personel_id) ? null : Number(x.personel_id);
    const satir = {
      id: Number(x.id),
      zaman: Number(x.zaman),
      kod: x.kod,
      sira_id: bosIse(x.sira_id) ? null : Number(x.sira_id),
      sira_no: bosIse(x.sira_no) ? null : Number(x.sira_no),
      sira_kod: x.sira_kod ? String(x.sira_kod) : null,
      kabul_id: bosIse(x.kabul_id) ? null : Number(x.kabul_id),
      kasa_id: bosIse(x.kasa_id) ? null : Number(x.kasa_id),
      eski: bosIse(x.eski) ? null : Number(x.eski),
      yeni: bosIse(x.yeni) ? null : Number(x.yeni),
      destek: Number(x.destek) === 1,
      islem: x.islem || null,
      kullanici_id: bosIse(x.kullanici_id) || !kullaniciAdi ? null : Number(x.kullanici_id),
      kullanici_adi: kullaniciAdi,
      cihaz_id: bosIse(x.cihaz_id) ? null : Number(x.cihaz_id),
      cihaz_ad: x.cihaz_ad || null,
      cihaz_rol: x.cihaz_rol || null,
      cihaz_ortak: Number(x.cihaz_ortak) === 1,
      personel_id: pId,
      personel_ad_sifreli: x.personel_ad_sifreli || null,
      personel_silindi: pId !== null && bosIse(x.personel_var),
      sebep_sifreli: x.sebep_sifreli || null,
    };
    if (x.kasa_op_id && x.kasa_veri_sifreli) {
      satir.kasa_op_id = String(x.kasa_op_id);
      satir.kasa_veri_sifreli = String(x.kasa_veri_sifreli);
      satir.kasa_kaynak = x.kasa_kaynak ? String(x.kasa_kaynak) : null;
      satir.kasa_iptal = Number(x.kasa_iptal) === 1;
    }
    return satir;
  });

  await paraZarflariEkle(env.DB, o.yaghane_id, kayitlar);
  await hedefKullanicilariEkle(env.DB, o.yaghane_id, kayitlar, iz2Var);
  await tahsilatMusterisiEkle(env.DB, o.yaghane_id, kayitlar);

  const [cihazlarR, personellerR, kullanicilarR] = await Promise.all([
    env.DB.prepare("SELECT id, ad, rol, ortak, iptal_zaman FROM cihaz WHERE yaghane_id = ? ORDER BY id ASC")
      .bind(o.yaghane_id)
      .all(),
    env.DB.prepare("SELECT id, ad_sifreli, aktif FROM personel WHERE yaghane_id = ? ORDER BY aktif DESC, id ASC")
      .bind(o.yaghane_id)
      .all(),
    env.DB.prepare(
      "SELECT id, kullanici_adi, rol, patron FROM kullanici WHERE yaghane_id = ? AND kullanici_adi NOT LIKE '~%' ORDER BY id ASC"
    )
      .bind(o.yaghane_id)
      .all(),
  ]);

  const silinenler = iz2Var
    ? (await env.DB.prepare("SELECT id, kullanici_adi FROM silinen_kullanici WHERE yaghane_id = ? ORDER BY id ASC").bind(o.yaghane_id).all()).results || []
    : [];

  return y.json({
    gun,
    bugun,
    dun: oncekiGun(bugun),
    kayitlar,
    suzgecler: {
      cihazlar: (cihazlarR.results || []).map((c) => ({
        id: Number(c.id),
        ad: c.ad,
        rol: c.rol,
        ortak: Number(c.ortak) === 1,
        iptal: c.iptal_zaman !== null && c.iptal_zaman !== undefined,
      })),
      personeller: (personellerR.results || []).map((p) => ({
        id: Number(p.id),
        ad_sifreli: p.ad_sifreli,
        aktif: Number(p.aktif) === 1,
      })),
      kullanicilar: [
        ...(kullanicilarR.results || []).map((k) => ({
          id: Number(k.id),
          kullanici_adi: k.kullanici_adi,
          rol: k.rol,
          patron: Number(k.patron) === 1,
        })),
        ...silinenler.map((k) => ({ id: Number(k.id), kullanici_adi: k.kullanici_adi, rol: "silindi", patron: false })),
      ],
    },
  });
}

// ===================================================================== YÖNLENDİRME VE TEMİZLİK

/** /api/yaghane/personel*, /api/yaghane/nobet* ve /api/yaghane/iz uçlarını yönetir; eşleşmezse null. */
export async function izIstegi(yol, yontem, request, env, simdi, y) {
  if (yol === "/api/yaghane/personel" && yontem === "GET") {
    return await personelListesi(request, env, simdi, y);
  }
  if (yol === "/api/yaghane/personel" && yontem === "POST") {
    return await personelEkle(request, env, simdi, y);
  }
  const kartYenile = KIMLIK_KART_YENILE.exec(yol);
  if (kartYenile && yontem === "POST") {
    return await personelKartYenile(request, env, simdi, Number(kartYenile[1]), y);
  }
  const pId = KIMLIK_PERSONEL.exec(yol);
  if (pId && yontem === "PUT") {
    return await personelGuncelle(request, env, simdi, Number(pId[1]), y);
  }
  if (pId && yontem === "DELETE") {
    return await personelSil(request, env, simdi, Number(pId[1]), y);
  }
  if (yol === "/api/yaghane/nobet" && yontem === "GET") {
    return await nobetDurum(request, env, simdi, y);
  }
  if (yol === "/api/yaghane/nobet/baslat" && yontem === "POST") {
    return await nobetBaslat(request, env, simdi, y);
  }
  if (yol === "/api/yaghane/nobet/bitir" && yontem === "POST") {
    return await nobetBitir(request, env, simdi, y);
  }
  if (yol === "/api/yaghane/iz" && yontem === "GET") {
    return await izListesi(request, env, simdi, y);
  }
  return null;
}

/**
 * Saatlik temizlik (temizlik.mjs):
 * 1) Süresi dolan açık nöbetleri kapatır ve NOBET_BITTI yazar.
 * 2) 90 günü dolan kapalı nöbetleri ve iptalinden 90 gün geçen kart özetlerini siler.
 * Göç yoksa sessizce geçer.
 */
export async function izTemizle(db, simdi) {
  if (!(await gocIzVar(db))) {
    return;
  }
  const bitenler = (
    await db
      .prepare("SELECT id, yaghane_id, cihaz_id, personel_id, baslama, bitis_plan FROM nobet WHERE bitis IS NULL AND bitis_plan <= ?")
      .bind(simdi)
      .all()
  ).results || [];
  for (const n of bitenler) {
    const sebep = sureBitisSebebi(n.baslama, n.bitis_plan);
    const bitisZamani = Math.min(simdi, Number(n.bitis_plan));
    const r = await db
      .prepare("UPDATE nobet SET bitis = ?, bitis_sebep = ? WHERE id = ? AND bitis IS NULL")
      .bind(bitisZamani, sebep, n.id)
      .run();
    if (r.meta && r.meta.changes === 1 && (await gocOlayVar(db))) {
      await db
        .prepare(
          "INSERT INTO olay (yaghane_id, zaman, kod, destek, islem, cihaz_id, personel_id) " +
            "VALUES (?, ?, 'NOBET_BITTI', 0, ?, ?, ?)"
        )
        .bind(Number(n.yaghane_id), bitisZamani, sebep, Number(n.cihaz_id), Number(n.personel_id))
        .run();
    }
  }
  await db
    .prepare("DELETE FROM nobet WHERE bitis IS NOT NULL AND baslama <= ?")
    .bind(simdi - NOBET_OMRU_MS)
    .run()
    .catch(() => {});
  await db
    .prepare("DELETE FROM personel_kart WHERE iptal_zaman IS NOT NULL AND iptal_zaman <= ?")
    .bind(simdi - NOBET_OMRU_MS)
    .run()
    .catch(() => {});
}
