// Göç durumu: canlı veritabanında bir sütun ya da tablo var mı. Göç yapılmamış veritabanında da sistem çalışsın diye
// yeni özellikler buna bakar. Yalnız "var" önbelleğe alınır; yoksa her seferinde yeniden bakılır (göç gelince açılsın).
// YD17.1 (K10b): Soğuk başlangıçta 80+ ayrı "SELECT col FROM tbl LIMIT 0" sondası yerine tek bir
// sqlite_master sorgusuyla tüm tablo ve sütunlar bir seferde okunur; göç sonradan eklenirse tekil sonda yine çalışır.

let bidonYok = new WeakMap();
let dbSutunlari = new WeakMap();
let taranmis = new WeakSet();
let izParaVarDb = new WeakSet();
let sorguYukuHazirDb = new WeakSet();
let sorguYukuYokZaman = new WeakMap();
const SORGU_YUKU_YOK_BEKLE_MS = 60 * 1000;
export const SORGU_YUKU_HAZIR_ANAHTAR = "sorgu_yuku_hazir";

function hamDb(db) {
  return (db && db._hamDb) || db;
}

function sutunKumesi(db) {
  const anahtar = hamDb(db);
  let kume = dbSutunlari.get(anahtar);
  if (!kume) {
    kume = new Set();
    dbSutunlari.set(anahtar, kume);
  }
  return kume;
}

/** CREATE TABLE DDL metninden sütun adlarını çıkarır (CHECK / PRIMARY KEY / UNIQUE / FOREIGN kısıtlarını atlar). */
function ddlSutunlari(sql) {
  const bas = sql.indexOf("(");
  const son = sql.lastIndexOf(")");
  if (bas < 0 || son <= bas) {
    return [];
  }
  const govde = sql.slice(bas + 1, son).replace(/--[^\n]*/g, "");
  const parcalar = [];
  let derinlik = 0;
  let tirnak = "";
  let parca = "";
  for (let i = 0; i < govde.length; i++) {
    const ch = govde[i];
    if (tirnak) {
      parca += ch;
      if (ch === tirnak) {
        tirnak = "";
      }
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") {
      tirnak = ch;
      parca += ch;
      continue;
    }
    if (ch === "(") {
      derinlik++;
      parca += ch;
    } else if (ch === ")") {
      derinlik--;
      parca += ch;
    } else if (ch === "," && derinlik === 0) {
      parcalar.push(parca);
      parca = "";
    } else {
      parca += ch;
    }
  }
  if (parca.trim()) {
    parcalar.push(parca);
  }
  const adlar = [];
  for (const p of parcalar) {
    const t = p.trim();
    if (!t || /^(PRIMARY|UNIQUE|CHECK|FOREIGN|CONSTRAINT)\b/i.test(t)) {
      continue;
    }
    const m = /^["`\[]?([A-Za-z_][A-Za-z0-9_]*)["`\]]?/.exec(t);
    if (m) {
      adlar.push(m[1]);
    }
  }
  return adlar;
}

/** Tek sorguda sqlite_master'dan tüm tabloların mevcut sütunlarını önbelleğe alır (soğuk /gun hızlandırması). */
export async function semaHazirla(db) {
  const anahtar = hamDb(db);
  if (!anahtar || taranmis.has(anahtar)) {
    return;
  }
  // Her istek kendi taramasını tamamlar. Yalnız başarılı sonuç diğer isteklere görünür.
  const bulunan = new Set();
  let izParaVar = false;
  try {
    const r = await db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'table'").all();
    if (r.success === false || !Array.isArray(r.results)) {
      return;
    }
    for (const row of r.results) {
      if (!row || !row.name || !row.sql) {
        continue;
      }
      const sqlMetin = String(row.sql);
      if (row.name === "olay" && sqlMetin.includes("TAHSILAT_ALINDI")) {
        izParaVar = true;
      }
      for (const col of ddlSutunlari(sqlMetin)) {
        bulunan.add(row.name + "." + col);
      }
    }
  } catch {
    // Tekil sonda kullanılabilir. Sonraki istek taramayı yeniden dener.
    return;
  }
  const kume = sutunKumesi(anahtar);
  for (const sutun of bulunan) {
    kume.add(sutun);
  }
  if (izParaVar) {
    izParaVarDb.add(anahtar);
  }
  taranmis.add(anahtar);
}

/** Sütun var mı (göç uygulanmış mı). Var bulununca hatırlanır; yoksa her seferinde yeniden bakılır. */
export async function sutunVar(db, tablo, sutun) {
  const anahtarDb = hamDb(db);
  const anahtar = tablo + "." + sutun;
  const kume = sutunKumesi(anahtarDb);
  if (kume.has(anahtar)) {
    return true;
  }
  if (!taranmis.has(anahtarDb)) {
    await semaHazirla(db);
    if (kume.has(anahtar)) {
      return true;
    }
    if (taranmis.has(anahtarDb)) {
      return false;
    }
  }
  try {
    await db.prepare("SELECT " + sutun + " FROM " + tablo + " LIMIT 0").all();
  } catch {
    return false;
  }
  kume.add(anahtar);
  return true;
}

/** Yalnız testler için: göç öncesini taklit ederken hatırlanan sütunları siler. */
export function sutunOnbellegiSifirla() {
  bidonYok = new WeakMap();
  dbSutunlari = new WeakMap();
  taranmis = new WeakSet();
  izParaVarDb = new WeakSet();
  sorguYukuHazirDb = new WeakSet();
  sorguYukuYokZaman = new WeakMap();
}

/** goc-patron.sql'in eklediği sütunlar (patron_cihaz tablosu bu fazda kullanılmaz). */
export const GOC_PATRON_SUTUNLARI = [
  ["kullanici", "patron"],
  ["kullanici", "olay_son_okunan"],
  ["yaghane", "hat_esik_dk"],
  ["yaghane", "kantar_acik"],
  ["yaghane", "kasa_acik"],
];

/** goc-patron.sql tamamen uygulanmış mı. */
export async function gocPatronVar(db) {
  for (const [tablo, sutun] of GOC_PATRON_SUTUNLARI) {
    if (!(await sutunVar(db, tablo, sutun))) {
      return false;
    }
  }
  return true;
}

/** goc-olay.sql uygulanmış mı (olay tablosu var mı). */
export async function gocOlayVar(db) {
  return sutunVar(db, "olay", "id");
}

/** patron_cihaz tablosu var mı (goc-patron.sql). */
export async function patronCihazVar(db) {
  return sutunVar(db, "patron_cihaz", "fcm");
}

/** goc-cari.sql'in eklediği tablo ve sütunlar (T3a: üretici kartı, cari hesap, teneke/bidon fiyatı). */
export const GOC_CARI_SUTUNLARI = [
  ["uretici", "id"],
  ["cari_hareket", "id"],
  ["sira", "uretici_id"],
  ["yaghane", "teneke16_kurus"],
  ["yaghane", "bidon5_kurus"],
];

/** goc-cari.sql tamamen uygulanmış mı. */
export async function gocCariVar(db) {
  for (const [tablo, sutun] of GOC_CARI_SUTUNLARI) {
    if (!(await sutunVar(db, tablo, sutun))) {
      return false;
    }
  }
  return true;
}

/** goc-kasa.sql'in eklediği tablolar (T4a: kasa defteri ve gün sonu kapanışı). */
export const GOC_KASA_SUTUNLARI = [
  ["kasa_hareket", "id"],
  ["gun_kapanis", "gun"],
];

/** goc-kasa.sql tamamen uygulanmış mı. */
export async function gocKasaVar(db) {
  for (const [tablo, sutun] of GOC_KASA_SUTUNLARI) {
    if (!(await sutunVar(db, tablo, sutun))) {
      return false;
    }
  }
  return true;
}

/** goc-kasa-acilis.sql (YD17.1 K1) uygulanmış mı: gün içi şifreli açılış devri tablosu. */
export async function gocKasaAcilisVar(db) {
  return sutunVar(db, "kasa_acilis", "gun");
}

/** goc-stok-2.sql (YD17.1 K8d) uygulanmış mı: yeşil bidon stok türü (BIDON_YESIL) ve eşiği. */
export async function gocStokYesilVar(db) {
  return sutunVar(db, "yaghane", "bidon_yesil_esik");
}

/** goc-hak-tank.sql (YD17.4 P5) uygulanmış mı: fabrikanın varsayılan hak yağı tankı. */
export async function gocHakTankVar(db) {
  return sutunVar(db, "yaghane", "varsayilan_hak_tank_id");
}

/** goc-iz-2.sql (YD39) tamamen uygulanmış mı: göç silinen_kullanici tablosunu en son kurar. */
export async function gocIz2Var(db) {
  return sutunVar(db, "silinen_kullanici", "id");
}

/** goc-iz-para.sql (YD17.4 P6) uygulanmış mı: olay.kod yeni para işlem kodlarını kabul ediyor mu. */
export async function gocIzParaVar(db) {
  const anahtar = hamDb(db);
  if (!anahtar) {
    return false;
  }
  if (izParaVarDb.has(anahtar)) {
    return true;
  }
  if (!taranmis.has(anahtar)) {
    await semaHazirla(db);
    if (izParaVarDb.has(anahtar)) {
      return true;
    }
  }
  try {
    const r = await db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'olay'").first();
    if (r && r.sql && String(r.sql).includes("TAHSILAT_ALINDI")) {
      izParaVarDb.add(anahtar);
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

/** goc-kantar.sql'in eklediği sira sütunları (T8: brüt / ara / dara tartım, şifreli plaka, kaynak). */
export const GOC_KANTAR_SUTUNLARI = [
  ["sira", "brut_kg"],
  ["sira", "ara_kg"],
  ["sira", "dara_kg"],
  ["sira", "plaka_sifreli"],
  ["sira", "tartim_kaynak"],
];

/** goc-kantar.sql tamamen uygulanmış mı. */
export async function gocKantarVar(db) {
  for (const [tablo, sutun] of GOC_KANTAR_SUTUNLARI) {
    if (!(await sutunVar(db, tablo, sutun))) {
      return false;
    }
  }
  return true;
}

/** goc-bakim.sql'in eklediği sütun ve tablolar (T13: makine ve bakım takibi). */
export const GOC_BAKIM_SUTUNLARI = [
  ["yaghane", "bakim_acik"],
  ["makine", "id"],
  ["bakim_kayit", "id"],
];

/** goc-bakim.sql tamamen uygulanmış mı. */
export async function gocBakimVar(db) {
  for (const [tablo, sutun] of GOC_BAKIM_SUTUNLARI) {
    if (!(await sutunVar(db, tablo, sutun))) {
      return false;
    }
  }
  return true;
}

/** goc-stok.sql'in eklediği sütun ve tablolar (T5: yağ deposu, ambalaj ve pirina). */
export const GOC_STOK_SUTUNLARI = [
  ["yaghane", "teneke16_esik"], ["yaghane", "bidon5_esik"],
  ["tank", "id"], ["stok_hareket", "id"],
  ["ambalaj_hareket", "id"], ["pirina", "gun"],
];

/** goc-stok.sql tamamen uygulanmış mı. */
export async function gocStokVar(db) {
  for (const [tablo, sutun] of GOC_STOK_SUTUNLARI) {
    if (!(await sutunVar(db, tablo, sutun))) {
      return false;
    }
  }
  return true;
}

/** goc-istasyon.sql'in eklediği sütunlar (YD3: havuz/göz, istasyon akışı, fiş türü, istasyon SMS anahtarları). */
export const GOC_ISTASYON_SUTUNLARI = [
  ["sira", "havuz_no"],
  ["sira", "goz_no"],
  ["yaghane", "istasyon_acik"],
  ["yaghane", "havuz_sayisi"],
  ["yaghane", "goz_sayisi"],
  ["yaghane", "fis_turu"],
  ["yaghane", "sms_kayit_acik"],
  ["yaghane", "sms_isleme_acik"],
];

/** goc-istasyon.sql tamamen uygulanmış mı. Yoksa istasyon akışı kapalı sayılır, uçlar bugünkü gibi çalışır. */
export async function gocIstasyonVar(db) {
  for (const [tablo, sutun] of GOC_ISTASYON_SUTUNLARI) {
    if (!(await sutunVar(db, tablo, sutun))) {
      return false;
    }
  }
  return true;
}

/** goc-kabul.sql'in eklediği sütun ve tablolar (YD12: araç kabulü, box, yer, bidon). */
export const GOC_KABUL_SUTUNLARI = [
  ["yaghane", "kabul_acik"],
  ["yaghane", "box_dara_kg"],
  ["kabul", "id"],
  ["sira", "kabul_id"],
  ["sira", "kap_turu"],
  ["sira", "yer_sifreli"],
  ["sira", "bidon_adet"],
  ["sira", "bidon_lt"],
];

/** goc-kabul.sql tamamen uygulanmış mı. Yoksa kabul akışı kapalı sayılır, uçlar bugünkü gibi çalışır. */
export async function gocKabulVar(db) {
  for (const [tablo, sutun] of GOC_KABUL_SUTUNLARI) {
    if (!(await sutunVar(db, tablo, sutun))) {
      return false;
    }
  }
  return true;
}

/** goc-arac.sql'in eklediği tablolar (YD14: kayıtlı araçlar, ara tartım geçmişi ve araç türü metası). */
export const GOC_ARAC_SUTUNLARI = [
  ["arac", "id"],
  ["kabul_tartim", "id"],
  ["kabul_meta", "kabul_id"],
];

/** goc-arac.sql tamamen uygulanmış mı. Yoksa araç uçları 503 GOC_GEREKLI döner, eski sistem değişmez. */
export async function gocAracVar(db) {
  for (const [tablo, sutun] of GOC_ARAC_SUTUNLARI) {
    if (!(await sutunVar(db, tablo, sutun))) {
      return false;
    }
  }
  return true;
}

/** goc-iz.sql'in eklediği sütun ve tablolar (YD15: iz kaydı, personel, kart özeti, nöbet, 10 dk düzeltme). */
export const GOC_IZ_SUTUNLARI = [
  ["cihaz", "ortak"],
  ["sira", "olusturma"],
  ["sira", "olusturan_cihaz_id"],
  ["sira", "olusturan_personel_id"],
  ["sira", "duzeltme_no"],
  ["kabul", "olusturan_cihaz_id"],
  ["kabul", "olusturan_personel_id"],
  ["olay", "cihaz_id"],
  ["olay", "personel_id"],
  ["olay", "kabul_id"],
  ["personel", "ad_sifreli"],
  ["personel_kart", "kart_ozet"],
  ["personel_kart", "kisa_kod"],
  ["nobet", "bitis_plan"],
];

/** goc-iz.sql tamamen uygulanmış mı. Yoksa iz/personel/nöbet uçları 503 GOC_GEREKLI döner, eski sistem değişmez. */
export async function gocIzVar(db) {
  for (const [tablo, sutun] of GOC_IZ_SUTUNLARI) {
    if (!(await sutunVar(db, tablo, sutun))) {
      return false;
    }
  }
  return true;
}

/** goc-dolum.sql'in eklediği sütun ve tablo (YD16: tank sayacı, kırılım, yeşil bidon litresi, SKT ay). */
export const GOC_DOLUM_SUTUNLARI = [
  ["yaghane", "yesil_bidon_lt"],
  ["yaghane", "skt_ay"],
  ["sira_dolum", "sira_id"],
  ["sira_dolum", "fark_onaylandi"],
];

/** goc-dolum.sql tamamen uygulanmış mı. Yoksa dolum nesnesi yok sayılır ve eski uçlar bozulmaz. */
export async function gocDolumVar(db) {
  for (const [tablo, sutun] of GOC_DOLUM_SUTUNLARI) {
    if (!(await sutunVar(db, tablo, sutun))) {
      return false;
    }
  }
  return true;
}

/** goc-dolum-2.sql'in eklediği sütunlar (YD16.1: fabrikadan verilen yeşil bidon fiyatı ve adedi). */
export const GOC_DOLUM_2_SUTUNLARI = [
  ["yaghane", "bidon_yesil_kurus"],
  ["sira_dolum", "yesil_fabrika_adet"],
];

/** goc-dolum-2.sql tamamen uygulanmış mı. Yoksa yesil_fabrika_adet yok sayılır ve YD16 davranışı aynen kalır. */
export async function gocDolum2Var(db) {
  for (const [tablo, sutun] of GOC_DOLUM_2_SUTUNLARI) {
    if (!(await sutunVar(db, tablo, sutun))) {
      return false;
    }
  }
  return true;
}

/** goc-duzeltme-sebep.sql (YD17) uygulanmış mı: kilo düzeltmesinin şifreli sebebi iz kaydına (olay) yazılır. */
export async function gocDuzeltmeSebepVar(db) {
  return sutunVar(db, "olay", "sebep_sifreli");
}

/** goc-durakla-2.sql (YD17) uygulanmış mı: duraklama süresi sira.durak_ms'te birikir, baslama değişmez. */
export async function gocDurakla2Var(db) {
  return sutunVar(db, "sira", "durak_ms");
}

/** Tahmine giren SELECT'lere eklenecek durak_ms sütunu (göç yoksa boş). onek: "s." gibi tablo takma adı. */
export async function durakSutunu(db, onek = "") {
  return (await gocDurakla2Var(db)) ? ", " + onek + "durak_ms" : "";
}

/** goc-destek-talep.sql'in eklediği sütun ve tablolar (YD18 D3 + D6). */
export const GOC_DESTEK_TALEP_SUTUNLARI = [
  ["hata_kaydi", "ariza_kodu"],
  ["destek_talep", "kod"],
  ["kota_sayac", "gun"],
];

/** goc-destek-talep.sql tamamen uygulanmış mı. */
export async function gocDestekTalepVar(db) {
  for (const [tablo, sutun] of GOC_DESTEK_TALEP_SUTUNLARI) {
    if (!(await sutunVar(db, tablo, sutun))) {
      return false;
    }
  }
  return true;
}

/** kota_sayac tablosu var mı (goc-destek-talep.sql). */
export async function gocKotaSayacVar(db) {
  return sutunVar(db, "kota_sayac", "gun");
}

/**
 * YD18.1: goc-sorgu-yuku.sql son satırdaki 'sorgu_yuku_hazir' işaretini yazdı mı?
 * Tablolar mevcut ama işaret yoksa (göç yarıda kalmışsa) false döner → sistem eski yolla doğru çalışır.
 * Yalnız true önbelleğe alınır; false iken göç uygulanınca anında açılır (tablo yoksa 0 ek sorgu).
 */
export async function gocSorguYukuHazir(db) {
  const anahtar = hamDb(db);
  if (!anahtar) {
    return false;
  }
  if (sorguYukuHazirDb.has(anahtar)) {
    return true;
  }
  if (!taranmis.has(anahtar)) {
    await semaHazirla(db);
  }
  const kume = sutunKumesi(anahtar);
  if (!kume.has("goc_durum.ad")) {
    const son = sorguYukuYokZaman.get(anahtar) || 0;
    const an = Date.now();
    if (son > 0 && an - son < SORGU_YUKU_YOK_BEKLE_MS) {
      return false;
    }
    if (son === 0) {
      // İlk sqlite_master taraması az önce yapıldı ve goc_durum yok; 60 sn ek LIMIT 0 sondası atma.
      sorguYukuYokZaman.set(anahtar, an);
      return false;
    }
    sorguYukuYokZaman.set(anahtar, an);
    if (!(await sutunVar(db, "goc_durum", "ad"))) {
      return false;
    }
  }
  try {
    const r = await db.prepare("SELECT 1 AS ok FROM goc_durum WHERE ad = ?").bind(SORGU_YUKU_HAZIR_ANAHTAR).first();
    if (r && Number(r.ok) === 1) {
      sorguYukuHazirDb.add(anahtar);
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

/**
 * YD39: stok YAZARKEN özet tabloları var mı. gocSorguYukuHazir geçici bir okuma hatasında false dönebilir; yazan yol buna
 * güvenirse hareket yazılır ama tank toplamı artmaz. Burada yalnız "tablo yok" false sayılır, öteki hata işlemi durdurur.
 */
export async function stokOzetiHazir(db) {
  if (await gocSorguYukuHazir(db)) {
    return true;
  }
  try {
    const r = await db.prepare("SELECT 1 AS ok FROM goc_durum WHERE ad = ?").bind(SORGU_YUKU_HAZIR_ANAHTAR).first();
    return Boolean(r && Number(r.ok) === 1);
  } catch (e) {
    if (/no such table|no such column/i.test(String(e && e.message))) {
      return false;
    }
    throw e;
  }
}

export async function gocBidonVar(db) {
  const key = hamDb(db);
  await semaHazirla(db);
  if (sutunKumesi(key).has("ambalaj_hareket.tur_id")) return true;
  const zaman = bidonYok.get(key);
  if (zaman && Date.now()-zaman<60000) return false;
  bidonYok.set(key,Date.now());
  if (zaman) return sutunVar(db,"ambalaj_hareket","tur_id");
  return false;
}

/** goc-goz-panel.sql'in eklediği tablolar (YD65: makine göz ayarı ve sıra-göz ataması). */
export const GOC_GOZ_SUTUNLARI = [
  ["goz_ayar", "yaghane_id"],
  ["goz_ayar", "acik"],
  ["goz_ayar", "adet"],
  ["goz_ayar", "hedef_kg"],
  ["goz_ayar", "en_cok_kg"],
  ["goz_ayar", "sure_dk"],
  ["sira_goz", "yaghane_id"],
  ["sira_goz", "goz_no"],
  ["sira_goz", "sira_id"],
  ["sira_goz", "baslama"],
];

/** goc-goz-panel.sql tamamen uygulanmış mı. Yoksa /gun aynı kalır, göz uçları 503 GOC_GEREKLI döner. */
export async function gocGozVar(db) {
  for (const [tablo, sutun] of GOC_GOZ_SUTUNLARI) {
    if (!(await sutunVar(db, tablo, sutun))) {
      return false;
    }
  }
  return true;
}

/** YD68-A yalnız sabit başlama ve eksiksiz göz geçmişiyle çalışır. */
export async function gocGozAkisVar(db) {
  const alanlar = [
    "sira.durak_ms", "yaghane.duraklama", "sira_goz.dolum_ms", "sira_goz.durak_baz_ms",
    "goz_gecmis.id", "goz_gecmis.yaghane_id", "goz_gecmis.sira_id", "goz_gecmis.baslama",
    "goz_gecmis.goz_no", "goz_gecmis.dolum_ms", "goz_gecmis.durak_baz_ms",
    "goz_gecmis.kapanis_ms", "goz_gecmis.neden", "goz_gecmis.bosaltma_geri_ms",
  ];
  await semaHazirla(db);
  const sutunlar = sutunKumesi(db);
  return alanlar.every(alan => sutunlar.has(alan));
}

/** YD70-B1: yağa verme yalnız göz akışı ve iki yag_ms sütunu da hazırken açılır. */
export async function gocGozYagVar(db) {
  if (!(await gocGozAkisVar(db))) {
    return false;
  }
  const sutunlar = sutunKumesi(db);
  return sutunlar.has("sira_goz.yag_ms") && sutunlar.has("goz_gecmis.yag_ms");
}

export async function gocHavuzVar(db) {
  await semaHazirla(db);
  const sutunlar = sutunKumesi(db);
  return ["dokuldu_ms", "havuz_rev", "durak_ms", "teslim"].every(ad => sutunlar.has("sira." + ad));
}
