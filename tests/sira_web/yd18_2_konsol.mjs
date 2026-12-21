// YD18.2 (A) — Destek merkezi (/destek/) telefon ve geniş ekran düzen testleri:
// 1100 px ve 760 px kırılma noktaları, dar ekranda bölüm sırası, fabrika ve hata kartı sınıfları,
// tabloların yatay kaydırma kabı, harf harf kırılmayı önleyen kurallar, 44 px düğme yüksekliği,
// fabrikaDurumRozeti ve talepleriSirala saf fonksiyonları.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const K = await import(pathToFileURL(join(root, "web/sira/destek/destek.js")).href);
const stil = readFileSync(join(root, "web/sira/stil.css"), "utf8");
const js = readFileSync(join(root, "web/sira/destek/destek.js"), "utf8");
const html = readFileSync(join(root, "web/sira/destek/index.html"), "utf8");
const konsolCss = stil.slice(stil.indexOf("/* YD9.1-C"));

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

// ===================================================================== 1) Saf yardımcılar (durum rozeti & talep sırası)
{
  esit(K.fabrikaDurumRozeti({ en_kotu_durum: "insan_bekliyor", hata_24s: 0 }), { sinif: "insan_bekliyor", metin: "▲ İnsan bekliyor" }, "en kötü durum: insan bekliyor");
  esit(K.fabrikaDurumRozeti({ en_kotu_durum: "otomatik_cevap", hata_24s: 0 }), { sinif: "otomatik_cevap", metin: "■ Otomatik çözüm" }, "en kötü durum: otomatik çözüm");
  esit(K.fabrikaDurumRozeti({ en_kotu_durum: null, hata_24s: 3 }), { sinif: "uyari", metin: "■ Dikkat" }, "en kötü durum: son 24 sa hata varsa dikkat");
  esit(K.fabrikaDurumRozeti({ en_kotu_durum: null, hata_24s: 0, sms: { durdu: 1 } }), { sinif: "uyari", metin: "■ Dikkat" }, "en kötü durum: SMS durduysa dikkat");
  esit(K.fabrikaDurumRozeti({ en_kotu_durum: null, hata_24s: 0, sms: { durdu: 0 } }), { sinif: "saglikli", metin: "● Sağlıklı" }, "en kötü durum: sağlıklı");

  const sirali = K.talepleriSirala([
    { id: 1, durum: "cozuldu", guncelleme: 500 },
    { id: 2, durum: "otomatik_cevap", guncelleme: 400 },
    { id: 3, durum: "insan_bekliyor", guncelleme: 100 },
    { id: 4, durum: "insan_bekliyor", guncelleme: 300 },
    { id: 5, durum: "kapandi", guncelleme: 900 },
  ]);
  esit(sirali.map((x) => x.id), [4, 3, 2, 1, 5], "taleplerde insan_bekliyor en üstte, sonra otomatik, çözüldü, kapandı");
}

// ===================================================================== 2) Kırılma noktaları (1100 px ve 760 px) ve tek sütun sırası
{
  const blok1099 = konsolCss.slice(konsolCss.indexOf("@media (max-width: 1099px)"), konsolCss.indexOf("@media (max-width: 760px)"));
  const blok760 = konsolCss.slice(konsolCss.indexOf("@media (max-width: 760px)"));
  check(konsolCss.includes(".destek-konsol .konsol-izgara { display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr);"), "1100 px ve üstü iki sütunlu ızgara");
  check(blok1099.includes("grid-template-columns: minmax(0, 1fr);"), "1100 px altında tek sütun");
  check(
    blok1099.includes(".destek-konsol .konsol-sol { display: flex; flex-direction: column; }") &&
      blok1099.includes(".destek-konsol #talepler-bolum { order: 1; }") &&
      blok1099.includes(".destek-konsol #liste { order: 2; }") &&
      blok1099.includes(".destek-konsol #kota-bolum { order: 3; }"),
    "1100 px altında sıra: üst rozetler → talepler → fabrika sağlığı → kota → ayrıntı"
  );
  check(html.indexOf('id="ozet-haplar"') < html.indexOf('id="konsol-govde"'), "üst özet rozetleri gövdeden önce");
  check(html.indexOf('class="konsol-sol"') < html.indexOf('class="konsol-sag"'), "seçili ayrıntı (konsol-sag) en altta");
  check(blok760.includes(".destek-konsol { overflow-x: hidden; }"), "760 px altında sayfada yatay kaydırma yok");
}

// ===================================================================== 3) 760 px fabrika ve hata kart görünümü sınıfları
{
  const blok760 = konsolCss.slice(konsolCss.indexOf("@media (max-width: 760px)"));
  check(js.includes('el("tr", "konsol-fabrika-kart")') && js.includes("fabrikaDurumRozeti(y)"), "destek.js fabrika kartı sınıfını ve durum rozetini yazar");
  check(js.includes('el("tr", "konsol-hata-kart")') && js.includes('el("span", "konsol-kod-rozet", kodMetni)'), "destek.js hata kartı sınıfını ve kod rozetini yazar");
  check(js.includes('el("tr", "konsol-kota-kart")'), "destek.js 7 günlük kota satırlarına kart sınıfı verir");
  check(blok760.includes(".destek-konsol .konsol-fabrika-kart { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));"), "760 px altında fabrika kartı iki sütunlu ızgara");
  check(blok760.includes(".destek-konsol .konsol-fabrika-kart td.konsol-fabrika-baslik { grid-column: 1 / -1;"), "fabrika kartı üst satırda tam genişlik ad ve durum rozeti");
  check(blok760.includes(".destek-konsol .konsol-fabrika-kart .konsol-kart-rozet { display: inline-flex; }"), "fabrika kartı durum rozeti dar ekranda görünür");
  check(blok760.includes(".destek-konsol .konsol-fabrika-kart td.eylem { grid-column: 1 / -1;"), "fabrika kartı Ayrıntı düğmesi tam satır");
  check(
    blok760.includes(".destek-konsol .konsol-hata-kart { display: flex; flex-wrap: wrap;") &&
      blok760.includes(".destek-konsol .konsol-hata-kart td.hata-kod { order: 1;") &&
      blok760.includes(".destek-konsol .konsol-hata-kart td.hata-mesaj { order: 2;") &&
      blok760.includes(".destek-konsol .konsol-hata-kart td.hata-meta { order: 3;"),
    "760 px altında hata kartı: üstte kod rozeti + mesaj, altta küçük gri satırda meta"
  );
}

// ===================================================================== 4) Kaydırma kabı, harf kırılması önlemi, 44 px düğmeler, tam genişlik cevap
{
  const genisCss = konsolCss.slice(0, konsolCss.indexOf("@media"));
  check(genisCss.includes(".destek-konsol .konsol-tablo-kutu { width: 100%; max-width: 100%; overflow-x: auto;"), "geniş ekranda tablolar yatay kaydırma kabı içinde");
  check((js.match(/kap\.append\(tabloKabi\(tablo\)\);/g) || []).length === 3, "fabrika, hata kayıtları ve kota tablolarının üçü de tabloKabi içinde");
  check(genisCss.includes(".destek-konsol .konsol-tablo th { white-space: nowrap; word-break: keep-all; overflow-wrap: normal;"), "tablo başlıkları harf harf kırılmaz");
  check(genisCss.includes(".destek-konsol .konsol-tablo td {") && genisCss.includes("word-break: normal; overflow-wrap: break-word;"), "tablo değerleri harf harf kırılmaz");
  check(!genisCss.includes(".destek-konsol main { max-width: 1400px; overflow-wrap: anywhere;"), "main genelinde harf kıran overflow-wrap: anywhere kaldırıldı");
  check(genisCss.includes("min-width: 120px;") && genisCss.includes("min-width: 170px;") && genisCss.includes("min-width: 220px;"), "tablo sütunlarının en az genişlikleri tanımlı");
  check(genisCss.includes(".destek-konsol button, .destek-konsol button.kucuk { min-height: 44px; }"), "bütün konsol düğmeleri en az 44 px yüksek");
  check(genisCss.includes(".destek-konsol .konsol-cevap-form { width: 100%;") && genisCss.includes(".destek-konsol .konsol-cevap-form textarea { width: 100%; max-width: 100%;"), "talep ayrıntısı ve Cevap yaz alanı tam genişlik");
  check(!js.includes(".style.") && !html.includes("style="), "CSP uyumu: inline style yok");
}

console.log((bad ? "FAIL " + bad + "/" : "PASS ") + (n - bad) + "/" + n + " YD18.2 (A) destek merkezi mobil düzeni (web)");
process.exit(bad ? 1 : 0);
