// YD14 — Kayıtlı araçlar ve parçalı malda sıralı (fark) tartım sunucu testleri:
// 1) Göçsüz şema: /gun ayar.arac.goc=false, /arac* 503 GOC_GEREKLI, temizlik bozulmaz.
// 2) goc-arac.sql: yalnız schema.sql üzerine de uygulanır (D1 hepsi-ya-hiç), tekrar çalıştırma hatasız.
// 3) Kayıtlı araç CRUD + op_id tekrar koruması + ANAHTAR_YOK + K7 X-Anahtar-Izi kilidi.
// 4) Yetki tablosu: patron/ofis (yonetim_patron=1 iken bile!), ofis cihazı, kantar cihazı (PUT/DELETE 403,
//    POST /bos-agirlik 200), havuz/dolum/tv cihazı 403 CIHAZ_YASAK, havuzcu 403 YETKI_YOK, destek 403 DESTEK_YASAK.
// 5) Parçalı fark tartımı: 3 parça örneği (3450 → 2780 → 2250 → 1850), kabul_meta (arac_turu_sifreli),
//    kayitli_bos, kucuk_kantar (brütlü ve brütsüz), sunucu doğrulamaları, 0 parçalı iptal / 1+ parçalı 409.
// 6) Saatlik temizlik: kabul_meta.arac_turu_sifreli 24s'te NULL, kabul_meta & kabul_tartim 90g'de silinir, arac KALICI.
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
const TUZ = "test-gizli-tuz-yd14-0123456789abcdef012345";
const DESTEK_ANAHTAR = "destek-konsol-anahtari-yd14-en-az-32-karakter";
const T0 = Date.parse("2026-12-14T06:00:00Z"); // 14.12.2026 09:00 Türkiye
const DK = 60 * 1000;
const SAAT = 60 * DK;
const GUN = 24 * SAAT;

const ON_GOCLER = [
  "goc-sms.sql",
  "goc-istasyon.sql",
  "goc-yetki.sql",
  "goc-stok.sql",
  "goc-destek.sql",
  "goc-cihaz.sql",
  "goc-kabul.sql",
];

let opSayac = 1;
const op = () => "op-yd14-" + opSayac++;

async function ortamKur(gocArac = true, onGocler = ON_GOCLER) {
  sutunOnbellegiSifirla();
  const db = new D1();
  db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
  for (const g of onGocler) {
    db.exec(readFileSync(join(dir, g), "utf8"));
  }
  if (gocArac) {
    db.exec(readFileSync(join(dir, "goc-arac.sql"), "utf8"));
  }
  const a1 = tohum.argumanlar([
    "--fabrika",
    "Ortahan Yağhane",
    "--kisa",
    "ortahan",
    "--ofis",
    "ofis1",
    "--havuzcu",
    "havuz1",
    "--tekrar",
    "2000",
  ]);
  db.exec(await tohum.tohumSql(a1, { ofis: "ofis-sifresi-1", havuzcu: "havuz-sifresi-1" }, T0));
  const Y1 = (await db.prepare("SELECT id FROM yaghane WHERE kisa_ad = 'ortahan'").first()).id;
  const env = {
    DB: db,
    GIZLI_TUZ: TUZ,
    SITE_ORIGIN: SITE,
    DESTEK_ANAHTARI: DESTEK_ANAHTAR,
  };
  let simdi = T0;
  async function istek(yontem, yol, govde, cerez, ekBaslik = {}) {
    const headers = { "CF-Connecting-IP": "203.0.113.14", Origin: SITE, ...ekBaslik };
    if (cerez) {
      headers.Cookie = cerez;
    }
    const init = { method: yontem, headers };
    if (govde !== undefined) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(govde);
    }
    const ctx = {
      isler: [],
      waitUntil(p) {
        this.isler.push(p);
      },
    };
    const r = await handle(new Request(SITE + yol, init), env, ctx, simdi);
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
  };
}

async function cihazEsle(o, patronCerez, { ad, rol, sir }) {
  const pCift = await eslesme.ecdhAnahtarUret();
  const gizliParca = eslesme.yeniGizliParca();
  const d1 = await o.istek(
    "POST",
    "/api/yaghane/cihazlar/davet",
    { ad, rol, patron_acik_anahtar: pCift.acik },
    patronCerez
  );
  check(d1.status === 201, "davet açıldı: " + rol);
  const cCift = await eslesme.ecdhAnahtarUret();
  const e1 = await o.istek("POST", "/api/kur/esles", {
    belirtec: d1.body.belirtec,
    cihaz_acik_anahtar: cCift.acik,
  });
  check(e1.status === 200, "eşleşti: " + rol);
  const onayGovde = { patron_acik_anahtar: pCift.acik };
  if (d1.body.anahtarli) {
    onayGovde.sifreli_anahtar = await eslesme.anahtarPaketle(pCift.gizli, cCift.acik, sir, {
      gizliParca,
      kisaAd: "ortahan",
      davetId: d1.body.id,
      patronAcik: pCift.acik,
    });
  }
  const on = await o.istek("POST", "/api/yaghane/cihazlar/davet/" + d1.body.id + "/onayla", onayGovde, patronCerez);
  check(on.status === 200, "davet onaylandı: " + rol);
  const tam = await o.istek("POST", "/api/kur/tamamla", {
    belirtec: d1.body.belirtec,
    eslesme_jetonu: e1.body.eslesme_jetonu,
    kalici_depolama: true,
    surum: "zs-46",
  });
  check(tam.status === 200 && Boolean(tam.cookie), "cihaz kuruldu: " + rol);
  return tam.cookie;
}

const SIR = anahtar.yeniSir();
const KISA = "ortahan";
const ANAHTAR_IZI = await anahtar.iz(SIR, KISA);
const AD_KEY = await anahtar.adAnahtari(SIR, KISA);
const PLAKA_KEY = await anahtar.plakaAnahtari(SIR, KISA);
const ARAC_KEY = await anahtar.aracAnahtari(SIR, KISA);

// ===================================================================== 1) Göçsüz şema
{
  const o = await ortamKur(false);
  const O = await o.giris("ofis1", "ofis-sifresi-1");
  const gun = await o.istek("GET", "/api/yaghane/gun", undefined, O);
  esit(gun.status, 200, "göçsüz /gun 200");
  esit(gun.body.ayar.arac, { goc: false }, "göçsüz /gun ayar.arac.goc=false");
  const g1 = await o.istek("GET", "/api/yaghane/arac", undefined, O);
  esit([g1.status, g1.body.hata], [503, "GOC_GEREKLI"], "göçsüz GET /arac 503 GOC_GEREKLI");
  const p1 = await o.istek("POST", "/api/yaghane/arac", { op_id: op(), veri_sifreli: "1." + "A".repeat(48) }, O);
  esit([p1.status, p1.body.hata], [503, "GOC_GEREKLI"], "göçsüz POST /arac 503 GOC_GEREKLI");
  const u1 = await o.istek("PUT", "/api/yaghane/arac/1", { veri_sifreli: "1." + "A".repeat(48) }, O);
  esit([u1.status, u1.body.hata], [503, "GOC_GEREKLI"], "göçsüz PUT /arac/1 503 GOC_GEREKLI");
  const b1 = await o.istek("POST", "/api/yaghane/arac/1/bos-agirlik", { op_id: op(), veri_sifreli: "1." + "A".repeat(48) }, O);
  esit([b1.status, b1.body.hata], [503, "GOC_GEREKLI"], "göçsüz POST /arac/1/bos-agirlik 503 GOC_GEREKLI");
  const d1 = await o.istek("DELETE", "/api/yaghane/arac/1", undefined, O);
  esit([d1.status, d1.body.hata], [503, "GOC_GEREKLI"], "göçsüz DELETE /arac/1 503 GOC_GEREKLI");
  let temizHata = null;
  try {
    await temizle(o.db, T0 + 2 * GUN);
  } catch (e) {
    temizHata = e;
  }
  esit(temizHata, null, "göçsüz temizlik hata vermez");
}

// ===================================================================== 2) Göç: D1 hepsi-ya-hiç + tekrar çalıştırma
{
  const o = await ortamKur(true, []);
  let tekrarHata = null;
  try {
    o.db.exec(readFileSync(join(dir, "goc-arac.sql"), "utf8"));
  } catch (e) {
    tekrarHata = e;
  }
  esit(tekrarHata, null, "goc-arac.sql yalnız schema.sql üstüne ve ikinci kez hatasız çalışır");
  const O = await o.giris("ofis1", "ofis-sifresi-1");
  const gun = await o.istek("GET", "/api/yaghane/gun", undefined, O);
  esit(gun.body.ayar.arac, { goc: true }, "göç sonrası ayar.arac.goc=true");
}

// ===================================================================== 3) CRUD, ANAHTAR_YOK, K7 ve Yetki Tablosu
{
  const o = await ortamKur(true);
  const O = await o.giris("ofis1", "ofis-sifresi-1");
  const H = await o.giris("havuz1", "havuz-sifresi-1");
  const pk = await o.istek(
    "POST",
    "/api/yaghane/kullanicilar",
    { kullanici_adi: "patron1", sifre: "patron-sifresi-1", rol: "patron" },
    O
  );
  esit(pk.status, 201, "patron1 oluşturuldu");
  const P = await o.giris("patron1", "patron-sifresi-1");

  const transitVeri = await anahtar.aracSifrele(ARAC_KEY, KISA, {
    v: 1,
    plaka: "45 ABC 467",
    tur: "Transit",
    gelis_sekli: "parcali",
    fabrika_araci: true,
    bos_kg: 1850,
    not: "Köy toplama aracı",
  });

  // Anahtar henüz kurulmamışsa 409 ANAHTAR_YOK
  const anahtarsiz = await o.istek("POST", "/api/yaghane/arac", { op_id: op(), veri_sifreli: transitVeri }, O);
  esit([anahtarsiz.status, anahtarsiz.body.hata], [409, "ANAHTAR_YOK"], "fabrika anahtarı yokken POST /arac 409 ANAHTAR_YOK");

  // Fabrika anahtarını kaydet + yonetim_patron = 1 aç
  esit((await o.istek("PUT", "/api/yaghane/anahtar", { iz: ANAHTAR_IZI }, P)).status, 200, "fabrika anahtarı kaydedildi");
  esit((await o.istek("PUT", "/api/yaghane/ayar", { yonetim_patron: 1, kabul_acik: 1, box_dara_kg: 35, destek_izni: 1 }, P)).status, 200, "ayarlar açıldı");

  // K7 yanlış X-Anahtar-Izi → 409 ANAHTAR_UYUSMAZ
  const yanlisIz = await o.istek(
    "POST",
    "/api/yaghane/arac",
    { op_id: op(), veri_sifreli: transitVeri },
    O,
    { "X-Anahtar-Izi": "YANLISIZ000" }
  );
  esit([yanlisIz.status, yanlisIz.body.hata], [409, "ANAHTAR_UYUSMAZ"], "K7: yanlış X-Anahtar-Izi 409 ANAHTAR_UYUSMAZ");

  // Geçersiz şifreli biçim → 400
  const duz = await o.istek("POST", "/api/yaghane/arac", { op_id: op(), veri_sifreli: "45 ABC 467" }, O);
  esit(duz.status, 400, "düz veri_sifreli reddedilir (400)");

  // Ofis kullanıcısı (yonetim_patron = 1 iken bile!) ekleyebilir, düzenleyebilir, silebilir
  const opEkle = op();
  const ekle1 = await o.istek(
    "POST",
    "/api/yaghane/arac",
    { op_id: opEkle, veri_sifreli: transitVeri },
    O,
    { "X-Anahtar-Izi": ANAHTAR_IZI }
  );
  esit(ekle1.status, 201, "ofis (yonetim_patron=1 iken) kayıtlı araç ekledi (201)");
  esit(ekle1.body.arac.anahtar_izi, ANAHTAR_IZI, "arac.anahtar_izi sunucudan yazıldı");
  const aracId = ekle1.body.arac.id;

  // Aynı op_id tekrarı yeni satır açmaz
  const ekleTekrar = await o.istek(
    "POST",
    "/api/yaghane/arac",
    { op_id: opEkle, veri_sifreli: transitVeri },
    O,
    { "X-Anahtar-Izi": ANAHTAR_IZI }
  );
  esit([ekleTekrar.status, ekleTekrar.body.tekrar, ekleTekrar.body.arac.id], [201, true, aracId], "op_id tekrar koruması çalıştı");

  // Ofis PUT düzenler
  const transitGuncel = await anahtar.aracSifrele(ARAC_KEY, KISA, {
    v: 1,
    plaka: "45 ABC 467",
    tur: "Transit",
    gelis_sekli: "parcali",
    fabrika_araci: true,
    bos_kg: 1860,
    not: "Güncellendi",
  });
  const duzelt1 = await o.istek(
    "PUT",
    "/api/yaghane/arac/" + aracId,
    { veri_sifreli: transitGuncel },
    O,
    { "X-Anahtar-Izi": ANAHTAR_IZI }
  );
  esit(duzelt1.status, 200, "ofis (yonetim_patron=1 iken) PUT /arac/:id 200");

  // Cihazları eşle: ofis, kantar, havuz, dolum, tv
  const C_OFIS = await cihazEsle(o, P, { ad: "Ofis PC", rol: "ofis", sir: SIR });
  const C_KANTAR = await cihazEsle(o, P, { ad: "Kantar 1", rol: "kantar", sir: SIR });
  const C_HAVUZ = await cihazEsle(o, P, { ad: "Havuz 1", rol: "havuz", sir: SIR });
  const C_DOLUM = await cihazEsle(o, P, { ad: "Dolum 1", rol: "dolum", sir: SIR });
  const C_TV = await cihazEsle(o, P, { ad: "TV 1", rol: "tv", sir: SIR });

  // Destek oturumu aç
  const kGiris = await o.istek("POST", "/api/destek/giris", { anahtar: DESTEK_ANAHTAR });
  esit(kGiris.status, 200, "destek konsolu girişi");
  const dAc = await o.istek("POST", "/api/destek/yaghane/" + o.Y1 + "/oturum", {}, kGiris.cookie);
  esit(dAc.status, 201, "destek oturumu açıldı");
  const D_OTURUM = dAc.cookie;

  // Kantar cihazı: GET 200, POST 201, POST /bos-agirlik 200, PUT 403 CIHAZ_YASAK, DELETE 403 CIHAZ_YASAK
  const kGet = await o.istek("GET", "/api/yaghane/arac", undefined, C_KANTAR);
  esit([kGet.status, kGet.body.araclar.length], [200, 1], "kantar cihazı GET /arac 200");
  const kamyonVeri = await anahtar.aracSifrele(ARAC_KEY, KISA, {
    v: 1,
    plaka: "09 KMY 88",
    tur: "Kamyon",
    gelis_sekli: "dokme",
    fabrika_araci: false,
    bos_kg: null,
    not: "",
  });
  const kPost = await o.istek(
    "POST",
    "/api/yaghane/arac",
    { op_id: op(), veri_sifreli: kamyonVeri },
    C_KANTAR,
    { "X-Anahtar-Izi": ANAHTAR_IZI }
  );
  esit(kPost.status, 201, "kantar cihazı POST /arac ('Bu aracı kaydet') 201");
  const kPut = await o.istek(
    "PUT",
    "/api/yaghane/arac/" + aracId,
    { veri_sifreli: transitGuncel },
    C_KANTAR,
    { "X-Anahtar-Izi": ANAHTAR_IZI }
  );
  esit([kPut.status, kPut.body.hata], [403, "CIHAZ_YASAK"], "kantar cihazı PUT /arac/:id 403 CIHAZ_YASAK");
  const kDel = await o.istek("DELETE", "/api/yaghane/arac/" + aracId, undefined, C_KANTAR);
  esit([kDel.status, kDel.body.hata], [403, "CIHAZ_YASAK"], "kantar cihazı DELETE /arac/:id 403 CIHAZ_YASAK");

  const transitBosGuncel = await anahtar.aracSifrele(ARAC_KEY, KISA, {
    v: 1,
    plaka: "45 ABC 467",
    tur: "Transit",
    gelis_sekli: "parcali",
    fabrika_araci: true,
    bos_kg: 1920,
    not: "Güncellendi",
  });
  const kBos = await o.istek(
    "POST",
    "/api/yaghane/arac/" + aracId + "/bos-agirlik",
    { op_id: op(), veri_sifreli: transitBosGuncel },
    C_KANTAR,
    { "X-Anahtar-Izi": ANAHTAR_IZI }
  );
  esit(kBos.status, 200, "kantar cihazı POST /arac/:id/bos-agirlik 200");
  const cozulmus = await anahtar.aracCoz(ARAC_KEY, KISA, kBos.body.arac.veri_sifreli);
  esit(cozulmus.bos_kg, 1920, "kantar boş ağırlık güncellemesi şifreli olarak saklandı");

  // Ofis cihazı: PUT ve DELETE 200
  esit(
    (await o.istek("PUT", "/api/yaghane/arac/" + kPost.body.arac.id, { veri_sifreli: kamyonVeri }, C_OFIS, { "X-Anahtar-Izi": ANAHTAR_IZI })).status,
    200,
    "ofis cihazı PUT /arac/:id 200"
  );
  esit((await o.istek("DELETE", "/api/yaghane/arac/" + kPost.body.arac.id, undefined, C_OFIS)).status, 200, "ofis cihazı DELETE /arac/:id 200");

  // Havuz, dolum, tv cihazları: tüm 5 uç 403 CIHAZ_YASAK
  for (const [ad, cerez] of [
    ["havuz", C_HAVUZ],
    ["dolum", C_DOLUM],
    ["tv", C_TV],
  ]) {
    esit((await o.istek("GET", "/api/yaghane/arac", undefined, cerez)).body.hata, "CIHAZ_YASAK", ad + " GET /arac 403 CIHAZ_YASAK");
    esit((await o.istek("POST", "/api/yaghane/arac", { op_id: op(), veri_sifreli: kamyonVeri }, cerez)).body.hata, "CIHAZ_YASAK", ad + " POST /arac 403");
    esit((await o.istek("PUT", "/api/yaghane/arac/" + aracId, { veri_sifreli: kamyonVeri }, cerez)).body.hata, "CIHAZ_YASAK", ad + " PUT /arac 403");
    esit((await o.istek("POST", "/api/yaghane/arac/" + aracId + "/bos-agirlik", { op_id: op(), veri_sifreli: kamyonVeri }, cerez)).body.hata, "CIHAZ_YASAK", ad + " POST /bos-agirlik 403");
    esit((await o.istek("DELETE", "/api/yaghane/arac/" + aracId, undefined, cerez)).body.hata, "CIHAZ_YASAK", ad + " DELETE /arac 403");
  }

  // Havuzcu kullanıcısı: tüm 5 uç 403 YETKI_YOK
  esit((await o.istek("GET", "/api/yaghane/arac", undefined, H)).body.hata, "YETKI_YOK", "havuzcu GET /arac 403 YETKI_YOK");
  esit((await o.istek("POST", "/api/yaghane/arac", { op_id: op(), veri_sifreli: kamyonVeri }, H)).body.hata, "YETKI_YOK", "havuzcu POST /arac 403");
  esit((await o.istek("PUT", "/api/yaghane/arac/" + aracId, { veri_sifreli: kamyonVeri }, H)).body.hata, "YETKI_YOK", "havuzcu PUT /arac 403");
  esit((await o.istek("POST", "/api/yaghane/arac/" + aracId + "/bos-agirlik", { op_id: op(), veri_sifreli: kamyonVeri }, H)).body.hata, "YETKI_YOK", "havuzcu POST /bos-agirlik 403");
  esit((await o.istek("DELETE", "/api/yaghane/arac/" + aracId, undefined, H)).body.hata, "YETKI_YOK", "havuzcu DELETE /arac 403");

  // Destek oturumu (YD9 C8): tüm 5 uç 403 DESTEK_YASAK
  esit((await o.istek("GET", "/api/yaghane/arac", undefined, D_OTURUM)).body.hata, "DESTEK_YASAK", "destek GET /arac 403 DESTEK_YASAK");
  esit((await o.istek("POST", "/api/yaghane/arac", { op_id: op(), veri_sifreli: kamyonVeri }, D_OTURUM)).body.hata, "DESTEK_YASAK", "destek POST /arac 403");
  esit((await o.istek("PUT", "/api/yaghane/arac/" + aracId, { veri_sifreli: kamyonVeri }, D_OTURUM)).body.hata, "DESTEK_YASAK", "destek PUT /arac 403");
  esit((await o.istek("POST", "/api/yaghane/arac/" + aracId + "/bos-agirlik", { op_id: op(), veri_sifreli: kamyonVeri }, D_OTURUM)).body.hata, "DESTEK_YASAK", "destek POST /bos-agirlik 403");
  esit((await o.istek("DELETE", "/api/yaghane/arac/" + aracId, undefined, D_OTURUM)).body.hata, "DESTEK_YASAK", "destek DELETE /arac 403");

  // Patron silme ve olmayan ID 404
  esit((await o.istek("DELETE", "/api/yaghane/arac/99999", undefined, P)).status, 404, "olmayan araç DELETE 404");
  esit((await o.istek("PUT", "/api/yaghane/arac/99999", { veri_sifreli: kamyonVeri }, P, { "X-Anahtar-Izi": ANAHTAR_IZI })).status, 404, "olmayan araç PUT 404");

  // ===================================================================== 4) Parçalı fark tartımı (3 parça) + kabul_meta + temizlik
  const plakaSif = await anahtar.plakaSifrele(PLAKA_KEY, KISA, "45 ABC 467");
  const turSif = await anahtar.aracTuruSifrele(ARAC_KEY, KISA, "Transit");
  const ad1 = await anahtar.adSifrele(AD_KEY, KISA, "Ali Kaya");
  const ad2 = await anahtar.adSifrele(AD_KEY, KISA, "Veli Yılmaz");
  const ad3 = await anahtar.adSifrele(AD_KEY, KISA, "Ayşe Demir");

  const kAc = await o.istek(
    "POST",
    "/api/yaghane/kabul",
    {
      op_id: op(),
      tur: "parcali",
      plaka_sifreli: plakaSif,
      arac_turu_sifreli: turSif,
      brut_kg: 3450,
      tartim_kaynak: "ELLE",
    },
    C_KANTAR,
    { "X-Anahtar-Izi": ANAHTAR_IZI }
  );
  esit(kAc.status, 201, "parçalı kabul ilk dolu tartımla (3450 kg) açıldı");
  esit(kAc.body.kabul.son_tartim_kg, 3450, "kabul.son_tartim_kg = 3450");
  esit(kAc.body.kabul.arac_turu_sifreli, turSif, "kabul.arac_turu_sifreli döndü");
  const kid = kAc.body.kabul.id;

  // Geçersiz fark doğrulamaları
  const hBuyuk = await o.istek(
    "POST",
    "/api/yaghane/kabul/" + kid + "/parca",
    { op_id: op(), ad_sifreli: ad1, kap: "box", kasa: 2, tartim_yontemi: "fark", onceki_kg: 3450, yeni_kg: 3500, tartilan_kg: 50 },
    C_KANTAR,
    { "X-Anahtar-Izi": ANAHTAR_IZI }
  );
  esit(hBuyuk.status, 400, "yeni_kg > onceki_kg → 400");

  const hUyusmaz = await o.istek(
    "POST",
    "/api/yaghane/kabul/" + kid + "/parca",
    { op_id: op(), ad_sifreli: ad1, kap: "box", kasa: 2, tartim_yontemi: "fark", onceki_kg: 3450, yeni_kg: 2780, tartilan_kg: 500 },
    C_KANTAR,
    { "X-Anahtar-Izi": ANAHTAR_IZI }
  );
  esit(hUyusmaz.status, 400, "tartilan_kg farkla uyuşmuyorsa → 400");

  // 1. parça: 3450 → 2780 (fark 670, 2 box × 35 = 70 dara → net 600)
  const parca1 = await o.istek(
    "POST",
    "/api/yaghane/kabul/" + kid + "/parca",
    {
      op_id: op(),
      ad_sifreli: ad1,
      kap: "box",
      kasa: 2,
      tartim_yontemi: "fark",
      onceki_kg: 3450,
      yeni_kg: 2780,
      tartilan_kg: 670,
      kg: 600,
    },
    C_KANTAR,
    { "X-Anahtar-Izi": ANAHTAR_IZI }
  );
  esit([parca1.status, parca1.body.kg, parca1.body.son_tartim_kg, parca1.body.tartim_yontemi], [201, 600, 2780, "fark"], "1. parça fark tartımı: net 600, son 2780");

  // 1+ parça varken iptal 409
  esit((await o.istek("POST", "/api/yaghane/kabul/" + kid + "/iptal", { op_id: op() }, C_KANTAR)).status, 409, "1+ parçalı kabul iptal edilemez (409)");

  // 2. parça: 2780 → 2250 (fark 530, çuval → net 530)
  const parca2 = await o.istek(
    "POST",
    "/api/yaghane/kabul/" + kid + "/parca",
    {
      op_id: op(),
      ad_sifreli: ad2,
      kap: "cuval",
      kasa: 10,
      tartim_yontemi: "fark",
      onceki_kg: 2780,
      yeni_kg: 2250,
      tartilan_kg: 530,
      kg: 530,
    },
    C_KANTAR,
    { "X-Anahtar-Izi": ANAHTAR_IZI }
  );
  esit([parca2.status, parca2.body.kg, parca2.body.son_tartim_kg], [201, 530, 2250], "2. parça fark tartımı: net 530, son 2250");

  // 3. parça (son): 2250 → 1850 (fark 400, kasa → net 400)
  const parca3 = await o.istek(
    "POST",
    "/api/yaghane/kabul/" + kid + "/parca",
    {
      op_id: op(),
      ad_sifreli: ad3,
      kap: "kasa",
      kasa: 15,
      tartim_yontemi: "fark",
      onceki_kg: 2250,
      yeni_kg: 1850,
      tartilan_kg: 400,
      kg: 400,
    },
    C_KANTAR,
    { "X-Anahtar-Izi": ANAHTAR_IZI }
  );
  esit([parca3.status, parca3.body.kg, parca3.body.son_tartim_kg], [201, 400, 1850], "3. parça fark tartımı: net 400, son 1850");

  // Kapatma dara_kg >= brut_kg → 400
  esit((await o.istek("POST", "/api/yaghane/kabul/" + kid + "/kapat", { op_id: op(), dara_kg: 3450 }, C_KANTAR)).status, 400, "kapat: dara_kg >= brut_kg → 400");

  // Kapatma dara_kg = 1850 → 200, net_kg = 1530
  const kapat = await o.istek("POST", "/api/yaghane/kabul/" + kid + "/kapat", { op_id: op(), dara_kg: 1850 }, C_KANTAR);
  esit([kapat.status, kapat.body.net_kg, kapat.body.dara_kg, kapat.body.parca_sayisi], [200, 1530, 1850, 3], "kapat: net 1530, dara 1850, 3 parça");

  // /gun cevabında kabul tartimlar ve son_tartim_kg
  const gunSon = await o.istek("GET", "/api/yaghane/gun", undefined, C_KANTAR);
  const kSatir = gunSon.body.kabuller.find((x) => x.id === kid);
  esit([kSatir.brut_kg, kSatir.dara_kg, kSatir.net_kg, kSatir.son_tartim_kg, kSatir.tartimlar.length], [3450, 1850, 1530, 1850, 3], "/gun kabul: brüt 3450, dara 1850, net 1530, 3 ara tartım");

  // Brütsüz (tartımsız küçük kantara geçiş) + 0 parçalı kabul iptali
  const kTartimsiz = await o.istek(
    "POST",
    "/api/yaghane/kabul",
    { op_id: op(), tur: "parcali", plaka_sifreli: plakaSif, tartim_kaynak: "ELLE" },
    C_KANTAR,
    { "X-Anahtar-Izi": ANAHTAR_IZI }
  );
  esit([kTartimsiz.status, kTartimsiz.body.kabul.brut_kg, kTartimsiz.body.kabul.son_tartim_kg], [201, null, null], "tartımsız parçalı kabul açıldı");
  const kucukParca = await o.istek(
    "POST",
    "/api/yaghane/kabul/" + kTartimsiz.body.kabul.id + "/parca",
    { op_id: op(), ad_sifreli: ad1, kap: "cuval", kasa: 5, tartim_yontemi: "kucuk_kantar", tartilan_kg: 300, kg: 300 },
    C_KANTAR,
    { "X-Anahtar-Izi": ANAHTAR_IZI }
  );
  esit([kucukParca.status, kucukParca.body.son_tartim_kg, kucukParca.body.tartim_yontemi], [201, null, "kucuk_kantar"], "brütsüz küçük kantar parça kaydı 201");

  const kBosIptal = await o.istek(
    "POST",
    "/api/yaghane/kabul",
    { op_id: op(), tur: "parcali", plaka_sifreli: plakaSif, brut_kg: 2900 },
    C_KANTAR,
    { "X-Anahtar-Izi": ANAHTAR_IZI }
  );
  esit((await o.istek("POST", "/api/yaghane/kabul/" + kBosIptal.body.kabul.id + "/iptal", { op_id: op() }, C_KANTAR)).status, 200, "D1: 0 parçalı kabul iptal edilir (200)");

  // ===================================================================== 5) Temizlik: 24s / 90g (arac tablosu KALICI)
  await temizle(o.db, T0 + 25 * SAAT);
  const meta24 = await o.db.prepare("SELECT arac_turu_sifreli FROM kabul_meta WHERE kabul_id = ?").bind(kid).first();
  esit(meta24.arac_turu_sifreli, null, "24 saat sonra kabul_meta.arac_turu_sifreli NULL oldu");
  const arac24 = await o.db.prepare("SELECT COUNT(*) AS n FROM arac").first();
  esit(arac24.n, 1, "24 saat temizliği kayıtlı arac tablosuna dokunmaz");

  await temizle(o.db, T0 + 91 * GUN);
  esit((await o.db.prepare("SELECT COUNT(*) AS n FROM kabul_meta").first()).n, 0, "90 gün sonra kabul_meta silindi");
  esit((await o.db.prepare("SELECT COUNT(*) AS n FROM kabul_tartim").first()).n, 0, "90 gün sonra kabul_tartim silindi");
  esit((await o.db.prepare("SELECT COUNT(*) AS n FROM arac").first()).n, 1, "90 gün sonra kayıtlı arac tablosu HÂLÂ durur (kalıcı)");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD14 kayıtlı araçlar ve parçalı fark tartımı (sunucu)");
process.exit(bad ? 1 : 0);
