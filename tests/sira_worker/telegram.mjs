// YD18 (D4) — Telegram bildirimi testleri:
// - Secret yokken sessiz geçiş (fetch çağrılmaz, sistem çalışır)
// - Yeni talep, ACİL düzelmedi, 15 dk >=5 yeni hata imzası (saatte en çok 1), kota %70/%90 ve D1 sınır ACİL
// - Mesajda not metni, isim, telefon, plaka ve tutar ASLA yok; yalnız izinli alanlar + konsol bağlantısı
// - Fabrika başına saatte en çok 20 mesaj
// - Telegram başarısız olursa kullanıcıyı bekletmez, yalnız hata_kaydi'na (S-102) yazar ve token sızdırmaz
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");

const { handle } = await import(join(dir, "worker.js"));
const S = await import(join(dir, "src/sema.mjs"));
const TG = await import(join(dir, "src/telegram.mjs"));
const K = await import(join(dir, "src/kota.mjs"));
const tohum = await import(join(dir, "tohum.mjs"));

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

const SITE = "https://sira.zeytindefteri.tr";
const TUZ = "yd18-d4-test-tuz-0123456789abcdef0123456789";
const T = Date.parse("2026-12-21T07:00:00Z"); // 10:00 Türkiye
const SAHTE_TOKEN = "999999:TEST_BOT_TOKEN_GIZLI_123456";
const SAHTE_CHAT = "-1001234567890";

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

async function ortamKur(telegramAcik = true) {
  S.sutunOnbellegiSifirla();
  TG.telegramDurumSifirla();
  const db = new D1();
  db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
  for (const g of GOCLER) {
    db.exec(readFileSync(join(dir, g), "utf8"));
  }
  const a1 = tohum.argumanlar(["--fabrika", "Ortahan Yağ", "--kisa", "ortahan", "--ofis", "ofis1", "--havuzcu", "havuz1", "--tekrar", "2000"]);
  db.exec(await tohum.tohumSql(a1, { ofis: "ofis-sifresi-1", havuzcu: "havuz-sifresi-1" }, T));
  const env = {
    DB: db,
    GIZLI_TUZ: TUZ,
    SITE_ORIGIN: SITE,
    ...(telegramAcik ? { TELEGRAM_BOT_TOKEN: SAHTE_TOKEN, TELEGRAM_CHAT_ID: SAHTE_CHAT } : {}),
  };
  async function istek(yontem, yol, govde, hdr = {}, simdi = T) {
    const headers = { "CF-Connecting-IP": "198.51.100.40", Origin: SITE, ...hdr };
    const init = { method: yontem, headers };
    if (govde !== undefined) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(govde);
    }
    const arka = [];
    const res = await handle(new Request(SITE + yol, init), env, { waitUntil(p) { arka.push(p); } }, simdi);
    const txt = await res.text();
    await Promise.allSettled(arka);
    return { status: res.status, body: txt ? JSON.parse(txt) : null, cerez: res.headers.get("set-cookie") || "" };
  }
  const O1 = { Cookie: (await istek("POST", "/api/yaghane/giris", { kullanici_adi: "ofis1", sifre: "ofis-sifresi-1" })).cerez.split(";")[0] };
  return { db, env, istek, O1 };
}

// 1) Secret yokken sessiz geçiş (fetch hiç çağrılmaz, talep normal çalışır)
{
  const e = await ortamKur(false);
  let cagri = 0;
  TG.telegramFetchAyarla(async () => {
    cagri++;
    return { ok: true, status: 200 };
  });
  const r = await e.istek("POST", "/api/yaghane/destek/talep", { kategori: "kantar", not: "kantar durdu" }, e.O1);
  esit([r.status, cagri], [201, 0], "secret yokken talep 201 ve Telegram fetch 0 kez çağrılır");
}

// 2) Yeni talep + ACİL düzelmedi: kişisel veri/not metni YOK, konsol bağlantısı VAR
{
  const e = await ortamKur(true);
  const gidenler = [];
  TG.telegramFetchAyarla(async (url, init) => {
    gidenler.push({ url, body: JSON.parse(init.body) });
    return { ok: true, status: 200 };
  });

  const t1 = await e.istek(
    "POST",
    "/api/yaghane/destek/talep",
    {
      kategori: "kantar",
      ariza_kodu: "K-102",
      not: "Özel gizli not metni kantar kablosu 05321234567 12500 TL",
    },
    e.O1
  );
  esit([t1.status, gidenler.length], [201, 1], "yeni talepte 1 Telegram mesajı gitti");
  const m1 = gidenler[0].body.text;
  check(m1.includes("ortahan") && m1.includes("DT-0001") && m1.includes("K-102") && m1.includes("10:00"), "mesaj fabrika, kod, arıza ve saat taşır");
  check(m1.includes("https://sira.zeytindefteri.tr/destek/"), "mesaj konsol bağlantısı taşır");
  check(!m1.includes("Özel") && !m1.includes("gizli") && !m1.includes("kablosu") && !m1.includes("0532") && !m1.includes("12500"), "Telegram mesajında not metni ve kişisel veri ASLA yok");

  // Düzelmedi -> başında ACİL
  await e.istek("PUT", "/api/yaghane/destek/talep/" + t1.body.talep.id + "/sonuc", { sonuc: "duzelmedi" }, e.O1, T + 60000);
  esit(gidenler.length, 2, "düzelmedi için 2. Telegram mesajı gitti");
  const m2 = gidenler[1].body.text;
  check(m2.startsWith("ACİL") && m2.includes("DT-0001") && m2.includes("İnsan bekliyor"), "düzelmedi mesajı ACİL ile başlar");
}

// 3) 15 dakikada >= 5 yeni hata imzası -> 1 uyarı; aynı fabrikaya aynı saatte ikinci kez gitmez
{
  const e = await ortamKur(true);
  const gidenler = [];
  TG.telegramFetchAyarla(async (url, init) => {
    gidenler.push(JSON.parse(init.body).text);
    return { ok: true, status: 200 };
  });

  for (let i = 1; i <= 4; i++) {
    await e.istek("POST", "/api/yaghane/hata", { sayfa: "panel", tur: "hata", mesaj: "hata ornek " + i, ariza_kodu: "E-103" }, e.O1, T + i * 1000);
  }
  esit(gidenler.length, 0, "4 yeni hata imzasında henüz uyarı gitmez");

  await e.istek("POST", "/api/yaghane/hata", { sayfa: "panel", tur: "hata", mesaj: "hata ornek 5", ariza_kodu: "E-103" }, e.O1, T + 5000);
  esit(gidenler.length, 1, "5. yeni hata imzasında Telegram uyarısı gider");
  check(gidenler[0].includes("ortahan") && gidenler[0].includes("E-103") && gidenler[0].includes("15 dk"), "hata artışı mesaj içeriği doğru");

  // 6. yeni hata imzası aynı saatte ikinci kez uyarı göndermez
  await e.istek("POST", "/api/yaghane/hata", { sayfa: "panel", tur: "hata", mesaj: "hata ornek 6", ariza_kodu: "E-103" }, e.O1, T + 6000);
  esit(gidenler.length, 1, "aynı saatte ikinci hata artışı uyarısı gitmez");
}

// 4) Kota eşiği (%70 / %90) ve D1 sınır hatası ACİL Telegram mesajları
{
  const e = await ortamKur(true);
  const gidenler = [];
  TG.telegramFetchAyarla(async (url, init) => {
    gidenler.push(JSON.parse(init.body).text);
    return { ok: true, status: 200 };
  });

  await e.db.prepare("INSERT INTO kota_sayac (gun, istek, rows_read, rows_written) VALUES ('2026-12-21', 72000, 1000, 1000)").run();
  K.kotaIstekArtir(e.db, T);
  await K.kotaBosaltPlanla(e.db, e.env, null, T, null, { zorla: true });
  check(gidenler.length === 1 && gidenler[0].includes("L-200") && gidenler[0].includes("%70"), "%70 kota uyarısı Telegram'a gider");

  await e.db.prepare("UPDATE kota_sayac SET istek = 92000 WHERE gun = '2026-12-21'").run();
  K.kotaIstekArtir(e.db, T + 70000);
  await K.kotaBosaltPlanla(e.db, e.env, null, T + 70000, null, { zorla: true });
  check(gidenler.length === 2 && gidenler[1].startsWith("ACİL") && gidenler[1].includes("%90"), "%90 ikinci ACİL kota uyarısı Telegram'a gider");

  const d1Msg = TG.telegramMetniKur({ tur: "d1_sinir", acil: true, kod: "L-201", simdi: T });
  check(d1Msg.includes("ACİL · Cloudflare D1 kotası doldu") && d1Msg.includes("L-201"), "D1 sınır mesajı ACİL + L-201 içerir");
}

// 5) Fabrika başına saatte en çok 20 mesaj hız sınırı
{
  const e = await ortamKur(true);
  let giden = 0;
  TG.telegramFetchAyarla(async () => {
    giden++;
    return { ok: true, status: 200 };
  });
  for (let i = 1; i <= 25; i++) {
    await TG.telegramBildir({
      tur: "yeni_talep",
      yaghane_id: 1,
      kisa_ad: "ortahan",
      talep: { kod: "DT-0001", ariza_kodu: "K-102", kategori: "kantar", durum: "otomatik_cevap" },
      env: e.env,
      simdi: T + i * 1000,
    });
  }
  esit(giden, 20, "fabrika başına saatte en çok 20 Telegram mesajı gider");
}

// 6) Telegram başarısız olursa talep yine 201 döner, yalnız hata_kaydi'na S-102 yazılır ve token sızmaz
{
  const e = await ortamKur(true);
  TG.telegramFetchAyarla(async () => ({ ok: false, status: 502 }));
  const r = await e.istek("POST", "/api/yaghane/destek/talep", { kategori: "yazici" }, e.O1);
  esit(r.status, 201, "Telegram 502 verse bile talep 201 döner (kullanıcıyı bekletmez/bozmaz)");
  const hataSatir = await e.db.prepare("SELECT * FROM hata_kaydi WHERE uc = '/api/telegram'").first();
  check(Boolean(hataSatir) && hataSatir.ariza_kodu === "S-102" && hataSatir.http === 502, "Telegram hatası hata_kaydi'na S-102 olarak düştü");
  check(!JSON.stringify(hataSatir).includes(SAHTE_TOKEN), "bot token'ı hata_kaydi'na sızmaz");
}

TG.telegramFetchAyarla(null);
TG.telegramDurumSifirla();

console.log((bad ? "FAIL " + bad + "/" : "PASS ") + (n - bad) + "/" + n + " YD18 D4 Telegram bildirimleri (sunucu)");
process.exit(bad ? 1 : 0);
