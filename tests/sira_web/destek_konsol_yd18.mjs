// YD18 (D5) — Destek konsolu (/destek/) web testleri:
// sütun etiketleri, talepDurumYazi, yasYazi, kota/en sık kod/talepler bölümleri, CSP uyumu (inline style yok).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const K = await import(pathToFileURL(join(root, "web/sira/destek/destek.js")).href);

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

esit(K.FABRIKA_SUTUNLARI.includes("Açık talep"), true, "fabrika tablosunda Açık talep sütunu var");
esit(K.HATA_SUTUNLARI.includes("Kod"), true, "hata tablosunda Kod (ariza_kodu) sütunu var");
esit(K.talepDurumYazi({ acik_talep: 0, en_kotu_durum: null }), "–", "açık talep yokken tire");
check(K.talepDurumYazi({ acik_talep: 2, en_kotu_durum: "insan_bekliyor" }).includes("İnsan bekliyor"), "insan bekliyor rozeti");
check(K.talepDurumYazi({ acik_talep: 1, en_kotu_durum: "otomatik_cevap" }).includes("Otomatik çözüm"), "otomatik çözüm rozeti");

const T = Date.parse("2026-12-21T10:00:00Z");
esit(K.yasYazi(T - 20 * 1000, T), "az önce", "yaş < 1 dk -> az önce");
esit(K.yasYazi(T - 12 * 60 * 1000, T), "12 dk", "yaş 12 dk");
esit(K.yasYazi(T - 3 * 60 * 60 * 1000, T), "3 sa", "yaş 3 sa");
esit(K.yasYazi(T - 2 * 24 * 60 * 60 * 1000, T), "2 gün", "yaş 2 gün");

const html = readFileSync(join(root, "web/sira/destek/index.html"), "utf8");
const js = readFileSync(join(root, "web/sira/destek/destek.js"), "utf8");
check(html.includes('id="talepler-bolum"') && html.includes('id="kota-bolum"') && html.includes('id="ozet-haplar"'), "index.html yeni D5 bölümlerini taşır");
check(html.includes('id="giris-form"') && html.includes('id="fabrikalar"') && html.includes('id="ayrinti"'), "index.html mevcut YD9 seçicilerini korur");
check(js.includes("yaklaşık") && js.includes("en sık arıza kodları") && js.includes("notTemizle("), "destek.js yaklaşık kota, en sık kodlar ve cevap temizliği içerir");
check(js.includes("/api/destek/talepler") && js.includes("/api/destek/talep/"), "destek.js yeni konsol uçlarını çağırır");
check(!js.includes(".style.") && !html.includes("style="), "CSP uyumu: inline style veya .style. yok");

console.log((bad ? "FAIL " + bad + "/" : "PASS ") + (n - bad) + "/" + n + " YD18 D5 destek konsolu (web)");
process.exit(bad ? 1 : 0);
