// T8 web testleri: genel Web Serial kantar okuyucu, RS-232 ayrıştırıcı, kararlı okuma (N),
// net kilo hesabı, şifreli plaka, fiş satırları, menü/rozet koşulu ve CSP/gizlilik kuralları.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const js = join(root, "web/sira/yaghane/js");

const A = await import(join(js, "anahtar.js"));
const C = await import(join(js, "cari.js"));
const F = await import(join(js, "fis.js"));
const K = await import(join(js, "kantar.js"));
const KP = await import(join(js, "kantarPanel.js"));
const M = await import(join(js, "musteri.js"));
const O = await import(join(js, "ortak.js"));
const OZ = await import(join(js, "ozet.js"));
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
function bellekDepo() {
  const m = new Map();
  return {
    get length() {
      return m.size;
    },
    key(i) {
      return [...m.keys()][i] ?? null;
    },
    getItem(k) {
      return m.has(k) ? m.get(k) : null;
    },
    setItem(k, v) {
      m.set(String(k), String(v));
    },
    removeItem(k) {
      m.delete(k);
    },
  };
}

// ---------------------------------------------------------------- 1. kantar.js ayrıştırıcı, bölücü ve kararlı okuma
esit(K.kantarSatirAyristir("ST,GS,+00014520 kg"), { kg: 14520, stable: true, negative: false }, "ST,GS satırı ayrıştırılır");
esit(K.kantarSatirAyristir("US,GS,+00014490 kg"), { kg: 14490, stable: false, negative: false }, "US,GS hareketli satır");
esit(K.kantarSatirAyristir("  3420"), { kg: 3420, stable: null, negative: false }, "çıplak tam sayı");
esit(K.kantarSatirAyristir("-12,5 kg"), { kg: -12.5, stable: null, negative: true }, "negatif Türkçe ondalık");
esit(K.kantarSatirAyristir("1.25 t"), { kg: 1250, stable: null, negative: false }, "ton birimi kg'ye çevrilir");
esit(K.kantarSatirAyristir("50000 g"), { kg: 50, stable: null, negative: false }, "gram birimi kg'ye çevrilir");
esit(K.kantarSatirAyristir("OL"), null, "aşırı yük (OL) yoksayılır");
esit(K.kantarSatirAyristir("ERR 01"), null, "hata (ERR) yoksayılır");
esit(K.kantarSatirAyristir("W=003420,5kg", { regex: "W=(\\d+,\\d)" }), { kg: 3420.5, stable: null, negative: false }, "özel regex ilk grubu alır");
check(K.regexDerle("[").hata !== undefined, "bozuk özel regex reddedilir");

// Satır bölücü
{
  const bolucu = new K.SatirBolucu("crlf");
  esit(bolucu.push("ST,GS,+00"), [], "yarım satır tutulur");
  esit(bolucu.push("3420 kg\r\nUS,GS,"), ["ST,GS,+003420 kg"], "CRLF ile tamamlanan satır çıkar");
  esit(bolucu.push("3410 kg\r\n"), ["US,GS,3410 kg"], "kalan parça sonrakiyle birleşir");
}

// Kararlı okuyucu (ardışık N)
{
  const ko = new K.KararliOkuyucu(3);
  check(!ko.ekle({ kg: 3420, stable: null, negative: false }).kararli, "1. okuma kararlı değil");
  check(!ko.ekle({ kg: 3420, stable: null, negative: false }).kararli, "2. okuma kararlı değil");
  const uc = ko.ekle({ kg: 3420, stable: null, negative: false });
  check(uc.kararli && uc.sayac === 3 && uc.kg === 3420, "3. ardışık okumada kararlı=true");
  const us = ko.ekle({ kg: 3420, stable: false, negative: false });
  check(!us.kararli && us.sayac === 0, "US gelince sayaç sıfırlanır");
  check(!ko.ekle({ kg: 0, stable: true, negative: false }).kararli, "0 kg kararlı sayılmaz");
}

// Mock Web Serial KantarOkuyucu
{
  check(!K.serialSupported({}), "serial yoksa serialSupported=false");
  check(K.serialSupported({ serial: {} }), "serial varsa serialSupported=true");

  const parcalar = [
    new TextEncoder().encode("US,GS,+0003400 kg\r\nST,GS,+0003420"),
    new TextEncoder().encode(" kg\r\nST,GS,+0003420 kg\r\nST,GS,+0003420 kg\r\n"),
  ];
  let idx = 0;
  let acilanAyar = null;
  let kapandi = false;
  const sahtePort = {
    async open(opt) {
      acilanAyar = opt;
    },
    async close() {
      kapandi = true;
    },
    readable: {
      getReader() {
        return {
          async read() {
            if (idx >= parcalar.length) {
              return { done: true, value: undefined };
            }
            return { done: false, value: parcalar[idx++] };
          },
          async cancel() {},
          releaseLock() {},
        };
      },
    },
  };
  const okumalar = [];
  const durumlar = [];
  const okuyucu = new K.KantarOkuyucu({
    nav: { serial: { async requestPort() { return sahtePort; } } },
    ayar: { baudRate: 19200, dataBits: 7, stopBits: 2, parity: "even", ayrac: "crlf", kararliEsik: 3 },
    onReading: (r) => okumalar.push(r),
    onState: (s) => durumlar.push(s),
  });
  await okuyucu.connect();
  await new Promise((r) => setTimeout(r, 20));
  esit(acilanAyar, { baudRate: 19200, dataBits: 7, stopBits: 2, parity: "even" }, "port yapılandırılan parametrelerle açılır");
  check(durumlar.includes("bagli"), "bağlantı durumu bagli bildirilir");
  esit(okumalar.map((o) => [o.kg, o.kararli]), [[3400, false], [3420, false], [3420, false], [3420, true]], "akıştan gelen 3 ardışık ST okuması kararlı olur");
  await okuyucu.disconnect();
  check(kapandi && durumlar[durumlar.length - 1] === "kapali", "disconnect portu kapatır");

  let hataAldi = false;
  const desteksiz = new K.KantarOkuyucu({ nav: {} });
  try {
    await desteksiz.connect();
  } catch {
    hataAldi = true;
  }
  check(hataAldi, "Web Serial yoksa connect hata fırlatır");
}

// ---------------------------------------------------------------- 2. Tarayıcı bazlı ayar ve çıkışta korunması
{
  const depo = bellekDepo();
  esit(K.kantarAyarOku(depo), K.VARSAYILAN_KANTAR_AYAR, "boş depoda varsayılan ayar");
  const badRes = K.kantarAyarKaydet(depo, { regex: "(" });
  check(Boolean(badRes.hata), "geçersiz regex ayar olarak kaydedilmez");
  const okRes = K.kantarAyarKaydet(depo, { baudRate: 4800, dataBits: 7, stopBits: 2, parity: "odd", ayrac: "cr", regex: "W=(\\d+)", kararliEsik: 4 });
  esit(okRes.ayar.baudRate, 4800, "baud 4800 kaydedilir");
  esit(K.kantarAyarOku(depo).kararliEsik, 4, "ayar localStorage'dan geri okunur");
  depo.setItem("zs_oturum", "silinecek");
  const oncekiFetch = globalThis.fetch;
  const oncekiWindow = globalThis.window;
  globalThis.fetch = async () => new Response("{}", { status: 200 });
  globalThis.window = { location: { href: "" } };
  await O.cikisYap(depo, "ortahan");
  globalThis.fetch = oncekiFetch;
  if (oncekiWindow === undefined) {
    delete globalThis.window;
  } else {
    globalThis.window = oncekiWindow;
  }
  check(depo.getItem("zs_oturum") === null && K.kantarAyarOku(depo).baudRate === 4800, "cikisYap oturumu siler ama zd_kantar_ayar donanım ayarını korur");
}

// ---------------------------------------------------------------- 3. netKiloHesapla, plaka şifreleme ve musteri.js
{
  esit(K.netKiloHesapla({ brut: 3420, dara: 2570 }), { kg: 850, brut: 3420, ara: null, dara: 2570, gecici: false }, "kesin net = brüt - dara");
  esit(K.netKiloHesapla({ brut: 10000, ara: 6200 }), { kg: 3800, brut: 10000, ara: 6200, dara: null, gecici: true }, "ara tartım geçici net");
  esit(K.netKiloHesapla({ brut: 3420, tahminiDara: 2570 }), { kg: 850, brut: 3420, ara: null, dara: null, gecici: true }, "tahmini dara geçici net");
  esit(K.netKiloHesapla({ brut: 3420 }), { kg: 3420, brut: 3420, ara: null, dara: null, gecici: true }, "dara yoksa geçici net = brüt");
  check(Boolean(K.netKiloHesapla({ brut: 2000, dara: 2500 }).hata), "dara >= brüt hata");

  const sir = Uint8Array.from({ length: 20 }, (_, i) => i + 3);
  const plkAn = await A.plakaAnahtari(sir, "ortahan");
  const adAn = await A.adAnahtari(sir, "ortahan");
  const listeAn = await A.listeAnahtariHam(sir, "ortahan");
  esit(A.plakaTemizle(" 45   abc  123 "), "45 ABC 123", "plaka temizleme");
  const sifPlk = await A.plakaSifrele(plkAn, "ortahan", "45 abc 123");
  check(typeof sifPlk === "string" && sifPlk.startsWith("1.") && !/45\s*ABC|ABC\s*123/i.test(sifPlk), "şifreli plaka düz metin taşımaz");
  esit(await A.plakaCoz(plkAn, "ortahan", sifPlk), "45 ABC 123", "doğru anahtarla plaka çözülür");
  esit(await A.plakaCoz(adAn, "ortahan", sifPlk), null, "ad anahtarı plakayı çözemez");
  esit(await A.plakaCoz(plkAn, "baskafab", sifPlk), null, "başka fabrika (AAD) plakayı çözemez");

  const kantarGovde = await M.yeniMusteriGovdesi(
    { ad: "Mehmet Kaya", telefon: "05321112233", kap: "dokme", kasa: 0, brutKg: 3420, tahminiDara: 2570, plaka: "45 abc 123", tartimKaynak: "KANTAR" },
    adAn, "ortahan", "op-web-kantar-1", [], listeAn, plkAn
  );
  check(!kantarGovde.hata && kantarGovde.govde.kg === 850 && kantarGovde.govde.brut_kg === 3420, "kantar yeni müşteri gövdesi net kg üretir");
  esit(await A.plakaCoz(plkAn, "ortahan", kantarGovde.govde.plaka_sifreli), "45 ABC 123", "gövdedeki plaka çözülebilir");
  check(!JSON.stringify(kantarGovde.govde).includes("0532") && !JSON.stringify(kantarGovde.govde).includes("45 ABC"), "gövdede telefon ve düz plaka yok");

  const anahtarsizPlaka = await M.yeniMusteriGovdesi(
    { ad: "", telefon: "", kap: "dokme", kasa: 0, brutKg: 3420, plaka: "45 ABC 123" },
    null, "ortahan", "op-web-kantar-2", [], null, null
  );
  check(Boolean(anahtarsizPlaka.hata), "fabrika anahtarı yokken plaka girilemez");

  const eskiGovde = await M.yeniMusteriGovdesi({ ad: "", telefon: "", kap: "kasa", kasa: 12, kg: 420 }, null, "ortahan", "op-web-kantar-3", [], null, null);
  check(!eskiGovde.hata && eskiGovde.govde.brut_kg === undefined && eskiGovde.govde.kg === 420, "kantar alansız eski giriş değişmedi");
}

// ---------------------------------------------------------------- 4. Fiş satırları (fis.js)
{
  const fisTam = F.fisSatirlari({
    fabrika: "Ortahan", kisaAd: "ortahan", siraNo: 5, kod: "1234", kap: "dokme", kasa: 0, kg: 850, zaman: 0,
    brutKg: 3420, daraKg: 2570, plaka: "45 ABC 123",
  });
  check(fisTam.some((x) => x.metin === "Plaka: 45 ABC 123"), "fişte çözülmüş plaka yazar");
  check(fisTam.some((x) => x.metin === "Brüt: 3.420 kg") && fisTam.some((x) => x.metin === "Dara: 2.570 kg · Net: 850 kg"), "fişte brüt, dara, net yazar");

  const fisBekleyen = F.fisSatirlari({
    fabrika: "Ortahan", kisaAd: "ortahan", siraNo: 5, kod: "1234", kap: "dokme", kasa: 0, kg: 850, zaman: 0,
    brutKg: 3420, daraKg: null,
  });
  check(!fisBekleyen.some((x) => x.metin.startsWith("Plaka:")), "çözülmemiş plaka fişte yazılmaz");
  check(fisBekleyen.some((x) => x.metin.includes("Dara tartımı bekleniyor")), "dara yoksa geçici net notu yazar");

  const sonucTam = F.sonucFisSatirlari({
    fabrika: "Ortahan", kisaAd: "ortahan", siraNo: 5, kod: "1234", ad: "Ahmet", kap: "dokme", kasa: 0,
    kg: 850, yag: 170, birim: "litre", asit: 0.4, hakYag: 0, teslim: false, zaman: 0,
    brutKg: 3420, araKg: 1500, daraKg: 2570, plaka: "45 ABC 123",
  });
  check(sonucTam.some((x) => x.metin === "Plaka: 45 ABC 123") && sonucTam.some((x) => x.metin === "Ara tartım: 1.500 kg"),
    "sonuç fişi plaka, ara, brüt ve dara yazar");
}

// ---------------------------------------------------------------- 5. Menü, rozet ve statik CSP / gizlilik denetimi
{
  esit(PM.KOSULLU_SAYFALAR.kantar, "kantar_acik", "kantar menü sayfası kantar_acik koşuluna bağlı");
  check(PM.MENU.some((m) => m.id === "kantar" && m.kosul === "kantar_acik"), "menüde kantar öğesi koşullu");
  const kapaliRozet = PM.rozetSayilari({ ayar: { kantar_acik: false }, sira: [{ durum: "sirada", brut_kg: 3000, dara_kg: null }] });
  esit(kapaliRozet.kantar, undefined, "kantar kapalıyken kantar rozeti üretilmez");
  const acikRozet = PM.rozetSayilari({
    ayar: { kantar_acik: true },
    sira: [
      { durum: "sirada", brut_kg: 3000, dara_kg: null },
      { durum: "isleniyor", brut_kg: 4000, dara_kg: null },
      { durum: "bitti", brut_kg: 3500, dara_kg: 2400 },
    ],
  });
  esit(acikRozet.kantar, 2, "kantar açıkken dara bekleyen 2 satır rozette sayılır");

  for (const ad of ["kantar.js", "kantarPanel.js"]) {
    const kaynak = readFileSync(join(js, ad), "utf8");
    check(!/innerHTML|insertAdjacentHTML|document\.write|\beval\s*\(|new\s+Function|console\.|\.style\./.test(kaynak),
      ad + ": CSP/güvenlik yasağına uyar");
  }
  const panelKaynak = readFileSync(join(js, "kantarPanel.js"), "utf8");
  check(panelKaynak.includes("localStorage") === false && panelKaynak.includes("sessionStorage") === false && panelKaynak.includes("indexedDB") === false,
    "kantarPanel çözülen plakayı depoya yazmaz");
  esit(KP.kantarFisEkBilgi({ brut_kg: 3420, ara_kg: 1500, dara_kg: 2570, plaka_sifreli: "1.AAAA" }),
    { brutKg: 3420, araKg: 1500, daraKg: 2570, plaka: "" }, "kantarFisEkBilgi çözülmemiş plakayı sızdırmaz");
  esit(KP.kantarFisEkBilgi({ brut_kg: 3420, dara_kg: 2570, plaka: "45 ABC 123" }),
    { brutKg: 3420, araKg: null, daraKg: 2570, plaka: "45 ABC 123" }, "kantarFisEkBilgi fiş verisini eşler");
  check(/plakaAnahtari/.test(panelKaynak) && /plakaCoz/.test(panelKaynak), "kantarPanel plakayı yalnız bellek içi Map'te çözer");
  const swKaynak = readFileSync(join(root, "web/sira/yaghane/sw.js"), "utf8");
  check(swKaynak.includes("/yaghane/js/kantar.js") && swKaynak.includes("/yaghane/js/kantarPanel.js"), "sw.js kantar dosyalarını önbelleğe alır");
  check(/const SURUM = "zs-\d+";/.test(swKaynak), "sw.js sürümü zs-NN biçiminde");
}

// ---------------------------------------------------------------- 6. Plaka hafızası, ortak araç, uyarılar ve 58mm fişler
{
  // Plaka normalizasyonu
  esit(K.plakaAnahtar(" 45 abc-123 "), "45ABC123", "plakaAnahtar boşluk ve tireyi atar");
  esit(K.plakaAnahtar("09 İğü.99"), "09İĞÜ99", "plakaAnahtar Türkçe büyük harf korur");
  esit(K.plakaBicimle("45abc123"), "45 ABC 123", "plakaBicimle standart Türk plakasını boşluklar");
  esit(K.plakaBicimle("09   zyt  99"), "09 ZYT 99", "plakaBicimle fazla boşlukları temizler");

  // Plaka indeksi: tek eşleşme, ortak araç (çoklu), açık tartım çakışması, bugünkü dara, yeni öneri
  const ureticiler = [
    {
      id: 10,
      ad: "Ahmet Yılmaz",
      koy: "Salihli",
      araclar: [
        { plaka: "45 ABC 123", son_dara_kg: 2570, son_zaman: 1000 },
        { plaka: "45 ORT 77", son_dara_kg: 3100, son_zaman: 2000 },
      ],
    },
    {
      id: 20,
      ad: "Mehmet Demir",
      koy: "Akhisar",
      araclar: [
        { plaka: "45 ORT 77", son_dara_kg: 3180, son_zaman: 3000 },
      ],
    },
  ];
  const plakaHarita = new Map([
    ["1.ACIK", "09 ZYT 99"],
    ["1.BITEN", "35 KNT 55"],
  ]);
  const adHarita = new Map([[101, "Veli Kaya"]]);
  const bugunSira = [
    { id: 101, sira_no: 4, kod: "4421", durum: "sirada", brut_kg: 4200, dara_kg: null, kg: 4200, gelis: 5000, plaka_sifreli: "1.ACIK" },
    { id: 102, sira_no: 5, kod: "4422", durum: "bitti", brut_kg: 3500, dara_kg: 2310, kg: 1190, bitis: 6000, plaka_sifreli: "1.BITEN" },
  ];
  const indeks = K.plakaIndeksiKur(ureticiler, bugunSira, plakaHarita, adHarita);

  const tek = K.plakaEslesmeBul(indeks, "45abc123");
  esit([tek.durum, tek.uretici.id, tek.sonDaraKg], ["tek", 10, 2570], "tek eşleşmede üretici ve son dara gelir");

  const coklu = K.plakaEslesmeBul(indeks, "45 ort 77");
  esit([coklu.durum, coklu.uretici, coklu.ureticiler.length, coklu.sonDaraKg],
    ["coklu", null, 2, 3180], "ortak araçta otomatik üretici seçilmez, en güncel dara önerilir");
  esit(coklu.ureticiler.map((u) => u.id), [20, 10], "ortak araçta üreticiler son kullanım sırasına göre listelenir");

  const acik = K.plakaEslesmeBul(indeks, "09zyt99");
  esit([acik.durum, acik.acikTartim.id, acik.acikTartim.brutKg], ["acik", 101, 4200], "darası alınmamış açık tartım çakışması yakalanır");

  const bugunDara = K.plakaEslesmeBul(indeks, "35 knt 55");
  esit([bugunDara.durum, bugunDara.sonDaraKg], ["dara", 2310], "üreticisiz araçta bugünkü dara hafızadan önerilir");

  const yeniOn = K.plakaEslesmeBul(indeks, "45A");
  check(yeniOn.durum === "yeni" && yeniOn.oneriler.some((o) => o.plaka === "45 ABC 123"), "kısmi plaka önek önerisi döndürür");

  // [Başka üretici / Değiştir]: önceki üretici kesin silinir, sonDaraKg korunur
  const baska = K.baskaUreticiSecimi({ ureticiId: 10, ad: "Ahmet Yılmaz", koy: "Salihli", sonDaraKg: 2570 });
  esit(baska, { ureticiId: null, ad: "", koy: "", sonDaraKg: 2570, degistirildi: true },
    "[Başka üretici / Değiştir] üretici bağını sıfırlar, sonDaraKg önerisini korur");

  // Dara sapma uyarısı (>%15 veya >150 kg)
  esit(K.daraFarkUyarisi(2650, 2570), "", "olağan dara farkında (+80 kg, %3) uyarı yok");
  check(K.daraFarkUyarisi(2750, 2570).includes("2.570 kg"), ">150 kg farkta dara sapma uyarısı çıkar");
  check(K.daraFarkUyarisi(1200, 1000).includes("1.000 kg"), ">%15 oransal farkta dara sapma uyarısı çıkar");

  // cari.js aracHafizaGuncelle & ureticiKaydi (en çok 6 LRU, <= 1000 bayt, önceki üreticiye dokunmaz)
  let aracListe = [];
  for (let i = 1; i <= 7; i++) {
    aracListe = C.aracHafizaGuncelle(aracListe, "45 ABC 10" + i, 2000 + i * 10, i * 1000);
  }
  esit(aracListe.length, 6, "araclar[] en fazla 6 araç (LRU) tutar");
  esit(aracListe[0].plaka, "45 ABC 107", "en son gelen araç listenin başındadır");
  check(!aracListe.some((a) => a.plaka === "45 ABC 101"), "7. araç eklenince en eski araç düşer");

  const u1Arac = C.aracHafizaGuncelle([], "45 ORT 77", 3100, 1000);
  const u2Arac = C.aracHafizaGuncelle([], "45 ORT 77", 3180, 2000);
  esit([u1Arac[0].son_dara_kg, u2Arac[0].son_dara_kg], [3100, 3180], "yeni üreticiye plaka eklenirken önceki üreticinin aracı silinmez");

  const uzunKayit = C.ureticiKaydi("Uzun İsimli Üretici", "Çok Uzun Köy Adı", "n".repeat(400), aracListe);
  check(!uzunKayit.hata, "araclar[] + uzun not ile ureticiKaydi hatasız üretilir");
  const kayitBayt = new TextEncoder().encode(JSON.stringify(uzunKayit.nesne)).length;
  check(kayitBayt <= 1000, "ureticiKaydi UTF-8 boyutu 1000 bayt sınırının içinde (" + kayitBayt + " bayt)");
  const kasaKaynak = readFileSync(join(js, "kasa.js"), "utf8");
  check(kasaKaynak.includes("ureticiKaydi(u.ad, u.koy, alan.value, u.araclar)"), "kasa.js notKarti mevcut araclar[] dizisini korur");

  // musteri.js opsiyonel ureticiId ve ortak.js plaka araması
  const sir2 = Uint8Array.from({ length: 20 }, (_, i) => i + 11);
  const plkAn2 = await A.plakaAnahtari(sir2, "ortahan");
  const uGovde = await M.yeniMusteriGovdesi(
    { ad: "", telefon: "", kap: "dokme", kasa: 0, brutKg: 3500, plaka: "45 ABC 123", ureticiId: 10 },
    null, "ortahan", "op-web-kantar-u1", [], null, plkAn2
  );
  esit([!uGovde.hata, uGovde.govde.uretici_id], [true, 10], "yeniMusteriGovdesi uretici_id alanını geçirir");
  check(O.aramaEslesir({ kod: "1234", sira_no: 2 }, "Veli", "45abc123", "45 ABC 123"), "aramaEslesir çözülmüş plakada boşluksuz eşleşir");
  check(!O.aramaEslesir({ kod: "1234", sira_no: 2 }, "Veli", "09zyt", "45 ABC 123"), "aramaEslesir farklı plakada eşleşmez");

  // 58 mm Kantar Giriş ve Çıkış Fişleri (telefon asla yazılmaz)
  const girisSatir = F.kantarGirisFisSatirlari({
    fabrika: "Ortahan", kisaAd: "ortahan", siraNo: 7, kod: "7788", plaka: "45 ABC 123", ad: "Ahmet Yılmaz",
    koy: "Salihli", brutKg: 3420, tahminiDara: 2570, kg: 850, zaman: 1000, tartimKaynak: "KANTAR",
    telefon: "05321112233",
  });
  check(girisSatir.some((x) => x.metin === "45 ABC 123" && x.tur === "plaka"), "giriş fişinde plaka vurgulu yazar");
  check(girisSatir.some((x) => x.tur === "etiket" && x.metin === "BRÜT AĞIRLIK") && girisSatir.some((x) => x.tur === "no" && x.metin === "3.420 kg"), "giriş fişinde brüt kilo yazar");
  check(girisSatir.some((x) => x.tur === "uyari" && x.metin.includes("DARA BEKLENİYOR")), "giriş fişinde dara uyarısı yazar");
  check(!JSON.stringify(girisSatir).includes("0532"), "giriş fişine telefon numarası yazılmaz");

  const cikisSatir = F.kantarCikisFisSatirlari({
    fabrika: "Ortahan", kisaAd: "ortahan", siraNo: 7, kod: "7788", plaka: "45 ABC 123", ad: "Ahmet Yılmaz",
    brutKg: 3420, daraKg: 2570, kg: 850, girisZaman: 1000, cikisZaman: 2000, telefon: "05321112233",
  });
  check(cikisSatir.some((x) => x.metin === "Brüt: 3.420 kg") && cikisSatir.some((x) => x.metin === "Dara: 2.570 kg"), "çıkış fişi brüt ve dara yazar");
  check(cikisSatir.some((x) => x.tur === "etiket" && x.metin === "NET ZEYTİN") && cikisSatir.some((x) => x.tur === "no" && x.metin === "850 kg"), "çıkış fişi kesin net zeytin yazar");
  check(!JSON.stringify(cikisSatir).includes("0532"), "çıkış fişine telefon numarası yazılmaz");

  // Gösterge paneli Dikkat uyarısı (açık tartım)
  const dikkatAcik = OZ.dikkatUyarilari({
    ayar: { kantar_acik: true, kapasite_kg_saat: 1000 },
    simdi: 10000,
    sira: [{ id: 1, durum: "sirada", brut_kg: 3420, dara_kg: null, kg: 3420 }],
  }, "tamam", 10000);
  check(dikkatAcik.some((u) => u.tur === "kantar" && u.baglanti && u.baglanti.href === "#kantar"), "kantar açıkken darasız araç Dikkat kartında uyarılır");
  const dikkatKapali = OZ.dikkatUyarilari({
    ayar: { kantar_acik: false, kapasite_kg_saat: 1000 },
    simdi: 10000,
    sira: [{ id: 1, durum: "sirada", brut_kg: 3420, dara_kg: null, kg: 3420 }],
  }, "tamam", 10000);
  check(!dikkatKapali.some((u) => u.tur === "kantar"), "kantar kapalıyken Dikkat kartında kantar uyarısı çıkmaz");

  // Ses ve otomatik fiş tercihleri (kantar.js deposunda saklanır, çıkışta silinmez)
  const depo2 = bellekDepo();
  esit([K.kantarSesAcikOku(depo2), K.kantarOtoFisOku(depo2)], [true, false], "varsayılan ses açık, otomatik fiş kapalı");
  K.kantarSesAcikKaydet(depo2, false);
  K.kantarOtoFisKaydet(depo2, true);
  esit([K.kantarSesAcikOku(depo2), K.kantarOtoFisOku(depo2)], [false, true], "ses ve otomatik fiş tercihleri okunur/yazılır");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " T8 web kantar modülü, fiş ve güvenlik");
process.exit(bad ? 1 : 0);
