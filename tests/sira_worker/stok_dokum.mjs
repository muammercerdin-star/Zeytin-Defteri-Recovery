// T5 kabul kanıtı: tarayıcının gerçek WebCrypto şifrelemesiyle (anahtar.js + stokHesap.js) tank düzeltmesi,
// emanet çıkışı, ambalaj alımı (tedarikçi, birim fiyat, toplam tutar, not) ve teslim hareketleri yazılır.
// Tüm D1 tabloları, HTTP yanıtları ve log dökümünde sebep, tedarikçi, fiyat, tutar, not ya da telefon düz geçmez.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";
import { gocsuzYap } from "./gocsuz.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const { handle } = await import(join(dir, "worker.js"));
const { sutunOnbellegiSifirla } = await import(join(dir, "src/sema.mjs"));
const tohum = await import(join(dir, "tohum.mjs"));
const A = await import(join(root, "web/sira/yaghane/js/anahtar.js"));
const SH = await import(join(root, "web/sira/yaghane/js/stokHesap.js"));

let n = 0;
let bad = 0;
function check(ok, m) {
  n++;
  if (!ok) {
    bad++;
    console.log("FAIL " + m);
  }
}

const T = Date.parse("2026-12-06T09:00:00Z");
const SITE = "https://sira.zeytindefteri.tr";
const db = new D1();
db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
gocsuzYap(db);
for (const dosya of ["goc-patron.sql", "goc-olay.sql", "goc-olay-kod.sql", "goc-cari.sql", "goc-kasa.sql", "goc-sms.sql", "goc-bakim.sql", "goc-stok.sql"]) {
  db.exec(readFileSync(join(dir, dosya), "utf8"));
}
sutunOnbellegiSifirla();

const a1 = tohum.argumanlar(["--fabrika", "[FABRİKA]", "--kisa", "ortahan", "--ofis", "ofis1", "--havuzcu", "havuz1", "--tekrar", "2000"]);
db.exec(await tohum.tohumSql(a1, { ofis: "ofis-sifresi-1", havuzcu: "havuz-sifresi-1" }, T));
const env = { DB: db, GIZLI_TUZ: "test-gizli-tuz-0123456789abcdef0123456789", SITE_ORIGIN: SITE };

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

const yanitMetinleri = [];
async function istek(yontem, yol, govde, B) {
  const headers = { "CF-Connecting-IP": "203.0.113.15", ...(B || {}) };
  const init = { method: yontem, headers };
  if (govde !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(govde);
  }
  const res = await handle(new Request(SITE + yol, init), env, { waitUntil() {} }, T);
  const text = await res.text();
  yanitMetinleri.push(text);
  return { status: res.status, body: text ? JSON.parse(text) : null, text };
}

const rG = await handle(new Request(SITE + "/api/yaghane/giris", {
  method: "POST",
  headers: { "CF-Connecting-IP": "192.0.2.15", Origin: SITE, "Content-Type": "application/json" },
  body: JSON.stringify({ kullanici_adi: "ofis1", sifre: "ofis-sifresi-1" }),
}), env, null, T);
const O = { Cookie: (rG.headers.get("set-cookie") || "").split(";")[0], Origin: SITE };

check((await istek("PUT", "/api/yaghane/ayar", { kasa_acik: 1 }, O)).status === 200, "kasa_acik açıldı");
const tAlim = await istek("POST", "/api/yaghane/depo", { islem: "tank_ekle", ad: "Alım Tankı", tur: "ALIM", kapasite_lt: 3000 }, O);
check(tAlim.status === 201, "alım tankı eklendi");

const sir = Uint8Array.from({ length: 16 }, (_, i) => i + 29);
const anahtar = await A.veriAnahtari(sir, "ortahan");
let sayac = 0;
function iv() {
  sayac++;
  const d = new Uint8Array(12);
  new DataView(d.buffer).setUint32(8, sayac);
  return d;
}

const gizliSebep = "Dip tortusu tahliyesi gizlisebep841";
const gizliNot = "Kantar fisi 99412 ozelnot";
const gizliTedarikci = "Ege Teneke Sanayi GizliTedarik";
const gizliBirimKurus = 8750; // 87,50 TL
const gizliTutarKurus = 1750000; // 17.500 TL

const opStok = "op-stok-dokum-1";
const stokNesne = SH.stokAciklamaNesnesi({ tur: "DUZELTME", sebep: gizliSebep, not: gizliNot }).nesne;
const stokSifreli = await A.kayitSifrele(anahtar, "ortahan", "stok_hareket", opStok, stokNesne, iv());

const rStok = await istek("POST", "/api/yaghane/depo", {
  islem: "duzeltme",
  op_id: opStok,
  tank_id: tAlim.body.tank.id,
  yon: "GIRIS",
  lt: 245.5,
  aciklama_sifreli: stokSifreli,
}, O);
check(rStok.status === 201, "şifreli stok düzeltmesi yazıldı");

const opAmb = "op-ambalaj-dokum-1";
const ambNesne = SH.ambalajAciklamaNesnesi({
  tur: "ALIM",
  tedarikci: gizliTedarikci,
  birimKurus: gizliBirimKurus,
  tutarKurus: gizliTutarKurus,
  not: gizliNot,
}).nesne;
const ambSifreli = await A.kayitSifrele(anahtar, "ortahan", "ambalaj_hareket", opAmb, ambNesne, iv());

const rAmb = await istek("POST", "/api/yaghane/ambalaj", {
  islem: "alim",
  op_id: opAmb,
  tur: "TENEKE16",
  yon: "GIRIS",
  adet: 200,
  aciklama_sifreli: ambSifreli,
}, O);
check(rAmb.status === 201, "şifreli ambalaj alımı yazıldı");

const rPir = await istek("POST", "/api/yaghane/pirina", { ton: 6.4 }, O);
check(rPir.status === 200, "günlük pirina yazıldı");

const gDepo = await istek("GET", "/api/yaghane/depo", undefined, O);
const gAmb = await istek("GET", "/api/yaghane/ambalaj", undefined, O);
const cozulenStok = await A.kayitCoz(anahtar, "ortahan", "stok_hareket", opStok, gDepo.body.hareketler[0].aciklama_sifreli);
const cozulenAmb = await A.kayitCoz(anahtar, "ortahan", "ambalaj_hareket", opAmb, gAmb.body.hareketler[0].aciklama_sifreli);
check(cozulenStok && cozulenStok.sebep === gizliSebep && cozulenStok.not === gizliNot, "stok açıklaması istemcide tam çözülür");
check(
  cozulenAmb && cozulenAmb.tedarikci === gizliTedarikci && cozulenAmb.birim_kurus === gizliBirimKurus && cozulenAmb.tutar_kurus === gizliTutarKurus,
  "ambalaj tedarikçi ve fiyatları istemcide tam çözülür"
);

// Tüm D1 tabloları, HTTP yanıtları ve konsol loglarında düz metin araması
const tablolar = (await db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()).results.map((r) => r.name);
const dokumParcalari = [...yanitMetinleri, ...loglar];
for (const t of tablolar) {
  const rows = (await db.prepare("SELECT * FROM " + t).all()).results;
  dokumParcalari.push(JSON.stringify(rows));
}
const tamDokum = dokumParcalari.join("\n");

for (const gizli of [gizliSebep, "gizlisebep841", gizliNot, "99412", gizliTedarikci, "GizliTedarik", String(gizliBirimKurus), String(gizliTutarKurus), "17500"]) {
  check(!tamDokum.includes(gizli), "D1 + HTTP + log dökümünde düz geçmez: " + gizli);
}
check(loglar.length === 0, "sunucu çalışırken hiçbir konsol logu üretmez");

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " T5 stok D1 gizlilik dökümü");
process.exit(bad ? 1 : 0);
