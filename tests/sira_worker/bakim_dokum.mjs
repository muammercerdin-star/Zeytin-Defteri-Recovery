// T13 kabul kanıtı: tarayıcının gerçek şifrelemesiyle (anahtar.js + bakimHesap.js) bakım kaydı ve bağlı kasa
// masrafı yazılır, sonra iptal edilir. D1 dökümünde yapılan iş, parça, usta adı, tutar, not ya da iptal sebebi düz geçmez.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const { handle } = await import(join(dir, "worker.js"));
const tohum = await import(join(dir, "tohum.mjs"));
const A = await import(join(root, "web/sira/yaghane/js/anahtar.js"));
const BH = await import(join(root, "web/sira/yaghane/js/bakimHesap.js"));

let n = 0;
let bad = 0;
function check(ok, m) {
  n++;
  if (!ok) {
    bad++;
    console.log("FAIL " + m);
  }
}

const T = Date.parse("2026-12-05T09:00:00Z");
const SITE = "https://sira.zeytindefteri.tr";
const db = new D1();
db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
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

async function istek(yontem, yol, govde, B) {
  const headers = { "CF-Connecting-IP": "203.0.113.9", ...(B || {}) };
  const init = { method: yontem, headers };
  if (govde !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(govde);
  }
  const res = await handle(new Request(SITE + yol, init), env, { waitUntil() {} }, T);
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, text };
}

const rG = await handle(new Request(SITE + "/api/yaghane/giris", {
  method: "POST",
  headers: { "CF-Connecting-IP": "192.0.2.9", Origin: SITE, "Content-Type": "application/json" },
  body: JSON.stringify({ kullanici_adi: "ofis1", sifre: "ofis-sifresi-1" }),
}), env, null, T);
const O = { Cookie: (rG.headers.get("set-cookie") || "").split(";")[0], Origin: SITE };

check((await istek("PUT", "/api/yaghane/ayar", { bakim_acik: 1, kasa_acik: 1 }, O)).status === 200, "bakim_acik + kasa_acik açıldı");
const m = await istek("POST", "/api/yaghane/bakim/makine", { ad: "Dekantör 1", tur: "DEKANTOR" }, O);
check(m.status === 201, "makine eklendi");

// Gerçek tarayıcı anahtarı
const sir = Uint8Array.from({ length: 16 }, (_, i) => i + 17);
const anahtar = await A.veriAnahtari(sir, "ortahan");
let sayac = 0;
function iv() {
  sayac++;
  const d = new Uint8Array(12);
  new DataView(d.buffer).setUint32(8, sayac);
  return d;
}

const opB = "op-bakim-dokum-1";
const opK = "op-kasa-dokum-1";
const gizliIs = "Ana rulman kecesi degisti gizliis";
const gizliParca = "SKF-6312 rulman takimi";
const gizliUsta = "Mehmet Usta Servistek";
const gizliTutar = 1485000; // 14.850 TL
const gizliNot = "Garanti kapsam disi ozel aciklama";
const gizliIptal = "Yanlis faturaya yazilmis iptalsebeb";

const nesne = BH.bakimNesnesi({
  yapilanIs: gizliIs,
  degisenParca: gizliParca,
  ustaAdi: gizliUsta,
  tutarKurus: gizliTutar,
  not: gizliNot,
}).nesne;
const kasaNesne = BH.bakimKasaNesnesi("Dekantör 1", gizliIs, gizliTutar, "havale").nesne;

const vBakim = await A.kayitSifrele(anahtar, "ortahan", "bakim_kayit", opB, nesne, iv());
const vKasa = await A.kayitSifrele(anahtar, "ortahan", "kasa_hareket", opK, kasaNesne, iv());
const k1 = await istek("POST", "/api/yaghane/bakim/kayit", {
  op_id: opB,
  makine_id: m.body.makine.id,
  tur: "ARIZA",
  durus_dk: 40,
  veri_sifreli: vBakim,
  kasaya_yaz: true,
  kasa_op_id: opK,
  kasa_veri_sifreli: vKasa,
}, O);
check(k1.status === 201, "şifreli bakım ve kasa kaydı yazıldı");

const iptN = BH.bakimIptalNesnesi(nesne, gizliIptal).nesne;
const vBakimIpt = await A.kayitSifrele(anahtar, "ortahan", "bakim_kayit", opB, iptN, iv());
const vKasaIpt = await A.kayitSifrele(anahtar, "ortahan", "kasa_hareket", opK, { ...kasaNesne, iptal_sebep: gizliIptal }, iv());
const ipt = await istek("POST", "/api/yaghane/bakim/kayit/" + k1.body.kayit.id + "/iptal", {
  veri_sifreli: vBakimIpt,
  kasa_veri_sifreli: vKasaIpt,
}, O);
check(ipt.status === 200, "şifreli iptal yazıldı");

const g = await istek("GET", "/api/yaghane/bakim", undefined, O);
check(g.status === 200 && g.body.kayitlar.length === 1, "GET /bakim 1 kayıt döner");
const cozulen = await A.kayitCoz(anahtar, "ortahan", "bakim_kayit", opB, g.body.kayitlar[0].veri_sifreli);
check(cozulen && cozulen.yapilan_is === gizliIs && cozulen.tutar_kurus === gizliTutar && cozulen.iptal_sebep === gizliIptal, "telefonda şifre çözülünce tüm alanlar tam döner");

// D1'in BÜTÜN tablolarını dök ve düz metin araması yap
const tablolar = (await db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()).results.map((r) => r.name);
const dokum = [];
for (const t of tablolar) {
  const rows = (await db.prepare("SELECT * FROM " + t).all()).results;
  dokum.push(JSON.stringify(rows));
}
const hepsi = dokum.join("\n") + "\n" + g.text + "\n" + loglar.join("\n");
for (const gizli of [gizliIs, gizliParca, gizliUsta, String(gizliTutar), "14850", gizliNot, gizliIptal, "gizliis", "SKF-6312", "Mehmet Usta", "iptalsebeb", "havale"]) {
  check(!hepsi.includes(gizli), "D1 dökümü, cevaplar ve loglarda düz geçmez: " + gizli);
}
check(loglar.length === 0, "hiç console logu yazılmadı");

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " Yağhane bakım D1 gizlilik dökümü");
if (bad) {
  process.exit(1);
}
