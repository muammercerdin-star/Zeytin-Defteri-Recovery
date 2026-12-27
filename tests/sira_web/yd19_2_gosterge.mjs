// YD19.2 — Gösterge paneli patronun ve kâtibin sorularına cevap verir, tekrarlar kalkar (yalnız ekran işi):
// - çekmece "Devir 24.900 + bugün 0"; telefonda devir yeşil "↑" gibi görünmez, dünkü kapanış yoksa fark yok,
// - "Toplam veresiye 19.260 TL · 7 kişi" (Veresiye defterinin aynı hesabı) + "N kayıt okunamadı",
// - "Henüz ödenmeyen" ayrı satır (satirBeklenenUcret; alınan/veresiye ile toplanmaz),
// - "Teslim bekleyen N" menü rozetiyle aynı kaynak, #teslim'e gider,
// - sıra kartında sıradaki müşteri (çözülmüş ad + kilo), "Hat boş · sıradaki başlatılabilir",
// - uyarılar üstte tek yerde, her uyarının kendi düğmesi; T2 Dikkat kutusu ve Kasa & günlük hareketler gizli,
// - Son işlemler "Bugün / Dün / 20.12" (gün başlangıcı ayarıyla), grafikte "Kayıt yok", "sezon" / "7 gün",
// - darası alınmamış biten araç notu, 14 px yazılar, randıman açıklaması birimle, zs-64.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const yag = join(root, "web/sira/yaghane");
const js = join(yag, "js");
const H = await import(pathToFileURL(join(js, "v6Hesap.js")).href);
const O = await import(pathToFileURL(join(js, "ozet.js")).href);
const PM = await import(pathToFileURL(join(js, "panel-menu.js")).href);
const C = await import(pathToFileURL(join(js, "cari.js")).href);
const { SURUM } = await import(pathToFileURL(join(js, "surum.js")).href);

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
function oku(...yol) {
  return readFileSync(join(...yol), "utf8");
}

const GUN = "2026-12-22";
const DUN = "2026-12-21";
const SIMDI = Date.parse("2026-12-22T11:00:00Z"); // 14:00 Türkiye
const trAn = (gun, saatDk) => Date.parse(gun + "T00:00:00Z") - 3 * 3600000 + saatDk * 60000; // Türkiye saatiyle an

function veri(ek = {}) {
  return {
    gun: GUN,
    simdi: SIMDI,
    ayar: { gun_baslangic: "05:00", kapasite_kg_saat: 1000, ucret_kg: 4, yag_birimi: "litre", kasa_acik: 1, kasa_gunu: GUN, ...(ek.ayar || {}) },
    ozet: { bekleyen: 2, bekleyen_kg: 1500, islenen_kg: 1500, yag_kg: 300, biter: "16:00", ...(ek.ozet || {}) },
    sira: ek.sira || [
      { id: 1, sira_no: 1, kod: "1001", durum: "bitti", gun: GUN, kg: 1000, ucret_kg: 5, yag_kg: 200, teslim: null, gelis: trAn(GUN, 480), baslama: trAn(GUN, 490), bitis: trAn(GUN, 560) },
      { id: 2, sira_no: 2, kod: "1002", durum: "bitti", gun: GUN, kg: 500, ucret_kg: null, yag_kg: 100, teslim: null, gelis: trAn(GUN, 500) },
      { id: 3, sira_no: 3, kod: "1003", durum: "bitti", gun: GUN, kg: 700, ucret_kg: 5, yag_kg: 140, teslim: trAn(GUN, 600) },
      { id: 4, sira_no: 7, kod: "1004", durum: "bitti", gun: DUN, kg: 250, ucret_kg: null, yag_kg: 50, teslim: null },
      { id: 5, sira_no: 4, kod: "1005", durum: "sirada", konum: 2, kg: 600, tahmini: "15:00" },
      { id: 6, sira_no: 5, kod: "1006", durum: "sirada", konum: 1, kg: 850, tahmini: "14:30" },
      { id: 7, sira_no: 6, kod: "1007", durum: "iptal", gun: GUN, kg: 300 },
    ],
    ...(ek.kok || {}),
  };
}

// ===================================================================== 1) Çekmece: devir metni
esit(H.kasaDevirMetni({ devir: 2490000, cozulemedi: false }, 0), "Devir 24.900 + bugün 0", "devir + bugün 0");
esit(H.kasaDevirMetni({ devir: 2490000, cozulemedi: false }, 150050), "Devir 24.900 + bugün 1.500,50", "devir + bugünkü nakit");
esit(H.kasaDevirMetni({ devir: 2490000, cozulemedi: false }, -50000), "Devir 24.900 − bugün 500", "bugünkü nakit eksiyse eksi");
esit(H.kasaDevirMetni({ devir: null, cozulemedi: true }, 10000), "dünden kalan para yazılmadı", "devir okunamadı");
esit(H.kasaDevirMetni(null, 10000), "dünden kalan para yazılmadı", "önceki kapanış yok");
{
  const k = H.v6UstKartlar(veri(), [], false, { devir: 2490000, cozulemedi: false })[2];
  esit([k.deger, k.devir], ["Çekmecedeki nakit: 24.900 TL", "Devir 24.900 + bugün 0"], "kasa kartı: 24.900 TL altında devir satırı");
  check(k.alt.includes("Havale: 0 TL"), "kasa kartında havale her zaman görünür (kaldırılan kutudan)");
  const kSatirsiz = H.v6UstKartlar(veri(), null, false, { devir: 2490000, cozulemedi: false })[2];
  esit(kSatirsiz.devir, "", "kasa okunmadıysa devir satırı yok");
}
{
  const oz = H.patronTelefonOzeti({
    veri: veri(),
    kasaSatirlari: [],
    gunDevri: { devir: 2490000, cozulemedi: false },
    dunKasaSatirlari: [],
    dunKapanis: null,
    cariHareketler: [],
  });
  const nakit = oz.find((x) => x.id === "nakit");
  esit([nakit.deger, nakit.fark, nakit.yon, nakit.alt], ["24.900 TL", "", "", "Devir 24.900 + bugün 0"], "telefon: dünkü kapanış yoksa fark hiç yok, devir ↑ gibi görünmez");
  const kapanisli = H.patronTelefonOzeti({
    veri: veri(),
    kasaSatirlari: [],
    gunDevri: { devir: 2490000, cozulemedi: false },
    dunKapanis: { gun: DUN, sayilan_kurus: 2490000, cozulemedi: false },
    cariHareketler: [],
  }).find((x) => x.id === "nakit");
  check(kapanisli.yon !== "artis" && !kapanisli.fark.includes("↑"), "telefon: dünkü kapanış varken de yeşil ↑ yok");
  esit(kapanisli.fark, "dünkü kapanış 24.900 TL", "telefon: dünkü kapanış yansız bilgi");
}

// ===================================================================== 2) Toplam veresiye (Veresiye defterinin aynı hesabı)
{
  const ureticiler = [1, 2, 3, 4, 5, 6, 7, 8].map((id) => ({ id, ad: "Ü" + id }));
  const tutarlar = [500000, 400000, 300000, 250000, 200000, 150000, 126000];
  const hareketler = tutarlar.map((t, i) => ({ id: i + 1, uretici_id: i + 1, tur: "SIKIM", yon: "B", tutar_kurus: t, zaman: SIMDI - i * 1000 }));
  hareketler.push({ id: 20, uretici_id: 8, tur: "TAHSILAT", yon: "A", tutar_kurus: 30000, zaman: SIMDI });
  hareketler.push({ id: 21, uretici_id: 1, tur: "SIKIM", yon: "B", cozulemedi: true, zaman: SIMDI });
  const b = C.borclular(ureticiler, hareketler);
  const oz = { toplamKurus: b.toplam, kisi: b.liste.length, okunamayan: C.bakiye(hareketler).eksik };
  const v = H.veresiyeToplamMetni(oz);
  esit(v.metin, "Toplam veresiye 19.260 TL · 7 kişi", "toplam veresiye metni (alacaklı sayılmaz)");
  esit(v.not, "1 kayıt okunamadı", "okunamayan kayıt notu");
  esit(H.veresiyeToplamMetni({ ...oz, okunamayan: 0 }).not, "", "okunamayan yoksa not yok");
  esit(H.veresiyeToplamMetni(null), null, "cari yüklenmediyse veresiye metni yok");
  const serit = H.bekleyenlerSeridi(veri(), [], oz);
  const ver = serit.find((k) => k.id === "veresiye");
  esit([ver.metin, ver.not, ver.href], ["Toplam veresiye 19.260 TL · 7 kişi", "1 kayıt okunamadı", "#cari"], "bilgisayar: şeritte toplam veresiye + not");
  const tel = H.patronTelefonOzeti({ veri: veri(), kasaSatirlari: [], cariHareketler: [], veresiyeOzeti: oz }).find((x) => x.id === "toplam-veresiye");
  esit([tel.etiket, tel.deger, tel.alt], ["Toplam veresiye", "19.260 TL", "7 kişi · 1 kayıt okunamadı"], "telefon: toplam veresiye satırı");
  const kapali = veri({ ayar: { kasa_acik: 0 } });
  check(!H.bekleyenlerSeridi(kapali, null, null).some((k) => k.id === "veresiye"), "kasa kapalıyken veresiye satırı yok");
  check(!H.patronTelefonOzeti({ veri: kapali }).some((k) => k.id === "toplam-veresiye"), "kasa kapalıyken telefonda veresiye satırı yok");
  const kasaJs = oku(js, "kasa.js");
  const fn = kasaJs.slice(kasaJs.indexOf("export function kasaVeresiyeOzeti"), kasaJs.indexOf("export async function kiloDuzeltmeCarisi"));
  check(fn.includes("borclular(k.ureticiler, k.hareketler)") && fn.includes("bakiye(k.hareketler).eksik"), "kasaVeresiyeOzeti Veresiye defterinin mevcut hesabını kullanır");
  check(!/api\(|await|k\.[a-zA-Z]+ =/.test(fn), "kasaVeresiyeOzeti salt okunur (istek ve atama yok)");
  const cariCiz = kasaJs.slice(kasaJs.indexOf("function cariCiz"), kasaJs.indexOf("function cariCiz") + 1400);
  check(cariCiz.includes("borclular(k.ureticiler, k.hareketler") && cariCiz.includes('"Toplam veresiye", tlYaz(b.toplam)'), "Veresiye defteri sayfası da aynı borclular().toplam'ı yazar");
}

// ===================================================================== 3) Henüz ödenmeyen + 4) teslim bekleyen
{
  const v = veri();
  // 1000 × 5 = 5.000 · 500 × 4 (ayar) = 2.000 · dünkü 250 × 4 = 1.000 · teslim edilen düşer → 8.000 TL
  const od = H.henuzOdenmeyen(v, []);
  esit([od.tl, od.deger, od.alt], [8000, "8.000 TL", "teslim edilmemiş 3 işin sıkım ücreti"], "henüz ödenmeyen: teslim edilmemiş biten işler");
  const cari = [
    { id: 1, sira_id: 1, uretici_id: 1, tur: "SIKIM", yon: "B", tutar_kurus: 500000, zaman: SIMDI },
    { id: 2, sira_id: 1, uretici_id: 1, tur: "TAHSILAT", yon: "A", tutar_kurus: 500000, zaman: SIMDI },
  ];
  esit(H.henuzOdenmeyen(v, cari).tl, 3000, "ödenmiş iş (cari) ödenmeyene girmez");
  const tek = v.sira.filter(PM.teslimBekliyor);
  let elle = 0;
  const harita = O.siraCariHaritasi([]);
  for (const s of tek) {
    elle += O.satirBeklenenUcret(s, v.ayar.ucret_kg, harita);
  }
  esit(od.tl, elle, "ödenmeyen ozet.satirBeklenenUcret ile aynı");
  const teslimKarti = H.teslimOzeti(v, []).find((k) => k.id === "teslim-ucret");
  esit(teslimKarti.deger, od.deger, "Teslim sayfasındaki beklenen sıkım ücretiyle aynı");
  const serit = H.bekleyenlerSeridi(v, [], { toplamKurus: 100000, kisi: 1, okunamayan: 0 });
  esit(serit.map((k) => k.id), ["teslim", "odenmeyen", "veresiye"], "şerit sırası: teslim bekleyen, ödenmeyen, veresiye");
  const odK = serit.find((k) => k.id === "odenmeyen");
  esit(odK.metin, "Henüz ödenmeyen 8.000 TL", "ödenmeyen ayrı satır");
  check(!odK.metin.includes("1.000") && !serit.find((k) => k.id === "veresiye").metin.includes("8.000"), "ödenmeyen veresiye ile toplanmaz");
  const kazanc = H.bugunKazancOzeti({ veri: v, bugunKasa: [], cariHareketler: [] });
  check(!kazanc.kalemler.some((k) => k.id === "odenmeyen"), "ödenmeyen alınan/veresiye kalemlerine eklenmez");
  const ts = serit.find((k) => k.id === "teslim");
  const rozet = PM.rozetSayilari(v, { borclu: 0 }).teslim;
  esit([ts.metin, ts.href, H.teslimBekleyenSayisi(v)], ["Teslim bekleyen " + rozet, "#teslim", rozet], "teslim bekleyen sayısı menü rozetiyle aynı, #teslim'e gider");
  esit(rozet, 3, "teslim bekleyen 3 (dünkü dahil, iptal ve teslim edilen hariç)");
  const ucretsiz = veri({ ayar: { ucret_kg: null }, sira: [{ id: 9, sira_no: 1, kod: "1", durum: "bitti", gun: GUN, kg: 100, ucret_kg: null, teslim: null }] });
  esit(H.henuzOdenmeyen(ucretsiz, []).deger, "—", "ücret bilinmiyorsa —");
}

// ===================================================================== 5) Sıradaki
{
  const v = veri();
  const adlar = new Map([[6, "Deneme Üretici"]]);
  const k = H.v6UstKartlar(v, null, false, null, null, null, adlar)[0];
  esit([k.satir, k.satirAlt], ["Hat boş · sıradaki başlatılabilir", "Sıradaki: Deneme Üretici · 850 kg"], "hat boş + sıradakinin adı ve kilosu (konuma göre)");
  esit(H.siradakiMetni(v, null), "Sıradaki: Sıra 5 · Kod 1006 · 850 kg", "ad çözülmediyse sıra no ve kod");
  const isleniyor = veri();
  isleniyor.sira[4].durum = "isleniyor";
  isleniyor.sira[4].baslama = SIMDI - 600000;
  const k2 = H.v6UstKartlar(isleniyor, null, false, null, null, null, adlar)[0];
  esit([k2.satir, k2.satirAlt], ["Hatta: Sıra 4 · Kod 1005", "Sıradaki: Deneme Üretici · 850 kg"], "hatta işlenen varken sıradaki yine görünür");
  const bos = veri({ sira: [] });
  esit([H.v6UstKartlar(bos, null, false)[0].satir, H.v6UstKartlar(bos, null, false)[0].satirAlt], ["Hatta: işlenen yok", ""], "kimse yoksa sıradaki satırı yok");
  const durakli = veri({ ayar: { duraklama: SIMDI } });
  esit(H.v6UstKartlar(durakli, null, false)[0].satir, "Hat boş · sıra duraklatıldı", "duraklamada başlatılabilir denmez");
  const gs = oku(js, "gosterge.js");
  const adFn = gs.slice(gs.indexOf("export function gostergeAdlari"), gs.indexOf("export function gostergeAdlari") + 200);
  check(adFn.includes("return new Map(g.adlar);") && !/api\(|await/.test(adFn), "gostergeAdlari salt okunur kopya (istek yok)");
}

// ===================================================================== 6) Uyarılar: tek yer, her uyarının kendi düğmesi
{
  const v = veri({
    ayar: { kantar_acik: 1, bakim_acik: 1, bakim_uyari: [{ ad: "Dekantör", kalan_saat: 4 }, { ad: "Separatör", kalan_saat: 2.5 }] },
    kok: { isabet: { n: 12, ort_mutlak_dk: 60 } },
  });
  v.sira = [];
  for (let i = 0; i < 5; i++) {
    v.sira.push({ id: 10 + i, sira_no: i + 1, kod: "20" + i, durum: "bitti", gun: GUN, kg: 1000, baslama: SIMDI - (i + 2) * 3600000, bitis: SIMDI - (i + 1) * 3600000, teslim: SIMDI });
  }
  v.sira.push({ id: 30, sira_no: 9, kod: "3000", durum: "bitti", gun: GUN, kg: 900, brut_kg: 3400, dara_kg: null, gelis: SIMDI - 3600000, teslim: null });
  const ham = O.dikkatUyarilari(v, "yok", SIMDI);
  const uy = H.v6Uyarilar(v, "yok", SIMDI);
  esit(uy.length, ham.length, "her uyarı ayrı satır (birleştirilmez)");
  check(uy.length >= 5, "örnekte en az 5 uyarı (" + uy.length + ")");
  check(uy.every((u) => u.dugme && /^#[a-z]+$/.test(u.dugme.href) && u.dugme.ad.endsWith("→")), "her uyarının kendi düğmesi var");
  esit(uy.find((u) => u.tur === "kantar").dugme, { href: "#kantar", ad: "Darayı onayla →" }, "kantar uyarısının düğmesi #kantar");
  esit(uy.find((u) => u.tur === "anahtar").dugme.href, "#anahtar", "anahtar uyarısının düğmesi #anahtar");
  esit(uy.find((u) => u.tur === "isabet").dugme, { href: "#ayarlar", ad: "Ayarlar ve tarife →" }, "bağlantısız uyarıya da düğme (isabet → #ayarlar)");
  esit(uy.filter((u) => u.tur === "bakim").map((u) => u.dugme.href), ["#bakim", "#bakim"], "iki bakım uyarısı iki ayrı düğme");
  esit(uy.find((u) => u.tur === "kantar").baslik, "Dara (boş araç tartısı) bekleyen araçlar", "dara kısa açıklaması");
  esit(H.v6Uyarilar(veri(), "tamam", SIMDI), [], "uyarı yoksa liste boş");
  const gs = oku(js, "v6Gosterge.js");
  const ciz = gs.slice(gs.indexOf("function dikkatCiz"), gs.indexOf("function bekleyenlerCiz"));
  check(/for \(const u of uyarilar\) \{[\s\S]*baglanti\(u\.dugme\.href, u\.dugme\.ad\)[\s\S]*\}/.test(ciz), "çizimde düğme her uyarının döngüsü içinde");
  check(!gs.includes("dikkatSeridi("), "tek satırlık eski şerit (tek düğme) kullanılmaz");
  check(gs.indexOf("ozet.before(dikkat, patronOzet, ust, bekleyenler, kazanc)") > 0, "uyarılar en üstte (özet ve kartlardan önce)");
  const css = oku(yag, "v6.css");
  check(css.includes("html.yeni-panel.v6 #ozet-dikkat { display: none; }"), "T2 Dikkat kutusu yeni görünümde gizli");
  const panelCss = oku(yag, "panel.css");
  check(!/^\s*#ozet-dikkat[^{]*\{[^}]*display: none/m.test(panelCss), "panel.css (eski/ortak) Dikkat kutusunu gizlemez");
}

// ===================================================================== 7) Tekrarlar kalkar, işlev taşıyanlar kalır
{
  const gs = oku(js, "v6Gosterge.js");
  const css = oku(yag, "v6.css");
  check(!gs.includes('altSutun("v6-ozet-kasa"') && !gs.includes('$("ozet-kasa")'), "Kasa & günlük hareketler kutusu kurulmaz");
  check(css.includes("html.yeni-panel.v6 #ozet-kasa { display: none; }"), "#ozet-kasa yeni görünümde gizli (DOM'da kalır)");
  check(css.includes("html.yeni-panel.v6 #ozet-hat .panel-ozet-git,") && css.includes("html.yeni-panel.v6 #ozet-hat .panel-ozet-bos { display: none; }"), "hat durumunun tekrar eden bağlantısı ve boş yazıları gizli");
  check(css.includes("html.yeni-panel.v6 #ozet-hat.v6-hat-bos { display: none; }") && gs.includes('hat.classList.toggle("v6-hat-bos", !dolu)'), "işlenen ve sıradaki yoksa hat bölümü tümden gizli");
  check(!/(panel-hat-bitti|panel-ilerleme|panel-siradakiler|panel-hat-simdi)[^{]*\{[^}]*display: none/.test(css), "Bitti · yağı yaz, ilerleme çubuğu ve sıradakiler gizlenmez");
  const u = H.v6UstKartlar(veri(), [], false, null, null, { depo: { hareketler: [], tanklar: [] } })[1];
  check(u.alt.startsWith("Bugün alınan hak yağı: "), "bugün alınan hak yağı üretim kartında her zaman (" + u.alt + ")");
  esit(H.v6UstKartlar(veri(), [], false)[1].alt, "Bugün alınan hak yağı: —", "hak yağı bilinmiyorsa —");
}

// ===================================================================== 8) Son işlemler gün başlıkları
{
  const olaylar = [
    { zaman: trAn(GUN, 600), saat: "10:00", metin: "a" },
    { zaman: trAn(GUN, 330), saat: "05:30", metin: "b" },
    { zaman: trAn(GUN, 270), saat: "04:30", metin: "c" },
    { zaman: trAn(DUN, 720), saat: "12:00", metin: "d" },
    { zaman: trAn("2026-12-20", 720), saat: "12:00", metin: "e" },
  ];
  const g5 = O.islemGunGruplari(olaylar, GUN, "05:00");
  esit(g5.map((x) => x.baslik), ["Bugün", "Dün", "20.12"], "gün başlıkları Bugün / Dün / 20.12");
  esit(g5.map((x) => x.olaylar.map((o) => o.metin).join("")), ["ab", "cd", "e"], "05:00 gün başlangıcında 04:30 düne yazılır");
  const g0 = O.islemGunGruplari(olaylar, GUN, "00:00");
  esit(g0.map((x) => x.olaylar.map((o) => o.metin).join("")), ["abc", "d", "e"], "00:00 gün başlangıcında 04:30 bugüne yazılır");
  esit(O.islemGunGruplari([], GUN, "05:00"), [], "olay yoksa grup yok");
  const gs = oku(js, "gosterge.js");
  check(gs.includes("islemGunGruplari(olaylar, g.veri.gun, gunBaslangic)") && gs.includes('el("h4", "panel-islem-gun", grup.baslik)'), "Son işlemler gün başlıklarıyla çizilir");
  const sonuc = O.sonIslemler(veri(), new Map());
  const gr = O.islemGunGruplari(sonuc, GUN, "05:00");
  esit(gr.reduce((t, x) => t + x.olaylar.length, 0), sonuc.length, "gruplama olay kaybetmez");
}

// ===================================================================== 9) Grafik: "Kayıt yok", "sezon" / "7 gün", telefonda kg
{
  const rapor = { gunler: [{ gun: "2026-12-19", islenen_kg: 2000, yag_kg: 400, yagli_kg: 2000 }] };
  const seri = O.haftalikSeri(rapor, GUN, O.bugunToplami(veri()));
  const bul = (g) => seri.gunler.find((x) => x.gun === g);
  esit([bul("2026-12-19").kayitYok, bul("2026-12-19").kgYazi], [false, "2.000 kg"], "kayıtlı gün kilo");
  esit([bul(DUN).kayitYok, bul(DUN).kgYazi], [true, "Kayıt yok"], "kaydı olmayan gün Kayıt yok");
  esit(bul(GUN).kayitYok, false, "bugün canlı veriden (Kayıt yok değil)");
  const gs = oku(js, "gosterge.js");
  check(!/Kapalı/.test(gs) && !/Kapalı/.test(oku(js, "ozet.js")), "grafikte Kapalı yazısı yok");
  check(gs.includes('" (7 gün)"'), "haftalık yağsız notunda 7 gün");
  const sezon = H.v6UstKartlar(veri({ ozet: { sezon_randiman: 4.5, sezon_yagsiz: 3 } }), null, false)[1].satirEk;
  esit(sezon, "Sezon ortalaması: 4,5 kg/lt (yağı yazılmamış 3 kayıt · sezon)", "sezon yağsız notunda sezon");
  const css = oku(yag, "v6.css");
  check(/@media \(max-width: 600px\) \{\s*html\.yeni-panel\.v6 \.panel-cubuk::before \{[^}]*white-space: nowrap;/.test(css), "telefonda grafik kilosu alt satıra düşmez");
}

// ===================================================================== 10) Darasız brüt notu
{
  const v = veri({ ayar: { kantar_acik: 1 } });
  v.sira.push({ id: 40, sira_no: 10, kod: "4000", durum: "bitti", gun: GUN, kg: 900, brut_kg: 3400, dara_kg: null, teslim: null });
  v.sira.push({ id: 41, sira_no: 11, kod: "4001", durum: "bitti", gun: GUN, kg: 800, brut_kg: 3300, dara_kg: null, teslim: null });
  v.sira.push({ id: 42, sira_no: 12, kod: "4002", durum: "sirada", konum: 5, kg: 800, brut_kg: 3300, dara_kg: null });
  v.sira.push({ id: 43, sira_no: 13, kod: "4003", durum: "bitti", gun: GUN, kg: 800, brut_kg: 3300, dara_kg: 2500, teslim: null });
  esit(H.darasizBitenSayisi(v), 2, "yalnız bugün biten ve darası alınmamış araçlar");
  esit(H.v6UstKartlar(v, null, false)[1].not, "2 aracın darası bekliyor, kesin değil", "üretim kartında kilo notu");
  esit(H.patronTelefonOzeti({ veri: v }).find((x) => x.id === "zeytin").alt, "2 aracın darası bekliyor, kesin değil", "telefon zeytin satırında not");
  esit(H.v6UstKartlar(veri(), null, false)[1].not, "", "darasız yoksa not yok");
}

// ===================================================================== 11) Yazı boyu ve açıklamalar
{
  const css = oku(yag, "v6.css");
  check(css.includes("html.yeni-panel.v6 .v6-kazanc-kiyas { font-size: 14px;"), "Dün / Geçen hafta 14 px");
  check(css.includes("html.yeni-panel.v6 .v6-kazanc-ad { font-size: 14px;"), "Net ve öteki kalem adları 14 px");
  esit(H.randimanAciklamasi(veri()), "Randıman: 1 lt yağ için kaç kg zeytin", "randıman açıklaması (litre)");
  esit(H.randimanAciklamasi(veri({ ayar: { yag_birimi: "kg" } })), "Randıman: 1 kg yağ için kaç kg zeytin", "randıman açıklaması birimle (kg)");
  esit(H.v6UstKartlar(veri(), null, false)[1].ipucu, "Randıman: 1 lt yağ için kaç kg zeytin", "üretim kartında randıman açıklaması");
  // 390 px: YD19.2 kurallarında yana taşıracak sabit genişlik yok
  const yeni = css.split("}").filter((r) => /v6-bekleyen|v6-uyari|v6-dikkat|v6-ust-devir|v6-ust-not|v6-ust-ipucu|panel-islem-gun|panel-cubuk/.test(r));
  const sabit = yeni.filter((r) => /(^|[^-])(min-)?width:\s*[0-9]{3,}px|minmax\([0-9]+px/.test(r));
  esit(sabit, [], "YD19.2 kurallarında sabit genişlik yok (390 px)");
  check(css.includes("minmax(min(100%, 220px), 1fr)"), "bekleyenler şeridi dar ekranda tek sütuna iner");
}

// ===================================================================== 12) Kurallar: yeni istek yok, yalnız textContent, eski görünüm
{
  const gs = oku(js, "v6Gosterge.js");
  const hs = oku(js, "v6Hesap.js");
  check(!/\bapi\(|fetch\(/.test(gs) && !/\bapi\(|fetch\(/.test(hs), "v6Gosterge / v6Hesap yeni sunucu isteği atmaz");
  check(!/innerHTML|insertAdjacentHTML|outerHTML/.test(gs), "v6Gosterge yalnız textContent / el() ile yazar");
  const css = oku(yag, "v6.css");
  const kurallar = css.replace(/\/\*[\s\S]*?\*\//g, "").split("}").map((r) => r.split("{")[0].trim()).filter((r) => r && !r.startsWith("@"));
  check(kurallar.every((r) => r.split(",").every((s) => s.trim().startsWith("html.yeni-panel") || s.trim().startsWith("@media"))), "v6.css kuralları yalnız yeni görünümde");
  esit(SURUM, "zs-101", "surum.js = zs-101");
  check(oku(yag, "sw.js").includes('const SURUM = "zs-101";'), "sw.js = zs-101");
}

// ===================================================================== 13) Sahte DOM ile gerçek çizim (v6Gosterge)
{
  const kayit = new Map();
  function sahte(tag) {
    const e = {
      tagName: String(tag).toUpperCase(),
      _id: "",
      _metin: "",
      cocuklar: [],
      ebeveyn: null,
      dataset: {},
      oz: {},
      className: "",
      href: "",
      get id() {
        return e._id;
      },
      set id(v) {
        e._id = String(v);
        kayit.set(e._id, e);
      },
      get textContent() {
        return e._metin + e.cocuklar.map((c) => (typeof c === "string" ? c : c.textContent)).join("");
      },
      set textContent(v) {
        e._metin = String(v);
        e.cocuklar = [];
      },
      classList: {
        _s: () => new Set(e.className.split(/\s+/).filter(Boolean)),
        contains: (x) => e.classList._s().has(x),
        add: (x) => {
          const s2 = e.classList._s();
          s2.add(x);
          e.className = [...s2].join(" ");
        },
        toggle: (x, acik) => {
          const s2 = e.classList._s();
          const ol = acik === undefined ? !s2.has(x) : Boolean(acik);
          if (ol) {
            s2.add(x);
          } else {
            s2.delete(x);
          }
          e.className = [...s2].join(" ");
          return ol;
        },
      },
      setAttribute: (k, v) => {
        e.oz[k] = String(v);
      },
      getAttribute: (k) => (k in e.oz ? e.oz[k] : null),
      addEventListener() {},
      append: (...c) => {
        for (const x of c) {
          if (x && typeof x === "object") {
            if (x.ebeveyn) {
              x.ebeveyn.cocuklar = x.ebeveyn.cocuklar.filter((y) => y !== x);
            }
            x.ebeveyn = e;
          }
          e.cocuklar.push(typeof x === "object" ? x : String(x));
        }
      },
      before: (...c) => {
        const ata = e.ebeveyn;
        const i = ata.cocuklar.indexOf(e);
        for (const x of c) {
          x.ebeveyn = ata;
        }
        ata.cocuklar.splice(i, 0, ...c);
      },
      querySelector: (sec) => tumu(e).find((x) => sec.startsWith(".") && x.classList.contains(sec.slice(1))) || null,
    };
    return e;
  }
  function tumu(e) {
    const out = [];
    for (const c of e.cocuklar) {
      if (typeof c === "object") {
        out.push(c, ...tumu(c));
      }
    }
    return out;
  }
  const oncekiDoc = globalThis.document;
  globalThis.document = {
    hidden: true,
    documentElement: sahte("html"),
    createElement: (t) => sahte(t),
    getElementById: (id) => kayit.get(id) || null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
  };
  const kap = sahte("section");
  const ozet = sahte("div");
  ozet.className = "panel-ozet";
  const hat = sahte("section");
  hat.id = "ozet-hat";
  const depo = sahte("section");
  depo.id = "ozet-depo";
  ozet.append(hat);
  kap.append(ozet, depo);
  const G = await import(pathToFileURL(join(js, "v6Gosterge.js")).href);
  G.v6GostergeKur(kap);
  const v = veri({ ayar: { kantar_acik: 1, bakim_acik: 1, bakim_uyari: [{ ad: "Dekantör", kalan_saat: 4 }] } });
  v.sira.push({ id: 40, sira_no: 10, kod: "4000", durum: "bitti", gun: GUN, kg: 900, brut_kg: 3400, dara_kg: null, teslim: null, gelis: SIMDI - 3600000 });
  G.v6GostergeVerisi(v, "yok", null);
  G.v6GostergeSayfa("ozet");
  const ust = kap.cocuklar.filter((c) => typeof c === "object").map((c) => c.id || c.className);
  esit(ust.slice(0, 5), ["v6-dikkat", "patron-telefon-ozet", "v6-ust-kartlar", "v6-bekleyenler", "v6-bugun-kazanc"], "çizim: uyarılar en üstte, sonra özet, kartlar, bekleyenler");
  const uyarilar = tumu(kayit.get("v6-dikkat")).filter((x) => x.tagName === "LI");
  check(uyarilar.length === 3, "çizim: 3 uyarı ayrı satır (" + uyarilar.length + ")");
  check(uyarilar.every((li) => tumu(li).filter((x) => x.tagName === "A" && x.href.startsWith("#")).length === 1), "çizim: her uyarı satırında tam bir kendi düğmesi");
  esit(uyarilar.map((li) => tumu(li).find((x) => x.tagName === "A").href), ["#anahtar", "#kantar", "#bakim"], "çizim: düğme adresleri uyarıya göre");
  const bek = kayit.get("v6-bekleyenler");
  const teslimA = tumu(bek).find((x) => x.tagName === "A" && x.href === "#teslim");
  esit(teslimA && teslimA.textContent, "Teslim bekleyen 4 →", "çizim: Teslim bekleyen N → #teslim");
  check(bek.textContent.includes("Henüz ödenmeyen") && bek.textContent.includes("Toplam veresiye —"), "çizim: ödenmeyen ve (cari yüklenmemiş) veresiye satırı");
  const sira = kayit.get("v6-kart-sira").textContent;
  check(sira.includes("Hat boş · sıradaki başlatılabilir") && sira.includes("Sıradaki: Sıra 5 · Kod 1006 · 850 kg"), "çizim: sıra kartında hat boş ve sıradaki");
  check(kayit.get("v6-kart-uretim").textContent.includes("1 aracın darası bekliyor, kesin değil"), "çizim: üretim kartında darasız notu");
  check(!hat.classList.contains("v6-hat-bos"), "çizim: sırada bekleyen varken hat bölümü görünür");
  check(!kayit.has("v6-ozet-kasa") && !kayit.has("v6-kasa-sekil"), "çizim: Kasa & günlük hareketler kutusu yok");
  const bos = veri({ sira: [] });
  G.v6GostergeVerisi(bos, "tamam", null);
  check(hat.classList.contains("v6-hat-bos"), "çizim: işlenen ve sıradaki yoksa hat bölümü gizli");
  check(kayit.get("v6-dikkat").classList.contains("gizli"), "çizim: uyarı yokken uyarı yeri gizli");
  globalThis.document = oncekiDoc;
}

// ---------------------------------------------------------------- fark rengi: anlamına göre
esit(["zeytin", "yag", "kart"].map((id) => H.farkAnlami(id, "artis")), ["iyi", "iyi", "iyi"], "renk: zeytin, yağ, kart artışı iyi");
esit(["randiman", "veresiye", "masraf"].map((id) => H.farkAnlami(id, "artis")), ["kotu", "kotu", "kotu"], "renk: randıman (kg/lt), veresiye, masraf artışı kötü");
esit([H.farkAnlami("masraf", "azalis"), H.farkAnlami("zeytin", "azalis"), H.farkAnlami("masraf", "ayni"), H.farkAnlami("nakit", "")], ["iyi", "kotu", "", ""], "renk: masraf azalışı iyi, zeytin azalışı kötü, değişmeyen renksiz");

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD19.2 gösterge (web)");
process.exit(bad ? 1 : 0);
