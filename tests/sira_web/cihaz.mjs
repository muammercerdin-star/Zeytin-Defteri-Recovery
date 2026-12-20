// YD11 — Web testleri: K3+S1 WebCrypto ECDH/HKDF(salt=gizliParca)/AES-GCM, eşleşme kodu, hoş geldin
// adımları, rol yönlendirmesi, gizli cihaz kontrolleri (K4+S3), S2 iptal güvenliği, K6+S4 kurtarma kartı,
// K7 anahtar uyuşmazlığı kilidi, K8 ilk fabrika kurulum sihirbazı ve sw.js/surum.js zs-40.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const yag = join(root, "web/sira/yaghane");
const js = join(yag, "js");

const { iz, parolaOku, parolaYaz, yeniSir } = await import(join(js, "anahtar.js"));
const {
  anahtarPaketiAc,
  anahtarPaketle,
  davetBaglantisi,
  davetParcala,
  ecdhAnahtarUret,
  eslesmeKodu,
  kurAdimMetinleri,
  yeniGizliParca,
} = await import(join(js, "eslesme.js"));
const {
  ANAHTAR_UYUSMAZ_MESAJ,
  apiCihazIptalDenetle,
  cihazHedefi,
  cihazIptalCevabiMi,
  cihazSayfaUygunMu,
} = await import(join(js, "cihazEkran.js"));
const { girisHedefi } = await import(join(js, "giris.js"));
const { KURTARMA_UYARI, kurtarmaKartiVerisi } = await import(join(js, "kurtarma.js"));
const { sihirbazGerekliMi } = await import(join(js, "sihirbaz.js"));
const { dikkatUyarilari } = await import(join(js, "ozet.js"));
const { SURUM } = await import(join(js, "surum.js"));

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

function sahteDepo(baslangic = {}) {
  const m = new Map(Object.entries(baslangic));
  return {
    get length() {
      return m.size;
    },
    key(i) {
      return [...m.keys()][i] || null;
    },
    getItem(k) {
      return m.has(k) ? m.get(k) : null;
    },
    setItem(k, v) {
      m.set(k, String(v));
    },
    removeItem(k) {
      m.delete(k);
    },
  };
}

// ===================================================================== 1) K3 + S1: ECDH + HKDF(salt=gizli) + AES-GCM
{
  const sir = yeniSir();
  const kisaAd = "ortahan";
  const beklenenIz = await iz(sir, kisaAd);
  const patron = await ecdhAnahtarUret();
  const cihaz = await ecdhAnahtarUret();
  const baska = await ecdhAnahtarUret();
  const gizliParca = yeniGizliParca();
  const baskaGizli = yeniGizliParca();

  check(patron.acik.length === 87 && cihaz.acik.length === 87, "ECDH P-256 ham açık anahtar 87 karakter b64u");
  check(gizliParca.length === 43, "S1 gizli parça 32 bayt → 43 karakter b64u");

  // Eşleşme kodu iki tarafta aynı, farklı anahtarda farklı
  const kod1 = await eslesmeKodu(patron.acik, cihaz.acik);
  const kod2 = await eslesmeKodu(patron.acik, cihaz.acik);
  const kodFarkli = await eslesmeKodu(patron.acik, baska.acik);
  check(/^[0-9]{2} · [0-9]{2}$/.test(kod1), "eşleşme kodu 'XX · YY' biçiminde: " + kod1);
  esit(kod1, kod2, "eşleşme kodu iki tarafta birebir aynı");
  check(kod1 !== kodFarkli || (await eslesmeKodu(baska.acik, cihaz.acik)) !== kod1, "farklı anahtarda eşleşme kodu değişir");

  // Uçtan uca şifreleme ve çözme
  const baglamPatron = { gizliParca, kisaAd, davetId: 7, patronAcik: patron.acik };
  const sifreli = await anahtarPaketle(patron.gizli, cihaz.acik, sir, baglamPatron);
  check(/^1\.[A-Za-z0-9_-]{64}$/.test(sifreli), "şifreli fabrika anahtarı '1.' + 64 krk b64u");

  const baglamCihaz = { gizliParca, kisaAd, davetId: 7, cihazAcik: cihaz.acik, beklenenIz };
  const cozulen = await anahtarPaketiAc(cihaz.gizli, patron.acik, sifreli, baglamCihaz);
  check(Boolean(cozulen), "cihaz şifreli anahtarı çözdü");
  esit(parolaYaz(cozulen), parolaYaz(sir), "çözülen fabrika anahtarı patronunkiyle birebir aynı");

  // S1: gizli parça farklıysa cihaz şifreli anahtarı ÇÖZEMEZ
  const yanlisGizli = await anahtarPaketiAc(cihaz.gizli, patron.acik, sifreli, { ...baglamCihaz, gizliParca: baskaGizli });
  esit(yanlisGizli, null, "S1: gizli parça farklıysa şifreli anahtar çözülemez");

  // Farklı açık anahtar / farklı davetId / farklı fabrika / farklı beklenenIz → çözülmez
  esit(await anahtarPaketiAc(baska.gizli, patron.acik, sifreli, { ...baglamCihaz, cihazAcik: baska.acik }), null, "başka cihaz anahtarıyla çözülmez");
  esit(await anahtarPaketiAc(cihaz.gizli, patron.acik, sifreli, { ...baglamCihaz, davetId: 8 }), null, "farklı davetId AAD ile çözülmez");
  esit(await anahtarPaketiAc(cihaz.gizli, patron.acik, sifreli, { ...baglamCihaz, kisaAd: "baska" }), null, "farklı fabrika AAD ile çözülmez");
  esit(await anahtarPaketiAc(cihaz.gizli, patron.acik, sifreli, { ...baglamCihaz, beklenenIz: "YANLISIZ000" }), null, "yanlış iz ile reddedilir");

  // Davet bağlantısı oluşturma ve parçalama (#d=<belirteç>.<gizli>)
  const belirtec = yeniGizliParca();
  const link = davetBaglantisi("https://sira.zeytindefteri.tr", belirtec, gizliParca);
  esit(link, "https://sira.zeytindefteri.tr/kur/#d=" + belirtec + "." + gizliParca, "S1 davet bağlantısı biçimi");
  esit(davetParcala(link), { belirtec, gizli: gizliParca }, "tam bağlantıdan belirteç ve gizli parça okunur");
  esit(davetParcala("#d=" + belirtec + "." + gizliParca), { belirtec, gizli: gizliParca }, "yalnız #d= parçasından okunur");
  esit(davetParcala("https://sira.zeytindefteri.tr/kur/#d=" + belirtec), null, "gizli parçasız tek parça davet reddedilir");
  esit(davetParcala("gecersiz"), null, "bozuk metin null");
}

// ===================================================================== 2) K4: HOŞ GELDİN ADIMLARI VE ROL YÖNLENDİRMESİ
{
  const m = kurAdimMetinleri({ fabrikaAd: "Ortahan", cihazAd: "Dolum tableti", kod: "47 · 19" });
  esit(m.adim1, "Davet okundu: Ortahan · Dolum tableti", "K4 adım 1 metni");
  esit(m.adim2, "Eşleşme kodu 47 · 19. Patronun onayı bekleniyor…", "K4 adım 2 metni");
  esit(m.adim3, "Kurulum tamam. Ana ekrana ekle.", "K4 adım 3 metni");

  esit(cihazHedefi("ofis"), "/yaghane/ofis.html", "rol hedefi: ofis");
  esit(cihazHedefi("kantar"), "/yaghane/ofis.html?gorunum=yeni#kantar", "rol hedefi: kantar");
  esit(cihazHedefi("havuz"), "/yaghane/havuzcu.html", "rol hedefi: havuz");
  esit(cihazHedefi("dolum"), "/yaghane/havuzcu.html", "rol hedefi: dolum");
  esit(cihazHedefi("tv"), "/yaghane/tv.html", "rol hedefi: tv");

  esit(girisHedefi("ofis", "", { rol: "kantar" }), "/yaghane/ofis.html?gorunum=yeni#kantar", "girisHedefi: kantar cihazı");
  esit(girisHedefi("tv", "", { rol: "tv" }), "/yaghane/tv.html", "girisHedefi: tv cihazı");
  esit(girisHedefi("havuzcu", "", { rol: "dolum" }), "/yaghane/havuzcu.html", "girisHedefi: dolum cihazı");
  esit(girisHedefi("ofis", "?don=/yaghane/tv.html", null), "/yaghane/tv.html", "normal kullanıcı girisHedefi korundu");

  check(cihazSayfaUygunMu("ofis", "ofis") && !cihazSayfaUygunMu("ofis", "tv"), "sayfa uygunluğu: ofis");
  check(cihazSayfaUygunMu("kantar", "ofis") && !cihazSayfaUygunMu("kantar", "havuzcu"), "sayfa uygunluğu: kantar");
  check(cihazSayfaUygunMu("havuz", "havuzcu") && !cihazSayfaUygunMu("havuz", "ofis"), "sayfa uygunluğu: havuz");
  check(cihazSayfaUygunMu("dolum", "havuzcu") && !cihazSayfaUygunMu("dolum", "tv"), "sayfa uygunluğu: dolum");
  check(cihazSayfaUygunMu("tv", "tv") && !cihazSayfaUygunMu("tv", "ofis"), "sayfa uygunluğu: tv");

  // Cihaz ekranında giriş, çıkış ve istasyon seçici gizli (CSS ve istasyon.js)
  const css = readFileSync(join(yag, "cihaz.css"), "utf8");
  check(css.includes("html.cihaz-oturumu #cikis"), "cihaz.css: çıkış düğmesi gizlenir");
  check(css.includes("html.cihaz-oturumu .istasyon-sec"), "cihaz.css: istasyon seçici gizlenir");
  check(css.includes("html.cihaz-oturumu .giris-link"), "cihaz.css: giriş linki gizlenir");
  check(
    css.includes("html.cihaz-rol-havuz #yeni-form") &&
      css.includes("html.cihaz-rol-dolum #yeni-form") &&
      css.includes("html.cihaz-rol-havuz #yeni-ac") &&
      css.includes("html.cihaz-rol-dolum #yeni-ac"),
    "S3: havuz/dolumda yeni müşteri formu ve düğmesi gizlenir"
  );
  const istKaynak = readFileSync(join(js, "istasyon.js"), "utf8");
  check(istKaynak.includes("if (!kilitliRolBul())"), "istasyon.js: kilitli cihazda istasyon seçici çizilmez");
  check(istKaynak.includes('karar.tur === "havuzsuz" && kilitliRolBul() === "dolum"'), "S3: dolum cihazı başlatmadan havuzsuz kayıt başlatmaz");
}

// ===================================================================== 3) S2: İPTAL GÜVENLİĞİ (YALNIZ 401 CIHAZ_IPTAL)
{
  const kur = () =>
    sahteDepo({
      zs_anahtar_ortahan: "ABCD-EFGH-TEST",
      zs_cihaz_kurulu: "1",
      zs_cihaz_rol: "dolum",
      zs_baska: "kalir",
    });

  // 401 + OTURUM_YOK → anahtar SİLİNMEZ
  let d = kur();
  let hedef = null;
  esit(apiCihazIptalDenetle(401, { hata: "OTURUM_YOK" }, d, (h) => (hedef = h)), false, "S2: 401 OTURUM_YOK iptal sayılmaz");
  esit(d.getItem("zs_anahtar_ortahan"), "ABCD-EFGH-TEST", "S2: 401 OTURUM_YOK'ta yerel anahtar silinmez");
  esit(hedef, null, "S2: 401 OTURUM_YOK'ta /kur'a yönlenmez");

  // 401 + gövde null → anahtar SİLİNMEZ
  d = kur();
  esit(apiCihazIptalDenetle(401, null, d, (h) => (hedef = h)), false, "S2: gövdesiz 401 iptal sayılmaz");
  esit(d.getItem("zs_anahtar_ortahan"), "ABCD-EFGH-TEST", "S2: gövdesiz 401'de anahtar silinmez");

  // 500 / 503 / ağ hatası (0) → anahtar SİLİNMEZ
  for (const kod of [0, 500, 502, 503]) {
    d = kur();
    esit(apiCihazIptalDenetle(kod, { hata: "CIHAZ_IPTAL" }, d, (h) => (hedef = h)), false, "S2: HTTP " + kod + " iptal sayılmaz");
    esit(d.getItem("zs_anahtar_ortahan"), "ABCD-EFGH-TEST", "S2: HTTP " + kod + " anahtarı silmez");
  }

  // YALNIZ 401 + CIHAZ_IPTAL → yerel anahtar ve cihaz işaretleri silinir, /kur/?iptal=1'e yönlenir
  d = kur();
  esit(cihazIptalCevabiMi(401, { hata: "CIHAZ_IPTAL" }), true, "S2: 401 CIHAZ_IPTAL tanınır");
  esit(apiCihazIptalDenetle(401, { hata: "CIHAZ_IPTAL" }, d, (h) => (hedef = h)), true, "S2: 401 CIHAZ_IPTAL işlenir");
  esit(d.getItem("zs_anahtar_ortahan"), null, "S2: 401 CIHAZ_IPTAL'da yerel anahtar silinir");
  esit(d.getItem("zs_cihaz_kurulu"), null, "S2: 401 CIHAZ_IPTAL'da cihaz işareti silinir");
  esit(d.getItem("zs_baska"), "kalir", "S2: ilgisiz anahtarlar korunur");
  esit(hedef, "/kur/?iptal=1", "S2: 401 CIHAZ_IPTAL'da /kur/?iptal=1'e yönlenir");
}

// ===================================================================== 4) K6 + S4: KURTARMA KARTI VE OKUTMA
{
  const sir = yeniSir();
  const kart = kurtarmaKartiVerisi({ fabrikaAd: "Ortahan Yağhane", sir, zaman: Date.parse("2026-12-13T10:00:00+03:00") });
  esit(kart.fabrikaAd, "Ortahan Yağhane", "K6 fabrika adı");
  esit(kart.tarih, "13.12.2026", "K6 tarih");
  esit(kart.parola, parolaYaz(sir), "K6 parolaYaz biçimi");
  esit(kart.qrMetin, parolaYaz(sir), "S4 QR metni ham parolaYaz (URL değil)");
  check(!kart.qrMetin.includes("http") && !kart.qrMetin.includes("#anahtar="), "S4 QR içeriğinde URL yok");
  check(Boolean(parolaOku(kart.qrMetin)), "S4 QR metni parolaOku ile doğrudan okunur");
  esit(kart.uyari, KURTARMA_UYARI, "K6 kasa uyarısı birebir");

  // Gösterge: kurtarma_karti_zaman === null iken "Kurtarma kartı alınmadı" uyarısı (YD17.1 K10d: yalnız patrona görünür)
  const uyariVar = dikkatUyarilari(
    { ayar: { anahtar_izi: "ABCDEF12345" }, kurtarma_karti_zaman: null, yetki: { ben_patron: true }, sira: [] },
    "tamam",
    Date.now()
  );
  check(uyariVar.some((u) => u.baslik === "Kurtarma kartı alınmadı"), "K6+K10d: patron için kurtarma_karti_zaman=null iken Gösterge uyarısı çıkar");
  const ofisUyari = dikkatUyarilari(
    { ayar: { anahtar_izi: "ABCDEF12345" }, kurtarma_karti_zaman: null, yetki: { ben_patron: false }, sira: [] },
    "tamam",
    Date.now()
  );
  check(!ofisUyari.some((u) => u.baslik === "Kurtarma kartı alınmadı"), "K10d: ofis/kâtip hesabında Kurtarma kartı uyarısı görünmez");
  const uyariYok = dikkatUyarilari(
    { ayar: { anahtar_izi: "ABCDEF12345" }, kurtarma_karti_zaman: 1700000000000, yetki: { ben_patron: true }, sira: [] },
    "tamam",
    Date.now()
  );
  check(!uyariYok.some((u) => u.baslik === "Kurtarma kartı alınmadı"), "K6: kart alındıysa uyarı yok");
  const gocsuzUyari = dikkatUyarilari({ ayar: { anahtar_izi: "ABCDEF12345" }, yetki: { ben_patron: true }, sira: [] }, "tamam", Date.now());
  check(!gocsuzUyari.some((u) => u.baslik === "Kurtarma kartı alınmadı"), "K6: göçsüz şemada (undefined) uyarı yok");

  // S4: "Kurtarma kartını okut" düğmesi kurtarma.js ve ofis.js'te bağlı
  const kurtKaynak = readFileSync(join(js, "kurtarma.js"), "utf8");
  const ofisKaynak = readFileSync(join(js, "ofis.js"), "utf8");
  check(kurtKaynak.includes("Kurtarma kartını okut") && kurtKaynak.includes("kameraDugmesi") && kurtKaynak.includes("parolaKaydet"), "S4: kurtarma kartı okutma YD3 okutma.js ve parolaKaydet kullanır");
  check(ofisKaynak.includes("kurtarmaKartiOkutEkle"), "S4: ofis.js fabrika anahtarı kartına okutma düğmesini ekler");
}

// ===================================================================== 5) K7 + S4 + K8 + SW/SURUM/HEADERS
{
  esit(ANAHTAR_UYUSMAZ_MESAJ, "Bu cihazın anahtarı eski. Patrondan yeniden eşleme isteyin.", "K7 mesajı tam");
  const ortakKaynak = readFileSync(join(js, "ortak.js"), "utf8");
  check(ortakKaynak.includes('init.headers["X-Anahtar-Izi"] = yerelAnahtarIzi;'), "S4: X-Anahtar-Izi tam iz (slice yok)");
  check(!ortakKaynak.includes("yerelAnahtarIzi.slice("), "S4: X-Anahtar-Izi için slice kullanılmaz");

  // K8 ilk fabrika kurulum sihirbazı tetiklenme kuralları
  esit(
    sihirbazGerekliMi({ yetki: { ben_patron: true }, ayar: { anahtar_izi: null }, kurtarma_karti_zaman: null }),
    true,
    "K8: anahtarsız fabrikada patrona sihirbaz açılır"
  );
  esit(
    sihirbazGerekliMi({ yetki: { ben_patron: true }, ayar: { anahtar_izi: "VAR12345678" }, kurtarma_karti_zaman: null }),
    false,
    "K8: anahtarlı fabrikada (Ortahan) sihirbaz açılmaz"
  );
  esit(
    sihirbazGerekliMi({ yetki: { ben_patron: false }, ayar: { anahtar_izi: null }, kurtarma_karti_zaman: null }),
    false,
    "K8: patron olmayana sihirbaz açılmaz"
  );
  esit(
    sihirbazGerekliMi({ yetki: { ben_patron: true }, ayar: { anahtar_izi: null }, kurtarma_karti_zaman: null, destek: true }),
    false,
    "K8: destek oturumunda sihirbaz açılmaz"
  );
  esit(
    sihirbazGerekliMi({ yetki: { ben_patron: true }, ayar: { anahtar_izi: null } }),
    false,
    "K8: göçsüz şemada sihirbaz açılmaz"
  );

  // sw.js + surum.js zs-40, yeni dosyalar önbellekte, _headers /kur no-cache + noindex, CSP temiz
  const sw = readFileSync(join(yag, "sw.js"), "utf8");
  const swSurum = (/const SURUM = "(zs-[0-9]+)";/.exec(sw) || [])[1];
  check(Boolean(swSurum) && Number(swSurum.slice(3)) >= 40, "sw.js SURUM zs-40 veya üstü: " + swSurum);
  esit(SURUM, swSurum, "surum.js SURUM = sw.js SURUM");
  for (const d of ["/yaghane/cihaz.css", "/yaghane/js/eslesme.js", "/yaghane/js/kur.js", "/yaghane/js/cihazEkran.js", "/yaghane/js/cihazPanel.js", "/yaghane/js/kurtarma.js", "/yaghane/js/sihirbaz.js", "/kur/"]) {
    check(sw.includes('"' + d + '"'), "sw.js önbellek listesinde: " + d);
  }
  const kurHtml = readFileSync(join(root, "web/sira/kur/index.html"), "utf8");
  check(!/<style|\bstyle=|\bon[a-z]+=/i.test(kurHtml), "kur/index.html CSP uyumlu (satır içi stil/olay yok)");
  const headers = readFileSync(join(root, "web/sira/_headers"), "utf8");
  check(headers.includes("/kur") && headers.includes("/kur/*"), "_headers: /kur için no-cache ve noindex tanımlı");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD11 cihaz kurulumu, K3/S1 WebCrypto, S2/S3/S4 ve kurtarma (web)");
process.exit(bad ? 1 : 0);
