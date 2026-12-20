// YD3 — Tek etiket, üç istasyon (docs/yaghane-mimari.md → "Üç istasyon (YD3)").
// Etiket okutma tamamen tarayıcıda yapılır (QR'daki token ya da 4 haneli kod, /gun listesinde eşleşir); sunucuya
// okutma isteği, link ya da QR'ın # parçası hiç gelmez. Sunucunun işi yalnız: ayarlar (goc-istasyon.sql), başlatırken
// isteğe bağlı havuz/göz numarası ve /gun satırlarında bu numaralar. Göç yoksa her şey kapalı sayılır ve uçlar
// bugünkü gibi çalışır; yalnız yeni ayarların yazımı 503 GOC_GEREKLI döner.
import { gocIstasyonVar } from "./sema.mjs";

export const GOC_ISTASYON = "İstasyon akışı için veritabanı güncellemesi (goc-istasyon.sql) henüz uygulanmadı.";
export const HAVUZ_EN_COK = 5;
export const GOZ_EN_COK = 9;
export const FIS_TURLERI = ["fis", "etiket58"];

/** Göç yokken ya da ayar okunamazken dönen kapalı ayar (bugünkü davranış). */
export function kapaliIstasyon(goc) {
  return { goc: Boolean(goc), acik: false, havuz_sayisi: 1, goz_sayisi: 0, fis_turu: "fis" };
}

/** /gun → ayar.istasyon: { goc, acik, havuz_sayisi, goz_sayisi, fis_turu }. Kişisel veri yok. */
export async function istasyonAyari(db, yaghaneId, ySatir = null) {
  if (!(await gocIstasyonVar(db))) {
    return kapaliIstasyon(false);
  }
  const r =
    ySatir ||
    (await db
      .prepare("SELECT istasyon_acik, havuz_sayisi, goz_sayisi, fis_turu FROM yaghane WHERE id = ?")
      .bind(yaghaneId)
      .first());
  if (!r) {
    return kapaliIstasyon(true);
  }
  return {
    goc: true,
    acik: Number(r.istasyon_acik) === 1,
    havuz_sayisi: Number(r.havuz_sayisi) || 1,
    goz_sayisi: Number(r.goz_sayisi) || 0,
    fis_turu: FIS_TURLERI.includes(r.fis_turu) ? r.fis_turu : "fis",
  };
}

/** Panel satırı için sütun parçası (", havuz_no, goz_no"); göç yoksa boş. */
export async function istasyonSutunlari(db, onEk) {
  if (!(await gocIstasyonVar(db))) {
    return "";
  }
  return ", " + onEk + "havuz_no, " + onEk + "goz_no";
}

function tamSayi(deger, alt, ust) {
  if (typeof deger !== "number" || !Number.isInteger(deger) || deger < alt || deger > ust) {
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

/**
 * PUT /api/yaghane/ayar: istasyon_acik (0/1), havuz_sayisi (1–5), goz_sayisi (0–9; 0 = kapalı), fis_turu.
 * Önce bütün gönderilen alanlar denetlenir, sonra tek UPDATE yazılır (yarım yazım olmaz).
 */
export async function istasyonAyariYaz(db, o, veri, sonuc, Hata) {
  const alanlar = ["istasyon_acik", "havuz_sayisi", "goz_sayisi", "fis_turu"];
  if (!alanlar.some((a) => veri[a] !== undefined)) {
    return;
  }
  const yeni = {};
  if (veri.istasyon_acik !== undefined) {
    yeni.istasyon_acik = ikiliOku(veri.istasyon_acik);
    if (yeni.istasyon_acik === null) {
      throw new Hata(400, "GECERSIZ_ISTEK", "istasyon_acik 0 ya da 1 olmalı.");
    }
  }
  if (veri.havuz_sayisi !== undefined) {
    yeni.havuz_sayisi = tamSayi(veri.havuz_sayisi, 1, HAVUZ_EN_COK);
    if (yeni.havuz_sayisi === null) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Havuz sayısı 1 ile " + HAVUZ_EN_COK + " arasında olmalı.");
    }
  }
  if (veri.goz_sayisi !== undefined) {
    yeni.goz_sayisi = tamSayi(veri.goz_sayisi, 0, GOZ_EN_COK);
    if (yeni.goz_sayisi === null) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Malaksör gözü kapalı (0) ya da 1 ile " + GOZ_EN_COK + " arasında olmalı.");
    }
  }
  if (veri.fis_turu !== undefined) {
    if (!FIS_TURLERI.includes(veri.fis_turu)) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Fiş türü fis ya da etiket58 olmalı.");
    }
    yeni.fis_turu = veri.fis_turu;
  }
  if (!(await gocIstasyonVar(db))) {
    throw new Hata(503, "GOC_GEREKLI", GOC_ISTASYON);
  }
  const adlar = Object.keys(yeni);
  const sql = "UPDATE yaghane SET " + adlar.map((a) => a + " = ?").join(", ") + " WHERE id = ?";
  await db.prepare(sql).bind(...adlar.map((a) => yeni[a]), o.yaghane_id).run();
  for (const a of adlar) {
    sonuc[a] = a === "istasyon_acik" ? yeni[a] === 1 : yeni[a];
  }
}

/**
 * Başlatma gövdesindeki isteğe bağlı havuz_no / goz_no. Göç yoksa ya da ikisi de gelmediyse null (bugünkü başlatma).
 * Aralık fabrikanın ayarına göre denetlenir: havuz 1..havuz_sayisi, göz 1..goz_sayisi (göz kapalıyken göz kabul edilmez).
 * Hatalıysa 400 fırlatır; çağıran bu denetimi hiçbir yazımdan önce yapar.
 */
export async function baslatYeriOku(db, o, veri, Hata) {
  const havuzVar = veri.havuz_no !== undefined && veri.havuz_no !== null;
  const gozVar = veri.goz_no !== undefined && veri.goz_no !== null;
  if (!havuzVar && !gozVar) {
    return null;
  }
  if (!(await gocIstasyonVar(db))) {
    return null;
  }
  const ayar = await istasyonAyari(db, o.yaghane_id);
  const yer = { havuz_no: null, goz_no: null };
  if (havuzVar) {
    yer.havuz_no = tamSayi(veri.havuz_no, 1, ayar.havuz_sayisi);
    if (yer.havuz_no === null) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Havuz numarası 1 ile " + ayar.havuz_sayisi + " arasında olmalı.");
    }
  }
  if (gozVar) {
    yer.goz_no = ayar.goz_sayisi > 0 ? tamSayi(veri.goz_no, 1, ayar.goz_sayisi) : null;
    if (yer.goz_no === null) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Malaksör gözü seçimi kapalı ya da göz numarası aralık dışında.");
    }
  }
  return yer;
}

/** Başlatma geri alınınca (işleniyor → sırada) havuz/göz de silinir; göç yoksa hiçbir şey yapılmaz. */
export async function baslatYeriSil(db, yaghaneId, id) {
  if (!(await gocIstasyonVar(db))) {
    return;
  }
  await db.prepare("UPDATE sira SET havuz_no = NULL, goz_no = NULL WHERE id = ? AND yaghane_id = ? AND durum = 'sirada'")
    .bind(id, yaghaneId)
    .run();
}
