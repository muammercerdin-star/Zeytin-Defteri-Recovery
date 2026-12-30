// YD16 sunucu testleri: goc-dolum.sql göçü (olay 28 → 30 kod, satır/kimlik koruması),
// sira_dolum kırılım doğrulama ve sunucu fark_lt hesabı, 10 dk dolum düzeltme (kişisel/ortak/ofis),
// litreli SIKIM_BITTI SMS (2 sayfa sınırı, köprü modu, düzenlemede yeni litre, tekrar SMS yok),
// dolum cihazına fiyat/ücret alanlarının hiç gitmemesi, yetki tablosu ve D1 gizlilik dökümü.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const { handle } = await import(join(dir, "worker.js"));
const S = await import(join(dir, "src/sema.mjs"));
const DL = await import(join(dir, "src/dolum.mjs"));
const SM = await import(join(dir, "src/sms.mjs"));
const { temizle } = await import(join(dir, "src/temizlik.mjs"));
const A = await import(join(root, "web/sira/yaghane/js/anahtar.js"));
const CR = await import(join(root, "web/sira/yaghane/js/cari.js"));
const E = await import(join(root, "web/sira/yaghane/js/eslesme.js"));
const KH = await import(join(root, "web/sira/yaghane/js/kasaHesap.js"));
const SH = await import(join(root, "web/sira/yaghane/js/smsHesap.js"));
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
const TUZ = "yd16-test-gizli-tuz-0123456789abcdef0123456789";
const DESTEK_ANAHTAR = "yd16-test-destek-anahtari-en-az-32-krk-999";
const DAKIKA = 60 * 1000;
const GUN = 24 * 60 * DAKIKA;
const T = Date.parse("2026-12-14T09:00:00Z"); // 12:00 Türkiye
let simdi = T;
let env = null;
let opSayac = 0;
function op() {
  opSayac++;
  return "op-yd16-" + String(opSayac).padStart(4, "0");
}

const TUM_GOCLER = [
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
];

async function yeniDb(gocler) {
  S.sutunOnbellegiSifirla();
  const db = new D1();
  db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
  for (const g of gocler) {
    db.exec(readFileSync(join(dir, g), "utf8"));
  }
  const a1 = tohum.argumanlar([
    "--fabrika",
    "Ege Zeytin Yağhanesi",
    "--kisa",
    "egeyag",
    "--ofis",
    "ofis1",
    "--havuzcu",
    "havuz1",
    "--tekrar",
    "2000",
  ]);
  db.exec(await tohum.tohumSql(a1, { ofis: "ofis-sifresi-1", havuzcu: "havuz-sifresi-1" }, T));
  db.exec("UPDATE kullanici SET patron = 1 WHERE kullanici_adi = 'ofis1'");
  return db;
}

async function istek(yontem, yol, govde, B) {
  const headers = { "CF-Connecting-IP": "198.51.100.16", Origin: SITE, ...(B || {}) };
  const init = { method: yontem, headers };
  if (govde !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(govde);
  }
  const arka = [];
  const res = await handle(new Request(SITE + yol, init), env, { waitUntil(p) { arka.push(p); } }, simdi);
  const text = await res.text();
  if (arka.length > 0) {
    await Promise.allSettled(arka);
  }
  const cerez = res.headers.get("set-cookie") || "";
  return { status: res.status, body: text ? JSON.parse(text) : null, cerez };
}

async function giris(ad, sifre) {
  const r = await istek("POST", "/api/yaghane/giris", { kullanici_adi: ad, sifre });
  return { Cookie: r.cerez.split(";")[0] };
}

async function cihazEkleVeEsle(patronB, rol, ad, sir) {
  const patronCift = await E.ecdhAnahtarUret();
  const cihazCift = await E.ecdhAnahtarUret();
  const gizliParca = E.yeniGizliParca();
  const dav = await istek(
    "POST",
    "/api/yaghane/cihazlar/davet",
    { ad, rol, patron_acik_anahtar: patronCift.acik },
    patronB
  );
  check(dav.status === 201, "davet açıldı (" + ad + "): " + dav.status);
  const id = dav.body.id;
  const es = await istek("POST", "/api/kur/esles", {
    belirtec: dav.body.belirtec,
    cihaz_acik_anahtar: cihazCift.acik,
  });
  check(es.status === 200, "cihaz eşleşme istedi (" + ad + "): " + es.status);
  const onaylaGovde = { patron_acik_anahtar: patronCift.acik };
  if (dav.body.anahtarli) {
    onaylaGovde.sifreli_anahtar = await E.anahtarPaketle(patronCift.gizli, cihazCift.acik, sir, {
      gizliParca,
      kisaAd: "egeyag",
      davetId: id,
      patronAcik: patronCift.acik,
    });
  }
  const onay = await istek("POST", "/api/yaghane/cihazlar/davet/" + id + "/onayla", onaylaGovde, patronB);
  check(onay.status === 200, "patron eşleşmeyi onayladı (" + ad + "): " + onay.status);
  const tamam = await istek("POST", "/api/kur/tamamla", {
    belirtec: dav.body.belirtec,
    eslesme_jetonu: es.body.eslesme_jetonu,
    kalici_depolama: true,
    surum: "zs-50",
  });
  check(tamam.status === 200 && tamam.cerez.includes("zs_oturum="), "cihaz oturumu açıldı (" + ad + ")");
  return { id: tamam.body.cihaz_id, cerez: { Cookie: tamam.cerez.split(";")[0] } };
}

function anahtarlardaYasakVarMi(nesne, desen) {
  const bulunan = [];
  const gez = (x, yol) => {
    if (!x || typeof x !== "object") {
      return;
    }
    if (Array.isArray(x)) {
      x.forEach((v, i) => gez(v, yol + "[" + i + "]"));
      return;
    }
    for (const [k, v] of Object.entries(x)) {
      const p = yol ? yol + "." + k : k;
      if (desen.test(k)) {
        bulunan.push(p);
      }
      gez(v, p);
    }
  };
  gez(nesne, "");
  return bulunan;
}

// ================================================================ 1) saf dolum & SMS fonksiyonları
{
  class TestHata extends Error {
    constructor(status, kod, mesaj) {
      super(mesaj);
      this.status = status;
      this.kod = kod;
    }
  }
  const dene = (dolum, yag) => {
    try {
      return { ok: true, dolum: DL.dolumOku({ dolum }, yag, 55, TestHata) };
    } catch (e) {
      return { ok: false, status: e.status, kod: e.kod };
    }
  };
  esit(DL.dolumEsigi(100), 2, "eşik 100 lt → 2 lt");
  check(Math.abs(DL.dolumEsigi(280) - 2.8) < 1e-9, "eşik 280 lt → 2.8 lt");
  esit(DL.dolumEsigi(500), 5, "eşik 500 lt → 5 lt");

  // Birebir tutan kırılım
  const ok1 = dene(
    { tank_lt: 280, bidon_lt: 55, dolu_adet: 4, yarim_lt: 28, teneke16_adet: 2, bidon5_adet: 0, fark_lt: 999 },
    280
  );
  check(ok1.ok && ok1.dolum.fark_lt === 0 && ok1.dolum.fark_onaylandi === 0, "sunucu fark_lt=0 hesaplar (sahte 999 yok sayılır)");

  // Eşik aşımı: onaysız ret, onaylı kabul
  const red1 = dene({ tank_lt: 280, bidon_lt: 55, dolu_adet: 4, yarim_lt: 28, teneke16_adet: 0, bidon5_adet: 0 }, 280);
  esit([red1.ok, red1.kod], [false, "FARK_ONAY_GEREKLI"], "32 lt fark onaysız FARK_ONAY_GEREKLI");
  const ok2 = dene(
    { tank_lt: 280, bidon_lt: 55, dolu_adet: 4, yarim_lt: 28, teneke16_adet: 0, bidon5_adet: 0, fark_onaylandi: 1 },
    280
  );
  check(ok2.ok && ok2.dolum.fark_lt === 32 && ok2.dolum.fark_onaylandi === 1, "32 lt fark onaylı kabul");

  // Hepsi 0 → kırılım yok, fark = 0
  const sifir = dene({ tank_lt: 140, bidon_lt: 55, dolu_adet: 0, yarim_lt: 0, teneke16_adet: 0, bidon5_adet: 0 }, 140);
  check(sifir.ok && sifir.dolum.fark_lt === 0, "hepsi 0 kırılımda fark_lt=0 ve uyarı yok");

  // Sınır hataları
  for (const [ad, g, yag] of [
    ["tank != yag_kg", { tank_lt: 200, dolu_adet: 1 }, 280],
    ["dolu_adet negatif", { tank_lt: 100, dolu_adet: -1 }, 100],
    ["dolu_adet > 200", { tank_lt: 100, dolu_adet: 201 }, 100],
    ["yarim_lt > 1000", { tank_lt: 100, yarim_lt: 1001 }, 100],
    ["teneke16 > 200", { tank_lt: 100, teneke16_adet: 201 }, 100],
    ["bidon5 > 200", { tank_lt: 100, bidon5_adet: 201 }, 100],
    ["bidon_lt > 250", { tank_lt: 100, bidon_lt: 251 }, 100],
    ["yesil_fabrika negatif", { tank_lt: 110, dolu_adet: 2, yesil_fabrika_adet: -1 }, 110],
    ["yesil_fabrika > 200", { tank_lt: 110, dolu_adet: 2, yesil_fabrika_adet: 201 }, 110],
    ["yesil_fabrika ondalıklı", { tank_lt: 110, dolu_adet: 2, yesil_fabrika_adet: 1.5 }, 110],
    ["yesil_fabrika > dolu + yarım (6+1=7 < 8)", { tank_lt: 385, dolu_adet: 6, yarim_lt: 55, yesil_fabrika_adet: 8 }, 385],
    ["yesil_fabrika > dolu (yarım yok: 6 < 7)", { tank_lt: 330, dolu_adet: 6, yarim_lt: 0, yesil_fabrika_adet: 7 }, 330],
    ["yesil_fabrika > 0 ama yeşil kap 0 (yalnız teneke)", { tank_lt: 32, dolu_adet: 0, yarim_lt: 0, teneke16_adet: 2, yesil_fabrika_adet: 1 }, 32],
  ]) {
    const r = dene(g, yag);
    esit([r.ok, r.kod], [false, "GECERSIZ_ISTEK"], "geçersiz kırılım: " + ad);
  }

  // YD16.1: yesil_fabrika_adet geçerli sınırlar ve kırılım/fark değişmezliği (6 dolu + 55 yarım = 385 lt)
  const yesilOk1 = dene(
    { tank_lt: 385, bidon_lt: 55, dolu_adet: 6, yarim_lt: 55, teneke16_adet: 0, bidon5_adet: 0, yesil_fabrika_adet: 1 },
    385
  );
  check(
    yesilOk1.ok && yesilOk1.dolum.fark_lt === 0 && yesilOk1.dolum.yesil_fabrika_adet === 1,
    "YD16.1: 6×55 + 55 yarım = 385 lt ve 1 yeşil fabrika bidonunda fark_lt=0 (kırılım toplamı değişmez)"
  );
  const yesilSinir = dene(
    { tank_lt: 385, bidon_lt: 55, dolu_adet: 6, yarim_lt: 55, yesil_fabrika_adet: 7 },
    385
  );
  check(
    yesilSinir.ok && yesilSinir.dolum.yesil_fabrika_adet === 7 && yesilSinir.dolum.fark_lt === 0,
    "YD16.1: yesil_fabrika_adet tam üst sınırda (6+1=7) kabul ve fark_lt=0"
  );
  // Göç2 yokken (goc2: false) yesil_fabrika_adet sessizce yok sayılır
  const goc2Yok = DL.dolumOku(
    { dolum: { tank_lt: 385, dolu_adet: 6, yarim_lt: 55, yesil_fabrika_adet: 99 } },
    385,
    55,
    TestHata,
    { goc2: false }
  );
  check(goc2Yok.yesil_fabrika_adet === undefined && goc2Yok.fark_lt === 0, "goc2=false iken yesil_fabrika_adet yok sayılır");
  // YD16.1 fiyat temizleyici (dolumCevabindanFiyatSil): bidon_yesil_kurus silinir, bidon_yesil_var kalır
  const temiz = DL.dolumCevabindanFiyatSil({
    ayar: {
      teneke16_kurus: 10000,
      bidon5_kurus: 4000,
      bidon_yesil_kurus: 25000,
      ucret_kg: 5.5,
      dolum: { teneke16_var: true, bidon5_var: true, bidon_yesil_var: true },
    },
    sira: [{ id: 1, ucret_kg: 5.5 }],
  });
  check(
    !("bidon_yesil_kurus" in temiz.ayar) &&
      !("teneke16_kurus" in temiz.ayar) &&
      !("bidon5_kurus" in temiz.ayar) &&
      !("ucret_kg" in temiz.ayar) &&
      temiz.ayar.dolum.bidon_yesil_var === true,
    "dolumCevabindanFiyatSil bidon_yesil_kurus'u siler, bidon_yesil_var bayrağını korur"
  );

  // Litreli SMS ve smsSayfaSayisi <= 2 sınırı
  const envOrnek = { SITE_ORIGIN: SITE };
  const yKabul = { ad: "Ege Zeytin Yağhanesi", kabul_acik: 1, istasyon_acik: 1, sms_esik_kisi: 2, sms_kayit_acik: 1, gun_baslangic: "05:00" };
  const kisaSms = SM.sablonMetni(envOrnek, yKabul, { kod: "4821", kg: 1400, yag_kg: 280 }, "SIKIM_BITTI", 0, { ad: "Fatma Demir", simdi: T });
  esit(
    kisaSms,
    "Ege Zeytin Yağhanesi: Sayın Fatma Demir, 1.400 kg zeytininizden 280 lt yağ çıktı. Ofise geçebilirsiniz. Kod 4821.",
    "litreli SIKIM_BITTI SMS metni"
  );
  check(SM.smsSayfaSayisi(kisaSms).sayfa <= 2, "normal litreli SMS <= 2 sayfa");

  // Çok uzun Türkçe karakterli (ş/ğ/İ) ad: smsSayfaSayisi ile <= 2 sayfaya kısaltılır
  const uzunAd = "Şükriye Çağlayan Öğütçüoğlu ".repeat(10).trim();
  const uzunSms = SM.sablonMetni(
    envOrnek,
    { ...yKabul, ad: "Çok Uzun Örnek Zeytin Yağhanesi" },
    { kod: "4821", kg: 2450, yag_kg: 490 },
    "SIKIM_BITTI",
    0,
    { ad: uzunAd, simdi: T }
  );
  check(SM.smsSayfaSayisi(uzunSms).sayfa <= 2, "uzun Türkçe adla litreli SMS <= 2 sayfa (sayfa=" + SM.smsSayfaSayisi(uzunSms).sayfa + ")");
  check(uzunSms.includes("2.450 kg") && uzunSms.includes("490 lt") && uzunSms.includes("Kod 4821."), "uzun ad kısalırken kg, lt ve kod korunur");

  // Köprü modu: hitap yok (satirGonder kopruModu'nda ad = "" geçer)
  const kopruSms = SM.sablonMetni(envOrnek, yKabul, { kod: "4821", kg: 1400, yag_kg: 280 }, "SIKIM_BITTI", 0, { ad: "", simdi: T });
  check(!kopruSms.includes("Fatma") && !kopruSms.includes("Sayın"), "köprü modunda hitap yok");
  check(kopruSms.includes("1.400 kg zeytininizden 280 lt yağ çıktı."), "köprü modunda kg ve lt korunur");

  // kabul_acik = 0: eski şablon aynen korunur
  const eskiSms = SM.sablonMetni(
    envOrnek,
    { ...yKabul, kabul_acik: 0, istasyon_acik: 1 },
    { kod: "4821", kg: 1400, yag_kg: 280 },
    "SIKIM_BITTI",
    0,
    { ad: "Fatma Demir", simdi: T }
  );
  esit(eskiSms, "Ege Zeytin Yağhanesi: Yağınız hazır, ofise geçebilirsiniz. Kod 4821.", "kabul_acik=0 eski istasyon metni");
  const oniz = SM.sablonOnizlemeleri(envOrnek, yKabul, T);
  check(oniz.SIKIM_BITTI.includes("Sayın Ahmet Yılmaz,") && oniz.SIKIM_BITTI.includes("280 lt"), "Ayarlar önizlemesinde Sayın Ahmet Yılmaz");
}

// ================================================================ 2) göçsüz veritabanı uyumu
{
  const gocsuzDb = await yeniDb(TUM_GOCLER.slice(0, -1));
  env = { DB: gocsuzDb, GIZLI_TUZ: TUZ, SITE_ORIGIN: SITE };
  check(!(await S.gocDolumVar(gocsuzDb)), "goc-dolum.sql yokken gocDolumVar false");
  const O = await giris("ofis1", "ofis-sifresi-1");
  const gun = await istek("GET", "/api/yaghane/gun", undefined, O);
  esit(gun.body.ayar.dolum.goc, false, "göçsüz /gun ayar.dolum.goc = false");
  const ay = await istek("PUT", "/api/yaghane/ayar", { yesil_bidon_lt: 60 }, O);
  esit([ay.status, ay.body.hata], [503, "GOC_GEREKLI"], "göçsüz PUT /ayar yesil_bidon_lt → 503 GOC_GEREKLI");
  const skt = await istek("PUT", "/api/yaghane/ayar", { skt_ay: 18 }, O);
  esit([skt.status, skt.body.hata], [503, "GOC_GEREKLI"], "göçsüz PUT /ayar skt_ay → 503 GOC_GEREKLI");
  const ybf = await istek("PUT", "/api/yaghane/ayar", { bidon_yesil_kurus: 25000 }, O);
  esit([ybf.status, ybf.body.hata], [503, "GOC_GEREKLI"], "göçsüz PUT /ayar bidon_yesil_kurus → 503 GOC_GEREKLI");
  esit([gun.body.ayar.dolum.goc2, gun.body.ayar.dolum.bidon_yesil_var], [false, false], "göçsüz /gun goc2=false, bidon_yesil_var=false");
  const m = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 10, kg: 500 }, O);
  await istek("POST", "/api/yaghane/sira/" + m.body.id + "/baslat", { op_id: op() }, O);
  const b = await istek(
    "POST",
    "/api/yaghane/sira/" + m.body.id + "/bitti",
    { op_id: op(), yag_kg: 100, dolum: { tank_lt: 100, dolu_adet: 1, yarim_lt: 45 } },
    O
  );
  esit(b.status, 200, "göçsüz bitti + dolum 200 (dolum sessizce yok sayılır)");
  const satir = await gocsuzDb.prepare("SELECT yag_kg FROM sira WHERE id = ?").bind(m.body.id).first();
  esit(Number(satir.yag_kg), 100, "göçsüz bitti yag_kg yazıldı");
}

// ================================================================ 3) goc-dolum.sql göçü (olay 28 → 30 kod, satır/kimlik koruması)
const db = await yeniDb(TUM_GOCLER.slice(0, -1));
await db.prepare("INSERT INTO olay (id, yaghane_id, zaman, kod, islem) VALUES (3, 1, ?, 'IPTAL', 'test')").bind(T - 2000).run();
await db.prepare("INSERT INTO olay (id, yaghane_id, zaman, kod, islem) VALUES (9, 1, ?, 'NOBET_BASLADI', 'qr')").bind(T - 1000).run();
const olayOnceSayi = (await db.prepare("SELECT COUNT(*) AS n FROM olay").first()).n;
const gocSql = readFileSync(join(dir, "goc-dolum.sql"), "utf8");
db.exec(gocSql);
S.sutunOnbellegiSifirla();
const olaySonraSayi = (await db.prepare("SELECT COUNT(*) AS n FROM olay").first()).n;
{
  check(await S.gocDolumVar(db), "goc-dolum.sql sonrası gocDolumVar true");
  esit([olayOnceSayi, olaySonraSayi], [2, 2], "goc-dolum.sql olay satır sayısı korundu (" + olayOnceSayi + " → " + olaySonraSayi + ")");
  const satirlar = (await db.prepare("SELECT id, kod, islem FROM olay ORDER BY id").all()).results;
  esit(satirlar, [{ id: 3, kod: "IPTAL", islem: "test" }, { id: 9, kod: "NOBET_BASLADI", islem: "qr" }], "olay satırları ve kimlikleri birebir korundu");
  const y = await db.prepare("SELECT yesil_bidon_lt, skt_ay FROM yaghane WHERE id = 1").first();
  esit([Number(y.yesil_bidon_lt), Number(y.skt_ay)], [55, 12], "yaghane varsayılanları: yesil_bidon_lt=55, skt_ay=12");
  check(gocSql.includes("goc_dolum_denetim") && gocSql.indexOf("goc_dolum_denetim") < gocSql.indexOf("DROP TABLE olay;"), "satır sayısı bekçisi DROP TABLE olay'dan önce");
  check(/olay_kopya_oncesi/.test(gocSql) && /olay_sonra/.test(gocSql), "göç dosyasında önce/sonra COUNT sorguları var");
  // Yeni olay kodları kabul, bilinmeyen ret
  await db.prepare("INSERT INTO olay (yaghane_id, zaman, kod, yeni) VALUES (1, ?, 'YAG_GIRILDI', 100)").bind(T).run();
  await db.prepare("INSERT INTO olay (yaghane_id, zaman, kod, eski, yeni) VALUES (1, ?, 'YAG_DUZELTILDI', 100, 105)").bind(T).run();
  await db.prepare("DELETE FROM olay WHERE kod IN ('YAG_GIRILDI', 'YAG_DUZELTILDI')").run();
  let checkHata = "";
  try {
    db.exec("INSERT INTO olay (yaghane_id, zaman, kod) VALUES (1, 1, 'GECERSIZ_KOD')");
  } catch (e) {
    checkHata = String(e.message);
  }
  check(/CHECK/i.test(checkHata), "olay CHECK bilinmeyen kodu reddeder");
  let tekrarHata = "";
  try {
    db.exec(gocSql);
  } catch (e) {
    tekrarHata = String(e.message);
  }
  check(/duplicate column/i.test(tekrarHata), "goc-dolum.sql ikinci çalıştırmada ilk ALTER'da durur");
  esit((await db.prepare("SELECT COUNT(*) AS n FROM olay").first()).n, 2, "ikinci çalıştırma olaya dokunmadı");
}

// ================================================================ 3b) goc-dolum-2.sql göç öncesi uyum ve göç doğrulaması (YD16.1)
{
  env = { DB: db, GIZLI_TUZ: TUZ, SITE_ORIGIN: SITE };
  check(!(await S.gocDolum2Var(db)), "goc-dolum-2.sql yokken gocDolum2Var false");
  const P0 = await giris("ofis1", "ofis-sifresi-1");
  const ay2Red = await istek("PUT", "/api/yaghane/ayar", { bidon_yesil_kurus: 25000 }, P0);
  esit([ay2Red.status, ay2Red.body.hata], [503, "GOC_GEREKLI"], "goc-dolum-2 yokken PUT bidon_yesil_kurus → 503 GOC_GEREKLI");
  // goc-dolum var, goc-dolum-2 yokken yesil_fabrika_adet sessizce yok sayılır (YD16 davranışı korunur)
  const mGocsuz2 = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 10, kg: 500 }, P0);
  await istek("POST", "/api/yaghane/sira/" + mGocsuz2.body.id + "/baslat", { op_id: op() }, P0);
  const bGocsuz2 = await istek(
    "POST",
    "/api/yaghane/sira/" + mGocsuz2.body.id + "/bitti",
    { op_id: op(), yag_kg: 110, dolum: { tank_lt: 110, dolu_adet: 2, yesil_fabrika_adet: 99 } },
    P0
  );
  esit(bGocsuz2.status, 200, "goc-dolum-2 yokken yesil_fabrika_adet yok sayılır → 200");
  check(bGocsuz2.body.dolum.yesil_fabrika_adet === undefined, "goc-dolum-2 yokken cevapta yesil_fabrika_adet yok");

  // goc-dolum-2.sql göçünü uygula
  const goc2Sql = readFileSync(join(dir, "goc-dolum-2.sql"), "utf8");
  db.exec(goc2Sql);
  S.sutunOnbellegiSifirla();
  check(await S.gocDolum2Var(db), "goc-dolum-2.sql sonrası gocDolum2Var true");
  const y2 = await db.prepare("SELECT bidon_yesil_kurus FROM yaghane WHERE id = 1").first();
  esit(y2.bidon_yesil_kurus, null, "yaghane.bidon_yesil_kurus varsayılanı NULL");
  const sd2 = await db.prepare("SELECT yesil_fabrika_adet FROM sira_dolum WHERE sira_id = ?").bind(mGocsuz2.body.id).first();
  esit(Number(sd2.yesil_fabrika_adet), 0, "mevcut sira_dolum satırında yesil_fabrika_adet varsayılanı 0");
  // Tekrar çalıştırma ilk ALTER'da duplicate column ile durur
  let tekrar2 = "";
  try {
    db.exec(goc2Sql);
  } catch (e) {
    tekrar2 = String(e.message);
  }
  check(/duplicate column/i.test(tekrar2), "goc-dolum-2.sql ikinci çalıştırmada duplicate column ile durur");
  // CHECK kısıtları
  let chk1 = "";
  try {
    db.exec("UPDATE yaghane SET bidon_yesil_kurus = -1 WHERE id = 1");
  } catch (e) {
    chk1 = String(e.message);
  }
  check(/CHECK/i.test(chk1), "yaghane.bidon_yesil_kurus negatif CHECK reddeder");
  let chk2 = "";
  try {
    db.exec("UPDATE sira_dolum SET yesil_fabrika_adet = 201 WHERE sira_id = " + mGocsuz2.body.id);
  } catch (e) {
    chk2 = String(e.message);
  }
  check(/CHECK/i.test(chk2), "sira_dolum.yesil_fabrika_adet > 200 CHECK reddeder");
  // Test kaydını temizle ki sonraki adımların gün özeti temiz kalsın
  await db.prepare("DELETE FROM sira WHERE id = ?").bind(mGocsuz2.body.id).run();
}

// ================================================================ 4) kurulum: fiyatlar, kabul, SMS, cihazlar, personel
const gonderilenSmsler = [];
const eskiFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const body = init && init.body ? JSON.parse(String(init.body)) : {};
  gonderilenSmsler.push({ url: String(url), body });
  return { ok: true, status: 200, text: async () => "ok" };
};

env = {
  DB: db,
  GIZLI_TUZ: TUZ,
  SITE_ORIGIN: SITE,
  DESTEK_ANAHTARI: DESTEK_ANAHTAR,
  SMS_WEBHOOK_URL: "https://sms.ornek.invalid/gonder",
};

const P = await giris("ofis1", "ofis-sifresi-1");
const H = await giris("havuz1", "havuz-sifresi-1");
await istek("POST", "/api/yaghane/kullanicilar", { kullanici_adi: "ofis2", sifre: "ofis-sifresi-2", rol: "ofis" }, P);
const O2 = await giris("ofis2", "ofis-sifresi-2");

const sir = Uint8Array.from({ length: 20 }, (_, i) => i + 11);
const adAnahtar = await A.adAnahtari(sir, "egeyag");
const veriAnahtar = await A.veriAnahtari(sir, "egeyag");
const personelAnahtar = await A.personelAnahtari(sir, "egeyag");
const izDeger = await A.iz(sir, "egeyag");
await istek("PUT", "/api/yaghane/anahtar", { iz: izDeger }, P);
await istek(
  "PUT",
  "/api/yaghane/ayar",
  {
    kabul_acik: 1,
    istasyon_acik: 1,
    kasa_acik: 1,
    ucret_kg: 5.5,
    teneke16_kurus: 10000,
    bidon5_kurus: 4000,
    yesil_bidon_lt: 55,
    skt_ay: 12,
  },
  P
);
await istek("PUT", "/api/yaghane/sms/ayar", { sms_acik: 1, sms_saglayici: "webhook", sms_esik_kisi: 2, sms_gunluk_limit: 200 }, P);

const dolum1 = await cihazEkleVeEsle(P, "dolum", "Dolum 1", sir);
const dolum2 = await cihazEkleVeEsle(P, "dolum", "Dolum 2", sir);
const dolumOrtak = await cihazEkleVeEsle(P, "dolum", "Ortak Dolum", sir);
const havuzCihaz = await cihazEkleVeEsle(P, "havuz", "Havuz 1", sir);
const kantarCihaz = await cihazEkleVeEsle(P, "kantar", "Kantar 1", sir);
const tvCihaz = await cihazEkleVeEsle(P, "tv", "TV 1", sir);

await istek("PUT", "/api/yaghane/cihazlar/" + dolumOrtak.id + "/ortak", { ortak: 1 }, P);
const p1 = await istek("POST", "/api/yaghane/personel", { ad_sifreli: await A.personelAdSifrele(personelAnahtar, "egeyag", "Mehmet") }, P);
const p2 = await istek("POST", "/api/yaghane/personel", { ad_sifreli: await A.personelAdSifrele(personelAnahtar, "egeyag", "Hasan") }, P);

// ================================================================ 5) Sıfır fiyat ilkesi (dolum cihazına hiçbir fiyat/ücret gitmez!)
{
  const mF = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 30, kg: 1400, ad_sifreli: await A.adSifrele(adAnahtar, "egeyag", "Fatma Demir") }, P);
  await istek("POST", "/api/yaghane/sira/" + mF.body.id + "/baslat", { op_id: op() }, havuzCihaz.cerez);

  const gunDolum = await istek("GET", "/api/yaghane/gun", undefined, dolum1.cerez);
  esit(gunDolum.status, 200, "dolum cihazı /gun 200");
  esit(anahtarlardaYasakVarMi(gunDolum.body, /kurus|fiyat|ucret/i), [], "dolum /gun JSON'unda HİÇBİR fiyat/kuruş/ücret anahtarı yok");
  esit(gunDolum.body.ayar.dolum.teneke16_var, true, "dolum /gun ayar.dolum.teneke16_var = true");
  esit(gunDolum.body.ayar.dolum.bidon5_var, true, "dolum /gun ayar.dolum.bidon5_var = true");
  esit(gunDolum.body.ayar.dolum.yesil_bidon_lt, 55, "dolum /gun ayar.dolum.yesil_bidon_lt = 55");
  esit(gunDolum.body.ayar.dolum.skt_ay, 12, "dolum /gun ayar.dolum.skt_ay = 12");

  // Ofis /gun'da fiyatlar durmaya devam eder
  const gunOfis = await istek("GET", "/api/yaghane/gun", undefined, P);
  esit([gunOfis.body.ayar.teneke16_kurus, gunOfis.body.ayar.bidon5_kurus, gunOfis.body.ayar.ucret_kg], [10000, 4000, 5.5], "ofis /gun tüm fiyatları görmeye devam eder");

  // Ortak dolum /nobet yanıtında da fiyat yok
  const nobetDolum = await istek("GET", "/api/yaghane/nobet", undefined, dolumOrtak.cerez);
  esit(anahtarlardaYasakVarMi(nobetDolum.body, /kurus|fiyat|ucret/i), [], "dolum /nobet JSON'unda fiyat yok");

  // ================================================================ 6) Kırılım + FARK_ONAY_GEREKLI + YAG_GIRILDI + litreli SMS + 10 dk düzeltme
  const smsKayit = await SH.smsKayitGovdesi({
    yaghaneId: 1,
    siraId: mF.body.id,
    tel: "05331112233",
    izinVerildi: true,
    acik: true,
    veriAnahtari: veriAnahtar,
    kisaAd: "egeyag",
    turler: ["SIRA_YAKLASTI", "SIKIM_BITTI"],
  });
  const sk = await istek("POST", "/api/yaghane/sms/kayit", smsKayit.govde, P);
  esit(sk.status, 201, "SMS kaydı eklendi");
  const gunSmsHazir = await istek("GET", "/api/yaghane/gun", undefined, dolum1.cerez);
  const sF = gunSmsHazir.body.sira.find((x) => x.id === mF.body.id);
  esit(sF.sms_hazir, true, "dolum /gun satırında sms_hazir = true (telefon yok)");

  // Onaysız tank farkı → 400 FARK_ONAY_GEREKLI
  const bRed = await istek(
    "POST",
    "/api/yaghane/sira/" + mF.body.id + "/bitti",
    {
      op_id: op(),
      yag_kg: 280,
      dolum: { tank_lt: 280, bidon_lt: 55, dolu_adet: 4, yarim_lt: 28, teneke16_adet: 0, bidon5_adet: 0 },
    },
    dolum1.cerez
  );
  esit([bRed.status, bRed.body.hata], [400, "FARK_ONAY_GEREKLI"], "dolum bitti onaysız fark → 400 FARK_ONAY_GEREKLI");
  esit(anahtarlardaYasakVarMi(bRed.body, /kurus|fiyat|ucret/i), [], "dolum bitti 400 JSON'unda fiyat yok");

  // Tutan kırılım (4×55 + 28 + 2×16 = 280) → 200
  const bOk = await istek(
    "POST",
    "/api/yaghane/sira/" + mF.body.id + "/bitti",
    {
      op_id: op(),
      yag_kg: 280,
      dolum: { tank_lt: 280, bidon_lt: 55, dolu_adet: 4, yarim_lt: 28, teneke16_adet: 2, bidon5_adet: 0, fark_lt: 777 },
    },
    dolum1.cerez
  );
  esit(bOk.status, 200, "dolum bitti tutan kırılımla 200");
  esit(anahtarlardaYasakVarMi(bOk.body, /kurus|fiyat|ucret/i), [], "dolum bitti 200 JSON'unda fiyat yok");
  esit([bOk.body.dolum.dolu_adet, bOk.body.dolum.yarim_lt, bOk.body.dolum.teneke16_adet, bOk.body.dolum.fark_lt], [4, 28, 2, 0], "sira_dolum sunucuda saklandı, fark_lt=0");

  // İz kaydında YAG_GIRILDI var; Android /olaylar'da yok
  const iz1 = await istek("GET", "/api/yaghane/iz?gun=2026-12-14", undefined, P);
  const yagOlay1 = iz1.body.kayitlar.find((x) => x.kod === "YAG_GIRILDI" && x.sira_id === mF.body.id);
  check(Boolean(yagOlay1) && Number(yagOlay1.yeni) === 280 && Number(yagOlay1.cihaz_id) === dolum1.id, "İz kaydında YAG_GIRILDI (280 lt, cihaz_id)");
  const androidOlay = await istek("GET", "/api/yaghane/olaylar", undefined, P);
  check(!androidOlay.body.olaylar.some((x) => x.kod === "YAG_GIRILDI" || x.kod === "YAG_DUZELTILDI"), "Android /olaylar uyumu: YAG_GIRILDI/YAG_DUZELTILDI uyarı sayılmaz");

  // SMS henüz gönderilmeden (BEKLIYOR) dolum1 5 dk içinde 276 lt'ye düzeltir → SMS yeni litreyle gider!
  simdi += 5 * DAKIKA;
  const duz1 = await istek(
    "POST",
    "/api/yaghane/sira/" + mF.body.id + "/yag",
    {
      op_id: op(),
      yag_kg: 276,
      dolum: { tank_lt: 276, bidon_lt: 55, dolu_adet: 4, yarim_lt: 24, teneke16_adet: 2, bidon5_adet: 0 },
    },
    dolum1.cerez
  );
  esit(duz1.status, 200, "dolum1 5 dk içinde /yag düzeltme 200");
  esit(anahtarlardaYasakVarMi(duz1.body, /kurus|fiyat|ucret/i), [], "dolum /yag 200 JSON'unda fiyat yok");
  esit([duz1.body.yag_kg, duz1.body.dolum.yarim_lt], [276, 24], "düzeltme sonrası yag_kg=276, yarim_lt=24");

  // Başka dolum cihazı 6. dakikada reddedilir (403 BASKA_CIHAZ)
  simdi += DAKIKA;
  const baska = await istek("POST", "/api/yaghane/sira/" + mF.body.id + "/yag", { op_id: op(), yag_kg: 275 }, dolum2.cerez);
  esit([baska.status, baska.body.hata], [403, "BASKA_CIHAZ"], "başka dolum cihazı düzeltemez → 403 BASKA_CIHAZ");

  // Şimdi ofis SMS bekleyeni çeker ve gönderir → güncellenmiş 276 lt ve "Sayın Fatma Demir," ile gitmeli!
  const bekleyen = await istek("GET", "/api/yaghane/sms/bekleyen", undefined, P);
  const bekSatir = bekleyen.body.bekleyen.find((x) => x.sira_id === mF.body.id && x.tur === "SIKIM_BITTI");
  check(Boolean(bekSatir), "SIKIM_BITTI SMS bekleyen kuyrukta");
  const gnd = await istek("POST", "/api/yaghane/sms/gonder", { id: bekSatir.id, tel: "905331112233", ad: "Fatma Demir" }, P);
  esit(gnd.status, 200, "SIKIM_BITTI SMS gönderildi");
  const sonSms = gonderilenSmsler[gonderilenSmsler.length - 1];
  check(
    sonSms &&
      sonSms.body.mesaj.includes("Sayın Fatma Demir, 1.400 kg zeytininizden 276 lt yağ çıktı. Ofise geçebilirsiniz.") &&
      sonSms.body.mesaj.includes("Kod " + mF.body.kod + "."),
    "gönderilen SMS güncellenmiş 276 lt ve hitaplı metinle gitti: " + (sonSms && sonSms.body.mesaj)
  );

  // 10 dk dolunca dolum1 düzeltemez (403 DUZELTME_SURESI_DOLDU)
  simdi += 6 * DAKIKA; // toplam 12 dk
  const sure = await istek("POST", "/api/yaghane/sira/" + mF.body.id + "/yag", { op_id: op(), yag_kg: 274 }, dolum1.cerez);
  esit([sure.status, sure.body.hata], [403, "DUZELTME_SURESI_DOLDU"], "10 dk dolunca dolum cihazı → 403 DUZELTME_SURESI_DOLDU");

  // Ofis 10 dk geçse de süresiz düzeltebilir; SMS tekrar gitmez!
  const smsSayiOnce = gonderilenSmsler.length;
  const ofisDuz = await istek("POST", "/api/yaghane/sira/" + mF.body.id + "/yag", { op_id: op(), yag_kg: 275 }, P);
  esit(ofisDuz.status, 200, "ofis 10 dk sonrası süresiz düzeltir → 200");
  const bekSonra = await istek("GET", "/api/yaghane/sms/bekleyen", undefined, P);
  check(!bekSonra.body.bekleyen.some((x) => x.sira_id === mF.body.id), "GONDERILDI sonrası /yag düzeltmesi yeni SMS tetiklemez");
  esit(gonderilenSmsler.length, smsSayiOnce, "tekrar SMS gönderilmedi");
  // Denetim: kırılımsız ofis düzeltmesi sira_dolum.tank_lt ve fark_lt'yi güncel litreyle eşitler (kırılım aynen kalır)
  const sdOfis = await db.prepare("SELECT tank_lt, fark_lt, dolu_adet, yarim_lt FROM sira_dolum WHERE sira_id = ?").bind(mF.body.id).first();
  esit([Number(sdOfis.tank_lt), Number(sdOfis.fark_lt), Number(sdOfis.dolu_adet), Number(sdOfis.yarim_lt)], [275, -1, 4, 24], "ofis /yag 275: tank_lt 275, fark -1 (4×55+24+32=276), kırılım korunur");
  // Saha denetimi: önceki günden devreden ve bugün biten (teslim edilmemiş) satır ofisin /gun listesinde kalır
  const gunSatir = await db.prepare("SELECT gun FROM sira WHERE id = ?").bind(mF.body.id).first();
  const gunTarih = new Date(gunSatir.gun + "T00:00:00Z");
  const gunOnce = (n) => new Date(gunTarih.getTime() - n * 86400000).toISOString().slice(0, 10);
  // YD19.3: dün gelip BUGÜN biten satırın yağı bugünün özetindedir (bitiş günü).
  const bitisAsil = Number((await db.prepare("SELECT bitis FROM sira WHERE id = ?").bind(mF.body.id).first()).bitis);
  await db.prepare("UPDATE sira SET gun = ? WHERE id = ?").bind(gunOnce(1), mF.body.id).run();
  const gunBugunBiten = await istek("GET", "/api/yaghane/gun", undefined, P);
  check(gunBugunBiten.body.sira.some((x) => x.id === mF.body.id), "YD19.3 dün gelip bugün biten satır /gun listesinde");
  esit(Number(gunBugunBiten.body.ozet.yag_kg), 275, "YD19.3 dün gelip bugün biten satırın yağı bugünün özetinde");
  // Dün gelip DÜN biten (teslim bekleyen) satır listede kalır ama yağı bugüne yazılmaz.
  await db.prepare("UPDATE sira SET bitis = ? WHERE id = ?").bind(bitisAsil - 86400000, mF.body.id).run();
  const gunDevir = await istek("GET", "/api/yaghane/gun", undefined, P);
  const devirSatir = gunDevir.body.sira.find((x) => x.id === mF.body.id);
  check(Boolean(devirSatir) && devirSatir.durum === "bitti", "dünden devreden biten satır (teslim bekliyor) /gun listesinde");
  check(Number(gunDevir.body.ozet.yag_kg) === 0, "devreden satırın yağı bugünün özetine eklenmez");
  await db.prepare("UPDATE sira SET gun = ?, bitis = ? WHERE id = ?").bind(gunOnce(8), bitisAsil - 8 * 86400000, mF.body.id).run();
  const gunEski = await istek("GET", "/api/yaghane/gun", undefined, P);
  check(!gunEski.body.sira.some((x) => x.id === mF.body.id), "7 günden eski biten satır listeye girmez");
  await db.prepare("UPDATE sira SET gun = ?, bitis = ? WHERE id = ?").bind(gunSatir.gun, bitisAsil, mF.body.id).run();

  // Köprü modu (SMS_KOPRU_URL) uçtan uca: hitap ("Sayın") atlanır, kg ve lt gider
  const gec = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 15, kg: 750 }, P);
  const yol = "/api/yaghane/sira/" + gec.body.id;
  await istek("POST", yol + "/baslat", { op_id: op() }, havuzCihaz.cerez);
  const usta = await istek("POST", yol + "/bitti", { op_id: op() }, H);
  esit(usta.status, 200, "YD72 usta yağsız bitirdi");
  const biten = await db.prepare("SELECT bitis FROM sira WHERE id = ?").bind(gec.body.id).first();
  simdi += 11 * DAKIKA;
  const ilk = { bitis: biten.bitis, eski_yag: null, kg: 750, yag_kg: 150, dolum: { tank_lt: 150 } };
  const yaz = (cihaz, veri) => istek("POST", yol + "/yag", { op_id: op(), ...veri }, cihaz.cerez);
  esit((await yaz(dolum1, ilk)).status, 200, "YD72 başka cihazdan 11. dakikada ilk yağ");
  esit((await yaz(dolum1, ilk)).body.hata, "DUZELTME_SURESI_DOLDU", "YD72 ikinci yazım süreye bağlı");
  esit((await yaz(dolum2, ilk)).body.hata, "BASKA_CIHAZ", "YD72 ikinci cihaz değiştiremez");

  const takip = await db.prepare("SELECT token FROM sira WHERE id = ?").bind(gec.body.id).first();
  await db.prepare("UPDATE sira SET brut_kg = kg WHERE id = ?").bind(gec.body.id).run();
  const sonuc = await istek("GET", "/api/sira/" + takip.token);
  esit([sonuc.body.kg, sonuc.body.brut_kg], [null, 750], "YD72 bitmiş işte takip net alanına brüt yazmaz");
  const mKopru = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 15, kg: 750, ad_sifreli: await A.adSifrele(adAnahtar, "egeyag", "Fatma Demir") }, P);
  await istek("POST", "/api/yaghane/sira/" + mKopru.body.id + "/baslat", { op_id: op() }, havuzCihaz.cerez);
  const kopruKaydi = siraId => SH.smsKayitGovdesi({
    yaghaneId: 1,
    siraId,
    tel: "05331112233",
    izinVerildi: true,
    acik: true,
    veriAnahtari: veriAnahtar,
    kisaAd: "egeyag",
    turler: ["SIRA_YAKLASTI", "SIKIM_BITTI"],
  });
  const kSms = await kopruKaydi(mKopru.body.id);
  await istek("POST", "/api/yaghane/sms/kayit", kSms.govde, P);
  env.SMS_KOPRU_URL = "https://kopru.ornek.invalid/gonder";
  await istek("POST", "/api/yaghane/sira/" + mKopru.body.id + "/bitti", { op_id: op(), yag_kg: 150 }, dolum1.cerez);
  const brut = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 10, kg: 4600 }, P);
  const brutId = brut.body.id;
  const brutYol = "/api/yaghane/sira/" + brutId;
  await db.prepare("UPDATE sira SET brut_kg = kg WHERE id = ?").bind(brutId).run();
  await istek("POST", brutYol + "/baslat", { op_id: op() }, havuzCihaz.cerez);
  await istek("POST", "/api/yaghane/sms/kayit", (await kopruKaydi(brutId)).govde, P);
  const once = gonderilenSmsler.length;
  await istek("POST", brutYol + "/bitti", { op_id: op(), yag_kg: 400 }, dolum1.cerez);
  const mesaj = gonderilenSmsler.at(-1).body.mesaj;
  check(gonderilenSmsler.length === once + 1 && !/ kg| lt/.test(mesaj), "YD72 köprü brütü göndermez");
  await db.prepare("UPDATE yaghane SET kantar_acik = 1 WHERE id = 1").run();
  const net = await istek("POST", brutYol + "/tartim", { op_id: op(), dara_kg: 2600 }, P);
  esit([net.body.kg, gonderilenSmsler.length], [2000, once + 1], "YD72 daradan sonra ikinci SMS yok");
  delete env.SMS_KOPRU_URL;
  const kopruGiden = gonderilenSmsler.find((x) => x.url.includes("kopru.ornek.invalid"));
  check(
    Boolean(kopruGiden) &&
      kopruGiden.body.mesaj.includes("750 kg zeytininizden 150 lt yağ çıktı. Ofise geçebilirsiniz.") &&
      !kopruGiden.body.mesaj.includes("Sayın") &&
      !kopruGiden.body.mesaj.includes("Fatma"),
    "köprü modunda uçtan uca SIKIM_BITTI: hitapsız, 750 kg / 150 lt"
  );
}

// ================================================================ 7) Ortak dolum cihazı nöbet + fark_onaylandi=1 + geri al
{
  const m2 = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 20, kg: 1000 }, P);
  await istek("POST", "/api/yaghane/sira/" + m2.body.id + "/baslat", { op_id: op() }, havuzCihaz.cerez);

  // Personel 1 nöbet açar ve fark onaylı yağ girer
  await istek("POST", "/api/yaghane/nobet/baslat", { kisa_kod: p1.body.kart.kisa_kod }, dolumOrtak.cerez);
  const b2 = await istek(
    "POST",
    "/api/yaghane/sira/" + m2.body.id + "/bitti",
    {
      op_id: op(),
      yag_kg: 200,
      dolum: { tank_lt: 200, bidon_lt: 55, dolu_adet: 3, yarim_lt: 25, teneke16_adet: 0, bidon5_adet: 0, fark_onaylandi: 1 },
    },
    dolumOrtak.cerez
  );
  esit([b2.status, b2.body.dolum.fark_lt, b2.body.dolum.fark_onaylandi], [200, 10, 1], "ortak dolum fark onaylı 200 (fark_lt=10)");

  // İz kaydında personel_id ve fark_onay işlenmiş
  const iz2 = await istek("GET", "/api/yaghane/iz?gun=2026-12-14", undefined, P);
  const ol2 = iz2.body.kayitlar.find((x) => x.kod === "YAG_GIRILDI" && x.sira_id === m2.body.id);
  check(Boolean(ol2) && Number(ol2.personel_id) === p1.body.personel.id && ol2.islem === "fark_onay" && Number(ol2.eski) === 10, "ortak dolum YAG_GIRILDI personel_id + fark_onay + eski=10");

  // Personel 2 nöbet devralır → 10 dk içinde olsa bile Personel 1'in kaydını düzeltemez (403 BASKA_PERSONEL)
  await istek("POST", "/api/yaghane/nobet/baslat", { kisa_kod: p2.body.kart.kisa_kod }, dolumOrtak.cerez);
  const p2Duz = await istek("POST", "/api/yaghane/sira/" + m2.body.id + "/yag", { op_id: op(), yag_kg: 198 }, dolumOrtak.cerez);
  esit([p2Duz.status, p2Duz.body.hata], [403, "BASKA_PERSONEL"], "ortak dolumda başka personel düzeltemez → 403 BASKA_PERSONEL");

  // Personel 1 geri nöbete geçer → 2 dk içinde düzeltebilir
  await istek("POST", "/api/yaghane/nobet/baslat", { kisa_kod: p1.body.kart.kisa_kod }, dolumOrtak.cerez);
  simdi += 2 * DAKIKA;
  const p1Duz = await istek("POST", "/api/yaghane/sira/" + m2.body.id + "/yag", { op_id: op(), yag_kg: 198 }, dolumOrtak.cerez);
  esit(p1Duz.status, 200, "aynı personel 10 dk içinde düzeltir → 200");

  // Geri al (bitti → isleniyor) sira_dolum satırını siler
  const geri = await istek("POST", "/api/yaghane/sira/" + m2.body.id + "/geri", { op_id: op(), beklenen: "bitti" }, P);
  esit(geri.status, 200, "bitti geri alındı");
  const sd = await db.prepare("SELECT * FROM sira_dolum WHERE sira_id = ?").bind(m2.body.id).first();
  esit(sd, null, "bitti geri alınınca sira_dolum silindi");
}

// ================================================================ 8) Yetki tablosu: cihaz rolleri, ofis/patron yonetim_patron=1, destek
{
  const m3 = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 10, kg: 500 }, P);
  await istek("POST", "/api/yaghane/sira/" + m3.body.id + "/baslat", { op_id: op() }, havuzCihaz.cerez);
  for (const [ad, c] of [["havuz", havuzCihaz], ["kantar", kantarCihaz], ["tv", tvCihaz]]) {
    const r = await istek("POST", "/api/yaghane/sira/" + m3.body.id + "/bitti", { op_id: op(), yag_kg: 100, dolum: { tank_lt: 100 } }, c.cerez);
    esit([r.status, r.body.hata], [403, "CIHAZ_YASAK"], ad + " cihazı dolum yazamaz → 403 CIHAZ_YASAK");
    const ra = await istek("PUT", "/api/yaghane/ayar", { yesil_bidon_lt: 60 }, c.cerez);
    esit([ra.status, ra.body.hata], [403, "CIHAZ_YASAK"], ad + " cihazı yesil_bidon_lt değiştiremez → 403 CIHAZ_YASAK");
  }
  const rd = await istek("PUT", "/api/yaghane/ayar", { yesil_bidon_lt: 60 }, dolum1.cerez);
  esit([rd.status, rd.body.hata], [403, "CIHAZ_YASAK"], "dolum cihazı yesil_bidon_lt değiştiremez → 403 CIHAZ_YASAK");
  const rh = await istek("PUT", "/api/yaghane/ayar", { yesil_bidon_lt: 60 }, H);
  esit([rh.status, rh.body.hata], [403, "YETKI_YOK"], "havuzcu yesil_bidon_lt değiştiremez → 403 YETKI_YOK");

  // yonetim_patron = 0 iken ofis2 değiştirebilir; yonetim_patron = 1 iken yalnız patron
  esit((await istek("PUT", "/api/yaghane/ayar", { yesil_bidon_lt: 60, skt_ay: 18 }, O2)).status, 200, "yonetim_patron=0: ofis yesil_bidon_lt ve skt_ay değiştirir");
  await istek("PUT", "/api/yaghane/ayar", { yonetim_patron: 1 }, P);
  const o2Red = await istek("PUT", "/api/yaghane/ayar", { yesil_bidon_lt: 55 }, O2);
  esit([o2Red.status, o2Red.body.hata], [403, "PATRON_GEREKLI"], "yonetim_patron=1: ofis yesil_bidon_lt değiştiremez");
  const o2SktRed = await istek("PUT", "/api/yaghane/ayar", { skt_ay: 12 }, O2);
  esit([o2SktRed.status, o2SktRed.body.hata], [403, "PATRON_GEREKLI"], "yonetim_patron=1: ofis skt_ay değiştiremez");
  esit((await istek("PUT", "/api/yaghane/ayar", { yesil_bidon_lt: 55, skt_ay: 12 }, P)).status, 200, "yonetim_patron=1: patron yesil_bidon_lt ve skt_ay değiştirir");
  await istek("PUT", "/api/yaghane/ayar", { yonetim_patron: 0 }, P);

  // Geçersiz değer aralıkları → 400
  esit((await istek("PUT", "/api/yaghane/ayar", { yesil_bidon_lt: 0 }, P)).status, 400, "yesil_bidon_lt=0 → 400");
  esit((await istek("PUT", "/api/yaghane/ayar", { yesil_bidon_lt: 251 }, P)).status, 400, "yesil_bidon_lt=251 → 400");
  esit((await istek("PUT", "/api/yaghane/ayar", { skt_ay: 0 }, P)).status, 400, "skt_ay=0 → 400");
  esit((await istek("PUT", "/api/yaghane/ayar", { skt_ay: 37 }, P)).status, 400, "skt_ay=37 → 400");
  esit((await istek("PUT", "/api/yaghane/ayar", { skt_ay: 12.5 }, P)).status, 400, "skt_ay ondalıklı → 400");

  // Destek oturumu: dolumsuz bitti bugünkü gibi 200; dolum nesneli bitti ve yesil_bidon_lt/skt_ay 403 DESTEK_YASAK!
  await istek("PUT", "/api/yaghane/ayar", { destek_izni: 1 }, P);
  const kg = await istek("POST", "/api/destek/giris", { anahtar: DESTEK_ANAHTAR });
  const K = { Cookie: kg.cerez.split(";")[0] };
  const doOturum = await istek("POST", "/api/destek/yaghane/1/oturum", {}, K);
  const DK = { Cookie: doOturum.cerez.split(";")[0] };
  const dkDolum = await istek("POST", "/api/yaghane/sira/" + m3.body.id + "/bitti", { op_id: op(), dolum: { tank_lt: 100 } }, DK);
  esit([dkDolum.status, dkDolum.body.hata], [403, "DESTEK_YASAK"], "destek bitti+dolum → 403 DESTEK_YASAK");
  const dkAyar1 = await istek("PUT", "/api/yaghane/ayar", { yesil_bidon_lt: 60 }, DK);
  esit([dkAyar1.status, dkAyar1.body.hata], [403, "DESTEK_YASAK"], "destek yesil_bidon_lt → 403 DESTEK_YASAK");
  const dkAyar2 = await istek("PUT", "/api/yaghane/ayar", { skt_ay: 24 }, DK);
  esit([dkAyar2.status, dkAyar2.body.hata], [403, "DESTEK_YASAK"], "destek skt_ay → 403 DESTEK_YASAK");
  const dkAyar3 = await istek("PUT", "/api/yaghane/ayar", { bidon_yesil_kurus: 25000 }, DK);
  esit([dkAyar3.status, dkAyar3.body.hata], [403, "DESTEK_YASAK"], "destek bidon_yesil_kurus → 403 DESTEK_YASAK");
  const dkSadeBitti = await istek("POST", "/api/yaghane/sira/" + m3.body.id + "/bitti", { op_id: op() }, DK);
  esit(dkSadeBitti.status, 200, "destek gövdesiz bitti (bugünkü yetki korunur) → 200");
}

// ================================================================ 8b) YD16.1: bidon_yesil_kurus ayar/yetki/gizleme, yesil_fabrika_adet ve teslimde cari kap: bidon_yesil
{
  // Fiyat boşken dolum /gun: bidon_yesil_var = false ve bidon_yesil_kurus yok
  const gBos = await istek("GET", "/api/yaghane/gun", undefined, dolum1.cerez);
  esit(gBos.body.ayar.dolum.bidon_yesil_var, false, "fiyat boşken dolum /gun bidon_yesil_var = false");
  esit(anahtarlardaYasakVarMi(gBos.body, /kurus|fiyat|ucret/i), [], "fiyat boşken dolum /gun kuruş/fiyat yok");

  // Yetki: cihazlar CIHAZ_YASAK, havuzcu YETKI_YOK, yonetim_patron=1 iken ofis PATRON_GEREKLI
  for (const [ad, c] of [["dolum", dolum1], ["havuz", havuzCihaz], ["kantar", kantarCihaz], ["tv", tvCihaz]]) {
    const r = await istek("PUT", "/api/yaghane/ayar", { bidon_yesil_kurus: 25000 }, c.cerez);
    esit([r.status, r.body.hata], [403, "CIHAZ_YASAK"], ad + " cihazı bidon_yesil_kurus yazamaz → 403 CIHAZ_YASAK");
  }
  esit((await istek("PUT", "/api/yaghane/ayar", { bidon_yesil_kurus: 25000 }, H)).status, 403, "havuzcu bidon_yesil_kurus → 403");
  await istek("PUT", "/api/yaghane/ayar", { yonetim_patron: 1 }, P);
  const o2YesilRed = await istek("PUT", "/api/yaghane/ayar", { bidon_yesil_kurus: 25000 }, O2);
  esit([o2YesilRed.status, o2YesilRed.body.hata], [403, "PATRON_GEREKLI"], "yonetim_patron=1: ofis bidon_yesil_kurus değiştiremez");
  const pYesilOk = await istek("PUT", "/api/yaghane/ayar", { bidon_yesil_kurus: 25000 }, P);
  esit([pYesilOk.status, pYesilOk.body.bidon_yesil_kurus], [200, 25000], "yonetim_patron=1: patron bidon_yesil_kurus yazar");
  await istek("PUT", "/api/yaghane/ayar", { yonetim_patron: 0 }, P);
  // Geçersiz değer aralıkları → 400
  for (const bozuk of [-1, 10000001, 250.5, "25000"]) {
    esit((await istek("PUT", "/api/yaghane/ayar", { bidon_yesil_kurus: bozuk }, P)).status, 400, "geçersiz bidon_yesil_kurus → 400: " + JSON.stringify(bozuk));
  }

  // Fiyat doluyken: ofis kuruşu görür, dolum yalnız bidon_yesil_var = true görür (kuruş YOK!)
  const gOfisYesil = await istek("GET", "/api/yaghane/gun", undefined, P);
  esit([gOfisYesil.body.ayar.bidon_yesil_kurus, gOfisYesil.body.ayar.dolum.bidon_yesil_var], [25000, true], "ofis /gun bidon_yesil_kurus=25000 ve bidon_yesil_var=true");
  const gDolumYesil = await istek("GET", "/api/yaghane/gun", undefined, dolum1.cerez);
  esit(gDolumYesil.body.ayar.dolum.bidon_yesil_var, true, "dolum /gun bidon_yesil_var=true");
  esit(anahtarlardaYasakVarMi(gDolumYesil.body, /kurus|fiyat|ucret/i), [], "fiyat doluyken dolum /gun JSON'unda bidon_yesil_kurus DAHİL hiçbir kuruş/fiyat yok");

  // 6 bidon getirilen kayıt → 385 lt yağ, 6 dolu + 55 yarım = 7 kap, 1 fabrika yeşil bidonu
  const eksikBidon = await istek(
    "POST",
    "/api/yaghane/sira",
    { op_id: op(), kasa: 40, kg: 1925, bidon_adet: 6 },
    P
  );
  esit(
    [eksikBidon.status, eksikBidon.body && eksikBidon.body.hata],
    [400, "GECERSIZ_ISTEK"],
    "POST /sira yalnız bidon_adet (bidon_lt olmadan) → 400 GECERSIZ_ISTEK"
  );
  const mY = await istek(
    "POST",
    "/api/yaghane/sira",
    { op_id: op(), kasa: 40, kg: 1925, ad_sifreli: await A.adSifrele(adAnahtar, "egeyag", "Veli Kaya"), bidon_adet: 6, bidon_lt: 55 },
    P
  );
  esit(
    [mY.status, mY.body.bidon_adet, mY.body.bidon_lt],
    [201, 6, 55],
    "POST /sira bidon_adet = 6 ve bidon_lt = 55 ile oluşur"
  );
  await istek("POST", "/api/yaghane/sira/" + mY.body.id + "/baslat", { op_id: op() }, havuzCihaz.cerez);

  // YD16.1 denetim: dolum cihazının /gun satırında bidon_adet = 6 ve bidon_lt = 55 görünür olmalı
  const gDolumBidon = await istek("GET", "/api/yaghane/gun", undefined, dolum1.cerez);
  const sDolumBidon = gDolumBidon.body.sira.find((x) => x.id === mY.body.id);
  esit(
    [sDolumBidon && sDolumBidon.bidon_adet, sDolumBidon && sDolumBidon.bidon_lt],
    [6, 55],
    "dolum cihazının /gun satırında bidon_adet = 6 ve bidon_lt = 55 var"
  );

  // Fazla yesil_fabrika_adet (8 > 7 kap) → 400 GECERSIZ_ISTEK
  const fazla = await istek(
    "POST",
    "/api/yaghane/sira/" + mY.body.id + "/bitti",
    {
      op_id: op(),
      yag_kg: 385,
      dolum: { tank_lt: 385, bidon_lt: 55, dolu_adet: 6, yarim_lt: 55, teneke16_adet: 0, bidon5_adet: 0, yesil_fabrika_adet: 8 },
    },
    dolum1.cerez
  );
  esit([fazla.status, fazla.body.hata], [400, "GECERSIZ_ISTEK"], "yesil_fabrika_adet > dolu+yarım → 400 GECERSIZ_ISTEK");

  // Geçerli: 6 dolu + 55 yarım = 385 lt, yesil_fabrika_adet = 1 → 200, fark_lt = 0
  const okY = await istek(
    "POST",
    "/api/yaghane/sira/" + mY.body.id + "/bitti",
    {
      op_id: op(),
      yag_kg: 385,
      dolum: { tank_lt: 385, bidon_lt: 55, dolu_adet: 6, yarim_lt: 55, teneke16_adet: 0, bidon5_adet: 0, yesil_fabrika_adet: 1 },
    },
    dolum1.cerez
  );
  esit([okY.status, okY.body.dolum.fark_lt, okY.body.dolum.yesil_fabrika_adet], [200, 0, 1], "bitti: yesil_fabrika_adet=1, fark_lt=0");
  const gY = await istek("GET", "/api/yaghane/gun", undefined, P);
  const sY = gY.body.sira.find((x) => x.id === mY.body.id);
  esit(sY.dolum.yesil_fabrika_adet, 1, "ofis /gun satırında dolum.yesil_fabrika_adet = 1");

  // Teslimde cari satırı kap: "bidon_yesil" ve doğru tutar (25000 kuruş) ile yazılır
  const uOp = op();
  const uVeri = await A.kayitSifrele(veriAnahtar, "egeyag", "uretici", uOp, { ad: "Veli Kaya", koy: "Akpınar", not: "" });
  const uRes = await istek("POST", "/api/yaghane/uretici", { op_id: uOp, veri_sifreli: uVeri }, P);
  esit(uRes.status, 201, "YD16.1 üretici açıldı");
  const ureticiId = uRes.body.uretici.id;

  const ucret = CR.ucretHesabi({ kg: 1925, ucretKg: 5.5, yag: 385, sekil: "para" });
  const amb = CR.ambalajHesabi(0, 0, 10000, 4000, sY.dolum.yesil_fabrika_adet, gY.body.ayar.bidon_yesil_kurus);
  const oz = CR.hesapOzeti(ucret.paraKurus, amb.toplamKurus, 0, CR.tamamiOdeme(ucret.paraKurus + amb.toplamKurus, "nakit"));
  const nesneler = CR.teslimHareketleri({
    siraNo: sY.sira_no,
    kg: 1925,
    ucretKg: 5.5,
    yag: 385,
    ucret,
    ambalaj: amb,
    dagitim: { kendi: 385, emanet: 0 },
    odeme: oz,
  });
  const hareketler = [];
  const kasa = [];
  for (const nsn of nesneler) {
    const hOp = op();
    const sifreli = await A.kayitSifrele(veriAnahtar, "egeyag", "cari_hareket", hOp, nsn);
    const tahsilat = KH.kasaliTahsilatMi(nsn);
    hareketler.push({ op_id: hOp, veri_sifreli: sifreli, tahsilat });
    if (tahsilat) {
      const kOp = KH.kasaOpu(hOp);
      const kn = KH.cariKasaNesnesi(nsn, "teslim");
      kasa.push({ op_id: kOp, cari_op: hOp, veri_sifreli: await A.kayitSifrele(veriAnahtar, "egeyag", "kasa_hareket", kOp, kn) });
    }
  }
  const teslimRes = await istek(
    "POST",
    "/api/yaghane/sira/" + mY.body.id + "/teslim",
    { op_id: op(), uretici_id: ureticiId, hareketler, kasa, uygulanan_kg_ucret: ucret.uygulananKgUcret },
    P
  );
  esit(teslimRes.status, 200, "YD16.1 yeşil bidonlu teslim 200");
  const cariRes = await istek("GET", "/api/yaghane/cari", undefined, P);
  const siraSatirlari = cariRes.body.hareketler.filter((x) => Number(x.sira_id) === Number(mY.body.id));
  const cozulenler = await Promise.all(
    siraSatirlari.map((x) => A.kayitCoz(veriAnahtar, "egeyag", "cari_hareket", x.op_id, x.veri_sifreli))
  );
  const yesilCari = cozulenler.find((x) => x && x.tur === "TENEKE" && x.kap === "bidon_yesil");
  check(
    Boolean(yesilCari) &&
      yesilCari.adet === 1 &&
      yesilCari.tutar_kurus === 25000 &&
      yesilCari.yon === "B" &&
      yesilCari.aciklama === "Yeşil bidon · 1 adet",
    "teslimde cari satırı kap: bidon_yesil, adet=1 ve tutar_kurus=25000 ile yazıldı"
  );
  // Fiyatı null yaparak boşaltma da 200 döner ve bidon_yesil_var=false olur
  const bosalt = await istek("PUT", "/api/yaghane/ayar", { bidon_yesil_kurus: null }, P);
  esit([bosalt.status, bosalt.body.bidon_yesil_kurus], [200, null], "bidon_yesil_kurus null ile boşaltılabilir");
  const gTekrarBos = await istek("GET", "/api/yaghane/gun", undefined, dolum1.cerez);
  esit(gTekrarBos.body.ayar.dolum.bidon_yesil_var, false, "boşaltma sonrası dolum /gun bidon_yesil_var = false");
}

// ================================================================ 9) D1 gizlilik dökümü ve 90 gün temizliği
{
  const tablolar = (await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all()).results.map((t) => t.name);
  const dokum = {};
  for (const t of tablolar) {
    dokum[t] = (await db.prepare("SELECT * FROM " + t).all()).results;
  }
  const metin = JSON.stringify(dokum);
  for (const yasak of ["Fatma Demir", "Fatma", "Demir", "Veli Kaya", "Akpınar", "Yeşil bidon", "905331112233", "05331112233", "zeytininizden", "Mehmet", "Hasan"]) {
    check(!metin.includes(yasak), "D1 dökümünde kişisel/SMS/cari verisi düz yok: " + yasak);
  }
  const cariKasaMetin = JSON.stringify({ cari: dokum.cari_hareket, kasa: dokum.kasa_hareket });
  for (const yasak of ["bidon_yesil", "Yeşil bidon", "25000", "Veli Kaya"]) {
    check(!cariKasaMetin.includes(yasak), "cari_hareket / kasa_hareket D1 dökümünde düz veri yok: " + yasak);
  }
  check(dokum.sira_dolum.length >= 1, "sira_dolum tablosunda kayıt var");

  // 90 gün temizliği: sira_dolum cascade/temizle ile temizlenir
  await temizle(db, T + 91 * GUN);
  const kalanDolum = (await db.prepare("SELECT COUNT(*) AS n FROM sira_dolum").first()).n;
  esit(kalanDolum, 0, "90 gün temizliğinde sira_dolum satırları silinir");
}

globalThis.fetch = eskiFetch;

console.log((bad === 0 ? "PASS " : "FAIL ") + (n - bad) + "/" + n + " YD16 yağcı istasyonu ve dolum (sunucu)");
process.exit(bad === 0 ? 0 : 1);
