// T3a kabul kanıtı: tarayıcının gerçek şifreleme koduyla (web/sira/yaghane/js/anahtar.js) üretici, teslim, tahsilat
// ve düzeltme yazılır; sonra D1'in BÜTÜN tabloları dökülür. Dökümde örnek ad, köy, not, ödeme şekli ya da kuruş
// tutarı ("235000" gibi) düz geçmemeli. Sunucu ve log da bunları görmez. IV'ler sabittir (rastgelelik yok).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";
import { gocsuzKasa } from "./gocsuz.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const { handle } = await import(join(dir, "worker.js"));
const tohum = await import(join(dir, "tohum.mjs"));
const A = await import(join(root, "web/sira/yaghane/js/anahtar.js"));

let n = 0;
let bad = 0;
function check(ok, m) {
  n++;
  if (!ok) {
    bad++;
    console.log("FAIL " + m);
  }
}

const T = Date.parse("2026-12-04T09:00:00Z");
const SITE = "https://sira.zeytindefteri.tr";
const db = new D1();
db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
// T3a kanıtı goc-kasa'sız veritabanında (T3a akışı aynen); kasa dökümü kasa_dokum.mjs'te.
gocsuzKasa(db);
const a1 = tohum.argumanlar(["--fabrika", "[FABRİKA]", "--kisa", "ortahan", "--ofis", "ofis1", "--havuzcu", "havuz1", "--tekrar", "2000"]);
db.exec(await tohum.tohumSql(a1, { ofis: "ofis-sifresi-1", havuzcu: "havuz-sifresi-1" }, T));
const env = { DB: db, GIZLI_TUZ: "test-gizli-tuz-0123456789abcdef0123456789", SITE_ORIGIN: SITE };

// Sunucunun yazdığı her log satırı yakalanır (kişisel veri log'a da düşmemeli).
const loglar = [];
for (const ad of ["log", "info", "warn", "error", "debug"]) {
  const asil = console[ad].bind(console);
  console[ad] = (...x) => {
    if (ad === "log" && /^(PASS|FAIL)/.test(String(x[0]))) {
      asil(...x);
      return;
    }
    loglar.push(x.map(String).join(" "));
  };
}

let simdi = T;
async function istek(yontem, yol, govde, B) {
  const headers = { "CF-Connecting-IP": "203.0.113.7", ...(B || {}) };
  const init = { method: yontem, headers };
  if (govde !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(govde);
  }
  const res = await handle(new Request(SITE + yol, init), env, { waitUntil() {} }, simdi);
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, text };
}
async function giris(ad, sifre) {
  const r = await handle(new Request(SITE + "/api/yaghane/giris", {
    method: "POST",
    headers: { "CF-Connecting-IP": "192.0.2.9", Origin: SITE, "Content-Type": "application/json" },
    body: JSON.stringify({ kullanici_adi: ad, sifre }),
  }), env, null, simdi);
  return { Cookie: (r.headers.get("set-cookie") || "").split(";")[0], Origin: SITE };
}

// Fabrika anahtarı (sabit sır) ve sabit IV üreteci: her kayıt ayrı IV alır.
const sir = Uint8Array.from({ length: 20 }, (_, i) => i + 1);
const KISA = "ortahan";
const anahtar = await A.veriAnahtari(sir, KISA);
let ivSayaci = 0;
function iv() {
  ivSayaci++;
  return Uint8Array.from({ length: 12 }, (_, i) => (ivSayaci * 13 + i) & 255);
}
async function sifrele(tablo, op, nesne) {
  return A.kayitSifrele(anahtar, KISA, tablo, op, nesne, iv());
}

const O = await giris("ofis1", "ofis-sifresi-1");
const H = await giris("havuz1", "havuz-sifresi-1");
await istek("PUT", "/api/yaghane/ayar", { ucret_kg: 5, kasa_acik: 1, teneke16_kurus: 10000, bidon5_kurus: 4000 }, O);

const URETICI = { ad: "Hasan Çelik", koy: "Yukarıköy", not: "Kalan borcu hasat sonunda ödeyecek." };
const uOp = "op-dokum-uretici-01";
const u = await istek("POST", "/api/yaghane/uretici", { op_id: uOp, veri_sifreli: await sifrele("uretici", uOp, URETICI) }, O);
check(u.status === 201, "üretici eklendi");
const uid = u.body.uretici.id;

const m = await istek("POST", "/api/yaghane/sira", { op_id: "op-dokum-sira-0001", kasa: 25, kg: 850 }, H);
await istek("POST", "/api/yaghane/sira/" + m.body.id + "/baslat", { op_id: "op-dokum-sira-0002" }, O);
await istek("POST", "/api/yaghane/sira/" + m.body.id + "/bitti", { op_id: "op-dokum-sira-0003", yag_kg: 180 }, O);

const satirlar = [
  ["op-dokum-hareket-01", { tur: "SIKIM", tutar_kurus: 425000, yon: "B", sekil: null, aciklama: "Sıkım ücreti · Sıra 4 · 850 kg × 5 TL" }],
  ["op-dokum-hareket-02", { tur: "TENEKE", tutar_kurus: 110000, yon: "B", sekil: null, aciklama: "Teneke · 11 adet", adet: 11 }],
  ["op-dokum-hareket-03", { tur: "TAHSILAT", tutar_kurus: 300000, yon: "A", sekil: "nakit", aciklama: "Nakit tahsilat" }],
];
const hareketler = [];
for (const [op, nesne] of satirlar) {
  hareketler.push({ op_id: op, veri_sifreli: await sifrele("cari_hareket", op, nesne) });
}
const t = await istek("POST", "/api/yaghane/sira/" + m.body.id + "/teslim", { op_id: "op-dokum-teslim-01", uretici_id: uid, hareketler, uygulanan_kg_ucret: 5 }, O);
check(t.status === 200 && t.body.cari === 3, "teslim + 3 şifreli cari satırı yazıldı");
simdi += 60000;
const tOp = "op-dokum-tahsil-01";
const tah = await istek("POST", "/api/yaghane/cari", { op_id: tOp, uretici_id: uid, veri_sifreli: await sifrele("cari_hareket", tOp, { tur: "TAHSILAT", tutar_kurus: 235000, yon: "A", sekil: "havale", aciklama: "Havale / EFT tahsilat" }) }, O);
const dOp = "op-dokum-duzelt-01";
const duz = await istek("POST", "/api/yaghane/cari", { op_id: dOp, uretici_id: uid, ters_id: tah.body.hareket.id, veri_sifreli: await sifrele("cari_hareket", dOp, { tur: "DUZELTME", tutar_kurus: 235000, yon: "B", aciklama: "Tahsilatın tersi", sebep: "yanlış kişi" }) }, O);
check(tah.status === 201 && duz.status === 201, "tahsilat ve ters kayıt yazıldı");

// İstemci her şeyi geri çözebilir (sunucu bozmadı).
const liste = (await istek("GET", "/api/yaghane/cari", undefined, O)).body.hareketler;
const cozulen = [];
for (const h of liste) {
  cozulen.push(await A.kayitCoz(anahtar, KISA, "cari_hareket", h.op_id, h.veri_sifreli));
}
check(cozulen.map((x) => x && x.tutar_kurus).join(",") === "425000,110000,300000,235000,235000", "istemci bütün tutarları geri çözer");
const ul = (await istek("GET", "/api/yaghane/uretici", undefined, O)).body.ureticiler[0];
const ucoz = await A.kayitCoz(anahtar, KISA, "uretici", ul.op_id, ul.veri_sifreli);
check(ucoz && ucoz.ad === "Hasan Çelik" && ucoz.not === URETICI.not, "istemci üreticiyi geri çözer");

// ---------------------------------------------------------------- D1'in bütün tabloları dökülür
const tablolar = (await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all()).results.map((x) => x.name);
check(tablolar.includes("uretici") && tablolar.includes("cari_hareket") && tablolar.includes("islem_kaydi") && tablolar.includes("olay"), "döküm bütün tabloları kapsar");
let dokum = "";
for (const tb of tablolar) {
  const r = await db.prepare("SELECT * FROM " + tb).all();
  dokum += tb + ": " + JSON.stringify(r.results) + "\n";
}
const ARANAN = [
  "Hasan", "Çelik", "Celik", "HASAN", "Yukarıköy", "Yukarikoy", "Kalan borcu", "hasat",
  "235000", "425000", "110000", "300000", "2350", "4250", "5350", "2.350", "4.250", "3.000", "1.100",
  "nakit", "havale", "SIKIM", "TENEKE", "TAHSILAT", "\"DUZELTME", "tutar_kurus", "\"tur\"", "yanlış kişi", "Teneke · 11",
];
// Kısa sayılar rastgele müşteri kodunda ya da şifreli metnin içinde tesadüfen geçebilir: kod değerleri çıkarılır,
// sayı yalnız kendi başına duruyorsa (harf/rakam bitişik değilse) sızıntı sayılır.
const kodsuzDokum = dokum.replace(/(\\*"kod\\*":\\*")\d{4}(\\*")/g, "$1$2");
function duzGeciyor(metin, a) {
  if (!/^\d+$/.test(a)) {
    return metin.includes(a);
  }
  return new RegExp("(?<![A-Za-z0-9_+/-])" + a + "(?![A-Za-z0-9_+/-])").test(metin);
}
for (const a of ARANAN) {
  check(!duzGeciyor(kodsuzDokum, a), "D1 dökümünde düz geçmiyor: " + a);
}
const cevaplar = JSON.stringify([u.body, t.body, tah.body, duz.body]);
for (const a of ["Hasan", "235000", "nakit"]) {
  check(!cevaplar.includes(a), "sunucu cevaplarında düz geçmiyor: " + a);
}
check(loglar.every((l) => !ARANAN.some((a) => l.includes(a))), "sunucu log'unda düz geçmiyor (" + loglar.length + " satır)");
// Düz kalabilenler (belge §B): kg, yağ, kilo başı ücret, teneke/bidon fiyatı (tarife gibi).
check(/"kg":850/.test(dokum) && /"ucret_kg":5/.test(dokum) && /"teneke16_kurus":10000/.test(dokum), "düz kalabilen anonim sayılar (kg, ücret, teneke fiyatı) yerinde");

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " T3a D1 dökümü: tutar ve isim düz değil");
process.exit(bad ? 1 : 0);
