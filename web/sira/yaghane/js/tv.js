// Ekrana yansıt (TV) · bekleme salonu panosu (YD27): üstte sıradaki müşteri sabit, altında akan sıra listesi.
// Yağı yazılan müşteri tam ekran sarı çağrıyla ("YAĞINIZ HAZIR") ve "dıt dıt" sesiyle çağrılır; başka bölüm yoktur.
// İsimler bu bilgisayarda çözülür ve kısaltılır ("Ayşe D."); sunucuya isim gitmez. "Tam ad göster" yalnız bu
// tarayıcıda açılır, varsayılan kapalıdır. Satırda net (varsa brüt) kilo görünür; kasa sayısı, telefon ve plaka yazılmaz.
// Sesli okuma ekranda yazan adı söyler: tam ad açıksa ad soyad, kapalıysa kısa ad, gizliyse kod. Ses için bir kez "Sesi aç"a basılır.
// Karşılama ve duyuru yazısı "zd_tv_ayar" anahtarında, yalnız bu tarayıcıda durur.
import { adCoz, kisalt } from "./anahtar.js";
import { api, cihazAnahtari, depo, el, kesintiBeklemedeMi, kg } from "./ortak.js";
import { tvV6Ciz } from "./tvV6.js";
import { cihazIptalCevabiMi, cihazOturumuUygula } from "./cihazEkran.js";

const YENILEME_MS = 10000;
const SAAT_MS = 5000;
export const BOSTA_MS = 4000;
const KAYMA_HIZ_VH = 3.5;
const SAYFA_MS = 8000;
const SERIT_HIZ_VH = 9;
const AD_BELLEK_EN_COK = 500;
export const TV_IMZA_METNI = "Bu sıra ekranı Zeytin Defteri ile";

export const AYAR_ANAHTARI = "zd_tv_ayar";
export const VARSAYILAN_KARSILAMA = "Mahsulünüz Bereketli Olsun";
export const VARSAYILAN_DUYURU = "Yağınız, sıranız geldikten sonra 1-2 saatte hazır olur\nLütfen sıranız gelmeden üretim alanına girmeyiniz";
/** YD34 öncesi varsayılan: tarayıcıda aynen kayıtlıysa fabrikanın kendi yazısı değildir, yenisi gösterilir. */
export const ESKI_VARSAYILAN_DUYURU = "ÜRETİMLER SIRA GELDİKTEN 1-2 SAAT İÇERİSİNDE TAMAMLANMAKTADIR.\nLÜTFEN SIRANIZ GELMEDEN İÇERİ GİRMEYİNİZ.";
export const QR_NOTU = "Sıranızı telefondan izleyin: fişteki karekodu okutun ya da sira.zeytindefteri.tr/bul";
export const KARSILAMA_EN_COK = 80;
export const DUYURU_EN_COK = 400;

const AYLAR = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const GUNLER = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];
const RENKLER = ["mavi", "mor", "pembe", "turkuaz", "amber", "turuncu"];

const $ = (id) => document.getElementById(id);
const durum = {
  anahtar: null,
  iz: undefined,
  sesAcik: false,
  duyurulan: null,
  yukleniyor: false,
  ayar: null,
  sonVeri: null,
  kahramanImza: null,
  ekranKilidi: null,
  saatFarki: 0,
  cagriZamanlayici: null,
  cagrilar: [],
  cagriAdlari: new Map(),
  cagriImza: null,
  calinan: null,
  bekleyenSes: "",
  sesAciliyor: false,
  tarife: "",
};
const adBellek = new Map();
const kayma = { imza: null, tur: 0, sure: 0, akis: null, y: 0, sayfa: 0 };
const serit = { animasyon: null };
let d = null;

// ---------------------------------------------------------------- saf yardımcılar (Node testinde sınanır)

/** Tam ekran çağrı: bir gösterim, ikinci gösterime kadar bekleme ve iki çağrı arasında listenin göründüğü ara. */
export const CAGRI_MS = 20 * 1000;
export const CAGRI_TEKRAR_MS = 2 * 60 * 1000;
export const CAGRI_ARA_MS = 3 * 1000;
const CAGRI_ILK_ACILIS_MS = 60 * 1000;
const CAGRI_EN_ESKI_MS = 12 * 60 * 60 * 1000;

/** Çağrılabilecekler: sıkımı bitmiş, yağı yazılmış, teslim edilmemiş (en çok 12 saat önce bitmiş). */
export function yagiHazirlar(sira, simdi) {
  return (Array.isArray(sira) ? sira : [])
    .filter((s) => s.durum === "bitti" && s.yag_kg && !s.teslim && simdi - Number(s.bitis || 0) < CAGRI_EN_ESKI_MS)
    .sort((a, b) => Number(a.bitis || 0) - Number(b.bitis || 0));
}

function bosYer(liste, istenen) {
  let basla = istenen;
  for (const c of [...liste].sort((a, b) => a.basla - b.basla)) {
    if (basla < c.son + CAGRI_ARA_MS && c.basla < basla + CAGRI_MS + CAGRI_ARA_MS) {
      basla = c.son + CAGRI_ARA_MS;
    }
  }
  return basla;
}

/**
 * Her müşteri iki kez çağrılır: hemen ve 2 dakika sonra. Çağrılar üst üste binmez; süresi geçenler düşer.
 * YD32: ilk çağrı beklemez; henüz başlamamış tekrar çağrıları (tekrar: true) onun arkasına kayar.
 */
export function cagriEkle(liste, idler, simdi) {
  const kalan = (liste || []).filter((c) => c.son > simdi);
  const yeni = kalan.filter((c) => !c.tekrar || c.basla <= simdi);
  const tekrarlar = kalan.filter((c) => c.tekrar && c.basla > simdi).map((c) => ({ id: c.id, istenen: c.basla }));
  for (const id of idler) {
    const basla = bosYer(yeni, simdi);
    yeni.push({ id, basla, son: basla + CAGRI_MS, tekrar: false });
    tekrarlar.push({ id, istenen: Math.max(basla, simdi) + CAGRI_TEKRAR_MS });
  }
  for (const t of tekrarlar.sort((a, b) => a.istenen - b.istenen)) {
    const basla = bosYer(yeni, t.istenen);
    yeni.push({ id: t.id, basla, son: basla + CAGRI_MS, tekrar: true });
  }
  return yeni.sort((a, b) => a.basla - b.basla);
}

/** Şu anda gösterilecek çağrı: müşteri yağını aldıysa (teslim) ya da yağ kaydı geri alındıysa gösterilmez. */
export function aktifCagri(liste, sira, simdi) {
  const c = (liste || []).find((x) => x.basla <= simdi && simdi < x.son);
  if (!c) {
    return null;
  }
  const s = yagiHazirlar(sira, simdi).find((x) => Number(x.id) === Number(c.id));
  return s ? { ...c, satir: s } : null;
}

/**
 * Yeni duyurulacaklar: önceki görülenlerde olmayan hazır satırlar. İlk yüklemede (onceki null) kimse okunmaz;
 * ekran açılınca geçmiş anonslar sıralanmasın.
 */
export function yeniHazirlar(onceki, simdiki) {
  if (onceki === null) {
    return [];
  }
  return simdiki.filter((s) => !onceki.has(s.id));
}

/** Ses motoru büyük harfli adı harf harf okumasın: "HASAN ÖRNEK" → "Hasan Örnek". */
export function okunusAdi(ad) {
  return String(ad || "")
    .trim()
    .split(/\s+/)
    .map((k) => k.charAt(0).toLocaleUpperCase("tr-TR") + k.slice(1).toLocaleLowerCase("tr-TR"))
    .join(" ");
}

export function anonsMetni(siraNo, ad) {
  return "Sıra " + siraNo + ", " + okunusAdi(ad) + ", yağınız hazır.";
}

function ikiHane(n) {
  return String(n).padStart(2, "0");
}

/** Türkiye saati UTC+3'tür (2016'dan beri yaz/kış değişimi yok); televizyonun saat dilimi ayarına güvenilmez. */
const TR_FARK_MS = 3 * 60 * 60 * 1000;

/** Üst satırdaki tarih ve saat: "6 Aralık Pazar" ve "19:52" (YD25: her zaman Türkiye saati). */
export function tarihSaatParcalari(an) {
  const t = new Date(an.getTime() + TR_FARK_MS);
  return {
    tarih: t.getUTCDate() + " " + AYLAR[t.getUTCMonth()] + " " + GUNLER[t.getUTCDay()],
    saat: ikiHane(t.getUTCHours()) + ":" + ikiHane(t.getUTCMinutes()),
  };
}

/** Listedeki bekleyenin önündeki kişi sayısı ("ÖNÜNDE" sütunu): "Sıradaki" ya da "9 kişi". */
export function onundeMetni(indeks) {
  const onde = Math.max(0, Math.trunc(Number(indeks) || 0));
  return onde === 0 ? "Sıradaki" : onde + " kişi";
}

/** Ad, satırı bu kadar harf alan sütunda kelimeler bölünmeden iki satıra sığar mı (YD35). */
function ikiSatiraSigar(kelimeler, satirHarf) {
  let satir = 1;
  let dolu = 0;
  for (const kelime of kelimeler) {
    if (kelime.length > satirHarf) {
      return false;
    }
    const yeni = dolu ? dolu + 1 + kelime.length : kelime.length;
    if (yeni > satirHarf) {
      satir += 1;
      dolu = kelime.length;
    } else {
      dolu = yeni;
    }
  }
  return satir <= 2;
}

/** Uzun adlar iki satıra iner; yalnız sığmayınca küçülür, kesilmez. ek: adın yanındaki "dünden" notu da yer tutar. */
export function adBoyu(ad, ek = "") {
  const ekHarf = Math.ceil(String(ek || "").length * 0.8);
  const kelimeler = String(ad || "").trim().split(/\s+/).filter(Boolean);
  const uzunluk = String(ad || "").length + ekHarf;
  if (ekHarf) {
    kelimeler.push("x".repeat(ekHarf));
  }
  if (uzunluk > 20 && !ikiSatiraSigar(kelimeler, 25)) {
    return ikiSatiraSigar(kelimeler, 31) ? " cok-uzun" : " en-uzun";
  }
  if (uzunluk > 20) {
    return " uzun";
  }
  return uzunluk > 15 ? " orta" : "";
}

/** Liste başlığındaki sayı; sıradaki müşteri de sayılır. */
export function toplamMetni(sayi) {
  return sayi > 0 ? "Toplam " + sayi + " kişi bekliyor" : "";
}

/** Sıra no kutusunun rengi sıra numarasına bağlıdır; liste kaysa da bir kişinin rengi değişmez (11 turuncu, 12 mavi…). */
export function noRengi(siraNo) {
  const n = Math.abs(Math.trunc(Number(siraNo) || 0));
  return RENKLER[n % RENKLER.length];
}

/**
 * Satırın kilosu: { brut, net, bekliyor }. Brüt yalnız tartıldıysa yazılır. Boş tartım yapılmadıysa kayıttaki kilo
 * brütün kendisidir; o zaman "Boş tartım bekleniyor" denir (brüt, net diye gösterilmez). Elle girilen tek kiloya "Net" yazılmaz.
 */
export function kiloParcalari(s) {
  const net = Number(s && s.kg);
  const brut = Number(s && s.brut_kg);
  const netVar = Number.isFinite(net) && net > 0;
  if (!Number.isFinite(brut) || brut <= 0) {
    return { brut: "", net: netVar ? kg(net) : "", bekliyor: false };
  }
  const daraVar = s.dara_kg !== null && s.dara_kg !== undefined;
  if (!netVar || (!daraVar && net >= brut)) {
    return { brut: "Brüt " + kg(brut), net: "Boş tartım bekleniyor", bekliyor: true };
  }
  return { brut: "Brüt " + kg(brut), net: "Net " + kg(net), bekliyor: false };
}

/**
 * Ekranda gösterilecek ad. Tam ad yalnız "Tam ad göster" açıkken ve ad çözülebildiyse görünür; kapalıyken
 * kısaltılır ("Ayşe D."). Ad çözülemediyse (anahtar yok) "Kod 1234".
 */
export function adSecimi(tamAd, tamAdAcik, kod) {
  if (tamAd && tamAdAcik) {
    return tamAd;
  }
  if (tamAd) {
    return kisalt(tamAd);
  }
  return "Kod " + kod;
}

/**
 * YD17.2 (C7): TV'de aynı kısaltmaya düşen isimleri (ör. iki "TEST A.") ayırt eder.
 * Aynı görünen ada sahip birden fazla satır varsa kodla ("TEST A. · Kod 4821") ya da sıra no ile ayırır.
 */
export function ayniAdlariAyirt(ogeler) {
  const liste = Array.isArray(ogeler) ? ogeler : [];
  const sayim = new Map();
  for (const o of liste) {
    if (!o || !o.ad || /^Kod\s/i.test(String(o.ad))) {
      continue;
    }
    const anahtar = String(o.ad).trim().toLocaleLowerCase("tr-TR");
    sayim.set(anahtar, (sayim.get(anahtar) || 0) + 1);
  }
  return liste.map((o) => {
    if (!o || !o.ad || /^Kod\s/i.test(String(o.ad))) {
      return o;
    }
    const anahtar = String(o.ad).trim().toLocaleLowerCase("tr-TR");
    if ((sayim.get(anahtar) || 0) < 2) {
      return o;
    }
    const ek = o.kod ? "Kod " + o.kod : o.no ? "Sıra " + o.no : "";
    return ek ? { ...o, ad: o.ad + " · " + ek } : o;
  });
}

/** Duyuru metnini maddelere böler: her satır bir madde, baştaki "•" / "-" atılır, boş satır düşer. */
export function duyuruMaddeleri(metin) {
  return String(metin || "")
    .split(/\r?\n/)
    .map((m) => m.trim().replace(/^[•●*-]\s*/, "").trim())
    .filter(Boolean);
}

function metinAl(deger, enCok, varsayilan) {
  if (typeof deger !== "string") {
    return varsayilan;
  }
  const temiz = deger.trim().slice(0, enCok).trim();
  return temiz || varsayilan;
}

/** Kayıtlı duyuru; eski varsayılanla birebir aynıysa yeni varsayılan. */
function duyuruAl(deger) {
  const metin = metinAl(deger, DUYURU_EN_COK, VARSAYILAN_DUYURU);
  return metin === ESKI_VARSAYILAN_DUYURU ? VARSAYILAN_DUYURU : metin;
}

/** zd_tv_ayar okuması: bozuk ya da eksik kayıtta varsayılan; tam ad yalnız açıkça true ise açık. */
export function tvAyarOku(ham) {
  let veri = null;
  try {
    veri = JSON.parse(ham || "null");
  } catch {
    veri = null;
  }
  if (!veri || typeof veri !== "object" || Array.isArray(veri)) {
    veri = {};
  }
  return {
    karsilama: metinAl(veri.karsilama, KARSILAMA_EN_COK, VARSAYILAN_KARSILAMA),
    duyuru: duyuruAl(veri.duyuru),
    tamAd: veri.tamAd === true,
  };
}

/** Kaydedilecek biçim (yalnız üç alan). */
export function tvAyarYaz(ayar) {
  const temiz = tvAyarOku(JSON.stringify(ayar || {}));
  return JSON.stringify(temiz);
}

const BIRLIK_EKI = ["", "i", "si", "ü", "ü", "i", "sı", "si", "i", "u"];
const ONLUK_EKI = ["", "u", "si", "u", "ı", "si", "ı", "i", "i", "ı"];

/** "%10'u", "%8'i" gibi okunuşa uyan ek; yalnız 1-100 arası tam sayıda, ötekilerde boş. */
export function yuzdeEki(n) {
  if (!Number.isInteger(n) || n < 1 || n > 100) {
    return "";
  }
  if (n === 100) {
    return "ü";
  }
  return n % 10 ? BIRLIK_EKI[n % 10] : ONLUK_EKI[n / 10];
}

/** Alt banttaki ücret: "Sıkım ücreti: kilo başına 4 TL ya da çıkan yağın %10'u"; tarife girilmediyse boş. */
export function tarifeMetni(ayar) {
  const ucret = Number(ayar && ayar.ucret_kg) || 0;
  const hak = Number(ayar && ayar.hak_orani) || 0;
  const parca = [];
  if (ucret > 0) {
    const kurus = Number.isInteger(ucret) ? 0 : 2;
    parca.push("kilo başına " + ucret.toLocaleString("tr-TR", { minimumFractionDigits: kurus, maximumFractionDigits: 2 }) + " TL");
  }
  if (hak > 0) {
    const yuzde = "%" + hak.toLocaleString("tr-TR", { maximumFractionDigits: 2 });
    const ek = yuzdeEki(hak);
    parca.push(ek ? "çıkan yağın " + yuzde + "'" + ek : yuzde + " hak yağı");
  }
  return parca.length ? "Sıkım ücreti: " + parca.join(" ya da ") : "";
}

/** Alt bandın maddeleri: ücret, fabrikanın duyuruları, karekod notu (varsa yağhanenin kısa adıyla), karşılama yazısı. */
export function seritMaddeleri(ayar, kisaAd, tarife = "") {
  const kisa = String(kisaAd || "").trim();
  const not = kisa ? QR_NOTU + " · Yağhane adı: " + kisa : QR_NOTU;
  return [tarife, ...duyuruMaddeleri(ayar.duyuru), not, ayar.karsilama].filter(Boolean);
}

/** Listenin bir turunun süresi (ms): saniyede ekran yüksekliğinin %3,5'i, en az 12 piksel. */
export function akisSuresi(tur, ekranYuksekligi) {
  const hiz = Math.max(12, (Number(ekranYuksekligi || 0) * KAYMA_HIZ_VH) / 100);
  return Math.round((Math.max(0, tur) / hiz) * 1000);
}

/** Tur uzunluğu değişince (müşteri eklendi/çıktı) akış aynı yerden sürsün: yeni turdaki an (ms). */
export function akisAni(gecen, eskiSure, eskiTur, yeniSure, yeniTur) {
  if (!(eskiSure > 0) || !(eskiTur > 0) || !(yeniTur > 0)) {
    return 0;
  }
  const y = ((gecen % eskiSure) / eskiSure) * eskiTur;
  return ((y % yeniTur) / yeniTur) * yeniSure;
}

/** Önceki fabrika gününden kalan müşterinin notu; bugünse boş. */
export function gelisGunuNotu(satirGunu, bugun) {
  const a = Date.parse(String(satirGunu || "") + "T00:00:00Z");
  const b = Date.parse(String(bugun || "") + "T00:00:00Z");
  if (!Number.isFinite(a) || !Number.isFinite(b) || a >= b) {
    return "";
  }
  return b - a === 24 * 60 * 60 * 1000 ? "dünden" : "önceki günden";
}

/** Görünen satırların imzası: değişmediyse DOM'a dokunulmaz (titreme olmaz). */
export function listeImzasi(satirlar) {
  return JSON.stringify(satirlar);
}

// ---------------------------------------------------------------- ad çözme

/** Tam ad yalnız "adı görünmesin" işareti kullanılabiliyorsa açılır (KVKK metni 1.3 bu hakkı söyler). */
export function tamAdAcikMi(ayar, sunucuAyari) {
  return Boolean(ayar && ayar.tamAd && sunucuAyari && sunucuAyari.ad_gizli);
}

async function tamAdCoz(v, s) {
  // Çiftçi istemediyse ad hiç çözülmez; ekranda ve seste yalnız kod olur.
  if (s.ad_gizli) {
    return "";
  }
  if (!s.ad_sifreli || !durum.anahtar) {
    return "";
  }
  if (adBellek.has(s.ad_sifreli)) {
    return adBellek.get(s.ad_sifreli);
  }
  const ad = (await adCoz(durum.anahtar, v.yaghane.kisa_ad, s.ad_sifreli).catch(() => "")) || "";
  if (adBellek.size >= AD_BELLEK_EN_COK) {
    adBellek.clear();
  }
  adBellek.set(s.ad_sifreli, ad);
  return ad;
}

/** Ekranda yazan ve sesle okunan ad. */
async function gosterilenAd(v, s) {
  return adSecimi(await tamAdCoz(v, s), tamAdAcikMi(durum.ayar, v.ayar), s.kod);
}

// ---------------------------------------------------------------- ses

/** Sayfanın tek ses çıkışı; tarayıcı izin verene kadar "suspended" durur. */
function sesCikisi() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!sesCikisi.ctx && Ctx) {
    try {
      sesCikisi.ctx = new Ctx();
      sesCikisi.ctx.onstatechange = sesDurumuGuncelle;
    } catch {
      sesCikisi.ctx = null;
    }
  }
  return sesCikisi.ctx || null;
}

/** Ses gerçekten çıkabiliyor mu: tercihe değil tarayıcının ses çıkışına bakılır (YD33). */
function sesDurumuGuncelle() {
  const ctx = sesCikisi.ctx;
  durum.sesAcik = Boolean(ctx && ctx.state === "running");
  if ($("ses")) {
    $("ses").textContent = durum.sesAcik ? "Ses açık · Test et" : "Sesi aç";
  }
  sesUyarisiCiz();
}

/** Ses çıkışını uyandırır; tarayıcı izin vermezse false (bekleyip takılmaz). */
async function sesiUyandir() {
  const ctx = sesCikisi();
  if (!ctx) {
    return false;
  }
  if (ctx.state !== "running") {
    await Promise.race([ctx.resume().catch(() => null), new Promise((bitti) => setTimeout(bitti, 600))]);
  }
  sesDurumuGuncelle();
  return durum.sesAcik;
}

/** "Dıt dıt": üç kez ikili kısa ses. */
async function ditDit() {
  if (!(await sesiUyandir())) {
    return false;
  }
  const ctx = sesCikisi();
  const t = ctx.currentTime + 0.03;
  for (const an of [0, 0.25, 0.8, 1.05, 1.6, 1.85]) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "square";
    o.frequency.value = 1050;
    g.gain.setValueAtTime(0.0001, t + an);
    g.gain.exponentialRampToValueAtTime(0.4, t + an + 0.01);
    g.gain.setValueAtTime(0.4, t + an + 0.13);
    g.gain.exponentialRampToValueAtTime(0.0001, t + an + 0.16);
    o.connect(g).connect(ctx.destination);
    o.start(t + an);
    o.stop(t + an + 0.18);
  }
  return true;
}

function konus(metin) {
  const s = window.speechSynthesis;
  if (!s || typeof SpeechSynthesisUtterance !== "function") {
    return;
  }
  const u = new SpeechSynthesisUtterance(metin);
  u.lang = "tr-TR";
  u.rate = 0.9;
  const tr = s.getVoices().find((v) => /^tr/i.test(v.lang));
  if (tr) {
    u.voice = tr;
  }
  // Android'de konuşma motoru takılı kalabilir: eski iş silinir, uyandırılır; nesne bitene kadar tutulur.
  konus.son = u;
  if (s.speaking || s.pending) {
    s.cancel();
  }
  s.resume();
  s.speak(u);
}

/** Çağrının sesi. Ses kapalıysa metin saklanır; çağrı ekrandayken dokunulursa o anda çalar. */
async function cagriSesi(metin) {
  const acildi = await ditDit();
  durum.bekleyenSes = acildi ? "" : metin;
  if (!acildi) {
    return;
  }
  setTimeout(() => konus(metin), 2300);
  setTimeout(ditDit, 10000);
}

// ---------------------------------------------------------------- çizim

function azHareket() {
  return Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
}

function saatCiz() {
  // Cihazın saati yanlışsa sunucu saatiyle düzeltilir (farkı her /gun cevabı günceller).
  const an = tarihSaatParcalari(new Date(Date.now() + durum.saatFarki));
  const kutu = $("saat");
  if (kutu.textContent === an.tarih + an.saat) {
    return;
  }
  kutu.textContent = "";
  kutu.append(el("span", "tv2-tarih", an.tarih), el("span", "tv2-saat-buyuk", an.saat));
}

/** Üstteki sabit kart: hat duraklatıldıysa o, yoksa sıradaki müşteri; bekleyen yoksa karşılama yazısı. */
function kahramanModeli(v, satirlar) {
  if (v.ayar.duraklama) {
    return { tur: "durakli" };
  }
  if (!satirlar.length) {
    return { tur: "bos", metin: durum.ayar.karsilama };
  }
  return { tur: "sirada", satir: satirlar[0] };
}

function kiloCiz(m) {
  const kutu = el("span", "tv2-kilo");
  if (m.kilo.net) {
    kutu.append(el("span", m.kilo.bekliyor ? "tv2-kg bekliyor" : "tv2-kg", m.kilo.net));
  }
  if (m.kilo.brut) {
    kutu.append(el("span", "tv2-brut", m.kilo.brut));
  }
  return kutu;
}

function kahramanCiz(m) {
  const imza = JSON.stringify(m);
  if (imza === durum.kahramanImza) {
    return false;
  }
  durum.kahramanImza = imza;
  const kart = $("kahraman");
  const ad = $("isleniyor");
  const alt = $("isleniyor-alt");
  const net = $("isleniyor-net");
  kart.classList.toggle("durakli", m.tur === "durakli");
  kart.classList.toggle("bos", m.tur === "bos");
  ad.textContent = "";
  alt.textContent = "";
  net.textContent = "";
  if (m.tur === "durakli") {
    $("kahraman-etiket").textContent = "HAT DURAKLATILDI";
    ad.append(el("span", "tv2-ad-metin", "Kısa ara"));
    alt.textContent = "Makineler durdu; ara bitince sıra kaldığı yerden sürer.";
    return true;
  }
  if (m.tur === "bos") {
    $("kahraman-etiket").textContent = "SIRADA BEKLEYEN YOK";
    ad.append(el("span", "tv2-ad-metin uzun", m.metin));
    return true;
  }
  const s = m.satir;
  $("kahraman-etiket").textContent = "SIRADAKİ MÜŞTERİ · HAZIR OLUN";
  ad.append(el("span", "tv2-no", String(s.no)), adCiz(s));
  net.append(kiloCiz(s));
  return true;
}

async function siraModeli(v) {
  const satirlar = [];
  for (const s of v.sira.filter((x) => x.durum === "sirada")) {
    satirlar.push({
      no: s.sira_no,
      kod: s.kod,
      ad: await gosterilenAd(v, s),
      gelis: gelisGunuNotu(s.gun, v.gun),
      onunde: onundeMetni(satirlar.length),
      kilo: kiloParcalari(s),
      renk: noRengi(s.sira_no),
    });
  }
  return satirlar;
}

/** Ad ve (önceki günden kaldıysa) yanında küçük "dünden" notu. */
function adCiz(m) {
  const kutu = el("span", "tv2-buyuk tv2-ad-metin" + adBoyu(m.ad, m.gelis), m.ad);
  if (m.gelis) {
    kutu.append(el("span", "tv2-gelis", m.gelis));
  }
  return kutu;
}

function satirCiz(m) {
  const li = el("li", "tv2-satir");
  li.append(
    el("span", "tv2-no renk-" + m.renk, String(m.no)),
    adCiz(m),
    kiloCiz(m),
    el("span", "tv2-onunde", m.onunde)
  );
  return li;
}

function listeCiz(satirlar, yenidenOlc) {
  const imza = listeImzasi(satirlar);
  if (imza === kayma.imza) {
    if (yenidenOlc) {
      kaymaYenile();
    }
    return;
  }
  kayma.imza = imza;
  const liste = $("liste");
  const kopya = $("liste-kopya");
  liste.textContent = "";
  kopya.textContent = "";
  if (satirlar.length === 0) {
    liste.append(el("li", "tv2-bos", "Listede başka bekleyen yok."));
  }
  for (const m of satirlar) {
    const li = satirCiz(m);
    liste.append(li);
    kopya.append(li.cloneNode(true));
  }
  kaymaYenile();
}

function akisDurdur() {
  if (kayma.akis) {
    kayma.akis.forEach((a) => a.cancel());
  }
  kayma.akis = null;
  kayma.sure = 0;
}

/**
 * Liste pencereye sığıyorsa sabit durur; taşıyorsa ikinci kopya açılır ve liste hiç durmadan akar (YD30).
 * Akışı tarayıcının kendi animasyonu yürütür: sayfa meşgulken de takılmaz. Satırlar yenilenince akış sürer.
 * Cihazda "hareketi azalt" açıksa (ya da animasyon desteği yoksa) liste sayfa sayfa çevrilir.
 */
function kaymaYenile() {
  const pencere = $("pencere");
  const liste = $("liste");
  const kopya = $("liste-kopya");
  if (pencere.clientHeight <= 0 || liste.offsetHeight <= pencere.clientHeight + 1) {
    akisDurdur();
    kopya.classList.add("gizli");
    kayma.tur = 0;
    kayma.y = 0;
    pencere.scrollTop = 0;
    return;
  }
  kopya.classList.remove("gizli");
  const tur = kopya.offsetTop - liste.offsetTop;
  if (azHareket() || typeof liste.animate !== "function") {
    akisDurdur();
    kayma.tur = tur;
    return;
  }
  const sure = akisSuresi(tur, window.innerHeight);
  if (kayma.akis && Math.abs(tur - kayma.tur) < 1 && sure === kayma.sure) {
    return;
  }
  const an = kayma.akis ? akisAni(Number(kayma.akis[0].currentTime) || 0, kayma.sure, kayma.tur, sure, tur) : 0;
  akisDurdur();
  pencere.scrollTop = 0;
  kayma.y = 0;
  kayma.tur = tur;
  kayma.sure = sure;
  kayma.akis = [liste, kopya].map((e) => {
    const a = e.animate(
      [{ transform: "translate3d(0, 0, 0)" }, { transform: "translate3d(0, -" + tur + "px, 0)" }],
      { duration: sure, iterations: Infinity, easing: "linear" }
    );
    a.currentTime = an;
    return a;
  });
}

function sayfaCevir(dt) {
  kayma.sayfa += dt;
  if (kayma.sayfa < SAYFA_MS) {
    return;
  }
  kayma.sayfa = 0;
  kayma.y += $("pencere").clientHeight;
  if (kayma.y >= kayma.tur) {
    kayma.y = 0;
  }
  $("pencere").scrollTop = kayma.y;
}

/** Yalnız sayfa sayfa çevirme için (akış yokken). */
function kaymaKare() {
  if (!kayma.akis && kayma.tur > 0) {
    sayfaCevir(1000);
  }
}

function maddeCiz(kap, metin, gizli) {
  const m = el("span", "tv2-duyuru-madde", metin);
  if (gizli) {
    m.setAttribute("aria-hidden", "true");
  }
  kap.append(m);
}

/** Alt kayan şerit (Web Animations API; satır içi stil yok). Sığıyorsa, eski tarayıcıda ya da hareket azaltılmışsa sabit. */
function seritCiz() {
  const ic = $("duyuru");
  if (serit.animasyon) {
    serit.animasyon.cancel();
    serit.animasyon = null;
  }
  ic.textContent = "";
  ic.classList.remove("sabit");
  const kisa = durum.sonVeri && durum.sonVeri.yaghane ? durum.sonVeri.yaghane.kisa_ad : "";
  const maddeler = seritMaddeleri(durum.ayar, kisa, durum.tarife);
  for (const m of maddeler) {
    maddeCiz(ic, m, false);
  }
  const tekGenislik = ic.scrollWidth;
  const alanGenislik = ic.parentElement ? ic.parentElement.clientWidth : 0;
  if (alanGenislik <= 0 || tekGenislik <= alanGenislik || typeof ic.animate !== "function" || azHareket()) {
    ic.classList.add("sabit");
    return;
  }
  for (const m of maddeler) {
    maddeCiz(ic, m, true);
  }
  const yol = ic.scrollWidth - tekGenislik;
  if (yol <= 0) {
    ic.classList.add("sabit");
    return;
  }
  const hiz = Math.max(40, (window.innerHeight * SERIT_HIZ_VH) / 100);
  const kareler = [{ transform: "translateX(0)" }, { transform: "translateX(-" + yol + "px)" }];
  serit.animasyon = ic.animate(kareler, { duration: Math.max(8000, (yol / hiz) * 1000), iterations: Infinity });
}

function ayarUygula() {
  seritCiz();
}

// ---------------------------------------------------------------- veri

async function yukle() {
  if (durum.yukleniyor) {
    return;
  }
  durum.yukleniyor = true;
  try {
    await yukleIc();
  } finally {
    durum.yukleniyor = false;
  }
}

/** Tam ekran sarı çağrı. Yalnız yağı hazır olan için çıkar; kendi zamanlayıcısıyla açılır ve kapanır. */
function cagriCiz(v) {
  clearTimeout(durum.cagriZamanlayici);
  durum.cagriZamanlayici = null;
  const simdi = Date.now() + durum.saatFarki;
  const sinirlar = durum.cagrilar.flatMap((c) => [c.basla, c.son]).filter((t) => t > simdi);
  if (sinirlar.length) {
    const bekle = Math.max(100, Math.min(...sinirlar) - simdi + 50);
    durum.cagriZamanlayici = setTimeout(() => {
      if (durum.sonVeri) {
        cagriCiz(durum.sonVeri);
      }
    }, bekle);
  }
  const aktif = aktifCagri(durum.cagrilar, v.sira, simdi);
  let kutu = $("tv-cagri");
  if (!aktif) {
    durum.cagriImza = null;
    durum.bekleyenSes = "";
    if (kutu) {
      kutu.classList.add("gizli");
      kutu.textContent = "";
    }
    return;
  }
  if (!kutu) {
    kutu = el("div", "tv2-cagri gizli");
    kutu.id = "tv-cagri";
    kutu.setAttribute("role", "alert");
    document.body.append(kutu);
  }
  const ad = durum.cagriAdlari.get(aktif.id) || "Kod " + aktif.satir.kod;
  const gelis = gelisGunuNotu(aktif.satir.gun, v.gun);
  const imza = aktif.id + "|" + aktif.basla + "|" + ad + "|" + gelis;
  if (imza !== durum.cagriImza) {
    durum.cagriImza = imza;
    kutu.textContent = "";
    const no = el("p", "tv2-cagri-no", String(aktif.satir.sira_no || "–"));
    if (gelis) {
      no.append(el("span", "tv2-gelis", gelis));
    }
    kutu.append(
      el("p", "tv2-cagri-ust", "YAĞINIZ HAZIR"),
      no,
      el("p", "tv2-cagri-ad tv2-buyuk" + adBoyu(ad), ad),
      el("p", "tv2-cagri-alt", "OFİSE GELİN")
    );
    kutu.classList.remove("gizli");
  }
  const calinacak = aktif.id + "|" + aktif.basla;
  if (calinacak !== durum.calinan) {
    durum.calinan = calinacak;
    void cagriSesi(anonsMetni(aktif.satir.sira_no, ad));
  }
}

/** Yağı yeni yazılanları çağrı sırasına koyar. Ekran yeni açıldıysa yalnız son bir dakikada bitenler çağrılır. */
function cagrilariGuncelle(hazir, simdi) {
  const yeniler = durum.duyurulan === null
    ? hazir.filter((s) => simdi - Number(s.bitis) < CAGRI_ILK_ACILIS_MS)
    : yeniHazirlar(durum.duyurulan, hazir);
  if (yeniler.length) {
    durum.cagrilar = cagriEkle(durum.cagrilar, yeniler.map((s) => s.id), simdi);
  }
  durum.duyurulan = new Set(hazir.map((s) => s.id));
}

async function ekranCiz(v) {
  $("baslik").textContent = v.yaghane.ad;
  document.title = v.yaghane.ad + " · sıra ekranı";

  // Önce bütün adlar çözülür, sonra ekran tek seferde çizilir (yarım çizim görünmez).
  const simdi = Date.now() + durum.saatFarki;
  const hazir = yagiHazirlar(v.sira, simdi);
  const cagriAdlari = new Map();
  for (const s of hazir) {
    cagriAdlari.set(s.id, await gosterilenAd(v, s));
  }
  // YD17.2 (C7): Ekranda aynı kısaltmaya düşen isimler kodla ayırt edilir.
  const satirlar = ayniAdlariAyirt(await siraModeli(v));
  const kahraman = kahramanModeli(v, satirlar);
  const tarife = tarifeMetni(v.ayar);
  if (tarife !== durum.tarife) {
    durum.tarife = tarife;
    seritCiz();
  }
  const kahramanDegisti = kahramanCiz(kahraman);
  listeCiz(kahraman.tur === "sirada" ? satirlar.slice(1) : satirlar, kahramanDegisti);
  $("sayac").textContent = toplamMetni(satirlar.length);
  durum.cagriAdlari = cagriAdlari;
  cagrilariGuncelle(hazir, simdi);
  cagriCiz(v);
  tvV6Ciz(v);
}

async function yukleIc() {
  const r = await api("/api/yaghane/gun").catch(() => null);
  if (r && r.status === 401) {
    if (cihazIptalCevabiMi(r.status, r.body)) {
      return;
    }
    if (d.getItem("zs_cihaz_kurulu") === "1") {
      $("baglanti").classList.remove("gizli");
      return;
    }
    window.location.replace("/yaghane/?don=/yaghane/tv.html");
    return;
  }
  if (!r || r.status !== 200) {
    $("baglanti").classList.remove("gizli");
    return;
  }
  $("baglanti").classList.add("gizli");
  const v = r.body;
  const cihaz = cihazOturumuUygula(v, "tv", d);
  if (cihaz && cihaz.rol !== "tv") {
    return;
  }
  const kisaDegisti = durum.sonKisaAd !== (v.yaghane && v.yaghane.kisa_ad);
  durum.sonVeri = v;
  if (kisaDegisti) {
    durum.sonKisaAd = v.yaghane ? v.yaghane.kisa_ad : "";
    seritCiz();
  }
  if (Number.isFinite(Number(v.simdi))) {
    durum.saatFarki = Number(v.simdi) - Date.now();
    saatCiz();
  }
  if (durum.iz !== v.ayar.anahtar_izi || (!durum.anahtar && v.ayar.anahtar_izi)) {
    durum.iz = v.ayar.anahtar_izi;
    durum.anahtar = (await cihazAnahtari(d, v.yaghane.kisa_ad, v.ayar.anahtar_izi)).anahtar;
    adBellek.clear();
  }
  await ekranCiz(v);
}

// ---------------------------------------------------------------- ayar penceresi

function ayarAc() {
  const a = durum.ayar;
  durum.tamAdOnay = false;
  $("ayar-tam-ad-not").classList.remove("uyarili");
  $("ayar-karsilama").value = a.karsilama;
  $("ayar-duyuru").value = a.duyuru;
  const kutucuk = $("ayar-tam-ad");
  kutucuk.checked = a.tamAd;
  const hazir = Boolean(durum.sonVeri && durum.sonVeri.ayar.ad_gizli);
  kutucuk.disabled = (!durum.anahtar || !hazir) && !a.tamAd;
  let not = "Kapalıyken ad kısaltılır (Ayşe D.). Adını istemeyen müşteriyi ofis sıradaki ⋯ menüsünden gizler.";
  if (!durum.anahtar) {
    not = "Bu tarayıcıda fabrika anahtarı yüklü değil; tam ad açılamaz.";
  } else if (!hazir) {
    not = "Tam ad için veritabanı güncellemesi (goc-ad-gizli.sql) bekleniyor.";
  }
  $("ayar-tam-ad-not").textContent = not;
  clearTimeout(uyandir.zaman);
  document.body.classList.remove("bosta");
  $("ayar-pencere").classList.remove("gizli");
  $("ayar-karsilama").focus();
}

function ayarKapat() {
  $("ayar-pencere").classList.add("gizli");
  $("ayar").focus();
  imzaCiz();
  uyandir();
}

function ayarDegisti(yeni) {
  durum.ayar = yeni;
  ayarUygula();
  ayarKapat();
  if (durum.sonVeri) {
    ekranCiz(durum.sonVeri);
  } else {
    yukle();
  }
}

function ayarKaydet(olay) {
  olay.preventDefault();
  const ham = {
    karsilama: $("ayar-karsilama").value,
    duyuru: $("ayar-duyuru").value,
    tamAd: $("ayar-tam-ad").checked,
  };
  // YD25 (KVKK): tam ad salondaki herkese görünür; açarken bir kez sorulur.
  if (ham.tamAd && !durum.ayar.tamAd && !durum.tamAdOnay) {
    durum.tamAdOnay = true;
    $("ayar-tam-ad-not").textContent = "Salondaki herkes müşterilerin tam adını ve kilosunu görecek. Salona 'Adınızın görünmesini istemiyorsanız ofise söyleyin' yazısını as, sonra yeniden Kaydet'e bas.";
    $("ayar-tam-ad-not").classList.add("uyarili");
    return;
  }
  const metin = tvAyarYaz(ham);
  d.setItem(AYAR_ANAHTARI, metin);
  ayarDegisti(tvAyarOku(metin));
}

function ayarSifirla() {
  d.removeItem(AYAR_ANAHTARI);
  ayarDegisti(tvAyarOku(null));
}

// ---------------------------------------------------------------- başlangıç

function uyandir() {
  document.body.classList.remove("bosta");
  clearTimeout(uyandir.zaman);
  if (!$("ayar-pencere").classList.contains("gizli")) {
    return;
  }
  uyandir.zaman = setTimeout(() => {
    if ($("ayar-pencere").classList.contains("gizli")) {
      const dugmeler = $("dugmeler");
      const aktif = document.activeElement;
      if (dugmeler && aktif && typeof dugmeler.contains === "function" && dugmeler.contains(aktif) && typeof aktif.blur === "function") {
        aktif.blur();
      }
      document.body.classList.add("bosta");
    }
  }, BOSTA_MS);
}

/** YD17.4 (P7e): TV'nin en altına küçük, sade imza (tv.html değiştirilmeden dinamik eklenir; QR ve ayar yok). */
function imzaCiz() {
  if (typeof document === "undefined" || $("tv-imza")) {
    return;
  }
  const ana = document.querySelector("main.tv2");
  if (!ana) {
    return;
  }
  const imza = el("p", "tv2-imza", TV_IMZA_METNI);
  imza.id = "tv-imza";
  ana.append(imza);
}

/** YD25: bu ekranda daha önce ses açıldıysa hatırlanır. Tarayıcı, sayfa yenilenince ses için bir dokunuş ister. */
const SES_ANAHTARI = "zd_tv_ses";

function sesUyarisiCiz() {
  let kutu = $("tv-ses-kapali");
  if (!kutu) {
    const alt = $("dugmeler");
    if (!alt) {
      return;
    }
    kutu = el("span", "tv2-uyari gizli", "Ses kapalı · ekrana dokun");
    kutu.id = "tv-ses-kapali";
    alt.prepend(kutu);
  }
  kutu.classList.toggle("gizli", durum.sesAcik);
  document.body.classList.toggle("ses-kapali", !durum.sesAcik);
}

/** "Sesi aç · Test et": kullanıcı dokunuşuyla açılır ve duyurulur. */
async function sesiAc(metin) {
  d.setItem(SES_ANAHTARI, "1");
  void ekranKilidiAl();
  if (await ditDit()) {
    setTimeout(() => konus(metin), 2300);
  }
}

/**
 * Ekrana herhangi bir dokunuş sesi açar. Telefonda tarayıcı izni parmak KALKINCA verir (pointerup/touchend);
 * pointerdown'da açılan ses askıda kalıyordu (YD33).
 */
async function dokununcaSes(e) {
  if (durum.sesAcik || (e.target && e.target === $("ses"))) {
    return;
  }
  // Tek dokunuş birkaç olay üretir; ses bir kez çalar.
  if (durum.sesAciliyor) {
    return;
  }
  durum.sesAciliyor = true;
  void ekranKilidiAl();
  try {
    if (durum.bekleyenSes) {
      await cagriSesi(durum.bekleyenSes);
    } else {
      await ditDit();
    }
  } finally {
    durum.sesAciliyor = false;
  }
}

async function ekranKilidiAl() {
  if (typeof navigator === "undefined" || !navigator.wakeLock || typeof navigator.wakeLock.request !== "function") {
    return;
  }
  if (document.visibilityState && document.visibilityState !== "visible") {
    return;
  }
  if (durum.ekranKilidi) {
    return;
  }
  try {
    const kilit = await navigator.wakeLock.request("screen");
    durum.ekranKilidi = kilit;
    if (kilit && typeof kilit.addEventListener === "function") {
      kilit.addEventListener("release", () => {
        if (durum.ekranKilidi === kilit) {
          durum.ekranKilidi = null;
        }
      });
    }
  } catch {
    // tarayıcı veya enerji ayarı izin vermediyse sessiz devam edilir
  }
}

/** Liste başlığı: SIRA | AD SOYAD + toplam | KİLO | ÖNÜNDE. tv.html değişmez; sütunlar satırlarla aynı ızgaradadır. */
function listeBasligiKur() {
  const ust = document.querySelector(".tv2-sira-ust");
  const sira = document.querySelector(".tv2-etiket");
  if (!ust || !sira) {
    return;
  }
  sira.textContent = "SIRA";
  const ad = el("span", "tv2-etiket tv2-baslik-ad", "AD SOYAD");
  ad.append($("sayac"));
  ust.append(ad, el("span", "tv2-etiket tv2-baslik-sag", "KİLO"), el("span", "tv2-etiket tv2-baslik-sag", "ÖNÜNDE"));
}

function tamEkranGuncelle() {
  $("tam-ekran").textContent = document.fullscreenElement ? "Tam ekrandan çık" : "Tam ekran";
  imzaCiz();
  uyandir();
}

function baslat() {
  d = depo();
  durum.ayar = tvAyarOku(d.getItem(AYAR_ANAHTARI));
  $("ses").addEventListener("click", () => {
    void sesiAc("Ses açık. Yağı hazır olanlar okunacak.");
  });
  for (const olay of ["pointerup", "touchend", "click", "keydown"]) {
    document.addEventListener(olay, dokununcaSes);
  }
  // Tarayıcı izin veriyorsa (ana ekrana eklenmiş sayfa gibi) dokunuşsuz açılır.
  void sesiUyandir();
  sesUyarisiCiz();
  listeBasligiKur();
  $("tam-ekran").addEventListener("click", () => {
    void ekranKilidiAl();
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => null);
    } else {
      document.documentElement.requestFullscreen?.().catch(() => null);
    }
  });
  $("ayar").addEventListener("click", ayarAc);
  $("ayar-kapat").addEventListener("click", ayarKapat);
  $("ayar-varsayilan").addEventListener("click", ayarSifirla);
  $("ayar-form").addEventListener("submit", ayarKaydet);
  $("ayar-pencere").addEventListener("click", (olay) => {
    if (olay.target === $("ayar-pencere")) {
      ayarKapat();
    }
  });
  document.addEventListener("keydown", (olay) => {
    if (olay.key === "Escape" && !$("ayar-pencere").classList.contains("gizli")) {
      ayarKapat();
    }
  });
  for (const olay of ["mousemove", "pointerdown", "touchstart", "keydown", "focusin"]) {
    document.addEventListener(olay, uyandir);
  }
  document.addEventListener("fullscreenchange", tamEkranGuncelle);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      void ekranKilidiAl();
      void sesiUyandir();
    }
  });
  let boyutZamani = null;
  window.addEventListener("resize", () => {
    clearTimeout(boyutZamani);
    boyutZamani = setTimeout(() => {
      seritCiz();
      kaymaYenile();
    }, 300);
  });
  window.addEventListener("load", () => {
    seritCiz();
    kaymaYenile();
  });
  imzaCiz();
  uyandir();
  void ekranKilidiAl();
  ayarUygula();
  saatCiz();
  setInterval(saatCiz, SAAT_MS);
  setInterval(() => {
    if (!kesintiBeklemedeMi()) {
      yukle();
    }
  }, YENILEME_MS);
  setInterval(kaymaKare, 1000);
  yukle();
}

if (typeof window !== "undefined" && typeof document !== "undefined" && typeof document.createElement === "function") {
  baslat();
}
