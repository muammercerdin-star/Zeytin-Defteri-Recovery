// YD19.4 (B) — para güveni:
// B1: veresiyeye yazılmış teslimsiz iş "Henüz ödenmeyen"de ve "Toplam veresiye"de birlikte görünmez; tam ödenmiş iş
//     sayıya girmez; okunamayan cari kaydı atılmaz (tahmini sayılır); Teslim "Beklenen sıkım ücreti" aynı hesap ve sayı.
// B2: darası alınmamış iş için "N aracın darası bekliyor, kesin değil" notu (sıkım ücreti kutusu, henüz ödenmeyen,
//     teslim listesi, 7 günlük grafik, Raporlar, Gün sonu).
// B3: dara eksikken teslim düğmesi kapalı; "Dara alınamadı, brüt kiloyla devam et" kutusuyla açılır; sonraki müşteride
//     kutu yine işaretsiz.
// B4: veri gelmeden "0 TL", "kasa okunamadı", "Dün: 0 TL" yazılmaz; "Yükleniyor…" yazılır.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const js = join(root, "web/sira/yaghane/js");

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

// ---------------------------------------------------------------- en küçük sahte DOM (olay dinleyicili)
class SahteEl {
  constructor(etiket) {
    this.tagName = String(etiket).toUpperCase();
    this.cocuklar = [];
    this.metin = "";
    this.dataset = {};
    this.style = {};
    this.attrs = {};
    this.id = "";
    this.hidden = false;
    this.parentNode = null;
    this.dinleyiciler = {};
    const siniflar = new Set();
    this.classList = {
      add: (...s) => s.forEach((x) => siniflar.add(x)),
      remove: (...s) => s.forEach((x) => siniflar.delete(x)),
      toggle: (x, z) => ((z === undefined ? !siniflar.has(x) : z) ? siniflar.add(x) : siniflar.delete(x)),
      contains: (x) => siniflar.has(x),
    };
  }
  set className(v) {
    String(v || "").split(/\s+/).filter(Boolean).forEach((x) => this.classList.add(x));
  }
  get textContent() {
    return this.metin + this.cocuklar.map((c) => (typeof c === "string" ? c : c.textContent)).join("");
  }
  set textContent(v) {
    this.cocuklar = [];
    this.metin = String(v);
  }
  append(...dugumler) {
    for (const d of dugumler) {
      if (d && typeof d === "object") {
        d.parentNode = this;
      }
      this.cocuklar.push(d);
    }
  }
  prepend(...dugumler) {
    this.cocuklar.unshift(...dugumler);
  }
  before() {}
  after() {}
  remove() {}
  replaceChildren(...dugumler) {
    this.cocuklar = [];
    this.metin = "";
    this.append(...dugumler);
  }
  setAttribute(a, v) {
    this.attrs[a] = String(v);
  }
  getAttribute(a) {
    return a in this.attrs ? this.attrs[a] : null;
  }
  removeAttribute(a) {
    delete this.attrs[a];
  }
  addEventListener(tur, fn) {
    this.dinleyiciler[tur] = fn;
  }
  removeEventListener() {}
  focus() {}
  contains() {
    return false;
  }
  querySelector() {
    return null;
  }
  querySelectorAll() {
    return [];
  }
  bul(id) {
    for (const c of this.cocuklar) {
      if (c && typeof c === "object") {
        if (c.id === id) {
          return c;
        }
        const ic = c.bul(id);
        if (ic) {
          return ic;
        }
      }
    }
    return null;
  }
}

globalThis.document = {
  createElement: (t) => new SahteEl(t),
  createTextNode: (t) => String(t),
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  activeElement: null,
  addEventListener() {},
  documentElement: new SahteEl("html"),
};
function cevap(govde) {
  const metin = JSON.stringify(govde);
  return { status: 200, ok: true, headers: { get: () => null }, text: async () => metin };
}
globalThis.fetch = async (yol) => cevap(String(yol).startsWith("/api/yaghane/uretici") ? { ureticiler: [] } : { hareketler: [] });
const turla = async (k = 20) => {
  for (let i = 0; i < k; i++) {
    await new Promise((r) => setTimeout(r, 0));
  }
};

const H = await import(pathToFileURL(join(js, "v6Hesap.js")).href);
const O = await import(pathToFileURL(join(js, "ozet.js")).href);
const C = await import(pathToFileURL(join(js, "cari.js")).href);
const KA = await import(pathToFileURL(join(js, "kasa.js")).href);

const GUN = "2026-12-22";
const SIMDI = Date.parse("2026-12-22T11:00:00Z");
const trAn = (gun, saatDk) => Date.parse(gun + "T00:00:00Z") - 3 * 3600000 + saatDk * 60000;

function veri(sira) {
  return {
    gun: GUN,
    simdi: SIMDI,
    ayar: { gun_baslangic: "05:00", ucret_kg: 5, yag_birimi: "litre", kasa_acik: 1, kasa_gunu: GUN, kantar_acik: 1 },
    ozet: { bekleyen: 0, bekleyen_kg: 0, islenen_kg: 2600, yag_kg: 500 },
    sira,
  };
}
const bitti = (id, ek = {}) => ({
  id, sira_no: id, kod: String(1000 + id), durum: "bitti", gun: GUN, kg: 200, ucret_kg: 5, yag_kg: 40, teslim: null,
  gelis: trAn(GUN, 400 + id), baslama: trAn(GUN, 420 + id), bitis: trAn(GUN, 480 + id), ...ek,
});

// ===================================================================== B1: aynı alacak iki toplamda görünmez
{
  const v = veri([
    bitti(1), // cari yok: 200 × 5 = 1.000 TL → henüz ödenmeyen
    bitti(2), // veresiyeye yazıldı (SIKIM 1.000 − peşin 400 = 600 kalan) → yalnız Toplam veresiye
    bitti(3), // tam ödendi → hiçbir yerde, sayıya da girmez
    bitti(4), // cari kaydı okunamadı → atılmaz, kg × fiyat tahmini sayılır
    bitti(5, { teslim: trAn(GUN, 600) }), // teslim edildi → yok
  ]);
  const cari = [
    { id: 1, uretici_id: 1, sira_id: 2, tur: "SIKIM", yon: "B", tutar_kurus: 100000, zaman: SIMDI },
    { id: 2, uretici_id: 1, sira_id: 2, tur: "TAHSILAT", yon: "A", tutar_kurus: 40000, zaman: SIMDI },
    { id: 3, uretici_id: 2, sira_id: 3, tur: "SIKIM", yon: "B", tutar_kurus: 100000, zaman: SIMDI },
    { id: 4, uretici_id: 2, sira_id: 3, tur: "TAHSILAT", yon: "A", tutar_kurus: 100000, zaman: SIMDI },
    { id: 5, uretici_id: 3, sira_id: 4, cozulemedi: true, zaman: SIMDI },
  ];
  const od = H.henuzOdenmeyen(v, cari);
  esit([od.tl, od.sayi], [2000, 2], "henüz ödenmeyen: cari yok (1.000) + okunamayan tahmini (1.000); veresiyeye yazılan ve ödenen yok");
  esit(od.alt, "teslim edilmemiş 2 işin sıkım ücreti", "iş sayısı yalnız tutara girenler (tam ödenmiş ve cariye yazılan sayılmaz)");
  check(od.not.includes("1 işin cari kaydı okunamadı"), "okunamayan cari kaydı bildirilir: " + od.not);
  const veresiye = C.borclular([{ id: 1 }, { id: 2 }, { id: 3 }], cari, SIMDI).toplam;
  esit(veresiye, 60000, "veresiyeye yazılan işin kalanı (600 TL) Toplam veresiye'de");
  check(od.tl * 100 + veresiye === 260000, "iki toplamın birleşimi alacağı bir kez sayar (2.000 + 600)");
  const kart = H.teslimOzeti(v, cari).find((k) => k.id === "teslim-ucret");
  esit([kart.deger, kart.alt.startsWith("2 işin sıkım ücreti")], [od.deger, true], "Teslim 'Beklenen sıkım ücreti' aynı tutar ve sayı");
  const tamOdenen = H.henuzOdenmeyen(veri([bitti(3)]), cari);
  esit([tamOdenen.sayi, tamOdenen.deger], [0, "—"], "yalnız tam ödenmiş iş varken sayı 0");
}

// ===================================================================== B2: dara notu
{
  const v = veri([bitti(1, { brut_kg: 3400, dara_kg: null, kg: 3400 }), bitti(2), bitti(3, { brut_kg: 1000, dara_kg: 400, kg: 600 })]);
  const od = H.henuzOdenmeyen(v, []);
  check(od.not.includes("1 aracın darası bekliyor, kesin değil"), "henüz ödenmeyen: dara notu (" + od.not + ")");
  const kart = H.teslimOzeti(v, []).find((k) => k.id === "teslim-ucret");
  check(kart.alt.includes("1 aracın darası bekliyor, kesin değil"), "Teslim ücret kartı: dara notu");
  const kz = H.bugunKazancOzeti({ veri: v, bugunKasa: [], cariHareketler: [] });
  esit(kz.kalemler.find((k) => k.id === "sikim").not, "1 aracın darası bekliyor, kesin değil", "sıkım ücreti kutusu: dara notu");
  const temiz = H.bugunKazancOzeti({ veri: veri([bitti(2)]), bugunKasa: [], cariHareketler: [] });
  esit(temiz.kalemler.find((k) => k.id === "sikim").not, "", "darası alınmış günde not yok");
  const seri = O.haftalikSeri({ gunler: [{ gun: "2026-12-20", islenen_kg: 900 }], darasiz_gunler: { "2026-12-20": 2 } }, GUN, {
    ...O.bugunToplami(v),
    darasiz: O.bugunDarasizSayisi(v),
  });
  esit(seri.gunler.find((g) => g.gun === "2026-12-20").darasizNotu, "2 aracın darası bekliyor, kesin değil", "7 günlük grafik: geçmiş gün sunucunun sayısından");
  esit(seri.gunler.find((g) => g.gun === GUN).darasizNotu, "1 aracın darası bekliyor, kesin değil", "7 günlük grafik: bugün canlı veriden");
  esit(seri.gunler.find((g) => g.gun === "2026-12-21").darasizNotu, "", "darasız olmayan gün notsuz");
  const gosterge = oku(js, "gosterge.js");
  check(gosterge.includes("gun.darasizNotu") && gosterge.includes("bugunDarasizSayisi(veri)"), "gösterge grafiği notu çizer (tablo, başlık altı)");
  const ofis = oku(js, "ofis.js");
  check(ofis.includes("darasizMi(s) && sonuc.includes(\"ücret \")"), "Teslim/Bitenler listesindeki ücrete dara notu eklenir");
  const rapor = oku(js, "raporPanel.js");
  check(rapor.includes("raporBody.darasiz_sayi") && rapor.includes("darasizNotuSayi(darasizGunler[g.gun])"), "Raporlar: sunucunun darasiz_sayi / darasiz_gunler alanı");
  const kd = oku(js, "kasaDefteri.js");
  check(kd.includes('not.id = "gunsonu-dara-not"') && kd.includes("darasizNotuSayi(bitenDarasiz)"), "Gün sonu: dara notu");
  check(O.darasizMi({ durum: "bitti", brut_kg: 10, dara_kg: null }) && !O.darasizMi({ durum: "iptal", brut_kg: 10, dara_kg: null }), "darasizMi iptali saymaz");
}

// ===================================================================== B4: veri gelmeden "0 TL" yazılmaz
{
  const v = veri([bitti(1)]);
  const kartlar = H.v6UstKartlar(v, null, false, null, null, null, null, "yukleniyor");
  const kasa = kartlar.find((k) => k.id === "kasa");
  esit(kasa.deger, "Yükleniyor…", "kasa kartı: veri gelmeden Yükleniyor…");
  check(!JSON.stringify(kasa).includes("okunamadı") && !JSON.stringify(kasa).includes("0 TL"), "kasa kartı: yüklenirken 'okunamadı' ya da '0 TL' yok");
  const hatali = H.v6UstKartlar(v, null, false, null, null, null, null, "hata").find((k) => k.id === "kasa");
  esit(hatali.alt, "kasa okunamadı", "kasa kartı: 'okunamadı' yalnız gerçek hatada");
  const kz = H.bugunKazancOzeti({
    veri: v,
    bugunKasa: null,
    dunKasa: null,
    haftaKasa: null,
    cariHareketler: [],
    rapor: null,
    durumlar: { bugun: "yukleniyor", dun: "yukleniyor", hafta: "yukleniyor", rapor: "yukleniyor", cari: "hazir" },
  });
  // Veresiye cari önbelleğinden gelir; cari hazırken "0 TL" gerçek değerdir. Kasa ve rapora bağlı kalemler yüklenmedi.
  for (const k of kz.kalemler.filter((x) => x.id !== "veresiye")) {
    check(!/^0 TL$/.test(k.dun) && !/^0 TL$/.test(k.gecenHafta), "kazanç '" + k.id + "': Dün/Geçen hafta '0 TL' değil (" + k.dun + " / " + k.gecenHafta + ")");
  }
  esit(kz.kalemler.find((k) => k.id === "alinan").deger, "Yükleniyor…", "kazanç: bugün alınan Yükleniyor…");
  esit(kz.kalemler.find((k) => k.id === "sikim").dun, "Yükleniyor…", "kazanç: dünün sıkım ücreti rapor gelmeden Yükleniyor…");
  const od = H.henuzOdenmeyen(v, null, "yukleniyor");
  esit(od.deger, "Yükleniyor…", "henüz ödenmeyen: cari okunurken Yükleniyor…");
  esit(H.teslimOzeti(v, null, "yukleniyor").find((k) => k.id === "teslim-ucret").deger, "Yükleniyor…", "Teslim ücret kartı: cari okunurken Yükleniyor…");
  const serit = H.bekleyenlerSeridi(v, null, null, "yukleniyor");
  check(serit.find((k) => k.id === "veresiye").metin === "Toplam veresiye Yükleniyor…", "Toplam veresiye: okunurken Yükleniyor…");
  const tel = H.patronTelefonOzeti({ veri: v, kasaDurum: "yukleniyor" });
  esit(tel.find((k) => k.id === "nakit").deger, "Yükleniyor…", "telefon özeti: çekmece Yükleniyor…");
  // Eski davranış: durum verilmezse "—" (geri uyum).
  esit(H.bugunKazancOzeti({ veri: v }).kalemler.find((k) => k.id === "alinan").deger, "—", "durumsuz çağrıda eski '—'");
}

// ===================================================================== B3: dara eksikken teslim düğmesi
{
  const S1 = { id: 7, sira_no: 3, kod: "1234", durum: "bitti", yag_kg: 170, kg: 3400, brut_kg: 3400, dara_kg: null, kasa: 25, kap: "kasa", teslim: null, bitis: Date.now() };
  const S2 = { ...S1, id: 8, sira_no: 4, kod: "5678" };
  const S3 = { ...S1, id: 9, sira_no: 5, kod: "9012", kg: 800, brut_kg: 1200, dara_kg: 400 };
  const VERI = { ayar: { kasa_acik: 1, ucret_kg: 5 }, yaghane: { kisa_ad: "f", ad: "F" }, sira: [S1, S2, S3] };
  KA.kasaYardimi({ anahtarlar: () => ({ veri: "VERI_ANAHTARI" }), baslik: () => {}, adOf: () => Promise.resolve("") });
  KA.kasaVerisi(VERI, "tamam");
  await turla();
  const kap = KA.kasaKabi("teslim-et");
  const ac = async (id) => {
    await KA.kasaSayfa("teslim", null);
    await KA.kasaSayfa("teslim-et", id);
    await turla();
  };
  await ac(7);
  const kutu1 = kap.bul("teslim-dara-onay");
  check(kutu1 && kutu1.checked === false, "dara eksik: 'Dara alınamadı, brüt kiloyla devam et' kutusu işaretsiz başlar");
  check(kap.textContent.includes("Darayı gir →") && kap.textContent.includes("Dara alınamadı, brüt kiloyla devam et"), "kutunun yanında 'Darayı gir →' bağlantısı");
  check(kap.bul("teslim-et-yazdir").disabled === true, "dara eksik: teslim düğmesi kapalı");
  check(kap.textContent.includes(KA.DARA_ENGEL_METNI), "dara eksik: teslim engeli listede");
  kutu1.checked = true;
  kutu1.dinleyiciler.change();
  check(!kap.textContent.includes(KA.DARA_ENGEL_METNI), "kutu işaretlenince dara engeli kalkar (düğme diğer engeller yoksa açılır)");
  esit([KA.daraEngeli(S1, false) !== "", KA.daraEngeli(S1, true), KA.daraEngeli(S3, false)], [true, "", ""], "daraEngeli: işaretsiz kapalı, işaretli açık, darası alınmış iş etkilenmez");
  await ac(8);
  const kutu2 = kap.bul("teslim-dara-onay");
  check(kutu2 && kutu2 !== kutu1 && kutu2.checked === false, "sonraki müşteride kutu yine işaretsiz");
  check(kap.bul("teslim-et-yazdir").disabled === true && kap.textContent.includes(KA.DARA_ENGEL_METNI), "sonraki müşteride teslim düğmesi yine kapalı");
  await ac(9);
  check(kap.bul("teslim-dara-onay") === null && !kap.textContent.includes(KA.DARA_ENGEL_METNI), "darası alınmış işte kutu ve dara engeli yok");
  const kasaJs = oku(js, "kasa.js");
  check(/if \(\(yalnizKaydet \? h\.engel : h\.teslimEngel\)\.length\)/.test(kasaJs), "gönderimde de teslim engeli denetlenir (düğme atlatılamaz)");
}

if (bad) {
  console.log("FAIL " + (n - bad) + "/" + n + " YD19.4 para güveni (web)");
  process.exit(1);
}
console.log("PASS " + n + "/" + n + " YD19.4 para güveni (web)");
