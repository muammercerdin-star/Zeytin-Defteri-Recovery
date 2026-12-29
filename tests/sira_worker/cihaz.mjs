// YD11 — Cihaz kurulumu, davetle eşleşme, varsayılan ret rol kapısı, 60 gün temizliği, kurtarma kartı,
// anahtar uyuşmazlığı kilidi (K1–K8, S1–S4) sunucu testleri.
// Gerçek WebCrypto (ECDH P-256 + HKDF(salt=gizliParca) + AES-GCM-256) kullanılır; D1 dökümünde fabrika
// anahtarı, parola, gizli parça ve çözülmüş veri hiç bulunmamalıdır.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const { handle } = await import(join(root, "cloud/zeytin-sira/worker.js"));
const tohum = await import(join(root, "cloud/zeytin-sira/tohum.mjs"));
const { sutunOnbellegiSifirla } = await import(join(root, "cloud/zeytin-sira/src/sema.mjs"));
const { temizle } = await import(join(root, "cloud/zeytin-sira/src/temizlik.mjs"));
const { adAnahtari, adSifrele, b64u, iz, maskeSifrele, listeAnahtariHam, parolaYaz, yeniSir, veriAnahtari, kayitSifrele } = await import(
  join(root, "web/sira/yaghane/js/anahtar.js")
);
const { anahtarPaketiAc, anahtarPaketle, ecdhAnahtarUret, eslesmeKodu, yeniGizliParca } = await import(
  join(root, "web/sira/yaghane/js/eslesme.js")
);

const TUZ = "test-tuzu-yd11-0123456789abcdefghijkl";
const GUN = 24 * 60 * 60 * 1000;
const DK = 60 * 1000;
const T0 = Date.parse("2026-12-13T09:00:00+03:00");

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

const GOCLER = [
  "goc-sms.sql",
  "goc-istasyon.sql",
  "goc-yetki.sql",
  "goc-stok.sql",
  "goc-destek.sql",
  "goc-cihaz.sql",
];

async function ortamKur(goclu = true) {
  sutunOnbellegiSifirla();
  const db = new D1();
  db.exec(readFileSync(join(root, "cloud/zeytin-sira/schema.sql"), "utf8"));
  if (goclu) {
    for (const g of GOCLER) {
      db.exec(readFileSync(join(root, "cloud/zeytin-sira", g), "utf8"));
    }
  }
  const a = tohum.argumanlar(["--fabrika", "Ortahan Yağhane", "--kisa", "ortahan", "--ofis", "ofis1", "--havuzcu", "havuz1", "--tekrar", "2000"]);
  db.exec(await tohum.tohumSql(a, { ofis: "ofis-sifresi-1", havuzcu: "havuz-sifresi-1" }, T0));
  const env = { DB: db, GIZLI_TUZ: TUZ, SITE_ORIGIN: "https://sira.zeytindefteri.tr" };
  let simdi = T0;
  async function cagir(yol, yontem = "GET", govde, cerez = "", ekBaslik = {}) {
    const headers = { "CF-Connecting-IP": "198.51.100.7", ...ekBaslik };
    if (cerez) {
      headers.Cookie = cerez;
    }
    if (govde !== undefined) {
      headers["Content-Type"] = "application/json";
    }
    const req = new Request("https://sira.zeytindefteri.tr" + yol, {
      method: yontem,
      headers,
      body: govde === undefined ? undefined : JSON.stringify(govde),
    });
    const res = await handle(req, env, null, simdi);
    let body = null;
    try {
      body = await res.json();
    } catch {
      body = null;
    }
    const setCookie = res.headers.get("Set-Cookie") || "";
    const cookie = setCookie ? setCookie.split(";")[0] : "";
    return { status: res.status, body, cookie, setCookie, etag: res.headers.get("ETag") };
  }
  async function giris(ad, sifre) {
    const r = await cagir("/api/yaghane/giris", "POST", { kullanici_adi: ad, sifre });
    check(r.status === 200 && Boolean(r.cookie), "giriş: " + ad);
    return r.cookie;
  }
  return {
    db,
    env,
    cagir,
    giris,
    zaman: () => simdi,
    ilerle: (ms) => {
      simdi += ms;
    },
  };
}

function dbDokumu(db) {
  const tablolar = db.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all();
  let hepsi = "";
  for (const t of tablolar) {
    const satirlar = db.db.prepare("SELECT * FROM " + t.name).all();
    hepsi += "\n[" + t.name + "]\n" + JSON.stringify(satirlar);
  }
  return hepsi;
}

/** Tam uçtan uca cihaz eşleme yardımcısı (gerçek WebCrypto ECDH + HKDF(salt=gizliParca) + AES-GCM). */
async function cihazEsle(o, patronCerez, { ad, rol, sir, eski = false, kisaAd = "ortahan", kalici = true, surum = "zs-40" }) {
  const pCift = await ecdhAnahtarUret();
  const gizliParca = yeniGizliParca();
  const d1 = await o.cagir("/api/yaghane/cihazlar/davet", "POST", { ad, rol, patron_acik_anahtar: pCift.acik }, patronCerez);
  check(d1.status === 201, "davet açıldı: " + rol);
  const cCift = await ecdhAnahtarUret();
  const e1 = await o.cagir("/api/kur/esles", "POST", { belirtec: d1.body.belirtec, cihaz_acik_anahtar: cCift.acik });
  check(e1.status === 200 && e1.body.durum === "bekliyor", "cihaz eşleşmeye girdi: " + rol);
  const kodPatron = await eslesmeKodu(pCift.acik, cCift.acik);
  const kodCihaz = await eslesmeKodu(e1.body.patron_acik_anahtar, cCift.acik);
  esit(kodPatron, kodCihaz, "eşleşme kodu iki tarafta aynı: " + rol);

  const onayGovde = { patron_acik_anahtar: pCift.acik };
  if (d1.body.anahtarli) {
    onayGovde.sifreli_anahtar = await anahtarPaketle(pCift.gizli, cCift.acik, sir, {
      gizliParca,
      kisaAd,
      davetId: d1.body.id,
      patronAcik: pCift.acik,
    });
  }
  const on1 = await o.cagir("/api/yaghane/cihazlar/davet/" + d1.body.id + "/onayla", "POST", onayGovde, patronCerez);
  check(on1.status === 200 && on1.body.durum === "onaylandi", "patron onayladı: " + rol);

  if (eski) {
    // Eski sürümün onayladığı fakat henüz tamamlanmamış davet.
    o.db.db.prepare("UPDATE cihaz SET anahtarli=0 WHERE id=(SELECT cihaz_id FROM davet WHERE id=?)").run(d1.body.id);
    o.db.db.prepare("UPDATE davet SET sifreli_anahtar=NULL WHERE id=?").run(d1.body.id);
  }
  const dur = await o.cagir("/api/kur/durum", "POST", { belirtec: d1.body.belirtec, eslesme_jetonu: e1.body.eslesme_jetonu });
  check(dur.status === 200 && dur.body.durum === "onaylandi", "cihaz onayı gördü: " + rol);
  let cozulenSir = null;
  if (rol === "havuz") {
    esit(d1.body.anahtarli, true, "yeni havuz daveti anahtarlı");
    esit(dur.body.anahtarli, !eski, "onayda kayıtlı cihaz bayrağı");
  }
  if (d1.body.anahtarli && !eski) {
    if (rol === "havuz") {
      const yanlis = await anahtarPaketiAc(cCift.gizli, dur.body.patron_acik_anahtar, dur.body.sifreli_anahtar, {
        gizliParca, kisaAd, davetId: d1.body.id, cihazAcik: cCift.acik, beklenenIz: await iz(yeniSir(), kisaAd),
      });
      check(!yanlis, "yanlış izle havuz anahtarı açılamaz");
    }
    cozulenSir = await anahtarPaketiAc(cCift.gizli, dur.body.patron_acik_anahtar, dur.body.sifreli_anahtar, {
      gizliParca,
      kisaAd,
      davetId: d1.body.id,
      cihazAcik: cCift.acik,
      beklenenIz: dur.body.anahtar_izi,
    });
    check(Boolean(cozulenSir) && parolaYaz(cozulenSir) === parolaYaz(sir), "cihaz fabrika anahtarını doğru çözdü: " + rol);
  } else {
    esit(dur.body.sifreli_anahtar, null, "anahtarsız role şifreli anahtar gelmez: " + rol);
  }

  const tam = await o.cagir("/api/kur/tamamla", "POST", {
    belirtec: d1.body.belirtec,
    eslesme_jetonu: e1.body.eslesme_jetonu,
    kalici_depolama: kalici,
    surum,
  });
  check(tam.status === 200 && Boolean(tam.cookie), "kurulum tamamlandı ve çerez geldi: " + rol);
  return {
    davetId: d1.body.id,
    cihazId: tam.body.cihaz_id,
    cerez: tam.cookie,
    belirtec: d1.body.belirtec,
    gizliParca,
    eslesmeJetonu: e1.body.eslesme_jetonu,
    cozulenSir,
    hedef: tam.body.hedef,
  };
}

// ===================================================================== 1) GÖÇSÜZ ŞEMA VE K7
{
  const o = await ortamKur(false);
  const ofis = await o.giris("ofis1", "ofis-sifresi-1");
  const gun = await o.cagir("/api/yaghane/gun", "GET", undefined, ofis);
  esit(gun.status, 200, "göçsüz /gun 200");
  esit("kurtarma_karti_zaman" in gun.body, false, "göçsüz /gun'da kurtarma_karti_zaman yok");
  esit("cihaz" in gun.body, false, "göçsüz /gun'da cihaz yok");
  esit("bekleyen_davetler" in gun.body, false, "göçsüz /gun'da bekleyen_davetler yok");
  const c1 = await o.cagir("/api/yaghane/cihazlar", "GET", undefined, ofis);
  esit(c1.status, 503, "göçsüz /cihazlar 503");
  const k1 = await o.cagir("/api/kur/esles", "POST", { belirtec: "a".repeat(43), cihaz_acik_anahtar: "b".repeat(87) });
  esit(k1.status, 503, "göçsüz /kur/esles 503");

  // K7 göçsüz şemada da çalışır; başlıksız istek eskisi gibi geçer.
  const sir = yeniSir();
  const parmakIzi = await iz(sir, "ortahan");
  const an = await o.cagir("/api/yaghane/anahtar", "PUT", { iz: parmakIzi }, ofis);
  esit(an.status, 200, "göçsüz anahtar izi yazıldı");
  const adKey = await adAnahtari(sir, "ortahan");
  const sifreliAd = await adSifrele(adKey, "ortahan", "Ali Yılmaz");
  const s1 = await o.cagir("/api/yaghane/sira", "POST", { op_id: "op-gocsuz-001", kasa: 3, kg: 250, ad_sifreli: sifreliAd }, ofis);
  esit(s1.status, 201, "K7 göçsüz başlıksız istek eskisi gibi 201");
  const s2 = await o.cagir(
    "/api/yaghane/sira",
    "POST",
    { op_id: "op-gocsuz-002", kasa: 3, kg: 250, ad_sifreli: sifreliAd },
    ofis,
    { "X-Anahtar-Izi": "YANLISIZ123" }
  );
  esit(s2.status, 409, "K7 göçsüz yanlış X-Anahtar-Izi → 409");
  esit(s2.body.hata, "ANAHTAR_UYUSMAZ", "K7 göçsüz hata kodu");
}

// ===================================================================== 2) GÖÇ TEKRARI VE OLAY SATIR BEKÇİSİ
{
  sutunOnbellegiSifirla();
  const db = new D1();
  db.exec(readFileSync(join(root, "cloud/zeytin-sira/schema.sql"), "utf8"));
  for (const g of GOCLER.slice(0, -1)) {
    db.exec(readFileSync(join(root, "cloud/zeytin-sira", g), "utf8"));
  }
  db.db.prepare("INSERT INTO olay (id, yaghane_id, zaman, kod, destek, islem) VALUES (42, 1, ?, 'DESTEK_ACILDI', 1, 'oturum')").run(T0);
  db.exec(readFileSync(join(root, "cloud/zeytin-sira/goc-cihaz.sql"), "utf8"));
  const satir = db.db.prepare("SELECT * FROM olay WHERE id = 42").get();
  esit(satir.kod, "DESTEK_ACILDI", "goc-cihaz: olay satırı ve id korundu");
  esit(satir.islem, "oturum", "goc-cihaz: olay.islem korundu");
  let tekrarHata = "";
  try {
    db.exec(readFileSync(join(root, "cloud/zeytin-sira/goc-cihaz.sql"), "utf8"));
  } catch (e) {
    tekrarHata = String(e.message || e);
  }
  check(/duplicate column/i.test(tekrarHata), "goc-cihaz tekrar çalıştırmada duplicate column ile durur");
}

// ===================================================================== 3) K2, K3, S1: DAVET, EŞLEŞME, D1 DÖKÜMÜ
{
  const o = await ortamKur(true);
  const ofis = await o.giris("ofis1", "ofis-sifresi-1");
  const pk = await o.cagir("/api/yaghane/kullanicilar", "POST", { kullanici_adi: "patron1", sifre: "patron-sifresi-1", rol: "patron" }, ofis);
  esit(pk.status, 201, "patron1 açıldı");
  const patron = await o.giris("patron1", "patron-sifresi-1");

  // S1: patron_acik_anahtar olmadan davet açılamaz
  const eks = await o.cagir("/api/yaghane/cihazlar/davet", "POST", { ad: "Dolum 1", rol: "dolum" }, patron);
  esit(eks.status, 400, "S1: patron_acik_anahtar zorunlu (400)");
  // S1: /hazirla ucu kaldırıldı → 404
  const haz = await o.cagir("/api/yaghane/cihazlar/davet/1/hazirla", "POST", { patron_acik_anahtar: "A".repeat(87) }, patron);
  esit(haz.status, 404, "S1: /davet/:id/hazirla ucu yok (404)");

  // Anahtarsız fabrikada dolum daveti 409 ANAHTAR_YOK, havuz daveti de aynı kuralda
  const pCift0 = await ecdhAnahtarUret();
  const dAnahtarsiz = await o.cagir("/api/yaghane/cihazlar/davet", "POST", { ad: "Dolum 1", rol: "dolum", patron_acik_anahtar: pCift0.acik }, patron);
  esit(dAnahtarsiz.status, 409, "anahtar olmadan dolum daveti 409");
  esit(dAnahtarsiz.body.hata, "ANAHTAR_YOK", "hata ANAHTAR_YOK");

  const havuzYok = await o.cagir("/api/yaghane/cihazlar/davet", "POST",
    { ad: "Havuz", rol: "havuz", patron_acik_anahtar: pCift0.acik }, patron);
  esit(havuzYok.status, 409, "anahtar olmadan havuz daveti reddedildi");
  // Fabrika anahtarı oluştur
  const sir = yeniSir();
  const parola = parolaYaz(sir);
  const parmakIzi = await iz(sir, "ortahan");
  esit((await o.cagir("/api/yaghane/anahtar", "PUT", { iz: parmakIzi }, patron)).status, 200, "fabrika anahtarı yazıldı");

  // Süresi dolan davet (10 dk + 1 ms)
  const pExp = await ecdhAnahtarUret();
  const dExp = await o.cagir("/api/yaghane/cihazlar/davet", "POST", { ad: "Geçici", rol: "havuz", patron_acik_anahtar: pExp.acik }, patron);
  esit(dExp.status, 201, "10 dk davet açıldı");
  esit(dExp.body.bitis - o.zaman(), 10 * DK, "davet ömrü tam 10 dk");
  o.ilerle(10 * DK + 1);
  const cExp = await ecdhAnahtarUret();
  const eExp = await o.cagir("/api/kur/esles", "POST", { belirtec: dExp.body.belirtec, cihaz_acik_anahtar: cExp.acik });
  esit(eExp.status, 410, "10 dk dolunca davet 410");

  // İkinci açık anahtar reddi + onaysız anahtar gitmez + reddedilen davet tekrar kullanılamaz
  const pLock = await ecdhAnahtarUret();
  const dLock = await o.cagir("/api/yaghane/cihazlar/davet", "POST", { ad: "Dolum kilit", rol: "dolum", patron_acik_anahtar: pLock.acik }, patron);
  const c1 = await ecdhAnahtarUret();
  const c2 = await ecdhAnahtarUret();
  const eLock1 = await o.cagir("/api/kur/esles", "POST", { belirtec: dLock.body.belirtec, cihaz_acik_anahtar: c1.acik });
  esit(eLock1.status, 200, "ilk cihaz eşleşmeye girdi");
  const eLock2 = await o.cagir("/api/kur/esles", "POST", { belirtec: dLock.body.belirtec, cihaz_acik_anahtar: c2.acik });
  esit(eLock2.status, 409, "ikinci cihazın açık anahtarı reddedildi (409)");
  esit(eLock2.body.hata, "DAVET_KULLANILDI", "hata DAVET_KULLANILDI");

  // Onaysız durum: sifreli_anahtar null; yanlış eslesme_jetonu: 403
  const dBek = await o.cagir("/api/kur/durum", "POST", { belirtec: dLock.body.belirtec, eslesme_jetonu: eLock1.body.eslesme_jetonu });
  esit(dBek.status, 200, "bekliyor durumu 200");
  esit(dBek.body.sifreli_anahtar, null, "onaysız anahtar gitmez");
  const dYetkisiz = await o.cagir("/api/kur/durum", "POST", { belirtec: dLock.body.belirtec, eslesme_jetonu: "Z".repeat(43) });
  esit(dYetkisiz.status, 403, "yanlış eslesme_jetonu 403");
  const tOnaysiz = await o.cagir("/api/kur/tamamla", "POST", { belirtec: dLock.body.belirtec, eslesme_jetonu: eLock1.body.eslesme_jetonu });
  esit(tOnaysiz.status, 410, "onaysız tamamlama reddedildi");

  // Patron /gun yoklamasında bekleyen daveti görür
  const gunPat = await o.cagir("/api/yaghane/gun", "GET", undefined, patron);
  check(Array.isArray(gunPat.body.bekleyen_davetler) && gunPat.body.bekleyen_davetler.some((x) => x.id === dLock.body.id), "/gun bekleyen_davetler içerir");

  // Reddedilen davet silinir ve bir daha kullanılamaz
  esit((await o.cagir("/api/yaghane/cihazlar/davet/" + dLock.body.id + "/reddet", "POST", {}, patron)).status, 200, "davet reddedildi");
  const dRedRow = o.db.db.prepare("SELECT patron_acik_anahtar, cihaz_acik_anahtar, sifreli_anahtar, eslesme_ozet FROM davet WHERE id = ?").get(dLock.body.id);
  esit([dRedRow.patron_acik_anahtar, dRedRow.cihaz_acik_anahtar, dRedRow.sifreli_anahtar, dRedRow.eslesme_ozet], [null, null, null, null], "reddedilen davette anahtarlar NULL");
  esit((await o.cagir("/api/kur/esles", "POST", { belirtec: dLock.body.belirtec, cihaz_acik_anahtar: c2.acik })).status, 410, "reddedilen davet tekrar kullanılamaz");

  // Havuz daveti şifreli anahtar gerektirir (400)
  const pHav = await ecdhAnahtarUret();
  const dHav = await o.cagir("/api/yaghane/cihazlar/davet", "POST", { ad: "Havuz 0", rol: "havuz", patron_acik_anahtar: pHav.acik }, patron);
  const cHav = await ecdhAnahtarUret();
  await o.cagir("/api/kur/esles", "POST", { belirtec: dHav.body.belirtec, cihaz_acik_anahtar: cHav.acik });
  const hYanlis = await o.cagir(
    "/api/yaghane/cihazlar/davet/" + dHav.body.id + "/onayla",
    "POST",
    { patron_acik_anahtar: pHav.acik },
    patron
  );
  esit(hYanlis.status, 400, "havuz zarf olmadan onaylanmaz");
  esit(hYanlis.body.mesaj, "Yeni davet açın.", "yeniden davet uyarısı");
  await o.cagir("/api/yaghane/cihazlar/davet/" + dHav.body.id + "/reddet", "POST", {}, patron);

  // Tam uçtan uca dolum cihazı kurulumu + D1 gizlilik dökümü
  const dolum = await cihazEsle(o, patron, { ad: "Dolum tableti 1", rol: "dolum", sir });
  // Tamamlandıktan sonra şifreli anahtar ve açık anahtarlar davetten silinir
  const tamRow = o.db.db.prepare("SELECT durum, patron_acik_anahtar, cihaz_acik_anahtar, sifreli_anahtar, eslesme_ozet FROM davet WHERE id = ?").get(dolum.davetId);
  esit(tamRow.durum, "tamamlandi", "davet durumu tamamlandi");
  esit([tamRow.patron_acik_anahtar, tamRow.cihaz_acik_anahtar, tamRow.sifreli_anahtar, tamRow.eslesme_ozet], [null, null, null, null], "tamamlanınca şifreli/açık anahtarlar ve jeton özeti silindi");
  // Tek kullanımlık: tekrar /esles ve /tamamla 410
  esit((await o.cagir("/api/kur/esles", "POST", { belirtec: dolum.belirtec, cihaz_acik_anahtar: c2.acik })).status, 410, "tamamlanan davet tekrar kullanılamaz");
  esit((await o.cagir("/api/kur/tamamla", "POST", { belirtec: dolum.belirtec, eslesme_jetonu: dolum.eslesmeJetonu })).status, 410, "tamamla ikinci kez 410");

  // Müşteri ekle (şifreli) ve D1 dökümünde hiçbir sır/parola/gizliParca/düz isim yok
  const adKey = await adAnahtari(sir, "ortahan");
  const gizliIsim = "Muammer Çerdin";
  const adSif = await adSifrele(adKey, "ortahan", gizliIsim);
  esit((await o.cagir("/api/yaghane/sira", "POST", { op_id: "op-dokum-001", kasa: 4, kg: 300, ad_sifreli: adSif }, patron, { "X-Anahtar-Izi": parmakIzi })).status, 201, "şifreli müşteri yazıldı");
  const dokum = dbDokumu(o.db);
  check(!dokum.includes(b64u(sir)), "D1 dökümünde fabrika sırrı (b64u) YOK");
  check(!dokum.includes(parola), "D1 dökümünde fabrika parolası YOK");
  check(!dokum.includes(parola.replaceAll("-", "")), "D1 dökümünde tiresiz parola YOK");
  check(!dokum.includes(dolum.gizliParca), "S1: D1 dökümünde davet gizli parçası YOK");
  check(!dokum.includes(dolum.belirtec), "D1 dökümünde düz davet belirteci YOK");
  check(!dokum.includes(dolum.eslesmeJetonu), "D1 dökümünde düz eşleşme jetonu YOK");
  check(!dokum.includes(gizliIsim), "D1 dökümünde çözülmüş müşteri adı YOK");

  // Gizli cihaz kullanıcısı (~cihaz-1) Kullanıcılar listesinde görünmez
  const kulList = await o.cagir("/api/yaghane/kullanicilar", "GET", undefined, patron);
  check(!kulList.body.kullanicilar.some((k) => k.kullanici_adi.startsWith("~")), "gizli ~cihaz kullanıcısı listede görünmez");

  // ===================================================================== 4) ROL İZİN MATRİSİ (K1 + S3 + Q1)
  // Tüm diğer 4 rolü de eşle
  const cOfis = await cihazEsle(o, patron, { ad: "Ofis PC 1", rol: "ofis", sir });
  const cKantar = await cihazEsle(o, patron, { ad: "Kantar 1", rol: "kantar", sir });
  const cHavuz = await cihazEsle(o, patron, { ad: "Havuz 1", rol: "havuz", sir });
  const cTv = await cihazEsle(o, patron, { ad: "Salon TV", rol: "tv", sir });
  esit(
    [cOfis.hedef, cKantar.hedef, cHavuz.hedef, dolum.hedef, cTv.hedef],
    ["/yaghane/ofis.html", "/yaghane/ofis.html?gorunum=yeni#kantar", "/yaghane/havuzcu.html", "/yaghane/havuzcu.html", "/yaghane/tv.html"],
    "5 rolün hedef adresleri doğru"
  );

  // Kasa ve kantar açık yapalım ki kantar/ofis uçları 503/403 değil gerçek izinle sınansın
  await o.cagir("/api/yaghane/ayar", "PUT", { kasa_acik: 1, kantar_acik: 1 }, patron);
  const sRow = await o.cagir("/api/yaghane/sira", "POST", { op_id: "op-matris-001", kasa: 5, kg: 500, ad_sifreli: adSif }, patron, { "X-Anahtar-Izi": parmakIzi });
  const siraId = sRow.body.id;

  // Tüm cihaz rolleri için kesin yasak uçlar: 403 CIHAZ_YASAK
  const tumCihazlar = [
    ["ofis", cOfis.cerez],
    ["kantar", cKantar.cerez],
    ["havuz", cHavuz.cerez],
    ["dolum", dolum.cerez],
    ["tv", cTv.cerez],
  ];
  for (const [rAd, cz] of tumCihazlar) {
    for (const [yol, yontem, gv] of [
      ["/api/yaghane/kullanicilar", "GET", undefined],
      ["/api/yaghane/anahtar", "PUT", { iz: parmakIzi, yenile: true }],
      ["/api/yaghane/kurtarma-karti", "POST", {}],
      ["/api/yaghane/cihazlar", "GET", undefined],
      ["/api/yaghane/cihazlar/davet", "POST", { ad: "X", rol: "tv", patron_acik_anahtar: pExp.acik }],
      ["/api/yaghane/destek-islemleri", "GET", undefined],
      ["/api/yaghane/kokpit", "GET", undefined],
      ["/api/yaghane/olaylar", "GET", undefined],
      ["/api/yaghane/cikis", "POST", {}],
    ]) {
      const rr = await o.cagir(yol, yontem, gv, cz);
      esit(rr.status, 403, rAd + " cihazı yasak uç 403: " + yontem + " " + yol);
    }
  }

  // S3 HAVUZ: yalnız GET /gun, POST /hata, POST /sira/:id/baslat, POST /sira/:id/geri (beklenen: isleniyor)
  esit((await o.cagir("/api/yaghane/gun", "GET", undefined, cHavuz.cerez)).status, 200, "havuz GET /gun 200");
  esit((await o.cagir("/api/yaghane/sira", "POST", { op_id: "op-h-y", kasa: 1, kg: 100 }, cHavuz.cerez)).status, 403, "S3 havuz POST /sira 403");
  esit((await o.cagir("/api/yaghane/yedek", "POST", { adet: 2 }, cHavuz.cerez)).status, 403, "S3 havuz POST /yedek 403");
  esit((await o.cagir("/api/yaghane/sira/" + siraId + "/maske", "PUT", { ad_maske: "1." + "M".repeat(44) }, cHavuz.cerez)).status, 403, "S3 havuz PUT /maske 403");
  esit((await o.cagir("/api/yaghane/sira/" + siraId + "/iptal", "POST", { beklenen: "sirada" }, cHavuz.cerez)).status, 403, "S3 havuz /iptal 403");
  esit((await o.cagir("/api/yaghane/sira/" + siraId + "/tasi", "POST", { yon: "yukari" }, cHavuz.cerez)).status, 403, "S3 havuz /tasi 403");
  esit((await o.cagir("/api/yaghane/sira/" + siraId + "/teslim", "POST", {}, cHavuz.cerez)).status, 403, "S3 havuz /teslim 403");
  esit((await o.cagir("/api/yaghane/sira/" + siraId + "/bitti", "POST", {}, cHavuz.cerez)).status, 403, "S3 havuz /bitti 403");
  esit((await o.cagir("/api/yaghane/sira/" + siraId + "/yag", "POST", { yag_kg: 80 }, cHavuz.cerez)).status, 403, "S3 havuz /yag 403");
  esit((await o.cagir("/api/yaghane/sira/" + siraId + "/duzelt", "POST", { kasa: 2, kg: 200 }, cHavuz.cerez)).status, 403, "S3 havuz /duzelt 403");
  esit((await o.cagir("/api/yaghane/sira/" + siraId + "/geri", "POST", { beklenen: "teslim" }, cHavuz.cerez)).status, 403, "S3 havuz /geri teslim 403");
  esit((await o.cagir("/api/yaghane/sira/" + siraId + "/baslat", "POST", { op_id: "op-h-bas1" }, cHavuz.cerez)).status, 200, "S3 havuz /baslat 200");
  esit((await o.cagir("/api/yaghane/sira/" + siraId + "/geri", "POST", { op_id: "op-h-ger1", beklenen: "isleniyor" }, cHavuz.cerez)).status, 200, "S3 havuz /geri isleniyor 200");
  esit((await o.cagir("/api/yaghane/sira/" + siraId + "/baslat", "POST", { op_id: "op-h-bas2" }, cHavuz.cerez)).status, 200, "S3 havuz tekrar /baslat 200");

  // S3 DOLUM: yalnız GET /gun, POST /hata, PUT /maske, POST /bitti, /yag, /duzelt (yalnız yağ/asit), /geri (teslim/iptal hariç)
  const listeHam = await listeAnahtariHam(sir, "ortahan");
  const maskeSif = await maskeSifrele(listeHam, "Mu***** Çe****");
  esit((await o.cagir("/api/yaghane/sira/" + siraId + "/maske", "PUT", { ad_maske: maskeSif }, dolum.cerez, { "X-Anahtar-Izi": parmakIzi })).status, 200, "S3 dolum PUT /maske 200");
  esit((await o.cagir("/api/yaghane/sira", "POST", { op_id: "op-d-y", kasa: 1, kg: 100 }, dolum.cerez)).status, 403, "S3 dolum POST /sira 403");
  esit((await o.cagir("/api/yaghane/yedek", "POST", { adet: 2 }, dolum.cerez)).status, 403, "S3 dolum POST /yedek 403");
  esit((await o.cagir("/api/yaghane/sira/" + siraId + "/baslat", "POST", {}, dolum.cerez)).status, 403, "S3 dolum /baslat 403");
  esit((await o.cagir("/api/yaghane/sira/" + siraId + "/iptal", "POST", { beklenen: "isleniyor" }, dolum.cerez)).status, 403, "S3 dolum /iptal 403");
  esit((await o.cagir("/api/yaghane/sira/" + siraId + "/teslim", "POST", {}, dolum.cerez)).status, 403, "S3 dolum /teslim 403");
  esit((await o.cagir("/api/yaghane/sira/" + siraId + "/tasi", "POST", { yon: "yukari" }, dolum.cerez)).status, 403, "S3 dolum /tasi 403");
  esit((await o.cagir("/api/yaghane/sira/" + siraId + "/bitti", "POST", { op_id: "op-d-bit1", yag_kg: 95 }, dolum.cerez)).status, 200, "S3 dolum /bitti 200");
  esit((await o.cagir("/api/yaghane/sira/" + siraId + "/yag", "POST", { op_id: "op-d-yag1", yag_kg: 96, asit: 0.4 }, dolum.cerez)).status, 200, "S3 dolum /yag 200");
  esit((await o.cagir("/api/yaghane/sira/" + siraId + "/duzelt", "POST", { kasa: 2, kg: 450 }, dolum.cerez)).status, 403, "S3 dolum /duzelt kasa/kg 403");
  esit((await o.cagir("/api/yaghane/sira/" + siraId + "/duzelt", "POST", { ad_degisti: true, ad_sifreli: adSif }, dolum.cerez)).status, 403, "S3 dolum /duzelt ad_sifreli 403");
  esit((await o.cagir("/api/yaghane/sira/" + siraId + "/duzelt", "POST", { op_id: "op-d-duz1", yag_kg: 97, asit: 0.3 }, dolum.cerez)).status, 200, "S3 dolum /duzelt yalnız yağ/asit 200");
  esit((await o.cagir("/api/yaghane/sira/" + siraId + "/geri", "POST", { beklenen: "teslim" }, dolum.cerez)).status, 403, "S3 dolum /geri teslim 403");
  esit((await o.cagir("/api/yaghane/sira/" + siraId + "/geri", "POST", { op_id: "op-d-ger1", beklenen: "bitti" }, dolum.cerez)).status, 200, "S3 dolum /geri bitti 200");

  // Q1 KANTAR: kantar + sıra + üretici + sms/kayit açık; kasa/ayar/rapor/durakla 403
  const veriKey = await veriAnahtari(sir, "ortahan");
  const uVeri = await kayitSifrele(veriKey, "ortahan", "uretici", "op-kant-u1", { ad: "Hasan Kaya", koy: "Köy" });
  esit((await o.cagir("/api/yaghane/uretici", "GET", undefined, cKantar.cerez)).status, 200, "Q1 kantar GET /uretici 200");
  esit((await o.cagir("/api/yaghane/uretici", "POST", { op_id: "op-kant-u1", veri_sifreli: uVeri }, cKantar.cerez, { "X-Anahtar-Izi": parmakIzi })).status, 201, "Q1 kantar POST /uretici 201");
  esit((await o.cagir("/api/yaghane/kasa", "GET", undefined, cKantar.cerez)).status, 403, "kantar GET /kasa 403");
  esit((await o.cagir("/api/yaghane/ayar", "PUT", { kapasite_kg_saat: 1500 }, cKantar.cerez)).status, 403, "kantar PUT /ayar 403");
  esit((await o.cagir("/api/yaghane/rapor", "GET", undefined, cKantar.cerez)).status, 403, "kantar GET /rapor 403");
  esit((await o.cagir("/api/yaghane/durakla", "POST", { duraklat: true }, cKantar.cerez)).status, 403, "kantar POST /durakla 403");

  // TV: yalnız GET /gun ve POST /hata
  esit((await o.cagir("/api/yaghane/gun", "GET", undefined, cTv.cerez)).status, 200, "tv GET /gun 200");
  esit((await o.cagir("/api/yaghane/sira", "POST", { op_id: "op-tv-1", kasa: 1, kg: 100 }, cTv.cerez)).status, 403, "tv POST /sira 403");
  esit((await o.cagir("/api/yaghane/sira/" + siraId + "/baslat", "POST", {}, cTv.cerez)).status, 403, "tv /baslat 403");

  // OFIS cihazı: günlük iş açık; yonetim_patron = 1 olunca ayar kısıtlanır
  esit((await o.cagir("/api/yaghane/kasa", "GET", undefined, cOfis.cerez)).status, 200, "ofis cihazı GET /kasa 200");
  await o.cagir("/api/yaghane/ayar", "PUT", { yonetim_patron: 1 }, patron);
  esit((await o.cagir("/api/yaghane/ayar", "PUT", { kapasite_kg_saat: 1800 }, cOfis.cerez)).status, 403, "ofis cihazı yonetim_patron=1 iken ayar 403");

  // ===================================================================== 5) K7 + S4: ANAHTAR UYUŞMAZLIĞI KİLİDİ
  const k7Yanlis = await o.cagir(
    "/api/yaghane/sira",
    "POST",
    { op_id: "op-k7-yanlis", kasa: 2, kg: 180, ad_sifreli: adSif },
    cOfis.cerez,
    { "X-Anahtar-Izi": "ESKIANAH123" }
  );
  esit(k7Yanlis.status, 409, "K7 yanlış X-Anahtar-Izi → 409");
  esit(k7Yanlis.body.hata, "ANAHTAR_UYUSMAZ", "K7 hata kodu ANAHTAR_UYUSMAZ");
  esit(k7Yanlis.body.mesaj, "Bu cihazın anahtarı eski. Patrondan yeniden eşleme isteyin.", "K7 mesajı tam");
  // Şifresiz işlem yanlış X-Anahtar-Izi başlığıyla bile etkilenmez
  const k7Sifresiz = await o.cagir(
    "/api/yaghane/sira",
    "POST",
    { op_id: "op-k7-sifresiz", kasa: 2, kg: 180 },
    cOfis.cerez,
    { "X-Anahtar-Izi": "ESKIANAH123" }
  );
  esit(k7Sifresiz.status, 201, "K7 şifresiz POST /sira etkilenmez (201)");
  // YD17 (M5-ii): cihaz oturumunda başlıksız şifreli yazım (eski sayfa) artık 409; eski sayfa Türkçe mesajı gösterir.
  const k7Basliksiz = await o.cagir("/api/yaghane/sira", "POST", { op_id: "op-k7-eski", kasa: 2, kg: 180, ad_sifreli: adSif }, cOfis.cerez);
  esit([k7Basliksiz.status, k7Basliksiz.body && k7Basliksiz.body.hata, k7Basliksiz.body && k7Basliksiz.body.mesaj], [409, "ANAHTAR_IZI_YOK", "Bu sayfa eski sürüm, sayfayı yenileyin."], "K7 + YD17: cihazda başlıksız şifreli yazım 409");

  // ===================================================================== 6) K6 KURTARMA KARTI VE K8 FABRİKA ADI
  const gOnce = await o.cagir("/api/yaghane/gun", "GET", undefined, patron);
  esit(gOnce.body.kurtarma_karti_zaman, null, "kurtarma kartı başlangıçta null");
  const kk = await o.cagir("/api/yaghane/kurtarma-karti", "POST", {}, patron);
  esit(kk.status, 200, "kurtarma kartı onaylandı");
  const gSonra = await o.cagir("/api/yaghane/gun", "GET", undefined, patron);
  esit(gSonra.body.kurtarma_karti_zaman, kk.body.kurtarma_karti_zaman, "/gun kurtarma_karti_zaman döner");
  // K8: fabrika adı PUT /ayar ile güncellenir
  const adDeg = await o.cagir("/api/yaghane/ayar", "PUT", { ad: "Ortahan Zeytinyağı" }, patron);
  esit(adDeg.status, 200, "K8 PUT /ayar ad 200");
  esit(adDeg.body.ad, "Ortahan Zeytinyağı", "K8 yeni fabrika adı döndü");
  // Anahtar yenilenince kurtarma_karti_zaman sıfırlanır
  const yeniIz = await iz(yeniSir(), "ortahan");
  esit((await o.cagir("/api/yaghane/anahtar", "PUT", { iz: yeniIz, yenile: true, fabrika_adi: "Ortahan Zeytinyağı" }, patron)).status, 200, "anahtar yenilendi (YD17: fabrika adıyla)");
  esit((await o.cagir("/api/yaghane/gun", "GET", undefined, patron)).body.kurtarma_karti_zaman, null, "anahtar yenilenince kurtarma_karti_zaman sıfırlandı");

  // ===================================================================== 7) K5 + S2: İPTAL (401 CIHAZ_IPTAL) VE 60 GÜN TEMİZLİĞİ
  const liste = await o.cagir("/api/yaghane/cihazlar", "GET", undefined, patron);
  esit(liste.status, 200, "GET /cihazlar 200");
  esit(liste.body.cihazlar.length, 5, "5 eşlenmiş cihaz listede");
  const dolumSatir = liste.body.cihazlar.find((x) => x.id === dolum.cihazId);
  esit([dolumSatir.anahtarli, dolumSatir.kalici_depolama, dolumSatir.son_surum], [true, true, "zs-40"], "cihaz listesi alanları eksiksiz");

  // Patron dolum cihazını iptal eder → sonraki istek 401 CIHAZ_IPTAL
  const ip = await o.cagir("/api/yaghane/cihazlar/" + dolum.cihazId, "DELETE", undefined, patron);
  esit(ip.status, 200, "DELETE /cihazlar/:id 200");
  const son = await o.cagir("/api/yaghane/gun", "GET", undefined, dolum.cerez);
  esit(son.status, 401, "iptal edilen cihaz sonraki istekte 401");
  esit(son.body.hata, "CIHAZ_IPTAL", "S2: iptal edilen cihaz açık hata kodu CIHAZ_IPTAL alır");

  // Normal çerezsiz istek 401 OTURUM_YOK (CIHAZ_IPTAL değil!)
  const normal401 = await o.cagir("/api/yaghane/gun", "GET");
  esit([normal401.status, normal401.body.hata], [401, "OTURUM_YOK"], "S2: normal 401 CIHAZ_IPTAL değildir");

  // Olay tablosunda CIHAZ_EKLENDI ve CIHAZ_IPTAL kayıtları
  const olaylar = o.db.db.prepare("SELECT kod, islem FROM olay WHERE kod IN ('CIHAZ_EKLENDI', 'CIHAZ_IPTAL') ORDER BY id").all();
  check(olaylar.filter((x) => x.kod === "CIHAZ_EKLENDI").length === 5, "5 CIHAZ_EKLENDI olayı yazıldı");
  check(olaylar.filter((x) => x.kod === "CIHAZ_IPTAL").length === 1, "1 CIHAZ_IPTAL olayı yazıldı");

  // 60 gün görülmeyen cihaz cron temizliğinde iptal edilir; sonraki isteği 401 CIHAZ_IPTAL alır
  o.ilerle(60 * GUN + 1000);
  await temizle(o.db, o.zaman());
  const tvSonra = await o.cagir("/api/yaghane/gun", "GET", undefined, cTv.cerez);
  esit([tvSonra.status, tvSonra.body.hata], [401, "CIHAZ_IPTAL"], "60 gün görülmeyen cihaz cron ile iptal → 401 CIHAZ_IPTAL");
  const zamanOlay = o.db.db.prepare("SELECT COUNT(*) AS n FROM olay WHERE kod = 'CIHAZ_IPTAL' AND islem = 'zaman_asimi'").get();
  check(Number(zamanOlay.n) >= 4, "60 gün temizliği olay tablosuna zaman_asimi ile CIHAZ_IPTAL yazdı");
  // İptalinden 30 gün geçince ölü oturum satırları da temizlenir
  o.ilerle(31 * GUN);
  await temizle(o.db, o.zaman());
  const kalanOturum = o.db.db.prepare("SELECT COUNT(*) AS n FROM oturum WHERE cihaz_id IS NOT NULL").get();
  esit(Number(kalanOturum.n), 0, "iptalden 30 gün sonra ölü cihaz oturumları silindi");
}

// YD70-A · Aynı fabrika, aynı veri, gerçek HTTP cevapları.
{
  const o = await ortamKur();
  for (const g of [
    "kabul", "arac", "iz", "dolum", "dolum-2", "duzeltme-sebep", "durakla-2",
    "kasa-acilis", "stok-2", "hak-tank", "iz-para", "destek-talep", "sorgu-yuku",
  ]) {
    o.db.exec(readFileSync(join(root, "cloud/zeytin-sira/goc-" + g + ".sql"), "utf8"));
  }
  const db = o.db.db;
  db.exec("UPDATE kullanici SET patron=1 WHERE kullanici_adi='ofis1'");
  const patron = await o.giris("ofis1", "ofis-sifresi-1");
  const hesap = await o.giris("havuz1", "havuz-sifresi-1");
  const sir = yeniSir();
  await o.cagir("/api/yaghane/anahtar", "PUT", { iz: await iz(sir, "ortahan") }, patron);
  const cihaz = {};
  for (const rol of ["ofis", "kantar", "dolum", "tv", "havuz"]) {
    cihaz[rol] = (await cihazEsle(o, patron, { ad: rol, rol, sir })).cerez;
  }
  const eski = await cihazEsle(o, patron, { ad: "Eski", rol: "havuz", sir, eski: true });
  const gun = (cerez, etag) => o.cagir("/api/yaghane/gun", "GET", undefined, cerez, etag ? { "If-None-Match": etag } : {});
  const yeni = await o.cagir("/api/yaghane/sira", "POST", { op_id: "yd70-ekle", kg: 500, kasa: 4 }, patron);
  esit(yeni.status, 201, "örnek sıra");
  const id = yeni.body.id;
  const key = await veriAnahtari(sir, "ortahan");
  const kart = await kayitSifrele(key, "ortahan", "uretici", "yd70-u", { tel: "5".repeat(10), tel_onay: true });
  const cari = await kayitSifrele(key, "ortahan", "cari_hareket", "yd70-c", { tur: "veresiye", borc: 99173 });
  db.prepare("INSERT INTO uretici(yaghane_id,veri_sifreli,olusturma,op_id) VALUES(1,?,?,?)").run(kart, T0, "yd70-u");
  db.prepare("INSERT INTO cari_hareket(yaghane_id,uretici_id,sira_id,zaman,veri_sifreli,op_id) VALUES(1,1,?,?,?,?)")
    .run(id, T0, cari, "yd70-c");
  db.exec("UPDATE yaghane SET ucret_kg=37, bidon5_kurus=8217, bidon_yesil_kurus=9921, kasa_acik=1");
  db.prepare("UPDATE sira SET ucret_kg=37, uretici_id=1, brut_kg=600, dara_kg=100, ad_sifreli=? WHERE id=?")
    .run(await adSifrele(await adAnahtari(sir, "ortahan"), "ortahan", "Deneme"), id);
  const yasak = /ucret|kurus|fiyat|hak_|tutar|cari|borc|veresiye|tel|sms|stok|uretici|not|destek|sezon|kasa_|veri_sifreli/;
  function tara(x) {
    if (!x || typeof x !== "object") {
      return x !== kart && x !== cari;
    }
    return Object.entries(x).every(([k, v]) => !yasak.test(k) && tara(v));
  }
  for (const cerez of [cihaz.ofis, cihaz.kantar, hesap, cihaz.tv, cihaz.dolum]) {
    const r = await gun(cerez);
    esit(r.status, 200, "diğer roller günlük yanıtı");
    check(!r.body.havuz_bicim && r.body.ben && r.body.ozet && r.body.ayar.kasa_acik, "geniş sözleşme korunur");
    if (cerez !== cihaz.dolum) {
      check(r.body.ayar.ucret_kg === 37 && r.body.sira[0].ucret_kg === 37, "önceki ücret alanları korunur");
    } else {
      check(!r.body.ayar.ucret_kg && !r.body.sira[0].ucret_kg, "dolum fiyat sınırı korunur");
    }
  }
  const ilk = await gun(cihaz.havuz);
  esit(ilk.status, 200, "havuz tam liste");
  check(tara(ilk.body) && ilk.body.havuz_bicim === 1, "havuzda mali ve kişisel ek yok");
  const satir = ilk.body.sira[0];
  check(satir.ad_sifreli && satir.token && satir.kod && satir.kasa === 4, "ad, fiş ve adet var");
  check(["kap", "brut_kg", "dara_kg", "ara_kg", "plaka_sifreli", "yer_sifreli"].every(k => k in satir), "tartım ve yer alanları");
  const eskiGun = await gun(eski.cerez);
  check(tara(eskiGun.body) && !eskiGun.body.cihaz.anahtarli && !eskiGun.body.sira[0].ad_sifreli, "eski cihaz isimsiz açılır");
  check(ilk.etag?.includes(".h1a"), "havuz biçim etiketi");
  esit((await gun(cihaz.havuz, ilk.etag.replace(".h1a", ""))).status, 200, "eski etiket yenilenir");
  esit((await gun(cihaz.havuz, ilk.etag)).status, 304, "güncel etiket");
  const yol = "/api/yaghane/sira/" + id;
  const baslat = op_id => o.cagir(yol + "/baslat", "POST", { op_id }, cihaz.havuz);
  for (const [op, kod] of [["yd70-bas", 200], ["yd70-bas", 200], ["yd70-iki", 409], ["yd70-iki", 409]]) {
    const r = await baslat(op);
    check(r.status === kod && tara(r.body), "başlat, tekrar ve çakışma güvenli");
  }
  const son = await gun(cihaz.havuz, ilk.etag);
  check(son.status === 200 && son.etag !== ilk.etag && tara(son.body), "değişince yeniden tam liste");
  const kirli = JSON.stringify({ id, ucret_kg: 37, cari: { veri_sifreli: cari } });
  db.prepare("INSERT INTO islem_kaydi(yaghane_id,op_id,durum,sonuc,zaman) VALUES(1,?,200,?,?)").run("yd70-baska", kirli, T0);
  const tekrar = await baslat("yd70-baska");
  check(tekrar.body.tekrar && tara(tekrar.body), "başka işlem sonucundan ücret taşınmaz");
  const goz = await o.cagir(yol + "/goz", "PUT", { op_id: "yd70-baska" }, cihaz.havuz);
  check(goz.body.tekrar && tara(goz.body), "göz tekrarında ücret taşınmaz");
}

// YD69 · Eşleştirilmiş havuz cihazıyla gerçek Worker yolunu dene.
{
  const o = await ortamKur(true);
  o.db.exec(readFileSync(join(root, "cloud/zeytin-sira/goc-durakla-2.sql"), "utf8"));
  const ofis = await o.giris("ofis1", "ofis-sifresi-1");
  const pk = await o.cagir("/api/yaghane/kullanicilar", "POST", { kullanici_adi: "patron1", sifre: "patron-sifresi-1", rol: "patron" }, ofis);
  esit(pk.status, 201, "patron1 açıldı");
  const patron = await o.giris("patron1", "patron-sifresi-1");
  const sir = yeniSir();
  const anahtar = await o.cagir("/api/yaghane/anahtar", "PUT", { iz: await iz(sir, "ortahan") }, patron);
  esit(anahtar.status, 200, "havuz için anahtar hazır");
  const cHavuz = await cihazEsle(o, patron, { ad: "Havuz 1", rol: "havuz", sir });
  let sayac = 0;
  const op = () => "yd69-deneme-" + ++sayac;
  const post = (yol, veri = {}) => o.cagir("/api/yaghane/sira/" + yol, "POST", { op_id: op(), ...veri }, cHavuz.cerez);
  async function baslat() {
    const r = await o.cagir("/api/yaghane/sira", "POST", { op_id: op(), kasa: 5, kg: 500 }, ofis);
    const id = r.body.id;
    const bas = await post(id + "/baslat");
    esit(bas.status, 200, "başlat");
    return id;
  }
  const id = await baslat();
  const bitir = govde => post(id + "/bitti", govde);
  esit((await bitir()).status, 403, "kapalı");
  const ac = await o.cagir("/api/yaghane/goz/ayar", "PUT", { acik: 1 }, patron);
  esit(ac.status, 200, "ayar");
  for (const alan of ["yag_kg", "dolum", "asit", "para", "tutar", "not", "baslat_op", "teslim", "serbest"]) {
    for (const deger of [null, 0, "deneme", {}]) {
      esit((await bitir({ [alan]: deger })).status, 403, alan);
    }
  }
  for (const veri of [
    { baslama: o.zaman() },
    { kg: 500 },
    { baslama: "serbest", kg: 500 },
    { baslama: o.zaman(), kg: {} },
    { baslama: null, kg: null },
  ]) {
    esit((await bitir(veri)).status, 403, "eksik veya geçersiz başlangıç ve kilo");
  }
  const kontrol = { baslama: o.zaman(), kg: 500 };
  for (const goz_no of [1, 2]) {
    const r = await post(id + "/goz/doldur", { baslama: o.zaman(), goz_no });
    esit(r.status, 200, "doldur");
  }
  esit((await bitir(kontrol)).status, 403, "iki açık göz");
  esit((await bitir()).status, 403, "yalnız kimlikle de iki göz bitirilemez");
  const bosalt = await post(id + "/goz/bosalt", { baslama: o.zaman(), goz_no: 2 });
  esit(bosalt.status, 200, "ikinci göz boşaldı");
  const geri = await post(id + "/goz/geri", { baslama: o.zaman(), goz_no: 2 });
  esit(geri.status, 200, "havuz cihazı boşaltmayı geri alır");
  const gun = await o.cagir("/api/yaghane/gun", "GET", undefined, cHavuz.cerez);
  esit(gun.body.goz.atama.length, 2, "dar yanıtta açık gözler");
  const yeniden = await post(id + "/goz/bosalt", { baslama: o.zaman(), goz_no: 2 });
  esit(yeniden.status, 200, "geri alınan göz tekrar boşalır");
  esit((await bitir({ ...kontrol, kg: 501 })).status, 409, "eski kilo ile bitmez");
  const op_id = op();
  esit((await bitir({ ...kontrol, op_id })).status, 200, "tek göz");
  esit((await bitir({ ...kontrol, op_id })).body.tekrar, true, "aynı işlem");
  const ikinci = await baslat();
  esit((await post(ikinci + "/bitti")).status, 200, "gözsüz");
  const ucuncu = await baslat();
  esit((await post(ucuncu + "/bitti", kontrol)).status, 200, "gözsüz başlangıç ve kilo ile");
  const son = await baslat();
  const dolum = await post(son + "/goz/doldur", { baslama: o.zaman(), goz_no: 3 });
  esit(dolum.status, 200, "son işe tek göz");
  esit((await post(son + "/bitti")).status, 200, "tek göz yalnız işlem kimliğiyle");

  // YD70-B1: havuz, dolum ve tv cihazlarında yag_ms, YAG_DOLU ve yasak alan taraması
  const cDolum = await cihazEsle(o, patron, { ad: "Dolum 1", rol: "dolum", sir });
  const cTv = await cihazEsle(o, patron, { ad: "TV 1", rol: "tv", sir });
  const is1 = await baslat();
  const bas1 = o.zaman();
  const is2 = await baslat();
  const bas2 = o.zaman();
  esit((await post(is1 + "/goz/doldur", { baslama: bas1, goz_no: 1 })).status, 200, "YD70-B1 havuz doldur 1");
  esit((await post(is2 + "/goz/doldur", { baslama: bas2, goz_no: 2 })).status, 200, "YD70-B1 havuz doldur 2");
  const dokuldu = await post(is1 + "/dokuldu", { baslama: bas1, havuz_rev: 1 });
  esit([dokuldu.status, dokuldu.body.havuz_rev, dokuldu.body.dokuldu_ms], [200, 2, bas1], "havuz işaretler");
  const yagOp = op();
  const yag1 = await post(is1 + "/goz/yag", { baslama: bas1, goz_no: 1, op_id: yagOp });
  esit([yag1.status, yag1.body.islem, yag1.body.goz_no], [200, "yag", 1], "YD70-B1 havuz cihazı goz/yag 200");
  const yagTekrar = await post(is1 + "/goz/yag", { baslama: bas1, goz_no: 1, op_id: yagOp });
  esit([yagTekrar.status, yagTekrar.body.tekrar], [200, true], "YD70-B1 havuz cihazı goz/yag op_id tekrarı");
  const yagDoluOp = op();
  const yag2 = await post(is2 + "/goz/yag", { baslama: bas2, goz_no: 2, op_id: yagDoluOp });
  esit([yag2.status, yag2.body.hata, yag2.body.dolu_goz_no], [409, "YAG_DOLU", 1], "YD70-B1 havuz cihazı 409 YAG_DOLU ve dolu_goz_no");
  const yag2Tekrar = await post(is2 + "/goz/yag", { baslama: bas2, goz_no: 2, op_id: yagDoluOp });
  esit([yag2Tekrar.status, yag2Tekrar.body.dolu_goz_no, yag2Tekrar.body.tekrar], [409, 1, true], "YD70-B1 havuz 409 YAG_DOLU tekrarı dolu_goz_no korur");
  const dolumYagRet = await o.cagir("/api/yaghane/sira/" + is2 + "/goz/yag", "POST", { op_id: op(), baslama: bas2, goz_no: 2 }, cDolum.cerez);
  esit(dolumYagRet.status, 403, "dolum cihazı goz/yag 403");
  const yasakAlan = /ucret|kurus|fiyat|hak_|tutar|cari|borc|veresiye|tel|sms|stok|uretici|not|destek|sezon|kasa_|veri_sifreli/;
  const temizMi = (x) => !x || typeof x !== "object"
    ? true
    : Object.entries(x).every(([k, v]) => !yasakAlan.test(k) && temizMi(v));
  const havuzGun = await o.cagir("/api/yaghane/gun", "GET", undefined, cHavuz.cerez);
  esit(havuzGun.status, 200, "YD70-B1 havuz /gun 200");
  check(temizMi(dokuldu.body), "işaret yanıtında yasak alan yok");
  esit(havuzGun.body.sira.find(s => s.id === is1)?.dokuldu_ms, bas1, "cihaz gününde işaret");
  check(temizMi(havuzGun.body) && havuzGun.body.goz.yag === true, "YD70-B1 havuz /gun yasak alan yok ve goz.yag true");
  check(havuzGun.body.goz.atama.find(x => x.goz_no === 1)?.yag_ms > 0, "YD70-B1 havuz /gun yag_ms taşır");
  check(temizMi(yag1.body) && temizMi(yag2.body), "YD70-B1 havuz goz/yag yanıtları yasak alan taşımaz");
  const dolumGun = await o.cagir("/api/yaghane/gun", "GET", undefined, cDolum.cerez);
  esit(dolumGun.status, 200, "YD70-B1 dolum /gun 200");
  check(dolumGun.body.goz.atama.find(x => x.goz_no === 1)?.yag_ms > 0, "YD70-B1 dolum /gun yag_ms alır");
  check(!("ucret_kg" in dolumGun.body.ayar) && !("teneke16_kurus" in dolumGun.body.ayar), "YD70-B1 dolum /gun fiyat içermez");
  const tvGun = await o.cagir("/api/yaghane/gun", "GET", undefined, cTv.cerez);
  esit(tvGun.status, 200, "YD70-B1 TV /gun 200");
  check(Array.isArray(tvGun.body.sira) && tvGun.body.goz.yag === true, "YD70-B1 TV /gun bozulmaz");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD11 cihaz kurulumu, eşleşme, yetki ve K7 (sunucu)");
process.exit(bad ? 1 : 0);
