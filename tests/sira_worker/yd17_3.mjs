// YD17.3 (H6) sunucu testleri:
// - Yağhane adı eşleştirme (büyük/küçük harf, Türkçe karakter, parça/tam ad, FABRIKA_YOK, COK_FABRIKA)
// - Dökmede 4+ haneli zeytin kilosu ile bulma (0 reddedilir; telefonlu satırda kilo geçmez)
// - Güvenlik: kod boş / kayıt yok / ikinci bilgi yanlış durumlarının hepsinde tek ortak 404 YOK cevabı (oracle yok)
// - Zamanlama eşitleme (kayıt yokken de dummy bulOzeti + sabit süreli esit)
// - IP deneme sınırı (10 deneme / 10 dk) ve göçsüz şema uyumu.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const { handle } = await import(join(dir, "worker.js"));
const API = await import(join(dir, "src/api.mjs"));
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
const TUZ = "yd17-3-h6-test-gizli-tuz-0123456789abcdef0123456789";
const T = Date.parse("2026-12-20T09:00:00Z"); // 12:00 Türkiye
const ORTAK_MESAJ =
  "Bu bilgilerle sıra bulunamadı. Fişteki 4 haneli kodu ve ikinci bilgiyi (telefonun son 2 hanesi, kasa/çuval sayısı ya da dökmede kilo) kontrol et.";

// ---------------------------------------------------------------- 1) Saf yardımcı fonksiyonlar
{
  esit(API.fabrikaAnahtari("Ortahan Zeytin Yağı Fabrikası"), "ortahan zeytin yagi fabrikasi", "H6: Türkçe karakter ve büyük harf sadeleşir");
  esit(API.fabrikaAnahtari("İSTANBUL IĞDIR ÇİĞ ŞÖLEN ÜZÜM"), "istanbul igdir cig solen uzum", "H6: İ/I/Ç/Ğ/Ş/Ö/Ü dönüşümü");

  const yag1 = { id: 1, ad: "Ortahan Zeytinyağı Fabrikası", kisa_ad: "ortahan" };
  const yag2 = { id: 2, ad: "Ege Zeytinyağı Fabrikası", kisa_ad: "ege" };
  const yag3 = { id: 3, ad: "Ortahan", kisa_ad: "ortahan" };

  esit(API.fabrikaEsle([yag1], "Ortahan").map((x) => x.id), [1], "H6: kısa adla eşleşir");
  esit(API.fabrikaEsle([yag1], "ORTAHAN").map((x) => x.id), [1], "H6: büyük harfle eşleşir");
  esit(API.fabrikaEsle([yag1], "Ortahan Zeytin Yağı Fabrikası").map((x) => x.id), [1], "H6: ayrı/bitişik tam ad eşleşir");
  esit(API.fabrikaEsle([yag1], "ortahan zeytinyagi").map((x) => x.id), [1], "H6: adın Türkçe'siz parçası eşleşir");
  esit(API.fabrikaEsle([yag1], "zeytin yağı").map((x) => x.id), [1], "H6: ortadan parça eşleşir");
  esit(API.fabrikaEsle([yag1], "ortahan fabrikası").map((x) => x.id), [1], "H6: dağınık kelimeler eşleşir");
  esit(API.fabrikaEsle([yag3], "Ortahan Zeytin Yağı Fabrikası").map((x) => x.id), [3], "H6: DB'de kısa ad varken uzun ad yazımı da eşleşir");
  esit(API.fabrikaEsle([yag1, yag2], "zeytin yağı").map((x) => x.id), [1, 2], "H6: birden fazla eşleşme ayrılır");
  esit(API.fabrikaEsle([yag1, yag2], "Ortahan").map((x) => x.id), [1], "H6: tam eşleşme tek fabrika seçer");
  esit(API.fabrikaEsle([yag1, yag2], "olmayan"), [], "H6: olmayan ad boş döner");
  esit(API.fabrikaEsle([yag1], "o"), [], "H6: tek harf kabul edilmez");

  esit(API.ekKgOku("2400"), { deger: 2400, ondalikli: false }, "H6: 4 haneli dökme kilosu");
  esit(API.ekKgOku("2.400"), { deger: 2400, ondalikli: false }, "H6: binlik noktalı 4 haneli kilo");
  esit(API.ekKgOku("2 400"), { deger: 2400, ondalikli: false }, "H6: boşluklu 4 haneli kilo");
  esit(API.ekKgOku("12500"), { deger: 12500, ondalikli: false }, "H6: 5 haneli kamyon kilosu");
  esit(API.ekKgOku("850,5"), { deger: 850.5, ondalikli: true }, "H6: virgüllü ondalıklı kilo");
  esit(API.ekKgOku("850.5"), { deger: 850.5, ondalikli: true }, "H6: noktalı ondalıklı kilo");
  esit(API.ekKgOku("0"), null, "H6: 0 kilo reddedilir");
  esit(API.ekKgOku("0,0"), null, "H6: 0,0 kilo reddedilir");
  esit(API.ekKgOku("-120"), null, "H6: negatif kilo reddedilir");
  esit(API.ekKgOku("abc"), null, "H6: harf reddedilir");
  esit(API.ekKgOku(""), null, "H6: boş reddedilir");
}

// ---------------------------------------------------------------- 2) Uçtan uca /api/sira/bul + güvenlik + oran sınırı
async function ortamKur(goclu = true) {
  API.kapOnbellegiSifirla();
  S.sutunOnbellegiSifirla();
  const db = new D1();
  db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
  if (goclu) {
    for (const g of ["goc-sms.sql", "goc-istasyon.sql", "goc-yetki.sql", "goc-stok.sql", "goc-destek.sql", "goc-cihaz.sql", "goc-kabul.sql"]) {
      db.exec(readFileSync(join(dir, g), "utf8"));
    }
  } else {
    db.exec("ALTER TABLE sira DROP COLUMN kap");
  }
  const a1 = tohum.argumanlar(["--fabrika", "Ortahan Zeytinyağı Fabrikası", "--kisa", "ortahan", "--ofis", "ofis1", "--havuzcu", "havuz1", "--tekrar", "2000"]);
  db.exec(await tohum.tohumSql(a1, { ofis: "ofis-sifre-1", havuzcu: "havuz-sifre-1" }, T));
  const env = { DB: db, GIZLI_TUZ: TUZ, SITE_ORIGIN: SITE };
  let ipSayac = 10;
  async function istek(yontem, yol, govde, B) {
    const ip = (B && B["CF-Connecting-IP"]) || "198.51.100." + (++ipSayac);
    const headers = { "CF-Connecting-IP": ip, Origin: SITE, ...(B || {}) };
    const init = { method: yontem, headers };
    if (govde !== undefined) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(govde);
    }
    const arka = [];
    const res = await handle(new Request(SITE + yol, init), env, { waitUntil(p) { arka.push(p); } }, T);
    const text = await res.text();
    await Promise.allSettled(arka);
    return { status: res.status, body: text ? JSON.parse(text) : null, text, cerez: res.headers.get("set-cookie") || "" };
  }
  const giris = async (ad, sifre) => ({ Cookie: (await istek("POST", "/api/yaghane/giris", { kullanici_adi: ad, sifre })).cerez.split(";")[0] });
  const H = await giris("havuz1", "havuz-sifre-1");
  return { db, env, istek, H };
}

{
  const e = await ortamKur(true);
  let opNo = 0;
  const op = () => "h6-islem-00" + (++opNo);
  const telSatir = await e.istek("POST", "/api/yaghane/sira", { op_id: op(), kap: "kasa", kasa: 9, kg: 450, son2: "42" }, e.H);
  const cuvalSatir = await e.istek("POST", "/api/yaghane/sira", { op_id: op(), kap: "cuval", kasa: 12, kg: 600 }, e.H);
  const dokmeSatir = await e.istek("POST", "/api/yaghane/sira", { op_id: op(), kap: "dokme", kg: 2400 }, e.H);
  const dokmeOndalik = await e.istek("POST", "/api/yaghane/sira", { op_id: op(), kap: "dokme", kg: 850.5 }, e.H);
  const dokmeTel = await e.istek("POST", "/api/yaghane/sira", { op_id: op(), kap: "dokme", kg: 3100, son2: "58" }, e.H);
  esit(
    [telSatir.status, cuvalSatir.status, dokmeSatir.status, dokmeOndalik.status, dokmeTel.status],
    [201, 201, 201, 201, 201],
    "H6: test sıraları eklendi"
  );

  // Yağhane adı varyasyonları
  for (const ad of [
    "Ortahan",
    "ORTAHAN",
    "ortahan",
    "Ortahan Zeytin Yağı Fabrikası",
    "Ortahan Zeytinyağı Fabrikası",
    "ortahan zeytin yagi",
    "ZEYTİN YAĞI",
    "ortahan fabrikası",
  ]) {
    const r = await e.istek("POST", "/api/sira/bul", { fabrika: ad, kod: telSatir.body.kod, ek: "42" });
    esit([r.status, r.body && r.body.token], [200, telSatir.body.token], "H6: yağhane adı kabul edilir: " + ad);
  }

  // FABRIKA_YOK ve KOD_GECERSIZ ayrı mesajlar
  const fYok = await e.istek("POST", "/api/sira/bul", { fabrika: "Bilinmeyen Yağhane", kod: telSatir.body.kod, ek: "42" });
  esit([fYok.status, fYok.body && fYok.body.hata], [404, "FABRIKA_YOK"], "H6: olmayan yağhane FABRIKA_YOK döner");
  const kBozuk1 = await e.istek("POST", "/api/sira/bul", { fabrika: "Ortahan", kod: "123", ek: "42" });
  esit([kBozuk1.status, kBozuk1.body && kBozuk1.body.hata], [404, "KOD_GECERSIZ"], "H6: 3 haneli kod KOD_GECERSIZ");
  const kBozuk2 = await e.istek("POST", "/api/sira/bul", { fabrika: "Ortahan", kod: "12ab", ek: "42" });
  esit([kBozuk2.status, kBozuk2.body && kBozuk2.body.hata], [404, "KOD_GECERSIZ"], "H6: harfli kod KOD_GECERSIZ");

  // Dökmede 4 haneli ve ondalıklı kilo ile bulma
  for (const kgYazi of ["2400", "2.400", "2 400"]) {
    const r = await e.istek("POST", "/api/sira/bul", { fabrika: "Ortahan Zeytin Yağı Fabrikası", kod: dokmeSatir.body.kod, ek: kgYazi });
    esit([r.status, r.body && r.body.token], [200, dokmeSatir.body.token], "H6: dökme kilo ile bulunur (" + kgYazi + ")");
  }
  for (const kgYazi of ["850,5", "850.5", "851"]) {
    const r = await e.istek("POST", "/api/sira/bul", { fabrika: "Ortahan", kod: dokmeOndalik.body.kod, ek: kgYazi });
    esit([r.status, r.body && r.body.token], [200, dokmeOndalik.body.token], "H6: ondalıklı dökme kilo ile bulunur (" + kgYazi + ")");
  }

  // Telefonlu dökme satırda yalnız son 2 hane geçer, kilo geçmez
  const dtOk = await e.istek("POST", "/api/sira/bul", { fabrika: "Ortahan", kod: dokmeTel.body.kod, ek: "58" });
  esit([dtOk.status, dtOk.body && dtOk.body.token], [200, dokmeTel.body.token], "H6: telefonlu dökmede son 2 hane geçer");
  const dtKg = await e.istek("POST", "/api/sira/bul", { fabrika: "Ortahan", kod: dokmeTel.body.kod, ek: "3100" });
  esit(dtKg.status, 404, "H6: telefonlu dökmede kilo geçmez");

  // Çuvallı satırda çuval sayısı geçer, kilo geçmez
  const cOk = await e.istek("POST", "/api/sira/bul", { fabrika: "Ortahan", kod: cuvalSatir.body.kod, ek: "12" });
  esit([cOk.status, cOk.body && cOk.body.token], [200, cuvalSatir.body.token], "H6: çuval sayısı geçer");
  const cKg = await e.istek("POST", "/api/sira/bul", { fabrika: "Ortahan", kod: cuvalSatir.body.kod, ek: "600" });
  esit(cKg.status, 404, "H6: çuvallıda kilo geçmez");

  // GÜVENLİK: kod boş, kayıt yok ve ikinci bilgi yanlış durumlarının HEPSİ birebir aynı HTTP 404 + hata + mesaj döner
  const guvenlikDurumlari = [
    ["kod boş", { fabrika: "Ortahan", kod: "", ek: "42" }],
    ["kayıt yok (geçerli 4 haneli kod)", { fabrika: "Ortahan", kod: "0001", ek: "42" }],
    ["telefon son 2 hane yanlış", { fabrika: "Ortahan", kod: telSatir.body.kod, ek: "43" }],
    ["telefonlu satırda ek boş", { fabrika: "Ortahan", kod: telSatir.body.kod, ek: "" }],
    ["telefonlu satırda kasa sayısı", { fabrika: "Ortahan", kod: telSatir.body.kod, ek: "9" }],
    ["dökmede 0 kilo", { fabrika: "Ortahan", kod: dokmeSatir.body.kod, ek: "0" }],
    ["dökmede yanlış kilo", { fabrika: "Ortahan", kod: dokmeSatir.body.kod, ek: "2401" }],
    ["dökmede ek boş", { fabrika: "Ortahan", kod: dokmeSatir.body.kod, ek: "" }],
    ["telefonlu dökmede kilo", { fabrika: "Ortahan", kod: dokmeTel.body.kod, ek: "3100" }],
    ["çuvallıda yanlış adet", { fabrika: "Ortahan", kod: cuvalSatir.body.kod, ek: "13" }],
    ["çuvallıda kilo", { fabrika: "Ortahan", kod: cuvalSatir.body.kod, ek: "600" }],
  ];
  for (const [ad, govde] of guvenlikDurumlari) {
    const r = await e.istek("POST", "/api/sira/bul", govde);
    esit(r.status, 404, "H6 güvenlik status (" + ad + ")");
    esit(r.body, { hata: "YOK", kod: "V-102", mesaj: ORTAK_MESAJ }, "H6 güvenlik ortak cevap (" + ad + ")");
  }

  // İkinci fabrika eklenince COK_FABRIKA ayrımı
  const a2 = tohum.argumanlar(["--fabrika", "Ege Zeytinyağı Fabrikası", "--kisa", "ege", "--ofis", "ofis2", "--havuzcu", "havuz2", "--tekrar", "2000"]);
  e.db.exec(await tohum.tohumSql(a2, { ofis: "ofis-sifre-2", havuzcu: "havuz-sifre-2" }, T));
  const cok = await e.istek("POST", "/api/sira/bul", { fabrika: "Zeytin Yağı", kod: telSatir.body.kod, ek: "42" });
  esit([cok.status, cok.body && cok.body.hata], [404, "COK_FABRIKA"], "H6: birden fazla yağhane eşleşince COK_FABRIKA");
  const tek = await e.istek("POST", "/api/sira/bul", { fabrika: "Ortahan", kod: telSatir.body.kod, ek: "42" });
  esit([tek.status, tek.body && tek.body.token], [200, telSatir.body.token], "H6: iki fabrika varken Ortahan tek eşleşir");

  // IP deneme sınırı (10 deneme / 10 dk) aynen korunur
  const sinirIp = { "CF-Connecting-IP": "203.0.113.173" };
  for (let i = 0; i < 10; i++) {
    const r = await e.istek("POST", "/api/sira/bul", { fabrika: "Ortahan", kod: "0001", ek: "11" }, sinirIp);
    esit(r.status, 404, "H6 IP sınırı deneme #" + (i + 1) + " -> 404");
  }
  const onBir = await e.istek("POST", "/api/sira/bul", { fabrika: "Ortahan", kod: telSatir.body.kod, ek: "42" }, sinirIp);
  esit([onBir.status, onBir.body && onBir.body.hata], [429, "COK_DENEME"], "H6 IP sınırı 11. denemede 429 COK_DENEME");
  check(onBir.body && onBir.body.bekle_sn > 0, "H6 429 bekle_sn döner");
  const digerIp = await e.istek("POST", "/api/sira/bul", { fabrika: "Ortahan", kod: dokmeSatir.body.kod, ek: "2400" }, { "CF-Connecting-IP": "203.0.113.174" });
  esit(digerIp.status, 200, "H6 başka IP sınır etkilenmeden bulur");
}

// ---------------------------------------------------------------- 3) Göçsüz şema (kap sütunu yokken kasa=0 dökme) + zamanlama eşitleme kaynak kontrolü
{
  const e0 = await ortamKur(false);
  const dokmeGocsuz = await e0.istek("POST", "/api/yaghane/sira", { op_id: "h6-gocsuz-1", kap: "dokme", kg: 1850 }, e0.H);
  esit(dokmeGocsuz.status, 201, "H6 göçsüz: dökme satır eklendi");
  const r = await e0.istek("POST", "/api/sira/bul", { fabrika: "Ortahan Zeytin Yağı", kod: dokmeGocsuz.body.kod, ek: "1850" });
  esit([r.status, r.body && r.body.token], [200, dokmeGocsuz.body.token], "H6 göçsüz: kap sütunu olmadan kasa=0 dökme kilo ile bulunur");
  const r0 = await e0.istek("POST", "/api/sira/bul", { fabrika: "Ortahan", kod: dokmeGocsuz.body.kod, ek: "0" });
  esit(r0.status, 404, "H6 göçsüz: 0 kilo yine reddedilir");

  const apiKaynak = readFileSync(join(dir, "src/api.mjs"), "utf8");
  check(apiKaynak.includes("if (!kriptoYapildi)") && apiKaynak.includes("esit(bosOz, DUMMY_BUL_OZET)"), "H6: kayıt yokken de dummy bulOzeti + sabit süreli esit çalışır");
}

console.log((bad ? "FAIL" : "PASS") + " " + (n - bad) + "/" + n + " YD17.3 H6 çiftçi bulma ve güvenlik (worker)");
process.exit(bad ? 1 : 0);
