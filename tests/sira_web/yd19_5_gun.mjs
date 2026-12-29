// YD19.5 (2–8) — kalan küçük tutarsızlıklar:
// 2 Dara notu Gün sonu (işlenen kilonun yanında), Bitenler özeti ve Kayıtlar'da (o günün satırı) da; ortak darasizNotuSayi
//   ve raporun darasiz_gunler alanı. Kök neden: v6 gün sonu şeridi kantar öğesini çizince notun tek yeri olan eski
//   kantar kartı CSS ile gizleniyordu.
// 3 Teslim satırında "geliş" notu gerçek takvim tarihi (aynı satırda "Geliş 21.12 00:34" ile "geliş 20.12" yazmasın).
// 4 "Önceki günlerden N kişi" odenmeyenHesabi ile aynı işleri sayar; bugün yağı yazılmamış ödenmemiş iş "Bugün 1 (yağ
//   yazılmadı)"; cari okunurken "Yükleniyor…". 5 Grafik çubuğunda yalnız kilo, tek taban çizgisi.
// 6 Teslim/Bitenler açılışında "Yükleniyor…". 7 Telefon özeti "Yağ yazılmadı". 8 zs-66.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const yag = join(root, "web/sira/yaghane");
const js = join(yag, "js");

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
const oku = (...yol) => readFileSync(join(...yol), "utf8");
const yukle = (d) => import(pathToFileURL(join(js, d)).href);

const O = await yukle("ozet.js");
const OR = await yukle("ortak.js");
const H = await yukle("v6Hesap.js");
const VP = await yukle("v6ParaHesap.js");
const R = await yukle("rapor.js");
const OH = await yukle("okutmaHesap.js");
const PM = await yukle("panel-menu.js");
const { SURUM } = await yukle("surum.js");

const GUN = "2026-12-22";
const tr = (metin) => Date.parse(metin + "+03:00");
const veri = (sira, ozet = {}) => ({
  gun: GUN,
  simdi: tr("2026-12-22T12:00:00"),
  ayar: { gun_baslangic: "05:00", ucret_kg: 5, yag_birimi: "litre", kasa_acik: 1, kasa_gunu: GUN, kantar_acik: 1 },
  ozet: { bekleyen: 0, bekleyen_kg: 0, islenen_kg: 3400, yag_kg: 0, ...ozet },
  sira,
});
const bitti = (id, ek = {}) => ({
  id, sira_no: id, kod: String(5000 + id), durum: "bitti", gun: GUN, kg: 200, ucret_kg: 5, yag_kg: 40, teslim: null,
  gelis: tr("2026-12-22T07:00:00") + id * 60000, baslama: tr("2026-12-22T08:00:00"), bitis: tr("2026-12-22T09:00:00") + id * 60000, ...ek,
});
const NOT1 = "1 aracın darası bekliyor, kesin değil";

// ===================================================================== 2) dara notu üç yerde
{
  esit(OR.darasizNotuSayi(2), "2 aracın darası bekliyor, kesin değil", "tek tanım ortak.js'te");
  check(O.darasizNotuSayi === OR.darasizNotuSayi, "ozet.js aynı işlevi dışa aktarır (iki tanım yok)");
  const v = veri([bitti(1, { brut_kg: 3400, dara_kg: null, kg: 3400 }), bitti(2, { brut_kg: 900, dara_kg: 300, kg: 600 })]);
  // Gün sonu: işlenen kilonun yanında (v6 kartı; eski kantar kartı v6'da gizli kalıyordu).
  const gs = VP.gunSonuKartlari(v, null, true, null)[0];
  check(gs.deger.startsWith("3.400 kg") && gs.alt.includes(NOT1), "Gün sonu: işlenen kilo kartında dara notu (" + gs.alt + ")");
  esit(VP.gunSonuKartlari(veri([bitti(2)]), null, true, null)[0].alt.includes("darası"), false, "darasız iş yoksa not yok");
  check(/html\.yeni-panel\.v6 \.v6-sayfa-gunsonu\.v6-serit-kantar #gunsonu-kantar-uyari \{ display: none; \}/.test(oku(yag, "v6.css")), "kök neden belgeli: v6'da eski kantar kartı (notun eski yeri) gizlenir");
  // Bitenler özeti: v6 kartı ve tablo başlığındaki özet satırı.
  const bk = H.bitenlerOzeti(v, null).find((k) => k.id === "biten-yag");
  check(bk.alt.includes(NOT1), "Bitenler özeti kartında dara notu (" + bk.alt + ")");
  const ofis = oku(js, "ofis.js");
  check(ofis.includes("const daraNotu = durum.veri ? darasizNotuSayi(bugunDarasizSayisi(durum.veri)) : \"\";") && ofis.includes('ozet += " · " + daraNotu;'), "Bitenler tablo özetinde dara notu");
  // Kayıtlar: o günün satırında, raporun darasiz_gunler alanından.
  const rapor = { darasiz_gunler: { "2026-12-21": 2 }, darasiz_sayi: 2 };
  esit(R.gunDaraNotu(rapor, "2026-12-21"), " (2 aracın darası bekliyor, kesin değil)", "Kayıtlar: o günün satırında not");
  esit(R.gunDaraNotu(rapor, "2026-12-22"), "", "darasız olmayan günde not yok");
  esit(R.gunDaraNotu({}, "2026-12-21"), "", "alan yoksa (kantar kapalı) not yok");
  const rj = oku(js, "rapor.js");
  check(rj.includes('kg(g.islenen_kg) + gunDaraNotu(v, g.gun)') && rj.includes('kutu("İşlenen zeytin", kg(t.islenen_kg), darasizNotuSayi(v.darasiz_sayi))'), "Kayıtlar tablosu ve özet kutusu notu yazar");
}

// ===================================================================== 3) geliş tarihi tek
{
  const s = { durum: "bitti", gun: "2026-12-20", gelis: tr("2026-12-21T00:34:00"), bitis: tr("2026-12-22T09:09:00") };
  const t = O.bitenTarihYazilari(s, GUN, "05:00", OR.saat);
  esit(t.gelis, "21.12 00:34", "geliş sütunu takvim tarihiyle");
  esit(t.gelisNotu, "geliş 21.12", "not da gerçek takvim tarihi (20.12 değil)");
  esit(O.bitisSatirYazisi(t), "bugün 09:09 · geliş 21.12", "aynı satırda tek tarih");
  const g = O.bitenleriGrupla([s], GUN, "05:00");
  esit([g.bugunkuler.length, g.oncekiler.length], [1, 0], "gruplama değişmedi (bitiş gününe göre)");
  const gunduz = { durum: "bitti", gun: "2026-12-20", gelis: tr("2026-12-20T10:00:00"), bitis: tr("2026-12-22T09:09:00") };
  esit(O.bitisSatirYazisi(O.bitenTarihYazilari(gunduz, GUN, "05:00", OR.saat)), "bugün 09:09 · geliş 20.12", "gündüz gelişte bugünkü gibi");
}

// ===================================================================== 4) ödeme bekleyen = odenmeyenHesabi
{
  const onceki = (id, ek) => bitti(id, { gun: "2026-12-20", gelis: tr("2026-12-20T09:00:00"), bitis: tr("2026-12-20T12:00:00"), ...ek });
  const sira = [
    onceki(1), // ödenmemiş
    onceki(2), // tam ödendi (cari)
    onceki(3), // veresiyeye yazıldı (cari)
    onceki(4, { teslim: tr("2026-12-20T13:00:00") }), // teslim edildi
    bitti(5, { yag_kg: null }), // bugün bitti, yağ yazılmadı, ödenmedi
    bitti(6), // bugün, yağ yazılmış → "Ödeme bekliyor" listesinde
  ];
  const cari = [
    { id: 1, uretici_id: 1, sira_id: 2, tur: "SIKIM", yon: "B", tutar_kurus: 100000 },
    { id: 2, uretici_id: 1, sira_id: 2, tur: "TAHSILAT", yon: "A", tutar_kurus: 100000 },
    { id: 3, uretici_id: 2, sira_id: 3, tur: "SIKIM", yon: "B", tutar_kurus: 100000 },
  ];
  const odenmeyenSayisi = (liste) => O.odenmeyenHesabi(liste, 5, cari).sayi;
  const say = OH.oncekiGunTeslimBekleyenSayisi(sira, GUN, "05:00", odenmeyenSayisi);
  esit(say, O.odenmeyenHesabi(OH.oncekiGunTeslimBekleyenler(sira, GUN, "05:00"), 5, cari).sayi, "önceki gün sayısı odenmeyenHesabi ile eşit");
  esit(say, 1, "ödenen ve veresiyeye yazılan sayılmaz (eskiden 3)");
  esit(OH.bugunYagsizBekleyenler(sira, GUN, "05:00").map((s) => s.id), [5], "bugün biten yağı yazılmamış iş");
  esit(OH.odemeBekleyenYokMetni(9, 1), "Bugün 1 (yağ yazılmadı) · önceki günlerden 9 kişi →", "bugün yağı yazılmamış iş varsa 'Bugün yok' denmez");
  esit(OH.odemeBekleyenYokMetni(0, 2), "Bugün 2 (yağ yazılmadı) →", "yalnız bugün yağsız");
  esit(OH.odemeBekleyenYokMetni(3), "Bugün yok · önceki günlerden 3 kişi →", "eski metin aynı");
  esit(OH.odemeBekleyenYokMetni(0, 0), "Ödeme bekleyen yok.", "hiç yoksa");
  const oi = oku(js, "ofisIstasyon.js");
  check(oi.includes("odenmeyenHesabi(liste, v.ayar ? v.ayar.ucret_kg : null, cari).sayi") && oi.includes("oncekiGunTeslimBekleyenSayisi(v.sira, v.gun, baslangic, odenmeyenSayisi)"), "Canlı sıra listesi odenmeyenHesabi ile sayar");
  check(/if \(!Array\.isArray\(cari\) && cariV6Durumu\(\) === "yukleniyor"\) \{\s*li\.textContent = "Yükleniyor…";/.test(oi), "cari okunmadıysa Yükleniyor…");
  check(/listeCiz: \(\) => \{\s*ciz\(false, true\);\s*if \(durum\.istasyon\) \{\s*durum\.istasyon\.ciz\(\);/.test(oku(js, "ofis.js")), "cari gelince liste yeniden çizilir");
}

// ===================================================================== 5) grafik
{
  const g = oku(js, "gosterge.js");
  check(g.includes("cubuk.dataset.kg = gun.kgYazi;") && !g.includes('" · kesin değil"'), "çubuğun üstünde yalnız kilo");
  check(g.includes('sutun.append(el("span", "panel-cubuk-dara", "dara?"));'), "altta dara? işareti duruyor");
  check(/\.panel-cubuklar \{[^}]*align-items: start; \}/.test(oku(yag, "panel.css")), "bütün çubuklar aynı taban çizgisinde (sütunlar üstten, kuyu sabit)");
}

// ===================================================================== 6) açılışta Yükleniyor…
{
  const teslim = H.teslimOzeti(null, null);
  esit(teslim.map((k) => k.deger), ["Yükleniyor…", "Yükleniyor…", "Yükleniyor…"], "Teslim: veri gelmeden 0 kişi yazmaz");
  check(teslim.every((k) => !k.alt.includes("yok")), "Teslim: 'teslim bekleyen yok' yazmaz");
  esit(H.bitenlerOzeti(null, null).map((k) => k.deger), ["Yükleniyor…", "Yükleniyor…", "Yükleniyor…", "Yükleniyor…"], "Bitenler: veri gelmeden 0 kişi yazmaz");
  esit(PM.teslimBosMetni(null), "Yükleniyor…", "boş Teslim notu: veri gelmeden Yükleniyor…");
  esit(PM.teslimBosMetni({ sira: [] }), "Teslim bekleyen müşteri yok.", "veri gelince eski metin");
  const p = oku(js, "panel.js");
  check(p.includes('yeni("p", "panel-bos gizli", teslimBosMetni(null))') && p.includes("bos.textContent = teslimBosMetni(panel.veri);"), "panel.js teslim boş notu veriye bağlı");
  const vg = oku(js, "v6Gunluk.js");
  check(vg.includes('c.sayfa === "teslim" && u.veri ?') && vg.includes('u.veri ? c.ad + " (" + sayilar[c.deger] + ")" : c.ad'), "çiplerde veri gelmeden (0) yok");
}

// ===================================================================== 7) telefon özeti
{
  const v = veri([bitti(1, { yag_kg: null })], { islenen_kg: 200, yag_kg: 0 });
  const rapor = { gunler: [{ gun: "2026-12-21", islenen_kg: 0, yag_kg: 0 }] };
  const yagSatir = H.patronTelefonOzeti({ veri: v, rapor }).find((k) => k.id === "yag");
  esit([yagSatir.deger, yagSatir.fark], ["Yağ yazılmadı", ""], "zeytin işlendi, yağ yok: 'Yağ yazılmadı' (— dünle aynı değil)");
  const v2 = veri([bitti(1)], { islenen_kg: 200, yag_kg: 40 });
  esit(H.patronTelefonOzeti({ veri: v2, rapor }).find((k) => k.id === "yag").deger, "40 lt", "yağ yazılmışsa miktar");
  const v3 = veri([], { islenen_kg: 0, yag_kg: 0 });
  esit(H.patronTelefonOzeti({ veri: v3, rapor }).find((k) => k.id === "yag").deger, "—", "hiç iş yoksa eski gibi —");
}

// ===================================================================== 8) sürüm
{
  esit(SURUM, "zs-110", "surum.js zs-110");
  check(oku(yag, "sw.js").includes('const SURUM = "zs-110";'), "sw.js zs-110");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD19.5 (2–8) dara notu, geliş tarihi, ödeme sayısı, grafik, açılış, telefon, zs-66 (web)");
if (bad) {
  process.exit(1);
}
