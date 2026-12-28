// YD9 web testleri: uzaktan destek.
// A) hata bildirimi: temizleme (ortak vektörler + vektörden bağımsız özellikler), yer/uç/tarayıcı, beyaz liste gövde,
//    taşkın koruması, 503'te susma, api() içinde 5xx bildirimi ve /gun sürüm başlıkları.
// B) kendiliğinden güncelleme: boşta kararı (form, modal, odak, kirli giriş, yazdırma, kuyruk, gönderim, son dokunuş, TV),
//    yenileme hedefi (web_surum, yenile_zaman, sw), döngü koruması, 30 dakikalık şerit, surum.js = sw.js SURUM.
// C) destek görünümü: isimler "(gizli)", izin kartı görünürlüğü, destek işlemleri metni, konsol yardımcıları.
// Sabit örnekler; ağ yok (fetch sahte).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const web = join(root, "web/sira");
const yag = join(web, "yaghane");
const js = join(yag, "js");
const yukle = (d) => import(pathToFileURL(join(js, d)).href);
const oku = (...yol) => readFileSync(join(...yol), "utf8");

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

const H = await yukle("hataBildir.js");
const G = await yukle("guncelle.js");
const D = await yukle("destekGorunum.js");
const { SURUM } = await yukle("surum.js");
const vektorler = JSON.parse(oku(root, "tests/sira_web/hata-vektorleri.json"));

// ================================================================ A1) temizleme: ortak vektörler
{
  check(vektorler.length >= 15, "en az 15 temizleme vektörü");
  for (const v of vektorler) {
    esit(H.mesajTemizle(v.girdi), v.beklenen, "vektör: " + v.girdi.slice(0, 40));
  }
  // Vektörden bağımsız özellikler (beklenen değerler kendi kendini doğrulamasın diye).
  for (const v of vektorler) {
    const m = H.mesajTemizle(v.girdi);
    check(m.length <= 200, "en çok 200 karakter: " + v.girdi.slice(0, 20));
    check(!/[0-9]{4,}/.test(m), "4+ haneli sayı kalmaz: " + m);
    check(!/@/.test(m), "e-posta kalmaz: " + m);
    check(!/[#?][a-z]+=/.test(m), "URL sorgu/parça kalmaz: " + m);
    check(!/[A-Za-z0-9_-]{22,}/.test(m), "22+ karakterlik token/şifreli veri kalmaz: " + m);
    check(!/["'`“”‘’]/.test(m), "tırnak içi metin kalmaz: " + m);
  }
  esit(H.mesajTemizle("token Ab3dEf6hIj9kLm2nOp5qRs geçersiz"), "token … geçersiz", "22 karakterlik token");
  esit(H.mesajTemizle("Sıra 12 · kod 4821"), "Sıra 12 · kod …", "4 haneli kod gider, 2 haneli sıra kalır");
  esit(H.mesajTemizle("https://sira.zeytindefteri.tr/yaghane/#anahtar=ABCD-EFGH"), "https://sira.zeytindefteri.tr/yaghane/", "# parçası atılır");
  esit(H.mesajTemizle("/yaghane/ofis.html?gorunum=yeni"), "/yaghane/ofis.html", "? parçası atılır");
  esit(H.mesajTemizle("Telefon 0532 123 45 67"), "Telefon …", "boşluklu telefon");
  esit(H.mesajTemizle("Plaka \"35 ABC 123\""), "Plaka …", "tırnak içi plaka");
  esit(H.mesajTemizle(null), "", "null boş");
  esit(H.mesajTemizle(undefined), "", "undefined boş");
}

// ================================================================ A2) yer, uç, tarayıcı, sayfa
{
  esit(H.yerTemizle("https://sira.zeytindefteri.tr/yaghane/js/ofis.js?v=1#x:120:7"), "ofis.js:120:7", "yer: sorgu ve parça atılır");
  esit(H.yerTemizle("https://sira.zeytindefteri.tr/yaghane/js/ofis.js:120:7"), "ofis.js:120:7", "yer: yalnız dosya adı + satır + sütun");
  esit(H.yerTemizle("/yaghane/js/havuzcu.js:45"), "havuzcu.js:45", "yer: satır");
  esit(H.yerTemizle("Ahmet Yılmaz"), null, "yer: dosya adı biçiminde değil → null");
  esit(H.yerTemizle(""), null, "yer: boş → null");
  esit(H.yigindanYer("TypeError: x\n    at ciz (https://sira.zeytindefteri.tr/yaghane/js/ofis.js:656:12)"), "ofis.js:656:12", "yığından ilk yer");
  esit(H.ucTemizle("/api/yaghane/sira/123/baslat"), "/api/yaghane/sira/:id/baslat", "uç: kimlik :id");
  esit(H.ucTemizle("/api/sira/Ab3dEf6hIj9kLm2nOp5qRs/liste?x=1"), "/api/sira/:t/liste", "uç: token :t, sorgu atılır");
  esit(H.ucTemizle("https://evil.example/x"), null, "uç: /api/ ile başlamıyorsa null");
  esit(H.tarayiciKisa("Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.39 Mobile Safari/537.36"), "Chrome 131", "Chrome");
  esit(H.tarayiciKisa("Mozilla/5.0 (Linux; Android 14; SM-X200) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0 Safari/537.36"), "Samsung 26", "Samsung");
  esit(H.tarayiciKisa("Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0"), "Firefox 133", "Firefox");
  esit(H.tarayiciKisa("Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0"), "Edge 131", "Edge");
  esit(H.tarayiciKisa("Mozilla/5.0 (iPad; CPU OS 17_2) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1"), "Safari 17", "Safari");
  esit(H.tarayiciKisa("garip"), "Diger", "bilinmeyen tarayıcı");
  const sinif = (...s) => ({ contains: (x) => s.includes(x) });
  esit(H.sayfaBilgisi("/yaghane/tv.html", sinif(), sinif()), { sayfa: "tv", gorunum: null }, "sayfa: tv");
  esit(H.sayfaBilgisi("/yaghane/havuzcu.html", sinif(), sinif()), { sayfa: "havuzcu", gorunum: null }, "sayfa: havuzcu");
  esit(H.sayfaBilgisi("/yaghane/havuzcu.html", sinif(), sinif("istasyon-acik")), { sayfa: "istasyon", gorunum: null }, "sayfa: istasyon ekranı");
  esit(H.sayfaBilgisi("/yaghane/ofis.html", sinif(), sinif()), { sayfa: "panel", gorunum: "yeni" }, "sayfa: ofis her zaman yeni panel");
  esit(H.sayfaBilgisi("/yaghane/ofis.html", sinif("yeni-panel"), sinif()), { sayfa: "panel", gorunum: "yeni" }, "sayfa: yeni panel");
  esit(H.sayfaBilgisi("/yaghane/ofis.html", sinif("yeni-panel", "saha-modu"), sinif()), { sayfa: "panel", gorunum: "saha" }, "sayfa: saha modu");
}

// ================================================================ A3) gövde beyaz listesi, taşkın koruması, 503
{
  const g = H.hataGovdesi("api", "Sunucu hatası 500 'Ali Veli'", null, { uc: "/api/yaghane/sira/7/bitti?x=1", http: 500 }, { sayfa: "havuzcu", gorunum: null }, "Chrome/131.0 Safari/537.36");
  esit(Object.keys(g).sort(), ["gorunum", "http", "mesaj", "sayfa", "surum", "tarayici", "tur", "uc", "yer"], "gövde: yalnız A2 alanları");
  esit([g.mesaj, g.uc, g.http, g.surum, g.tarayici], ["Sunucu hatası 500 …", "/api/yaghane/sira/:id/bitti", 500, SURUM, "Chrome 131"], "gövde: temizlenmiş değerler");
  esit(H.hataGovdesi("hata", "   ", null, null, { sayfa: "tv", gorunum: null }, ""), null, "boş mesaj gönderilmez");

  H.hataDurumunuSifirla();
  const giden = [];
  const sahte = async (govde) => {
    giden.push(govde);
    return 204;
  };
  await H.hataGonder("hata", "aynı hata", "ofis.js:1:1", null, sahte);
  await H.hataGonder("hata", "aynı hata", "ofis.js:1:1", null, sahte);
  esit(giden.length, 1, "aynı imza sayfa başına bir kez");
  for (let i = 0; i < 30; i++) {
    await H.hataGonder("hata", "hata no " + i, null, null, sahte);
  }
  esit(giden.length, H.SAYFA_GONDERIM_EN_COK, "sayfa başına en çok 20 gönderim");

  H.hataDurumunuSifirla();
  const giden503 = [];
  const goc503 = async (govde) => {
    giden503.push(govde);
    return 503;
  };
  await H.hataGonder("hata", "birinci", null, null, goc503);
  await H.hataGonder("hata", "ikinci", null, null, goc503);
  esit(giden503.length, 1, "503 (göç yok): sonraki hatalar gönderilmez");

  H.hataDurumunuSifirla();
  esit(H.apiHatasi("/api/yaghane/hata", 500, false), null, "hata ucunun kendi hatası bildirilmez (döngü yok)");
  const patlayan = async () => {
    throw new Error("ağ yok");
  };
  esit(await H.hataGonder("hata", "ağ", null, null, patlayan), null, "gönderim hatası yutulur");
}

// ================================================================ A4) api(): 5xx bildirimi, /gun başlıkları ve kancaları
{
  H.hataDurumunuSifirla();
  const cagrilar = [];
  let siradaki = null;
  globalThis.fetch = async (yol, init) => {
    cagrilar.push({ yol: String(yol), init });
    if (String(yol) === "/api/yaghane/hata") {
      return { status: 204, ok: true, json: async () => null };
    }
    return siradaki;
  };
  const O = await yukle("ortak.js");
  siradaki = { status: 500, ok: false, json: async () => ({ hata: "SUNUCU" }) };
  const r = await O.api("/api/yaghane/sira/5/baslat", "POST", { op_id: "op-12345678" });
  esit(r.status, 500, "api: 500 cevabı aynen döner");
  await new Promise((s) => setTimeout(s, 0));
  const hata = cagrilar.find((c) => c.yol === "/api/yaghane/hata");
  check(Boolean(hata), "api: 5xx hata ucuna bildirildi");
  const govde = hata ? JSON.parse(hata.init.body) : {};
  esit([govde.tur, govde.uc, govde.http], ["api", "/api/yaghane/sira/:id/baslat", 500], "api: 5xx gövdesi (uç adı kimliksiz)");
  check(!JSON.stringify(govde).includes("op-12345678"), "api: işlem gövdesi bildirilmez");

  cagrilar.length = 0;
  siradaki = { status: 409, ok: false, json: async () => ({ hata: "CAKISMA" }) };
  await O.api("/api/yaghane/sira/5/baslat", "POST", { op_id: "op-12345679" });
  await new Promise((s) => setTimeout(s, 0));
  check(!cagrilar.some((c) => c.yol === "/api/yaghane/hata"), "api: 4xx bildirilmez");

  cagrilar.length = 0;
  siradaki = { status: 200, ok: true, json: async () => ({ simdi: 1000, web_surum: "zs-9999", yenile_zaman: null, destek: true, destek_bitis: 2000 }) };
  await O.api("/api/yaghane/gun");
  const gun = cagrilar.find((c) => c.yol === "/api/yaghane/gun");
  esit([gun.init.headers["X-ZS-Surum"], gun.init.headers["X-ZS-Sayfa"]], [SURUM, "panel"], "/gun: sürüm ve sayfa başlıkları");
  const durum = G.guncelleDurumu();
  esit([durum.acilis, durum.webSurum, durum.hedef], [1000, "zs-9999", "surum:zs-9999"], "/gun: web_surum farklı → yeni sürüm hazır");
  check(D.destekModu() === true, "/gun destek: true → destek modu");
  esit(durum.gonderiliyor, 0, "istek sayacı sıfıra döner");

  cagrilar.length = 0;
  siradaki = { status: 200, ok: true, json: async () => ({ ok: true }) };
  await O.api("/api/yaghane/ayar", "PUT", { kapasite_kg_saat: 1200 });
  const ayar = cagrilar.find((c) => c.yol === "/api/yaghane/ayar");
  esit(Object.keys(ayar.init.headers), ["Content-Type"], "/gun dışı isteğe sürüm başlığı eklenmez");
  D.destekModunuAyarla(false, null);
}

// ================================================================ B1) boşta kararı
{
  const T = 10_000_000;
  const temel = { tv: false, formAcik: false, modalAcik: false, odakGiris: false, kirliGiris: false, yazdiriliyor: false, kuyrukSayisi: 0, gonderiliyor: 0, sonEtkilesim: T - 61_000, simdi: T };
  check(G.bostaMi(temel), "boşta: her şey sakin, son dokunuş 61 sn önce");
  check(!G.bostaMi({ ...temel, sonEtkilesim: T - 59_000 }), "boşta değil: son dokunuş 59 sn önce");
  check(G.bostaMi({ ...temel, sonEtkilesim: T - 60_000 }), "boşta: tam 60 sn");
  check(!G.bostaMi({ ...temel, formAcik: true }), "boşta değil: form açık");
  check(!G.bostaMi({ ...temel, modalAcik: true }), "boşta değil: modal açık");
  check(!G.bostaMi({ ...temel, odakGiris: true }), "boşta değil: odakta giriş kutusu");
  check(!G.bostaMi({ ...temel, kirliGiris: true }), "boşta değil: kaydedilmemiş yazı");
  check(!G.bostaMi({ ...temel, yazdiriliyor: true }), "boşta değil: yazdırma");
  check(!G.bostaMi({ ...temel, kuyrukSayisi: 2 }), "boşta değil: çevrimdışı kuyruk dolu");
  check(!G.bostaMi({ ...temel, gonderiliyor: 1 }), "boşta değil: istek gönderiliyor");
  check(G.bostaMi({ ...temel, tv: true, formAcik: true, sonEtkilesim: T, kuyrukSayisi: 3 }), "TV her zaman boşta");
  const depo = (v) => ({ getItem: (k) => (k in v ? v[k] : null) });
  esit(G.kuyrukSayisi(depo({})), 0, "kuyruk: boş");
  esit(G.kuyrukSayisi(depo({ zs_kuyruk: JSON.stringify([{}, {}]), zs_ofis_kuyruk: JSON.stringify([{}]) })), 3, "kuyruk: havuzcu + saha kuyruğu");
  esit(G.kuyrukSayisi(depo({ zs_kuyruk: "bozuk" })), 0, "kuyruk: bozuk kayıt 0");
}

// ================================================================ B2) yenileme hedefi, döngü koruması, şerit
{
  esit(G.yenilemeHedefi({ webSurum: SURUM, kendiSurum: SURUM, yenileZaman: null, acilis: 100, swYeni: false }), null, "aynı sürüm: yenileme yok");
  esit(G.yenilemeHedefi({ webSurum: "zs-999", kendiSurum: SURUM, yenileZaman: null, acilis: 100, swYeni: false }), "surum:zs-999", "yeni web sürümü (bu ekrandan farklı)");
  esit(G.yenilemeHedefi({ webSurum: null, kendiSurum: SURUM, yenileZaman: null, acilis: 100, swYeni: false }), null, "web_surum yok (ASSETS yok): yenileme yok");
  esit(G.yenilemeHedefi({ webSurum: SURUM, kendiSurum: SURUM, yenileZaman: 90, acilis: 100, swYeni: false }), null, "yenile_zaman açılıştan eski: yok");
  esit(G.yenilemeHedefi({ webSurum: SURUM, kendiSurum: SURUM, yenileZaman: 150, acilis: 100, swYeni: false }), "yenile:150", "yenile_zaman açılıştan yeni: fabrika çapında yenileme");
  esit(G.yenilemeHedefi({ webSurum: SURUM, kendiSurum: SURUM, yenileZaman: null, acilis: 100, swYeni: true }), "sw:" + SURUM, "yeni service worker devraldı");
  check(G.donguVar({ hedef: "surum:zs-39", zaman: 1000 }, "surum:zs-39", 1000 + 5 * 60_000), "döngü: aynı hedef 5 dk önce yenilendi");
  check(!G.donguVar({ hedef: "surum:zs-39", zaman: 1000 }, "surum:zs-39", 1000 + 11 * 60_000), "döngü yok: 11 dk geçti");
  check(!G.donguVar({ hedef: "surum:zs-38", zaman: 1000 }, "surum:zs-39", 2000), "döngü yok: başka hedef");
  check(!G.donguVar(null, "surum:zs-39", 2000), "döngü yok: kayıt yok");
  check(!G.seritZamani(0, 29 * 60_000), "şerit: 29 dk henüz değil");
  check(G.seritZamani(0, 30 * 60_000), "şerit: 30 dk boşta olunmadı → şerit");
  check(!G.seritZamani(null, 99 * 60_000), "şerit: yeni sürüm yoksa hiç");
  const kaynak = oku(js, "guncelle.js");
  check(kaynak.includes("\"Yeni sürüm hazır — \"") && kaynak.includes("\"Yenile\""), "şerit metni: Yeni sürüm hazır — Yenile");
  check(kaynak.includes("\"Sistem güncellendi\"") && G.NOT_MS === 5000, "5 sn 'Sistem güncellendi' notu");
  check(G.DENETIM_MS === 5 * 60_000, "sw güncellemesi 5 dakikada bir denetlenir");
  check(kaynak.includes("visibilitychange"), "sekme görünür olunca denetlenir");
  check(!/location\.reload\(\)/.test(kaynak.replace(/function yenile\(elle\) \{[\s\S]*?\n\}/, "")), "yenileme yalnız yenile() içinde");
  check(!/serviceWorker\.register/.test(kaynak), "guncelle.js service worker KAYDETMEZ");
  // YD19 (Ç1): ofis.js (kâtip ve kantar tableti) sw kaydeder; yoksa internetsiz açılışta sayfa hiç gelmez.
  // sw önce ağa gider; güncelleme guncelle.js'in boşta kuralıyla olur. TV ve ortak modüller yine kaydetmez.
  check(/serviceWorker\.register\("\/yaghane\/sw\.js", \{ scope: "\/yaghane\/" \}\)/.test(oku(js, "ofis.js")), "ofis.js: sw /yaghane/ kapsamıyla kaydedilir (YD19)");
  for (const d of ["tv.js", "ortak.js", "destekGorunum.js", "destekIzni.js"]) {
    check(!/serviceWorker\.register/.test(oku(js, d)), d + ": TV'ye ve ortak modüllere service worker eklenmedi");
  }
}

// ================================================================ B3) sürüm ve sw.js
{
  const sw = oku(yag, "sw.js");
  const swSurum = (/const SURUM = "(zs-[0-9]+)";/.exec(sw) || [])[1];
  // YD9 sürümü zs-38'e çıkardı; sonraki fazlar (YD9.1: zs-39) artırmaya devam eder: en az zs-38 aranır.
  check(Number(String(swSurum).slice(3)) >= 38, "sw.js SURUM en az zs-38 (YD9): " + swSurum);
  esit(SURUM, swSurum, "surum.js SURUM = sw.js SURUM");
  for (const d of ["surum.js", "hataBildir.js", "guncelle.js", "destekGorunum.js", "destekIzni.js"]) {
    check(sw.includes("\"/yaghane/js/" + d + "\""), "sw.js önbellek listesinde: " + d);
  }
  const ortak = oku(js, "ortak.js");
  check(ortak.includes("from \"./hataBildir.js\"") && ortak.includes("from \"./guncelle.js\""), "ortak.js hata ve güncelleme modüllerini yükler (bütün yaghane sayfaları)");
  for (const d of ["ofis.js", "havuzcu.js", "tv.js", "saha.js"]) {
    check(oku(js, d).includes("from \"./ortak.js\""), d + " ortak.js üzerinden hataBildir/guncelle yükler");
  }
  const hb = oku(js, "hataBildir.js");
  check(!/localStorage|sessionStorage|document\.cookie|ad_sifreli|kullanici_adi/.test(hb), "hataBildir.js depo, çerez ya da kişisel alan okumaz");
}

// ================================================================ C1) destek görünümü
{
  esit(D.adGosterimi("Ayşe Yılmaz", true, true), "(gizli)", "destek: çözülen ad bile (gizli)");
  esit(D.adGosterimi("", true, true), "(gizli)", "destek: şifreli ad (gizli)");
  esit(D.adGosterimi("", false, true), "–", "destek: adsız satır –");
  esit(D.adGosterimi("", true, false), "İsim bu cihazda açılamıyor", "anahtarsız ofis: İsim bu cihazda açılamıyor");
  esit(D.adGosterimi("Ayşe Yılmaz", true, false), "Ayşe Yılmaz", "normal ofis: ad");
  esit(D.adGosterimi("", false, false), "–", "normal ofis: adsız –");
  esit(D.bitisSaati(Date.parse("2026-12-13T11:30:00Z")), "14:30", "bitiş saati Türkiye");
  const ofis = oku(js, "ofis.js");
  check(ofis.includes("adGosterimi(ad, Boolean(s.ad_sifreli))"), "ofis.js ad hücresi adGosterimi kullanır");
  for (const metin of ["\"Sırayı iptal et\", \"kucuk tehlike destek-yasak\"", "\"Teslim et\", \"ana kucuk destek-yasak\"", "\"Düzenle\", \"kucuk destek-yasak\""]) {
    check(ofis.includes(metin), "ofis.js yasak düğme işaretli: " + metin);
  }
  const stil = oku(web, "stil.css");
  for (const secici of ["html.destek-oturumu .destek-yasak", "html.destek-oturumu #yeni-form", "html.destek-oturumu #anahtar-kart", "html.destek-oturumu #kullanici-kart", "html.destek-oturumu [data-oge=\"kasa\"]"]) {
    check(stil.includes(secici), "stil.css destek gizleme: " + secici);
  }
}

// ================================================================ C2) izin kartı ve destek işlemleri
{
  globalThis.fetch = async () => ({ status: 200, ok: true, json: async () => ({}) });
  const I = await yukle("destekIzni.js");
  check(!I.destekKartiGorunur({ yetki: { ben_patron: true } }, false), "kart: göç yokken görünmez");
  check(I.destekKartiGorunur({ destek_izni: 0, yetki: { ben_patron: true } }, false), "kart: patron görür (izin kapalı)");
  check(!I.destekKartiGorunur({ destek_izni: 0, yetki: { ben_patron: false } }, false), "kart: ofis izin kapalıyken görmez (bugünkü ekran)");
  check(I.destekKartiGorunur({ destek_izni: 1, yetki: { ben_patron: false } }, false), "kart: ofis izin açıkken salt okunur görür");
  check(!I.destekKartiGorunur({ destek_izni: 1, yetki: { ben_patron: false } }, true), "kart: destek oturumu görmez");
  const z = Date.parse("2026-12-13T11:20:00Z");
  esit(I.islemMetni({ zaman: z, kod: "DESTEK_ACILDI" }), "14:20 · Destek oturumu açıldı", "işlem: açıldı");
  esit(I.islemMetni({ zaman: z, kod: "DESTEK_KAPANDI" }), "14:20 · Destek oturumu kapandı", "işlem: kapandı");
  esit(I.islemMetni({ zaman: z, kod: "DESTEK_ISLEM", islem: "baslat", sira_no: 5 }), "14:20 · Sıkım başlatıldı · sıra 5", "işlem: başlat");
  esit(I.islemMetni({ zaman: z, kod: "DESTEK_ISLEM", islem: "ayar" }), "14:20 · Ayar değiştirildi", "işlem: ayar");
  esit(I.islemMetni({ zaman: z, kod: "DESTEK_ISLEM", islem: "bilinmeyen" }), "14:20 · İşlem", "işlem: bilinmeyen");
}

// ================================================================ C3) konsol ve KVKK
{
  const K = await import(pathToFileURL(join(web, "destek/destek.js")).href);
  esit(K.zamanYaz(Date.parse("2026-12-13T11:20:00Z")), "13 Ara 14:20", "konsol: zaman");
  esit(K.zamanYaz(null), "–", "konsol: zaman yok");
  esit(K.modulYazi({ kantar: 1, kasa: 0, bakim: 1, istasyon: 0, sms: 0 }), "kantar, bakim", "konsol: açık modüller");
  esit(K.smsYazi({ acik: 0 }), "kapalı", "konsol: SMS kapalı");
  esit(K.smsYazi({ acik: 1, durdu: 1, saglayici_hazir: 0 }), "açık · durdu · sağlayıcı hazır değil", "konsol: SMS durdu");
  esit(K.smsYazi({ acik: 1, durdu: 0, saglayici_hazir: 1 }), "açık · sağlayıcı hazır", "konsol: SMS hazır");
  esit(K.surumYazi([{ sayfa: "havuzcu", surum: "zs-38" }, { sayfa: "tv", surum: "zs-37" }, { sayfa: "havuzcu", surum: "zs-37" }]), "havuzcu zs-38, tv zs-37", "konsol: ekran sürümleri");
  const konsol = oku(web, "destek/destek.js");
  check(!/innerHTML|insertAdjacentHTML|localStorage|sessionStorage/.test(konsol), "konsol: HTML olarak yazmaz, anahtarı saklamaz");
  const sayfa = oku(web, "destek/index.html");
  check(sayfa.includes("type=\"password\"") && sayfa.includes("autocomplete=\"off\"") && sayfa.includes("noindex"), "konsol sayfası: parola kutusu, otomatik doldurma kapalı, noindex");
  check(oku(web, "_headers").includes("/destek/*"), "_headers: /destek/* noindex");
  const kvkk = oku(web, "kvkk.html");
  check(kvkk.includes("Arıza tespiti için ekran hataları kişisel veri içermeden 14 gün saklanır. Fabrikanın izniyle verilen uzaktan destekte destek görevlisi kişisel verileri göremez; yaptığı işlemler fabrikaya gösterilir."), "KVKK maddesi (C11) aynen");
}

console.log((bad === 0 ? "PASS " : "FAIL ") + (n - bad) + "/" + n + " YD9 uzaktan destek (web)");
process.exit(bad === 0 ? 0 : 1);
