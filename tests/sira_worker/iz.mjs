// YD15 — İz kaydı, personel kartları, ortak cihaz nöbeti ve 10 dk kendi kaydını düzeltme sunucu testleri.
// 1) Göçsüz şema: /gun ayar.iz.goc=false, yeni uçlar 503 GOC_GEREKLI, temizlik bozulmaz.
// 2) goc-iz.sql: mevcut olay satırları ve kimlikleri birebir korunur (önce/sonra sayı eşit), yeni 9 kod açık,
//    bilinmeyen kod CHECK ile reddedilir.
// 3) Personel CRUD, kart yenileme (eski QR ve kısa kod iptal), Pasif (adı korur) vs Sil (kalıcı siler, izde silindi),
//    yetki tablosu (yonetim_patron=1, cihazlar 403 CIHAZ_YASAK, havuzcu 403 YETKI_YOK, destek 403 DESTEK_YASAK).
// 4) Ortak cihaz + nöbet: ortak kantar nöbetsiz 409 NOBET_GEREKLI, QR / kısa kod / seçimle başlatma, bitir,
//    anahtarsız havuzda yalnız QR + 4 haneli kısa kod + 15 deneme hız sınırı, ortak havuz/dolum nöbetsiz
//    çevrimdışı kuyruk yazımı kabul edilir (islem='nobetsiz'), 12 saat ve 05:00 gün başı kendiliğinden bitiş.
// 5) 10 dk kendi kaydını düzeltme: 9:59 geçer + duzeltme_no artar, 10:01 403 DUZELTME_SURESI_DOLDU,
//    başka cihaz 403 BASKA_CIHAZ, başka nöbet 403 BASKA_PERSONEL, işleniyor 409 CAKISMA, ofis süresiz,
//    SMS gönderilmiş kayıt düzeltmesi tekrar SMS atmaz ve /olaylar uyarısına düşer.
// 6) Karar 1: /olaylar ve okunmamis yalnız kritik uyarılar (+ sms'li KAYIT_DUZELTILDI), 28 kodun tamamı /iz'de.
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
const A = await import(join(root, "web/sira/yaghane/js/anahtar.js"));
const E = await import(join(root, "web/sira/yaghane/js/eslesme.js"));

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
const TUZ = "test-gizli-tuz-yd15-0123456789abcdef012345";
const DESTEK_ANAHTAR = "destek-konsol-anahtari-yd15-en-az-32-karakter";
const T0 = Date.parse("2026-12-14T06:00:00Z"); // 14.12.2026 09:00 Türkiye
const SN = 1000;
const DK = 60 * SN;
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
  "goc-arac.sql",
];

let opSayac = 1;
const op = () => "op-yd15-" + opSayac++;

async function ortamKur(gocIz = true) {
  sutunOnbellegiSifirla();
  const db = new D1();
  db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
  for (const g of ON_GOCLER) {
    db.exec(readFileSync(join(dir, g), "utf8"));
  }
  if (gocIz) {
    db.exec(readFileSync(join(dir, "goc-iz.sql"), "utf8"));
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
  db.exec("UPDATE kullanici SET patron = 1 WHERE kullanici_adi = 'ofis1'");
  const Y1 = (await db.prepare("SELECT id FROM yaghane WHERE kisa_ad = 'ortahan'").first()).id;
  const env = {
    DB: db,
    GIZLI_TUZ: TUZ,
    SITE_ORIGIN: SITE,
    DESTEK_ANAHTARI: DESTEK_ANAHTAR,
  };
  let simdi = T0;
  async function istek(yontem, yol, govde, cerez, ek = {}, ip = "203.0.113.51") {
    const headers = { "CF-Connecting-IP": ip, Origin: SITE, ...ek };
    if (cerez) {
      headers.Cookie = cerez;
    }
    const init = { method: yontem, headers };
    if (govde !== undefined) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(govde);
    }
    const res = await handle(new Request(SITE + yol, init), env, { waitUntil() {} }, simdi);
    const text = await res.text();
    const cookie = (res.headers.get("set-cookie") || "").split(";")[0];
    return { status: res.status, body: text ? JSON.parse(text) : null, cookie };
  }
  const zaman = (t) => {
    simdi = t;
  };
  const P = (await istek("POST", "/api/yaghane/giris", { kullanici_adi: "ofis1", sifre: "ofis-sifresi-1" })).cookie;
  const H = (await istek("POST", "/api/yaghane/giris", { kullanici_adi: "havuz1", sifre: "havuz-sifresi-1" })).cookie;
  // İkinci normal ofis kullanıcısı (patron değil)
  await istek("POST", "/api/yaghane/kullanicilar", { kullanici_adi: "ofis2", sifre: "ofis2-sifresi-1", rol: "ofis" }, P);
  const O = (await istek("POST", "/api/yaghane/giris", { kullanici_adi: "ofis2", sifre: "ofis2-sifresi-1" })).cookie;

  const sir = A.yeniSir();
  const parmakIzi = await A.iz(sir, "ortahan");
  await istek("PUT", "/api/yaghane/anahtar", { iz: parmakIzi }, P);
  await istek("PUT", "/api/yaghane/ayar", { kabul_acik: 1 }, P);
  await istek("PUT", "/api/yaghane/sms/ayar", { sms_acik: 1, sms_kayit_acik: 1 }, P);

  const anahtarlar = {
    sir,
    parmakIzi,
    ad: await A.adAnahtari(sir, "ortahan"),
    liste: await A.listeAnahtariHam(sir, "ortahan"),
    veri: await A.veriAnahtari(sir, "ortahan"),
    plaka: await A.plakaAnahtari(sir, "ortahan"),
    yer: await A.yerAnahtari(sir, "ortahan"),
    arac: await A.aracAnahtari(sir, "ortahan"),
    personel: await A.personelAnahtari(sir, "ortahan"),
  };

  async function cihazEsle(ad, rol) {
    const patronCift = await E.ecdhAnahtarUret();
    const cihazCift = await E.ecdhAnahtarUret();
    const gizliParca = E.yeniGizliParca();
    const dav = await istek(
      "POST",
      "/api/yaghane/cihazlar/davet",
      { ad, rol, patron_acik_anahtar: patronCift.acik },
      P
    );
    const id = dav.body.id;
    const es = await istek("POST", "/api/kur/esles", {
      belirtec: dav.body.belirtec,
      cihaz_acik_anahtar: cihazCift.acik,
    });
    const onaylaGovde = { patron_acik_anahtar: patronCift.acik };
    if (dav.body.anahtarli) {
      onaylaGovde.sifreli_anahtar = await E.anahtarPaketle(patronCift.gizli, cihazCift.acik, sir, {
        gizliParca,
        kisaAd: "ortahan",
        davetId: id,
        patronAcik: patronCift.acik,
      });
    }
    await istek("POST", "/api/yaghane/cihazlar/davet/" + id + "/onayla", onaylaGovde, P);
    const tamam = await istek("POST", "/api/kur/tamamla", {
      belirtec: dav.body.belirtec,
      eslesme_jetonu: es.body.eslesme_jetonu,
      kalici_depolama: true,
      surum: "zs-47",
    });
    return {
      cerez: tamam.cookie,
      cihazId: tamam.body.cihaz_id,
      anahtarli: Boolean(dav.body.anahtarli),
    };
  }

  return { db, env, Y1, istek, zaman, P, O, H, anahtarlar, cihazEsle };
}

// ================================================================ 1) Göçsüz şema (goc-iz.sql yok)
{
  const { db, istek, P, anahtarlar, cihazEsle } = await ortamKur(false);
  const gun = await istek("GET", "/api/yaghane/gun", undefined, P);
  esit(gun.status, 200, "göçsüz /gun 200");
  esit(gun.body.ayar.iz, { goc: false }, "göçsüz /gun ayar.iz.goc=false");
  esit((await istek("GET", "/api/yaghane/personel", undefined, P)).status, 503, "göçsüz GET /personel 503");
  esit(
    (
      await istek(
        "POST",
        "/api/yaghane/personel",
        { ad_sifreli: await A.personelAdSifrele(anahtarlar.personel, "ortahan", "Ahmet") },
        P,
        { "X-Anahtar-Izi": anahtarlar.parmakIzi }
      )
    ).status,
    503,
    "göçsüz POST /personel 503"
  );
  esit((await istek("GET", "/api/yaghane/iz", undefined, P)).status, 503, "göçsüz GET /iz 503");
  const k = await cihazEsle("Kantar 1", "kantar");
  esit((await istek("PUT", "/api/yaghane/cihazlar/" + k.cihazId + "/ortak", { ortak: 1 }, P)).status, 503, "göçsüz PUT /cihazlar/:id/ortak 503");
  esit((await istek("GET", "/api/yaghane/nobet", undefined, k.cerez)).status, 503, "göçsüz GET /nobet 503");
  await temizle(db, T0 + 100 * GUN);
  check(true, "göçsüz temizle() hatasız");
}

// ================================================================ 2) goc-iz.sql olay kopyalama ve CHECK koruması
{
  const { db, istek, P } = await ortamKur(false);
  // Önceden 3 olay satırı oluştur (KILO_DEGISTI, IPTAL_EDILDI, GERI_ALINDI)
  const ek = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 2, kg: 200 }, P);
  await istek("POST", "/api/yaghane/sira/" + ek.body.id + "/duzelt", { op_id: op(), kasa: 2, kg: 250 }, P);
  await istek("POST", "/api/yaghane/sira/" + ek.body.id + "/iptal", { op_id: op(), beklenen: "sirada" }, P);
  await istek("POST", "/api/yaghane/sira/" + ek.body.id + "/geri", { op_id: op(), beklenen: "iptal" }, P);
  const onceSatirlar = (await db.prepare("SELECT id, kod, eski, yeni FROM olay ORDER BY id").all()).results;
  check(onceSatirlar.length >= 2, "göç öncesi en az 2 olay var (" + onceSatirlar.length + ")");

  // goc-iz.sql uygula
  sutunOnbellegiSifirla();
  db.exec(readFileSync(join(dir, "goc-iz.sql"), "utf8"));
  const sonraSatirlar = (await db.prepare("SELECT id, kod, eski, yeni FROM olay ORDER BY id").all()).results;
  esit(sonraSatirlar, onceSatirlar, "goc-iz.sql olay satır sayısı, id ve değerleri birebir korudu");

  // Bilinmeyen kod CHECK ile reddedilir
  let reddedildi = false;
  try {
    await db.prepare("INSERT INTO olay (yaghane_id, zaman, kod) VALUES (1, ?, 'GECERSIZ_KOD')").bind(T0).run();
  } catch {
    reddedildi = true;
  }
  check(reddedildi, "goc-iz.sql bilinmeyen olay kodunu CHECK ile reddeder");
}

// ================================================================ 3) Personel CRUD, Kart yenileme, Pasif vs Sil, Yetki
{
  const { istek, P, O, H, Y1, anahtarlar, cihazEsle } = await ortamKur(true);
  const kantar = await cihazEsle("İbrahim", "kantar");
  const havuz = await cihazEsle("Havuz 1", "havuz");
  const dolum = await cihazEsle("Dolum 1", "dolum");
  const tv = await cihazEsle("Salon TV", "tv");
  const ofisCihaz = await cihazEsle("Ofis PC", "ofis");
  const izBaslik = { "X-Anahtar-Izi": anahtarlar.parmakIzi };

  const ahmetAd = await A.personelAdSifrele(anahtarlar.personel, "ortahan", "Ahmet Kaya");
  const ahmetGor = await A.personelGorevSifrele(anahtarlar.personel, "ortahan", "Kantar");
  const ekle = await istek("POST", "/api/yaghane/personel", { ad_sifreli: ahmetAd, gorev_sifreli: ahmetGor }, P, izBaslik);
  esit(ekle.status, 201, "patron personel ekler (201)");
  check(ekle.body.kart && /^[A-Za-z0-9_-]{43}$/.test(ekle.body.kart.belirtec), "43 krk kart belirteci döndü");
  check(ekle.body.kart && /^[0-9]{4}$/.test(ekle.body.kart.kisa_kod), "4 haneli kısa kart kodu döndü");
  const ahmetId = ekle.body.personel.id;
  const eskiBelirtec = ekle.body.kart.belirtec;
  const eskiKisaKod = ekle.body.kart.kisa_kod;

  // İkinci personel (Sil testi için)
  const veliAd = await A.personelAdSifrele(anahtarlar.personel, "ortahan", "Veli Demir");
  const ekle2 = await istek("POST", "/api/yaghane/personel", { ad_sifreli: veliAd }, P, izBaslik);
  esit(ekle2.status, 201, "ikinci personel eklendi");
  const veliId = ekle2.body.personel.id;
  const veliBelirtec = ekle2.body.kart.belirtec;
  check(ekle2.body.kart.kisa_kod !== eskiKisaKod, "kısa kart kodları aynı fabrikada benzersiz");

  // yonetim_patron=0 iken ofis2 erişebilir; yonetim_patron=1 iken 403 YETKI_YOK
  esit((await istek("GET", "/api/yaghane/personel", undefined, O)).status, 200, "yonetim_patron=0 iken ofis GET /personel 200");
  esit((await istek("GET", "/api/yaghane/iz", undefined, O)).status, 200, "yonetim_patron=0 iken ofis GET /iz 200");
  esit((await istek("PUT", "/api/yaghane/ayar", { yonetim_patron: 1 }, P)).status, 200, "yonetim_patron=1 açıldı");
  esit((await istek("GET", "/api/yaghane/personel", undefined, O)).status, 403, "yonetim_patron=1 iken ofis GET /personel 403");
  esit((await istek("POST", "/api/yaghane/personel", { ad_sifreli: ahmetAd }, O, izBaslik)).status, 403, "yonetim_patron=1 iken ofis POST /personel 403");
  esit((await istek("PUT", "/api/yaghane/cihazlar/" + kantar.cihazId + "/ortak", { ortak: 1 }, O)).status, 403, "yonetim_patron=1 iken ofis PUT /ortak 403");
  esit((await istek("GET", "/api/yaghane/iz", undefined, O)).status, 403, "yonetim_patron=1 iken ofis GET /iz 403");
  esit((await istek("GET", "/api/yaghane/iz", undefined, P)).status, 200, "yonetim_patron=1 iken patron GET /iz 200");
  esit((await istek("PUT", "/api/yaghane/ayar", { yonetim_patron: 0 }, P)).status, 200, "yonetim_patron=0 geri alındı");

  // Havuzcu ve tüm cihazlar personel/iz/ortak uçlarında 403
  esit((await istek("GET", "/api/yaghane/personel", undefined, H)).status, 403, "havuzcu GET /personel 403");
  esit((await istek("GET", "/api/yaghane/iz", undefined, H)).status, 403, "havuzcu GET /iz 403");
  for (const [ad, c] of [["ofis cihazı", ofisCihaz], ["kantar", kantar], ["havuz", havuz], ["dolum", dolum], ["tv", tv]]) {
    esit((await istek("GET", "/api/yaghane/personel", undefined, c.cerez)).status, 403, ad + " GET /personel 403");
    esit((await istek("GET", "/api/yaghane/iz", undefined, c.cerez)).status, 403, ad + " GET /iz 403");
    esit((await istek("PUT", "/api/yaghane/cihazlar/" + kantar.cihazId + "/ortak", { ortak: 1 }, c.cerez)).status, 403, ad + " PUT /ortak 403");
  }
  esit((await istek("PUT", "/api/yaghane/cihazlar/" + tv.cihazId + "/ortak", { ortak: 1 }, P)).status, 400, "TV ortak cihaz yapılamaz (400)");
  esit((await istek("GET", "/api/yaghane/nobet", undefined, tv.cerez)).status, 403, "TV /nobet 403");
  esit((await istek("GET", "/api/yaghane/nobet", undefined, kantar.cerez)).status, 409, "kişisel cihaz GET /nobet 409 ORTAK_CIHAZ_DEGIL");

  // Ortak yap ve kart yenileme sına
  esit((await istek("PUT", "/api/yaghane/cihazlar/" + kantar.cihazId + "/ortak", { ortak: 1 }, P)).status, 200, "kantar ortak yapıldı");
  const yenile = await istek("POST", "/api/yaghane/personel/" + ahmetId + "/kart-yenile", {}, P);
  esit(yenile.status, 200, "kart yenileme 200");
  const yeniBelirtec = yenile.body.kart.belirtec;
  const yeniKisaKod = yenile.body.kart.kisa_kod;
  check(yeniBelirtec !== eskiBelirtec, "yeni belirteç eskiden farklı");
  esit((await istek("POST", "/api/yaghane/nobet/baslat", { kart_belirtec: "zd-kart:1:" + eskiBelirtec }, kantar.cerez)).status, 401, "eski QR kart 401 KART_GECERSIZ");
  esit((await istek("POST", "/api/yaghane/nobet/baslat", { kisa_kod: eskiKisaKod }, kantar.cerez)).status, 401, "eski kısa kod 401 KART_GECERSIZ");
  const bas = await istek("POST", "/api/yaghane/nobet/baslat", { kart_belirtec: "zd-kart:1:" + yeniBelirtec }, kantar.cerez);
  esit(bas.status, 200, "yeni QR kartla nöbet açıldı");
  esit(bas.body.nobet.personel_id, ahmetId, "nöbet Ahmet'e ait");
  esit(bas.body.nobet.yontem, "qr", "yöntem qr");

  // Pasif yap: açık nöbeti kapatır, yeni nöbet açamaz, izde ad korunur
  esit((await istek("PUT", "/api/yaghane/personel/" + ahmetId, { aktif: 0 }, P)).status, 200, "Ahmet pasif yapıldı");
  const gunPasif = await istek("GET", "/api/yaghane/gun", undefined, kantar.cerez);
  esit(gunPasif.body.cihaz.nobet, null, "pasif yapınca açık nöbet kapandı");
  esit((await istek("POST", "/api/yaghane/nobet/baslat", { kart_belirtec: "zd-kart:1:" + yeniBelirtec }, kantar.cerez)).status, 401, "pasif personelin kartı reddedilir");
  esit((await istek("POST", "/api/yaghane/nobet/baslat", { kisa_kod: yeniKisaKod }, kantar.cerez)).status, 401, "pasif personelin kısa kodu reddedilir");

  // Veli ile nöbet açıp kalıcı Sil: açık nöbet kapanır, izde personel_silindi=true
  esit((await istek("POST", "/api/yaghane/nobet/baslat", { kart_belirtec: "zd-kart:1:" + veliBelirtec }, kantar.cerez)).status, 200, "Veli nöbet açtı");
  esit((await istek("DELETE", "/api/yaghane/personel/" + veliId, undefined, P)).status, 200, "Veli kalıcı silindi");
  const izSon = await istek("GET", "/api/yaghane/iz", undefined, P);
  esit(izSon.status, 200, "GET /iz 200");
  const ahmetSatir = izSon.body.kayitlar.find((x) => x.personel_id === ahmetId);
  const veliSatir = izSon.body.kayitlar.find((x) => x.personel_id === veliId);
  check(Boolean(ahmetSatir && ahmetSatir.personel_ad_sifreli === ahmetAd && ahmetSatir.personel_silindi === false), "pasif personelin adı izde korunur");
  check(Boolean(veliSatir && veliSatir.personel_ad_sifreli === null && veliSatir.personel_silindi === true), "silinen personel izde personel_silindi=true");

  // Destek oturumu: yeni uçların hepsinde 403 DESTEK_YASAK
  await istek("PUT", "/api/yaghane/ayar", { destek_izni: 1 }, P);
  const kGir = await istek("POST", "/api/destek/giris", { anahtar: DESTEK_ANAHTAR });
  const dAc = await istek("POST", "/api/destek/yaghane/" + Y1 + "/oturum", {}, kGir.cookie);
  const DK = dAc.cookie;
  for (const [ym, yl, gv] of [
    ["GET", "/api/yaghane/personel", undefined],
    ["POST", "/api/yaghane/personel", { ad_sifreli: ahmetAd }],
    ["PUT", "/api/yaghane/personel/" + ahmetId, { aktif: 1 }],
    ["DELETE", "/api/yaghane/personel/" + ahmetId, undefined],
    ["POST", "/api/yaghane/personel/" + ahmetId + "/kart-yenile", {}],
    ["PUT", "/api/yaghane/cihazlar/" + kantar.cihazId + "/ortak", { ortak: 0 }],
    ["GET", "/api/yaghane/nobet", undefined],
    ["POST", "/api/yaghane/nobet/baslat", { kisa_kod: yeniKisaKod }],
    ["POST", "/api/yaghane/nobet/bitir", {}],
    ["GET", "/api/yaghane/iz", undefined],
  ]) {
    const r = await istek(ym, yl, gv, DK);
    esit([r.status, r.body && r.body.hata], [403, "DESTEK_YASAK"], "destek yasak: " + ym + " " + yl);
  }
}

// ================================================================ 4) Ortak cihaz nöbet kapısı (Karar 5), anahtarsız havuz, hız sınırı, 12s & 05:00
{
  const { db, istek, zaman, P, anahtarlar, cihazEsle } = await ortamKur(true);
  const izBaslik = { "X-Anahtar-Izi": anahtarlar.parmakIzi };
  const ortakKantar = await cihazEsle("Ortak kantar tableti", "kantar");
  const ortakHavuz = await cihazEsle("Ortak havuz tableti", "havuz");
  // YD70 öncesi kurulu anahtarsız havuz cihazı.
  db.db.prepare("UPDATE cihaz SET anahtarli = 0 WHERE id = ?").run(ortakHavuz.cihazId);
  const ortakDolum = await cihazEsle("Ortak dolum tableti", "dolum");
  await istek("PUT", "/api/yaghane/cihazlar/" + ortakKantar.cihazId + "/ortak", { ortak: 1 }, P);
  await istek("PUT", "/api/yaghane/cihazlar/" + ortakHavuz.cihazId + "/ortak", { ortak: 1 }, P);
  await istek("PUT", "/api/yaghane/cihazlar/" + ortakDolum.cihazId + "/ortak", { ortak: 1 }, P);

  const p1Ad = await A.personelAdSifrele(anahtarlar.personel, "ortahan", "Ahmet");
  const p1 = await istek("POST", "/api/yaghane/personel", { ad_sifreli: p1Ad }, P, izBaslik);
  const p1Id = p1.body.personel.id;
  const p1Kod = p1.body.kart.kisa_kod;
  const p1Belirtec = p1.body.kart.belirtec;

  // Ortak kantar nöbetsiz çevrimiçi yazma → 409 NOBET_GEREKLI
  const nobetsizSira = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 2, kg: 200 }, ortakKantar.cerez);
  esit([nobetsizSira.status, nobetsizSira.body.hata], [409, "NOBET_GEREKLI"], "ortak kantar nöbetsiz POST /sira 409 NOBET_GEREKLI");
  const nobetsizKabul = await istek("POST", "/api/yaghane/kabul", { op_id: op(), tur: "dokme", brut_kg: 3000 }, ortakKantar.cerez);
  esit([nobetsizKabul.status, nobetsizKabul.body.hata], [409, "NOBET_GEREKLI"], "ortak kantar nöbetsiz POST /kabul 409 NOBET_GEREKLI");
  esit((await istek("GET", "/api/yaghane/gun", undefined, ortakKantar.cerez)).status, 200, "ortak kantar nöbetsiz GET /gun 200");

  // Anahtarsız havuz: GET /nobet isim listesi vermez, personel_id 403, 4 haneli kisa_kod 200 ve ad_sifreli null
  const hNobet = await istek("GET", "/api/yaghane/nobet", undefined, ortakHavuz.cerez);
  esit(hNobet.status, 200, "ortak havuz GET /nobet 200");
  esit(hNobet.body.personeller, [], "anahtarsız havuz personel isim listesi almaz");
  esit((await istek("POST", "/api/yaghane/nobet/baslat", { personel_id: p1Id }, ortakHavuz.cerez)).status, 403, "anahtarsız havuz seçimle başlatamaz (403)");
  const hBas = await istek("POST", "/api/yaghane/nobet/baslat", { kisa_kod: p1Kod }, ortakHavuz.cerez);
  esit(hBas.status, 200, "anahtarsız havuz 4 haneli kısa kodla nöbet başlatır");
  esit(hBas.body.nobet.ad_sifreli, null, "anahtarsız havuz nöbet cevabında ad_sifreli null");
  esit(hBas.body.nobet.yontem, "kod", "yöntem kod");
  esit((await istek("POST", "/api/yaghane/nobet/bitir", {}, ortakHavuz.cerez)).status, 200, "ortak havuz nöbet bitirdi");

  // Hız sınırı: 15 hatalı deneme 401, 16. deneme 429 COK_DENEME
  for (let i = 0; i < 15; i++) {
    const d = await istek("POST", "/api/yaghane/nobet/baslat", { kisa_kod: "0000" }, ortakHavuz.cerez);
    esit(d.status, 401, "hatalı kısa kod #" + (i + 1) + " 401");
  }
  const onAlti = await istek("POST", "/api/yaghane/nobet/baslat", { kisa_kod: p1Kod }, ortakHavuz.cerez);
  esit([onAlti.status, onAlti.body.hata], [429, "COK_DENEME"], "16. denemede 429 COK_DENEME");

  // Karar 5: Ortak havuz ve dolum cihazı nöbetsizken (çevrimdışı kuyruktan geç gelen) yazma REDDEDİLMEZ!
  const s1 = await istek("POST", "/api/yaghane/sira", { op_id: op(), kasa: 5, kg: 500 }, P);
  const s1Id = s1.body.id;
  const hvBaslat = await istek("POST", "/api/yaghane/sira/" + s1Id + "/baslat", { op_id: op() }, ortakHavuz.cerez);
  esit(hvBaslat.status, 200, "Karar 5: ortak havuz nöbetsiz baslat REDDEDİLMEZ (200)");
  const hvGeri = await istek("POST", "/api/yaghane/sira/" + s1Id + "/geri", { op_id: op(), beklenen: "isleniyor" }, ortakHavuz.cerez);
  esit(hvGeri.status, 200, "Karar 5: ortak havuz nöbetsiz geri 200");
  await istek("POST", "/api/yaghane/sira/" + s1Id + "/baslat", { op_id: op() }, ortakHavuz.cerez);
  // 500 kg zeytinden 35 lt yağ → randıman 14.3 kg/lt (> 10) → RANDIMAN_SAPMA olayı da nobetsiz yazılır.
  const dlBitti = await istek("POST", "/api/yaghane/sira/" + s1Id + "/bitti", { op_id: op(), yag_kg: 35 }, ortakDolum.cerez);
  esit(dlBitti.status, 200, "Karar 5: ortak dolum nöbetsiz bitti 200");
  const dlDuzelt = await istek("POST", "/api/yaghane/sira/" + s1Id + "/duzelt", { op_id: op(), yag_kg: 95 }, ortakDolum.cerez);
  esit(dlDuzelt.status, 200, "Karar 5: ortak dolum nöbetsiz yag duzelt 200");
  const nobetsizOlaylar = (
    await db
      .prepare("SELECT kod, cihaz_id, personel_id, islem FROM olay WHERE cihaz_id IN (?, ?) AND kod IN ('RANDIMAN_SAPMA', 'KAYIT_DUZELTILDI')")
      .bind(ortakHavuz.cihazId, ortakDolum.cihazId)
      .all()
  ).results;
  check(nobetsizOlaylar.length >= 1, "nöbetsiz dolum olayı yazıldı (" + nobetsizOlaylar.length + ")");
  check(
    nobetsizOlaylar.every((o) => o.personel_id === null && String(o.islem || "").includes("nobetsiz")),
    "nöbetsiz olaylarda personel_id NULL ve islem 'nobetsiz'"
  );

  // 12 saat otomatik bitiş: 09:00'da başlat, 20:59 açık, 21:00 kapalı ('sure')
  zaman(T0);
  esit((await istek("POST", "/api/yaghane/nobet/baslat", { kart_belirtec: p1Belirtec }, ortakKantar.cerez)).status, 200, "09:00 nöbet açıldı");
  zaman(T0 + 11 * SAAT + 59 * DK);
  check((await istek("GET", "/api/yaghane/gun", undefined, ortakKantar.cerez)).body.cihaz.nobet !== null, "11:59'da nöbet hâlâ açık");
  zaman(T0 + 12 * SAAT);
  esit((await istek("GET", "/api/yaghane/gun", undefined, ortakKantar.cerez)).body.cihaz.nobet, null, "12:00'da nöbet kendiliğinden bitti");
  const sonBitis1 = await db.prepare("SELECT bitis_sebep FROM nobet WHERE cihaz_id = ? ORDER BY id DESC LIMIT 1").bind(ortakKantar.cihazId).first();
  esit(sonBitis1.bitis_sebep, "sure", "12 saat dolumu sebebi 'sure'");

  // 05:00 gün başı otomatik bitiş: 22:00 Türkiye'de başlat (19:00Z), 04:59 açık, 05:00 kapalı ('gun_basi')
  const gece22 = Date.parse("2026-12-14T19:00:00Z"); // 22:00 TR
  const sabah05 = Date.parse("2026-12-15T02:00:00Z"); // 05:00 TR (yalnız 7 saat sonra)
  zaman(gece22);
  esit((await istek("POST", "/api/yaghane/nobet/baslat", { personel_id: p1Id }, ortakKantar.cerez)).status, 200, "22:00 seçimle nöbet açıldı");
  zaman(sabah05 - DK);
  check((await istek("GET", "/api/yaghane/gun", undefined, ortakKantar.cerez)).body.cihaz.nobet !== null, "04:59'da nöbet hâlâ açık");
  zaman(sabah05);
  esit((await istek("GET", "/api/yaghane/gun", undefined, ortakKantar.cerez)).body.cihaz.nobet, null, "05:00 gün başında nöbet kendiliğinden bitti");
  const sonBitis2 = await db.prepare("SELECT bitis_sebep FROM nobet WHERE cihaz_id = ? ORDER BY id DESC LIMIT 1").bind(ortakKantar.cihazId).first();
  esit(sonBitis2.bitis_sebep, "gun_basi", "gün başı bitiş sebebi 'gun_basi'");

  // 90 gün temizliği: kapalı nöbetler silinir
  await temizle(db, sabah05 + 95 * GUN);
  const kalanNobet = (await db.prepare("SELECT COUNT(*) AS n FROM nobet").first()).n;
  esit(kalanNobet, 0, "90 gün temizliği kapalı nöbetleri siler");
}

// ================================================================ 5) 10 dk düzeltme, duzeltme_no, SMS koruması, /olaylar vs /iz
{
  const { db, istek, zaman, P, anahtarlar, cihazEsle } = await ortamKur(true);
  const izBaslik = { "X-Anahtar-Izi": anahtarlar.parmakIzi };
  const k1 = await cihazEsle("İbrahim", "kantar");
  const k2 = await cihazEsle("Kantar 2", "kantar");
  const ortakK = await cihazEsle("Ortak kantar tableti", "kantar");
  await istek("PUT", "/api/yaghane/cihazlar/" + ortakK.cihazId + "/ortak", { ortak: 1 }, P);

  const pAhmet = await istek(
    "POST",
    "/api/yaghane/personel",
    { ad_sifreli: await A.personelAdSifrele(anahtarlar.personel, "ortahan", "Ahmet") },
    P,
    izBaslik
  );
  const pMehmet = await istek(
    "POST",
    "/api/yaghane/personel",
    { ad_sifreli: await A.personelAdSifrele(anahtarlar.personel, "ortahan", "Mehmet") },
    P,
    izBaslik
  );

  // Kişisel kantar k1 ile kabul + parça + dara aç (KABUL_ACILDI, PARCA_KAYDEDILDI, DARA_ALINDI)
  zaman(T0);
  const plakaSif = await A.plakaSifrele(anahtarlar.plaka, "ortahan", "45 KNT 15");
  const kb = await istek("POST", "/api/yaghane/kabul", { op_id: op(), tur: "dokme", plaka_sifreli: plakaSif, brut_kg: 4000 }, k1.cerez, izBaslik);
  esit(kb.status, 201, "k1 dökme kabul açtı");
  const kbId = kb.body.kabul.id;
  const ad1 = await A.adSifrele(anahtarlar.ad, "ortahan", "Ali Çiftçi");
  const yer1 = await A.yerSifrele(anahtarlar.yer, "ortahan", "Akhisar");
  const prc = await istek(
    "POST",
    "/api/yaghane/kabul/" + kbId + "/parca",
    { op_id: op(), kap: "dokme", kasa: 0, kg: 2500, ad_sifreli: ad1, yer_sifreli: yer1 },
    k1.cerez,
    izBaslik
  );
  esit(prc.status, 201, "k1 dökme parça açtı");
  const siraId = prc.body.id;
  const dr = await istek("POST", "/api/yaghane/sira/" + siraId + "/tartim", { op_id: op(), dara_kg: 1500 }, k1.cerez);
  esit(dr.status, 200, "k1 dara aldı (net 2500 kg)");

  // /gun satırında olusturma, olusturan_cihaz_id, duzeltme_no=0 döner
  const g0 = await istek("GET", "/api/yaghane/gun", undefined, k1.cerez);
  const sRow0 = g0.body.sira.find((x) => x.id === siraId);
  esit(sRow0.olusturan_cihaz_id, k1.cihazId, "/gun olusturan_cihaz_id doğru");
  esit(sRow0.duzeltme_no, 0, "/gun başlangıç duzeltme_no=0");

  // Başka kantar cihazı (k2) 2 dk içinde düzeltemez → 403 BASKA_CIHAZ
  zaman(T0 + 2 * DK);
  const rBaska = await istek("POST", "/api/yaghane/sira/" + siraId + "/duzelt", { op_id: op(), kap: "dokme", kasa: 0, kg: 2400 }, k2.cerez);
  esit([rBaska.status, rBaska.body.hata], [403, "BASKA_CIHAZ"], "başka kantar cihazı 403 BASKA_CIHAZ");

  // 9 dk 59 sn'de kendi kaydını düzeltebilir → 200, duzeltme_no=1
  zaman(T0 + 9 * DK + 59 * SN);
  const ad2 = await A.adSifrele(anahtarlar.ad, "ortahan", "Ali Yılmaz");
  const r959 = await istek(
    "POST",
    "/api/yaghane/sira/" + siraId + "/duzelt",
    {
      op_id: op(),
      kap: "dokme",
      kasa: 0,
      brut_kg: 4000,
      dara_kg: 1650,
      kg: 2350,
      ad_degisti: true,
      ad_sifreli: ad2,
      yer_degisti: true,
      yer_sifreli: await A.yerSifrele(anahtarlar.yer, "ortahan", "Girelli"),
      bidon_degisti: true,
      bidon_adet: 3,
      bidon_lt: 18,
    },
    k1.cerez,
    izBaslik
  );
  esit(r959.status, 200, "9:59'da kendi kaydını düzeltme 200");
  esit(r959.body.kg, 2350, "düzeltilen net kg 2350");
  esit(r959.body.duzeltme_no, 1, "ilk düzeltmede duzeltme_no=1");

  // 10 dk 01 sn'de reddedilir → 403 DUZELTME_SURESI_DOLDU
  zaman(T0 + 10 * DK + 1 * SN);
  const r1001 = await istek("POST", "/api/yaghane/sira/" + siraId + "/duzelt", { op_id: op(), kap: "dokme", kasa: 0, kg: 2300 }, k1.cerez);
  esit([r1001.status, r1001.body.hata], [403, "DUZELTME_SURESI_DOLDU"], "10:01'de 403 DUZELTME_SURESI_DOLDU");
  check(r1001.body.mesaj.includes("10 dakika geçti"), "10:01 hata mesajı açık");

  // Ofis 10 dk geçmiş olsa da düzeltebilir → 200, duzeltme_no=2
  const rOfis = await istek("POST", "/api/yaghane/sira/" + siraId + "/duzelt", { op_id: op(), kap: "dokme", kasa: 0, kg: 2320 }, P);
  esit(rOfis.status, 200, "ofis 10 dk sonrası da düzeltir (200)");
  esit(rOfis.body.duzeltme_no, 2, "ofis düzeltmesinde duzeltme_no=2");

  // Ortak kantar cihazında Ahmet kayıt açar, Mehmet devralınca Mehmet düzeltemez (403 BASKA_PERSONEL)
  zaman(T0 + 20 * DK);
  await istek("POST", "/api/yaghane/nobet/baslat", { kart_belirtec: pAhmet.body.kart.belirtec }, ortakK.cerez);
  const ahmetSira = await istek("POST", "/api/yaghane/sira", { op_id: op(), kap: "kasa", kasa: 4, kg: 400 }, ortakK.cerez);
  esit(ahmetSira.status, 201, "ortak kantarda Ahmet kayıt açtı");
  const aSiraId = ahmetSira.body.id;

  // Ahmet kendi nöbetinde 1 dk sonra düzeltebilir
  zaman(T0 + 21 * DK);
  esit((await istek("POST", "/api/yaghane/sira/" + aSiraId + "/duzelt", { op_id: op(), kap: "kasa", kasa: 4, kg: 410 }, ortakK.cerez)).status, 200, "Ahmet kendi nöbetinde düzeltti");

  // Mehmet nöbeti devralır → Ahmet'in kaydını düzeltemez (403 BASKA_PERSONEL)
  await istek("POST", "/api/yaghane/nobet/baslat", { kart_belirtec: pMehmet.body.kart.belirtec }, ortakK.cerez);
  const rMehmet = await istek("POST", "/api/yaghane/sira/" + aSiraId + "/duzelt", { op_id: op(), kap: "kasa", kasa: 4, kg: 420 }, ortakK.cerez);
  esit([rMehmet.status, rMehmet.body.hata], [403, "BASKA_PERSONEL"], "başka nöbet 403 BASKA_PERSONEL");

  // Sıradan çıkmış (isleniyor) kayıt: kantar 2 dk içinde düzeltemez (409 CAKISMA)
  zaman(T0 + 22 * DK);
  const mSira = await istek("POST", "/api/yaghane/sira", { op_id: op(), kap: "kasa", kasa: 2, kg: 200 }, ortakK.cerez);
  await istek("POST", "/api/yaghane/sira/" + mSira.body.id + "/baslat", { op_id: op() }, P);
  const rIsl = await istek("POST", "/api/yaghane/sira/" + mSira.body.id + "/duzelt", { op_id: op(), kap: "kasa", kasa: 2, kg: 210 }, ortakK.cerez);
  esit([rIsl.status, rIsl.body.hata], [409, "CAKISMA"], "işleniyor kayıtta kantar düzeltmesi 409 CAKISMA");

  // SMS gönderilmiş kayıt düzeltmesi: yeni SMS eklenmez, /olaylar uyarısına düşer (Karar 1)
  zaman(T0 + 25 * DK);
  const smsSira = await istek("POST", "/api/yaghane/sira", { op_id: op(), kap: "kasa", kasa: 3, kg: 300 }, ortakK.cerez);
  const smsSiraId = smsSira.body.id;
  await db
    .prepare(
      "INSERT INTO sms_kuyruk (yaghane_id, sira_id, olay_tur, tel_sifreli, durum, deneme, op_id, olusturma_zaman, tetik_zaman, gonderim_zaman) " +
        "VALUES (1, ?, 'KAYIT_ALINDI', NULL, 'GONDERILDI', 1, ?, ?, ?, ?)"
    )
    .bind(smsSiraId, "sms:1:" + smsSiraId + ":KAYIT_ALINDI", T0 + 25 * DK, T0 + 25 * DK, T0 + 25 * DK + 5000)
    .run();

  const smsDuz = await istek("POST", "/api/yaghane/sira/" + smsSiraId + "/duzelt", { op_id: op(), kap: "kasa", kasa: 3, kg: 320 }, ortakK.cerez);
  esit(smsDuz.status, 200, "SMS gönderilmiş kayıt düzeltildi");
  esit(smsDuz.body.sms_gonderilmisti, true, "cevapta sms_gonderilmisti=true");
  const telSif = await A.kayitSifrele(anahtarlar.veri, "ortahan", "sms_kuyruk", "sms:1:" + smsSiraId + ":KAYIT_ALINDI", { tel: "905321234567" });
  const smsGunc = await istek(
    "POST",
    "/api/yaghane/sms/kayit",
    { sira_id: smsSiraId, guncelle: true, paketler: [{ tur: "KAYIT_ALINDI", tel_sifreli: telSif }] },
    ortakK.cerez,
    izBaslik
  );
  esit(smsGunc.body.gonderilmisti, true, "SMS zaten gönderilmişse tekrar kuyruğa alınmaz");
  esit(smsGunc.body.eklenen, 0, "eklenen SMS 0");

  // Araç ekle & sil olayları (ARAC_EKLENDI, ARAC_SILINDI) + kabul iptal (KABUL_IPTAL)
  const aracSif = await A.aracSifrele(anahtarlar.arac, "ortahan", { v: 1, plaka: "45 ARC 15", tur: "Traktör", gelis_sekli: "dokme", fabrika_araci: false, bos_kg: 1800, not: "" });
  const aEkle = await istek("POST", "/api/yaghane/arac", { op_id: op(), veri_sifreli: aracSif }, P, izBaslik);
  esit(aEkle.status, 201, "araç eklendi");
  esit((await istek("DELETE", "/api/yaghane/arac/" + aEkle.body.arac.id, undefined, P)).status, 200, "araç silindi");
  const kbBos = await istek("POST", "/api/yaghane/kabul", { op_id: op(), tur: "dokme", brut_kg: 2200 }, k1.cerez);
  esit((await istek("POST", "/api/yaghane/kabul/" + kbBos.body.kabul.id + "/iptal", { op_id: op() }, k1.cerez)).status, 200, "0 parçalı kabul iptal");

  // Karar 1: Android GET /api/yaghane/olaylar yalnız kritik uyarıları + SMS'li KAYIT_DUZELTILDI'yi döner!
  const ol = await istek("GET", "/api/yaghane/olaylar?limit=200", undefined, P);
  esit(ol.status, 200, "GET /olaylar 200");
  const olKodlari = new Set(ol.body.olaylar.map((x) => x.kod));
  for (const gizli of ["KABUL_ACILDI", "PARCA_KAYDEDILDI", "DARA_ALINDI", "KABUL_IPTAL", "ARAC_EKLENDI", "ARAC_SILINDI", "NOBET_BASLADI", "NOBET_BITTI"]) {
    check(!olKodlari.has(gizli), "Karar 1: /olaylar içinde normal operasyon kodu yok: " + gizli);
  }
  const olDuz = ol.body.olaylar.filter((x) => x.kod === "KAYIT_DUZELTILDI");
  esit(olDuz.length, 1, "Karar 1: /olaylar'da yalnız SMS gönderilmiş KAYIT_DUZELTILDI (1 adet)");
  esit(olDuz[0].sira_id, smsSiraId, "SMS'li KAYIT_DUZELTILDI doğru sira_id");
  // Android şeması: 9 anahtar birebir aynı, cihaz adı ~cihaz- yerine gerçek ad
  const ilkKilo = ol.body.olaylar.find((x) => x.kod === "KILO_DEGISTI" && x.sira_id === siraId);
  check(Boolean(ilkKilo), "KILO_DEGISTI /olaylar'da durur");
  esit(Object.keys(ilkKilo).sort(), ["ad_sifreli", "eski", "id", "kod", "kullanici_adi", "sira_id", "sira_no", "yeni", "zaman"], "Android /olaylar 9 anahtar korundu");
  esit(ilkKilo.kullanici_adi, "İbrahim", "/olaylar cihaz oturumunda ~cihaz- yerine cihaz adı ('İbrahim') yazar");

  // GET /api/yaghane/iz: tüm yeni kodlar + cihaz_id + personel_id + süzgeçler
  const izAll = await istek("GET", "/api/yaghane/iz?limit=500", undefined, P);
  esit(izAll.status, 200, "GET /iz 200");
  const izKodlar = new Set(izAll.body.kayitlar.map((x) => x.kod));
  for (const kod of ["KABUL_ACILDI", "PARCA_KAYDEDILDI", "DARA_ALINDI", "KABUL_IPTAL", "KAYIT_DUZELTILDI", "ARAC_EKLENDI", "ARAC_SILINDI", "NOBET_BASLADI", "NOBET_BITTI"]) {
    check(izKodlar.has(kod), "GET /iz içinde yeni kod mevcut: " + kod);
  }
  const daraIz = izAll.body.kayitlar.find((x) => x.kod === "DARA_ALINDI");
  esit(daraIz.cihaz_id, k1.cihazId, "DARA_ALINDI cihaz_id=k1");
  esit(daraIz.cihaz_ad, "İbrahim", "DARA_ALINDI cihaz_ad='İbrahim'");
  esit(daraIz.yeni, 1500, "DARA_ALINDI yeni dara kg=1500");
  esit(daraIz.eski, 2500, "DARA_ALINDI eski net kg=2500");
  const duzIz = izAll.body.kayitlar.find((x) => x.kod === "KAYIT_DUZELTILDI" && x.sira_id === siraId);
  check(Boolean(duzIz && duzIz.sira_no && duzIz.sira_kod), "C11: GET /iz kilo düzeltme satırında sira_no ve sira_kod döner");

  // Süzgeçler: personel_id=Ahmet ve cihaz_id=ortakK
  const izAhmet = await istek("GET", "/api/yaghane/iz?personel_id=" + pAhmet.body.personel.id, undefined, P);
  check(izAhmet.body.kayitlar.length >= 2 && izAhmet.body.kayitlar.every((x) => x.personel_id === pAhmet.body.personel.id), "GET /iz personel_id süzgeci doğru");
  const izCihaz = await istek("GET", "/api/yaghane/iz?cihaz_id=" + k1.cihazId, undefined, P);
  check(izCihaz.body.kayitlar.length >= 4 && izCihaz.body.kayitlar.every((x) => x.cihaz_id === k1.cihazId), "GET /iz cihaz_id süzgeci doğru");
}

// ================================================================ 6) Denetim: dara düzeltmeyle girilince KAYIT_ALINDI SMS'i tetiklenir
{
  const { db, istek, zaman, anahtarlar, cihazEsle } = await ortamKur(true);
  const izBaslik = { "X-Anahtar-Izi": anahtarlar.parmakIzi };
  const k1 = await cihazEsle("Kantar 1", "kantar");
  zaman(T0);
  const plakaSif = await A.plakaSifrele(anahtarlar.plaka, "ortahan", "45 DRA 1");
  const kb = await istek("POST", "/api/yaghane/kabul", { op_id: op(), tur: "dokme", plaka_sifreli: plakaSif, brut_kg: 3000 }, k1.cerez, izBaslik);
  const ad1 = await A.adSifrele(anahtarlar.ad, "ortahan", "Ali Çiftçi");
  const prc = await istek(
    "POST",
    "/api/yaghane/kabul/" + kb.body.kabul.id + "/parca",
    { op_id: op(), kap: "dokme", kasa: 0, kg: 3000, ad_sifreli: ad1 },
    k1.cerez,
    izBaslik
  );
  esit(prc.status, 201, "denetim: dara bekleyen dökme kayıt açıldı");
  const siraId = prc.body.id;
  await db
    .prepare(
      "INSERT INTO sms_kuyruk (yaghane_id, sira_id, olay_tur, tel_sifreli, durum, deneme, op_id, olusturma_zaman, tetik_zaman, gonderim_zaman) " +
        "VALUES (1, ?, 'KAYIT_ALINDI', '1.dummyTelSifreliAAAAAAAAAAAAAAAAAAAA', 'BEKLIYOR', 0, ?, ?, NULL, NULL)"
    )
    .bind(siraId, "sms:1:" + siraId + ":KAYIT_ALINDI", T0)
    .run();
  const once = await db.prepare("SELECT tetik_zaman FROM sms_kuyruk WHERE sira_id = ?").bind(siraId).first();
  esit(once.tetik_zaman, null, "denetim: dara yokken SMS tetiklenmemiş");
  zaman(T0 + 3 * DK);
  const r = await istek(
    "POST",
    "/api/yaghane/sira/" + siraId + "/duzelt",
    { op_id: op(), kap: "dokme", kasa: 0, brut_kg: 3000, dara_kg: 1200, kg: 1800 },
    k1.cerez,
    izBaslik
  );
  esit(r.status, 200, "denetim: kantarcı darayı düzeltmeyle girdi");
  const sonra = await db.prepare("SELECT tetik_zaman FROM sms_kuyruk WHERE sira_id = ?").bind(siraId).first();
  esit(sonra.tetik_zaman, T0 + 3 * DK, "denetim: dara düzeltmeyle girilince KAYIT_ALINDI SMS'i tetiklendi");
}

if (bad) {
  console.log("FAIL " + (n - bad) + "/" + n + " YD15 iz kaydı, personel, nöbet ve 10 dk düzeltme (sunucu)");
  process.exit(1);
}
console.log("PASS " + n + "/" + n + " YD15 iz kaydı, personel, nöbet ve 10 dk düzeltme (sunucu)");
