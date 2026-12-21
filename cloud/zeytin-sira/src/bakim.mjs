// T13: Makine ve bakım takibi (docs/yaghane-mimari.md §K).
// Çalışma saati her sıkımda yazılmaz; sayac_baz_saat + (sayac_baz_zaman'dan sonra biten sıraların süresi -
// duraklama) ile hesaplanır. Bakım kaydının yapılan iş, değişen parça, usta adı, tutar ve not alanları tarayıcıda
// fabrika anahtarıyla şifrelenir (veri_sifreli); sunucu okumaz ve loga yazmaz.
import { gocBakimVar, gocDurakla2Var, gocIzVar, gocOlayVar, gocSorguYukuHazir, sutunVar } from "./sema.mjs";
import { gecmisGunOzetleriOku } from "./ozet.mjs";
import { veriSurumArtir, veriSurumSorgusu } from "./surum.mjs";
import { islemEtiketi, olayEkleSorgusu, olayKimlik } from "./iz.mjs";
import { DAKIKA, SAAT, TR_OFFSET_MS, dakikaOf, yaghaneGunu } from "./zaman.mjs";
import { yonetimGerekli } from "./yetki.mjs";
import { anahtarIziDenetle } from "./cihaz.mjs";

export const MAKINE_TURLERI = ["KIRICI", "MALAKSOR", "DEKANTOR", "SEPARATOR", "KANTAR", "DIGER"];
export const BAKIM_TURLERI = ["PERIYODIK", "ARIZA", "PARCA"];
export const BAKIM_UYARI_ORAN = 0.1;
export const KAYIT_LIMIT_VARSAYILAN = 100;
export const KAYIT_LIMIT_EN_COK = 500;

const GOC_BAKIM = "Makine bakım takibi için veritabanı güncellemesi (goc-bakim.sql) henüz uygulanmadı.";
const AD_EN_COK = 60;
const SAAT_EN_COK = 1000000;
const PERIYOT_EN_COK = 100000;
const DURUS_EN_COK = 100000;
const OP_DESENI = /^[A-Za-z0-9_-]{8,40}$/;
const VERI_DESENI = /^1\.[A-Za-z0-9_-]{30,1800}$/;

function yuvarla1(n) {
  return Math.round(Number(n) * 10) / 10;
}

function yuvarla2(n) {
  return Math.round(Number(n) * 100) / 100;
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

function tamSayi(deger, alt, ust) {
  const n = Number(deger);
  return Number.isInteger(n) && n >= alt && n <= ust ? n : null;
}

function sayi(deger, alt, ust) {
  const n = Number(deger);
  return Number.isFinite(n) && n >= alt && n <= ust ? n : null;
}

function opOku(deger, Hata) {
  if (typeof deger !== "string" || !OP_DESENI.test(deger)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "İşlem kimliği eksik.");
  }
  return deger;
}

function veriOku(deger, Hata) {
  if (typeof deger !== "string" || !VERI_DESENI.test(deger)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Şifreli kayıt geçersiz.");
  }
  return deger;
}

function sorguSayisi(url, ad, varsayilan, alt, ust, Hata) {
  const ham = url.searchParams.get(ad);
  if (ham === null || ham === "") {
    return varsayilan;
  }
  const n = tamSayi(ham, alt, ust);
  if (n === null) {
    throw new Hata(400, "GECERSIZ_ISTEK", ad + " " + alt + " ile " + ust + " arasında bir tam sayı olmalı.");
  }
  return n;
}

function kisitHatasi(e) {
  return /UNIQUE|constraint/i.test(String((e && e.message) || ""));
}

function tekrarDenetle(once, o, Hata) {
  if (Number(once.yaghane_id) !== Number(o.yaghane_id)) {
    throw new Hata(409, "CAKISMA", "Bu işlem kimliği kullanılmış; işlem uygulanmadı.");
  }
}

function gunBasiMs(gun, baslangic) {
  return Date.parse(gun + "T00:00:00Z") - TR_OFFSET_MS + dakikaOf(baslangic) * DAKIKA;
}

function sezonBasiMs(simdi, baslangic) {
  const tr = new Date(simdi + TR_OFFSET_MS);
  const yil = tr.getUTCMonth() >= 8 ? tr.getUTCFullYear() : tr.getUTCFullYear() - 1;
  return gunBasiMs(yil + "-09-01", baslangic);
}

/**
 * Tek makinenin güncel çalışma saati:
 * sayac_baz_saat + (sayac_baz_zaman'dan sonra biten sıraların işleme süresi toplamı - aktif duraklama örtüşmesi).
 * Geçmiş duraklamalar düşülür: goc-durakla-2.sql varken sira.durak_ms ile (etkin başlama = baslama + durak_ms), göç
 * yokken api.mjs duraklat() sira.baslama'yı kaydırdığı için bitis - baslama'dan zaten düşüktür.
 */
export function makineSaatHesapla(m, bitenler, duraklama) {
  const bazSaat = Number(m.sayac_baz_saat) || 0;
  const bazZaman = Number(m.sayac_baz_zaman) || 0;
  let toplamMs = 0;
  for (const s of bitenler) {
    const bit = Number(s.bitis);
    if (!(bit > bazZaman)) {
      continue;
    }
    const bas = Math.max(Number(s.baslama) + Math.max(0, Number(s.durak_ms) || 0), bazZaman);
    if (bit <= bas) {
      continue;
    }
    let etkinBit = bit;
    if (duraklama !== null && duraklama < bit) {
      etkinBit = Math.max(bas, duraklama);
    }
    toplamMs += Math.max(0, etkinBit - bas);
  }
  return yuvarla2(bazSaat + toplamMs / SAAT);
}

function makineOzetSaatHesapla(m, gecmisGunler, sinirHarita, bugunBitenler, duraklama) {
  const bazSaat = Number(m.sayac_baz_saat) || 0;
  const bazZaman = Number(m.sayac_baz_zaman) || 0;
  let toplamMs = 0;
  const satirEkle = (liste) => {
    for (const s of liste) {
      const bit = Number(s.bitis);
      if (!(bit > bazZaman)) {
        continue;
      }
      const bas = Math.max(Number(s.baslama) + Math.max(0, Number(s.durak_ms) || 0), bazZaman);
      if (bit <= bas) {
        continue;
      }
      let etkinBit = bit;
      if (duraklama !== null && duraklama < bit) {
        etkinBit = Math.max(bas, duraklama);
      }
      toplamMs += Math.max(0, etkinBit - bas);
    }
  };
  for (const g of gecmisGunler) {
    if (g.min_etkin_bas === null || g.max_bitis === null || g.max_bitis <= bazZaman) {
      continue;
    }
    if (duraklama !== null && duraklama <= g.min_etkin_bas) {
      continue;
    }
    if (g.min_etkin_bas >= bazZaman && (duraklama === null || duraklama >= g.max_bitis)) {
      toplamMs += g.calisma_ms;
      continue;
    }
    satirEkle(sinirHarita.get(g.gun) || []);
  }
  satirEkle(bugunBitenler);
  return yuvarla2(bazSaat + toplamMs / SAAT);
}

function makineZenginlestirSaat(m, guncelSaat) {
  const periyot = Number(m.periyot_saat) || 500;
  const sonBakim = Number(m.son_bakim_saat) || 0;
  const bakimdanBeri = Math.max(0, guncelSaat - sonBakim);
  const hamKalan = periyot - bakimdanBeri;
  const kalanSaat = Math.max(0, yuvarla1(hamKalan));
  const dolulukYuzde = Math.round((bakimdanBeri / periyot) * 100);
  const uyari = Number(m.aktif) === 1 && hamKalan <= periyot * BAKIM_UYARI_ORAN;
  return {
    id: m.id,
    ad: m.ad,
    tur: m.tur,
    periyot_saat: periyot,
    sayac_baz_saat: Number(m.sayac_baz_saat) || 0,
    sayac_baz_zaman: m.sayac_baz_zaman === null || m.sayac_baz_zaman === undefined ? null : Number(m.sayac_baz_zaman),
    son_bakim_saat: sonBakim,
    guncel_saat: guncelSaat,
    kalan_saat: kalanSaat,
    doluluk_yuzde: dolulukYuzde,
    uyari,
    aktif: Number(m.aktif) === 1 ? 1 : 0,
    surum: Number(m.surum) || 1,
  };
}

function makineZenginlestir(m, bitenler, duraklama) {
  return makineZenginlestirSaat(m, makineSaatHesapla(m, bitenler, duraklama));
}

async function duraklamaSafOku(db, yaghaneId) {
  try {
    const r = await db.prepare("SELECT duraklama FROM yaghane WHERE id = ?").bind(yaghaneId).first();
    return r && r.duraklama ? Number(r.duraklama) : null;
  } catch {
    return null;
  }
}

async function makineleriHesapla(db, yaghaneId, simdi, gunBaslangic, ySatir = null, yalnizUyari = false, ek = null) {
  const r = await db.prepare(
    "SELECT id, yaghane_id, ad, tur, periyot_saat, sayac_baz_saat, sayac_baz_zaman, son_bakim_saat, aktif, surum " +
      "FROM makine WHERE yaghane_id = ? ORDER BY aktif DESC, id ASC"
  ).bind(yaghaneId).all();
  const hamlar = r.results || [];
  if (yalnizUyari && hamlar.length === 0) {
    return { makineler: [], hatCalismaSaat: 0 };
  }
  const sezonMs = sezonBasiMs(simdi, gunBaslangic);
  const duraklama = ySatir ? (ySatir.duraklama ? Number(ySatir.duraklama) : null) : await duraklamaSafOku(db, yaghaneId);

  // YD18.1 (S5): hazır işareti varsa geçmiş günler sira_gun_ozet önbelleğinden, bugün gorunenSatirlar'dan,
  // yalnız sayac_baz_zaman veya duraklama ile kesişen sınır günleri sira_durum_bitis indeksiyle okunur.
  if (await gocSorguYukuHazir(db)) {
    const bugun = yaghaneGunu(simdi, gunBaslangic);
    const gecmis =
      ek && ek.gecmisOzet
        ? ek.gecmisOzet
        : await gecmisGunOzetleriOku(db, yaghaneId, bugun, ek && ek.ozetSurum !== undefined ? ek.ozetSurum : null, simdi);
    const gecmisGunler = gecmis.siraGunler || [];
    const bazlar = hamlar.map((m) => Number(m.sayac_baz_zaman) || 0);
    if (!yalnizUyari) {
      bazlar.push(sezonMs);
    }
    const sinirAraliklari = new Map();
    for (const g of gecmisGunler) {
      if (g.min_etkin_bas === null || g.max_bitis === null) {
        continue;
      }
      const durakKeser = duraklama !== null && duraklama > g.min_etkin_bas && duraklama < g.max_bitis;
      let minKesenBaz = null;
      for (const b of bazlar) {
        if (b > g.min_etkin_bas && b < g.max_bitis) {
          if (minKesenBaz === null || b < minKesenBaz) {
            minKesenBaz = b;
          }
        }
      }
      if (durakKeser) {
        sinirAraliklari.set(g.gun, { alt: g.min_etkin_bas, ust: g.max_bitis });
      } else if (minKesenBaz !== null) {
        sinirAraliklari.set(g.gun, { alt: minKesenBaz, ust: g.max_bitis });
      }
    }
    const durakAlani = (await gocDurakla2Var(db)) ? ", durak_ms" : "";
    let bugunBitenler;
    if (ek && Array.isArray(ek.bugunSatirlar)) {
      bugunBitenler = ek.bugunSatirlar.filter(
        (s) =>
          s.gun === bugun &&
          s.durum === "bitti" &&
          s.baslama !== null &&
          s.baslama !== undefined &&
          s.bitis !== null &&
          s.bitis !== undefined &&
          Number(s.bitis) > Number(s.baslama)
      );
    } else {
      const br = await db
        .prepare(
          "SELECT baslama, bitis" + durakAlani + " FROM sira WHERE yaghane_id = ? AND gun = ? AND durum = 'bitti' " +
            "AND baslama IS NOT NULL AND bitis IS NOT NULL AND bitis > baslama"
        )
        .bind(yaghaneId, bugun)
        .all();
      bugunBitenler = br.results || [];
    }
    const sinirHarita = new Map();
    if (sinirAraliklari.size > 0) {
      const sorgular = [...sinirAraliklari.entries()].map(async ([gunAd, aralik]) => {
        const sr = await db
          .prepare(
            "SELECT gun, baslama, bitis" + durakAlani + " FROM sira INDEXED BY sira_durum_bitis " +
              "WHERE yaghane_id = ? AND durum = 'bitti' AND bitis > ? AND bitis <= ? " +
              "AND baslama IS NOT NULL AND bitis > baslama"
          )
          .bind(yaghaneId, aralik.alt, aralik.ust)
          .all();
        sinirHarita.set(
          gunAd,
          (sr.results || []).filter((s) => s.gun === gunAd)
        );
      });
      await Promise.all(sorgular);
    }
    const makineler = hamlar.map((m) =>
      makineZenginlestirSaat(m, makineOzetSaatHesapla(m, gecmisGunler, sinirHarita, bugunBitenler, duraklama))
    );
    const sezonSiraSaat = yalnizUyari
      ? 0
      : makineOzetSaatHesapla({ sayac_baz_saat: 0, sayac_baz_zaman: sezonMs }, gecmisGunler, sinirHarita, bugunBitenler, duraklama);
    let enBuyukMakine = 0;
    for (const m of makineler) {
      if (m.aktif === 1 && m.guncel_saat > enBuyukMakine) {
        enBuyukMakine = m.guncel_saat;
      }
    }
    return { makineler, hatCalismaSaat: Math.max(sezonSiraSaat, enBuyukMakine) };
  }

  let minZaman = sezonMs;
  for (const m of hamlar) {
    const z = Number(m.sayac_baz_zaman) || 0;
    if (z < minZaman) {
      minZaman = z;
    }
  }
  const durakAlani = (await gocDurakla2Var(db)) ? ", durak_ms" : "";
  const bitenlerR = await db.prepare(
    "SELECT baslama, bitis" + durakAlani + " FROM sira WHERE yaghane_id = ? AND durum = 'bitti' " +
      "AND baslama IS NOT NULL AND bitis IS NOT NULL AND bitis > ? AND bitis > baslama"
  ).bind(yaghaneId, minZaman).all();
  const bitenler = bitenlerR.results || [];
  const makineler = hamlar.map((m) => makineZenginlestir(m, bitenler, duraklama));
  const sezonSiraSaat = makineSaatHesapla({ sayac_baz_saat: 0, sayac_baz_zaman: sezonMs }, bitenler, duraklama);
  let enBuyukMakine = 0;
  for (const m of makineler) {
    if (m.aktif === 1 && m.guncel_saat > enBuyukMakine) {
      enBuyukMakine = m.guncel_saat;
    }
  }
  return { makineler, hatCalismaSaat: Math.max(sezonSiraSaat, enBuyukMakine) };
}

async function gocBakimGerekli(db, Hata) {
  if (!(await gocBakimVar(db))) {
    throw new Hata(503, "GOC_GEREKLI", GOC_BAKIM);
  }
}

async function bakimAcikMi(db, yaghaneId) {
  if (!(await gocBakimVar(db))) {
    return false;
  }
  const r = await db.prepare("SELECT bakim_acik FROM yaghane WHERE id = ?").bind(yaghaneId).first();
  return Boolean(r && Number(r.bakim_acik) === 1);
}

async function bakimAcikGerekli(db, yaghaneId, Hata) {
  if (!(await bakimAcikMi(db, yaghaneId))) {
    throw new Hata(409, "BAKIM_KAPALI", "Makine ve bakım takibi kapalı (Ayarlar ve tarife → Makine ve bakım).");
  }
}

/** /api/yaghane/gun cevabı için bakım ayarı ve yalnız bakim_acik=1 iken yaklaşan bakım uyarıları. */
export async function bakimAyari(db, yaghaneId, simdi, gunBaslangic, ySatir = null, ek = null) {
  const acik = ySatir ? (await gocBakimVar(db)) && Number(ySatir.bakim_acik) === 1 : await bakimAcikMi(db, yaghaneId);
  if (!acik) {
    return { bakim_acik: false, bakim_uyari: [] };
  }
  const { makineler } = await makineleriHesapla(db, yaghaneId, simdi, gunBaslangic, ySatir, true, ek);
  const uyari = makineler
    .filter((m) => m.uyari)
    .map((m) => ({
      id: m.id,
      ad: m.ad,
      tur: m.tur,
      guncel_saat: m.guncel_saat,
      kalan_saat: m.kalan_saat,
      periyot_saat: m.periyot_saat,
    }));
  return { bakim_acik: true, bakim_uyari: uyari };
}

/** /api/yaghane/gun yanıtına bakim_acik ve bakim_uyari alanlarını ekler (mevcut gunListesi bozulmaz). */
export async function bakimGunYaniti(request, env, simdi, gunListesi, oturumGerekli, json) {
  const res = await gunListesi(request, env, simdi);
  if (res.status !== 200) {
    return res;
  }
  const o = await oturumGerekli(request, env, simdi);
  const body = await res.json();
  const ek = await bakimAyari(env.DB, o.yaghane_id, simdi, o.gun_baslangic);
  Object.assign(body.ayar, ek);
  const cerez = res.headers.get("Set-Cookie");
  return json(body, 200, cerez ? { "Set-Cookie": cerez } : {});
}

/** PUT /api/yaghane/ayar içinde bakim_acik ayarı; alan yoksa dokunmaz. */
export async function bakimAyariYaz(db, o, veri, sonuc, y) {
  if (veri.bakim_acik === undefined) {
    return;
  }
  const acik = ikiliOku(veri.bakim_acik);
  if (acik === null) {
    throw new y.Hata(400, "GECERSIZ_ISTEK", "bakim_acik 0 ya da 1 olmalı.");
  }
  await gocBakimGerekli(db, y.Hata);
  await db.prepare("UPDATE yaghane SET bakim_acik = ? WHERE id = ?").bind(acik, o.yaghane_id).run();
  sonuc.bakim_acik = acik === 1;
}

/** GET /api/yaghane/olaylar içinde yalnız BAKIM_UYARI / ARIZA_KAYDI satırlarına makine_ad ekler. */
export async function bakimOlayAdlariEkle(db, o, liste) {
  const hedefler = liste.filter((x) => x.kod === "BAKIM_UYARI" || x.kod === "ARIZA_KAYDI");
  if (!hedefler.length || !(await gocBakimVar(db))) {
    return;
  }
  const yerler = hedefler.map(() => "?").join(", ");
  const ids = hedefler.map((x) => x.id);
  const r = await db.prepare(
    "SELECT ol.id, m.ad AS makine_ad FROM olay ol " +
      "LEFT JOIN makine m ON m.id = ol.kasa_id AND m.yaghane_id = ol.yaghane_id " +
      "WHERE ol.yaghane_id = ? AND ol.id IN (" + yerler + ")"
  ).bind(o.yaghane_id, ...ids).all();
  const adMap = new Map();
  for (const row of r.results || []) {
    adMap.set(row.id, row.makine_ad || null);
  }
  for (const x of hedefler) {
    x.makine_ad = adMap.get(x.id) || null;
  }
}

/**
 * Mevcut 10 dakikalık cron (hatDenetle): bakim_acik=1 fabrikalarda kalan süresi periyodun %10 ve altına inen
 * aktif makineler için makine başına günde en fazla bir BAKIM_UYARI olayı yazar ve patronu içeriksiz iter.
 */
export async function bakimDenetle(env, simdi, patronIteleFn) {
  if (!(await gocBakimVar(env.DB)) || !(await gocOlayVar(env.DB))) {
    return 0;
  }
  const r = await env.DB.prepare("SELECT id, gun_baslangic FROM yaghane WHERE bakim_acik = 1").all();
  let yazilan = 0;
  for (const y of r.results || []) {
    try {
      const gun = yaghaneGunu(simdi, y.gun_baslangic);
      const gunBasi = gunBasiMs(gun, y.gun_baslangic);
      const { makineler } = await makineleriHesapla(env.DB, y.id, simdi, y.gun_baslangic);
      let fabrikaYazdi = false;
      for (const m of makineler) {
        if (!m.uyari) {
          continue;
        }
        const sql =
          "INSERT INTO olay (yaghane_id, zaman, kod, kasa_id, eski, yeni) " +
          "SELECT ?, ?, 'BAKIM_UYARI', ?, ?, ? " +
          "WHERE NOT EXISTS (SELECT 1 FROM olay WHERE yaghane_id = ? AND kod = 'BAKIM_UYARI' AND kasa_id = ? AND zaman >= ?)";
        const res = await env.DB.prepare(sql)
          .bind(y.id, simdi, m.id, m.kalan_saat, m.periyot_saat, y.id, m.id, gunBasi)
          .run();
        if (res.meta && res.meta.changes === 1) {
          yazilan++;
          fabrikaYazdi = true;
        }
      }
      if (fabrikaYazdi && patronIteleFn) {
        await patronIteleFn(env, y.id, simdi, "BAKIM_UYARI").catch(() => 0);
      }
    } catch {
      // Bir fabrikanın hatası ötekileri durdurmaz.
    }
  }
  return yazilan;
}

// ---------------------------------------------------------------- HTTP uçları (/api/yaghane/bakim*)

function makineAdiOku(deger, Hata) {
  const ad = String(deger || "").replace(/\s+/g, " ").trim();
  if (!ad || ad.length > AD_EN_COK) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Makine adı 1 ile 60 karakter arasında olmalı.");
  }
  return ad;
}

function makineTuruOku(deger, Hata) {
  if (!MAKINE_TURLERI.includes(deger)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Makine türü geçersiz.");
  }
  return deger;
}

function bakimTuruOku(deger, Hata) {
  if (!BAKIM_TURLERI.includes(deger)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Bakım türü PERIYODIK, ARIZA ya da PARCA olmalı.");
  }
  return deger;
}

function bosIse(v) {
  return v === null || v === undefined || v === "";
}

function kayitSatiri(r) {
  return {
    id: r.id,
    makine_id: r.makine_id,
    makine_ad: r.makine_ad || null,
    makine_tur: r.makine_tur || null,
    tur: r.tur,
    calisma_saati: Number(r.calisma_saati),
    durus_dk: Number(r.durus_dk) || 0,
    kasa_op_id: r.kasa_op_id || null,
    kasa_iptal: bosIse(r.kasa_iptal) ? null : Number(r.kasa_iptal),
    kasa_gun: r.kasa_gun || null,
    veri_sifreli: r.veri_sifreli,
    zaman: r.zaman,
    op_id: r.op_id,
    iptal: Number(r.iptal) === 1 ? 1 : 0,
  };
}

async function kayitSorguTabani(db) {
  const kasaVar = await sutunVar(db, "kasa_hareket", "id");
  if (kasaVar) {
    return (
      "SELECT b.id, b.yaghane_id, b.makine_id, m.ad AS makine_ad, m.tur AS makine_tur, b.tur, b.calisma_saati, " +
      "b.durus_dk, b.kasa_op_id, kh.iptal AS kasa_iptal, kh.gun AS kasa_gun, b.veri_sifreli, b.zaman, b.op_id, b.iptal " +
      "FROM bakim_kayit b " +
      "LEFT JOIN makine m ON m.id = b.makine_id AND m.yaghane_id = b.yaghane_id " +
      "LEFT JOIN kasa_hareket kh ON kh.op_id = b.kasa_op_id AND kh.yaghane_id = b.yaghane_id"
    );
  }
  return (
    "SELECT b.id, b.yaghane_id, b.makine_id, m.ad AS makine_ad, m.tur AS makine_tur, b.tur, b.calisma_saati, " +
    "b.durus_dk, b.kasa_op_id, NULL AS kasa_iptal, NULL AS kasa_gun, b.veri_sifreli, b.zaman, b.op_id, b.iptal " +
    "FROM bakim_kayit b " +
    "LEFT JOIN makine m ON m.id = b.makine_id AND m.yaghane_id = b.yaghane_id"
  );
}

async function opIleBakim(db, op) {
  const taban = await kayitSorguTabani(db);
  return db.prepare(taban + " WHERE b.op_id = ?").bind(op).first();
}

async function bakimBul(db, o, id, Hata) {
  const taban = await kayitSorguTabani(db);
  const r = await db.prepare(taban + " WHERE b.id = ? AND b.yaghane_id = ?").bind(id, o.yaghane_id).first();
  if (!r) {
    throw new Hata(404, "YOK", "Bakım kaydı bulunamadı.");
  }
  return r;
}

async function makineBul(db, o, id, Hata) {
  const r = await db.prepare(
    "SELECT id, yaghane_id, ad, tur, periyot_saat, sayac_baz_saat, sayac_baz_zaman, son_bakim_saat, aktif, surum " +
      "FROM makine WHERE id = ? AND yaghane_id = ?"
  ).bind(id, o.yaghane_id).first();
  if (!r) {
    throw new Hata(404, "YOK", "Makine bulunamadı.");
  }
  return r;
}

async function bakimOturumu(request, env, simdi, yazma, y) {
  const o = await y.oturumGerekli(request, env, simdi);
  y.ofisGerekli(o);
  await gocBakimGerekli(env.DB, y.Hata);
  if (yazma) {
    await bakimAcikGerekli(env.DB, o.yaghane_id, y.Hata);
  }
  return o;
}

async function bakimDurumuGetir(request, env, simdi, y) {
  const o = await bakimOturumu(request, env, simdi, false, y);
  const url = new URL(request.url);
  const limit = sorguSayisi(url, "limit", KAYIT_LIMIT_VARSAYILAN, 1, KAYIT_LIMIT_EN_COK, y.Hata);
  const acik = await bakimAcikMi(env.DB, o.yaghane_id);
  const kasaVar = await sutunVar(env.DB, "kasa_hareket", "id");
  const kasaAcikR = (await sutunVar(env.DB, "yaghane", "kasa_acik"))
    ? await env.DB.prepare("SELECT kasa_acik FROM yaghane WHERE id = ?").bind(o.yaghane_id).first()
    : null;
  const kasaAcik = Boolean(kasaAcikR && Number(kasaAcikR.kasa_acik) === 1);
  const kasaGunu = kasaVar ? y.kasaGunu(o, simdi) : null;
  const { makineler, hatCalismaSaat } = await makineleriHesapla(env.DB, o.yaghane_id, simdi, o.gun_baslangic);
  const taban = await kayitSorguTabani(env.DB);
  const kr = await env.DB.prepare(taban + " WHERE b.yaghane_id = ? ORDER BY b.zaman DESC, b.id DESC LIMIT ?")
    .bind(o.yaghane_id, limit)
    .all();
  return y.json({
    bakim_acik: acik,
    kasa_acik: kasaAcik,
    kasa_gunu: kasaGunu,
    hat_calisma_saat: hatCalismaSaat,
    makineler,
    kayitlar: (kr.results || []).map(kayitSatiri),
  });
}

async function makineEkle(request, env, simdi, y) {
  const o = await bakimOturumu(request, env, simdi, true, y);
  await yonetimGerekli(env.DB, o, y.Hata);
  const veri = await y.govdeOku(request);
  const ad = makineAdiOku(veri.ad, y.Hata);
  const tur = makineTuruOku(veri.tur, y.Hata);
  const periyot = veri.periyot_saat === undefined || veri.periyot_saat === null ? 500 : sayi(veri.periyot_saat, 1, PERIYOT_EN_COK);
  const baz = veri.sayac_baz_saat === undefined || veri.sayac_baz_saat === null ? 0 : sayi(veri.sayac_baz_saat, 0, SAAT_EN_COK);
  const son = veri.son_bakim_saat === undefined || veri.son_bakim_saat === null ? 0 : sayi(veri.son_bakim_saat, 0, SAAT_EN_COK);
  if (periyot === null || baz === null || son === null) {
    throw new y.Hata(400, "GECERSIZ_ISTEK", "Periyot ve saat değerleri geçerli sayı olmalı.");
  }
  if (son > baz) {
    throw new y.Hata(400, "GECERSIZ_ISTEK", "Son bakım saati güncel saatten büyük olamaz.");
  }
  const r = await env.DB.prepare(
    "INSERT INTO makine (yaghane_id, ad, tur, periyot_saat, sayac_baz_saat, sayac_baz_zaman, son_bakim_saat, aktif, surum) " +
      "VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1)"
  ).bind(o.yaghane_id, ad, tur, periyot, baz, simdi, son).run();
  await veriSurumArtir(env.DB, o.yaghane_id);
  const yeni = await makineBul(env.DB, o, Number(r.meta.last_row_id), y.Hata);
  const { makineler } = await makineleriHesapla(env.DB, o.yaghane_id, simdi, o.gun_baslangic);
  return y.json({ makine: makineler.find((x) => x.id === yeni.id) }, 201);
}

async function makineDuzenle(request, env, simdi, id, y) {
  const o = await bakimOturumu(request, env, simdi, true, y);
  await yonetimGerekli(env.DB, o, y.Hata);
  const veri = await y.govdeOku(request);
  const surum = typeof veri.surum === "number" ? tamSayi(veri.surum, 1, Number.MAX_SAFE_INTEGER) : null;
  if (surum === null) {
    throw new y.Hata(400, "GECERSIZ_ISTEK", "Sürüm geçersiz.");
  }
  const m = await makineBul(env.DB, o, id, y.Hata);
  const ad = veri.ad === undefined ? m.ad : makineAdiOku(veri.ad, y.Hata);
  const tur = veri.tur === undefined ? m.tur : makineTuruOku(veri.tur, y.Hata);
  const periyot = veri.periyot_saat === undefined ? Number(m.periyot_saat) : sayi(veri.periyot_saat, 1, PERIYOT_EN_COK);
  const son = veri.son_bakim_saat === undefined ? Number(m.son_bakim_saat) : sayi(veri.son_bakim_saat, 0, SAAT_EN_COK);
  const aktif = veri.aktif === undefined ? Number(m.aktif) : ikiliOku(veri.aktif);
  if (periyot === null || son === null || aktif === null) {
    throw new y.Hata(400, "GECERSIZ_ISTEK", "Makine ayarları geçersiz.");
  }
  const r = await env.DB.prepare(
    "UPDATE makine SET ad = ?, tur = ?, periyot_saat = ?, son_bakim_saat = ?, aktif = ?, surum = surum + 1 " +
      "WHERE id = ? AND yaghane_id = ? AND surum = ?"
  ).bind(ad, tur, periyot, son, aktif, id, o.yaghane_id, surum).run();
  if (r.meta.changes !== 1) {
    throw new y.Hata(409, "CAKISMA", "Makine bilgisi bu arada değişti; sayfayı yenileyin.");
  }
  await veriSurumArtir(env.DB, o.yaghane_id);
  const { makineler } = await makineleriHesapla(env.DB, o.yaghane_id, simdi, o.gun_baslangic);
  return y.json({ makine: makineler.find((x) => x.id === id) });
}

async function sayacDuzelt(request, env, simdi, id, y) {
  const o = await bakimOturumu(request, env, simdi, true, y);
  const veri = await y.govdeOku(request);
  const surum = typeof veri.surum === "number" ? tamSayi(veri.surum, 1, Number.MAX_SAFE_INTEGER) : null;
  const guncelSaat = sayi(veri.guncel_saat, 0, SAAT_EN_COK);
  if (surum === null || guncelSaat === null) {
    throw new y.Hata(400, "GECERSIZ_ISTEK", "Geçerli saat ve sürüm gerekli.");
  }
  await makineBul(env.DB, o, id, y.Hata);
  const r = await env.DB.prepare(
    "UPDATE makine SET sayac_baz_saat = ?, sayac_baz_zaman = ?, surum = surum + 1 " +
      "WHERE id = ? AND yaghane_id = ? AND surum = ?"
  ).bind(guncelSaat, simdi, id, o.yaghane_id, surum).run();
  if (r.meta.changes !== 1) {
    throw new y.Hata(409, "CAKISMA", "Sayaç bu arada başka yerden güncellendi; yenileyin.");
  }
  await veriSurumArtir(env.DB, o.yaghane_id);
  const { makineler } = await makineleriHesapla(env.DB, o.yaghane_id, simdi, o.gun_baslangic);
  return y.json({ makine: makineler.find((x) => x.id === id) });
}

async function kayitEkle(request, env, simdi, ctx, y) {
  const o = await bakimOturumu(request, env, simdi, true, y);
  const veri = await y.govdeOku(request);
  anahtarIziDenetle(request, o, veri, y.Hata);
  const op = opOku(veri.op_id, y.Hata);
  const makineId = typeof veri.makine_id === "number" ? tamSayi(veri.makine_id, 1, Number.MAX_SAFE_INTEGER) : null;
  if (makineId === null) {
    throw new y.Hata(400, "GECERSIZ_ISTEK", "Makine seçin.");
  }
  const tur = bakimTuruOku(veri.tur, y.Hata);
  const durus = veri.durus_dk === undefined || veri.durus_dk === null ? 0 : tamSayi(veri.durus_dk, 0, DURUS_EN_COK);
  if (durus === null) {
    throw new y.Hata(400, "GECERSIZ_ISTEK", "Duruş dakikası 0 ile 100.000 arasında tam sayı olmalı.");
  }
  const sifreli = veriOku(veri.veri_sifreli, y.Hata);

  const once = await opIleBakim(env.DB, op);
  if (once) {
    tekrarDenetle(once, o, y.Hata);
    const { makineler } = await makineleriHesapla(env.DB, o.yaghane_id, simdi, o.gun_baslangic);
    return y.json({ kayit: kayitSatiri(once), makine: makineler.find((x) => x.id === once.makine_id) || null, tekrar: true });
  }

  let kasa = null;
  if (veri.kasa !== undefined && veri.kasa !== null) {
    if (typeof veri.kasa !== "object" || Array.isArray(veri.kasa)) {
      throw new y.Hata(400, "GECERSIZ_ISTEK", "Kasa bilgisi geçersiz.");
    }
    await y.kasaAcikGerekli(env.DB, o.yaghane_id);
    await y.gocKasaGerekli(env.DB);
    const kasaOp = opOku(veri.kasa.op_id, y.Hata);
    if (kasaOp === op) {
      throw new y.Hata(400, "GECERSIZ_ISTEK", "Bakım ve kasa işlem kimliği farklı olmalı.");
    }
    const kasaSifreli = veriOku(veri.kasa.veri_sifreli, y.Hata);
    await y.kasaOplariBos(env.DB, [{ op: kasaOp }]);
    const bugun = y.kasaGunu(o, simdi);
    const kapanis = await y.kapanisBul(env.DB, o, bugun);
    if (kapanis && veri.kapali_onay !== true) {
      throw new y.Hata(409, "KAPANIS_VAR", "Bugün kasa kapatılmış; kasaya masraf yazmak onay ister.", { surum: Number(kapanis.surum) });
    }
    kasa = { op: kasaOp, sifreli: kasaSifreli, gun: bugun };
  }

  const mHam = await makineBul(env.DB, o, makineId, y.Hata);
  if (Number(mHam.aktif) !== 1) {
    throw new y.Hata(409, "CAKISMA", "Pasif makineye yeni bakım kaydı açılamaz.");
  }
  const { makineler: oncekiler } = await makineleriHesapla(env.DB, o.yaghane_id, simdi, o.gun_baslangic);
  const mHesap = oncekiler.find((x) => x.id === makineId);
  const calismaSaati = mHesap ? mHesap.guncel_saat : Number(mHam.sayac_baz_saat) || 0;

  const sorgular = [
    env.DB.prepare(
      "INSERT INTO bakim_kayit (yaghane_id, makine_id, tur, calisma_saati, durus_dk, kasa_op_id, veri_sifreli, zaman, op_id, iptal) " +
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)"
    ).bind(o.yaghane_id, makineId, tur, calismaSaati, durus, kasa ? kasa.op : null, sifreli, simdi, op),
  ];
  if (tur === "PERIYODIK") {
    sorgular.push(
      env.DB.prepare("UPDATE makine SET son_bakim_saat = ?, surum = surum + 1 WHERE id = ? AND yaghane_id = ?")
        .bind(calismaSaati, makineId, o.yaghane_id)
    );
  }
  if (kasa) {
    sorgular.push(
      env.DB.prepare(
        "INSERT INTO kasa_hareket (yaghane_id, zaman, gun, veri_sifreli, kaynak, cari_id, kullanici_id, iptal, surum, op_id) " +
          "VALUES (?, ?, ?, ?, 'MASRAF', NULL, ?, 0, 1, ?)"
      ).bind(o.yaghane_id, simdi, kasa.gun, kasa.sifreli, o.kullanici_id, kasa.op)
    );
  }
  const olayVar = await y.gocOlayVar(env.DB);
  const arizaOlayi = tur === "ARIZA" && olayVar;
  if (arizaOlayi) {
    sorgular.push(
      await olayEkleSorgusu(env.DB, o, {
        simdi,
        kod: "ARIZA_KAYDI",
        kasa_id: makineId,
        eski: durus > 0 ? durus : null,
        yeni: calismaSaati,
      })
    );
  }
  const surumSorgu = await veriSurumSorgusu(env.DB, o.yaghane_id);
  if (surumSorgu) {
    sorgular.push(surumSorgu);
  }
  try {
    await env.DB.batch(sorgular);
  } catch (e) {
    if (!kisitHatasi(e)) {
      throw e;
    }
    const yarisan = await opIleBakim(env.DB, op);
    if (yarisan) {
      tekrarDenetle(yarisan, o, y.Hata);
      const { makineler } = await makineleriHesapla(env.DB, o.yaghane_id, simdi, o.gun_baslangic);
      return y.json({ kayit: kayitSatiri(yarisan), makine: makineler.find((x) => x.id === yarisan.makine_id) || null, tekrar: true });
    }
    throw new y.Hata(409, "CAKISMA", "Bu kasa satırı daha önce yazılmış; işlem uygulanmadı.");
  }
  if (arizaOlayi) {
    y.patronIteleGuvenli(env, ctx, o.yaghane_id, simdi, "ARIZA_KAYDI");
  }
  const yeni = await opIleBakim(env.DB, op);
  const { makineler } = await makineleriHesapla(env.DB, o.yaghane_id, simdi, o.gun_baslangic);
  return y.json({ kayit: kayitSatiri(yeni), makine: makineler.find((x) => x.id === makineId) || null }, 201);
}

async function kayitIptal(request, env, simdi, ctx, id, y) {
  const o = await bakimOturumu(request, env, simdi, true, y);
  const veri = await y.govdeOku(request);
  anahtarIziDenetle(request, o, veri, y.Hata);
  const sifreli = veriOku(veri.veri_sifreli, y.Hata);
  const kayit = await bakimBul(env.DB, o, id, y.Hata);
  if (Number(kayit.iptal) === 1) {
    throw new y.Hata(409, "IPTAL_EDILMIS", "Bu bakım kaydı zaten iptal edilmiş.");
  }

  let kasaSatir = null;
  let kasaSifreli = null;
  if (kayit.kasa_op_id && (await sutunVar(env.DB, "kasa_hareket", "id"))) {
    kasaSatir = await env.DB.prepare(
      "SELECT id, gun, iptal FROM kasa_hareket WHERE op_id = ? AND yaghane_id = ? AND iptal = 0"
    ).bind(kayit.kasa_op_id, o.yaghane_id).first();
    if (kasaSatir) {
      await y.kasaAcikGerekli(env.DB, o.yaghane_id);
      kasaSifreli = veriOku(veri.kasa_veri_sifreli, y.Hata);
      const kapanis = await y.kapanisBul(env.DB, o, kasaSatir.gun);
      if (kapanis && veri.kapali_onay !== true) {
        throw new y.Hata(409, "KAPANIS_VAR", "Kasa günü kapatılmış; iptal için onay gerekli.", { surum: Number(kapanis.surum) });
      }
    }
  }

  const sorgular = [
    env.DB.prepare("UPDATE bakim_kayit SET iptal = 1, veri_sifreli = ? WHERE id = ? AND yaghane_id = ? AND iptal = 0")
      .bind(sifreli, id, o.yaghane_id),
  ];
  if (kayit.tur === "PERIYODIK") {
    sorgular.push(
      env.DB.prepare(
        "UPDATE makine SET son_bakim_saat = COALESCE((" +
          "SELECT MAX(calisma_saati) FROM bakim_kayit " +
          "WHERE yaghane_id = ? AND makine_id = ? AND tur = 'PERIYODIK' AND iptal = 0 AND id != ?" +
          "), 0), surum = surum + 1 " +
          "WHERE id = ? AND yaghane_id = ? AND ABS(son_bakim_saat - ?) < 0.01"
      ).bind(o.yaghane_id, kayit.makine_id, id, kayit.makine_id, o.yaghane_id, kayit.calisma_saati)
    );
  }
  const olayVar = await y.gocOlayVar(env.DB);
  let kasaSilindi = false;
  if (kasaSatir) {
    if (olayVar) {
      if (await gocIzVar(env.DB)) {
        const kim = olayKimlik(o);
        sorgular.push(
          env.DB.prepare(
            "INSERT INTO olay (yaghane_id, zaman, kod, kasa_id, kullanici_id, destek, islem, cihaz_id, personel_id) " +
              "SELECT yaghane_id, ?, 'KASA_SILINDI', id, ?, 0, ?, ?, ? FROM kasa_hareket WHERE id = ? AND yaghane_id = ? AND iptal = 0"
          ).bind(simdi, kim.kullanici_id, islemEtiketi(null, kim.nobetsiz), kim.cihaz_id, kim.personel_id, kasaSatir.id, o.yaghane_id)
        );
      } else {
        sorgular.push(
          env.DB.prepare(
            "INSERT INTO olay (yaghane_id, zaman, kod, kasa_id, kullanici_id) " +
              "SELECT yaghane_id, ?, 'KASA_SILINDI', id, ? FROM kasa_hareket WHERE id = ? AND yaghane_id = ? AND iptal = 0"
          ).bind(simdi, o.kullanici_id, kasaSatir.id, o.yaghane_id)
        );
      }
      kasaSilindi = true;
    }
    sorgular.push(
      env.DB.prepare("UPDATE kasa_hareket SET iptal = 1, veri_sifreli = ?, surum = surum + 1 WHERE id = ? AND yaghane_id = ? AND iptal = 0")
        .bind(kasaSifreli, kasaSatir.id, o.yaghane_id)
    );
  }
  const surumSorgu = await veriSurumSorgusu(env.DB, o.yaghane_id);
  if (surumSorgu) {
    sorgular.push(surumSorgu);
  }
  await env.DB.batch(sorgular);
  if (kasaSilindi) {
    y.patronIteleGuvenli(env, ctx, o.yaghane_id, simdi, "KASA_SILINDI");
  }
  const guncel = await bakimBul(env.DB, o, id, y.Hata);
  const { makineler } = await makineleriHesapla(env.DB, o.yaghane_id, simdi, o.gun_baslangic);
  return y.json({ kayit: kayitSatiri(guncel), makine: makineler.find((x) => x.id === kayit.makine_id) || null });
}

/** /api/yaghane/bakim* isteklerini yönetir; eşleşmezse null döner. */
export async function bakimIstegi(yol, yontem, request, env, simdi, ctx, y) {
  if (yol === "/api/yaghane/bakim" && yontem === "GET") {
    return await bakimDurumuGetir(request, env, simdi, y);
  }
  if (yol === "/api/yaghane/bakim/makine" && yontem === "POST") {
    return await makineEkle(request, env, simdi, y);
  }
  const makineId = /^\/api\/yaghane\/bakim\/makine\/([0-9]{1,12})$/.exec(yol);
  if (makineId && yontem === "PUT") {
    return await makineDuzenle(request, env, simdi, Number(makineId[1]), y);
  }
  const sayac = /^\/api\/yaghane\/bakim\/makine\/([0-9]{1,12})\/sayac$/.exec(yol);
  if (sayac && yontem === "POST") {
    return await sayacDuzelt(request, env, simdi, Number(sayac[1]), y);
  }
  if (yol === "/api/yaghane/bakim/kayit" && yontem === "POST") {
    return await kayitEkle(request, env, simdi, ctx, y);
  }
  const iptal = /^\/api\/yaghane\/bakim\/kayit\/([0-9]{1,12})\/iptal$/.exec(yol);
  if (iptal && yontem === "POST") {
    return await kayitIptal(request, env, simdi, ctx, Number(iptal[1]), y);
  }
  return null;
}
