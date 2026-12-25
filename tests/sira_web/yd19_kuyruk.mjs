// YD19 (Ç2) — Kantar brütü ve yeni müşteri çevrimdışı (web):
// - Kuyruğun üç sonucu: gönderildi (sunucu kimliği eşleşir), durdu (nöbet/anahtar/eski sürüm: kayıt yerinde kalır),
//   çakıştı (kalıcı çakışan listesine geçer, bağlı kayıtlarıyla). Hiçbir kayıt sessizce düşmez.
// - Bağlı dara: brüt henüz gitmemişken alınan dara "{op:…}" ile brütün sunucu kimliğine bağlanır.
// - Kayıt anı: gönderirken "kaç ms önce yazıldı" eklenir; 48 saat onayı.
// - Geçici numara "G-K7-3"; yerleşme bilgisi "G-K7-3 → 14. sıra, 2 kişinin önüne yerleşti".
// - E2: yedek havuzu 20 kod, 24 saat; 5 ya da az kalınca internet varken tamamlanır; süresi dolanlar atılır.
// - Geçici fiş ve çiftçi sayfası; kuyrukta düz metin kişisel veri yok.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const web = join(root, "web/sira");
const yag = join(web, "yaghane");
const js = join(yag, "js");

const K = await import(pathToFileURL(join(js, "kuyruk.js")).href);
const CK = await import(pathToFileURL(join(js, "cevrimdisiKuyruk.js")).href);
const F = await import(pathToFileURL(join(js, "fis.js")).href);
const HK = await import(pathToFileURL(join(js, "hataKodlari.js")).href);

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
function sahteDepo(baslangic = {}) {
  const m = new Map(Object.entries(baslangic));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    key: (i) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
    _harita: m,
  };
}
function depoMetni(d) {
  return JSON.stringify([...d._harita.entries()]);
}

const SAAT = 60 * 60 * 1000;
const T = Date.UTC(2026, 11, 22, 5, 0, 0);
const VERI_KANTAR = { gun: "2026-12-22", cihaz: { id: 7, rol: "kantar" }, ben: { rol: "ofis" }, ayar: { anahtar_izi: "IZ_A" } };
const VERI_OFIS = { gun: "2026-12-22", ben: { rol: "ofis" }, ayar: { anahtar_izi: "IZ_A" } };

// ===================================================================== 1) Kod kataloğu
{
  for (const k of ["B-104", "B-105", "B-106", "V-109", "V-110"]) {
    check(HK.HATA_KODLARI.some((x) => x.kod === k), k + " web kataloğunda");
  }
  check(K.DURDURAN_HATALAR.has("NOBET_GEREKLI") && K.DURDURAN_HATALAR.has("ANAHTAR_UYUSMAZ") && K.DURDURAN_HATALAR.has("ISTEMCI_ESKI"), "durduran hatalar: nöbet, anahtar, eski sürüm");
  check(!K.DURDURAN_HATALAR.has("YEDEK_YOK") && !K.DURDURAN_HATALAR.has("CAKISMA"), "kayda özgü ret durdurmaz (çakışana geçer)");
}

// ===================================================================== 2) Geçici numara
{
  const d = sahteDepo();
  esit(CK.geciciNumara(d, VERI_KANTAR), "G-K7-1", "kantar cihazı 7: G-K7-1");
  esit(CK.geciciNumara(d, VERI_KANTAR), "G-K7-2", "sayaç artar: G-K7-2");
  esit(CK.geciciNumara(d, { ...VERI_KANTAR, gun: "2026-12-23" }), "G-K7-1", "yeni günde 1'den başlar");
  esit(CK.geciciNumara(sahteDepo(), VERI_OFIS), "G-O-1", "kişisel ofis oturumu: G-O-1");
  esit(CK.geciciNumara(sahteDepo(), { gun: "x", cihaz: { id: 3, rol: "ofis" } }), "G-O3-1", "ofis cihazı 3: G-O3-1");
  esit(K.yerlesmeBilgisi("G-K7-3", 14, 2), "G-K7-3 → 14. sıra, 2 kişinin önüne yerleşti", "yerleşme bilgisi birebir");
  esit(K.yerlesmeBilgisi("G-K7-4", 15, 0), "G-K7-4 → 15. sıra", "kimsenin önüne geçmediyse kısa");
}

// ===================================================================== 3) Kuyruğun üç sonucu
{
  const d = sahteDepo();
  const k = CK.cihazKuyrugu(d);
  const brut = CK.yeniKayitKuyruga(d, VERI_KANTAR, { op_id: "op-brut", kap: "dokme", kasa: 0, brut_kg: 1200, tahmini_dara: 200, ad_sifreli: "1.SIFRELI", yedek: { kod: "4321", token: "T".repeat(22) } }, "Kantar brüt · 1.200 kg", { zaman: T });
  esit(brut.gecici, "G-K7-1", "brüt geçici numara aldı");
  esit(brut.iz, "IZ_A", "kayıt şifrelendiği anahtarın izini taşır");
  esit(brut.cevrimdisi, true, "yeni kayıt çevrimdışı işaretli");
  const dara = CK.bagliIslemKuyruga(d, VERI_KANTAR, { id: "yerel-op-brut", op_id: "op-brut" }, { tur: "tartim", uc: "tartim" }, { op_id: "op-dara", dara_kg: 180 }, "Kantar dara");
  esit(dara.yol, "/api/yaghane/sira/{op:op-brut}/tartim", "dara yolu brütün op_id'sine bağlı");
  esit(dara.bagli, "op-brut", "dara bagli = brüt");
  esit(CK.bekleyenSayisi(d), 2, "2 kayıt bekliyor");
  check(!depoMetni(d).includes("Ayşe"), "kuyrukta düz isim yok");

  // a) Ağ yok: durdu, kayıtlar yerinde.
  let r = await k.gonderHepsi(async () => {
    throw new Error("ag");
  });
  check(r.durdu === "ag" && k.sayi() === 2, "ağ yok: durdu, kayıtlar yerinde");
  // b) Nöbet gerekli: durdu (koşul), kayıt silinmez.
  r = await k.gonderHepsi(async () => ({ status: 409, body: { hata: "NOBET_GEREKLI", mesaj: "Önce nöbet başlatın." } }));
  check(r.durdu === "kosul" && r.kosul.hata === "NOBET_GEREKLI" && k.sayi() === 2, "nöbet gerekli: kayıt silinmez");
  // c) Anahtar değişti (iz uyuşmuyor): gönderilmez.
  let gitti = 0;
  r = await k.gonderHepsi(async () => {
    gitti++;
    return { status: 201, body: {} };
  }, { sunucuIzi: "IZ_B" });
  check(r.durdu === "anahtar" && gitti === 0 && k.sayi() === 2, "anahtar değişmiş: hiç gönderilmez, kayıtlar yerinde");
  // d) Gönderildi: kayıt anı eklenir, dara brütün sunucu kimliğiyle gider.
  const gonderilen = [];
  r = await k.gonderHepsi(
    async (yol, govde) => {
      gonderilen.push({ yol, govde });
      if (yol === "/api/yaghane/sira") {
        return { status: 201, body: { id: 55, sira_no: 14, kod: "4321", cevrimdisi: { gelis: T, onune_gecti: 2 } } };
      }
      return { status: 200, body: { id: 55, kg: 1020 } };
    },
    { sunucuIzi: "IZ_A", simdi: () => T + 90 * 60 * 1000 }
  );
  esit(r.durdu, null, "kuyruk boşaldı");
  esit(gonderilen[0].govde.cevrimdisi, { gecen_ms: 90 * 60 * 1000 }, "brüt: kaç ms önce yazıldığı eklendi");
  esit(brut.govde.cevrimdisi, undefined, "kuyruktaki kayıt değişmez (alan gönderirken eklenir)");
  esit(gonderilen[1].yol, "/api/yaghane/sira/55/tartim", "dara brütün sunucu kimliğiyle (55) gitti");
  esit(gonderilen[1].govde.cevrimdisi, undefined, "dara gövdesine çevrimdışı alanı eklenmez");
  esit(k.eslesme("op-brut"), 55, "op → sunucu kimliği eşleşmesi saklandı");
  esit(r.bilgiler, ["G-K7-1 → 14. sıra, 2 kişinin önüne yerleşti"], "kâtibe tek satır yerleşme bilgisi");
  esit(k.bilgiler().map((b) => b.metin), ["G-K7-1 → 14. sıra, 2 kişinin önüne yerleşti"], "bilgi kalıcı listede");

  // e) Çakıştı: kalıcı listeye geçer, bağlı dara da birlikte; sonraki kayıt gönderilmeye devam eder.
  const d2 = sahteDepo();
  const k2 = CK.cihazKuyrugu(d2);
  CK.yeniKayitKuyruga(d2, VERI_KANTAR, { op_id: "op-b2", brut_kg: 900 }, "Kantar brüt · 900 kg", { zaman: T });
  CK.bagliIslemKuyruga(d2, VERI_KANTAR, { id: "yerel-op-b2", op_id: "op-b2" }, { tur: "tartim", uc: "tartim" }, { op_id: "op-d2", dara_kg: 100 }, "Kantar dara 2");
  CK.yeniKayitKuyruga(d2, VERI_KANTAR, { op_id: "op-b3", kasa: 3, kg: 200 }, "Yeni müşteri", { zaman: T });
  const giden = [];
  r = await k2.gonderHepsi(async (yol, govde) => {
    giden.push(govde.op_id);
    if (govde.op_id === "op-b2") {
      return { status: 409, body: { hata: "YEDEK_SURESI_DOLDU", mesaj: "Yedek kodun 24 saatlik süresi dolmuş." } };
    }
    return { status: 201, body: { id: 77, sira_no: 15, cevrimdisi: { gelis: T, onune_gecti: 0 } } };
  }, { sunucuIzi: "IZ_A" });
  esit(giden, ["op-b2", "op-b3"], "çakışan brütün darası gönderilmez; sonraki kayıt gider");
  esit(k2.sayi(), 0, "kuyruk boş");
  const c = k2.cakisanlar();
  esit(c.map((x) => x.islem.govde.op_id), ["op-b2", "op-d2"], "çakışan: brüt ve bağlı dara birlikte");
  esit(c[0].hata, "YEDEK_SURESI_DOLDU", "çakışma nedeni (hata adı) saklanır");
  check(/Bağlı olduğu kayıt gönderilemedi/.test(c[1].mesaj), "bağlı daranın nedeni açık");
  esit(r.cakisan, 2, "2 çakışan");
  check(r.mesajlar.some((m) => m.startsWith("Uygulanmadı: Kantar brüt")), "kâtibe mesaj gösterilir");
  // Yeniden gönder: yeni op_id, bağlı dara yeni kimliğe bağlanır, kayıt anı korunur.
  const yeniOp = k2.cakisanYenidenGonder("op-b2");
  check(yeniOp && yeniOp !== "op-b2", "yeniden gönder: yeni dış op_id");
  const q = k2.liste();
  esit(q.map((x) => x.govde.op_id), [yeniOp, "op-d2"], "brüt ve dara kuyruğa döndü");
  esit(q[1].yol, "/api/yaghane/sira/{op:" + yeniOp + "}/tartim", "dara yeni kimliğe bağlandı");
  esit(q[0].zaman, T, "kayıt anı korunur");
  esit(k2.cakisanlar().length, 0, "çakışan listesi boşaldı");
  // Sil: iki dokunuş ekranda; burada yalnız silme işlevi.
  await k2.gonderHepsi(async () => ({ status: 409, body: { hata: "YEDEK_YOK", mesaj: "Yedek kod bulunamadı." } }));
  esit(k2.cakisanlar().length, 2, "yeniden çakıştı (görünür)");
  check(k2.cakisanSil(yeniOp) && k2.cakisanlar().length === 1, "çakışan kayıt elle silinir");

  // f) 48 saat onayı: eski_onay ile onay: true gider.
  const d3 = sahteDepo();
  const k3 = CK.cihazKuyrugu(d3);
  CK.yeniKayitKuyruga(d3, VERI_OFIS, { op_id: "op-eski", kasa: 1, kg: 50 }, "Yeni müşteri", { zaman: T });
  await k3.gonderHepsi(async () => ({ status: 409, body: { hata: "CEVRIMDISI_ESKI", mesaj: "48 saat" } }), { simdi: () => T + 49 * SAAT });
  esit(k3.cakisanlar()[0].hata, "CEVRIMDISI_ESKI", "48 saati geçen kayıt çakışanda (B-106)");
  k3.cakisanYenidenGonder("op-eski", { onay: true });
  const g3 = [];
  await k3.gonderHepsi(async (yol, govde) => {
    g3.push(govde);
    return { status: 201, body: { id: 1, sira_no: 3, cevrimdisi: { gelis: T, onune_gecti: 0 } } };
  }, { simdi: () => T + 50 * SAAT });
  esit(g3[0].cevrimdisi, { gecen_ms: 50 * SAAT, onay: true }, "kâtip onayıyla onay: true gider");
}

// ===================================================================== 4) Tek gönderici
{
  CK.cevrimdisiKuyrukSifirla();
  const d = sahteDepo();
  CK.yeniKayitKuyruga(d, VERI_OFIS, { op_id: "op-k1", kasa: 1, kg: 50 }, "Yeni müşteri");
  let coz = null;
  const api = () => new Promise((res) => {
    coz = res;
  });
  const p1 = CK.kuyrukGonder(d, api, { sunucuIzi: "IZ_A" });
  check(CK.kuyrukGonderiliyorMu(), "gönderim sürüyor");
  esit(await CK.kuyrukGonder(d, api, { sunucuIzi: "IZ_A" }), null, "ikinci gönderici beklemeden döner (aynı kayıt iki kez gitmez)");
  coz({ status: 201, body: { id: 1, sira_no: 1 } });
  const s1 = await p1;
  check(s1 && s1.gonderilen === 1 && !CK.kuyrukGonderiliyorMu(), "ilk gönderim bitti, kilit açıldı");
  esit(await CK.kuyrukGonder(d, async () => null), null, "boş kuyrukta null");
  CK.yeniKayitKuyruga(d, VERI_OFIS, { op_id: "op-k2", kasa: 1, kg: 50 }, "Yeni müşteri");
  const s2 = await CK.kuyrukGonder(d, async () => null, {});
  esit(s2.durdu, "ag", "api null (ağ hatası) → durdu ag");
}

// ===================================================================== 5) Yedek havuzu (E2)
{
  const y = new K.YedekKodlar(sahteDepo(), "zs_ofis_yedek");
  const kod = (i, gecerliSon) => ({ kod: String(1000 + i), token: String(i).padStart(22, "A"), gun: "2026-12-22", gecerli_son: gecerliSon });
  y.ekle([kod(1, T + 1 * SAAT), kod(2, T + 3 * SAAT), kod(3, T + 20 * SAAT)]);
  esit(y.kullanilabilir(T).map((x) => x.kod), ["1002", "1003"], "süresine 2 saatten az kalan kullanılmaz");
  esit(y.eksikZamanli(T), 18, "2 kullanılabilir → 18 istenir (20'ye)");
  esit(y.alZamanli(T).kod, "1002", "kullanılabilir ilk kod alınır");
  esit(y.liste().map((x) => x.kod), ["1003"], "süresi dolan atıldı, alınan çıktı");
  const dolu = new K.YedekKodlar(sahteDepo(), "x");
  dolu.ekle(Array.from({ length: 6 }, (_, i) => kod(i, T + 20 * SAAT)));
  esit(dolu.eksikZamanli(T), 0, "6 kod varken tamamlanmaz (eşik 5)");
  dolu.alZamanli(T);
  esit(dolu.eksikZamanli(T), 15, "5'e düşünce 20'ye tamamlanır");
  const eski = new K.YedekKodlar(sahteDepo(), "x");
  eski.ekle([{ kod: "2001", token: "B".repeat(22), gun: "2026-12-21" }, { kod: "2002", token: "C".repeat(22), gun: "2026-12-19" }]);
  esit(eski.kullanilabilir(T, "2026-12-22", "2026-12-21").map((x) => x.kod), ["2001"], "eski biçim: bugün ve dün geçerli");
  esit(K.YEDEK_HEDEF, 20, "hedef 20");
  esit(K.YEDEK_ESIK, 5, "eşik 5");

  // yedekHavuzuTamamla
  CK.cevrimdisiKuyrukSifirla();
  const d = sahteDepo();
  const istekler = [];
  let apiSaat = T;
  const api = async (yol, yontem, govde) => {
    istekler.push(govde.adet);
    return { status: 201, body: { yedek: Array.from({ length: govde.adet }, (_, i) => kod(100 + i, apiSaat + 24 * SAAT)) } };
  };
  esit(await CK.yedekHavuzuTamamla(d, api, VERI_KANTAR, T), 20, "boş havuz 20'ye tamamlandı");
  esit(CK.yedekHavuzu(d).liste().length, 20, "20 kod saklandı");
  esit(await CK.yedekHavuzuTamamla(d, api, VERI_KANTAR, T + 2 * 60 * 1000), 0, "dolu havuz istemez");
  esit(await CK.yedekHavuzuTamamla(d, api, { ...VERI_KANTAR, destek: true }, T + 10 * 60 * 1000), 0, "destek oturumunda istenmez");
  esit(await CK.yedekHavuzuTamamla(d, api, { ...VERI_KANTAR, cevrimdisi: { zaman: T } }, T + 10 * 60 * 1000), 0, "saklı (çevrimdışı) veriyle istenmez");
  esit(await CK.yedekHavuzuTamamla(sahteDepo(), api, { gun: "x", cihaz: { id: 4, rol: "havuz" } }, T + 20 * 60 * 1000), 0, "havuz cihazı istemez (sunucu 403)");
  esit(await CK.yedekHavuzuTamamla(sahteDepo(), api, { gun: "x", ben: { rol: "havuzcu" } }, T + 30 * 60 * 1000), 0, "havuzcu ofis kuyruğuna istemez");
  for (let i = 0; i < 15; i++) {
    CK.yedekAl(d, VERI_KANTAR, T + 40 * 60 * 1000);
  }
  esit(await CK.yedekHavuzuTamamla(d, api, VERI_KANTAR, T + 40 * 60 * 1000), 15, "5 kalınca 15 istenip 20'ye tamamlandı");
  esit(await CK.yedekHavuzuTamamla(d, api, VERI_KANTAR, T + 40 * 60 * 1000 + 1000), 0, "dakikada bir denenir");
  // Süre dolunca: havuz kendiliğinden yenilenir, eskiler atılır.
  apiSaat = T + 23 * SAAT;
  esit(await CK.yedekHavuzuTamamla(d, api, VERI_KANTAR, T + 23 * SAAT), 20, "süresi dolmaya yakın kodlar yenilenir");
  check(CK.yedekHavuzu(d).liste().every((x) => x.gecerli_son > T + 23 * SAAT + 2 * SAAT), "eski kodlar atıldı");
  check(CK.yedekHavuzu(d).liste().every((x) => Object.keys(x).every((a) => ["kod", "token", "gun", "gecerli_son"].includes(a))), "kodlarda kişisel veri yok");
  const hatali = await CK.yedekHavuzuTamamla(sahteDepo(), async () => null, VERI_KANTAR, T + 30 * SAAT);
  esit(hatali, 0, "internet yokken hata vermez");
}

// ===================================================================== 6) Kuyruk örtüsü (geçici satırlar)
{
  const d = sahteDepo();
  const govde = { gun: "2026-12-22", sira: [{ id: 1, sira_no: 1, durum: "sirada", konum: 1, kg: 100 }] };
  check(CK.kuyrukOrtusu(govde, d) === govde, "kuyruk boşken aynı nesne (çevrimiçi akış değişmez)");
  CK.yeniKayitKuyruga(d, VERI_KANTAR, { op_id: "op-o1", kap: "dokme", kasa: 0, brut_kg: 1500, tahmini_dara: 300, plaka_sifreli: "1.PLAKA" }, "Kantar brüt", { zaman: T });
  const o1 = CK.kuyrukOrtusu(govde, d, T);
  const g = o1.sira.find((s) => s.gecici);
  check(g && g.id === "yerel-op-o1" && g.gecici_no === "G-K7-1" && g.brut_kg === 1500 && g.plaka_sifreli === "1.PLAKA", "geçici satır: numara, brüt, şifreli plaka");
  esit(g.sira_no, null, "geçici satırda sahte sıra numarası yok");
  esit(govde.sira.length, 1, "sunucu listesi değişmedi");
  CK.bagliIslemKuyruga(d, VERI_KANTAR, g, { tur: "tartim", uc: "tartim" }, { op_id: "op-o2", dara_kg: 250 }, "Kantar dara");
  const o2 = CK.kuyrukOrtusu(govde, d, T);
  const g2 = o2.sira.find((s) => s.gecici);
  check(g2.dara_kg === 250 && g2.kg === 1250, "çevrimdışı dara açık tartımdan çıkar (net yaklaşık)");
}

// ===================================================================== 7) Geçici fiş
{
  const satir = F.fisSatirlari({ fabrika: "Ortahan", kisaAd: "ortahan", siraNo: null, gecici: "G-O-3", kod: "4321", kap: "kasa", kasa: 3, kg: 200, zaman: T, link: "https://x/s/ABC" });
  const metin = satir.map((x) => x.metin).join("|");
  check(metin.includes("GEÇİCİ FİŞ") && metin.includes("Geçici no G-O-3") && metin.includes("Sıra no bağlantı gelince verilecek"), "geçici fiş: başlık, geçici no, not");
  check(metin.includes("Kod 4321") && satir.some((x) => x.tur === "qr"), "geçici fişte kod ve QR (yedek kod)");
  const normal = F.fisSatirlari({ fabrika: "Ortahan", kisaAd: "ortahan", siraNo: 5, kod: "4321", kap: "kasa", kasa: 3, kg: 200, zaman: T });
  check(!normal.some((x) => /GEÇİCİ/.test(x.metin)), "normal fiş değişmedi");
  const kg = F.kantarGirisFisSatirlari({ fabrika: "Ortahan", gecici: "G-K7-2", kod: "4321", brutKg: 1200, zaman: T });
  const km = kg.map((x) => x.metin).join("|");
  check(km.includes("GEÇİCİ FİŞ") && km.includes("Geçici no G-K7-2 · Kod 4321") && !km.includes("Sıra –"), "kantar giriş fişi geçici");
  const kn = F.kantarGirisFisSatirlari({ fabrika: "Ortahan", siraNo: 9, kod: "4321", brutKg: 1200, zaman: T }).map((x) => x.metin).join("|");
  check(kn.includes("Sıra 9 · Kod 4321") && !kn.includes("GEÇİCİ"), "normal kantar fişi değişmedi");
  const et = F.etiketSatirlari({ kisaAd: "ortahan", siraNo: null, gecici: "G-O-4", kod: "4321", zaman: T });
  check(et.some((x) => x.metin === "Geçici G-O-4"), "etikette geçici numara");
}

// ===================================================================== 8) Kaynak bağlantıları
{
  const ofis = readFileSync(join(js, "ofis.js"), "utf8");
  const kantar = readFileSync(join(js, "kantarPanel.js"), "utf8");
  const saha = readFileSync(join(js, "saha.js"), "utf8");
  const sw = readFileSync(join(yag, "sw.js"), "utf8");
  const ciftci = readFileSync(join(web, "js/ciftci.js"), "utf8");
  check(/if \(!r\) \{\s*\/\/ YD19 \(Ç2\)[^\n]*\n\s*return cevrimdisiYeniKaydet\(g, form\);/.test(ofis), "ofis: internetsiz yeni müşteri kuyruğa (saha dışı)");
  check(/const govde = await okuma;\s*if \(govde && okuma\.arkaPlan === undefined\) \{\s*okuma\.arkaPlan = cevrimdisiArkaPlan\(govde\);/.test(ofis) &&
    /return gunOku\(\);/.test(ofis) && /async function gunOku\(\)[\s\S]*?return r\.body;/.test(ofis), "ofis: başarılı /gun sonrası kuyruk gönderilir ve yedek tamamlanır");
  check(/sahaModuMu\(\) \? govdeHam : kuyrukOrtusu\(govdeHam, d\)/.test(ofis), "ofis: saha modu kendi örtüsünü kullanır (çift satır yok)");
  check(/await cevrimdisiBrutKaydet\(govdeSonuc, temizPlaka\)/.test(kantar), "kantar: internetsiz brüt kuyruğa");
  check(/await cevrimdisiDaraKaydet\(s, govde, plaka, d\)/.test(kantar), "kantar: internetsiz dara kuyruğa");
  check(/kp\.anahtarDurumu !== "tamam"/.test(kantar), "kantar: uyarı kartı yalnız anahtar doğrulanamadıysa");
  check(/kuyrukGonder\(s\.ofis\.d, api/.test(saha) && /yedekHavuzuTamamla\(s\.ofis\.d, api, s\.veri\)/.test(saha), "saha: ortak gönderici ve ortak yedek havuzu");
  check(sw.includes('"/yaghane/js/cevrimdisiKuyruk.js"'), "sw önbellek listesinde cevrimdisiKuyruk.js");
  check(/v\.bekliyor === true/.test(ciftci) && /Kaydınız alındı/.test(ciftci), "çiftçi sayfası: kayıt bekliyor durumu");
}

// ===================================================================== 9) Gerçek ofis.html: soğuk çevrimdışı kantar formu (alt süreç)
{
  const { spawnSync } = await import("node:child_process");
  const A = await import(pathToFileURL(join(js, "anahtar.js")).href);
  const harness = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "yd18_2_cihaz_destek.mjs"), "utf8");
  const bas = harness.indexOf("const altBetik = `");
  const son = harness.indexOf("`;\n\nfunction senaryoKos");
  const altBetik = new Function("return `" + harness.slice(bas + "const altBetik = `".length, son) + "`;")()
    .replace("for (let i = 0; i < 6; i++) {", "for (const son = process.hrtime.bigint() + 400000000n; process.hrtime.bigint() < son;) {")
    .replace(
      'tabloMetin: document.querySelector("#tablo") ? document.querySelector("#tablo").textContent : "",',
      'tabloMetin: document.querySelector("#tablo") ? document.querySelector("#tablo").textContent : "", kantarForm: Boolean(document.querySelector("#kantar-giris-kaydet")), kantarUyari: Boolean(document.querySelector("#kantar-cevrimdisi-uyari")),'
    );
  const kos = (cfg) => {
    const r = spawnSync(process.execPath, ["--no-warnings", "--input-type=module", "-e", altBetik], { env: { ...process.env, TEST_CFG: JSON.stringify(cfg) }, encoding: "utf8" });
    check(r.status === 0, "alt süreç çıkış 0 (" + cfg.ad + "): " + (r.stderr || "").trim().slice(0, 300));
    return JSON.parse((r.stdout || "{}").trim().split("\n").pop());
  };
  const sir = A.yeniSir();
  const parola = A.parolaYaz(sir);
  const izi = await A.iz(sir, "ortahan");
  const simdi = Date.now();
  const govde = (anahtarIzi) => ({
    simdi: simdi - SAAT,
    gun: "2026-12-22",
    saat: "08:00",
    web_surum: "zs-60",
    yaghane: { id: 1, ad: "Ortahan Yağhane", kisa_ad: "ortahan" },
    ben: { kullanici_adi: "cihaz_kantar", rol: "ofis" },
    cihaz: { id: 7, rol: "kantar", ad: "Kantar 1" },
    ayar: { anahtar_izi: anahtarIzi, kapasite_kg_saat: 1200, gun_baslangic: "05:00", yag_birimi: "litre", kasa_acik: true, kasa_gunu: "2026-12-22", kantar_acik: true, kabul: { goc: true, acik: false } },
    sms: { acik: false },
    ozet: { bekleyen: 0, isleniyor: 0, bekleyen_kg: 0, islenen_kg: 0, yag_kg: 0, biter: null },
    istek_bugun: 3,
    isabet: null,
    sira: [],
    kabuller: [],
    yetki: { goc: true, yonetim_patron: 1, ben_patron: false },
  });
  const ls = (anahtarIzi) => ({
    zs_cihaz_kurulu: "1",
    zs_cihaz_rol: "kantar",
    zs_cihaz_kisa_ad: "ortahan",
    zd_gorunum: "yeni",
    zs_anahtar_ortahan: parola,
    zs_cevrimdisi_gun: JSON.stringify({ v: 1, zaman: simdi - SAAT, govde: govde(anahtarIzi) }),
  });
  const ortak = { htmlYol: join(yag, "ofis.html"), gorunumJs: join(js, "gorunum.js"), girisJs: join(js, "ofis.js"), pathname: "/yaghane/ofis.html", hash: "#kantar", gunAdimlari: [{ hata: true }], agYok: true };
  const r1 = kos({ ...ortak, ad: "kantar çevrimdışı form", localStorage: ls(izi) });
  esit(r1.hatalar, [], "kantar çevrimdışı: 0 JS hatası");
  check(r1.ilkSonra.kantarForm && !r1.ilkSonra.kantarUyari, "saklı veri + doğru anahtar: 1. Tartım formu çalışır (uyarı kartı yok)");
  const r2 = kos({ ...ortak, ad: "kantar çevrimdışı eski anahtar", localStorage: ls(await A.iz(A.yeniSir(), "ortahan")) });
  esit(r2.hatalar, [], "eski anahtar: 0 JS hatası");
  check(r2.ilkSonra.kantarUyari && !r2.ilkSonra.kantarForm, "anahtar doğrulanamadı: uyarı kartı kalır (yanlış anahtarla şifreleme yok)");
}

if (bad) {
  console.log("FAIL " + (n - bad) + "/" + n + " YD19 çevrimdışı kuyruk (web)");
  process.exit(1);
}
console.log("PASS " + n + "/" + n + " YD19 çevrimdışı kuyruk (web)");
