// T11 otomatik SMS kuyruğu: şifreli geçici numara kabulü, tek-gönderim kilidi, tetikleme ve temizlik.
// Düz telefon numarası D1'e, olay tablosuna, loglara ve hata cevaplarına ASLA yazılmaz.
import { patronItele } from "./patron_bildirim.mjs";
import { netBekliyor } from "./tahmin.mjs";
import { gocIstasyonVar, gocKabulVar, gocKantarVar, sutunVar } from "./sema.mjs";
import { topluVeriSurumArtir, veriSurumArtir } from "./surum.mjs";
import { yonetimGerekli } from "./yetki.mjs";
import { anahtarIziDenetle } from "./cihaz.mjs";
import { SMS_SAGLAYICILAR, kopruAcikMi, kopruGonder, saglayiciGonder, saglayiciHazirMi } from "./sms_saglayici.mjs";
import { onundekiler } from "./tahmin.mjs";
import { DAKIKA, GUN_MS, TR_OFFSET_MS, dakikaOf, saatDakika, yaghaneGunu } from "./zaman.mjs";

export const SMS_TURLER = ["SIRA_YAKLASTI", "SIKIM_BITTI", "RANDEVU_HATIRLATMA", "KAYIT_ALINDI", "ISLEME_BASLADI"];
const KAYIT_TURLERI = ["SIRA_YAKLASTI", "SIKIM_BITTI"];
// YD3 (goc-istasyon.sql): istasyon SMS'leri; her biri kendi ayarıyla (varsayılan kapalı) ve genel sms_acik'e bağlı.
const ISTASYON_TURLERI = { KAYIT_ALINDI: "sms_kayit_acik", ISLEME_BASLADI: "sms_isleme_acik" };
const PAKET_EN_COK = 4;
const TETIK_ISLEMLERI = ["baslat", "bitti", "iptal", "tasi", "geri"];
const VERI_DESENI = /^1\.[A-Za-z0-9_-]{38,1400}$/;
const TEL_DESENI = /^905[0-9]{9}$/;
const BEKLEYEN_LIMIT = 10;
const SON20_LIMIT = 20;
const GUNLUK_LIMIT_EN_COK = 2000;
const DENEME_EN_COK = 3;
const KILIT_ASIMI_MS = 5 * DAKIKA;
const NUMARA_OMRU_MS = GUN_MS;
const SATIR_OMRU_MS = 90 * GUN_MS;
const GOC_SMS = "Otomatik SMS için veritabanı güncellemesi (goc-sms.sql) henüz uygulanmadı.";
const GOC_ISTASYON_SMS = "İstasyon SMS'leri için veritabanı güncellemesi (goc-istasyon.sql) henüz uygulanmadı.";

/** goc-sms.sql tamamen uygulanmış mı? Yoksa her seferinde yeniden bakılır. */
export async function gocSmsVar(db) {
  const kontrol = [
    ["yaghane", "sms_acik"],
    ["yaghane", "sms_durdu_zaman"],
    ["sms_kuyruk", "tetik_zaman"],
  ];
  for (const [tablo, sutun] of kontrol) {
    if (!(await sutunVar(db, tablo, sutun))) {
      return false;
    }
  }
  return true;
}

async function gocSmsGerekli(db, Hata) {
  if (!(await gocSmsVar(db))) {
    throw new Hata(503, "GOC_GEREKLI", GOC_SMS);
  }
}

function gunBaslangicMs(simdi, baslangic) {
  const gun = yaghaneGunu(simdi, baslangic);
  return Date.parse(gun + "T00:00:00Z") + dakikaOf(baslangic) * DAKIKA - TR_OFFSET_MS;
}

function fabrikaKisalt(ad) {
  const temiz = String(ad || "Yağhane").replace(/\s+/g, " ").trim();
  if (temiz.length <= 32) {
    return temiz || "Yağhane";
  }
  return temiz.slice(0, 31) + "…";
}

/** İsimli kayıt SMS'i için ad temizleme (yalnız RAM'de): kontrol karakteri atılır, >40 karakter kısaltılır. */
export function smsAdTemizle(ad) {
  const temiz = String(ad || "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!temiz) {
    return "";
  }
  if (temiz.length <= 40) {
    return temiz;
  }
  return temiz.slice(0, 39) + "…";
}

function smsTarihBicimi(sira, simdi) {
  const gun = sira && typeof sira.gun === "string" ? sira.gun : "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(gun)) {
    const [yil, ay, g] = gun.split("-");
    return g + "." + ay + "." + yil;
  }
  const ms = Number.isFinite(Number(simdi)) ? Number(simdi) : Date.now();
  const tr = new Date(ms + TR_OFFSET_MS);
  const g = String(tr.getUTCDate()).padStart(2, "0");
  const a = String(tr.getUTCMonth() + 1).padStart(2, "0");
  return g + "." + a + "." + tr.getUTCFullYear();
}

const SMS_TEK_SINIR = 155;
const SMS_COKLU_SINIR = 149;

/** TR GSM SMS sayfa sayısı: tek SMS 155 karakter, çok parçalıda parça başı 149 karakter. */
export function smsSayfaSayisi(metin) {
  const karakter = String(metin || "").length;
  if (karakter === 0) {
    return { karakter: 0, sayfa: 0, sinir: SMS_TEK_SINIR };
  }
  if (karakter <= SMS_TEK_SINIR) {
    return { karakter, sayfa: 1, sinir: SMS_TEK_SINIR };
  }
  return {
    karakter,
    sayfa: Math.ceil(karakter / SMS_COKLU_SINIR),
    sinir: SMS_COKLU_SINIR,
  };
}

function smsKgBicimi(kg) {
  const n = Math.round(Number(kg || 0) * 100) / 100;
  return n.toLocaleString("tr-TR", { maximumFractionDigits: 1 });
}

function sikimBittiLitreliMetin(fabrikaAd, kg, yagLt, kod, hamAd) {
  const kgYazi = smsKgBicimi(kg);
  const ltYazi = smsKgBicimi(yagLt);
  const govde = kgYazi + " kg zeytininizden " + ltYazi + " lt yağ çıktı. Ofise geçebilirsiniz. Kod " + kod + ".";
  let musteriAd = smsAdTemizle(hamAd);
  const kur = (isim) => fabrikaAd + ": " + (isim ? "Sayın " + isim + ", " : "") + govde;
  let metin = kur(musteriAd);
  while (musteriAd && smsSayfaSayisi(metin).sayfa > 2) {
    const saf = musteriAd.endsWith("…") ? musteriAd.slice(0, -1) : musteriAd;
    if (saf.length <= 1) {
      musteriAd = "";
    } else {
      musteriAd = saf.slice(0, -1).trimEnd() + "…";
    }
    metin = kur(musteriAd);
  }
  return metin;
}

function ciftciLinki(env, token) {
  const taban = (env && env.SITE_ORIGIN) || "https://sira.zeytindefteri.tr";
  return taban + "/" + token;
}

/**
 * SMS şablon metni: kabul akışı kapalıyken tüm türler KVKK uyumlu kısa metin (≤ 155 karakter).
 * YD12 (kabul_acik = 1): KAYIT_ALINDI metni tarih, net kg ve (sağlandıysa, yalnız RAM'de) "Sayın <Ad Soyad>," içerir;
 * köprü modunda Worker adı bilmez ve "Sayın" kısmı atlanır. Diğer türler (SIRA_YAKLASTI, ISLEME_BASLADI, SIKIM_BITTI)
 * değişmez. Takip linki yalnız token taşır (# liste anahtarı SMS'e girmez).
 */
export function sablonMetni(env, yaghane, sira, tur, onunde, ek) {
  const ad = fabrikaKisalt(yaghane && yaghane.ad);
  const kod = sira && sira.kod ? String(sira.kod) : "K7";
  const link = ciftciLinki(env, (sira && sira.token) || "123456789012");
  if (tur === "SIKIM_BITTI") {
    const yagLt = sira && sira.yag_kg !== undefined && sira.yag_kg !== null ? Number(sira.yag_kg) : null;
    if (yaghane && Number(yaghane.kabul_acik) === 1 && yagLt !== null && Number.isFinite(yagLt) && yagLt > 0 && !netBekliyor(sira)) {
      return sikimBittiLitreliMetin(ad, sira.kg, yagLt, kod, ek && ek.ad);
    }
    if (yaghane && Number(yaghane.istasyon_acik) === 1) {
      return ad + ": Yağınız hazır, ofise geçebilirsiniz. Kod " + kod + ".";
    }
    return ad + ": Zeytininiz sıkıldı, teslime hazır. Sıra kodunuz " + kod + ".";
  }
  if (tur === "KAYIT_ALINDI") {
    const no = sira && sira.sira_no ? String(sira.sira_no) : "23";
    if (yaghane && Number(yaghane.kabul_acik) === 1) {
      const tarih = smsTarihBicimi(sira, ek && ek.simdi);
      const kgYazi = smsKgBicimi(sira && sira.kg !== undefined && sira.kg !== null ? sira.kg : 914);
      const musteriAd = smsAdTemizle(ek && ek.ad);
      const hitap = musteriAd ? "Sayın " + musteriAd + ", " : "";
      return (
        ad +
        ": " +
        hitap +
        tarih +
        " tarihinde toplam " +
        kgYazi +
        " kg hammaddeniz kabul edilmiştir. Üretiminiz tamamlanınca bilgilendirme yapılacaktır. Sıra no " +
        no +
        ", kod " +
        kod +
        ". Takip: " +
        link
      );
    }
    return ad + ": Sıranız alındı. Sıra no " + no + ", kod " + kod + ". Takip: " + link;
  }
  if (tur === "ISLEME_BASLADI") {
    return ad + ": Malınız işlenmeye başladı. Kod " + kod + ".";
  }
  if (tur === "RANDEVU_HATIRLATMA") {
    return ad + ": Randevunuz yaklaşıyor. Sıra kodunuz " + kod + ". Takip: " + link;
  }
  const kisi = Number(onunde);
  if (kisi === 0) {
    return ad + ": Sıra size geldi. Sıra kodunuz " + kod + ". Takip: " + link;
  }
  const kalan = Number.isInteger(kisi) && kisi > 0 ? kisi : Number((yaghane && yaghane.sms_esik_kisi) || 2);
  return ad + ": Sıranıza " + kalan + " kişi kaldı. Sıra kodunuz " + kod + ". Takip: " + link;
}

export function sablonOnizlemeleri(env, yaghane, simdi) {
  const gun = yaghaneGunu(simdi || Date.now(), (yaghane && yaghane.gun_baslangic) || "05:00");
  const ornek = { kod: "4821", token: "ornek-kod", sira_no: 23, kg: 914, gun };
  const kabulAcik = Boolean(yaghane && Number(yaghane.kabul_acik) === 1);
  const bittiOrnek = kabulAcik ? { ...ornek, kg: 1400, yag_kg: 280 } : ornek;
  const bittiEk = kabulAcik ? { ad: "Ahmet Yılmaz", simdi } : null;
  const sonuc = {
    SIRA_YAKLASTI: sablonMetni(env, yaghane, ornek, "SIRA_YAKLASTI", Number(yaghane.sms_esik_kisi || 2)),
    SIKIM_BITTI: sablonMetni(env, yaghane, bittiOrnek, "SIKIM_BITTI", 0, bittiEk),
    RANDEVU_HATIRLATMA: sablonMetni(env, yaghane, ornek, "RANDEVU_HATIRLATMA", 0),
  };
  // YD3: istasyon türleri yalnız goc-istasyon.sql uygulanmışsa önizlenir.
  if (yaghane.sms_kayit_acik !== undefined) {
    const kayitEk = kabulAcik ? { ad: "Muammer Çerdin", simdi } : null;
    sonuc.KAYIT_ALINDI = sablonMetni(env, yaghane, ornek, "KAYIT_ALINDI", 0, kayitEk);
    sonuc.ISLEME_BASLADI = sablonMetni(env, yaghane, ornek, "ISLEME_BASLADI", 0);
  }
  return sonuc;
}

async function yaghaneSmsOku(db, yaghaneId) {
  // YD3 ve YD12: istasyon ve kabul ayarları göç varsa okunur; yoksa alanlar hiç gelmez (bugünkü davranış).
  let ek = (await gocIstasyonVar(db)) ? ", istasyon_acik, sms_kayit_acik, sms_isleme_acik" : "";
  if (await gocKabulVar(db)) {
    ek += ", kabul_acik";
  }
  return db
    .prepare(
      "SELECT id, ad, kisa_ad, gun_baslangic, sms_acik, sms_esik_kisi, sms_saglayici, sms_gunluk_limit, sms_durdu_zaman" + ek + " " +
        "FROM yaghane WHERE id = ?"
    )
    .bind(yaghaneId)
    .first();
}

/** Bu tür için kayıt/gönderim açık mı: eski türler her zaman (genel sms_acik yeter), istasyon türleri kendi ayarıyla. */
function turAcikMi(y, tur) {
  const alan = ISTASYON_TURLERI[tur];
  if (!alan) {
    return true;
  }
  return Boolean(y) && y[alan] !== undefined && Number(y[alan]) === 1;
}

async function bugunGonderilenSayisi(db, yaghaneId, gunBas) {
  const r = await db
    .prepare("SELECT COUNT(*) AS n FROM sms_kuyruk WHERE yaghane_id = ? AND durum = 'GONDERILDI' AND gonderim_zaman >= ?")
    .bind(yaghaneId, gunBas)
    .first();
  return Number((r && r.n) || 0);
}

async function bekleyenTetikliSayisi(db, yaghaneId) {
  const r = await db
    .prepare(
      "SELECT COUNT(*) AS n FROM sms_kuyruk " +
        "WHERE yaghane_id = ? AND durum = 'BEKLIYOR' AND tetik_zaman IS NOT NULL AND gonderim_zaman IS NULL AND tel_sifreli IS NOT NULL"
    )
    .bind(yaghaneId)
    .first();
  return Number((r && r.n) || 0);
}

/** Sağlayıcı hatası/limitte fabrikayı durdurur ve günde en çok 1 kez SMS_DURDU + patron itmesi yazar. */
async function smsDurdur(env, yaghane, simdi, ctx) {
  await env.DB.prepare("UPDATE yaghane SET sms_durdu_zaman = COALESCE(sms_durdu_zaman, ?) WHERE id = ?")
    .bind(simdi, yaghane.id)
    .run();
  const gunBas = gunBaslangicMs(simdi, yaghane.gun_baslangic);
  const r = await env.DB.prepare(
    "INSERT INTO olay (yaghane_id, zaman, kod) " +
      "SELECT ?, ?, 'SMS_DURDU' WHERE NOT EXISTS (" +
      "SELECT 1 FROM olay WHERE yaghane_id = ? AND kod = 'SMS_DURDU' AND zaman >= ?)"
  )
    .bind(yaghane.id, simdi, yaghane.id, gunBas)
    .run();
  if (r.meta && r.meta.changes === 1) {
    const is = patronItele(env, yaghane.id, simdi, "SMS_DURDU").catch(() => 0);
    if (ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil(is);
    } else {
      await is;
    }
  }
}

/** /gun satırlarına (yalnız SMS açıkken) bekleyen SIKIM_BITTI kaydı var mı (boolean, telefon yok) ekler. */
export async function smsHazirBilgisiEkle(db, yaghaneId, satirlar, ySatir = null) {
  if (!Array.isArray(satirlar) || satirlar.length === 0) {
    return;
  }
  if (!(await gocSmsVar(db))) {
    return;
  }
  const y = ySatir || (await db.prepare("SELECT sms_acik FROM yaghane WHERE id = ?").bind(yaghaneId).first());
  if (!y || Number(y.sms_acik) !== 1) {
    return;
  }
  const ids = satirlar.map((s) => Number(s.id)).filter((id) => Number.isInteger(id) && id > 0);
  if (ids.length === 0) {
    return;
  }
  const yerler = ids.map(() => "?").join(", ");
  const r = await db
    .prepare(
      "SELECT DISTINCT sira_id FROM sms_kuyruk " +
        "WHERE yaghane_id = ? AND olay_tur = 'SIKIM_BITTI' AND durum = 'BEKLIYOR' AND tel_sifreli IS NOT NULL " +
        "AND sira_id IN (" + yerler + ")"
    )
    .bind(yaghaneId, ...ids)
    .all();
  const hazir = new Set((r.results || []).map((x) => Number(x.sira_id)));
  for (const s of satirlar) {
    s.sms_hazir = hazir.has(Number(s.id));
  }
}

/** /api/yaghane/gun cevabına eklenen özet: göç yoksa veya sms_acik=0 ise boş nesne ({}) döner. */
export async function smsGunAlani(env, o, satirlar, simdi, ySatir = null) {
  void satirlar;
  void simdi;
  if (!(await gocSmsVar(env.DB))) {
    return {};
  }
  const y = ySatir || (await yaghaneSmsOku(env.DB, o.yaghane_id));
  if (!y || Number(y.sms_acik) !== 1) {
    return {};
  }
  const bekleyen = await bekleyenTetikliSayisi(env.DB, o.yaghane_id);
  return {
    sms: {
      yaghane_id: o.yaghane_id,
      acik: true,
      esik_kisi: Number(y.sms_esik_kisi),
      bekleyen,
      durdu: y.sms_durdu_zaman !== null && y.sms_durdu_zaman !== undefined,
      saglayici_hazir: saglayiciHazirMi(env, y.sms_saglayici),
      kopru: kopruAcikMi(env),
      // YD3: ofis yeni müşteri kaydında hangi istasyon türleri için paket üreteceğini bilir.
      kayit_acik: turAcikMi(y, "KAYIT_ALINDI"),
      isleme_acik: turAcikMi(y, "ISLEME_BASLADI"),
    },
  };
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
  if (typeof deger !== "number" || !Number.isInteger(deger) || deger < alt || deger > ust) {
    return null;
  }
  return deger;
}

async function smsDurumGetir(env, o, simdi) {
  const y = await yaghaneSmsOku(env.DB, o.yaghane_id);
  const gunBas = gunBaslangicMs(simdi, y.gun_baslangic);
  const bugunGonderilen = await bugunGonderilenSayisi(env.DB, o.yaghane_id, gunBas);
  const bekleyen = await bekleyenTetikliSayisi(env.DB, o.yaghane_id);
  const kayitliR = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM sms_kuyruk WHERE yaghane_id = ? AND durum = 'BEKLIYOR' AND tel_sifreli IS NOT NULL"
  )
    .bind(o.yaghane_id)
    .first();
  const sonR = await env.DB.prepare(
    "SELECT k.id, k.sira_id, k.olay_tur, k.durum, k.deneme, k.hata_kod, k.olusturma_zaman, k.tetik_zaman, k.gonderim_zaman, s.sira_no, s.kod " +
      "FROM sms_kuyruk k LEFT JOIN sira s ON s.id = k.sira_id " +
      "WHERE k.yaghane_id = ? ORDER BY k.id DESC LIMIT ?"
  )
    .bind(o.yaghane_id, SON20_LIMIT)
    .all();
  const son20 = (sonR.results || []).map((r) => ({
    id: r.id,
    sira_id: r.sira_id,
    sira_no: r.sira_no === undefined ? null : r.sira_no,
    kod: r.kod || null,
    tur: r.olay_tur,
    durum: r.durum,
    deneme: Number(r.deneme || 0),
    hata_kod: r.hata_kod || null,
    saat: saatDakika(Number(r.gonderim_zaman || r.tetik_zaman || r.olusturma_zaman)),
  }));
  return {
    acik: Number(y.sms_acik) === 1,
    esik_kisi: Number(y.sms_esik_kisi),
    saglayici: y.sms_saglayici || null,
    gunluk_limit: Number(y.sms_gunluk_limit),
    durdu: y.sms_durdu_zaman !== null && y.sms_durdu_zaman !== undefined,
    durdu_zaman: y.sms_durdu_zaman || null,
    saglayici_hazir: saglayiciHazirMi(env, y.sms_saglayici),
    kopru: kopruAcikMi(env),
    bugun_gonderilen: bugunGonderilen,
    bekleyen,
    kayitli: Number((kayitliR && kayitliR.n) || 0),
    son20,
    sablonlar: sablonOnizlemeleri(env, y, simdi),
    istasyon_goc: y.sms_kayit_acik !== undefined,
    kayit_acik: turAcikMi(y, "KAYIT_ALINDI"),
    isleme_acik: turAcikMi(y, "ISLEME_BASLADI"),
  };
}

async function smsAyarYaz(env, o, veri, Hata) {
  const y = await yaghaneSmsOku(env.DB, o.yaghane_id);
  let acik = Number(y.sms_acik);
  let esik = Number(y.sms_esik_kisi);
  let saglayici = y.sms_saglayici;
  let limit = Number(y.sms_gunluk_limit);
  let durduZaman = y.sms_durdu_zaman;
  if (veri.sms_acik !== undefined) {
    const v = ikiliOku(veri.sms_acik);
    if (v === null) {
      throw new Hata(400, "GECERSIZ_ISTEK", "sms_acik 0 ya da 1 olmalı.");
    }
    acik = v;
  }
  if (veri.sms_esik_kisi !== undefined) {
    const v = tamSayi(veri.sms_esik_kisi, 1, 10);
    if (v === null) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Eşik kişi sayısı 1 ile 10 arasında olmalı.");
    }
    esik = v;
  }
  if (veri.sms_gunluk_limit !== undefined) {
    const v = tamSayi(veri.sms_gunluk_limit, 1, GUNLUK_LIMIT_EN_COK);
    if (v === null) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Günlük limit 1 ile 2000 arasında olmalı.");
    }
    limit = v;
  }
  if (veri.sms_saglayici !== undefined) {
    if (veri.sms_saglayici === null || veri.sms_saglayici === "") {
      saglayici = null;
    } else if (typeof veri.sms_saglayici === "string" && SMS_SAGLAYICILAR.includes(veri.sms_saglayici)) {
      saglayici = veri.sms_saglayici;
    } else {
      throw new Hata(400, "GECERSIZ_ISTEK", "Sağlayıcı netgsm, mutlucell ya da webhook olmalı.");
    }
  }
  if (veri.devam === true) {
    durduZaman = null;
  }
  const istasyon = await istasyonSmsAyariOku(env.DB, y, veri, Hata);
  await env.DB.prepare(
    "UPDATE yaghane SET sms_acik = ?, sms_esik_kisi = ?, sms_saglayici = ?, sms_gunluk_limit = ?, sms_durdu_zaman = ? WHERE id = ?"
  )
    .bind(acik, esik, saglayici, limit, durduZaman, o.yaghane_id)
    .run();
  if (istasyon) {
    await env.DB.prepare("UPDATE yaghane SET sms_kayit_acik = ?, sms_isleme_acik = ? WHERE id = ?")
      .bind(istasyon.sms_kayit_acik, istasyon.sms_isleme_acik, o.yaghane_id)
      .run();
  }
  if (acik === 0) {
    await env.DB.prepare("UPDATE sms_kuyruk SET durum = 'IPTAL', tel_sifreli = NULL WHERE yaghane_id = ? AND durum = 'BEKLIYOR'")
      .bind(o.yaghane_id)
      .run();
  }
  return {
    acik: acik === 1,
    esik_kisi: esik,
    saglayici,
    gunluk_limit: limit,
    durdu: durduZaman !== null && durduZaman !== undefined,
    ...(istasyon ? { kayit_acik: istasyon.sms_kayit_acik === 1, isleme_acik: istasyon.sms_isleme_acik === 1 } : {}),
  };
}

/**
 * YD3: sms_kayit_acik / sms_isleme_acik (0/1). İkisi de gönderilmediyse null (yazım yok). Göç yoksa 503 GOC_GEREKLI.
 * Denetim bütün yazımlardan önce yapılır.
 */
async function istasyonSmsAyariOku(db, y, veri, Hata) {
  if (veri.sms_kayit_acik === undefined && veri.sms_isleme_acik === undefined) {
    return null;
  }
  const sonuc = {};
  for (const alan of ["sms_kayit_acik", "sms_isleme_acik"]) {
    if (veri[alan] === undefined) {
      continue;
    }
    sonuc[alan] = ikiliOku(veri[alan]);
    if (sonuc[alan] === null) {
      throw new Hata(400, "GECERSIZ_ISTEK", alan + " 0 ya da 1 olmalı.");
    }
  }
  if (!(await gocIstasyonVar(db)) || y.sms_kayit_acik === undefined) {
    throw new Hata(503, "GOC_GEREKLI", GOC_ISTASYON_SMS);
  }
  for (const alan of ["sms_kayit_acik", "sms_isleme_acik"]) {
    if (sonuc[alan] === undefined) {
      sonuc[alan] = Number(y[alan]) === 1 ? 1 : 0;
    }
  }
  return sonuc;
}

async function smsKayit(env, o, veri, simdi, Hata) {
  const y = await yaghaneSmsOku(env.DB, o.yaghane_id);
  if (!y || Number(y.sms_acik) !== 1) {
    throw new Hata(409, "SMS_KAPALI", "Otomatik SMS ayarı kapalı; numara alınmadı.");
  }
  const siraId = tamSayi(veri.sira_id, 1, 9007199254740991);
  if (siraId === null || !Array.isArray(veri.paketler) || veri.paketler.length === 0 || veri.paketler.length > PAKET_EN_COK) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Sıra ve şifreli SMS paketleri gerekli.");
  }
  const kantarVar = await gocKantarVar(env.DB);
  const sSql = "SELECT id, durum, teslim, ad_sifreli" + (kantarVar ? ", brut_kg, dara_kg" : "") + " FROM sira WHERE id = ? AND yaghane_id = ?";
  const s = await env.DB.prepare(sSql)
    .bind(siraId, o.yaghane_id)
    .first();
  if (!s) {
    throw new Hata(404, "YOK", "Bu müşteri bulunamadı.");
  }
  if ((s.durum !== "sirada" && s.durum !== "isleniyor") || s.teslim !== null) {
    throw new Hata(409, "CAKISMA", "Bu sıra SMS kaydı için uygun değil.");
  }
  if (veri.guncelle === true && (await smsGonderildiMi(env.DB, o.yaghane_id, siraId))) {
    return { ok: true, eklenen: 0, atlanan: veri.paketler.length, kayitVar: false, gonderilmisti: true };
  }
  const kabulAcik = Number(y.kabul_acik) === 1;
  const daraBekliyor =
    kantarVar &&
    s.brut_kg !== null &&
    s.brut_kg !== undefined &&
    (s.dara_kg === null || s.dara_kg === undefined);
  const kayitTetikHazir = !kabulAcik || (!daraBekliyor && Boolean(s.ad_sifreli));
  const isler = [];
  let atlanan = 0;
  let kayitVar = false;
  const turler = new Set();
  for (const p of veri.paketler) {
    const istasyonTuru = p && typeof p === "object" && ISTASYON_TURLERI[p.tur] !== undefined;
    if (!p || typeof p !== "object" || (!KAYIT_TURLERI.includes(p.tur) && !istasyonTuru)) {
      throw new Hata(400, "GECERSIZ_ISTEK", "SMS türü geçersiz.");
    }
    if (turler.has(p.tur)) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Aynı SMS türü iki kez gönderildi.");
    }
    turler.add(p.tur);
    if (typeof p.tel_sifreli !== "string" || !VERI_DESENI.test(p.tel_sifreli)) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Telefon şifreli gelmeli.");
    }
    // YD3: istasyon türü ayarı kapalıysa (ya da göç yoksa) paket kuyruğa girmez; şifreli numara da yazılmaz.
    if (istasyonTuru && !turAcikMi(y, p.tur)) {
      atlanan += 1;
      continue;
    }
    // YD12: kabul akışı açıkken KAYIT_ALINDI yalnız net kg kesin ve ad varsa tetiklenir; dara bekleniyorsa NULL kalır.
    const tetik = p.tur === "KAYIT_ALINDI" && kayitTetikHazir ? simdi : null;
    if (tetik !== null) {
      kayitVar = true;
    }
    const opId = "sms:" + o.yaghane_id + ":" + siraId + ":" + p.tur;
    if (veri.guncelle === true) {
      isler.push(
        env.DB.prepare(
          "INSERT INTO sms_kuyruk (yaghane_id, sira_id, olay_tur, tel_sifreli, durum, deneme, op_id, olusturma_zaman, tetik_zaman) " +
            "VALUES (?, ?, ?, ?, 'BEKLIYOR', 0, ?, ?, ?) " +
            "ON CONFLICT(op_id) DO UPDATE SET tel_sifreli = excluded.tel_sifreli, durum = 'BEKLIYOR', " +
            "tetik_zaman = COALESCE(sms_kuyruk.tetik_zaman, excluded.tetik_zaman) " +
            "WHERE sms_kuyruk.durum IN ('BEKLIYOR', 'IPTAL') AND sms_kuyruk.gonderim_zaman IS NULL"
        ).bind(o.yaghane_id, siraId, p.tur, p.tel_sifreli, opId, simdi, tetik)
      );
    } else {
      isler.push(
        env.DB.prepare(
          "INSERT OR IGNORE INTO sms_kuyruk (yaghane_id, sira_id, olay_tur, tel_sifreli, durum, deneme, op_id, olusturma_zaman, tetik_zaman) " +
            "VALUES (?, ?, ?, ?, 'BEKLIYOR', 0, ?, ?, ?)"
        ).bind(o.yaghane_id, siraId, p.tur, p.tel_sifreli, opId, simdi, tetik)
      );
    }
  }
  let eklenen = 0;
  if (isler.length > 0) {
    const sonuclar = await env.DB.batch(isler);
    for (const r of sonuclar) {
      eklenen += Number((r.meta && r.meta.changes) || 0);
    }
  }
  return { ok: true, eklenen, atlanan, kayitVar };
}

/** YD15: Bu sıra için daha önce gönderilmiş (GONDERILDI) herhangi bir SMS var mı. Göç yoksa false. */
export async function smsGonderildiMi(db, yaghaneId, siraId) {
  if (!(await gocSmsVar(db))) {
    return false;
  }
  const r = await db
    .prepare("SELECT 1 AS x FROM sms_kuyruk WHERE yaghane_id = ? AND sira_id = ? AND durum = 'GONDERILDI' LIMIT 1")
    .bind(yaghaneId, siraId)
    .first();
  return Boolean(r);
}

/** YD15: Bu sıranın henüz gönderilmemiş (BEKLIYOR) SMS kayıtlarını iptal edip şifreli numarayı siler. */
export async function smsBekleyenIptal(db, yaghaneId, siraId) {
  if (!(await gocSmsVar(db))) {
    return 0;
  }
  const r = await db
    .prepare(
      "UPDATE sms_kuyruk SET durum = 'IPTAL', tel_sifreli = NULL " +
        "WHERE yaghane_id = ? AND sira_id = ? AND durum = 'BEKLIYOR' AND gonderim_zaman IS NULL"
    )
    .bind(yaghaneId, siraId)
    .run();
  return Number((r.meta && r.meta.changes) || 0);
}

async function bekleyenGetir(env, o) {
  const y = await yaghaneSmsOku(env.DB, o.yaghane_id);
  if (!y || Number(y.sms_acik) !== 1 || y.sms_durdu_zaman) {
    return { bekleyen: [] };
  }
  const r = await env.DB.prepare(
    "SELECT k.id, k.sira_id, k.op_id, k.olay_tur, k.tel_sifreli, s.ad_sifreli FROM sms_kuyruk k " +
      "LEFT JOIN sira s ON s.id = k.sira_id AND s.yaghane_id = k.yaghane_id " +
      "WHERE k.yaghane_id = ? AND k.durum = 'BEKLIYOR' AND k.tetik_zaman IS NOT NULL AND k.gonderim_zaman IS NULL AND k.tel_sifreli IS NOT NULL " +
      "ORDER BY k.tetik_zaman ASC, k.id ASC LIMIT ?"
  )
    .bind(o.yaghane_id, BEKLEYEN_LIMIT)
    .all();
  return {
    bekleyen: (r.results || []).map((x) => ({
      id: x.id,
      sira_id: x.sira_id,
      op_id: x.op_id,
      tur: x.olay_tur,
      tel_sifreli: x.tel_sifreli,
      ad_sifreli: x.ad_sifreli || null,
    })),
  };
}

async function satirOnundeHesapla(db, yaghaneId, sira) {
  if (!sira || sira.durum !== "sirada") {
    return 0;
  }
  const r = await db
    .prepare("SELECT id, durum, konum FROM sira WHERE yaghane_id = ? AND durum IN ('sirada', 'isleniyor')")
    .bind(yaghaneId)
    .all();
  return onundekiler(r.results || [], sira);
}

/** Tek bir tetiklenmiş satırı atomik kilitle ve sağlayıcı/köprü üzerinden tek kez gönder. ad yalnız RAM'de kullanılır. */
async function satirGonder(env, yaghaneId, kuyrukId, tel, simdi, ctx, Hata, ad = "") {
  const y = await yaghaneSmsOku(env.DB, yaghaneId);
  if (!y || Number(y.sms_acik) !== 1) {
    if (Hata) {
      throw new Hata(409, "SMS_KAPALI", "Otomatik SMS ayarı kapalı.");
    }
    return { ok: false, hata_kod: "SMS_KAPALI" };
  }
  if (y.sms_durdu_zaman) {
    if (Hata) {
      throw new Hata(409, "SMS_DURDU", "Otomatik SMS gönderimi durdurulmuş.");
    }
    return { ok: false, durdu: true };
  }
  const k = await env.DB.prepare("SELECT * FROM sms_kuyruk WHERE id = ? AND yaghane_id = ?")
    .bind(kuyrukId, yaghaneId)
    .first();
  if (!k) {
    if (Hata) {
      throw new Hata(404, "YOK", "SMS kaydı bulunamadı.");
    }
    return { ok: false, hata_kod: "YOK" };
  }
  if (k.durum !== "BEKLIYOR") {
    return { ok: true, tekrar: true, durum: k.durum };
  }
  if (k.tetik_zaman === null || k.tetik_zaman === undefined) {
    if (Hata) {
      throw new Hata(409, "TETIKLENMEDI", "Bu SMS henüz tetiklenmedi.");
    }
    return { ok: false, hata_kod: "TETIKLENMEDI" };
  }
  const tartim = await gocKantarVar(env.DB) ? ", brut_kg, dara_kg" : "";
  const s = await env.DB.prepare(
    "SELECT id, durum, teslim, kod, token, konum, sira_no, gun, kg, yag_kg" + tartim + " FROM sira WHERE id = ? AND yaghane_id = ?"
  )
    .bind(k.sira_id, yaghaneId)
    .first();
  const gecersiz =
    !s ||
    s.durum === "iptal" ||
    s.teslim !== null ||
    (k.olay_tur === "SIRA_YAKLASTI" && s.durum !== "sirada") ||
    // YD3: başlatması geri alınmış (yeniden sırada) satırın ISLEME_BASLADI'si ve ayarı kapatılmış istasyon türü düşer.
    (k.olay_tur === "ISLEME_BASLADI" && s.durum === "sirada") ||
    !turAcikMi(y, k.olay_tur);
  if (gecersiz) {
    await env.DB.prepare("UPDATE sms_kuyruk SET durum = 'IPTAL', tel_sifreli = NULL WHERE id = ? AND durum = 'BEKLIYOR'")
      .bind(k.id)
      .run();
    return { ok: false, durum: "IPTAL", iptal: true };
  }
  if (k.olay_tur === "SIKIM_BITTI" && s.durum !== "bitti") {
    await env.DB.prepare("UPDATE sms_kuyruk SET tetik_zaman = NULL WHERE id = ? AND durum = 'BEKLIYOR' AND gonderim_zaman IS NULL")
      .bind(k.id)
      .run();
    return { ok: false, durum: "BEKLIYOR", iptal: true };
  }
  const gunBas = gunBaslangicMs(simdi, y.gun_baslangic);
  const gonderilen = await bugunGonderilenSayisi(env.DB, yaghaneId, gunBas);
  if (gonderilen >= Number(y.sms_gunluk_limit)) {
    await smsDurdur(env, y, simdi, ctx);
    if (Hata) {
      throw new Hata(429, "SMS_LIMIT", "Günlük SMS limiti doldu; gönderim durduruldu.");
    }
    return { ok: false, durdu: true, hata_kod: "SMS_LIMIT" };
  }
  // Atomik kilit: eşzamanlı iki çağrıdan yalnız biri changes === 1 alır; öteki sağlayıcıya çıkmaz.
  const kilit = await env.DB.prepare(
    "UPDATE sms_kuyruk SET gonderim_zaman = ?, deneme = deneme + 1 " +
      "WHERE id = ? AND yaghane_id = ? AND durum = 'BEKLIYOR' AND gonderim_zaman IS NULL AND tetik_zaman IS NOT NULL"
  )
    .bind(simdi, k.id, yaghaneId)
    .run();
  if (!kilit.meta || kilit.meta.changes !== 1) {
    if (Hata) {
      throw new Hata(409, "CAKISMA", "Bu SMS başka bir işlemde gönderiliyor.");
    }
    return { ok: false, tekrar: true };
  }
  const onunde = k.olay_tur === "SIRA_YAKLASTI" ? await satirOnundeHesapla(env.DB, yaghaneId, s) : 0;
  const kopruModu = !tel && kopruAcikMi(env);
  const mesaj = sablonMetni(env, y, s, k.olay_tur, onunde, { ad: kopruModu ? "" : ad, simdi });
  const yanit =
    kopruModu
      ? await kopruGonder(env, {
          op_id: k.op_id,
          yaghane_id: yaghaneId,
          kisa_ad: y.kisa_ad,
          tur: k.olay_tur,
          tel_sifreli: k.tel_sifreli,
          mesaj,
          saglayici: y.sms_saglayici,
        })
      : await saglayiciGonder(env, y.sms_saglayici, tel, mesaj, k.op_id, k.olay_tur);
  if (yanit.durum === "BASARI") {
    await env.DB.prepare(
      "UPDATE sms_kuyruk SET durum = 'GONDERILDI', tel_sifreli = NULL, hata_kod = NULL, gonderim_zaman = ? WHERE id = ?"
    )
      .bind(simdi, k.id)
      .run();
    return { ok: true, durum: "GONDERILDI" };
  }
  if (yanit.durum === "BELIRSIZ") {
    await env.DB.prepare(
      "UPDATE sms_kuyruk SET durum = 'HATA', hata_kod = ?, tel_sifreli = NULL WHERE id = ?"
    )
      .bind(yanit.hata_kod || "BELIRSIZ", k.id)
      .run();
    return { ok: false, durum: "HATA", hata_kod: yanit.hata_kod || "BELIRSIZ" };
  }
  const yeniDeneme = Number(k.deneme || 0) + 1;
  if (yeniDeneme >= DENEME_EN_COK) {
    await env.DB.prepare(
      "UPDATE sms_kuyruk SET durum = 'HATA', hata_kod = ?, tel_sifreli = NULL WHERE id = ?"
    )
      .bind(yanit.hata_kod || "HATA", k.id)
      .run();
  } else {
    await env.DB.prepare("UPDATE sms_kuyruk SET gonderim_zaman = NULL, hata_kod = ? WHERE id = ?")
      .bind(yanit.hata_kod || "HATA", k.id)
      .run();
  }
  await smsDurdur(env, y, simdi, ctx);
  return { ok: false, durdu: true, hata_kod: yanit.hata_kod || "HATA" };
}

/** Tüm /api/yaghane/sms* HTTP uçlarını yönlendirir. */
export async function smsIstegi(request, env, simdi, ctx, yol, yontem, yardim) {
  const { Hata, govdeOku, json, ofisGerekli, oturumGerekli } = yardim;
  const o = await oturumGerekli(request, env, simdi);
  ofisGerekli(o);
  await gocSmsGerekli(env.DB, Hata);
  if (yol === "/api/yaghane/sms" && yontem === "GET") {
    return json(await smsDurumGetir(env, o, simdi));
  }
  if (yol === "/api/yaghane/sms/ayar" && yontem === "PUT") {
    await yonetimGerekli(env.DB, o, Hata);
    const veri = await govdeOku(request);
    const sonuc = await smsAyarYaz(env, o, veri, Hata);
    await veriSurumArtir(env.DB, o.yaghane_id);
    return json(sonuc);
  }
  if (yol === "/api/yaghane/sms/kayit" && yontem === "POST") {
    const veri = await govdeOku(request, 8192);
    anahtarIziDenetle(request, o, veri, Hata);
    const sonuc = await smsKayit(env, o, veri, simdi, Hata);
    await veriSurumArtir(env.DB, o.yaghane_id);
    // YD3: KAYIT_ALINDI hemen tetiklenir; köprü modunda (SMS_KOPRU_URL) Worker gönderir, yoksa ofis sekmesi yoklamada.
    if (sonuc.kayitVar && kopruAcikMi(env)) {
      const is = kopruBekleyenleriGonder(env, o.yaghane_id, simdi).catch(() => 0);
      if (ctx && typeof ctx.waitUntil === "function") {
        ctx.waitUntil(is);
      } else {
        await is;
      }
    }
    const yanit = { ok: sonuc.ok, eklenen: sonuc.eklenen, atlanan: sonuc.atlanan };
    if (sonuc.gonderilmisti) {
      yanit.gonderilmisti = true;
    }
    return json(yanit, 201);
  }
  if (yol === "/api/yaghane/sms/bekleyen" && yontem === "GET") {
    return json(await bekleyenGetir(env, o));
  }
  if (yol === "/api/yaghane/sms/gonder" && yontem === "POST") {
    const veri = await govdeOku(request);
    const id = tamSayi(veri.id, 1, 9007199254740991);
    const tel = typeof veri.tel === "string" ? veri.tel.trim() : "";
    if (veri.ad !== undefined && veri.ad !== null && typeof veri.ad !== "string") {
      throw new Hata(400, "GECERSIZ_ISTEK", "Ad metin olmalı.");
    }
    const ad = typeof veri.ad === "string" ? veri.ad : "";
    if (id === null || (!kopruAcikMi(env) && !TEL_DESENI.test(tel)) || (tel && !TEL_DESENI.test(tel))) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Geçerli kayıt ve telefon numarası gerekli.");
    }
    const gSonuc = await satirGonder(env, o.yaghane_id, id, tel || null, simdi, ctx, Hata, ad);
    await veriSurumArtir(env.DB, o.yaghane_id);
    return json(gSonuc);
  }
  if (yol === "/api/yaghane/sms/temizle" && yontem === "POST") {
    await yonetimGerekli(env.DB, o, Hata);
    await govdeOku(request);
    const r = await env.DB.prepare(
      "UPDATE sms_kuyruk SET durum = 'IPTAL', tel_sifreli = NULL " +
        "WHERE yaghane_id = ? AND (durum = 'BEKLIYOR' OR tel_sifreli IS NOT NULL)"
    )
      .bind(o.yaghane_id)
      .run();
    await veriSurumArtir(env.DB, o.yaghane_id);
    return json({ ok: true, temizlenen: Number((r.meta && r.meta.changes) || 0) });
  }
  throw new Hata(404, "YOK", "Bulunamadı.");
}

/** Sıra durumu değişince iptal/teslim numaralarını siler, yaklaşan ve biten SMS'leri tetikler. */
export async function smsSiraDegisti(env, yaghaneId, siraId, islem, simdi) {
  void siraId;
  if (!(await gocSmsVar(env.DB))) {
    return 0;
  }
  const y = await yaghaneSmsOku(env.DB, yaghaneId);
  if (!y || Number(y.sms_acik) !== 1) {
    return 0;
  }
  // İptal veya teslim edilen sıranın bekleyen şifreli numarası derhal silinir.
  await env.DB.prepare(
    "UPDATE sms_kuyruk SET durum = 'IPTAL', tel_sifreli = NULL " +
      "WHERE yaghane_id = ? AND durum = 'BEKLIYOR' AND sira_id IN (" +
      "SELECT id FROM sira WHERE yaghane_id = ? AND (durum = 'iptal' OR teslim IS NOT NULL))"
  )
    .bind(yaghaneId, yaghaneId)
    .run();
  // Sıradan çıkmış (işleme alınmış / bitmiş) satırın SIRA_YAKLASTI bildirimi artık gönderilmez.
  await env.DB.prepare(
    "UPDATE sms_kuyruk SET durum = 'IPTAL', tel_sifreli = NULL " +
      "WHERE yaghane_id = ? AND olay_tur = 'SIRA_YAKLASTI' AND durum = 'BEKLIYOR' AND sira_id IN (" +
      "SELECT id FROM sira WHERE yaghane_id = ? AND durum != 'sirada')"
  )
    .bind(yaghaneId, yaghaneId)
    .run();
  // Geri alınan satırın gönderilmemiş SIKIM_BITTI tetiği sıfırlanır.
  await env.DB.prepare(
    "UPDATE sms_kuyruk SET tetik_zaman = NULL " +
      "WHERE yaghane_id = ? AND olay_tur = 'SIKIM_BITTI' AND durum = 'BEKLIYOR' AND gonderim_zaman IS NULL AND tetik_zaman IS NOT NULL " +
      "AND sira_id IN (SELECT id FROM sira WHERE yaghane_id = ? AND durum != 'bitti')"
  )
    .bind(yaghaneId, yaghaneId)
    .run();
  // YD3: başlatması geri alınan (yeniden sırada) satırın tetiklenmiş ama gönderilmemiş ISLEME_BASLADI'si düşer.
  // Tetiklenmemiş (henüz hiç başlamamış) satırınkine dokunulmaz.
  await env.DB.prepare(
    "UPDATE sms_kuyruk SET durum = 'IPTAL', tel_sifreli = NULL " +
      "WHERE yaghane_id = ? AND olay_tur = 'ISLEME_BASLADI' AND durum = 'BEKLIYOR' AND gonderim_zaman IS NULL AND tetik_zaman IS NOT NULL " +
      "AND sira_id IN (SELECT id FROM sira WHERE yaghane_id = ? AND durum = 'sirada')"
  )
    .bind(yaghaneId, yaghaneId)
    .run();
  // YD3: işleme alınan sıranın ISLEME_BASLADI satırı tek kez tetiklenir (kaynak fark etmez; ayar açıksa).
  if (turAcikMi(y, "ISLEME_BASLADI")) {
    await env.DB.prepare(
      "UPDATE sms_kuyruk SET tetik_zaman = ? " +
        "WHERE yaghane_id = ? AND olay_tur = 'ISLEME_BASLADI' AND durum = 'BEKLIYOR' AND tetik_zaman IS NULL " +
        "AND sira_id IN (SELECT id FROM sira WHERE yaghane_id = ? AND durum = 'isleniyor' AND teslim IS NULL)"
    )
      .bind(simdi, yaghaneId, yaghaneId)
      .run();
  }
  // Biten ve teslim edilmemiş sıranın SIKIM_BITTI satırı tek kez tetiklenir.
  await env.DB.prepare(
    "UPDATE sms_kuyruk SET tetik_zaman = ? " +
      "WHERE yaghane_id = ? AND olay_tur = 'SIKIM_BITTI' AND durum = 'BEKLIYOR' AND tetik_zaman IS NULL " +
      "AND sira_id IN (SELECT id FROM sira WHERE yaghane_id = ? AND durum = 'bitti' AND teslim IS NULL)"
  )
    .bind(simdi, yaghaneId, yaghaneId)
    .run();
  if (TETIK_ISLEMLERI.includes(islem)) {
    const aktifR = await env.DB.prepare(
      "SELECT id, durum, konum FROM sira WHERE yaghane_id = ? AND durum IN ('sirada', 'isleniyor')"
    )
      .bind(yaghaneId)
      .all();
    const aktifler = aktifR.results || [];
    const esik = Number(y.sms_esik_kisi);
    for (const s of aktifler) {
      if (s.durum === "sirada" && onundekiler(aktifler, s) <= esik) {
        await env.DB.prepare(
          "UPDATE sms_kuyruk SET tetik_zaman = ? " +
            "WHERE yaghane_id = ? AND sira_id = ? AND olay_tur = 'SIRA_YAKLASTI' AND durum = 'BEKLIYOR' AND tetik_zaman IS NULL"
        )
          .bind(simdi, yaghaneId, s.id)
          .run();
      }
    }
  }
  if (!kopruAcikMi(env) || y.sms_durdu_zaman) {
    return 0;
  }
  return kopruBekleyenleriGonder(env, yaghaneId, simdi);
}

/** Köprü modunda (SMS_KOPRU_URL) tetiklenmiş bekleyenleri sırayla gönderir; durunca keser. */
async function kopruBekleyenleriGonder(env, yaghaneId, simdi) {
  let kopruGonderilen = 0;
  const bek = await bekleyenGetir(env, { yaghane_id: yaghaneId });
  for (const satir of bek.bekleyen) {
    const sonuc = await satirGonder(env, yaghaneId, satir.id, null, simdi, null, null);
    if (sonuc.ok) {
      kopruGonderilen += 1;
    }
    if (sonuc.durdu) {
      break;
    }
  }
  return kopruGonderilen;
}

/** YD12: dara girilip net kg kesinleşince bekleyen KAYIT_ALINDI SMS'ini bir kez tetikler. */
export async function smsNetKesinlesti(env, ctx, yaghaneId, siraId, simdi) {
  if (!env || !env.DB || !(await gocSmsVar(env.DB))) {
    return 0;
  }
  const y = await yaghaneSmsOku(env.DB, yaghaneId);
  if (!y || Number(y.sms_acik) !== 1 || !turAcikMi(y, "KAYIT_ALINDI")) {
    return 0;
  }
  const kantarVar = await gocKantarVar(env.DB);
  const sSql = "SELECT id, durum, teslim, ad_sifreli" + (kantarVar ? ", brut_kg, dara_kg" : "") + " FROM sira WHERE id = ? AND yaghane_id = ?";
  const s = await env.DB.prepare(sSql).bind(siraId, yaghaneId).first();
  if (!s || s.durum === "iptal" || s.teslim !== null || !s.ad_sifreli) {
    return 0;
  }
  const daraBekliyor =
    kantarVar &&
    s.brut_kg !== null &&
    s.brut_kg !== undefined &&
    (s.dara_kg === null || s.dara_kg === undefined);
  if (daraBekliyor) {
    return 0;
  }
  const r = await env.DB.prepare(
    "UPDATE sms_kuyruk SET tetik_zaman = ? " +
      "WHERE yaghane_id = ? AND sira_id = ? AND olay_tur = 'KAYIT_ALINDI' AND durum = 'BEKLIYOR' AND tetik_zaman IS NULL AND tel_sifreli IS NOT NULL"
  )
    .bind(simdi, yaghaneId, siraId)
    .run();
  const tetiklenen = Number((r.meta && r.meta.changes) || 0);
  if (tetiklenen > 0 && kopruAcikMi(env) && !y.sms_durdu_zaman) {
    const is = kopruBekleyenleriGonder(env, yaghaneId, simdi).catch(() => 0);
    if (ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil(is);
    } else {
      await is;
    }
  }
  return tetiklenen;
}

/** durumIslemi sonu kancası: hata yutulur, ctx varsa waitUntil ile cevabı bekletmez. */
export async function smsSiraDegistiGuvenli(env, ctx, yaghaneId, siraId, islem, simdi, cevapDurum) {
  if (cevapDurum >= 400) {
    return 0;
  }
  const is = smsSiraDegisti(env, yaghaneId, siraId, islem, simdi).catch(() => 0);
  if (ctx && typeof ctx.waitUntil === "function") {
    ctx.waitUntil(is);
    return 0;
  }
  return is;
}

/** 10 dakikalık cron: gönderim YAPMAZ; yalnız süresi dolan numaraları ve asılı kilitleri temizler. */
export async function smsZamanli(env, simdi) {
  if (!env || !env.DB || !(await gocSmsVar(env.DB))) {
    return { zamanAsimi: 0, kilitAsimi: 0, silinen: 0 };
  }
  const r2 = await env.DB.prepare(
    "UPDATE sms_kuyruk SET durum = 'HATA', hata_kod = 'BELIRSIZ', tel_sifreli = NULL " +
      "WHERE durum = 'BEKLIYOR' AND gonderim_zaman IS NOT NULL AND gonderim_zaman <= ?"
  )
    .bind(simdi - KILIT_ASIMI_MS)
    .run();
  const r1 = await env.DB.prepare(
    "UPDATE sms_kuyruk SET durum = 'IPTAL', tel_sifreli = NULL, hata_kod = COALESCE(hata_kod, 'ZAMAN_ASIMI') " +
      "WHERE durum = 'BEKLIYOR' AND gonderim_zaman IS NULL AND tel_sifreli IS NOT NULL AND olusturma_zaman <= ?"
  )
    .bind(simdi - NUMARA_OMRU_MS)
    .run();
  await env.DB.prepare(
    "UPDATE sms_kuyruk SET durum = 'IPTAL', tel_sifreli = NULL " +
      "WHERE durum = 'BEKLIYOR' AND sira_id IN (SELECT id FROM sira WHERE durum = 'iptal' OR teslim IS NOT NULL)"
  )
    .run();
  const r3 = await env.DB.prepare("DELETE FROM sms_kuyruk WHERE olusturma_zaman <= ?")
    .bind(simdi - SATIR_OMRU_MS)
    .run();
  const zamanAsimi = Number((r1.meta && r1.meta.changes) || 0);
  const kilitAsimi = Number((r2.meta && r2.meta.changes) || 0);
  const silinen = Number((r3.meta && r3.meta.changes) || 0);
  if (zamanAsimi > 0 || kilitAsimi > 0) {
    await topluVeriSurumArtir(env.DB, null);
  }
  return {
    zamanAsimi,
    kilitAsimi,
    silinen,
  };
}
