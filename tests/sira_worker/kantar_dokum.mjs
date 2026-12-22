// T8 kabul kanıtı: tarayıcının gerçek plaka şifreleme koduyla (web/sira/yaghane/js/anahtar.js: plakaAnahtari / plakaSifrele)
// kantar kayıtları (brüt, ara, dara, parçalı araç) yazılır; D1'in BÜTÜN tabloları dökülür.
// Dökümde, /kokpit yanıtında ve yakalanan loglarda düz plaka (45ABC123 / 09ZYT99) veya telefon/ad düz geçmez.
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

const T = Date.parse("2026-12-06T09:00:00Z"); // 12:00 Türkiye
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

let simdi = T;
async function istek(yontem, yol, govde, B) {
  const headers = { "CF-Connecting-IP": "203.0.113.21", ...(B || {}) };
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
  const r = await handle(
    new Request(SITE + "/api/yaghane/giris", {
      method: "POST",
      headers: { "CF-Connecting-IP": "192.0.2.91", Origin: SITE, "Content-Type": "application/json" },
      body: JSON.stringify({ kullanici_adi: ad, sifre }),
    }),
    env,
    null,
    simdi
  );
  return { Cookie: (r.headers.get("set-cookie") || "").split(";")[0], Origin: SITE };
}

const sir = Uint8Array.from({ length: 20 }, (_, i) => i + 5);
const KISA = "ortahan";
const adAn = await A.adAnahtari(sir, KISA);
const plakaAn = await A.plakaAnahtari(sir, KISA);
const veriAn = await A.veriAnahtari(sir, KISA);
const baskaPlakaAn = await A.plakaAnahtari(sir, "baskayarim");

const O = await giris("ofis1", "ofis-sifresi-1");
await istek("POST", "/api/yaghane/kullanicilar", { kullanici_adi: "ortahan.patron", sifre: "patron-sifresi-1", rol: "patron" }, O);
const P = await giris("ortahan.patron", "patron-sifresi-1");
await istek("PUT", "/api/yaghane/ayar", { kantar_acik: 1 }, O);

const AD1 = "Ahmet Öztürk";
const PLAKA1 = "45 ABC 123";
const PLAKA2 = "09 ZYT 99";
const sifAd1 = await A.adSifrele(adAn, KISA, AD1);
const sifPlk1 = await A.plakaSifrele(plakaAn, KISA, PLAKA1);
const sifPlk2 = await A.plakaSifrele(plakaAn, KISA, PLAKA2);
const opUretici = "op-kantar-uretici-01";
const sifUretici1 = await A.kayitSifrele(veriAn, KISA, "uretici", opUretici, {
  ad: AD1,
  koy: "Salihli",
  not: "",
  araclar: [{ plaka: PLAKA1, son_dara_kg: 2570, son_zaman: T }],
});
const ureticiKayit = await istek("POST", "/api/yaghane/uretici", {
  op_id: opUretici,
  veri_sifreli: sifUretici1,
}, O);
check(ureticiKayit.status === 201, "kantar açıkken şifreli araclar[] içeren üretici kaydedildi");
const sifUretici2 = await A.kayitSifrele(veriAn, KISA, "uretici", opUretici, {
  ad: AD1,
  koy: "Salihli",
  not: "",
  araclar: [
    { plaka: PLAKA1, son_dara_kg: 2495, son_zaman: T + 60000 },
    { plaka: PLAKA2, son_dara_kg: 3115, son_zaman: T + 30000 },
  ],
});
const ureticiGunc = await istek("PUT", "/api/yaghane/uretici/" + ureticiKayit.body.uretici.id, {
  veri_sifreli: sifUretici2,
}, O);
check(ureticiGunc.status === 200, "üreticinin şifreli plaka/dara geçmişi güncellendi");

const ilk = await istek("POST", "/api/yaghane/sira", {
  op_id: "op-kantar-dokum-01",
  ad_sifreli: sifAd1,
  son2: "88",
  kap: "dokme",
  kasa: 0,
  brut_kg: 3420,
  tahmini_dara: 2570,
  plaka_sifreli: sifPlk1,
  tartim_kaynak: "KANTAR",
  uretici_id: ureticiKayit.body.uretici.id,
}, O);
check(ilk.status === 201, "kantar döküm 1. kayıt açıldı");

const tartim = await istek("POST", "/api/yaghane/sira/" + ilk.body.id + "/tartim", {
  op_id: "op-kantar-dokum-02",
  dara_kg: 2570,
  tartim_kaynak: "KANTAR",
}, O);
check(tartim.status === 200 && tartim.body.kg === 850, "2. tartım kesinleşti");

const ikinci = await istek("POST", "/api/yaghane/sira", {
  op_id: "op-kantar-dokum-03",
  kap: "dokme",
  kasa: 0,
  brut_kg: 9200,
  plaka_sifreli: sifPlk2,
  tartim_kaynak: "KANTAR",
}, O);
const parca = await istek("POST", "/api/yaghane/sira/" + ikinci.body.id + "/parca", {
  op_id: "op-kantar-dokum-04",
  ara_kg: 5400,
  sonraki: { kap: "dokme", kasa: 0, ad_sifreli: sifAd1, tahmini_dara: 2200 },
}, O);
check(parca.status === 200 && parca.body.kg === 3800 && parca.body.sonraki.brut_kg === 5400, "parçalı araç açıldı");

// Ofis /gun'den şifreli plakayı geri çözer; başka fabrika / ad anahtarıyla çözülmez!
const gun = await istek("GET", "/api/yaghane/gun", undefined, O);
const gIlk = gun.body.sira.find((x) => x.id === ilk.body.id);
const gSonraki = gun.body.sira.find((x) => x.id === parca.body.sonraki.id);
check((await A.plakaCoz(plakaAn, KISA, gIlk.plaka_sifreli)) === "45 ABC 123", "ofis kendi anahtarıyla 1. plakayı çözer");
check((await A.plakaCoz(plakaAn, KISA, gSonraki.plaka_sifreli)) === "09 ZYT 99", "ofis 2. parçanın miras plakasını çözer");
check((await A.plakaCoz(baskaPlakaAn, KISA, gIlk.plaka_sifreli)) === null, "başka fabrika anahtarı plakayı çözemez");
check((await A.plakaCoz(adAn, KISA, gIlk.plaka_sifreli)) === null, "ad anahtarı plakayı çözemez (HKDF ayrımı)");

// Kokpit cevabında plaka (düz ya da şifreli) bulunmaz.
const kokpit = await istek("GET", "/api/yaghane/kokpit", undefined, P);
check(!kokpit.text.includes("plaka_sifreli") && !kokpit.text.includes(PLAKA1) && !kokpit.text.includes(PLAKA2),
  "/kokpit plaka taşımaz");

// D1'in BÜTÜN tabloları dökülür; her hücre ayrı denetlenir.
// YD19.2: "2495" / "3115" (şifreli araç geçmişindeki dara kiloları) rastgele üretilen alanlarda (4 haneli sıra kodu,
// token, link, parola/oturum özeti, tuz, şifreli metin) tesadüfen çıkabiliyordu (main CI 22.12). Bu iki sayı YALNIZ
// alan adı rastgele listesinde olan VE değeri o alanın rastgele biçimine birebir uyan hücrelerde aranmaz; düz yazı,
// JSON, boşluklu ya da biçime uymayan her değerde (şifreli alan adına düz yazılmış olsa bile) aranmaya devam eder.
// Diğer bütün aranan sözler her hücrede, rastgele alanlar dahil, aranır.
const SAYISAL_ARANAN = ["2495", "3115"];
const ARANAN = [
  "45 ABC 123", "45ABC123", "45 abc",
  "09 ZYT 99", "09ZYT99", "09 zyt",
  "Ahmet", "Öztürk", "Salihli", ...SAYISAL_ARANAN, "son_dara_kg", "araclar",
  "0532", "5321112233", "telefon",
];
const B64 = "[A-Za-z0-9_-]";
const RASTGELE_BICIM = [
  { alan: /^kod$/, bicim: /^\d{4}$/ },
  { alan: /^token$/, bicim: new RegExp("^" + B64 + "{16,}$") },
  { alan: /^link$/, bicim: new RegExp("^https://sira\\.zeytindefteri\\.tr/" + B64 + "{16,}$") },
  { alan: /^sifre_ozeti$/, bicim: new RegExp("^pbkdf2-sha256\\$\\d+\\$" + B64 + "{16,}\\$" + B64 + "{32,}$") },
  { alan: /(^|_)(ozet|tuz)$/, bicim: new RegExp("^" + B64 + "{16,}$") },
  { alan: /_sifreli$|^ad_maske$/, bicim: new RegExp("^\\d+\\." + B64 + "{24,}$") },
];

/** Bu hücre rastgele üretilmiş bir değer mi: alan adı listede VE değer o alanın biçimine birebir uyuyor. */
function rastgeleHucre(alan, deger) {
  if (typeof deger !== "string") {
    return false;
  }
  return RASTGELE_BICIM.some((r) => r.alan.test(alan) && r.bicim.test(deger));
}

/** JSON metni (islem_kaydi.sonuc gibi) açılır ve içindeki alanlar da tek tek denetlenir. */
function jsonAc(deger) {
  if (typeof deger !== "string" || !/^[[{]/.test(deger)) {
    return null;
  }
  try {
    return JSON.parse(deger);
  } catch {
    return null;
  }
}

/** Değeri gezer; bulunan her yasak söz için "yol: söz" döner. Ham metin (açılan JSON dahil) ayrıca aranır. */
function yasakBul(deger, yol, alan, bulunan) {
  if (deger === null || deger === undefined) {
    return bulunan;
  }
  if (typeof deger === "object") {
    for (const [k, v] of Object.entries(deger)) {
      yasakBul(v, yol + "." + k, Array.isArray(deger) ? alan : k, bulunan);
    }
    return bulunan;
  }
  const ic = jsonAc(deger);
  if (ic !== null) {
    yasakBul(ic, yol, alan, bulunan);
    for (const a of ARANAN) {
      if (!SAYISAL_ARANAN.includes(a) && String(deger).includes(a)) {
        bulunan.push(yol + ": " + a);
      }
    }
    return bulunan;
  }
  const metin = String(deger);
  const rastgele = rastgeleHucre(alan, deger);
  for (const a of ARANAN) {
    if (rastgele && SAYISAL_ARANAN.includes(a)) {
      continue;
    }
    if (metin.includes(a)) {
      bulunan.push(yol + ": " + a);
    }
  }
  return bulunan;
}

async function dokumDenetle() {
  const tablolar = (await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all())
    .results.map((x) => x.name);
  const bulunan = [];
  let satir = 0;
  for (const tb of tablolar) {
    const r = await db.prepare("SELECT * FROM " + tb).all();
    satir += r.results.length;
    // Tablo adı ve sütun adları da aranır (ör. "araclar" adlı bir sütun açılırsa yakalanır).
    yasakBul(tb, tb, "", bulunan);
    for (const [i, row] of r.results.entries()) {
      for (const k of Object.keys(row)) {
        yasakBul(k, tb + "[" + i + "]#" + k, "", bulunan);
      }
      yasakBul(row, tb + "[" + i + "]", "", bulunan);
    }
  }
  return { bulunan, satir };
}

const ilkDokum = await dokumDenetle();
check(ilkDokum.satir > 0, "D1 dökümünde satır var (" + ilkDokum.satir + ")");
for (const a of ARANAN) {
  const yer = ilkDokum.bulunan.filter((b) => b.endsWith(": " + a));
  check(!yer.length, "D1 dökümünde düz geçmiyor: " + a + (yer.length ? " → " + yer.slice(0, 3).join(", ") : ""));
}
const cevapBulunan = yasakBul([ureticiKayit.body, ureticiGunc.body, ilk.body, tartim.body, ikinci.body, parca.body, kokpit.body], "cevap", "", []);
for (const a of ARANAN) {
  const yer = cevapBulunan.filter((b) => b.endsWith(": " + a));
  check(!yer.length, "sunucu yanıtlarında düz geçmiyor: " + a + (yer.length ? " → " + yer.slice(0, 3).join(", ") : ""));
}

// Denetim zayıflamadı: rastgele alanlarda tesadüfen geçen sayı geçer, bilerek düz yazılan değer hâlâ yakalanır.
check(!yasakBul({ kod: "2495", token: "ab2495cdEFGH3115ijkl", bul_tuz: "xx3115yyyyyyyyyyyyyy" }, "ornek", "", []).length,
  "rastgele biçimdeki kod/token/tuz içinde tesadüfen geçen 2495/3115 hata sayılmaz");
check(yasakBul({ not: "dara 2495" }, "ornek", "", []).length === 1, "düz alanda 2495 yakalanır");
check(yasakBul({ kod: "2495 kg" }, "ornek", "", []).length === 1, "kod alanında biçime uymayan düz 2495 yakalanır");
check(yasakBul({ veri_sifreli: '{"son_dara_kg":3115}' }, "ornek", "", []).some((b) => b.endsWith(": 3115")),
  "şifreli alan adına düz JSON yazılırsa 3115 yakalanır");
check(yasakBul({ sonuc: JSON.stringify({ kod: "3115", token: "ybg4op02HzhBnRtfmeZq7Q" }) }, "ornek", "", []).length === 0,
  "islem_kaydi.sonuc içindeki rastgele kod/token tesadüfen 3115 içerse de geçer");
check(yasakBul({ sonuc: JSON.stringify({ not: "dara 3115" }) }, "ornek", "", []).length === 1,
  "islem_kaydi.sonuc içinde düz yazılan 3115 yakalanır");
// Gerçek D1'e bilerek düz değer yazılınca döküm denetimi yakalar (sonra geri alınır).
const uId = ureticiKayit.body.uretici.id;
const asilVeri = (await db.prepare("SELECT veri_sifreli FROM uretici WHERE id = ?").bind(uId).first()).veri_sifreli;
await db.prepare("UPDATE uretici SET veri_sifreli = ? WHERE id = ?").bind('{"araclar":[{"son_dara_kg":2495}]}', uId).run();
await db.prepare("UPDATE sira SET token = ? WHERE id = ?").bind("dara 3115 kg duz yazi.", ilk.body.id).run();
const bozukDokum = await dokumDenetle();
check(bozukDokum.bulunan.some((b) => b.startsWith("uretici[") && b.endsWith(": 2495")), "D1'e bilerek düz yazılan 2495 (uretici.veri_sifreli) yakalanır");
check(bozukDokum.bulunan.some((b) => b.startsWith("sira[") && b.endsWith(": 3115")), "D1'e bilerek düz yazılan 3115 (sira.token, biçime uymayan) yakalanır");
await db.prepare("UPDATE uretici SET veri_sifreli = ? WHERE id = ?").bind(asilVeri, uId).run();
await db.prepare("UPDATE sira SET token = ? WHERE id = ?").bind(ilk.body.token, ilk.body.id).run();
check((await dokumDenetle()).bulunan.length === 0, "geri alınınca döküm yine temiz");
check(loglar.every((l) => !ARANAN.some((a) => l.includes(a))), "sunucu log'unda düz plaka/ad/telefon yok (" + loglar.length + " satır)");

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " T8 D1 dökümü: plaka düz değil ve telefon yok");
process.exit(bad ? 1 : 0);
