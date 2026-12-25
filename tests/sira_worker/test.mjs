// Yağhane sırası sunucu testleri: gerçek schema.sql + Node SQLite üstünde D1 benzeri.
// İstenen başlıklar: tahmini saat, token/kod ayrımı, çiftçi ucunun başkasının verisini vermemesi, 24 saat silme,
// giriş sınırı (çevrimdışı kuyruk tarayıcı tarafında: tests/sira_web).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const { handle } = await import(join(dir, "worker.js"));
const { tahminEt, yukariYuvarla, gosterilenSaat, gosterilenGun, gunOneki, onundekiler, kalanKg } = await import(join(dir, "src/tahmin.mjs"));
const { yaghaneGunu, saatDakika, oncekiGun, SAAT, DAKIKA, GUN_MS } = await import(join(dir, "src/zaman.mjs"));
const { sifreOzeti, sifreDogru, yeniKod, yeniToken, tokenBicimi, PBKDF2_EN_COK } = await import(join(dir, "src/guvenlik.mjs"));
const { temizle } = await import(join(dir, "src/temizlik.mjs"));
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

// ---------------------------------------------------------------- saat ve gün
const T = Date.parse("2026-11-22T08:00:00Z"); // 11:00 Türkiye
esit(saatDakika(T), "11:00", "Türkiye saati UTC+3");
esit(yaghaneGunu(T, "05:00"), "2026-11-22", "gündüz bugün");
esit(yaghaneGunu(Date.parse("2026-11-22T01:30:00Z"), "05:00"), "2026-11-21", "04:30 bir önceki yağhane günü");
esit(yaghaneGunu(Date.parse("2026-11-22T02:00:00Z"), "05:00"), "2026-11-22", "05:00'te yeni gün");
esit(yaghaneGunu(Date.parse("2026-11-21T21:30:00Z"), "00:00"), "2026-11-22", "00:30 gece yarısı başlangıçlı gün");
esit(oncekiGun("2026-03-01"), "2026-02-28", "önceki gün");

// ---------------------------------------------------------------- tahmin (İP9 §4)
{
  const kap = 1200;
  const satirlar = [
    { id: 1, durum: "isleniyor", konum: 1, kg: 600, baslama: T - 15 * DAKIKA },
    { id: 2, durum: "sirada", konum: 2, kg: 480 },
    { id: 3, durum: "sirada", konum: 3, kg: 1200 },
    { id: 4, durum: "bitti", konum: 0, kg: 900 },
  ];
  esit(kalanKg(satirlar[0], kap, T), 300, "işlenen kalan kg (15 dk × 1200 kg/sa = 300 işlendi)");
  const t = tahminEt(satirlar, kap, T);
  // tahmini = şimdi + (kalan 300 + öndekiler) / 1200
  esit(t.byId[2].baslangic, T + (300 / 1200) * SAAT, "ilk sıradaki: şimdi + kalan/kapasite");
  esit(t.byId[3].baslangic, T + ((300 + 480) / 1200) * SAAT, "ikinci: + öndekinin kilosu");
  esit(t.byId[1].bitis, T - 15 * DAKIKA + 30 * DAKIKA, "işlenenin bitişi: başlama + kg/kapasite");
  esit(t.bekleyen, 2, "bekleyen kişi");
  esit(t.bekleyenKg, 1680, "bekleyen kilo");
  check(!(4 in t.byId), "bitmiş satır tahmine girmez");
  esit(onundekiler(satirlar, satirlar[2]), 1, "önündeki sırada bekleyen (işlenen sayılmaz)");
  esit(yukariYuvarla(Date.parse("2026-11-22T08:01:00Z")), Date.parse("2026-11-22T08:10:00Z"), "10 dakikaya yukarı");
  esit(yukariYuvarla(Date.parse("2026-11-22T08:10:00Z")), Date.parse("2026-11-22T08:10:00Z"), "tam saat değişmez");
  esit(gosterilenSaat(T + 23 * DAKIKA), "11:30", "çiftçiye gösterilen yuvarlanmış saat");
  // Çok günlü tahmin: 3 gün biriken sırada "12:00" değil "Perşembe 12:00" demeli (T = 22 Kasım Pazar).
  esit(gunOneki(T + 2 * SAAT, T), "", "aynı gün: gün eki yok");
  esit(gunOneki(T + 20 * SAAT, T), "yarın", "ertesi gün: yarın");
  esit(gunOneki(T + 44 * SAAT, T), "Salı", "iki gün sonra hafta günü");
  esit(gunOneki(T + 4 * GUN_MS, T), "Perşembe", "dört gün sonra hafta günü");
  esit(gunOneki(T + 9 * GUN_MS, T), "1 Ara", "bir haftadan uzak: tarih");
  esit(gosterilenGun(T + 2 * SAAT, T), "13:00", "aynı gün yalnız saat");
  esit(gosterilenGun(T + 20 * SAAT + 23 * DAKIKA, T), "yarın 07:30", "ertesi gün: gün + saat");
  esit(gosterilenGun(Date.parse("2026-12-23T20:52:00Z"), Date.parse("2026-12-23T18:15:00Z")), "yarın 00:00", "23:52 gece yarısına yuvarlanınca yarın yazar");
  esit(gosterilenGun(Date.parse("2026-12-23T20:22:00Z"), Date.parse("2026-12-23T18:15:00Z")), "23:30", "gece yarısından önce yuvarlanan aynı gün");
  // Gece: Pazar 23:00'te tahmin Pazartesi 01:00 ise çiftçiye "yarın" demeli (takvim günü, yağhane günü değil).
  const gece = Date.parse("2026-11-22T20:00:00Z");
  esit(gunOneki(Date.parse("2026-11-22T22:00:00Z"), gece), "yarın", "gece yarısını aşan tahmin yarın");
  const gecikmis = [{ id: 9, durum: "isleniyor", konum: 1, kg: 100, baslama: T - 2 * SAAT }];
  esit(kalanKg(gecikmis[0], kap, T), 0, "süresi geçen işlemin kalanı eksiye düşmez");
  esit(tahminEt(gecikmis, 0, T).byId[9].bitis, T, "geçmiş bitiş şimdiye çekilir; kapasite 0 ise varsayılan");
}

// ---------------------------------------------------------------- şifre özeti, token, kod
{
  const oz = await sifreOzeti("dogru-sifre-123");
  check(oz.startsWith("pbkdf2-sha256$100000$"), "varsayılan PBKDF2 100.000 tekrar, özetin içinde");
  check(await sifreDogru("dogru-sifre-123", oz), "doğru şifre");
  check(!(await sifreDogru("yanlis-sifre-123", oz)), "yanlış şifre reddedilir");
  const az = await sifreOzeti("dogru-sifre-123", 2000);
  check(await sifreDogru("dogru-sifre-123", az), "tekrar sayısı özetten okunur");
  let firlatti = false;
  try {
    await sifreOzeti("x", PBKDF2_EN_COK + 1);
  } catch {
    firlatti = true;
  }
  check(firlatti, "Workers sınırının üstünde tekrar kabul edilmez");
  check(!(await sifreDogru("a", "pbkdf2-sha256$200000$AAAA$BBBB")), "sınır dışı kayıt doğrulanmaz");
  const tokenlar = new Set();
  for (let i = 0; i < 200; i++) {
    tokenlar.add(yeniToken());
  }
  check(tokenlar.size === 200 && [...tokenlar].every(tokenBicimi), "token 22 karakter, tekil");
  const kodlar = [];
  for (let i = 0; i < 300; i++) {
    kodlar.push(Number(yeniKod()));
  }
  check(kodlar.every((k) => k >= 1000 && k <= 9999), "kod 4 hane");
  let ardisik = 0;
  for (let i = 1; i < kodlar.length; i++) {
    if (kodlar[i] === kodlar[i - 1] + 1) {
      ardisik++;
    }
  }
  check(ardisik < 5, "kodlar ardışık değil (rastgele)");
}

// ---------------------------------------------------------------- tohum
{
  const a = tohum.argumanlar(["--fabrika", "[FABRİKA ADI]", "--kisa", "ornekyaghane", "--ofis", "ofis1", "--havuzcu", "havuz1"]);
  esit(tohum.denetle(a), [], "tohum argümanları geçerli");
  check(tohum.denetle({ ...a, kisa: "Örnek Yağhane" }).length === 1, "kısa ad yalnız küçük harf/rakam");
  check(tohum.denetle({ ...a, havuzcu: "ofis1" }).length === 1, "iki kullanıcı adı farklı");
  check(!tohum.sifreYeterli("kisa"), "kısa şifre reddedilir");
  const kaynak = readFileSync(join(dir, "tohum.mjs"), "utf8");
  check(!/writeFile|appendFile/.test(kaynak), "tohum hiçbir dosyaya yazmaz");
  check(!/--sifre/.test(kaynak), "şifre komut satırı argümanı olarak alınmaz");
}

// ---------------------------------------------------------------- sunucu
const SITE = "https://sira.zeytindefteri.tr";
const TUZ = "test-gizli-tuz-0123456789abcdef0123456789";
const db = new D1();
db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
// SIRA_GOCSUZ=1: Faz 1 göçleri (goc-patron, goc-olay) uygulanmamış canlı veritabanı taklit edilir; bütün mevcut
// testler o hâlde de aynen geçmeli.
if (process.env.SIRA_GOCSUZ === "1") {
  const { gocsuzYap } = await import("./gocsuz.mjs");
  gocsuzYap(db);
}
const env = { DB: db, GIZLI_TUZ: TUZ, SITE_ORIGIN: SITE };
const args = tohum.argumanlar(["--fabrika", "[FABRİKA ADI]", "--kisa", "ornekyaghane", "--ofis", "ofis1", "--havuzcu", "havuz1", "--tekrar", "2000"]);
db.exec(await tohum.tohumSql(args, { ofis: "ofis-sifresi-1", havuzcu: "havuz-sifresi-1" }, T));
// İkinci fabrika: çiftçi ucu ve bul, öbür fabrikanın satırını asla vermez.
const args2 = tohum.argumanlar(["--fabrika", "[İKİNCİ FABRİKA]", "--kisa", "ikinci", "--ofis", "ofis2", "--havuzcu", "havuz2", "--tekrar", "2000"]);
db.exec(await tohum.tohumSql(args2, { ofis: "ofis-sifresi-2", havuzcu: "havuz-sifresi-2" }, T));

let simdi = T;
async function istek(yontem, yol, govde, ekBaslik = {}) {
  const headers = { "CF-Connecting-IP": "203.0.113.7", ...ekBaslik };
  const init = { method: yontem, headers };
  if (govde !== undefined) {
    if (!headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }
    init.body = JSON.stringify(govde);
  }
  const res = await handle(new Request(SITE + yol, init), env, null, simdi);
  const text = await res.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: res.status, body, text, headers: res.headers };
}
async function girisYap(ad, sifre, ip = "203.0.113.7") {
  const r = await istek("POST", "/api/yaghane/giris", { kullanici_adi: ad, sifre }, { "CF-Connecting-IP": ip, Origin: SITE });
  const cerez = (r.headers.get("set-cookie") || "").split(";")[0];
  return { r, cerez };
}
let opSayaci = 0;
function op() {
  opSayaci++;
  return "op-test-" + String(opSayaci).padStart(4, "0");
}
const SIFRELI = "1." + "A".repeat(40);

// giriş sınırı
{
  const yok = await istek("GET", "/api/yaghane/gun");
  esit(yok.status, 401, "oturumsuz liste yok");
  for (let i = 0; i < 5; i++) {
    const r = await istek("POST", "/api/yaghane/giris", { kullanici_adi: "havuz1", sifre: "yanlis-sifre-" + i }, { "CF-Connecting-IP": "198.51.100.1" });
    esit(r.status, 401, "yanlış şifre " + i);
    check(r.body.mesaj === "Kullanıcı adı ya da şifre yanlış.", "hangi bilginin yanlış olduğu söylenmez");
  }
  const kilit = await istek("POST", "/api/yaghane/giris", { kullanici_adi: "havuz1", sifre: "havuz-sifresi-1" }, { "CF-Connecting-IP": "198.51.100.2" });
  esit(kilit.status, 429, "5 hatadan sonra doğru şifre de 10 dakika bekler (kullanıcı adına göre)");
  check(kilit.body.bekle_sn > 0 && kilit.body.bekle_sn <= 600, "bekleme süresi söylenir");
  simdi = T + 11 * DAKIKA;
  const sonra = await girisYap("havuz1", "havuz-sifresi-1", "198.51.100.3");
  esit(sonra.r.status, 200, "10 dakika sonra giriş açılır");
  for (let i = 0; i < 5; i++) {
    await istek("POST", "/api/yaghane/giris", { kullanici_adi: "yok" + i, sifre: "olmayan-kullanici" }, { "CF-Connecting-IP": "198.51.100.9" });
  }
  const ipKilit = await istek("POST", "/api/yaghane/giris", { kullanici_adi: "ofis1", sifre: "ofis-sifresi-1" }, { "CF-Connecting-IP": "198.51.100.9" });
  esit(ipKilit.status, 429, "aynı IP'den 5 hata: o IP 10 dakika bekler");
  const ipler = db.prepare("SELECT anahtar FROM giris_deneme").bind().first();
  check(!JSON.stringify(await db.prepare("SELECT * FROM giris_deneme").all()).includes("198.51.100"), "IP veritabanına yazılmaz (yalnız tuzlu özet)");
  void ipler;
  simdi = T;
}

const havuz = await girisYap("havuz1", "havuz-sifresi-1", "192.0.2.10");
const ofis = await girisYap("ofis1", "ofis-sifresi-1", "192.0.2.11");
const ofis2 = await girisYap("ofis2", "ofis-sifresi-2", "192.0.2.12");
{
  const c = havuz.r.headers.get("set-cookie");
  check(/HttpOnly/.test(c) && /Secure/.test(c) && /SameSite=Strict/.test(c), "çerez HttpOnly; Secure; SameSite=Strict");
  check(/Max-Age=2592000/.test(c), "oturum 30 gün");
  esit(havuz.r.body.rol, "havuzcu", "rol");
  const kayit = await db.prepare("SELECT ozet FROM oturum").all();
  check(!kayit.results.some((r) => havuz.cerez.endsWith(r.ozet)), "oturum değeri veritabanında düz durmaz");
}
const H = { Cookie: havuz.cerez, Origin: SITE };
const O = { Cookie: ofis.cerez, Origin: SITE };
const O2 = { Cookie: ofis2.cerez, Origin: SITE };

// başka siteden istek
{
  const r = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 3, kg: 100 }, { Cookie: havuz.cerez, Origin: "https://kotu.example" });
  esit(r.status, 403, "başka siteden gelen istek reddedilir");
  const r2 = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 3, kg: 100 }, { Cookie: havuz.cerez, Origin: SITE, "Content-Type": "text/plain" });
  esit(r2.status, 415, "JSON olmayan istek reddedilir");
}

// yeni müşteriler
const m = [];
{
  const duz = await istek("POST", "/api/yaghane/sira", { op_id: op(), ad_sifreli: "Örnek Üretici", kasa: 6, kg: 390 }, H);
  esit(duz.status, 400, "şifresiz isim kabul edilmez");
  const eksik = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 6 }, H);
  esit(eksik.status, 400, "kilo gerekli");
  const veriler = [
    { ad_sifreli: SIFRELI, son2: "42", kasa: 9, kg: 620, telefon: "05001112233" },
    { kasa: 7, kg: 480 },
    { ad_sifreli: SIFRELI, kasa: 16, kg: 1150 },
    { son2: "07", kasa: 6, kg: 390 },
  ];
  for (const v of veriler) {
    const r = await istek("POST", "/api/yaghane/sira", { op_id: op(), ...v }, H);
    esit(r.status, 201, "müşteri eklendi");
    m.push(r.body);
  }
  esit(m.map((x) => x.sira_no), [1, 2, 3, 4], "sıra numaraları");
  check(new Set(m.map((x) => x.kod)).size === 4 && m.every((x) => /^[0-9]{4}$/.test(x.kod)), "kodlar 4 hane ve tekil");
  check(m.every((x) => x.link === SITE + "/" + x.token && tokenBicimi(x.token)), "çiftçi linki token'la");
  const kolonlar = (await db.prepare("PRAGMA table_info(sira)").all()).results.map((c) => c.name);
  check(!kolonlar.some((c) => /telefon|tel|ad$/.test(c) && c !== "ad_sifreli"), "sira tablosunda telefon ya da düz ad sütunu yok");
  const hepsi = JSON.stringify((await db.prepare("SELECT * FROM sira").all()).results);
  check(!hepsi.includes("05001112233") && !hepsi.includes("2233"), "telefon numarası sunucuya yazılmaz");
  const bul = await db.prepare("SELECT bul_tuz, bul_ozet FROM sira WHERE id = ?").bind(m[0].id).first();
  check(bul.bul_ozet && bul.bul_ozet.length === 43 && bul.bul_ozet !== "42", "son 2 hane yalnız tuzlu özet");
  const yok = await db.prepare("SELECT bul_ozet FROM sira WHERE id = ?").bind(m[1].id).first();
  esit(yok.bul_ozet, null, "telefonsuz müşteride özet yok");
}

// liste
{
  const r = await istek("GET", "/api/yaghane/gun", undefined, H);
  esit(r.status, 200, "gün listesi");
  esit(r.body.gun, "2026-11-22", "yağhane günü");
  esit(r.body.ozet.bekleyen, 4, "bekleyen 4");
  esit(r.body.ozet.bekleyen_kg, 2640, "bekleyen kg");
  esit(r.body.sira[0].tahmini, "11:00", "ilk sıradakinin tahmini şimdi");
  esit(r.body.sira[1].tahmini, "11:40", "ikinci: 620 kg / 1200 = 31 dk → 11:40");
  esit(r.body.sira[0].ad_sifreli, SIFRELI, "panel şifreli adı alır (tarayıcı çözer)");
  esit(r.body.sira.map((s) => s.token).sort(), m.map((x) => x.token).sort(), "panel fiş için kendi fabrikasının linklerini alır");
  check(r.body.istek_bugun > 0, "günlük istek sayacı");
  const ikinci = await istek("GET", "/api/yaghane/gun", undefined, O2);
  esit(ikinci.body.sira.length, 0, "başka fabrika bu fabrikanın sırasını görmez");
}

// çiftçi ucu: yalnız kendi bilgisi
{
  const r = await istek("GET", "/api/sira/" + m[3].token);
  esit(r.status, 200, "çiftçi durumu");
  esit(
    Object.keys(r.body).sort(),
    ["biter", "bildirim", "anlik", "duraklama", "durum", "kap", "fabrika", "gelis", "guncel", "kasa", "kg", "kod", "onunde", "sira_no", "tahmini", "yag_kg",
      "yag_birimi", "asit", "hak_yag", "kalan_yag", "teslim", "ucret_kg", "ucret"].sort(),
    "çiftçi cevabındaki alanlar"
  );
  esit(r.body.onunde, 3, "önünde 3 kişi");
  esit(r.body.kod, m[3].kod, "kendi kodu");
  esit(r.body.kg, 390, "kendi kilosu");
  check(!("ad" in r.body) && !r.text.includes(SIFRELI), "isim (şifreli bile) gösterilmez");
  for (const baska of m.slice(0, 3)) {
    check(!r.text.includes(baska.kod) && !r.text.includes(baska.token), "başkasının kodu/token'ı yok");
  }
  // Rastgele 4 haneli kod "480" gibi bir kilo içerebilir: kendi kodu çıkarılıp bakılır (test kırılgan olmasın).
  const kodsuz = r.text.split(r.body.kod).join("");
  check(!kodsuz.includes("620") && !kodsuz.includes("1150") && !kodsuz.includes("480"), "başkasının kilosu yok");
  esit((await istek("GET", "/api/sira/" + m[3].kod)).status, 404, "4 haneli kod tek başına hiçbir şey göstermez");
  esit((await istek("GET", "/api/sira/" + "A".repeat(22))).status, 404, "uydurma token");
  esit((await istek("GET", "/api/sira/" + m[3].token.slice(0, 21))).status, 404, "kısa token");
}

// elle giriş (bul)
{
  const ok = await istek("POST", "/api/sira/bul", { fabrika: "ornekyaghane", kod: m[0].kod, ek: "42" });
  esit(ok.body && ok.body.token, m[0].token, "fabrika + kod + telefonun son 2 hanesi");
  esit((await istek("POST", "/api/sira/bul", { fabrika: "ornekyaghane", kod: m[0].kod, ek: "43" })).status, 404, "yanlış son 2 hane");
  esit((await istek("POST", "/api/sira/bul", { fabrika: "ornekyaghane", kod: m[0].kod, ek: "9" })).status, 404, "telefonu olan müşteride kasa sayısı geçmez");
  const kasa = await istek("POST", "/api/sira/bul", { fabrika: "ornekyaghane", kod: m[1].kod, ek: "7" });
  esit(kasa.body && kasa.body.token, m[1].token, "telefonsuz müşteride kasa sayısı");
  esit((await istek("POST", "/api/sira/bul", { fabrika: "ikinci", kod: m[1].kod, ek: "7" })).status, 404, "başka fabrikanın koduyla bulunmaz");
  esit((await istek("POST", "/api/sira/bul", { fabrika: "ornekyaghane", kod: m[1].kod })).status, 404, "ikinci bilgi olmadan kod yetmez");
  let son = null;
  for (let i = 0; i < 6; i++) {
    son = await istek("POST", "/api/sira/bul", { fabrika: "ornekyaghane", kod: "1234", ek: "11" }, { "CF-Connecting-IP": "203.0.113.7" });
  }
  esit(son.status, 429, "elle girişte 10 dakikada 10 deneme sınırı");
  const baskaIp = await istek("POST", "/api/sira/bul", { fabrika: "ornekyaghane", kod: m[1].kod, ek: "7" }, { "CF-Connecting-IP": "203.0.113.99" });
  esit(baskaIp.status, 200, "sınır IP özetine göre");
}

// işlemler, tek sefer, çakışma
{
  const id = m[0].id;
  const o1 = op();
  const b1 = await istek("POST", "/api/yaghane/sira/" + id + "/baslat", { op_id: o1 }, H);
  esit(b1.status, 200, "başlat");
  const tekrar = await istek("POST", "/api/yaghane/sira/" + id + "/baslat", { op_id: o1 }, H);
  check(tekrar.status === 200 && tekrar.body.tekrar === true, "aynı işlem kimliği iki kez uygulanmaz (tekrar cevabı)");
  const cak = await istek("POST", "/api/yaghane/sira/" + id + "/baslat", { op_id: op() }, O);
  esit(cak.status, 409, "başka cihazdan ikinci başlat: çakışma");
  esit(cak.body.simdiki, { durum: "isleniyor" }, "sunucudaki durum söylenir (sunucu kazanır)");
  check(/işleniyor/.test(cak.body.mesaj), "Türkçe çakışma mesajı");
  esit((await istek("POST", "/api/yaghane/sira/" + id + "/baslat", {}, H)).status, 400, "işlem kimliği şart");
  simdi = T + 10 * DAKIKA;
  const fazla = await istek("POST", "/api/yaghane/sira/" + id + "/bitti", { op_id: op(), yag_kg: 700 }, H);
  esit(fazla.status, 400, "yağ zeytinden fazla olamaz");
  const ciftci = await istek("GET", "/api/sira/" + m[0].token);
  esit(ciftci.body.durum, "isleniyor", "çiftçi işleniyor görür");
  esit(ciftci.body.biter, "11:40", "işlenen: başlama 11:00 + 31 dk → 11:40");
  const bitti = await istek("POST", "/api/yaghane/sira/" + id + "/bitti", { op_id: op(), yag_kg: 102 }, H);
  esit(bitti.status, 200, "bitti");
  esit((await istek("GET", "/api/sira/" + m[0].token)).body.yag_kg, 102, "çiftçi yağ kilosunu görür");
  esit((await istek("POST", "/api/yaghane/sira/" + id + "/iptal", { op_id: op() }, H)).status, 409, "biten iptal edilmez");
  // YD40: ofiste iki geri alma yolu da sonraki yağ bilgisini korur.
  for (const hizli of [true, false]) {
    const sonuc = await istek("POST", "/api/yaghane/sira/" + id + "/geri",
      { op_id: op(), beklenen: "bitti", bitis: bitti.body.bitis, hizli }, O);
    esit(sonuc.status, 409, "YD40 yağ varken geri alma engellendi");
  }
  esit((await istek("GET", "/api/sira/" + m[0].token)).body.yag_kg, 102, "YD40 yağ korundu");
  const gorulen = (await istek("GET", "/api/yaghane/gun", undefined, O)).body.sira.find(x => x.id === m[3].id);
  const yol40 = "/api/yaghane/sira/" + gorulen.id;
  const hatali = { op_id: op(), onunde: 0, kg: gorulen.kg, konum: gorulen.konum };
  esit((await istek("POST", yol40 + "/baslat", hatali, O)).status, 409, "YD40 değişen sıra başlatılmaz");
  const tasi40 = { op_id: op(), yon: "yukari", konum: gorulen.konum, komsu: id, hedef: 1 };
  esit((await istek("POST", yol40 + "/tasi", tasi40, O)).status, 409, "YD40 yanlış komşu taşınmaz");
  // taşı: 4. müşteri yukarı
  const once = await istek("GET", "/api/sira/" + m[3].token);
  esit(once.body.onunde, 2, "önünde 2 kişi");
  esit((await istek("POST", "/api/yaghane/sira/" + m[3].id + "/tasi", { op_id: op(), yon: "yukari" }, H)).status, 200, "yukarı taşı");
  esit((await istek("GET", "/api/sira/" + m[3].token)).body.onunde, 1, "taşınınca önündeki azalır");
  esit((await istek("GET", "/api/sira/" + m[3].token)).body.sira_no, 4, "fiş numarası değişmez");
  esit((await istek("POST", "/api/yaghane/sira/" + m[3].id + "/tasi", { op_id: op(), yon: "yan" }, H)).status, 400, "geçersiz yön");
  // çevrimdışı iptal: havuzcu "sırada" görmüştü, bu arada ofis başlattı → iptal uygulanmaz
  await istek("POST", "/api/yaghane/sira/" + m[2].id + "/baslat", { op_id: op() }, O);
  const gec = await istek("POST", "/api/yaghane/sira/" + m[2].id + "/iptal", { op_id: op(), beklenen: "sirada" }, H);
  esit(gec.status, 409, "beklenen durum değiştiyse iptal uygulanmaz (sunucu kazanır)");
  const ipt = await istek("POST", "/api/yaghane/sira/" + m[2].id + "/iptal", { op_id: op(), beklenen: "isleniyor" }, O);
  esit(ipt.status, 200, "iptal");
  esit((await istek("POST", "/api/yaghane/sira/" + m[2].id + "/baslat", { op_id: op() }, O2)).status, 404, "başka fabrika bu satıra dokunamaz");
  const liste = await istek("GET", "/api/yaghane/gun", undefined, O);
  esit(liste.body.sira.map((s) => s.durum), ["sirada", "sirada", "bitti", "iptal"], "liste sırası: işlenen, sıradakiler, biten, iptal");
  esit(liste.body.ozet.islenen_kg, 620, "bugün işlenen");
  esit(liste.body.ozet.yag_kg, 102, "bugünkü yağ");

  // geri al (yanlış dokunuş): her adım sonunda satırlar eski hâline döner, aşağıdaki testler etkilenmez
  const geri = (id, beklenen, b = H) => istek("POST", "/api/yaghane/sira/" + id + "/geri", { op_id: op(), beklenen }, b);
  esit((await geri(m[0].id, "isleniyor")).status, 409, "geri al: beklenen durum tutmazsa uygulanmaz");
  esit((await geri(m[0].id, undefined)).status, 409, "geri al: beklenen durum şart");
  const g1 = await geri(m[0].id, "bitti");
  check(g1.status === 200 && g1.body.durum === "isleniyor", "geri al: bitti → işleniyor");
  const g1c = await istek("GET", "/api/sira/" + m[0].token);
  check(g1c.body.durum === "isleniyor" && g1c.body.yag_kg === null, "geri alınan bitişte yağ silinir");
  esit((await istek("POST", "/api/yaghane/sira/" + m[0].id + "/bitti", { op_id: op(), yag_kg: 102 }, H)).status, 200, "geri alınan yeniden bitirilir");
  const g2 = await geri(m[2].id, "iptal", O);
  check(g2.status === 200 && g2.body.durum === "isleniyor", "geri al: başlamış iptal → işleniyor");
  const g3 = await geri(m[2].id, "isleniyor", O);
  check(g3.status === 200 && g3.body.durum === "sirada", "geri al: yanlış başlat → sırada");
  const g3c = await istek("GET", "/api/sira/" + m[2].token);
  esit([g3c.body.durum, g3c.body.sira_no], ["sirada", 3], "geri gelen eski yerinde, fiş no aynı");
  esit((await geri(m[2].id, "sirada", O)).status, 409, "sıradakinin geri alınacak işlemi yok");
  esit((await geri(m[2].id, "sirada", O2)).status, 404, "başka fabrika geri alamaz");
  await istek("POST", "/api/yaghane/sira/" + m[2].id + "/baslat", { op_id: op() }, O);
  await istek("POST", "/api/yaghane/sira/" + m[2].id + "/iptal", { op_id: op(), beklenen: "isleniyor" }, O);
  simdi = T + 41 * DAKIKA;
  const gec2 = await geri(m[0].id, "bitti");
  check(gec2.status === 409 && /30 dakika/.test(gec2.body.mesaj), "30 dakikadan eski işlem geri alınmaz");
  simdi = T + 10 * DAKIKA;
  const tekrarListe = await istek("GET", "/api/yaghane/gun", undefined, O);
  esit(tekrarListe.body.sira.map((s) => s.durum), ["sirada", "sirada", "bitti", "iptal"], "geri al sonrası liste eski hâlinde");

  // kayıt düzeltme (kasa, kilo, isim); her adım sonunda eski hâline döner
  const duzelt = (id, govde, b = O) => istek("POST", "/api/yaghane/sira/" + id + "/duzelt", { op_id: op(), ...govde }, b);
  const d1 = await duzelt(m[1].id, { kasa: 8, kg: 500 });
  esit([d1.status, d1.body.kasa, d1.body.kg], [200, 8, 500], "kasa ve kilo düzeltilir");
  const d1c = await istek("GET", "/api/sira/" + m[1].token);
  esit([d1c.body.kasa, d1c.body.kg], [8, 500], "çiftçi düzeltilmiş tartımı görür");
  esit((await duzelt(m[1].id, { kasa: 8 })).status, 400, "kilo şart");
  esit((await duzelt(m[1].id, { kasa: 8, kg: 500, ad_degisti: true, ad_sifreli: "Düz İsim" })).status, 400, "isim düz gelmez");
  const MASKE_D = "1." + "D".repeat(56);
  esit((await duzelt(m[1].id, { kasa: 8, kg: 500, ad_degisti: true, ad_sifreli: SIFRELI, ad_maske: MASKE_D })).status, 200, "isim şifreli düzeltilir");
  const d1db = await db.prepare("SELECT ad_sifreli, ad_maske FROM sira WHERE id = ?").bind(m[1].id).first();
  esit([d1db.ad_sifreli, d1db.ad_maske], [SIFRELI, MASKE_D], "şifreli isim ve maske birlikte yazılır");
  esit((await duzelt(m[1].id, { kasa: 7, kg: 480, ad_degisti: true, ad_sifreli: null, ad_maske: null })).status, 200, "isim silinir, tartım geri");
  const d1db2 = await db.prepare("SELECT kasa, kg, ad_sifreli, ad_maske FROM sira WHERE id = ?").bind(m[1].id).first();
  esit([d1db2.kasa, d1db2.kg, d1db2.ad_sifreli, d1db2.ad_maske], [7, 480, null, null], "isim silme ve eski tartım");
  esit((await duzelt(m[0].id, { kasa: 9, kg: 100 })).status, 400, "biten satırda kilo yağdan az olamaz");
  esit((await duzelt(m[0].id, { kasa: 9, kg: 620 })).status, 200, "biten satırın tartımı düzeltilir");
  esit((await duzelt(m[2].id, { kasa: 16, kg: 1150 })).status, 409, "iptal edilen düzeltilmez");
  esit((await duzelt(m[1].id, { kasa: 7, kg: 480 }, O2)).status, 404, "başka fabrika düzeltemez");

  // duraklatma (arıza/mola): saat gösterilmez; devamda işlenenin başlaması ara kadar kayar
  const durakla = (deger, b = H) => istek("POST", "/api/yaghane/durakla", { durakla: deger }, b);
  esit((await durakla("evet")).status, 400, "durakla true/false olmalı");
  const dk1 = await durakla(true);
  esit([dk1.status, dk1.body.duraklama], [200, simdi], "havuzcu duraklatır");
  esit((await durakla(true)).body.duraklama, simdi, "ikinci duraklatma anı değiştirmez");
  const dc = await istek("GET", "/api/sira/" + m[1].token);
  esit([dc.body.tahmini, dc.body.duraklama], [null, "11:10"], "çiftçi: saat yok, kısa ara saati var");
  const dl = await istek("GET", "/api/sira/" + m[1].token + "/liste");
  check(dl.body.duraklama === "11:10" && dl.body.liste.every((x) => x.saat === null), "liste: duraklamada saat yok");
  const dg = await istek("GET", "/api/yaghane/gun", undefined, O);
  check(dg.body.ayar.duraklama === simdi && dg.body.ozet.biter === null && dg.body.sira.every((x) => x.tahmini === null), "panel: duraklama ve saatsiz liste");
  esit((await istek("POST", "/api/yaghane/sira/" + m[1].id + "/baslat", { op_id: op() }, O)).status, 200, "duraklamada da başlatılabilir");
  const baslamaOnce = (await db.prepare("SELECT baslama FROM sira WHERE id = ?").bind(m[1].id).first()).baslama;
  simdi = T + 30 * DAKIKA;
  const dv = await durakla(false, O);
  esit([dv.status, dv.body.duraklama], [200, null], "ofis devam ettirir");
  const baslamaSonra = (await db.prepare("SELECT baslama FROM sira WHERE id = ?").bind(m[1].id).first()).baslama;
  esit(baslamaSonra - baslamaOnce, 20 * DAKIKA, "devamda işlenenin başlaması ara süresi kadar kayar");
  check((await istek("GET", "/api/sira/" + m[3].token)).body.tahmini !== null, "devamdan sonra saat yine görünür");
  esit((await durakla(false)).body.duraklama, null, "duraklı değilken devam zararsız");
  esit((await istek("POST", "/api/yaghane/sira/" + m[1].id + "/geri", { op_id: op(), beklenen: "isleniyor" }, O)).status, 200, "deneme başlatması geri alınır");
  // Göç uygulanmadıysa: sistem çalışır, yalnız duraklatma 503 der.
  db.exec("ALTER TABLE yaghane DROP COLUMN duraklama");
  esit((await istek("GET", "/api/sira/" + m[3].token)).status, 200, "göç yokken çiftçi sayfası çalışır");
  esit((await istek("GET", "/api/yaghane/gun", undefined, O)).status, 200, "göç yokken panel çalışır");
  const gocYok = await durakla(true);
  check(gocYok.status === 503 && /goc-durakla/.test(gocYok.body.mesaj), "göç yokken duraklatma 503 ve ne yapılacağını söyler");
  db.exec(readFileSync(join(dir, "goc-durakla.sql"), "utf8"));
  simdi = T + 10 * DAKIKA;
  simdi = T;
}

// kullanıcı yönetimi (yalnız ofis)
{
  const K = "/api/yaghane/kullanicilar";
  esit((await istek("GET", K, undefined, H)).status, 403, "havuzcu kullanıcıları göremez");
  const l0 = await istek("GET", K, undefined, O);
  esit(l0.status, 200, "ofis kullanıcıları görür");
  check(l0.body.kullanicilar.some((k) => k.kullanici_adi === "ofis1" && k.ben) && !l0.body.kullanicilar.some((k) => k.kullanici_adi === "ofis2"), "yalnız kendi fabrikasının kullanıcıları, kendisi işaretli");
  check(!JSON.stringify(l0.body).includes("pbkdf2"), "liste şifre özeti vermez");
  esit((await istek("POST", K, { kullanici_adi: "havuz9", sifre: "kisa", rol: "havuzcu" }, O)).status, 400, "kısa şifre reddedilir");
  esit((await istek("POST", K, { kullanici_adi: "Ha vuz", sifre: "uzun-sifre-123", rol: "havuzcu" }, O)).status, 400, "geçersiz kullanıcı adı");
  esit((await istek("POST", K, { kullanici_adi: "havuz9", sifre: "uzun-sifre-123", rol: "mudur" }, O)).status, 400, "geçersiz rol");
  esit((await istek("POST", K, { kullanici_adi: "ofis2", sifre: "uzun-sifre-123", rol: "havuzcu" }, O)).status, 409, "alınmış ad (başka fabrikada da) reddedilir");
  esit((await istek("POST", K, { kullanici_adi: "havuz9", sifre: "uzun-sifre-123", rol: "havuzcu" }, H)).status, 403, "havuzcu kullanıcı ekleyemez");
  const yeni = await istek("POST", K, { kullanici_adi: "Havuz9", sifre: "uzun-sifre-123", rol: "havuzcu" }, O);
  check(yeni.status === 201 && yeni.body.kullanici_adi === "havuz9", "ofis havuzcu ekler (ad küçük harfe çevrilir)");
  const ozet = (await db.prepare("SELECT sifre_ozeti FROM kullanici WHERE kullanici_adi = 'havuz9'").first()).sifre_ozeti;
  check(ozet.startsWith("pbkdf2-sha256$") && !ozet.includes("uzun-sifre-123"), "yeni şifre yalnız özet olarak durur");
  const g9 = await girisYap("havuz9", "uzun-sifre-123", "192.0.2.40");
  esit([g9.r.status, g9.r.body.rol], [200, "havuzcu"], "yeni havuzcu giriş yapar");
  const H9 = { Cookie: g9.cerez, Origin: SITE };
  esit((await istek("GET", "/api/yaghane/gun", undefined, H9)).status, 200, "yeni havuzcu sırayı görür");
  const ds = await istek("PUT", K + "/" + yeni.body.id + "/sifre", { sifre: "yeni-sifre-456" }, O);
  esit(ds.status, 200, "ofis havuzcunun şifresini değiştirir");
  esit((await istek("GET", "/api/yaghane/gun", undefined, H9)).status, 401, "şifre değişince o kullanıcının oturumları kapanır");
  esit((await girisYap("havuz9", "uzun-sifre-123", "192.0.2.41")).r.status, 401, "eski şifre geçmez");
  esit((await girisYap("havuz9", "yeni-sifre-456", "192.0.2.42")).r.status, 200, "yeni şifre geçer");
  const ofisId = l0.body.kullanicilar.find((k) => k.ben).id;
  esit((await istek("PUT", K + "/" + ofisId + "/sifre", { sifre: "ofis-yeni-sifre", eski_sifre: "yanlis" }, O)).status, 403, "kendi şifresinde eski şifre şart");
  esit((await istek("PUT", K + "/" + ofisId + "/sifre", { sifre: "ofis-yeni-sifre", eski_sifre: "ofis-sifresi-1" }, O)).status, 200, "kendi şifresini değiştirir");
  esit((await istek("GET", "/api/yaghane/gun", undefined, O)).status, 200, "kendi oturumu açık kalır");
  esit((await istek("PUT", K + "/" + ofisId + "/sifre", { sifre: "ofis-sifresi-1", eski_sifre: "ofis-yeni-sifre" }, O)).status, 200, "şifre eski hâline döner");
  const ofis2Id = (await db.prepare("SELECT id FROM kullanici WHERE kullanici_adi = 'ofis2'").first()).id;
  esit((await istek("PUT", K + "/" + ofis2Id + "/sifre", { sifre: "baska-fabrika-1" }, O)).status, 404, "başka fabrikanın kullanıcısına dokunulmaz");
  esit((await istek("DELETE", K + "/" + ofis2Id, undefined, O)).status, 404, "başka fabrikanın kullanıcısı silinmez");
  esit((await istek("DELETE", K + "/" + ofisId, undefined, O)).status, 409, "kendini silemez");
  const sil = await istek("DELETE", K + "/" + yeni.body.id, undefined, O);
  esit(sil.status, 200, "ofis havuzcuyu siler");
  esit((await girisYap("havuz9", "yeni-sifre-456", "192.0.2.43")).r.status, 401, "silinen kullanıcı giremez");
  esit((await db.prepare("SELECT COUNT(*) AS n FROM oturum WHERE kullanici_id = ?").bind(yeni.body.id).first()).n, 0, "silinenin oturumu kalmaz");
}

// kap: kasa / çuval / dökme
{
  const cuval = await istek("POST", "/api/yaghane/sira", { op_id: op(), kap: "cuval", kasa: 12, kg: 600 }, H);
  esit(cuval.status, 201, "çuvalla gelen eklenir");
  const dokme = await istek("POST", "/api/yaghane/sira", { op_id: op(), kap: "dokme", kasa: 7, kg: 2400 }, H);
  esit(dokme.status, 201, "dökme eklenir");
  esit((await istek("POST", "/api/yaghane/sira", { op_id: op(), kap: "dokme", kg: 2400 }, H)).status, 201, "dökmede adet gerekmez");
  esit((await istek("POST", "/api/yaghane/sira", { op_id: op(), kap: "kamyon", kasa: 1, kg: 100 }, H)).status, 400, "geçersiz kap");
  const db1 = await db.prepare("SELECT kap, kasa FROM sira WHERE id = ?").bind(dokme.body.id).first();
  esit([db1.kap, db1.kasa], ["dokme", 0], "dökmede adet 0'a çekilir");
  const cc = await istek("GET", "/api/sira/" + cuval.body.token);
  esit([cc.body.kap, cc.body.kasa], ["cuval", 12], "çiftçi kap ve adedi görür");
  esit((await istek("GET", "/api/sira/" + m[3].token)).body.kap, "kasa", "eski satır kasa sayılır");
  const pl = await istek("GET", "/api/yaghane/gun", undefined, O);
  esit(pl.body.sira.find((x) => x.id === dokme.body.id).kap, "dokme", "panel kapı görür");
  const bulD = await istek("POST", "/api/sira/bul", { fabrika: "ornekyaghane", kod: dokme.body.kod, ek: "0" }, { "CF-Connecting-IP": "203.0.113.77" });
  esit(bulD.status, 404, "dökmede '0' ikinci bilgi sayılmaz (kodu bilen sırayı açamaz)");
  const bulC = await istek("POST", "/api/sira/bul", { fabrika: "ornekyaghane", kod: cuval.body.kod, ek: "12" }, { "CF-Connecting-IP": "203.0.113.78" });
  check(bulC.status === 200 && bulC.body.token === cuval.body.token, "çuval sayısı ikinci bilgi olur");
  const dz = await istek("POST", "/api/yaghane/sira/" + cuval.body.id + "/duzelt", { op_id: op(), kap: "dokme", kasa: 12, kg: 600 }, O);
  esit([dz.status, dz.body.kap, dz.body.kasa], [200, "dokme", 0], "düzeltmede kap değişir, dökmede adet 0");
  await istek("POST", "/api/yaghane/sira/" + cuval.body.id + "/duzelt", { op_id: op(), kap: "kasa", kasa: 12, kg: 600 }, O);
  esit((await db.prepare("SELECT kap FROM sira WHERE id = ?").bind(cuval.body.id).first()).kap, null, "kasaya dönünce kap boş (kasa)");
  // Göç yoksa: eklenir, panel ve çiftçi sayfası çalışır.
  db.exec("ALTER TABLE sira DROP COLUMN kap");
  (await import(join(dir, "src/api.mjs"))).kapOnbellegiSifirla();
  const gocsuz = await istek("POST", "/api/yaghane/sira", { op_id: op(), kap: "cuval", kasa: 5, kg: 250 }, H);
  esit(gocsuz.status, 201, "göç yokken de müşteri eklenir");
  esit((await istek("GET", "/api/yaghane/gun", undefined, O)).status, 200, "göç yokken panel çalışır");
  esit((await istek("GET", "/api/sira/" + gocsuz.body.token)).body.kap, "kasa", "göç yokken kap kasa sayılır");
  db.exec(readFileSync(join(dir, "goc-kap.sql"), "utf8"));
  for (const x of [cuval, dokme, gocsuz]) {
    await istek("POST", "/api/yaghane/sira/" + x.body.id + "/iptal", { op_id: op() }, O);
  }
  const ucuncu = (await db.prepare("SELECT id FROM sira WHERE kap = 'dokme' AND durum = 'sirada'").all()).results;
  for (const x of ucuncu) {
    await istek("POST", "/api/yaghane/sira/" + x.id + "/iptal", { op_id: op() }, O);
  }
}

// sıkım sonucu: yağ birimi, hak yağı (dondurulur), asit, kalan yağ, teslim
{
  const AY = (g, b = O) => istek("PUT", "/api/yaghane/ayar", g, b);
  esit((await AY({ hak_orani: 10 }, H)).status, 403, "havuzcu sonuç ayarını değiştiremez");
  esit((await AY({ yag_birimi: "ton" })).status, 400, "geçersiz yağ birimi");
  esit((await AY({ hak_orani: 60 })).status, 400, "hak yağı oranı en çok %50");
  const a1 = await AY({ yag_birimi: "kg", hak_orani: 10 });
  esit([a1.status, a1.body.yag_birimi, a1.body.hak_orani], [200, "kg", 10], "ofis birimi ve hak oranını ayarlar");
  const pg = await istek("GET", "/api/yaghane/gun", undefined, O);
  esit([pg.body.ayar.yag_birimi, pg.body.ayar.hak_orani], ["kg", 10], "panel ayarı görür");
  const yolY = "/api/yaghane/sira/" + m[0].id + "/";
  esit((await istek("POST", yolY + "yag", { op_id: op(), yag_kg: 103.35, asit: 11 }, O)).status, 400, "asit en çok 10");
  esit((await istek("POST", yolY + "yag", { op_id: op(), yag_kg: 103.35, asit: 0.2 }, O)).status, 200, "yağ ve asit yazılır");
  const c1 = await istek("GET", "/api/sira/" + m[0].token);
  esit([c1.body.yag_birimi, c1.body.asit, c1.body.hak_yag, c1.body.kalan_yag, c1.body.teslim], ["kg", 0.2, 10.34, 93.01, null],
    "çiftçi: birim, asit, hak yağı (%10, iki ondalık), kalan, teslim yok");
  await AY({ hak_orani: 5 });
  esit((await istek("GET", "/api/sira/" + m[0].token)).body.hak_yag, 10.34, "oran değişince eski sıkımın hak yağı değişmez");
  esit((await istek("POST", yolY + "yag", { op_id: op(), yag_kg: 102 }, O)).status, 200, "yağ düzeltilir");
  const c2 = await istek("GET", "/api/sira/" + m[0].token);
  esit([c2.body.asit, c2.body.hak_yag, c2.body.kalan_yag], [0.2, 5.1, 96.9], "düzeltmede asit korunur, hak yağı güncel orandan");
  esit((await istek("POST", "/api/yaghane/sira/" + m[1].id + "/teslim", { op_id: op() }, O)).status, 409, "bitmemiş teslim edilmez");
  const t1 = await istek("POST", yolY + "teslim", { op_id: op() }, H);
  esit(t1.status, 200, "havuzcu teslim eder");
  check(/^\d\d:\d\d$/.test((await istek("GET", "/api/sira/" + m[0].token)).body.teslim), "çiftçi teslim saatini görür");
  esit((await istek("POST", yolY + "teslim", { op_id: op() }, O)).status, 409, "ikinci teslim uygulanmaz");
  check((await istek("GET", "/api/yaghane/gun", undefined, O)).body.sira.find((x) => x.id === m[0].id).teslim > 0, "panel teslimi görür");
  esit((await istek("POST", yolY + "geri", { op_id: op(), beklenen: "teslim" }, O)).status, 200, "teslim geri alınır");
  esit((await istek("GET", "/api/sira/" + m[0].token)).body.teslim, null, "geri alınan teslim kalkar");
  esit((await istek("POST", yolY + "geri", { op_id: op(), beklenen: "teslim" }, O)).status, 409, "teslimsiz satırda teslim geri alınmaz");
  esit((await istek("POST", "/api/yaghane/sira/" + m[0].id + "/teslim", { op_id: op() }, O2)).status, 404, "başka fabrika teslim edemez");
  const s1 = await istek("GET", "/api/sira/" + m[3].token);
  esit([s1.body.asit, s1.body.hak_yag, s1.body.kalan_yag, s1.body.teslim], [null, null, null, null], "bitmemiş sırada sonuç yok");
  // eski hâline: litre, hak yağı yok; m[0] yağı 102, asit boş
  await AY({ yag_birimi: "litre", hak_orani: null });
  await istek("POST", yolY + "yag", { op_id: op(), yag_kg: 102, asit: null }, O);
  const c3 = await istek("GET", "/api/sira/" + m[0].token);
  esit([c3.body.yag_birimi, c3.body.asit, c3.body.hak_yag, c3.body.kalan_yag], ["litre", null, null, 102], "hak yağı yokken kalan = çıkan");
  // Göç uygulanmadıysa: sistem çalışır, yalnız teslim ve ayar 503 der.
  for (const [tb, su] of [["sira", "asit"], ["sira", "hak_yag"], ["sira", "teslim"], ["yaghane", "yag_birimi"], ["yaghane", "hak_orani"]]) {
    db.exec("ALTER TABLE " + tb + " DROP COLUMN " + su);
  }
  (await import(join(dir, "src/api.mjs"))).sutunOnbellegiSifirla();
  esit((await istek("GET", "/api/sira/" + m[0].token)).status, 200, "göç yokken çiftçi sayfası çalışır");
  esit((await istek("GET", "/api/yaghane/gun", undefined, O)).status, 200, "göç yokken panel çalışır");
  esit((await istek("POST", yolY + "yag", { op_id: op(), yag_kg: 102, asit: 0.3 }, O)).status, 200, "göç yokken yağ yazılır");
  const g503 = await istek("POST", yolY + "teslim", { op_id: op() }, O);
  check(g503.status === 503 && /goc-sonuc/.test(g503.body.mesaj), "göç yokken teslim 503 ve ne yapılacağını söyler");
  esit((await AY({ hak_orani: 10 })).status, 503, "göç yokken hak oranı 503");
  esit((await AY({ kapasite_kg_saat: 1200 })).status, 200, "göç yokken kapasite ayarı çalışır");
  db.exec(readFileSync(join(dir, "goc-sonuc.sql"), "utf8"));
}

// sıkım (çıkartma) ücreti: TL / kg zeytin, bitince dondurulur; ücret = kg × fiyat
{
  const AY = (g, b = O) => istek("PUT", "/api/yaghane/ayar", g, b);
  esit((await AY({ ucret_kg: 5 }, H)).status, 403, "havuzcu ücreti değiştiremez");
  esit((await AY({ ucret_kg: 2000 })).status, 400, "ücret en çok 1000 TL/kg");
  const u1 = await AY({ ucret_kg: 5 });
  esit([u1.status, u1.body.ucret_kg], [200, 5], "ofis kilo başı ücreti ayarlar");
  esit((await istek("GET", "/api/yaghane/gun", undefined, O)).body.ayar.ucret_kg, 5, "panel ücreti görür");
  const s0 = await db.prepare("SELECT kg, ucret_kg FROM sira WHERE id = ?").bind(m[0].id).first();
  esit(s0.ucret_kg, null, "fiyat yokken biten sıkımda ücret yok");
  const yolU = "/api/yaghane/sira/" + m[0].id + "/";
  await istek("POST", yolU + "yag", { op_id: op(), yag_kg: 102 }, O);
  const c = await istek("GET", "/api/sira/" + m[0].token);
  esit([c.body.ucret_kg, c.body.ucret], [5, Math.round(s0.kg * 5 * 100) / 100], "yağ yazılınca fiyat dondurulur, ücret = kg × fiyat");
  await AY({ ucret_kg: 7 });
  await istek("POST", yolU + "yag", { op_id: op(), yag_kg: 101 }, O);
  esit((await istek("GET", "/api/sira/" + m[0].token)).body.ucret_kg, 5, "fiyat değişince eski sıkımın ücreti değişmez");
  esit((await istek("GET", "/api/sira/" + m[3].token)).body.ucret, null, "bitmemiş sırada ücret yok");
  const pg = await istek("GET", "/api/yaghane/gun", undefined, O);
  esit(pg.body.sira.find((x) => x.id === m[0].id).ucret_kg, 5, "panel satırda dondurulan fiyatı görür");
  await AY({ ucret_kg: null });
  esit((await istek("GET", "/api/yaghane/gun", undefined, O)).body.ayar.ucret_kg, null, "ücret kaldırılabilir");
  // göç yoksa
  db.exec("ALTER TABLE sira DROP COLUMN ucret_kg");
  db.exec("ALTER TABLE yaghane DROP COLUMN ucret_kg");
  (await import(join(dir, "src/api.mjs"))).sutunOnbellegiSifirla();
  esit((await istek("GET", "/api/sira/" + m[0].token)).status, 200, "ücret göçü yokken çiftçi sayfası çalışır");
  esit((await istek("POST", yolU + "yag", { op_id: op(), yag_kg: 102 }, O)).status, 200, "ücret göçü yokken yağ yazılır");
  const g = await AY({ ucret_kg: 5 });
  check(g.status === 503 && /goc-ucret/.test(g.body.mesaj), "ücret göçü yokken ayar 503 ve ne yapılacağını söyler");
  esit((await AY({ kapasite_kg_saat: 1200 })).status, 200, "ücret göçü yokken kapasite ayarı çalışır");
  db.exec(readFileSync(join(dir, "goc-ucret.sql"), "utf8"));
  (await import(join(dir, "src/api.mjs"))).sutunOnbellegiSifirla();
}

// ofis ayarları ve anahtar izi
{
  esit((await istek("PUT", "/api/yaghane/ayar", { kapasite_kg_saat: 1500 }, H)).status, 403, "havuzcu kapasite değiştiremez");
  esit((await istek("PUT", "/api/yaghane/ayar", { kapasite_kg_saat: 50 }, O)).status, 400, "kapasite sınırı");
  esit((await istek("PUT", "/api/yaghane/ayar", { gun_baslangic: "5:00" }, O)).status, 400, "gün başlangıcı SS:DD");
  const ok = await istek("PUT", "/api/yaghane/ayar", { kapasite_kg_saat: 1500, gun_baslangic: "06:00" }, O);
  esit(ok.body, { kapasite_kg_saat: 1500, gun_baslangic: "06:00" }, "ofis ayarı");
  await istek("PUT", "/api/yaghane/ayar", { kapasite_kg_saat: 1200, gun_baslangic: "05:00" }, O);
  esit((await istek("PUT", "/api/yaghane/anahtar", { iz: "abcdefghijk" }, H)).status, 403, "havuzcu anahtar kuramaz");
  esit((await istek("PUT", "/api/yaghane/anahtar", { iz: "abcdefghijk" }, O)).status, 200, "ofis anahtar izini yazar");
  esit((await istek("PUT", "/api/yaghane/anahtar", { iz: "zzzzzzzzzzz" }, O)).status, 409, "anahtar kazara değişmez");
  // YD17 (M5-i): yenileme fabrika adıyla ikinci onay ister.
  esit((await istek("PUT", "/api/yaghane/anahtar", { iz: "zzzzzzzzzzz", yenile: true }, O)).body.hata, "FABRIKA_ADI_GEREKLI", "fabrika adı yazılmadan yenilenmez");
  esit((await istek("PUT", "/api/yaghane/anahtar", { iz: "zzzzzzzzzzz", yenile: true, fabrika_adi: "[fabrika  adi]" }, O)).body.hata, "FABRIKA_ADI_GEREKLI", "yanlış ad (İ/i farkı Türkçe) ile yenilenmez");
  esit((await istek("PUT", "/api/yaghane/anahtar", { iz: "zzzzzzzzzzz", yenile: true, fabrika_adi: " [fabrika  adı] " }, O)).status, 200, "bilerek yenilenir (fabrika adı aynen; boşluk/harf büyüklüğü fark etmez)");
  esit((await istek("GET", "/api/yaghane/gun", undefined, H)).body.ayar.anahtar_izi, "zzzzzzzzzzz", "cihazlar izi görür");
}

// çevrimdışı kod yedeği
{
  const y = await istek("POST", "/api/yaghane/yedek", { adet: 3 }, H);
  esit(y.status, 201, "yedek kod");
  esit(y.body.yedek.length, 3, "3 yedek");
  const kullanilan = new Set(m.map((x) => x.kod));
  check(y.body.yedek.every((x) => !kullanilan.has(x.kod)), "yedek kodlar bugünküyle çakışmaz");
  // YD19 (E2): tek istekte en çok 20 yedek (önceden 10); cihaz başına havuz da en çok 20.
  esit((await istek("POST", "/api/yaghane/yedek", { adet: 21 }, H)).status, 400, "en çok 20 yedek");
  const yed = y.body.yedek[0];
  const o1 = op();
  const r = await istek("POST", "/api/yaghane/sira", { op_id: o1, kasa: 4, kg: 250, yedek: { kod: yed.kod, token: yed.token } }, H);
  esit(r.status, 201, "çevrimdışı eklenen müşteri yedekle gelir");
  check(r.body.kod === yed.kod && r.body.token === yed.token, "WhatsApp'la gönderilen link/kod geçerli kalır");
  const yine = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 4, kg: 250, yedek: { kod: yed.kod, token: yed.token } }, H);
  esit(yine.status, 409, "aynı yedek iki kez kullanılmaz");
  const replay = await istek("POST", "/api/yaghane/sira", { op_id: o1, kasa: 4, kg: 250, yedek: { kod: yed.kod, token: yed.token } }, H);
  check(replay.status === 201 && replay.body.tekrar === true && replay.body.id === r.body.id, "kuyruk aynı işlemi yeniden gönderirse ikinci satır açılmaz");
  // dünkü yedek, bugün dolu bir kodla: yeni kod verilir, token aynı
  await db.prepare("INSERT INTO kod_yedegi (yaghane_id, gun, kod, token, ayrilma) VALUES (1, '2026-11-21', ?, ?, ?)")
    .bind(m[1].kod, "B".repeat(22), T - SAAT)
    .run();
  const dun = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 2, kg: 100, yedek: { kod: m[1].kod, token: "B".repeat(22) } }, H);
  check(dun.status === 201 && dun.body.kod_degisti === true && dun.body.kod !== m[1].kod && dun.body.token === "B".repeat(22), "dünkü yedeğin kodu doluysa değişir, söylenir");
}

// gün devri: dünden kalan sıradaki görünür
{
  await db.prepare(
    "INSERT INTO sira (yaghane_id, gun, sira_no, konum, kod, token, kasa, kg, durum, gelis) VALUES (1, '2026-11-21', 40, 0.5, '5555', ?, 3, 200, 'sirada', ?)"
  ).bind("C".repeat(22), T - 10 * SAAT).run();
  const r = await istek("GET", "/api/yaghane/gun", undefined, H);
  check(r.body.sira.some((s) => s.sira_no === 40 && s.gun === "2026-11-21"), "gece kalan sıradaki yeni günde de listede");
  check(r.body.sira.find((s) => s.durum === "sirada").sira_no === 40, "konumu en önde olduğu için ilk sırada");
}

// temizlik (24 saat ve 90 gün)
{
  simdi = T + 25 * SAAT;
  esit((await istek("GET", "/api/sira/" + m[0].token)).status, 404, "biten sıranın linki 24 saat sonra kapanır");
  esit((await istek("GET", "/api/sira/" + m[3].token)).status, 200, "süren sıranın linki açık kalır");
  await temizle(db, simdi);
  const s = await db.prepare("SELECT COUNT(*) AS n FROM sira WHERE bul_ozet IS NOT NULL OR bul_tuz IS NOT NULL").first();
  esit(s.n, 0, "24 saat sonra elle giriş özeti silinir");
  // YD19.4: teslim edilen ve iptal edilenin şifreli adı 24 saatte gider; yağını almamışın adı 7 güne kadar durur.
  const kalan = await db.prepare("SELECT COUNT(*) AS n FROM sira WHERE ad_sifreli IS NOT NULL AND (durum = 'iptal' OR teslim IS NOT NULL)").first();
  esit(kalan.n, 0, "24 saat sonra iptal ve teslim edilenin şifreli adı silinir");
  const sayi = await db.prepare("SELECT COUNT(*) AS n FROM sira").first();
  check(sayi.n > 0, "satırların kendisi 90 güne kadar durur");
  await db.prepare("INSERT INTO oturum (ozet, kullanici_id, bitis) VALUES ('eski', 1, ?)").bind(simdi - 1).run();
  simdi = T + 91 * GUN_MS;
  await temizle(db, simdi);
  esit((await db.prepare("SELECT COUNT(*) AS n FROM sira").first()).n, 0, "90 gün sonra satırlar silinir");
  const oz = await db.prepare("SELECT * FROM gun_ozet WHERE yaghane_id = 1 AND gun = '2026-11-22'").first();
  check(oz && oz.toplam_kg === 620 && oz.toplam_yag_kg === 102 && oz.islem_sayisi === 1, "isimsiz gün toplamı kalır: " + JSON.stringify(oz));
  esit(Object.keys(oz).sort(), ["gun", "islem_sayisi", "toplam_kg", "toplam_yag_kg", "yaghane_id"], "gün toplamında kişisel alan yok");
  esit((await db.prepare("SELECT COUNT(*) AS n FROM oturum WHERE ozet = 'eski'").first()).n, 0, "süresi dolan oturum silinir");
  esit((await db.prepare("SELECT COUNT(*) AS n FROM giris_deneme").first()).n, 0, "deneme kayıtları 1 gün sonra silinir");
  esit((await db.prepare("SELECT COUNT(*) AS n FROM kod_yedegi").first()).n, 0, "kullanılmayan yedek kodlar silinir");
  await temizle(db, simdi + SAAT);
  const oz2 = await db.prepare("SELECT toplam_kg FROM gun_ozet WHERE yaghane_id = 1 AND gun = '2026-11-22'").first();
  esit(oz2.toplam_kg, 620, "sonraki temizlik toplamı küçültmez");
  simdi = T;
}

// tek dokunuş Bitti: yağ kilosu isteğe bağlı, sonradan "yag" ile yazılır
{
  simdi = T + 2 * GUN_MS;
  const hv = await girisYap("havuz1", "havuz-sifresi-1");
  const HV = { Cookie: hv.cerez, Origin: SITE };
  const o2 = await girisYap("ofis2", "ofis-sifresi-2");
  const OF2 = { Cookie: o2.cerez, Origin: SITE };
  const yeni = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 5, kg: 300 }, HV);
  esit(yeni.status, 201, "yeni müşteri (bitti testi)");
  const id = yeni.body.id;
  esit((await istek("POST", "/api/yaghane/sira/" + id + "/yag", { op_id: op(), yag_kg: 40 }, HV)).status, 409, "sıradaki müşteriye yağ yazılmaz");
  await istek("POST", "/api/yaghane/sira/" + id + "/baslat", { op_id: op() }, HV);
  esit((await istek("POST", "/api/yaghane/sira/" + id + "/bitti", { op_id: op(), yag_kg: "abc" }, HV)).status, 400, "dolu ama geçersiz yağ reddedilir");
  const tek = await istek("POST", "/api/yaghane/sira/" + id + "/bitti", { op_id: op() }, HV);
  esit(tek.status, 200, "yağ yazmadan tek dokunuş Bitti");
  esit(tek.body.yag_kg, null, "yağ boş kalır");
  const bos = await istek("POST", "/api/yaghane/sira/" + id + "/bitti", { op_id: op(), yag_kg: "" }, HV);
  esit(bos.status, 409, "biten ikinci kez bitmez (boş yağ alanı da kabul edilir, durum çakışır)");
  const cf = await istek("GET", "/api/sira/" + yeni.body.token);
  check(cf.body.durum === "bitti" && cf.body.yag_kg === null, "çiftçi bitti görür, yağ henüz yok");
  esit((await istek("POST", "/api/yaghane/sira/" + id + "/yag", { op_id: op(), yag_kg: 400 }, HV)).status, 400, "sonradan yağ da zeytinden fazla olamaz");
  esit((await istek("POST", "/api/yaghane/sira/" + id + "/yag", { op_id: op() }, HV)).status, 400, "yag işleminde kilo şart");
  const sonra = await istek("POST", "/api/yaghane/sira/" + id + "/yag", { op_id: op(), yag_kg: "48,5".replace(",", ".") }, HV);
  esit(sonra.status, 200, "yağ sonradan yazılır");
  esit((await istek("GET", "/api/sira/" + yeni.body.token)).body.yag_kg, 48.5, "çiftçi sonradan yazılan yağı görür");
  esit((await istek("POST", "/api/yaghane/sira/" + id + "/yag", { op_id: op(), yag_kg: 50 }, HV)).status, 200, "yağ düzeltilebilir");
  esit((await istek("POST", "/api/yaghane/sira/" + id + "/yag", { op_id: op(), yag_kg: 50 }, OF2)).status, 404, "başka fabrika yağ yazamaz");
  const gun = await istek("GET", "/api/yaghane/gun", undefined, HV);
  esit(gun.body.ozet.yag_kg, 50, "günlük yağ toplamı sonradan yazılanı sayar");

  // kayıtlar (rapor): yalnız ofis, isimsiz gün toplamları; 90 günden eskisi gun_ozet'ten
  const of1 = await girisYap("ofis1", "ofis-sifresi-1");
  const OF1 = { Cookie: of1.cerez, Origin: SITE };
  const iptalEdilen = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 2, kg: 100 }, HV);
  await istek("POST", "/api/yaghane/sira/" + iptalEdilen.body.id + "/iptal", { op_id: op() }, HV);
  await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 4, kg: 250 }, HV);
  esit((await istek("GET", "/api/yaghane/rapor", undefined, HV)).status, 403, "havuzcu kayıtları göremez");
  esit((await istek("GET", "/api/yaghane/rapor")).status, 401, "oturumsuz kayıt yok");
  const bugun = await istek("GET", "/api/yaghane/rapor", undefined, OF1);
  esit(bugun.status, 200, "ofis bugünün kaydını alır");
  esit(bugun.body.gunler.length, 1, "bugün tek gün");
  const g0 = bugun.body.gunler[0];
  esit([g0.gelen, g0.iptal, g0.gelen_kg, g0.islenen, g0.islenen_kg, g0.yag_kg, g0.yagli_kg, g0.baslayan], [2, 1, 550, 1, 300, 50, 300, 1], "gün toplamı: gelen, iptal, kilo, işlenen, yağ, bekleme sayısı");
  check(g0.ozet === false && g0.bekleme_ms >= 0, "canlı gün");
  const json1 = JSON.stringify(bugun.body);
  check(!/kod|token|ad_sifreli|bul_/.test(json1), "kayıtta kod, token, ad yok: " + json1.slice(0, 120));
  const sezon = await istek("GET", "/api/yaghane/rapor?bas=2026-09-01&son=" + bugun.body.bugun, undefined, OF1);
  esit(sezon.status, 200, "sezon aralığı");
  const eskiGun = sezon.body.gunler.find((g) => g.gun === "2026-11-22");
  check(eskiGun && eskiGun.ozet === true && eskiGun.islenen === 1 && eskiGun.islenen_kg === 620 && eskiGun.yag_kg === 102 && eskiGun.gelen === null, "silinen günler isimsiz gün toplamından gelir: " + JSON.stringify(eskiGun));
  esit(sezon.body.toplam.islenen_kg, 920, "sezon toplamı canlı + eski günler");
  esit(sezon.body.gunler[0].gun, bugun.body.bugun, "yeni gün üstte");
  const baska = await istek("GET", "/api/yaghane/rapor?bas=2026-09-01&son=" + bugun.body.bugun, undefined, OF2);
  check(!baska.body.gunler.some((g) => g.gun === "2026-11-22" && g.islenen_kg === 620), "başka fabrikanın kayıtları görünmez");
  esit((await istek("GET", "/api/yaghane/rapor?bas=2026-13-01&son=2026-12-01", undefined, OF1)).status, 400, "geçersiz tarih");
  esit((await istek("GET", "/api/yaghane/rapor?bas=2026-12-01&son=2026-11-01", undefined, OF1)).status, 400, "ters aralık");
  esit((await istek("GET", "/api/yaghane/rapor?bas=2025-01-01&son=2026-12-01", undefined, OF1)).status, 400, "400 günden uzun aralık");
  esit((await istek("GET", "/api/yaghane/rapor?bas=2026-11-01'--&son=2026-12-01", undefined, OF1)).status, 400, "biçim dışı tarih reddedilir");
  simdi = T;
}

// tahmin isabeti: çiftçiye söylenen başlama ile gerçek başlama farkı
{
  const db2 = new D1();
  db2.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
  // Göçsüz kipte ikinci veritabanı da göçsüz olur (canlıda tek veritabanı vardır; süreçteki sütun önbelleği ortaktır).
  if (process.env.SIRA_GOCSUZ === "1") {
    (await import("./gocsuz.mjs")).gocsuzYap(db2);
  }
  const a2 = tohum.argumanlar(["--fabrika", "[F]", "--kisa", "isabetfab", "--ofis", "ofisx", "--havuzcu", "havuzx", "--tekrar", "2000"]);
  db2.exec(await tohum.tohumSql(a2, { ofis: "ofis-sifresi-x", havuzcu: "havuz-sifresi-x" }, T));
  const env2 = { DB: db2, GIZLI_TUZ: TUZ, SITE_ORIGIN: SITE };
  let an = T;
  async function istek2(yontem, yol, govde, cerez) {
    const headers = { "CF-Connecting-IP": "203.0.113.50" };
    if (cerez) {
      headers.Cookie = cerez;
      headers.Origin = SITE;
    }
    const init = { method: yontem, headers };
    if (govde !== undefined) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(govde);
    }
    const res = await handle(new Request(SITE + yol, init), env2, null, an);
    const txt = await res.text();
    return { status: res.status, body: txt ? JSON.parse(txt) : null };
  }
  const girisRes = await handle(new Request(SITE + "/api/yaghane/giris", { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": "203.0.113.51", Origin: SITE }, body: JSON.stringify({ kullanici_adi: "havuzx", sifre: "havuz-sifresi-x" }) }), env2, null, an);
  const cerez2 = (girisRes.headers.get("set-cookie") || "").split(";")[0];
  const bosGun = await istek2("GET", "/api/yaghane/gun", undefined, cerez2);
  esit(bosGun.body.isabet, { n: 0, ort_mutlak_dk: null, ort_isaretli_dk: null }, "henüz işlem yokken isabet ölçülmemiş");
  const A = await istek2("POST", "/api/yaghane/sira", { op_id: "is-a-0001", kasa: 10, kg: 600 }, cerez2);
  const B = await istek2("POST", "/api/yaghane/sira", { op_id: "is-b-0002", kasa: 10, kg: 600 }, cerez2);
  esit(A.status, 201, "A eklendi");
  esit(B.status, 201, "B eklendi");
  const satA = await db2.prepare("SELECT tahmin_baslama FROM sira WHERE id = ?").bind(A.body.id).first();
  const satB = await db2.prepare("SELECT tahmin_baslama FROM sira WHERE id = ?").bind(B.body.id).first();
  esit(Number(satA.tahmin_baslama), T, "boş kuyrukta A'nın tahmini başlaması şimdi");
  esit(Number(satB.tahmin_baslama), T + 30 * DAKIKA, "B'ye önündeki 600 kg / 1200 = 30 dk sonrası söylendi");
  // A 5 dk geç, B 10 dk geç başladı
  an = T + 5 * DAKIKA;
  esit((await istek2("POST", "/api/yaghane/sira/" + A.body.id + "/baslat", { op_id: "is-ba-0001" }, cerez2)).status, 200, "A başladı");
  an = T + 40 * DAKIKA;
  esit((await istek2("POST", "/api/yaghane/sira/" + B.body.id + "/baslat", { op_id: "is-bb-0001" }, cerez2)).status, 200, "B başladı");
  const g2 = await istek2("GET", "/api/yaghane/gun", undefined, cerez2);
  esit(g2.body.isabet.n, 2, "iki işlem ölçüldü");
  esit(g2.body.isabet.ort_isaretli_dk, 8, "ortalama 8 dk geç ((5+10)/2 yuvarlanmış)");
  esit(g2.body.isabet.ort_mutlak_dk, 8, "ortalama mutlak sapma 8 dk");
  // op_id tekrarı isabeti iki kez saymaz
  await istek2("POST", "/api/yaghane/sira/" + A.body.id + "/baslat", { op_id: "is-ba-0001" }, cerez2);
  const g3 = await istek2("GET", "/api/yaghane/gun", undefined, cerez2);
  esit(g3.body.isabet.n, 2, "aynı işlem kimliği isabeti tekrar saymaz");
  const kolon = (await db2.prepare("PRAGMA table_info(isabet)").all()).results.map((c) => c.name);
  check(!kolon.some((c) => /ad|kod|token|telefon|isim/.test(c)), "isabet tablosunda kişisel alan yok");
}

// ---------------------------------------------------------------- çiftçi bildirimi (İP9-A-10)
{
  const B = await import(join(dir, "src/bildirim.mjs"));
  const api = await import(join(dir, "src/api.mjs"));
  const G = await import(join(dir, "src/guvenlik.mjs"));

  // VAPID anahtar çifti + mesaj şifrelemesi doğrulanır (gerçek push servisi gibi).
  const vk = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const vpubRaw = new Uint8Array(await crypto.subtle.exportKey("raw", vk.publicKey));
  const vjwk = await crypto.subtle.exportKey("jwk", vk.privateKey);
  const benv = { DB: db, GIZLI_TUZ: TUZ, SITE_ORIGIN: SITE, VAPID_ACIK_ANAHTAR: G.b64u(vpubRaw), VAPID_GIZLI_ANAHTAR: vjwk.d, VAPID_KONU: "mailto:x@y.tr" };

  const jwt = await B.vapidJwt(benv, "https://push.example.com/abc", T);
  const [jh, jp, js] = jwt.split(".");
  const jpay = JSON.parse(new TextDecoder().decode(G.unb64u(jp)));
  esit(jpay.aud, "https://push.example.com", "VAPID aud = endpoint origin");
  esit(jpay.sub, "mailto:x@y.tr", "VAPID sub");
  const jpub = await crypto.subtle.importKey("raw", vpubRaw, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  check(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, jpub, G.unb64u(js), new TextEncoder().encode(jh + "." + jp)), "VAPID JWT imzası açık anahtarla doğrulanır");

  // Çiftçi telefonu gibi bir abone üretir (gerçek P-256 anahtarı; şifreleme bununla yapılır).
  async function yeniAbone(endpoint) {
    const ck = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
    const pub = new Uint8Array(await crypto.subtle.exportKey("raw", ck.publicKey));
    return { endpoint, p256dh: G.b64u(pub), auth: G.b64u(crypto.getRandomValues(new Uint8Array(16))), priv: ck.privateKey, pub };
  }

  // Şifreli gövde istemci özel anahtarıyla çözülür (uçtan uca; push servisi okuyamaz).
  {
    const ab = await yeniAbone("https://push.example.com/x");
    const duz = new TextEncoder().encode(JSON.stringify({ baslik: "Sıran yaklaştı", metin: "kod 7532" }));
    const govde = await B.icerikSifrele(ab.p256dh, ab.auth, duz);
    const salt = govde.slice(0, 16);
    const asPub = govde.slice(21, 21 + govde[20]);
    const ct = govde.slice(21 + govde[20]);
    const asKey = await crypto.subtle.importKey("raw", asPub, { name: "ECDH", namedCurve: "P-256" }, false, []);
    const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: asKey }, ab.priv, 256));
    const ecdhKey = await crypto.subtle.importKey("raw", ecdh, "HKDF", false, ["deriveBits"]);
    const cat = (...a) => { let n = 0; for (const x of a) n += x.length; const o = new Uint8Array(n); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
    const info1 = cat(new TextEncoder().encode("WebPush: info\0"), ab.pub, asPub);
    const ikm = new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: ab.auth ? G.unb64u(ab.auth) : new Uint8Array(16), info: info1 }, ecdhKey, 256));
    const ikmKey = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
    const cek = new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info: new TextEncoder().encode("Content-Encoding: aes128gcm\0") }, ikmKey, 128));
    const nonce = new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info: new TextEncoder().encode("Content-Encoding: nonce\0") }, ikmKey, 96));
    const cekKey = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]);
    const plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce, tagLength: 128 }, cekKey, ct));
    check(plain[plain.length - 1] === 2, "aes128gcm kayıt sonu 0x02");
    esit(JSON.parse(new TextDecoder().decode(plain.slice(0, plain.length - 1))).metin, "kod 7532", "şifreli mesaj çözüldü");
  }

  // Senaryo: 9001 fabrikasında üç sıra; abone C (önünde 2).
  const gun = yaghaneGunu(T, "05:00");
  await db.prepare("INSERT INTO yaghane (id, ad, kisa_ad, kapasite_kg_saat, gun_baslangic, olusturma) VALUES (9001, 'Bild Test', 'bildtest', 1200, '05:00', ?)").bind(T).run();
  const tA = yeniToken(), tB = yeniToken(), tC = yeniToken(), tE = yeniToken();
  async function sira(id, no, konum, kod, token, durum) {
    await db.prepare("INSERT INTO sira (id, yaghane_id, gun, sira_no, konum, kod, token, kasa, kg, durum, gelis) VALUES (?, 9001, ?, ?, ?, ?, ?, 10, 500, ?, ?)").bind(id, gun, no, konum, kod, token, durum, T).run();
  }
  await sira(9101, 1, 1, "1111", tA, "sirada");
  await sira(9102, 2, 2, "2222", tB, "sirada");
  await sira(9103, 3, 3, "3333", tC, "sirada");
  await sira(9105, 5, 5, "5555", tE, "sirada");
  const abC = await yeniAbone("https://push.example.com/C");
  await db.prepare("INSERT INTO bildirim_abone (yaghane_id, token, endpoint, p256dh, auth, esik_durumu, olusturma) VALUES (9001, ?, ?, ?, ?, 0, ?)").bind(tC, abC.endpoint, abC.p256dh, abC.auth, T).run();

  // fetch taklidi: gönderimleri yakalar, gerçek ağa çıkmaz.
  const cagrilar = [];
  let olenEndpoint = null;
  const asilFetch = globalThis.fetch;
  globalThis.fetch = async (url, opt) => {
    cagrilar.push({ url, opt });
    return new Response(null, { status: url === olenEndpoint ? 410 : 201 });
  };
  const esik = async () => (await db.prepare("SELECT esik_durumu FROM bildirim_abone WHERE token = ? AND endpoint = ?").bind(tC, abC.endpoint).first())?.esik_durumu;

  try {
    // Gündüz: C önünde 2 → "yaklaştı" (bit 1), bir kez.
    await api.bildirimTetikle(benv, 9001, T);
    esit(cagrilar.length, 1, "yaklaştı eşiğinde bir haber gider");
    esit(cagrilar[0].url, abC.endpoint, "haber doğru aboneye gider");
    esit(await esik(), 1, "yaklaştı biti işaretlenir");
    await api.bildirimTetikle(benv, 9001, T);
    esit(cagrilar.length, 1, "aynı eşik ikinci kez gönderilmez");

    // İlerleme: önündekiler biter → C önünde 0 → "sıra sende" (bit 2).
    await db.prepare("UPDATE sira SET durum = 'bitti' WHERE id IN (9101, 9102)").run();
    await api.bildirimTetikle(benv, 9001, T);
    esit(cagrilar.length, 2, "sıra sende için ikinci haber gider");
    esit(await esik(), 3, "yaklaştı + sıra sende bitleri");

    // Gece kuralı YOK: fabrika sezonda gece de çalışır → gece de haber gider. abE (tE) önünde 1 → yaklaştı.
    const abE = await yeniAbone("https://push.example.com/E");
    await db.prepare("INSERT INTO bildirim_abone (yaghane_id, token, endpoint, p256dh, auth, esik_durumu, olusturma) VALUES (9001, ?, ?, ?, ?, 0, ?)").bind(tE, abE.endpoint, abE.p256dh, abE.auth, T).run();
    await api.bildirimTetikle(benv, 9001, Date.parse("2026-11-22T20:00:00Z"));
    esit(cagrilar.length, 3, "gece de haber gider (fabrika gece çalışır)");

    // Ölü abone (410) → silinir.
    await db.prepare("UPDATE bildirim_abone SET esik_durumu = 0 WHERE token = ?").bind(tE).run().catch(() => {});
    olenEndpoint = abE.endpoint;
    await api.bildirimTetikle(benv, 9001, T);
    const kalanE = await db.prepare("SELECT COUNT(*) AS n FROM bildirim_abone WHERE endpoint = ?").bind(abE.endpoint).first();
    esit(kalanE.n, 0, "410 dönen abone silinir");

    // VAPID kapalıyken özellik uykuda: abonelik 503.
    const kapali = await handle(new Request(SITE + "/api/sira/" + tE + "/bildirim", { method: "POST", headers: { "Content-Type": "application/json", Origin: SITE, "CF-Connecting-IP": "203.0.113.9" }, body: JSON.stringify({ endpoint: "https://push.example.com/z", p256dh: abC.p256dh, auth: abC.auth }) }), env, null, T);
    esit(kapali.status, 503, "VAPID yoksa abonelik 503 KAPALI");

    // Abonelik ucu (VAPID açık): geçerli → 201, satır yalnız token'a bağlı.
    const ab201 = await yeniAbone("https://push.example.com/new");
    const r201 = await handle(new Request(SITE + "/api/sira/" + tE + "/bildirim", { method: "POST", headers: { "Content-Type": "application/json", Origin: SITE, "CF-Connecting-IP": "203.0.113.10" }, body: JSON.stringify({ endpoint: ab201.endpoint, p256dh: ab201.p256dh, auth: ab201.auth }) }), benv, null, T);
    esit(r201.status, 201, "geçerli abonelik 201");
    const sat = await db.prepare("SELECT token, yaghane_id FROM bildirim_abone WHERE endpoint = ?").bind(ab201.endpoint).first();
    esit(sat.token, tE, "abonelik yalnız token'a bağlı");

    // Geçersiz endpoint (https değil) → 400.
    const r400 = await handle(new Request(SITE + "/api/sira/" + tE + "/bildirim", { method: "POST", headers: { "Content-Type": "application/json", Origin: SITE, "CF-Connecting-IP": "203.0.113.11" }, body: JSON.stringify({ endpoint: "http://x", p256dh: ab201.p256dh, auth: ab201.auth }) }), benv, null, T);
    esit(r400.status, 400, "https olmayan endpoint 400");

    // Bitmiş sıraya abonelik → 409.
    const r409 = await handle(new Request(SITE + "/api/sira/" + tA + "/bildirim", { method: "POST", headers: { "Content-Type": "application/json", Origin: SITE, "CF-Connecting-IP": "203.0.113.12" }, body: JSON.stringify({ endpoint: "https://push.example.com/q", p256dh: ab201.p256dh, auth: ab201.auth }) }), benv, null, T);
    esit(r409.status, 409, "bitmiş sıraya abonelik 409");

    // bildirim_abone tablosunda kişisel sütun yok.
    const bk = (await db.prepare("PRAGMA table_info(bildirim_abone)").all()).results.map((c) => c.name);
    check(!bk.some((c) => /ad|isim|telefon|kg|kasa/.test(c)), "bildirim_abone'de kişisel alan yok");
  } finally {
    globalThis.fetch = asilFetch;
  }
}

// ---------------------------------------------------------------- çiftçi anlık bildirimi (İP9-B / FCM)
{
  const api = await import(join(dir, "src/api.mjs"));
  const fcmMod = await import(join(dir, "src/fcm.mjs"));
  const G = await import(join(dir, "src/guvenlik.mjs"));

  // Test için RSA servis hesabı anahtarı üretilir (gerçek Google anahtarı gibi imzalanır, doğrulanır).
  const rsa = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"]
  );
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", rsa.privateKey));
  let pkcs8b64 = "";
  for (let i = 0; i < pkcs8.length; i++) {
    pkcs8b64 += String.fromCharCode(pkcs8[i]);
  }
  pkcs8b64 = btoa(pkcs8b64);
  const pem = "-----BEGIN PRIVATE KEY-----\n" + pkcs8b64.replace(/(.{64})/g, "$1\n") + "\n-----END PRIVATE KEY-----\n";
  const hesap = { client_email: "svc@proj.iam.gserviceaccount.com", private_key: pem, project_id: "zeytin-proj" };
  const fenv = { DB: db, GIZLI_TUZ: TUZ, SITE_ORIGIN: SITE, FCM_SERVIS_HESABI: JSON.stringify(hesap) };

  // Servis hesabı JWT'si (RS256) doğru kurulur ve açık anahtarla doğrulanır.
  const jwt = await fcmMod.servisJwt(hesap, T);
  const [jh, jp, js] = jwt.split(".");
  const jpay = JSON.parse(new TextDecoder().decode(G.unb64u(jp)));
  esit(jpay.iss, hesap.client_email, "FCM JWT iss = client_email");
  esit(jpay.aud, "https://oauth2.googleapis.com/token", "FCM JWT aud = OAuth2 token ucu");
  check(/firebase\.messaging/.test(jpay.scope), "FCM JWT kapsamı firebase.messaging");
  const jvok = await crypto.subtle.verify({ name: "RSASSA-PKCS1-v1_5" }, rsa.publicKey, G.unb64u(js), new TextEncoder().encode(jh + "." + jp));
  check(jvok, "FCM servis hesabı JWT imzası açık anahtarla doğrulanır");
  check(fcmMod.fcmAcikMi(fenv) && !fcmMod.fcmAcikMi(env), "FCM yalnız servis hesabı varken açık");

  // Senaryo: 9002 fabrikasında dört sıra; cihaz C (önünde 2), cihaz E (önünde 4).
  const gunF = yaghaneGunu(T, "05:00");
  await db.prepare("INSERT INTO yaghane (id, ad, kisa_ad, kapasite_kg_saat, gun_baslangic, olusturma) VALUES (9002, 'FCM Test', 'fcmtest', 1200, '05:00', ?)").bind(T).run();
  const tFa = yeniToken(), tFb = yeniToken(), tFc = yeniToken(), tFe = yeniToken();
  async function siraF(id, no, konum, kod, token, durum) {
    await db.prepare("INSERT INTO sira (id, yaghane_id, gun, sira_no, konum, kod, token, kasa, kg, durum, gelis) VALUES (?, 9002, ?, ?, ?, ?, ?, 10, 500, ?, ?)").bind(id, gunF, no, konum, kod, token, durum, T).run();
  }
  await siraF(9201, 1, 1, "1111", tFa, "sirada");
  await siraF(9202, 2, 2, "2222", tFb, "sirada");
  await siraF(9203, 3, 3, "3333", tFc, "sirada");
  await siraF(9205, 5, 5, "5555", tFe, "sirada");
  const fcmC = "fcmtokC" + "A".repeat(140);
  const fcmE = "fcmtokE" + "B".repeat(140);
  await db.prepare("INSERT INTO fcm_abone (yaghane_id, token, fcm, esik_durumu, olusturma) VALUES (9002, ?, ?, 0, ?)").bind(tFc, fcmC, T).run();

  // fetch taklidi: OAuth2 token + FCM v1 gönderimi yakalanır, gerçek ağa çıkılmaz.
  const fcmCagrilar = [];
  let oauthSayisi = 0;
  let olenFcm = null;
  const asilFetch2 = globalThis.fetch;
  globalThis.fetch = async (url, opt) => {
    if (url === "https://oauth2.googleapis.com/token") {
      oauthSayisi++;
      return new Response(JSON.stringify({ access_token: "tok-123", expires_in: 3600 }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (typeof url === "string" && url.includes("fcm.googleapis.com")) {
      const g = JSON.parse(opt.body);
      fcmCagrilar.push({ mesaj: g.message, auth: opt.headers.Authorization, url });
      if (g.message.token === olenFcm) {
        return new Response(JSON.stringify({ error: { status: "UNREGISTERED" } }), { status: 404 });
      }
      return new Response(JSON.stringify({ name: "projects/zeytin-proj/messages/1" }), { status: 200 });
    }
    return new Response(null, { status: 200 });
  };
  const esikF = async (fcm) => (await db.prepare("SELECT esik_durumu FROM fcm_abone WHERE token = ? AND fcm = ?").bind(tFc, fcm).first())?.esik_durumu;

  try {
    // C önünde 2 → anlık "yaklaştı" (bit 1), bir kez.
    await api.fcmTetikle(fenv, 9002, T);
    esit(fcmCagrilar.length, 1, "FCM: yaklaştı eşiğinde bir anlık haber gider");
    esit(fcmCagrilar[0].mesaj.token, fcmC, "FCM: haber doğru cihaza gider");
    esit(fcmCagrilar[0].mesaj.data.type, "sira", "FCM: data.type = sira");
    esit(fcmCagrilar[0].mesaj.data.sira_token, tFc, "FCM: data.sira_token sıra token'ı");
    esit(fcmCagrilar[0].mesaj.data.baslik, "Sıran yaklaştı", "FCM: yaklaştı başlığı");
    check(/\/s\//.test(fcmCagrilar[0].mesaj.data.url), "FCM: link uygulama derin-linki (/s/)");
    esit(fcmCagrilar[0].mesaj.android.priority, "high", "FCM: yüksek öncelik (anlık)");
    esit(fcmCagrilar[0].mesaj.notification.title, "Sıran yaklaştı", "FCM: bildirim bloğu başlığı (sistem kapalıyken gösterir)");
    esit(fcmCagrilar[0].mesaj.notification.body, fcmCagrilar[0].mesaj.data.metin, "FCM: bildirim gövdesi metinle aynı");
    esit(fcmCagrilar[0].mesaj.android.notification.channel_id, "zeytin_sira", "FCM: zeytin_sira kanalı");
    esit(fcmCagrilar[0].mesaj.android.ttl, "900s", "FCM: kısa TTL (bayat teslim engellenir)");
    esit(fcmCagrilar[0].auth, "Bearer tok-123", "FCM: OAuth2 erişim token'ı ile yetki");
    esit(await esikF(fcmC), 1, "FCM: yaklaştı biti işaretlenir");
    esit(oauthSayisi, 1, "FCM: OAuth2 bir kez yapılır");
    await api.fcmTetikle(fenv, 9002, T);
    esit(fcmCagrilar.length, 1, "FCM: aynı eşik ikinci kez gönderilmez");
    esit(oauthSayisi, 1, "FCM: erişim token'ı önbelleklenir (yeniden OAuth yok)");

    // Önündekiler biter → C önünde 0 → "sıra sende" (bit 2).
    await db.prepare("UPDATE sira SET durum = 'bitti' WHERE id IN (9201, 9202)").run();
    await api.fcmTetikle(fenv, 9002, T);
    esit(fcmCagrilar.length, 2, "FCM: sıra sende için ikinci haber gider");
    esit(fcmCagrilar[1].mesaj.data.baslik, "Sıra sende", "FCM: sıra sende başlığı");
    esit(await esikF(fcmC), 3, "FCM: yaklaştı + sıra sende bitleri");

    // Yağ yazılınca "Yağın hazır" bir kez gider; mesajda litre yok (FCM içeriği Google'dan açık geçer).
    await db.prepare("UPDATE sira SET durum = 'bitti', yag_kg = 80 WHERE id = 9203").run();
    await api.yagBildir(fenv, 9002, 9203, T);
    esit(fcmCagrilar.length, 3, "FCM: yağ hazır haberi gider");
    const yagM = fcmCagrilar[2].mesaj;
    check(yagM.notification === undefined && yagM.android.notification === undefined, "FCM: yağ sinyali yalnız veri (uygulama mesajı kendisi kurar)");
    esit([yagM.data.tur, yagM.data.baslik], ["yag", "Yağın hazır"], "FCM: yağ sinyali türü ve eski sürüm başlığı");
    // sira_token ve bağlantı rastgeledir; "80" tesadüfen geçebilir. Litre denetimi yalnız sabit metin alanlarında.
    const yagMetinleri = Object.entries(yagM.data).filter(([k, v]) => k !== "sira_token" && !String(v).includes(tFc)).map(([, v]) => String(v)).join("|");
    check(!/80/.test(yagMetinleri) && /3333/.test(yagM.data.metin), "FCM: yağ sinyalinde litre yok, yalnız kod");
    esit(yagM.android.priority, "high", "FCM: yağ sinyali yüksek öncelik");
    check(fcmCagrilar[0].mesaj.notification !== undefined, "FCM: sıra bildirimleri hibrit kalır");
    esit(fcmCagrilar[2].mesaj.data.sira_token, tFc, "FCM: yağ haberi sıra sayfasını açar");
    esit(await esikF(fcmC), 7, "FCM: yağ hazır biti işaretlenir");
    await db.prepare("UPDATE sira SET yag_kg = 85 WHERE id = 9203").run();
    await api.yagBildir(fenv, 9002, 9203, T);
    esit(fcmCagrilar.length, 3, "FCM: yağ düzeltilince ikinci haber gitmez");
    await api.yagBildir(fenv, 9001, 9203, T);
    esit(fcmCagrilar.length, 3, "FCM: başka fabrikanın satırına haber gitmez");

    // Ölü cihaz (UNREGISTERED) → silinir. E (tFe) önünde 1 → yaklaştı denenir, 404 döner.
    await db.prepare("INSERT INTO fcm_abone (yaghane_id, token, fcm, esik_durumu, olusturma) VALUES (9002, ?, ?, 0, ?)").bind(tFe, fcmE, T).run();
    olenFcm = fcmE;
    await api.fcmTetikle(fenv, 9002, T);
    const kalanE = await db.prepare("SELECT COUNT(*) AS n FROM fcm_abone WHERE fcm = ?").bind(fcmE).first();
    esit(kalanE.n, 0, "FCM: UNREGISTERED dönen cihaz silinir");

    // Kayıt ucu: FCM kapalıyken 503.
    const kapali = await handle(new Request(SITE + "/api/sira/" + tFe + "/fcm", { method: "POST", headers: { "Content-Type": "application/json", Origin: SITE, "CF-Connecting-IP": "203.0.113.21" }, body: JSON.stringify({ fcm: fcmC }) }), env, null, T);
    esit(kapali.status, 503, "FCM kapalıyken kayıt 503 KAPALI");

    // Kayıt ucu (FCM açık): geçerli → 201, satır yalnız token'a bağlı.
    const r201 = await handle(new Request(SITE + "/api/sira/" + tFe + "/fcm", { method: "POST", headers: { "Content-Type": "application/json", Origin: SITE, "CF-Connecting-IP": "203.0.113.22" }, body: JSON.stringify({ fcm: "yenicihaz" + "C".repeat(140) }) }), fenv, null, T);
    esit(r201.status, 201, "geçerli FCM kaydı 201");
    const satF = await db.prepare("SELECT token, yaghane_id FROM fcm_abone WHERE token = ? ORDER BY olusturma DESC").bind(tFe).first();
    esit(satF.token, tFe, "FCM kaydı yalnız token'a bağlı");

    // Geçersiz FCM (çok kısa) → 400.
    const r400 = await handle(new Request(SITE + "/api/sira/" + tFe + "/fcm", { method: "POST", headers: { "Content-Type": "application/json", Origin: SITE, "CF-Connecting-IP": "203.0.113.23" }, body: JSON.stringify({ fcm: "kisa" }) }), fenv, null, T);
    esit(r400.status, 400, "geçersiz FCM kaydı 400");

    // Bitmiş sıraya kayıt → 409.
    const r409 = await handle(new Request(SITE + "/api/sira/" + tFa + "/fcm", { method: "POST", headers: { "Content-Type": "application/json", Origin: SITE, "CF-Connecting-IP": "203.0.113.24" }, body: JSON.stringify({ fcm: "bitmis" + "D".repeat(140) }) }), fenv, null, T);
    esit(r409.status, 409, "bitmiş sıraya FCM kaydı 409");

    // fcm_abone tablosunda kişisel sütun yok.
    const fk = (await db.prepare("PRAGMA table_info(fcm_abone)").all()).results.map((c) => c.name);
    check(!fk.some((c) => /ad|isim|telefon|kg|kasa|endpoint/.test(c)), "fcm_abone'de kişisel alan yok");
  } finally {
    globalThis.fetch = asilFetch2;
  }
}

// genel
{
  esit((await istek("GET", "/api/yok")).status, 404, "bilinmeyen uç");
  const ayarsiz = await handle(new Request(SITE + "/api/sira/bul", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }), { DB: db }, null, T);
  esit(ayarsiz.status, 503, "GIZLI_TUZ yoksa elle giriş çalışmaz");
  const bozuk = await handle(new Request(SITE + "/api/yaghane/gun", { headers: { Cookie: "zs_oturum=" + "x".repeat(43) } }), { DB: { prepare() { throw new Error("gizli ayrıntı Ayşe"); } } , GIZLI_TUZ: TUZ }, null, T);
  const metin = await bozuk.text();
  check(bozuk.status === 500 && !metin.includes("Ayşe") && !metin.includes("gizli"), "iç hata ayrıntısı cevaba sızmaz");
  const kaynak = ["worker.js", "src/api.mjs", "src/guvenlik.mjs", "src/temizlik.mjs", "src/tahmin.mjs", "src/bildirim.mjs", "src/fcm.mjs"].map((f) => readFileSync(join(dir, f), "utf8")).join("\n");
  check(!/console\.(log|error|warn|info)/.test(kaynak), "sunucu koduna log yazılmaz");
  check(!/telefon/i.test(readFileSync(join(dir, "schema.sql"), "utf8").replace(/--.*$/gm, "")), "şemada telefon sütunu yok");

  // App Links: assetlinks.json Worker'dan application/json olarak sunulur (ofis QR'ı uygulamayı açsın).
  const al = await handle(new Request(SITE + "/.well-known/assetlinks.json"), { DB: db }, null, T);
  esit(al.status, 200, "assetlinks 200");
  check((al.headers.get("content-type") || "").includes("application/json"), "assetlinks application/json");
  const alb = await al.json();
  check(Array.isArray(alb) && alb[0].target.package_name === "com.zeytindefteri.app", "assetlinks paket adı doğru");
  check(alb[0].target.sha256_cert_fingerprints.length >= 1, "assetlinks parmak izi var");
}

// İP9-C: çiftçinin sıra listesi — maske yalnız ŞİFRELİ; liste kod/token/kasa/kg/tam ad vermez.
{
  const g = await girisYap("havuz1", "havuz-sifresi-1");
  const HL = { Cookie: g.cerez, Origin: SITE };
  const MASKE = "1." + "M".repeat(56);
  const acik = await istek("POST", "/api/yaghane/sira", { op_id: op(), ad_sifreli: SIFRELI, ad_maske: "Al* Özd**", kasa: 3, kg: 100 }, HL);
  esit(acik.status, 400, "açık (şifresiz) maske reddedilir");
  const uzun = await istek("POST", "/api/yaghane/sira", { op_id: op(), ad_sifreli: SIFRELI, ad_maske: "1." + "M".repeat(200), kasa: 3, kg: 100 }, HL);
  esit(uzun.status, 400, "boyu aşan maske reddedilir");
  const a = await istek("POST", "/api/yaghane/sira", { op_id: op(), ad_sifreli: SIFRELI, ad_maske: MASKE, kasa: 48, kg: 480 }, HL);
  esit(a.status, 201, "şifreli maskeyle müşteri eklenir");
  const b = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 10, kg: 200 }, HL);
  esit(b.status, 201, "maskesiz müşteri eklenir");
  const kayit = await db.prepare("SELECT ad_maske FROM sira WHERE token = ?").bind(a.body.token).first();
  esit(kayit.ad_maske, MASKE, "sunucuda yalnız şifreli maske durur");

  const l = await istek("GET", "/api/sira/" + a.body.token + "/liste");
  esit(l.status, 200, "liste 200");
  const benim = l.body.liste.find((x) => x.sen);
  check(Boolean(benim) && benim.sira_no === a.body.sira_no, "kendi satırım 'sen' işaretli");
  esit(benim && benim.maske, MASKE, "kendi maskem şifreli gelir");
  const diger = l.body.liste.find((x) => x.sira_no === b.body.sira_no);
  check(Boolean(diger) && diger.maske === null && diger.sen === false, "maskesiz satır: maske null, sen değil");
  check(l.body.liste.every((x) => Object.keys(x).every((k) => ["sira_no", "durum", "saat", "maske", "sen"].includes(k))), "liste satırında yalnız izinli alanlar");
  check(l.body.liste.every((x) => x.durum === "sirada" || x.durum === "isleniyor"), "listede yalnız aktif satırlar");
  check(!l.text.includes(b.body.token) && !l.text.includes(a.body.token), "listede token yok");
  check(!/"(kod|kasa|kg|ad_sifreli|token|id)"/.test(l.text) && !l.text.includes(SIFRELI), "listede kod, kasa, kg, şifreli tam ad yok");
  esit((await istek("GET", "/api/sira/" + "Z".repeat(22) + "/liste")).status, 404, "bilinmeyen token: 404");

  const g2 = await girisYap("havuz2", "havuz-sifresi-2");
  const c = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 5, kg: 300 }, { Cookie: g2.cerez, Origin: SITE });
  esit(c.status, 201, "ikinci fabrikaya müşteri");
  const l2 = await istek("GET", "/api/sira/" + c.body.token + "/liste");
  check(l2.body.liste.every((x) => x.maske !== MASKE) && l2.body.liste.length === 1, "başka fabrikanın çiftçisi bu fabrikanın listesini görmez");

  // Göç (goc-liste.sql) canlıda henüz yoksa: ekleme ve liste bozulmaz, maske sessizce atlanır.
  const asil = env.DB;
  const hatali = {
    bind() {
      return hatali;
    },
    async run() {
      throw new Error("D1_ERROR: table sira has no column named ad_maske");
    },
    async all() {
      throw new Error("D1_ERROR: no such column: ad_maske");
    },
    async first() {
      throw new Error("D1_ERROR: no such column: ad_maske");
    },
  };
  env.DB = new Proxy(asil, {
    get(t, k) {
      if (k === "prepare") {
        return (sql) => (sql.includes("ad_maske") ? hatali : t.prepare(sql));
      }
      const v = t[k];
      return typeof v === "function" ? v.bind(t) : v;
    },
  });
  const gocsuz = await istek("POST", "/api/yaghane/sira", { op_id: op(), ad_sifreli: SIFRELI, ad_maske: MASKE, kasa: 7, kg: 150 }, HL);
  esit(gocsuz.status, 201, "göç yokken maskeli ekleme yine çalışır");
  const lg = await istek("GET", "/api/sira/" + gocsuz.body.token + "/liste");
  check(lg.status === 200 && lg.body.liste.every((x) => x.maske === null), "göç yokken liste maskesiz döner");
  await temizle(env.DB, simdi);
  env.DB = asil;

  // 24 saat: şifreli maske de silinir.
  await temizle(db, simdi + 25 * 3600 * 1000);
  const sonra = await db.prepare("SELECT ad_maske FROM sira WHERE token = ?").bind(a.body.token).first();
  esit(sonra && sonra.ad_maske, null, "şifreli maske 24 saat sonra silinir");
}

// İP9-D: eski (maskesiz) aktif satırın liste maskesini panel sonradan yazar.
{
  const g = await girisYap("havuz1", "havuz-sifresi-1");
  const HM = { Cookie: g.cerez, Origin: SITE };
  const MASKE = "1." + "K".repeat(56);
  const eski = await istek("POST", "/api/yaghane/sira", { op_id: op(), ad_sifreli: SIFRELI, kasa: 4, kg: 120 }, HM);
  esit(eski.status, 201, "maskesiz eski müşteri");
  const panel = await istek("GET", "/api/yaghane/gun", undefined, HM);
  const satir = panel.body.sira.find((x) => x.token === eski.body.token);
  esit(satir && satir.maske_var, false, "panel maskenin eksik olduğunu görür");
  check(!("ad_maske" in satir), "panele maskenin kendisi gitmez");
  const acik = await istek("PUT", "/api/yaghane/sira/" + eski.body.id + "/maske", { ad_maske: "Al* Özd**" }, HM);
  esit(acik.status, 400, "açık maske yazılamaz");
  const yaz = await istek("PUT", "/api/yaghane/sira/" + eski.body.id + "/maske", { ad_maske: MASKE }, HM);
  esit(yaz.status, 200, "şifreli maske yazılır");
  esit(yaz.body.yazildi, true, "yazıldı");
  const tekrar = await istek("PUT", "/api/yaghane/sira/" + eski.body.id + "/maske", { ad_maske: "1." + "Z".repeat(56) }, HM);
  esit(tekrar.body.yazildi, false, "var olan maskenin üstüne yazılmaz");
  const kayit = await db.prepare("SELECT ad_maske FROM sira WHERE id = ?").bind(eski.body.id).first();
  esit(kayit.ad_maske, MASKE, "ilk maske duruyor");
  const l = await istek("GET", "/api/sira/" + eski.body.token + "/liste");
  esit(l.body.liste.find((x) => x.sen).maske, MASKE, "çiftçi listesinde artık maske var");
  const g2 = await girisYap("havuz2", "havuz-sifresi-2");
  const bas = await istek("POST", "/api/yaghane/sira", { op_id: op(), ad_sifreli: SIFRELI, kasa: 2, kg: 80 }, HM);
  const yabanci = await istek("PUT", "/api/yaghane/sira/" + bas.body.id + "/maske", { ad_maske: MASKE }, { Cookie: g2.cerez, Origin: SITE });
  esit(yabanci.body.yazildi, false, "başka fabrika bu fabrikanın satırına yazamaz");
  const oturumsuz = await istek("PUT", "/api/yaghane/sira/" + bas.body.id + "/maske", { ad_maske: MASKE }, { Origin: SITE });
  esit(oturumsuz.status, 401, "oturumsuz yazılamaz");
  const kotuKaynak = await istek("PUT", "/api/yaghane/sira/" + bas.body.id + "/maske", { ad_maske: MASKE }, { Cookie: g.cerez, Origin: "https://kotu.example" });
  esit(kotuKaynak.status, 403, "başka siteden istek reddedilir");
  await istek("POST", "/api/yaghane/sira/" + bas.body.id + "/iptal", { op_id: op(), beklenen: "sirada" }, HM);
  const iptalde = await istek("PUT", "/api/yaghane/sira/" + bas.body.id + "/maske", { ad_maske: MASKE }, HM);
  esit(iptalde.body.yazildi, false, "aktif olmayan satıra yazılmaz");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " Yağhane sırası sunucusu");
process.exit(bad ? 1 : 0);
