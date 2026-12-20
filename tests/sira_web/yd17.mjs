// YD17 web testleri (pilot öncesi düzeltmeler). Saf hesaplar gerçek modüllerden, ekran bağlantıları kaynak denetimiyle.
// M1: kilo düzeltmesi (sebep, cari farkı, onay metni, üretici kartı, iz kaydı metni, düzenleme formu).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const js = join(root, "web/sira/yaghane/js");
const CR = await import(join(js, "cari.js"));
const IH = await import(join(js, "izHesap.js"));
const A = await import(join(js, "anahtar.js"));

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
const kaynak = (ad) => readFileSync(join(js, ad), "utf8");

// ================================================================ M1) kilo düzeltmesi
{
  // Sebep: hazır seçenekler ve "Diğer"de zorunlu kısa metin.
  esit(CR.SEBEP_SECENEKLERI.map((x) => x[1]), ["Yazım hatası", "Yeniden tartıldı", "Diğer"], "M1: sebep seçenekleri iş emrindeki gibi");
  check(Boolean(CR.sebepNesnesi(5, "", "").hata), "M1: sebep seçilmeden kilo düzeltmesi olmaz");
  check(Boolean(CR.sebepNesnesi(5, "diger", " ").hata), "M1: Diğer'de açıklama zorunlu");
  esit(CR.sebepNesnesi(5, "yazim", "yok sayılır"), { nesne: { sira_id: 5, kod: "yazim" }, yazi: "Yazım hatası" }, "M1: hazır seçenekte metin gönderilmez");
  esit(CR.sebepNesnesi(5, "diger", "  çuval   eksik "), { nesne: { sira_id: 5, kod: "diger", not: "çuval eksik" }, yazi: "Diğer: çuval eksik" }, "M1: Diğer metni temizlenir");

  // Fark hesabı: ödemeli 600 kg × 4 TL.
  const hs = [
    { id: 1, tur: "SIKIM", tutar_kurus: 240000, yon: "B", zaman: 1, kg: 600 },
    { id: 2, tur: "TENEKE", tutar_kurus: 50000, yon: "B", zaman: 2 },
    { id: 3, tur: "TAHSILAT", tutar_kurus: 290000, yon: "A", zaman: 3 },
  ];
  const art = CR.kiloDuzeltmeHesabi(hs, 600, 660);
  esit([art.eskiKurus, art.yeniKurus, art.farkKurus, art.yon], [240000, 264000, 24000, "B"], "M1: 600 → 660 +240 TL (teneke kiloya bağlı değil)");
  esit(CR.kiloDuzeltmeOnayMetni(art), "Ücret 2.400 → 2.640 TL. +240 TL müşterinin carisine borç yazılacak.", "M1: artış onay metni");
  const az = CR.kiloDuzeltmeHesabi(hs, 600, 540);
  esit(CR.kiloDuzeltmeOnayMetni(az), "Ücret 2.400 → 2.160 TL. −240 TL müşterinin carisine alacak yazılacak.", "M1: azalış onay metni");
  const yagla = CR.kiloDuzeltmeHesabi([{ id: 1, tur: "SIKIM", tutar_kurus: 0, yon: "B", zaman: 1, ucret_sekli: "yag" }], 600, 660);
  esit(yagla.farkKurus, 0, "M1: yağla ödenmiş sıkımda TL farkı 0");
  check(/ücret değişmiyor/.test(CR.kiloDuzeltmeOnayMetni(yagla)), "M1: ücret değişmiyorsa onay bunu söyler");
  check(Boolean(CR.kiloDuzeltmeHesabi([{ id: 1, cozulemedi: true, zaman: 1 }], 600, 660).hata), "M1: okunamayan cari satırında hesap yapılmaz");
  // Ters kayıtla düzeltilmiş (geri çevrilmiş) sıkım hesaba girmez.
  const ters = [
    { id: 1, tur: "SIKIM", tutar_kurus: 240000, yon: "B", zaman: 1 },
    { id: 2, tur: "DUZELTME", tutar_kurus: 240000, yon: "A", zaman: 2, ters_id: 1 },
  ];
  esit(CR.kiloDuzeltmeHesabi(ters, 600, 660).farkKurus, 0, "M1: ters kayıtla kapatılmış sıkım ölçeklenmez");

  // Düzeltme satırı içeriği ve kartlara etkisi.
  const satir = CR.kiloDuzeltmeKaydi({ siraNo: 7, eskiKg: 600, yeniKg: 660, farkKurus: 24000, sebep: "Yeniden tartıldı" });
  esit(
    [satir.tur, satir.tutar_kurus, satir.yon, satir.kilo_duzeltme, satir.kg_fark, satir.aciklama],
    ["DUZELTME", 24000, "B", true, 60, "Kilo düzeltmesi · Sıra 7 · 600 → 660 kg"],
    "M1: düzeltme satırı"
  );
  const sonra = [...hs, { id: 4, zaman: 4, ...satir }];
  esit(CR.bakiyeCumlesi(CR.bakiye(sonra).kurus), "240 TL borçlu", "M1: bakiye 240 TL borçlu");
  esit(CR.ureticiOzeti([{ id: 1, tur: "SIKIM", tutar_kurus: 240000, yon: "B", zaman: Date.now(), kg: 600 }, { id: 4, zaman: Date.now(), ...satir }], Date.now()).kg, 660, "M1: üretici kartında kilo 660");
  esit(CR.islemMetni({ id: 4, ...satir }), "Kilo düzeltmesi · Sıra 7 · 600 → 660 kg (sebep: Yeniden tartıldı)", "M1: ekstrede sebep görünür");
  esit(CR.ekstreSuz(CR.ekstre(sonra), "duzeltmeler").map((x) => x.h.id), [4], "M1: Düzeltmeler süzgecinde kilo düzeltmesi var");
  // İkinci düzeltme öncekinin üstüne hesaplanır.
  esit(CR.kiloDuzeltmeHesabi(sonra, 660, 600).farkKurus, -24000, "M1: 660 → 600 geri dönüş −240 TL");

  // Şifreli sebep: anahtar + AAD "olay" / "sebep:<sira_id>"; başka sıranın kimliğiyle çözülmez.
  const sir = A.yeniSir();
  const veri = await A.veriAnahtari(sir, "deneme");
  const sif = await A.kayitSifrele(veri, "deneme", "olay", "sebep:5", { sira_id: 5, kod: "yazim" });
  check(/^1\.[A-Za-z0-9_-]{38,598}$/.test(sif), "M1: şifreli sebep sunucu desenine uyar");
  esit(CR.sebepYazisi(await A.kayitCoz(veri, "deneme", "olay", "sebep:5", sif)), "Yazım hatası", "M1: sebep çözülür");
  esit(await A.kayitCoz(veri, "deneme", "olay", "sebep:6", sif), null, "M1: başka sıranın kimliğiyle çözülmez");

  // İz kaydı metni.
  const izMetin = IH.izAyrintiMetni({ kod: "KAYIT_DUZELTILDI", islem: "kilo", eski: 600, yeni: 660, sebep_yazi: "Yeniden tartıldı" });
  check(/600 → 660/.test(izMetin) && /sebep: Yeniden tartıldı/.test(izMetin), "M1: iz kaydında eski/yeni ve sebep: " + izMetin);

  // Düzenleme formu bağlantıları (ofis.js; eski ve yeni görünüm aynı formu kullanır).
  const ofis = kaynak("ofis.js");
  check(/etiketli\("Brüt", brutGiris\)/.test(ofis) && /etiketli\("Dara", daraGiris\)/.test(ofis), "M1: tartılmış satırda brüt ve dara alanları");
  check(/Net " \+ kg\(/.test(ofis), "M1: net = brüt − dara canlı gösterilir");
  check(/etiketli\("Düzeltme sebebi", sec\)/.test(ofis), "M1: sebep alanı formda");
  check(/"Kaydediliyor…"/.test(ofis) && /kaydediliyor\(true\);\s*\n\s*let gonderildi/.test(ofis), "M1: Kaydet'e basınca önce 'Kaydediliyor…'");
  check(/kayitSifrele\(durum\.veriAnahtar, v\.yaghane\.kisa_ad, "olay", "sebep:" \+ s\.id/.test(ofis), "M1: sebep tarayıcıda şifrelenir");
  check(/g\.govde\.cari_duzeltme = satir\.cari/.test(ofis), "M1: ödemeli kayıtta düzeltme satırı aynı isteğe eklenir");
  check(/durum\.kiloOnay\.imza !== imza/.test(ofis) && /Evet, kaydet/.test(ofis), "M1: önce onay, sonra yazım");
  check(!/sebep_sifreli: sb\.yazi|sebep: sb\.yazi,\s*\n\s*op_id/.test(ofis), "M1: düz sebep gövdeye konmaz");
  const kasa = kaynak("kasa.js");
  check(/export async function kiloDuzeltmeCarisi/.test(kasa) && /export async function kiloDuzeltmeSatiri/.test(kasa), "M1: kasa.js düzeltme yardımcıları");
  check(/kayitSifrele\(anahtar, kisaAd\(\), "cari_hareket", g\.opId, nesne\)/.test(kasa), "M1: düzeltme satırı şifreli");
  check(/sebepleriCoz\(iz\.kayitlar\)/.test(kaynak("izPanel.js")), "M1: iz kaydı sebebi çözer");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD17 pilot öncesi düzeltmeler (web)");
process.exit(bad ? 1 : 0);
