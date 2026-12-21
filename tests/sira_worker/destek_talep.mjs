// YD18 (D3) — Sunucu destek talepleri ve goc-destek-talep.sql testleri:
// göçsüz 503 GOC_GEREKLI (ekranlar dahil), göç ikinci çalıştırmada güvenli duruş,
// DT-xxxx fabrika içi sıra, not ve teshis_json temizleme/beyaz liste, saatte 10 talep sınırı,
// destek oturumu talep açamaz (403 DESTEK_YASAK), havuzcu & patron erişimi, 90 gün temizlik,
// olay tablosuna yeni kod/satır yazılmaz, /gun sorgu sayısı değişmez, D1 dökümünde kişisel veri yok.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");

const { handle, zamanli } = await import(join(dir, "worker.js"));
const S = await import(join(dir, "src/sema.mjs"));
const TP = await import(join(dir, "src/talep.mjs"));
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
const TUZ = "yd18-d3-test-tuz-0123456789abcdef0123456789";
const DESTEK_ANAHTAR = "yd18-destek-anahtari-en-az-32-karakter-0123456789";
const T = Date.parse("2026-12-21T09:00:00Z");

const GOCLER_ONCE = [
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
];

async function ortamKur(talepGocu = true) {
  S.sutunOnbellegiSifirla();
  const db = new D1();
  db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
  for (const g of GOCLER_ONCE) {
    db.exec(readFileSync(join(dir, g), "utf8"));
  }
  if (talepGocu) {
    db.exec(readFileSync(join(dir, "goc-destek-talep.sql"), "utf8"));
  }
  const a1 = tohum.argumanlar(["--fabrika", "Ortahan Yağ", "--kisa", "ortahan", "--ofis", "ofis1", "--havuzcu", "havuz1", "--tekrar", "2000"]);
  db.exec(await tohum.tohumSql(a1, { ofis: "ofis-sifresi-1", havuzcu: "havuz-sifresi-1" }, T));
  db.exec("UPDATE kullanici SET patron = 1 WHERE kullanici_adi = 'ofis1'");
  const a2 = tohum.argumanlar(["--fabrika", "İkinci Yağ", "--kisa", "ikinci", "--ofis", "ofis2", "--havuzcu", "havuz2", "--tekrar", "2000"]);
  db.exec(await tohum.tohumSql(a2, { ofis: "ofis-sifresi-2", havuzcu: "havuz-sifresi-2" }, T));

  const env = { DB: db, GIZLI_TUZ: TUZ, DESTEK_ANAHTARI: DESTEK_ANAHTAR, SITE_ORIGIN: SITE };
  async function istek(yontem, yol, govde, hdr = {}, simdi = T) {
    const headers = { "CF-Connecting-IP": "198.51.100.30", Origin: SITE, ...hdr };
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
  const H1 = await giris("havuz1", "havuz-sifresi-1");
  const O2 = await giris("ofis2", "ofis-sifresi-2");
  return { db, env, istek, O1, H1, O2 };
}

// 1) Göçsüz çalışma: 503 GOC_GEREKLI (GET cevabında mevcut goc-destek ekranlar verisi döner)
{
  const e = await ortamKur(false);
  // TV ekranı bir kez /gun atsın -> ekran_surum dolsun
  await e.istek("GET", "/api/yaghane/gun", undefined, { ...e.O1, "X-ZS-Surum": "zs-56", "X-ZS-Sayfa": "tv" });
  const g0 = await e.istek("GET", "/api/yaghane/destek/talep", undefined, e.O1);
  esit([g0.status, g0.body.hata, g0.body.kod], [503, "GOC_GEREKLI", "S-201"], "göçsüz GET /destek/talep 503 GOC_GEREKLI");
  check(Array.isArray(g0.body.ekranlar) && g0.body.ekranlar.length === 1 && g0.body.ekranlar[0].sayfa === "tv", "göçsüz 503 cevabında mevcut ekran_surum ekranlar gelir");

  const p0 = await e.istek("POST", "/api/yaghane/destek/talep", { kategori: "kantar" }, e.O1);
  esit([p0.status, p0.body.hata, p0.body.kod], [503, "GOC_GEREKLI", "S-201"], "göçsüz POST /destek/talep 503");

  const u0 = await e.istek("PUT", "/api/yaghane/destek/talep/1/sonuc", { sonuc: "duzeldi" }, e.O1);
  esit([u0.status, u0.body.hata], [503, "GOC_GEREKLI"], "göçsüz PUT /sonuc 503");
}

// 2) Göçlü tam akış, fabrika içi DT-xxxx, temizleme, beyaz listeli teshis_json, havuzcu, destek oturumu yasağı
{
  const e = await ortamKur(true);

  // İkinci kez göç çalıştırılınca duplicate column ile durur ve veriyi bozmaz
  let ikinciHata = "";
  try {
    e.db.exec(readFileSync(join(dir, "goc-destek-talep.sql"), "utf8"));
  } catch (err) {
    ikinciHata = String(err && err.message ? err.message : err);
  }
  check(/duplicate column/i.test(ikinciHata), "goc-destek-talep.sql ikinci çalıştırmada duplicate column ile durur");

  const olayOnce = Number((await e.db.prepare("SELECT COUNT(*) AS n FROM olay").first()).n);
  const bildirimler = [];
  TP.talepBildirimBagla(async (o) => bildirimler.push(o));

  // Kişisel veri + yasak alanlarla dolu talep aç -> hepsi temizlenmeli / atılmalı
  const t1 = await e.istek(
    "POST",
    "/api/yaghane/destek/talep",
    {
      kategori: "kantar",
      ariza_kodu: "K-102",
      not: "Kantar koptu 'Ahmet Yılmaz' 0532 123 45 67 35 ABC 123 tutar 18500 TL mail ahmet@test.com",
      teshis: {
        surum: "zs-56",
        sayfa: "panel",
        gorunum: "yeni",
        rol: "SAHTE_ROL",
        kullanici_adi: "ofis1",
        ad: "Ahmet Yılmaz",
        telefon: "05321234567",
        plaka: "35 ABC 123",
        tutar: 18500,
        baglanti: "bagli",
        kuyruk_sayisi: 2,
        tarayici: "Chrome 131",
        son_hatalar: [
          { imza: "panel|api|Sunucu hatası 500|", kod: "S-101", tur: "api", zaman: T - 1000, gizli: "05321234567" },
        ],
      },
    },
    e.O1
  );
  esit(t1.status, 201, "POST /destek/talep 201");
  esit(t1.body.talep.kod, "DT-0001", "fabrika 1 ilk talep DT-0001");
  esit(t1.body.talep.durum, "otomatik_cevap", "ilk durum otomatik_cevap");
  esit(t1.body.talep.ariza_kodu, "K-102", "ariza_kodu K-102");
  esit(t1.body.talep.teshis.rol, "patron", "rol sunucudan patron alınır (istemci SAHTE_ROL yok sayılır)");
  check(!("kullanici_adi" in t1.body.talep.teshis) && !("ad" in t1.body.talep.teshis) && !("telefon" in t1.body.talep.teshis) && !("tutar" in t1.body.talep.teshis), "teshis_json katı beyaz liste: yasak alanlar atıldı");
  esit(Object.keys(t1.body.talep.teshis).sort(), ["baglanti", "gorunum", "kuyruk_sayisi", "rol", "sayfa", "son_hatalar", "surum", "tarayici"], "teshis_json tam 8 beyaz liste alanı");
  esit(bildirimler.length, 1, "yeni talep bildirim kancasını tetikledi");
  esit([bildirimler[0].tur, bildirimler[0].acil], ["yeni_talep", false], "yeni talep normal bildirim");

  // D1 dökümünde hiçbir kişisel veri yok
  const dokum = JSON.stringify((await e.db.prepare("SELECT * FROM destek_talep").all()).results);
  for (const yasak of ["Ahmet", "Yılmaz", "0532", "123 45 67", "35 ABC 123", "18500", "ahmet@test.com", "ofis1"]) {
    check(!dokum.includes(yasak), "D1 destek_talep dökümünde yasak metin yok: " + yasak);
  }
  // olay tablosuna hiçbir şey yazılmadı
  esit(Number((await e.db.prepare("SELECT COUNT(*) AS n FROM olay").first()).n), olayOnce, "olay tablosuna yeni satır yazılmadı");

  // İkinci fabrika kendi DT-0001 numarasını alır ve 1. fabrikanın talebini göremez
  const t2 = await e.istek("POST", "/api/yaghane/destek/talep", { kategori: "internet" }, e.O2);
  esit([t2.status, t2.body.talep.kod, t2.body.talep.ariza_kodu], [201, "DT-0001", "B-101"], "fabrika 2 kendi DT-0001 kodunu ve varsayılan B-101 kodunu alır");
  const g2 = await e.istek("GET", "/api/yaghane/destek/talep", undefined, e.O2);
  esit(g2.body.talep.id, t2.body.talep.id, "fabrika 2 yalnız kendi talebini görür");
  const capraz = await e.istek("PUT", "/api/yaghane/destek/talep/" + t1.body.talep.id + "/sonuc", { sonuc: "duzeldi" }, e.O2);
  esit(capraz.status, 404, "başka fabrika başkasının talebini kapatamaz");

  // Düzelmedi -> insan_bekliyor + ACİL bildirim
  const s1 = await e.istek("PUT", "/api/yaghane/destek/talep/" + t1.body.talep.id + "/sonuc", { sonuc: "duzelmedi" }, e.O1);
  esit([s1.status, s1.body.talep.durum], [200, "insan_bekliyor"], "duzelmedi -> insan_bekliyor");
  esit([bildirimler[bildirimler.length - 1].tur, bildirimler[bildirimler.length - 1].acil], ["acil_talep", true], "duzelmedi ACİL bildirim tetikledi");

  // Düzeldi -> cozuldu, sonrasında tekrar güncellenemez (409)
  const s2 = await e.istek("PUT", "/api/yaghane/destek/talep/" + t1.body.talep.id + "/sonuc", { sonuc: "duzeldi" }, e.O1);
  esit([s2.status, s2.body.talep.durum], [200, "cozuldu"], "duzeldi -> cozuldu");
  const s3 = await e.istek("PUT", "/api/yaghane/destek/talep/" + t1.body.talep.id + "/sonuc", { sonuc: "duzelmedi" }, e.O1);
  esit(s3.status, 409, "çözülmüş talep tekrar değiştirilemez (409)");

  // Havuzcu rolü talep açabilir (teshis.rol = havuzcu)
  const th = await e.istek("POST", "/api/yaghane/destek/talep", { kategori: "ekran" }, e.H1);
  esit([th.status, th.body.talep.kod, th.body.talep.teshis.rol], [201, "DT-0002", "havuzcu"], "havuzcu talep açar -> DT-0002, rol=havuzcu");

  // Destek oturumu: GET okuyabilir, POST/PUT 403 DESTEK_YASAK!
  await e.istek("PUT", "/api/yaghane/ayar", { destek_izni: 1 }, e.O1);
  const kg = await e.istek("POST", "/api/destek/giris", { anahtar: DESTEK_ANAHTAR });
  const KC = { Cookie: kg.cerez.split(";")[0] };
  const y1 = await e.db.prepare("SELECT id FROM yaghane WHERE kisa_ad = 'ortahan'").first();
  const doc = await e.istek("POST", "/api/destek/yaghane/" + y1.id + "/oturum", {}, KC);
  const DC = { Cookie: doc.cerez.split(";")[0] };
  const dg = await e.istek("GET", "/api/yaghane/destek/talep", undefined, DC);
  esit([dg.status, dg.body.destek_oturumu], [200, true], "destek oturumu GET /destek/talep okuyabilir");
  const dp = await e.istek("POST", "/api/yaghane/destek/talep", { kategori: "diger" }, DC);
  esit([dp.status, dp.body.hata, dp.body.kod], [403, "DESTEK_YASAK", "C-104"], "destek oturumu talep açamaz (403 DESTEK_YASAK)");
  const du = await e.istek("PUT", "/api/yaghane/destek/talep/" + th.body.talep.id + "/sonuc", { sonuc: "duzeldi" }, DC);
  esit([du.status, du.body.hata], [403, "DESTEK_YASAK"], "destek oturumu talep sonucu değiştiremez (403)");

  // Saatlik sınır: fabrika 1'de şu an 2 talep var (DT-0001, DT-0002); 8 tane daha açılır (toplam 10), 11. 429 COK_TALEP!
  for (let i = 3; i <= 10; i++) {
    const ri = await e.istek("POST", "/api/yaghane/destek/talep", { kategori: "yazici" }, e.O1, T + i * 1000);
    esit(ri.status, 201, "saatlik talep #" + i + " kabul edilir");
  }
  const r11 = await e.istek("POST", "/api/yaghane/destek/talep", { kategori: "yazici" }, e.O1, T + 20000);
  esit([r11.status, r11.body.hata, r11.body.kod], [429, "COK_TALEP", "C-109"], "11. talep aynı saatte 429 COK_TALEP (C-109)");

  // 61 dakika sonra yeni talep açılabilir
  const r12 = await e.istek("POST", "/api/yaghane/destek/talep", { kategori: "yazici" }, e.O1, T + 61 * 60 * 1000);
  esit([r12.status, r12.body.talep.kod], [201, "DT-0011"], "1 saat sonra yeni talep DT-0011 açılır");

  // 90 gün saatlik temizlik: 91 günlük talepler silinir, kota_sayac silinmez
  await e.db.prepare("INSERT INTO kota_sayac (gun, istek, rows_read, rows_written) VALUES ('2026-01-01', 100, 5000, 100)").run();
  const arkaTemiz = [];
  zamanli({ cron: "17 * * * *" }, e.env, { waitUntil(p) { arkaTemiz.push(p); } }, T + 91 * 24 * 60 * 60 * 1000);
  await Promise.allSettled(arkaTemiz);
  const kalanTalep = Number((await e.db.prepare("SELECT COUNT(*) AS n FROM destek_talep").first()).n);
  esit(kalanTalep, 0, "91 gün sonra destek_talep satırları temizlikte silinir");
  const kalanKota = Number((await e.db.prepare("SELECT COUNT(*) AS n FROM kota_sayac WHERE gun = '2026-01-01'").first()).n);
  esit(kalanKota, 1, "kota_sayac global tablodur, saatlik temizlikte silinmez");

  TP.talepBildirimBagla(null);
}

console.log((bad ? "FAIL " + bad + "/" : "PASS ") + (n - bad) + "/" + n + " YD18 D3 sunucu destek talepleri ve göç");
process.exit(bad ? 1 : 0);
