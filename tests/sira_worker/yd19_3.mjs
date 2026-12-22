// YD19.3 — İşlenen zeytin, çıkan yağ ve randıman BİTTİĞİ güne yazılır (geliş gününe değil).
// Tanım (zaman.mjs bitisGunu): bitiş günü = yaghaneGunu(bitis, gun_baslangic); bitis boşsa sira.gun.
// Geliş gününde kalanlar: gelen, gelen kg, iptal, bekleme, sıra no, kod. Sezon randımanı ve sira_gun_ozet geliş günüyle.
// Her senaryo iki şemada koşar: hazır işaretli (goc-sorgu-yuku.sql, UNION / sira_durum_bitis) ve göçsüz (OR sorgusu).
// a) 20'sinde gelip 22'sinde biten 7.000 kg iş 22'sine yazılır, 20'sine yazılmaz; gelen 20'sinde kalır.
// b) Gece 02:00'de biten iş önceki fabrika gününe yazılır (gün başı 05:00).
// c) Dün gelip bugün biten VE teslim edilen iş /gun listesinde ve bugünün toplamında kalır.
// d) "Bitti" geri alınınca o günden düşer.
// e) Rapor toplamı günlerin toplamına eşit; 7 günlük rapordaki bugün = /gun ve kokpit "bugün".
// f) Sezon randımanı: hiçbir iş iki kez sayılmaz ya da atlanmaz (Σ yağlı kg ÷ Σ yağ ile aynı); sira_gun_ozet geliş günüyle.
// Ayrıca: EXPLAIN — yeni /gun kolu ve rapor sorgusu indeksle arar (SCAN sira yok).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const { handle } = await import(join(dir, "worker.js"));
const tohum = await import(join(dir, "tohum.mjs"));
const { sutunOnbellegiSifirla } = await import(join(dir, "src/sema.mjs"));
const { siraGunOzetOnbellegiSifirla } = await import(join(dir, "src/ozet.mjs"));
const Z = await import(join(dir, "src/zaman.mjs"));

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
  const sa = JSON.stringify(a);
  const sb = JSON.stringify(b);
  check(sa === sb, m + (sa === sb ? "" : ": " + sa + " beklenen " + sb));
}

const SITE = "https://sira.zeytindefteri.tr";
const TUZ = "test-tuzu-yd19-3-bitis-gunu-0123456789abcdef";
const tr = (metin) => Date.parse(metin + "+03:00");

const GOCLER = [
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

let opSayac = 0;
const op = () => "op-yd193-" + String(++opSayac).padStart(6, "0");

async function ortamKur(hazir, basZaman) {
  sutunOnbellegiSifirla();
  siraGunOzetOnbellegiSifirla();
  const db = new D1();
  db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
  for (const g of GOCLER) {
    db.exec(readFileSync(join(dir, g), "utf8"));
  }
  if (hazir) {
    db.exec(readFileSync(join(dir, "goc-sorgu-yuku.sql"), "utf8"));
  }
  const a = tohum.argumanlar(["--fabrika", "Örnek Yağhane", "--kisa", "ortahan", "--ofis", "ofis1", "--havuzcu", "havuz1", "--tekrar", "2000"]);
  db.exec(await tohum.tohumSql(a, { ofis: "ofis-sifresi-1", havuzcu: "havuz-sifresi-1" }, basZaman));
  db.exec("UPDATE kullanici SET patron = 1 WHERE kullanici_adi = 'ofis1'");
  const env = { DB: db, GIZLI_TUZ: TUZ, SITE_ORIGIN: SITE };
  let simdi = basZaman;
  const istek = async (yontem, yol, govde, cerez) => {
    const headers = { "CF-Connecting-IP": "198.51.100.33", Origin: SITE };
    if (cerez) {
      headers.Cookie = cerez;
    }
    if (govde !== undefined) {
      headers["Content-Type"] = "application/json";
    }
    const req = new Request(SITE + yol, { method: yontem, headers, body: govde === undefined ? undefined : JSON.stringify(govde) });
    const arka = [];
    const res = await handle(req, env, { waitUntil(p) { arka.push(p); } }, simdi);
    await Promise.allSettled(arka);
    const metin = await res.text();
    let body = null;
    try {
      body = metin ? JSON.parse(metin) : null;
    } catch {
      body = metin;
    }
    return { status: res.status, body, headers: res.headers };
  };
  const g = await istek("POST", "/api/yaghane/giris", { kullanici_adi: "ofis1", sifre: "ofis-sifresi-1" });
  const O = (g.headers.get("set-cookie") || "").split(";")[0];
  return {
    db,
    istek,
    O,
    zaman(t) {
      simdi = t;
    },
  };
}

/** Sorgu yakalayıcı: SELECT'lerin SQL'i ve bağları (EXPLAIN QUERY PLAN için). */
function sorguYakala(db) {
  const sorgular = [];
  const asil = db.prepare.bind(db);
  db.prepare = (sql) => {
    const st = asil(sql);
    const sar = (stmt, bag) => ({
      bind: (...p) => sar(stmt.bind(...p), p),
      first: async () => {
        sorgular.push({ sql, bag });
        return stmt.first();
      },
      all: async () => {
        sorgular.push({ sql, bag });
        return stmt.all();
      },
      run: async () => stmt.run(),
    });
    return sar(st, []);
  };
  return {
    sorgular,
    birak() {
      db.prepare = asil;
    },
  };
}

function plan(db, sql, bag) {
  return db.db.prepare("EXPLAIN QUERY PLAN " + sql).all(...bag).map((x) => x.detail).join(" | ");
}

function sezonBeklenen(db) {
  const r = db.db
    .prepare(
      "SELECT COALESCE(SUM(CASE WHEN yag_kg > 0 THEN kg ELSE 0 END), 0) AS k, COALESCE(SUM(CASE WHEN yag_kg > 0 THEN yag_kg ELSE 0 END), 0) AS y, " +
        "COALESCE(SUM(CASE WHEN yag_kg IS NULL OR yag_kg <= 0 THEN 1 ELSE 0 END), 0) AS yagsiz FROM sira WHERE durum = 'bitti' AND gun >= '2026-09-01'"
    )
    .get();
  return { randiman: r.y > 0 ? Math.round((r.k / r.y) * 100) / 100 : null, yagsiz: r.yagsiz };
}

// ===================================================================== 0) Ortak tanım (zaman.mjs)
{
  esit(Z.bitisGunu({ gun: "2026-12-20", bitis: tr("2026-12-22T09:09:00") }, "05:00"), "2026-12-22", "bitisGunu: bitişin yağhane günü");
  esit(Z.bitisGunu({ gun: "2026-12-22", bitis: tr("2026-12-23T02:00:00") }, "05:00"), "2026-12-22", "bitisGunu: gece 02:00 önceki fabrika günü");
  esit(Z.bitisGunu({ gun: "2026-12-22", bitis: tr("2026-12-23T05:00:00") }, "05:00"), "2026-12-23", "bitisGunu: 05:00 yeni gün");
  esit(Z.bitisGunu({ gun: "2026-12-20", bitis: null }, "05:00"), "2026-12-20", "bitisGunu: bitis boşsa sira.gun");
  esit(Z.gununBiteni({ durum: "isleniyor", gun: "2026-12-22", bitis: null }, "2026-12-22", "05:00"), false, "gununBiteni: bitmemiş satır değil");
  esit(Z.gunKaydirmaMs("05:00"), -2 * 60 * 60 * 1000, "gunKaydirmaMs: +03:00 − 05:00 = −2 saat");
}

for (const hazir of [true, false]) {
  const ad = hazir ? "[hazır] " : "[göçsüz] ";
  const o = await ortamKur(hazir, tr("2026-12-20T10:00:00"));
  const sira = async (yontem, yol, govde) => o.istek(yontem, yol, govde, o.O);
  const yol = (id, islem) => "/api/yaghane/sira/" + id + "/" + islem;
  const ekle = async (kg) => {
    const r = await sira("POST", "/api/yaghane/sira", { op_id: op(), kap: "dokme", kasa: 0, kg });
    esit(r.status, 201, ad + "sıra açıldı " + kg);
    return r.body.id;
  };
  const baslat = async (id) => esit((await sira("POST", yol(id, "baslat"), { op_id: op() })).status, 200, ad + "başladı " + id);
  const bitir = async (id, yag) => esit((await sira("POST", yol(id, "bitti"), { op_id: op(), yag_kg: yag })).status, 200, ad + "bitti " + id);
  const gun = async () => (await sira("GET", "/api/yaghane/gun")).body;
  const rapor = async (bas, son) => (await sira("GET", "/api/yaghane/rapor?bas=" + bas + "&son=" + son)).body;
  const gunBul = (r, g) => r.gunler.find((x) => x.gun === g) || null;

  // 20.12: A (7.000 kg) ve B (1.000 kg) gelir; B aynı gün biter.
  const A = await ekle(7000);
  const B = await ekle(1000);
  o.zaman(tr("2026-12-20T10:30:00"));
  await baslat(B);
  o.zaman(tr("2026-12-20T11:00:00"));
  await bitir(B, 200);
  // 21.12: D (2.000 kg) gelir; A 21 akşamı başlar.
  o.zaman(tr("2026-12-21T10:00:00"));
  const D = await ekle(2000);
  o.zaman(tr("2026-12-21T20:00:00"));
  await baslat(A);
  // 22.12: C (500 kg) gelir; A 09:09'da biter; D başlar, biter ve teslim edilir.
  o.zaman(tr("2026-12-22T08:00:00"));
  const C = await ekle(500);
  o.zaman(tr("2026-12-22T09:09:00"));
  await bitir(A, 1400);
  o.zaman(tr("2026-12-22T09:30:00"));
  await baslat(D);
  o.zaman(tr("2026-12-22T10:00:00"));
  await bitir(D, 400);
  o.zaman(tr("2026-12-22T11:00:00"));
  const t = await sira("POST", yol(D, "teslim"), { op_id: op() });
  esit(t.status, 200, ad + "D teslim edildi");

  // ---------------------------------------------------------------- a + c) 22.12 12:00
  o.zaman(tr("2026-12-22T12:00:00"));
  const izle = sorguYakala(o.db);
  const g22 = await gun();
  izle.birak();
  esit(g22.gun, "2026-12-22", ad + "/gun günü 22.12");
  const idler = g22.sira.map((s) => s.id);
  check(idler.includes(A), ad + "(a) 20'sinde gelip bugün biten A /gun listesinde");
  check(idler.includes(D), ad + "(c) dün gelip bugün biten ve TESLİM EDİLEN D /gun listesinde");
  esit([g22.ozet.islenen_kg, g22.ozet.yag_kg], [9000, 1800], ad + "(a)(c) bugün işlenen = A 7.000 + D 2.000 kg, yağ 1.400 + 400");
  esit(idler.filter((id) => id === A).length, 1, ad + "A listede bir kez (UNION / OR tekrar üretmez)");

  if (hazir) {
    const kol = izle.sorgular.find((q) => q.sql.includes("INDEXED BY sira_durum_bitis") && q.sql.includes("bitis < ?"));
    check(Boolean(kol), "[hazır] /gun bugün biten kolu sira_durum_bitis ile çalıştı");
    const p = kol ? plan(o.db, kol.sql, kol.bag) : "";
    check(/SEARCH sira USING INDEX sira_durum_bitis \(yaghane_id=\? AND durum=\? AND bitis>\? AND bitis<\?\)/.test(p), "[hazır] EXPLAIN /gun bitiş kolu aralık araması: " + p);
    check(!/SCAN sira(?! USING)/.test(p), "[hazır] /gun sorgusunda tablo taraması yok: " + p);
    console.log("YD19.3 EXPLAIN /gun -> " + p);
  }

  const k22 = await sira("GET", "/api/yaghane/kokpit");
  esit(k22.status, 200, ad + "kokpit 200");
  esit([k22.body.ozet.islenen_kg, k22.body.ozet.cikan_yag, k22.body.ozet.bitti_sayi, k22.body.ozet.randiman], [9000, 1800, 2, 5], ad + "kokpit bugün: 9.000 kg, 1.800 yağ, 2 biten, randıman 5");
  const k20 = await sira("GET", "/api/yaghane/kokpit?gun=2026-12-20");
  esit([k20.body.ozet.islenen_kg, k20.body.ozet.bitti_sayi], [1000, 1], ad + "(a) kokpit 20.12: yalnız B (A 20'sine yazılmaz)");
  check(k20.body.sira.some((s) => s.id === A), ad + "kokpit 20.12 listesinde A (geliş) görünür");
  const k21 = await sira("GET", "/api/yaghane/kokpit?gun=2026-12-21");
  esit([k21.body.ozet.islenen_kg, k21.body.ozet.bitti_sayi], [0, 0], ad + "kokpit 21.12: biten yok");

  const r = await rapor("2026-12-20", "2026-12-22");
  const r20 = gunBul(r, "2026-12-20");
  const r21 = gunBul(r, "2026-12-21");
  const r22 = gunBul(r, "2026-12-22");
  esit([r20.gelen, r20.gelen_kg, r20.islenen, r20.islenen_kg, r20.yag_kg], [2, 8000, 1, 1000, 200], ad + "(a) rapor 20.12: gelen A+B, işlenen yalnız B");
  esit([r21.gelen, r21.gelen_kg, r21.islenen, r21.islenen_kg], [1, 2000, 0, 0], ad + "rapor 21.12: gelen D, işlenen yok");
  esit([r22.gelen, r22.gelen_kg, r22.islenen, r22.islenen_kg, r22.yag_kg, r22.yagli_kg], [1, 500, 2, 9000, 1800, 9000], ad + "(a) rapor 22.12: gelen C, işlenen A + D");
  esit(Object.keys(r22), ["gun", "ozet", "gelen", "iptal", "gelen_kg", "islenen", "islenen_kg", "yag_kg", "yagli_kg", "yagsiz", "baslayan", "bekleme_ms"], ad + "rapor gün alanları ve sırası değişmedi");
  esit(r20.bekleme_ms, tr("2026-12-20T10:30:00") - tr("2026-12-20T10:00:00") + (tr("2026-12-21T20:00:00") - tr("2026-12-20T10:00:00")), ad + "bekleme geliş gününde (A + B)");
  // e) toplam = günlerin toplamı
  for (const k of ["gelen", "gelen_kg", "islenen", "islenen_kg", "yag_kg", "yagli_kg", "yagsiz", "baslayan", "bekleme_ms"]) {
    esit(r.toplam[k], r.gunler.reduce((acc, x) => acc + Number(x[k] || 0), 0), ad + "(e) rapor toplam." + k + " = günlerin toplamı");
  }
  esit(r.toplam.islenen_kg, 10000, ad + "(e) rapor toplam işlenen 10.000 kg (A, B, D bir kez)");
  // Aralığın kenarları
  const yalniz22 = await rapor("2026-12-22", "2026-12-22");
  esit([yalniz22.toplam.gelen, yalniz22.toplam.islenen, yalniz22.toplam.islenen_kg], [1, 2, 9000], ad + "(a) aralıktan önce gelip aralıkta biten iş sayılır");
  const r2021 = await rapor("2026-12-20", "2026-12-21");
  esit([r2021.toplam.gelen_kg, r2021.toplam.islenen_kg], [10000, 1000], ad + "aralıkta gelip sonra biten işin yalnız geliş değerleri sayılır");
  // e) 7 günlük grafik ile Gösterge "bugün" aynı
  const izleR = sorguYakala(o.db);
  const hafta = await rapor("2026-12-16", "2026-12-22");
  izleR.birak();
  esit(gunBul(hafta, "2026-12-22").islenen_kg, g22.ozet.islenen_kg, ad + "(e) 7 günlük rapordaki bugün = /gun bugün işlenen");
  esit(gunBul(hafta, "2026-12-22").yag_kg, g22.ozet.yag_kg, ad + "(e) 7 günlük rapordaki bugün yağı = /gun yağ");
  esit(gunBul(hafta, "2026-12-22").islenen_kg, k22.body.ozet.islenen_kg, ad + "(e) 7 günlük rapordaki bugün = kokpit");
  if (hazir) {
    const rq = izleR.sorgular.find((q) => q.sql.includes("strftime('%Y-%m-%d'"));
    const p = rq ? plan(o.db, rq.sql, rq.bag) : "";
    check(/MULTI-INDEX OR/.test(p), "[hazır] EXPLAIN rapor: iki indeks aralığı (MULTI-INDEX OR): " + p);
    check(/SEARCH sira USING INDEX sira_gun \(yaghane_id=\? AND gun>\? AND gun<\?\)/.test(p), "[hazır] EXPLAIN rapor: sira_gun aralığı: " + p);
    check(/SEARCH sira USING INDEX sira_durum_bitis \(yaghane_id=\? AND durum=\? AND bitis>\? AND bitis<\?\)/.test(p), "[hazır] EXPLAIN rapor: sira_durum_bitis aralığı: " + p);
    check(!/SCAN sira(?! USING)/.test(p), "[hazır] rapor sorgusunda tablo taraması yok: " + p);
    console.log("YD19.3 EXPLAIN rapor -> " + p);
  }

  // ---------------------------------------------------------------- f) sezon randımanı (geliş gününe göre, tekrar/atlama yok)
  const sz = sezonBeklenen(o.db);
  esit([g22.ozet.sezon_randiman, g22.ozet.sezon_yagsiz], [sz.randiman, sz.yagsiz], ad + "(f) sezon randımanı = Σyağlı kg ÷ Σyağ (A, B, D bir kez)");
  esit(sz.randiman, 5, ad + "(f) sezon randımanı 10.000 ÷ 2.000 = 5");
  if (hazir) {
    const oz = o.db.db.prepare("SELECT gun, bitti_sayisi, yagli_kg FROM sira_gun_ozet ORDER BY gun").all().map((x) => [x.gun, x.bitti_sayisi, x.yagli_kg]);
    esit(oz, [["2026-12-20", 2, 8000], ["2026-12-21", 1, 2000]], "[hazır] (f) sira_gun_ozet geliş gününe göre kalır (A 20'sinde, D 21'inde)");
  }

  // ---------------------------------------------------------------- b) gece 02:00 biten iş önceki fabrika gününe
  o.zaman(tr("2026-12-22T13:00:00"));
  await baslat(C);
  o.zaman(tr("2026-12-23T02:00:00"));
  await bitir(C, 100);
  o.zaman(tr("2026-12-23T02:10:00"));
  const gGece = await gun();
  esit([gGece.gun, gGece.ozet.islenen_kg], ["2026-12-22", 9500], ad + "(b) 23.12 02:10 hâlâ 22.12; C bugünün işlenenine eklendi");

  // ---------------------------------------------------------------- d) Bitti geri alınınca o günden düşer
  const geri = await sira("POST", yol(C, "geri"), { op_id: op(), beklenen: "bitti" });
  esit(geri.status, 200, ad + "(d) C bitti geri alındı");
  const gGeri = await gun();
  esit(gGeri.ozet.islenen_kg, 9000, ad + "(d) geri alınca C bugünün işleneninden düştü");
  esit(gunBul(await rapor("2026-12-22", "2026-12-22"), "2026-12-22").islenen, 2, ad + "(d) geri alınca rapor 22.12'den düştü");
  o.zaman(tr("2026-12-23T02:20:00"));
  await bitir(C, 100);

  o.zaman(tr("2026-12-23T06:00:00"));
  const g23 = await gun();
  esit([g23.gun, g23.ozet.islenen_kg, g23.ozet.yag_kg], ["2026-12-23", 0, 0], ad + "(b) 23.12 06:00: bugün işlenen yok (C 22'sine yazıldı)");
  const r23 = await rapor("2026-12-22", "2026-12-23");
  esit([gunBul(r23, "2026-12-22").islenen, gunBul(r23, "2026-12-22").islenen_kg], [3, 9500], ad + "(b) rapor 22.12: A + D + C (02:00)");
  esit(gunBul(r23, "2026-12-23"), null, ad + "(b) rapor 23.12 satırı yok");
  const sz2 = sezonBeklenen(o.db);
  esit([g23.ozet.sezon_randiman, g23.ozet.sezon_yagsiz], [sz2.randiman, sz2.yagsiz], ad + "(f) ertesi gün sezon randımanı yine Σ ile aynı");
}

console.log((bad ? "FAIL " + bad + "/" : "PASS ") + (n - bad) + "/" + n + " YD19.3 bitiş günü (sunucu)");
process.exit(bad ? 1 : 0);
