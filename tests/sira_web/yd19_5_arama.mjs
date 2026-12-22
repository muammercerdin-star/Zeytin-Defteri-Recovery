// YD19.5 (1) — arama doğru işi bulsun:
// Aramaya yazınca sayfa değişmez; kutunun altında sonuç listesi açılır. Her satır: sıra no, kod, ad (varsa), durum ve TEK
// düğme (Sırada/İşleniyor → "Canlı sırada göster", Yağ yazılmadı → "Teslim sayfasında göster", Teslim bekliyor →
// "Teslim et →", Teslim edildi/İptal → "Bitenler'de göster"). Sıralama: teslim bekleyen, işleniyor, sırada, yağ
// yazılmadı, teslim edildi, iptal; en çok 8 satır. Destek oturumunda ad yok; gidilemeyen sayfaya düğme yok.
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

const AH = await import(pathToFileURL(join(js, "aramaHesap.js")).href);
const PM = await import(pathToFileURL(join(js, "panel-menu.js")).href);

/** Kaynaktaki bir işlevin gövdesi (bir sonraki üst düzey "function"a kadar). */
function islevGovdesi(kaynak, ad) {
  const bas = kaynak.search(new RegExp("(async )?function " + ad + "\\("));
  if (bas < 0) {
    return "";
  }
  const sonraki = kaynak.slice(bas + 10).search(/\n(async )?function |\nexport /);
  return sonraki < 0 ? kaynak.slice(bas) : kaynak.slice(bas, bas + 10 + sonraki);
}

const T = Date.parse("2026-12-22T09:00:00+03:00");
const satir = (id, ek) => ({ id, sira_no: id, kod: String(4800 + id), gelis: T + id * 60000, ...ek });
const sira = [
  satir(1, { durum: "bitti", yag_kg: 40, teslim: T + 3600000, bitis: T + 1800000 }), // teslim edildi
  satir(2, { durum: "sirada" }),
  satir(3, { durum: "iptal" }),
  satir(4, { durum: "bitti", yag_kg: null, teslim: null, bitis: T + 1900000 }), // yağ yazılmadı
  satir(5, { durum: "isleniyor" }),
  satir(6, { durum: "bitti", yag_kg: 30, teslim: null, bitis: T + 2000000 }), // teslim bekliyor
  satir(7, { durum: "sirada" }),
];
const adlar = { 1: "Ali Kaya", 2: "Ali Veli", 3: "Ali Can", 4: "Ali Er", 5: "Ali Ak", 6: "Ali Uz", 7: "Ayşe Tan" };
const adOf = (s) => adlar[s.id] || "";

// ===================================================================== durum ve eşleme
{
  esit(sira.map(AH.aramaDurumu), ["teslimEdildi", "sirada", "iptal", "yagsiz", "isleniyor", "teslim", "sirada"], "durum anahtarları");
  esit(
    AH.ARAMA_DURUM_SIRASI.map((d) => AH.ARAMA_DURUM_ADLARI[d]),
    ["Teslim bekliyor", "İşleniyor", "Sırada", "Yağ yazılmadı", "Teslim edildi", "İptal"],
    "durum adları ve sıra"
  );
  esit(AH.aramaDurumu({ durum: "bitti", yag_kg: 0, teslim: null }), "yagsiz", "yağ 0 ise yağ yazılmadı");
  esit(AH.aramaDurumu({ durum: "bilinmeyen" }), null, "bilinmeyen durum listeye girmez");
}

// ===================================================================== sıralama ve sınır
{
  const r = AH.aramaSonuclari(sira, adOf, "ali", () => "");
  esit(r.satirlar.map((x) => x.s.id), [6, 5, 2, 4, 1, 3], "sıralama: teslim bekleyen, işleniyor, sırada, yağ yazılmadı, teslim edildi, iptal");
  esit(r.satirlar.map((x) => x.durumAd), ["Teslim bekliyor", "İşleniyor", "Sırada", "Yağ yazılmadı", "Teslim edildi", "İptal"], "satır durum yazıları");
  esit([r.toplam, r.fazla], [6, 0], "Ayşe eşleşmez; fazla yok");
  const kod = AH.aramaSonuclari(sira, adOf, "4806", () => "");
  esit(kod.satirlar.map((x) => x.s.id), [6], "kodla arama (mevcut aramaEslesir)");
  const no = AH.aramaSonuclari(sira, adOf, "7", () => "");
  esit(no.satirlar.map((x) => x.s.id), [7], "sıra no ile arama");
  const plaka = AH.aramaSonuclari(sira, () => "", "35 ab", (s) => (s.id === 2 ? "35 AB 123" : ""));
  esit(plaka.satirlar.map((x) => x.s.id), [2], "plakayla arama");
  const cok = [];
  for (let i = 1; i <= 11; i++) {
    cok.push(satir(i, { durum: "sirada" }));
  }
  const s11 = AH.aramaSonuclari(cok, () => "Veli", "veli", () => "");
  esit([s11.satirlar.length, s11.fazla, AH.aramaFazlaMetni(s11.fazla)], [8, 3, "3 sonuç daha, biraz daha yaz"], "en çok 8 satır; fazlası için not");
  esit(s11.satirlar.map((x) => x.s.sira_no), [1, 2, 3, 4, 5, 6, 7, 8], "sıradakiler sıra numarasına göre");
  esit(AH.aramaFazlaMetni(0), "", "fazla yoksa not yok");
  esit(AH.aramaSonuclari(sira, adOf, "zzz", () => "").satirlar.length, 0, "eşleşme yok");
  esit(AH.ARAMA_SONUC_YOK, "Bu aramaya uyan kayıt yok (bugün ve teslim bekleyenler)", "boş sonuç metni");
  esit(AH.aramaSatirKimligi(sira[5]), "#6 · 4806", "satırda sıra no ve kod");
}

// ===================================================================== durum → tek düğme
{
  const tamErisim = { sayfalar: ["ozet", "sira", "teslim", "bitenler"], teslimEkrani: true };
  const ad = (durum, erisim = tamErisim) => {
    const d = AH.aramaDugmesi(durum, { id: 6 }, erisim);
    return d ? d.ad : null;
  };
  esit(ad("sirada"), "Canlı sırada göster", "Sırada → Canlı sırada göster");
  esit(ad("isleniyor"), "Canlı sırada göster", "İşleniyor → Canlı sırada göster");
  esit(ad("yagsiz"), "Teslim sayfasında göster", "Yağ yazılmadı → Teslim sayfasında göster");
  esit(ad("teslim"), "Teslim et →", "Teslim bekliyor → Teslim et →");
  esit(ad("teslimEdildi"), "Bitenler'de göster", "Teslim edildi → Bitenler'de göster");
  esit(ad("iptal"), "Bitenler'de göster", "İptal → Bitenler'de göster");
  const teslim = AH.aramaDugmesi("teslim", { id: 6 }, tamErisim);
  esit([teslim.href, teslim.goster], ["#teslim/6", false], "Teslim et yalnız teslim ekranını açar (işlem yapmaz)");
  const goster = AH.aramaDugmesi("sirada", { id: 2 }, tamErisim);
  esit([goster.href, goster.sayfa, goster.goster], ["#sira", "sira", true], "göster düğmesi sayfayı aramayla açar");
  // Kasa kapalıyken teslim ekranı yok: teslim sayfası (tek dokunuşluk teslim orada).
  esit(ad("teslim", { sayfalar: tamErisim.sayfalar, teslimEkrani: false }), "Teslim sayfasında göster", "kasa kapalı: Teslim sayfasında göster");
  // Destek oturumu: teslim sayfası yasak → Bitenler'e düşer; teslim ekranı yok.
  const destekSayfalari = PM.gorunurOgeler(PM.MENU, { kasa_acik: 1 }, { destek: true }).map((o) => o.id);
  check(!destekSayfalari.includes("teslim"), "destek oturumunda teslim sayfası menüde yok");
  const destek = { sayfalar: destekSayfalari, teslimEkrani: false };
  esit(ad("teslim", destek), "Bitenler'de göster", "destek: teslim bekleyen için Bitenler'de göster");
  esit(ad("yagsiz", destek), "Bitenler'de göster", "destek: yağ yazılmadı için Bitenler'de göster");
  esit(AH.aramaDugmesi("sirada", { id: 2 }, { sayfalar: ["ozet"], teslimEkrani: false }), null, "gidilemeyen sayfaya düğme yok");
  esit(AH.aramaDugmesi("teslim", { id: 2 }, { sayfalar: [], teslimEkrani: false }), null, "hiç sayfa yoksa düğme yok");
}

// ===================================================================== liste ne zaman açılır
{
  const r = AH.aramaSonuclari(sira, adOf, "ali", () => "");
  esit(AH.aramaListesiAcilirMi("ali", "ozet", r, false), true, "Gösterge'de liste açılır");
  esit(AH.aramaListesiAcilirMi("zzz", "kasa", { satirlar: [] }, false), true, "sonuç yoksa da liste açılır (boş sonuç metni)");
  esit(AH.aramaListesiAcilirMi("ali", "sira", r, false), true, "Canlı sırada süzülür; sonuç başka sayfadaysa liste yine çıkar");
  const yalnizSira = AH.aramaSonuclari(sira, adOf, "ayşe", () => "");
  esit(AH.aramaListesiAcilirMi("ayşe", "sira", yalnizSira, false), false, "sonuç bulunulan sayfadaysa yalnız tablo süzülür");
  const teslimde = { satirlar: [{ durum: "teslim" }, { durum: "yagsiz" }] };
  esit(AH.aramaListesiAcilirMi("x", "bitenler", teslimde, false), false, "teslim bekleyenler Bitenler'de de görünür");
  esit(AH.aramaListesiAcilirMi("ali", "ozet", r, true, false), false, "kilitli kantar cihazında liste yok (bugünkü gibi)");
  esit(AH.aramaListesiAcilirMi("ali", "ozet", r, true, true), true, "destek oturumunda kantar kilidi atlanır");
}

// ===================================================================== klavye
{
  esit(AH.aramaSecimKaydir(-1, 3, 1), 0, "aşağı ok: ilk satır");
  esit(AH.aramaSecimKaydir(2, 3, 1), 0, "aşağı ok: sondan başa");
  esit(AH.aramaSecimKaydir(-1, 3, -1), 2, "yukarı ok: son satır");
  esit(AH.aramaSecimKaydir(0, 3, -1), 2, "yukarı ok: baştan sona");
  esit(AH.aramaSecimKaydir(0, 0, 1), -1, "satır yoksa seçim yok");
  const p = oku(js, "panel.js");
  const klavye = islevGovdesi(p, "aramaKlavye");
  check(klavye.includes('"ArrowDown"') && klavye.includes('"ArrowUp"') && klavye.includes('"Enter"') && klavye.includes('"Escape"'), "panel.js: aşağı/yukarı ok, Enter, Esc");
  check(klavye.includes("stopPropagation()"), "Esc listeyi kapatır, panelin genel Esc'ine geçmez");
}

// ===================================================================== Gösterge'de arama sayfayı değiştirmez (panel.js)
{
  const p = oku(js, "panel.js");
  check(!p.includes("aramaHedefSayfa") && !p.includes("function aramaSayfasi"), "aramayla Canlı sıraya geçiren eski kod yok");
  esit(typeof PM.aramaHedefSayfa, "undefined", "panel-menu.js aramaHedefSayfa kaldırıldı");
  const kur = islevGovdesi(p, "aramaListesiKur");
  check(/addEventListener\("input", \(\) => \{\s*panel\.arama\.kapali = false;\s*panel\.arama\.aktif = -1;\s*aramaListesiCiz\(\);\s*\}\)/.test(kur), "input yalnız listeyi çizer");
  const ciz = islevGovdesi(p, "aramaListesiCiz");
  check(ciz.length > 200 && !ciz.includes("sayfaGoster") && !ciz.includes("pushState") && !ciz.includes("location"), "liste çizimi sayfa ve adres değiştirmez");
  check(!ciz.includes("innerHTML") && ciz.includes("aramaSonuclari(sira,"), "liste textContent ile ve eldeki /gun listesinden çizilir");
  check(!/api\(|fetch\(/.test(ciz) && !/api\(|fetch\(/.test(oku(js, "aramaHesap.js")), "yeni sunucu isteği yok");
  check(!/console\.|localStorage|sessionStorage/.test(ciz + oku(js, "aramaHesap.js")), "arama metni günlüğe ya da depoya yazılmaz");
  const sec = islevGovdesi(p, "aramaSec");
  check(sec.includes("panel.aramadanGecis = true") && sec.includes("history.pushState(null, \"\", hedef.href)"), "göster düğmesi aramayı koruyarak sayfayı açar");
  check(!/hedef\.href \+|\?ara=|encodeURIComponent/.test(sec), "arama metni adrese yazılmaz");
  check(sec.includes("window.location.hash = hedef.href") && !sec.includes("islem("), "Teslim et yalnız teslim ekranını açar");
  check(p.includes("tr[data-sira-id=") && oku(js, "ofis.js").split("tr.dataset.siraId = String(s.id);").length === 3, "gidilen sayfada satır bulunur ve ekrana getirilir");
}

// ===================================================================== destek oturumunda ad yok
{
  const p = oku(js, "panel.js");
  const adlarGovde = islevGovdesi(p, "aramaAdlari");
  check(/if \(destekModu\(\) \|\| !panel\.adOf\) \{\s*return sira\.map\(\(\) => ""\);/.test(adlarGovde), "destek oturumunda ad hiç çözülmez");
  const ciz = islevGovdesi(p, "aramaListesiCiz");
  check(ciz.includes('const ad = destek ? "" : adHarita.get(x.s);'), "destek oturumunda satırda ad yazılmaz");
  check(islevGovdesi(p, "aramaErisimi").includes("gorunurOgeler(MENU, ayar, { destek })"), "düğmeler menüdeki izinlerle (destek yasakları dahil)");
}

// ===================================================================== görünüm, telefon, sürüm dosyası
{
  const css = oku(yag, "panel.css");
  check(/html\.yeni-panel \.ara-liste button\.ara-liste-dugme \{[^}]*min-height: 44px;/.test(css), "düğme en az 44 px");
  check(/html\.yeni-panel \.ara-liste \{[^}]*left: 0; right: 0;[^}]*max-width: 100%;[^}]*overflow-x: hidden;/.test(css), "liste kutudan taşmaz (390 px)");
  check(/@media \(max-width: 600px\) \{\s*html\.yeni-panel \.ara-liste-satir \{ flex-direction: column;[^}]*\}\s*html\.yeni-panel \.ara-liste button\.ara-liste-dugme \{ width: 100%; white-space: normal; \}/.test(css), "telefonda düğme alt satırda tam genişlik");
  check(oku(yag, "sw.js").includes('"/yaghane/js/aramaHesap.js"'), "sw.js aramaHesap.js'i önbelleğe alır");
  check(oku(js, "cihazEkran.js").includes('"#ara-liste"'), "kantar cihazında liste DOM'dan sökülür");
}

// ===================================================================== YD19.6: üretici adı, satır eki, yeniden çizim
{
  const O = await import(pathToFileURL(join(js, "ortak.js")).href);
  const v = { gun: "2026-12-22" };
  const g = Date.UTC(2026, 11, 20, 9, 0);
  esit(AH.aramaSatirEki({ gun: "2026-12-20", gelis: g, kg: 7000 }, v), "geliş 20.12 · 7.000 kg", "önceki gün gelen iş: geliş tarihi ve kilo");
  esit(AH.aramaSatirEki({ gun: "2026-12-22", gelis: g, kg: 850 }, v), "850 kg", "bugün gelen iş: yalnız kilo");
  const ikisi = O.sonucOzeti({ yag_kg: 450, kg: 1850, hak_yag: 45, ucret_kg: 4 }, "litre");
  check(ikisi.includes("7.400 TL (para ile) ya da hak 45 lt · kalan 405 lt (yağ ile)"), "ücret ile hak yağı seçenek olarak yazılır: " + ikisi);
  const p = oku(js, "panel.js");
  check(islevGovdesi(p, "aramaListesiCiz").includes("a.imza === imza"), "içerik aynıysa liste yeniden kurulmaz");
  const o = oku(js, "ofis.js");
  check(o.includes("maskeleriTamamla(govde.sira, adOf,"), "maske yalnız sıranın kendi adından üretilir (üretici adından değil)");
  check(o.includes("v.sira.map(gorunenAd)") && o.includes("adOf: gorunenAd"), "tablo ve arama aynı görünen adı kullanır");
  const ka = islevGovdesi(oku(js, "kasa.js"), "siraUreticiAdi");
  check(ka.includes("s.teslim"), "teslim edilmiş işte üretici adına düşülmez");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD19.5 (1) arama sonuç listesi (web)");
if (bad) {
  process.exit(1);
}
