// T9 web testleri: dönem sınırları (Europe/Istanbul, 05:00 ve özel gün başlangıcı), boş dönem, yağ birimi (kg/lt),
// işletme + para + cari + stok + pirina + personel özetleri, CSV ve A4 baskı verisi, CSP ve sw.js zs-28 denetimleri.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const web = join(root, "web/sira");
const js = join(web, "yaghane/js");

const RH = await import(join(js, "raporHesap.js"));
const PM = await import(join(js, "panel-menu.js"));
const ornek = JSON.parse(readFileSync(join(root, "tests/sira_web/rapor-ornek.json"), "utf8"));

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

function msYap(satirlar) {
  return satirlar.map((s) => ({
    ...s,
    zaman: typeof s.zaman === "string" ? Date.parse(s.zaman) : s.zaman,
  }));
}

// 1) Dönem sınırları: Europe/Istanbul + gün başlangıcı 05:00 ve özel 06:30 + sezon yıl geçişi
{
  esit(RH.yaghaneGunu(Date.parse("2026-12-08T04:59:59+03:00"), "05:00"), "2026-12-07", "04:59 Türkiye saati bir önceki yağhane günüdür");
  esit(RH.yaghaneGunu(Date.parse("2026-12-08T05:00:00+03:00"), "05:00"), "2026-12-08", "05:00 Türkiye saati yeni yağhane günüdür");
  esit(RH.yaghaneGunu(Date.parse("2026-12-08T06:29:59+03:00"), "06:30"), "2026-12-07", "özel 06:30 ayarında 06:29 önceki gündür");
  esit(RH.yaghaneGunu(Date.parse("2026-12-08T06:30:00+03:00"), "06:30"), "2026-12-08", "özel 06:30 ayarında 06:30 yeni gündür");
  esit(RH.gunBasiMs("2026-12-08", "05:00"), Date.parse("2026-12-08T05:00:00+03:00"), "gunBasiMs 05:00 Europe/Istanbul");
  esit(RH.gunBasiMs("2026-12-08", "06:30"), Date.parse("2026-12-08T06:30:00+03:00"), "gunBasiMs 06:30 Europe/Istanbul");

  const gunAr = RH.donemAraligi("2026-12-08", "gun");
  esit([gunAr.bas, gunAr.son, gunAr.gunSayisi], ["2026-12-08", "2026-12-08", 1], "gün aralığı");
  const haftaAr = RH.donemAraligi("2026-12-08", "hafta");
  esit([haftaAr.bas, haftaAr.son, haftaAr.gunSayisi], ["2026-12-02", "2026-12-08", 7], "hafta aralığı (son 7 gün)");
  const ayAr = RH.donemAraligi("2026-12-08", "ay");
  esit([ayAr.bas, ayAr.son, ayAr.gunSayisi], ["2026-11-09", "2026-12-08", 30], "ay aralığı (son 30 gün)");
  const sezonAr = RH.donemAraligi("2026-12-08", "sezon");
  esit([sezonAr.bas, sezonAr.son], ["2026-09-01", "2026-12-08"], "Aralık'ta sezon aynı yıl 1 Eylül");
  const ocakSezon = RH.donemAraligi("2027-01-15", "sezon");
  esit([ocakSezon.bas, ocakSezon.son], ["2026-09-01", "2027-01-15"], "Ocak'ta sezon önceki yıl 1 Eylül");
  const agustosSezon = RH.donemAraligi("2026-08-31", "sezon");
  esit([agustosSezon.bas, agustosSezon.son], ["2025-09-01", "2026-08-31"], "31 Ağustos bir önceki sezonun son günüdür");
  const arMs = RH.donemAraligiMs(Date.parse("2026-12-08T04:30:00+03:00"), "gun", "05:00");
  esit([arMs.bugun, arMs.bas, arMs.son], ["2026-12-07", "2026-12-07", "2026-12-07"], "donemAraligiMs gece 04:30'da önceki günü seçer");
}

// 2) Ortak örnek veri üzerinde gün, hafta, ay, sezon hesapları
const kasaMs = msYap(ornek.kasa_satirlari);
const cariMs = msYap(ornek.cari_satirlari);
const depoMs = msYap(ornek.depo_hareketler);
const personelMs = msYap(ornek.personel_odemeler);

{
  const gun = RH.raporHesapla({
    donem: "gun",
    bugun: ornek.bugun,
    gunBaslangic: ornek.gun_baslangic,
    yagBirimi: "litre",
    raporGunler: ornek.rapor_gunler,
    paraAcik: true,
    kasaSatirlari: kasaMs,
    cariSatirlari: cariMs,
    stokAcik: true,
    depoHareketler: depoMs,
    tanklar: ornek.tanklar,
    pirinaGunler: ornek.pirina_gunler,
    personelAcik: true,
    personelOdemeler: personelMs,
  });

  esit(gun.bos, false, "gün dönemi boş değil");
  esit([gun.isletme.islenenKg, gun.isletme.yag, gun.isletme.ortalamaRandiman], [3120.5, 642.25, 4.86], "gün: kg, yağ, randıman");
  esit([gun.isletme.musteriSayisi, gun.isletme.islenenSayisi, gun.isletme.iptalSayisi, gun.isletme.ortalamaBeklemeDk], [8, 6, 1, 40], "gün: müşteri ve bekleme");
  esit(
    [gun.para.tahsilat.toplam, gun.para.tahsilat.nakit, gun.para.tahsilat.kart, gun.para.tahsilat.havale, gun.para.tahsilat.net],
    [425050, 250000, 175050, 0, 425050],
    "gün: tahsilat toplam ve ödeme şekilleri"
  );
  esit([gun.para.masrafToplam, gun.para.netKurus, gun.para.kasaIptal], [240000, 185050, 1], "gün: masraf, net, iptal");
  // Eşit tutarlı iki masraf (elektrik ve mazot = 120000): deterministik kategori anahtarı sırası
  esit(gun.para.masrafDagilimi.map((m) => [m.kategori, m.kurus, m.yuzde, m.basamak]), [
    ["elektrik", 120000, 50, 50],
    ["mazot", 120000, 50, 50],
  ], "gün: eşit masraflar deterministik sıralanır");
  // Cari: 04:59 satırı (id=101) önceki güne düşer; silindi=1 (id=105) hariç -> borç 620000, alacak 150000+275050=425050 -> veresiye +194950
  esit([gun.para.donemBorc, gun.para.donemAlacak, gun.para.veresiyeDegisimi], [620000, 425050, 194950], "gün: 05:00 sınırı ile cari veresiye değişimi");
  // Stok: 04:55 ALIM hareketi (id=205) önceki güne düşer; silindi=1 (id=204) hariç -> giriş 85.5+120.25=205.75, çıkış 45.75, net 160
  esit([gun.stok.tankGirisLt, gun.stok.tankCikisLt, gun.stok.tankNetLt, gun.stok.pirinaTon], [205.75, 45.75, 160, 2.45], "gün: stok tank ve pirina");
  esit(gun.stok.tankTurleri.map((t) => [t.tur, t.ad, t.netLt]), [
    ["HAK", "Hak yağı", 85.5],
    ["EMANET", "Emanet yağ", 74.5],
  ], "gün: tank türü dağılımı");
  // Personel: 180000 (iptal=1 olan 90000 hariç)
  esit([gun.personel.yevmiyeToplam, gun.personel.odemeSayisi], [180000, 1], "gün: personel yevmiye");
}

// 3) Özel gün başlangıcı 06:30 ve yağ birimi kg
{
  const kgOzel = RH.raporHesapla({
    donem: "gun",
    bugun: ornek.bugun,
    gunBaslangic: "06:30",
    yagBirimi: "kg",
    raporGunler: ornek.rapor_gunler,
    paraAcik: true,
    kasaSatirlari: kasaMs,
    cariSatirlari: cariMs,
    stokAcik: true,
    depoHareketler: depoMs,
    tanklar: ornek.tanklar,
    pirinaGunler: ornek.pirina_gunler,
  });
  // 06:30 sınırında cari id=102 (05:00) ve id=103 (06:29) önceki güne düşer; yalnız id=104 (06:30, A 275050) bugün
  esit([kgOzel.para.donemBorc, kgOzel.para.donemAlacak, kgOzel.para.veresiyeDegisimi], [0, 275050, -275050], "06:30 sınırı cari hareketleri doğru güne ayırır");
  // 06:30 sınırında depo id=201 (05:10) önceki güne düşer; yalnız EMANET (+120.25 / -45.75) kalır
  esit([kgOzel.stok.tankGirisLt, kgOzel.stok.tankCikisLt, kgOzel.stok.tankNetLt], [120.25, 45.75, 74.5], "06:30 sınırı tank hareketlerini doğru güne ayırır");
  esit(RH.birimEtiketi(kgOzel.yagBirimi), "kg", "kg birim etiketi");
  esit(RH.randimanBirimi(kgOzel.yagBirimi), "kg / 1 kg yağ", "kg randıman birimi");
  esit(RH.yagYaz(642.25, "kg"), "642,25 kg", "kg yağ yazımı 2 ondalık korur");
  esit(RH.yagYaz(642.25, "litre"), "642,3 lt", "litre yağ yazımı 1 ondalık");
  esit(RH.randimanYaz(4.86, "kg"), "4,86 kg / 1 kg yağ", "kg randıman metni");
  esit(RH.randimanYaz(4.86, "litre"), "4,86 kg / 1 lt yağ", "litre randıman metni");
  esit(kgOzel.personel, null, "personelAcik kapalıyken personel bölümü null");
}

// 4) Sezon dönemi: 2026-09-01..2026-12-08 (2026-08-31 önceki sezon hariç; ozet=true günü dahil)
{
  const sezon = RH.raporHesapla({
    donem: "sezon",
    bugun: ornek.bugun,
    gunBaslangic: ornek.gun_baslangic,
    yagBirimi: "litre",
    raporGunler: ornek.rapor_gunler,
    paraAcik: true,
    kasaSatirlari: kasaMs,
    cariSatirlari: cariMs,
    stokAcik: true,
    depoHareketler: depoMs,
    tanklar: ornek.tanklar,
    pirinaGunler: ornek.pirina_gunler,
    personelAcik: true,
    personelOdemeler: personelMs,
  });
  esit(sezon.isletme.gunSayisi, 5, "sezon 5 günü kapsar (2026-08-31 hariç)");
  esit(sezon.isletme.eskiOzetVar, true, "sezon 90 günden eski özet gününü işaretler");
  esit(sezon.isletme.musteriSayisi, 8 + 10 + 5 + 12 + 15, "sezon müşteri sayısı özet gününü de sayar");
  esit(sezon.isletme.islenenKg, 25320.5, "sezon işlenen kg");
  esit(sezon.isletme.yag, 5057.25, "sezon çıkan yağ");
  esit(sezon.isletme.ortalamaRandiman, 5.01, "sezon ortalama randıman");
  esit(sezon.isletme.grafikGunler[0].gun, "2026-09-12", "grafik eskiden yeniye sıralı");
  esit(sezon.isletme.grafikGunler[sezon.isletme.grafikGunler.length - 1].bugunMu, true, "grafik son günü bugün");
  check(sezon.isletme.grafikGunler.every((g) => g.kgBasamak % 5 === 0 && g.randimanBasamak % 5 === 0), "grafik basamakları 5'in katı");
  // Kasa sezon: tahsilat 250000+175050+400000+310000 = 1135050, düzeltme 50000 -> net tahsilat 1085050
  esit([sezon.para.tahsilat.toplam, sezon.para.tahsilat.duzeltme, sezon.para.tahsilat.net], [1135050, 50000, 1085050], "sezon tahsilat ve düzeltme");
  esit([sezon.para.digerGiris, sezon.para.masrafToplam, sezon.para.netKurus], [85000, 450000, 720050], "sezon diğer giriş, masraf ve kasa net");
  esit(sezon.stok.pirinaTon, 18.2, "sezon pirina (08-31 hariç)");
  esit(sezon.personel.yevmiyeToplam, 540000, "sezon yevmiye (08-31 hariç)");
}

// 5) Boş dönem
{
  const bos = RH.raporHesapla({
    donem: "gun",
    bugun: "2025-05-10",
    gunBaslangic: "05:00",
    yagBirimi: "litre",
    raporGunler: ornek.rapor_gunler,
    paraAcik: true,
    kasaSatirlari: kasaMs,
    cariSatirlari: cariMs,
    stokAcik: true,
    depoHareketler: depoMs,
    tanklar: ornek.tanklar,
    pirinaGunler: ornek.pirina_gunler,
  });
  esit(bos.bos, true, "boş dönem bos=true");
  esit([bos.isletme.gunSayisi, bos.isletme.islenenKg, bos.isletme.yag, bos.isletme.ortalamaRandiman, bos.isletme.ortalamaBeklemeDk], [0, 0, 0, null, null], "boş dönem işletme sıfır/null");
  esit([bos.para.tahsilat.net, bos.para.veresiyeDegisimi, bos.para.masrafToplam, bos.para.netKurus], [0, 0, 0, 0], "boş dönem para sıfır");
  esit([bos.stok.tankGirisLt, bos.stok.tankCikisLt, bos.stok.pirinaTon], [0, 0, 0], "boş dönem stok sıfır");
}

// 6) CSV ve A4 baskı verisi
{
  const ozKg = RH.raporHesapla({
    donem: "gun",
    bugun: ornek.bugun,
    gunBaslangic: "05:00",
    yagBirimi: "kg",
    raporGunler: ornek.rapor_gunler,
    paraAcik: true,
    kasaSatirlari: kasaMs,
    cariSatirlari: cariMs,
    stokAcik: true,
    depoHareketler: depoMs,
    tanklar: ornek.tanklar,
    pirinaGunler: ornek.pirina_gunler,
  });
  const csv = RH.raporCsvOlustur(ozKg, { fabrika: "=Test;Fabrika" });
  check(csv.startsWith("\uFEFF"), "CSV UTF-8 BOM ile başlar");
  check(csv.includes("\r\n"), "CSV CRLF satır sonu kullanır");
  check(csv.includes('"\'=Test;Fabrika"'), "CSV formül enjeksiyonu ve noktalı virgül temizlenir");
  check(csv.includes("Çıkan yağ (kg);642,25"), "CSV kg birimi ve ondalık virgül");
  check(csv.includes("Net tahsilat;4250,50"), "CSV kuruş -> TL virgüllü");
  check(csv.includes("Pirina (ton);2,45"), "CSV pirina satırı");

  const a4 = RH.a4RaporVerisi(ozKg, { fabrika: "Ortahan Yağhane", kullanici: "ofis1", zaman: Date.parse("2026-12-08T18:00:00+03:00"), gunSonu: true });
  check(a4.baslik === "Gün sonu raporu · 08.12.2026", "A4 gün sonu başlığı");
  check(a4.ozetSatirlari.some((s) => s[0] === "Çıkan yağ" && s[1] === "642,25 kg"), "A4 özetinde kg birimi");
  check(a4.paraSatirlari.some((s) => s[0] === "Net tahsilat" && s[1] === "4.250,50 TL"), "A4 para özeti");
  check(a4.stokSatirlari.some((s) => s[0] === "Pirina" && s[1].includes("2,45 ton")), "A4 stok özeti");
  check(a4.gunSatirlari.length === 1, "A4 günlük satırlar");
}

// 7) Menü, sw.js zs-28 ve statik CSP / gizlilik denetimleri
{
  esit(PM.sayfaCoz("#rapor"), { sayfa: "rapor", eylem: null }, "#rapor sayfası açılır");
  esit(PM.sayfaBasligi("rapor"), "Raporlar", "#rapor başlığı Raporlar");

  const rhKaynak = readFileSync(join(js, "raporHesap.js"), "utf8");
  const rpKaynak = readFileSync(join(js, "raporPanel.js"), "utf8");
  const fisKaynak = readFileSync(join(js, "fis.js"), "utf8");
  const swKaynak = readFileSync(join(web, "yaghane/sw.js"), "utf8");
  const korunan = ["havuzcu.html", "tv.html", "js/havuzcu.js", "js/tv.js", "js/ofis.js", "ofis.html"]
    .map((f) => readFileSync(join(web, "yaghane", f), "utf8"))
    .join("");

  check(!/document|window|localStorage|sessionStorage|fetch\(/.test(rhKaynak), "raporHesap.js saf modül");
  check(!/style=|\.style\b|innerHTML|insertAdjacentHTML|localStorage|sessionStorage|confirm\(|alert\(/.test(rpKaynak), "raporPanel.js CSP ve depolama güvenli");
  check(/kayitCoz\(vk, ka, "kasa_hareket"/.test(rpKaynak) && /kayitCoz\(vk, ka, "cari_hareket"/.test(rpKaynak), "raporPanel.js şifreli satırları istemcide çözer");
  check(fisKaynak.includes("export function a4RaporYazdir(") && fisKaynak.includes("@page { size: A4; margin: 15mm; }"), "fis.js A4 rapor baskısı dinamik @page kullanır");
  check(swKaynak.includes('const SURUM = "zs-32";'), "sw.js sürümü zs-32");
  check(swKaynak.includes('"/yaghane/js/raporHesap.js"') && swKaynak.includes('"/yaghane/js/raporPanel.js"'), "sw.js rapor dosyalarını içerir");
  check(!/raporHesap\.js|raporPanel\.js/.test(korunan), "eski görünüm ve havuzcu/tv rapor modüllerine bağlanmadı");
}

if (bad) {
  console.log("FAIL " + (n - bad) + "/" + n + " T9 raporlar web");
  process.exit(1);
}
console.log("PASS " + n + "/" + n + " T9 raporlar web");
