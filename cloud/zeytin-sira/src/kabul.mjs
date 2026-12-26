import { getirilenOku } from "./bidon.mjs";
// YD12 — Mal kabul akışı (docs/yaghane-mimari.md → "Mal kabul akışı (YD12)").
// - Araç kabulü (dokme | parcali) → mal sahibi / parça ekleme → sıra satırı (sira.kabul_id).
// - Sıra adaleti: kabulden açılan sıra satırının gelis'i ve sıradaki konumu kabul.olusturma'ya göre belirlenir;
//   ismi geç girilen araç sıradaki yerini kaybetmez.
// - Dökmede iyimser kilit: iki cihaz aynı kabulü kaydetmeye çalışırsa ilki 201, ikincisi 409 KABUL_KAYDEDILDI alır.
// - KVKK / Sıfır Bilgi: ad, plaka, telefon ve geldiği yer (yer_sifreli) sunucuda düz tutulmaz.
// - Göç (goc-kabul.sql) yoksa ya da kabul_acik = 0 iken mevcut sistem birebir bugünkü gibi çalışır.
import { bulOzeti, b64u, rastgele, yeniToken } from "./guvenlik.mjs";
import { ARAC_TURU_DESENI } from "./arac.mjs";
import { anahtarIziDenetle } from "./cihaz.mjs";
import { izOlayiYaz, olayKimlik } from "./iz.mjs";
import { durakSutunu, gocAracVar, gocCariVar, gocIzVar, gocKabulVar, gocKantarVar, gocSorguYukuHazir, sutunVar } from "./sema.mjs";
import { sezonRandimanHesaplaOzet } from "./ozet.mjs";
import { veriSurumArtir } from "./surum.mjs";
import { tahminEt } from "./tahmin.mjs";
import { yaghaneGunu } from "./zaman.mjs";

export const GOC_KABUL = "Mal kabul akışı için veritabanı güncellemesi (goc-kabul.sql) henüz uygulanmadı.";
export const KABUL_KAPALI_MESAJ = "Mal kabul akışı bu fabrikada kapalı (Ayarlar → Kabul akışı).";
export const KABUL_KAYDEDILDI_MESAJ = "Bu araç az önce kaydedildi.";
export const KABUL_TURLERI = ["dokme", "parcali"];
export const KABUL_KAPLAR = ["kasa", "cuval", "dokme", "box"];
export const TARTIM_YONTEMLERI = ["fark", "kucuk_kantar", "kayitli_bos"];

const PLAKA_DESENI = /^1\.[A-Za-z0-9_-]{24,110}$/;
const AD_DESENI = /^1\.[A-Za-z0-9_-]{24,150}$/;
const MASKE_DESENI = /^1\.[A-Za-z0-9_-]{36,96}$/;
const YER_DESENI = /^1\.[A-Za-z0-9_-]{24,150}$/;
const GUN_DESENI = /^\d{4}-\d{2}-\d{2}$/;
const KAYNAKLAR = ["ELLE", "KANTAR"];
const AKTIF = "('sirada', 'isleniyor')";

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

function plakaOku(deger, zorunlu, Hata) {
  if (bosIse(deger) || deger === "") {
    if (zorunlu) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Plaka şifreli olarak gerekli.");
    }
    return null;
  }
  if (typeof deger !== "string" || !PLAKA_DESENI.test(deger)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Plaka şifreli gelmeli.");
  }
  return deger;
}

function kaynakOku(deger, Hata) {
  if (bosIse(deger) || deger === "") {
    return "ELLE";
  }
  if (!KAYNAKLAR.includes(deger)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Tartım kaynağı ELLE ya da KANTAR olmalı.");
  }
  return deger;
}

function yerOku(deger, Hata) {
  if (bosIse(deger) || deger === "") {
    return null;
  }
  if (typeof deger !== "string" || !YER_DESENI.test(deger)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Geldiği yer şifreli gelmeli.");
  }
  return deger;
}

function aracTuruOku(deger, Hata) {
  if (bosIse(deger) || deger === "") {
    return null;
  }
  if (typeof deger !== "string" || !ARAC_TURU_DESENI.test(deger)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Araç türü şifreli gelmeli.");
  }
  return deger;
}

function bidonOku(veri, Hata) {
  const adetBos = bosIse(veri.bidon_adet) || veri.bidon_adet === "";
  const ltBos = bosIse(veri.bidon_lt) || veri.bidon_lt === "";
  if (adetBos && ltBos) {
    return { adet: null, lt: null };
  }
  if (adetBos !== ltBos) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Getirilen bidon için adet ve litre birlikte girilmeli.");
  }
  const adet = tamSayi(veri.bidon_adet, 1, 200);
  if (adet === null) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Bidon adedi 1 ile 200 arasında tam sayı olmalı.");
  }
  const lt = sayi(veri.bidon_lt, 0.5, 1000);
  if (lt === null) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Bidon litresi 0,5 ile 1000 arasında olmalı.");
  }
  return { adet, lt };
}

/** 1 Eylül sezon başlangıcı ("YYYY-09-01"). raporHesap.js donemAraligi ile aynı kural. */
export function sezonBaslangici(bugun) {
  const yil = Number(String(bugun).slice(0, 4));
  const ay = Number(String(bugun).slice(5, 7));
  const sezonYili = ay >= 9 ? yil : yil - 1;
  return sezonYili + "-09-01";
}

/**
 * Fabrikanın sezon ortalama randımanı (Σyağlı_kg ÷ Σyağ, 2 ondalık) ve yağı yazılmamış kayıt sayısı.
 * YALNIZ yağı yazılmış (yag_kg > 0) kayıtlar randımana girer; yağı yazılmamışlar yagsiz sayacında döner.
 * Tek UNION ALL sorgusu: /gun K10b bütçesini korur.
 */
export async function sezonRandimanOzeti(db, yaghaneId, bugun, secenek = null) {
  if (!bugun || !GUN_DESENI.test(bugun)) {
    return { randiman: null, yagsiz: 0, yagli_kg: 0, yag_kg: 0 };
  }
  if (await gocSorguYukuHazir(db)) {
    return sezonRandimanHesaplaOzet(db, yaghaneId, bugun, secenek || {});
  }
  const bas = sezonBaslangici(bugun);
  const satirlar = (
    await db
      .prepare(
        "SELECT 'canli' AS kaynak, gun, " +
          "SUM(CASE WHEN yag_kg IS NOT NULL AND yag_kg > 0 THEN kg ELSE 0 END) AS k, " +
          "SUM(CASE WHEN yag_kg IS NOT NULL AND yag_kg > 0 THEN yag_kg ELSE 0 END) AS y, " +
          "SUM(CASE WHEN yag_kg IS NULL OR yag_kg <= 0 THEN 1 ELSE 0 END) AS yagsiz " +
          "FROM sira WHERE yaghane_id = ? AND gun >= ? AND gun <= ? AND durum = 'bitti' GROUP BY gun " +
          "UNION ALL " +
          "SELECT 'ozet' AS kaynak, gun, toplam_kg AS k, toplam_yag_kg AS y, 0 AS yagsiz " +
          "FROM gun_ozet WHERE yaghane_id = ? AND gun >= ? AND gun <= ? AND toplam_yag_kg > 0"
      )
      .bind(yaghaneId, bas, bugun, yaghaneId, bas, bugun)
      .all()
  ).results || [];
  const gunler = new Map();
  for (const g of satirlar) {
    if (g.kaynak === "ozet") {
      gunler.set(g.gun, { k: Number(g.k || 0), y: Number(g.y || 0), yagsiz: 0 });
    }
  }
  for (const g of satirlar) {
    if (g.kaynak === "canli") {
      gunler.set(g.gun, {
        k: Number(g.k || 0),
        y: Number(g.y || 0),
        yagsiz: Math.round(Number(g.yagsiz || 0)),
      });
    }
  }
  let topKg = 0;
  let topYag = 0;
  let topYagsiz = 0;
  for (const g of gunler.values()) {
    topKg += g.k;
    topYag += g.y;
    topYagsiz += g.yagsiz;
  }
  const randiman = topKg > 0 && topYag > 0 ? yuvarla2(topKg / topYag) : null;
  return {
    randiman,
    yagsiz: topYagsiz,
    yagli_kg: yuvarla2(topKg),
    yag_kg: yuvarla2(topYag),
  };
}

/** Fabrikanın sezon ortalama randımanı (Σkg ÷ Σyağ, 2 ondalık). Yağ girilmiş sıkım yoksa null. */
export async function sezonOrtalamaRandiman(db, yaghaneId, bugun) {
  const oz = await sezonRandimanOzeti(db, yaghaneId, bugun);
  return oz.randiman;
}

/** Mal kabul akışı açık mı? Göç yoksa false. */
export async function kabulAcikMi(db, yaghaneId) {
  if (!(await gocKabulVar(db))) {
    return false;
  }
  const r = await db.prepare("SELECT kabul_acik FROM yaghane WHERE id = ?").bind(yaghaneId).first();
  return Boolean(r && Number(r.kabul_acik) === 1);
}

async function gocKabulGerekli(db, Hata) {
  if (!(await gocKabulVar(db))) {
    throw new Hata(503, "GOC_GEREKLI", GOC_KABUL);
  }
}

async function kabulAcikGerekli(db, yaghaneId, Hata) {
  if (!(await kabulAcikMi(db, yaghaneId))) {
    throw new Hata(409, "KABUL_KAPALI", KABUL_KAPALI_MESAJ);
  }
}

/** /gun → ayar.kabul: { goc, acik, box_dara_kg, sezon_randiman }. Kişisel veri yok. */
export async function kabulAyari(db, yaghaneId, bugun, ySatir = null, sezonOzet = null) {
  if (!(await gocKabulVar(db))) {
    return { goc: false, acik: false, box_dara_kg: null, sezon_randiman: null };
  }
  const r = ySatir || (await db.prepare("SELECT kabul_acik, box_dara_kg FROM yaghane WHERE id = ?").bind(yaghaneId).first());
  const acik = Boolean(r && Number(r.kabul_acik) === 1);
  const boxDara = r && !bosIse(r.box_dara_kg) ? Number(r.box_dara_kg) : null;
  const sezonRandiman = acik
    ? (sezonOzet ? sezonOzet.randiman : await sezonOrtalamaRandiman(db, yaghaneId, bugun))
    : null;
  return {
    goc: true,
    acik,
    box_dara_kg: boxDara,
    sezon_randiman: sezonRandiman,
  };
}

/** PUT /api/yaghane/ayar: kabul_acik (0/1) ve box_dara_kg (null | 0..500). Göç yoksa 503 GOC_GEREKLI. */
export async function kabulAyariYaz(db, o, veri, sonuc, Hata) {
  if (veri.kabul_acik === undefined && veri.box_dara_kg === undefined) {
    return;
  }
  const yeni = {};
  if (veri.kabul_acik !== undefined) {
    const v = ikiliOku(veri.kabul_acik);
    if (v === null) {
      throw new Hata(400, "GECERSIZ_ISTEK", "kabul_acik 0 ya da 1 olmalı.");
    }
    yeni.kabul_acik = v;
  }
  if (veri.box_dara_kg !== undefined) {
    if (veri.box_dara_kg === null || veri.box_dara_kg === "") {
      yeni.box_dara_kg = null;
    } else {
      const v = sayi(veri.box_dara_kg, 0, 500);
      if (v === null) {
        throw new Hata(400, "GECERSIZ_ISTEK", "Box darası 0 ile 500 kg arasında olmalı.");
      }
      yeni.box_dara_kg = v;
    }
  }
  await gocKabulGerekli(db, Hata);
  if (yeni.kabul_acik === 1 && !(await gocKantarVar(db))) {
    throw new Hata(503, "GOC_GEREKLI", "Mal kabul için kantar sütunları (goc-kantar.sql) henüz uygulanmadı.");
  }
  const adlar = Object.keys(yeni);
  const sql = "UPDATE yaghane SET " + adlar.map((a) => a + " = ?").join(", ") + " WHERE id = ?";
  await db.prepare(sql).bind(...adlar.map((a) => yeni[a]), o.yaghane_id).run();
  if (yeni.kabul_acik !== undefined) {
    sonuc.kabul_acik = yeni.kabul_acik === 1;
  }
  if (Object.prototype.hasOwnProperty.call(yeni, "box_dara_kg")) {
    sonuc.box_dara_kg = yeni.box_dara_kg;
  }
}

/** /gun satırlarına (göç varsa) kabul alanlarını ve kap_turu ('box') bilgisini bağlar; göç yoksa sorgu atmaz. */
export async function kabulBilgisiEkle(db, satirlar, hamHarita = null) {
  if (!Array.isArray(satirlar) || satirlar.length === 0) {
    return;
  }
  if (!(await gocKabulVar(db))) {
    return;
  }
  let harita = hamHarita;
  let kaynakSatirlar = null;
  if (!harita) {
    const ids = satirlar.map((s) => Number(s.id)).filter((id) => Number.isInteger(id) && id > 0);
    if (ids.length === 0) {
      return;
    }
    const yerler = ids.map(() => "?").join(", ");
    const r = await db
      .prepare("SELECT id, kabul_id, kap_turu, yer_sifreli, bidon_adet, bidon_lt FROM sira WHERE id IN (" + yerler + ")")
      .bind(...ids)
      .all();
    kaynakSatirlar = r.results || [];
    harita = new Map(kaynakSatirlar.map((x) => [Number(x.id), x]));
  } else {
    kaynakSatirlar = satirlar.map((s) => harita.get(Number(s.id))).filter(Boolean);
  }
  const kabulIdSet = new Set();
  for (const x of kaynakSatirlar) {
    if (!bosIse(x.kabul_id)) {
      kabulIdSet.add(Number(x.kabul_id));
    }
  }
  const parcaSayilari = new Map();
  if (kabulIdSet.size > 0) {
    const kIds = [...kabulIdSet];
    const kYer = kIds.map(() => "?").join(", ");
    const pr = await db
      .prepare("SELECT kabul_id, COUNT(*) AS n FROM sira WHERE kabul_id IN (" + kYer + ") AND durum != 'iptal' GROUP BY kabul_id")
      .bind(...kIds)
      .all();
    for (const p of pr.results || []) {
      parcaSayilari.set(Number(p.kabul_id), Number(p.n || 0));
    }
  }
  for (const s of satirlar) {
    const k = harita.get(Number(s.id));
    if (!k) {
      continue;
    }
    if (k.kap_turu) {
      s.kap = k.kap_turu;
    }
    s.kabul_id = bosIse(k.kabul_id) ? null : Number(k.kabul_id);
    s.yer_sifreli = k.yer_sifreli || null;
    s.bidon_adet = bosIse(k.bidon_adet) ? null : Number(k.bidon_adet);
    s.bidon_lt = bosIse(k.bidon_lt) ? null : Number(k.bidon_lt);
    s.kabul_parca_sayisi = s.kabul_id ? Number(parcaSayilari.get(s.kabul_id) || 0) : null;
  }
}

/**
 * Kokpit satırlarına yalnız kabul_acik = 1 ve göç varken kabul alanlarını bağlar.
 * kabul_acik = 0 veya göç yokken beyaz liste ve mevcut patron.mjs testi birebir korunur.
 */
export async function kokpitKabulEkle(db, yaghaneId, satirlar) {
  if (!Array.isArray(satirlar) || satirlar.length === 0) {
    return;
  }
  if (!(await kabulAcikMi(db, yaghaneId))) {
    return;
  }
  await kabulBilgisiEkle(db, satirlar);
  for (const s of satirlar) {
    s._kabul = {
      kabul_id: bosIse(s.kabul_id) ? null : s.kabul_id,
      plaka_sifreli: s.plaka_sifreli || null,
      yer_sifreli: s.yer_sifreli || null,
      bidon_adet: bosIse(s.bidon_adet) ? null : s.bidon_adet,
      bidon_lt: bosIse(s.bidon_lt) ? null : s.bidon_lt,
      kabul_parca_sayisi: bosIse(s.kabul_parca_sayisi) ? null : s.kabul_parca_sayisi,
    };
    if (!s._kantar) {
      s._kabul.brut_kg = bosIse(s.brut_kg) ? null : Number(s.brut_kg);
      s._kabul.dara_kg = bosIse(s.dara_kg) ? null : Number(s.dara_kg);
    }
  }
}

export function kabulSatiriEkle(satir, s) {
  if (s && s._kabul) {
    Object.assign(satir, s._kabul);
  }
}

/** Dökme satıra /tartim ile dara girilince bağlı kabul satırını da günceller. */
export async function kabulDaraGuncelle(db, yaghaneId, siraId, daraKg, netKg, simdi) {
  if (bosIse(daraKg) || !(await gocKabulVar(db))) {
    return;
  }
  const r = await db.prepare("SELECT kabul_id FROM sira WHERE id = ? AND yaghane_id = ?").bind(siraId, yaghaneId).first();
  if (!r || bosIse(r.kabul_id)) {
    return;
  }
  await db
    .prepare("UPDATE kabul SET dara_kg = ?, net_kg = ?, kapanis = COALESCE(kapanis, ?) WHERE id = ? AND yaghane_id = ? AND tur = 'dokme'")
    .bind(daraKg, netKg, simdi, Number(r.kabul_id), yaghaneId)
    .run();
}

function sonTartimBul(brutKg, tartimlar) {
  if (Array.isArray(tartimlar)) {
    for (let i = tartimlar.length - 1; i >= 0; i--) {
      if (!bosIse(tartimlar[i].yeni_kg)) {
        return Number(tartimlar[i].yeni_kg);
      }
    }
  }
  return bosIse(brutKg) ? null : Number(brutKg);
}

function kabulSatiri(k, parcaHarita, aracGoc, metaHarita, tartimHarita) {
  const kid = Number(k.id);
  const siraIdler = parcaHarita.get(kid) || [];
  const satir = {
    id: kid,
    gun: k.gun,
    plaka_sifreli: k.plaka_sifreli || null,
    tur: k.tur,
    brut_kg: bosIse(k.brut_kg) ? null : Number(k.brut_kg),
    dara_kg: bosIse(k.dara_kg) ? null : Number(k.dara_kg),
    net_kg: bosIse(k.net_kg) ? null : Number(k.net_kg),
    tartim_kaynak: k.tartim_kaynak || null,
    durum: k.durum,
    olusturma: Number(k.olusturma),
    kapanis: bosIse(k.kapanis) ? null : Number(k.kapanis),
    parca_sayisi: siraIdler.length,
    sira_idler: siraIdler,
  };
  if (aracGoc) {
    const tartimlar = tartimHarita.get(kid) || [];
    satir.arac_turu_sifreli = metaHarita.get(kid) || null;
    satir.tartimlar = tartimlar;
    satir.son_tartim_kg = sonTartimBul(satir.brut_kg, tartimlar);
  }
  return satir;
}

async function kabulleriOku(db, yaghaneId, gun, durumFiltre) {
  const hazir = await gocSorguYukuHazir(db);
  const secim =
    "id, gun, plaka_sifreli, tur, brut_kg, dara_kg, net_kg, tartim_kaynak, durum, olusturma, kapanis";
  const gecerliDurum = durumFiltre && ["isim_bekliyor", "tamam", "iptal"].includes(durumFiltre) ? durumFiltre : null;
  let liste;
  // YD18.1 (S4): hazır işareti varsa OR yerine UNION + kabul_yaghane_gun + kısmi kabul_isim_bekliyor indeksi.
  if (hazir && gun && !gecerliDurum) {
    const r = await db
      .prepare(
        "SELECT " + secim + " FROM kabul WHERE yaghane_id = ? AND gun = ? " +
          "UNION " +
          "SELECT " + secim + " FROM kabul INDEXED BY kabul_isim_bekliyor WHERE yaghane_id = ? AND durum = 'isim_bekliyor'"
      )
      .bind(yaghaneId, gun, yaghaneId)
      .all();
    liste = (r.results || []).slice().sort((a, b) => {
      const da = a.durum === "isim_bekliyor" ? 0 : 1;
      const db2 = b.durum === "isim_bekliyor" ? 0 : 1;
      if (da !== db2) {
        return da - db2;
      }
      const oa = Number(a.olusturma) - Number(b.olusturma);
      if (oa !== 0) {
        return oa;
      }
      return Number(a.id) - Number(b.id);
    });
  } else if (hazir && gecerliDurum === "isim_bekliyor") {
    const r = await db
      .prepare(
        "SELECT " + secim + " FROM kabul INDEXED BY kabul_isim_bekliyor WHERE yaghane_id = ? AND durum = 'isim_bekliyor' " +
          "ORDER BY olusturma ASC, id ASC"
      )
      .bind(yaghaneId)
      .all();
    liste = r.results || [];
  } else if (hazir && gun && (gecerliDurum === "tamam" || gecerliDurum === "iptal")) {
    const r = await db
      .prepare(
        "SELECT " + secim + " FROM kabul WHERE yaghane_id = ? AND gun = ? AND durum = ? ORDER BY olusturma ASC, id ASC"
      )
      .bind(yaghaneId, gun, gecerliDurum)
      .all();
    liste = r.results || [];
  } else {
    let sql = "SELECT " + secim + " FROM kabul WHERE yaghane_id = ?";
    const bag = [yaghaneId];
    if (gecerliDurum) {
      sql += " AND durum = ?";
      bag.push(gecerliDurum);
      if (gun) {
        sql += " AND (gun = ? OR durum = 'isim_bekliyor')";
        bag.push(gun);
      }
    } else if (gun) {
      sql += " AND (gun = ? OR durum = 'isim_bekliyor')";
      bag.push(gun);
    }
    sql += " ORDER BY CASE WHEN durum = 'isim_bekliyor' THEN 0 ELSE 1 END, olusturma ASC, id ASC";
    const r = await db.prepare(sql).bind(...bag).all();
    liste = r.results || [];
  }
  const parcaHarita = new Map();
  const metaHarita = new Map();
  const tartimHarita = new Map();
  const aracGoc = await gocAracVar(db);
  if (liste.length > 0) {
    const kIds = liste.map((x) => Number(x.id));
    const yerler = kIds.map(() => "?").join(", ");
    const siraSql = hazir
      ? "SELECT id, kabul_id FROM sira INDEXED BY sira_yaghane_kabul " +
          "WHERE yaghane_id = ? AND kabul_id IS NOT NULL AND kabul_id IN (" + yerler + ") AND durum != 'iptal' ORDER BY id ASC"
      : "SELECT id, kabul_id FROM sira WHERE yaghane_id = ? AND kabul_id IN (" + yerler + ") AND durum != 'iptal' ORDER BY id ASC";
    const sr = await db.prepare(siraSql).bind(yaghaneId, ...kIds).all();
    for (const s of sr.results || []) {
      const kid = Number(s.kabul_id);
      if (!parcaHarita.has(kid)) {
        parcaHarita.set(kid, []);
      }
      parcaHarita.get(kid).push(Number(s.id));
    }
    if (aracGoc) {
      const mr = await db
        .prepare("SELECT kabul_id, arac_turu_sifreli FROM kabul_meta WHERE yaghane_id = ? AND kabul_id IN (" + yerler + ")")
        .bind(yaghaneId, ...kIds)
        .all();
      for (const m of mr.results || []) {
        if (m.arac_turu_sifreli) {
          metaHarita.set(Number(m.kabul_id), m.arac_turu_sifreli);
        }
      }
      const tr = await db
        .prepare(
          "SELECT id, kabul_id, sira_id, sira_no, onceki_kg, yeni_kg, fark_kg, yontem, tartim_kaynak, zaman " +
            "FROM kabul_tartim WHERE yaghane_id = ? AND kabul_id IN (" + yerler + ") ORDER BY kabul_id ASC, sira_no ASC, id ASC"
        )
        .bind(yaghaneId, ...kIds)
        .all();
      for (const t of tr.results || []) {
        const kid = Number(t.kabul_id);
        if (!tartimHarita.has(kid)) {
          tartimHarita.set(kid, []);
        }
        tartimHarita.get(kid).push({
          id: Number(t.id),
          sira_id: bosIse(t.sira_id) ? null : Number(t.sira_id),
          sira_no: Number(t.sira_no),
          onceki_kg: bosIse(t.onceki_kg) ? null : Number(t.onceki_kg),
          yeni_kg: bosIse(t.yeni_kg) ? null : Number(t.yeni_kg),
          fark_kg: Number(t.fark_kg),
          yontem: t.yontem,
          tartim_kaynak: t.tartim_kaynak,
          zaman: Number(t.zaman),
        });
      }
    }
  }
  return liste.map((k) => kabulSatiri(k, parcaHarita, aracGoc, metaHarita, tartimHarita));
}

/**
 * /gun cevabına eklenen kabuller: yalnız kabul_acik = 1, göç var ve oturum ofis / kantar rolündeyse (havuz, dolum,
 * tv ve destek oturumuna gönderilmez).
 */
export async function kabulGunAlani(db, o, gun, ySatir = null) {
  if (!o || o.rol !== "ofis" || o.destek) {
    return {};
  }
  if (o.cihaz_rol && o.cihaz_rol !== "ofis" && o.cihaz_rol !== "kantar") {
    return {};
  }
  const acik = ySatir ? (await gocKabulVar(db)) && Number(ySatir.kabul_acik) === 1 : await kabulAcikMi(db, o.yaghane_id);
  if (!acik) {
    return {};
  }
  const kabuller = await kabulleriOku(db, o.yaghane_id, gun, null);
  return { kabuller };
}

/** Raporlar → "Geldiği yere göre" için dönemdeki şifreli yer satırları (yalnız kabul_acik = 1 ve göç varken). */
export async function kabulRaporYerSatirlari(db, o, bas, son) {
  if (!o || o.destek || !(await kabulAcikMi(db, o.yaghane_id))) {
    return null;
  }
  const ureticiVar = await sutunVar(db, "sira", "uretici_id");
  const uAlan = ureticiVar ? ", uretici_id" : "";
  const uKosul = ureticiVar ? " OR uretici_id IS NOT NULL" : "";
  const r = await db
    .prepare(
      "SELECT yer_sifreli, kg" + uAlan + " FROM sira " +
        "WHERE yaghane_id = ? AND gun >= ? AND gun <= ? AND durum != 'iptal' AND (yer_sifreli IS NOT NULL" + uKosul + ") " +
        "ORDER BY id ASC"
    )
    .bind(o.yaghane_id, bas, son)
    .all();
  return (r.results || []).map((x) => ({
    yer_sifreli: x.yer_sifreli || null,
    uretici_id: ureticiVar && !bosIse(x.uretici_id) ? Number(x.uretici_id) : null,
    kg: Number(x.kg || 0),
  }));
}

// ===================================================================== SIRA ADALETİ + KOD ÜRETİMİ

/**
 * Sıra adaleti: kabul.olusturma anına göre sıradaki konumu bulur.
 * İsmi geç girilen traktör, kendisinden sonra gelen sıradakilerin önüne yerleşir; kendisinden önce gelenleri geçmez.
 */
export async function adilKonumHesapla(db, yaghaneId, gelisMs) {
  const r = await db
    .prepare("SELECT id, konum, gelis FROM sira WHERE yaghane_id = ? AND durum = 'sirada' ORDER BY konum ASC, id ASC")
    .bind(yaghaneId)
    .all();
  const sirada = r.results || [];
  if (sirada.length === 0) {
    const ust = await db
      .prepare("SELECT COALESCE(MAX(konum), 0) + 1 AS k FROM sira WHERE yaghane_id = ? AND durum IN " + AKTIF)
      .bind(yaghaneId)
      .first();
    return Number((ust && ust.k) || 1);
  }
  let idx = -1;
  for (let i = 0; i < sirada.length; i++) {
    if (Number(sirada[i].gelis) > Number(gelisMs)) {
      idx = i;
      break;
    }
  }
  if (idx === -1) {
    const ust = await db
      .prepare("SELECT COALESCE(MAX(konum), 0) + 1 AS k FROM sira WHERE yaghane_id = ? AND durum IN " + AKTIF)
      .bind(yaghaneId)
      .first();
    return Number((ust && ust.k) || 1);
  }
  if (idx === 0) {
    const ilkKonum = Number(sirada[0].konum);
    const islenen = await db
      .prepare("SELECT MAX(konum) AS k FROM sira WHERE yaghane_id = ? AND durum = 'isleniyor' AND konum < ?")
      .bind(yaghaneId, ilkKonum)
      .first();
    if (islenen && !bosIse(islenen.k)) {
      const orta = (Number(islenen.k) + ilkKonum) / 2;
      if (orta > Number(islenen.k) && orta < ilkKonum) {
        return orta;
      }
    }
    return ilkKonum - 1;
  }
  const onceki = Number(sirada[idx - 1].konum);
  const sonraki = Number(sirada[idx].konum);
  const orta = (onceki + sonraki) / 2;
  if (orta > onceki && orta < sonraki) {
    return orta;
  }
  const guncellemeler = sirada.map((s, i) =>
    db.prepare("UPDATE sira SET konum = ? WHERE id = ? AND yaghane_id = ?").bind((i + 1) * 10, s.id, yaghaneId)
  );
  await db.batch(guncellemeler);
  return idx * 10 + 5;
}

async function kodKullanildi(db, yaghaneId, gun, kod) {
  const a = await db
    .prepare("SELECT 1 AS x FROM sira WHERE yaghane_id = ? AND gun = ? AND kod = ?")
    .bind(yaghaneId, gun, kod)
    .first();
  if (a) {
    return true;
  }
  const b = await db
    .prepare("SELECT 1 AS x FROM kod_yedegi WHERE yaghane_id = ? AND gun = ? AND kod = ?")
    .bind(yaghaneId, gun, kod)
    .first();
  return Boolean(b);
}

async function bosKod(db, yaghaneId, gun, Hata) {
  for (let i = 0; i < 40; i++) {
    const num = crypto.getRandomValues(new Uint32Array(1))[0] % 9000;
    const kod = String(1000 + num);
    if (!(await kodKullanildi(db, yaghaneId, gun, kod))) {
      return kod;
    }
  }
  throw new Hata(503, "KOD_YOK", "Bugün için boş kod kalmadı.");
}

// ===================================================================== HTTP İŞLEYİCİLERİ

async function kabulAc(request, env, o, veri, simdi, baglam) {
  const { Hata } = baglam;
  if (!KABUL_TURLERI.includes(veri.tur)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Kabul türü dokme ya da parcali olmalı.");
  }
  const tur = veri.tur;
  const plaka = plakaOku(veri.plaka_sifreli, tur === "parcali", Hata);
  const aracTuru = aracTuruOku(veri.arac_turu_sifreli, Hata);
  const kaynak = kaynakOku(veri.tartim_kaynak, Hata);
  let brut = null;
  if (tur === "dokme") {
    brut = sayi(veri.brut_kg, 1, 200000);
    if (brut === null) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Dökme kabulde brüt kilo 1 ile 200.000 kg arasında olmalı.");
    }
  } else if (!bosIse(veri.brut_kg) && veri.brut_kg !== "") {
    brut = sayi(veri.brut_kg, 1, 200000);
    if (brut === null) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Brüt kilo 1 ile 200.000 kg arasında olmalı.");
    }
  }
  const gun = yaghaneGunu(simdi, o.gun_baslangic);
  const r = await env.DB.prepare(
    "INSERT INTO kabul (yaghane_id, gun, plaka_sifreli, tur, brut_kg, dara_kg, net_kg, tartim_kaynak, durum, olusturma) " +
      "VALUES (?, ?, ?, ?, ?, NULL, NULL, ?, 'isim_bekliyor', ?)"
  )
    .bind(o.yaghane_id, gun, plaka, tur, brut, kaynak, simdi)
    .run();
  const id = Number(r.meta.last_row_id);
  if (await gocIzVar(env.DB)) {
    const kim = olayKimlik(o);
    await env.DB.prepare(
      "UPDATE kabul SET olusturan_cihaz_id = ?, olusturan_personel_id = ? WHERE id = ? AND yaghane_id = ?"
    )
      .bind(kim.cihaz_id, kim.personel_id, id, o.yaghane_id)
      .run();
    await izOlayiYaz(env.DB, o, {
      simdi,
      kod: "KABUL_ACILDI",
      kabul_id: id,
      yeni: brut,
      islem: tur,
    });
  }
  const aracGoc = await gocAracVar(env.DB);
  if (aracGoc && aracTuru) {
    await env.DB.prepare(
      "INSERT OR REPLACE INTO kabul_meta (kabul_id, yaghane_id, arac_turu_sifreli, olusturma) VALUES (?, ?, ?, ?)"
    )
      .bind(id, o.yaghane_id, aracTuru, simdi)
      .run();
  }
  const kayit = {
    id,
    gun,
    plaka_sifreli: plaka,
    tur,
    brut_kg: brut,
    dara_kg: null,
    net_kg: null,
    tartim_kaynak: kaynak,
    durum: "isim_bekliyor",
    olusturma: simdi,
    kapanis: null,
    parca_sayisi: 0,
    sira_idler: [],
  };
  if (aracGoc) {
    kayit.arac_turu_sifreli = aracTuru;
    kayit.tartimlar = [];
    kayit.son_tartim_kg = brut;
  }
  await veriSurumArtir(env.DB, o.yaghane_id);
  return { durum: 201, sonuc: { kabul: kayit } };
}

async function kabulParcaEkle(request, env, o, kabulId, veri, simdi, baglam) {
  const { Hata } = baglam;
  const k = await env.DB.prepare(
    "SELECT id, yaghane_id, gun, plaka_sifreli, tur, brut_kg, dara_kg, net_kg, tartim_kaynak, durum, olusturma " +
      "FROM kabul WHERE id = ? AND yaghane_id = ?"
  )
    .bind(kabulId, o.yaghane_id)
    .first();
  if (!k) {
    throw new Hata(404, "YOK", "Bu kabul kaydı bulunamadı.");
  }
  if (k.durum !== "isim_bekliyor") {
    throw new Hata(409, "KABUL_KAYDEDILDI", KABUL_KAYDEDILDI_MESAJ);
  }
  if (typeof veri.ad_sifreli !== "string" || !AD_DESENI.test(veri.ad_sifreli)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Mal sahibi adı şifreli olarak gerekli.");
  }
  const adSifreli = veri.ad_sifreli;
  let adMaske = null;
  if (!bosIse(veri.ad_maske) && veri.ad_maske !== "") {
    if (typeof veri.ad_maske !== "string" || !MASKE_DESENI.test(veri.ad_maske)) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Liste maskesi şifreli gelmeli.");
    }
    adMaske = veri.ad_maske;
  }
  let son2 = null;
  if (!bosIse(veri.son2) && veri.son2 !== "") {
    if (typeof veri.son2 !== "string" || !/^[0-9]{2}$/.test(veri.son2)) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Telefonun son iki hanesi geçersiz.");
    }
    son2 = veri.son2;
  }
  const yerSifreli = yerOku(veri.yer_sifreli, Hata);
  const getirilen = await getirilenOku(env.DB,o,veri,Hata);
  const bidon = getirilen || bidonOku(veri, Hata);
  let ureticiId = null;
  if (!bosIse(veri.uretici_id) && veri.uretici_id !== "") {
    ureticiId = tamSayi(veri.uretici_id, 1, Number.MAX_SAFE_INTEGER);
    if (ureticiId === null) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Üretici geçersiz.");
    }
    if (!(await sutunVar(env.DB, "sira", "uretici_id")) || !(await gocCariVar(env.DB))) {
      throw new Hata(503, "GOC_GEREKLI", "Üretici bağı için veritabanı güncellemesi (goc-cari.sql) henüz uygulanmadı.");
    }
    const u = await env.DB.prepare("SELECT id FROM uretici WHERE id = ? AND yaghane_id = ?")
      .bind(ureticiId, o.yaghane_id)
      .first();
    if (!u) {
      throw new Hata(404, "YOK", "Üretici bulunamadı.");
    }
  }
  const kaynak = veri.tartim_kaynak !== undefined ? kaynakOku(veri.tartim_kaynak, Hata) : (k.tartim_kaynak || "ELLE");
  let kap;
  let kasa;
  let brutKg;
  let daraKg;
  let netKg;
  let boxDaraBirim = null;
  let tartimYontemi = null;
  let tartimOncekiKg = null;
  let tartimYeniKg = null;
  if (k.tur === "dokme") {
    kap = "dokme";
    kasa = 0;
    brutKg = bosIse(k.brut_kg) ? null : Number(k.brut_kg);
    daraKg = bosIse(k.dara_kg) ? null : Number(k.dara_kg);
    netKg = !bosIse(k.net_kg) ? Number(k.net_kg) : brutKg;
    if (netKg === null || netKg < 1 || netKg > 100000) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Dökme kabulün kilosu geçersiz.");
    }
  } else {
    kap = bosIse(veri.kap) || veri.kap === "" ? "box" : veri.kap;
    if (!KABUL_KAPLAR.includes(kap)) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Kap türü box, çuval, kasa ya da dökme olmalı.");
    }
    if (kap === "dokme") {
      kasa = 0;
    } else {
      const altAdet = kap === "box" ? 1 : 0;
      kasa = tamSayi(veri.kasa, altAdet, 500);
      if (kasa === null) {
        throw new Hata(400, "GECERSIZ_ISTEK", "Kap adedi geçersiz.");
      }
    }
    if (!bosIse(veri.tartim_yontemi) && veri.tartim_yontemi !== "") {
      if (!TARTIM_YONTEMLERI.includes(veri.tartim_yontemi)) {
        throw new Hata(400, "GECERSIZ_ISTEK", "Tartım yöntemi fark, kucuk_kantar ya da kayitli_bos olmalı.");
      }
      tartimYontemi = veri.tartim_yontemi;
    } else {
      tartimYontemi = "kucuk_kantar";
    }
    let tartilan = null;
    if (tartimYontemi === "fark" || tartimYontemi === "kayitli_bos") {
      tartimOncekiKg = sayi(veri.onceki_kg, 0.01, 200000);
      if (tartimOncekiKg === null) {
        throw new Hata(400, "GECERSIZ_ISTEK", "Önceki araç ağırlığı 0'dan büyük olmalı.");
      }
      tartimYeniKg = sayi(veri.yeni_kg, 0, 200000);
      if (tartimYeniKg === null) {
        throw new Hata(400, "GECERSIZ_ISTEK", "Yeni araç ağırlığı geçersiz.");
      }
      if (tartimYeniKg >= tartimOncekiKg) {
        throw new Hata(400, "GECERSIZ_ISTEK", "Yeni tartım önceki tartımdan küçük olmalı.");
      }
      const fark = yuvarla2(tartimOncekiKg - tartimYeniKg);
      if (!(fark > 0)) {
        throw new Hata(400, "GECERSIZ_ISTEK", "Fark 0 ya da eksi olamaz.");
      }
      if (!bosIse(veri.tartilan_kg) && veri.tartilan_kg !== "") {
        tartilan = sayi(veri.tartilan_kg, 1, 200000);
        if (tartilan === null) {
          throw new Hata(400, "GECERSIZ_ISTEK", "Tartılan kilo 1 ile 200.000 kg arasında olmalı.");
        }
        if (Math.abs(tartilan - fark) > 0.05) {
          throw new Hata(400, "GECERSIZ_ISTEK", "Tartılan kilo, önceki ve yeni tartım farkıyla uyuşmuyor.");
        }
      } else {
        tartilan = sayi(fark, 1, 200000);
        if (tartilan === null) {
          throw new Hata(400, "GECERSIZ_ISTEK", "Tartılan kilo 1 ile 200.000 kg arasında olmalı.");
        }
      }
    } else {
      tartilan = sayi(veri.tartilan_kg, 1, 200000);
      if (tartilan === null) {
        throw new Hata(400, "GECERSIZ_ISTEK", "Tartılan kilo 1 ile 200.000 kg arasında olmalı.");
      }
      if (!bosIse(veri.onceki_kg) && veri.onceki_kg !== "") {
        tartimOncekiKg = sayi(veri.onceki_kg, 0.01, 200000);
        if (tartimOncekiKg === null) {
          throw new Hata(400, "GECERSIZ_ISTEK", "Önceki araç ağırlığı geçersiz.");
        }
      }
      if (!bosIse(veri.yeni_kg) && veri.yeni_kg !== "") {
        tartimYeniKg = sayi(veri.yeni_kg, 0, 200000);
        if (tartimYeniKg === null) {
          throw new Hata(400, "GECERSIZ_ISTEK", "Yeni araç ağırlığı geçersiz.");
        }
      }
    }
    brutKg = tartilan;
    if (kap === "box") {
      let birim = null;
      if (veri.box_dara_kg !== undefined) {
        if (veri.box_dara_kg === null || veri.box_dara_kg === "") {
          birim = 0;
        } else {
          birim = sayi(veri.box_dara_kg, 0, 500);
          if (birim === null) {
            throw new Hata(400, "GECERSIZ_ISTEK", "Box darası 0 ile 500 kg arasında olmalı.");
          }
        }
      } else {
        const y = await env.DB.prepare("SELECT box_dara_kg FROM yaghane WHERE id = ?").bind(o.yaghane_id).first();
        birim = y && !bosIse(y.box_dara_kg) ? Number(y.box_dara_kg) : 0;
      }
      boxDaraBirim = birim > 0 ? birim : null;
      daraKg = yuvarla2(kasa * birim);
      if (daraKg >= brutKg) {
        throw new Hata(400, "GECERSIZ_ISTEK", "Box darası tartılan kilodan küçük olmalı.");
      }
      netKg = sayi(yuvarla2(brutKg - daraKg), 1, 100000);
    } else {
      daraKg = 0;
      netKg = sayi(brutKg, 1, 100000);
    }
    if (netKg === null) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Net zeytin kilosu 1 ile 100.000 kg arasında olmalı.");
    }
    if (veri.kg !== undefined && veri.kg !== null) {
      const gelenKg = sayi(veri.kg, 1, 100000);
      if (gelenKg === null || Math.abs(gelenKg - netKg) > 0.05) {
        throw new Hata(400, "GECERSIZ_ISTEK", "Net kilo tartılan ve box darası ile uyuşmuyor.");
      }
    }
  }
  // Dökmede atomik iyimser kilit: aynı kabulü eşzamanlı kaydeden iki cihazdan yalnız ilki kazanır.
  let dokmeKilitlendi = false;
  if (k.tur === "dokme") {
    const kilit = await env.DB.prepare(
      "UPDATE kabul SET durum = 'tamam', kapanis = ? WHERE id = ? AND yaghane_id = ? AND tur = 'dokme' AND durum = 'isim_bekliyor'"
    )
      .bind(simdi, kabulId, o.yaghane_id)
      .run();
    if (!kilit.meta || kilit.meta.changes !== 1) {
      throw new Hata(409, "KABUL_KAYDEDILDI", KABUL_KAYDEDILDI_MESAJ);
    }
    dokmeKilitlendi = true;
  }
  try {
    // Sıra adaleti: gelis = kabul.olusturma, konum kabulün açıldığı ana göre belirlenir.
    const gelisMs = Number(k.olusturma);
    const gun = k.gun || yaghaneGunu(gelisMs, o.gun_baslangic);
    const konum = await adilKonumHesapla(env.DB, o.yaghane_id, gelisMs);
    const kuyruk = (
      await env.DB.prepare("SELECT id, durum, konum, kg, baslama" + (await durakSutunu(env.DB)) + " FROM sira WHERE yaghane_id = ? AND durum IN " + AKTIF)
        .bind(o.yaghane_id)
        .all()
    ).results || [];
    const onundekiKuyruk = kuyruk.filter((x) => x.durum === "isleniyor" || Number(x.konum) < konum);
    const durakli = await baglam.duraklamaOku(env.DB, o.yaghane_id);
    const tahminBaslama = durakli ? null : Math.round(tahminEt(onundekiKuyruk, o.kapasite_kg_saat, simdi).kuyrukSonu);
    let kod = null;
    let token = null;
    let bulTuz = null;
    let bulOz = null;
    for (let deneme = 0; deneme < 5; deneme++) {
      if (!token) {
        token = yeniToken();
      }
      if (!kod) {
        kod = await bosKod(env.DB, o.yaghane_id, gun, Hata);
      }
      if (son2) {
        bulTuz = b64u(rastgele(16));
        bulOz = await bulOzeti(baglam.gizliTuz(), bulTuz, kod, son2);
      }
      const ust = await env.DB.prepare("SELECT COALESCE(MAX(sira_no), 0) + 1 AS no FROM sira WHERE yaghane_id = ? AND gun = ?")
        .bind(o.yaghane_id, gun)
        .first();
      try {
        const r = await baglam.satirEkle(
          env.DB,
          [o.yaghane_id, gun, ust.no, konum, kod, token, adSifreli, bulTuz, bulOz, kasa, netKg, gelisMs, tahminBaslama],
          adMaske,getirilen
        );
        const siraId = Number(r.meta.last_row_id);
        const eskiKap = kap === "cuval" || kap === "dokme" ? kap : null;
        const kapTuru = kap === "box" ? "box" : null;
        if (eskiKap !== null) {
          await baglam.kapYaz(env.DB, o.yaghane_id, siraId, eskiKap);
        }
        await env.DB.prepare(
          "UPDATE sira SET kabul_id = ?, kap_turu = ?, yer_sifreli = ?, bidon_adet = ?, bidon_lt = ?, " +
            "brut_kg = ?, ara_kg = NULL, dara_kg = ?, plaka_sifreli = ?, tartim_kaynak = ? " +
            "WHERE id = ? AND yaghane_id = ?"
        )
          .bind(
            kabulId,
            kapTuru,
            yerSifreli,
            bidon.adet,
            bidon.lt,
            brutKg,
            daraKg,
            k.plaka_sifreli || null,
            kaynak,
            siraId,
            o.yaghane_id
          )
          .run();
        if (ureticiId !== null) {
          await env.DB.prepare("UPDATE sira SET uretici_id = ? WHERE id = ? AND yaghane_id = ?")
            .bind(ureticiId, siraId, o.yaghane_id)
            .run();
        }
        if (await gocIzVar(env.DB)) {
          const kim = olayKimlik(o);
          await env.DB.prepare(
            "UPDATE sira SET olusturma = ?, olusturan_cihaz_id = ?, olusturan_personel_id = ? WHERE id = ? AND yaghane_id = ?"
          )
            .bind(simdi, kim.cihaz_id, kim.personel_id, siraId, o.yaghane_id)
            .run();
          await izOlayiYaz(env.DB, o, {
            simdi,
            kod: "PARCA_KAYDEDILDI",
            sira_id: siraId,
            kabul_id: kabulId,
            yeni: netKg,
            islem: k.tur === "dokme" ? "dokme" : tartimYontemi,
          });
        }
        let sonTartimKg = null;
        const aracGoc = k.tur === "parcali" && (await gocAracVar(env.DB));
        if (aracGoc) {
          const sonSatir = await env.DB.prepare(
            "SELECT sira_no, yeni_kg FROM kabul_tartim WHERE yaghane_id = ? AND kabul_id = ? ORDER BY sira_no DESC, id DESC LIMIT 1"
          )
            .bind(o.yaghane_id, kabulId)
            .first();
          const tartimSiraNo = sonSatir ? Number(sonSatir.sira_no) + 1 : 1;
          let kayitOnceki = tartimOncekiKg;
          let kayitYeni = tartimYeniKg;
          if (tartimYontemi === "kucuk_kantar" && kayitOnceki === null) {
            const mevcutKg =
              sonSatir && !bosIse(sonSatir.yeni_kg)
                ? Number(sonSatir.yeni_kg)
                : !bosIse(k.brut_kg)
                  ? Number(k.brut_kg)
                  : null;
            if (mevcutKg !== null && mevcutKg > 0) {
              kayitOnceki = mevcutKg;
              kayitYeni = Math.max(0, yuvarla2(mevcutKg - brutKg));
            }
          }
          await env.DB.prepare(
            "INSERT INTO kabul_tartim (yaghane_id, kabul_id, sira_id, sira_no, onceki_kg, yeni_kg, fark_kg, yontem, tartim_kaynak, zaman) " +
              "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
          )
            .bind(
              o.yaghane_id,
              kabulId,
              siraId,
              tartimSiraNo,
              kayitOnceki,
              kayitYeni,
              brutKg,
              tartimYontemi,
              kaynak,
              simdi
            )
            .run();
          sonTartimKg = kayitYeni;
        }
        const netKesin = k.tur === "parcali" || daraKg !== null;
        const parcaSonuc = {
          id: siraId,
          sira_no: Number(ust.no),
          konum,
          gelis: gelisMs,
          kod,
          token,
          link: baglam.origin + "/" + token,
          gun,
          kabul_id: kabulId,
          kap,
          kasa,
          kg: netKg,
          brut_kg: brutKg,
          dara_kg: daraKg,
          box_dara_kg: boxDaraBirim,
          bidon_adet: bidon.adet,
          bidon_lt: bidon.lt,
          uretici_id: ureticiId,
          net_kesin: netKesin,
        };
        if (aracGoc) {
          parcaSonuc.tartim_yontemi = tartimYontemi;
          parcaSonuc.son_tartim_kg = sonTartimKg;
        }
        await veriSurumArtir(env.DB, o.yaghane_id);
        return {
          durum: 201,
          sonuc: parcaSonuc,
        };
      } catch (e) {
        if (!/UNIQUE/i.test(String(e && e.message))) {
          throw e;
        }
        const mesaj = String(e.message);
        if (mesaj.includes("sira.kod")) {
          kod = null;
        }
        if (mesaj.includes("sira.token")) {
          token = null;
        }
      }
    }
    throw new Hata(503, "TEKRAR_DENE", "Şu an eklenemedi, tekrar dene.");
  } catch (e) {
    if (dokmeKilitlendi) {
      await env.DB.prepare("UPDATE kabul SET durum = 'isim_bekliyor', kapanis = NULL WHERE id = ? AND yaghane_id = ?")
        .bind(kabulId, o.yaghane_id)
        .run()
        .catch(() => {});
    }
    throw e;
  }
}

async function kabulDaraYaz(env, o, kabulId, veri, simdi, baglam) {
  const { Hata } = baglam;
  const k = await env.DB.prepare(
    "SELECT id, tur, brut_kg, dara_kg, durum FROM kabul WHERE id = ? AND yaghane_id = ?"
  )
    .bind(kabulId, o.yaghane_id)
    .first();
  if (!k) {
    throw new Hata(404, "YOK", "Bu kabul kaydı bulunamadı.");
  }
  if (k.tur !== "dokme" || k.durum !== "isim_bekliyor" || bosIse(k.brut_kg)) {
    throw new Hata(409, "CAKISMA", "Bu kabulde ön dara tartımı yapılamaz.");
  }
  const brut = Number(k.brut_kg);
  const dara = sayi(veri.dara_kg, 0, brut);
  if (dara === null) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Dara 0 ile brüt kilo arasında olmalı.");
  }
  const net = sayi(yuvarla2(brut - dara), 1, 100000);
  if (net === null) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Net zeytin kilosu 1 ile 100.000 kg arasında olmalı.");
  }
  const kaynak = veri.tartim_kaynak !== undefined ? kaynakOku(veri.tartim_kaynak, Hata) : "ELLE";
  const r = await env.DB.prepare(
    "UPDATE kabul SET dara_kg = ?, net_kg = ?, tartim_kaynak = ? WHERE id = ? AND yaghane_id = ? AND durum = 'isim_bekliyor'"
  )
    .bind(dara, net, kaynak, kabulId, o.yaghane_id)
    .run();
  if (!r.meta || r.meta.changes !== 1) {
    throw new Hata(409, "KABUL_KAYDEDILDI", KABUL_KAYDEDILDI_MESAJ);
  }
  await izOlayiYaz(env.DB, o, {
    simdi,
    kod: "DARA_ALINDI",
    kabul_id: kabulId,
    eski: net,
    yeni: dara,
    islem: "kabul",
  });
  await veriSurumArtir(env.DB, o.yaghane_id);
  return { durum: 200, sonuc: { id: kabulId, brut_kg: brut, dara_kg: dara, net_kg: net } };
}

async function kabulKapat(env, o, kabulId, veri, simdi, baglam) {
  const { Hata } = baglam;
  const k = await env.DB.prepare("SELECT id, tur, durum, brut_kg, dara_kg FROM kabul WHERE id = ? AND yaghane_id = ?")
    .bind(kabulId, o.yaghane_id)
    .first();
  if (!k) {
    throw new Hata(404, "YOK", "Bu kabul kaydı bulunamadı.");
  }
  if (k.durum !== "isim_bekliyor" || k.tur !== "parcali") {
    throw new Hata(409, "CAKISMA", "Bu kabul kapatılamaz.");
  }
  let dara = null;
  if (veri && !bosIse(veri.dara_kg) && veri.dara_kg !== "") {
    dara = sayi(veri.dara_kg, 0, 200000);
    if (dara === null) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Boş araç ağırlığı 0 ile 200.000 kg arasında olmalı.");
    }
    if (!bosIse(k.brut_kg) && dara >= Number(k.brut_kg)) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Boş araç ağırlığı ilk dolu tartımdan küçük olmalı.");
    }
  }
  const oz = await env.DB.prepare(
    "SELECT COUNT(*) AS n, COALESCE(SUM(kg), 0) AS net FROM sira WHERE yaghane_id = ? AND kabul_id = ? AND durum != 'iptal'"
  )
    .bind(o.yaghane_id, kabulId)
    .first();
  if (!oz || Number(oz.n) === 0) {
    throw new Hata(409, "CAKISMA", "En az bir parça eklenmeden araç kapatılamaz; gerekirse iptal et.");
  }
  const net = yuvarla2(Number(oz.net));
  await env.DB.prepare(
    "UPDATE kabul SET durum = 'tamam', net_kg = ?, dara_kg = COALESCE(?, dara_kg), kapanis = ? WHERE id = ? AND yaghane_id = ?"
  )
    .bind(net, dara, simdi, kabulId, o.yaghane_id)
    .run();
  await veriSurumArtir(env.DB, o.yaghane_id);
  const sonuc = { id: kabulId, durum: "tamam", net_kg: net, parca_sayisi: Number(oz.n) };
  if (dara !== null) {
    sonuc.dara_kg = dara;
  }
  return { durum: 200, sonuc };
}

async function kabulIptal(env, o, kabulId, simdi, baglam) {
  const { Hata } = baglam;
  const k = await env.DB.prepare("SELECT id, tur, durum FROM kabul WHERE id = ? AND yaghane_id = ?")
    .bind(kabulId, o.yaghane_id)
    .first();
  if (!k) {
    throw new Hata(404, "YOK", "Bu kabul kaydı bulunamadı.");
  }
  if (k.durum !== "isim_bekliyor") {
    throw new Hata(409, "CAKISMA", "Yalnız bekleyen kabul iptal edilebilir.");
  }
  const oz = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM sira WHERE yaghane_id = ? AND kabul_id = ? AND durum != 'iptal'"
  )
    .bind(o.yaghane_id, kabulId)
    .first();
  if (oz && Number(oz.n) > 0) {
    throw new Hata(409, "CAKISMA", "Bağlı parçası olan kabul iptal edilemez; aracı tamamlayabilirsiniz.");
  }
  await env.DB.prepare("UPDATE kabul SET durum = 'iptal', kapanis = ? WHERE id = ? AND yaghane_id = ?")
    .bind(simdi, kabulId, o.yaghane_id)
    .run();
  await izOlayiYaz(env.DB, o, {
    simdi,
    kod: "KABUL_IPTAL",
    kabul_id: kabulId,
    islem: k.tur,
  });
  await veriSurumArtir(env.DB, o.yaghane_id);
  return { durum: 200, sonuc: { id: kabulId, durum: "iptal" } };
}

/**
 * YD22 (2): isim bekleyen DÖKME aracın brüt kilosunu düzeltir (POST /api/yaghane/kabul/:id/brut).
 * Gövde yalnız op_id ve brut_kg alır. Yalnız kendi fabrikası, tur=dokme, durum=isim_bekliyor, dara_kg boş ve bağlı
 * sıra satırı yokken değişir; koşullar UPDATE'in WHERE kısmında da vardır, değişen satır 0 ise 409. Göç gerekmez.
 */
async function kabulBrutDuzelt(env, o, kabulId, veri, simdi, baglam) {
  const { Hata } = baglam;
  for (const alan of Object.keys(veri || {})) {
    if (alan !== "op_id" && alan !== "brut_kg") {
      throw new Hata(400, "GECERSIZ_ISTEK", "Bu istek yalnız brüt kilo alır.");
    }
  }
  const brut = sayi(veri.brut_kg, 1, 200000);
  if (brut === null) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Brüt kilo 1 ile 200.000 kg arasında olmalı.");
  }
  const k = await env.DB.prepare(
    "SELECT id, tur, durum, brut_kg, dara_kg FROM kabul WHERE id = ? AND yaghane_id = ?"
  )
    .bind(kabulId, o.yaghane_id)
    .first();
  if (!k) {
    throw new Hata(404, "YOK", "Bu kabul kaydı bulunamadı.");
  }
  if (k.tur !== "dokme" || k.durum !== "isim_bekliyor" || !bosIse(k.dara_kg)) {
    throw new Hata(409, "CAKISMA", "Bu aracın kilosu artık buradan düzeltilemez.");
  }
  const r = await env.DB.prepare(
    "UPDATE kabul SET brut_kg = ?, tartim_kaynak = 'ELLE' " +
      "WHERE id = ? AND yaghane_id = ? AND tur = 'dokme' AND durum = 'isim_bekliyor' AND dara_kg IS NULL " +
      "AND NOT EXISTS (SELECT 1 FROM sira s WHERE s.yaghane_id = kabul.yaghane_id AND s.kabul_id = kabul.id)"
  )
    .bind(brut, kabulId, o.yaghane_id)
    .run();
  if (!r.meta || r.meta.changes !== 1) {
    throw new Hata(409, "CAKISMA", "Bu aracın kilosu artık buradan düzeltilemez.");
  }
  await izOlayiYaz(env.DB, o, {
    simdi,
    kod: "TARTIM_DEGISTI",
    kabul_id: kabulId,
    eski: bosIse(k.brut_kg) ? null : Number(k.brut_kg),
    yeni: brut,
    islem: "kabul",
  });
  await veriSurumArtir(env.DB, o.yaghane_id);
  return { durum: 200, sonuc: { id: kabulId, brut_kg: brut, tartim_kaynak: "ELLE" } };
}

/** Tüm /api/yaghane/kabul* isteklerini yönlendirir; eşleşmezse null döner. */
export async function kabulIstegi(yol, yontem, request, env, simdi, baglam) {
  if (!yol.startsWith("/api/yaghane/kabul")) {
    return null;
  }
  const { Hata, govdeOku, json, ofisGerekli, oturumGerekli, tekSefer } = baglam;
  const o = await oturumGerekli(request, env, simdi);
  ofisGerekli(o);
  await gocKabulGerekli(env.DB, Hata);
  if (yol === "/api/yaghane/kabul" && yontem === "GET") {
    const url = new URL(request.url);
    const gun = url.searchParams.get("gun") || yaghaneGunu(simdi, o.gun_baslangic);
    if (!GUN_DESENI.test(gun)) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Gün YYYY-AA-GG biçiminde olmalı.");
    }
    const durumFiltre = url.searchParams.get("durum") || null;
    const kabuller = await kabulleriOku(env.DB, o.yaghane_id, gun, durumFiltre);
    return json({ gun, kabuller });
  }
  if (yol === "/api/yaghane/kabul" && yontem === "POST") {
    await kabulAcikGerekli(env.DB, o.yaghane_id, Hata);
    const veri = await govdeOku(request);
    anahtarIziDenetle(request, o, veri, Hata);
    return tekSefer(env, o, veri, simdi, () => kabulAc(request, env, o, veri, simdi, baglam));
  }
  const m = /^\/api\/yaghane\/kabul\/([0-9]{1,12})\/(parca|dara|kapat|iptal|brut)$/.exec(yol);
  if (m && yontem === "POST") {
    await kabulAcikGerekli(env.DB, o.yaghane_id, Hata);
    const id = Number(m[1]);
    const eylem = m[2];
    const veri = await govdeOku(request);
    anahtarIziDenetle(request, o, veri, Hata);
    return tekSefer(env, o, veri, simdi, () => {
      if (eylem === "parca") {
        return kabulParcaEkle(request, env, o, id, veri, simdi, baglam);
      }
      if (eylem === "dara") {
        return kabulDaraYaz(env, o, id, veri, simdi, baglam);
      }
      if (eylem === "kapat") {
        return kabulKapat(env, o, id, veri, simdi, baglam);
      }
      if (eylem === "brut") {
        return kabulBrutDuzelt(env, o, id, veri, simdi, baglam);
      }
      return kabulIptal(env, o, id, simdi, baglam);
    });
  }
  throw new Hata(404, "YOK", "Bulunamadı.");
}
