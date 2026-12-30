import { satirKg } from "./ortak.js";
import { satirDaraBekliyorMu } from "./kantar.js";
import { turAmbalaj } from "./cari.js";
// Teslim ve tahsilat, Üreticiler, Cari hesaplar, üretici kartı ve Ayarlar'daki "Kasa ve cari" kartı (T3a).
// Yalnız yeni görünümde; sayfalar yalnız kasa_acik = 1 iken açılır (panel.js kapları kurar, bu dosya çizer).
// İsim, köy, not ve bütün tutarlar bu bilgisayarda fabrika anahtarından türetilen veri anahtarıyla şifrelenir ve
// çözülür (anahtar.js: kayitSifrele / kayitCoz); sunucu okuyamaz. Hesaplar saf cari.js'te; burada DOM, istek ve
// şifreleme var. Veri ekrana yalnız textContent ile yazılır (CSP: satır içi stil ve HTML yok).
import { kayitCoz, kayitSifrele } from "./anahtar.js";
import {
  FILTRELER, ODEME_SEKILLERI, TENEKE_LT, BIDON_LT, BORC_YASI_ESIK_GUN, ambalajHesabi, aracHafizaGuncelle, araclariTemizle, bakiye,
  bakiyeCumlesi, bakiyeHaritasi, bakiyeYaz, borclular, borclulariSuz, ekstre, ekstreSuz, hesapOzeti, islemMetni, kisaTarih, kurusOku,
  odemeSekliYazi, tahsilatKaydi, tamamiOdeme, teslimHareketleri, tersKaydi, tlYaz, tutarYaz, ucretHesabi, ureticiAra,
  ureticiKaydi, ureticiOner, ureticiOzeti, ureticininHareketleri, uzunTarih, varsayilanDagitim, yagDagitimi, yuvarla2,
  YAGLA_ODEME_KAPALI_MESAJ, yaglaOdemeAcikMi,
  kiloDuzeltmeHesabi, kiloDuzeltmeKaydi, kiloDuzeltmeOnayMetni, odemeRozetleri,
  ayniKisininDigerBekleyenleri, bekleyenDigerKayitUyarisi, siraOdemeBilgisi,
  yagIleParaKutulariGizliMi, teslimYagSatirMetni,
  KUSURAT_SEBEP, indirimSebepCoz, kusuratYuvarlamaHesabi, duzHesapHesabi, DUZ_HESAP_SEBEP, yuvarlamaOdemeGuncelle, tahsilatDugmeDurumu,
  aramaAnahtari, ayniAdliUreticiler, okunamayanHaritasi,
} from "./cari.js";
import { makbuzYazdir, a4EkstreYazdir, ekstreFisiYazdir, sonucFisiYazdir } from "./fis.js";
import { cariKasaNesnesi, fazlaTahsilatSorusu, kasaOpu, kasaliTahsilatMi, tersKasaNesnesi } from "./kasaHesap.js";
import { islemKimligi } from "./kuyruk.js";
import { gununBiteni } from "./gunHesap.js";
import { sayiOku as miktarOku } from "./kantar.js";
import { cariOku, cariSakla, itibarenMetni, kuyruktaTeslimVar, kuyruktakiCariSatirlari, paraKuyruga } from "./cevrimdisiPara.js";
import { kantarFisEkBilgi, kantarTeslimOzeti } from "./kantarPanel.js";
import { kabulTeslimOzeti } from "./kabulPanel.js";
import { kapStoguOku, kapStokUyarisi, stokOnbellekTemizle, teslimStokEkle } from "./stok.js";
import { adKutusuBagla } from "./adKutusu.js";
import { api, asitYazi, ayarDoldur, ayarTemizle, depo, dugme, el, kg, kirliAyarVarMi, randiman, randimanHesapla, saat, yagMiktar, yagsizNotu } from "./ortak.js";
import { telAlanlari, telefonAyarBolumu, telefonMaskesi, telefonuKoru, ureticiTelefonKarti } from "./ureticiTelefon.js";

/** Bu dosyanın çizdiği sayfalar (panel-menu.js KOSULLU_SAYFALAR ile aynı). */
export const KASA_SAYFALARI = ["teslim-et", "ureticiler", "cari", "uretici"];
const CARI_SAYFA_LIMIT = 500;
const CARI_EN_COK_SAYFA = 200;

const k = {
  veri: null,
  anahtarDurumu: null,
  yardim: {},
  ureticiler: [],
  hareketler: [],
  yuklendi: false,
  sonSurum: undefined,
  sonTeslimler: null,
  arananlar: new Set(),
  yukleniyor: null,
  ureticilerYuklendi: false,
  ureticilerYukleniyor: null,
  yukHatasi: null,
  onbellek: new Map(),
  sonAnahtar: null,
  // YD19 (Ç3): bakiyenin dayandığı saat ve saklı veriden mi açıldığı.
  cariZamani: 0,
  cariSakli: false,
  kaplar: new Map(),
  ayarKap: null,
  ayarOnay: false,
  sayfa: null,
  kimlik: null,
  t: null,
  kart: null,
  liste: { ara: "", yeniAcik: false, bekleyen: {} },
  cariFiltre: "hepsi",
  tahsilatSecimi: false,
};

// ---------------------------------------------------------------- ortak yardımcılar

function ayar() {
  return (k.veri && k.veri.ayar) || {};
}

/** goc-kasa uygulanmış mı (/gun ayar.kasa_gunu dolu): öyleyse tahsilatlar kasaya aynı işlemde yazılır (T4a). */
export function kasaDefteriVar() {
  return Boolean(ayar().kasa_gunu);
}

let cevrimdisiDepo = null;
function dp() {
  if (!cevrimdisiDepo) {
    cevrimdisiDepo = depo();
  }
  return cevrimdisiDepo;
}

function anahtarIzi() {
  return k.veri && k.veri.ayar ? k.veri.ayar.anahtar_izi || null : null;
}

/** YD19 (Ç3): son /gun saklı veriden mi açıldı (çevrimdışı açılış). */
function cevrimdisiAcik() {
  return Boolean(k.veri && k.veri.cevrimdisi);
}

/** YD19 (Ç3): para kaydı internet yokken cihaz kuyruğuna girebilir mi (saha modu kendi bekleyen-para yolunu kullanır). */
function paraKuyrugaAlinir() {
  return !k.yardim.paraBeklet;
}

function kisaAd() {
  return k.veri ? k.veri.yaghane.kisa_ad : "";
}

function veriAnahtari() {
  const a = k.yardim.anahtarlar ? k.yardim.anahtarlar() : null;
  return a && a.veri ? a.veri : null;
}

/** Kasa sayfaları çalışabilir mi: kasa açık, anahtar var ve oturum kantar cihazı değil (kantar /cari'de 403 alır). */
export function kasaHazirMi(veri, anahtarDurumu, veriAnahtar) {
  if (veri && veri.destek !== true && veri.cihaz && veri.cihaz.rol === "kantar") {
    return false;
  }
  const a = (veri && veri.ayar) || {};
  return Boolean(a.kasa_acik) && anahtarDurumu === "tamam" && Boolean(veriAnahtar);
}

/**
 * Üretici listesi / plaka hafızası çalışabilir mi: kasa, kantar ya da kabul akışı açık ve fabrika anahtarı var.
 * YD12.1 (E2): kabul kapalıyken ofis/patron davranışı birebir korunur (yalnız kasa_acik || kantar_acik).
 */
export function ureticiHazirMi(veri, anahtarDurumu, veriAnahtar) {
  const a = (veri && veri.ayar) || {};
  const kabulAcik = Boolean(a.kabul && a.kabul.acik);
  return Boolean(a.kasa_acik || a.kantar_acik || kabulAcik) && anahtarDurumu === "tamam" && Boolean(veriAnahtar);
}

function kasaHazir() {
  return kasaHazirMi(k.veri, k.anahtarDurumu, veriAnahtari());
}

function ureticiHazir() {
  return ureticiHazirMi(k.veri, k.anahtarDurumu, veriAnahtari());
}

function mesaj(metin, tur, ek) {
  if (k.yardim.mesaj) {
    k.yardim.mesaj(metin, tur, ek);
  }
}

/** Panel başlığı ve üst satır (ekmek kırıntısı). ust: düğüm ya da metin dizisi. */
function baslik(ad, ust) {
  if (k.yardim.baslik) {
    k.yardim.baslik(ad, ust || null);
  }
}

function baglanti(href, metin, sinif) {
  const a = el("a", sinif || null, metin);
  a.href = href;
  return a;
}

function etiketliGiris(etiketMetni, id, deger, ek) {
  const kutu = el("div", "panel-kasa-alan");
  const l = el("label", null, etiketMetni);
  l.htmlFor = id;
  const g = el("input");
  g.id = id;
  g.autocomplete = "off";
  g.value = deger === undefined || deger === null ? "" : String(deger);
  if (ek && ek.mod) {
    g.inputMode = ek.mod;
  }
  if (ek && ek.yer) {
    g.placeholder = ek.yer;
  }
  if (ek && ek.uzunluk) {
    g.maxLength = ek.uzunluk;
  }
  kutu.append(l, g);
  return { kutu, giris: g };
}

function kartBolum(baslikMetni, sinif) {
  const s = el("section", "kart panel-kasa-kart" + (sinif ? " " + sinif : ""));
  const h = el("h3", "panel-kasa-baslik", baslikMetni);
  s.append(h);
  return s;
}

function litreYaz(n) {
  return Number(n || 0).toLocaleString("tr-TR", { maximumFractionDigits: 2 }) + " lt";
}

export function sayiOku(metin) {
  return miktarOku(metin) ?? 0;
}

/** TL kutusuna yazılacak metin: 300000 → "3.000", 0 → "0". */
function tlKutusu(kurus) {
  return tutarYaz(kurus).replace("−", "-");
}

function borcluSinifi(kurus) {
  if (kurus > 0) {
    return "panel-kasa-b";
  }
  return kurus < 0 ? "panel-kasa-a" : "";
}

// ---------------------------------------------------------------- veri: yükle ve çöz

async function coz(tablo, r) {
  const iz = tablo + "|" + r.op_id + "|" + r.veri_sifreli;
  if (k.onbellek.has(iz)) {
    return k.onbellek.get(iz);
  }
  const nesne = await kayitCoz(veriAnahtari(), kisaAd(), tablo, r.op_id, r.veri_sifreli);
  k.onbellek.set(iz, nesne);
  return nesne;
}

async function ureticiCoz(r) {
  const n = await coz("uretici", r);
  const temel = { id: r.id, op_id: r.op_id, olusturma: r.olusturma };
  if (!n) {
    return { ...temel, ad: "İsim bu cihazda açılamıyor", koy: "", not: "", araclar: [], cozulemedi: true };
  }
  return {
    ...temel,
    ad: String(n.ad || ""),
    koy: String(n.koy || ""),
    not: String(n.not || ""),
    araclar: araclariTemizle(n.araclar),
    ...telAlanlari(n),
  };
}

async function hareketCoz(r) {
  const n = await coz("cari_hareket", r);
  const meta = {
    id: r.id,
    uretici_id: r.uretici_id,
    sira_id: r.sira_id,
    zaman: r.zaman,
    ters_id: r.ters_id,
    silindi: r.silindi,
    op_id: r.op_id,
    kullanici_adi: r.kullanici_adi,
  };
  return n ? { ...n, ...meta } : { ...meta, cozulemedi: true };
}

/** YD19 (Ç3): saklı (şifreli) cari ile ekranları doldurur; yoksa false. Bakiye "HH:MM itibarıyla" yazılır. */
async function sakliCariYukle() {
  const s = cariOku(dp(), { kisaAd: kisaAd(), iz: anahtarIzi() });
  if (!s) {
    return false;
  }
  k.cariZamani = s.zaman;
  k.cariSakli = true;
  await cariUygula(s.ureticiler, s.hareketler);
  return true;
}

async function cariUygula(ureticiHam, hareketHam) {
  const bekleyen = kuyruktakiCariSatirlari(dp()).filter((x) => !hareketHam.some((h) => h.op_id === x.op_id));
  k.ureticiler = await Promise.all(ureticiHam.map(ureticiCoz));
  k.hareketler = await Promise.all([...hareketHam, ...bekleyen].map(async (r) => ({ ...(await hareketCoz(r)), ...(r.bekliyor ? { bekliyor: true } : {}) })));
  k.yuklendi = true;
  k.ureticilerYuklendi = true;
  k.yukHatasi = null;
  if (k.yardim.rozet) {
    k.yardim.rozet();
  }
  if (k.yardim.ureticilerHazir) {
    k.yardim.ureticilerHazir(k.ureticiler);
  }
  if (k.yardim.listeCiz) {
    k.yardim.listeCiz();
  }
  if (k.yardim.cariGuncellendi) {
    k.yardim.cariGuncellendi();
  }
}

async function cariCek() {
  const u = await api("/api/yaghane/uretici").catch(() => null);
  if (!u && (await sakliCariYukle())) {
    return true;
  }
  if (!u || u.status !== 200) {
    k.yukHatasi = (u && u.body && u.body.mesaj) || "Cari kayıtları yüklenemedi; internet bağlantısını denetle.";
    return false;
  }
  const satirlar = [];
  let sonra = 0;
  for (let i = 0; i < CARI_EN_COK_SAYFA; i++) {
    const r = await api("/api/yaghane/cari?sonra=" + sonra + "&limit=" + CARI_SAYFA_LIMIT).catch(() => null);
    if (!r && (await sakliCariYukle())) {
      return true;
    }
    if (!r || r.status !== 200) {
      k.yukHatasi = (r && r.body && r.body.mesaj) || "Cari kayıtları yüklenemedi; internet bağlantısını denetle.";
      return false;
    }
    satirlar.push(...r.body.hareketler);
    if (!r.body.devam || r.body.hareketler.length === 0) {
      break;
    }
    sonra = r.body.hareketler[r.body.hareketler.length - 1].id;
  }
  k.cariZamani = Date.now();
  k.cariSakli = false;
  // YD17 (M3): sıra listesindeki ödeme rozetleri çözülmüş cari satırlarından hesaplanır; yüklenince liste yeniden çizilir.
  await cariUygula(u.body.ureticiler, satirlar);
  // YD19 (Ç3): şifreli satırlar 7 gün saklanır (çevrimdışı açılışta tahsilat ve bakiye için). Ekran önce çizilir,
  // saklama sonra yapılır: internet varken teslim ekranının açılışı bu yazma yüzünden gecikmez.
  cariSakla(dp(), { kisaAd: kisaAd(), iz: anahtarIzi(), ureticiler: u.body.ureticiler, hareketler: satirlar });
  return true;
}

async function yalnizUreticilerCek() {
  const u = await api("/api/yaghane/uretici").catch(() => null);
  if (!u) {
    // YD19 (Ç3): çevrimdışı açılışta üretici adları saklı şifreli listeden (kantar plaka hafızası, yeni müşteri seçimi).
    const s = cariOku(dp(), { kisaAd: kisaAd(), iz: anahtarIzi() });
    if (!s) {
      return false;
    }
    k.ureticiler = await Promise.all(s.ureticiler.map(ureticiCoz));
    k.ureticilerYuklendi = true;
    if (k.yardim.ureticilerHazir) {
      k.yardim.ureticilerHazir(k.ureticiler);
    }
    return true;
  }
  if (!u || u.status !== 200) {
    return false;
  }
  k.ureticiler = await Promise.all(u.body.ureticiler.map(ureticiCoz));
  k.ureticilerYuklendi = true;
  if (k.yardim.ureticilerHazir) {
    k.yardim.ureticilerHazir(k.ureticiler);
  }
  return true;
}

/**
 * Kasa açıkken cariyle birlikte, yalnız kantar açıkken (kasa_acik=0) hafif /api/yaghane/uretici çağrısıyla
 * üreticileri ve şifreli araç (plaka/dara) hafızasını yükler.
 */
export function ureticilerYukle() {
  if (kasaHazir()) {
    return cariYukle();
  }
  if (!ureticiHazir()) {
    return Promise.resolve(false);
  }
  if (!k.ureticilerYukleniyor) {
    k.ureticilerYukleniyor = yalnizUreticilerCek().finally(() => {
      k.ureticilerYukleniyor = null;
    });
  }
  return k.ureticilerYukleniyor;
}

/** Rapor için yalnız çözülmüş kartları kullan, hazır cari listesini tekrar indirme. */
export async function raporKoyleri() {
  if (!k.ureticilerYuklendi && !await ureticilerYukle()) {
    return new Map();
  }
  return new Map(k.ureticiler.map(u => [Number(u.id), u.koy]));
}

/** Bellekte çözülmüş üretici listesi (kantar plaka hafızası için). */
export function ureticiListesiAl() {
  return k.ureticiler.slice();
}

/** YD17.1 (K8a): Gün sonu kartları için bellekte çözülmüş cari hareketleri (salt okunur kopya; yüklenmediyse null). */
export function cariV6Hareketleri() {
  return k.yuklendi ? k.hareketler.slice() : null;
}

/**
 * YD19.4 (B4): cari önbelleğinin durumu (salt okunur). "hazir" | "yukleniyor" | "hata" | "kapali" (kasa kapalı ya da
 * anahtar yok: hesaplar cari olmadan bugünkü gibi yapılır). Veri gelmeden tutar yazılmasın diye.
 */
export function cariV6Durumu() {
  if (k.yuklendi) {
    return "hazir";
  }
  if (!kasaHazir()) {
    return "kapali";
  }
  return k.yukHatasi ? "hata" : "yukleniyor";
}

export function koyKaydiAcik() {
  return kasaHazir() && !k.cariSakli && !cevrimdisiAcik() && globalThis.navigator?.onLine !== false;
}

/** Aynı isimli sıraların köyleri yalnız çözülmüş kartlardan gelir. */
export function siraKoyleri(sira, adlar, ortakAdlar) {
  const sayilar = new Map();
  const koyler = new Map();
  const adlarTemiz = adlar.map(aramaAnahtari);
  for (const ad of adlarTemiz) {
    sayilar.set(ad, (sayilar.get(ad) || 0) + 1);
    if (ad && sayilar.get(ad) === 2) {
      ortakAdlar?.add(ad);
    }
  }
  if (!kasaHazir()) {
    return koyler;
  }
  const kartlar = new Map(k.ureticiler.map(u => [Number(u.id), u]));
  const baglar = new Map();
  for (const h of k.hareketler) {
    if (h.sira_id && !h.silindi && !baglar.has(h.sira_id)) {
      baglar.set(h.sira_id, h.uretici_id);
    }
  }
  sira.forEach((s, i) => {
    const ad = adlarTemiz[i];
    if (ad && sayilar.get(ad) > 1) {
      const u = kartlar.get(Number(s.uretici_id || baglar.get(s.id)));
      if (u?.koy && !u.cozulemedi) {
        koyler.set(s.id, u.koy);
      }
    }
  });
  return koyler;
}

/** Kantar ekranından hızlı yeni üretici ekler (isteğe bağlı ilk araç/dara ile). */
export async function ureticiHizliEkle(ad, koy, araclar, bekleyen) {
  if (!ureticiHazir()) {
    return { hata: "Üretici kaydı için fabrika anahtarı ve kasa/kantar ayarı gerekli." };
  }
  const kayit = ureticiKaydi(ad, koy, "", araclar);
  if (kayit.hata) {
    return { hata: kayit.hata };
  }
  const kutu = bekleyen || {};
  const op = kutu.op || islemKimligi();
  kutu.op = op;
  const veriSifreli = await kayitSifrele(veriAnahtari(), kisaAd(), "uretici", op, kayit.nesne);
  const r = await api("/api/yaghane/uretici", "POST", { op_id: op, veri_sifreli: veriSifreli }).catch(() => null);
  if (!r || (r.status !== 201 && r.status !== 200)) {
    return { hata: (r && r.body && r.body.mesaj) || "İnternet yok; üretici eklenmedi." };
  }
  kutu.op = null;
  await ureticilerYukle();
  return { id: r.body.uretici.id, uretici: ureticiBul(r.body.uretici.id) };
}

/**
 * Üreticinin şifreli araclar[] listesine plakayı ve son darayı birleştirerek kaydeder.
 * Eşzamanlı başka bilgisayardaki yazımı ezmemek için önce güncel /uretici listesini okur; hata fırlatmaz.
 */
export async function ureticiPlakaGuncelle(ureticiId, plaka, daraKg, zaman) {
  if (!ureticiHazir() || !ureticiId || !plaka) {
    return { atlandi: true };
  }
  try {
    const liste = await api("/api/yaghane/uretici").catch(() => null);
    if (!liste || liste.status !== 200) {
      return { hata: "Üretici listesi alınamadı." };
    }
    const ham = (liste.body.ureticiler || []).find((x) => Number(x.id) === Number(ureticiId));
    if (!ham) {
      return { hata: "Üretici bulunamadı." };
    }
    const u = await ureticiCoz(ham);
    if (u.cozulemedi) {
      return { hata: "Üretici kaydı bu anahtarla okunamadı." };
    }
    const yeniAraclar = aracHafizaGuncelle(u.araclar, plaka, daraKg, zaman);
    const kayit = ureticiKaydi(u.ad, u.koy, u.not, yeniAraclar);
    telefonuKoru(kayit, u);
    if (kayit.hata) {
      return { hata: kayit.hata };
    }
    const veriSifreli = await kayitSifrele(veriAnahtari(), kisaAd(), "uretici", u.op_id, kayit.nesne);
    const r = await api("/api/yaghane/uretici/" + u.id, "PUT", { veri_sifreli: veriSifreli }).catch(() => null);
    if (!r || r.status !== 200) {
      return { hata: (r && r.body && r.body.mesaj) || "Plaka hafızası kaydedilemedi." };
    }
    k.ureticiler = await Promise.all(
      liste.body.ureticiler.map((x) => (Number(x.id) === Number(u.id) ? ureticiCoz(r.body.uretici) : ureticiCoz(x)))
    );
    k.ureticilerYuklendi = true;
    if (k.yardim.ureticilerHazir) {
      k.yardim.ureticilerHazir(k.ureticiler);
    }
    return { ok: true, araclar: yeniAraclar };
  } catch {
    return { hata: "Plaka hafızası güncellenemedi." };
  }
}

/** Üreticileri ve bütün cari hareketleri çeker ve bu bilgisayarda çözer (aynı anda tek istek dizisi). */
export function cariYukle() {
  if (!kasaHazir()) {
    return Promise.resolve(false);
  }
  if (!k.yukleniyor) {
    k.yukleniyor = cariCek().finally(() => {
      k.yukleniyor = null;
    });
  }
  return k.yukleniyor;
}

/**
 * YD41: başka ekranda yazılan cari. Yalnız son bilinen kimlikten sonrası istenir (çoğu kez boş cevap); teslim geri
 * alındıysa satırlar silinmiş sayılacağından liste baştan okunur. Açık form silinmez.
 */
async function cariTazele(bastan) {
  if (!kasaHazir() || !k.yuklendi || k.yukleniyor || k.cariSakli || (k.t && k.t.gonderiliyor)) {
    return;
  }
  if (bastan) {
    await cariYukle();
  } else {
    const son = k.hareketler.reduce((n, h) => (h.bekliyor ? n : Math.max(n, Number(h.id) || 0)), 0);
    const r = await api("/api/yaghane/cari?sonra=" + son + "&limit=" + CARI_SAYFA_LIMIT).catch(() => null);
    if (!r || r.status !== 200 || !Array.isArray(r.body.hareketler) || k.yukleniyor) {
      return;
    }
    const yeni = r.body.hareketler.filter((h) => !k.hareketler.some((x) => !x.bekliyor && x.id === h.id));
    if (!yeni.length) {
      return;
    }
    if (r.body.devam || yeni.some((h) => !ureticiBul(h.uretici_id))) {
      await cariYukle();
    } else {
      const acik = await Promise.all(yeni.map(hareketCoz));
      const oplar = new Set(yeni.map((h) => h.op_id));
      k.hareketler = [...k.hareketler.filter((h) => !oplar.has(h.op_id)), ...acik];
      for (const ad of ["rozet", "listeCiz", "cariGuncellendi"]) {
        if (k.yardim[ad]) {
          k.yardim[ad]();
        }
      }
    }
  }
  const kap = k.kaplar.get(k.sayfa);
  const odak = document.activeElement;
  const yaziyor = Boolean(kap && odak && kap.contains(odak) && ["INPUT", "SELECT", "TEXTAREA"].includes(odak.tagName));
  const dolu = Boolean(kap) && [...kap.querySelectorAll("form input, form textarea")].some((g) => !["checkbox", "radio", "date"].includes(g.type) && String(g.value || "").trim() !== "");
  if (kap && KASA_SAYFALARI.includes(k.sayfa) && k.sayfa !== "teslim-et" && !k.kart && !yaziyor && !dolu) {
    sayfaCiz(k.sayfa, k.kimlik);
  }
}

/** /gun cevabında sürüm değişti mi; değiştiyse cari arkada tazelenir. */
function cariSurumBak(veri) {
  const surum = veri ? veri.veri_surum : undefined;
  if (surum === undefined || !Array.isArray(veri.sira)) {
    return;
  }
  const teslimler = new Map(veri.sira.map((s) => [s.id, Boolean(s.teslim)]));
  const once = k.sonTeslimler;
  const degisti = k.sonSurum !== undefined && k.sonSurum !== surum;
  k.sonSurum = surum;
  k.sonTeslimler = teslimler;
  if (degisti) {
    // Kantarın yeni açtığı müşteri burada tanınmıyorsa liste bir kez baştan okunur.
    const yabanci = k.yuklendi ? veri.sira.filter((s) => s.uretici_id && !k.arananlar.has(s.uretici_id) && !ureticiBul(s.uretici_id)) : [];
    yabanci.forEach((s) => k.arananlar.add(s.uretici_id));
    void cariTazele(yabanci.length > 0 || Boolean(once) && [...once].some(([id, t]) => t && teslimler.get(id) === false));
  }
}

/** Teslim geri alındığında cari önbelleğini sıfırlar ve güncel hareketleri yeniden çeker. */
export function cariOnbellekTemizle() {
  k.yuklendi = false;
  k.onbellek.clear();
  if (!kasaHazir()) {
    return Promise.resolve(false);
  }
  return cariYukle().then((ok) => {
    if (ok && KASA_SAYFALARI.includes(k.sayfa)) {
      kasaSayfa(k.sayfa, k.kimlik);
    }
    return ok;
  });
}

/** Cari hesaplar rozeti: bakiyesi borçlu üretici sayısı (yüklenmediyse 0). */
export function kasaBorcluSayisi() {
  if (!k.yuklendi) {
    return 0;
  }
  return borclular(k.ureticiler, k.hareketler).liste.length;
}

/**
 * YD19.2: Gösterge "Toplam veresiye" satırı — Veresiye defteri sayfasının (cariCiz) AYNI hesabı: borclular().toplam,
 * borçlu kişi sayısı ve bakiye().eksik (okunamayan kayıt). Salt okunur: istek atmaz. Yüklenmediyse null.
 */
export function kasaVeresiyeOzeti() {
  if (!k.yuklendi) {
    return null;
  }
  const b = borclular(k.ureticiler, k.hareketler);
  return { toplamKurus: b.toplam, kisi: b.liste.length, okunamayan: bakiye(k.hareketler).eksik };
}

/**
 * YD17 (M1): kilo düzeltmesinden önce sıranın cari durumu. Cari bu bilgisayarda yüklenemiyorsa (kasa kapalı, anahtar
 * yok, eski görünüm) { durum: "bilinmiyor" } döner; sunucu cari satırı varsa 409 CARI_DUZELTME_GEREKLI ile korur.
 * Dönen: { durum: "yok" } | { durum: "var", ureticiId, hareketler } | { durum: "bilinmiyor" }.
 */
export async function kiloDuzeltmeCarisi(siraId) {
  if (!kasaHazir()) {
    return { durum: "bilinmiyor" };
  }
  if (!k.yuklendi) {
    const ok = await cariYukle();
    if (!ok) {
      return { durum: "bilinmiyor" };
    }
  }
  const hs = siraHareketleri(siraId);
  if (!hs.length) {
    return { durum: "yok" };
  }
  return { durum: "var", ureticiId: Number(hs[0].uretici_id), hareketler: hs };
}

/**
 * YD17 (M1): /duzelt gövdesine eklenecek şifreli cari düzeltme satırı. g: { siraId, siraNo, eskiKg, yeniKg, sebep,
 * opId, ureticiId, hareketler }. Dönen: { cari: {op_id, uretici_id, veri_sifreli}, hesap, onay } ya da { hata }.
 */
export async function kiloDuzeltmeSatiri(g) {
  const anahtar = veriAnahtari();
  if (!anahtar) {
    return { hata: "Bu bilgisayarda fabrika anahtarı yok; ödemeli kaydın kilosu düzeltilemez." };
  }
  const hesap = kiloDuzeltmeHesabi(g.hareketler, g.eskiKg, g.yeniKg);
  if (hesap.hata) {
    return { hata: hesap.hata };
  }
  const nesne = kiloDuzeltmeKaydi({ siraNo: g.siraNo, eskiKg: g.eskiKg, yeniKg: g.yeniKg, farkKurus: hesap.farkKurus, sebep: g.sebep });
  const veriSifreli = await kayitSifrele(anahtar, kisaAd(), "cari_hareket", g.opId, nesne);
  return {
    cari: { op_id: g.opId, uretici_id: g.ureticiId, veri_sifreli: veriSifreli },
    hesap,
    onay: kiloDuzeltmeOnayMetni(hesap),
  };
}

/** Kasa defteri (T4a) için: üreticinin bu bilgisayarda çözülmüş adı (yoksa null). */
export function ureticiAdi(id, ortakAdlar) {
  const u = ureticiBul(id);
  if (!u || u.cozulemedi) {
    return null;
  }
  if (u.koy && ortakAdlar?.has(aramaAnahtari(u.ad))) {
    return u.ad + " (" + u.koy + ")";
  }
  return u.ad;
}

/**
 * YD19.6: teslim edilmemiş sıraya bağlı üreticinin adı (sıradaki üretici, yoksa ilk cari satırının üreticisi; teslim
 * ekranıyla aynı kaynak). Yalnız bu bilgisayarda çözülmüş listeden okunur; bağlantı yoksa ya da teslim edildiyse "".
 */
export function siraUreticiAdi(s) {
  if (!s || s.teslim || s.durum === "iptal") {
    return "";
  }
  const kayitli = s.uretici_id ? null : siraHareketleri(s.id)[0];
  const id = s.uretici_id || (kayitli ? kayitli.uretici_id : null);
  return id ? ureticiAdi(id) || "" : "";
}

/**
 * Üst şeritteki "₺ Tahsilat al" (T4a): Üreticiler sayfası "tahsilat için seç" kipinde açılır; seçilen üreticinin
 * kartında tahsilat formu açık gelir.
 */
export function tahsilatIcinSec() {
  k.tahsilatSecimi = true;
  k.liste.ara = "";
  k.liste.yeniAcik = false;
  if (window.location.hash === "#ureticiler") {
    kasaSayfa("ureticiler", null);
    return;
  }
  window.location.hash = "#ureticiler";
}

function ureticiBul(id) {
  return k.ureticiler.find((u) => Number(u.id) === Number(id)) || null;
}

function ureticiBakiyesi(id) {
  return bakiye(ureticininHareketleri(k.hareketler, id)).kurus;
}

/** Listelerde borç: okunamayan kaydı olan kişide rakam yerine "Bilinmiyor" (0 yazmak yanıltır). */
function borcHucresi(kurus, okunamayan) {
  if (okunamayan) {
    return el("td", "panel-kasa-bilinmiyor panel-kasa-bakiye", "Bilinmiyor");
  }
  return el("td", (borcluSinifi(kurus) ? borcluSinifi(kurus) + " " : "") + "panel-kasa-bakiye", bakiyeYaz(kurus));
}

function okunamayanUyarisi(sayi, ekMetin) {
  return el("p", "uyari", sayi + " kayıt bu bilgisayarda açılmıyor. " + ekMetin + " Kayıtlar silinmedi, başka bir fabrika anahtarıyla yazılmış; patrona haber ver.");
}

/**
 * YD32: aynı adla ikinci kart sorusu. Aynı adlı kart yoksa ya da kullanıcı "Yine de" dediyse true. Yoksa forma
 * uyarı, var olan kartların düğmeleri ve "Yine de yeni kart aç" konur (false). Ad değişince soru kalkar.
 */
export function ayniAdSorusu(form, kaydet, ad, sec, koyGiris) {
  const eski = form.querySelector("[data-ayni-ad]");
  const koy = aramaAnahtari(koyGiris?.value || "");
  const anahtar = JSON.stringify([aramaAnahtari(ad), koy]);
  const kaldir = (kutu) => {
    kaydet.textContent = kutu.dataset.dugmeAdi;
    kaydet.classList.add("ana");
    kutu.remove();
  };
  if (eski && eski.dataset.ayniAd === anahtar) {
    if (Date.now() - Number(eski.dataset.zaman) < 700) {
      return false;
    }
    kaldir(eski);
    return true;
  }
  if (eski) {
    kaldir(eski);
  }
  const ayni = ayniAdliUreticiler(k.ureticiler, ad);
  if (!ayni.length) {
    return true;
  }
  const okunamayan = okunamayanHaritasi(k.hareketler);
  const kutu = el("div", "uyari panel-ayni-ad");
  kutu.setAttribute("role", "alert");
  kutu.dataset.ayniAd = anahtar;
  kutu.dataset.zaman = String(Date.now());
  kutu.dataset.dugmeAdi = kaydet.textContent;
  kutu.append(el("p", null, "Bu adla kart zaten var. İkinci kart açarsan borcu ikiye bölünür."));
  const farkli = (u) => Boolean(koy && aramaAnahtari(u.koy) && koy !== aramaAnahtari(u.koy));
  for (const u of ayni) {
    const borc = okunamayan.get(Number(u.id)) ? "borcu bilinmiyor" : bakiyeCumlesi(ureticiBakiyesi(u.id));
    const b = dugme("Bu kartı kullan: " + u.ad + (u.koy ? " · " + u.koy : "") + " · " + borc, farkli(u) ? "" : "ana", () => sec(u));
    b.dataset.varOlan = String(u.id);
    kutu.append(b);
  }
  kaydet.before(kutu);
  kaydet.textContent = "Başka kişi, yeni kart aç";
  kaydet.classList.toggle("ana", ayni.every(farkli));
  form.addEventListener("input", (olay) => {
    if (kutu.parentNode) {
      kaldir(kutu);
      if (olay.target === koyGiris) {
        ayniAdSorusu(form, kaydet, ad, sec, koyGiris);
      }
    }
  }, { once: true });
  return false;
}

/** Yeni üretici: şifreli kayıt, op_id tekrarında aynı satır (bekleyenOp yeniden denemede aynı kalır). */
async function ureticiEkle(ad, koy, bekleyen) {
  const kayit = ureticiKaydi(ad, koy, "");
  if (kayit.hata) {
    return { hata: kayit.hata };
  }
  // Yarıda kalan denemenin kimliği yalnız aynı ad ve köyle yeniden kullanılır; ad değişirse eski kart dönmesin.
  const iz = JSON.stringify([kayit.nesne.ad, kayit.nesne.koy || ""]);
  const op = bekleyen.op && (!bekleyen.iz || bekleyen.iz === iz) ? bekleyen.op : islemKimligi();
  bekleyen.op = op;
  bekleyen.iz = iz;
  const veriSifreli = await kayitSifrele(veriAnahtari(), kisaAd(), "uretici", op, kayit.nesne);
  const r = await api("/api/yaghane/uretici", "POST", { op_id: op, veri_sifreli: veriSifreli }).catch(() => null);
  if (!r || (r.status !== 201 && r.status !== 200)) {
    return { hata: (r && r.body && r.body.mesaj) || "Bağlantıyı kontrol edip yeniden deneyin." };
  }
  await cariYukle();
  bekleyen.op = null;
  return { id: r.body.uretici.id };
}

/**
 * Bir cari satırı yaz (tahsilat, yalnız kaydet, düzeltme). ek: { sira_id, ters_id, uygulanan_kg_ucret }.
 * Kasa defteri varsa (T4a) düz "tahsilat" işareti ve gerekiyorsa şifreli kasa satırı aynı istekte gider: ödemeli
 * tahsilatın kasa satırı kendiliğinden; ters kaydın karşı satırı kasaNesne ile. Kasa op_id'si cari op_id'sinden
 * türer: yeniden denemede aynı kayıt.
 */
async function cariYaz(ureticiId, op, nesne, ek, kasaNesne, kaynakYazi) {
  const veriSifreli = await kayitSifrele(veriAnahtari(), kisaAd(), "cari_hareket", op, nesne);
  const govde = { op_id: op, uretici_id: ureticiId, veri_sifreli: veriSifreli, ...(ek || {}) };
  if (kasaDefteriVar()) {
    const ters = Boolean(ek && ek.ters_id);
    govde.tahsilat = !ters && kasaliTahsilatMi(nesne);
    const kn = kasaNesne || (govde.tahsilat ? cariKasaNesnesi(nesne, kaynakYazi) : null);
    if (kn) {
      const kOp = kasaOpu(op);
      govde.kasa = { op_id: kOp, veri_sifreli: await kayitSifrele(veriAnahtari(), kisaAd(), "kasa_hareket", kOp, kn) };
    }
  }
  const r = await api("/api/yaghane/cari", "POST", govde).catch(() => null);
  if (!r && paraKuyrugaAlinir()) {
    // YD19 (Ç3, T4): düzeltme (ters kayıt) çevrimdışı yapılmaz; tahsilat ve "yalnız kaydet" kuyruğa girer.
    if (ek && ek.ters_id) {
      return { hata: "Düzeltme internet varken yapılır. İnternet gelince yeniden dene.", kod: "B-104" };
    }
    paraKuyruga(dp(), k.veri, { tur: "para", yol: "/api/yaghane/cari", govde, ozet: (kaynakYazi === "yalnız kaydet" ? "Cari kaydı" : "Tahsilat") + " · üretici no " + ureticiId + (ek && ek.sira_id ? " · sıra " + ek.sira_id : "") });
    await cariKuyrukYansit();
    return { kuyrukta: true };
  }
  if (!r || (r.status !== 201 && r.status !== 200)) {
    return { hata: (r && r.body && r.body.mesaj) || "İnternet yok; kayıt yazılmadı. Yeniden dene (aynı kayıt iki kez yazılmaz)." };
  }
  return { hareket: r.body.hareket };
}

/** YD19 (Ç3): kuyruğa giren cari satırları bellekteki listeye ("gönderilmedi" işaretiyle) eklenir; bakiye günceldir. */
async function cariKuyrukYansit() {
  const eklenecek = kuyruktakiCariSatirlari(dp()).filter((x) => !k.hareketler.some((h) => h.op_id === x.op_id));
  for (const r of eklenecek) {
    k.hareketler.push({ ...(await hareketCoz(r)), bekliyor: true });
  }
  if (k.yardim.rozet) {
    k.yardim.rozet();
  }
  if (k.yardim.cariGuncellendi) {
    k.yardim.cariGuncellendi();
  }
}

/** YD19 (Ç3): bakiyenin dayandığı saat (çevrimdışı açılışta saklı veri saati). İnternet varken boş. */
export function cariItibaren() {
  return k.cariSakli && k.cariZamani ? itibarenMetni(k.cariZamani) : "";
}

// ---------------------------------------------------------------- panel bağlantısı

/** panel.js'in kurduğu sayfa kabı (bir kez). */
export function kasaKabi(sayfa) {
  const kap = el("div", "panel-kasa");
  kap.dataset.kasa = sayfa;
  k.kaplar.set(sayfa, kap);
  return kap;
}

/** Ayarlar sayfasına eklenen "Kasa ve cari (deneme)" kartı (bir kez). */
export function kasaAyarKabi() {
  const kap = el("section", "kart panel-kasa-ayar");
  kap.id = "kasa-ayar-kart";
  kap.setAttribute("aria-labelledby", "kasa-ayar-baslik");
  k.ayarKap = kap;
  ayarKartiCiz();
  return kap;
}

/** ofis.js'teki mevcut işlemler (panel.js aracılığıyla) ve panelin başlık / rozet / mesaj yardımcıları. */
export function kasaYardimi(yardim) {
  k.yardim = yardim || {};
}

/** Her /gun yüklemesinden sonra (ek istek yok; cari yalnız ilk kez ya da anahtar değişince çekilir). */
export function kasaVerisi(veri, anahtarDurumu) {
  const onceHazir = kasaHazir();
  k.veri = veri || null;
  k.anahtarDurumu = anahtarDurumu || null;
  const anahtar = veriAnahtari();
  if (anahtar !== k.sonAnahtar) {
    k.sonAnahtar = anahtar;
    k.onbellek.clear();
    k.yuklendi = false;
    k.ureticilerYuklendi = false;
  }
  ayarKartiCiz();
  if (!kasaHazir()) {
    k.yuklendi = false;
    k.hareketler = [];
    if (!ureticiHazir()) {
      k.ureticilerYuklendi = false;
      k.ureticiler = [];
    }
  }
  const hazir = kasaHazir();
  if (hazir && !k.yuklendi && !k.yukleniyor) {
    cariYukle().then(() => {
      if (k.sayfa && KASA_SAYFALARI.includes(k.sayfa) && k.sayfa !== "teslim-et") {
        sayfaCiz(k.sayfa, k.kimlik);
      }
    });
  } else if (!hazir && ureticiHazir() && !k.ureticilerYuklendi && !k.ureticilerYukleniyor) {
    ureticilerYukle();
  }
  if (onceHazir !== hazir && k.sayfa && KASA_SAYFALARI.includes(k.sayfa)) {
    kasaSayfa(k.sayfa, k.kimlik);
  }
  cariSurumBak(veri);
}

/** panel.js her sayfa değişiminde çağırır. Kasa sayfası değilse yalnız hatırlar. */
export async function kasaSayfa(sayfa, kimlik) {
  const onceki = k.sayfa + "|" + k.kimlik;
  k.sayfa = sayfa;
  k.kimlik = kimlik === undefined ? null : kimlik;
  if (sayfa !== "ureticiler" && sayfa !== "uretici") {
    k.tahsilatSecimi = false;
  }
  if (onceki !== sayfa + "|" + k.kimlik) {
    k.kart = null;
    if (!(sayfa === "teslim-et" && k.t && k.t.siraId === k.kimlik)) {
      k.t = null;
    }
  }
  const kap = k.kaplar.get(sayfa);
  if (!kap) {
    if (sayfa === "gunsonu" && kasaHazir() && !k.yuklendi) {
      void cariYukle();
    }
    return;
  }
  if (!kasaHazir()) {
    kilitCiz(kap);
    return;
  }
  const yeniTeslim = sayfa === "teslim-et" && onceki !== sayfa + "|" + k.kimlik;
  const yeniKart = sayfa === "uretici" && onceki !== sayfa + "|" + k.kimlik;
  if (!k.yuklendi || sayfa !== "teslim-et" || yeniTeslim) {
    if (!k.yuklendi) {
      bekleCiz(kap, "Cari kayıtları bu bilgisayarda çözülüyor…");
    } else if (yeniTeslim) {
      // Gizli kapta bir önceki müşterinin teslim formu durur; cari yüklenirken o form yeni müşteri için bir an
      // görünmesin ve ona yazılmasın (yazılan, yeni form çizilince silinirdi).
      baslik("Teslim ve tahsilat", null);
      bekleCiz(kap, "Teslim ekranı hazırlanıyor…");
    } else if (yeniKart) {
      // YD35: önceki müşterinin borcu ve Tahsilat düğmesi yeni müşterinin sayfasında bir an bile durmasın.
      baslik("Üretici", null);
      bekleCiz(kap, "Müşteri kartı açılıyor…");
    }
    await cariYukle();
    if (k.sayfa !== sayfa || k.kimlik !== (kimlik === undefined ? null : kimlik)) {
      return;
    }
  }
  if (!k.yuklendi) {
    hataCiz(kap, k.yukHatasi || "Cari kayıtları yüklenemedi.", () => kasaSayfa(sayfa, kimlik));
    return;
  }
  sayfaCiz(sayfa, k.kimlik);
}

function sayfaCiz(sayfa, kimlik) {
  const kap = k.kaplar.get(sayfa);
  if (!kap || !kasaHazir()) {
    return;
  }
  if (sayfa === "teslim-et") {
    teslimCiz(kap, kimlik);
    return;
  }
  if (sayfa === "ureticiler") {
    ureticilerCiz(kap);
    return;
  }
  if (sayfa === "cari") {
    cariCiz(kap);
    return;
  }
  ureticiKartCiz(kap, kimlik);
}

function kilitCiz(kap) {
  kap.textContent = "";
  const kart = el("section", "kart panel-kasa-kilit");
  kart.setAttribute("role", "status");
  if (!k.veri) {
    kart.append(el("p", "not", "Yükleniyor…"));
  } else if (!ayar().kasa_acik) {
    kart.append(el("h3", "panel-kasa-baslik", "Kasa ve cari kapalı"));
    kart.append(el("p", "not", "Ayarlar ve tarife → Kasa ve cari (deneme) ile açılır. Kapalıyken teslim bugünkü gibidir."));
    kart.append(baglanti("#ayarlar", "Ayarlar ve tarife →", "panel-ozet-git"));
  } else {
    kart.append(el("h3", "panel-kasa-baslik", "Kasa ve cari için fabrika parolası gerekli"));
    kart.append(el("p", "not", "Müşteri isimleri bu cihazda kapalı. Açmak için fabrika parolasını girin."));
    kart.append(baglanti("#anahtar", "Fabrika anahtarı →", "panel-ozet-git"));
  }
  kap.append(kart);
}

function bekleCiz(kap, metin) {
  kap.textContent = "";
  const p = el("p", "panel-bos", metin);
  p.setAttribute("role", "status");
  kap.append(p);
}

function hataCiz(kap, metin, yeniden) {
  kap.textContent = "";
  const kart = el("section", "kart panel-kasa-kilit");
  kart.append(el("p", "hata", metin), dugme("Yeniden dene", "ana", yeniden));
  kap.append(kart);
}

function bilgiCiz(kap, metin, href, git) {
  kap.textContent = "";
  const kart = el("section", "kart panel-kasa-kilit");
  kart.append(el("p", null, metin));
  if (href) {
    kart.append(baglanti(href, git, "panel-ozet-git"));
  }
  kap.append(kart);
}

// ---------------------------------------------------------------- Ayarlar: Kasa ve cari (deneme)

function ayarKartiCiz() {
  const kap = k.ayarKap;
  if (!kap) {
    return;
  }
  const odak = document.activeElement;
  if (odak && kap.contains(odak) && odak.tagName === "INPUT") {
    return;
  }
  // YD39: yazılıp kaydedilmemiş fiyat kendiliğinden silinmez.
  const kirli = kirliAyarVarMi(kap) ? ["kasa-teneke", "kasa-bidon"].map((id) => [id, document.getElementById(id)]).map(([id, g]) => [id, g ? g.value : null]) : [];
  const a = ayar();
  const acik = Boolean(a.kasa_acik);
  kap.textContent = "";
  const h = el("h2", null, "Kasa ve cari (deneme)");
  h.id = "kasa-ayar-baslik";
  kap.append(h);
  if (!k.veri) {
    // YD41: ayar okunmadan "kapalı (aç)" yazmaz.
    kap.append(el("p", "not", "Yükleniyor…"));
    return;
  }
  kap.append(el("p", "not", "Açınca teslimde sıkım ücreti, kap ve ödeme sorulur; ödenmeyen kısım üreticinin carisine yazılır. İsimler, tutarlar ve notlar bu bilgisayarda fabrika anahtarıyla şifrelenir, sunucu okuyamaz. Kapalıyken teslim bugünkü gibidir."));
  const anahtar = dugme(acik ? "Kasa ve cari: açık (kapat)" : "Kasa ve cari: kapalı (aç)", acik ? "" : "ana", () => {
    if (acik) {
      kasaAyarYaz({ kasa_acik: 0 }, "Kasa ve cari kapatıldı; teslim bugünkü gibi.");
      return;
    }
    k.ayarOnay = true;
    ayarKartiCiz();
    const evet = document.getElementById("kasa-onay-evet");
    if (evet) {
      evet.focus();
    }
  });
  anahtar.id = "kasa-anahtar";
  anahtar.setAttribute("aria-pressed", acik ? "true" : "false");
  const satir = el("div", "dugmeler");
  satir.append(anahtar);
  kap.append(satir);
  if (k.ayarOnay && !acik) {
    kap.append(onayKutusu());
  }
  const fiyat = fiyatFormu(a);
  if (!k.veri.ayar?.bidonlar) kap.append(fiyat.form);
  for (const [id, deger] of kirli) {
    if (deger !== null) {
      fiyat[id].value = deger;
    }
  }
  kap.append(telefonAyarBolumu({ anahtar: veriAnahtari(), kisaAd: kisaAd(), ureticiler: () => k.ureticiler, hareketler: () => k.hareketler, hazir: kasaHazir() && k.yuklendi, yenile: cariYukle }));
}

function onayKutusu() {
  const kutu = el("div", "panel-kasa-onay");
  kutu.setAttribute("role", "alertdialog");
  kutu.setAttribute("aria-labelledby", "kasa-onay-metin");
  const p = el("p", null, "Açınca teslimde ücret ve ödeme sorulur; fabrika parolası bu kayıtları da açar. Basılı yedeğiniz var mı?");
  p.id = "kasa-onay-metin";
  const evet = dugme("Evet, basılı yedeğim var — aç", "ana", () => {
    k.ayarOnay = false;
    kasaAyarYaz({ kasa_acik: 1 }, "Kasa ve cari açıldı. Menüde Üreticiler ve Veresiye defteri göründü.");
  });
  evet.id = "kasa-onay-evet";
  const hayir = dugme("Vazgeç", "", () => {
    k.ayarOnay = false;
    ayarKartiCiz();
  });
  const d = el("div", "dugmeler");
  d.append(evet, hayir);
  kutu.append(p, el("p", "not", "Parola kaybolursa isimler ve tutarlar okunamaz; sunucu bunları açamaz. Basılı yedek yoksa önce Fabrika anahtarı sayfasından parolayı yazıp sakla."), d);
  return kutu;
}

function fiyatFormu(a) {
  const form = el("form", "panel-kasa-fiyat");
  form.noValidate = true;
  const teneke = etiketliGiris("16 lt teneke fiyatı (TL; boş = verilmiyor)", "kasa-teneke", a.teneke16_kurus === null || a.teneke16_kurus === undefined ? "" : tlKutusu(a.teneke16_kurus), { mod: "decimal", yer: "örn. 100" });
  const bidon = etiketliGiris("5 lt bidon fiyatı (TL; boş = verilmiyor)", "kasa-bidon", a.bidon5_kurus === null || a.bidon5_kurus === undefined ? "" : tlKutusu(a.bidon5_kurus), { mod: "decimal", yer: "örn. 40" });
  ayarDoldur(teneke.giris, teneke.giris.value);
  ayarDoldur(bidon.giris, bidon.giris.value);
  const kaydet = el("button", "", "Fiyatları kaydet");
  kaydet.type = "submit";
  const d = el("div", "dugmeler");
  d.append(kaydet);
  form.append(teneke.kutu, bidon.kutu, d);
  form.addEventListener("submit", (olay) => {
    olay.preventDefault();
    const oku = (g) => (g.value.trim() === "" ? null : kurusOku(g.value));
    const t = oku(teneke.giris);
    const b = oku(bidon.giris);
    if ((teneke.giris.value.trim() !== "" && t === null) || (bidon.giris.value.trim() !== "" && b === null)) {
      mesaj("Fiyatı TL olarak yaz (örn. 100 ya da 37,50).", "hata");
      return;
    }
    document.activeElement.blur();
    kasaAyarYaz({ teneke16_kurus: t, bidon5_kurus: b }, "Teneke ve bidon fiyatları kaydedildi.");
  });
  return { form, "kasa-teneke": teneke.giris, "kasa-bidon": bidon.giris };
}

async function kasaAyarYaz(govde, basari) {
  const r = await api("/api/yaghane/ayar", "PUT", govde).catch(() => null);
  if (!r || r.status !== 200) {
    mesaj((r && r.body && r.body.mesaj) || "İnternet yok; ayar kaydedilmedi.", "hata");
    ayarKartiCiz();
    return;
  }
  if (govde.teneke16_kurus !== undefined || govde.bidon5_kurus !== undefined) {
    ayarTemizle(k.ayarKap);
  }
  mesaj(basari);
  if (k.yardim.yenile) {
    await k.yardim.yenile();
  }
}

// ---------------------------------------------------------------- Teslim ve tahsilat (#teslim/:siraId)

function siraSatiri(id) {
  return k.veri ? k.veri.sira.find((s) => Number(s.id) === Number(id)) || null : null;
}

/** Bu sıra için daha önce "Yalnız kaydet" ile yazılmış (geri alınmamış) cari satırları. */
function siraHareketleri(siraId) {
  return k.hareketler.filter((h) => Number(h.sira_id) === Number(siraId) && !h.silindi);
}

/**
 * YD46: Teslim edilmiş işin çözülmüş ödeme bilgisi (Bitenler ve sonradan basılan sıkım fişi ortak kullanır).
 * Kasa kapalı, anahtar yoksa ya da destek oturumundaysa tahmin üretmez.
 */
export function siraOdemeDurumu(s, ek = {}) {
  const a = ayar();
  const birim = a.yag_birimi === "kg" ? "kg" : "litre";
  const destek = Boolean(ek.destek || (k.veri && k.veri.destek === true));
  if (destek) {
    return siraOdemeBilgisi(s, null, { birim, destek: true });
  }
  if (!a.kasa_acik) {
    return siraOdemeBilgisi(s, null, { birim, kasaAcik: false });
  }
  if (!kasaHazir()) {
    return siraOdemeBilgisi(s, null, { birim, kasaAcik: true, okunamadi: true });
  }
  if (!k.yuklendi) {
    if (k.yukHatasi) {
      return siraOdemeBilgisi(s, null, { birim, kasaAcik: true, okunamadi: true });
    }
    return { durum: "yukleniyor", okunabilir: false, ozet: "Ödeme yükleniyor…", hakYag: 0, hesap: null, dagitim: null, uretici: null };
  }
  const hs = siraHareketleri(s.id);
  const uid = (s && s.uretici_id) || (hs[0] ? hs[0].uretici_id : null);
  const uhs = uid ? ureticininHareketleri(k.hareketler, uid) : [];
  const uretici = uid ? ureticiBul(uid) : null;
  const bilgi = siraOdemeBilgisi(s, hs, {
    birim,
    kasaAcik: true,
    destek: false,
    ureticiHareketleri: uhs,
    bakiyeTarihi: k.cariSakli && k.cariZamani ? k.cariZamani : null,
  });
  return { ...bilgi, uretici };
}

/**
 * YD17 (M3): biten sıranın ödeme rozetleri (cari.js odemeRozetleri). Kasa kapalı, anahtar yok ya da cari henüz
 * yüklenmediyse "bilinmiyor": teslim edilmişse yalnız "Teslim edildi", değilse boş (ekran "Bitti" yazar).
 */
export function siraOdemeRozetleri(s) {
  const teslim = Boolean(s && s.teslim);
  if (!s || !kasaHazir() || !k.yuklendi) {
    return odemeRozetleri(teslim, null);
  }
  const hareketler = siraHareketleri(s.id);
  let rozetler = odemeRozetleri(teslim, hareketler);
  if (teslim && rozetler.includes("Veresiye") && !k.cariSakli && !k.yukHatasi && !k.veri?.destek) {
    const id = s.uretici_id || hareketler[0]?.uretici_id;
    const tumu = ureticininHareketleri(k.hareketler, id);
    if (id && tumu.length && hareketler.every(h => Number(h.uretici_id) === Number(id))) {
      rozetler = bitenRozetleri(rozetler, bakiye(tumu));
    }
  }
  if (rozetler.includes("Veresiye") && ekstre(hareketler).some(x =>
    x.h.tur === "TAHSILAT" && !x.ters && !x.duzeltildi && x.alacak > 0)) {
    rozetler.push("Kısmi ödeme");
  }
  return rozetler;
}

export function bitenRozetleri(rozetler, borc) {
  if (borc?.eksik === 0 && borc.kurus <= 0) {
    return rozetler.map(r => r === "Veresiye" ? "Veresiyeydi, ödendi" : r);
  }
  return rozetler;
}

function teslimBekleyenSayisi() {
  return k.veri ? k.veri.sira.filter((s) => s.durum === "bitti" && !s.teslim).length : 0;
}

export function teslimKartSecimi(liste, ad, bagli, hazir) {
  // Var olan kartın önerilmesi eskisi gibidir (okunamayan başka kart onu engellemez).
  const oneri = ureticiOner(liste, bagli ? "" : ad, bagli);
  if (oneri) {
    return { oneri };
  }
  const isim = aramaAnahtari(ad);
  // Yeni kart kendiliğinden ancak liste okunduysa ve sıra hiçbir karta bağlı değilse açılır.
  if (bagli || !isim || !hazir || !Array.isArray(liste)) {
    return {};
  }
  // YD50: başka anahtarla yazılmış birkaç eski kart herkesi durdurmaz. Hiçbiri okunmuyorsa anahtar yanlıştır, kart açılmaz.
  const okunan = liste.filter((u) => !u.cozulemedi && aramaAnahtari(u.ad));
  if (liste.length && !okunan.length) {
    return {};
  }
  if (isim.length < 2 || ureticiAra(okunan, ad).length || okunan.some((u) => isim.includes(aramaAnahtari(u.ad)))) {
    return {};
  }
  return { otomatik: true };
}

function teslimDurumu(s, ad) {
  const kayitli = siraHareketleri(s.id);
  const temizAd = String(ad || "").trim();
  const bagli = s.uretici_id || kayitli[0]?.uretici_id;
  const { oneri, otomatik } = teslimKartSecimi(k.ureticiler, temizAd, bagli, k.ureticilerYuklendi && !k.yukHatasi);
  const secili = bagli && oneri;
  const a = ayar();
  const basDag = varsayilanDagitim(s, s.yag_kg, a.bidon_yesil_kurus);
  const eski = basDag.teneke || basDag.bidon || basDag.yesilBidon || s.dolum?.dolu_adet || s.dolum?.yarim_lt;
  const kaplar = eski ? null : a.bidonlar?.map(t=>{
    const b = s.bidonlar?.find(x=>x.tur_id===t.id);
    const kayit = kayitli.find(x=>x.kap==="tur" && x.tur_id===t.id && !x.silindi);
    const adet = kayitli.length ? kayit?.adet||0 : b?.fabrika||0;
    const kurus = kayit?.tutar_kurus ?? adet*t.fiyat_kurus;
    return {...t,adet,tutar:tlKutusu(kurus),getirilen:b?.getirilen||0,dolu:b?.dolu||0,yarim_lt:b?.yarim_lt||0};
  }).filter(b=>b.satilir || b.adet || b.getirilen || b.dolu || b.yarim_lt);
  const basYesil = basDag.yesilBidon;
  const basYesilTutar =
    basYesil > 0 && basDag.yesilBidonTutarKurus !== null ? tlKutusu(basDag.yesilBidonTutarKurus) : "";
  return {
    siraId: s.id,
    kontrol: { bitis: s.bitis, kg: s.kg, yag_kg: s.yag_kg },
    ad,
    ureticiId: secili ? secili.id : null,
    adaylar: bagli ? [] : ayniAdliUreticiler(k.ureticiler, temizAd),
    sekil: "para",
    yagLt: "",
    indirimAcik: false,
    indirimTl: "",
    indirimKurus: 0,
    indirimSebep: "",
    yuvarlama: null,
    yuvarlamaUyari: "",
    kaplar,
    dagitim: { teneke: "", bidon: "", kendi: "", emanet: "" },
    dagitimDokunuldu: false,
    kendiDokunuldu: false,
    yesilBidon: basYesil > 0 ? String(basYesil) : "0",
    yesilBidonTutar: basYesilTutar,
    yalnizBugun: false,
    tamOdeme: null,
    odeme: { nakit: "", kart: "", havale: "", veresiye: "" },
    otomatik,
    secimAcik: !secili && !otomatik,
    ara: secili ? "" : temizAd,
    yeniAcik: false,
    yeniOp: {},
    oplar: null,
    oplarIzi: "",
    teslimOp: null,
    gonderiliyor: false,
    // YD19.4 (B3): darası alınmamış araçta "brüt kiloyla devam et" onayı; her müşteride işaretsiz başlar.
    daraOnay: false,
    el: {},
  };
}

/** YD19.4 (B3): satırın darası alınmamış mı (brüt var, dara yok): ücret brüt kiloyla hesaplanır. */
export function teslimDarasiEksik(s) {
  return satirDaraBekliyorMu(s);
}

/** YD19.4 (B3): teslim engeli metni; dara eksik ve onay kutusu işaretsizse dolu. */
export const DARA_ENGEL_METNI = "Dara alınmadı: darayı gir ya da \"Dara alınamadı, brüt kiloyla devam et\" kutusunu işaretle.";

export function daraEngeli(s, daraOnay) {
  return teslimDarasiEksik(s) && !daraOnay ? DARA_ENGEL_METNI : "";
}

function yuvarlamaImzasi(s, t, ucretKg, paraTarifeKurus, ambalajKurus) {
  return [
    t.sekil,
    String(t.yagLt || "").trim(),
    Number(s.kg || 0),
    ucretKg === null || ucretKg === undefined ? "" : Number(ucretKg),
    Math.round(Number(paraTarifeKurus) || 0),
    Math.round(Number(ambalajKurus) || 0),
  ].join("|");
}

export function odemeUyarisi(ozet) {
  const girilen = ozet.alinan + Math.max(0, ozet.veresiye);
  const kalan = Math.max(0, ozet.toplam) - girilen;
  if (kalan < 0) {
    return tlYaz(-kalan) + " fazla girdiniz.";
  }
  if (!girilen) {
    return tlYaz(kalan) + " için ödeme türünü seçin.";
  }
  return tlYaz(kalan) + " kaldı. Ödeme girin ya da veresiye yazın.";
}

/** Teslim ekranının bütün hesabı (cari.js). Engeller boşsa "Teslim et", kayıt engelleri boşsa "Yalnız kaydet" açılır. */
function teslimHesabi(s) {
  const t = k.t;
  const a = ayar();
  const indirimHam = String(t.indirimTl || "").trim();
  const indirimEtkin = t.sekil !== "yag" && (t.indirimAcik || Boolean(t.yuvarlama));
  const indirimOkunan = !indirimEtkin || indirimHam === "" ? 0 : kurusOku(indirimHam);
  const indirimHatasi = indirimOkunan === null;
  const indirimKurus = indirimHatasi ? 0 : indirimOkunan;
  t.indirimKurus = indirimKurus;
  const ucretKg = s.ucret_kg === null || s.ucret_kg === undefined ? a.ucret_kg : s.ucret_kg;
  const ucret = ucretHesabi({
    kg: s.kg,
    ucretKg,
    yag: s.yag_kg,
    hakYag: s.hak_yag,
    hakOrani: a.hak_orani,
    sekil: t.sekil,
    yagLt: sayiOku(t.yagLt),
    indirimKurus,
  });
  const paraTarifeKurus = ucret.sekil === "yag" || ucret.hatalar.length > 0 ? 0 : Math.max(0, ucret.tarifeKurus - ucret.yagKurus);
  const dag = t.dagitimDokunuldu ? t.dagitim : varsayilanDagitim(s, ucret.teslimYag, a.bidon_yesil_kurus);
  const yesilAdet = Math.max(0, Math.floor(sayiOku(t.yesilBidon)));
  const yesilTutarHam = String(t.yesilBidonTutar === undefined || t.yesilBidonTutar === null ? "" : t.yesilBidonTutar).trim();
  const yesilTutarOkunan = yesilTutarHam === "" ? null : kurusOku(yesilTutarHam);
  const yesilTutarBos = yesilAdet > 0 && yesilTutarHam === "";
  const yesilTutarGecersiz = yesilAdet > 0 && yesilTutarHam !== "" && yesilTutarOkunan === null;
  const yesilTutarHatasi = yesilTutarBos || yesilTutarGecersiz;
  const yesilOzelKurus = yesilAdet > 0 && !yesilTutarHatasi ? yesilTutarOkunan : null;
  const ambalaj = ambalajHesabi(
    dag.teneke,
    dag.bidon,
    a.teneke16_kurus,
    a.bidon5_kurus,
    yesilAdet,
    a.bidon_yesil_kurus,
    yesilOzelKurus
  );
  if (t.kaplar) {
    Object.assign(ambalaj,turAmbalaj(t.kaplar,yuvarla2(ucret.teslimYag-(t.dagitimDokunuldu?sayiOku(dag.emanet):0))));
    dag.kapLt = ambalaj.kapLt;
    if (!t.dagitimDokunuldu) dag.kendi = Math.max(0,yuvarla2(ucret.teslimYag-dag.kapLt));
  }
  const dagitim = yagDagitimi(dag, ucret.teslimYag);
  const onceBilgi = t.ureticiId ? bakiye(ureticininHareketleri(k.hareketler, t.ureticiId)) : { kurus: 0, eksik: 0 };
  const once = onceBilgi.kurus;
  const onceEksik = onceBilgi.eksik;
  const paraKutulariGizli = yagIleParaKutulariGizliMi(ucret.sekil, ambalaj.toplamKurus, once);
  const odeme = { nakit: 0, kart: 0, havale: 0, veresiye: 0 };
  let odemeHatasi = false;
  if (!paraKutulariGizli) {
    for (const ad of ["nakit", "kart", "havale", "veresiye"]) {
      const v = kurusOku(t.odeme[ad]);
      if (v === null) {
        odemeHatasi = true;
      }
      odeme[ad] = v || 0;
    }
  }
  const para = ucret.sekil === "yag" ? 0 : ucret.paraKurus;
  const ozet = hesapOzeti(para, ambalaj.toplamKurus, once, odeme);
  const yuvarlama = kusuratYuvarlamaHesabi({ sekil: ucret.sekil, paraTarifeKurus, ambalajKurus: ambalaj.toplamKurus });
  const duzHesap = duzHesapHesabi({ sekil: ucret.sekil, paraTarifeKurus, ambalajKurus: ambalaj.toplamKurus });
  const yuvImza = yuvarlamaImzasi(s, t, ucretKg, paraTarifeKurus, ambalaj.toplamKurus);
  const sebepSonuc = indirimHatasi ? { gecerli: true, sebep: "", otomatik: false, hata: "" } : indirimSebepCoz(indirimKurus, t.indirimSebep);
  const engel = [];
  if (t.otomatik && (cevrimdisiAcik() || k.cariSakli || globalThis.navigator?.onLine === false)) {
    engel.push("Yeni müşteri kartı için internet gerekir. Bağlanıp listeyi yenileyin.");
  }
  if (!t.ureticiId && !t.otomatik) {
    engel.push("Önce müşteriyi seçin.");
  }
  if (onceEksik > 0) {
    engel.push("Önceki bakiye doğrulanamadı. Kayıtları açabilen cihazdan kontrol edin.");
  }
  engel.push(...ucret.hatalar);
  if (ambalaj.hata) engel.push("Bidon adet ve tutarlarını kontrol edin.");
  if (ambalaj.fiyatYok) {
    engel.push("Teneke / bidon fiyatı Ayarlar'da girilmemiş.");
  }
  if (yesilTutarBos) {
    engel.push("Yeşil bidon tutarını TL olarak yaz (ücretsizse 0 yaz ya da adedi 0 yap).");
  } else if (yesilTutarGecersiz) {
    engel.push("Yeşil bidon tutarını geçerli TL olarak yaz (örn. 250 ya da 250,50).");
  }
  if (indirimHatasi) {
    engel.push("İndirim tutarını TL olarak yaz (örn. 250 ya da 250,50).");
  }
  if (odemeHatasi) {
    engel.push("Tutarları TL olarak yaz (örn. 3.000 ya da 3.000,50).");
  } else if (!ozet.tamam) {
    engel.push(odemeUyarisi(ozet));
  }
  if (!indirimHatasi && indirimKurus > 0 && !sebepSonuc.gecerli) {
    engel.push(sebepSonuc.hata);
  }
  const teslimEngel = [...engel];
  const daraEngel = daraEngeli(s, t.daraOnay);
  if (daraEngel) {
    teslimEngel.push(daraEngel);
  }
  if (!dagitim.tamam) {
    teslimEngel.push("Yağ dağıtımı çıkan yağı tutmuyor (fark " + litreYaz(dagitim.fark) + ").");
  }
  return {
    ucretKg,
    ucret,
    dag,
    ambalaj,
    dagitim,
    once,
    onceEksik,
    odeme,
    ozet,
    engel,
    teslimEngel,
    indirimHatasi,
    yesilTutarHatasi,
    paraKutulariGizli,
    yuvarlama,
    duzHesap,
    yuvImza,
    indirimSebepSon: sebepSonuc.sebep,
  };
}

function teslimDigerKayitCiz(s) {
  const t = k.t;
  if (!t || !t.el || !t.el.digerUyari) {
    return;
  }
  const kutu = t.el.digerUyari;
  kutu.textContent = "";
  const u = t.ureticiId ? ureticiBul(t.ureticiId) : null;
  const digerler = ayniKisininDigerBekleyenleri(k.veri ? k.veri.sira : [], s, {
    ureticiId: t.ureticiId || s.uretici_id || null,
    ad: (u && !u.cozulemedi ? u.ad : t.ad) || "",
    adlar: t.digerAdlar || null,
    bugun: k.veri ? k.veri.gun : null,
  });
  if (!digerler.length) {
    kutu.classList.add("gizli");
    return;
  }
  const metin = bekleyenDigerKayitUyarisi(digerler);
  kutu.append(el("span", null, "⚠ " + metin + "."));
  for (const x of digerler) {
    const href = x.yagVar ? "#teslim/" + x.id : "#bitenler";
    const etiket = x.yagVar ? "Kod " + x.kod + " teslimine git →" : "Kod " + x.kod + " (yağ yaz) →";
    kutu.append(" ", baglanti(href, etiket, "panel-ozet-git"));
  }
  kutu.classList.remove("gizli");
}

async function teslimCiz(kap, siraId) {
  const s = siraSatiri(siraId);
  const teslimMesaj = document.querySelector('#mesajlar > .mesaj-oge[data-teslim-bildirim="1"]');
  if (teslimMesaj && teslimMesaj.dataset.siraId !== String(siraId)) {
    teslimMesaj.remove();
  }
  baslik("Teslim ve tahsilat", null);
  if (!s) {
    bilgiCiz(kap, "Bu sıra bugünkü listede yok.", "#teslim", "← Teslim ve tahsilat");
    return;
  }
  if (s.durum !== "bitti") {
    bilgiCiz(kap, "Bu müşterinin sıkımı bitmedi.", "#sira", "← Canlı sıra");
    return;
  }
  if (s.teslim) {
    bilgiCiz(kap, "Sıra " + s.sira_no + " · yağ " + saat(s.teslim) + "'te teslim edildi.", "#teslim", "← Teslim ve tahsilat");
    return;
  }
  if (s.yag_kg === null || s.yag_kg === undefined) {
    bilgiCiz(kap, "Önce çıkan yağı yaz, sonra teslim et.", "#bitenler", "← Bitenler");
    return;
  }
  const ad = k.yardim.adOf ? await k.yardim.adOf(s) : "";
  if (!k.t || k.t.siraId !== s.id) {
    k.t = teslimDurumu(s, ad);
    if (!k.t.kayitli) {
      const acilan = k.t;
      void kapStoguOku().then(() => {
        if (k.t === acilan) {
          kapStokYaz();
        }
      });
    }
  }
  // YD17.3 (H2): Aynı kişinin bekleyen başka kayıtlarını bulmak için bekleyen satırların adlarını tarayıcıda çöz.
  const digerAdlar = new Map();
  if (k.yardim.adOf && k.veri && Array.isArray(k.veri.sira)) {
    const bekleyenler = k.veri.sira.filter((x) => x && x.id !== s.id && x.durum === "bitti" && !x.teslim);
    const cozulenler = await Promise.all(bekleyenler.map((x) => k.yardim.adOf(x).catch(() => "")));
    bekleyenler.forEach((x, i) => digerAdlar.set(x.id, cozulenler[i]));
  }
  // Ad çözülürken başka sayfaya ya da başka müşteriye geçildiyse bu (artık eski) çizim yeni ekranın üstüne yazılmaz.
  if (k.sayfa !== "teslim-et" || k.kimlik !== siraId || !k.t) {
    return;
  }
  k.t.digerAdlar = digerAdlar;
  const ust = el("span");
  ust.append(
    baglanti("#teslim", "‹ Teslim ve tahsilat (" + teslimBekleyenSayisi() + " bekleyen)"),
    " · kod " + s.kod + " · " + satirKg(s) + " · bitti " + saat(s.bitis)
  );
  baslik("Sıra " + s.sira_no + (ad ? " · " + ad : ""), ust);
  kap.textContent = "";
  const digerUyari = el("p", "uyari panel-teslim-diger-uyari gizli");
  digerUyari.id = "teslim-diger-kayit-uyari";
  digerUyari.setAttribute("role", "alert");
  k.t.el.digerUyari = digerUyari;
  kap.append(digerUyari);
  const eksikUyari = el("p", "uyari gizli");
  eksikUyari.id = "teslim-bakiye-eksik-uyari";
  eksikUyari.setAttribute("role", "alert");
  k.t.el.eksikUyari = eksikUyari;
  kap.append(eksikUyari);
  if (teslimDarasiEksik(s)) {
    kap.append(daraUyariKutusu());
  }
  const izgara = el("div", "panel-teslim");
  const sol = el("div", "panel-teslim-sol");
  k.t.el.sol = sol;
  sol.inert = k.t.gonderiliyor;
  sol.addEventListener("focusin", (olay) => {
    const hedef = olay.target;
    if (hedef && (hedef.tagName === "INPUT" || hedef.tagName === "TEXTAREA" || hedef.tagName === "SELECT") && window.innerWidth <= 900 && hedef.scrollIntoView) {
      hedef.scrollIntoView({ block: "center", inline: "nearest" });
    }
  });
  const sag = el("aside", "panel-teslim-sag");
  sag.setAttribute("aria-label", "Hesap özeti");
  const kayitli = siraHareketleri(s.id);
  if (kayitli.length) {
    sol.append(sonucKarti(s), kayitliKarti(s, kayitli), dagitimKarti(s));
  } else {
    sol.append(sonucKarti(s), ureticiKarti(s), ucretKarti(s), dagitimKarti(s), odemeKarti(s));
  }
  const hesap = el("section", "panel-hesap");
  hesap.setAttribute("aria-live", "polite");
  k.t.el.hesap = hesap;
  sag.append(hesap, el("p", "not", "Ad ve tutarlar bu cihazda şifrelenir."));
  izgara.append(sol, sag);
  kap.append(izgara);
  teslimGuncelle();
}

/**
 * YD19.4 (B3): dara eksikken teslim düğmesi kapalıdır; "Dara alınamadı, brüt kiloyla devam et" kutusu işaretlenince
 * açılır. Kutu müşteriye özel durumdan (k.t.daraOnay) okunur: yeni müşteride işaretsiz başlar.
 */
function daraUyariKutusu() {
  const uyari = el("div", "uyari panel-teslim-dara-uyari");
  uyari.id = "teslim-dara-uyari";
  uyari.setAttribute("role", "alert");
  uyari.append(
    el("span", null, "⚠ Bu aracın boş darası henüz alınmadı; sıkım ücreti brüt kiloyla (araç ağırlığıyla) hesaplanıyor. Doğru ücret için önce darayı girin. "),
    baglanti("#kantar", "Darayı gir →", "panel-ozet-git")
  );
  const etiket = el("label", "panel-teslim-dara-onay");
  const kutu = document.createElement("input");
  kutu.type = "checkbox";
  kutu.id = "teslim-dara-onay";
  kutu.checked = Boolean(k.t && k.t.daraOnay);
  kutu.addEventListener("change", () => {
    if (k.t) {
      k.t.daraOnay = kutu.checked;
      teslimGuncelle();
    }
  });
  etiket.append(kutu, " Dara alınamadı, brüt kiloyla devam et");
  uyari.append(etiket);
  return uyari;
}

function sonucKarti(s) {
  const kart = kartBolum("Sıkım sonucu");
  const birim = ayar().yag_birimi;
  const izgara = el("div", "panel-kasa-sayilar");
  const sayiKutusu = (etiket, deger, alt) => {
    const d = el("div", "panel-kasa-sayi");
    d.append(el("span", "panel-kasa-sayi-ad", etiket), el("strong", null, deger));
    if (alt) {
      d.append(el("span", "panel-kasa-sayi-alt", alt));
    }
    return d;
  };
  const kap = s.kap === "dokme" ? "dökme" : s.kasa + (s.kap === "cuval" ? " çuval" : s.kap === "box" ? " box" : " kasa");
  const ort = gununRandimani();
  izgara.append(
    sayiKutusu("Zeytin", satirKg(s), kap),
    sayiKutusu("Çıkan yağ", yagMiktar(s.yag_kg, birim), s.hak_yag ? "hak yağı " + litreYaz(s.hak_yag) : null),
    sayiKutusu("Randıman", (satirDaraBekliyorMu(s) ? "Net tartım bekleniyor" : randiman(s.kg, s.yag_kg) + (birim === "kg" ? " kg/kg" : " kg/lt")), ort ? "bugün ort. " + ort : null),
    sayiKutusu("Asit", s.asit === null || s.asit === undefined ? "–" : asitYazi(s.asit), null)
  );
  kantarTeslimOzeti(izgara, s);
  kart.append(izgara);
  const kabulOzeti = kabulTeslimOzeti(s);
  if (kabulOzeti) {
    kart.append(kabulOzeti);
  }
  return kart;
}

function gununRandimani() {
  const v = k.veri;
  if (!v || !Array.isArray(v.sira)) {
    return "";
  }
  // YD19.3: günün randımanı bitiş gününe göre.
  const bitenler = v.sira.filter((s) => v.gun && gununBiteni(s, v.gun, v.ayar && v.ayar.gun_baslangic));
  return randimanHesapla(bitenler).metin;
}

function ureticiKarti(s) {
  const kart = kartBolum("Üretici");
  const ic = el("div");
  k.t.el.uretici = ic;
  kart.append(ic);
  ureticiSecimiCiz(s);
  return kart;
}

function ureticiSecimiCiz(s) {
  const t = k.t;
  const ic = t.el.uretici;
  ic.textContent = "";
  const u = ureticiBul(t.ureticiId);
  if (!u && t.adaylar.length && !t.yeniAcik) {
    const secenekler = el("div", "teslim-musteriler");
    ic.append(el("strong", null, "Bu müşteri hangisi?"), secenekler);
    for (const aday of t.adaylar) {
      const oz = ureticiOzeti(ureticininHareketleri(k.hareketler, aday.id), Date.now());
      const borc = oz.eksik ? "Borcu bilinmiyor" : bakiyeCumlesi(oz.bakiye);
      const bilgi = [aday.ad, aday.koy || "Köy belirtilmemiş", borc, "Bu sezon " + oz.sikim + " sıkım"];
      secenekler.append(dugme(bilgi.join(" · "), "", () => {
        t.ureticiId = aday.id;
        t.secimAcik = false;
        ureticiSecimiCiz(s);
        teslimGuncelle();
      }));
    }
    secenekler.append(dugme("Başka kişi, yeni kart", "", () => {
      t.yeniAcik = true;
      t.secimAcik = true;
      ureticiSecimiCiz(s);
      document.getElementById("teslim-yeni-koy").focus();
    }));
    return;
  }
  const satir = el("div", "panel-uretici-secim");
  const kutu = el("div", "panel-uretici-secili" + (u || t.otomatik ? "" : " bos"));
  kutu.id = "teslim-uretici";
  if (u) {
    const sezon = ureticiOzeti(ureticininHareketleri(k.hareketler, u.id), Date.now());
    kutu.append(el("strong", null, u.ad));
    kutu.append(el("span", null, [u.koy, "bakiye " + bakiyeCumlesi(ureticiBakiyesi(u.id)).replace("Borcu yok", "0 TL"), "bu sezon " + (sezon.sikim + 1) + ". sıkım"].filter(Boolean).join(" · ")));
  } else if (t.otomatik) {
    kutu.append(el("strong", null, t.ad), el("span", null, "yeni müşteri, kartı teslimde açılacak"));
  } else {
    kutu.append(el("strong", null, "Üretici seçilmedi"));
  }
  const degistir = dugme(u || t.otomatik ? "Değiştir" : "Üretici seç", "", () => {
    t.otomatik = false;
    teslimGuncelle();
    t.secimAcik = !t.secimAcik;
    ureticiSecimiCiz(s);
    const ara = document.getElementById("teslim-uretici-ara");
    if (ara) {
      ara.focus();
    }
  });
  degistir.id = "teslim-uretici-degistir";
  degistir.setAttribute("aria-expanded", t.secimAcik ? "true" : "false");
  satir.append(kutu, degistir);
  ic.append(satir);
  if (!t.otomatik && !u) {
    ic.append(el("p", "not", "Kart yoksa yeni üretici ekleyin."));
  }
  if (t.secimAcik) {
    ic.append(ureticiSecici(s));
  }
}

function ureticiSecici(s) {
  const t = k.t;
  const kutu = el("div", "panel-uretici-secici");
  const ara = etiketliGiris("Üretici ara (ad ya da köy)", "teslim-uretici-ara", t.ara, { yer: "örn. Hasan" });
  const liste = el("ul", "panel-uretici-liste");
  const listeCiz = () => {
    liste.textContent = "";
    const bulunan = ureticiAra(k.ureticiler, t.ara).slice(0, 8);
    for (const u of bulunan) {
      const li = el("li");
      const b = dugme(u.ad + (u.koy ? " · " + u.koy : "") + " · " + bakiyeYaz(ureticiBakiyesi(u.id)), "panel-uretici-sec", () => {
        t.ureticiId = u.id;
        t.secimAcik = false;
        ureticiSecimiCiz(s);
        teslimGuncelle();
      });
      li.append(b);
      liste.append(li);
    }
    if (!bulunan.length) {
      liste.append(el("li", "not", "Eşleşen üretici yok."));
    }
  };
  ara.giris.addEventListener("input", () => {
    t.ara = ara.giris.value;
    listeCiz();
  });
  listeCiz();
  // YD23: sırada adı yazılı ama kartı olmayan müşteri için tek basışta kart (ad yeniden yazılmaz).
  const hazirAd = String(t.ad || "").trim();
  const ayniAdVar = hazirAd && ureticiAra(k.ureticiler, hazirAd).length > 0;
  if (hazirAd && !ayniAdVar && !t.yeniAcik) {
    const hizli = dugme("“" + hazirAd + "” adıyla kart aç ve seç", "ana", async () => {
      hizli.disabled = true;
      const r = await ureticiEkle(hazirAd, "", t.yeniOp);
      if (r.hata) {
        hizli.disabled = false;
        mesaj(r.hata, "hata");
        return;
      }
      if (k.t !== t) {
        return;
      }
      t.ureticiId = r.id;
      t.secimAcik = false;
      ureticiSecimiCiz(s);
      teslimGuncelle();
      mesaj("Üretici eklendi.");
    });
    hizli.id = "teslim-hizli-uretici";
    kutu.append(hizli);
  }
  if (!t.adaylar.length || !t.yeniAcik) {
    kutu.append(ara.kutu, liste);
  }
  if (!t.yeniAcik) {
    const yeni = dugme("+ Yeni üretici", "", () => {
      t.yeniAcik = true;
      ureticiSecimiCiz(s);
      document.getElementById("teslim-yeni-ad").focus();
    });
    yeni.id = "teslim-yeni-uretici";
    kutu.append(yeni);
    return kutu;
  }
  const form = el("form", "panel-kasa-satir-form");
  form.noValidate = true;
  const adG = etiketliGiris("Ad soyad", "teslim-yeni-ad", t.ad || "");
  adKutusuBagla(adG.giris);
  const koyG = etiketliGiris("Köy (isteğe bağlı)", "teslim-yeni-koy", "", { uzunluk: 40 });
  const kaydet = el("button", "ana", "Üreticiyi ekle");
  kaydet.type = "submit";
  form.append(adG.kutu, koyG.kutu, kaydet, dugme("Vazgeç", "", () => {
    t.yeniAcik = false;
    ureticiSecimiCiz(s);
  }));
  form.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    const varOlan = (u) => {
      t.ureticiId = u.id;
      t.yeniAcik = false;
      t.secimAcik = false;
      ureticiSecimiCiz(s);
      teslimGuncelle();
    };
    if (!ayniAdSorusu(form, kaydet, adG.giris.value, varOlan, koyG.giris)) {
      return;
    }
    kaydet.disabled = true;
    const r = await ureticiEkle(adG.giris.value, koyG.giris.value, t.yeniOp);
    kaydet.disabled = false;
    if (r.hata) {
      mesaj(r.hata, "hata");
      return;
    }
    t.ureticiId = r.id;
    t.yeniAcik = false;
    t.secimAcik = false;
    ureticiSecimiCiz(s);
    teslimGuncelle();
    mesaj("Üretici eklendi.");
  });
  kutu.append(form);
  return kutu;
}

function ucretKarti(s) {
  const t = k.t;
  const kart = kartBolum("1 · Sıkım ücreti nasıl ödenecek?");
  const yaglaAcik = yaglaOdemeAcikMi(s.hak_yag, ayar().hak_orani);
  if (!yaglaAcik && t.sekil !== "para") {
    t.sekil = "para";
  }
  const kapaliUyari = el("p", "uyari panel-ucret-kapali" + (yaglaAcik ? " gizli" : ""), YAGLA_ODEME_KAPALI_MESAJ);
  kapaliUyari.id = "teslim-yag-kapali";
  t.el.yagKapali = kapaliUyari;
  const secenekler = el("div", "panel-ucret-secenek");
  secenekler.setAttribute("role", "radiogroup");
  secenekler.setAttribute("aria-label", "Sıkım ücreti ödeme şekli");
  const altlar = {};
  const radyolar = {};
  const etiketler = {};
  for (const [deger, ad] of [["para", "Para ile"], ["yag", "Yağ ile"], ["karisik", "Karışık"]]) {
    const pasif = !yaglaAcik && deger !== "para";
    const l = el("label", "panel-ucret-kart" + (pasif ? " pasif" : ""));
    const r = el("input");
    r.type = "radio";
    r.name = "teslim-ucret-sekli";
    r.value = deger;
    r.disabled = pasif;
    r.checked = t.sekil === deger;
    r.addEventListener("change", () => {
      if (r.disabled) {
        return;
      }
      t.sekil = deger;
      karisikGoster();
      teslimGuncelle();
    });
    const alt = el("span", "panel-ucret-alt", "");
    altlar[deger] = alt;
    radyolar[deger] = r;
    etiketler[deger] = l;
    l.append(r, el("strong", null, ad), alt);
    secenekler.append(l);
  }
  t.el.ucretAlt = altlar;
  t.el.ucretRadyo = radyolar;
  t.el.ucretEtiket = etiketler;
  const karisik = etiketliGiris("Yağ ile ödenen (lt)", "teslim-karisik-lt", t.yagLt, { mod: "decimal", yer: "örn. 7,2" });
  karisik.giris.addEventListener("input", () => {
    t.yagLt = karisik.giris.value;
    teslimGuncelle();
  });
  const karisikGoster = () => {
    karisik.kutu.classList.toggle("gizli", t.sekil !== "karisik");
  };
  karisikGoster();
  t.el.karisikKutu = karisik.kutu;
  t.el.litreUyari = el("span", "hata");
  t.el.litreUyari.id = "teslim-litre-uyari";
  karisik.giris.setAttribute("aria-describedby", t.el.litreUyari.id);
  karisik.kutu.append(t.el.litreUyari);
  const uyari = el("p", "panel-kasa-tarife");
  uyari.setAttribute("aria-live", "polite");
  t.el.tarife = uyari;
  kart.append(kapaliUyari, secenekler, karisik.kutu, uyari);
  return kart;
}

function teslimYagMiktari(s) {
  const t = k.t;
  if (t && t.kayitli) {
    const sikim = t.kayitli.find((h) => h.tur === "SIKIM" && !h.cozulemedi);
    return sikim ? yuvarla2(Number(s.yag_kg) - Number(sikim.hak_lt || 0)) : Number(s.yag_kg);
  }
  return teslimHesabi(s).ucret.teslimYag;
}

function kendiKabiniHesapla(s, girisler) {
  const t = k.t;
  const teslimYag = teslimYagMiktari(s);
  const tenekeLt = Math.floor(sayiOku(t.dagitim.teneke)) * TENEKE_LT;
  const bidonLt = Math.floor(sayiOku(t.dagitim.bidon)) * BIDON_LT;
  const emanetLt = sayiOku(t.dagitim.emanet);
  const kalan = Math.max(0, yuvarla2(teslimYag - tenekeLt - bidonLt - emanetLt - turAmbalaj(t.kaplar||[],teslimYag-emanetLt).kapLt));
  t.dagitim.kendi = kalan ? String(kalan).replace(".", ",") : "0";
  if (girisler && girisler.kendi) {
    girisler.kendi.value = t.dagitim.kendi;
  }
}

export function bidonBilgisi(s, fiyat) {
  const d = s.dolum;
  const turAdedi = s.bidonlar?.reduce((n, b) => n + Number(b.getirilen || 0), 0);
  const getirilen = turAdedi || Number(s.bidon_adet);
  const satirlar = ["Müşteri getirdi · " + (getirilen > 0 ? getirilen : "yazılmamış")];
  if (!d) {
    const uyari = getirilen > 0
      ? "Müşteri " + getirilen + " bidon getirdi. Yağcı dolanı girmemiş, kaçı doldu, sorun."
      : "Yağcı bidon girmemiş, müşteriye sorun.";
    return { satirlar, uyari };
  }
  const dolan = Number(d.dolu_adet || 0) + (d.yarim_lt > 0 ? 1 : 0);
  const adet = Number(d.yesil_fabrika_adet || 0);
  const tutar = fiyat == null && adet ? "tutar girin" : tlYaz(adet * Number(fiyat || 0));
  satirlar.push("Dolan yeşil bidon · " + dolan);
  satirlar.push("Fabrikadan aldı · " + adet + " · " + tutar);
  if (d.dolu_adet > 0 && d.bidon_lt) {
    satirlar.push(d.dolu_adet + " × " + d.bidon_lt + " lt tam");
  }
  if (d.yarim_lt > 0) {
    satirlar.push(litreYaz(d.yarim_lt) + " yarım");
  }
  if (d.teneke16_adet > 0) {
    satirlar.push(d.teneke16_adet + " × 16 lt teneke");
  }
  if (d.bidon5_adet > 0) {
    satirlar.push(d.bidon5_adet + " × 5 lt bidon");
  }
  if (d.fark_onaylandi) {
    satirlar.push("Tank farkı onaylı");
  }
  const uyari = getirilen > 0 && dolan > getirilen && !adet
    ? (dolan - getirilen) + " bidon fazla dolmuş. Fabrikadan mı verildi?"
    : "";
  return { satirlar, uyari };
}

/** YD50: stoktakinden çok bidon yazılınca satırın altında uyarı çıkar; teslimi engellemez. */
function kapStokYaz() {
  const t = k.t;
  for (const [eski_tur, giris, not] of t?.el.eskiStok || []) {
    const metin = kapStokUyarisi({ eski_tur }, giris.value);
    not.textContent = metin;
    not.classList.toggle("gizli", !metin);
  }
  for (const [b, not] of t?.el.kapStok || []) {
    const metin = t.kayitli ? "" : kapStokUyarisi(b, b.adet);
    if (not.textContent !== metin) {
      not.textContent = metin;
    }
    not.classList.toggle("gizli", !metin);
  }
}

function dagitimKarti(s) {
  const t = k.t;
  const kart = kartBolum("2 · Yağ nasıl teslim edilecek?");
  const bilgi = bidonBilgisi(s, ayar().bidon_yesil_kurus);
  const kutu = el("div", "panel-bidonlar");
  kutu.id = "teslim-fabrika-yesil-not";
  // İlk üç satır büyük sayı (müşteri getirdi, dolan, fabrikadan aldı), kalanı küçük ayrıntı.
  const sayilar = el("div", "panel-bidon-sayilar");
  for (const satirMetni of bilgi.satirlar.slice(0, 3)) {
    const [etiket, deger, alt] = satirMetni.split(" · ");
    const sayi = el("div", "panel-bidon-sayi");
    sayi.append(el("span", null, etiket), el("strong", /^\d/.test(deger) ? null : "yazi", deger));
    if (alt && deger !== "0") {
      sayi.append(el("span", null, alt));
    }
    sayilar.append(sayi);
  }
  kutu.append(el("strong", null, "Bidonlar"), sayilar);
  if (bilgi.satirlar.length > 3) {
    kutu.append(el("p", "not", bilgi.satirlar.slice(3).join(" · ")));
  }
  if (bilgi.uyari) {
    kutu.append(el("p", "uyari", bilgi.uyari));
  }
  if (t.kaplar) {
    kutu.replaceChildren(el("strong","","Bidonlar"));
    if (!s.bidonlar?.length && s.bidon_adet) kutu.append(el("p","","Getirdi "+s.bidon_adet+" bidon"));
    if (!s.dolum) {
      kutu.append(el("p", "uyari", bilgi.uyari));
    }
    const diger = el("details");
    diger.append(el("summary","","Başka bidon ekle ▾"));
    t.el.kapStok = new Map();
    for (const b of t.kaplar) {
      const row = el("div","teslim-kap");
      const dolan = b.dolu+Number(b.yarim_lt>0);
      const adSatiri = el("p","teslim-kap-ad");
      adSatiri.append(el("strong","",b.ad+" "+String(b.litre).replace(".",",")+" lt"),el("span","","Getirdi "+b.getirilen+" · Dolan "+dolan));
      row.append(adSatiri);
      if (b.satilir || b.adet) {
        const adet = etiketliGiris("Fabrikadan aldı","kap-adet-"+b.id,String(b.adet),{mod:"numeric"});
        const tl = etiketliGiris("Tutar (TL)","kap-tl-"+b.id,b.tutar,{mod:"decimal"});
        adet.giris.disabled = Boolean(t.kayitli);
        tl.giris.disabled = Boolean(t.kayitli);
        adet.giris.oninput = ()=>{
          b.adet = adet.giris.value;
          b.tutar = tlKutusu(Number(b.adet)*b.fiyat_kurus);
          tl.giris.value = b.tutar;
          teslimGuncelle();
        };
        tl.giris.oninput = ()=>{
          b.tutar = tl.giris.value;
          teslimGuncelle();
        };
        const stokNot = el("p","uyari gizli");
        stokNot.id = "kap-stok-"+b.id;
        stokNot.setAttribute("role","status");
        t.el.kapStok.set(b,stokNot);
        row.append(adet.kutu,tl.kutu,stokNot);
      }
      if (b.satilir && b.getirilen && dolan>b.getirilen && !Number(b.adet)) {
        row.append(el("p","uyari",(dolan-b.getirilen)+" bidon fazla dolmuş. Fabrikadan mı verildi?"));
      }
      const acik = b.eski_tur === "BIDON_YESIL" || b.getirilen || dolan || b.adet;
      (acik ? kutu : diger).append(row);
    }
    if (diger.childElementCount > 1) {
      kutu.append(diger);
    }
    kapStokYaz();
  }
  kart.append(kutu);
  const satir = el("div", "panel-kasa-dortlu");
  t.el.eskiStok = [];
  const stokNotu = (tur, alan) => {
    const not = el("p", "uyari gizli");
    not.setAttribute("role", "status");
    alan.kutu.append(not);
    t.el.eskiStok.push([tur, alan.giris, not]);
  };
  const girisler = {};
  for (const [ad, etiket] of [["teneke", "16 lt teneke (fabrikadan)"], ["bidon", "5 lt bidon (fabrikadan)"], ["kendi", "Kendi kabına (lt)"], ["emanet", "Depoda emanet (lt)"]]) {
    if (t.kaplar && ["teneke","bidon"].includes(ad)) continue;
    const g = etiketliGiris(etiket, "teslim-" + ad, t.dagitim[ad], { mod: "decimal", yer: "0" });
    g.giris.addEventListener("input", () => {
      if (!t.dagitimDokunuldu) {
        // İlk dokunuşta öteki kutular görünen değerleriyle sabitlenir.
        for (const [a2, g2] of Object.entries(girisler)) {
          t.dagitim[a2] = g2.value;
        }
        t.dagitimDokunuldu = true;
      }
      t.dagitim[ad] = g.giris.value;
      if (ad === "kendi") {
        t.kendiDokunuldu = true;
      } else if (!t.kendiDokunuldu) {
        const guncelS = siraSatiri(t.siraId);
        if (guncelS) {
          kendiKabiniHesapla(guncelS, girisler);
        }
      }
      teslimGuncelle();
    });
    if (!t.kayitli && (ad === "teneke" || ad === "bidon")) {
      stokNotu(ad === "teneke" ? "TENEKE16" : "BIDON5", g);
    }
    girisler[ad] = g.giris;
    satir.append(g.kutu);
  }
  t.el.dagitimGiris = girisler;
  const ozet = el("p", "panel-kasa-dagitim");
  ozet.setAttribute("aria-live", "polite");
  t.el.dagitim = ozet;
  const emanetNot = ayar().stok_acik
    ? "Depoda emanet yazılan litre yağ deposuna emanet girişi olarak işlenir."
    : "Depoda emanet seçilirse teslim notuna ve fişe işlenir.";
  kart.append(satir, ozet, el("p", "not", emanetNot));
  const a = ayar();
  const yesilFiyatVar = a.bidon_yesil_kurus !== null && a.bidon_yesil_kurus !== undefined;
  if (!t.kayitli && !t.kaplar) {
    const yesilSatir = el("div", "panel-kasa-fiyat");
    yesilSatir.id = "teslim-yesil-bidon-satir";
    const yesilAdet = etiketliGiris("Yeşil bidon (fabrikadan, adet)", "teslim-yesil-bidon", t.yesilBidon, {
      mod: "numeric",
      yer: "0",
    });
    const yesilTutar = etiketliGiris("Yeşil bidon tutarı (TL)", "teslim-yesil-bidon-tutar", t.yesilBidonTutar, {
      mod: "decimal",
      yer: yesilFiyatVar ? "0" : "elle girin",
    });
    yesilAdet.giris.addEventListener("input", () => {
      t.yesilBidon = yesilAdet.giris.value;
      const yeniAdet = Math.max(0, Math.floor(sayiOku(t.yesilBidon)));
      if (yesilFiyatVar) {
        t.yesilBidonTutar = yeniAdet > 0 ? tlKutusu(yeniAdet * Number(a.bidon_yesil_kurus)) : "";
        yesilTutar.giris.value = t.yesilBidonTutar;
      } else if (yeniAdet === 0) {
        t.yesilBidonTutar = "";
        yesilTutar.giris.value = "";
      }
      teslimGuncelle();
    });
    yesilTutar.giris.addEventListener("input", () => {
      t.yesilBidonTutar = yesilTutar.giris.value;
      teslimGuncelle();
    });
    stokNotu("BIDON_YESIL", yesilAdet);
    yesilSatir.append(yesilAdet.kutu, yesilTutar.kutu);
    const yesilOzet = el("p", "not", "");
    yesilOzet.id = "teslim-yesil-ozet";
    yesilOzet.setAttribute("aria-live", "polite");
    t.el.yesilOzet = yesilOzet;
    kutu.append(yesilSatir, yesilOzet);
  } else {
    t.el.yesilOzet = null;
  }
  return kart;
}

function odemeKarti(s) {
  const t = k.t;
  const kart = kartBolum("3 · Ödeme");
  const satir = el("div", "panel-kasa-dortlu");
  const girisler = {};
  const kalaniDoldur = (hedef) => {
    const guncelS = siraSatiri(t.siraId);
    if (!guncelS) {
      return;
    }
    const h = teslimHesabi(guncelS);
    let diger = 0;
    for (const a2 of ["nakit", "kart", "havale", "veresiye"]) {
      if (a2 !== hedef) {
        diger += h.odeme[a2] || 0;
      }
    }
    const kalan = Math.max(0, h.ozet.toplam - diger);
    t.tamOdeme = null;
    t.odeme[hedef] = kalan ? tlKutusu(kalan) : "0";
    girisler[hedef].value = t.odeme[hedef];
    teslimGuncelle();
  };
  for (const [ad, etiket] of [["nakit", "Nakit"], ["kart", "Kart (POS)"], ["havale", "Havale / EFT"], ["veresiye", "Veresiye (cariye)"]]) {
    const g = etiketliGiris(etiket, "teslim-" + ad, t.odeme[ad], { mod: "decimal", yer: "0" });
    if (ad === "veresiye") {
      g.kutu.classList.add("panel-kasa-veresiye");
    }
    g.giris.addEventListener("input", () => {
      t.tamOdeme = null;
      t.odeme[ad] = g.giris.value;
      teslimGuncelle();
    });
    const kalanD = dugme("Kalanı buraya", "kucuk panel-kalani-dugme", () => kalaniDoldur(ad));
    kalanD.id = "teslim-kalani-" + ad;
    g.kutu.append(kalanD);
    girisler[ad] = g.giris;
    satir.append(g.kutu);
  }
  t.el.odemeGiris = girisler;
  const doldur = (sekil) => {
    t.tamOdeme = sekil;
    teslimGuncelle();
  };
  const dugmeler = el("div", "dugmeler");
  const kapsam = el("div", "odeme-kapsam gizli");
  const bugun = dugme("", "", () => {
    t.yalnizBugun = true;
    teslimGuncelle();
  });
  const birlikte = dugme("", "", () => {
    t.yalnizBugun = false;
    teslimGuncelle();
  });
  kapsam.append(bugun, birlikte);
  t.el.kapsam = { kapsam, bugun, birlikte };
  const havale = dugme("Tamamı havale", "", () => doldur("havale"));
  havale.id = "teslim-tamami-havale";
  const nakit = dugme("Tamamı nakit", "", () => doldur("nakit"));
  nakit.id = "teslim-tamami-nakit";
  const veresiye = dugme("Tamamı veresiye", "", () => doldur("veresiye"));
  veresiye.id = "teslim-tamami-veresiye";
  const kartla = dugme("Tamamı kart", "", () => doldur("kart"));
  kartla.id = "teslim-tamami-kart";
  t.el.tamami = { nakit, kart: kartla, havale, veresiye };
  // tur: "yuvarlama" (alttaki 100 TL) ya da "duzHesap" (alttaki 500 TL). Açıkken iki düğmeden yalnız basılan görünür.
  const yuvarlamaBas = (tur) => {
    const guncelS = siraSatiri(t.siraId);
    if (!guncelS) {
      return;
    }
    const hOnce = teslimHesabi(guncelS);
    const eskiToplam = hOnce.ozet.toplam;
    if (t.yuvarlama) {
      t.yuvarlama = null;
      t.indirimKurus = 0;
      t.indirimTl = "";
      t.indirimSebep = "";
      t.yuvarlamaUyari = "";
    } else {
      const secilen = hOnce[tur];
      if (!secilen.uygun) {
        return;
      }
      t.indirimKurus = secilen.farkKurus;
      t.indirimTl = tlKutusu(secilen.farkKurus);
      t.indirimSebep = tur === "duzHesap" ? DUZ_HESAP_SEBEP : KUSURAT_SEBEP;
      t.yuvarlama = {
        tur,
        imza: hOnce.yuvImza,
        farkKurus: secilen.farkKurus,
        hedefKurus: secilen.hedefKurus,
      };
      t.yuvarlamaUyari = "";
    }
    const tlGiris = document.getElementById("teslim-indirim-tl");
    if (tlGiris) {
      tlGiris.value = t.indirimTl;
    }
    const sebepGiris = document.getElementById("teslim-indirim-sebep");
    if (sebepGiris) {
      sebepGiris.value = t.indirimSebep;
    }
    const hSonra = teslimHesabi(guncelS);
    const guncel = yuvarlamaOdemeGuncelle(hOnce.odeme, eskiToplam, hSonra.ozet.toplam);
    if (guncel.guncellendi) {
      const alan = guncel.alan;
      t.odeme[alan] = guncel.odeme[alan] ? tlKutusu(guncel.odeme[alan]) : "0";
      if (girisler[alan]) {
        girisler[alan].value = t.odeme[alan];
      }
    }
    teslimGuncelle();
  };
  const yuvarla = dugme("", "panel-yuvarla-dugme gizli", () => yuvarlamaBas("yuvarlama"));
  yuvarla.id = "teslim-yuvarla";
  yuvarla.setAttribute("aria-pressed", "false");
  t.el.yuvarlaBtn = yuvarla;
  const duzHesap = dugme("", "panel-yuvarla-dugme gizli", () => yuvarlamaBas("duzHesap"));
  duzHesap.id = "teslim-duz-hesap";
  duzHesap.setAttribute("aria-pressed", "false");
  t.el.duzHesapBtn = duzHesap;
  const indirim = dugme(t.indirimAcik ? "İndirimi kapat" : "İndirim", "", () => {
    t.indirimAcik = !t.indirimAcik;
    if (!t.indirimAcik) {
      t.yuvarlama = null;
      t.indirimKurus = 0;
      t.indirimTl = "";
      t.indirimSebep = "";
    }
    const yeniKart = odemeKarti(s);
    kart.replaceWith(yeniKart);
    teslimGuncelle();
    const ilk = document.getElementById("teslim-indirim-tl");
    if (ilk) {
      ilk.focus();
    }
  });
  indirim.id = "teslim-indirim";
  t.el.indirimBtn = indirim;
  dugmeler.classList.add("panel-tamami");
  dugmeler.append(kapsam, nakit, kartla, havale, veresiye);
  const ayarlar = el("div", "panel-odeme-ayar");
  ayarlar.append(yuvarla, duzHesap, indirim);
  const yuvarlamaNot = el("p", "uyari panel-yuvarlama-not gizli", "");
  yuvarlamaNot.id = "teslim-yuvarlama-not";
  yuvarlamaNot.setAttribute("role", "status");
  t.el.yuvarlamaNot = yuvarlamaNot;
  const kutular = el("div", "panel-odeme-kutular");
  t.el.tamamiGrup = dugmeler;
  t.el.solYer = el("div");
  kutular.append(t.el.solYer, ayarlar, satir);
  t.el.odemeKutular = kutular;
  const yagParaYok = el("p", "not panel-yag-para-yok gizli", "Sıkım ücreti yağ ile ödeniyor; para tahsilatı gerekmiyor.");
  yagParaYok.id = "teslim-yag-para-yok";
  t.el.yagParaYok = yagParaYok;
  kart.append(kutular, yuvarlamaNot, yagParaYok);
  if (t.indirimAcik) {
    const indirimAlan = el("div", "panel-indirim-alan");
    const form = el("div", "panel-kasa-satir-form");
    const tl = etiketliGiris("İndirim (TL)", "teslim-indirim-tl", t.indirimTl, { mod: "decimal", yer: "örn. 250" });
    const sebep = etiketliGiris("Sebep (100 TL üstü zorunlu)", "teslim-indirim-sebep", t.indirimSebep, { uzunluk: 80, yer: "boşsa küsurat (< 100 TL)" });
    const uyari = el("p", "hata gizli", "");
    uyari.id = "teslim-indirim-hata";
    uyari.setAttribute("role", "alert");
    t.el.indirimHata = uyari;
    tl.giris.addEventListener("input", () => {
      t.yuvarlama = null;
      t.yuvarlamaUyari = "";
      t.indirimTl = tl.giris.value;
      const okunan = kurusOku(tl.giris.value);
      t.indirimKurus = okunan === null ? 0 : okunan;
      teslimGuncelle();
    });
    sebep.giris.addEventListener("input", () => {
      t.yuvarlama = null;
      t.yuvarlamaUyari = "";
      t.indirimSebep = sebep.giris.value;
      teslimGuncelle();
    });
    form.append(tl.kutu, sebep.kutu);
    indirimAlan.append(form, uyari, el("p", "not", "100 TL altındaki indirimde sebep boşsa \"küsurat\" sayılır. Tarifenin altına inerse patrona \"tarife altı\" uyarısı gider."));
    t.el.indirimAlan = indirimAlan;
    kutular.append(indirimAlan);
  } else {
    t.el.indirimHata = null;
    t.el.indirimAlan = null;
  }
  return kart;
}

/** "Yalnız kaydet" ile tahsilatı yazılmış sıra: yalnız yağ teslimi kalır. */
function kayitliKarti(s, kayitli) {
  const kart = kartBolum("Cari kayıt var · yağ teslimi bekliyor");
  const u = ureticiBul(kayitli[0].uretici_id);
  kart.append(el("p", null, (u ? u.ad : "Üretici") + " · bu sıranın cari kayıtları daha önce yazıldı:"));
  const liste = el("ul", "panel-kasa-kayitli");
  for (const h of kayitli) {
    const tutar = h.cozulemedi ? "" : " · " + (h.yon === "A" ? "alacak " : "borç ") + tlYaz(h.tutar_kurus);
    liste.append(el("li", null, islemMetni(h) + tutar));
  }
  kart.append(liste, el("p", "not", "Şimdi yalnız yağı teslim et. Tutar düzeltmesi üretici kartından ters kayıtla yapılır."));
  k.t.kayitli = kayitli;
  k.t.ureticiId = kayitli[0].uretici_id;
  return kart;
}

/** Hesap özeti, uyarılar ve düğmeler: her girişte yeniden hesaplanır (giriş kutularına dokunulmaz). */
function teslimGuncelle() {
  const t = k.t;
  const s = t ? siraSatiri(t.siraId) : null;
  if (!s || !t.el.hesap) {
    return;
  }
  if (t.kayitli) {
    teslimDigerKayitCiz(s);
    kayitliHesapCiz(s);
    return;
  }
  const yaglaAcik = yaglaOdemeAcikMi(s.hak_yag, ayar().hak_orani);
  if (!yaglaAcik && t.sekil !== "para") {
    t.sekil = "para";
    if (t.el.ucretRadyo && t.el.ucretRadyo.para) {
      t.el.ucretRadyo.para.checked = true;
    }
    if (t.el.karisikKutu) {
      t.el.karisikKutu.classList.add("gizli");
    }
  }
  if (t.el.yagKapali) {
    t.el.yagKapali.classList.toggle("gizli", yaglaAcik);
  }
  if (t.el.ucretRadyo && t.el.ucretEtiket) {
    for (const deger of ["yag", "karisik"]) {
      t.el.ucretRadyo[deger].disabled = !yaglaAcik;
      t.el.ucretEtiket[deger].classList.toggle("pasif", !yaglaAcik);
    }
  }
  if (t.el.sol) {
    t.el.sol.inert = Boolean(t.gonderiliyor);
  }
  const h = teslimHesabi(s);
  if (t.dagitimDokunuldu && !t.kendiDokunuldu && t.el.dagitimGiris) {
    kendiKabiniHesapla(s, t.el.dagitimGiris);
  }
  let hSon = t.dagitimDokunuldu && !t.kendiDokunuldu ? teslimHesabi(s) : h;
  if (t.yuvarlama && t.yuvarlama.imza !== hSon.yuvImza) {
    t.yuvarlama = null;
    t.indirimKurus = 0;
    t.indirimTl = "";
    t.indirimSebep = "";
    t.yuvarlamaUyari = "Ücret, ambalaj ya da kilo değiştiği için yuvarlama kaldırıldı.";
    const tlGiris = document.getElementById("teslim-indirim-tl");
    if (tlGiris) {
      tlGiris.value = "";
    }
    const sebepGiris = document.getElementById("teslim-indirim-sebep");
    if (sebepGiris) {
      sebepGiris.value = "";
    }
    hSon = teslimHesabi(s);
  }
  if (t.kapsamUretici !== t.ureticiId) {
    t.kapsamUretici = t.ureticiId;
    t.yalnizBugun = false;
    t.tamOdeme = null;
  }
  const eskiBorc = Math.max(0, hSon.once);
  const toplam = hSon.ozet.toplam;
  const bugunku = Math.max(0, toplam - eskiBorc);
  if (!eskiBorc) {
    t.yalnizBugun = false;
  }
  const { kapsam, bugun, birlikte } = t.el.kapsam;
  kapsam.classList.toggle("gizli", !eskiBorc);
  bugun.textContent = "Yalnız bugünkü: " + tlYaz(bugunku);
  birlikte.textContent = "Eski borçla birlikte: " + tlYaz(toplam);
  bugun.setAttribute("aria-pressed", String(Boolean(t.yalnizBugun)));
  birlikte.setAttribute("aria-pressed", String(!t.yalnizBugun));
  const seciliTutar = t.yalnizBugun ? bugunku : toplam;
  if (t.tamOdeme) {
    const yeni = tamamiOdeme(seciliTutar, t.tamOdeme);
    yeni.veresiye += t.yalnizBugun ? eskiBorc : 0;
    // Borçsuz teslimde sonraki bidon değişikliği elle girilmiş ödemeyi değiştirmesin.
    if (!eskiBorc) {
      t.tamOdeme = null;
    }
    for (const [ad, kurus] of Object.entries(yeni)) {
      t.odeme[ad] = kurus ? tlKutusu(kurus) : "0";
      t.el.odemeGiris[ad].value = t.odeme[ad];
    }
    hSon = teslimHesabi(s);
  }
  const fiyat = String(yuvarla2(hSon.ucretKg || 0)).replace(".", ",");
  if (t.el.ucretAlt) {
    t.el.ucretAlt.para.textContent = hSon.ucretKg === null || hSon.ucretKg === undefined ? "sıkım ücreti tanımlı değil" : kg(s.kg) + " × " + fiyat + " TL = " + tlYaz(hSon.ucret.tarifeKurus);
    t.el.ucretAlt.yag.textContent = hSon.ucret.hakYag > 0 ? "%" + String(ayar().hak_orani || "").replace(".", ",") + " hak yağı = " + litreYaz(hSon.ucret.hakYag) : "hak yağı oranı yok";
    t.el.ucretAlt.karisik.textContent = "bir kısmı yağ, kalanı para";
  }
  if (t.el.indirimHata) {
    t.el.indirimHata.textContent = hSon.indirimHatasi ? "İndirim tutarını TL olarak yaz (örn. 250 ya da 250,50)." : "";
    t.el.indirimHata.classList.toggle("gizli", !hSon.indirimHatasi);
  }
  if (t.el.tarife) {
    t.el.tarife.classList.toggle("uyari", hSon.ucret.tarifeAlti);
    if (hSon.ucret.tarifeAlti) {
      t.el.tarife.textContent = "Uygulanan ücret " + String(hSon.ucret.uygulananKgUcret).replace(".", ",") + " TL/kg, tarifenin (" + fiyat + " TL/kg) altında. Patrona uyarı gider.";
    } else {
      t.el.tarife.textContent = fiyat + " TL/kg altına inerseniz patrona uyarı gider.";
    }
  }
  dagitimYaz(hSon.dag, hSon.dagitim);
  kapStokYaz();
  if (t.el.yesilOzet) {
    const a = ayar();
    const yesilFiyatVar = a.bidon_yesil_kurus !== null && a.bidon_yesil_kurus !== undefined;
    if (hSon.ambalaj.yesilBidon > 0) {
      const ek = yesilFiyatVar
        ? " · " + tlYaz(a.bidon_yesil_kurus) + "/adet (Ayarlar)"
        : " · fiyat ayarlı değil, tutarı elle yaz (ücretsizse 0)";
      t.el.yesilOzet.textContent = "Yeşil bidon · " + hSon.ambalaj.yesilBidon + " adet" + ek;
    } else {
      t.el.yesilOzet.textContent = yesilFiyatVar
        ? "Yeşil bidon " + tlYaz(a.bidon_yesil_kurus) + "/adet (Ayarlar) · yalnız ambalaj/ücret satırıdır."
        : "Fabrikadan yeşil bidon seçilmedi.";
    }
  }
  teslimDigerKayitCiz(s);
  if (t.el.eksikUyari) {
    if (hSon.onceEksik > 0) {
      t.el.eksikUyari.textContent = "Bu üreticinin " + hSon.onceEksik + " eski kaydı bu cihazın anahtarıyla okunamadı; önceki bakiye eksik olabilir.";
      t.el.eksikUyari.classList.remove("gizli");
    } else {
      t.el.eksikUyari.textContent = "";
      t.el.eksikUyari.classList.add("gizli");
    }
  }
  for (const [ad, btn] of Object.entries(t.el.tamami || {})) {
    const hedef = ad === "veresiye" ? toplam : seciliTutar;
    const secili = hedef > 0 && hSon.odeme[ad] === hedef && hSon.ozet.tamam;
    btn.setAttribute("aria-pressed", String(secili));
  }
  if (t.el.odemeKutular) {
    t.el.odemeKutular.classList.toggle("gizli", hSon.paraKutulariGizli);
    const girilen = hSon.ozet.alinan + hSon.ozet.veresiye;
    t.el.odemeKutular.classList.toggle("kalan-var", girilen > 0 && girilen < hSon.ozet.toplam);
  }
  if (t.el.yagParaYok) {
    t.el.yagParaYok.classList.toggle("gizli", !hSon.paraKutulariGizli);
  }
  if (t.el.indirimBtn) {
    t.el.indirimBtn.classList.toggle("gizli", hSon.ucret.sekil === "yag");
  }
  if (t.el.indirimAlan) {
    t.el.indirimAlan.classList.toggle("gizli", hSon.ucret.sekil === "yag");
  }
  // Elle yazılmış indirim varken yuvarlama önerilmez; basılırsa o indirimi silerdi.
  const elleIndirim = !t.yuvarlama && (hSon.ucret.indirimKurus > 0 || hSon.indirimHatasi);
  for (const [tur, btn] of [["yuvarlama", t.el.yuvarlaBtn], ["duzHesap", t.el.duzHesapBtn]]) {
    if (!btn) {
      continue;
    }
    const aktif = Boolean(t.yuvarlama) && t.yuvarlama.tur === tur;
    const gorunur = aktif || (!t.yuvarlama && !elleIndirim && !hSon.paraKutulariGizli && hSon[tur].uygun);
    btn.classList.toggle("gizli", !gorunur);
    btn.classList.toggle("aktif", aktif);
    btn.setAttribute("aria-pressed", aktif ? "true" : "false");
    btn.textContent = aktif ? "Yuvarlamayı kaldır" : hSon[tur].etiket;
  }
  if (t.el.yuvarlamaNot) {
    t.el.yuvarlamaNot.textContent = t.yuvarlamaUyari || "";
    t.el.yuvarlamaNot.classList.toggle("gizli", !t.yuvarlamaUyari);
  }
  hesapCiz(s, hSon);
}

function dagitimYaz(dag, dagitim) {
  const t = k.t;
  if (!t.el.dagitim) {
    return;
  }
  if (!t.dagitimDokunuldu && t.el.dagitimGiris) {
    for (const [ad, g] of Object.entries(t.el.dagitimGiris)) {
      g.value = dag[ad] ? String(dag[ad]).replace(".", ",") : "0";
    }
  }
  const parca = [];
  if (dag.kapLt) parca.push(litreYaz(dag.kapLt)+" fabrikadan");
  const teneke = Math.floor(sayiOku(dag.teneke));
  const bidon = Math.floor(sayiOku(dag.bidon));
  if (teneke) {
    parca.push(teneke + " × " + TENEKE_LT + " lt");
  }
  if (bidon) {
    parca.push(bidon + " × " + BIDON_LT + " lt");
  }
  if (sayiOku(dag.kendi)) {
    parca.push(litreYaz(sayiOku(dag.kendi)));
  }
  if (sayiOku(dag.emanet)) {
    parca.push(litreYaz(sayiOku(dag.emanet)) + " emanet");
  }
  const durum = dagitim.tamam ? "✓ yağın tamamı dağıtıldı" : "✗ " + (dagitim.fark > 0 ? litreYaz(dagitim.fark) + " dağıtılmadı" : litreYaz(-dagitim.fark) + " fazla");
  let fiyat = "";
  const a = ayar();
  if (!t.kaplar && a.teneke16_kurus !== null && a.teneke16_kurus !== undefined) {
    fiyat = " · teneke " + tlYaz(a.teneke16_kurus) + "/adet (Ayarlar)";
  }
  t.el.dagitim.textContent = (parca.length ? parca.join(" + ") : "0 lt") + " = " + litreYaz(dagitim.toplam) + " · " + durum + fiyat;
  t.el.dagitim.classList.toggle("tamam", dagitim.tamam);
}

export function veresiyeSatirlari({ once, onceEksik, ozet }) {
  const etiket = ozet.veresiye < 0 ? "Hesapta kalan alacak" : "Veresiye yazılacak";
  if (onceEksik || !(once > 0)) {
    return [[etiket, onceEksik ? "Bilinmiyor" : tlYaz(Math.abs(ozet.veresiye))]];
  }
  const yeni = Math.max(0, ozet.toplam - once - ozet.alinan);
  const eski = ozet.veresiye - yeni;
  const satirlar = [[etiket, tlYaz(yeni)]];
  if (eski > 0) {
    satirlar.push(["Eski borç kalıyor", tlYaz(eski)]);
  }
  return satirlar;
}

function hesapSatiri(liste, ad, deger, sinif) {
  const satir = el("div", "panel-hesap-satir" + (sinif ? " " + sinif : ""));
  satir.append(el("span", null, ad), el("strong", null, deger));
  liste.append(satir);
}

const genisTeslim = globalThis.matchMedia?.("(min-width: 1201px)");

function odemeYerlestir() {
  const alan = k.t?.el;
  if (!alan?.sagYer || !alan.tamamiGrup) {
    return;
  }
  const hedef = genisTeslim?.matches ? alan.sagYer : alan.solYer;
  if (alan.tamamiGrup.parentNode !== hedef) {
    const odak = document.activeElement;
    const koru = alan.tamamiGrup.contains(odak);
    hedef.replaceChildren(alan.tamamiGrup);
    if (koru) {
      odak.focus({ preventScroll: true });
    }
  }
}
genisTeslim?.addEventListener?.("change", odemeYerlestir);

function hesapCiz(s, h) {
  const t = k.t;
  const kap = t.el.hesap;
  const alan = t.el;
  if (alan.govdeKap !== kap) {
    alan.govdeKap = kap;
    const govde = el("div", "panel-hesap-govde");
    alan.ustListe = el("div", "panel-hesap-liste");
    alan.sagYer = el("div");
    alan.altListe = el("div", "panel-hesap-liste");
    govde.append(alan.ustListe, alan.sagYer, alan.altListe);
    alan.eylemler = el("div", "hesap-eylemler");
    kap.replaceChildren(el("h3", "panel-hesap-baslik", "Hesap özeti"), govde, alan.eylemler);
  }
  odemeYerlestir();
  alan.tamamiGrup.classList.toggle("gizli", h.paraKutulariGizli);
  alan.ustListe.replaceChildren();
  alan.altListe.replaceChildren();
  let liste = alan.ustListe;
  const litreHata = h.ucret.sekil === "karisik" && !h.ucret.yagOdeme && h.ucret.hatalar[0];
  alan.litreUyari.textContent = litreHata || "";
  alan.litreUyari.hidden = !litreHata;
  const fiyat = String(yuvarla2(h.ucretKg || 0)).replace(".", ",");
  if (h.ucret.sekil === "yag") {
    const baslik = el("div", "teslim-litre");
    baslik.append(el("strong", null, "Teslim " + litreYaz(h.ucret.teslimYag)));
    baslik.append(el("span", null, "çıkan " + litreYaz(s.yag_kg).slice(0, -3) + " − hak " + litreYaz(h.ucret.yagOdeme).slice(0, -3)));
    liste.append(baslik);
    hesapSatiri(liste, "Sıkım ücreti (yağ ile)", litreYaz(h.ucret.yagOdeme));
  } else if (h.ucret.sekil === "karisik") {
    hesapSatiri(liste, "Sıkım ücreti (" + kg(s.kg).replace(" kg", "") + " kg × " + fiyat + ")", tlYaz(h.ucret.tarifeKurus));
    const yagEtiket = h.ucret.yagOdeme > 0 ? "Yağ ile ödenen (" + litreYaz(h.ucret.yagOdeme) + ")" : "Yağ ile ödenen";
    hesapSatiri(liste, yagEtiket, h.ucret.yagKurus > 0 ? "−" + tlYaz(h.ucret.yagKurus) : "0 TL");
  } else {
    hesapSatiri(liste, "Sıkım ücreti (" + kg(s.kg).replace(" kg", "") + " kg × " + fiyat + ")", tlYaz(h.ucret.paraKurus + h.ucret.indirimKurus));
  }
  if (h.ucret.indirimKurus > 0) {
    hesapSatiri(liste, "İndirim", "−" + tlYaz(h.ucret.indirimKurus));
  }
  for (const b of h.ambalaj.kalemler||[]) hesapSatiri(liste,b.ad,tlYaz(b.kurus));
  if (h.ambalaj.teneke) {
    hesapSatiri(liste, "Teneke (" + h.ambalaj.teneke + " adet)", tlYaz(h.ambalaj.tenekeKurus));
  }
  if (h.ambalaj.bidon) {
    hesapSatiri(liste, "Bidon (" + h.ambalaj.bidon + " adet)", tlYaz(h.ambalaj.bidonKurus));
  }
  if (h.ambalaj.yesilBidon) {
    hesapSatiri(
      liste,
      "Yeşil bidon · " + h.ambalaj.yesilBidon + " adet",
      h.yesilTutarHatasi ? "tutar girilmedi" : tlYaz(h.ambalaj.yesilBidonKurus)
    );
  }
  const onceYazi = !t.ureticiId && !t.otomatik ? "— (üretici seçilmedi)" : h.once ? bakiyeYaz(h.once) : "0 TL";
  hesapSatiri(liste, "Önceki bakiye", h.onceEksik > 0 ? "Bilinmiyor" : onceYazi);
  const toplamMetin = litreHata ? "—" : h.onceEksik > 0 ? "Bilinmiyor" : tlYaz(h.ozet.toplam);
  hesapSatiri(liste, "Toplam", toplamMetin, "toplam");
  liste = alan.altListe;
  for (const [ad, adi] of Object.entries(ODEME_SEKILLERI)) {
    if (h.ozet[ad] > 0) {
      hesapSatiri(liste, adi.replace(" (POS)", "") + " alınan", tlYaz(h.ozet[ad]), "alinan");
    }
  }
  if (!h.ozet.alinan) {
    hesapSatiri(liste, "Alınan", "0 TL", "alinan");
  }
  for (const [etiket, tutar] of veresiyeSatirlari(h)) {
    hesapSatiri(liste, etiket, tutar, "cari");
  }
  hesapSatiri(liste, "Teslim edilecek yağ", teslimYagSatirMetni(h.ucret.teslimYag, sayiOku(h.dag.emanet), ayar().yag_birimi), "yag");
  const alt = el("div", "panel-hesap-alt");
  const altOzet = el("div", "panel-hesap-alt-ozet");
  altOzet.append(el("span", null, "Toplam"), el("strong", null, toplamMetin));
  alt.append(altOzet);
  const engel = el("ul", "panel-hesap-engel");
  for (const e of h.teslimEngel) {
    engel.append(el("li", null, e));
  }
  alt.append(engel);
  const teslim = dugme(t.gonderiliyor ? "Yazılıyor…" : "Teslim et ve fiş yazdır", "ana", () => teslimGonder(false));
  teslim.id = "teslim-et-yazdir";
  teslim.disabled = t.gonderiliyor || h.teslimEngel.length > 0;
  alt.append(teslim);
  // YD17 (M3): yazıcı bozuksa teslim yine biter (aynı istek, fiş penceresi açılmaz).
  const fissiz = dugme("Fişsiz teslim et", "panel-hesap-ikincil", () => teslimGonder(false, true));
  fissiz.id = "teslim-fissiz";
  fissiz.disabled = teslim.disabled;
  const kaydet = dugme("Parayı kaydet, yağı sonra ver", "panel-hesap-ikincil", () => teslimGonder(true));
  kaydet.id = "teslim-yalniz-kaydet";
  kaydet.title = "Tahsilatı kaydet; yağ sonra alınacak";
  kaydet.disabled = t.gonderiliyor || h.engel.length > 0;
  const ikinciller = el("div", "panel-hesap-ikinciller");
  ikinciller.append(fissiz, kaydet);
  alan.eylemler.replaceChildren(alt, ikinciller);
}

function kayitliHesapCiz(s) {
  const t = k.t;
  const kap = t.el.hesap;
  const sikim = t.kayitli.find((h) => h.tur === "SIKIM" && !h.cozulemedi);
  const teslimYag = sikim ? yuvarla2(Number(s.yag_kg) - Number(sikim.hak_lt || 0)) : Number(s.yag_kg);
  const dag = t.dagitimDokunuldu ? t.dagitim : varsayilanDagitim(s, teslimYag);
  if (t.kaplar) {
    dag.kapLt = turAmbalaj(t.kaplar,teslimYag-sayiOku(dag.emanet)).kapLt;
    if (!t.dagitimDokunuldu) dag.kendi = Math.max(0,yuvarla2(teslimYag-dag.kapLt));
  }
  const dagitim = yagDagitimi(dag, teslimYag);
  dagitimYaz(dag, dagitim);
  kap.textContent = "";
  kap.append(el("h3", "panel-hesap-baslik", "Hesap özeti"));
  const govde = el("div", "panel-hesap-govde");
  const liste = el("div", "panel-hesap-liste");
  const durum = bakiye(t.kayitli);
  if (durum.eksik) {
    hesapSatiri(liste, "Ödeme", "Bilgi yüklenemedi", "toplam");
  } else {
    for (const { h, duzeltildi, ters } of ekstre(t.kayitli)) {
      if (h.tur === "TAHSILAT" && !duzeltildi && !ters) {
        hesapSatiri(liste, "Ödenen · " + (ODEME_SEKILLERI[h.sekil] || "Yöntem bilinmiyor"), tlYaz(h.tutar_kurus));
      }
    }
    hesapSatiri(liste, "Sıra bakiyesi", bakiyeYaz(durum.kurus) || "0", "toplam");
  }
  const toplam = bakiye(ureticininHareketleri(k.hareketler, t.ureticiId));
  const bakiyeYazi = toplam.eksik ? "Bilinmiyor" : bakiyeYaz(toplam.kurus);
  hesapSatiri(liste, "Güncel bakiye", bakiyeYazi, "toplam");
  hesapSatiri(liste, "Teslim edilecek yağ", teslimYagSatirMetni(teslimYag, sayiOku(dag.emanet), ayar().yag_birimi), "yag");
  govde.append(liste);
  kap.append(govde);
  const alt = el("div", "panel-hesap-alt");
  const altOzet = el("div", "panel-hesap-alt-ozet");
  altOzet.append(el("span", null, "Güncel bakiye"), el("strong", null, bakiyeYazi));
  alt.append(altOzet);
  if (!dagitim.tamam) {
    const engel = el("ul", "panel-hesap-engel");
    engel.append(el("li", null, "Yağ dağıtımı çıkan yağı tutmuyor."));
    alt.append(engel);
  }
  const teslim = dugme(t.gonderiliyor ? "Yazılıyor…" : "Yağı teslim et ve fiş yazdır", "ana", () => kayitliTeslim(s, teslimYag));
  teslim.id = "teslim-et-yazdir";
  teslim.disabled = t.gonderiliyor || !dagitim.tamam || durum.eksik > 0 || toplam.eksik > 0;
  alt.append(teslim);
  // YD17 (M3): yazıcı bozuksa teslim yine biter (aynı istek, fiş penceresi açılmaz).
  const fissiz = dugme("Fişsiz teslim et", "panel-hesap-ikincil", () => kayitliTeslim(s, teslimYag, true));
  fissiz.id = "teslim-fissiz";
  fissiz.disabled = teslim.disabled;
  const ikinciller = el("div", "panel-hesap-ikinciller");
  ikinciller.append(fissiz);
  kap.append(alt, ikinciller);
}

/** Satırların içeriği (şifrelenmeden önce) ve fiş için hesap. */
function teslimIcerigi(s, h) {
  const t = k.t;
  const nesneler = teslimHareketleri({
    siraNo: s.sira_no,
    kg: s.kg,
    ucretKg: h.ucretKg,
    yag: s.yag_kg,
    ucret: h.ucret,
    ambalaj: h.ambalaj,
    dagitim: { kendi: sayiOku(h.dag.kendi), emanet: sayiOku(h.dag.emanet) },
    odeme: h.ozet,
    indirimSebep: h.indirimSebepSon,
  });
  const ambalaj = [...(h.ambalaj.kalemler||[])];
  if (h.ambalaj.teneke) {
    ambalaj.push({ ad: "Teneke (" + h.ambalaj.teneke + " adet)", kurus: h.ambalaj.tenekeKurus });
  }
  if (h.ambalaj.bidon) {
    ambalaj.push({ ad: "Bidon (" + h.ambalaj.bidon + " adet)", kurus: h.ambalaj.bidonKurus });
  }
  if (h.ambalaj.yesilBidon) {
    ambalaj.push({ ad: "Yeşil bidon · " + h.ambalaj.yesilBidon + " adet", kurus: h.ambalaj.yesilBidonKurus });
  }
  const odemeler = Object.entries(ODEME_SEKILLERI).filter(([ad]) => h.ozet[ad] > 0).map(([ad, adi]) => ({ ad: adi.replace(" (POS)", ""), kurus: h.ozet[ad] }));
  const ucretKgSayi = h.ucretKg !== null && h.ucretKg !== undefined ? Number(h.ucretKg) : null;
  const sikimYazi = ucretKgSayi !== null && Number.isFinite(ucretKgSayi) && ucretKgSayi > 0
    ? "Sıkım ücreti (" + kg(s.kg) + " × " + String(yuvarla2(ucretKgSayi)).replace(".", ",") + " TL)"
    : "Sıkım ücreti";
  const hesap = {
    sikimYazi,
    sikimKurus: h.ucret.sekil === "yag" ? 0 : h.ucret.sekil === "karisik" ? h.ucret.tarifeKurus : h.ucret.paraKurus + h.ucret.indirimKurus,
    yagOdeme: h.ucret.yagOdeme,
    yagKurus: h.ucret.yagKurus || 0,
    indirimKurus: h.ucret.indirimKurus,
    ambalaj,
    oncekiKurus: h.once,
    toplamKurus: h.ozet.toplam,
    odemeler,
    cariyeKurus: h.ozet.veresiye > 0 ? h.ozet.veresiye : 0,
    yeniBakiyeKurus: h.ozet.yeniBakiye,
    bakiyeTarihi: k.cariSakli && k.cariZamani ? k.cariZamani : null,
  };
  return { nesneler, hesap };
}

function fisDagitimBilgisi(dag) {
  if (!dag) {
    return null;
  }
  return {
    teneke: Math.floor(sayiOku(dag.teneke)),
    bidon: Math.floor(sayiOku(dag.bidon)),
    kendi: yuvarla2(sayiOku(dag.kendi)),
    emanet: yuvarla2(sayiOku(dag.emanet)),
  };
}

/** YD17.3 (H5): Tek satır teslim bildirimi metni ("Sıra 7 teslim edildi"). Eylem: "· Geri al". */
export function teslimBildirimMetni(siraNo) {
  return "Sıra " + siraNo + " teslim edildi";
}

function fisBas(s, ad, teslimAni, hesap, yagOdeme, ek) {
  const v = k.veri;
  const u = ek && ek.ureticiId ? ureticiBul(ek.ureticiId) : null;
  sonucFisiYazdir({
    fabrika: v.yaghane.ad,
    kisaAd: v.yaghane.kisa_ad,
    siraNo: s.sira_no,
    kod: s.kod,
    ad: (u && !u.cozulemedi ? u.ad : ad) || "",
    koy: u && !u.cozulemedi ? u.koy || "" : "",
    kap: s.kap,
    kasa: s.kasa,
    kg: s.kg,
    yag: s.yag_kg,
    birim: v.ayar.yag_birimi,
    asit: s.asit,
    hakYag: yagOdeme || 0,
    ucretKg: s.ucret_kg,
    teslim: teslimAni,
    zaman: s.bitis || v.simdi,
    dagitim: ek ? ek.dagitim || null : null,
    ...kantarFisEkBilgi(s),
    hesap,
  });
}

async function teslimKartiAc(t, s) {
  t.gonderiliyor = true;
  t.el.sol.inert = true;
  teslimGuncelle();
  try {
    if (!await cariYukle() || k.cariSakli || cevrimdisiAcik()) {
      mesaj("Üretici listesi doğrulanamadı. İnterneti kontrol edip yeniden deneyin.", "hata");
      return false;
    }
    if (k.t !== t) {
      return false;
    }
    const guncel = siraSatiri(t.siraId);
    if (!guncel || guncel.teslim || guncel.bitis !== t.kontrol.bitis || guncel.kg !== t.kontrol.kg ||
        guncel.yag_kg !== t.kontrol.yag_kg || guncel.ad_sifreli !== s.ad_sifreli || siraHareketleri(s.id).length) {
      mesaj("Sıra değişti. Teslim ekranını yeniden açın.", "uyari");
      return false;
    }
    const kayit = t.yeniOp.op && k.ureticiler.find((u) =>
      u.op_id === t.yeniOp.op && !u.cozulemedi && aramaAnahtari(u.ad) === aramaAnahtari(t.ad)
    );
    if (!kayit && !teslimKartSecimi(k.ureticiler, t.ad, guncel.uretici_id, k.ureticilerYuklendi).otomatik) {
      t.otomatik = false;
      t.adaylar = ayniAdliUreticiler(k.ureticiler, t.ad);
      t.secimAcik = true;
      mesaj("Üretici listesi değişti. Kartı kontrol edip seçin.", "uyari");
      return false;
    }
    const r = kayit || await ureticiEkle(t.ad.trim(), "", t.yeniOp);
    if (k.t !== t) {
      return false;
    }
    if (!r.id) {
      mesaj("Kart doğrulanamadı. Teslim başlatılmadı. " + r.hata, "hata");
      return false;
    }
    t.ureticiId = r.id;
    t.otomatik = false;
    if (!ureticiBul(r.id)) {
      k.ureticiler.push({ id: r.id, ad: t.ad, koy: "" });
    }
    return true;
  } catch {
    mesaj("Kart doğrulanamadı. Teslim başlatılmadı. Yeniden deneyin.", "hata");
    return false;
  } finally {
    t.gonderiliyor = false;
    t.el.sol.inert = false;
    if (k.t === t) {
      ureticiSecimiCiz(s);
      teslimGuncelle();
    }
  }
}

/**
 * Teslim et (tek istek, tek batch) ya da Yalnız kaydet (her satır POST /cari; teslim yok). İşlem kimlikleri form
 * değişmedikçe aynı kalır: yarıda kalan "Yalnız kaydet" yeniden denenince yazılmış satır ikinci kez yazılmaz.
 */
async function teslimGonder(yalnizKaydet, fissiz = false) {
  const t = k.t;
  const s = t && siraSatiri(t.siraId);
  if (!s || t.gonderiliyor) {
    return;
  }
  const yaglaAcik = yaglaOdemeAcikMi(s.hak_yag, ayar().hak_orani);
  if (!yaglaAcik && t.sekil !== "para") {
    t.sekil = "para";
    if (t.el.ucretRadyo && t.el.ucretRadyo.para) {
      t.el.ucretRadyo.para.checked = true;
    }
    if (t.el.karisikKutu) {
      t.el.karisikKutu.classList.add("gizli");
    }
  }
  if (t.el.yagKapali) {
    t.el.yagKapali.classList.toggle("gizli", yaglaAcik);
  }
  if (t.el.ucretRadyo && t.el.ucretEtiket) {
    for (const deger of ["yag", "karisik"]) {
      t.el.ucretRadyo[deger].disabled = !yaglaAcik;
      t.el.ucretEtiket[deger].classList.toggle("pasif", !yaglaAcik);
    }
  }
  if (s.teslim || s.bitis !== t.kontrol.bitis || s.kg !== t.kontrol.kg || s.yag_kg !== t.kontrol.yag_kg) {
    mesaj("Kayıt değişti. Teslim ekranını yeniden açıp tartımı kontrol edin.", "uyari");
    return;
  }
  let h = teslimHesabi(s);
  if ((yalnizKaydet ? h.engel : h.teslimEngel).length) {
    return;
  }
  if (t.otomatik) {
    if (!await teslimKartiAc(t, s) || k.t !== t) {
      return;
    }
    const son = siraSatiri(t.siraId);
    if (!son || son.teslim || son.bitis !== t.kontrol.bitis || son.kg !== t.kontrol.kg ||
        son.yag_kg !== t.kontrol.yag_kg || son.ad_sifreli !== s.ad_sifreli ||
        (son.uretici_id && Number(son.uretici_id) !== Number(t.ureticiId)) || siraHareketleri(s.id).length) {
      mesaj("Sıra değişti. Teslim ekranını yeniden açın.", "uyari");
      return;
    }
    h = teslimHesabi(son);
    if ((yalnizKaydet ? h.engel : h.teslimEngel).length) {
      return;
    }
  }
  const { nesneler, hesap } = teslimIcerigi(s, h);
  if (!yalnizKaydet) {
    // YD32: üretici kartında "yağı teslim edildi" yazar (şifreli içerikte; teslim geri alınırsa satır da düşer).
    nesneler[0].teslim = true;
  }
  const iz = JSON.stringify([t.ureticiId, nesneler]);
  if (t.oplarIzi !== iz) {
    t.oplar = nesneler.map(() => islemKimligi());
    t.teslimOp = islemKimligi();
    t.oplarIzi = iz;
  }
  t.gonderiliyor = true;
  teslimGuncelle();
  const uygulanan = h.ucret.uygulananKgUcret;
  try {
    if (yalnizKaydet) {
      for (let i = 0; i < nesneler.length; i++) {
        const ek = { ...t.kontrol, sira_id: s.id, ilk_op: t.oplar[0] };
        if (i === 0 && uygulanan !== null) {
          ek.uygulanan_kg_ucret = uygulanan;
        }
        const r = await cariYaz(t.ureticiId, t.oplar[i], nesneler[i], ek, null, "yalnız kaydet");
        if (r.hata) {
          mesaj(i + "/" + nesneler.length + " satır yazıldı. " + r.hata, "hata");
          return;
        }
      }
      mesaj("Sıra " + s.sira_no + " · tahsilat kaydedildi; yağ teslimi bekliyor." + (cevrimdisiAcik() || kuyruktakiCariSatirlari(dp()).some((x) => t.oplar.includes(x.op_id)) ? " Çevrimdışı: internet gelince gönderilecek." : ""));
    } else {
      const hareketler = [];
      const kasa = [];
      const defter = kasaDefteriVar();
      for (let i = 0; i < nesneler.length; i++) {
        const veriSifreli = await kayitSifrele(veriAnahtari(), kisaAd(), "cari_hareket", t.oplar[i], nesneler[i]);
        const satir = { op_id: t.oplar[i], veri_sifreli: veriSifreli };
        if (defter) {
          satir.tahsilat = kasaliTahsilatMi(nesneler[i]);
        }
        hareketler.push(satir);
        if (defter && satir.tahsilat) {
          const kOp = kasaOpu(t.oplar[i]);
          const kn = cariKasaNesnesi(nesneler[i], "teslim");
          kasa.push({ op_id: kOp, cari_op: t.oplar[i], veri_sifreli: await kayitSifrele(veriAnahtari(), kisaAd(), "kasa_hareket", kOp, kn) });
        }
      }
      const govde = { ...t.kontrol, op_id: t.teslimOp, uretici_id: t.ureticiId, hareketler };
      if (defter) {
        govde.kasa = kasa;
      }
      if (uygulanan !== null) {
        govde.uygulanan_kg_ucret = uygulanan;
      }
      teslimStokEkle(govde, {
        teslimOp: t.teslimOp,
        hakLt: h.ucret.yagOdeme,
        emanetLt: sayiOku(h.dag.emanet),
        bidonlar:h.ambalaj.kalemler,
        teneke16: h.ambalaj.teneke,
        bidon5: h.ambalaj.bidon,
        bidonYesil: h.ambalaj.yesilBidon,
      });
      const fisEk = { ureticiId: t.ureticiId, dagitim: fisDagitimBilgisi(h.dag) };
      const r = await api("/api/yaghane/sira/" + s.id + "/teslim", "POST", govde).catch(() => null);
      if (!r && k.yardim.paraBeklet && k.yardim.paraBeklet({ yol: "/api/yaghane/sira/" + s.id + "/teslim", govde, ozet: "Teslim · kod " + s.kod, basari: async (c) => {
        if (!fissiz) {
          fisBas(s, t.ad, c.body.teslim, hesap, h.ucret.yagOdeme, fisEk);
        }
        await teslimSonra(s.id, teslimBildirimMetni(s.sira_no));
      } })) {
        return;
      }
      if (!r && paraKuyrugaAlinir()) {
        await teslimKuyruga(s, govde, () => {
          if (!fissiz) {
            fisBas(s, t.ad, Date.now(), hesap, h.ucret.yagOdeme, fisEk);
          }
        });
        return;
      }
      if (!r || r.status !== 200) {
        mesaj("Teslim uygulanmadı. " + ((r && r.body && r.body.mesaj) || "İnternet yok; yeniden dene (aynı kayıt iki kez yazılmaz)."), "hata");
        return;
      }
      if (!fissiz) {
        fisBas(s, t.ad, r.body.teslim, hesap, h.ucret.yagOdeme, fisEk);
      }
      stokOnbellekTemizle();
      if (k.yardim.kasaTemizle) {
        k.yardim.kasaTemizle();
      }
      mesaj(teslimBildirimMetni(s.sira_no), "bilgilendirme", { href: "#bitenler", etiket: "· Geri al", teslimSiraId: s.id });
    }
    k.t = null;
    stokOnbellekTemizle();
    if (k.yardim.kasaTemizle) {
      k.yardim.kasaTemizle();
    }
    await cariYukle();
    if (k.yardim.yenile) {
      await k.yardim.yenile();
    }
    window.location.hash = "#teslim";
  } finally {
    if (k.t) {
      k.t.gonderiliyor = false;
      teslimGuncelle();
    }
  }
}

function kayitliFisBilgisi(s, t, teslimAni, teslimYag, kayitDag, fisEk) {
  const odeme = siraOdemeDurumu({ ...s, teslim: teslimAni, uretici_id: t.ureticiId });
  if (odeme && odeme.okunabilir) {
    return {
      hesap: odeme.hesap,
      hakYag: odeme.hakYag,
      ek: { ureticiId: t.ureticiId, dagitim: odeme.dagitim || fisDagitimBilgisi(kayitDag) },
    };
  }
  const sikim = t.kayitli.find((h) => h.tur === "SIKIM" && !h.cozulemedi);
  const bak = ureticiBakiyesi(t.ureticiId);
  return {
    hesap: {
      sikimYazi: "Sıkım ücreti (kayıtlı)",
      sikimKurus: sikim ? sikim.tutar_kurus : 0,
      yagOdeme: sikim ? sikim.hak_lt : 0,
      ambalaj: [],
      oncekiKurus: 0,
      toplamKurus: bak,
      odemeler: [],
      cariyeKurus: 0,
      yeniBakiyeKurus: bak,
    },
    hakYag: Number(s.yag_kg) - teslimYag,
    ek: fisEk,
  };
}

async function kayitliTeslim(s, teslimYag, fissiz = false) {
  const t = k.t;
  const toplam = bakiye(ureticininHareketleri(k.hareketler, t.ureticiId));
  if (t.gonderiliyor || bakiye(t.kayitli).eksik || toplam.eksik || t.siraId !== s.id) {
    return;
  }
  t.teslimOp = t.teslimOp || islemKimligi();
  t.gonderiliyor = true;
  teslimGuncelle();
  try {
    const govde = { ...t.kontrol, op_id: t.teslimOp, uretici_id: t.ureticiId, hareketler: [] };
    if (kasaDefteriVar()) {
      govde.kasa = [];
    }
    const kayitDag = t.dagitimDokunuldu ? t.dagitim : varsayilanDagitim(s, teslimYag);
    if (t.kaplar) {
      kayitDag.kapLt = turAmbalaj(t.kaplar,teslimYag-sayiOku(kayitDag.emanet)).kapLt;
      if (!t.dagitimDokunuldu) kayitDag.kendi = Math.max(0,yuvarla2(teslimYag-kayitDag.kapLt));
    }
    const kayitHak = yuvarla2(Math.max(0, Number(s.yag_kg) - teslimYag));
    const fisEk = { ureticiId: t.ureticiId, dagitim: fisDagitimBilgisi(kayitDag) };
    const kayitYesil = t.kayitli
      .filter((x) => x && !x.cozulemedi && !x.silindi && x.tur === "TENEKE" && x.kap === "bidon_yesil")
      .reduce((top, x) => top + Math.max(0, Math.floor(Number(x.adet) || 0)), 0);
    const yesilAdet = kayitYesil > 0 ? kayitYesil : Math.max(0, Math.floor(Number(s.dolum && s.dolum.yesil_fabrika_adet) || 0));
    teslimStokEkle(govde, {
      teslimOp: t.teslimOp,
      hakLt: kayitHak,
      emanetLt: sayiOku(kayitDag.emanet),
      bidonlar:turAmbalaj(t.kaplar||[]).kalemler,
      teneke16: Math.floor(sayiOku(kayitDag.teneke)),
      bidon5: Math.floor(sayiOku(kayitDag.bidon)),
      bidonYesil: yesilAdet,
    });
    const r = await api("/api/yaghane/sira/" + s.id + "/teslim", "POST", govde).catch(() => null);
    if (!r && !k.yardim.paraBeklet) {
      await teslimKuyruga(s, govde, null);
      return;
    }
    if (!r && k.yardim.paraBeklet && k.yardim.paraBeklet({ yol: "/api/yaghane/sira/" + s.id + "/teslim", govde, ozet: "Teslim · kod " + s.kod, basari: async (c) => {
      const fb = kayitliFisBilgisi(s, t, c.body.teslim, teslimYag, kayitDag, fisEk);
      if (!fissiz) {
        fisBas(s, t.ad, c.body.teslim, fb.hesap, fb.hakYag, fb.ek);
      }
      await teslimSonra(s.id, teslimBildirimMetni(s.sira_no));
    } })) {
      return;
    }
    if (!r || r.status !== 200) {
      mesaj("Teslim uygulanmadı. " + ((r && r.body && r.body.mesaj) || "İnternet yok; yeniden dene."), "hata");
      return;
    }
    const fb = kayitliFisBilgisi(s, t, r.body.teslim, teslimYag, kayitDag, fisEk);
    if (!fissiz) {
      fisBas(s, t.ad, r.body.teslim, fb.hesap, fb.hakYag, fb.ek);
    }
    mesaj(teslimBildirimMetni(s.sira_no), "bilgilendirme", { href: "#bitenler", etiket: "· Geri al" });
    k.t = null;
    stokOnbellekTemizle();
    if (k.yardim.kasaTemizle) {
      k.yardim.kasaTemizle();
    }
    await cariYukle();
    if (k.yardim.yenile) {
      await k.yardim.yenile();
    }
    window.location.hash = "#teslim";
  } finally {
    if (k.t) {
      k.t.gonderiliyor = false;
      teslimGuncelle();
    }
  }
}

/**
 * YD19 (Ç3, T4/T5): internet yokken teslim cihaz kuyruğuna girer (aynı sıra ikinci kez girmez). Fiş "teslim kaydı"
 * olarak basılır; sunucu kabul etmezse (başka cihaz teslim ettiyse) kayıt "Çakışan kayıtlar"a düşer, sessizce kaybolmaz.
 */
async function teslimKuyruga(s, govde, fis) {
  if (kuyruktaTeslimVar(dp(), s.id)) {
    mesaj("Sıra " + s.sira_no + " teslimi zaten bekliyor; internet gelince gönderilecek.", "uyari");
    return;
  }
  paraKuyruga(dp(), k.veri, { tur: "teslim", id: s.id, yol: "/api/yaghane/sira/" + s.id + "/teslim", govde, ozet: "Teslim · sıra " + s.sira_no + " · kod " + s.kod });
  if (fis) {
    fis();
  }
  if (k.t && k.t.siraId === s.id) {
    k.t = null;
  }
  await cariKuyrukYansit();
  mesaj("Sıra " + s.sira_no + " teslimi çevrimdışı kaydedildi; internet gelince gönderilecek.", "uyari");
  if (k.yardim.yerelYenile) {
    k.yardim.yerelYenile();
  }
  if (window.location.hash === "#teslim/" + s.id) {
    window.location.hash = "#teslim";
  }
}

async function teslimSonra(siraId, metin) {
  mesaj(metin, "bilgilendirme", { href: "#bitenler", etiket: "· Geri al", teslimSiraId: siraId });
  if (k.t && k.t.siraId === siraId) {
    k.t = null;
  }
  await cariYukle();
  stokOnbellekTemizle();
  if (k.yardim.kasaTemizle) {
    k.yardim.kasaTemizle();
  }
  if (k.yardim.yenile) {
    await k.yardim.yenile();
  }
  if (window.location.hash === "#teslim/" + siraId) {
    window.location.hash = "#teslim";
  }
}
// ---------------------------------------------------------------- Üreticiler (#ureticiler)

function ureticilerCiz(kap) {
  baslik(k.tahsilatSecimi ? "Tahsilat için üretici seçin" : "Üreticiler", null);
  kap.textContent = "";
  let bant;
  if (k.tahsilatSecimi) {
    bant = el("p", "panel-kasa-secim", "Borçlular ilk sırada. Üreticiyi seçince tahsilat formu açılır. ");
    bant.id = "tahsilat-secim-bant";
    bant.append(dugme("Vazgeç", "", () => {
      k.tahsilatSecimi = false;
      ureticilerCiz(kap);
    }));
  }
  const l = k.liste;
  const ust = el("div", "panel-kasa-arac");
  const ara = etiketliGiris("Üretici ara (ad ya da köy)", "ureticiler-ara", l.ara, { yer: "örn. Yukarıköy" });
  const yeni = dugme("+ Yeni üretici", bant ? "kucuk" : "ana", () => {
    l.yeniAcik = !l.yeniAcik;
    ureticilerCiz(kap);
    const ilk = document.getElementById("ureticiler-yeni-ad");
    if (ilk) {
      ilk.focus();
    }
  });
  yeni.id = "ureticiler-yeni";
  ust.append(ara.kutu);
  if (bant) {
    ust.append(bant);
  } else {
    ust.append(yeni);
  }
  kap.append(ust);
  if (l.yeniAcik) {
    kap.append(ureticiFormu(kap));
  }
  const tablo = el("table", "kart-tablo panel-kasa-tablo");
  const bas = el("tr");
  const koyVar = k.ureticiler.some((u) => u.koy);
  const okunamayan = okunamayanHaritasi(k.hareketler);
  for (const ad of ["Üretici", ...(koyVar ? ["Köy"] : []), "Borcu", "Bu sezon sıkım"]) {
    bas.append(el("th", null, ad));
  }
  const thead = el("thead");
  thead.append(bas);
  const govde = el("tbody");
  tablo.append(thead, govde);
  const eksikSayisi = bakiye(k.hareketler).eksik;
  if (eksikSayisi) {
    kap.append(okunamayanUyarisi(eksikSayisi, "Bu kişilerin borcu \"Bilinmiyor\" yazar."));
  }
  const kutu = el("div", "tablo-kutu");
  kutu.append(tablo);
  kap.append(kutu);
  if (bant) {
    kap.append(yeni);
  }
  const bakiyeler = bakiyeHaritasi(k.hareketler);
  const doldur = () => {
    govde.textContent = "";
    const borclu = u => bant && !okunamayan.get(Number(u.id)) && bakiyeler.get(Number(u.id)) > 0;
    const liste = ureticiAra(k.ureticiler, l.ara).sort((a, b) => {
      return Number(Boolean(borclu(b))) - Number(Boolean(borclu(a))) || a.ad.localeCompare(b.ad, "tr");
    });
    for (const u of liste) {
      const tr = el("tr");
      const ad = el("td", "ad");
      ad.append(baglanti("#uretici/" + u.id, u.ad));
      ad.append(...telefonMaskesi(u));
      const b = bakiyeler.get(Number(u.id)) || 0;
      const oz = ureticiOzeti(ureticininHareketleri(k.hareketler, u.id), Date.now());
      tr.append(ad);
      if (koyVar) {
        tr.append(el("td", "bilgi-h", u.koy || ""));
      }
      tr.append(borcHucresi(b, okunamayan.get(Number(u.id))), el("td", "bilgi-h", oz.sikim ? oz.sikim + " kez" : ""));
      govde.append(tr);
    }
    if (!liste.length) {
      const tr = el("tr");
      const td = el("td", "not", k.ureticiler.length ? "Eşleşen üretici yok." : "Henüz üretici yok. Teslim ekranında ya da \"+ Yeni üretici\" ile eklenir.");
      td.colSpan = koyVar ? 4 : 3;
      tr.append(td);
      govde.append(tr);
    }
  };
  ara.giris.addEventListener("input", () => {
    l.ara = ara.giris.value;
    doldur();
  });
  doldur();
}

function ureticiFormu(kap) {
  const l = k.liste;
  const form = el("form", "kart panel-kasa-satir-form");
  form.noValidate = true;
  const adG = etiketliGiris("Ad soyad", "ureticiler-yeni-ad", "");
  adKutusuBagla(adG.giris);
  const koyG = etiketliGiris("Köy (isteğe bağlı)", "ureticiler-yeni-koy", "", { uzunluk: 40 });
  const kaydet = el("button", "ana", "Üreticiyi ekle");
  kaydet.type = "submit";
  form.append(adG.kutu, koyG.kutu, kaydet);
  form.append(el("p", "not", "Telefon gerekmez; istersen sonra kartına eklersin."));
  form.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    const varOlan = (u) => {
      l.yeniAcik = false;
      window.location.hash = "#uretici/" + u.id;
    };
    if (!ayniAdSorusu(form, kaydet, adG.giris.value, varOlan, koyG.giris)) {
      return;
    }
    kaydet.disabled = true;
    const r = await ureticiEkle(adG.giris.value, koyG.giris.value, l.bekleyen);
    kaydet.disabled = false;
    if (r.hata) {
      mesaj(r.hata, "hata");
      return;
    }
    l.yeniAcik = false;
    mesaj("Üretici eklendi.");
    ureticilerCiz(kap);
  });
  return form;
}

// ---------------------------------------------------------------- Cari hesaplar (#cari)

function cariCiz(kap) {
  baslik("Veresiye defteri", null);
  kap.textContent = "";
  const simdi = Date.now();
  const b = borclular(k.ureticiler, k.hareketler, simdi, ayar().gun_baslangic);
  const otuzGecen = borclulariSuz(b.liste, "otuz");
  const gosterilen = borclulariSuz(b.liste, k.cariFiltre);
  const eksik = bakiye(k.hareketler).eksik;
  const kartlar = el("div", "panel-ozet-kartlar");
  const kart = (ad, deger, alt) => {
    const a = el("article", "panel-ozet-kart");
    a.append(el("h3", "panel-ozet-kart-ad", ad), el("p", "panel-ozet-deger", deger));
    if (alt) {
      a.append(el("p", "panel-ozet-alt", alt));
    }
    return a;
  };
  kartlar.append(
    kart("Toplam veresiye", tlYaz(b.toplam), eksik ? "en az; açılmayan kayıtlar hariç" : "borçlu üreticilerin toplamı"),
    kart("Borçlu üretici", String(b.liste.length), k.ureticiler.length + " üreticiden" + (otuzGecen.length ? " · " + otuzGecen.length + " kişi >" + BORC_YASI_ESIK_GUN + " gün" : ""))
  );
  kap.append(kartlar);
  if (eksik) {
    kap.append(okunamayanUyarisi(eksik, okunamayanHaritasi(k.hareketler).size + " kişinin borcu bu toplamda eksik olabilir."));
  }
  const suzgec = el("div", "panel-kasa-filtreler");
  suzgec.id = "cari-suzgec";
  const hepsiBtn = dugme("Tümü (" + b.liste.length + ")", "panel-cip-dugme", () => {
    k.cariFiltre = "hepsi";
    cariCiz(kap);
  });
  hepsiBtn.id = "cari-filtre-hepsi";
  hepsiBtn.setAttribute("aria-pressed", k.cariFiltre !== "otuz" ? "true" : "false");
  const otuzBtn = dugme("30 günü geçenler (" + otuzGecen.length + ")", "panel-cip-dugme", () => {
    k.cariFiltre = "otuz";
    cariCiz(kap);
  });
  otuzBtn.id = "cari-filtre-otuz";
  otuzBtn.setAttribute("aria-pressed", k.cariFiltre === "otuz" ? "true" : "false");
  suzgec.append(hepsiBtn, otuzBtn);
  kap.append(suzgec);

  const tablo = el("table", "kart-tablo panel-kasa-tablo");
  const bas = el("tr");
  const koyVar = gosterilen.some((x) => x.uretici.koy);
  const okunamayan = okunamayanHaritasi(k.hareketler);
  const sutunlar = ["Üretici", ...(koyVar ? ["Köy"] : []), "Borcu", "Kaç gündür borçlu", "Son ödeme", ""];
  for (const ad of sutunlar) {
    bas.append(el("th", null, ad));
  }
  const thead = el("thead");
  thead.append(bas);
  const govde = el("tbody");
  for (const x of gosterilen) {
    const tr = el("tr");
    const ad = el("td", "ad");
    ad.append(baglanti("#uretici/" + x.uretici.id, x.uretici.ad));
    ad.append(...telefonMaskesi(x.uretici));
    const oz = ureticiOzeti(ureticininHareketleri(k.hareketler, x.uretici.id), simdi);
    let yasYazi = "–";
    if (x.borcYasiGun !== null && x.borcYasiGun !== undefined) {
      yasYazi = x.borcYasiGun === 0 ? "Bugün" : x.borcYasiGun + " gündür";
    }
    const yasSinif = x.borcYasiGun !== null && x.borcYasiGun > BORC_YASI_ESIK_GUN ? "panel-kasa-b" : null;
    const tahsil = dugme("Tahsilat al", "kucuk", () => {
      k.tahsilatSecimi = true;
      window.location.hash = "#uretici/" + x.uretici.id;
    });
    const tahsilHucre = el("td", "panel-kasa-tahsil");
    tahsilHucre.append(tahsil);
    const yasHucre = el("td", "bilgi-h" + (yasSinif ? " " + yasSinif : ""), yasYazi);
    const odemeHucre = el("td", "bilgi-h", oz.sonOdeme ? uzunTarih(oz.sonOdeme) : "Hiç ödemedi");
    if (oz.sonOdeme) {
      odemeHucre.dataset.etiket = "Son ödeme";
    }
    tr.append(ad);
    if (koyVar) {
      tr.append(el("td", "bilgi-h", x.uretici.koy || ""));
    }
    tr.append(borcHucresi(x.bakiye, okunamayan.get(Number(x.uretici.id))), yasHucre, odemeHucre, tahsilHucre);
    govde.append(tr);
  }
  if (!gosterilen.length) {
    const tr = el("tr");
    const td = el("td", "not", k.cariFiltre === "otuz" ? "30 günü geçen borçlu üretici yok." : "Borçlu üretici yok.");
    td.colSpan = sutunlar.length;
    tr.append(td);
    govde.append(tr);
  }
  tablo.append(thead, govde);
  const kutu = el("div", "tablo-kutu");
  kutu.append(tablo);
  kap.append(kutu);
}

// ---------------------------------------------------------------- Üretici kartı (#uretici/:id)

function kartDurumu(id) {
  if (!k.kart || k.kart.id !== id) {
    k.kart = { id, filtre: "hepsi", duzeltme: false, secili: null, sebep: "", tahsilat: false, tahsilOp: null, tersOp: null };
  }
  return k.kart;
}

function ureticiKartCiz(kap, id) {
  const u = ureticiBul(id);
  kap.textContent = "";
  if (!u) {
    baslik("Üretici", null);
    bilgiCiz(kap, "Üretici bulunamadı.", "#ureticiler", "← Üreticiler");
    return;
  }
  const c = kartDurumu(u.id);
  if (k.tahsilatSecimi) {
    k.tahsilatSecimi = false;
    c.tahsilat = true;
  }
  const hs = ureticininHareketleri(k.hareketler, u.id);
  const oz = ureticiOzeti(hs, Date.now());
  const satirlar = ekstre(hs);
  const ust = el("span");
  ust.append(baglanti("#cari", "‹ Veresiye defteri (" + kasaBorcluSayisi() + " borçlu)"), " · üretici" + (u.koy ? " · " + u.koy : "") + " · ilk kayıt " + new Date(Number(u.olusturma)).getFullYear());
  baslik(u.ad, ust);
  // Dört özet kartı
  const kartlar = el("div", "panel-ozet-kartlar panel-kart-ozet");
  const kart = (ad, deger, alt, sinif) => {
    const a = el("article", "panel-ozet-kart" + (sinif ? " " + sinif : ""));
    a.append(el("h3", "panel-ozet-kart-ad", ad), el("p", "panel-ozet-deger", deger));
    if (alt) {
      a.append(el("p", "panel-ozet-alt", alt));
    }
    return a;
  };
  const ozYagsiz = yagsizNotu(oz.yagsiz);
  const yagAlt = oz.randiman
    ? "ortalama " + String(oz.randiman).replace(".", ",") + " kilo zeytinden 1 lt" + (ozYagsiz ? " · " + ozYagsiz : "")
    : ozYagsiz || "–";
  kartlar.append(
    kart("Borcu", oz.eksik ? "Bilinmiyor" : bakiyeCumlesi(oz.bakiye), oz.sonOdeme ? "son ödeme " + uzunTarih(oz.sonOdeme) : "ödeme yok", oz.bakiye > 0 ? "panel-kart-borclu" : ""),
    kart("Bu sezon sıkım", oz.sikim + " kez", kg(oz.kg) + " zeytin"),
    kart("Toplam yağ", litreYaz(oz.yag), yagAlt),
    kart("Ödeme şekli", odemeSekliYazi(oz), oz.hakYag ? "hak yağı " + litreYaz(oz.hakYag) : "–")
  );
  kap.append(kartlar);
  if (oz.eksik) {
    kap.append(okunamayanUyarisi(oz.eksik, "Okunabilen kayıtlara göre: " + bakiyeCumlesi(oz.bakiye) + "."));
  }
  const izgara = el("div", "panel-kart-izgara");
  const sol = el("section", "kart panel-kasa-kart panel-ekstre");
  const sag = el("div", "panel-kart-sag");
  sol.append(ekstreBasligi(c, oz, kap, u.id), ekstreTablosu(c, satirlar));
  sol.append(el("p", "not", "Kayıt silinmez. Yanlış satır, altına yazılan iptal satırıyla düzeltilir ve patrona bildirilir."));
  if (c.duzeltme) {
    sol.append(duzeltmeFormu(c, satirlar, kap, u));
  }
  sag.append(islemlerKarti(c, u, oz, satirlar, kap), notKarti(u, kap));
  sag.append(ureticiTelefonKarti(u, veriAnahtari(), kisaAd(), () => cariYukle().then(() => ureticiKartCiz(kap, u.id)), sag));
  izgara.append(sol, sag);
  kap.append(izgara);
}

function ekstreBasligi(c, oz, kap, id) {
  const ust = el("div", "panel-ekstre-ust");
  ust.append(el("h3", "panel-kasa-baslik", "Hesap dökümü · " + oz.sezon + " sezonu"));
  const suz = el("div", "panel-ekstre-suz");
  suz.setAttribute("role", "group");
  suz.setAttribute("aria-label", "Ekstre süzgeci");
  for (const [deger, ad] of Object.entries(FILTRELER)) {
    const b = dugme(ad, "kucuk", () => {
      c.filtre = deger;
      ureticiKartCiz(kap, id);
    });
    b.setAttribute("aria-pressed", c.filtre === deger ? "true" : "false");
    b.dataset.filtre = deger;
    suz.append(b);
  }
  ust.append(suz);
  return ust;
}

function ekstreTablosu(c, satirlar) {
  const tablo = el("table", "panel-ekstre-tablo");
  const bas = el("tr");
  const sutunlar = c.duzeltme ? ["Seç", "Tarih", "İşlem", "Borç", "Ödediği", "Kalan"] : ["Tarih", "İşlem", "Borç", "Ödediği", "Kalan"];
  for (const ad of sutunlar) {
    bas.append(el("th", null, ad));
  }
  const thead = el("thead");
  thead.append(bas);
  const govde = el("tbody");
  const gorunen = ekstreSuz(satirlar, c.filtre);
  for (const s of gorunen) {
    const tr = el("tr", (s.ters ? "ters" : "") + (s.duzeltildi ? " duzeltildi" : ""));
    if (c.duzeltme) {
      const td = el("td");
      if (!s.ters && !s.duzeltildi && !s.h.cozulemedi) {
        const r = el("input");
        r.type = "radio";
        r.name = "duzeltme-secim";
        r.value = String(s.h.id);
        r.checked = c.secili === s.h.id;
        r.setAttribute("aria-label", "Düzeltilecek kayıt: " + kisaTarih(s.h.zaman) + " " + islemMetni(s.h));
        r.addEventListener("change", () => {
          c.secili = s.h.id;
        });
        td.append(r);
      }
      tr.append(td);
    }
    tr.append(
      el("td", "tarih", kisaTarih(s.h.zaman)),
      el("td", "islem", islemMetni(s.h) + (s.h.teslim && !s.h.cozulemedi ? " · yağı teslim edildi" : "")),
      el("td", "tutar", s.borc ? tutarYaz(s.borc) : "—"),
      el("td", "tutar", s.alacak ? tutarYaz(s.alacak) : "—"),
      el("td", "tutar " + borcluSinifi(s.bakiye), bakiyeYaz(s.bakiye))
    );
    govde.append(tr);
  }
  if (!gorunen.length) {
    const tr = el("tr");
    const td = el("td", "not", satirlar.length ? "Bu süzgeçte kayıt yok." : "Henüz cari kaydı yok.");
    td.colSpan = sutunlar.length;
    tr.append(td);
    govde.append(tr);
  }
  tablo.append(thead, govde);
  const kutu = el("div", "panel-ekstre-kutu");
  kutu.append(tablo);
  return kutu;
}

function duzeltmeFormu(c, satirlar, kap, u) {
  const form = el("form", "panel-kasa-satir-form panel-duzeltme");
  form.noValidate = true;
  const sebep = etiketliGiris("Düzeltme sebebi (zorunlu)", "duzeltme-sebep", c.sebep, { uzunluk: 120, yer: "örn. yanlış kişi" });
  sebep.giris.addEventListener("input", () => {
    c.sebep = sebep.giris.value;
  });
  const kaydet = el("button", "tehlike uzak", "Yanlış kaydı iptal et");
  kaydet.type = "submit";
  form.append(el("p", null, "Yukarıdan yanlış satırı seç. Kayıt silinmez: altına aynı tutarda iptal satırı yazılır ve patrona bildirilir."), sebep.kutu, kaydet, dugme("Vazgeç", "", () => {
    c.duzeltme = false;
    c.secili = null;
    ureticiKartCiz(kap, u.id);
  }));
  form.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    const satir = satirlar.find((s) => s.h.id === c.secili);
    if (!satir) {
      mesaj("Önce düzeltilecek satırı seç.", "hata");
      return;
    }
    const t = tersKaydi(satir.h, c.sebep, kisaTarih(satir.h.zaman));
    if (t.hata) {
      mesaj(t.hata, "hata");
      return;
    }
    c.tersOp = c.tersOp && c.tersOpId === satir.h.id ? c.tersOp : islemKimligi();
    c.tersOpId = satir.h.id;
    kaydet.disabled = true;
    const kasaKarsi = await tersKasaSatiri(satir.h, c.sebep);
    if (kasaKarsi.hata) {
      kaydet.disabled = false;
      mesaj(kasaKarsi.hata, "hata");
      return;
    }
    const r = await cariYaz(u.id, c.tersOp, t.nesne, { ters_id: satir.h.id }, kasaKarsi.nesne);
    kaydet.disabled = false;
    if (r.hata) {
      mesaj(r.hata, "hata");
      return;
    }
    c.duzeltme = false;
    c.secili = null;
    c.sebep = "";
    c.tersOp = null;
    await cariYukle();
    mesaj("Yanlış kayıt iptal edildi; patrona bildirildi.");
    ureticiKartCiz(kap, u.id);
  });
  return form;
}

/**
 * Ters kaydın karşı kasa satırı (T4a): düzeltilen satır kasaya yazılmış bir tahsilatsa (iptal edilmemiş kasa satırı
 * varsa) yön C'li karşı satır gerekir. Sunucu aynı denetimi yapar; burada yalnız doğru gövdeyi kurmak için sorulur.
 */
async function tersKasaSatiri(h, sebep) {
  if (!kasaDefteriVar() || !kasaliTahsilatMi(h)) {
    return { nesne: null };
  }
  const r = await api("/api/yaghane/kasa?cari_id=" + h.id).catch(() => null);
  if (!r || r.status !== 200) {
    return { hata: "Kasa bilgisi alınamadı; düzeltme yazılmadı. Yeniden dene." };
  }
  const acik = r.body.hareketler.some((x) => !x.iptal);
  return { nesne: acik ? tersKasaNesnesi(h, sebep) : null };
}

export function islemlerKarti(c, u, oz, satirlar, kap) {
  const kart = kartBolum("İşlemler", "panel-islemler-kart");
  const borclu = oz.bakiye > 0;
  const yeniSira = dugme("Bu müşteriye yeni sıra ver", (borclu || c.tahsilat ? "" : "ana ") + "panel-kart-yeni-sira", () => {
    if (k.yardim.yeniSiraAc) {
      k.yardim.yeniSiraAc({ id: u.id, ad: u.ad, koy: u.koy || "" });
    }
  });
  yeniSira.id = "kart-yeni-sira";
  if (c.tahsilat) {
    kart.append(el("h4", null, "Tahsilat al"), tahsilatFormu(c, u, oz, kap), yeniSira);
  } else {
    const tahsil = dugme("₺ Tahsilat al", borclu ? "ana" : "", () => {
      c.tahsilat = true;
      ureticiKartCiz(kap, u.id);
      document.getElementById("tahsilat-tutar")?.focus();
    });
    tahsil.id = "kart-tahsilat";
    tahsil.setAttribute("aria-expanded", "false");
    if (borclu) {
      kart.append(tahsil, yeniSira);
    } else {
      kart.append(yeniSira, tahsil);
    }
  }
  const ekstreVeri = () => ({
    fabrika: k.veri.yaghane.ad,
    ad: u.ad,
    koy: u.koy,
    sezon: oz.sezon,
    zaman: Date.now(),
    satirlar: satirlar.map((s) => ({ tarih: kisaTarih(s.h.zaman), islem: islemMetni(s.h), borc: s.borc, alacak: s.alacak, bakiye: s.bakiye, ters: s.ters })),
    bakiye: oz.bakiye,
  });
  const fis = dugme("Hesabı yazdır (küçük fiş)", "", () => ekstreFisiYazdir(ekstreVeri()));
  fis.id = "kart-ekstre-58";
  const a4 = dugme("Hesabı yazdır (A4 kâğıt)", "", () => a4EkstreYazdir(ekstreVeri()));
  a4.id = "kart-ekstre-a4";
  const duz = dugme(c.duzeltme ? "Düzeltmeyi kapat" : "Yanlış yazılanı düzelt", "", () => {
    c.duzeltme = !c.duzeltme;
    c.secili = null;
    ureticiKartCiz(kap, u.id);
  });
  duz.id = "kart-duzeltme";
  duz.setAttribute("aria-pressed", c.duzeltme ? "true" : "false");
  kart.append(fis, a4, duz);
  return kart;
}

/** Asıl submit düğmesi DOM'da ilk kalır. Enter ile örtük gönderim ikinci onay sayılmaz. */
export function tutarOnayla(form, kaydet, tutarKurus, soru, gonderen) {
  const eski = form.querySelector("[data-tutar-onay]");
  const iz = tutarKurus + "|" + soru;
  if (eski) {
    if (eski.dataset.tutarOnay === iz) {
      if (!gonderen || gonderen !== form.querySelector("[data-tutar-evet]") || Date.now() - Number(eski.dataset.zaman) < 700) {
        return false;
      }
      eski.kapat();
      return true;
    }
    eski.kapat();
  }
  if (!soru) {
    return true;
  }
  const kutu = el("p", "uyari panel-kasa-onay-metni", soru);
  kutu.setAttribute("role", "alert");
  kutu.dataset.tutarOnay = iz;
  kutu.dataset.zaman = String(Date.now());
  const vazgec = dugme("Vazgeç, düzelteyim", "", () => {
    kapat();
    form.querySelector('input[id$="-tutar"]').focus();
  });
  vazgec.dataset.tutarVazgec = "1";
  const evet = el("button", "ana", "Evet, " + tlYaz(tutarKurus) + " kaydet");
  evet.type = "submit";
  evet.dataset.tutarEvet = "1";
  const kapat = () => {
    form.removeEventListener("input", kapat, true);
    form.classList.remove("tutar-soruluyor");
    kutu.remove();
    vazgec.remove();
    evet.remove();
  };
  kutu.kapat = kapat;
  form.addEventListener("input", kapat, true);
  form.classList.add("tutar-soruluyor");
  if (form.classList.contains("kasa-tutar-form")) {
    kaydet.after(vazgec, kutu, evet);
  } else {
    kaydet.after(kutu, vazgec, evet);
  }
  return false;
}

function tahsilatFormu(c, u, oz, kap) {
  const form = el("form", "panel-kasa-satir-form");
  form.noValidate = true;
  const tutar = etiketliGiris("Tutar (TL)", "tahsilat-tutar", oz.bakiye > 0 ? tlKutusu(oz.bakiye) : "", { mod: "decimal" });
  const sekilKutu = el("div", "panel-kasa-alan");
  const sl = el("label", null, "Ödeme şekli");
  sl.htmlFor = "tahsilat-sekil";
  const sec = el("select");
  sec.id = "tahsilat-sekil";
  for (const [deger, ad] of Object.entries(ODEME_SEKILLERI)) {
    const o = el("option", null, ad);
    o.value = deger;
    sec.append(o);
  }
  sekilKutu.append(sl, sec);
  const not = etiketliGiris("Not (isteğe bağlı)", "tahsilat-not", "", { uzunluk: 120 });
  const kaydet = el("button", "ana panel-tahsilat-kaydet", "Tahsilatı kaydet");
  kaydet.id = "tahsilat-kaydet";
  kaydet.type = "submit";
  const fazla = el("div", "uyari tahsilat-fazla");
  fazla.setAttribute("role", "status");
  let acilisKilidi = true;
  const kaydetGuncelle = () => {
    const durum = tahsilatDugmeDurumu(tutar.giris.value);
    const borc = Math.max(0, oz.bakiye);
    const asim = durum.kurus - borc;
    fazla.textContent = asim > 0 ? "Borcu " + tlYaz(borc) + ". " + tlYaz(asim) + " fazla yazdınız." : "";
    kaydet.disabled = acilisKilidi || !durum.gecerli;
    if (!form.querySelector("[data-tutar-onay]")) {
      kaydet.textContent = durum.metin;
    }
  };
  tutar.giris.addEventListener("input", kaydetGuncelle);
  const ilkTutar = tutar.giris.value;
  const vazgec = dugme("Vazgeç", "tahsilat-vazgec", () => {
    if (ilkTutar !== tutar.giris.value && !confirm("Tutar değişti. Kaydetmeden vazgeçilsin mi?")) {
      return;
    }
    c.tahsilat = false;
    ureticiKartCiz(kap, u.id);
  });
  form.append(tutar.kutu, sekilKutu, fazla, not.kutu, kaydet, vazgec);
  kaydetGuncelle();
  setTimeout(() => {
    acilisKilidi = false;
    kaydetGuncelle();
  }, 700);
  form.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    if (acilisKilidi) {
      return;
    }
    const kurus = kurusOku(tutar.giris.value);
    const kayit = tahsilatKaydi(kurus || 0, sec.value, not.giris.value);
    if (kurus === null || kayit.hata) {
      kaydetGuncelle();
      mesaj(kurus === null ? "Tutarı TL olarak yaz (örn. 2.350)." : kayit.hata, "hata");
      return;
    }
    if (!tutarOnayla(form, kaydet, kurus, fazlaTahsilatSorusu(kurus, oz.bakiye, tlYaz), olay.submitter)) {
      return;
    }
    const iz = JSON.stringify(kayit.nesne);
    if (c.tahsilIz !== iz) {
      c.tahsilOp = islemKimligi();
      c.tahsilIz = iz;
    }
    kaydet.disabled = true;
    const r = await cariYaz(u.id, c.tahsilOp, kayit.nesne, null);
    // Kayıt yazıldıysa düğme kilitli kalır: liste yenilenirken ikinci dokunuş ikinci tahsilat açardı.
    if (r.hata) {
      kaydetGuncelle();
      mesaj(r.hata, "hata");
      return;
    }
    c.tahsilat = false;
    c.tahsilOp = null;
    c.tahsilIz = null;
    if (r.kuyrukta) {
      // YD19 (Ç3): kuyruktaki satır bakiyeye "gönderilmedi" işaretiyle yansıdı; internet gelince kendiliğinden gider.
      mesaj(tlYaz(kurus) + " tahsilat çevrimdışı kaydedildi; internet gelince gönderilecek.", "uyari");
      ureticiKartCiz(kap, u.id);
      return;
    }
    const yenilendi = await cariYukle();
    const hareketler = ureticininHareketleri(k.hareketler, u.id);
    const kalan = bakiye(hareketler);
    const dogrulandi = yenilendi && !k.cariSakli && !kalan.eksik &&
      hareketler.some(h => h.id === r.hareket?.id && !h.bekliyor);
    const makbuz = {
      fabrika: k.veri.yaghane.ad,
      zaman: r.hareket?.zaman || Date.now(),
      ad: u.ad,
      kurus,
      sekil: ODEME_SEKILLERI[kayit.nesne.sekil],
      bakiye: dogrulandi ? kalan.kurus : null,
    };
    mesaj(tlYaz(kurus) + " tahsilat kaydedildi.", "bilgilendirme", {
      yazdir: () => makbuzYazdir(makbuz),
    });
    ureticiKartCiz(kap, u.id);
  });
  return form;
}

function notKarti(u, kap) {
  const kart = kartBolum("Not", "panel-not-kart");
  if (Array.isArray(u.araclar) && u.araclar.length > 0) {
    const aracMetin = u.araclar
      .map((a) => a.plaka + (a.son_dara_kg ? " (dara " + kg(a.son_dara_kg) + ")" : ""))
      .join(" · ");
    kart.append(el("p", "not panel-uretici-araclar", "Kayıtlı araçlar: " + aracMetin));
  }
  const alan = el("textarea");
  alan.id = "uretici-not";
  alan.rows = 3;
  alan.maxLength = 400;
  alan.value = u.not || "";
  alan.setAttribute("aria-label", "Üretici notu (şifreli)");
  const kaydet = dugme("Notu kaydet", "kucuk", async () => {
    const kayit = ureticiKaydi(u.ad, u.koy, alan.value, u.araclar);
    telefonuKoru(kayit, u);
    if (kayit.hata) {
      mesaj(kayit.hata, "hata");
      return;
    }
    kaydet.disabled = true;
    const veriSifreli = await kayitSifrele(veriAnahtari(), kisaAd(), "uretici", u.op_id, kayit.nesne);
    const r = await api("/api/yaghane/uretici/" + u.id, "PUT", { veri_sifreli: veriSifreli }).catch(() => null);
    kaydet.disabled = false;
    if (!r || r.status !== 200) {
      mesaj((r && r.body && r.body.mesaj) || "İnternet yok; not kaydedilmedi.", "hata");
      return;
    }
    await cariYukle();
    mesaj("Not kaydedildi.");
    ureticiKartCiz(kap, u.id);
  });
  kaydet.id = "uretici-not-kaydet";
  kart.append(alan, kaydet);
  return kart;
}
