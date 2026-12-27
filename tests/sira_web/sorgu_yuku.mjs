// YD18.1 (S1) — Web /gun ETag / 304 önbelleği, istemci zaman/tahmin hesabı ve zs-57 testleri.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const GO = await import(pathToFileURL(join(root, "web/sira/yaghane/js/gunOnbellek.js")).href);
const SR = await import(pathToFileURL(join(root, "web/sira/yaghane/js/surum.js")).href);
const TAH = await import(pathToFileURL(join(root, "cloud/zeytin-sira/src/tahmin.mjs")).href);
const ZAM = await import(pathToFileURL(join(root, "cloud/zeytin-sira/src/zaman.mjs")).href);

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

// ===================================================================== 1) İstemci tahmin hesabı == sunucu tahmin.mjs
{
  const T0 = Date.parse("2026-12-21T09:00:00Z"); // 12:00 TR
  const ornekSatirlar = [
    { id: 1, durum: "isleniyor", konum: 1, kg: 1200, baslama: T0 - 20 * 60000, durak_ms: 5 * 60000, bitis: null },
    { id: 2, durum: "sirada", konum: 2, kg: 1800, baslama: null, durak_ms: 0, bitis: null },
    { id: 3, durum: "sirada", konum: 3, kg: 24000, baslama: null, durak_ms: 0, bitis: null }, // ertesi güne taşar
    { id: 4, durum: "bitti", konum: 0, kg: 500, baslama: T0 - 90 * 60000, durak_ms: 0, bitis: T0 - 30 * 60000 },
  ];
  for (const [ad, simdi, duraklama] of [
    ["normal 12:15 TR", T0 + 15 * 60000, null],
    ["ilerleyen 13:05 TR", T0 + 65 * 60000, null],
    ["duraklatılmış", T0 + 25 * 60000, T0 + 10 * 60000],
  ]) {
    const ham = {
      gun: ZAM.yaghaneGunu(simdi, "05:00"),
      simdi: T0,
      saat: "12:00",
      ayar: { kapasite_kg_saat: 1200, gun_baslangic: "05:00", duraklama },
      ozet: { bekleyen: 2, bekleyen_kg: 25800, islenen_kg: 500, yag_kg: 100, biter: null },
      sira: ornekSatirlar,
    };
    const guncel = GO.gunZamanGuncelle(ham, simdi);
    const st = TAH.tahminEt(ornekSatirlar, 1200, simdi);
    esit(guncel.simdi, simdi, ad + " simdi");
    esit(guncel.saat, ZAM.saatDakika(simdi), ad + " saat");
    const beklenenBiter = duraklama ? null : TAH.gosterilenGun(st.kuyrukSonu, simdi);
    esit(guncel.ozet.biter, beklenenBiter, ad + " biter == sunucu");
    for (const s of guncel.sira) {
      let beklenenTah = null;
      if (!duraklama && s.durum === "sirada") {
        beklenenTah = TAH.gosterilenGun(st.byId[s.id].baslangic, simdi);
      } else if (!duraklama && s.durum === "isleniyor") {
        beklenenTah = TAH.gosterilenGun(st.byId[s.id].bitis, simdi);
      }
      esit(s.tahmini, beklenenTah, ad + " satir " + s.id + " tahmini == sunucu");
    }
  }
}

// ===================================================================== 2) 5 dk güvenlik ağı ve atlama kuralları
{
  const T = Date.parse("2026-12-21T09:00:00Z"); // 12:00 TR
  const baz = {
    gun: "2026-12-21",
    simdi: T,
    saat: "12:00",
    ayar: { kapasite_kg_saat: 1200, gun_baslangic: "05:00", duraklama: null },
    ozet: { biter: null },
    sira: [],
    destek_ekrani: { acik: false },
    bekleyen_davetler: [],
  };
  GO.gunOnbellekTemizle();
  esit(GO.gunIfNoneMatch(T), null, "boş önbellekte If-None-Match null");
  GO.gunOnbellekKaydet('W/"v5-2026-12-21-ofis.p0.d0.c0.n0-zs-57"', baz, T);
  esit(GO.gunIfNoneMatch(T + 60 * 1000), 'W/"v5-2026-12-21-ofis.p0.d0.c0.n0-zs-57"', "1 dk sonra ETag döner");
  esit(GO.gunIfNoneMatch(T + GO.GUVENLIK_AGI_MS - 1000), 'W/"v5-2026-12-21-ofis.p0.d0.c0.n0-zs-57"', "4:59'da ETag döner");
  esit(GO.gunIfNoneMatch(T + GO.GUVENLIK_AGI_MS), null, "5:00 güvenlik ağında tam /gun için null");

  // Destek oturumu veya açık destek penceresi 304 atlar
  GO.gunOnbellekKaydet('W/"v5-d"', { ...baz, destek: true }, T);
  esit(GO.gunIfNoneMatch(T + 5000), null, "destek oturumunda 304 atlanır");
  GO.gunOnbellekKaydet('W/"v5-de"', { ...baz, destek_ekrani: { acik: true } }, T);
  esit(GO.gunIfNoneMatch(T + 5000), null, "destek_ekrani.acik iken 304 atlanır");

  // Süresi dolan bekleyen davet 304 atlar
  GO.gunOnbellekKaydet('W/"v5-dv"', { ...baz, bekleyen_davetler: [{ id: 1, bitis: T + 30000 }] }, T);
  esit(GO.gunIfNoneMatch(T + 10000), 'W/"v5-dv"', "davet süresi dolmadan ETag gider");
  esit(GO.gunIfNoneMatch(T + 31000), null, "davet süresi dolunca tam /gun alınır");

  // Gün dönümünde (04:59 → 05:01 TR) yerel olarak 304 atlanır
  const T0459 = Date.parse("2026-12-21T01:59:00Z"); // 04:59 TR -> gun = 2026-12-20
  const T0501 = Date.parse("2026-12-21T02:01:00Z"); // 05:01 TR -> gun = 2026-12-21
  GO.gunOnbellekKaydet('W/"v5-g"', { ...baz, gun: "2026-12-20" }, T0459);
  esit(GO.gunIfNoneMatch(T0459 + 30000), 'W/"v5-g"', "04:59:30 TR aynı gün -> ETag");
  esit(GO.gunIfNoneMatch(T0501), null, "05:01 TR gün dönümü -> tam /gun");

  // 304 uygula
  GO.gunOnbellekKaydet('W/"v5-u"', baz, T);
  const taze = GO.gunOtuzDortUygula('W/"v5-u"', T + 120000);
  esit(taze.simdi, T + 120000, "304 sonrası simdi güncellenir");
  esit(taze.saat, "12:02", "304 sonrası saat güncellenir");
  GO.gunOnbellekTemizle();
}

// ===================================================================== 3) ortak.js api() 304 tümleşik testi
{
  const gidenBasliklar = [];
  let cagri = 0;
  const T = Date.now();
  globalThis.window = {
    location: { pathname: "/yaghane/ofis.html", href: "https://sira.zeytindefteri.tr/yaghane/ofis.html" },
    addEventListener: () => {},
    setInterval: () => 0,
    clearInterval: () => {},
    localStorage: { length: 0, key: () => null, getItem: () => null, setItem: () => {}, removeItem: () => {} },
    sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  };
  globalThis.document = {
    addEventListener: () => {},
    documentElement: { classList: { contains: () => false, add: () => {}, remove: () => {}, toggle: () => {} }, dataset: {} },
    querySelector: () => null,
    getElementById: () => null,
  };
  globalThis.fetch = async (url, init) => {
    cagri++;
    gidenBasliklar.push({ url, headers: { ...(init && init.headers) } });
    if (cagri === 1) {
      const govde = {
        gun: ZAM.yaghaneGunu(T, "05:00"),
        simdi: T,
        saat: ZAM.saatDakika(T),
        yaghane: { ad: "Test", kisa_ad: "test" },
        ayar: { kapasite_kg_saat: 1200, gun_baslangic: "05:00", duraklama: null },
        ozet: { biter: null },
        sira: [],
      };
      return {
        ok: true,
        status: 200,
        headers: new Headers({ ETag: 'W/"v9-test"', "X-Sunucu-Zaman": String(T) }),
        text: async () => JSON.stringify(govde),
      };
    }
    if (cagri === 2) {
      return {
        ok: false,
        status: 304,
        headers: new Headers({ ETag: 'W/"v9-test"', "X-Sunucu-Zaman": String(T + 60000) }),
        text: async () => "",
      };
    }
    return { ok: false, status: 401, headers: new Headers(), text: async () => '{"hata":"OTURUM_YOK"}' };
  };
  const ORTAK = await import(pathToFileURL(join(root, "web/sira/yaghane/js/ortak.js")).href);
  GO.gunOnbellekTemizle();
  const r1 = await ORTAK.api("/api/yaghane/gun");
  esit(r1.status, 200, "1. /gun 200");
  check(!gidenBasliklar[0].headers["If-None-Match"], "1. /gun If-None-Match göndermez");
  const r2 = await ORTAK.api("/api/yaghane/gun");
  esit(gidenBasliklar[1].headers["If-None-Match"], 'W/"v9-test"', "2. /gun If-None-Match gönderir");
  esit(r2.status, 200, "304 istemciye 200 + tazelenmiş gövde olarak döner");
  esit(r2.degismedi, true, "304 degismedi=true bayrağı");
  esit(r2.body.simdi, T + 60000, "304 gövdede sunucu zamanı güncellendi");
  const r3 = await ORTAK.api("/api/yaghane/gun");
  esit(r3.status, 401, "401 yanıtı");
  esit(GO.gunOnbellekDurumu().dolu, false, "401 sonrası önbellek temizlenir");
}

// ===================================================================== 4) Sürüm ve önbellek listesi (zs-58)
{
  const sw = readFileSync(join(root, "web/sira/yaghane/sw.js"), "utf8");
  esit(SR.SURUM, "zs-105", "surum.js = zs-105");
  check(sw.includes('const SURUM = "zs-105";'), "sw.js = zs-105");
  check(sw.includes('"/yaghane/js/gunOnbellek.js"'), "sw.js DOSYALAR içinde gunOnbellek.js var");
}

console.log((bad ? "FAIL " + bad + "/" : "PASS ") + (n - bad) + "/" + n + " YD18.1 sorgu yükü ve 304 (web)");
process.exit(bad ? 1 : 0);
