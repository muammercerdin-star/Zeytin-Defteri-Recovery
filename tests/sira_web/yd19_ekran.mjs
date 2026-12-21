// YD19 (Ç4) — Kâtip ekranı (web):
// - Üst satır "Çevrimdışı · son veri 08:12 · 3 kayıt bekliyor"; internet varken kuyruk boşsa satır yok.
// - Çakışan kayıt düğmeleri: Yeniden gönder / Onayla ve gönder (B-106) / Bugünün kasasına yaz (V-204) / Düzelt / Sil.
// - Sil iki dokunuş; yeniden gönderme kayıt anını korur, para kaydında op_id değişmez.
// - T6 sayfa notları (B-104); "İnternet yok" çözüm kartı gerçeğe göre; T1: çıkış/anahtar kaldırma/yenileme engeli.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const js = join(root, "web/sira/yaghane/js");
const E = await import(pathToFileURL(join(js, "cevrimdisiEkran.js")).href);
const CK = await import(pathToFileURL(join(js, "cevrimdisiKuyruk.js")).href);
const CP = await import(pathToFileURL(join(js, "cevrimdisiPara.js")).href);
const COZ = await import(pathToFileURL(join(js, "cozumKartlari.js")).href);
const HK = await import(pathToFileURL(join(js, "hataKodlari.js")).href);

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
function sahteDepo() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    key: (i) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
  };
}
const saatAni = (s, d) => new Date(2026, 11, 22, s, d).getTime();
const VERI = { gun: "2026-12-22", ben: { rol: "ofis" }, ayar: { anahtar_izi: "IZ_A" } };

// ===================================================================== 1) Üst satır
esit(E.ustSatirMetni({ cevrimdisi: true, sonVeri: saatAni(8, 12), bekleyen: 3, cakisan: 0 }), "Çevrimdışı · son veri 08:12 · 3 kayıt bekliyor", "çevrimdışı satırı (iş emrindeki biçim)");
esit(E.ustSatirMetni({ cevrimdisi: true, sonVeri: saatAni(8, 12), bekleyen: 0, cakisan: 2 }), "Çevrimdışı · son veri 08:12 · 0 kayıt bekliyor · 2 çakışan kayıt", "çakışan sayısı eklenir");
esit(E.ustSatirMetni({ cevrimdisi: false, sonVeri: saatAni(9, 0), bekleyen: 0, cakisan: 0 }), "", "internet varken ve kuyruk boşken satır yok (ekran değişmez)");
esit(E.ustSatirMetni({ cevrimdisi: false, sonVeri: saatAni(9, 0), bekleyen: 2, cakisan: 0 }), "Çevrimiçi · 2 kayıt bekliyor", "internet geldi, kayıtlar gidiyor");

// ===================================================================== 2) Çakışan eylemleri ve kodları
const cEski = { islem: { tur: "yeni", ozet: "Yeni müşteri", gecici: "G-K7-3", govde: { op_id: "op-y" } }, hata: "CEVRIMDISI_ESKI", mesaj: "48 saat" };
const cKapali = { islem: { tur: "para", yol: "/api/yaghane/kasa", ozet: "Masraf", govde: { op_id: "op-m" } }, hata: "GUN_KAPANDI" };
const cTeslim = { islem: { tur: "teslim", id: 41, yol: "/api/yaghane/sira/41/teslim", ozet: "Teslim · sıra 9", govde: { op_id: "op-t" } }, hata: "DURUM_DEGISTI" };
const cTah = { islem: { tur: "para", yol: "/api/yaghane/cari", ozet: "Tahsilat · üretici no 12", govde: { op_id: "op-c", uretici_id: 12 } }, hata: "CAKISMA" };
esit(E.cakisanEylemleri(cEski).map((x) => x.eylem), ["onayla", "duzelt", "sil"], "48 saati geçen: Onayla ve gönder");
esit(E.cakisanEylemleri(cKapali).map((x) => x.etiket), ["Bugünün kasasına yaz", "Düzelt", "Sil"], "kapanmış gün: Bugünün kasasına yaz");
esit(E.cakisanEylemleri(cTeslim).map((x) => x.etiket), ["Yeniden gönder", "Düzelt", "Sil"], "teslim çakışması: Yeniden gönder / Düzelt / Sil");
esit([E.duzeltAdresi(cTeslim), E.duzeltAdresi(cTah), E.duzeltAdresi(cKapali), E.duzeltAdresi(cEski)], ["#teslim/41", "#uretici/12", "#kasa", "#sira"], "Düzelt adresleri");
esit([E.cakisanKodu(cEski), E.cakisanKodu(cKapali)], ["B-106", "V-204"], "çakışan kodları katalogdan");
for (const kod of ["B-104", "B-105", "B-106", "V-204"]) {
  check(HK.HATA_KODLARI.some((h) => h.kod === kod), "katalogda " + kod);
}
esit(E.bekleyenSatirMetni({ zaman: saatAni(8, 15), ozet: "Yeni müşteri", gecici: "G-K7-3", iz: "IZ_ESKI" }, "IZ_A"), "08:15 · Yeni müşteri · G-K7-3 · eski anahtarla yazıldı (A-102)", "bekleyen satırı: geçici no ve eski anahtar");

// ===================================================================== 3) Eylemler (DOM'suz)
{
  const d = sahteDepo();
  const mesajlar = [];
  let gonderSayisi = 0;
  E.cevrimdisiEkranBagla(d, { mesaj: (m) => mesajlar.push(m), gonder: async () => gonderSayisi++, yenile: async () => {} });
  const k = CK.cihazKuyrugu(d);
  CP.paraKuyruga(d, VERI, { tur: "para", yol: "/api/yaghane/kasa", govde: { op_id: "op-m1", kaynak: "MASRAF", veri_sifreli: "1.X" }, ozet: "Masraf", zaman: saatAni(7, 0) });
  await k.gonderHepsi(async () => ({ status: 409, body: { hata: "GUN_KAPANDI", gun: "2026-12-21", mesaj: "kapalı" } }), { simdi: () => saatAni(9, 0) });
  const c = k.cakisanlar()[0];
  esit(await E.cakisanEylem(k, c, "sil"), "sil-onay", "Sil ilk dokunuş yalnız onay ister");
  esit(k.cakisanlar().length, 1, "ilk dokunuşta silinmedi");
  esit(await E.cakisanEylem(k, c, "bugune"), "gonder", "Bugünün kasasına yaz");
  esit(gonderSayisi, 1, "gönderim tetiklendi");
  const q = k.liste()[0];
  esit([q.govde.op_id, q.bugune, q.zaman], ["op-m1", true, saatAni(7, 0)], "aynı op, bugune işaretli, kayıt anı korundu");
  // Sil iki dokunuş
  await k.gonderHepsi(async () => ({ status: 409, body: { hata: "CAKISMA", mesaj: "çakıştı" } }), { simdi: () => saatAni(9, 1) });
  const c2 = k.cakisanlar()[0];
  await E.cakisanEylem(k, c2, "sil");
  esit(await E.cakisanEylem(k, c2, "sil"), "sil", "ikinci dokunuşta silindi");
  esit(k.cakisanlar().length, 0, "çakışan listesi boş");
  check(mesajlar.some((m) => /Çakışan kayıt silindi: Masraf/.test(m)), "silme kâtibe yazıldı");
  E.cevrimdisiEkranSifirla();
  E.cevrimdisiEkranGuncelle(); // DOM yokken sessiz
  check(true, "DOM yokken güncelleme hata vermez");
}

// ===================================================================== 4) T6 sayfa notları
for (const sayfa of ["gunsonu", "rapor", "anahtar", "kullanicilar", "ayarlar"]) {
  check(/\(B-104\)$/.test(E.cevrimdisiSayfaNotu(sayfa)), "B-104 notu: " + sayfa);
}
for (const sayfa of ["ozet", "kantar", "yeni", "sira", "teslim", "bitenler", "kasa", "masraflar", "ureticiler", "cari"]) {
  esit(E.cevrimdisiSayfaNotu(sayfa), "", "çevrimdışı çalışan sayfa notsuz: " + sayfa);
}

// ===================================================================== 5) Çözüm kartı ve kaynak denetimleri
{
  const kart = COZ.cozumKartiSec("internet");
  const metin = kart.ozet + " " + kart.adimlar.join(" ");
  check(!/Hat çevrimdışı çalışır; yeni kayıt ve işlemler bu cihazda sıraya alınır/.test(metin), "eski (soğuk açılışta yanlış) cümle kalktı");
  check(/en az bir kez internetle açıldıysa/.test(metin) && /B-104/.test(metin) && /B-105/.test(metin) && /Çakışan kayıtlar/.test(metin) && /G-K7-3/.test(metin), "yeni kart: ön koşul, yapılamayanlar, 24 saat, çakışanlar, geçici numara");
  check(kart.adimlar.length >= 2 && kart.adimlar.length <= 4, "kart 2-4 adım");
  const ofis = readFileSync(join(js, "ofis.js"), "utf8");
  const panel = readFileSync(join(js, "panel.js"), "utf8");
  const sw = readFileSync(join(root, "web/sira/yaghane/sw.js"), "utf8");
  const css = readFileSync(join(root, "web/sira/yaghane/cihaz.css"), "utf8");
  check(/const kuyrukEngeli = kuyrukSilinirMetni\(\);\s*if \(kuyrukEngeli\) \{\s*cikisOnaySifirla\(\);/.test(ofis), "bekleyen kayıt varken çıkış yok (çıkış zs_ kayıtlarını siler)");
  check((ofis.match(/kuyrukSilinirMetni\(\)/g) || []).length >= 4, "anahtar kaldırma ve yenileme de engellenir");
  check(/cevrimdisiEkranKur\(d, \{/.test(ofis) && /cevrimdisiEkranGuncelle\(\);\n\}/.test(ofis), "satır kurulur ve tazelikte güncellenir");
  check(/sayfaNotuYaz\(\);/.test(panel) && /cevrimdisiSayfaNotu\(panel\.sayfa\)/.test(panel), "panel sayfa notu");
  check(sw.includes('"/yaghane/js/cevrimdisiEkran.js"'), "sw listesinde cevrimdisiEkran.js");
  check(/\.cevrimdisi-satir \{[^}]*min-height: 44px/.test(css), "satır büyük dokunma alanı");
}

if (bad) {
  console.log("FAIL " + (n - bad) + "/" + n + " YD19 kâtip ekranı (web)");
  process.exit(1);
}
console.log("PASS " + n + "/" + n + " YD19 kâtip ekranı (web)");
