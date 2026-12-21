// YD18 (D6) — Cloudflare ücretsiz plan kota ölçümü ve D1 sınır koruması.
// - Günlük (UTC) istek sayısı + D1 meta.rows_read / meta.rows_written toplamları Worker belleğinde birikir.
// - Her isteğe ayrı yazma eklenmez: en çok dakikada bir kota_sayac tablosuna tek satır toplu UPSERT yazılır.
// - %70 eşiğinde L-200 ve bildirim, %90 eşiğinde ikinci ACİL bildirim (her eşik günde en çok bir kez).
// - D1 günlük satır okuma/yazma sınır hatasında (L-201 / L-202) saatte en çok bir kez ACİL bildirim tetiklenir.
// Kişisel veri yoktur; kota_sayac global tablodur.
import { d1SinirHatasiKodu, kodBilgisi } from "./hataKodlari.mjs";
import { DAKIKA, SAAT, utcGunu } from "./zaman.mjs";

export const KOTA_SINIR_ISTEK = 100000;
export const KOTA_SINIR_OKUMA = 5000000;
export const KOTA_SINIR_YAZMA = 100000;
export const KOTA_YAZMA_ARALIK_MS = DAKIKA;
export const D1_ACIL_ARALIK_MS = SAAT;
export const ESIK_70 = 0.7;
export const ESIK_90 = 0.9;

const dbDurumlari = new WeakMap();
const dbSarmallari = new WeakMap();
const sayacDurumlari = new WeakMap();
let bildirimKancasi = null;

/** D4 (Telegram) kota ve D1 sınır uyarıları için bildirim kancasını bağlar. */
export function kotaBildirimBagla(fn) {
  bildirimKancasi = typeof fn === "function" ? fn : null;
}

function durumAl(rawDb) {
  let d = dbDurumlari.get(rawDb);
  if (!d) {
    d = {
      gun: "",
      istek: 0,
      rows_read: 0,
      rows_written: 0,
      sonYazma: 0,
      sonD1Acil: 0,
      yaziyor: false,
    };
    dbDurumlari.set(rawDb, d);
  }
  return d;
}

/** Testler için belirli bir DB'nin bellek sayaçlarını sıfırlar. */
export function kotaDurumSifirla(rawDb) {
  if (rawDb) {
    dbDurumlari.delete(rawDb);
    dbSarmallari.delete(rawDb);
    sayacDurumlari.delete(rawDb);
  }
}

function sayacDurumAl(rawDb) {
  let d = sayacDurumlari.get(rawDb);
  if (!d) {
    d = { gun: "", bekleyen: 0, sonYazma: 0, yaziyor: false };
    sayacDurumlari.set(rawDb, d);
  }
  return d;
}

/**
 * YD18 (D6b) — Mevcut sayac tablosu için bellek biriktirmeli yazıcı.
 * İlk istekte hemen yazar (testler ve soğuk başlangıç için istek_bugun > 0 korunur);
 * sonrasında en çok dakikada bir tek toplu UPSERT ile yazar (D1 yazma kotasını yarıya indirir).
 */
export function sayacIstekArtir(rawDb, ctx, simdi) {
  if (!rawDb) {
    return null;
  }
  const ham = rawDb._hamDb || rawDb;
  const d = sayacDurumAl(ham);
  const gun = utcGunu(simdi);
  const yazilacak = [];
  if (d.gun && d.gun !== gun && d.bekleyen > 0) {
    yazilacak.push({ gun: d.gun, n: d.bekleyen });
    d.bekleyen = 0;
  }
  d.gun = gun;
  d.bekleyen += 1;
  const ilkIstek = d.sonYazma === 0;
  const sureDoldu = d.sonYazma > 0 && simdi - d.sonYazma >= KOTA_YAZMA_ARALIK_MS;
  if ((ilkIstek || sureDoldu) && !d.yaziyor) {
    yazilacak.push({ gun: d.gun, n: d.bekleyen });
    d.bekleyen = 0;
    d.sonYazma = simdi;
  }
  if (yazilacak.length === 0) {
    return null;
  }
  d.yaziyor = true;
  const is = (async () => {
    try {
      for (const p of yazilacak) {
        await ham
          .prepare("INSERT INTO sayac (gun, n) VALUES (?, ?) ON CONFLICT(gun) DO UPDATE SET n = n + excluded.n")
          .bind(p.gun, p.n)
          .run()
          .catch(() => null);
      }
    } finally {
      d.yaziyor = false;
    }
  })();
  if (ctx && typeof ctx.waitUntil === "function") {
    ctx.waitUntil(is);
  }
  return is;
}

/** Henüz sayac tablosuna yazılmamış bellek içi bugünkü istek artışı. */
export function sayacBekleyen(rawDb, simdi) {
  if (!rawDb) {
    return 0;
  }
  const ham = rawDb._hamDb || rawDb;
  const d = sayacDurumlari.get(ham);
  if (!d || d.gun !== utcGunu(simdi)) {
    return 0;
  }
  return d.bekleyen;
}

/** Testler için mevcut bellek tamponunun anlık kopyası. */
export function kotaBellekDurumu(rawDb) {
  const d = rawDb ? dbDurumlari.get(rawDb) : null;
  if (!d) {
    return { gun: "", istek: 0, rows_read: 0, rows_written: 0, sonYazma: 0, sonD1Acil: 0 };
  }
  return {
    gun: d.gun,
    istek: d.istek,
    rows_read: d.rows_read,
    rows_written: d.rows_written,
    sonYazma: d.sonYazma,
    sonD1Acil: d.sonD1Acil,
  };
}

function metaTopla(d, sonuc) {
  if (!d || !sonuc || typeof sonuc !== "object") {
    return;
  }
  const meta = sonuc.meta;
  if (!meta || typeof meta !== "object") {
    return;
  }
  const okunan = Number(meta.rows_read);
  if (Number.isFinite(okunan) && okunan > 0) {
    d.rows_read += okunan;
  }
  const yazilan = Number(meta.rows_written);
  if (Number.isFinite(yazilan) && yazilan > 0) {
    d.rows_written += yazilan;
  }
}

function ifadeSar(stmt, d) {
  return {
    _ham: stmt,
    bind(...args) {
      return ifadeSar(stmt.bind(...args), d);
    },
    async first(col) {
      if (col === undefined && typeof stmt.all === "function") {
        const r = await stmt.all();
        metaTopla(d, r);
        const satirlar = r && Array.isArray(r.results) ? r.results : [];
        return satirlar.length > 0 ? satirlar[0] : null;
      }
      return stmt.first(col);
    },
    async all() {
      const r = await stmt.all();
      metaTopla(d, r);
      return r;
    },
    async run() {
      const r = await stmt.run();
      metaTopla(d, r);
      return r;
    },
  };
}

/**
 * D1 bağlamını tek kez sarar (aynı rawDb için aynı nesne döner, sema.mjs WeakMap önbelleği korunur).
 * Çalışma zamanında rawDb.prepare override edilirse (ör. K10b ölçüm testi) yeni prepare'ı çağırır.
 */
export function kotaDbSar(rawDb) {
  if (!rawDb || typeof rawDb.prepare !== "function") {
    return rawDb;
  }
  let sarili = dbSarmallari.get(rawDb);
  if (sarili) {
    return sarili;
  }
  const d = durumAl(rawDb);
  sarili = {
    _hamDb: rawDb,
    prepare(sql) {
      return ifadeSar(rawDb.prepare(sql), d);
    },
    async batch(stmts) {
      const hamlar = Array.isArray(stmts) ? stmts.map((s) => (s && s._ham ? s._ham : s)) : stmts;
      const sonuclar = await rawDb.batch(hamlar);
      if (Array.isArray(sonuclar)) {
        for (const r of sonuclar) {
          metaTopla(d, r);
        }
      }
      return sonuclar;
    },
    exec(sql) {
      return rawDb.exec(sql);
    },
  };
  dbSarmallari.set(rawDb, sarili);
  return sarili;
}

/** İstek sayacını bellekte artırır; gün değiştiyse önceki günü boşaltmak üzere yeni güne geçer. */
export function kotaIstekArtir(rawDb, simdi) {
  if (!rawDb) {
    return null;
  }
  const d = durumAl(rawDb);
  const gun = utcGunu(simdi);
  let onceki = null;
  if (d.gun && d.gun !== gun && (d.istek > 0 || d.rows_read > 0 || d.rows_written > 0)) {
    onceki = { gun: d.gun, istek: d.istek, rows_read: d.rows_read, rows_written: d.rows_written };
    d.istek = 0;
    d.rows_read = 0;
    d.rows_written = 0;
  }
  d.gun = gun;
  d.istek += 1;
  if (d.sonYazma === 0) {
    d.sonYazma = simdi;
  }
  return onceki;
}

/** Bir günün kota oranlarını (0..∞) ve en yüksek metriği hesaplar. Saf. */
export function kotaOranlari(satir) {
  const istek = Number(satir && satir.istek) || 0;
  const rowsRead = Number(satir && satir.rows_read) || 0;
  const rowsWritten = Number(satir && satir.rows_written) || 0;
  const rIstek = istek / KOTA_SINIR_ISTEK;
  const rOkuma = rowsRead / KOTA_SINIR_OKUMA;
  const rYazma = rowsWritten / KOTA_SINIR_YAZMA;
  const kalemler = [
    { ad: "istek", etiket: "Günlük istek", deger: istek, sinir: KOTA_SINIR_ISTEK, oran: rIstek },
    { ad: "rows_read", etiket: "D1 satır okuma", deger: rowsRead, sinir: KOTA_SINIR_OKUMA, oran: rOkuma },
    { ad: "rows_written", etiket: "D1 satır yazma", deger: rowsWritten, sinir: KOTA_SINIR_YAZMA, oran: rYazma },
  ];
  let enYuksek = kalemler[0];
  for (const k of kalemler) {
    if (k.oran > enYuksek.oran) {
      enYuksek = k;
    }
  }
  return {
    istek: Math.round(rIstek * 1000) / 10,
    rows_read: Math.round(rOkuma * 1000) / 10,
    rows_written: Math.round(rYazma * 1000) / 10,
    enYuksek,
    kalemler,
  };
}

async function satirYazVeDenetle(rawDb, env, simdi, parca, kanca) {
  if (!parca || (parca.istek === 0 && parca.rows_read === 0 && parca.rows_written === 0)) {
    return null;
  }
  try {
    await rawDb
      .prepare(
        "INSERT INTO kota_sayac (gun, istek, rows_read, rows_written) VALUES (?, ?, ?, ?) " +
          "ON CONFLICT(gun) DO UPDATE SET " +
          "istek = istek + excluded.istek, " +
          "rows_read = rows_read + excluded.rows_read, " +
          "rows_written = rows_written + excluded.rows_written"
      )
      .bind(parca.gun, parca.istek, parca.rows_read, parca.rows_written)
      .run();
  } catch {
    // Göç (goc-destek-talep.sql) uygulanmamışsa ya da D1 yazma sınırı dolduysa sessizce geç.
    return null;
  }
  const toplam = await rawDb
    .prepare("SELECT gun, istek, rows_read, rows_written, uyari_70, uyari_90 FROM kota_sayac WHERE gun = ?")
    .bind(parca.gun)
    .first()
    .catch(() => null);
  if (!toplam) {
    return null;
  }
  const oranlar = kotaOranlari(toplam);
  const bildir = kanca || bildirimKancasi;
  const tetiklenen = [];
  if (oranlar.enYuksek.oran >= ESIK_70 && Number(toplam.uyari_70) === 0) {
    const r70 = await rawDb
      .prepare("UPDATE kota_sayac SET uyari_70 = 1 WHERE gun = ? AND uyari_70 = 0")
      .bind(parca.gun)
      .run()
      .catch(() => null);
    if (Number(r70 && r70.meta && r70.meta.changes) === 1) {
      tetiklenen.push(70);
      if (bildir) {
        await bildir({
          tur: "kota_esik",
          esik: 70,
          acil: false,
          kod: "L-200",
          gun: parca.gun,
          metrik: oranlar.enYuksek,
          toplam,
          env,
          simdi,
        }).catch(() => null);
      }
    }
  }
  if (oranlar.enYuksek.oran >= ESIK_90 && Number(toplam.uyari_90) === 0) {
    const r90 = await rawDb
      .prepare("UPDATE kota_sayac SET uyari_90 = 1 WHERE gun = ? AND uyari_90 = 0")
      .bind(parca.gun)
      .run()
      .catch(() => null);
    if (Number(r90 && r90.meta && r90.meta.changes) === 1) {
      tetiklenen.push(90);
      if (bildir) {
        await bildir({
          tur: "kota_esik",
          esik: 90,
          acil: true,
          kod: "L-200",
          gun: parca.gun,
          metrik: oranlar.enYuksek,
          toplam,
          env,
          simdi,
        }).catch(() => null);
      }
    }
  }
  return { toplam, oranlar, tetiklenen };
}

/**
 * Bellekte biriken kota sayaçlarını en çok dakikada bir kota_sayac tablosuna yazar.
 * secenek.zorla = true ile beklemeden yazılır (testler ve gün geçişi için).
 */
export function kotaBosaltPlanla(rawDb, env, ctx, simdi, oncekiGunParca = null, secenek = {}) {
  if (!rawDb) {
    return null;
  }
  const d = durumAl(rawDb);
  const zorla = Boolean(secenek && secenek.zorla);
  const sureDoldu = d.sonYazma > 0 && simdi - d.sonYazma >= KOTA_YAZMA_ARALIK_MS;
  const guncelVar = d.gun && (d.istek > 0 || d.rows_read > 0 || d.rows_written > 0);
  const yazilacak = [];
  if (oncekiGunParca) {
    yazilacak.push(oncekiGunParca);
  }
  if (guncelVar && (zorla || sureDoldu) && !d.yaziyor) {
    yazilacak.push({ gun: d.gun, istek: d.istek, rows_read: d.rows_read, rows_written: d.rows_written });
    d.istek = 0;
    d.rows_read = 0;
    d.rows_written = 0;
    d.sonYazma = simdi;
  }
  if (yazilacak.length === 0) {
    return null;
  }
  d.yaziyor = true;
  const is = (async () => {
    let son = null;
    try {
      for (const p of yazilacak) {
        son = await satirYazVeDenetle(rawDb, env, simdi, p, secenek.bildir);
      }
    } finally {
      d.yaziyor = false;
    }
    return son;
  })();
  if (ctx && typeof ctx.waitUntil === "function") {
    ctx.waitUntil(is);
  }
  return is;
}

/**
 * D1 günlük satır okuma/yazma sınırı hatasını yakalar (L-201 / L-202).
 * Eşleşirse saatte en çok 1 kez ACİL bildirim tetikler ve { durum, govde } döner; değilse null.
 */
export function d1SinirYakala(err, rawDb, env, ctx, simdi, kanca) {
  const kod = d1SinirHatasiKodu(err);
  if (!kod) {
    return null;
  }
  const d = rawDb ? durumAl(rawDb) : null;
  const bildir = kanca || bildirimKancasi;
  const acilGonder = !d || d.sonD1Acil === 0 || simdi - d.sonD1Acil >= D1_ACIL_ARALIK_MS;
  if (acilGonder) {
    if (d) {
      d.sonD1Acil = simdi;
    }
    if (bildir) {
      const is = Promise.resolve()
        .then(() =>
          bildir({
            tur: "d1_sinir",
            acil: true,
            kod,
            env,
            simdi,
          })
        )
        .catch(() => null);
      if (ctx && typeof ctx.waitUntil === "function") {
        ctx.waitUntil(is);
      }
    }
  }
  const bilgi = kodBilgisi(kod);
  return {
    durum: 503,
    govde: {
      hata: kod === "L-201" ? "D1_OKUMA_SINIRI" : "D1_YAZMA_SINIRI",
      kod,
      mesaj: bilgi ? bilgi.mesaj : "Veritabanı günlük sınırına ulaşıldı (" + kod + ").",
    },
  };
}

/**
 * Konsol için bugünkü kullanım + son 7 gün özeti. Göç (kota_sayac) yoksa null döner.
 * Bellekte henüz yazılmamış artışı da bugüne ekler. Sayım yaklaşık (çoklu Worker örneği).
 */
export async function kotaOzetiOku(rawDb, simdi) {
  if (!rawDb) {
    return null;
  }
  const bugun = utcGunu(simdi);
  let satirlar;
  try {
    const r = await rawDb
      .prepare("SELECT gun, istek, rows_read, rows_written, uyari_70, uyari_90 FROM kota_sayac ORDER BY gun DESC LIMIT 7")
      .all();
    satirlar = r && Array.isArray(r.results) ? r.results : [];
  } catch {
    return null;
  }
  const bellek = kotaBellekDurumu(rawDb);
  const harita = new Map();
  for (const s of satirlar) {
    harita.set(s.gun, {
      gun: s.gun,
      istek: Number(s.istek) || 0,
      rows_read: Number(s.rows_read) || 0,
      rows_written: Number(s.rows_written) || 0,
    });
  }
  const bugunSatir = harita.get(bugun) || { gun: bugun, istek: 0, rows_read: 0, rows_written: 0 };
  if (bellek.gun === bugun) {
    bugunSatir.istek += bellek.istek;
    bugunSatir.rows_read += bellek.rows_read;
    bugunSatir.rows_written += bellek.rows_written;
  }
  harita.set(bugun, bugunSatir);
  const son7 = [...harita.values()].sort((a, b) => (a.gun < b.gun ? 1 : -1)).slice(0, 7);
  const oranlar = kotaOranlari(bugunSatir);
  return {
    yaklasik: true,
    not: "Yaklaşık değerdir (birden çok Worker örneği yüzünden).",
    sinirlar: {
      istek: KOTA_SINIR_ISTEK,
      rows_read: KOTA_SINIR_OKUMA,
      rows_written: KOTA_SINIR_YAZMA,
    },
    bugun: {
      ...bugunSatir,
      yuzde: {
        istek: oranlar.istek,
        rows_read: oranlar.rows_read,
        rows_written: oranlar.rows_written,
      },
    },
    son_7_gun: son7,
  };
}
