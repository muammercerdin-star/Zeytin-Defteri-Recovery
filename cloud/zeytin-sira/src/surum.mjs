// YD18.1 (S1) — Fabrika veri_surum / ozet_surum artırma ve /gun ETag / If-None-Match yardımcıları.
// Göç hazır işareti (goc_durum: 'sorgu_yuku_hazir') yoksa hiçbir sorgu çalıştırılmaz, sistem eski yolda çalışır.
import { gocSorguYukuHazir } from "./sema.mjs";

/** Atomik db.batch içine eklenecek veri_surum artırma sorgusu; göç hazır değilse null. */
export async function veriSurumSorgusu(db, yaghaneId) {
  if (!db || !yaghaneId || !(await gocSorguYukuHazir(db))) {
    return null;
  }
  return db.prepare("UPDATE yaghane SET veri_surum = veri_surum + 1 WHERE id = ?").bind(yaghaneId);
}

/** Tekil yazma işlemlerinden sonra veri_surum'u 1 artırır; göç hazır değilse sessizce geçer. */
export async function veriSurumArtir(db, yaghaneId) {
  const s = await veriSurumSorgusu(db, yaghaneId);
  if (s) {
    await s.run();
  }
}

/** Hem veri_surum hem ozet_surum'u birlikte artıran sorgu (geçmiş gün veya özet onarımı); hazır değilse null. */
export async function ozetSurumSorgusu(db, yaghaneId) {
  if (!db || !yaghaneId || !(await gocSorguYukuHazir(db))) {
    return null;
  }
  return db.prepare("UPDATE yaghane SET veri_surum = veri_surum + 1, ozet_surum = ozet_surum + 1 WHERE id = ?").bind(yaghaneId);
}

/** Tekil çağrıda hem veri_surum hem ozet_surum'u 1 artırır. */
export async function ozetSurumArtir(db, yaghaneId) {
  const s = await ozetSurumSorgusu(db, yaghaneId);
  if (s) {
    await s.run();
  }
}

/** Birden çok fabrika (veya null = tüm fabrikalar) için veri_surum artırır (cron temizlik / SMS zaman aşımı). */
export async function topluVeriSurumArtir(db, yaghaneIdler = null) {
  if (!db || !(await gocSorguYukuHazir(db))) {
    return;
  }
  if (!yaghaneIdler) {
    await db.prepare("UPDATE yaghane SET veri_surum = veri_surum + 1").run();
    return;
  }
  const benzersiz = [...new Set(yaghaneIdler.map((x) => Number(x)).filter((x) => Number.isInteger(x) && x > 0))];
  if (benzersiz.length === 0) {
    return;
  }
  const yerler = benzersiz.map(() => "?").join(", ");
  await db.prepare("UPDATE yaghane SET veri_surum = veri_surum + 1 WHERE id IN (" + yerler + ")").bind(...benzersiz).run();
}

/** Oturum rolü ve cihaz/nöbet ayrımı: farklı rollerin /gun cevapları aynı ETag'i paylaşmaz. */
function oturumEtagAnahtari(o) {
  const parcalar = [
    o.rol || "",
    o.patron ? "p1" : "p0",
    o.destek ? "d1" : "d0",
    o.cihaz_id ? "c" + o.cihaz_id + (o.cihaz_rol || "") + (o.cihaz_ortak ? "o1" : "o0") : "c0",
    o.nobet && o.nobet.id ? "n" + o.nobet.id : "n0",
  ];
  if (o.cihaz_rol === "havuz") {
    parcalar.push(o.cihaz_anahtarli ? "h1a" : "h1");
  }
  return parcalar.join(".");
}

/** /api/yaghane/gun zayıf ETag değeri: veri_surum + yağhane günü + oturum profili + web_surum. */
export function gunEtagHesapla(o, gun, webSurum) {
  const surum = Number(o && o.veri_surum) || 1;
  const ws = webSurum || "-";
  return 'W/"v' + surum + "-" + gun + "-" + oturumEtagAnahtari(o) + "-" + ws + '"';
}

/** İstemcinin If-None-Match başlığı hesaplanan ETag ile eşleşiyor mu (RFC 9110 zayıf eşleşme). */
export function etagEslesirMi(ifNoneMatch, etag) {
  if (!ifNoneMatch || !etag) {
    return false;
  }
  const hedef = String(etag).trim().replace(/^W\//i, "");
  for (const parca of String(ifNoneMatch).split(",")) {
    const t = parca.trim();
    if (t === "*") {
      return true;
    }
    if (t.replace(/^W\//i, "") === hedef) {
      return true;
    }
  }
  return false;
}
