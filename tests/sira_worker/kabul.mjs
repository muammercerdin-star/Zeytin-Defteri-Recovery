// YD12 — Mal kabul akışı (sunucu testleri):
// göçsüz şema, kabul kapalı, kabul açma ve isim bekleme, sıra adaleti (kabul.olusturma),
// eşzamanlı iki cihaz dökme kilidi (409), transit parçalı + box darası, isimli KAYIT_ALINDI SMS'i
// (net kesinleşince tetik, birebir metin, köprü modu, D1/olay gizlilik dökümü), temizlik (24s/90g),
// cihaz/rol/destek/patron izinleri ve kokpit/rapor alanları.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const { handle } = await import(join(dir, "worker.js"));
const tohum = await import(join(dir, "tohum.mjs"));
const { sutunOnbellegiSifirla } = await import(join(dir, "src/sema.mjs"));
const { temizle } = await import(join(dir, "src/temizlik.mjs"));
const anahtar = await import(join(root, "web/sira/yaghane/js/anahtar.js"));
const eslesme = await import(join(root, "web/sira/yaghane/js/eslesme.js"));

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
  const sa = JSON.stringify(a);
  const sb = JSON.stringify(b);
  check(sa === sb, m + (sa === sb ? "" : ": " + sa + " beklenen " + sb));
}

const SITE = "https://sira.zeytindefteri.tr";
const TUZ = "test-gizli-tuz-yd12-0123456789abcdef012345";
const DESTEK_ANAHTAR = "destek-konsol-anahtari-yd12-en-az-32-karakter";
const T0 = Date.parse("2026-12-12T06:00:00Z"); // 12.12.2026 09:00 Türkiye
const DK = 60 * 1000;
const SAAT = 60 * DK;
const GUN = 24 * SAAT;

const webhookCagrilar = [];
const kopruCagrilar = [];
globalThis.fetch = async (url, opt) => {
  const u = String(url);
  if (u.includes("webhook.example.test")) {
    webhookCagrilar.push({ headers: opt.headers, body: JSON.parse(opt.body) });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }
  if (u.includes("kopru.example.test")) {
    kopruCagrilar.push({ headers: opt.headers, body: JSON.parse(opt.body) });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }
  throw new Error("beklenmeyen fetch: " + u);
};

const ON_GOCLER = [
  "goc-sms.sql",
  "goc-istasyon.sql",
  "goc-yetki.sql",
  "goc-stok.sql",
  "goc-destek.sql",
  "goc-cihaz.sql",
];

let opSayac = 1;
const op = () => "op-yd12-" + opSayac++;

async function ortamKur(gocKabul = true) {
  sutunOnbellegiSifirla();
  const db = new D1();
  db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
  for (const g of ON_GOCLER) {
    db.exec(readFileSync(join(dir, g), "utf8"));
  }
  if (gocKabul) {
    db.exec(readFileSync(join(dir, "goc-kabul.sql"), "utf8"));
  }
  const a1 = tohum.argumanlar(["--fabrika", "Örnek Yağhane", "--kisa", "ortahan", "--ofis", "ofis1", "--havuzcu", "havuz1", "--tekrar", "2000"]);
  db.exec(await tohum.tohumSql(a1, { ofis: "ofis-sifresi-1", havuzcu: "havuz-sifresi-1" }, T0));
  const Y1 = (await db.prepare("SELECT id FROM yaghane WHERE kisa_ad = 'ortahan'").first()).id;
  const env = {
    DB: db,
    GIZLI_TUZ: TUZ,
    SITE_ORIGIN: SITE,
    DESTEK_ANAHTARI: DESTEK_ANAHTAR,
    SMS_WEBHOOK_URL: "https://webhook.example.test/sms",
    SMS_WEBHOOK_ANAHTAR: "wh-gizli",
  };
  let simdi = T0;
  function ctxYeni() {
    return {
      isler: [],
      waitUntil(p) {
        this.isler.push(p);
      },
    };
  }
  async function istek(yontem, yol, govde, cerez, ozelEnv = env, ekBaslik = {}) {
    const headers = { "CF-Connecting-IP": "203.0.113.12", ...ekBaslik };
    if (cerez) {
      headers.Cookie = cerez;
    }
    const init = { method: yontem, headers };
    if (govde !== undefined) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(govde);
    }
    const ctx = ctxYeni();
    const r = await handle(new Request(SITE + yol, init), ozelEnv, ctx, simdi);
    await Promise.allSettled(ctx.isler);
    const text = await r.text();
    const setCookie = r.headers.get("Set-Cookie") || "";
    const cookie = setCookie ? setCookie.split(";")[0] : "";
    return { status: r.status, body: text ? JSON.parse(text) : null, cookie };
  }
  async function giris(ad, sifre) {
    const r = await istek("POST", "/api/yaghane/giris", { kullanici_adi: ad, sifre });
    check(r.status === 200 && Boolean(r.cookie), "giriş: " + ad);
    return r.cookie;
  }
  return {
    db,
    env,
    Y1,
    istek,
    giris,
    zaman: (ms) => {
      simdi = ms;
    },
    simdiAl: () => simdi,
  };
}

// Gerçek fabrika anahtarı ve türetilen anahtarlar
const SIR = anahtar.yeniSir();
const KISA = "ortahan";
const ANAHTAR_IZI = await anahtar.iz(SIR, KISA);
const AD_KEY = await anahtar.adAnahtari(SIR, KISA);
const LISTE_HAM = await anahtar.listeAnahtariHam(SIR, KISA);
const VERI_KEY = await anahtar.veriAnahtari(SIR, KISA);
const PLAKA_KEY = await anahtar.plakaAnahtari(SIR, KISA);
const YER_KEY = await anahtar.yerAnahtari(SIR, KISA);

async function tumDbDokumu(db) {
  const tablolar = (await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()).results || [];
  const parcalar = [];
  for (const t of tablolar) {
    const rows = (await db.prepare("SELECT * FROM " + t.name).all()).results || [];
    parcalar.push(t.name + ":" + JSON.stringify(rows));
  }
  return parcalar.join("\n");
}

// ===================================================================== 1) Göçsüz şema: her şey eskisi gibi
{
  const o = await ortamKur(false);
  const O = await o.giris("ofis1", "ofis-sifresi-1");
  const gun = await o.istek("GET", "/api/yaghane/gun", undefined, O);
  esit(gun.status, 200, "göçsüz: /gun 200");
  esit(gun.body.ayar.kabul, { goc: false, acik: false, box_dara_kg: null, sezon_randiman: null }, "göçsüz: ayar.kabul goc=false");
  esit("kabuller" in gun.body, false, "göçsüz: /gun'da kabuller alanı yok");
  esit((await o.istek("GET", "/api/yaghane/kabul", undefined, O)).body.hata, "GOC_GEREKLI", "göçsüz: GET /kabul 503 GOC_GEREKLI");
  esit((await o.istek("POST", "/api/yaghane/kabul", { op_id: op(), tur: "dokme", brut_kg: 2000 }, O)).status, 503, "göçsüz: POST /kabul 503");
  esit((await o.istek("PUT", "/api/yaghane/ayar", { kabul_acik: 1 }, O)).body.hata, "GOC_GEREKLI", "göçsüz: PUT /ayar kabul_acik 503");
  const eskiSira = await o.istek("POST", "/api/yaghane/sira", { op_id: op(), kap: "kasa", kasa: 5, kg: 200 }, O);
  esit(eskiSira.status, 201, "göçsüz: eski /sira kaydı çalışır");
}

// ===================================================================== 2) Göçlü ama kabul kapalı (hasat kuralı)
{
  const o = await ortamKur(true);
  const O = await o.giris("ofis1", "ofis-sifresi-1");
  // Tekrar çalıştırıldığında duplicate column ile durmalı
  let tekrarHata = false;
  try {
    o.db.exec(readFileSync(join(dir, "goc-kabul.sql"), "utf8"));
  } catch {
    tekrarHata = true;
  }
  check(tekrarHata, "goc-kabul.sql ikinci kez çalıştırıldığında hata verir");

  const gun = await o.istek("GET", "/api/yaghane/gun", undefined, O);
  esit(gun.body.ayar.kabul, { goc: true, acik: false, box_dara_kg: null, sezon_randiman: null }, "kabul kapalı: goc=true, acik=false");
  esit("kabuller" in gun.body, false, "kabul kapalı: /gun'da kabuller yok");
  const ac = await o.istek("POST", "/api/yaghane/kabul", { op_id: op(), tur: "dokme", brut_kg: 2500 }, O);
  esit([ac.status, ac.body.hata], [409, "KABUL_KAPALI"], "kabul kapalıyken POST /kabul 409 KABUL_KAPALI");
  const rapor = await o.istek("GET", "/api/yaghane/rapor", undefined, O);
  esit("yer_satirlari" in rapor.body, false, "kabul kapalıyken /rapor'da yer_satirlari yok");
}

// ===================================================================== 3) Kabul açma, SIRA ADALETİ, iyimser kilit (409), SMS ve D1 dökümü
{
  webhookCagrilar.length = 0;
  kopruCagrilar.length = 0;
  const o = await ortamKur(true);
  const O = await o.giris("ofis1", "ofis-sifresi-1");
  const H = await o.giris("havuz1", "havuz-sifresi-1");

  // Patron oluştur + anahtar + kabul ve SMS ayarlarını aç
  const pEk = await o.istek("POST", "/api/yaghane/kullanicilar", { kullanici_adi: "patron1", sifre: "patron-sifresi-1", rol: "patron" }, O);
  esit(pEk.status, 201, "patron1 açıldı");
  const P = await o.giris("patron1", "patron-sifresi-1");
  esit((await o.istek("PUT", "/api/yaghane/anahtar", { iz: ANAHTAR_IZI }, P)).status, 200, "fabrika anahtar izi yazıldı");
  const ay = await o.istek("PUT", "/api/yaghane/ayar", { kabul_acik: 1, box_dara_kg: 35 }, P);
  esit([ay.status, ay.body.kabul_acik, ay.body.box_dara_kg], [200, true, 35], "kabul_acik=1 ve box_dara_kg=35 kaydedildi");
  const smsAy = await o.istek(
    "PUT",
    "/api/yaghane/sms/ayar",
    { sms_acik: 1, sms_saglayici: "webhook", sms_kayit_acik: 1 },
    P
  );
  esit(smsAy.status, 200, "SMS ve sms_kayit_acik=1 açıldı");

  // ---- Sıra adaleti senaryosu ----
  // 08:50: Müşteri Z (en önce gelen normal sıra)
  o.zaman(T0 - 10 * DK);
  const sZ = await o.istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 10, kg: 300 }, O);
  esit(sZ.status, 201, "Müşteri Z eklendi (08:50)");

  // 09:00: Traktör A dökme kabul açar (henüz ismi yok!)
  o.zaman(T0);
  const plakaA = await anahtar.plakaSifrele(PLAKA_KEY, KISA, "45 TR 101");
  const kabA = await o.istek(
    "POST",
    "/api/yaghane/kabul",
    { op_id: op(), tur: "dokme", plaka_sifreli: plakaA, brut_kg: 2500, tartim_kaynak: "KANTAR" },
    O
  );
  esit([kabA.status, kabA.body.kabul.durum, kabA.body.kabul.olusturma], [201, "isim_bekliyor", T0], "Traktör A dökme kabulü 09:00'da isim_bekliyor açıldı");

  // 09:10: Müşteri B (Traktör A'dan SONRA gelir)
  o.zaman(T0 + 10 * DK);
  const sB = await o.istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 8, kg: 400 }, O);
  esit(sB.status, 201, "Müşteri B eklendi (09:10)");

  // 09:15: Transit Parçalı kabul açılır (B ile C arasında!)
  o.zaman(T0 + 15 * DK);
  const plakaT = await anahtar.plakaSifrele(PLAKA_KEY, KISA, "45 TR 202");
  const kabT = await o.istek(
    "POST",
    "/api/yaghane/kabul",
    { op_id: op(), tur: "parcali", plaka_sifreli: plakaT },
    O
  );
  esit([kabT.status, kabT.body.kabul.durum], [201, "isim_bekliyor"], "Transit parçalı kabulü 09:15'te açıldı");

  // 09:20: Müşteri C (hem A'dan hem Transit'ten SONRA gelir)
  o.zaman(T0 + 20 * DK);
  const sC = await o.istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 6, kg: 250 }, O);
  esit(sC.status, 201, "Müşteri C eklendi (09:20)");

  // /gun listesinde bekleyen 2 kabul görünüyor olmalı
  const gunBek = await o.istek("GET", "/api/yaghane/gun", undefined, O);
  esit(gunBek.body.kabuller.filter((k) => k.durum === "isim_bekliyor").length, 2, "/gun'da 2 isim bekleyen kabul var");

  // 09:30: Traktör A'nın ismi 30 dk geç girilir!
  o.zaman(T0 + 30 * DK);
  const adMuammer = await anahtar.adSifrele(AD_KEY, KISA, "Muammer Çerdin");
  const maskeMuammer = await anahtar.maskeSifrele(LISTE_HAM, "Mu***** Çer***");
  const yerGirelli = await anahtar.yerSifrele(YER_KEY, KISA, "Girelli");
  const parcaA = await o.istek(
    "POST",
    "/api/yaghane/kabul/" + kabA.body.kabul.id + "/parca",
    {
      op_id: op(),
      ad_sifreli: adMuammer,
      ad_maske: maskeMuammer,
      son2: "33",
      yer_sifreli: yerGirelli,
      bidon_adet: 2,
      bidon_lt: 55,
    },
    O
  );
  esit(parcaA.status, 201, "Traktör A mal sahibi kaydedildi");
  esit(parcaA.body.gelis, T0, "SIRA ADALETİ: Traktör A'nın gelis zamanı kabul.olusturma (09:00), 09:30 değil");
  esit(parcaA.body.net_kesin, false, "dökme dara öncesi net_kesin = false");

  // İkinci cihaz aynı dökme kabulü kaydetmeye çalışır → 409 KABUL_KAYDEDILDI
  const cakisma = await o.istek(
    "POST",
    "/api/yaghane/kabul/" + kabA.body.kabul.id + "/parca",
    {
      op_id: op(),
      ad_sifreli: adMuammer,
      yer_sifreli: yerGirelli,
    },
    P
  );
  esit([cakisma.status, cakisma.body.hata], [409, "KABUL_KAYDEDILDI"], "iki cihaz aynı dökme kabulü kaydederse ikincisi 409 KABUL_KAYDEDILDI");
  const aSiraSayi = (await o.db.prepare("SELECT COUNT(*) AS n FROM sira WHERE kabul_id = ?").bind(kabA.body.kabul.id).first()).n;
  esit(Number(aSiraSayi), 1, "çakışma sonrası o kabulde yalnız 1 sıra satırı var");

  // Sıra düzeni kontrolü: Z (08:50) → A (09:00) → B (09:10) → C (09:20)
  const gunAdil = await o.istek("GET", "/api/yaghane/gun", undefined, O);
  const siraIdSirasi = gunAdil.body.sira.filter((s) => s.durum === "sirada").map((s) => s.id);
  esit(
    siraIdSirasi,
    [sZ.body.id, parcaA.body.id, sB.body.id, sC.body.id],
    "SIRA ADALETİ: geç kaydedilen Traktör A, Z'yi geçmez; B ve C'nin önüne yerleşir"
  );

  // ---- KAYIT_ALINDI SMS (dökme: dara öncesi tetiklenmez, dara sonrası tetiklenir!) ----
  const smsOp = "sms:" + o.Y1 + ":" + parcaA.body.id + ":KAYIT_ALINDI";
  const telSifreli = await anahtar.kayitSifrele(VERI_KEY, KISA, "sms_kuyruk", smsOp, { tel: "905321112233" });
  const smsKay = await o.istek(
    "POST",
    "/api/yaghane/sms/kayit",
    { sira_id: parcaA.body.id, paketler: [{ tur: "KAYIT_ALINDI", tel_sifreli: telSifreli }] },
    O
  );
  esit([smsKay.status, smsKay.body.eklenen], [201, 1], "dökme KAYIT_ALINDI kuyruğa girdi");
  const kuyrukOnce = await o.db.prepare("SELECT tetik_zaman, durum FROM sms_kuyruk WHERE op_id = ?").bind(smsOp).first();
  esit(kuyrukOnce.tetik_zaman, null, "dökmede dara öncesi KAYIT_ALINDI tetik_zaman = NULL");
  const bekOnce = await o.istek("GET", "/api/yaghane/sms/bekleyen", undefined, O);
  esit(bekOnce.body.bekleyen.length, 0, "dara öncesi /sms/bekleyen boş");

  // 09:40: Traktör A boş dönüp darasını verir (1586 kg → net 914 kg!)
  o.zaman(T0 + 40 * DK);
  const daraRes = await o.istek(
    "POST",
    "/api/yaghane/sira/" + parcaA.body.id + "/tartim",
    { op_id: op(), dara_kg: 1586, tartim_kaynak: "KANTAR" },
    O
  );
  esit([daraRes.status, daraRes.body.kg], [200, 914], "dara 1586 girildi, net 914 kg kesinleşti (kantar_acik=0 olsa da kabul_acik=1 ile açık)");
  const kabulGuncel = await o.db.prepare("SELECT dara_kg, net_kg FROM kabul WHERE id = ?").bind(kabA.body.kabul.id).first();
  esit([kabulGuncel.dara_kg, kabulGuncel.net_kg], [1586, 914], "kabul satırının dara_kg ve net_kg alanı da güncellendi");

  const bekSonra = await o.istek("GET", "/api/yaghane/sms/bekleyen", undefined, O);
  esit(bekSonra.body.bekleyen.length, 1, "dara sonrası KAYIT_ALINDI /sms/bekleyen'e düştü");
  esit(bekSonra.body.bekleyen[0].ad_sifreli, adMuammer, "/sms/bekleyen şifreli adı döner");

  // Ofis sekmesi ad + tel'i çözüp /sms/gonder'e yalnız RAM'de iletir
  const cozAd = await anahtar.adCoz(AD_KEY, KISA, bekSonra.body.bekleyen[0].ad_sifreli);
  const cozTel = (await anahtar.kayitCoz(VERI_KEY, KISA, "sms_kuyruk", smsOp, bekSonra.body.bekleyen[0].tel_sifreli)).tel;
  const gond = await o.istek(
    "POST",
    "/api/yaghane/sms/gonder",
    { id: bekSonra.body.bekleyen[0].id, tel: cozTel, ad: cozAd },
    O
  );
  esit([gond.status, gond.body.ok], [200, true], "/sms/gonder 200 ok");
  esit(webhookCagrilar.length, 1, "sağlayıcıya 1 SMS gitti");
  const beklenenSms =
    "Örnek Yağhane: Sayın Muammer Çerdin, 12.12.2026 tarihinde toplam 914 kg hammaddeniz kabul edilmiştir. " +
    "Üretiminiz tamamlanınca bilgilendirme yapılacaktır. Sıra no " +
    parcaA.body.sira_no +
    ", kod " +
    parcaA.body.kod +
    ". Takip: " +
    SITE +
    "/" +
    parcaA.body.token;
  esit(webhookCagrilar[0].body.mesaj, beklenenSms, "KAYIT_ALINDI SMS metni örnekle birebir uyuşuyor");

  // ---- Transit parçalı: 3 parça (2 box oto dara 35, 2 box elle dara 40, 15 çuval darasız) ----
  o.zaman(T0 + 45 * DK);
  const p1 = await o.istek(
    "POST",
    "/api/yaghane/kabul/" + kabT.body.kabul.id + "/parca",
    {
      op_id: op(),
      ad_sifreli: await anahtar.adSifrele(AD_KEY, KISA, "Ali Kaya"),
      kap: "box",
      kasa: 2,
      tartilan_kg: 600,
      yer_sifreli: await anahtar.yerSifrele(YER_KEY, KISA, "Beyoba"),
      bidon_adet: 2,
      bidon_lt: 55,
    },
    O
  );
  esit([p1.status, p1.body.kap, p1.body.kasa, p1.body.brut_kg, p1.body.dara_kg, p1.body.kg, p1.body.net_kesin], [201, "box", 2, 600, 70, 530, true], "Parça 1: 2 box × 35 kg = 70 dara → 530 net");

  const p2 = await o.istek(
    "POST",
    "/api/yaghane/kabul/" + kabT.body.kabul.id + "/parca",
    {
      op_id: op(),
      ad_sifreli: await anahtar.adSifrele(AD_KEY, KISA, "Veli Yılmaz"),
      kap: "box",
      kasa: 2,
      tartilan_kg: 620,
      box_dara_kg: 40,
      yer_sifreli: await anahtar.yerSifrele(YER_KEY, KISA, "Girelli"),
    },
    O
  );
  esit([p2.status, p2.body.dara_kg, p2.body.kg], [201, 80, 540], "Parça 2: elle box_dara_kg=40 → 80 dara → 540 net");

  const p3 = await o.istek(
    "POST",
    "/api/yaghane/kabul/" + kabT.body.kabul.id + "/parca",
    {
      op_id: op(),
      ad_sifreli: await anahtar.adSifrele(AD_KEY, KISA, "Ayşe Demir"),
      kap: "cuval",
      kasa: 15,
      tartilan_kg: 450,
    },
    O
  );
  esit([p3.status, p3.body.kap, p3.body.dara_kg, p3.body.kg], [201, "cuval", 0, 450], "Parça 3: 15 çuval darasız → 450 net");

  // Parçalıda 3 parça da kabul.olusturma (09:15) sırasına yerleşti (B'nin ardında, C'nin önünde!)
  const gunTransit = await o.istek("GET", "/api/yaghane/gun", undefined, O);
  const transitSirasi = gunTransit.body.sira.filter((s) => s.durum === "sirada").map((s) => s.id);
  esit(
    transitSirasi,
    [sZ.body.id, parcaA.body.id, sB.body.id, p1.body.id, p2.body.id, p3.body.id, sC.body.id],
    "SIRA ADALETİ: transit 3 parça da 09:15 anıyla B ve C arasına sırayla yerleşti"
  );

  // Parça 1 için KAYIT_ALINDI parçalıda hemen tetiklenir
  const p1SmsOp = "sms:" + o.Y1 + ":" + p1.body.id + ":KAYIT_ALINDI";
  const p1TelSif = await anahtar.kayitSifrele(VERI_KEY, KISA, "sms_kuyruk", p1SmsOp, { tel: "905334445566" });
  const p1SmsK = await o.istek(
    "POST",
    "/api/yaghane/sms/kayit",
    { sira_id: p1.body.id, paketler: [{ tur: "KAYIT_ALINDI", tel_sifreli: p1TelSif }] },
    O
  );
  esit(p1SmsK.status, 201, "parçalı KAYIT_ALINDI eklendi");
  const p1Kuyruk = await o.db.prepare("SELECT tetik_zaman FROM sms_kuyruk WHERE op_id = ?").bind(p1SmsOp).first();
  check(p1Kuyruk && p1Kuyruk.tetik_zaman !== null, "parçalıda KAYIT_ALINDI hemen tetiklendi");

  // Transit kabulü kapat
  const kapat = await o.istek("POST", "/api/yaghane/kabul/" + kabT.body.kabul.id + "/kapat", { op_id: op() }, O);
  esit([kapat.status, kapat.body.durum, kapat.body.parca_sayisi, kapat.body.net_kg], [200, "tamam", 3, 1520], "transit kabul kapatıldı (3 parça, 1520 kg)");

  // /gun, /rapor ve /kokpit kabul alanları
  const gunSon = await o.istek("GET", "/api/yaghane/gun", undefined, O);
  const p1Gun = gunSon.body.sira.find((x) => x.id === p1.body.id);
  esit([p1Gun.kap, p1Gun.kabul_parca_sayisi, p1Gun.bidon_adet, p1Gun.bidon_lt], ["box", 3, 2, 55], "/gun satırında kap=box, kabul_parca_sayisi=3, bidon=2×55");
  esit(await anahtar.yerCoz(YER_KEY, KISA, p1Gun.yer_sifreli), "Beyoba", "yer_sifreli doğru anahtarla çözülür");
  const rapor = await o.istek("GET", "/api/yaghane/rapor", undefined, O);
  check(Array.isArray(rapor.body.yer_satirlari) && rapor.body.yer_satirlari.length === 3, "/rapor yer_satirlari 3 şifreli satır döner");
  const kokpit = await o.istek("GET", "/api/yaghane/kokpit", undefined, P);
  const p1Kokpit = kokpit.body.sira.find((x) => x.id === p1.body.id);
  esit([p1Kokpit.kap, p1Kokpit.kabul_parca_sayisi, p1Kokpit.bidon_adet, p1Kokpit.bidon_lt], ["box", 3, 2, 55], "/kokpit satırında kabul alanları var");

  // ---- Köprü modu (SMS_KOPRU_URL): "Sayın" atlanır, geri kalanı birebir ----
  const kopruEnv = { ...o.env, SMS_KOPRU_URL: "https://kopru.example.test/sms", SMS_KOPRU_ANAHTAR: "kp-gizli" };
  const kabK = await o.istek(
    "POST",
    "/api/yaghane/kabul",
    { op_id: op(), tur: "dokme", plaka_sifreli: await anahtar.plakaSifrele(PLAKA_KEY, KISA, "45 KP 303"), brut_kg: 1800 },
    O,
    kopruEnv
  );
  const pK = await o.istek(
    "POST",
    "/api/yaghane/kabul/" + kabK.body.kabul.id + "/parca",
    { op_id: op(), ad_sifreli: await anahtar.adSifrele(AD_KEY, KISA, "Hasan Özkan") },
    O,
    kopruEnv
  );
  const kSmsOp = "sms:" + o.Y1 + ":" + pK.body.id + ":KAYIT_ALINDI";
  const kTelSif = await anahtar.kayitSifrele(VERI_KEY, KISA, "sms_kuyruk", kSmsOp, { tel: "905359998877" });
  await o.istek(
    "POST",
    "/api/yaghane/sms/kayit",
    { sira_id: pK.body.id, paketler: [{ tur: "KAYIT_ALINDI", tel_sifreli: kTelSif }] },
    O,
    kopruEnv
  );
  kopruCagrilar.length = 0;
  await o.istek(
    "POST",
    "/api/yaghane/sira/" + pK.body.id + "/tartim",
    { op_id: op(), dara_kg: 1000 },
    O,
    kopruEnv
  );
  const kopruKayit = kopruCagrilar.find((c) => c.body.op_id === kSmsOp);
  check(Boolean(kopruKayit), "köprü modunda dara sonrası KAYIT_ALINDI otomatik gönderildi");
  check(
    kopruKayit &&
      !kopruKayit.body.mesaj.includes("Sayın") &&
      !kopruKayit.body.mesaj.includes("Hasan") &&
      kopruKayit.body.mesaj.startsWith("Örnek Yağhane: 12.12.2026 tarihinde toplam 800 kg hammaddeniz kabul edilmiştir."),
    "köprü modunda 'Sayın' atlanır, tarih ve net kg doğru"
  );

  // ---- D1 tam gizlilik dökümü (KVKK kırmızı çizgisi) ----
  const dokum = await tumDbDokumu(o.db);
  for (const yasak of ["Muammer", "Çerdin", "Ali Kaya", "Veli Yılmaz", "Ayşe Demir", "Hasan Özkan", "Girelli", "Beyoba", "45 TR 101", "45TR101", "45 TR 202", "45 KP 303", "905321112233", "5321112233", "5334445566", "5359998877"]) {
    check(!dokum.includes(yasak), "D1 dökümünde düz kişisel veri yok: " + yasak);
  }
  const olayDokum = JSON.stringify((await o.db.prepare("SELECT * FROM olay").all()).results || []);
  check(!olayDokum.includes("Muammer") && !olayDokum.includes("Girelli") && !olayDokum.includes("45 TR"), "olay tablosunda ad/yer/plaka yok");

  // ---- Rol, cihaz (YD11), yönetim (YD1) ve destek (YD9 C8) izinleri ----
  o.zaman(T0 + 50 * DK);
  esit((await o.istek("GET", "/api/yaghane/kabul", undefined, H)).status, 403, "havuzcu kullanıcısı GET /kabul 403");
  esit((await o.istek("POST", "/api/yaghane/kabul", { op_id: op(), tur: "dokme", brut_kg: 1500 }, H)).status, 403, "havuzcu kullanıcısı POST /kabul 403");

  // yonetim_patron = 1 iken kabul_acik ve box_dara_kg yalnız patrona açık
  esit((await o.istek("PUT", "/api/yaghane/ayar", { yonetim_patron: 1 }, P)).status, 200, "yonetim_patron=1 açıldı");
  esit((await o.istek("PUT", "/api/yaghane/ayar", { box_dara_kg: 40 }, O)).status, 403, "ofis yonetim_patron=1 iken box_dara_kg değiştiremez 403");
  esit((await o.istek("PUT", "/api/yaghane/ayar", { kabul_acik: 0 }, O)).status, 403, "ofis yonetim_patron=1 iken kabul_acik değiştiremez 403");
  esit((await o.istek("PUT", "/api/yaghane/ayar", { box_dara_kg: 38 }, P)).status, 200, "patron box_dara_kg günceller 200");

  // Cihaz eşleştirme yardımcısı
  async function cihazOturumuAc(rol) {
    const pCift = await eslesme.ecdhAnahtarUret();
    const gizli = eslesme.yeniGizliParca();
    const dav = await o.istek("POST", "/api/yaghane/cihazlar/davet", { ad: "Test " + rol, rol, patron_acik_anahtar: pCift.acik }, P);
    esit(dav.status, 201, "davet açıldı: " + rol);
    const cCift = await eslesme.ecdhAnahtarUret();
    const esl = await o.istek("POST", "/api/kur/esles", { belirtec: dav.body.belirtec, cihaz_acik_anahtar: cCift.acik });
    esit(esl.status, 200, "cihaz eşleşti: " + rol);
    const onayGovde = { patron_acik_anahtar: pCift.acik };
    if (dav.body.anahtarli) {
      onayGovde.sifreli_anahtar = await eslesme.anahtarPaketle(pCift.gizli, cCift.acik, SIR, {
        gizliParca: gizli,
        kisaAd: KISA,
        davetId: dav.body.id,
        patronAcik: pCift.acik,
      });
    }
    const onay = await o.istek("POST", "/api/yaghane/cihazlar/davet/" + dav.body.id + "/onayla", onayGovde, P);
    esit(onay.status, 200, "davet onaylandı: " + rol);
    const tam = await o.istek("POST", "/api/kur/tamamla", {
      belirtec: dav.body.belirtec,
      eslesme_jetonu: esl.body.eslesme_jetonu,
      kalici_depolama: true,
      surum: "zs-41",
    });
    esit(tam.status, 200, "cihaz oturumu açıldı: " + rol);
    return tam.cookie;
  }

  const cOfis = await cihazOturumuAc("ofis");
  const cKantar = await cihazOturumuAc("kantar");
  const cHavuz = await cihazOturumuAc("havuz");
  const cDolum = await cihazOturumuAc("dolum");
  const cTv = await cihazOturumuAc("tv");

  const kantarKabul = await o.istek(
    "POST",
    "/api/yaghane/kabul",
    { op_id: op(), tur: "dokme", brut_kg: 2100 },
    cKantar
  );
  esit(kantarKabul.status, 201, "kantar cihazı POST /kabul 201 izinli");
  const ofisParca = await o.istek(
    "POST",
    "/api/yaghane/kabul/" + kantarKabul.body.kabul.id + "/parca",
    { op_id: op(), ad_sifreli: await anahtar.adSifrele(AD_KEY, KISA, "Mehmet Kaya") },
    cOfis,
    undefined,
    // YD17 (M5-ii): cihaz oturumunda şifreli yazım X-Anahtar-Izi ile gelir (gerçek sayfa gönderir).
    { "X-Anahtar-Izi": ANAHTAR_IZI }
  );
  esit(ofisParca.status, 201, "ofis cihazı POST /kabul/:id/parca 201 izinli");

  for (const [rolAd, cerez] of [["havuz", cHavuz], ["dolum", cDolum], ["tv", cTv]]) {
    const rGet = await o.istek("GET", "/api/yaghane/kabul", undefined, cerez);
    const rPost = await o.istek("POST", "/api/yaghane/kabul", { op_id: op(), tur: "dokme", brut_kg: 1000 }, cerez);
    esit([rGet.status, rGet.body.hata], [403, "CIHAZ_YASAK"], rolAd + " cihazı GET /kabul 403 CIHAZ_YASAK");
    esit([rPost.status, rPost.body.hata], [403, "CIHAZ_YASAK"], rolAd + " cihazı POST /kabul 403 CIHAZ_YASAK");
  }

  // Destek oturumu kabul uçlarını kullanamaz (YD9 C8)
  esit((await o.istek("PUT", "/api/yaghane/ayar", { destek_izni: 1 }, P)).status, 200, "destek izni açıldı");
  const dGir = await o.istek("POST", "/api/destek/giris", { anahtar: DESTEK_ANAHTAR });
  esit(dGir.status, 200, "destek konsolu girişi");
  const dAc = await o.istek("POST", "/api/destek/yaghane/" + o.Y1 + "/oturum", {}, dGir.cookie);
  esit(dAc.status, 201, "destek oturumu açıldı");
  const dGet = await o.istek("GET", "/api/yaghane/kabul", undefined, dAc.cookie);
  const dPost = await o.istek("POST", "/api/yaghane/kabul", { op_id: op(), tur: "dokme", brut_kg: 1200 }, dAc.cookie);
  esit([dGet.status, dGet.body.hata], [403, "DESTEK_YASAK"], "destek oturumu GET /kabul 403 DESTEK_YASAK");
  esit([dPost.status, dPost.body.hata], [403, "DESTEK_YASAK"], "destek oturumu POST /kabul 403 DESTEK_YASAK");

  // ---- Ön dara (dökme: /kabul/:id/dara → /parca → SMS hemen tetiklenir) ve kabul iptal ----
  const kabOn = await o.istek(
    "POST",
    "/api/yaghane/kabul",
    { op_id: op(), tur: "dokme", plaka_sifreli: await anahtar.plakaSifrele(PLAKA_KEY, KISA, "45 OD 404"), brut_kg: 3000 },
    O
  );
  esit(kabOn.status, 201, "ön dara için dökme kabul açıldı");
  const onDara = await o.istek(
    "POST",
    "/api/yaghane/kabul/" + kabOn.body.kabul.id + "/dara",
    { op_id: op(), dara_kg: 1800 },
    O
  );
  esit([onDara.status, onDara.body.net_kg], [200, 1200], "ön dara 1800 → net 1200 kg");
  const onParca = await o.istek(
    "POST",
    "/api/yaghane/kabul/" + kabOn.body.kabul.id + "/parca",
    { op_id: op(), ad_sifreli: await anahtar.adSifrele(AD_KEY, KISA, "Kemal Sun") },
    O
  );
  esit([onParca.status, onParca.body.kg, onParca.body.net_kesin], [201, 1200, true], "ön daralı dökme parçada net_kesin = true");
  const onSmsOp = "sms:" + o.Y1 + ":" + onParca.body.id + ":KAYIT_ALINDI";
  const onTel = await anahtar.kayitSifrele(VERI_KEY, KISA, "sms_kuyruk", onSmsOp, { tel: "905361234567" });
  await o.istek("POST", "/api/yaghane/sms/kayit", { sira_id: onParca.body.id, paketler: [{ tur: "KAYIT_ALINDI", tel_sifreli: onTel }] }, O);
  const onKuyruk = await o.db.prepare("SELECT tetik_zaman FROM sms_kuyruk WHERE op_id = ?").bind(onSmsOp).first();
  check(Boolean(onKuyruk && onKuyruk.tetik_zaman !== null), "ön daralı dökmede KAYIT_ALINDI hemen tetiklendi");

  const kabBos = await o.istek(
    "POST",
    "/api/yaghane/kabul",
    { op_id: op(), tur: "parcali", plaka_sifreli: await anahtar.plakaSifrele(PLAKA_KEY, KISA, "45 IP 505") },
    O
  );
  const ipt = await o.istek("POST", "/api/yaghane/kabul/" + kabBos.body.kabul.id + "/iptal", { op_id: op() }, O);
  esit([ipt.status, ipt.body.durum], [200, "iptal"], "parçasız kabul iptal edilir");

  // ---- Temizlik (24 saat plaka, 90 gün kabul ve yer_sifreli) ----
  await temizle(o.db, T0 + 25 * SAAT);
  const kab25 = await o.db.prepare("SELECT plaka_sifreli FROM kabul WHERE id = ?").bind(kabA.body.kabul.id).first();
  const sira25 = await o.db.prepare("SELECT yer_sifreli FROM sira WHERE id = ?").bind(parcaA.body.id).first();
  esit(kab25.plaka_sifreli, null, "25 saat sonra kabul.plaka_sifreli temizlenir");
  check(Boolean(sira25 && sira25.yer_sifreli), "25 saat sonra sira.yer_sifreli korunur (90 gün)");

  await temizle(o.db, T0 + 91 * GUN);
  const kab91 = await o.db.prepare("SELECT id FROM kabul WHERE id = ?").bind(kabA.body.kabul.id).first();
  const sira91 = await o.db.prepare("SELECT id FROM sira WHERE id = ?").bind(parcaA.body.id).first();
  esit([kab91, sira91], [null, null], "91 gün sonra kabul ve sira (yer_sifreli dahil) silinir");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD12 mal kabul akışı (sunucu)");
process.exit(bad ? 1 : 0);
