// YD19 (Ç1) — Çevrimdışı açılış: anahtar (T1) ve son görülen veri (T2).
// - Son başarılı /gun cevabı cihazda saklanır; destek oturumu saklanmaz. Liste 24 saat, ayar 7 gün.
// - Soğuk çevrimdışı açılışta saklı veri aynı çizim yolundan gösterilir; anahtar saklı anahtar iziyle doğrulanır.
// - Anahtar başka cihazda değiştiyse (iz tutmuyor) isimler çözülmez ("eski"); kayıt düşmez.
// - sw: sorgulu sayfa adresi önbellekte sorgusuz eşleşir; ofis/kantar ekranı sw kaydeder; giriş sayfası çevrimdışı yönlendirir.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const yag = join(root, "web/sira/yaghane");
const js = join(yag, "js");

const CD = await import(pathToFileURL(join(js, "cevrimdisi.js")).href);
const A = await import(pathToFileURL(join(js, "anahtar.js")).href);
const { SURUM } = await import(pathToFileURL(join(js, "surum.js")).href);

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
  const ok = JSON.stringify(a) === JSON.stringify(b);
  check(ok, ok ? m : m + " (beklenen " + JSON.stringify(b) + ", gelen " + JSON.stringify(a) + ")");
}
function sahteDepo(baslangic = {}) {
  const m = new Map(Object.entries(baslangic));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    key: (i) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
    _harita: m,
  };
}

const SAAT = 60 * 60 * 1000;
const T = Date.UTC(2026, 11, 22, 5, 12, 0); // 08:12 İstanbul

const sir = A.yeniSir();
const parola = A.parolaYaz(sir);
const IZ = await A.iz(sir, "ortahan");
const adAnahtari = await A.adAnahtari(sir, "ortahan");
const ADSIF = await A.adSifrele(adAnahtari, "ortahan", "Ayşe Yılmaz");

function ornekGun({ destek = false, cihaz = null, rol = "ofis", izi = IZ, simdi = T } = {}) {
  const body = {
    simdi,
    gun: "2026-12-22",
    saat: "08:12",
    web_surum: SURUM,
    yaghane: { id: 1, ad: "Ortahan Yağhane", kisa_ad: "ortahan" },
    ben: { kullanici_adi: "kantar1", rol },
    ayar: {
      anahtar_izi: izi,
      kapasite_kg_saat: 1200,
      gun_baslangic: "05:00",
      yag_birimi: "litre",
      hak_orani: null,
      ucret_kg: null,
      kasa_acik: true,
      kasa_gunu: "2026-12-22",
      kantar_acik: true,
      kabul: { goc: true, acik: false, box_dara_kg: 32, sezon_randiman: 5 },
    },
    sms: { acik: false },
    ozet: { bekleyen: 1, isleniyor: 0, bekleyen_kg: 500, islenen_kg: 0, yag_kg: 0, biter: "13:00" },
    sira: [{ id: 1, sira_no: 1, kod: "1234", durum: "sirada", konum: 1, kap: "kasa", kasa: 10, kg: 500, gelis: simdi - 60000, ad_sifreli: ADSIF }],
    istek_bugun: 12,
    isabet: null,
    kabuller: [],
    yetki: { goc: true, yonetim_patron: 1, ben_patron: false },
  };
  if (destek) {
    body.destek = true;
    body.destek_bitis = simdi + 3600000;
  }
  if (cihaz) {
    body.cihaz = cihaz;
  }
  return body;
}

// ===================================================================== 1) Sürüm, sw ve modül listesi
{
  const sw = readFileSync(join(yag, "sw.js"), "utf8");
  esit(SURUM, "zs-105", "surum.js = zs-105");
  check(sw.includes('const SURUM = "zs-105";'), "sw.js = zs-105");
  check(sw.includes('"/yaghane/js/cevrimdisi.js"'), "sw önbellek listesinde cevrimdisi.js var");
  check(/caches\.match\(istek, \{ ignoreSearch: true \}\)/.test(sw), "sw: sorgulu adres (?gorunum=yeni) önbellekte sorgusuz kopyayla eşleşir");
  check(sw.includes("onbellektenVer(olay.request)"), "sw: ağ yokken onbellektenVer kullanılır");
  check(!/\/api\/[^"]*"\s*,/.test(sw.split("const DOSYALAR")[1].split("];")[0]), "sw: /api/* önbelleğe alınmaz");
  const ofis = readFileSync(join(js, "ofis.js"), "utf8");
  check(/navigator\.serviceWorker\.register\("\/yaghane\/sw\.js"/.test(ofis), "ofis.js (kantar dahil) sw kaydeder");
  check(/sonGunKaydet\(d, r\.body/.test(ofis), "ofis.js: başarılı /gun saklanır");
  check(/cevrimdisiAc\(\)/.test(ofis), "ofis.js: ilk okuma başarısızsa çevrimdışı açılış denenir");
}

// ===================================================================== 2) Saklama: destek yok, alanlar temiz
{
  const d = sahteDepo();
  CD.cevrimdisiSifirla();
  esit(CD.sonGunKaydet(d, ornekGun({ destek: true }), T), false, "destek oturumu gövdesi saklanmaz");
  esit(d.getItem(CD.SON_GUN_ANAHTARI), null, "destek sonrası depoda kayıt yok");
  esit(CD.sonGunKaydet(d, { yaghane: { kisa_ad: "x" } }, T), false, "ayarsız gövde saklanmaz");
  esit(CD.sonGunKaydet(d, null, T), false, "boş gövde saklanmaz");
  const g = ornekGun();
  g.destek_ekrani = { acik: true, satirlar: [{ x: 1 }] };
  g.bekleyen_davetler = [{ kod: "abc" }];
  esit(CD.sonGunKaydet(d, g, T), true, "normal gövde saklanır");
  const ham = d.getItem(CD.SON_GUN_ANAHTARI);
  check(Boolean(ham), "zs_cevrimdisi_gun yazıldı");
  check(CD.SON_GUN_ANAHTARI.startsWith("zs_"), "anahtar zs_ önekli: çıkışta silinir");
  check(!ham.includes("destek_ekrani") && !ham.includes("bekleyen_davetler"), "destek alanları saklanmaz");
  check(!ham.includes("Ayşe") && !ham.includes("Yılmaz"), "düz metin isim saklanmaz (yalnız şifreli ad)");
  check(ham.includes(IZ), "anahtar izi (gizli değil) saklanır");
  check(!ham.includes(parola), "anahtarın kendisi saklı veride yok");
  esit(CD.sonGunKaydet(d, g, T + 5000), false, "aynı veri 60 sn içinde yeniden yazılmaz");
  esit(CD.sonGunKaydet(d, g, T + 5000, true), true, "zorla (değişen veri) hemen yazılır");
  esit(CD.sonGunKaydet(d, g, T + 70000), true, "60 sn sonra yeniden yazılır");
  const dolu = sahteDepo();
  dolu.setItem = () => {
    throw new Error("QuotaExceeded");
  };
  CD.cevrimdisiSifirla();
  esit(CD.sonGunKaydet(dolu, g, T), false, "depo doluysa hata fırlatmaz, false döner");
}

// ===================================================================== 3) Okuma ve süreler (24 saat liste, 7 gün ayar)
{
  const d = sahteDepo();
  CD.cevrimdisiSifirla();
  CD.sonGunKaydet(d, ornekGun(), T);
  const r1 = CD.sonGunOku(d, T + 2 * SAAT);
  check(Boolean(r1), "2 saat sonra okunur");
  esit(r1.listeEski, false, "2 saat: liste geçerli");
  esit(r1.govde.sira.length, 1, "2 saat: sıra listesi var");
  esit(r1.govde.cevrimdisi, { zaman: T, liste_eski: false }, "gövde çevrimdışı işaretli (zaman)");
  check(CD.cevrimdisiGovdeMi(r1.govde), "cevrimdisiGovdeMi true");
  check(!CD.cevrimdisiGovdeMi(ornekGun()), "sunucu gövdesi çevrimdışı sayılmaz");
  esit(CD.sonVeriMetni(T, T + 2 * SAAT), "Son veri 08:12", "ekran metni: Son veri 08:12");

  const r2 = CD.sonGunOku(d, T + 25 * SAAT);
  check(Boolean(r2), "25 saat sonra ayarlar okunur");
  esit(r2.listeEski, true, "25 saat: liste eski");
  esit(r2.govde.sira, [], "25 saat: sıra listesi gösterilmez");
  check(!("ozet" in r2.govde), "25 saat: özet de gösterilmez");
  esit(r2.govde.ayar.anahtar_izi, IZ, "25 saat: anahtar izi kalır");
  check(/liste 24 saati geçtiği için gösterilmiyor/.test(CD.sonVeriMetni(T, T + 25 * SAAT)), "25 saat metni dürüst");

  const r3 = CD.sonGunOku(d, T + 7 * 24 * SAAT + 1000);
  esit(r3, null, "7 günden eski: okunmaz");
  esit(d.getItem(CD.SON_GUN_ANAHTARI), null, "7 günden eski: silinir");

  CD.sonGunKaydet(d, ornekGun(), T, true);
  esit(CD.sonGunOku(d, T - 2 * SAAT), null, "cihaz saati kayıttan çok gerideyse güvenilmez, silinir");
  CD.sonGunKaydet(d, ornekGun(), T, true);
  check(Boolean(CD.sonGunOku(d, T - 60000)), "1 dk saat kayması kabul edilir");

  d.setItem(CD.SON_GUN_ANAHTARI, "{bozuk");
  esit(CD.sonGunOku(d, T), null, "bozuk kayıt okunmaz");
  esit(d.getItem(CD.SON_GUN_ANAHTARI), null, "bozuk kayıt silinir");
  d.setItem(CD.SON_GUN_ANAHTARI, JSON.stringify({ v: 1, zaman: T, govde: ornekGun({ destek: true }) }));
  esit(CD.sonGunOku(d, T), null, "elle yazılmış destek gövdesi okunmaz");

  CD.sonGunKaydet(d, ornekGun(), T, true);
  const r4 = CD.sonGunOku(d, T);
  check(CD.sonGunBuCihazinMi(r4, "ortahan"), "aynı fabrika kısa adı: açılır");
  check(!CD.sonGunBuCihazinMi(r4, "baskafabrika"), "başka fabrikanın kayıtlı cihazında açılmaz");
  check(CD.sonGunBuCihazinMi(r4, null), "kayıtlı kısa ad yoksa (kişisel cihaz) açılır");
  CD.sonGunSil(d);
  esit(d.getItem(CD.SON_GUN_ANAHTARI), null, "sonGunSil siler");
}

// ===================================================================== 4) T1: saklı izle anahtar doğrulama (cihazAnahtari)
{
  globalThis.window = { sessionStorage: sahteDepo() };
  const O = await import(pathToFileURL(join(js, "ortak.js")).href);
  const d = sahteDepo({ zs_anahtar_ortahan: parola });
  CD.cevrimdisiSifirla();
  CD.sonGunKaydet(d, ornekGun(), T);
  const k = CD.sonGunOku(d, T + SAAT);
  const a = await O.cihazAnahtari(d, k.govde.yaghane.kisa_ad, k.govde.ayar.anahtar_izi);
  esit(a.durum, "tamam", "saklı iz + saklı anahtar: anahtar yüklenir (çevrimdışı)");
  check(Boolean(a.veri && a.plaka && a.liste), "veri, plaka ve liste anahtarları türetildi");
  esit(await A.adCoz(a.anahtar, "ortahan", ADSIF), "Ayşe Yılmaz", "çevrimdışı açılışta isim cihazda çözülür");

  // Anahtar başka cihazda yenilendi: saklı veri yeni izi taşır, cihazdaki anahtar eski → isim çözülmez, kayıt silinmez.
  const yeniSir = A.yeniSir();
  const yeniIz = await A.iz(yeniSir, "ortahan");
  const d2 = sahteDepo({ zs_anahtar_ortahan: parola });
  CD.cevrimdisiSifirla();
  CD.sonGunKaydet(d2, ornekGun({ izi: yeniIz }), T);
  const k2 = CD.sonGunOku(d2, T + SAAT);
  const a2 = await O.cihazAnahtari(d2, "ortahan", k2.govde.ayar.anahtar_izi);
  esit(a2.durum, "eski", "iz uyuşmuyor: durum eski (yanlış anahtarla şifreleme yapılmaz)");
  esit(a2.anahtar, null, "iz uyuşmuyor: anahtar verilmez");
  esit(d2.getItem("zs_anahtar_ortahan"), parola, "iz uyuşmuyor: cihazdaki anahtar silinmez");

  const d3 = sahteDepo();
  const a3 = await O.cihazAnahtari(d3, "ortahan", IZ);
  esit(a3.durum, "yok", "anahtar hiç yoksa durum yok");
}

// ===================================================================== 5) Giriş sayfası çevrimdışı yönlendirme
{
  globalThis.window = { sessionStorage: sahteDepo(), location: { search: "" } };
  const GI = await import(pathToFileURL(join(js, "giris.js")).href).catch((e) => ({ hata: e }));
  if (GI.hata) {
    check(false, "giris.js içe aktarılamadı: " + GI.hata.message);
  } else {
    const kantar = sahteDepo({ zs_cihaz_kurulu: "1", zs_cihaz_rol: "kantar", zs_cihaz_kisa_ad: "ortahan" });
    check(/ofis\.html/.test(String(GI.cevrimdisiHedef(kantar, "", T))), "kurulu kantar cihazı: çevrimdışı kendi ekranına gider");
    const kisisel = sahteDepo();
    CD.cevrimdisiSifirla();
    CD.sonGunKaydet(kisisel, ornekGun({ rol: "ofis" }), T);
    check(/ofis\.html/.test(String(GI.cevrimdisiHedef(kisisel, "", T + SAAT))), "saklı ofis oturumu: çevrimdışı ofis ekranına gider");
    esit(GI.cevrimdisiHedef(sahteDepo(), "", T), null, "saklı veri yoksa giriş formu kalır");
    esit(GI.cevrimdisiHedef(kisisel, "", T + 8 * 24 * SAAT), null, "7 günden eski saklı veri: giriş formu");
  }
}

// ===================================================================== 6) Gerçek ofis.html + ofis.js: soğuk çevrimdışı açılış (alt süreç)
const harness = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "yd18_2_cihaz_destek.mjs"), "utf8");
const bas = harness.indexOf("const altBetik = `");
const son = harness.indexOf("`;\n\nfunction senaryoKos");
check(bas > 0 && son > bas, "YD18.2 sayfa koşum betiği bulundu");
// Şifre çözme (WebCrypto) iş parçacığında biter: alt süreçte bekleme turu artırılır (YD18.2 betiği değişmez).
const altBetik = new Function("return `" + harness.slice(bas + "const altBetik = `".length, son) + "`;")().replace("for (let i = 0; i < 6; i++) {", "for (const son = process.hrtime.bigint() + 400000000n; process.hrtime.bigint() < son;) {");

function senaryoKos(cfg) {
  const r = spawnSync(process.execPath, ["--no-warnings", "--input-type=module", "-e", altBetik], {
    env: { ...process.env, TEST_CFG: JSON.stringify(cfg) },
    encoding: "utf8",
  });
  check(r.status === 0, "alt süreç çıkış 0 (" + cfg.ad + "): " + (r.stderr || "").trim().slice(0, 400));
  const satir = (r.stdout || "").trim().split("\n").pop() || "{}";
  return JSON.parse(satir);
}

function sakliKayit(govde, zaman) {
  return JSON.stringify({ v: 1, zaman, govde });
}

{
  // Kişisel ofis oturumu, internet yok, saklı veri 1 saat önce: liste saklı veriyle dolar, isim cihazda çözülür.
  const simdi = Date.now();
  const r = senaryoKos({
    ad: "ofis soğuk çevrimdışı",
    htmlYol: join(yag, "ofis.html"),
    gorunumJs: join(js, "gorunum.js"),
    girisJs: join(js, "ofis.js"),
    pathname: "/yaghane/ofis.html",
    localStorage: { zd_gorunum: "yeni", zs_anahtar_ortahan: parola, zs_cevrimdisi_gun: sakliKayit(ornekGun({ simdi: simdi - SAAT }), simdi - SAAT) },
    gunAdimlari: [{ hata: true }],
    agYok: true,
  });
  esit(r.hatalar, [], "ofis soğuk çevrimdışı: 0 JS hatası");
  check(r.ilkSonra.tabloMetin.includes("Ayşe"), "ofis soğuk çevrimdışı: saklı liste gösterilir, isim cihazda çözülür");
  check(r.ilkSonra.ozetVar || r.ilkSonra.panelYanVar, "ofis soğuk çevrimdışı: panel açıldı (Yükleniyor'da kalmadı)");
  check(r.istekler.every((x) => x.startsWith("GET ")), "ofis soğuk çevrimdışı: yazma isteği gitmez (yalnız okuma denemeleri)");
  check(Boolean(r.ilkSonra.ls.zs_cevrimdisi_gun), "ofis soğuk çevrimdışı: saklı veri silinmedi");

  // Saklı veri yok: bugünkü davranış (Yükleniyor ve yeniden deneme).
  const bos = senaryoKos({
    ad: "ofis saklı veri yok",
    htmlYol: join(yag, "ofis.html"),
    gorunumJs: join(js, "gorunum.js"),
    girisJs: join(js, "ofis.js"),
    pathname: "/yaghane/ofis.html",
    localStorage: { zd_gorunum: "yeni" },
    gunAdimlari: [{ hata: true }],
    agYok: true,
  });
  esit(bos.hatalar, [], "saklı veri yok: 0 JS hatası");
  check(!bos.ilkSonra.tabloMetin.includes("Ayşe"), "saklı veri yok: liste boş");

  // İnternet varken: /gun 200 gövdesi saklanır (destek değil), akış değişmez.
  const cevrimici = senaryoKos({
    ad: "ofis çevrimiçi",
    htmlYol: join(yag, "ofis.html"),
    gorunumJs: join(js, "gorunum.js"),
    girisJs: join(js, "ofis.js"),
    pathname: "/yaghane/ofis.html",
    localStorage: { zd_gorunum: "yeni", zs_anahtar_ortahan: parola },
    gunAdimlari: [{ status: 200, body: ornekGun({ simdi }) }],
  });
  esit(cevrimici.hatalar, [], "çevrimiçi: 0 JS hatası");
  check(cevrimici.ilkSonra.tabloMetin.includes("Ayşe"), "çevrimiçi: liste ve isim");
  const sakli = JSON.parse(cevrimici.ilkSonra.ls.zs_cevrimdisi_gun || "null");
  check(Boolean(sakli && sakli.v === 1 && sakli.govde.ayar.anahtar_izi === IZ), "çevrimiçi: /gun cihazda saklandı (anahtar izi ile)");
  check(!String(cevrimici.ilkSonra.ls.zs_cevrimdisi_gun || "").includes("Ayşe"), "çevrimiçi: saklı veride düz isim yok");

  // Destek oturumu: saklanmaz.
  const destek = senaryoKos({
    ad: "ofis destek",
    htmlYol: join(yag, "ofis.html"),
    gorunumJs: join(js, "gorunum.js"),
    girisJs: join(js, "ofis.js"),
    pathname: "/yaghane/ofis.html",
    localStorage: { zd_gorunum: "yeni" },
    gunAdimlari: [{ status: 200, body: ornekGun({ destek: true, simdi }) }],
  });
  esit(destek.hatalar, [], "destek: 0 JS hatası");
  esit(destek.ilkSonra.ls.zs_cevrimdisi_gun, undefined, "destek oturumu: /gun cihazda saklanmaz");

  // Anahtar başka cihazda değişti: saklı veri yeni izi taşıyor → isim çözülmez, panel yine açılır.
  const yeniIz = await A.iz(A.yeniSir(), "ortahan");
  const eski = senaryoKos({
    ad: "ofis çevrimdışı eski anahtar",
    htmlYol: join(yag, "ofis.html"),
    gorunumJs: join(js, "gorunum.js"),
    girisJs: join(js, "ofis.js"),
    pathname: "/yaghane/ofis.html",
    localStorage: { zd_gorunum: "yeni", zs_anahtar_ortahan: parola, zs_cevrimdisi_gun: sakliKayit(ornekGun({ izi: yeniIz, simdi: simdi - SAAT }), simdi - SAAT) },
    gunAdimlari: [{ hata: true }],
    agYok: true,
  });
  esit(eski.hatalar, [], "eski anahtar: 0 JS hatası");
  check(!eski.ilkSonra.tabloMetin.includes("Ayşe"), "eski anahtar: isim çözülmez");
  esit(eski.ilkSonra.ls.zs_anahtar_ortahan, parola, "eski anahtar: cihazdaki anahtar silinmez");

  // Kantar cihazı (kilitli), saklı veri: ekran kilitli kalır (form ya da uyarı kartı: yd19_kuyruk.mjs).
  const kantar = senaryoKos({
    ad: "kantar soğuk çevrimdışı",
    htmlYol: join(yag, "ofis.html"),
    gorunumJs: join(js, "gorunum.js"),
    girisJs: join(js, "ofis.js"),
    pathname: "/yaghane/ofis.html",
    hash: "#kantar",
    localStorage: {
      zs_cihaz_kurulu: "1",
      zs_cihaz_rol: "kantar",
      zs_cihaz_kisa_ad: "ortahan",
      zd_gorunum: "yeni",
      zs_anahtar_ortahan: parola,
      zs_cevrimdisi_gun: sakliKayit(ornekGun({ simdi: simdi - SAAT, cihaz: { id: 7, rol: "kantar", ad: "Kantar 1" } }), simdi - SAAT),
    },
    gunAdimlari: [{ hata: true }],
    agYok: true,
  });
  esit(kantar.hatalar, [], "kantar soğuk çevrimdışı: 0 JS hatası");
  check(kantar.ilkSonra.cihazOturumu && kantar.ilkSonra.cihazRolKantar, "kantar soğuk çevrimdışı: cihaz kilidi korunur");
  check(!kantar.ilkSonra.panelYanVar, "kantar soğuk çevrimdışı: tam panel açılmaz");
  esit(kantar.ilkSonra.ls.zs_cihaz_rol, "kantar", "kantar soğuk çevrimdışı: cihaz işareti değişmedi");

  // Başka fabrikanın saklı verisi kayıtlı kantarda açılmaz.
  const baska = senaryoKos({
    ad: "kantar başka fabrika",
    htmlYol: join(yag, "ofis.html"),
    gorunumJs: join(js, "gorunum.js"),
    girisJs: join(js, "ofis.js"),
    pathname: "/yaghane/ofis.html",
    hash: "#kantar",
    localStorage: {
      zs_cihaz_kurulu: "1",
      zs_cihaz_rol: "kantar",
      zs_cihaz_kisa_ad: "baskafabrika",
      zd_gorunum: "yeni",
      zs_cevrimdisi_gun: sakliKayit(ornekGun({ simdi: simdi - SAAT }), simdi - SAAT),
    },
    gunAdimlari: [{ hata: true }],
    agYok: true,
  });
  esit(baska.hatalar, [], "başka fabrika: 0 JS hatası");
  check(!baska.ilkSonra.tabloMetin.includes("1234"), "başka fabrika: saklı liste gösterilmez");
}

if (bad) {
  console.log("FAIL " + (n - bad) + "/" + n + " YD19 çevrimdışı açılış (web)");
  process.exit(1);
}
console.log("PASS " + n + "/" + n + " YD19 çevrimdışı açılış (web)");
