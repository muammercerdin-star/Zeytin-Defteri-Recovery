// YD6 web testleri: v6 "Para ve stok". Saf hesaplar (v6ParaHesap.js) sabit örneklerle; gözcü ve gün sonu kantar kartı
// kuralı gerçek v6Para.js ile küçük bir sahte DOM üzerinde; kasa süzgeci, CSS kapsamı, CSP ve yasaklar kaynak üzerinden.
// Rastgele veri yok; her çalıştırmada aynı sonuç.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const yag = join(root, "web/sira/yaghane");
const js = join(yag, "js");
const yukle = (d) => import(pathToFileURL(join(js, d)).href);
const H = await yukle("v6ParaHesap.js");
const KH = await yukle("kasaHesap.js");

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
const oku = (...yol) => readFileSync(join(...yol), "utf8");

// Sabit örnek gün (v6-08 görselindeki durum; isim yok). Zaman: 2026-12-10 09:00 İstanbul.
const GUN = "2026-12-10";
const MS = Date.parse("2026-12-10T06:00:00Z");
function veri(kantarAcik) {
  return {
    gun: GUN,
    ozet: { islenen_kg: 900, yag_kg: 150 },
    ayar: { kasa_gunu: GUN, gun_baslangic: "05:00", kantar_acik: kantarAcik ? 1 : 0, teneke16_kurus: 10000, bidon5_kurus: null },
    sira: [
      { sira_no: 1, kod: "1111", gun: GUN, durum: "bitti", teslim: 1, kg: 900, yag_kg: 150, hak_yag: 0 },
      { sira_no: 4, kod: "2963", gun: GUN, durum: "bekliyor", brut_kg: 2700, dara_kg: null, kg: 0 },
    ],
  };
}
const DEPO = { tanklar: [{ id: 1, ad: "Tank1", tur: "HAK", kapasite_lt: 2000, dolu_lt: 200, aktif: 1 }, { id: 2, ad: "Tank2", tur: "EMANET", kapasite_lt: 2000, dolu_lt: 0, aktif: 1 }], emanet_toplam_lt: 0 };
const AMB = {
  stok: { TENEKE16: { mevcut: 28, esik: 20 }, BIDON5: { mevcut: 0, esik: 20 }, DIGER: { mevcut: 14, esik: null } },
  hareketler: [
    { tur: "TENEKE16", yon: "CIKIS", adet: 1, sira_no: 1, zaman: MS },
    { tur: "TENEKE16", yon: "CIKIS", adet: 5, sira_no: null, zaman: MS },
    { tur: "TENEKE16", yon: "CIKIS", adet: 2, sira_no: 9, zaman: MS - 86400000 },
    { tur: "TENEKE16", yon: "GIRIS", adet: 30, sira_no: null, zaman: MS },
  ],
};

// ---------------------------------------------------------------- 1) Saf hesaplar
{
  const k = H.gunSonuKartlari(veri(true), { depo: DEPO, ambalaj: AMB }, true);
  esit(k.map((x) => x.id), ["gs-uretim", "gs-hak", "gs-ambalaj", "gs-cari"], "gün sonu: dört kart");
  check(k[0].deger === "900 kg → 150 lt", "gün sonu: zeytin → yağ (" + k[0].deger + ")");
  check(k[1].alt === "Depodaki üretici emaneti: 0 lt", "gün sonu: emanet stok özetinden");
  check(k[2].deger === "1 adet", "gün sonu: yalnız bugünkü teslim çıkışı sayılır (" + k[2].deger + ")");
  check(k[3].deger === H.YOK, "gün sonu: cari verisi yok → —");
  check(H.gunSonuKartlari(veri(true), null, false).every((x) => x.deger === H.YOK), "gün sonu: geçmiş günde kartlar —");
  check(H.gunSonuKartlari(veri(true), null, true)[2].deger === H.YOK, "gün sonu: stok yüklenmediyse ambalaj —");
  const s = H.kontrolSeridi(veri(true));
  esit(s.map((x) => [x.id, x.uyari]), [["kantar", true], ["sikim", false], ["teslim", false], ["sira", false]], "şerit: kantar uyarı, sıkım ve teslim temiz");
  check(s[0].metin === "Darası alınmamış 1 araç var (Sıra #4 · Kod 2963 · Brüt 2.700 kg)" && s[0].baglanti.href === "#kantar", "şerit: kantar metni ve bağlantı");
  check(!H.kontrolSeridi(veri(false))[0].uyari, "şerit: kantar kapalıyken uyarı yok");
  esit(H.kontrolSeridi(null), [], "şerit: veri yoksa boş (şerit çizilmez)");
}
{
  const d = H.depoKartlari(DEPO);
  esit(d.map((x) => x.deger), ["200 lt", "200 lt", "0 lt", "3.800 lt"], "depo: toplam, fabrika malı, emanet, boş");
  check(d[0].alt.endsWith("%5 dolu") && d[3].alt === "Tank1: 1.800 lt boş + Tank2: 2.000 lt boş", "depo: doluluk ve tank başına boş");
  esit(H.depoKartlari(null), [], "depo: veri yoksa kart yok");
  const a = H.ambalajKartlari(AMB, veri(true).ayar, GUN);
  esit(a.rozetler.map((r) => [r.tur, r.durum.kod]), [["TENEKE16", "yeterli"], ["BIDON5", "tukendi"]], "ambalaj: eşikli türlere rozet");
  esit(a.kartlar.map((x) => x.deger), ["42 adet", "1 çeşit kritik", "1 adet"], "ambalaj: üç kart (boş duran maliyet kartı yok)");
  check(a.kartlar[2].alt === "16 lt fiyatı: 100 TL · 5 lt fiyatı: —", "ambalaj: satış fiyatı Ayarlar'dan, yoksa —");
  esit(H.ambalajDurumu({ mevcut: 5, esik: 20 }), { kod: "esik", ad: "Azaldı (uyarı)" }, "ambalaj: eşik altı");
}
{
  esit(H.pirinaOrani(4.5, 9400), { yuzde: 47.9, metin: "%47,9", bant: "aralik" }, "pirina oranı: 4,5 t / 9.400 kg = %47,9 (kg/kg)");
  check(H.pirinaOrani(0.4, 1000).bant === "dusuk" && H.pirinaOrani(0.6, 1000).bant === "yuksek", "pirina oranı: bantlar");
  check(H.pirinaOrani(4.5, 0) === null && H.pirinaOrani(0, 900) === null, "pirina oranı: veri yoksa null");
  esit(H.pirinaOrani(4.5, 400).metin, "zeytinden çok pirina yazılmış, kontrol et", "YD38: zeytinden çok pirina oran diye yazılmaz");
  const p = H.pirinaKartlari({ bugun: GUN, bugun_ton: 0.42, toplam_ton: 8.2, gunler: [{}, {}] }, veri(true));
  esit(p.kartlar.map((x) => x.deger), ["0,42 ton", "8,2 ton"], "pirina: boş duran sevkiyat ve gelir kartı yok");
  check(p.oran.metin === "%46,7" && p.kartlar[0].alt.includes("pirina oranı: %46,7"), "pirina: bugünkü oran (420 kg / 900 kg)");
  check(H.pirinaKartlari({ bugun: "2026-12-09", bugun_ton: 1 }, veri(true)).oran === null, "pirina: başka günün zeytiniyle oran yazılmaz");
  check(oku(js, "v6Stok.js").includes("Pirina oranı (kg pirina / kg zeytin)"), "pirina: gösterge adı");
}
{
  esit(H.raporBolumu("Para ve cari özeti", false).sekmeler, ["genel", "gider"], "rapor: para → genel, gider");
  esit(H.raporBolumu("", true), { anahtar: "isletme", sekmeler: ["genel", "randiman"] }, "rapor: işletme bölümü");
  esit(H.raporBolumu("Bilinmeyen", false).sekmeler, ["genel", "gider", "randiman", "stok"], "rapor: tanınmayan bölüm her sekmede");
  check(H.raporSekmesi("x") === "genel" && H.raporSekmesi("stok") === "stok", "rapor: geçersiz sekme → genel");
}

// ---------------------------------------------------------------- 2) Kasa süzgeci: yalnız ekleme
{
  const sz = [
    { yon: "G", kaynak: "CARI", sekil: "nakit" },
    { yon: "G", kaynak: "GIRIS", sekil: "havale" },
    { yon: "C", kaynak: "MASRAF", sekil: "nakit" },
    { yon: "C", kaynak: "MASRAF", sekil: "kart" },
    { yon: "G", kaynak: "CARI", sekil: "kart" },
  ];
  const say = (f) => KH.kasaSuz(sz, f).length;
  esit(["hepsi", "girisler", "masraflar", "nakit"].map(say), [5, 3, 2, 2], "kasa: mevcut süzgeç sonuçları aynı");
  check(say("kart") === 2, "kasa: kart = yalnız kart");
  check(say("banka") === 3, "kasa: banka = havale + kart");
  esit(Object.keys(KH.KASA_FILTRELERI), ["hepsi", "girisler", "masraflar", "nakit", "kart", "banka"], "kasa: kart ve banka süzgeçleri listede");
  check(oku(yag, "v6.css").includes('html.yeni-panel:not(.v6) .panel-kasa-suz [data-filtre="banka"] { display: none; }'), "kasa: banka düğmesi yalnız v6'da");
}

// ---------------------------------------------------------------- 3) Sahte DOM: gözcü ve gün sonu kantar kartı
class Sinif extends Set {
  contains(x) {
    return this.has(x);
  }
  remove(x) {
    return this.delete(x);
  }
}
const gozculer = [];
class Oge {
  constructor(etiket) {
    Object.assign(this, { tagName: etiket.toUpperCase(), nodeType: 1, children: [], parentElement: null, dataset: {}, classList: new Sinif(), id: "", value: "" });
  }
  set className(v) {
    this.classList.add(...String(v).split(/\s+/).filter(Boolean));
  }
  set textContent(v) {
    const eski = this.children.splice(0);
    eski.forEach((c) => (c.parentElement = null));
    bildir(this, [], eski);
  }
  get firstElementChild() {
    return this.children[0] || null;
  }
  ekle(i, liste) {
    const yeni = liste.filter((x) => x instanceof Oge);
    yeni.forEach((x) => x.parentElement && x.remove());
    yeni.forEach((x) => (x.parentElement = this));
    this.children.splice(i, 0, ...yeni);
    bildir(this, yeni, []);
  }
  append(...a) {
    this.ekle(this.children.length, a);
  }
  prepend(...a) {
    this.ekle(0, a);
  }
  before(...a) {
    this.parentElement.ekle(this.parentElement.children.indexOf(this), a);
  }
  after(...a) {
    this.parentElement.ekle(this.parentElement.children.indexOf(this) + 1, a);
  }
  remove() {
    const u = this.parentElement;
    u.children.splice(u.children.indexOf(this), 1);
    this.parentElement = null;
    bildir(u, [], [this]);
  }
  setAttribute() {}
  addEventListener() {}
  uyar(sec) {
    return sec.startsWith("#") ? this.id === sec.slice(1) : sec.startsWith(".") ? this.classList.contains(sec.slice(1)) : this.tagName === sec.toUpperCase();
  }
  tumu() {
    return this.children.flatMap((c) => [c, ...c.tumu()]);
  }
  querySelector(sec) {
    const dogrudan = sec.startsWith(":scope > ");
    const liste = dogrudan ? this.children : this.tumu();
    return liste.find((c) => c.uyar(dogrudan ? sec.slice(9) : sec)) || null;
  }
}
function bildir(hedef, eklenen, silinen) {
  for (const g of gozculer.filter((x) => x.hedef === hedef)) {
    g.kuyruk.push({ addedNodes: eklenen, removedNodes: silinen });
    queueMicrotask(() => g.bosalt());
  }
}
class SahteGozcu {
  constructor(geri) {
    Object.assign(this, { geri, kuyruk: [], hedef: null, cagri: 0 });
  }
  observe(hedef) {
    this.hedef = hedef;
    gozculer.push(this);
  }
  bosalt() {
    if (this.kuyruk.length) {
      this.cagri++;
      this.geri(this.kuyruk.splice(0));
    }
  }
}
const yeni = (e, sinif, id) => Object.assign(new Oge(e), { className: sinif || "", id: id || "" });
const html = new Oge("html");
globalThis.document = { documentElement: html, createElement: (e) => new Oge(e), getElementById: (id) => html.tumu().find((x) => x.id === id) || null };
globalThis.MutationObserver = SahteGozcu;
const bekle = () => new Promise((r) => setTimeout(r, 0));
function gunSonuCiz(kap, gun) {
  kap.textContent = "";
  const arac = yeni("div", "panel-kasa-arac");
  arac.append(Object.assign(yeni("input", "", "gunsonu-gun"), { value: gun }));
  const izgara = yeni("div", "panel-kasa-izgara");
  const sol = yeni("div", "panel-gunsonu-sol");
  sol.append(yeni("section", "kart", "gunsonu-kantar-uyari"));
  izgara.append(sol);
  kap.append(arac, izgara);
}
const v6 = (kap) => kap.children.filter((c) => c.dataset.v6 !== undefined).map((c) => c.id);
{
  const P = await yukle("v6Para.js");
  P.v6ParaKur(new Map([["gunsonu", Object.assign(yeni("section"), {})]]));
  check(gozculer.length === 0, "eski görünüm: <html> yeni-panel değilken gözcü kurulmaz");
  esit(H.gozcuKur(yeni("div"), html, SahteGozcu, () => {}), null, "eski görünüm: gozcuKur null döner");
  html.classList.add("yeni-panel", "v6");
  const dis = yeni("section");
  const kap = yeni("div", "panel-kasa");
  dis.append(kap);
  P.v6ParaKur(new Map([["gunsonu", dis]]));
  P.v6ParaVerisi(veri(true));
  gunSonuCiz(kap, GUN);
  await bekle();
  esit(v6(kap), ["v6-gunsonu-serit", "v6-gunsonu-kartlar"], "gün sonu: kartlar ve şerit eklendi");
  check(kap.classList.contains("v6-serit-kantar"), "gün sonu: şerit kantar öğesiyle çizildi → kart gizlenir (sınıf)");
  check(kap.querySelector("#gunsonu-kantar-uyari").parentElement.classList.contains("panel-gunsonu-sol"), "gün sonu: eski kart DOM'da yerinde");
  check(v6(kap).length === 2, "gün sonu: v6 kartları çoğalmaz (kendi ekiyle yeniden işlenmez)");
  gunSonuCiz(kap, "2026-12-09");
  await bekle();
  check(!kap.classList.contains("v6-serit-kantar") && !kap.querySelector("#v6-gunsonu-serit"), "gün sonu: şerit çizilmediyse kart görünür kalır");
  let sayac = 0;
  const kap2 = yeni("div");
  H.gozcuKur(kap2, html, SahteGozcu, (k) => {
    sayac++;
    k.append(Object.assign(yeni("p"), { dataset: { v6: "1" } }));
  });
  kap2.append(yeni("p"));
  await bekle();
  await bekle();
  check(sayac === 1, "gozcuKur: isle bir kez (" + sayac + ")");
}

// ---------------------------------------------------------------- 4) CSS, CSP ve yasaklar
{
  const css = oku(yag, "v6.css");
  const kantarKurallari = css.split("\n").filter((x) => x.includes("#gunsonu-kantar-uyari"));
  check(kantarKurallari.length === 1 && kantarKurallari[0].includes(".v6-serit-kantar"), "CSS: kantar kartı yalnız .v6-serit-kantar ile gizlenir");
  const ekran = css.indexOf("@media screen {");
  const sekmeGizle = [...css.matchAll(/\.v6-sekme-(gider|randiman|stok) > section:not/g)].map((m) => m.index);
  check(ekran > 0 && sekmeGizle.length === 3 && sekmeGizle.every((i) => i > ekran && i < css.indexOf("}\n", ekran) + 2), "CSS: sekme gizlemesi yalnız @media screen içinde");
  check(!css.includes("@media print"), "CSS: yazdırmada sekme gizlemesi yok");
  for (const d of ["v6ParaHesap.js", "v6Para.js", "v6Stok.js", "v6Rapor.js"]) {
    const k = oku(js, d);
    check(!/style=|\.style\b|innerHTML|insertAdjacentHTML|outerHTML/.test(k), d + ": satır içi stil ve HTML yok (CSP)");
    check(!/fetch\(|\bapi\(|XMLHttpRequest|sendBeacon|kasaYaz|paraBeklet|kuyruk/.test(k), d + ": istek, kasa yazımı, kuyruk yok");
    check(!/kayitSifrele|kayitCoz|localStorage|op_id|islemKimligi|\.submit\(|requestSubmit|cloneNode/.test(k), d + ": şifreleme, para, gönderim, kopya yok");
    check(!/\.value\s*=[^=]/.test(k) && !/el\("(form|input|select|table|textarea)"/.test(k), d + ": form/input oluşturmaz, değer yazmaz");
    check(oku(yag, "sw.js").includes('"/yaghane/js/' + d + '",'), "sw.js önbellek listesinde " + d);
  }
  check(/const SURUM = "zs-\d+";/.test(oku(yag, "sw.js")), "sw.js SURUM zs-NN");
  check(oku(js, "v6Kabuk.js").includes("    v6ParaKur(kaplar);\n") && oku(js, "v6Para.js").includes('if (!kok().classList.contains("yeni-panel")) {'), "v6ParaKur yalnız v6Kur'dan ve yeni-panel iken");
}

console.log((bad ? "FAIL " + bad + "/" : "PASS ") + (n - bad) + "/" + n + " YD6 v6 para ve stok (web)");
process.exit(bad ? 1 : 0);
