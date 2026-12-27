// YD14 — Kayıtlı araçlar, tek "Araç geldi", parçalı fark tartımı, D1–D3 düzeltmeleri,
// ofis "Kayıtlı araçlar" kartı (ekle/düzenle/sil, anahtar yok uyarısı, kabul kapalı görünürlük,
// destek oturumu gizliliği) ve zs-46 / CSP denetimi (web testleri).
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const yag = join(root, "web/sira/yaghane");
const js = join(yag, "js");

const AN = await import(pathToFileURL(join(js, "anahtar.js")).href);
const AH = await import(pathToFileURL(join(js, "aracHesap.js")).href);
const KI = await import(pathToFileURL(join(js, "kantarIstasyonHesap.js")).href);
const DG = await import(pathToFileURL(join(js, "destekGorunum.js")).href);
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
  const sa = JSON.stringify(a);
  const sb = JSON.stringify(b);
  check(sa === sb, m + (sa === sb ? "" : " (beklenen " + sb + ", gelen " + sa + ")"));
}

// ===================================================================== 1) KRİPTO (aracAnahtari / aracSifrele / aracTuruSifrele)
{
  const sir = AN.yeniSir();
  const kisa = "ortahan";
  const aracKey = await AN.aracAnahtari(sir, kisa);
  const baskaFabKey = await AN.aracAnahtari(sir, "baska");
  const plakaKey = await AN.plakaAnahtari(sir, kisa);
  const adKey = await AN.adAnahtari(sir, kisa);

  const ornek = {
    v: 1,
    plaka: "45 ABC 467",
    tur: "Transit",
    gelis_sekli: "parcali",
    fabrika_araci: true,
    bos_kg: 1850,
    not: "Köy toplama aracı",
  };
  const s1 = await AN.aracSifrele(aracKey, kisa, ornek);
  const s2 = await AN.aracSifrele(aracKey, kisa, ornek);
  check(s1.startsWith("1.") && s1.length <= 1500, "aracSifrele biçim ve uzunluk geçerli");
  check(s1 !== s2, "aracSifrele her seferinde taze rastgele IV kullanır");
  esit(await AN.aracCoz(aracKey, kisa, s1), ornek, "aracCoz tam nesneyi geri döndürür");
  esit(await AN.aracCoz(baskaFabKey, kisa, s1), null, "başka fabrika anahtarı aracı çözemez");
  esit(await AN.aracCoz(aracKey, "baska", s1), null, "başka fabrika AAD ile çözülmez");
  esit(await AN.aracCoz(plakaKey, kisa, s1), null, "plaka anahtarı aracı çözemez (HKDF ayrımı)");
  esit(await AN.aracCoz(adKey, kisa, s1), null, "ad anahtarı aracı çözemez (HKDF ayrımı)");

  const tSif = await AN.aracTuruSifrele(aracKey, kisa, "  İveco   Özel  ");
  check(tSif && tSif.startsWith("1.") && tSif.length <= 160, "aracTuruSifrele biçim ve sınır geçerli");
  esit(await AN.aracTuruCoz(aracKey, kisa, tSif), "İveco Özel", "aracTuruCoz temizlenmiş türü döner");
  esit(await AN.aracTuruCoz(aracKey, kisa, s1), null, "AAD ayrımı: araç nesnesi tür olarak çözülemez");
  esit(await AN.aracTuruSifrele(aracKey, kisa, "   "), null, "boş araç türü null döner");
}

// ===================================================================== 2) DOĞRULAMA, BAŞLIKLAR VE TARAYICIDA EŞLEŞME
{
  const g1 = AH.aracKayitDogrula({
    plaka: "45 abc 467",
    tur: "Transit",
    gelis_sekli: "parcali",
    fabrika_araci: true,
    bos_kg: "1850",
    not: "Köy toplama aracı",
  });
  esit(g1.gecerli, true, "geçerli kayıtlı araç doğrulandı");
  esit(g1.nesne, {
    v: 1,
    plaka: "45 ABC 467",
    tur: "Transit",
    gelis_sekli: "parcali",
    fabrika_araci: true,
    bos_kg: 1850,
    not: "Köy toplama aracı",
  }, "aracKayitDogrula nesnesi tam biçimde");

  const bosAgirliksiz = AH.aracKayitDogrula({ plaka: "09 kmy 88", tur: "Kamyon", gelis_sekli: "dokme", bos_kg: "" });
  esit([bosAgirliksiz.gecerli, bosAgirliksiz.nesne.bos_kg], [true, null], "boş ağırlık isteğe bağlı (null)");

  esit(AH.aracKayitDogrula({ plaka: "", tur: "Kamyon", gelis_sekli: "dokme" }).gecerli, false, "plaka zorunlu");
  esit(AH.aracKayitDogrula({ plaka: "45 AB 1", tur: "", gelis_sekli: "dokme" }).gecerli, false, "araç türü zorunlu");
  esit(AH.aracKayitDogrula({ plaka: "45 AB 1", tur: "Kamyon", gelis_sekli: "dokme", bos_kg: "-5" }).gecerli, false, "negatif boş ağırlık reddedilir");

  // Başlık etiketleri
  esit(AH.aracBaslikEtiketi({ tur: "Transit", fabrika_araci: true }, "45 ABC 467"), "Fabrika transiti · 45 ABC 467", "Fabrika transiti başlığı");
  esit(AH.aracBaslikEtiketi({ tur: "Kamyon", fabrika_araci: true }, "45 KMY 10"), "Fabrika kamyonu · 45 KMY 10", "Fabrika kamyonu başlığı");
  esit(AH.aracBaslikEtiketi({ tur: "Traktör", fabrika_araci: true }, "45 TRK 10"), "Fabrika traktörü · 45 TRK 10", "Fabrika traktörü başlığı");
  esit(AH.aracBaslikEtiketi({ tur: "Pikap", fabrika_araci: true }, "45 PKP 10"), "Fabrika pikabı · 45 PKP 10", "Fabrika pikabı başlığı");
  esit(AH.aracBaslikEtiketi({ tur: "Otomobil", fabrika_araci: true }, "45 OTO 10"), "Fabrika otomobili · 45 OTO 10", "Fabrika otomobili başlığı");
  esit(AH.aracBaslikEtiketi({ tur: "İveco", fabrika_araci: true }, "45 IVC 10"), "Fabrika aracı · İveco · 45 IVC 10", "Fabrika özel tür başlığı");
  esit(AH.aracBaslikEtiketi({ tur: "Kamyon", fabrika_araci: false }, "45 ABC 467"), "Kamyon · 45 ABC 467", "normal araç başlığı");
  esit(AH.kayitliAracOzeti(g1.nesne), "Fabrika transiti · Parçalı · boş 1.850 kg", "kayıtlı araç özet satırı");

  // Tarayıcıda plaka eşleştirme
  const liste = [
    { id: 1, cozulemedi: false, ...g1.nesne },
    { id: 2, cozulemedi: true },
  ];
  esit(AH.kayitliAracBul(liste, "45abc467").id, 1, "tarayıcı eşleşmesi boşluksuz/küçük harfle çalışır");
  esit(AH.kayitliAracBul(liste, "45-ABC-467").id, 1, "tarayıcı eşleşmesi tireli plakada çalışır");
  esit(AH.kayitliAracBul(liste, "09 XXX 99"), null, "kayıtsız plaka null");
  esit(AH.plakaKayitliMi(liste, "45 ABC 467", null), true, "mükerrer plaka tespiti (ekleme)");
  esit(AH.plakaKayitliMi(liste, "45 ABC 467", 1), false, "kendi ID'si düzenlemede mükerrer sayılmaz");
}

// ===================================================================== 3) FARK TARTIMI: 3 PARÇA ÖRNEĞİ, DOĞRULAMA, ±%3 VE TUTARSIZLIK
{
  // Somut 3 parça örneği: Fabrika transiti (boş 1.850 kg, ilk dolu 3.450 kg, box darası 35 kg)
  esit(AH.kalanMalTahmini(3450, 1850), 1600, "başlangıç kalan mal tahmini ~1.600 kg");

  const p1 = AH.farkTartimHesapla({ oncekiKg: 3450, yeniKg: 2780, kap: "box", adet: 2, boxDaraKg: 35 });
  esit([p1.hata, p1.farkKg, p1.daraKg, p1.netKg], ["", 670, 70, 600], "1. parça: 3450 − 2780 = 670 brüt − 70 box = 600 net");
  esit(AH.kalanMalTahmini(2780, 1850), 930, "1. parça sonrası kalan mal ~930 kg");

  const p2 = AH.farkTartimHesapla({ oncekiKg: 2780, yeniKg: 2250, kap: "cuval", adet: 10, boxDaraKg: 35 });
  esit([p2.hata, p2.farkKg, p2.daraKg, p2.netKg], ["", 530, 0, 530], "2. parça: 2780 − 2250 = 530 çuval → 530 net");
  esit(AH.kalanMalTahmini(2250, 1850), 400, "2. parça sonrası kalan mal ~400 kg");

  const p3 = AH.farkTartimHesapla({ oncekiKg: 2250, yeniKg: 1850, kap: "kasa", adet: 12, boxDaraKg: 35 });
  esit([p3.hata, p3.farkKg, p3.daraKg, p3.netKg], ["", 400, 0, 400], "3. parça (boş): 2250 − 1850 = 400 kasa → 400 net");
  esit(p1.netKg + p2.netKg + p3.netKg, 1530, "3 parça net toplamı = 1.530 kg");

  // Kayıtlı boş ağırlıkla bitirme (k3KayitKontrol)
  const k3Bos = KI.k3KayitKontrol({
    dokme: false,
    ad: "Ayşe Demir",
    telefon: "",
    kap: "kasa",
    adet: 12,
    boxDaraKg: 35,
    tartimYontemi: "kayitli_bos",
    oncekiKg: 2250,
    yeniKg: 1850,
  });
  esit([k3Bos.gecerli, k3Bos.hesap.farkKg, k3Bos.hesap.netKg], [true, 400, 400], "kayıtlı boş ağırlıkla bitirme hesabı doğru");

  // Doğrulama hataları
  const hBuyuk = AH.farkTartimHesapla({ oncekiKg: 2780, yeniKg: 2900, kap: "cuval", adet: 5 });
  check(hBuyuk.hata.includes("büyük olamaz"), "doğrulama: yeni tartım > önceki engellenir");
  const hSifir = AH.farkTartimHesapla({ oncekiKg: 2780, yeniKg: 2780, kap: "cuval", adet: 5 });
  check(hSifir.hata.includes("0 ya da eksi"), "doğrulama: fark = 0 engellenir");
  const hBox = AH.farkTartimHesapla({ oncekiKg: 2780, yeniKg: 2720, kap: "box", adet: 2, boxDaraKg: 35 });
  check(hBox.hata.includes("küçük olmalı"), "doğrulama: box darası (70) > fark (60) engellenir");

  // ±%3 boş ağırlık güncelleme sorusu
  const sNormal = AH.bosAgirlikSapmaKontrol(1850, 1905, "fark"); // %2,97
  esit(sNormal.sorulsun, false, "±%3 eşiği: %2,97 sapmada soru çıkmaz");
  const sFarkli = AH.bosAgirlikSapmaKontrol(1850, 1920, "fark"); // %3,78
  esit(sFarkli.sorulsun, true, "±%3 eşiği: 1850 vs 1920 (%3,8) soru çıkar");
  check(sFarkli.mesaj.includes("Boş ağırlığı güncelle?"), "±%3 mesajı Türkçe ve açık");
  const sKayitliBos = AH.bosAgirlikSapmaKontrol(1850, 1920, "kayitli_bos");
  esit(sKayitliBos.sorulsun, false, "kayıtlı boş ağırlıkla bitirmede ±%3 sorusu çıkmaz");

  // Tutarsızlık uyarısı eşiği: max(20 kg, araç farkının %1'i)
  const tTam = AH.parcaliTutarlilikKontrol({ ilkTartimKg: 3450, sonTartimKg: 1850, parcaBrutler: [670, 530, 400] });
  esit([tTam.uyari, tTam.esikKg, tTam.sapmaKg], [false, 20, 0], "tutarlılık: tam eşitlikte uyarı yok, eşik 20 kg");

  const t18 = AH.parcaliTutarlilikKontrol({ ilkTartimKg: 3450, sonTartimKg: 1850, parcaBrutler: [670, 530, 382] });
  esit([t18.uyari, t18.esikKg, t18.sapmaKg], [false, 20, 18], "tutarlılık: 18 kg sapma ≤ 20 kg eşik → uyarı yok");

  const t25 = AH.parcaliTutarlilikKontrol({ ilkTartimKg: 3450, sonTartimKg: 1850, parcaBrutler: [670, 530, 375] });
  esit([t25.uyari, t25.esikKg, t25.sapmaKg], [true, 20, 25], "tutarlılık: 25 kg sapma > 20 kg eşik → onaylı uyarı çıkar");
  check(t25.mesaj.includes("Kontrol et veya yine de kaydet"), "tutarsızlık uyarısı engellemez, onay ister");

  // Büyük yük (araç farkı 5.000 kg → %1 = 50 kg > 20 kg)
  const tBuyuk45 = AH.parcaliTutarlilikKontrol({ ilkTartimKg: 8000, sonTartimKg: 3000, parcaBrutler: [2500, 2455] });
  esit([tBuyuk45.uyari, tBuyuk45.esikKg, tBuyuk45.sapmaKg], [false, 50, 45], "tutarlılık (5000 kg): 45 kg ≤ %1 (50 kg) → uyarı yok");
  const tBuyuk55 = AH.parcaliTutarlilikKontrol({ ilkTartimKg: 8000, sonTartimKg: 3000, parcaBrutler: [2500, 2445] });
  esit([tBuyuk55.uyari, tBuyuk55.esikKg, tBuyuk55.sapmaKg], [true, 50, 55], "tutarlılık (5000 kg): 55 kg > %1 (50 kg) → uyarı çıkar");
}

// ===================================================================== 4) D1, D2 VE D3 DÜZELTMELERİ
{
  // D1: 0 parçalı kabul iptal edilebilir; 1+ parçalı iptal edilemez
  const bekl = KI.k1Bekleyenler([], [
    { id: 1, tur: "dokme", durum: "isim_bekliyor", brut_kg: 2400, parca_sayisi: 0, olusturma: 1000 },
    { id: 2, tur: "parcali", durum: "isim_bekliyor", brut_kg: 3450, parca_sayisi: 0, olusturma: 2000 },
    { id: 3, tur: "parcali", durum: "isim_bekliyor", brut_kg: 3450, parca_sayisi: 1, olusturma: 3000 },
  ]);
  esit(bekl.map((x) => [x.id, x.iptalEdilebilir]), [[1, true], [2, true], [3, false]], "D1: yalnız 0 parçalı kabuller iptalEdilebilir");

  // D2: açık kabul / dara bekleyen sıra tespiti
  const plakaHarita = new Map([
    ["enc-a", "45 ABC 467"],
    ["enc-b", "09 KMY 88"],
  ]);
  const acikKabul = AH.acikAracDurumuBul(
    "45abc467",
    [{ id: 5, durum: "isim_bekliyor", tur: "parcali", plaka_sifreli: "enc-a" }],
    [],
    plakaHarita
  );
  esit([acikKabul.tur, acikKabul.kabul.id], ["acik_kabul", 5], "D2: açık kabuldeki plaka tekrar girilince mevcut kabule yönlenir");

  const acikDara = AH.acikAracDurumuBul(
    "09 kmy 88",
    [],
    [{ id: 9, durum: "sirada", brut_kg: 2500, dara_kg: null, plaka_sifreli: "enc-b" }],
    plakaHarita
  );
  esit([acikDara.tur, acikDara.satir.id], ["dara_bekliyor", 9], "D2: dara bekleyen plaka K4'e yönlenir");

  // D3 + kayıtlı araç önceliği
  const kayitliAraclar = [
    { id: 1, cozulemedi: false, plaka: "45 ABC 467", tur: "Transit", olusturma: 100 },
    { id: 2, cozulemedi: false, plaka: "45 ABC 999", tur: "Kamyon", olusturma: 200 },
  ];
  const kabuller = [{ id: 10, durum: "tamam", plaka_sifreli: "enc-b", olusturma: 99999 }];
  const on1 = KI.sonPlakaOnerileri({ kayitliAraclar, kabuller, sira: [], plakaHarita, yazilan: "" });
  esit(on1.map((x) => x.plaka), ["45 ABC 999", "45 ABC 467", "09 KMY 88"], "kayıtlı araçlar öneri çiplerinde her zaman önce gelir");

  const onD3 = KI.sonPlakaOnerileri({ kayitliAraclar, kabuller, sira: [], plakaHarita, yazilan: "45 abc 467" });
  check(!onD3.some((x) => x.plaka === "45 ABC 467"), "D3: yazılan plakanın kendisi öneri çipinde tekrar gösterilmez");
  esit(onD3, [], "D3: tam eşleşen başka plaka yoksa öneri listesi boş");

  // Destek istemci koruması: /arac* yasaklı
  esit(DG.istemciIzinli("/api/yaghane/arac", "GET"), false, "YD9 C8: destek oturumunda GET /arac yasak");
  esit(DG.istemciIzinli("/api/yaghane/arac", "POST"), false, "YD9 C8: destek oturumunda POST /arac yasak");
  esit(DG.istemciIzinli("/api/yaghane/arac/1", "PUT"), false, "YD9 C8: destek oturumunda PUT /arac/:id yasak");
  esit(DG.istemciIzinli("/api/yaghane/arac/1/bos-agirlik", "POST"), false, "YD9 C8: destek oturumunda POST /bos-agirlik yasak");
  esit(DG.istemciIzinli("/api/yaghane/arac/1", "DELETE"), false, "YD9 C8: destek oturumunda DELETE /arac/:id yasak");
}

// ===================================================================== 5) OFİS "KAYITLI ARAÇLAR" KARTI (GERÇEK ofis.js + SAHTE DOM)
{
  const betik = `
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const htmlYol = process.env.TEST_HTML;
const girisJs = process.env.TEST_JS;
const anahtarJs = process.env.TEST_ANAHTAR;
const senaryo = process.env.TEST_SENARYO;

const AN = await import(pathToFileURL(anahtarJs).href);
const sir = AN.yeniSir();
const parola = AN.parolaYaz(sir);
const anahtarIzi = await AN.iz(sir, "ornekyaghane");

function classListKur(el) {
  const set = new Set();
  const senk = () => { el._className = [...set].join(" "); };
  return {
    add(...adlar) { for (const a of adlar) if (a) set.add(a); senk(); },
    remove(...adlar) { for (const a of adlar) set.delete(a); senk(); },
    toggle(a, z) { const v = z === undefined ? !set.has(a) : Boolean(z); if (v) set.add(a); else set.delete(a); senk(); return v; },
    contains(a) { return set.has(a); },
    _yukle(str) { set.clear(); for (const x of String(str || "").split(/\\s+/)) if (x) set.add(x); senk(); },
  };
}

function tekSeciciEslesir(el, parca) {
  if (!el || el.nodeType !== 1) return false;
  let k = parca.trim();
  if (!k) return false;
  const attrMatches = [...k.matchAll(/\\[([^=\\]]+)(?:=['"]?([^'"\\]]+)['"]?)?\\]/g)];
  k = k.replace(/\\[[^\\]]+\\]/g, "");
  for (const am of attrMatches) {
    const gercek = el.getAttribute(am[1]);
    if (am[2] === undefined) { if (gercek === null) return false; }
    else if (gercek !== am[2]) return false;
  }
  const idM = k.match(/#([A-Za-z0-9_-]+)/);
  if (idM && el.id !== idM[1]) return false;
  k = k.replace(/#[A-Za-z0-9_-]+/g, "");
  const clsM = [...k.matchAll(/\\.([A-Za-z0-9_-]+)/g)].map((x) => x[1]);
  for (const c of clsM) { if (!el.classList.contains(c)) return false; }
  k = k.replace(/\\.[A-Za-z0-9_-]+/g, "");
  if (k && el.tagName.toLowerCase() !== k.toLowerCase()) return false;
  return true;
}

function seciciEslesir(el, secici) {
  for (const dal of secici.split(",")) {
    const adimlar = dal.trim().split(/\\s+/).filter(Boolean);
    if (!adimlar.length) continue;
    if (!tekSeciciEslesir(el, adimlar[adimlar.length - 1])) continue;
    let cur = el.parentNode;
    let i = adimlar.length - 2;
    while (i >= 0 && cur) {
      if (tekSeciciEslesir(cur, adimlar[i])) i--;
      cur = cur.parentNode;
    }
    if (i < 0) return true;
  }
  return false;
}

function dugumKur(tag, nodeType = 1) {
  const attrs = new Map();
  const listeners = new Map();
  const el = {
    nodeType,
    tagName: String(tag || "").toUpperCase(),
    parentNode: null,
    get parentElement() { return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null; },
    childNodes: [],
    get children() { return this.childNodes.filter((c) => c.nodeType === 1); },
    get firstChild() { return this.childNodes[0] || null; },
    get lastChild() { return this.childNodes[this.childNodes.length - 1] || null; },
    get isConnected() { let p = this; while (p) { if (p === document) return true; p = p.parentNode; } return false; },
    _id: "",
    get id() { return this._id; },
    set id(v) { this._id = String(v || ""); attrs.set("id", this._id); },
    _className: "",
    get className() { return this._className; },
    set className(v) { this.classList._yukle(v); },
    _text: "",
    get textContent() {
      if (this.nodeType === 3) return this._text;
      if (this.childNodes.length === 0) return this._text;
      return this.childNodes.map((c) => c.textContent).join("");
    },
    set textContent(v) { this.childNodes = []; this._text = String(v === null || v === undefined ? "" : v); },
    value: "", checked: false, disabled: false, type: "", href: "", htmlFor: "", dataset: {},
    setAttribute(a, v) {
      const s = String(v); attrs.set(a, s);
      if (a === "id") this._id = s;
      if (a === "class") this.classList._yukle(s);
      if (a.startsWith("data-")) {
        this.dataset[a.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = s;
      }
    },
    getAttribute(a) {
      if (a === "id") return this._id || null;
      if (a === "class") return this._className || null;
      if (a.startsWith("data-")) {
        const camel = a.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        if (camel in this.dataset) return String(this.dataset[camel]);
      }
      return attrs.has(a) ? attrs.get(a) : null;
    },
    removeAttribute(a) { attrs.delete(a); },
    appendChild(c) { if (c.parentNode) c.remove(); c.parentNode = this; this.childNodes.push(c); return c; },
    append(...items) { for (const it of items) if (it != null) this.appendChild(typeof it === "string" ? document.createTextNode(it) : it); },
    replaceChildren(...items) { this.childNodes = []; this.append(...items); },
    prepend(...items) {
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i]; if (it == null) continue;
        const node = typeof it === "string" ? document.createTextNode(it) : it;
        if (node.parentNode) node.remove(); node.parentNode = this; this.childNodes.unshift(node);
      }
    },
    insertBefore(yeni, ref) {
      if (yeni.parentNode) yeni.remove(); yeni.parentNode = this;
      const idx = ref ? this.childNodes.indexOf(ref) : -1;
      if (idx === -1) this.childNodes.push(yeni); else this.childNodes.splice(idx, 0, yeni);
      return yeni;
    },
    after(...items) {
      if (!this.parentNode) return;
      const p = this.parentNode; let idx = p.childNodes.indexOf(this) + 1;
      for (const it of items) {
        const node = typeof it === "string" ? document.createTextNode(it) : it;
        if (node.parentNode) node.remove(); node.parentNode = p; p.childNodes.splice(idx++, 0, node);
      }
    },
    remove() {
      if (!this.parentNode) return;
      const i = this.parentNode.childNodes.indexOf(this);
      if (i !== -1) this.parentNode.childNodes.splice(i, 1);
      this.parentNode = null;
    },
    contains(hedef) { let c = hedef; while (c) { if (c === this) return true; c = c.parentNode; } return false; },
    closest(s) { let c = this; while (c && c.nodeType === 1) { if (seciciEslesir(c, s)) return c; c = c.parentNode; } return null; },
    querySelectorAll(s) {
      const out = [];
      const gez = (d) => { for (const c of d.childNodes) if (c.nodeType === 1) { if (seciciEslesir(c, s)) out.push(c); gez(c); } };
      gez(this); return out;
    },
    querySelector(s) { return this.querySelectorAll(s)[0] || null; },
    addEventListener(ad, fn) { if (!listeners.has(ad)) listeners.set(ad, []); listeners.get(ad).push(fn); },
    removeEventListener(ad, fn) { const l = listeners.get(ad); if (l) listeners.set(ad, l.filter((x) => x !== fn)); },
    dispatch(ad) { for (const fn of (listeners.get(ad) || []).slice()) fn({ preventDefault() {}, target: this }); },
    focus() {}, blur() {},
    click() { if (!this.disabled) this.dispatch("click"); },
  };
  el.classList = classListKur(el);
  return el;
}

const document = dugumKur("#document", 9);
const htmlEl = dugumKur("html");
const headEl = dugumKur("head");
const bodyEl = dugumKur("body");
document.documentElement = htmlEl; document.head = headEl; document.body = bodyEl;
document.appendChild(htmlEl); htmlEl.appendChild(headEl); htmlEl.appendChild(bodyEl);
document.visibilityState = "visible"; document.hidden = false; document.activeElement = null;
document.createElement = (t) => dugumKur(t, 1);
document.createDocumentFragment = () => dugumKur("#document-fragment", 11);
document.createTextNode = (t) => { const x = dugumKur("#text", 3); x._text = String(t || ""); return x; };
document.getElementById = (id) => document.querySelector("#" + id);

const htmlMetin = readFileSync(htmlYol, "utf8");
const bodyIcerik = (htmlMetin.match(/<body>([\\s\\S]*?)<\\/body>/) || ["", ""])[1];
const voidler = new Set(["input", "meta", "link", "br", "hr", "img", "col", "area", "base", "source"]);
const yigin = [bodyEl];
const tokRe = /<(\\/)?([a-zA-Z0-9-]+)([^>]*)>/g;
let m;
while ((m = tokRe.exec(bodyIcerik))) {
  const kapama = Boolean(m[1]); const tag = m[2].toLowerCase(); const attrStr = m[3] || "";
  if (kapama) { while (yigin.length > 1 && yigin[yigin.length - 1].tagName.toLowerCase() !== tag) yigin.pop(); if (yigin.length > 1) yigin.pop(); continue; }
  const dugum = dugumKur(tag);
  for (const am of attrStr.matchAll(/([a-zA-Z0-9_-]+)(?:="([^"]*)")?/g)) dugum.setAttribute(am[1], am[2] === undefined ? "" : am[2]);
  yigin[yigin.length - 1].appendChild(dugum);
  if (!voidler.has(tag) && !attrStr.trim().endsWith("/")) yigin.push(dugum);
}

const depoHarita = new Map([["zd_gorunum", "yeni"]]);
if (senaryo === "normal") {
  depoHarita.set("zs_anahtar_ornekyaghane", parola);
}
const depoKur = (harita) => ({
  getItem: (k) => (harita.has(k) ? harita.get(k) : null),
  setItem: (k, v) => harita.set(k, String(v)),
  removeItem: (k) => harita.delete(k),
  key: (i) => [...harita.keys()][i] ?? null,
  get length() { return harita.size; },
});
const localStorage = depoKur(depoHarita);
const sessionStorage = depoKur(new Map());
const loc = { origin: "https://sira.zeytindefteri.tr", host: "sira.zeytindefteri.tr", pathname: "/yaghane/ofis.html", search: "?gorunum=yeni", hash: "#ayarlar", href: "https://sira.zeytindefteri.tr/yaghane/ofis.html?gorunum=yeni#ayarlar", replace() {}, reload() {} };
globalThis.document = document; globalThis.localStorage = localStorage; globalThis.sessionStorage = sessionStorage;
globalThis.location = loc; globalThis.history = { replaceState() {}, pushState() {} };
Object.defineProperty(globalThis, "navigator", { value: { userAgent: "TestAgent" }, configurable: true });
const gercekTimeout = globalThis.setTimeout;
globalThis.window = {
  document, localStorage, sessionStorage, location: loc, history: globalThis.history, navigator: globalThis.navigator, crypto: globalThis.crypto,
  addEventListener() {}, removeEventListener() {}, scrollTo() {}, matchMedia: () => ({ matches: false, addEventListener() {} }),
  setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
};
globalThis.setInterval = () => 0; globalThis.setTimeout = () => 0;

const istekler = [];
const aracDb = [];
let sonAracId = 10;
const yanit = (status, nesne) => ({ status, ok: status >= 200 && status < 300, json: async () => nesne, text: async () => JSON.stringify(nesne) });

globalThis.fetch = async (url, init) => {
  const yol = String(url);
  const yontem = (init && init.method) || "GET";
  const govde = init && init.body ? JSON.parse(String(init.body)) : null;
  istekler.push(yontem + " " + yol);
  if (yol.startsWith("/api/yaghane/gun")) {
    return yanit(200, {
      simdi: Date.now(), gun: "2026-12-14", web_surum: "zs-46",
      destek: senaryo === "destek",
      yaghane: { id: 1, ad: "Örnek Yağhane", kisa_ad: "ornekyaghane" },
      ben: { kullanici_adi: "ofis1", rol: "ofis", patron: true },
      yetki: { goc: true, yonetim_patron: 0, ben_patron: true },
      ayar: {
        anahtar_izi: anahtarIzi, kapasite_kg_saat: 1000, gun_baslangic: "06:00", yag_birimi: "litre",
        kasa_acik: false, kantar_acik: false,
        kabul: { goc: true, acik: false, box_dara_kg: 35, sezon_randiman: 5 },
        arac: { goc: true },
      },
      ozet: { bekleyen: 0, isleniyor: 0, bekleyen_kg: 0, islenen_kg: 0, yag_kg: 0, kuyruk_sonu: null },
      istek_bugun: 10, isabet: null,
      sira: [], kabuller: [],
    });
  }
  if (yol === "/api/yaghane/arac" && yontem === "GET") {
    return yanit(200, { araclar: aracDb.slice() });
  }
  if (yol === "/api/yaghane/arac" && yontem === "POST") {
    const kayit = { id: ++sonAracId, veri_sifreli: govde.veri_sifreli, anahtar_izi: anahtarIzi, olusturma: Date.now(), guncelleme: Date.now() };
    aracDb.push(kayit);
    return yanit(201, { arac: kayit });
  }
  const mId = /^\\/api\\/yaghane\\/arac\\/(\\d+)$/.exec(yol);
  if (mId && yontem === "PUT") {
    const k = aracDb.find((x) => x.id === Number(mId[1]));
    k.veri_sifreli = govde.veri_sifreli;
    k.guncelleme = Date.now();
    return yanit(200, { arac: k });
  }
  if (mId && yontem === "DELETE") {
    const idx = aracDb.findIndex((x) => x.id === Number(mId[1]));
    aracDb.splice(idx, 1);
    return yanit(200, { ok: true, id: Number(mId[1]) });
  }
  if (yol.startsWith("/api/yaghane/kullanicilar")) return yanit(200, { kullanicilar: [] });
  if (yol.startsWith("/api/yaghane/cihazlar")) return yanit(200, { cihazlar: [] });
  if (yol.startsWith("/api/yaghane/rapor")) return yanit(200, { gunler: [], toplam: { gelen: 0, gelen_kg: 0, islenen_kg: 0, yag_kg: 0, iptal: 0 } });
  return yanit(200, {});
};

const bekle = async (fn) => {
  for (let i = 0; i < 150; i++) {
    if (fn()) return;
    await new Promise((r) => gercekTimeout(r, 10));
  }
};

new Function(readFileSync("${join(js, "gorunum.js").replace(/\\/g, "\\\\")}", "utf8"))();
await import(pathToFileURL(girisJs).href);
await bekle(() => Boolean(document.getElementById("arac-ayar-kart")));
if (senaryo === "normal") {
  await bekle(() => document.getElementById("arac-plaka"));
} else {
  await new Promise((r) => gercekTimeout(r, 80));
}

const kart = document.getElementById("arac-ayar-kart");
const sonuc = {
  gorunur: Boolean(kart && !kart.classList.contains("gizli")),
  metin: kart ? kart.textContent : "",
  aracIstekleri: istekler.filter((x) => x.includes("/api/yaghane/arac")),
};

if (senaryo === "normal") {
  const plaka = document.getElementById("arac-plaka");
  plaka.value = "45 ABC 467"; plaka.dispatch("input");
  const bos = document.getElementById("arac-bos-kg");
  bos.value = "1850"; bos.dispatch("input");
  kart.querySelector('[data-arac-tur="Transit"]').click();
  kart.querySelector('[data-arac-gelis="parcali"]').click();
  const fab = document.getElementById("arac-fabrika");
  fab.checked = true; fab.dispatch("change");
  kart.querySelector("form").dispatch("submit");
  await bekle(() => kart.textContent.includes("Fabrika transiti · 45 ABC 467"));
  sonuc.eklendi = kart.textContent.includes("Fabrika transiti · 45 ABC 467") && kart.textContent.includes("boş 1.850 kg");

  // Düzenle: boş ağırlık 1900 yap
  kart.querySelector('[data-arac-duzenle]').click();
  const bos2 = document.getElementById("arac-bos-kg");
  bos2.value = "1900"; bos2.dispatch("input");
  kart.querySelector("form").dispatch("submit");
  await bekle(() => kart.textContent.includes("boş 1.900 kg"));
  sonuc.duzenlendi = kart.textContent.includes("boş 1.900 kg");

  // Sil (onaylı)
  kart.querySelector('[data-arac-sil]').click();
  kart.querySelector('[data-arac-sil-onay]').click();
  await bekle(() => kart.textContent.includes("Henüz kayıtlı araç yok"));
  sonuc.silindi = kart.textContent.includes("Henüz kayıtlı araç yok");
  sonuc.aracIstekleri = istekler.filter((x) => x.includes("/api/yaghane/arac"));
}
console.log(JSON.stringify(sonuc));
`;

  const calistir = (senaryo) => {
    const r = spawnSync(process.execPath, ["--no-warnings", "--input-type=module", "-e", betik], {
      env: {
        ...process.env,
        TEST_HTML: join(yag, "ofis.html"),
        TEST_JS: join(js, "ofis.js"),
        TEST_ANAHTAR: join(js, "anahtar.js"),
        TEST_SENARYO: senaryo,
      },
      encoding: "utf8",
    });
    check(r.status === 0, "ofis kartı senaryo " + senaryo + " çıkış 0: " + (r.stderr || "").trim());
    return JSON.parse((r.stdout || "").trim().split("\n").pop() || "{}");
  };

  const sNormal = calistir("normal");
  esit(sNormal.gorunur, true, "ofis Kayıtlı araçlar kartı göç varken kabul kapalıyken de görünür");
  esit(sNormal.eklendi, true, "ofis kartı: Fabrika transiti · 45 ABC 467 eklendi");
  esit(sNormal.duzenlendi, true, "ofis kartı: düzenleme ile boş 1.900 kg güncellendi");
  esit(sNormal.silindi, true, "ofis kartı: onaylı silme kaydı kaldırdı");
  check(
    sNormal.aracIstekleri.includes("POST /api/yaghane/arac") &&
      sNormal.aracIstekleri.some((x) => x.startsWith("PUT /api/yaghane/arac/")) &&
      sNormal.aracIstekleri.some((x) => x.startsWith("DELETE /api/yaghane/arac/")),
    "ofis kartı POST, PUT ve DELETE /arac uçlarını çağırdı"
  );

  const sAnahtarsiz = calistir("anahtarsiz");
  esit(sAnahtarsiz.gorunur, true, "anahtarsız cihazda kart görünür");
  check(sAnahtarsiz.metin.includes("Fabrika anahtarı gerekli"), "anahtarsız cihazda 'Fabrika anahtarı gerekli' yazar");
  esit(sAnahtarsiz.aracIstekleri, [], "anahtarsız cihazda /arac isteği atılmaz");

  const sDestek = calistir("destek");
  esit(sDestek.gorunur, false, "YD9 C8: destek oturumunda Kayıtlı araçlar kartı gizli");
  esit(sDestek.aracIstekleri, [], "YD9 C8: destek oturumunda GET /arac hiç atılmaz");
}

// ===================================================================== 6) SÜRÜM (zs-46), SW ÖNBELLEK VE CSP DENETİMİ
{
  const sw = readFileSync(join(yag, "sw.js"), "utf8");
  const swSurum = (/const SURUM = "(zs-[0-9]+)";/.exec(sw) || [])[1];
  esit(swSurum, "zs-102", "sw.js SURUM = zs-102");
  esit(SURUM, "zs-102", "surum.js SURUM = zs-102");
  check(sw.includes('"/yaghane/js/aracHesap.js"'), "sw.js DOSYALAR içinde aracHesap.js");
  check(sw.includes('"/yaghane/js/aracPanel.js"'), "sw.js DOSYALAR içinde aracPanel.js");

  const hesapKaynak = readFileSync(join(js, "aracHesap.js"), "utf8");
  const panelKaynak = readFileSync(join(js, "aracPanel.js"), "utf8");
  check(!/\bdocument\b|\bwindow\b|localStorage|sessionStorage|\bfetch\s*\(/.test(hesapKaynak), "aracHesap.js saf (DOM/depolama/ağ yok)");
  check(!/style=|\.style\b|innerHTML|insertAdjacentHTML|outerHTML/.test(panelKaynak), "aracPanel.js CSP uyumlu");
  check(!/localStorage|sessionStorage/.test(panelKaynak), "aracPanel.js kişisel veriyi tarayıcı deposuna yazmaz");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD14 kayıtlı araçlar ve parçalı fark tartımı (web)");
process.exit(bad ? 1 : 0);
