// YD2 kabul kanıtı (Karar A1): tarayıcının gerçek şifreleme koduyla (web/sira/yaghane/js/anahtar.js ve
// telefonHesap.js) üretici kartları yazılır. 1) Onaysız akış: hiçbir istekte ve D1'de telefon yok (şifreli nesnede
// de yok). 2) Onaylı kayıt: numara yalnız şifreli nesnede; D1 dökümünde, cevaplarda ve log'da düz telefon deseni
// (05xxxxxxxxx, 5xxxxxxxxx, 90/+90 ve boşluklu biçimler) yok. 3) "Telefonu sil" (aynı op_id, yeni IV — Karar B1):
// eski şifreli metin D1'in hiçbir tablosunda kalmaz. Sunucu kodu değişmedi; IV'ler sabit (rastgelelik yok).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const { handle } = await import(join(dir, "worker.js"));
const tohum = await import(join(dir, "tohum.mjs"));
const A = await import(join(root, "web/sira/yaghane/js/anahtar.js"));
const TH = await import(join(root, "web/sira/yaghane/js/telefonHesap.js"));

let n = 0;
let bad = 0;
function check(ok, m) {
  n++;
  if (!ok) {
    bad++;
    console.log("FAIL " + m);
  }
}

const T = Date.parse("2026-12-11T09:00:00Z");
const SITE = "https://sira.zeytindefteri.tr";
const db = new D1();
db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
// sms_kuyruk da dökülsün (T11): şema + goc-sms (sıra: goc-olay-kod, goc-sms).
db.exec(readFileSync(join(dir, "goc-olay-kod.sql"), "utf8"));
db.exec(readFileSync(join(dir, "goc-sms.sql"), "utf8"));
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

// Her istek (adres + gövde) ve cevap kaydedilir: numara hiçbirinde düz geçmemeli.
const giden = [];
const gelen = [];
let simdi = T;
async function istek(yontem, yol, govde, B) {
  const headers = { "CF-Connecting-IP": "203.0.113.7", ...(B || {}) };
  const init = { method: yontem, headers };
  if (govde !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(govde);
  }
  giden.push(yontem + " " + yol + " " + (init.body || ""));
  const res = await handle(new Request(SITE + yol, init), env, { waitUntil() {} }, simdi);
  const text = await res.text();
  gelen.push(text);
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

const sir = Uint8Array.from({ length: 20 }, (_, i) => i + 1);
const KISA = "ortahan";
const anahtar = await A.veriAnahtari(sir, KISA);
let ivSayaci = 0;
function iv() {
  ivSayaci++;
  return Uint8Array.from({ length: 12 }, (_, i) => (ivSayaci * 29 + i) & 255);
}

// Sınanan numaralar ve düz telefon deseni (rakam/harf sınırlı: zaman damgası ve base64 içinde yanlış eşleşmesin).
const TEL1 = "0532 111 22 45";
const TEL2 = "+90 541 987 65 92";
const ACIK = ["5321112245", "05321112245", "905321112245", "+905321112245", "0532 111 22 45", "532 111 22 45",
  "5419876592", "05419876592", "905419876592", "+90 541 987 65 92", "0541 987 65 92", "*** ** 45", "*** ** 92"];
const DESEN = /(?<![0-9A-Za-z_-])(\+?90[\s-]?|0[\s-]?)?5\d{2}[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}(?![0-9])/;
function temiz(metin) {
  return !DESEN.test(metin) && !ACIK.some((a) => metin.includes(a));
}
// Desenin kendisi sınanır (boş geçmesin): bütün biçimler yakalanır, zaman damgası ve kimlik yakalanmaz.
for (const ornek of ["05321112245", "5321112245", "905321112245", "+905321112245", "+90 532 111 22 45", "0532 111 22 45", "532-111-22-45", "x 0541 987 65 92"]) {
  check(DESEN.test(ornek), "desen yakalar: " + ornek);
}
for (const ornek of [String(T), "1796990400000", "op-yd2-uretici-01", "\"zaman\":1765443600000"]) {
  check(!DESEN.test(ornek), "desen yakalamaz: " + ornek);
}

async function dokumAl() {
  const tablolar = (await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all()).results.map((x) => x.name);
  let d = "";
  for (const tb of tablolar) {
    const r = await db.prepare("SELECT * FROM " + tb).all();
    d += tb + ": " + JSON.stringify(r.results) + "\n";
  }
  return { tablolar, dokum: d };
}
async function ureticiNesneleri() {
  const r = await db.prepare("SELECT id, op_id, veri_sifreli FROM uretici ORDER BY id").all();
  const sonuc = [];
  for (const s of r.results) {
    sonuc.push({ id: s.id, n: await A.kayitCoz(anahtar, KISA, "uretici", s.op_id, s.veri_sifreli), ham: s.veri_sifreli });
  }
  return sonuc;
}
// Tarayıcıdaki akışın aynısı: güncel satırı çöz → dönüştür → aynı op_id ile yeniden şifrele → PUT.
async function telefonYaz(id, donustur, B) {
  const l = await istek("GET", "/api/yaghane/uretici", undefined, B);
  const ham = l.body.ureticiler.find((x) => Number(x.id) === Number(id));
  const nesne = await A.kayitCoz(anahtar, KISA, "uretici", ham.op_id, ham.veri_sifreli);
  const d = donustur(nesne);
  if (d.hata) {
    return { gonderilmedi: true, hata: d.hata };
  }
  const veri = await A.kayitSifrele(anahtar, KISA, "uretici", ham.op_id, d.nesne, iv());
  return istek("PUT", "/api/yaghane/uretici/" + id, { veri_sifreli: veri }, B);
}

const O = await giris("ofis1", "ofis-sifresi-1");
await istek("PUT", "/api/yaghane/ayar", { ucret_kg: 5, kasa_acik: 1 }, O);

// ---------------------------------------------------------------- 1) Onaysız akış
const U1 = { ad: "Mehmet Yılmaz", koy: "Girelli", not: "" };
const U2 = { ad: "Hakan Kılınç", koy: "Yukarıköy", not: "kasa getirir" };
const p1 = await istek("POST", "/api/yaghane/uretici", { op_id: "op-yd2-uretici-01", veri_sifreli: await A.kayitSifrele(anahtar, KISA, "uretici", "op-yd2-uretici-01", U1, iv()) }, O);
const p2 = await istek("POST", "/api/yaghane/uretici", { op_id: "op-yd2-uretici-02", veri_sifreli: await A.kayitSifrele(anahtar, KISA, "uretici", "op-yd2-uretici-02", U2, iv()) }, O);
check(p1.status === 201 && p2.status === 201, "iki üretici eklendi");
const id1 = p1.body.uretici.id;
const id2 = p2.body.uretici.id;
const istekSayisi = giden.length;
const onaysiz = await telefonYaz(id1, (x) => TH.telKaydi(x, TEL1, false, simdi), O);
check(onaysiz.gonderilmedi === true, "onay kutusu işaretsiz: PUT gönderilmedi");
esit(giden.length, istekSayisi + 1, "onaysız denemede yalnız liste okundu (yazma isteği yok)");
// Not kaydı (telefon yokken): telefonuKoru alan oluşturmaz.
await telefonYaz(id2, (x) => ({ nesne: TH.telefonuKoru({ ...x, not: "yeni not" }, x) }), O);
const once = await ureticiNesneleri();
check(once.every((s) => s.n && !("tel" in s.n) && !("tel_onay" in s.n)), "onaysız akıştan sonra şifreli nesnelerde de tel/tel_onay yok");
const d1 = await dokumAl();
check(d1.tablolar.includes("uretici") && d1.tablolar.includes("islem_kaydi") && d1.tablolar.includes("olay") && d1.tablolar.includes("sms_kuyruk"), "döküm bütün tabloları kapsar");
check(temiz(d1.dokum), "onaysız: D1 dökümünde telefon yok");
check(temiz(giden.join("\n")), "onaysız: hiçbir istekte (adres/gövde) telefon yok");

// ---------------------------------------------------------------- 2) Onaylı kayıt
simdi += 60000;
const k1 = await telefonYaz(id1, (x) => TH.telKaydi(x, TEL1, true, simdi), O);
const k2 = await telefonYaz(id2, (x) => TH.telKaydi(x, TEL2, true, simdi), O);
check(k1.status === 200 && k2.status === 200, "onaylı telefonlar yazıldı (PUT 200)");
const sonra = await ureticiNesneleri();
const s1 = sonra.find((s) => s.id === id1);
const s2 = sonra.find((s) => s.id === id2);
check(s1.n.tel === "905321112245" && s1.n.tel_onay === simdi, "üretici 1: numara ve onay şifreli nesnede");
check(s2.n.tel === "905419876592" && s2.n.not === "yeni not", "üretici 2: numara şifreli nesnede, not korundu");
const d2 = await dokumAl();
check(temiz(d2.dokum), "onaylı: D1 dökümünde düz telefon deseni yok");
check(!d2.dokum.includes("tel_onay") && !d2.dokum.includes("\"tel\""), "onayın varlığı D1'de düz görünmez");
check(temiz(giden.join("\n")), "onaylı: isteklerde düz telefon yok (yalnız şifreli)");
check(temiz(gelen.join("\n")), "sunucu cevaplarında düz telefon yok");
const usutunlar = (await db.prepare("PRAGMA table_info(uretici)").all()).results.map((x) => x.name);
esit(usutunlar, ["id", "yaghane_id", "veri_sifreli", "olusturma", "op_id"], "uretici şeması değişmedi");

// Not ve plaka yazımı (ureticiKaydi ile baştan kurulur) telefonu korur.
const eskiNesne = s1.n;
const yeniKayit = { ad: eskiNesne.ad, koy: eskiNesne.koy, not: "not değişti", araclar: [{ plaka: "45 ABC 123", son_dara_kg: 1450, son_zaman: simdi }] };
await telefonYaz(id1, (x) => ({ nesne: TH.telefonuKoru({ ...yeniKayit }, x) }), O);
const korunan = (await ureticiNesneleri()).find((s) => s.id === id1).n;
check(korunan.tel === eskiNesne.tel && korunan.tel_onay === eskiNesne.tel_onay && korunan.not === "not değişti", "not/plaka yazımından sonra tel ve tel_onay aynen");

// ---------------------------------------------------------------- 3) Telefonu sil (B1: aynı op_id, yeni IV)
const silmedenOnce = (await ureticiNesneleri()).find((s) => s.id === id1).ham;
simdi += 60000;
const sil = await telefonYaz(id1, (x) => ({ nesne: TH.telSil(x) }), O);
check(sil.status === 200, "Telefonu sil yazıldı");
const silindi = (await ureticiNesneleri()).find((s) => s.id === id1);
check(!("tel" in silindi.n) && !("tel_onay" in silindi.n) && silindi.n.not === "not değişti" && silindi.n.araclar.length === 1, "silmeden sonra tel/tel_onay yok, diğer alanlar aynı");
const d3 = await dokumAl();
check(!d3.dokum.includes(silmedenOnce), "eski şifreli metin D1'in hiçbir tablosunda kalmadı (olay, islem_kaydi, sms_kuyruk dahil)");
const olaySayisi = (await db.prepare("SELECT COUNT(*) AS c FROM olay").first()).c;
const islemSayisi = (await db.prepare("SELECT COUNT(*) AS c FROM islem_kaydi").first()).c;
esit([olaySayisi, islemSayisi], [0, 0], "üretici yazımları olay ve işlem kaydı (kopya) bırakmaz");
check(temiz(d3.dokum) && temiz(giden.join("\n")) && temiz(gelen.join("\n")), "silmeden sonra da düz telefon yok");
check(loglar.every((l) => temiz(l)), "sunucu log'unda telefon yok (" + loglar.length + " satır)");

function esit(a, b, m) {
  const x = JSON.stringify(a);
  const y = JSON.stringify(b);
  check(x === y, m + " (beklenen " + y + ", gelen " + x + ")");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD2 D1 dökümü: üretici telefonu yalnız onayla ve şifreli");
process.exit(bad ? 1 : 0);
