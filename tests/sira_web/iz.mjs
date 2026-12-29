// YD15 — İz kaydı, personel kripto, QR kartı, ortak cihaz nöbeti, 10 dk düzeltme,
// ofis etiket kuyruğu (kod:duzeltme_no) ve Patron İz kaydı web testleri.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const yag = join(root, "web/sira/yaghane");
const js = join(yag, "js");

const A = await import(join(js, "anahtar.js"));
const IH = await import(join(js, "izHesap.js"));
const EK = await import(join(js, "etiketKuyrugu.js"));
const HB = await import(join(js, "hataBildir.js"));
const PM = await import(join(js, "panel-menu.js"));
const CE = await import(join(js, "cihazEkran.js"));
const DG = await import(join(js, "destekGorunum.js"));
const SR = await import(join(js, "surum.js"));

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

// ================================================================ 1) Personel kripto (anahtar.js)
{
  const sir = A.yeniSir();
  const KISA = "ortahan";
  const pAn = await A.personelAnahtari(sir, KISA);
  const baskaFab = await A.personelAnahtari(sir, "baskafab");
  const adAn = await A.adAnahtari(sir, KISA);

  const sifAd = await A.personelAdSifrele(pAn, KISA, "  Ahmet   Kaya  ");
  check(typeof sifAd === "string" && sifAd.startsWith("1."), "personel adı şifrelendi");
  check(!sifAd.includes("Ahmet") && !sifAd.includes("Kaya"), "şifreli metinde düz ad yok");
  esit(await A.personelAdCoz(pAn, KISA, sifAd), "Ahmet Kaya", "personel adı doğru anahtarla çözülür");
  esit(await A.personelAdCoz(baskaFab, KISA, sifAd), null, "başka fabrika anahtarı personel adını çözemez");
  esit(await A.personelAdCoz(adAn, KISA, sifAd), null, "ad anahtarı personel adını çözemez");
  esit(await A.personelAdCoz(pAn, "baskafab", sifAd), null, "başka AAD (kisaAd) çözemez");
  esit(await A.personelGorevCoz(pAn, KISA, sifAd), null, "görev AAD'ı ile personel adı çözülemez");

  const sifGor = await A.personelGorevSifrele(pAn, KISA, "Gece vardiyası · Kantar");
  esit(await A.personelGorevCoz(pAn, KISA, sifGor), "Gece vardiyası · Kantar", "görev notu doğru çözülür");
  esit(await A.personelAdCoz(pAn, KISA, sifGor), null, "ad AAD'ı ile görev notu çözülemez");
  esit(await A.personelAdSifrele(pAn, KISA, "   "), null, "boş personel adı null");
  esit(await A.personelGorevSifrele(pAn, KISA, ""), null, "boş görev notu null");
  check(A.personelAdTemizle("Ş".repeat(50)).length <= 40, "personel adı 40 karaktere kesilir");
  check(new TextEncoder().encode(A.personelAdTemizle("Ş".repeat(50))).length <= 60, "personel adı 60 bayta kesilir");
}

// ================================================================ 2) QR kart basımı (içerikte ad YOK) + hataBildir
{
  const belirtec = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-AbCdE";
  esit(IH.kartQrMetni(belirtec), "zd-kart:1:" + belirtec, "QR metni biçimi");
  esit(IH.kartQrCoz("zd-kart:1:" + belirtec), { tur: "qr", belirtec }, "QR metni çözülür");
  esit(IH.kartQrCoz(belirtec), { tur: "qr", belirtec }, "çıplak 43 krk belirteç çözülür");
  esit(IH.kartQrCoz("4821"), { tur: "kod", kisaKod: "4821" }, "4 haneli kısa kart kodu çözülür");
  esit(IH.kartQrCoz("123"), null, "3 haneli kod reddedilir");
  esit(IH.kartQrCoz("zd-kart:2:" + belirtec), null, "bilinmeyen QR sürümü reddedilir");

  const satirlar = IH.personelKartSatirlari({
    fabrika: "Ortahan Yağhane",
    kisaAd: "ortahan",
    ad: "Ahmet Kaya",
    gorev: "Kantar",
    belirtec,
    kisaKod: "4821",
  });
  const qrSatir = satirlar.find((s) => s.tur === "qr");
  check(Boolean(qrSatir), "kart satırlarında QR satırı var");
  esit(qrSatir.metin, "zd-kart:1:" + belirtec, "QR içeriği yalnız belirteçtir");
  check(
    !qrSatir.metin.includes("Ahmet") && !qrSatir.metin.includes("Kaya") && !qrSatir.metin.includes("Kantar") && !qrSatir.metin.includes("4821"),
    "QR içeriğinde personel adı, görev ve kısa kod YOK"
  );
  check(satirlar.some((s) => s.tur === "ad" && s.metin === "Ahmet Kaya"), "kartın görünen yüzünde personel adı basılır");
  check(satirlar.some((s) => s.tur === "kod" && s.metin === "Kart no: 4821"), "kartın görünen yüzünde 4 haneli kart no basılır");

  const temiz = HB.mesajTemizle("Kart zd-kart:1:" + belirtec + " okunamadı");
  check(!temiz.includes(belirtec) && !temiz.includes("zd-kart:"), "hataBildir kart belirtecini maskeler");
}

// ================================================================ 3) Ofis etiket kuyruğu (kod + ":" + duzeltme_no)
{
  const depoMap = new Map();
  const d = {
    getItem: (k) => (depoMap.has(k) ? depoMap.get(k) : null),
    setItem: (k, v) => depoMap.set(k, String(v)),
    removeItem: (k) => depoMap.delete(k),
  };
  const s1 = { id: 1, kod: "1111", kabul_id: 10, durum: "sirada", sira_no: 1, kg: 800, duzeltme_no: 0 };
  const s2 = { id: 2, kod: "2222", kabul_id: 11, durum: "sirada", sira_no: 2, kg: 900, duzeltme_no: 0 };
  esit(EK.etiketAnahtari(s1), "1111:0", "etiketAnahtari kod:duzeltme_no biçiminde");
  esit(EK.etiketBekleyenler([s1, s2], EK.basilanlariOku(d, "2026-12-14")).map((x) => x.kod), ["1111", "2222"], "ikisi de basılmamışken listede");

  // s1 yeni anahtarla, s2 eski yalın kodla basıldı işaretlenir
  EK.basildiIsaretle(d, "2026-12-14", [EK.etiketAnahtari(s1), "2222"]);
  esit(EK.etiketBekleyenler([s1, s2], EK.basilanlariOku(d, "2026-12-14")), [], "basılınca ikisi de listeden düşer");

  // K_DUZELT sonrası duzeltme_no 1 artar → ikisi de ofis "Basılacak etiketler" listesine kendiliğinden geri düşer!
  const s1Duz = { ...s1, kg: 750, duzeltme_no: 1 };
  const s2Duz = { ...s2, kg: 950, duzeltme_no: 1 };
  esit(
    EK.etiketBekleyenler([s1Duz, s2Duz], EK.basilanlariOku(d, "2026-12-14")).map((x) => x.kod),
    ["1111", "2222"],
    "duzeltme_no artınca düzeltilen kayıtlar ofis etiket listesine geri düşer"
  );

  // Yeni sürüm basılınca tekrar listeden çıkar
  EK.basildiIsaretle(d, "2026-12-14", [EK.etiketAnahtari(s1Duz)]);
  esit(
    EK.etiketBekleyenler([s1Duz, s2Duz], EK.basilanlariOku(d, "2026-12-14")).map((x) => x.kod),
    ["2222"],
    "1111:1 basılınca yalnız 2222 kalır"
  );
}

// ================================================================ 4) Son kayıtlarım (10 dk) + İz satır biçimi & süzme
{
  const SIMDI = Date.parse("2026-12-14T11:40:00Z"); // 14:40 TR
  const sira = [
    { id: 1, sira_no: 10, kod: "1001", durum: "sirada", kg: 800, olusturma: SIMDI - 2 * 60000, olusturan_cihaz_id: 5, olusturan_personel_id: 7 },
    { id: 2, sira_no: 11, kod: "1002", durum: "sirada", kg: 600, olusturma: SIMDI - (9 * 60000 + 59000), olusturan_cihaz_id: 5, olusturan_personel_id: 7 },
    { id: 3, sira_no: 12, kod: "1003", durum: "sirada", kg: 500, olusturma: SIMDI - 10 * 60000, olusturan_cihaz_id: 5, olusturan_personel_id: 7 }, // 10:00 doldu
    { id: 4, sira_no: 13, kod: "1004", durum: "isleniyor", kg: 500, olusturma: SIMDI - 1 * 60000, olusturan_cihaz_id: 5, olusturan_personel_id: 7 }, // sırada değil
    { id: 5, sira_no: 14, kod: "1005", durum: "sirada", kg: 500, olusturma: SIMDI - 1 * 60000, olusturan_cihaz_id: 6, olusturan_personel_id: 7 }, // başka cihaz
    { id: 6, sira_no: 15, kod: "1006", durum: "sirada", kg: 500, olusturma: SIMDI - 1 * 60000, olusturan_cihaz_id: 5, olusturan_personel_id: 8 }, // başka personel
  ];
  const ortakListe = IH.k1SonKayitlarim(sira, { cihazId: 5, personelId: 7, ortak: true, simdi: SIMDI });
  esit(ortakListe.map((x) => x.id), [1, 2], "ortak cihaz Son kayıtlarım: yalnız kendi nöbet + sırada + <10 dk (yeniden eskiye)");
  esit(ortakListe[0].kalanDk, 8, "2 dk önce açılan kayıt: 8 dk kaldı");
  esit(ortakListe[1].kalanDk, 1, "9:59 önce açılan kayıt: 1 dk kaldı");

  const kisiselListe = IH.k1SonKayitlarim(sira, { cihazId: 5, ortak: false, simdi: SIMDI });
  esit(kisiselListe.map((x) => x.id), [6, 1, 2], "kişisel cihazda tüm cihaz kayıtları (<10 dk)");
  esit(IH.k1SonKayitlarim(sira, { cihazId: 5, personelId: null, ortak: true, simdi: SIMDI }), [], "ortak cihaz nöbetsizken liste boş");

  // İz satır biçimleri (iş emrindeki örneklerle birebir uyum)
  const pMap = new Map([[7, "Ahmet"]]);
  const satirDara = IH.izSatirMetni(
    {
      zaman: Date.parse("2026-12-14T11:32:00Z"),
      kod: "DARA_ALINDI",
      cihaz_id: 3,
      cihaz_ad: "İbrahim",
      cihaz_rol: "kantar",
      personel_id: null,
      yeni: 1586,
    },
    pMap
  );
  esit(satirDara, "14:32 · İbrahim · Kantar · Dara alındı · 1.586 kg", "kişisel cihaz iz satır biçimi iş emriyle birebir aynı");

  const satirDuz = IH.izSatirMetni(
    {
      zaman: Date.parse("2026-12-14T11:40:00Z"),
      kod: "KAYIT_DUZELTILDI",
      cihaz_id: 4,
      cihaz_ad: "Ortak kantar tableti",
      cihaz_rol: "kantar",
      personel_id: 7,
      eski: 2500,
      yeni: 2350,
      islem: "kilo",
    },
    pMap
  );
  esit(
    satirDuz,
    "14:40 · Ahmet (nöbet, Ortak kantar tableti) · Kayıt düzeltildi · 2.500 → 2.350 kg",
    "ortak cihaz nöbetli iz satır biçimi iş emriyle birebir aynı"
  );

  const satirSilindi = IH.izSatirMetni(
    {
      zaman: Date.parse("2026-12-14T11:45:00Z"),
      kod: "KAYIT_DUZELTILDI",
      cihaz_id: 4,
      cihaz_ad: "Ortak kantar tableti",
      personel_id: 99,
      personel_silindi: true,
      eski: 100,
      yeni: 100,
      islem: "ad_sms",
    },
    pMap
  );
  check(satirSilindi.includes("Silinmiş personel") && satirSilindi.includes("isim değişti") && satirSilindi.includes("SMS gönderilmişti"), "silinmiş personel + isim/SMS bayrakları doğru");

  const satirNobetsiz = IH.izSatirMetni(
    {
      zaman: Date.parse("2026-12-14T11:50:00Z"),
      kod: "KAYIT_DUZELTILDI",
      cihaz_id: 8,
      cihaz_ad: "Dolum 1",
      cihaz_rol: "dolum",
      personel_id: null,
      eski: 50,
      yeni: 52,
      islem: "yag_nobetsiz",
    },
    pMap
  );
  check(satirNobetsiz.includes("Dolum 1 (nöbetsiz)"), "nöbetsiz çevrimdışı dolum olayı '(nöbetsiz)' gösterir");

  const kayitlar = [
    { id: 1, cihaz_id: 3, personel_id: null, kullanici_id: null },
    { id: 2, cihaz_id: 4, personel_id: 7, kullanici_id: null },
    { id: 3, cihaz_id: null, personel_id: null, kullanici_id: 2 },
  ];
  esit(IH.izSatirSuz(kayitlar, { kisi: "p:7" }).map((x) => x.id), [2], "izSatirSuz personel süzgeci");
  esit(IH.izSatirSuz(kayitlar, { kisi: "u:2" }).map((x) => x.id), [3], "izSatirSuz kullanıcı süzgeci");
  esit(IH.izSatirSuz(kayitlar, { cihazId: 3 }).map((x) => x.id), [1], "izSatirSuz cihaz süzgeci");

  esit(IH.nobetCubukMetni({ ortak: true, anahtarli: true, nobet: { id: 1 } }, "Ahmet"), "Nöbet: Ahmet", "anahtarlı cihaz nöbet çubuğu ad gösterir");
  esit(IH.nobetCubukMetni({ ortak: true, anahtarli: false, nobet: { id: 1 } }, "Ahmet"), "Nöbet açık", "anahtarsız havuz nöbet çubuğu 'Nöbet açık' gösterir");
  esit(IH.nobetCubukMetni({ ortak: false, anahtarli: true, nobet: null }, ""), "", "kişisel cihazda nöbet çubuğu metni boş");
}

// ================================================================ 5) Etkileşimli DOM testleri: nobetEkran.js & kantarIstasyon.js
{
  function sinifListesi() {
    const s = new Set();
    return {
      add(...a) { a.forEach((x) => x && s.add(x)); },
      remove(...a) { a.forEach((x) => s.delete(x)); },
      toggle(x, f) {
        if (f === undefined) {
          if (s.has(x)) { s.delete(x); return false; }
          s.add(x); return true;
        }
        if (f) { s.add(x); } else { s.delete(x); }
        return Boolean(f);
      },
      contains: (x) => s.has(x),
      toString: () => [...s].join(" "),
    };
  }
  function dugum(tag, tur = 1) {
    const d = {
      tagName: tag.toUpperCase(),
      nodeType: tur,
      id: "",
      _text: "",
      value: "",
      checked: false,
      disabled: false,
      type: "",
      parentNode: null,
      children: [],
      childNodes: [],
      attrs: {},
      dataset: {},
      classList: sinifListesi(),
      listeners: {},
      get className() { return d.classList.toString(); },
      set className(v) {
        d.classList = sinifListesi();
        String(v || "").split(/\s+/).filter(Boolean).forEach((c) => d.classList.add(c));
      },
      get isConnected() {
        let p = d;
        while (p.parentNode) { p = p.parentNode; }
        return p === doc;
      },
      get textContent() {
        if (d.nodeType === 3) { return d._text; }
        return d.childNodes.map((c) => c.textContent).join("");
      },
      set textContent(v) {
        d.children = [];
        d.childNodes = [];
        d._text = String(v === undefined || v === null ? "" : v);
        if (d.nodeType === 1 && d._text !== "") {
          const t = dugum("#text", 3);
          t._text = d._text;
          t.parentNode = d;
          d.childNodes.push(t);
        }
      },
      setAttribute(k, v) {
        d.attrs[k] = String(v);
        if (k === "id") { d.id = String(v); }
      },
      getAttribute(k) { return d.attrs[k] ?? null; },
      removeAttribute(k) { delete d.attrs[k]; },
      append(...items) {
        for (const it of items) {
          if (it === null || it === undefined) { continue; }
          const node = typeof it === "string" ? Object.assign(dugum("#text", 3), { _text: it }) : it;
          node.parentNode = d;
          d.childNodes.push(node);
          if (node.nodeType === 1) { d.children.push(node); }
        }
      },
      appendChild(n) { d.append(n); return n; },
      prepend(...items) {
        for (const it of [...items].reverse()) {
          if (!it) { continue; }
          it.parentNode = d;
          d.childNodes.unshift(it);
          if (it.nodeType === 1) { d.children.unshift(it); }
        }
      },
      remove() {
        if (!d.parentNode) { return; }
        d.parentNode.children = d.parentNode.children.filter((x) => x !== d);
        d.parentNode.childNodes = d.parentNode.childNodes.filter((x) => x !== d);
        d.parentNode = null;
      },
      addEventListener(ev, fn) {
        d.listeners[ev] = d.listeners[ev] || [];
        d.listeners[ev].push(fn);
      },
      dispatch(ev, olay = {}) {
        olay.preventDefault = olay.preventDefault || (() => {});
        olay.target = olay.target || d;
        for (const fn of d.listeners[ev] || []) { fn(olay); }
      },
      focus() {},
      querySelectorAll(sel) {
        const out = [];
        const walk = (node) => {
          for (const c of node.children || []) {
            let esles = false;
            if (sel.startsWith("#")) { esles = c.id === sel.slice(1); }
            else if (sel.startsWith(".")) { esles = c.classList.contains(sel.slice(1)); }
            else if (sel.startsWith("[data-")) {
              const m = /^\[data-([a-z0-9-]+)(?:="([^"]*)")?\]$/i.exec(sel);
              if (m) {
                const key = m[1].replace(/-([a-z])/g, (_, x) => x.toUpperCase());
                esles = m[2] !== undefined ? String(c.dataset[key]) === m[2] : c.dataset[key] !== undefined;
              }
            } else { esles = c.tagName === sel.toUpperCase(); }
            if (esles) { out.push(c); }
            walk(c);
          }
        };
        walk(d);
        return out;
      },
      querySelector(sel) { return d.querySelectorAll(sel)[0] || null; },
    };
    return d;
  }

  const doc = dugum("#document", 9);
  const htmlEl = dugum("html");
  const headEl = dugum("head");
  const bodyEl = dugum("body");
  doc.documentElement = htmlEl;
  doc.head = headEl;
  doc.body = bodyEl;
  doc.append(htmlEl);
  htmlEl.append(headEl, bodyEl);
  doc.createElement = (t) => dugum(t, 1);
  doc.createTextNode = (t) => Object.assign(dugum("#text", 3), { _text: String(t || "") });
  doc.getElementById = (id) => doc.querySelector("#" + id);

  const memDepo = new Map();
  const ls = {
    getItem: (k) => (memDepo.has(k) ? memDepo.get(k) : null),
    setItem: (k, v) => memDepo.set(k, String(v)),
    removeItem: (k) => memDepo.delete(k),
    key: (i) => [...memDepo.keys()][i] ?? null,
    get length() { return memDepo.size; },
  };
  globalThis.document = doc;
  globalThis.localStorage = ls;
  globalThis.sessionStorage = ls;
  globalThis.location = { origin: "https://sira.zeytindefteri.tr", host: "sira.zeytindefteri.tr", pathname: "/yaghane/ofis.html", search: "", hash: "#kantar" };
  globalThis.window = {
    document: doc,
    localStorage: ls,
    sessionStorage: ls,
    location: globalThis.location,
    navigator: { userAgent: "TestAgent" },
    addEventListener() {},
    removeEventListener() {},
    setTimeout: () => 0,
    clearTimeout() {},
    setInterval: () => 0,
    clearInterval() {},
  };

  const istekler = [];
  const sir = A.yeniSir();
  const KISA = "ortahan";
  const pAn = await A.personelAnahtari(sir, KISA);
  const adAn = await A.adAnahtari(sir, KISA);
  const listeHam = await A.listeAnahtariHam(sir, KISA);
  const yerAn = await A.yerAnahtari(sir, KISA);
  const ahmetSif = await A.personelAdSifrele(pAn, KISA, "Ahmet");
  const musteriSif = await A.adSifrele(adAn, KISA, "Ali Çiftçi");

  globalThis.fetch = async (url, init) => {
    const yol = String(url);
    const yontem = (init && init.method) || "GET";
    const govde = init && init.body ? JSON.parse(String(init.body)) : null;
    istekler.push({ yontem, yol, govde });
    if (yol === "/api/yaghane/nobet" && yontem === "GET") {
      return { status: 200, ok: true, json: async () => ({ nobet: null, personeller: [{ id: 7, ad_sifreli: ahmetSif }] }) };
    }
    if (yol === "/api/yaghane/nobet/baslat" && yontem === "POST") {
      return { status: 200, ok: true, json: async () => ({ ok: true, nobet: { id: 1, personel_id: 7, ad_sifreli: ahmetSif } }) };
    }
    if (yol === "/api/yaghane/nobet/bitir" && yontem === "POST") {
      return { status: 200, ok: true, json: async () => ({ ok: true, kapandi: true }) };
    }
    if (yol === "/api/yaghane/sira/42/duzelt" && yontem === "POST") {
      return { status: 200, ok: true, json: async () => ({ id: 42, kap: govde.kap, kasa: govde.kasa, kg: govde.kg, duzeltme_no: 1, sms_gonderilmisti: false }) };
    }
    return { status: 200, ok: true, json: async () => ({}) };
  };

  const { nobetEkranKur } = await import(join(js, "nobetEkran.js"));
  let yukleSayisi = 0;
  const durum = {
    anahtar: adAn,
    listeHam,
    yerAnahtar: yerAn,
    personelAnahtar: pAn,
  };
  const ne = nobetEkranKur({
    durum,
    yukle: async () => { yukleSayisi++; },
    mesajGoster() {},
  });

  // 5a) Kişisel cihazda (ortak=false) nöbet ekranı DOM'a HİÇ eklenmez (Hasat kuralı)
  await ne.verisi({ yaghane: { kisa_ad: KISA }, cihaz: { id: 5, ad: "Kantar 1", rol: "kantar", anahtarli: true, ortak: false, nobet: null } }, "tamam");
  esit(doc.getElementById("nobet-ekran"), null, "kişisel cihazda #nobet-ekran DOM'a eklenmez");
  esit(doc.getElementById("nobet-cubuk"), null, "kişisel cihazda #nobet-cubuk DOM'a eklenmez");

  // 5b) Ortak anahtarlı kantar cihazı: nöbetsizken tam ekran açılır, listeden seç var
  await ne.verisi({ yaghane: { kisa_ad: KISA }, cihaz: { id: 6, ad: "Ortak kantar", rol: "kantar", anahtarli: true, ortak: true, nobet: null } }, "tamam");
  const ekran = doc.getElementById("nobet-ekran");
  check(Boolean(ekran) && ekran.textContent.includes("Nöbete başla · kartını okut"), "ortak cihaz nöbetsizken #nobet-ekran açılır");
  const secimBtn = ekran.querySelector("[data-nobet-secim-ac]");
  check(Boolean(secimBtn), "anahtarlı ortak cihazda 'Kartım yok · listeden seç' düğmesi var");

  // Nöbet açılınca üst çubuk "Nöbet: Ahmet" ve "Bitir" gösterir
  await ne.verisi(
    { yaghane: { kisa_ad: KISA }, cihaz: { id: 6, ad: "Ortak kantar", rol: "kantar", anahtarli: true, ortak: true, nobet: { id: 1, personel_id: 7, ad_sifreli: ahmetSif } } },
    "tamam"
  );
  esit(doc.getElementById("nobet-ekran"), null, "nöbet açılınca #nobet-ekran kapanır");
  const cubuk = doc.getElementById("nobet-cubuk");
  check(Boolean(cubuk) && cubuk.textContent.includes("Nöbet: Ahmet") && Boolean(cubuk.querySelector("[data-nobet-bitir]")), "anahtarlı ortak cihazda üst çubuk 'Nöbet: Ahmet' + Bitir gösterir");

  // 5c) Ortak anahtarsız havuz cihazı: isim listesi YOK, nöbet açıkken "Nöbet açık" + Bitir
  await ne.verisi({ yaghane: { kisa_ad: KISA }, cihaz: { id: 9, ad: "Ortak havuz", rol: "havuz", anahtarli: false, ortak: true, nobet: null } }, "yok");
  const hEkran = doc.getElementById("nobet-ekran");
  check(Boolean(hEkran), "ortak havuz nöbetsizken #nobet-ekran açılır");
  esit(hEkran.querySelector("[data-nobet-secim-ac]"), null, "anahtarsız havuzda 'listeden seç' düğmesi YOK");
  check(hEkran.textContent.includes("4 haneli"), "anahtarsız havuzda 4 haneli kart numarası açıklaması var");
  await ne.verisi(
    { yaghane: { kisa_ad: KISA }, cihaz: { id: 9, ad: "Ortak havuz", rol: "havuz", anahtarli: false, ortak: true, nobet: { id: 2, personel_id: 7, ad_sifreli: null } } },
    "yok"
  );
  const hCubuk = doc.getElementById("nobet-cubuk");
  check(Boolean(hCubuk) && hCubuk.textContent.includes("Nöbet açık") && !hCubuk.textContent.includes("Ahmet"), "anahtarsız havuz nöbet çubuğu 'Nöbet açık' gösterir (isim yok)");

  // 5d) Kantar K1 "Son kayıtlarım (10 dk)" ve K_DUZELT formu + "Etiket ofiste yeniden basılacak"
  const { kantarIstasyonKur } = await import(join(js, "kantarIstasyon.js"));
  const SIMDI = Date.parse("2026-12-14T11:40:00Z");
  const ki = kantarIstasyonKur({
    durum,
    yukle: async () => {},
    mesajGoster() {},
    adOf: async (s) => (s.ad_sifreli === musteriSif ? "Ali Çiftçi" : ""),
    defter: () => ({ al: () => "", kaydet() {} }),
  });
  const k1Veri = {
    simdi: SIMDI,
    gun: "2026-12-14",
    yaghane: { id: 1, ad: "Ortahan Yağhane", kisa_ad: KISA },
    cihaz: { id: 5, ad: "Kantar 1", rol: "kantar", anahtarli: true, ortak: false, nobet: null },
    ayar: {
      anahtar_izi: "iz123456789",
      kabul: { goc: true, acik: true, box_dara_kg: 35, sezon_randiman: 5 },
      arac: { goc: true },
      iz: { goc: true },
    },
    ozet: { bekleyen: 1, bekleyen_kg: 800 },
    kabuller: [],
    sira: [
      {
        id: 42,
        sira_no: 14,
        kod: "4242",
        durum: "sirada",
        kap: "kasa",
        kasa: 10,
        kg: 800,
        gelis: SIMDI - 3 * 60000,
        olusturma: SIMDI - 3 * 60000,
        olusturan_cihaz_id: 5,
        olusturan_personel_id: null,
        duzeltme_no: 0,
        sms_gonderildi: false,
        ad_sifreli: musteriSif,
      },
    ],
  };
  await ki.verisi(k1Veri, "tamam");
  const kok = doc.getElementById("kantar-istasyon");
  check(Boolean(kok) && kok.textContent.includes("SON KAYITLARIM (10 DK)"), "K1'de 'SON KAYITLARIM (10 DK)' bölümü görünür");
  const duzBtn = kok.querySelector('[data-ki-duzelt="42"]');
  check(Boolean(duzBtn), "K1'de kendi kaydının 'Düzelt' düğmesi var");
  duzBtn.dispatch("click");
  esit(ki.ekranAl(), "K_DUZELT", "Düzelt tıklanınca K_DUZELT açılır");
  const kgInput = kok.querySelector("[data-ki-duzelt-kg]");
  check(Boolean(kgInput) && kgInput.value === "800", "K_DUZELT mevcut kiloyu doldurur");
  kgInput.value = "750";
  kgInput.dispatch("input");
  const kaydetForm = kok.querySelector("form");
  kaydetForm.dispatch("submit");
  await new Promise((r) => setTimeout(r, 30));
  const duzIstek = istekler.find((x) => x.yol === "/api/yaghane/sira/42/duzelt");
  check(Boolean(duzIstek) && duzIstek.govde.kg === 750, "K_DUZELT POST /sira/42/duzelt isteğini yeni kiloyla gönderdi");
  esit(ki.ekranAl(), "K5", "düzeltme sonrası K5 onay ekranına geçer");
  check(kok.textContent.includes("Etiket ofiste yeniden basılacak"), "K_DUZELT sonrası ekranda 'Etiket ofiste yeniden basılacak' yazar");
  check(!kok.textContent.includes("58 mm etiketi tekrar bas"), "K_DUZELT sonrası kantar tableti etiket basma düğmesi GÖSTERMEZ (YD12.1)");

  // SMS gönderilmiş kayıtta telefon girişi yerine salt okunur not görünür
  k1Veri.sira[0].sms_gonderildi = true;
  await ki.verisi(k1Veri, "tamam");
  kok.querySelector('[data-ki-eylem="k5-ana"]').dispatch("click");
  kok.querySelector('[data-ki-duzelt="42"]').dispatch("click");
  esit(kok.querySelector("[data-ki-duzelt-tel]"), null, "SMS gönderilmiş kayıtta telefon kutusu gösterilmez");
  check(kok.textContent.includes("SMS gönderilmişti"), "SMS gönderilmiş kayıtta uyarı notu gösterilir");
}

// ================================================================ 6) Menü, S7 kilidi, CSP ve zs-47
{
  check(!PM.gorunurOgeler(PM.MENU, { iz: { goc: false } }).some((o) => o.id === "iz"), "göç yokken #iz menüde yok");
  check(PM.gorunurOgeler(PM.MENU, { iz: { goc: true } }).some((o) => o.id === "iz"), "göç varken #iz menüde var");
  check(!PM.gorunurOgeler(PM.MENU, { iz: { goc: true } }, { destek: true }).some((o) => o.id === "iz"), "destek oturumunda #iz menüde yok");
  check(!PM.gorunurOgeler(PM.MENU, { iz: { goc: true } }, { cihazRol: "kantar" }).some((o) => o.id === "iz"), "kantar cihazında #iz menüde yok");
  check(DG.DESTEK_YASAK_SAYFALAR.includes("iz"), "DESTEK_YASAK_SAYFALAR içinde 'iz' var");
  check(CE.KANTAR_YASAK_SECICILER.includes("#personel-kart") && CE.KANTAR_YASAK_SECICILER.includes("#iz-sayfa"), "S7 KANTAR_YASAK_SECICILER yeni personel ve iz kaplarını içerir");

  const kantarKaynak = readFileSync(join(js, "kantarIstasyon.js"), "utf8");
  check(!kantarKaynak.includes("etiketYazdir"), "YD12.1 kuralı korundu: kantarIstasyon.js içinde etiketYazdir yok");

  const sw = readFileSync(join(yag, "sw.js"), "utf8");
  esit(SR.SURUM, "zs-110", "surum.js SURUM = zs-110");
  check(sw.includes('const SURUM = "zs-110";'), "sw.js SURUM = zs-110");
  for (const d of ["izHesap.js", "personelPanel.js", "nobetEkran.js", "izPanel.js"]) {
    check(sw.includes('"/yaghane/js/' + d + '",'), "sw.js önbellek listesinde " + d);
    const kaynak = readFileSync(join(js, d), "utf8");
    check(!/style=|\.style\b|innerHTML|insertAdjacentHTML|outerHTML/.test(kaynak), d + ": CSP uyumlu (satır içi stil/HTML yok)");
  }
}

// YD15 denetim düzeltmeleri: olay adları sunucu kodlarıyla aynı, cihaz ekleme yapanı, dökme satır birleştirme.
{
  const IHd = await import("../../web/sira/yaghane/js/izHesap.js");
  const sunucuKodlari = [
    "IPTAL", "KILO_DEGISTI", "TARIFE_ALTI", "KASA_SILINDI", "HAT_DURDU", "RANDIMAN", "CARI_DUZELTME", "KASA_EZILDI",
    "KAPANIS_DEGISTI", "STOK_UYARI", "TARTIM_DEGISTI", "SMS_DURDU", "BAKIM_UYARI", "ARIZA_KAYDI", "DESTEK_ACILDI",
    "DESTEK_KAPANDI", "DESTEK_ISLEM", "CIHAZ_EKLENDI", "CIHAZ_IPTAL", "KABUL_ACILDI", "PARCA_KAYDEDILDI", "DARA_ALINDI",
    "KABUL_IPTAL", "KAYIT_DUZELTILDI", "ARAC_EKLENDI", "ARAC_SILINDI", "NOBET_BASLADI", "NOBET_BITTI",
  ];
  const goc = readFileSync(new URL("../../cloud/zeytin-sira/goc-iz.sql", import.meta.url), "utf8");
  for (const k of sunucuKodlari) {
    check(goc.includes("'" + k + "'"), "goc-iz.sql olay CHECK listesinde " + k);
    check(typeof IHd.OLAY_ADLARI[k] === "string" && !/^[A-Z_]+$/.test(IHd.OLAY_ADLARI[k]), "İz kaydında " + k + " Türkçe adla görünür");
  }
  const cihazSatir = IHd.izSatirMetni(
    { zaman: Date.parse("2026-12-14T17:49:00Z"), kod: "CIHAZ_EKLENDI", cihaz_id: 3, cihaz_ad: "İbrahim", cihaz_rol: "kantar", kullanici_id: 1, kullanici_adi: "ofis1" },
    new Map()
  );
  esit(cihazSatir, "20:49 · ofis1 · Cihaz eklendi: İbrahim", "Cihaz eklendi satırında yapan kullanıcı, hedef cihaz adı yazılır");
  const birlesik = IHd.izSatirlariBirlestir([
    { id: 3, kod: "PARCA_KAYDEDILDI", kabul_id: 9, islem: "dokme" },
    { id: 2, kod: "KABUL_ACILDI", kabul_id: 9, islem: "dokme" },
    { id: 5, kod: "KABUL_ACILDI", kabul_id: 10, islem: "dokme" },
    { id: 7, kod: "KABUL_ACILDI", kabul_id: 11, islem: "parcali" },
    { id: 8, kod: "PARCA_KAYDEDILDI", kabul_id: 11, islem: "fark" },
  ]);
  esit(birlesik.map((k) => k.id), [3, 5, 7, 8], "dökmede Araç geldi + Kayıt açıldı tek satır; İsim sonra ve parçalı ilk tartım kalır");
}

if (bad) {
  console.log("FAIL " + (n - bad) + "/" + n + " YD15 iz kaydı, personel, nöbet ve 10 dk düzeltme (web)");
  process.exit(1);
}
console.log("PASS " + n + "/" + n + " YD15 iz kaydı, personel, nöbet ve 10 dk düzeltme (web)");
