// YD18 (D5) — Destek konsolu sunucu uçları (/api/destek/yaghaneler genişletmesi, /talepler, /talep/:id):
// zs_destek çerez koruması, fabrika açık talep sayısı + en kötü durumu, insan_bekliyor en üstte sıralama,
// durum süzgeci, cevap temizleme (<=500 krk), durum değiştirme, kâtibin cevabı GET /destek/talep ile görmesi,
// kota (bugün + son 7 gün, yaklasik: true), son 7 günde en sık arıza kodları, göçsüz uyum.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");

const { handle } = await import(join(dir, "worker.js"));
const S = await import(join(dir, "src/sema.mjs"));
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
const TUZ = "yd18-d5-test-tuz-0123456789abcdef0123456789";
const DESTEK_ANAHTAR = "yd18-d5-destek-anahtari-en-az-32-karakter-012345";
const T = Date.parse("2026-12-21T08:00:00Z");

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

async function ortamKur() {
  S.sutunOnbellegiSifirla();
  const db = new D1();
  db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
  for (const g of GOCLER) {
    db.exec(readFileSync(join(dir, g), "utf8"));
  }
  const a1 = tohum.argumanlar(["--fabrika", "Ortahan Yağ", "--kisa", "ortahan", "--ofis", "ofis1", "--havuzcu", "havuz1", "--tekrar", "2000"]);
  db.exec(await tohum.tohumSql(a1, { ofis: "ofis-sifresi-1", havuzcu: "havuz-sifresi-1" }, T));
  db.exec("UPDATE kullanici SET patron = 1 WHERE kullanici_adi = 'ofis1'");
  const a2 = tohum.argumanlar(["--fabrika", "Ege Yağ", "--kisa", "egeyag", "--ofis", "ofis2", "--havuzcu", "havuz2", "--tekrar", "2000"]);
  db.exec(await tohum.tohumSql(a2, { ofis: "ofis-sifresi-2", havuzcu: "havuz-sifresi-2" }, T));

  const env = { DB: db, GIZLI_TUZ: TUZ, DESTEK_ANAHTARI: DESTEK_ANAHTAR, SITE_ORIGIN: SITE };
  async function istek(yontem, yol, govde, hdr = {}, simdi = T) {
    const headers = { "CF-Connecting-IP": "198.51.100.50", Origin: SITE, ...hdr };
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
  const giris = async (ad, sifre) => ({ Cookie: (await istek("POST", "/api/yaghane/giris", { kullanici_adi: ad, sifre })).cerez.split(";")[0] });
  const O1 = await giris("ofis1", "ofis-sifresi-1");
  const O2 = await giris("ofis2", "ofis-sifresi-2");
  const kg = await istek("POST", "/api/destek/giris", { anahtar: DESTEK_ANAHTAR });
  const KC = { Cookie: kg.cerez.split(";")[0] };
  return { db, env, istek, O1, O2, KC };
}

const e = await ortamKur();

// 1) Konsol çerezi olmadan yeni talep uçları 401
esit((await e.istek("GET", "/api/destek/talepler")).status, 401, "çerezsiz /api/destek/talepler 401");
esit((await e.istek("GET", "/api/destek/talep/1")).status, 401, "çerezsiz /api/destek/talep/1 401");
esit((await e.istek("PUT", "/api/destek/talep/1", { durum: "cozuldu" })).status, 401, "çerezsiz PUT /api/destek/talep/1 401");

// 2) İki fabrikadan talepler + hatalar + kota verisi ekle
const t1 = await e.istek("POST", "/api/yaghane/destek/talep", { kategori: "kantar", ariza_kodu: "K-102", not: "Kantar sessiz" }, e.O1, T + 1000);
const t2 = await e.istek("POST", "/api/yaghane/destek/talep", { kategori: "rakam", ariza_kodu: "V-201", not: "Veresiye tutmuyor" }, e.O1, T + 2000);
await e.istek("PUT", "/api/yaghane/destek/talep/" + t2.body.talep.id + "/sonuc", { sonuc: "duzelmedi" }, e.O1, T + 3000);
const t3 = await e.istek("POST", "/api/yaghane/destek/talep", { kategori: "internet", ariza_kodu: "B-101" }, e.O2, T + 4000);

await e.istek("POST", "/api/yaghane/hata", { sayfa: "panel", tur: "api", mesaj: "Sunucu hatası 500", ariza_kodu: "K-102" }, e.O1, T + 5000);
await e.istek("POST", "/api/yaghane/hata", { sayfa: "panel", tur: "api", mesaj: "Sunucu hatası 500", ariza_kodu: "K-102" }, e.O1, T + 6000);
await e.db.prepare("INSERT INTO kota_sayac (gun, istek, rows_read, rows_written) VALUES ('2026-12-20', 4200, 180000, 900)").run();
await e.db.prepare("INSERT INTO kota_sayac (gun, istek, rows_read, rows_written) VALUES ('2026-12-21', 5100, 210000, 1100)").run();

// 3) GET /api/destek/yaghaneler: açık talep sayısı, en kötü durum, kota (yaklaşık) ve en sık kodlar
const yl = await e.istek("GET", "/api/destek/yaghaneler", undefined, e.KC, T + 7000);
esit(yl.status, 200, "/api/destek/yaghaneler 200");
esit(yl.body.talep_goc, true, "talep_goc = true");
esit(yl.body.talep_ozet, { acik: 3, insan_bekliyor: 1 }, "talep_ozet 3 açık, 1 insan bekliyor");
const ortahan = yl.body.yaghaneler.find((x) => x.kisa_ad === "ortahan");
const egeyag = yl.body.yaghaneler.find((x) => x.kisa_ad === "egeyag");
esit([ortahan.acik_talep, ortahan.en_kotu_durum], [2, "insan_bekliyor"], "ortahan: 2 açık talep, en kötü insan_bekliyor");
esit([egeyag.acik_talep, egeyag.en_kotu_durum], [1, "otomatik_cevap"], "egeyag: 1 açık talep, en kötü otomatik_cevap");
check(yl.body.kota && yl.body.kota.yaklasik === true && yl.body.kota.son_7_gun.length === 2, "kota özeti yaklasik=true ve son 7 gün dolu");
check(yl.body.en_sik_kodlar.length >= 2 && yl.body.en_sik_kodlar[0].kod === "K-102" && yl.body.en_sik_kodlar[0].sayi === 3, "en sık arıza kodu K-102 (2 hata + 1 talep = 3)");

// 4) GET /api/destek/talepler: insan_bekliyor en üstte + durum süzgeci
const tl = await e.istek("GET", "/api/destek/talepler", undefined, e.KC, T + 8000);
esit(tl.status, 200, "/api/destek/talepler 200");
esit(tl.body.talepler[0].id, t2.body.talep.id, "insan_bekliyor en üstte sıralanır");
esit(tl.body.talepler[0].durum, "insan_bekliyor", "ilk talep insan_bekliyor");

const tlInsan = await e.istek("GET", "/api/destek/talepler?durum=insan_bekliyor", undefined, e.KC, T + 8000);
esit(tlInsan.body.talepler.length, 1, "durum=insan_bekliyor süzgeci 1 talep döner");

// 5) GET /api/destek/talep/:id: teşhis paketi + son 24 saat hata özeti + kişisel veri yok
const ta = await e.istek("GET", "/api/destek/talep/" + t2.body.talep.id, undefined, e.KC, T + 9000);
esit(ta.status, 200, "/api/destek/talep/:id 200");
esit(ta.body.talep.kod, "DT-0002", "talep kodu DT-0002");
check(Array.isArray(ta.body.hatalar_24s) && ta.body.hatalar_24s.length === 1 && ta.body.hatalar_24s[0].ariza_kodu === "K-102", "son 24 saat hata özeti ariza_kodu ile gelir");

// 6) PUT /api/destek/talep/:id: cevap yazma (temizlenir!) ve kâtibin panelinde görünmesi + durum değiştirme
const cv = await e.istek(
  "PUT",
  "/api/destek/talep/" + t2.body.talep.id,
  { cevap_metni: "Kabloyu değiştirin, 0532 999 88 77 aramayın, tutar 15000 TL yazmayın." },
  e.KC,
  T + 10000
);
esit(cv.status, 200, "PUT cevap yazma 200");
check(!cv.body.talep.cevap_metni.includes("0532") && !cv.body.talep.cevap_metni.includes("15000"), "cevap metni sunucuda temizlendi: " + cv.body.talep.cevap_metni);
check(cv.body.talep.cevap_metni.startsWith("Kabloyu değiştirin"), "cevap Türkçe cümle başı korundu");

// Kâtip kendi /destek/talep ucundan cevabı görür
const katipOku = await e.istek("GET", "/api/yaghane/destek/talep", undefined, e.O1, T + 11000);
esit(katipOku.body.talep.cevap_metni, cv.body.talep.cevap_metni, "kâtip paneli destek cevabını görür");

// Durum değiştir: cozuldu / kapandi
const dz = await e.istek("PUT", "/api/destek/talep/" + t2.body.talep.id, { durum: "cozuldu" }, e.KC, T + 12000);
esit([dz.status, dz.body.talep.durum], [200, "cozuldu"], "konsol talebi cozuldu yapar");
const kp = await e.istek("PUT", "/api/destek/talep/" + t3.body.talep.id, { durum: "kapandi" }, e.KC, T + 13000);
esit([kp.status, kp.body.talep.durum], [200, "kapandi"], "konsol talebi kapandi yapar");

console.log((bad ? "FAIL " + bad + "/" : "PASS ") + (n - bad) + "/" + n + " YD18 D5 destek konsolu (sunucu)");
process.exit(bad ? 1 : 0);
