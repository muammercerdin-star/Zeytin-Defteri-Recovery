// YD18 (D6) — Web arıza kodu kataloğu, Cloudflare 1027/1102/1xxx tespiti, 5 dk geri çekilme, kesinti kaydı ve kodlu bildirim.
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const web = join(root, "web/sira/yaghane/js");
const worker = join(root, "cloud/zeytin-sira/src");

const HK = await import(pathToFileURL(join(web, "hataKodlari.js")).href);
const HKWorker = await import(pathToFileURL(join(worker, "hataKodlari.mjs")).href);
const HB = await import(pathToFileURL(join(web, "hataBildir.js")).href);
const O = await import(pathToFileURL(join(web, "ortak.js")).href);
const { Kuyruk } = await import(pathToFileURL(join(web, "kuyruk.js")).href);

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

function sahteDepo() {
  const m = new Map();
  return {
    get length() { return m.size; },
    key(i) { return [...m.keys()][i] || null; },
    getItem(k) { return m.has(k) ? m.get(k) : null; },
    setItem(k, v) { m.set(k, String(v)); },
    removeItem(k) { m.delete(k); },
  };
}

// 1) Katalog eşitliği ve biçim
esit(HK.HATA_KODLARI, HKWorker.HATA_KODLARI, "web kataloğu sunucuyla birebir aynı");
esit(HK.SUNUCU_HATA_ESLEME, HKWorker.SUNUCU_HATA_ESLEME, "web hata eşlemesi sunucuyla birebir aynı");
esit(HK.bildirimMetniKodla("Kilo düzeltmesi cari gerektirir.", { hata: "CARI_DUZELTME_GEREKLI", kod: "V-201" }, "uyari"), "Kilo düzeltmesi cari gerektirir. (V-201)", "uyarı sonuna (V-201) eklenir");
esit(HK.bildirimMetniKodla("Kilo düzeltmesi (V-201)", "V-201", "hata"), "Kilo düzeltmesi (V-201)", "kod iki kez eklenmez");
esit(HK.bildirimMetniKodla("Ayarlar kaydedildi.", "V-101", "bilgilendirme"), "Ayarlar kaydedildi.", "bilgilendirme mesajına kod eklenmez");
esit(HK.bildirimMetniKodla("İnternet yok: işlem uygulanmadı.", null, "hata"), "İnternet yok: işlem uygulanmadı. (B-101)", "ağ hatası metinden B-101 alır");

// 2) Cloudflare 1027 / 1102 / 1xxx HTML sayfalarını tanıma
const HTML_1027 = "<!doctype html><html><title>Error 1027 | Cloudflare</title><body>You have exceeded the free tier daily request limit.</body></html>";
const HTML_1102 = "<!doctype html><html><title>Error 1102</title><body>Worker exceeded resource limits (CPU time limit).</body></html>";
const HTML_1015 = "<!doctype html><html><title>Error 1015 | Cloudflare</title><body>Rate limited.</body></html>";

esit(HK.cloudflareHataKodu(429, HTML_1027), "L-101", "Error 1027 HTML -> L-101");
esit(HK.cloudflareHataKodu(503, HTML_1102), "L-102", "Error 1102 HTML -> L-102");
esit(HK.cloudflareHataKodu(503, HTML_1015), "L-301", "Error 1015 HTML -> L-301");
esit(HK.cloudflareHataKodu(500, "<html><body>Normal hata</body></html>"), null, "Cloudflare olmayan HTML null");

// 3) ortak.js api(): 1027 ve 1102 sayfalarında L-kodu, 5 dk geri çekilme, bağlantı dönünce kesinti hata kaydı
{
  const eskiFetch = globalThis.fetch;
  const gidenHatalar = [];
  let senaryo = "1027";
  HB.hataDurumunuSifirla();
  O.kesintiSifirla();
  globalThis.fetch = async (yol, init) => {
    if (String(yol) === "/api/yaghane/hata") {
      gidenHatalar.push(JSON.parse(init.body));
      return { ok: true, status: 204, text: async () => "" };
    }
    if (senaryo === "1027") {
      return { ok: false, status: 429, text: async () => HTML_1027 };
    }
    if (senaryo === "1102") {
      return { ok: false, status: 503, text: async () => HTML_1102 };
    }
    return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true }) };
  };

  try {
    const r1 = await O.api("/api/yaghane/sira/1/baslat", "POST", { op_id: "op-12345678" });
    esit(r1.status, 429, "1027 HTTP 429 korunur");
    esit(r1.body.kod, "L-101", "1027 api() cevabında kod=L-101");
    check(
      r1.body.mesaj.includes("Sunucu geçici olarak kullanılamıyor (L-101)") &&
        r1.body.mesaj.includes("Kayıtlarınız bu cihazda tutuluyor"),
      "1027 kâtip mesajı doğru: " + r1.body.mesaj
    );
    const kd = O.kesintiDurumu();
    check(kd.aktif && kd.kod === "L-101", "1027 sonrası kesinti durumu aktif");
    check(O.kesintiBeklemedeMi(kd.baslangic + 60 * 1000), "1 dk sonra hâlâ 5 dk beklemede");
    check(!O.kesintiBeklemedeMi(kd.baslangic + 5 * 60 * 1000 + 1), "5 dk dolunca yeniden denenebilir");

    // Bağlantı geri geldiğinde kesinti başlangıç-bitiş kaydı hata_kaydi'na gider
    senaryo = "ok";
    const rOk = await O.api("/api/saglik", "GET");
    esit(rOk.status, 200, "bağlantı geri geldi");
    check(!O.kesintiDurumu().aktif, "bağlantı dönünce kesinti kapandı");
    const kesintiKaydi = gidenHatalar.find((h) => h.ariza_kodu === "L-101" && /kesinti L-101 \d{2}:\d{2}-\d{2}:\d{2}/.test(h.mesaj));
    check(Boolean(kesintiKaydi), "bağlantı dönünce kesinti başlangıç-bitiş saati hata kaydına yazıldı: " + JSON.stringify(gidenHatalar));

    // Error 1102 testi
    O.kesintiSifirla();
    senaryo = "1102";
    const r2 = await O.api("/api/yaghane/sira/2/baslat", "POST", { op_id: "op-22345678" });
    esit(r2.body.kod, "L-102", "1102 api() cevabında kod=L-102");
    check(O.kesintiDurumu().aktif && O.kesintiDurumu().kod === "L-102", "1102 kesinti durumu aktif");

    // Çevrimdışı kuyruk L-101'de kaydı korur, silmez
    const k = new Kuyruk(sahteDepo());
    k.ekle({ tur: "baslat", id: 9, yol: "/api/yaghane/sira/9/baslat", govde: { op_id: "op-kuyruk-99" }, ozet: "Başlat · 9" });
    const ks = await k.gonderHepsi(async () => ({ status: 429, body: HK.cloudflareCevapGovdesi("L-101") }));
    esit(ks.durdu, "sunucu", "L-101'de kuyruk sunucu sebebiyle durur");
    esit(k.sayi(), 1, "L-101'de kayıt kuyrukta korunur (silinmez)");
    check(String(ks.kesintiMesaj || "").includes("L-101"), "L-101 kesinti mesajı döner");

    // 4xx kalıcı ret mesajında arıza kodu parantez içinde
    const ks409 = await k.gonderHepsi(async () => ({
      status: 409,
      body: { hata: "CARI_DUZELTME_GEREKLI", kod: "V-201", mesaj: "Cari düzeltme gerekli." },
    }));
    esit(k.sayi(), 0, "409 kalıcı ret kuyruktan düşer");
    check(ks409.mesajlar[0].endsWith("(V-201)"), "kuyruk 409 mesajı sonunda (V-201) var: " + ks409.mesajlar[0]);

    // sonHatalar() en çok 10 hata tutar ve kod taşır
    check(HB.sonHatalar().length > 0 && HB.sonHatalar().length <= 10, "sonHatalar halka tamponu çalışır");
  } finally {
    globalThis.fetch = eskiFetch;
    O.kesintiSifirla();
    HB.hataDurumunuSifirla();
  }
}

console.log((bad ? "FAIL " + bad + "/" : "PASS ") + (n - bad) + "/" + n + " YD18 D6 arıza kodları ve Cloudflare L-kodları (web)");
process.exit(bad ? 1 : 0);
