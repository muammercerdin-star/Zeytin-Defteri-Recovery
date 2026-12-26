// T5 web testleri: tank doluluk hesabı (%90 üstü uyarı ve 5'lik CSS çubuğu), üretici bazında emanet bakiyesi,
// ambalaj eşiği, günlük pirina özeti, deterministik teslim stok planı, menü koşulları, sw.js zs-27 ve CSP kuralları.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const web = join(root, "web/sira");
const js = join(web, "yaghane/js");

const SH = await import(join(js, "stokHesap.js"));
const PM = await import(join(js, "panel-menu.js"));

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

// 1) Tank doluluk hesabı, %90 üstü uyarı ve 5'lik CSS çubuk basamağı
{
  const tank = { id: 1, ad: "Hak Tankı", tur: "HAK", kapasite_lt: 1000, aktif: 1 };
  const hareketler = [
    { tank_id: 1, yon: "GIRIS", lt: 950, silindi: 0 },
    { tank_id: 1, yon: "CIKIS", lt: 40, silindi: 0 },
    { tank_id: 1, yon: "GIRIS", lt: 80, silindi: 1 },
    { tank_id: 2, yon: "GIRIS", lt: 500, silindi: 0 },
  ];
  const d1 = SH.tankDurumu(tank, hareketler);
  esit([d1.doluLt, d1.dolulukYuzde, d1.cubukBasamak, d1.uyari], [910, 91, 90, true], "%91 dolulukta uyarı true, basamak 90");

  const dTam90 = SH.tankDurumu({ id: 1, kapasite_lt: 1000, aktif: 1, dolu_lt: 900 });
  esit([dTam90.dolulukYuzde, dTam90.uyari], [90, false], "tam %90 dolulukta uyarı false (>90 kuralı)");

  const dPasif = SH.tankDurumu({ id: 1, kapasite_lt: 1000, aktif: 0, dolu_lt: 960 });
  esit([dPasif.dolulukYuzde, dPasif.uyari, dPasif.aktif], [96, false, false], "pasif tank uyarı üretmez");

  esit([SH.besBasamak(-5), SH.besBasamak(13), SH.besBasamak(88), SH.besBasamak(120)], [0, 15, 90, 100], "besBasamak sınır ve yuvarlama");
  esit([SH.tankTuruAdi("HAK"), SH.tankTuruAdi("EMANET"), SH.ambalajTuruAdi("TENEKE16"), SH.ambalajTuruAdi("BIDON5")], ["Hak yağı", "Emanet yağ", "16 lt teneke", "5 lt bidon"], "tür adları");
}

// 2) Üretici bazında emanet bakiyesi (silinen ve başka tank türleri hariç)
{
  const tanklar = [
    { id: 1, tur: "HAK" },
    { id: 2, tur: "EMANET" },
  ];
  const hareketler = [
    { tank_id: 2, uretici_id: 5, yon: "GIRIS", lt: 120.5, silindi: 0 },
    { tank_id: 2, uretici_id: 5, yon: "CIKIS", lt: 40.25, silindi: 0 },
    { tank_id: 2, uretici_id: 5, yon: "GIRIS", lt: 30, silindi: 1 },
    { tank_id: 2, uretici_id: 8, yon: "GIRIS", lt: 60, silindi: 0 },
    { tank_id: 2, uretici_id: 8, yon: "CIKIS", lt: 60, silindi: 0 },
    { tank_id: 1, uretici_id: 5, yon: "GIRIS", lt: 15, silindi: 0 },
  ];
  const em = SH.emanetBakiyeleri(hareketler, tanklar);
  esit(em.emanetler, [{ uretici_id: 5, giris_lt: 120.5, cikis_lt: 40.25, bakiye_lt: 80.25 }], "emanet bakiyesi yalnız bakiyesi >0 olan EMANET hareketlerini içerir");
  esit(em.toplamLt, 80.25, "emanet toplam litresi");
}

// 3) Ambalaj stok ve düşük stok eşiği
{
  const hareketler = [
    { tur: "TENEKE16", yon: "GIRIS", adet: 100, silindi: 0 },
    { tur: "TENEKE16", yon: "CIKIS", adet: 85, silindi: 0 },
    { tur: "TENEKE16", yon: "CIKIS", adet: 10, silindi: 1 },
  ];
  const oz = SH.ambalajOzeti(hareketler, { teneke16_esik: 20, bidon5_esik: 15 });
  esit([oz.TENEKE16.mevcut, oz.TENEKE16.uyari], [15, true], "16 lt teneke 15 < 20 eşik altı uyarı verir");
  esit([oz.BIDON5.mevcut, oz.BIDON5.uyari], [0, false], "hiç hareket görmemiş 5 lt bidon 0/0 iken sahte uyarı vermez");

  const ozBidon = SH.ambalajOzeti([...hareketler, { tur: "BIDON5", yon: "GIRIS", adet: 10, silindi: 0 }, { tur: "BIDON5", yon: "CIKIS", adet: 10, silindi: 0 }], { teneke16_esik: 20, bidon5_esik: 15 });
  esit([ozBidon.BIDON5.mevcut, ozBidon.BIDON5.uyari], [0, true], "hareket görmüş ve tükenmiş 5 lt bidon uyarı verir");
}

// 4) Günlük pirina özeti
{
  const pir = SH.pirinaOzeti(
    [
      { gun: "2026-12-05", ton: 3.4 },
      { gun: "2026-12-07", ton: 4.85 },
      { gun: "2026-12-06", ton: 5.1 },
    ],
    "2026-12-07"
  );
  esit([pir.bugunTon, pir.toplamTon, pir.gunler.map((x) => x.gun)], [4.85, 13.35, ["2026-12-07", "2026-12-06", "2026-12-05"]], "pirina bugünkü ton, toplam ve gün sırası");
}

// 5) Şifreli açıklama kurucuları ve deterministik teslim stok planı
{
  check(SH.stokAciklamaNesnesi({ sebep: "   " }).hata !== undefined, "stok düzeltmesinde boş sebep reddedilir");
  esit(SH.stokAciklamaNesnesi({ tur: "DUZELTME", sebep: " Ölçüm  farkı ", not: " tank 1 " }).nesne, { v: 1, tur: "DUZELTME", sebep: "Ölçüm farkı", not: "tank 1" }, "stok açıklama nesnesi");
  check(SH.ambalajAciklamaNesnesi({ tur: "DUZELTME", sebep: "" }).hata !== undefined, "ambalaj düzeltmesinde boş sebep reddedilir");
  esit(
    SH.ambalajAciklamaNesnesi({ tur: "ALIM", tedarikci: "Ege Teneke", birimKurus: 8500, tutarKurus: 850000 }).nesne,
    { v: 1, tur: "ALIM", tedarikci: "Ege Teneke", birim_kurus: 8500, tutar_kurus: 850000 },
    "ambalaj alım nesnesi fiyatı kuruş olarak taşır"
  );

  const plan = SH.teslimStokPlani({ teslimOp: "op-teslim-12345678", hakLt: 18.5, emanetLt: 40, teneke16: 2, bidon5: 0 });
  esit(
    plan,
    {
      hak_lt: 18.5,
      emanet_lt: 40,
      teneke16: 2,
      bidon5: 0,
      hak_op_id: "op-teslim-12345678-sh",
      emanet_op_id: "op-teslim-12345678-se",
      teneke16_op_id: "op-teslim-12345678-at",
    },
    "teslim stok planı deterministik alt op_id üretir"
  );
}

// 6) Menü koşulları, rozetler, sw.js zs-27 ve CSP / depolama statik denetimleri
{
  const grup = (ayar) => PM.menuGruplari(PM.gorunurOgeler(PM.MENU, ayar)).map((g) => g.grup + ":" + g.ogeler.map((o) => o.ad).join("|"));
  const stokGrup = "Müşteri ve stok:Üreticiler|Yağ deposu|Teneke ve bidon|Pirina";
  check(!grup({ kasa_acik: false, stok_acik: false }).includes(stokGrup), "stok_acik kapalıyken STOK grubu görünmez");
  check(grup({ kasa_acik: true, stok_acik: true }).includes(stokGrup), "stok_acik açıkken STOK grubu görünür");

  for (const sayfa of ["depo", "ambalaj", "pirina"]) {
    esit(PM.sayfaCoz("#" + sayfa, { stok_acik: false }).sayfa, "ozet", "stok_acik=false iken #" + sayfa + " Gösterge paneline düşer");
    esit(PM.sayfaCoz("#" + sayfa, { stok_acik: true }), { sayfa, eylem: null }, "stok_acik=true iken #" + sayfa + " açılır");
  }

  const rz = PM.rozetSayilari({ ozet: { bekleyen: 0 }, sira: [], ayar: { stok_acik: true, depo_uyari_sayisi: 1, ambalaj_uyari_sayisi: 2 } });
  esit([rz.depo, rz.ambalaj], [1, 2], "rozetSayilari depo ve ambalaj uyarı sayılarını döner");

  const shKaynak = readFileSync(join(js, "stokHesap.js"), "utf8");
  const stKaynak = readFileSync(join(js, "stok.js"), "utf8");
  const swKaynak = readFileSync(join(web, "yaghane/sw.js"), "utf8");
  const korunan = ["havuzcu.html", "tv.html", "js/havuzcu.js", "js/tv.js", "js/gosterge.js", "js/ozet.js", "js/ofis.js", "ofis.html"]
    .map((f) => readFileSync(join(web, "yaghane", f), "utf8"))
    .join("");

  check(!/document|window|localStorage|sessionStorage|fetch\(/.test(shKaynak), "stokHesap.js saf modül");
  check(!/style=|\.style\b|innerHTML|insertAdjacentHTML|localStorage|sessionStorage|confirm\(|alert\(/.test(stKaynak), "stok.js CSP ve depolama güvenli");
  check(/kayitSifrele\(veriAnahtari\(\)/.test(stKaynak) && /kayitCoz\(vk, kisaAd\(\)/.test(stKaynak), "stok.js açıklamaları veri anahtarıyla şifreler ve çözer");
  check(!/telefon|y-tel|"tel"/i.test(stKaynak), "stok.js telefon alanı içermez");
  check(/const SURUM = "zs-\d+";/.test(swKaynak), "sw.js sürümü zs-NN");
  check(swKaynak.includes('"/yaghane/js/stokHesap.js"') && swKaynak.includes('"/yaghane/js/stok.js"'), "sw.js stok dosyalarını içerir");
  check(!/stok\.js|stokHesap\.js/.test(korunan), "korunan dosyalar (ofis.html, ofis.js, havuzcu, tv, gosterge, ozet) stok modülüne bağlanmadı");
}

// 7) Tüm web/sira/yaghane/js/*.js dosyaları için ES modülü import/export bağlama testi
{
  const jsDosyalari = (dizin) => {
    const sonuc = [];
    for (const girdi of readdirSync(dizin, { withFileTypes: true })) {
      const tam = join(dizin, girdi.name);
      if (girdi.isDirectory()) {
        sonuc.push(...jsDosyalari(tam));
      } else if (girdi.isFile() && girdi.name.endsWith(".js")) {
        sonuc.push(tam);
      }
    }
    return sonuc.sort();
  };

  const exportAdlari = (kaynak) => {
    const adlar = new Set();
    for (const m of kaynak.matchAll(/\bexport\s+(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z0-9_$]+)/g)) {
      adlar.add(m[1]);
    }
    for (const m of kaynak.matchAll(/\bexport\s*\{([^}]+)\}/g)) {
      for (const parca of m[1].split(",")) {
        const temiz = parca.trim();
        if (!temiz) {
          continue;
        }
        const bol = temiz.split(/\s+as\s+/);
        adlar.add(bol[bol.length - 1].trim());
      }
    }
    return adlar;
  };

  const dosyalar = jsDosyalari(js);
  const exportHaritasi = new Map();
  for (const yol of dosyalar) {
    exportHaritasi.set(yol, exportAdlari(readFileSync(yol, "utf8")));
  }

  const eksikBaglantilar = [];
  for (const yol of dosyalar) {
    const kaynak = readFileSync(yol, "utf8");
    const taban = dirname(yol);
    for (const m of kaynak.matchAll(/import\s*\{([^}]+)\}\s*from\s*["'](\.[^"']+)["']/gs)) {
      const hedefYol = resolve(taban, m[2]);
      const hedefExport = exportHaritasi.get(hedefYol);
      if (!hedefExport) {
        eksikBaglantilar.push(yol + " -> dosya yok: " + m[2]);
        continue;
      }
      for (const parca of m[1].split(",")) {
        const temiz = parca.trim();
        if (!temiz) {
          continue;
        }
        const gercekAd = temiz.split(/\s+as\s+/)[0].trim();
        if (!hedefExport.has(gercekAd)) {
          eksikBaglantilar.push(yol + " -> " + m[2] + " içinde export yok: " + gercekAd);
        }
      }
    }
  }
  esit(eksikBaglantilar, [], "tüm web/sira/yaghane/js/*.js dosyalarında import edilen her isim hedefte export edilir");

  // Gerçek Node ES modülü bağlama denetimi: ofis.js (ve tüm alt modülleri) SyntaxError / eksik export olmadan bağlanır.
  const altModuller = ["panel.js", "kasa.js", "kasaDefteri.js", "bakim.js", "stok.js", "sms.js", "saha.js", "kantarPanel.js"];
  for (const ad of altModuller) {
    let hata = null;
    try {
      await import(pathToFileURL(join(js, ad)).href);
    } catch (e) {
      hata = e.name + ": " + e.message;
    }
    esit(hata, null, ad + " gerçek ES modülü olarak hatasız yüklenir");
  }
  let ofisBaglamaHatasi = null;
  try {
    await import(pathToFileURL(join(js, "ofis.js")).href);
  } catch (e) {
    if (e.name !== "ReferenceError") {
      ofisBaglamaHatasi = e.name + ": " + e.message;
    }
  }
  esit(ofisBaglamaHatasi, null, "ofis.js tam modül grafı SyntaxError veya eksik export olmadan bağlanır");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " T5 stok web");
process.exit(bad ? 1 : 0);
