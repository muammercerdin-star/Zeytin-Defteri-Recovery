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
const { siraGunOzetOnbellegiSifirla } = await import(join(root, "cloud/zeytin-sira/src/ozet.mjs"));
const { sezonRandimanOzeti } = await import(join(root, "cloud/zeytin-sira/src/kabul.mjs"));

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
  await surumArttiMi("POST /api/yaghane/sira/:id/teslim", () =>
    e.istek("POST", "/api/yaghane/sira/" + s1.body.id + "/teslim", { op_id: op() }, e.O, {}, e.simdi + 140000)
  );
  await surumArttiMi("POST /api/yaghane/sira/:id/geri", () =>
    e.istek("POST", "/api/yaghane/sira/" + s1.body.id + "/geri", { op_id: op(), beklenen: "teslim" }, e.O, {}, e.simdi + 150000)
  );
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
  await temizle(e.db, e.simdi + 2 * GUN_MS);
  check(surumOku() > vCronOnce, "temizle() 24s ad siliminde veri_surum artırdı");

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

console.log((bad ? "FAIL " + bad + "/" : "PASS ") + (n - bad) + "/" + n + " YD18.1 sorgu yükü (sunucu)");
process.exit(bad ? 1 : 0);
