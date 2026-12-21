// YD18 (D1) — "Yardım ve destek" paneli (durum kartları, kantar/ekran/SMS/sürüm kodları, teşhis paketi,
// kapalıyken 0 istek / açıkken 30 sn yoklama, göçsüz davranış, destek oturumu engeli, şekil+renk ayrımı).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const web = join(root, "web/sira/yaghane/js");

const YH = await import(pathToFileURL(join(web, "yardimHesap.js")).href);
const CE = await import(pathToFileURL(join(web, "cihazEkran.js")).href);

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

const T = Date.parse("2026-12-21T06:42:00Z"); // 09:42 Türkiye

// 1) Sağlıklı sistem durumu: 6 kart, 0 uyarı, yeşil daire
{
  const kartlar = YH.sistemDurumKartlari({
    veri: {
      web_surum: "zs-56",
      ayar: { kantar_acik: true },
      sira: [{ id: 1, brut_kg: 1200, gelis: T - 10 * 60 * 1000 }],
      sms: { acik: true, durdu: false, saglayici_hazir: true, bekleyen: 0 },
    },
    surum: "zs-56",
    sonOkumaMs: T - 2000,
    rttMs: 900,
    bayat: false,
    kesinti: { aktif: false },
    kuyrukSayisi: 0,
    kantarDurum: { bagli: false, durum: "kapali" },
    ekranlar: [{ sayfa: "tv", surum: "zs-56", son_zaman: T - 12000 }],
    simdi: T,
  });
  esit(kartlar.length, 6, "tam 6 durum kartı üretilir");
  check(kartlar.every((k) => k.durum === "tamam" && k.sekil === "daire" && k.kod === null), "sağlıklı durumda tüm kartlar tamam + daire + kodsuz");
  check(kartlar.find((k) => k.id === "kantar").alt.includes("Son tartım 09:32"), "kantar bağlı değilken bugünkü son tartım saati görünür");
  check(kartlar.find((k) => k.id === "ekranlar").alt.includes("12 sn önce"), "TV/havuz son görülme süresi görünür");
  const oz = YH.genelDurumOzeti(kartlar);
  esit([oz.durum, oz.sekil, oz.uyariSayisi, oz.metin], ["tamam", "daire", 0, "Sistem izleniyor · sorun yok"], "genel özet sağlıklı");
}

// 2) Sorunlu kartlar: renk + farklı şekil (kare/üçgen) + arıza kodları (E-101, B-102, E-102, K-102, M-101, L-101)
{
  const kartlar = YH.sistemDurumKartlari({
    veri: {
      web_surum: "zs-57",
      ayar: { kantar_acik: true },
      sms: { acik: true, durdu: true, saglayici_hazir: true, bekleyen: 3 },
    },
    surum: "zs-56",
    sonOkumaMs: T - 5000,
    bayat: false,
    kesinti: { aktif: true, kod: "L-101" },
    kuyrukSayisi: 4,
    kantarDurum: { bagli: false, durum: "koptu" },
    ekranlar: [{ sayfa: "havuzcu", surum: "zs-55", son_zaman: T - 45 * 60 * 1000 }],
    simdi: T,
  });
  const byId = Object.fromEntries(kartlar.map((k) => [k.id, k]));
  esit([byId.internet.kod, byId.internet.durum, byId.internet.sekil], ["L-101", "kritik", "ucgen"], "internet kesintisi L-101 kritik + üçgen");
  esit([byId.program.kod, byId.program.durum, byId.program.sekil, byId.program.eylem], ["E-101", "uyari", "kare", "yenile"], "eski sürüm E-101 + kare + yenile");
  esit([byId.kuyruk.kod, byId.kuyruk.durum, byId.kuyruk.sekil], ["B-102", "uyari", "kare"], "bekleyen kayıt B-102 + kare");
  esit([byId.ekranlar.kod, byId.ekranlar.durum, byId.ekranlar.sekil], ["E-102", "uyari", "kare"], "sessiz TV/havuz E-102 + kare");
  esit([byId.kantar.kod, byId.kantar.durum, byId.kantar.sekil], ["K-102", "uyari", "kare"], "kantar koptu K-102 + kare");
  esit([byId.sms.kod, byId.sms.durum, byId.sms.sekil], ["M-101", "uyari", "kare"], "SMS durdu M-101 + kare");
  const oz = YH.genelDurumOzeti(kartlar);
  esit([oz.durum, oz.sekil, oz.uyariSayisi, oz.metin], ["kritik", "ucgen", 6, "Sistem izleniyor · 6 uyarı"], "genel özet 6 uyarı");
  esit(YH.seciliArizaKodu("internet", kartlar), "L-101", "internet kategorisinde aktif L-101 seçilir");
  esit(YH.seciliArizaKodu("kantar", kartlar), "K-102", "kantar kategorisinde K-102 seçilir");
  esit(YH.seciliArizaKodu("ekran", kartlar), "E-101", "ekran kategorisinde E-101 seçilir");
}

// 3) SMS sağlayıcı hazır değil -> M-102; kapalı -> kod yok
{
  const k1 = YH.sistemDurumKartlari({
    veri: { sms: { acik: true, durdu: false, saglayici_hazir: false } },
    surum: "zs-56",
    simdi: T,
  });
  esit(k1.find((x) => x.id === "sms").kod, "M-102", "SMS sağlayıcı hazır değil -> M-102");
  const k2 = YH.sistemDurumKartlari({ veri: {}, surum: "zs-56", simdi: T });
  esit([k2.find((x) => x.id === "sms").durum, k2.find((x) => x.id === "sms").kod], ["kapali", null], "SMS kapalı -> kod yok");
}

// 4) Teşhis paketi yalnız beyaz liste alanlarını içerir (kişisel veri yok)
{
  const tp = YH.teshisPaketiKur({
    surum: "zs-56",
    sayfa: "panel",
    gorunum: "yeni",
    rol: "ofis",
    bayat: false,
    kesinti: { aktif: false },
    kuyrukSayisi: 1,
    sonHatalar: [{ imza: "panel|api|hata", kod: "K-102", tur: "api", zaman: T, gizli: "Ahmet" }],
    ua: "Mozilla/5.0 Chrome/131.0.0.0 Safari/537.36",
  });
  esit(Object.keys(tp).sort(), ["baglanti", "gorunum", "kuyruk_sayisi", "rol", "sayfa", "son_hatalar", "surum", "tarayici"], "teşhis paketi yalnız 8 izinli alan");
  esit(tp.tarayici, "Chrome 131", "tarayıcı ailesi sadeleştirilir");
  check(!JSON.stringify(tp).includes("Ahmet"), "teşhis paketine fazladan alan girmez");
}

// 5) Kantar/havuz/dolum kilitli cihazlarında yardım düğmesi yasak listesinde + statik metin denetimleri
{
  check(CE.KANTAR_YASAK_SECICILER.includes("#yardim-destek-dugme"), "YD12.1 S7: kantar cihazında #yardim-destek-dugme yasak");
  check(CE.HAVUZ_DOLUM_YASAK_SECICILER.includes("#yardim-destek-dugme"), "YD12.1 S7: kilitli havuz/dolum cihazında #yardim-destek-dugme yasak");
  const yp = readFileSync(join(web, "yardimPanel.js"), "utf8");
  check(yp.includes("Müşteri adı, telefon ya da tutar yazmayın."), "not üstü gizlilik uyarısı var");
  check(yp.includes("Müşteri isimleri ve tutarlar gönderilmez."), "teşhis gizlilik açıklaması var");
  check(yp.includes("Düzeldi") && yp.includes("Düzelmedi, bizi arayın"), "açık talep sonuç düğmeleri var");
  check(yp.includes("destekModu()"), "destek oturumunda talep açma engeli var");
  check(yp.includes("TALEP_YOKLAMA_MS") && yp.includes("yoklamayiDurdur"), "30 sn yoklama yalnız panel açıkken çalışır");
  const css = readFileSync(join(root, "web/sira/yaghane/yardim.css"), "utf8");
  check(css.includes("470px") && css.includes("100vw"), "panel masaüstünde 470px, telefonda tam ekran");
  const sw = readFileSync(join(root, "web/sira/yaghane/sw.js"), "utf8");
  check(sw.includes("/yaghane/js/yardimPanel.js") && sw.includes("/yaghane/yardim.css"), "sw.js yeni yardım dosyalarını önbelleğe alır");
}

console.log((bad ? "FAIL " + bad + "/" : "PASS ") + (n - bad) + "/" + n + " YD18 D1 Yardım ve destek paneli (web)");
process.exit(bad ? 1 : 0);
