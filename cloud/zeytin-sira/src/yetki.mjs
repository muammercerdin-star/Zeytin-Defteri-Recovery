// YD1 — Yönetim yetkisi (docs/yaghane-mimari.md → "Yönetim yetkisi").
// yaghane.yonetim_patron (goc-yetki.sql): 0 = ofis de yönetebilir (bugünkü davranış, varsayılan), 1 = yönetim işleri
// yalnız patrona kalır. Göç yoksa her şey 0 sayılır. Okuma uçları ve günlük iş (sıra, teslim, kasa, masraf, gün
// sonu, duraklatma) bu kurala hiç girmez. Kişinin kendi şifresini değiştirmesi her zaman serbesttir.
import { sutunVar } from "./sema.mjs";
import { destekGovdeDenetle, destekIzniDenetle } from "./destek.mjs";

export const GOC_YETKI = "Yönetim yetkisi için veritabanı güncellemesi (goc-yetki.sql) henüz uygulanmadı.";
export const PATRON_GEREKLI_MESAJ = "Bu işlemi yalnız patron yapabilir.";
export const AYAR_PATRON_MESAJ = "Bu ayarı yalnız patron değiştirebilir.";
export const YETKI_AYARI_MESAJ = "Yönetim yetkisini yalnız patron değiştirebilir.";
export const PATRON_YOK_MESAJ = "Yağhanede patron hesabı yok; önce Kullanıcılar'dan bir patron hesabı aç.";

/**
 * PUT /api/yaghane/ayar içinde yonetim_patron = 1 iken yalnız patronun DEĞİŞTİREBİLECEĞİ alanlar ve karşılaştırma
 * biçimleri. Değeri kayıttakiyle aynı olan alan değişiklik sayılmaz (ayar formu kapasiteyi her kayıtta gönderir).
 */
export const KISITLI_AYAR_ALANLARI = [
  ["kapasite_kg_saat", "sayi"],
  ["gun_baslangic", "metin"],
  ["yag_birimi", "birim"],
  ["hak_orani", "sayi"],
  ["ucret_kg", "sayi"],
  ["kasa_acik", "ikili"],
  ["teneke16_kurus", "sayi"],
  ["bidon5_kurus", "sayi"],
  ["kantar_acik", "ikili"],
  ["bakim_acik", "ikili"],
  // YD3 (goc-istasyon.sql): istasyon akışı, havuz ve göz sayısı, fiş türü.
  ["istasyon_acik", "ikili"],
  ["havuz_sayisi", "sayi"],
  ["goz_sayisi", "sayi"],
  ["fis_turu", "metin"],
  // YD12 (goc-kabul.sql): mal kabul akışı ve box darası.
  ["kabul_acik", "ikili"],
  ["box_dara_kg", "sayi"],
  // YD16 (goc-dolum.sql): yeşil bidon litresi ve etiket SKT ay sayısı.
  ["yesil_bidon_lt", "sayi"],
  ["skt_ay", "sayi"],
  // YD16.1 (goc-dolum-2.sql): fabrikadan verilen yeşil bidon fiyatı.
  ["bidon_yesil_kurus", "sayi"],
  // YD17.4 (goc-hak-tank.sql): varsayılan hak yağı tankı.
  ["varsayilan_hak_tank_id", "sayi"],
];

const GECERSIZ = "gecersiz";

/** goc-yetki.sql uygulanmış mı. */
export async function gocYetkiVar(db) {
  return sutunVar(db, "yaghane", "yonetim_patron");
}

/** Fabrikada yönetim yalnız patronda mı. Göç yoksa false (bugünkü davranış). */
export async function yonetimPatronMu(db, yaghaneId) {
  if (!(await gocYetkiVar(db))) {
    return false;
  }
  const r = await db.prepare("SELECT yonetim_patron FROM yaghane WHERE id = ?").bind(yaghaneId).first();
  return Boolean(r && Number(r.yonetim_patron) === 1);
}

/** Yönetim ucu kapısı: yonetim_patron = 1 ve oturum patron değilse 403 PATRON_GEREKLI. */
export async function yonetimGerekli(db, o, Hata) {
  // YD9: destek oturumu (patronun izniyle) yönetim kısıtına takılmaz; neye girebileceğini destek.mjs beyaz listesi belirler.
  if (o.patron || o.destek) {
    return;
  }
  if (await yonetimPatronMu(db, o.yaghane_id)) {
    throw new Hata(403, "PATRON_GEREKLI", PATRON_GEREKLI_MESAJ);
  }
}

/** Yağhanedeki patron sayısı (goc-patron.sql yoksa 0). */
async function patronSayisi(db, yaghaneId) {
  if (!(await sutunVar(db, "kullanici", "patron"))) {
    return 0;
  }
  const r = await db.prepare("SELECT COUNT(*) AS n FROM kullanici WHERE yaghane_id = ? AND rol = 'ofis' AND patron = 1")
    .bind(yaghaneId)
    .first();
  return Number(r && r.n) || 0;
}

function sayiBicimi(deger) {
  if (deger === null || deger === undefined) {
    return "bos";
  }
  let metin = deger;
  if (typeof metin === "string") {
    metin = metin.trim().replace(",", ".");
    if (metin === "") {
      return "bos";
    }
  }
  if (typeof metin !== "number" && typeof metin !== "string") {
    return GECERSIZ;
  }
  const n = Number(metin);
  if (!Number.isFinite(n)) {
    return GECERSIZ;
  }
  return "n:" + n;
}

function ikiliBicimi(deger) {
  if (deger === true || deger === 1 || deger === "1") {
    return "1";
  }
  if (deger === false || deger === 0 || deger === "0") {
    return "0";
  }
  return GECERSIZ;
}

function birimBicimi(deger, kayitli) {
  if (kayitli) {
    return deger === "kg" ? "kg" : "litre";
  }
  if (deger === "kg" || deger === "litre") {
    return deger;
  }
  return GECERSIZ;
}

function metinBicimi(deger) {
  if (typeof deger !== "string") {
    return GECERSIZ;
  }
  return deger.trim();
}

/** Bir alanın değerini karşılaştırılabilir biçime getirir: sayı/metin ve null/boş farkı normalleştirilir. */
export function alanBicimi(tur, deger, kayitli) {
  if (tur === "sayi") {
    return sayiBicimi(deger);
  }
  if (tur === "ikili") {
    return ikiliBicimi(kayitli && (deger === null || deger === undefined) ? 0 : deger);
  }
  if (tur === "birim") {
    return birimBicimi(deger, kayitli);
  }
  return metinBicimi(kayitli && (deger === null || deger === undefined) ? "" : deger);
}

/** Gövdede gönderilen ve değeri kayıttakinden farklı olan kısıtlı alanlar. Saf; testte doğrudan sınanır. */
export function degisenKisitliAlanlar(veri, kayit) {
  const degisen = [];
  for (const [alan, tur] of KISITLI_AYAR_ALANLARI) {
    if (veri[alan] === undefined) {
      continue;
    }
    const gelen = alanBicimi(tur, veri[alan], false);
    const mevcut = alanBicimi(tur, kayit ? kayit[alan] : undefined, true);
    if (gelen === GECERSIZ || gelen !== mevcut) {
      degisen.push(alan);
    }
  }
  return degisen;
}

/**
 * PUT /api/yaghane/ayar başında, HİÇBİR yazımdan önce çağrılır.
 * - yonetim_patron gönderildiyse: göç yoksa 503, 0/1 değilse 400, 1 istenip patron yoksa 409 PATRON_YOK,
 *   oturum patron değilse 403 PATRON_GEREKLI.
 * - yonetim_patron = 1 iken oturum patron değilse ve değeri gerçekten değişen kısıtlı alan varsa 403 PATRON_GEREKLI.
 */
export async function ayarYetkisiDenetle(db, o, veri, Hata) {
  // YD9: destek oturumu yonetim_patron ve destek_izni gönderemez (403); destek_izni yalnız patron, göç yoksa 503.
  destekGovdeDenetle(o, "ayar", veri, Hata);
  await destekIzniDenetle(db, o, veri, Hata);
  if (veri.yonetim_patron !== undefined) {
    if (!(await gocYetkiVar(db))) {
      throw new Hata(503, "GOC_GEREKLI", GOC_YETKI);
    }
    const istenen = ikiliBicimi(veri.yonetim_patron);
    if (istenen === GECERSIZ) {
      throw new Hata(400, "GECERSIZ_ISTEK", "yonetim_patron 0 ya da 1 olmalı.");
    }
    if (istenen === "1" && (await patronSayisi(db, o.yaghane_id)) === 0) {
      throw new Hata(409, "PATRON_YOK", PATRON_YOK_MESAJ);
    }
    if (!o.patron) {
      throw new Hata(403, "PATRON_GEREKLI", YETKI_AYARI_MESAJ);
    }
  }
  // YD9: destek oturumu kısıtlı ayar alanlarını değiştirebilir (C7); yonetim_patron ve destek_izni destek.mjs'te 403.
  if (o.patron || o.destek) {
    return;
  }
  if (!(await yonetimPatronMu(db, o.yaghane_id))) {
    return;
  }
  const kayit = await db.prepare("SELECT * FROM yaghane WHERE id = ?").bind(o.yaghane_id).first();
  const degisen = degisenKisitliAlanlar(veri, kayit);
  if (veri.ad !== undefined) {
    const gelenAd = alanBicimi("metin", veri.ad, false);
    const mevcutAd = alanBicimi("metin", kayit ? kayit.ad : undefined, true);
    if (gelenAd === GECERSIZ || gelenAd !== mevcutAd) {
      degisen.push("ad");
    }
  }
  if (degisen.length > 0) {
    throw new Hata(403, "PATRON_GEREKLI", AYAR_PATRON_MESAJ, { alanlar: degisen });
  }
}

/** PUT /api/yaghane/ayar sonunda: yonetim_patron yazımı (denetim ayarYetkisiDenetle'de yapıldı). */
export async function yonetimAyariYaz(db, o, veri, sonuc) {
  if (veri.yonetim_patron === undefined) {
    return;
  }
  const deger = ikiliBicimi(veri.yonetim_patron) === "1" ? 1 : 0;
  await db.prepare("UPDATE yaghane SET yonetim_patron = ? WHERE id = ?").bind(deger, o.yaghane_id).run();
  sonuc.yonetim_patron = deger;
}

/** GET /api/yaghane/gun → yetki: ekranın salt okunur durumunu bilmesi için (isim/kişisel veri yok). */
export async function yetkiDurumu(db, o, ySatir = null) {
  const goc = await gocYetkiVar(db);
  const yonetimPatron = !goc
    ? false
    : ySatir
      ? Number(ySatir.yonetim_patron) === 1
      : await yonetimPatronMu(db, o.yaghane_id);
  return {
    goc,
    yonetim_patron: yonetimPatron ? 1 : 0,
    ben_patron: Boolean(o.patron),
  };
}
