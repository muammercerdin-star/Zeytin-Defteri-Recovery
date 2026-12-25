// YD18.1 — Sorgu yükü optimizasyonu (S1–S5): veri_surum / ozet_surum, 304 yolu, hazır işareti (goc_durum),
// 44 yazma ucu + statik rota kapsama bekçisi, 90 günlük kıyas, EXPLAIN tarama ölçümü ve kendini düzelten kontrol.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const { handle } = await import(join(root, "cloud/zeytin-sira/worker.js"));
const tohum = await import(join(root, "cloud/zeytin-sira/tohum.mjs"));
const { sutunOnbellegiSifirla } = await import(join(root, "cloud/zeytin-sira/src/sema.mjs"));
const { kotaBellekDurumu, kotaDurumSifirla } = await import(join(root, "cloud/zeytin-sira/src/kota.mjs"));
const { webSurumOnbellegiSifirla } = await import(join(root, "cloud/zeytin-sira/src/destek.mjs"));
const { temizle } = await import(join(root, "cloud/zeytin-sira/src/temizlik.mjs"));
const { smsZamanli } = await import(join(root, "cloud/zeytin-sira/src/sms.mjs"));
const { siraGunOzetOnbellegiSifirla, ozetleriDenetle } = await import(join(root, "cloud/zeytin-sira/src/ozet.mjs"));
const { sezonRandimanOzeti } = await import(join(root, "cloud/zeytin-sira/src/kabul.mjs"));
const { telegramDurumSifirla, telegramFetchAyarla } = await import(join(root, "cloud/zeytin-sira/src/telegram.mjs"));
const { kotaDbSar } = await import(join(root, "cloud/zeytin-sira/src/kota.mjs"));

const SITE = "https://sira.zeytindefteri.tr";
const TUZ = "test-tuzu-yd18-1-sorgu-yuku-0123456789abcd";
const DESTEK_ANAHTAR = "test-destek-anahtari-yd18-1-0123456789abcdef";
const SAAT = 60 * 60 * 1000;
const GUN_MS = 24 * SAAT;
const AD_SIFRELI = "1." + "A".repeat(44);
const MASKE_SIFRELI = "1." + "M".repeat(44);
const PLAKA_SIFRELI = "1." + "P".repeat(44);
const VERI_SIFRELI = "1." + "V".repeat(48);
const ACIK_ANAHTAR = "BA" + "A".repeat(85);
const ANAHTAR_IZI = "iz_12345678";

const TUM_GOCLER = [
  "schema.sql",
  "goc-sms.sql",
  "goc-istasyon.sql",
  "goc-yetki.sql",
  "goc-stok.sql",
  "goc-destek.sql",
  "goc-cihaz.sql",
  "goc-kabul.sql",
  "goc-arac.sql",
  "goc-iz.sql",
  "goc-dolum.sql",
  "goc-dolum-2.sql",
  "goc-duzeltme-sebep.sql",
  "goc-durakla-2.sql",
  "goc-kasa-acilis.sql",
  "goc-stok-2.sql",
  "goc-hak-tank.sql",
  "goc-iz-para.sql",
  "goc-destek-talep.sql",
];

let n = 0;
let bad = 0;
function check(ok, m) {
  n++;
  if (!ok) {
    bad++;
    console.log("FAIL " + m);
  }
}
function esit(a, b, m) {
  check(JSON.stringify(a) === JSON.stringify(b), m + ": " + JSON.stringify(a) + " beklenen " + JSON.stringify(b));
}

let opSayac = 0;
function op(onEk = "op") {
  opSayac++;
  return onEk + "-yd181-" + String(opSayac).padStart(6, "0");
}

async function ortamKur({ sorguYuku = "tam", simdi = Date.parse("2026-12-21T09:00:00Z"), assetsSurum = "zs-57" } = {}) {
  sutunOnbellegiSifirla();
  webSurumOnbellegiSifirla();
  const db = new D1();
  for (const f of TUM_GOCLER) {
    db.exec(readFileSync(join(root, "cloud/zeytin-sira", f), "utf8"));
  }
  const sorguSql = readFileSync(join(root, "cloud/zeytin-sira/goc-sorgu-yuku.sql"), "utf8");
  if (sorguYuku === "tam") {
    db.exec(sorguSql);
  } else if (sorguYuku === "yarim") {
    // Ek 1: tablolar ve goc_durum var ama 'sorgu_yuku_hazir' satırı YOK!
    const kes = sorguSql.indexOf("INSERT OR REPLACE INTO goc_durum");
    db.exec(sorguSql.slice(0, kes));
  }
  const a = tohum.argumanlar(["--fabrika", "Örnek Yağhane", "--kisa", "ortahan", "--ofis", "ofis1", "--havuzcu", "havuz1", "--tekrar", "2000"]);
  db.exec(await tohum.tohumSql(a, { ofis: "ofis-sifresi-1", havuzcu: "havuz-sifresi-1" }, simdi));
  db.exec("UPDATE kullanici SET patron = 1 WHERE kullanici_adi = 'ofis1'");
  let swSurum = assetsSurum;
  const env = {
    DB: db,
    GIZLI_TUZ: TUZ,
    DESTEK_ANAHTARI: DESTEK_ANAHTAR,
    SMS_WEBHOOK_URL: "https://ornek.invalid/sms",
    ASSETS: {
      async fetch() {
        return new Response('const SURUM = "' + swSurum + '";', { status: 200 });
      },
    },
  };
  const setSurum = (s) => {
    swSurum = s;
    webSurumOnbellegiSifirla();
  };
  const istek = async (yontem, yol, govde, cerez, ekBaslik = {}, an = simdi) => {
    const headers = { Origin: SITE, ...ekBaslik };
    if (cerez) {
      headers.Cookie = cerez;
    }
    if (govde !== undefined) {
      headers["Content-Type"] = "application/json";
    }
    const req = new Request(SITE + yol, {
      method: yontem,
      headers,
      body: govde === undefined ? undefined : JSON.stringify(govde),
    });
    const res = await handle(req, env, null, an);
    const metin = await res.text();
    let body = null;
    try {
      body = metin ? JSON.parse(metin) : null;
    } catch {
      body = metin;
    }
    return { status: res.status, body, headers: res.headers };
  };
  const g1 = await istek("POST", "/api/yaghane/giris", { kullanici_adi: "ofis1", sifre: "ofis-sifresi-1" });
  const O = (g1.headers.get("set-cookie") || "").split(";")[0];
  const g2 = await istek("POST", "/api/yaghane/giris", { kullanici_adi: "havuz1", sifre: "havuz-sifresi-1" });
  const H = (g2.headers.get("set-cookie") || "").split(";")[0];
  return { db, env, istek, O, H, simdi, setSurum };
}

/** EXPLAIN QUERY PLAN ile tek bir /gun isteğinin taranan satır üst sınırını ölçer (304 ve tam /gun için). */
async function gunOkumaOlc(db, fn) {
  const sorgular = [];
  const origPrep = db.prepare.bind(db);
  const tabloSayi = {};
  for (const r of db.db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()) {
    tabloSayi[r.name] = db.db.prepare('SELECT COUNT(*) AS n FROM "' + r.name + '"').get().n;
  }
  db.prepare = (sql) => {
    const st = origPrep(sql);
    const sar = (stmt, params = []) => ({
      bind: (...p) => sar(stmt.bind(...p), p),
      async first() {
        const res = await stmt.first();
        const plan = sql.trim().toUpperCase().startsWith("SELECT")
          ? db.db.prepare("EXPLAIN QUERY PLAN " + sql).all(...params).map((x) => x.detail).join(" | ")
          : "";
        sorgular.push({ sql: sql.replace(/\s+/g, " ").trim(), ret: res ? 1 : 0, plan });
        return res;
      },
      async all() {
        const res = await stmt.all();
        const plan = sql.trim().toUpperCase().startsWith("SELECT")
          ? db.db.prepare("EXPLAIN QUERY PLAN " + sql).all(...params).map((x) => x.detail).join(" | ")
          : "";
        sorgular.push({ sql: sql.replace(/\s+/g, " ").trim(), ret: (res.results || []).length, plan });
        return res;
      },
      async run() {
        const res = await stmt.run();
        sorgular.push({ sql: sql.replace(/\s+/g, " ").trim(), ret: 0, plan: "WRITE" });
        return res;
      },
    });
    return sar(st);
  };
  let sonuc;
  try {
    sonuc = await fn();
  } finally {
    db.prepare = origPrep;
  }
  let tahminiTarama = 0;
  for (const q of sorgular) {
    if (q.plan === "WRITE") {
      continue;
    }
    const parcalar = q.plan.split(" | ").filter((p) => /^(SEARCH|SCAN)\b/.test(p));
    if (parcalar.length === 0) {
      tahminiTarama += Math.max(1, q.ret);
      continue;
    }
    // PK / UNIQUE aramalarında her SEARCH adımı 1 satır, indeksli aramada dönen satır kadar sayılır.
    let qTarama = 0;
    for (const p of parcalar) {
      if (/PRIMARY KEY \(rowid=\?\)|sqlite_autoindex_\w+_1 \([^)]+=\?\)/.test(p) && !/>|\? AND/.test(p)) {
        qTarama += 1;
      } else {
        qTarama += Math.max(1, q.ret);
      }
    }
    tahminiTarama += qTarama;
  }
  return { sonuc, sorgular, tahminiTarama, tabloSayi };
}

// ===================================================================== S1a) Göçsüz çalışma (503 yok, 304 kapalı)
{
  const e = await ortamKur({ sorguYuku: "yok" });
  const r1 = await e.istek("GET", "/api/yaghane/gun", undefined, e.O);
  esit(r1.status, 200, "göçsüz /gun 200");
  esit(r1.headers.get("etag"), null, "göçsüz /gun ETag dönmez");
  const r2 = await e.istek("GET", "/api/yaghane/gun", undefined, e.O, { "If-None-Match": 'W/"v1-x"' });
  esit(r2.status, 200, "göçsüz /gun If-None-Match ile de 200 döner");
}

// ===================================================================== S1b) Ek 1: Tablolar var ama 'sorgu_yuku_hazir' işareti YOK → eski yol
{
  const e = await ortamKur({ sorguYuku: "yarim" });
  const r1 = await e.istek("GET", "/api/yaghane/gun", undefined, e.O);
  esit(r1.status, 200, "yarım göç /gun 200");
  esit(r1.headers.get("etag"), null, "Ek 1: işaret yokken ETag yok (eski yol)");
  const r2 = await e.istek("GET", "/api/yaghane/gun", undefined, e.O, { "If-None-Match": 'W/"v1-x"' });
  esit(r2.status, 200, "Ek 1: işaret yokken 304 dönmez");
  // Yazma da bozulmadan çalışır ve veri_surum'a dokunmaz
  const s1 = await e.istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 3, kg: 200 }, e.O);
  esit(s1.status, 201, "Ek 1: işaret yokken yazma normal çalışır");
  const vOnce = e.db.db.prepare("SELECT veri_surum FROM yaghane WHERE id = 1").get().veri_surum;
  esit(vOnce, 1, "Ek 1: işaret yokken veri_surum değişmez");

  // En son hazır işaretini yazınca anında açılır
  e.db.db.prepare("INSERT OR REPLACE INTO goc_durum (ad, zaman) VALUES ('sorgu_yuku_hazir', ?)").run(e.simdi);
  const r3 = await e.istek("GET", "/api/yaghane/gun", undefined, e.O);
  esit(r3.status, 200, "Ek 1: işaret yazılınca /gun 200");
  const etag = r3.headers.get("etag");
  check(Boolean(etag && etag.startsWith('W/"v1-')), "Ek 1: işaret yazılınca ETag hemen açılır: " + etag);
  const r4 = await e.istek("GET", "/api/yaghane/gun", undefined, e.O, { "If-None-Match": etag });
  esit(r4.status, 304, "Ek 1: işaret sonrası 304 aktif");
}

// ===================================================================== S1c) 304 yolu ≤ 5 satır, gün dönümü, web_surum, destek oturumu
{
  const e = await ortamKur({ sorguYuku: "tam" });
  const r1 = await e.istek("GET", "/api/yaghane/gun", undefined, e.O);
  esit(r1.status, 200, "tam göç /gun 200");
  const etag = r1.headers.get("etag");
  check(Boolean(etag && etag.startsWith('W/"v1-')), "ETag döndü: " + etag);
  esit(r1.headers.get("x-sunucu-zaman"), String(e.simdi), "200 X-Sunucu-Zaman başlığı");
  esit(r1.headers.get("vary"), "Cookie", "Vary: Cookie başlığı");

  // Sıcak 304 satır okuma ölçümü (hem kota sayacı farkı hem EXPLAIN)
  const kotaOnce = kotaBellekDurumu(e.db).rows_read;
  const olc = await gunOkumaOlc(e.db, () => e.istek("GET", "/api/yaghane/gun", undefined, e.O, { "If-None-Match": etag }, e.simdi + 15000));
  esit(olc.sonuc.status, 304, "aynı ETag ile 304");
  esit(olc.sonuc.body, null, "304 gövdesi boş");
  esit(olc.sonuc.headers.get("x-sunucu-zaman"), String(e.simdi + 15000), "304 X-Sunucu-Zaman güncel");
  esit(olc.sonuc.headers.get("etag"), etag, "304 aynı ETag döner");
  const kotaOkuma = kotaBellekDurumu(e.db).rows_read - kotaOnce;
  check(olc.sorgular.length === 1, "sıcak 304 tek D1 sorgusu atar: " + olc.sorgular.length);
  check(olc.tahminiTarama <= 5, "sıcak 304 EXPLAIN taranan satır ≤ 5 (" + olc.tahminiTarama + ")");
  check(kotaOkuma <= 5, "sıcak 304 kota rows_read ≤ 5 (" + kotaOkuma + ")");

  // Farklı rol (havuzcu) ofis ETag'iyle 304 ALMAZ
  const rH = await e.istek("GET", "/api/yaghane/gun", undefined, e.H, { "If-None-Match": etag });
  esit(rH.status, 200, "farklı rol (havuzcu) ofis ETag'iyle 304 almaz");
  check(rH.headers.get("etag") !== etag, "havuzcu ETag'i ofis ETag'inden farklı");

  // Gün dönümünde (04:59 → 05:01 TR) ETag değişir
  const T0459 = Date.parse("2026-12-22T01:59:00Z"); // 04:59 TR -> 2026-12-21
  const T0501 = Date.parse("2026-12-22T02:01:00Z"); // 05:01 TR -> 2026-12-22
  const r0459 = await e.istek("GET", "/api/yaghane/gun", undefined, e.O, { "If-None-Match": etag }, T0459);
  esit(r0459.status, 304, "04:59 TR hâlâ aynı gün -> 304");
  const r0501 = await e.istek("GET", "/api/yaghane/gun", undefined, e.O, { "If-None-Match": etag }, T0501);
  esit(r0501.status, 200, "05:01 TR gün dönümü -> 200");
  esit(r0501.body.gun, "2026-12-22", "05:01 TR yeni gün");

  // web_surum değişince ETag değişir
  const etag0501 = r0501.headers.get("etag");
  e.setSurum("zs-58");
  const rWs = await e.istek("GET", "/api/yaghane/gun", undefined, e.O, { "If-None-Match": etag0501 }, T0501 + 5000);
  esit(rWs.status, 200, "web_surum değişince 304 yerine 200");
  esit(rWs.body.web_surum, "zs-58", "yeni web_surum döndü");
}

// ===================================================================== S1d) 44 yazma ucu + 2 cron veri_surum testi + statik rota bekçisi
const GUN_ETKILEYEN_UCLAR = [
  "POST /api/yaghane/sira",
  "PUT /api/yaghane/sira/:id/maske",
  "POST /api/yaghane/sira/:id/baslat",
  "POST /api/yaghane/sira/:id/bitti",
  "POST /api/yaghane/sira/:id/yag",
  "POST /api/yaghane/sira/:id/iptal",
  "POST /api/yaghane/sira/:id/tasi",
  "POST /api/yaghane/sira/:id/geri",
  "POST /api/yaghane/sira/:id/duzelt",
  "POST /api/yaghane/sira/:id/teslim",
  "POST /api/yaghane/sira/:id/tartim",
  "POST /api/yaghane/sira/:id/parca",
  "POST /api/yaghane/durakla",
  "PUT /api/yaghane/ayar",
  "PUT /api/yaghane/anahtar",
  "POST /api/yaghane/kabul",
  "POST /api/yaghane/kabul/:id/parca",
  "POST /api/yaghane/kabul/:id/dara",
  "POST /api/yaghane/kabul/:id/kapat",
  "POST /api/yaghane/kabul/:id/iptal",
  "POST /api/yaghane/depo",
  "POST /api/yaghane/ambalaj",
  "POST /api/yaghane/bakim/makine",
  "PUT /api/yaghane/bakim/makine/:id",
  "POST /api/yaghane/bakim/makine/:id/sayac",
  "POST /api/yaghane/bakim/kayit",
  "POST /api/yaghane/bakim/kayit/:id/iptal",
  "PUT /api/yaghane/sms/ayar",
  "POST /api/yaghane/sms/kayit",
  "POST /api/yaghane/sms/gonder",
  "POST /api/yaghane/sms/temizle",
  "POST /api/kur/esles",
  "POST /api/yaghane/cihazlar/davet",
  "POST /api/yaghane/cihazlar/davet/:id/onayla",
  "POST /api/yaghane/cihazlar/davet/:id/reddet",
  "PUT /api/yaghane/cihazlar/:id/ortak",
  "DELETE /api/yaghane/cihazlar/:id",
  "POST /api/yaghane/kurtarma-karti",
  "POST /api/yaghane/nobet/baslat",
  "POST /api/yaghane/nobet/bitir",
  "POST /api/destek/yaghane/:id/yenile",
  "POST /api/destek/yaghane/:id/oturum",
  "DELETE /api/destek/yaghane/:id/oturum",
  "POST /api/yaghane/cikis", // yalnız destek oturumu çıkışı
];

const GUN_ETKILEMEYEN_UCLAR = [
  "POST /api/yaghane/giris",
  "POST /api/yaghane/hata",
  "POST /api/yaghane/olaylar/okundu",
  "POST /api/yaghane/patron/cihaz",
  "DELETE /api/yaghane/patron/cihaz",
  "POST /api/yaghane/patron/ayar",
  "POST /api/yaghane/yedek",
  "POST /api/yaghane/kullanicilar",
  "PUT /api/yaghane/kullanicilar/:id/sifre",
  "DELETE /api/yaghane/kullanicilar/:id",
  "POST /api/yaghane/uretici",
  "PUT /api/yaghane/uretici/:id",
  "POST /api/yaghane/cari",
  "POST /api/yaghane/kasa",
  "POST /api/yaghane/kasa/:id/duzelt",
  "POST /api/yaghane/kasa/:id/iptal",
  "POST /api/yaghane/gun-kapanis",
  "POST /api/yaghane/kasa-acilis",
  "POST /api/yaghane/pirina",
  "POST /api/yaghane/arac",
  "POST /api/yaghane/arac/:id/bos-agirlik",
  "PUT /api/yaghane/arac/:id",
  "DELETE /api/yaghane/arac/:id",
  "POST /api/yaghane/personel",
  "POST /api/yaghane/personel/:id/kart-yenile",
  "PUT /api/yaghane/personel/:id",
  "DELETE /api/yaghane/personel/:id",
  "POST /api/yaghane/destek/talep",
  "PUT /api/yaghane/destek/talep/:id/sonuc",
  "POST /api/destek/giris",
  "POST /api/destek/cikis",
  "POST /api/destek/cikis-hepsi",
  "PUT /api/destek/talep/:id",
  "POST /api/kur/durum",
  "POST /api/kur/tamamla",
  "POST /api/sira/bul",
  "POST /api/sira/:token/bildirim",
  "DELETE /api/sira/:token/bildirim",
  "POST /api/sira/:token/fcm",
  "DELETE /api/sira/:token/fcm",
];

// Statik rota bekçisi: src/*.mjs içindeki bütün POST/PUT/DELETE yolları iki listeden birinde olmalı.
{
  const bilinen = new Set([...GUN_ETKILEYEN_UCLAR, ...GUN_ETKILEMEYEN_UCLAR]);
  const kaynakDosyalar = [
    "api.mjs",
    "arac.mjs",
    "bakim.mjs",
    "cihaz.mjs",
    "destek.mjs",
    "iz.mjs",
    "kabul.mjs",
    "sms.mjs",
    "stok.mjs",
    "talep.mjs",
  ];
  const eksik = [];
  for (const d of kaynakDosyalar) {
    const metin = readFileSync(join(root, "cloud/zeytin-sira/src", d), "utf8");
    const sabit = /yol === "(\/api\/[^"]+)" && yontem === "(POST|PUT|DELETE)"/g;
    let m;
    while ((m = sabit.exec(metin)) !== null) {
      const anahtar = m[2] + " " + m[1];
      if (!bilinen.has(anahtar)) {
        eksik.push(d + ": " + anahtar);
      }
    }
  }
  esit(eksik, [], "statik rota bekçisi: sınıflandırılmamış yazma ucu yok");
  esit(GUN_ETKILEYEN_UCLAR.length, 44, "44 /gun etkileyen yazma ucu tanımlı");
}

// Canlı test: 44 ucun her birini çağırıp veri_surum artışı + ETag kırılmasını doğrula
{
  const e = await ortamKur({ sorguYuku: "tam" });
  const testEdilen = new Set();
  const surumOku = () => Number(e.db.db.prepare("SELECT veri_surum FROM yaghane WHERE id = 1").get().veri_surum);

  async function surumArttiMi(ad, fn) {
    const gOnce = await e.istek("GET", "/api/yaghane/gun", undefined, e.O);
    const etagOnce = gOnce.headers.get("etag");
    const vOnce = surumOku();
    const res = await fn();
    const vSonra = surumOku();
    check(res && res.status >= 200 && res.status < 300, ad + " 2xx döndü (" + (res && res.status) + ": " + JSON.stringify(res && res.body) + ")");
    check(vSonra > vOnce, ad + " veri_surum artırdı (" + vOnce + " -> " + vSonra + ")");
    const gSonra = await e.istek("GET", "/api/yaghane/gun", undefined, e.O, { "If-None-Match": etagOnce });
    esit(gSonra.status, 200, ad + " sonrası eski ETag 304 değil 200 döner");
    check(gSonra.headers.get("etag") !== etagOnce, ad + " yeni ETag üretti");
    testEdilen.add(ad);
    return res;
  }

  // 1) Anahtar + ayarlar (tüm modülleri aç)
  await surumArttiMi("PUT /api/yaghane/anahtar", () =>
    e.istek("PUT", "/api/yaghane/anahtar", { iz: ANAHTAR_IZI }, e.O)
  );
  await surumArttiMi("PUT /api/yaghane/ayar", () =>
    e.istek("PUT", "/api/yaghane/ayar", {
      kasa_acik: 1,
      kantar_acik: 1,
      kabul_acik: 1,
      bakim_acik: 1,
      destek_izni: 1,
      ucret_kg: 5,
    }, e.O)
  );
  const izHdr = { "X-Anahtar-Izi": ANAHTAR_IZI };

  // 2) Sıra & kantar (13 uç)
  const s1 = await surumArttiMi("POST /api/yaghane/sira", () =>
    e.istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 5, kg: 300, ad_sifreli: AD_SIFRELI }, e.O, izHdr)
  );
  const s2 = await e.istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 6, kg: 400 }, e.O);
  const s3 = await e.istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 4, kg: 2500, brut_kg: 2500, ad_sifreli: AD_SIFRELI, plaka_sifreli: PLAKA_SIFRELI }, e.O, izHdr);
  const s4 = await e.istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 4, kg: 2000, brut_kg: 2000 }, e.O);

  await surumArttiMi("PUT /api/yaghane/sira/:id/maske", () =>
    e.istek("PUT", "/api/yaghane/sira/" + s1.body.id + "/maske", { ad_maske: MASKE_SIFRELI }, e.O, izHdr)
  );
  await surumArttiMi("POST /api/yaghane/sira/:id/tasi", () =>
    e.istek("POST", "/api/yaghane/sira/" + s2.body.id + "/tasi", { op_id: op(), yon: "yukari" }, e.O)
  );
  await surumArttiMi("POST /api/yaghane/sira/:id/duzelt", () =>
    e.istek("POST", "/api/yaghane/sira/" + s1.body.id + "/duzelt", { op_id: op(), kasa: 5, kg: 320 }, e.O)
  );
  await surumArttiMi("POST /api/yaghane/sira/:id/baslat", () =>
    e.istek("POST", "/api/yaghane/sira/" + s1.body.id + "/baslat", { op_id: op() }, e.O)
  );
  await surumArttiMi("POST /api/yaghane/durakla", () =>
    e.istek("POST", "/api/yaghane/durakla", { durakla: true }, e.O)
  );
  // Devam ettir ki bitti yapılabilsin
  await e.istek("POST", "/api/yaghane/durakla", { durakla: false }, e.O, {}, e.simdi + 60000);

  await surumArttiMi("POST /api/yaghane/sira/:id/bitti", () =>
    e.istek("POST", "/api/yaghane/sira/" + s1.body.id + "/bitti", { op_id: op() }, e.O, {}, e.simdi + 120000)
  );
  await surumArttiMi("POST /api/yaghane/sira/:id/yag", () =>
    e.istek("POST", "/api/yaghane/sira/" + s1.body.id + "/yag", { op_id: op(), yag_kg: 64 }, e.O, {}, e.simdi + 130000)
  );
  // YD36: gövdesiz teslim yalnız kasa kapalıyken vardır.
  e.db.exec("UPDATE yaghane SET kasa_acik=0 WHERE id=1");
  await surumArttiMi("POST /api/yaghane/sira/:id/teslim", () =>
    e.istek("POST", "/api/yaghane/sira/" + s1.body.id + "/teslim", { op_id: op() }, e.O, {}, e.simdi + 140000)
  );
  await surumArttiMi("POST /api/yaghane/sira/:id/geri", () =>
    e.istek("POST", "/api/yaghane/sira/" + s1.body.id + "/geri", { op_id: op(), beklenen: "teslim" }, e.O, {}, e.simdi + 150000)
  );
  e.db.exec("UPDATE yaghane SET kasa_acik=1 WHERE id=1");
  await surumArttiMi("POST /api/yaghane/sira/:id/iptal", () =>
    e.istek("POST", "/api/yaghane/sira/" + s2.body.id + "/iptal", { op_id: op() }, e.O)
  );
  await surumArttiMi("POST /api/yaghane/sira/:id/tartim", () =>
    e.istek("POST", "/api/yaghane/sira/" + s3.body.id + "/tartim", { op_id: op(), brut_kg: 2500, dara_kg: 1500 }, e.O)
  );
  await surumArttiMi("POST /api/yaghane/sira/:id/parca", () =>
    e.istek("POST", "/api/yaghane/sira/" + s4.body.id + "/parca", { op_id: op(), ara_kg: 1200 }, e.O)
  );

  // 3) Mal kabul (5 uç)
  const kDok = await surumArttiMi("POST /api/yaghane/kabul", () =>
    e.istek("POST", "/api/yaghane/kabul", { op_id: op(), tur: "dokme", plaka_sifreli: PLAKA_SIFRELI, brut_kg: 2500 }, e.O, izHdr)
  );
  await surumArttiMi("POST /api/yaghane/kabul/:id/dara", () =>
    e.istek("POST", "/api/yaghane/kabul/" + kDok.body.kabul.id + "/dara", { op_id: op(), dara_kg: 1500 }, e.O)
  );
  const kParc = await e.istek("POST", "/api/yaghane/kabul", { op_id: op(), tur: "parcali", plaka_sifreli: PLAKA_SIFRELI, brut_kg: 3000 }, e.O, izHdr);
  await surumArttiMi("POST /api/yaghane/kabul/:id/parca", () =>
    e.istek("POST", "/api/yaghane/kabul/" + kParc.body.kabul.id + "/parca", { op_id: op(), ad_sifreli: AD_SIFRELI, kap: "kasa", kasa: 5, tartilan_kg: 300, tartim_yontemi: "kucuk_kantar" }, e.O, izHdr)
  );
  await surumArttiMi("POST /api/yaghane/kabul/:id/kapat", () =>
    e.istek("POST", "/api/yaghane/kabul/" + kParc.body.kabul.id + "/kapat", { op_id: op() }, e.O)
  );
  const kIpt = await e.istek("POST", "/api/yaghane/kabul", { op_id: op(), tur: "parcali", plaka_sifreli: PLAKA_SIFRELI }, e.O, izHdr);
  await surumArttiMi("POST /api/yaghane/kabul/:id/iptal", () =>
    e.istek("POST", "/api/yaghane/kabul/" + kIpt.body.kabul.id + "/iptal", { op_id: op() }, e.O)
  );

  // 4) Depo ve ambalaj stoğu (2 uç)
  await surumArttiMi("POST /api/yaghane/depo", () =>
    e.istek("POST", "/api/yaghane/depo", { islem: "tank_ekle", ad: "Tank 1", tur: "HAK", kapasite_lt: 5000 }, e.O)
  );
  await surumArttiMi("POST /api/yaghane/ambalaj", () =>
    e.istek("POST", "/api/yaghane/ambalaj", { op_id: op(), tur: "TENEKE16", yon: "GIRIS", adet: 50, aciklama_sifreli: VERI_SIFRELI }, e.O, izHdr)
  );

  // 5) Makine ve bakım (5 uç)
  const mk = await surumArttiMi("POST /api/yaghane/bakim/makine", () =>
    e.istek("POST", "/api/yaghane/bakim/makine", { ad: "Dekantör 1", tur: "DEKANTOR", periyot_saat: 500 }, e.O)
  );
  await surumArttiMi("PUT /api/yaghane/bakim/makine/:id", () =>
    e.istek("PUT", "/api/yaghane/bakim/makine/" + mk.body.makine.id, { periyot_saat: 400, surum: mk.body.makine.surum }, e.O)
  );
  await surumArttiMi("POST /api/yaghane/bakim/makine/:id/sayac", () =>
    e.istek("POST", "/api/yaghane/bakim/makine/" + mk.body.makine.id + "/sayac", { guncel_saat: 100, surum: mk.body.makine.surum + 1 }, e.O)
  );
  const bk = await surumArttiMi("POST /api/yaghane/bakim/kayit", () =>
    e.istek("POST", "/api/yaghane/bakim/kayit", { op_id: op(), makine_id: mk.body.makine.id, tur: "PERIYODIK", veri_sifreli: VERI_SIFRELI }, e.O, izHdr)
  );
  await surumArttiMi("POST /api/yaghane/bakim/kayit/:id/iptal", () =>
    e.istek("POST", "/api/yaghane/bakim/kayit/" + bk.body.kayit.id + "/iptal", { veri_sifreli: VERI_SIFRELI }, e.O, izHdr)
  );

  // 6) Otomatik SMS (4 uç)
  await surumArttiMi("PUT /api/yaghane/sms/ayar", () =>
    e.istek("PUT", "/api/yaghane/sms/ayar", { sms_acik: 1, sms_saglayici: "webhook", sms_kayit_acik: 1 }, e.O)
  );
  await surumArttiMi("POST /api/yaghane/sms/kayit", () =>
    e.istek("POST", "/api/yaghane/sms/kayit", {
      sira_id: s3.body.id,
      paketler: [{ tur: "KAYIT_ALINDI", tel_sifreli: VERI_SIFRELI }],
    }, e.O, izHdr)
  );
  const bek = await e.istek("GET", "/api/yaghane/sms/bekleyen", undefined, e.O);
  const smsId = bek.body.bekleyen[0].id;
  // Webhook sahte fetch
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('{"ok":true}', { status: 200 });
  try {
    await surumArttiMi("POST /api/yaghane/sms/gonder", () =>
      e.istek("POST", "/api/yaghane/sms/gonder", { id: smsId, tel: "905321112233" }, e.O)
    );
  } finally {
    globalThis.fetch = origFetch;
  }
  await surumArttiMi("POST /api/yaghane/sms/temizle", () =>
    e.istek("POST", "/api/yaghane/sms/temizle", {}, e.O)
  );

  // 7) Cihaz eşleşme & nöbet (9 uç)
  await surumArttiMi("POST /api/yaghane/kurtarma-karti", () =>
    e.istek("POST", "/api/yaghane/kurtarma-karti", {}, e.O)
  );
  const dv1 = await surumArttiMi("POST /api/yaghane/cihazlar/davet", () =>
    e.istek("POST", "/api/yaghane/cihazlar/davet", { ad: "Kantar 1", rol: "kantar", patron_acik_anahtar: ACIK_ANAHTAR }, e.O)
  );
  const es1 = await surumArttiMi("POST /api/kur/esles", () =>
    e.istek("POST", "/api/kur/esles", { belirtec: dv1.body.belirtec, cihaz_acik_anahtar: ACIK_ANAHTAR })
  );
  const on1 = await surumArttiMi("POST /api/yaghane/cihazlar/davet/:id/onayla", () =>
    e.istek("POST", "/api/yaghane/cihazlar/davet/" + dv1.body.id + "/onayla", {
      patron_acik_anahtar: ACIK_ANAHTAR,
      sifreli_anahtar: "1." + "S".repeat(60),
    }, e.O)
  );
  const tam1 = await e.istek("POST", "/api/kur/tamamla", {
    belirtec: dv1.body.belirtec,
    eslesme_jetonu: es1.body.eslesme_jetonu,
  });
  const C1 = (tam1.headers.get("set-cookie") || "").split(";")[0];

  // Cihaz oturumu 304 satır ölçümü (<= 5 satır)
  const gC1 = await e.istek("GET", "/api/yaghane/gun", undefined, C1);
  esit(gC1.status, 200, "cihaz oturumu /gun 200");
  const olcC1 = await gunOkumaOlc(e.db, () =>
    e.istek("GET", "/api/yaghane/gun", undefined, C1, { "If-None-Match": gC1.headers.get("etag") }, e.simdi + 10000)
  );
  esit(olcC1.sonuc.status, 304, "cihaz oturumu 304");
  check(olcC1.tahminiTarama <= 5, "cihaz oturumu 304 tarama ≤ 5 (" + olcC1.tahminiTarama + ")");

  const dv2 = await e.istek("POST", "/api/yaghane/cihazlar/davet", { ad: "Havuz 2", rol: "havuz", patron_acik_anahtar: ACIK_ANAHTAR }, e.O);
  await surumArttiMi("POST /api/yaghane/cihazlar/davet/:id/reddet", () =>
    e.istek("POST", "/api/yaghane/cihazlar/davet/" + dv2.body.id + "/reddet", {}, e.O)
  );
  await surumArttiMi("PUT /api/yaghane/cihazlar/:id/ortak", () =>
    e.istek("PUT", "/api/yaghane/cihazlar/" + on1.body.cihaz_id + "/ortak", { ortak: 1 }, e.O)
  );
  const per = await e.istek("POST", "/api/yaghane/personel", { ad_sifreli: AD_SIFRELI, gorev_sifreli: AD_SIFRELI }, e.O, izHdr);
  await surumArttiMi("POST /api/yaghane/nobet/baslat", () =>
    e.istek("POST", "/api/yaghane/nobet/baslat", { personel_id: per.body.personel.id }, C1)
  );
  await surumArttiMi("POST /api/yaghane/nobet/bitir", () =>
    e.istek("POST", "/api/yaghane/nobet/bitir", {}, C1)
  );
  await surumArttiMi("DELETE /api/yaghane/cihazlar/:id", () =>
    e.istek("DELETE", "/api/yaghane/cihazlar/" + on1.body.cihaz_id, undefined, e.O)
  );

  // 8) Uzaktan destek (4 uç)
  const kg = await e.istek("POST", "/api/destek/giris", { anahtar: DESTEK_ANAHTAR });
  const K = (kg.headers.get("set-cookie") || "").split(";")[0];
  await surumArttiMi("POST /api/destek/yaghane/:id/yenile", () =>
    e.istek("POST", "/api/destek/yaghane/1/yenile", {}, K)
  );
  const do1 = await surumArttiMi("POST /api/destek/yaghane/:id/oturum", () =>
    e.istek("POST", "/api/destek/yaghane/1/oturum", {}, K)
  );
  const D1O = (do1.headers.get("set-cookie") || "").split(";")[0];
  // Destek oturumu asla 304 almaz
  const gd1 = await e.istek("GET", "/api/yaghane/gun", undefined, D1O);
  const gd2 = await e.istek("GET", "/api/yaghane/gun", undefined, D1O, { "If-None-Match": gd1.headers.get("etag") });
  esit(gd2.status, 200, "destek oturumu If-None-Match gönderse bile 304 almaz");

  await surumArttiMi("POST /api/yaghane/cikis", () =>
    e.istek("POST", "/api/yaghane/cikis", {}, D1O)
  );
  await e.istek("POST", "/api/destek/yaghane/1/oturum", {}, K);
  await surumArttiMi("DELETE /api/destek/yaghane/:id/oturum", () =>
    e.istek("DELETE", "/api/destek/yaghane/1/oturum", undefined, K)
  );

  const testEdilmeyen = GUN_ETKILEYEN_UCLAR.filter((u) => !testEdilen.has(u));
  esit(testEdilmeyen, [], "44 /gun etkileyen yazma ucunun tamamı canlı doğrulandı");

  // 9) Cron işleri: temizle ve smsZamanli
  const vCronOnce = surumOku();
  // YD19.4: teslim edilmemiş işin şifreli adı 7 gün durur; sürüm artışını ad silinen ana (8. gün) göre sına.
  await temizle(e.db, e.simdi + 8 * GUN_MS);
  check(surumOku() > vCronOnce, "temizle() ad siliminde (7 gün üst sınır) veri_surum artırdı");

  e.db.db.prepare(
    "INSERT INTO sms_kuyruk (yaghane_id, sira_id, olay_tur, tel_sifreli, durum, olusturma_zaman) VALUES (1, ?, 'SIKIM_BITTI', ?, 'BEKLIYOR', ?)"
  ).run(s3.body.id, VERI_SIFRELI, e.simdi - 2 * GUN_MS);
  const vSmsOnce = surumOku();
  await smsZamanli(e.env, e.simdi);
  check(surumOku() > vSmsOnce, "smsZamanli() zaman aşımında veri_surum artırdı");
}

// ===================================================================== Ortak 90 günlük veri üretici (kıyas ve EXPLAIN)
async function doksanGunOrtam(sorguYuku, simdi = Date.parse("2026-12-21T09:00:00Z")) {
  const e = await ortamKur({ sorguYuku: "yok", simdi });
  e.db.exec("UPDATE yaghane SET kasa_acik=1, kantar_acik=1, bakim_acik=1, istasyon_acik=1, kabul_acik=1, sms_acik=1 WHERE id=1");
  e.db.exec("INSERT INTO tank (yaghane_id, ad, tur, kapasite_lt, aktif) VALUES (1, 'Hak Tank 1', 'HAK', 15000, 1), (1, 'Emanet 1', 'EMANET', 10000, 1)");
  e.db.exec(
    "INSERT INTO makine (yaghane_id, ad, tur, periyot_saat, sayac_baz_saat, sayac_baz_zaman, son_bakim_saat, aktif, surum) " +
      "VALUES (1, 'Dekantör 1', 'DEKANTOR', 500, 10, " + (simdi - 45 * GUN_MS) + ", 5, 1, 1)"
  );
  // 90 gün × 50 sıra = 4.500 sıra, 2.250 kabul, 1.500 stok_hareket, 1.500 ambalaj_hareket (+ 1 eski gun_ozet satırı)
  e.db.exec("INSERT INTO gun_ozet (yaghane_id, gun, toplam_kg, toplam_yag_kg, islem_sayisi) VALUES (1, '2026-09-10', 10000, 2000, 25)");
  e.db.exec("BEGIN");
  let sid = 0;
  for (let g = 0; g < 90; g++) {
    const t = simdi - g * GUN_MS;
    const gun = new Date(t + 3 * SAAT - 5 * SAAT).toISOString().slice(0, 10);
    for (let i = 0; i < 50; i++) {
      sid++;
      const bitti = g > 0 || i < 35;
      // Geçmiş 3 günden 2 teslim edilmemiş satır bırak (devir penceresi testi)
      const teslim = g > 3 ? t + 3600000 : (g > 0 ? (i < 48 ? t + 3600000 : null) : (i < 25 ? t + 3600000 : null));
      const durum = bitti ? "bitti" : (i === 35 ? "isleniyor" : "sirada");
      const yag = bitti ? (i % 10 === 0 ? null : 70) : null;
      const durakMs = bitti && i % 7 === 0 ? 120000 : 0;
      const bas = bitti || durum === "isleniyor" ? t - 2400000 : null;
      const bit = bitti ? t - 600000 : null;
      let kid = null;
      if (i % 2 === 0) {
        const kd = g > 0 ? (g === 1 && i === 0 ? "isim_bekliyor" : "tamam") : (i < 6 ? "isim_bekliyor" : "tamam");
        const kr = e.db.db
          .prepare("INSERT INTO kabul (yaghane_id, gun, tur, durum, olusturma, brut_kg, dara_kg, net_kg) VALUES (1, ?, 'dokme', ?, ?, 2500, 1500, 1000)")
          .run(gun, kd, t);
        kid = Number(kr.lastInsertRowid);
      }
      e.db.db
        .prepare(
          "INSERT INTO sira (yaghane_id, gun, sira_no, konum, kod, token, kasa, kap, kg, durum, gelis, baslama, bitis, teslim, yag_kg, durak_ms, kabul_id, olusturma) " +
            "VALUES (1, ?, ?, ?, ?, ?, 6, 'kasa', 350, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
        )
        .run(gun, i + 1, i + 1, String(1000 + (sid % 9000)), "t" + String(sid).padStart(21, "0"), durum, t, bas, bit, teslim, yag, durakMs, kid, t);
      if (i % 3 === 0) {
        const tankId = i % 6 === 0 ? 1 : 2;
        e.db.db
          .prepare("INSERT INTO stok_hareket (yaghane_id, tank_id, zaman, lt, yon, op_id, silindi) VALUES (1, ?, ?, 10, 'GIRIS', ?, 0)")
          .run(tankId, t, "sh-" + sid);
        e.db.db
          .prepare("INSERT INTO ambalaj_hareket (yaghane_id, tur, adet, yon, zaman, op_id, silindi) VALUES (1, 'TENEKE16', 2, 'GIRIS', ?, ?, 0)")
          .run(t, "ah-" + sid);
      }
    }
  }
  e.db.exec("COMMIT");
  if (sorguYuku === "tam") {
    e.db.exec(readFileSync(join(root, "cloud/zeytin-sira/goc-sorgu-yuku.sql"), "utf8"));
    sutunOnbellegiSifirla();
  }
  return e;
}

function kiyasTemizle(govde) {
  const k = JSON.parse(JSON.stringify(govde));
  delete k.istek_bugun;
  delete k.veri_surum; // YD41: yalnız göç hazırken gelir
  return k;
}

// ===================================================================== S2) gorunenSatirlar UNION + kısmi indeks (90 gün kıyas + EXPLAIN)
{
  const T = Date.parse("2026-12-21T09:00:00Z");
  const eski = await doksanGunOrtam("yok", T);
  const yeni = await doksanGunOrtam("tam", T);
  // Isıtma (şema önbelleği)
  await eski.istek("GET", "/api/yaghane/gun", undefined, eski.O, {}, T);
  await yeni.istek("GET", "/api/yaghane/gun", undefined, yeni.O, {}, T);

  const rEski = await eski.istek("GET", "/api/yaghane/gun", undefined, eski.O, {}, T);
  const olcYeni = await gunOkumaOlc(yeni.db, () => yeni.istek("GET", "/api/yaghane/gun", undefined, yeni.O, {}, T));
  esit(kiyasTemizle(olcYeni.sonuc.body), kiyasTemizle(rEski.body), "S2 90 günlük /gun çıktısı eski ve yeni alan alan AYNI");

  const gorunenQ = olcYeni.sorgular.find((q) => q.sql.includes("FROM sira WHERE yaghane_id = ? AND gun = ? UNION"));
  check(Boolean(gorunenQ), "S2 gorunenSatirlar UNION sorgusu çalıştı");
  check(
    gorunenQ &&
      gorunenQ.plan.includes("sira_gun") &&
      gorunenQ.plan.includes("sira_durum") &&
      gorunenQ.plan.includes("sira_teslim_bekleyen") &&
      !gorunenQ.plan.includes("sira_olusturan"),
    "S2 EXPLAIN: 3 indeksli kol (sira_gun + sira_durum + sira_teslim_bekleyen), tam tarama yok -> " + (gorunenQ && gorunenQ.plan)
  );
  // 50 bugün + 6 önceki 3 günden teslim bekleyen = 56 satır (4.500 değil!)
  check(gorunenQ && gorunenQ.ret < 100, "S2 gorunenSatirlar dönen satır sayısı küçük (" + (gorunenQ && gorunenQ.ret) + ")");
}

// ===================================================================== S3) sezonRandimanOzeti (sira_gun_ozet + ozet_surum önbelleği)
{
  const T = Date.parse("2026-12-21T09:00:00Z");
  const eski = await doksanGunOrtam("yok", T);
  const yeni = await doksanGunOrtam("tam", T);
  await eski.istek("GET", "/api/yaghane/gun", undefined, eski.O, {}, T);
  await yeni.istek("GET", "/api/yaghane/gun", undefined, yeni.O, {}, T);

  // 1) Soğuk önbellek vs sıcak önbellek EXPLAIN & sorgu sayısı
  siraGunOzetOnbellegiSifirla();
  const olcSoguk = await gunOkumaOlc(yeni.db, () => yeni.istek("GET", "/api/yaghane/gun", undefined, yeni.O, {}, T));
  const ozetQ = olcSoguk.sorgular.find((q) => q.sql.includes("FROM sira_gun_ozet WHERE yaghane_id = ? AND gun < ?"));
  check(Boolean(ozetQ), "S3 soğuk önbellekte sira_gun_ozet + gun_ozet UNION ALL sorgusu çalıştı");
  check(!olcSoguk.sorgular.some((q) => q.sql.includes("SELECT 'canli' AS kaynak")), "S3 sira tablosunu sezon randımanı için taramadı");
  check(ozetQ && ozetQ.ret <= 95, "S3 geçmiş özet en fazla ~90 satır döndürdü (" + (ozetQ && ozetQ.ret) + ")");

  const olcSicak = await gunOkumaOlc(yeni.db, () => yeni.istek("GET", "/api/yaghane/gun", undefined, yeni.O, {}, T + 10000));
  check(!olcSicak.sorgular.some((q) => q.sql.includes("FROM sira_gun_ozet")), "S3 sıcak 3 dk bellek önbelleğinde 0 sira_gun_ozet sorgusu");

  const rEski0 = await eski.istek("GET", "/api/yaghane/gun", undefined, eski.O, {}, T);
  const rEskiSicak = await eski.istek("GET", "/api/yaghane/gun", undefined, eski.O, {}, T + 10000);
  esit(kiyasTemizle(olcSoguk.sonuc.body), kiyasTemizle(rEski0.body), "S3 90 günlük başlangıç /gun eski=yeni bire bir aynı");
  esit(kiyasTemizle(olcSicak.sonuc.body), kiyasTemizle(rEskiSicak.body), "S3 sıcak önbellek /gun eski=yeni bire bir aynı");

  // 2) Bugün + geçmiş gün canlı yazmaları (bitti, yag, duzelt, geri, kantar tartım) → eski ve yeni bire bir aynı
  async function ikisiniKiyasla(etiket, zaman = T) {
    const a = await eski.istek("GET", "/api/yaghane/gun", undefined, eski.O, {}, zaman);
    const b = await yeni.istek("GET", "/api/yaghane/gun", undefined, yeni.O, {}, zaman);
    esit(kiyasTemizle(b.body), kiyasTemizle(a.body), "S3 kıyas (" + etiket + ")");
  }

  // Bugünün işleniyor satırını (sira_no=36, g=0) yağsız bitir → yağ yaz → kilo düzelt → geri al → yağlı bitir
  const islenenId = Number(yeni.db.db.prepare("SELECT id FROM sira WHERE gun = '2026-12-21' AND durum = 'isleniyor'").get().id);
  esit(Number(eski.db.db.prepare("SELECT id FROM sira WHERE gun = '2026-12-21' AND durum = 'isleniyor'").get().id), islenenId, "S3 test ID'leri eşleşiyor");

  const t1 = T + 60000;
  await eski.istek("POST", "/api/yaghane/sira/" + islenenId + "/bitti", { op_id: "s3_bitti_1" }, eski.O, {}, t1);
  await yeni.istek("POST", "/api/yaghane/sira/" + islenenId + "/bitti", { op_id: "s3_bitti_1" }, yeni.O, {}, t1);
  await ikisiniKiyasla("bugün yağsız bitti", t1);

  await eski.istek("POST", "/api/yaghane/sira/" + islenenId + "/yag", { op_id: "s3_yag_1", yag_kg: 82 }, eski.O, {}, t1 + 1000);
  await yeni.istek("POST", "/api/yaghane/sira/" + islenenId + "/yag", { op_id: "s3_yag_1", yag_kg: 82 }, yeni.O, {}, t1 + 1000);
  await ikisiniKiyasla("bugün yağ yazımı", t1 + 1000);

  await eski.istek("POST", "/api/yaghane/sira/" + islenenId + "/duzelt", { op_id: "s3_duz_1", kasa: 6, kg: 410 }, eski.O, {}, t1 + 2000);
  await yeni.istek("POST", "/api/yaghane/sira/" + islenenId + "/duzelt", { op_id: "s3_duz_1", kasa: 6, kg: 410 }, yeni.O, {}, t1 + 2000);
  await ikisiniKiyasla("bugün bitti satır kilo düzeltme", t1 + 2000);

  await eski.istek("POST", "/api/yaghane/sira/" + islenenId + "/geri", { op_id: "s3_geri_1", beklenen: "bitti" }, eski.O, {}, t1 + 3000);
  await yeni.istek("POST", "/api/yaghane/sira/" + islenenId + "/geri", { op_id: "s3_geri_1", beklenen: "bitti" }, yeni.O, {}, t1 + 3000);
  await ikisiniKiyasla("bugün bitti geri alma", t1 + 3000);

  await eski.istek("POST", "/api/yaghane/sira/" + islenenId + "/bitti", { op_id: "s3_bitti_2", yag_kg: 75 }, eski.O, {}, t1 + 4000);
  await yeni.istek("POST", "/api/yaghane/sira/" + islenenId + "/bitti", { op_id: "s3_bitti_2", yag_kg: 75 }, yeni.O, {}, t1 + 4000);
  await ikisiniKiyasla("bugün yağlı bitti", t1 + 4000);

  // Geçmiş gün (g=2, teslim edilmemiş) satırında yağ + kilo düzeltme → ozet_surum artmalı ve önbellek anında yenilenmeli
  const gecmisSatir = yeni.db.db.prepare("SELECT id, gun FROM sira WHERE gun < '2026-12-21' AND durum = 'bitti' AND teslim IS NULL LIMIT 1").get();
  const ozetSurumOnce = Number(yeni.db.db.prepare("SELECT ozet_surum FROM yaghane WHERE id = 1").get().ozet_surum);
  await eski.istek("POST", "/api/yaghane/sira/" + gecmisSatir.id + "/yag", { op_id: "s3_gec_yag", yag_kg: 95 }, eski.O, {}, t1 + 5000);
  await yeni.istek("POST", "/api/yaghane/sira/" + gecmisSatir.id + "/yag", { op_id: "s3_gec_yag", yag_kg: 95 }, yeni.O, {}, t1 + 5000);
  const ozetSurumSonra1 = Number(yeni.db.db.prepare("SELECT ozet_surum FROM yaghane WHERE id = 1").get().ozet_surum);
  check(ozetSurumSonra1 === ozetSurumOnce + 1, "S3 geçmiş gün yağ yazımında ozet_surum 1 arttı");
  await ikisiniKiyasla("geçmiş gün yağ düzeltme", t1 + 5000);

  await eski.istek("POST", "/api/yaghane/sira/" + gecmisSatir.id + "/duzelt", { op_id: "s3_gec_duz", kasa: 6, kg: 520 }, eski.O, {}, t1 + 6000);
  await yeni.istek("POST", "/api/yaghane/sira/" + gecmisSatir.id + "/duzelt", { op_id: "s3_gec_duz", kasa: 6, kg: 520 }, yeni.O, {}, t1 + 6000);
  const ozetSurumSonra2 = Number(yeni.db.db.prepare("SELECT ozet_surum FROM yaghane WHERE id = 1").get().ozet_surum);
  check(ozetSurumSonra2 === ozetSurumSonra1 + 1, "S3 geçmiş gün kilo düzeltmede ozet_surum 1 arttı");
  await ikisiniKiyasla("geçmiş gün kilo düzeltme", t1 + 6000);

  // Çoklu Worker örneği simülasyonu: yerel önbelleği silmeden başka örnek DB'de geçmiş günü değiştirip ozet_surum artırırsa
  await yeni.istek("GET", "/api/yaghane/gun", undefined, yeni.O, {}, t1 + 7000); // önbelleği ısıt
  yeni.db.db.prepare("UPDATE sira SET yag_kg = 110 WHERE id = ?").run(gecmisSatir.id);
  eski.db.db.prepare("UPDATE sira SET yag_kg = 110 WHERE id = ?").run(gecmisSatir.id);
  yeni.db.db.prepare("UPDATE sira_gun_ozet SET yag_kg = yag_kg + 15 WHERE yaghane_id = 1 AND gun = ?").run(gecmisSatir.gun);
  yeni.db.db.prepare("UPDATE yaghane SET ozet_surum = ozet_surum + 1, veri_surum = veri_surum + 1 WHERE id = 1").run();
  await ikisiniKiyasla("çoklu Worker örneği ozet_surum ile anında geçersizleştirme", t1 + 8000);

  // 3) Gün dönümü (04:59 TR → 05:01 TR, gun_baslangic = 05:00) ve 03:00 UTC (06:00 TR) + 00:00 UTC (03:00 TR)
  const gunDonumuOnce = Date.parse("2026-12-22T01:59:00Z"); // 04:59 TR → 2026-12-21
  const gunDonumuSonra = Date.parse("2026-12-22T02:01:00Z"); // 05:01 TR → 2026-12-22
  const utcGeceYarisi = Date.parse("2026-12-22T00:01:00Z"); // 03:01 TR → 2026-12-21 (UTC günü değişti, TR yağhane günü aynı!)
  const utcUc = Date.parse("2026-12-22T03:00:00Z"); // 06:00 TR → 2026-12-22
  // Oturum bitişini uzat ki sonraki gün test edilebilsin
  eski.db.exec("UPDATE oturum SET bitis = " + (utcUc + GUN_MS));
  yeni.db.exec("UPDATE oturum SET bitis = " + (utcUc + GUN_MS));
  await ikisiniKiyasla("UTC 00:01 (03:01 TR)", utcGeceYarisi);
  await ikisiniKiyasla("gün dönümü öncesi 04:59 TR", gunDonumuOnce);
  await ikisiniKiyasla("gün dönümü sonrası 05:01 TR", gunDonumuSonra);
  await ikisiniKiyasla("03:00 UTC (06:00 TR)", utcUc);

  // 4) 90 gün temizliği: eski satırlar silinip gun_ozet'e geçerken sezonRandimanOzeti eski=yeni
  await temizle(eski.db, T + 3 * GUN_MS);
  await temizle(yeni.db, T + 3 * GUN_MS);
  const srEski = await sezonRandimanOzeti(eski.db, 1, "2026-12-24");
  const srYeni = await sezonRandimanOzeti(yeni.db, 1, "2026-12-24");
  esit(srYeni, srEski, "S3 90 günlük temizlik sonrası gun_ozet devralımı eski=yeni");

  // 5) Yarım göç (Ek 1): sira_gun_ozet var ve bozuk ama goc_durum('sorgu_yuku_hazir') yok → bozuk özet YOK SAYILIR
  const yarim = await doksanGunOrtam("tam", T);
  yarim.db.exec("DELETE FROM goc_durum WHERE ad = 'sorgu_yuku_hazir'");
  yarim.db.exec("UPDATE sira_gun_ozet SET yagli_kg = 9999999, yag_kg = 1, yagsiz = 777");
  sutunOnbellegiSifirla();
  siraGunOzetOnbellegiSifirla();
  const rYarim = await yarim.istek("GET", "/api/yaghane/gun", undefined, yarim.O, {}, T);
  esit(rYarim.body.ozet.sezon_randiman, rEski0.body.ozet.sezon_randiman, "S3 Ek 1: hazır işareti yoksa bozuk sira_gun_ozet kullanılmaz");
  esit(rYarim.body.ozet.sezon_yagsiz, rEski0.body.ozet.sezon_yagsiz, "S3 Ek 1: hazır işareti yoksa sezon_yagsiz ham sira'dan gelir");
}

// ===================================================================== S4) kabulGunAlani UNION + kabul_isim_bekliyor + sira_yaghane_kabul
{
  const T = Date.parse("2026-12-21T09:00:00Z");
  const eski = await doksanGunOrtam("yok", T);
  const yeni = await doksanGunOrtam("tam", T);
  await eski.istek("GET", "/api/yaghane/gun", undefined, eski.O, {}, T);
  await yeni.istek("GET", "/api/yaghane/gun", undefined, yeni.O, {}, T);

  const rEski = await eski.istek("GET", "/api/yaghane/gun", undefined, eski.O, {}, T);
  const olcYeni = await gunOkumaOlc(yeni.db, () => yeni.istek("GET", "/api/yaghane/gun", undefined, yeni.O, {}, T));
  esit(kiyasTemizle(olcYeni.sonuc.body), kiyasTemizle(rEski.body), "S4 90 günlük /gun kabuller eski=yeni bire bir aynı");

  const kabulQ = olcYeni.sorgular.find((q) => q.sql.includes("FROM kabul WHERE yaghane_id = ? AND gun = ? UNION"));
  check(Boolean(kabulQ), "S4 kabulGunAlani UNION sorgusu çalıştı");
  check(
    kabulQ && kabulQ.plan.includes("kabul_yaghane_gun") && kabulQ.plan.includes("kabul_isim_bekliyor"),
    "S4 EXPLAIN kabul UNION: kabul_yaghane_gun + kabul_isim_bekliyor -> " + (kabulQ && kabulQ.plan)
  );
  check(kabulQ && kabulQ.ret < 50, "S4 kabul UNION dönen satır sayısı küçük (" + (kabulQ && kabulQ.ret) + ")");

  const siraKabulQ = olcYeni.sorgular.find((q) => q.sql.includes("INDEXED BY sira_yaghane_kabul"));
  check(Boolean(siraKabulQ), "S4 sira kabul_id eşlemesi sira_yaghane_kabul indeksiyle çalıştı");
  check(
    siraKabulQ && siraKabulQ.plan.includes("sira_yaghane_kabul"),
    "S4 EXPLAIN sira_yaghane_kabul -> " + (siraKabulQ && siraKabulQ.plan)
  );

  // GET /api/yaghane/kabul durum filtreleri (isim_bekliyor, tamam, filtresiz) eski=yeni
  for (const yol of [
    "/api/yaghane/kabul?gun=2026-12-21",
    "/api/yaghane/kabul?gun=2026-12-21&durum=isim_bekliyor",
    "/api/yaghane/kabul?gun=2026-12-21&durum=tamam",
    "/api/yaghane/kabul?durum=isim_bekliyor",
  ]) {
    const ke = await eski.istek("GET", yol, undefined, eski.O, {}, T);
    const ky = await yeni.istek("GET", yol, undefined, yeni.O, {}, T);
    esit(ky.body, ke.body, "S4 GET " + yol + " eski=yeni bire bir aynı");
  }
}

// ===================================================================== S5) stok, ambalaj, bakimAyari + 90 gün kabul ölçümü + Ek 2/3/4
{
  const T = Date.parse("2026-12-21T09:00:00Z");
  const eski = await doksanGunOrtam("yok", T);
  const yeni = await doksanGunOrtam("tam", T);
  await eski.istek("GET", "/api/yaghane/gun", undefined, eski.O, {}, T);
  await yeni.istek("GET", "/api/yaghane/gun", undefined, yeni.O, {}, T);

  // 1) EXPLAIN + 90 gün tam /gun satır ölçümü (soğuk & sıcak önbellek) + gerçek rows_read
  siraGunOzetOnbellegiSifirla();
  const kSogukOnce = kotaBellekDurumu(yeni.db).rows_read;
  const olcSoguk = await gunOkumaOlc(yeni.db, () => yeni.istek("GET", "/api/yaghane/gun", undefined, yeni.O, {}, T));
  const rrSoguk = kotaBellekDurumu(yeni.db).rows_read - kSogukOnce;

  const kSicakOnce = kotaBellekDurumu(yeni.db).rows_read;
  const olcSicak = await gunOkumaOlc(yeni.db, () => yeni.istek("GET", "/api/yaghane/gun", undefined, yeni.O, {}, T + 5000));
  const rrSicak = kotaBellekDurumu(yeni.db).rows_read - kSicakOnce;

  const kEskiOnce = kotaBellekDurumu(eski.db).rows_read;
  const olcEski = await gunOkumaOlc(eski.db, () => eski.istek("GET", "/api/yaghane/gun", undefined, eski.O, {}, T));
  const rrEski = kotaBellekDurumu(eski.db).rows_read - kEskiOnce;

  esit(kiyasTemizle(olcSoguk.sonuc.body), kiyasTemizle(olcEski.sonuc.body), "S5 90 günlük tam /gun eski=yeni bire bir aynı");

  check(olcSicak.sorgular.some((q) => q.sql.includes("LEFT JOIN tank_bakiye")), "S5 tanklariHesapla tank_bakiye okuyor");
  check(!olcSicak.sorgular.some((q) => q.sql.includes("LEFT JOIN stok_hareket")), "S5 tanklariHesapla stok_hareket taramıyor");
  check(olcSicak.sorgular.some((q) => q.sql.includes("FROM ambalaj_bakiye")), "S5 ambalajDurumuHesapla ambalaj_bakiye okuyor");
  check(!olcSicak.sorgular.some((q) => q.sql.includes("FROM ambalaj_hareket")), "S5 ambalajDurumuHesapla ambalaj_hareket taramıyor");

  const hakQ = olcSicak.sorgular.find((q) => q.sql.includes("INDEXED BY stok_yaghane_zaman"));
  check(Boolean(hakQ) && hakQ.plan.includes("stok_yaghane_zaman"), "S5 bugunHakYagiHesapla stok_yaghane_zaman indeksini kullanıyor -> " + (hakQ && hakQ.plan));
  check(!olcSicak.sorgular.some((q) => q.sql.includes("AND bitis > ? AND bitis > baslama")), "S5 bakimAyari tüm sira tablosunu taramıyor");

  // 304 yolu satır ölçümü (90 gün ortamında)
  const etag90 = olcSicak.sonuc.headers.get("etag");
  const k304Once = kotaBellekDurumu(yeni.db).rows_read;
  const r304 = await yeni.istek("GET", "/api/yaghane/gun", undefined, yeni.O, { "If-None-Match": etag90 }, T + 10000);
  const rr304 = kotaBellekDurumu(yeni.db).rows_read - k304Once;
  esit(r304.status, 304, "S5 90 günlük ortamda 304 çalışıyor");
  check(rr304 <= 5, "S5 KABUL: 304 yolu <= 5 satır okuma (gerçek: " + rr304 + ")");

  // Gerçek EXPLAIN + dönen satır toplamı (soğuk & sıcak <= 400 kabul eşiği!)
  const topSoguk = olcSoguk.sorgular.reduce((a, q) => a + q.ret, 0);
  const topSicak = olcSicak.sorgular.reduce((a, q) => a + q.ret, 0);
  const topEski = olcEski.sorgular.reduce((a, q) => a + q.ret, 0);
  check(rrSoguk <= 400 && topSoguk <= 400, "S5 KABUL: 90. günde soğuk tam /gun <= 400 satır (ret=" + topSoguk + ", rows_read=" + rrSoguk + ")");
  check(rrSicak <= 400 && topSicak <= 400, "S5 KABUL: 90. günde sıcak tam /gun <= 400 satır (ret=" + topSicak + ", rows_read=" + rrSicak + ")");
  check(rrEski > 1000, "S5 referans eski 90. gün okuma yüksek (" + rrEski + " satır, ret=" + topEski + ")");

  // 2) bakimAyari sınır günü + aktif duraklama senaryosu (sira_durum_bitis indeksi + eski=yeni bire bir)
  const sinirOrta = T - 10 * GUN_MS - 1200000; // g=10 gününün tam baslama..bitis arası!
  eski.db.exec("UPDATE makine SET sayac_baz_zaman = " + sinirOrta + " WHERE id = 1");
  yeni.db.exec("UPDATE makine SET sayac_baz_zaman = " + sinirOrta + " WHERE id = 1");
  const olcSinir = await gunOkumaOlc(yeni.db, () => yeni.istek("GET", "/api/yaghane/gun", undefined, yeni.O, {}, T + 12000));
  const rEskiSinir = await eski.istek("GET", "/api/yaghane/gun", undefined, eski.O, {}, T + 12000);
  esit(kiyasTemizle(olcSinir.sonuc.body), kiyasTemizle(rEskiSinir.body), "S5 bakimAyari sınır günü /gun eski=yeni bire bir aynı");
  const sinirQ = olcSinir.sorgular.find((q) => q.sql.includes("INDEXED BY sira_durum_bitis"));
  check(Boolean(sinirQ) && sinirQ.plan.includes("sira_durum_bitis"), "S5 EXPLAIN sınır günü sira_durum_bitis kullandı -> " + (sinirQ && sinirQ.plan));

  // GET /api/yaghane/bakim (hat_calisma_saat dahil) eski=yeni
  const bEski = await eski.istek("GET", "/api/yaghane/bakim", undefined, eski.O, {}, T + 12000);
  const bYeni = await yeni.istek("GET", "/api/yaghane/bakim", undefined, yeni.O, {}, T + 12000);
  esit(bYeni.body, bEski.body, "S5 GET /api/yaghane/bakim (sınır günü + hat_calisma_saat) eski=yeni");

  // Aktif duraklama geçmiş bir günün ortasını keserse bile eski=yeni
  const durakOrta = T - 5 * GUN_MS - 1500000;
  eski.db.exec("UPDATE yaghane SET duraklama = " + durakOrta + " WHERE id = 1");
  yeni.db.exec("UPDATE yaghane SET duraklama = " + durakOrta + " WHERE id = 1");
  const bEskiD = await eski.istek("GET", "/api/yaghane/bakim", undefined, eski.O, {}, T + 13000);
  const bYeniD = await yeni.istek("GET", "/api/yaghane/bakim", undefined, yeni.O, {}, T + 13000);
  esit(bYeniD.body, bEskiD.body, "S5 bakimAyari duraklama sınır günü eski=yeni");
  eski.db.exec("UPDATE yaghane SET duraklama = NULL WHERE id = 1");
  yeni.db.exec("UPDATE yaghane SET duraklama = NULL WHERE id = 1");

  // 3) Canlı stok, ambalaj, teslim ve teslim geri alma yazmaları (eski = yeni)
  async function stokKiyas(etiket, zaman) {
    const [ge, gy, de, dy, ae, ay] = await Promise.all([
      eski.istek("GET", "/api/yaghane/gun", undefined, eski.O, {}, zaman),
      yeni.istek("GET", "/api/yaghane/gun", undefined, yeni.O, {}, zaman),
      eski.istek("GET", "/api/yaghane/depo?limit=5", undefined, eski.O, {}, zaman),
      yeni.istek("GET", "/api/yaghane/depo?limit=5", undefined, yeni.O, {}, zaman),
      eski.istek("GET", "/api/yaghane/ambalaj?limit=5", undefined, eski.O, {}, zaman),
      yeni.istek("GET", "/api/yaghane/ambalaj?limit=5", undefined, yeni.O, {}, zaman),
    ]);
    esit(kiyasTemizle(gy.body), kiyasTemizle(ge.body), "S5 /gun kıyas (" + etiket + ")");
    esit(dy.body.tanklar, de.body.tanklar, "S5 /depo tanklar kıyas (" + etiket + ")");
    esit(ay.body.stok, ae.body.stok, "S5 /ambalaj stok kıyas (" + etiket + ")");
  }

  const tS5 = T + 20000;
  // Tank ekle + depo giriş + depo çıkış (ambalajla) + ambalaj giriş + ambalaj çıkış
  for (const [yol, govde] of [
    ["/api/yaghane/depo", { islem: "tank_ekle", ad: "Alım Tankı", tur: "ALIM", kapasite_lt: 8000 }],
    ["/api/yaghane/depo", { islem: "hareket", op_id: "s5_dep_g1", tank_id: 1, yon: "GIRIS", lt: 125.5, aciklama_sifreli: VERI_SIFRELI }],
    ["/api/yaghane/depo", { islem: "hareket", op_id: "s5_dep_c1", tank_id: 1, yon: "CIKIS", lt: 40.25, aciklama_sifreli: VERI_SIFRELI, ambalaj: { teneke16: 2 } }],
    ["/api/yaghane/ambalaj", { islem: "hareket", op_id: "s5_amb_g1", tur: "BIDON5", yon: "GIRIS", adet: 30 }],
    ["/api/yaghane/ambalaj", { islem: "hareket", op_id: "s5_amb_g2", tur: "BIDON_YESIL", yon: "GIRIS", adet: 20 }],
    ["/api/yaghane/ambalaj", { islem: "hareket", op_id: "s5_amb_c1", tur: "BIDON5", yon: "CIKIS", adet: 5, aciklama_sifreli: VERI_SIFRELI }],
  ]) {
    const re = await eski.istek("POST", yol, govde, eski.O, {}, tS5);
    const ry = await yeni.istek("POST", yol, govde, yeni.O, {}, tS5);
    esit(ry.status, re.status, "S5 yazma durumu aynı: " + yol + " (" + (govde.op_id || govde.islem) + ")");
  }
  await stokKiyas("depo+ambalaj yazmaları", tS5 + 1000);

  // Kasalı teslim (uretici + cari + hak + emanet + teneke16 + bidon5 + bidon_yesil) ve 30 dk teslim geri al
  for (const ort of [eski, yeni]) {
    ort.db.exec("INSERT INTO uretici (yaghane_id, veri_sifreli, olusturma) VALUES (1, '" + VERI_SIFRELI + "', " + T + ")");
  }
  const teslimAday = yeni.db.db
    .prepare("SELECT id FROM sira WHERE gun = '2026-12-21' AND durum = 'bitti' AND teslim IS NULL AND yag_kg IS NOT NULL LIMIT 1")
    .get();
  const teslimGovde = {
    op_id: "s5_teslim_01",
    uretici_id: 1,
    hareketler: [{ op_id: "s5_cari_0001", veri_sifreli: VERI_SIFRELI }],
    kasa: [],
    stok: { hak_lt: 12.5, emanet_lt: 20, teneke16: 1, bidon5: 2, bidon_yesil: 1 },
  };
  const te = await eski.istek("POST", "/api/yaghane/sira/" + teslimAday.id + "/teslim", teslimGovde, eski.O, {}, tS5 + 2000);
  const ty = await yeni.istek("POST", "/api/yaghane/sira/" + teslimAday.id + "/teslim", teslimGovde, yeni.O, {}, tS5 + 2000);
  esit([ty.status, ty.body.stok], [200, 5], "S5 kasalı teslim 200 ve 5 stok hareketi yazıldı");
  esit([ty.status, ty.body.stok], [te.status, te.body.stok], "S5 kasalı teslim stok hareket sayısı eski=yeni");
  await stokKiyas("kasalı teslim sonrası", tS5 + 3000);

  const geGeri = await eski.istek("POST", "/api/yaghane/sira/" + teslimAday.id + "/geri", { op_id: "s5_geri_t1", beklenen: "teslim" }, eski.O, {}, tS5 + 4000);
  const gyGeri = await yeni.istek("POST", "/api/yaghane/sira/" + teslimAday.id + "/geri", { op_id: "s5_geri_t1", beklenen: "teslim" }, yeni.O, {}, tS5 + 4000);
  esit([gyGeri.status, geGeri.status], [200, 200], "S5 kasalı teslim geri al 200");
  await stokKiyas("kasalı teslim geri al sonrası", tS5 + 5000);

  // 4) Ek 1 — Yarım göç: tank_bakiye, ambalaj_bakiye ve sira_gun_ozet bozuk ama hazır işareti yok -> ham tablodan doğru değer!
  const yarim = await doksanGunOrtam("tam", T);
  yarim.db.exec("DELETE FROM goc_durum WHERE ad = 'sorgu_yuku_hazir'");
  yarim.db.exec("UPDATE tank_bakiye SET net_lt = 999999");
  yarim.db.exec("UPDATE ambalaj_bakiye SET giris = 999999, cikis = 0");
  yarim.db.exec("UPDATE sira_gun_ozet SET calisma_ms = 999999999");
  sutunOnbellegiSifirla();
  siraGunOzetOnbellegiSifirla();
  const [yDepo, eDepo, yAmb, eAmb] = await Promise.all([
    yarim.istek("GET", "/api/yaghane/depo?limit=5", undefined, yarim.O, {}, T),
    eski.istek("GET", "/api/yaghane/depo?limit=5", undefined, eski.O, {}, T),
    yarim.istek("GET", "/api/yaghane/ambalaj?limit=5", undefined, yarim.O, {}, T),
    eski.istek("GET", "/api/yaghane/ambalaj?limit=5", undefined, eski.O, {}, T),
  ]);
  // eski ortamına S5 yazmaları yapılmıştı; bozuk 999999 değerlerinin gelmediğini doğrula
  check(yDepo.body.tanklar.every((t) => t.net_lt < 100000), "S5 Ek 1: hazır işareti yoksa bozuk tank_bakiye kullanılmaz");
  check(yAmb.body.stok.TENEKE16.giris < 100000, "S5 Ek 1: hazır işareti yoksa bozuk ambalaj_bakiye kullanılmaz");
  check(eDepo.status === 200 && eAmb.status === 200, "S5 Ek 1 referans sağlam");

  // 5) Ek 2 & Ek 4 — Saatlik kendini düzelten kontrol (temizle + ozetleriDenetle + V-301 + Telegram)
  const den = await doksanGunOrtam("tam", T);
  telegramDurumSifirla();
  const tgMesajlar = [];
  telegramFetchAyarla(async (_url, init) => {
    tgMesajlar.push(JSON.parse(init.body));
    return { ok: true, status: 200, text: async () => '{"ok":true}' };
  });
  const denEnv = { ...den.env, TELEGRAM_BOT_TOKEN: "test-bot-tok", TELEGRAM_CHAT_ID: "-100123456" };
  try {
    // 5a) Doğru özetlere DOKUNMAZ (0 yazma, veri_surum / ozet_surum değişmez, hata_kaydi yok, Telegram yok)
    const sariliDen = kotaDbSar(den.db, T);
    const rrOnce = kotaBellekDurumu(den.db).rows_read;
    const rwOnce = kotaBellekDurumu(den.db).rows_written;
    const vOnce = den.db.db.prepare("SELECT veri_surum, ozet_surum FROM yaghane WHERE id = 1").get();
    const resSaglam = await ozetleriDenetle(sariliDen, T, denEnv, null);
    const kontrolOkuma = kotaBellekDurumu(den.db).rows_read - rrOnce;
    const kontrolYazma = kotaBellekDurumu(den.db).rows_written - rwOnce;
    const vSonra = den.db.db.prepare("SELECT veri_surum, ozet_surum FROM yaghane WHERE id = 1").get();
    esit(resSaglam.duzeltilenFabrika, 0, "Ek 2/4: sağlıklı özette 0 düzeltme");
    esit(kontrolYazma, 0, "Ek 2/4: sağlıklı özette 0 satır yazma");
    esit([vSonra.veri_surum, vSonra.ozet_surum], [vOnce.veri_surum, vOnce.ozet_surum], "Ek 2/4: sağlıklı özette veri_surum/ozet_surum değişmedi");
    esit(tgMesajlar.length, 0, "Ek 2/4: sağlıklı özette Telegram gitmedi");
    esit(den.db.db.prepare("SELECT COUNT(*) AS c FROM hata_kaydi WHERE ariza_kodu = 'V-301'").get().c, 0, "Ek 2/4: sağlıklı özette V-301 yok");

    // 5b) Bozuk sira_gun_ozet + tank_bakiye + ambalaj_bakiye -> temizle() hepsini düzeltir, sürüm artırır, V-301 + Telegram yazar
    const dogruOzet = den.db.db.prepare("SELECT * FROM sira_gun_ozet WHERE yaghane_id = 1 AND gun = '2026-12-21'").get();
    const dogruTank = den.db.db.prepare("SELECT * FROM tank_bakiye WHERE yaghane_id = 1 AND tank_id = 1").get();
    const dogruAmb = den.db.db.prepare("SELECT * FROM ambalaj_bakiye WHERE yaghane_id = 1 AND tur = 'TENEKE16'").get();
    den.db.exec("UPDATE sira_gun_ozet SET yag_kg = 1, yagsiz = 999 WHERE yaghane_id = 1 AND gun = '2026-12-21'");
    den.db.exec("UPDATE tank_bakiye SET net_lt = 42 WHERE yaghane_id = 1 AND tank_id = 1");
    den.db.exec("UPDATE ambalaj_bakiye SET giris = 1 WHERE yaghane_id = 1 AND tur = 'TENEKE16'");

    await temizle(den.db, T + 1000, denEnv, null);

    esit(den.db.db.prepare("SELECT * FROM sira_gun_ozet WHERE yaghane_id = 1 AND gun = '2026-12-21'").get(), dogruOzet, "Ek 2/4: bozuk sira_gun_ozet ham kayıtlardan düzeltildi");
    esit(den.db.db.prepare("SELECT * FROM tank_bakiye WHERE yaghane_id = 1 AND tank_id = 1").get(), dogruTank, "Ek 2/4: bozuk tank_bakiye ham kayıtlardan düzeltildi");
    esit(den.db.db.prepare("SELECT * FROM ambalaj_bakiye WHERE yaghane_id = 1 AND tur = 'TENEKE16'").get(), dogruAmb, "Ek 2/4: bozuk ambalaj_bakiye ham kayıtlardan düzeltildi");

    const vOnarim = den.db.db.prepare("SELECT veri_surum, ozet_surum FROM yaghane WHERE id = 1").get();
    check(vOnarim.veri_surum > vOnce.veri_surum && vOnarim.ozet_surum > vOnce.ozet_surum, "Ek 2/4: onarım sonrası veri_surum ve ozet_surum arttı");

    const hk = den.db.db.prepare("SELECT ariza_kodu, mesaj, uc FROM hata_kaydi WHERE ariza_kodu = 'V-301'").get();
    check(Boolean(hk) && hk.ariza_kodu === "V-301", "Ek 2/4: hata_kaydi V-301 yazıldı -> " + JSON.stringify(hk));
    esit(tgMesajlar.length, 1, "Ek 2/4: tutarsızlıkta Telegram gitti");
    check(
      tgMesajlar[0].text.includes("V-301") &&
        tgMesajlar[0].text.includes("ortahan") &&
        tgMesajlar[0].text.includes("sira_gun_ozet") &&
        tgMesajlar[0].text.includes("tank_bakiye") &&
        tgMesajlar[0].text.includes("ambalaj_bakiye"),
      "Ek 2/4: Telegram mesajı V-301, kısa ad ve tablo adlarını taşır (kişisel veri yok)"
    );

    // 5c) Aynı saat içinde 2. bozulmada onarım yapılır ama 2. Telegram GİTMEZ (saatte en çok 1)
    den.db.exec("UPDATE tank_bakiye SET net_lt = 0 WHERE yaghane_id = 1 AND tank_id = 1");
    await ozetleriDenetle(den.db, T + 10 * 60 * 1000, denEnv, null);
    esit(den.db.db.prepare("SELECT * FROM tank_bakiye WHERE yaghane_id = 1 AND tank_id = 1").get(), dogruTank, "Ek 2/4: aynı saatteki 2. bozulma yine onarıldı");
    esit(tgMesajlar.length, 1, "Ek 2/4: aynı fabrika için saatte en çok 1 Telegram");

    // 5d) 61 dk sonra tekrar Telegram gider; secret yokken sessiz geçiş
    den.db.exec("UPDATE tank_bakiye SET net_lt = 0 WHERE yaghane_id = 1 AND tank_id = 1");
    await ozetleriDenetle(den.db, T + 65 * 60 * 1000, denEnv, null);
    esit(tgMesajlar.length, 2, "Ek 2/4: 1 saat sonra yeniden Telegram gitti");

    den.db.exec("UPDATE tank_bakiye SET net_lt = 0 WHERE yaghane_id = 1 AND tank_id = 1");
    await ozetleriDenetle(den.db, T + 130 * 60 * 1000, den.env, null); // secret yok
    esit(den.db.db.prepare("SELECT * FROM tank_bakiye WHERE yaghane_id = 1 AND tank_id = 1").get(), dogruTank, "Ek 2/4: secret yokken onarım sessizce tamamlandı");
    esit(tgMesajlar.length, 2, "Ek 2/4: secret yokken Telegram atlandı");

    // 6) Kabul hedefi: 3 cihazla 90. günde tahmini günlük toplam (saatlik kontrol dahil) <= 500.000 satır/gün
    // 14 saat aktif çalışma: 3 cihaz (ofis 15 sn + kantar/havuz 15 sn + TV 20 sn) ≈ 12.600 istek/gün
    // 304 oranı %85 (~10.710 × rr304) + tam /gun %15 (güvenlik ağı 5 dk + değişiklikler ≈ ~750 sıcak + ~280 soğuk)
    const saatlikGunlukOkuma = kontrolOkuma * 24;
    const gunluk3CihazTahmin = Math.round(10710 * rr304 + 750 * rrSicak + 280 * rrSoguk + saatlikGunlukOkuma);
    check(
      gunluk3CihazTahmin <= 500000,
      "S5 KABUL: 3 cihaz + saatlik kontrol 90. gün tahmini <= 500.000 satır/gün (gerçek: " + gunluk3CihazTahmin + ")"
    );
    console.log(
      "YD18.1 90g ölçüm -> eski /gun: " + rrEski +
        " | yeni soğuk /gun: " + rrSoguk + " (ret=" + topSoguk + ")" +
        " | yeni sıcak /gun: " + rrSicak + " (ret=" + topSicak + ")" +
        " | 304: " + rr304 +
        " | saatlik kontrol: " + kontrolOkuma + "/saat (" + saatlikGunlukOkuma + "/gün)" +
        " | 3 cihaz 90g tahmini: " + gunluk3CihazTahmin + "/gün"
    );
  } finally {
    telegramFetchAyarla(null);
    telegramDurumSifirla();
  }

  // 7) Ek 3 — Yazma yükü (rows_written) ölçümü (eski vs yeni) ve yoğun gün projeksiyonu
  const yzEski = await ortamKur({ sorguYuku: "yok", simdi: T });
  const yzYeni = await ortamKur({ sorguYuku: "tam", simdi: T });
  for (const ort of [yzEski, yzYeni]) {
    ort.db.exec("UPDATE yaghane SET kasa_acik=1, kantar_acik=1, kabul_acik=1 WHERE id=1");
    ort.db.exec("INSERT INTO tank (yaghane_id, ad, tur, kapasite_lt, aktif) VALUES (1, 'Hak', 'HAK', 10000, 1)");
    ort.db.exec("INSERT INTO uretici (yaghane_id, veri_sifreli, olusturma) VALUES (1, '" + VERI_SIFRELI + "', " + T + ")");
    if (ort === yzYeni) {
      ort.db.exec("INSERT OR IGNORE INTO tank_bakiye (yaghane_id, tank_id, net_lt) VALUES (1, 1, 0)");
    }
    await ort.istek("GET", "/api/yaghane/gun", undefined, ort.O, {}, T);
  }
  async function yazmaOlc(ort, fn) {
    const once = kotaBellekDurumu(ort.db).rows_written;
    const res = await fn();
    const sonra = kotaBellekDurumu(ort.db).rows_written;
    return { res, rw: sonra - once };
  }
  const sEkleE = await yazmaOlc(yzEski, () => yzEski.istek("POST", "/api/yaghane/sira", { op_id: "rw_sira_ekle_1", kasa: 5, kg: 300 }, yzEski.O, {}, T + 1000));
  const sEkleY = await yazmaOlc(yzYeni, () => yzYeni.istek("POST", "/api/yaghane/sira", { op_id: "rw_sira_ekle_1", kasa: 5, kg: 300 }, yzYeni.O, {}, T + 1000));
  esit([sEkleE.res.status, sEkleY.res.status], [201, 201], "Ek 3 sira ekle 201");
  const sBasE = await yazmaOlc(yzEski, () => yzEski.istek("POST", "/api/yaghane/sira/" + sEkleE.res.body.id + "/baslat", { op_id: "rw_sira_baslat_1" }, yzEski.O, {}, T + 2000));
  const sBasY = await yazmaOlc(yzYeni, () => yzYeni.istek("POST", "/api/yaghane/sira/" + sEkleY.res.body.id + "/baslat", { op_id: "rw_sira_baslat_1" }, yzYeni.O, {}, T + 2000));
  esit([sBasE.res.status, sBasY.res.status], [200, 200], "Ek 3 sira baslat 200");
  const sBitE = await yazmaOlc(yzEski, () => yzEski.istek("POST", "/api/yaghane/sira/" + sEkleE.res.body.id + "/bitti", { op_id: "rw_sira_bitti_1", yag_kg: 60 }, yzEski.O, {}, T + 3000));
  const sBitY = await yazmaOlc(yzYeni, () => yzYeni.istek("POST", "/api/yaghane/sira/" + sEkleY.res.body.id + "/bitti", { op_id: "rw_sira_bitti_1", yag_kg: 60 }, yzYeni.O, {}, T + 3000));
  esit([sBitE.res.status, sBitY.res.status], [200, 200], "Ek 3 sira bitti 200");
  const sYagE = await yazmaOlc(yzEski, () => yzEski.istek("POST", "/api/yaghane/sira/" + sEkleE.res.body.id + "/yag", { op_id: "rw_sira_yag_1", yag_kg: 62 }, yzEski.O, {}, T + 4000));
  const sYagY = await yazmaOlc(yzYeni, () => yzYeni.istek("POST", "/api/yaghane/sira/" + sEkleY.res.body.id + "/yag", { op_id: "rw_sira_yag_1", yag_kg: 62 }, yzYeni.O, {}, T + 4000));
  esit([sYagE.res.status, sYagY.res.status], [200, 200], "Ek 3 sira yag 200");
  const sDuzE = await yazmaOlc(yzEski, () => yzEski.istek("POST", "/api/yaghane/sira/" + sEkleE.res.body.id + "/duzelt", { op_id: "rw_sira_duzelt_1", kasa: 5, kg: 320 }, yzEski.O, {}, T + 4500));
  const sDuzY = await yazmaOlc(yzYeni, () => yzYeni.istek("POST", "/api/yaghane/sira/" + sEkleY.res.body.id + "/duzelt", { op_id: "rw_sira_duzelt_1", kasa: 5, kg: 320 }, yzYeni.O, {}, T + 4500));
  esit([sDuzE.res.status, sDuzY.res.status], [200, 200], "Ek 3 sira duzelt 200");
  const rwTesGovde = {
    op_id: "rw_sira_teslim_1",
    uretici_id: 1,
    hareketler: [{ op_id: "rw_cari_teslim_1", veri_sifreli: VERI_SIFRELI }],
    kasa: [],
    stok: { hak_lt: 6, teneke16: 1 },
  };
  const sTesE = await yazmaOlc(yzEski, () => yzEski.istek("POST", "/api/yaghane/sira/" + sEkleE.res.body.id + "/teslim", rwTesGovde, yzEski.O, {}, T + 5000));
  const sTesY = await yazmaOlc(yzYeni, () => yzYeni.istek("POST", "/api/yaghane/sira/" + sEkleY.res.body.id + "/teslim", rwTesGovde, yzYeni.O, {}, T + 5000));
  esit([sTesE.res.status, sTesY.res.status, sTesY.res.body.stok], [200, 200, 2], "Ek 3 kasalı stoklu teslim 200 (stok=2)");
  const kAcE = await yazmaOlc(yzEski, () => yzEski.istek("POST", "/api/yaghane/kabul", { op_id: "rw_kabul_ac_1", tur: "dokme", brut_kg: 2000 }, yzEski.O, {}, T + 6000));
  const kAcY = await yazmaOlc(yzYeni, () => yzYeni.istek("POST", "/api/yaghane/kabul", { op_id: "rw_kabul_ac_1", tur: "dokme", brut_kg: 2000 }, yzYeni.O, {}, T + 6000));
  esit([kAcE.res.status, kAcY.res.status], [201, 201], "Ek 3 kabul ac 201");
  const depE = await yazmaOlc(yzEski, () => yzEski.istek("POST", "/api/yaghane/depo", { islem: "hareket", op_id: "rw_depo_har_1", tank_id: 1, yon: "GIRIS", lt: 50, aciklama_sifreli: VERI_SIFRELI }, yzEski.O, {}, T + 7000));
  const depY = await yazmaOlc(yzYeni, () => yzYeni.istek("POST", "/api/yaghane/depo", { islem: "hareket", op_id: "rw_depo_har_1", tank_id: 1, yon: "GIRIS", lt: 50, aciklama_sifreli: VERI_SIFRELI }, yzYeni.O, {}, T + 7000));
  esit([depE.res.status, depY.res.status], [201, 201], "Ek 3 depo hareket 201");
  const ambE = await yazmaOlc(yzEski, () => yzEski.istek("POST", "/api/yaghane/ambalaj", { islem: "hareket", op_id: "rw_amb_har_1", tur: "TENEKE16", yon: "GIRIS", adet: 10 }, yzEski.O, {}, T + 8000));
  const ambY = await yazmaOlc(yzYeni, () => yzYeni.istek("POST", "/api/yaghane/ambalaj", { islem: "hareket", op_id: "rw_amb_har_1", tur: "TENEKE16", yon: "GIRIS", adet: 10 }, yzYeni.O, {}, T + 8000));
  esit([ambE.res.status, ambY.res.status], [201, 201], "Ek 3 ambalaj hareket 201");
  check(sBitY.rw > sBitE.rw && sTesY.rw > sTesE.rw && depY.rw > depE.rw && ambY.rw > ambE.rw, "Ek 3: özet+sürüm güncellemeleri gerçek rows_written artışı olarak ölçüldü");

  // Yoğun gün (50 sıra tam yaşam döngüsü + 25 kabul + 17 depo + 17 ambalaj + kota/sayac ~1680)
  const yogunYeni =
    50 * (sEkleY.rw + sBasY.rw + sBitY.rw + sYagY.rw + sTesY.rw) +
    10 * sDuzY.rw +
    25 * kAcY.rw +
    17 * depY.rw +
    17 * ambY.rw +
    1680;
  const yogunEk =
    50 * ((sEkleY.rw - sEkleE.rw) + (sBasY.rw - sBasE.rw) + (sBitY.rw - sBitE.rw) + (sYagY.rw - sYagE.rw) + (sTesY.rw - sTesE.rw)) +
    10 * (sDuzY.rw - sDuzE.rw) +
    25 * (kAcY.rw - kAcE.rw) +
    17 * (depY.rw - depE.rw) +
    17 * (ambY.rw - ambE.rw);
  check(yogunYeni < 10000, "Ek 3: yoğun gün rows_written 100.000 sınırının çok altında (" + yogunYeni + "/gün, %" + (yogunYeni / 1000).toFixed(2) + ")");
  console.log(
    "YD18.1 Ek 3 rows_written -> ekle:" + sEkleE.rw + "->" + sEkleY.rw +
      " baslat:" + sBasE.rw + "->" + sBasY.rw +
      " bitti:" + sBitE.rw + "->" + sBitY.rw +
      " yag:" + sYagE.rw + "->" + sYagY.rw +
      " duzelt:" + sDuzE.rw + "->" + sDuzY.rw +
      " teslim:" + sTesE.rw + "->" + sTesY.rw +
      " kabul:" + kAcE.rw + "->" + kAcY.rw +
      " depo:" + depE.rw + "->" + depY.rw +
      " ambalaj:" + ambE.rw + "->" + ambY.rw +
      " | yoğun gün ek: +" + yogunEk + " toplam: " + yogunYeni + "/100.000 (%" + (yogunYeni / 1000).toFixed(2) + ")"
  );
}

console.log((bad ? "FAIL " + bad + "/" : "PASS ") + (n - bad) + "/" + n + " YD18.1 sorgu yükü (sunucu)");
process.exit(bad ? 1 : 0);
