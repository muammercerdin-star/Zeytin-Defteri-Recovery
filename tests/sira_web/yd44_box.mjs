// YD44 (6) — Ofis Yeni müşteri ekranında Box seçeneği, dara hesabı, önizleme ve çevrimdışı kuyruk (web).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const yag = join(root, "web/sira/yaghane");
const js = join(yag, "js");
const mod = (ad) => pathToFileURL(join(js, ad)).href;
const oku = (...yol) => readFileSync(join(...yol), "utf8");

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

const M = await import(mod("musteri.js"));
const O = await import(mod("ortak.js"));
const OZ = await import(mod("ozet.js"));
const CK = await import(mod("cevrimdisiKuyruk.js"));

// ===================================================================== 1) kapVeAdet: Box 1-500, sıfır yasak
{
  esit(M.kapVeAdet({ kap: "box", kasa: "2" }), { kap: "box", kasa: 2 }, "Box adet 2 geçerli");
  esit(M.kapVeAdet({ kap: "box", kasa: "1" }), { kap: "box", kasa: 1 }, "Box adet 1 geçerli");
  esit(M.kapVeAdet({ kap: "box", kasa: "500" }), { kap: "box", kasa: 500 }, "Box adet 500 geçerli");
  check(Boolean(M.kapVeAdet({ kap: "box", kasa: "0" }).hata), "Box adet 0 kabul edilmez");
  check(Boolean(M.kapVeAdet({ kap: "box", kasa: "501" }).hata), "Box adet 501 kabul edilmez");
  check(Boolean(M.kapVeAdet({ kap: "box", kasa: "1.5" }).hata), "Box adet ondalık kabul edilmez");
  check(Boolean(M.kapVeAdet({ kap: "box", kasa: "" }).hata), "Box adet boş kabul edilmez");
  // Kasa/çuval/dökme eski davranış değişmez
  esit(M.kapVeAdet({ kap: "kasa", kasa: "0" }), { kap: "kasa", kasa: 0 }, "Kasa 0 eski davranışı korunur");
  esit(M.kapVeAdet({ kap: "dokme", kasa: "" }), { kap: "dokme", kasa: 0 }, "Dökme 0 eski davranışı korunur");
}

// ===================================================================== 2) yeniMusteriBoxHesapla & yeniMusteriGovdesi
{
  const h1 = M.yeniMusteriBoxHesapla({ kasa: "2", kg: "600", boxTartim: "brut", boxDaraKg: 32 });
  esit([h1.tartilanKg, h1.daraKg, h1.netKg], [600, 64, 536], "600 kg, 2 box, dara 32 → net 536 kg");
  esit(h1.bilgi, "2 box × 32 kg dara düşüldü · Net 536 kg", "kayıttan önce dara ve net bilgisi doğru");
  esit(h1.uyari, "", "dara ayarlıyken uyarı yok");

  const hNet = M.yeniMusteriBoxHesapla({ kasa: "2", kg: "600", boxTartim: "net", boxDaraKg: 32 });
  esit([hNet.daraKg, hNet.netKg], [0, 600], "Kutusuz net kilo → 600 kg (dara düşülmez)");

  const hBos = M.yeniMusteriBoxHesapla({ kasa: "2", kg: "600", boxTartim: "brut", boxDaraKg: null });
  esit([hBos.daraKg, hBos.netKg], [0, 600], "Box darası ayarda boş → 600 kg izin verilir");
  esit(hBos.uyari, "Box darası ayarlarda girilmemiş; dara düşülmedi.", "boş dara uyarısı doğru");

  const hSifir = M.yeniMusteriBoxHesapla({ kasa: "2", kg: "600", boxTartim: "brut", boxDaraKg: 0 });
  esit([hSifir.daraKg, hSifir.netKg], [0, 600], "Box darası 0 → 600 kg izin verilir");
  check(hSifir.uyari.includes("dara düşülmedi"), "0 dara uyarısı düşülmediğini yazar");

  const hSecimsiz = M.yeniMusteriBoxHesapla({ kasa: "2", kg: "600", boxTartim: "", boxDaraKg: 32 });
  esit(hSecimsiz.hata, "Kilo kutularla mı, net mi? Seç.", "seçim yapılmazsa kayıt olmaz");

  const hBuyuk = M.yeniMusteriBoxHesapla({ kasa: "2", kg: "60", boxTartim: "brut", boxDaraKg: 32 });
  check(Boolean(hBuyuk.hata) && hBuyuk.hata.includes("küçük olmalı"), "dara tartılandan büyükse hata verir");

  const hArac = M.yeniMusteriBoxHesapla({ kasa: "2", kg: "600", boxTartim: "brut", boxDaraKg: 32, brutKg: "3500" });
  esit(hArac.hata, "Araçla tartılan box için Kantar sayfasındaki araç kabulünü kullan.", "araç brüt doluyken box engellenir");

  const hAracDara = M.yeniMusteriBoxHesapla({ kasa: "2", kg: "600", boxTartim: "net", boxDaraKg: 32, daraKg: "1200" });
  esit(hAracDara.hata, "Araçla tartılan box için Kantar sayfasındaki araç kabulünü kullan.", "araç dara doluyken box engellenir");

  // Gövde: yalnız NET kg gider (brut_kg ve dara_kg yok)
  const g1 = await M.yeniMusteriGovdesi(
    { ad: "", telefon: "", kap: "box", kasa: "2", kg: "600", boxTartim: "brut", boxDaraKg: 32 },
    null,
    "ornek",
    "op-box-1"
  );
  esit([g1.govde.kap, g1.govde.kasa, g1.govde.kg], ["box", 2, 536], "gövdede net 536 kg gider");
  esit([g1.govde.brut_kg, g1.govde.dara_kg], [undefined, undefined], "gövdede araç brut_kg/dara_kg gönderilmez");

  const gSecimsiz = await M.yeniMusteriGovdesi(
    { ad: "", telefon: "", kap: "box", kasa: "2", kg: "600", boxTartim: "", boxDaraKg: 32 },
    null,
    "ornek",
    "op-box-2"
  );
  esit(gSecimsiz.hata, "Kilo kutularla mı, net mi? Seç.", "yeniMusteriGovdesi seçimsiz box'ı reddeder");

  // Teslim / tahmini ücret NET kilodan (536 kg) hesaplanır
  const ucret = OZ.satirBeklenenUcret({ kg: h1.netKg, gecici: false }, 5);
  esit(ucret, 2680, "tahmini ücret net 536 kg × 5 TL = 2.680 TL hesaplanır");
}

// ===================================================================== 3) Çevrimdışı kuyruk: iki kez dara düşülmez
{
  const depoMap = new Map();
  const depo = {
    getItem: (k) => (depoMap.has(k) ? depoMap.get(k) : null),
    setItem: (k, v) => depoMap.set(k, String(v)),
    removeItem: (k) => depoMap.delete(k),
  };
  const v = {
    yaghane: { kisa_ad: "ornek" },
    cihaz: { id: 1, rol: "ofis" },
    anahtar_izi: "iz-1",
    gun: "2026-12-25",
  };
  const g = await M.yeniMusteriGovdesi(
    { ad: "", telefon: "", kap: "box", kasa: "2", kg: "600", boxTartim: "brut", boxDaraKg: 32 },
    null,
    "ornek",
    "op-box-offline"
  );
  CK.yeniKayitKuyruga(depo, v, g.govde, "Yeni müşteri · 2 box · 536 kg");
  const gidenler = [];
  await CK.kuyrukGonder(
    depo,
    async (yol, yontem, govde) => {
      gidenler.push({ yol, yontem, govde });
      return { status: 201, body: { id: 90, sira_no: 1, kod: "9001", kg: govde.kg } };
    },
    { sunucuIzi: "iz-1" }
  );
  esit(gidenler.length, 1, "çevrimdışı box kaydı internet gelince 1 kez gider");
  esit([gidenler[0].govde.kap, gidenler[0].govde.kasa, gidenler[0].govde.kg], ["box", 2, 536], "çevrimdışı box kaydında kg 536 kalır, iki kez dara düşülmez");
}

// ===================================================================== 4) kapSecimiBagla dinamik Box seçeneği
{
  const din = new WeakMap();
  const elYap = (tag, props = {}) => {
    const o = {
      tagName: tag.toUpperCase(),
      children: [],
      textContent: "",
      classList: {
        _s: new Set(),
        toggle(c, v) {
          if (v) {
            this._s.add(c);
          } else {
            this._s.delete(c);
          }
        },
        contains(c) {
          return this._s.has(c);
        },
      },
      addEventListener(ad, fn) {
        const l = din.get(this) || {};
        (l[ad] = l[ad] || []).push(fn);
        din.set(this, l);
      },
      dispatch(ad, target = this) {
        for (const fn of (din.get(this) || {})[ad] || []) {
          fn({ target });
        }
      },
      ...props,
    };
    return o;
  };
  const kasaR = elYap("input", { name: "y-kap", value: "kasa", checked: true });
  const cuvalR = elYap("input", { name: "y-kap", value: "cuval", checked: false });
  const dokmeR = elYap("input", { name: "y-kap", value: "dokme", checked: false });
  const etiket = elYap("label", { id: "y-kasa-etiket" });
  const kutu = elYap("div", { id: "y-kasa-kutu" });
  const radyolar = [kasaR, cuvalR, dokmeR];
  const form = elYap("form", {
    querySelectorAll: (s) => (s === 'input[name="y-kap"]' ? radyolar : []),
    querySelector: (s) => (s === "#y-kasa-etiket" ? etiket : s === "#y-kasa-kutu" ? kutu : null),
  });

  const bag = O.kapSecimiBagla(form);
  esit(bag.kap(), "kasa", "başlangıçta kasa seçili");

  // Sonradan JS ile Box eklenir
  const boxR = elYap("input", { name: "y-kap", value: "box", checked: false });
  radyolar.push(boxR);
  kasaR.checked = false;
  boxR.checked = true;
  form.dispatch("change", boxR);
  esit(bag.kap(), "box", "sonradan eklenen Box seçeneği okunur");
  esit(etiket.textContent, "Box sayısı", "Box seçilince etiket Box sayısı olur");
  esit(kutu.classList.contains("gizli"), false, "Box seçilince adet kutusu görünür");

  bag.sifirla();
  esit(bag.kap(), "kasa", "sifirla() sonrası yine Kasa seçili olur");
  esit(etiket.textContent, "Kasa sayısı", "sifirla() sonrası etiket Kasa sayısı olur");
  esit(boxR.checked, false, "sifirla() sonrası Box seçimi kalkar");
}

// ===================================================================== 5) Statik sınır ve mimari kontrolleri
{
  const ofisHtml = oku(yag, "ofis.html");
  check(!ofisHtml.includes('value="box"'), "ofis.html gövdesi değişmedi (Box JS ile eklenir)");
  const ofisJs = oku(js, "ofis.js");
  check(ofisJs.includes("ayar.kabul.goc") && ofisJs.includes("yeniBoxKur"), "ofis.js Box'ı yalnız ayar.kabul.goc doğruysa gösterir");
  check(ofisJs.includes("yeniBoxSifirla()"), "ofis.js Box'tan çıkınca ve kayıt sonrası box alanlarını temizler");
  const sahaJs = oku(js, "saha.js");
  check(sahaJs.includes('kap === "box"') && sahaJs.includes("boxTartim"), "saha.js aynı formda Box kuralını uygular");
  const v6Gunluk = oku(js, "v6Gunluk.js");
  check(v6Gunluk.includes("yeniMusteriBoxHesapla") && v6Gunluk.includes('seciliKap === "box"'), "v6Gunluk önizlemesi Box, dara, net ve ücreti gösterir");
  const musteriJs = oku(js, "musteri.js");
  check(musteriJs.includes('from "./kabulHesap.js"') && musteriJs.includes("boxDaraHesapla("), "musteri.js hesabı yeniden yazmaz, kabulHesap.boxDaraHesapla kullanır");
  const havuzcuJs = oku(js, "havuzcu.js");
  check(!havuzcuJs.includes("y-box-tartim"), "havuzcu ayrı form olduğu için dokunulmadı");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD44 ofis Yeni müşteri Box (web)");
if (bad) {
  process.exitCode = 1;
}
