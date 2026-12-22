// YD19.3 — Web: işlenen, yağ, randıman ve "bugün biten" BİTİŞ gününe göre (gunHesap.js; sunucu eşi zaman.mjs).
// a) 20'sinde gelip 22'sinde biten iş bugünün toplamında; 20'sinde biten B dünün işi.
// b) Gece 02:00'de biten iş önceki fabrika gününe (gün başı 05:00).
// c) Dün gelip bugün biten ve teslim edilen iş bugünün toplamında kalır.
// e) Gösterge 7 günlük çubuğundaki "bugün" = bugunToplami.
// g) (a) durumundaki iş TV'de, etiket kuyruğunda, ödeme bekleyende, yağcı özetinde ve teslim listelerinde bugün görünür.
// Ekran tarihi: bitiş saatinin yanında bitiş günü ("22.12 · 09:09"); geliş günü farklıysa "geliş 20.12".
// Kod eşleştirme (okutmaHesap.satirBul) geliş gününde kalır. Çevrimdışı (saklı /gun) aynı tanımla çalışır. zs-64.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const js = join(root, "web/sira/yaghane/js");
const imp = (f) => import(pathToFileURL(join(js, f)).href);
const GH = await imp("gunHesap.js");
const OZ = await imp("ozet.js");
const RH = await imp("raporHesap.js");
const TV = await imp("tv.js");
const EK = await imp("etiketKuyrugu.js");
const OK = await imp("okutmaHesap.js");
const YH = await imp("yagciHesap.js");
const SH = await imp("sahaHesap.js");
const V6 = await imp("v6Hesap.js");
const CD = await imp("cevrimdisi.js");
const { SURUM } = await imp("surum.js");
const Z = await import(pathToFileURL(join(root, "cloud/zeytin-sira/src/zaman.mjs")).href);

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

const tr = (metin) => Date.parse(metin + "+03:00");
const saat = (ms) => (ms ? new Date(Number(ms) + 3 * 3600000).toISOString().slice(11, 16) : "–");
const DOLUM = { bidon_lt: 55, dolu_adet: 1, yarim_lt: 0, teneke16_adet: 0, bidon5_adet: 0 };

// 22.12 /gun: A 20'sinde geldi 22'sinde 09:09'da bitti (yağ yazıldı, teslim yok); B 20'sinde geldi 20'sinde bitti
// (devreden teslim bekleyen); D 21'inde geldi 22'sinde bitti ve teslim edildi; C 22'sinde geldi 23 02:00'de bitti.
const A = { id: 1, sira_no: 1, kod: "1001", gun: "2026-12-20", durum: "bitti", kap: "dokme", kasa: 0, kg: 7000, gelis: tr("2026-12-20T10:00:00"), baslama: tr("2026-12-21T20:00:00"), bitis: tr("2026-12-22T09:09:00"), yag_kg: 1400, teslim: null, dolum: DOLUM };
const B = { id: 2, sira_no: 2, kod: "1002", gun: "2026-12-20", durum: "bitti", kap: "dokme", kasa: 0, kg: 1000, gelis: tr("2026-12-20T10:00:00"), baslama: tr("2026-12-20T10:30:00"), bitis: tr("2026-12-20T11:00:00"), yag_kg: 200, teslim: null };
const D = { id: 3, sira_no: 1, kod: "1003", gun: "2026-12-21", durum: "bitti", kap: "dokme", kasa: 0, kg: 2000, gelis: tr("2026-12-21T10:00:00"), baslama: tr("2026-12-22T09:30:00"), bitis: tr("2026-12-22T10:00:00"), yag_kg: 400, teslim: tr("2026-12-22T11:00:00") };
const C = { id: 4, sira_no: 1, kod: "1001", gun: "2026-12-22", durum: "bitti", kap: "dokme", kasa: 0, kg: 500, gelis: tr("2026-12-22T08:00:00"), baslama: tr("2026-12-22T13:00:00"), bitis: tr("2026-12-23T02:00:00"), yag_kg: 100, teslim: null };
const veri = {
  gun: "2026-12-22",
  ayar: { gun_baslangic: "05:00", yag_birimi: "litre", ucret_kg: 5 },
  yaghane: { ad: "Örnek Yağhane", kisa_ad: "ornek" },
  ozet: { bekleyen: 0, bekleyen_kg: 0, islenen_kg: 9500, yag_kg: 1900 },
  sira: [A, B, D, C],
};

// ===================================================================== 0) Ortak tanım: web = sunucu
{
  const anlar = ["2026-12-22T04:59:00", "2026-12-22T05:00:00", "2026-12-22T09:09:00", "2026-12-23T02:00:00", "2026-12-31T23:59:00"];
  for (const bas of ["05:00", "00:00", "06:30"]) {
    for (const an of anlar) {
      const s = { gun: "2026-12-01", bitis: tr(an) };
      esit(GH.bitisGunu(s, bas), Z.bitisGunu(s, bas), "web bitisGunu = sunucu bitisGunu (" + an + ", " + bas + ")");
    }
  }
  esit(GH.bitisGunu({ gun: "2026-12-20", bitis: null }, "05:00"), "2026-12-20", "bitis boşsa geliş günü");
  check(RH.yaghaneGunu === GH.yaghaneGunu, "raporHesap.yaghaneGunu tek tanımı gunHesap.js'den alır");
  esit(GH.gununBiteni(A, "2026-12-22", "05:00"), true, "(a) A 22.12'nin biteni");
  esit(GH.gununBiteni(A, "2026-12-20", "05:00"), false, "(a) A 20.12'nin biteni değil");
  esit(GH.gununBiteni(C, "2026-12-22", "05:00"), true, "(b) 23.12 02:00'de biten C 22.12'nin biteni");
}

// ===================================================================== a, b, c, e) bugünün toplamı ve 7 günlük seri
{
  esit(OZ.bugunBitenler(veri).map((s) => s.id).sort(), [1, 3, 4], "(a)(b)(c) bugün bitenler: A, D (teslim edildi), C (02:00); B değil");
  const t = OZ.bugunToplami(veri);
  esit([t.islenen, t.islenen_kg, t.yag_kg, t.yagli_kg, t.yagsiz], [3, 9500, 1900, 9500, 0], "(a)(c) bugunToplami bitiş gününe göre");
  const kart = OZ.ozetKartlari(veri).find((k) => k.id === "islenen");
  esit([kart.deger.replace(/\s/g, " "), kart.alt], ["9.500 kg", "3 müşteri"], "Bugün işlenen kartı 3 müşteri");
  // e) 7 günlük gösterge serisi: bugün çubuğu = bugunToplami; dünün çubuğu rapordan.
  const rapor = { gunler: [{ gun: "2026-12-20", islenen_kg: 1000, yag_kg: 200, yagli_kg: 1000, yagsiz: 0 }] };
  const seri = OZ.haftalikSeri(rapor, "2026-12-22", OZ.bugunToplami(veri));
  const bugunCubuk = seri.gunler.find((g) => g.bugun);
  esit([bugunCubuk.gun, bugunCubuk.kg], ["2026-12-22", 9500], "(e) gösterge bugün çubuğu = bugunToplami");
  esit(seri.gunler.find((g) => g.gun === "2026-12-20").kg, 1000, "(e) 20.12 çubuğu rapordan (A yok)");
}

// ===================================================================== Ekran tarihi: Bitenler grupları ve yazıları
{
  const gr = OZ.bitenleriGrupla(veri.sira, "2026-12-22", "05:00");
  esit([gr.bugunkuler.map((s) => s.id).sort(), gr.oncekiler.map((s) => s.id)], [[1, 3, 4], [2]], "Bitenler: bugünküler bitiş gününe göre (A, D, C), B önceki günler");
  const tA = OZ.bitenTarihYazilari(A, "2026-12-22", "05:00", saat);
  esit([tA.bitis, tA.gelis, tA.gelisNotu], ["09:09", "20.12 · 10:00", "geliş 20.12"], "A: bitiş bugünün saati, geliş tarihli, not 'geliş 20.12'");
  const tB = OZ.bitenTarihYazilari(B, "2026-12-22", "05:00", saat);
  esit([tB.bitis, tB.gelis, tB.gelisNotu], ["20.12 · 11:00", "20.12 · 10:00", ""], "B: aynı gün geldi ve bitti, not yok");
  const tA23 = OZ.bitenTarihYazilari(A, "2026-12-23", "05:00", saat);
  esit([tA23.bitis, tA23.gelisNotu], ["22.12 · 09:09", "geliş 20.12"], "ertesi gün: bitiş saatinin yanında BİTİŞ günü (22.12 · 09:09), geliş günü değil");
  const tC = OZ.bitenTarihYazilari(C, "2026-12-22", "05:00", saat);
  // YD19.4 (C2): bugünün (22.12) satırı ama gece yarısından sonra; saatin yanında gerçek takvim tarihi.
  esit([tC.bitis, tC.gelisNotu], ["23.12 02:00", ""], "(b) gece 02:00 biten C bugünün satırı, takvim tarihiyle, not yok");
  const ofis = readFileSync(join(js, "ofis.js"), "utf8");
  check(ofis.includes("bitenTarihYazilari(s, bugun, baslangic, saat)") && !ofis.includes("tarih + \" · \" + saat(s.bitis)"), "ofis Bitenler tablosu bitenTarihYazilari kullanır (geliş tarihi bitiş saatine yazılmaz)");
}

// ===================================================================== g) TV, etiket kuyruğu, okutma, yağcı, saha, teslim
{
  esit(TV.hazirlar(veri.sira, "2026-12-22", "05:00").map((s) => s.id), [4, 1], "(g) TV yağı hazırlar: C ve A bugün (B dünün işi değil, D teslim)");
  esit(TV.hazirlar(veri.sira, "2026-12-20", "05:00").map((s) => s.id), [2], "TV 20.12'de yalnız B");
  const etiket = EK.yagEtiketBekleyenler(veri.sira, new Set(), { gun_baslangic: "05:00", dolum: { yesil_bidon_lt: 55, skt_ay: 12 } }, "Örnek Yağhane", "2026-12-22");
  esit(etiket.map((e) => e.siraId), [1], "(g) etiket kuyruğu: A'nın yağ etiketi bugün");
  esit(etiket[0].anahtar, "1001@2026-12-20:yag:1", "geliş günü başka olan satırın etiket anahtarı günlü (bugünkü 1001 ile çakışmaz)");
  const basilan = new Set(["1001:yag:1"]);
  esit(EK.yagEtiketBekleyenler(veri.sira, basilan, { gun_baslangic: "05:00" }, "Örnek", "2026-12-22").length, 1, "bugünkü 1001'in basılan etiketi A'yı gizlemez");
  esit(OK.odemeBekleyenler(veri.sira, "2026-12-22", "05:00").map((s) => s.id), [1, 4], "(g) ödeme bekleyen: A ve C bugün (önce biten önde)");
  esit(OK.satirBul(veri.sira, { tur: "kod", kod: "1001" }, "2026-12-22").id, 4, "kod eşleşmesi geliş gününe göre kalır (bugünkü 1001 = C)");
  const yo = YH.yagciGunOzeti(veri.sira, "2026-12-22", "05:00");
  esit([yo.toplamYagLt, yo.teslimSayisi], [1900, 1], "(g) yağcı günlük özeti: A + D + C yağı, D teslim");
  const saha = SH.sahaKartVerisi(veri, new Map());
  const sA = saha.teslim.liste.find((x) => x.id === 1);
  const sB = saha.teslim.liste.find((x) => x.id === 2);
  esit([sA.eskiGun, sA.eskiTarih, sB.eskiGun, sB.eskiTarih], [false, "", true, "20.12"], "(g) saha teslim listesi: A bugün, B önceki gün");
  esit(SH.teslimOncelikSirala([B, A], "2026-12-22", "05:00").map((s) => s.id), [1, 2], "saha: bugün biten A önce");
  const ts = V6.teslimOzeti(veri);
  const ilk = ts.find((k) => k.id === "teslim-kisi");
  check(Boolean(ilk) && ilk.alt.includes("1001") && !ilk.alt.includes("20.12"), "(g) v6 teslim özeti: ilk A (bugün biten), tarih eki yok: " + JSON.stringify(ilk));
}

// ===================================================================== 9) Çevrimdışı: saklı /gun aynı tanımla
{
  const depo = new Map();
  const d = { getItem: (k) => (depo.has(k) ? depo.get(k) : null), setItem: (k, v) => depo.set(k, String(v)), removeItem: (k) => depo.delete(k) };
  const an = tr("2026-12-22T12:00:00");
  check(CD.sonGunKaydet(d, veri, an, true), "saklı /gun yazıldı");
  const okunan = CD.sonGunOku(d, an + 60 * 60 * 1000);
  esit(okunan.govde.ayar.gun_baslangic, "05:00", "saklı /gun gün başlangıcını taşır");
  esit(OZ.bugunBitenler(okunan.govde).map((s) => s.id).sort(), [1, 3, 4], "çevrimdışı: bugün bitenler aynı (A, D, C)");
  esit(TV.hazirlar(okunan.govde.sira, okunan.govde.gun, okunan.govde.ayar.gun_baslangic).map((s) => s.id), [4, 1], "çevrimdışı: TV aynı");
  // Çevrimdışında yerelde "bitti" yapılan satırın bitişi şimdiki an (kuyruk.js) → bugüne yazılır.
  const yerel = { ...B, id: 9, gun: "2026-12-21", bitis: an };
  esit(GH.gununBiteni(yerel, "2026-12-22", "05:00"), true, "çevrimdışı yerel bitti (bitis = an) bugünün biteni");
}

// ===================================================================== Sürüm ve önbellek listesi
{
  const sw = readFileSync(join(root, "web/sira/yaghane/sw.js"), "utf8");
  esit(SURUM, "zs-64", "surum.js = zs-64");
  check(sw.includes('const SURUM = "zs-64";'), "sw.js = zs-64");
  check(sw.includes('"/yaghane/js/gunHesap.js"'), "sw.js önbellek listesinde gunHesap.js");
}

console.log((bad ? "FAIL " + bad + "/" : "PASS ") + (n - bad) + "/" + n + " YD19.3 bitiş günü (web)");
process.exit(bad ? 1 : 0);
