// T4a kabul kanıtı: tarayıcının gerçek şifreleme koduyla (web/sira/yaghane/js/anahtar.js) masraf, diğer giriş,
// teslimde nakit tahsilat (otomatik kasa satırı), masraf düzeltme / iptal ve gün sonu kapanışı yazılır; sonra D1'in
// BÜTÜN tabloları dökülür. Dökümde tutar, kategori, not, ödeme şekli ya da kapanış rakamı düz geçmemeli. Sunucu
// cevapları ve log da bunları taşımaz. IV'ler sabittir (rastgelelik yok).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";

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

const T = Date.parse("2026-12-05T09:00:00Z"); // 12:00 Türkiye, kasa günü 2026-12-05
const SITE = "https://sira.zeytindefteri.tr";
const db = new D1();
db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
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

const URETICI = { ad: "Hasan Çelik", koy: "Yukarıköy", not: "" };
const uOp = "op-dokum-uretici-01";
const u = await istek("POST", "/api/yaghane/uretici", { op_id: uOp, veri_sifreli: await sifrele("uretici", uOp, URETICI) }, O);
check(u.status === 201, "üretici eklendi");
const uid = u.body.uretici.id;

// Teslimde nakit tahsilat: cari satırı ve kasa satırı aynı batch'te.
const m = await istek("POST", "/api/yaghane/sira", { op_id: "op-dokum-sira-0001", kasa: 25, kg: 850 }, H);
await istek("POST", "/api/yaghane/sira/" + m.body.id + "/baslat", { op_id: "op-dokum-sira-0002" }, O);
await istek("POST", "/api/yaghane/sira/" + m.body.id + "/bitti", { op_id: "op-dokum-sira-0003", yag_kg: 180 }, O);
const cariSikim = { tur: "SIKIM", tutar_kurus: 425000, yon: "B", sekil: null, aciklama: "Sıkım ücreti · Sıra 4 · 850 kg × 5 TL" };
const cariTahsil = { tur: "TAHSILAT", tutar_kurus: 312500, yon: "A", sekil: "nakit", aciklama: "Nakit tahsilat" };
const kasaTahsil = { yon: "G", kategori: "tahsilat", tutar_kurus: 312500, sekil: "nakit", aciklama: "Cari tahsilat (teslim)" };
const hareketler = [
  { op_id: "op-dokum-hareket-01", veri_sifreli: await sifrele("cari_hareket", "op-dokum-hareket-01", cariSikim), tahsilat: false },
  { op_id: "op-dokum-hareket-02", veri_sifreli: await sifrele("cari_hareket", "op-dokum-hareket-02", cariTahsil), tahsilat: true },
];
const kasa = [{ op_id: "op-dokum-kasa-0001", cari_op: "op-dokum-hareket-02", veri_sifreli: await sifrele("kasa_hareket", "op-dokum-kasa-0001", kasaTahsil) }];
const t = await istek("POST", "/api/yaghane/sira/" + m.body.id + "/teslim", { op_id: "op-dokum-teslim-01", uretici_id: uid, hareketler, kasa, uygulanan_kg_ucret: 5 }, O);
check(t.status === 200 && t.body.cari === 2 && t.body.kasa === 1, "teslim + 2 cari + 1 kasa satırı yazıldı");

// Elle masraf, diğer giriş; masraf düzeltilir, ikinci masraf iptal edilir.
simdi += 60000;
const MASRAF = { yon: "C", kategori: "mazot", tutar_kurus: 187500, sekil: "nakit", aciklama: "jeneratör mazotu" };
const m1 = await istek("POST", "/api/yaghane/kasa", { op_id: "op-dokum-masraf-01", kaynak: "MASRAF", veri_sifreli: await sifrele("kasa_hareket", "op-dokum-masraf-01", MASRAF) }, O);
const GIRIS = { yon: "G", kategori: "giris", tutar_kurus: 76500, sekil: "havale", aciklama: "pirina peşin ödemesi" };
const g1 = await istek("POST", "/api/yaghane/kasa", { op_id: "op-dokum-giris-01", kaynak: "GIRIS", veri_sifreli: await sifrele("kasa_hareket", "op-dokum-giris-01", GIRIS) }, O);
const MASRAF2 = { yon: "C", kategori: "yevmiye", tutar_kurus: 104500, sekil: "nakit", aciklama: "Yevmiye avansı Mustafa" };
const m2 = await istek("POST", "/api/yaghane/kasa", { op_id: "op-dokum-masraf-02", kaynak: "MASRAF", veri_sifreli: await sifrele("kasa_hareket", "op-dokum-masraf-02", MASRAF2) }, O);
check(m1.status === 201 && g1.status === 201 && m2.status === 201, "masraf ve diğer giriş yazıldı");
const duzeltilmis = { ...MASRAF, tutar_kurus: 182500, aciklama: "jeneratör mazotu (fiş)" };
const d = await istek("POST", "/api/yaghane/kasa/" + m1.body.hareket.id + "/duzelt", { veri_sifreli: await sifrele("kasa_hareket", "op-dokum-masraf-01", duzeltilmis), surum: 1 }, O);
const iptalli = { ...MASRAF2, iptal_sebep: "yanlış girildi, avans verilmedi" };
const ip = await istek("POST", "/api/yaghane/kasa/" + m2.body.hareket.id + "/iptal", { veri_sifreli: await sifrele("kasa_hareket", "op-dokum-masraf-02", iptalli) }, O);
check(d.status === 200 && ip.status === 200, "masraf düzeltildi ve iptal edildi");

// Gün sonu kapanışı (AAD op_id = "kapanis|" + gün).
const GUN = "2026-12-05";
const KAPANIS = { devir_kurus: 400000, nakit_giris_kurus: 312500, nakit_cikis_kurus: 182500, beklenen_kurus: 530000,
  sayilan_kurus: 525000, kart_kurus: 425050, havale_kurus: 76500, fark_kurus: -5000, not: "bozuk para eksik, yarın kontrol", acilis: false };
const kp = await istek("POST", "/api/yaghane/gun-kapanis", { gun: GUN, veri_sifreli: await sifrele("gun_kapanis", "kapanis|" + GUN, KAPANIS) }, O);
check(kp.status === 201, "gün sonu kapanışı yazıldı");

// İstemci her şeyi geri çözebilir (sunucu bozmadı); yanlış tablo ya da op_id ile çözülmez.
const liste = (await istek("GET", "/api/yaghane/kasa?gun=" + GUN, undefined, O)).body.hareketler;
const cozulen = [];
for (const h of liste) {
  cozulen.push(await A.kayitCoz(anahtar, KISA, "kasa_hareket", h.op_id, h.veri_sifreli));
}
check(cozulen.map((x) => x && x.tutar_kurus).join(",") === "312500,182500,76500,104500", "istemci bütün kasa tutarlarını geri çözer");
check(cozulen[3] && cozulen[3].iptal_sebep === "yanlış girildi, avans verilmedi" && liste[3].iptal === 1, "iptal sebebi şifreli içerikte");
check((await A.kayitCoz(anahtar, KISA, "cari_hareket", liste[1].op_id, liste[1].veri_sifreli)) === null, "kasa satırı cari tablosu adıyla çözülmez (AAD)");
const kl = (await istek("GET", "/api/yaghane/gun-kapanis?gun=" + GUN, undefined, O)).body.kapanis;
const kcoz = await A.kayitCoz(anahtar, KISA, "gun_kapanis", "kapanis|" + kl.gun, kl.veri_sifreli);
check(kcoz && kcoz.fark_kurus === -5000 && kcoz.not === KAPANIS.not, "istemci kapanışı geri çözer");
check((await A.kayitCoz(anahtar, KISA, "gun_kapanis", "kapanis|2026-12-04", kl.veri_sifreli)) === null, "kapanış başka günün op_id'siyle çözülmez");

// ---------------------------------------------------------------- D1'in bütün tabloları dökülür
const tablolar = (await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all()).results.map((x) => x.name);
check(tablolar.includes("kasa_hareket") && tablolar.includes("gun_kapanis") && tablolar.includes("islem_kaydi") && tablolar.includes("olay"), "döküm bütün tabloları kapsar");
let dokum = "";
for (const tb of tablolar) {
  const r = await db.prepare("SELECT * FROM " + tb).all();
  dokum += tb + ": " + JSON.stringify(r.results) + "\n";
}
check(/"kaynak":"MASRAF"/.test(dokum) && /"kaynak":"CARI"/.test(dokum), "kaynak düz (bilinçli; kullanıcı onayı)");
const ARANAN = [
  "312500", "187500", "182500", "76500", "104500", "400000", "530000", "525000", "425050", "-5000", "5000,",
  "3125", "1875", "1825", "765", "1045", "5300", "5250", "4250,5",
  "mazot", "Mazot", "jeneratör", "yevmiye", "Yevmiye", "Mustafa", "pirina", "peşin", "tahsilat\"", "giris\"",
  "nakit", "havale", "kart_kurus", "sayilan", "beklenen", "devir", "fark", "bozuk para", "yarın kontrol",
  "yanlış girildi", "iptal_sebep", "kategori", "tutar_kurus", "\"yon\"", "Hasan", "Çelik",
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
check(duzGeciyor('{"x":765}', "765") && duzGeciyor('{\\"x\\":\\"765,00\\"}', "765") && duzGeciyor("Tutar 765 TL", "765"), "tarayıcı düz tutarı yakalar");
check(!duzGeciyor("BWRSj765-iIJA", "765"), "tarayıcı şifreli metindeki tesadüfü saymaz");
for (const a of ARANAN) {
  check(!duzGeciyor(kodsuzDokum, a), "D1 dökümünde düz geçmiyor: " + a);
}
const cevaplar = JSON.stringify([t.body, m1.body, g1.body, m2.body, d.body, ip.body, kp.body]);
for (const a of ["312500", "mazot", "nakit", "bozuk para"]) {
  check(!cevaplar.includes(a), "sunucu cevaplarında düz geçmiyor: " + a);
}
check(loglar.every((l) => !ARANAN.some((a) => l.includes(a))), "sunucu log'unda düz geçmiyor (" + loglar.length + " satır)");

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " T4a D1 dökümü: kasa tutarı, kategori ve not düz değil");
process.exit(bad ? 1 : 0);
