// YD19 (Ç2) — Çevrimdışı kayıt sunucu testleri:
// - cevrimdisi.gecen_ms: geliş saati kayıt anı; numara geliş sırasına, yer kayıt anına göre (yalnız BEKLEYENLER arasında).
// - E1: işlenen / biten / teslim edilen sıranın önüne asla geçilmez; kaç bekleyenin önüne yerleştiği cevapta döner.
// - İki cihaz aynı anda çevrimdışı: önce yazılan önde.
// - 48 saat sınırı (409 CEVRIMDISI_ESKI, B-106) ve kâtip onayı.
// - E2: yedek kod havuzu cihaz başına en çok 20, 24 saat geçerli, cihaz iptalinde silinir, göçsüz fabrika sınırı 60.
// - Aynı yedek token ikinci kez: 409 YEDEK_KULLANILDI (hangi sırada olduğu söylenir; ikinci satır açılmaz).
// - Çiftçi sayfası: ayrılmış ama henüz ulaşmamış kayıt "Kaydınız alındı…" der.
// - Kod havuzunda ve sıra satırında düz metin kişisel veri yok.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const { handle } = await import(join(dir, "worker.js"));
const tohum = await import(join(dir, "tohum.mjs"));
const { sutunOnbellegiSifirla } = await import(join(dir, "src/sema.mjs"));
const CD = await import(join(dir, "src/cevrimdisi.mjs"));
const HK = await import(join(dir, "src/hataKodlari.mjs"));
const { adAnahtari, adSifrele, iz, yeniSir } = await import(join(root, "web/sira/yaghane/js/anahtar.js"));
const { anahtarPaketle, ecdhAnahtarUret, yeniGizliParca } = await import(join(root, "web/sira/yaghane/js/eslesme.js"));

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

const TUZ = "test-tuzu-yd19-0123456789abcdefghijkl";
const DK = 60 * 1000;
const SAAT = 60 * DK;
const T0 = Date.parse("2026-12-22T08:00:00+03:00");
const GOCLER = ["goc-sms.sql", "goc-istasyon.sql", "goc-yetki.sql", "goc-stok.sql", "goc-destek.sql", "goc-cihaz.sql"];

let opSayac = 1;
const op = () => "op-yd19-" + opSayac++;

async function ortamKur({ yedekGoc = true } = {}) {
  sutunOnbellegiSifirla();
  const db = new D1();
  db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
  for (const g of GOCLER) {
    db.exec(readFileSync(join(dir, g), "utf8"));
  }
  if (yedekGoc) {
    db.exec(readFileSync(join(dir, "goc-yedek-sahip.sql"), "utf8"));
  }
  CD.cevrimdisiOnbellekSifirla(db);
  const a = tohum.argumanlar(["--fabrika", "Ortahan Yağhane", "--kisa", "ortahan", "--ofis", "ofis1", "--havuzcu", "havuz1", "--tekrar", "2000"]);
  db.exec(await tohum.tohumSql(a, { ofis: "ofis-sifresi-1", havuzcu: "havuz-sifresi-1" }, T0));
  const env = { DB: db, GIZLI_TUZ: TUZ, SITE_ORIGIN: "https://sira.zeytindefteri.tr" };
  let simdi = T0;
  async function cagir(yol, yontem = "GET", govde, cerez = "", ekBaslik = {}) {
    const headers = { "CF-Connecting-IP": "198.51.100.9", ...ekBaslik };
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
    return { status: res.status, body, cookie: setCookie ? setCookie.split(";")[0] : "" };
  }
  async function giris(ad, sifre) {
    const r = await cagir("/api/yaghane/giris", "POST", { kullanici_adi: ad, sifre });
    check(r.status === 200 && Boolean(r.cookie), "giriş: " + ad);
    return r.cookie;
  }
  return {
    db,
    cagir,
    giris,
    zaman: () => simdi,
    ayarla: (t) => {
      simdi = t;
    },
  };
}

async function cihazEsle(o, patron, ad, rol, sir) {
  const pCift = await ecdhAnahtarUret();
  const gizliParca = yeniGizliParca();
  const d1 = await o.cagir("/api/yaghane/cihazlar/davet", "POST", { ad, rol, patron_acik_anahtar: pCift.acik }, patron);
  const cCift = await ecdhAnahtarUret();
  const e1 = await o.cagir("/api/kur/esles", "POST", { belirtec: d1.body.belirtec, cihaz_acik_anahtar: cCift.acik });
  const onay = { patron_acik_anahtar: pCift.acik };
  if (d1.body.anahtarli) {
    onay.sifreli_anahtar = await anahtarPaketle(pCift.gizli, cCift.acik, sir, { gizliParca, kisaAd: "ortahan", davetId: d1.body.id, patronAcik: pCift.acik });
  }
  await o.cagir("/api/yaghane/cihazlar/davet/" + d1.body.id + "/onayla", "POST", onay, patron);
  await o.cagir("/api/kur/durum", "POST", { belirtec: d1.body.belirtec, eslesme_jetonu: e1.body.eslesme_jetonu });
  const tam = await o.cagir("/api/kur/tamamla", "POST", {
    belirtec: d1.body.belirtec,
    eslesme_jetonu: e1.body.eslesme_jetonu,
    kalici_depolama: true,
    surum: "zs-60",
  });
  check(tam.status === 200 && Boolean(tam.cookie), "cihaz kuruldu: " + ad);
  return { id: tam.body.cihaz_id, cerez: tam.cookie };
}

async function sira(o, cerez) {
  const r = await o.cagir("/api/yaghane/gun", "GET", undefined, cerez);
  return r.body.sira || [];
}

function bekleyenSirasi(liste) {
  return liste
    .filter((s) => s.durum === "sirada")
    .sort((a, b) => a.konum - b.konum)
    .map((s) => s.sira_no);
}

// ===================================================================== 0) Kod kataloğu ve modül
{
  esit(HK.sunucuHataKodu("CEVRIMDISI_ESKI"), "B-106", "CEVRIMDISI_ESKI → B-106");
  esit(HK.sunucuHataKodu("YEDEK_KULLANILDI"), "V-109", "YEDEK_KULLANILDI → V-109");
  esit(HK.sunucuHataKodu("YEDEK_SURESI_DOLDU"), "V-110", "YEDEK_SURESI_DOLDU → V-110");
  check(["B-104", "B-105", "B-106"].every((k) => HK.HATA_KODLARI.some((x) => x.kod === k)), "B-104/105/106 katalogda");
  esit(CD.YEDEK_CIHAZ_EN_COK, 20, "cihaz başına 20 yedek kod");
  esit(CD.YEDEK_GECERLILIK_MS, 24 * SAAT, "yedek kod 24 saat geçerli");
  esit(CD.CEVRIMDISI_EN_COK_MS, 48 * SAAT, "onaysız çevrimdışı kayıt en çok 48 saat");
  class H extends Error {
    constructor(d, k) {
      super(k);
      this.durum = d;
      this.kod = k;
    }
  }
  esit(CD.cevrimdisiOku({}, T0, H), null, "alan yoksa null (çevrimiçi akış değişmez)");
  esit(CD.cevrimdisiOku({ cevrimdisi: { gecen_ms: 5 * DK } }, T0, H), { kayitAni: T0 - 5 * DK, gecenMs: 5 * DK, onay: false, bugune: false }, "kayıt anı = sunucu saati - geçen süre");
  for (const kotu of [{ gecen_ms: -1 }, { gecen_ms: 1.5 }, { gecen_ms: "abc" }, "x", [1]]) {
    let h = null;
    try {
      CD.cevrimdisiOku({ cevrimdisi: kotu }, T0, H);
    } catch (e) {
      h = e;
    }
    check(h && h.durum === 400, "geçersiz çevrimdışı alanı 400: " + JSON.stringify(kotu));
  }
  let h48 = null;
  try {
    CD.cevrimdisiOku({ cevrimdisi: { gecen_ms: 49 * SAAT } }, T0, H);
  } catch (e) {
    h48 = e;
  }
  check(h48 && h48.durum === 409 && h48.kod === "CEVRIMDISI_ESKI", "48 saati geçen onaysız kayıt 409 CEVRIMDISI_ESKI");
  esit(CD.cevrimdisiOku({ cevrimdisi: { gecen_ms: 49 * SAAT, onay: true } }, T0, H).gecenMs, 49 * SAAT, "kâtip onaylı 49 saatlik kayıt alınır");
  esit(CD.cevrimdisiOku({ cevrimdisi: { gecen_ms: 30 * 24 * SAAT, onay: true } }, T0, H).gecenMs, 7 * 24 * SAAT, "onaylı kayıt en çok 7 gün geriye yazılır");
  check(CD.yedekGecerliMi(T0, T0 + 23 * SAAT) && !CD.yedekGecerliMi(T0, T0 + 25 * SAAT), "yedek kod kayıt anında 24 saat içinde geçerli");
  esit(CD.yedekSahibi({ cihaz_id: 7 }), "c:7", "cihaz sahibi c:<id>");
  esit(CD.yedekSahibi({ kullanici_id: 3 }), "k:3", "kişisel oturum sahibi k:<id>");
}

// ===================================================================== 1) Sıra adaleti: numara geliş, yer kayıt anı (E1)
{
  const o = await ortamKur();
  const ofis = await o.giris("ofis1", "ofis-sifresi-1");
  const s1 = await o.cagir("/api/yaghane/sira", "POST", { op_id: op(), kasa: 5, kg: 300 }, ofis); // 1
  o.ayarla(T0 + 10 * DK);
  const s2 = await o.cagir("/api/yaghane/sira", "POST", { op_id: op(), kasa: 5, kg: 300 }, ofis); // 2
  o.ayarla(T0 + 20 * DK);
  const s3 = await o.cagir("/api/yaghane/sira", "POST", { op_id: op(), kasa: 5, kg: 300 }, ofis); // 3
  o.ayarla(T0 + 30 * DK);
  const s4 = await o.cagir("/api/yaghane/sira", "POST", { op_id: op(), kasa: 5, kg: 300 }, ofis); // 4
  check([s1, s2, s3, s4].every((r) => r.status === 201), "4 çevrimiçi kayıt");
  // 1 işleniyor, sonra bitti; 2 işleniyor
  await o.cagir("/api/yaghane/sira/" + s1.body.id + "/baslat", "POST", { op_id: op() }, ofis);
  await o.cagir("/api/yaghane/sira/" + s1.body.id + "/bitti", "POST", { op_id: op(), yag_kg: 40 }, ofis);
  await o.cagir("/api/yaghane/sira/" + s2.body.id + "/baslat", "POST", { op_id: op() }, ofis);

  // Çevrimdışı kayıt T0+5 dk'da yazıldı (1 ve 2'den sonra değil, 1'den sonra 2'den önce), T0+40 dk'da ulaştı.
  o.ayarla(T0 + 40 * DK);
  const c = await o.cagir("/api/yaghane/sira", "POST", { op_id: op(), kasa: 3, kg: 200, cevrimdisi: { gecen_ms: 35 * DK } }, ofis);
  esit(c.status, 201, "çevrimdışı kayıt alındı");
  esit(c.body.sira_no, 5, "numara geliş sırasına göre (5)");
  esit(c.body.cevrimdisi.gelis, T0 + 5 * DK, "geliş saati kayıt anı");
  esit(c.body.cevrimdisi.onune_gecti, 2, "2 bekleyenin önüne yerleşti (3 ve 4)");
  const liste = await sira(o, ofis);
  esit(bekleyenSirasi(liste), [5, 3, 4], "bekleyenler: çevrimdışı kayıt 3 ve 4'ün önünde");
  esit(liste.find((s) => s.sira_no === 2).durum, "isleniyor", "işlenen (2) yerinde kalır");
  const yeni = liste.find((s) => s.sira_no === 5);
  const islenen = liste.find((s) => s.sira_no === 2);
  check(Number(yeni.konum) > Number(islenen.konum), "çevrimdışı kayıt işlenenin önüne geçmez (E1)");
  const satir = await o.db.prepare("SELECT gelis, tahmin_baslama FROM sira WHERE id = ?").bind(c.body.id).first();
  esit(Number(satir.gelis), T0 + 5 * DK, "D1: gelis = kayıt anı");
  esit(satir.tahmin_baslama, null, "çevrimdışı kayıt isabet ölçümüne girmez");

  // Kayıt anı herkesin gelişinden önce (bitmiş 1'den bile önce): yine yalnız bekleyenlerin başına, işlenenin arkasına.
  const c2 = await o.cagir("/api/yaghane/sira", "POST", { op_id: op(), kasa: 2, kg: 100, cevrimdisi: { gecen_ms: 60 * DK } }, ofis);
  esit(c2.status, 201, "çok eski çevrimdışı kayıt alındı");
  esit(c2.body.cevrimdisi.onune_gecti, 3, "3 bekleyenin önüne yerleşti");
  const l2 = await sira(o, ofis);
  esit(bekleyenSirasi(l2), [6, 5, 3, 4], "bekleyenlerin başında");
  check(Number(l2.find((s) => s.sira_no === 6).konum) > Number(l2.find((s) => s.sira_no === 2).konum), "işlenenin (2) önüne geçmez");
  esit(l2.find((s) => s.sira_no === 1).durum, "bitti", "biten (1) etkilenmez");

  // En son yazılan çevrimdışı kayıt: kimsenin önüne geçmez.
  const c3 = await o.cagir("/api/yaghane/sira", "POST", { op_id: op(), kasa: 2, kg: 100, cevrimdisi: { gecen_ms: 0 } }, ofis);
  esit(c3.body.cevrimdisi.onune_gecti, 0, "en son yazılan kayıt kimsenin önüne geçmez");
  esit(bekleyenSirasi(await sira(o, ofis)), [6, 5, 3, 4, 7], "sona eklenir");

  // Aynı op_id yeniden: ikinci satır yok.
  const tekrarOp = op();
  const t1 = await o.cagir("/api/yaghane/sira", "POST", { op_id: tekrarOp, kasa: 2, kg: 100, cevrimdisi: { gecen_ms: 3 * DK } }, ofis);
  const t2 = await o.cagir("/api/yaghane/sira", "POST", { op_id: tekrarOp, kasa: 2, kg: 100, cevrimdisi: { gecen_ms: 4 * DK } }, ofis);
  check(t2.body.tekrar === true && t2.body.id === t1.body.id, "aynı op_id ikinci kez uygulanmaz");

  // 48 saat
  const eski = await o.cagir("/api/yaghane/sira", "POST", { op_id: op(), kasa: 2, kg: 100, cevrimdisi: { gecen_ms: 49 * SAAT } }, ofis);
  check(eski.status === 409 && eski.body.hata === "CEVRIMDISI_ESKI", "49 saatlik onaysız kayıt 409 CEVRIMDISI_ESKI (B-106)");
  const onayli = await o.cagir("/api/yaghane/sira", "POST", { op_id: op(), kasa: 2, kg: 100, cevrimdisi: { gecen_ms: 49 * SAAT, onay: true } }, ofis);
  esit(onayli.status, 201, "kâtip onayıyla 49 saatlik kayıt alınır");
  const bozuk = await o.cagir("/api/yaghane/sira", "POST", { op_id: op(), kasa: 2, kg: 100, cevrimdisi: { gecen_ms: -5 } }, ofis);
  esit(bozuk.status, 400, "negatif süre 400");

  // Çevrimiçi akış değişmedi: alan yoksa sona eklenir, tahmin yazılır.
  const normal = await o.cagir("/api/yaghane/sira", "POST", { op_id: op(), kasa: 2, kg: 100 }, ofis);
  const ns = await o.db.prepare("SELECT gelis, tahmin_baslama FROM sira WHERE id = ?").bind(normal.body.id).first();
  check(Number(ns.gelis) === o.zaman() && ns.tahmin_baslama !== null, "çevrimiçi kayıt: gelis sunucu saati, tahmin yazılır");
  check(normal.body.cevrimdisi === undefined, "çevrimiçi cevapta çevrimdışı alanı yok");
  const sonBekleyen = bekleyenSirasi(await sira(o, ofis));
  esit(sonBekleyen[sonBekleyen.length - 1], normal.body.sira_no, "çevrimiçi kayıt sona eklenir");
}

// ===================================================================== 2) İki cihaz aynı anda çevrimdışı
{
  const o = await ortamKur();
  const ofis = await o.giris("ofis1", "ofis-sifresi-1");
  const havuz = await o.giris("havuz1", "havuz-sifresi-1");
  await o.cagir("/api/yaghane/sira", "POST", { op_id: op(), kasa: 5, kg: 300 }, ofis); // 1 (T0)
  o.ayarla(T0 + 60 * DK);
  // B cihazı 08:20'de yazdı, önce ulaştı; A cihazı 08:10'da yazdı, sonra ulaştı.
  const b = await o.cagir("/api/yaghane/sira", "POST", { op_id: op(), kasa: 3, kg: 200, cevrimdisi: { gecen_ms: 40 * DK } }, havuz);
  o.ayarla(T0 + 61 * DK);
  const a = await o.cagir("/api/yaghane/sira", "POST", { op_id: op(), kasa: 3, kg: 200, cevrimdisi: { gecen_ms: 51 * DK } }, ofis);
  esit([b.body.sira_no, a.body.sira_no], [2, 3], "numaralar geliş sırasına göre (B=2, A=3)");
  esit(a.body.cevrimdisi.onune_gecti, 1, "A, B'nin önüne yerleşti (1 kişi)");
  esit(bekleyenSirasi(await sira(o, ofis)), [1, 3, 2], "yer: önce yazılan (A) önde");
}

// ===================================================================== 3) Yedek kod havuzu (E2)
{
  const o = await ortamKur();
  const ofis = await o.giris("ofis1", "ofis-sifresi-1");
  const pk = await o.cagir("/api/yaghane/kullanicilar", "POST", { kullanici_adi: "patron1", sifre: "patron-sifresi-1", rol: "patron" }, ofis);
  esit(pk.status, 201, "patron açıldı");
  const patron = await o.giris("patron1", "patron-sifresi-1");
  const sir = yeniSir();
  const izi = await iz(sir, "ortahan");
  await o.cagir("/api/yaghane/anahtar", "PUT", { iz: izi }, patron);
  await o.cagir("/api/yaghane/ayar", "PUT", { kantar_acik: 1 }, patron);
  const k1 = await cihazEsle(o, patron, "Kantar 1", "kantar", sir);
  const k2 = await cihazEsle(o, patron, "Kantar 2", "kantar", sir);
  const IZ = { "X-Anahtar-Izi": izi };

  const y1 = await o.cagir("/api/yaghane/yedek", "POST", { adet: 20 }, k1.cerez, IZ);
  esit(y1.status, 201, "kantar 1: 20 yedek kod");
  esit(y1.body.yedek.length, 20, "20 kod verildi");
  esit(y1.body.havuz.kalan_hak, 0, "kantar 1 hakkı doldu");
  check(y1.body.yedek.every((x) => x.gecerli_son === o.zaman() + 24 * SAAT && x.ayrilma === o.zaman()), "her kod 24 saat geçerli (gecerli_son)");
  check(y1.body.yedek.every((x) => /^[0-9]{4}$/.test(x.kod) && /^[A-Za-z0-9_-]{22}$/.test(x.token)), "kod 4 hane, token mevcut kurala uyar (22 karakter)");
  const y1b = await o.cagir("/api/yaghane/yedek", "POST", { adet: 5 }, k1.cerez, IZ);
  check(y1b.status === 201 && y1b.body.yedek.length === 0, "21. kod verilmez (cihaz başına en çok 20)");
  const y2 = await o.cagir("/api/yaghane/yedek", "POST", { adet: 20 }, k2.cerez, IZ);
  esit(y2.body.yedek.length, 20, "kantar 2'nin hakkı ayrı: 20 kod");
  const sahipler = await o.db.prepare("SELECT sahip, COUNT(*) AS n FROM kod_yedegi GROUP BY sahip ORDER BY sahip").all();
  esit(
    sahipler.results.map((x) => [x.sahip, x.n]),
    [["c:" + k1.id, 20], ["c:" + k2.id, 20]],
    "kod_yedegi.sahip yalnız cihaz numarası taşır"
  );

  // Kullanım: 1 kod gider, 5 kod kullanılınca hak açılır.
  const kod0 = y1.body.yedek[0];
  const kayit = await o.cagir(
    "/api/yaghane/sira",
    "POST",
    { op_id: op(), kap: "dokme", kasa: 0, brut_kg: 1200, tahmini_dara: 200, tartim_kaynak: "ELLE", yedek: { kod: kod0.kod, token: kod0.token }, cevrimdisi: { gecen_ms: 5 * DK } },
    k1.cerez,
    IZ
  );
  esit(kayit.status, 201, "kantar brütü çevrimdışı yedek kodla alındı");
  check(kayit.body.kod === kod0.kod && kayit.body.token === kod0.token, "geçici fişteki kod ve QR geçerli kalır");
  esit(kayit.body.kg, 1000, "brüt - tahmini dara");
  const y1c = await o.cagir("/api/yaghane/yedek", "POST", { adet: 20 }, k1.cerez, IZ);
  esit(y1c.body.yedek.length, 1, "kullanılan kodun yerine 1 kod verilir (toplam 20)");

  // Aynı token ikinci kez (farklı op): 409 YEDEK_KULLANILDI, sıra numarası söylenir, ikinci satır yok.
  const ikinci = await o.cagir("/api/yaghane/sira", "POST", { op_id: op(), kasa: 2, kg: 100, yedek: { kod: kod0.kod, token: kod0.token } }, k1.cerez, IZ);
  check(ikinci.status === 409 && ikinci.body.hata === "YEDEK_KULLANILDI", "aynı yedek ikinci kez: 409 YEDEK_KULLANILDI (V-109)");
  esit(ikinci.body.sira_kod, kod0.kod, "sıranın kodu ayrı alanda (arıza kodu alanı ezilmez)");
  esit(ikinci.body.sira_no, kayit.body.sira_no, "hangi sırada olduğu söylenir");
  esit((await o.db.prepare("SELECT COUNT(*) AS n FROM sira WHERE token = ?").bind(kod0.token).first()).n, 1, "ikinci satır açılmadı");

  // Çiftçi sayfası: ayrılmış (henüz ulaşmamış) kod
  const kod1 = y1.body.yedek[1];
  const cs = await o.cagir("/api/sira/" + kod1.token);
  check(cs.status === 200 && cs.body.bekliyor === true && cs.body.kod === kod1.kod, "çiftçi: kayıt henüz ulaşmadı, kod görünür");
  esit(cs.body.mesaj, "Kaydınız alındı, sıra numarası internet gelince verilecek.", "çiftçi mesajı birebir");
  check(cs.body.sira_no === undefined && cs.body.kg === undefined, "çiftçiye sahte numara ya da kilo verilmez");
  esit((await o.cagir("/api/sira/" + "Z".repeat(22))).status, 404, "bilinmeyen token 404");

  // 24 saat: kayıt anı ayrılmadan 23 saat sonra, ulaşma 30 saat sonra → kabul.
  const kod2 = y1.body.yedek[2];
  o.ayarla(T0 + 30 * SAAT);
  const gec = await o.cagir("/api/yaghane/sira", "POST", { op_id: op(), kasa: 2, kg: 100, yedek: { kod: kod2.kod, token: kod2.token }, cevrimdisi: { gecen_ms: 7 * SAAT } }, k1.cerez, IZ);
  esit(gec.status, 201, "kayıt anında geçerli olan kod 30. saatte ulaşınca kabul edilir");
  // Kayıt anı 25. saat → süresi dolmuş.
  const kod3 = y1.body.yedek[3];
  const dol = await o.cagir("/api/yaghane/sira", "POST", { op_id: op(), kasa: 2, kg: 100, yedek: { kod: kod3.kod, token: kod3.token }, cevrimdisi: { gecen_ms: 5 * SAAT } }, k1.cerez, IZ);
  check(dol.status === 409 && dol.body.hata === "YEDEK_SURESI_DOLDU", "süresi dolmuş kod 409 YEDEK_SURESI_DOLDU (V-110)");
  // Süresi dolan kodlar hakkı tutmaz: kantar 1 yeniden 20 alabilir.
  const yeni = await o.cagir("/api/yaghane/yedek", "POST", { adet: 20 }, k1.cerez, IZ);
  esit(yeni.body.yedek.length, 20, "süresi dolan (22 saati geçen) kodlar hakkı tutmaz");

  // Cihaz iptali: kantar 2'nin kullanılmamış kodları silinir; kantar 1'inkiler kalır.
  const iptal = await o.cagir("/api/yaghane/cihazlar/" + k2.id, "DELETE", undefined, patron);
  esit(iptal.status, 200, "kantar 2 iptal edildi");
  esit((await o.db.prepare("SELECT COUNT(*) AS n FROM kod_yedegi WHERE sahip = ?").bind("c:" + k2.id).first()).n, 0, "iptal edilen cihazın yedek kodları silindi");
  check((await o.db.prepare("SELECT COUNT(*) AS n FROM kod_yedegi WHERE sahip = ?").bind("c:" + k1.id).first()).n > 0, "diğer cihazın kodları kalır");
  const iptalKod = y2.body.yedek[0];
  esit((await o.cagir("/api/sira/" + iptalKod.token)).status, 404, "iptal edilen cihazın kodu çiftçi sayfasında geçersiz");

  // Sıfır bilgi: kod havuzu ve sıra satırında düz isim yok (çevrimdışı alan da yazılmaz).
  const anahtar = await adAnahtari(sir, "ortahan");
  const adSif = await adSifrele(anahtar, "ortahan", "Ayşe Yılmaz");
  await o.cagir("/api/yaghane/sira", "POST", { op_id: op(), kasa: 2, kg: 100, ad_sifreli: adSif, cevrimdisi: { gecen_ms: DK } }, k1.cerez, IZ);
  const dokum = JSON.stringify(o.db.db.prepare("SELECT * FROM kod_yedegi").all()) + JSON.stringify(o.db.db.prepare("SELECT * FROM sira").all()) + JSON.stringify(o.db.db.prepare("SELECT * FROM islem_kaydi").all());
  check(!dokum.includes("Ayşe") && !dokum.includes("Yılmaz"), "D1 dökümünde düz isim yok");
  check(!dokum.includes("gecen_ms"), "çevrimdışı süre bilgisi saklanmaz");
}

// ===================================================================== 4) Göçsüz: fabrika sınırı 60, sahip yok
{
  const o = await ortamKur({ yedekGoc: false });
  const ofis = await o.giris("ofis1", "ofis-sifresi-1");
  const havuz = await o.giris("havuz1", "havuz-sifresi-1");
  let toplam = 0;
  for (let i = 0; i < 3; i++) {
    const r = await o.cagir("/api/yaghane/yedek", "POST", { adet: 20 }, ofis);
    toplam += r.body.yedek.length;
  }
  const h = await o.cagir("/api/yaghane/yedek", "POST", { adet: 20 }, havuz);
  esit(toplam, 60, "göçsüz: 60 koda kadar verilir");
  esit(h.body.yedek.length, 0, "göçsüz: fabrika sınırı 60");
  const kolonlar = o.db.db.prepare("PRAGMA table_info(kod_yedegi)").all().map((c) => c.name);
  check(!kolonlar.includes("sahip"), "göçsüz şemada sahip sütunu yok ve gerekmez");
  const kod = (await o.db.prepare("SELECT kod, token FROM kod_yedegi LIMIT 1").first());
  const r = await o.cagir("/api/yaghane/sira", "POST", { op_id: op(), kasa: 2, kg: 100, yedek: kod, cevrimdisi: { gecen_ms: DK } }, ofis);
  esit(r.status, 201, "göçsüz: çevrimdışı yedekli kayıt çalışır");
}

// ===================================================================== 5) Göç dosyası
{
  const sql = readFileSync(join(dir, "goc-yedek-sahip.sql"), "utf8");
  check(/^ALTER TABLE kod_yedegi ADD COLUMN sahip TEXT;/m.test(sql), "göç: ilk adım ALTER (tekrar çalıştırma koruması)");
  const son = sql.trim().split("\n").slice(-2).join("\n");
  check(son.includes("'yedek_sahip_hazir'"), "göç: hazır işareti en son satırda");
  const db = new D1();
  db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
  db.exec(sql);
  let tekrar = "";
  try {
    db.exec(sql);
  } catch (e) {
    tekrar = String(e.message || e);
  }
  check(/duplicate column/i.test(tekrar), "göç ikinci kez duplicate column ile durur");
}

if (bad) {
  console.log("FAIL " + (n - bad) + "/" + n + " YD19 çevrimdışı kayıt (sunucu)");
  process.exit(1);
}
console.log("PASS " + n + "/" + n + " YD19 çevrimdışı kayıt (sunucu)");
