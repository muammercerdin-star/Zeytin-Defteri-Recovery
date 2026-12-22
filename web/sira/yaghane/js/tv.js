// Ekrana yansıt (TV) · bekleme salonu panosu (T8-TV): üretime son giren, yağı hazır olanlar, bekleyen üretim sırası.
// İsimler bu bilgisayarda çözülür ve kısaltılır ("Ayşe D."); sunucuya isim gitmez. "Tam ad göster" yalnız bu
// tarayıcıda açılır, varsayılan kapalıdır. Sıra satırında zeytin kilosu görünür (kantarla tartıldıysa "NET:");
// kasa sayısı, telefon ve plaka gösterilmez.
// Yağı yeni yazılan çiftçi sesli okunur ("Sıra 23, Ayşe D., yağınız hazır."); anons her zaman kısa adı okur.
// Ses için bir kez "Sesi aç"a basılır. Karşılama ve duyuru yazısı "zd_tv_ayar" anahtarında, yalnız bu tarayıcıda durur.
import { adCoz, kisalt } from "./anahtar.js";
import { api, cihazAnahtari, depo, el, kesintiBeklemedeMi, kg } from "./ortak.js";
// YD5: v6 TV düzeni (yalnız ?gorunum=yeni / zd_gorunum=yeni; varsayılan TV aynen).
import { tvV6Ciz } from "./tvV6.js";
import { cihazIptalCevabiMi, cihazOturumuUygula } from "./cihazEkran.js";
import { tvYerYazisi } from "./okutmaHesap.js";
import { tvCagriHesapla } from "./yagciHesap.js";
import { gununBiteni } from "./gunHesap.js";

const YENILEME_MS = 10000;
const SAAT_MS = 5000;
const ANONS_MS = 9000;
export const BOSTA_MS = 4000;
const KAYMA_BEKLE_MS = 4000;
const KAYMA_HIZ_VH = 2.5;
const SAYFA_MS = 8000;
const SERIT_HIZ_VH = 9;
const AD_BELLEK_EN_COK = 500;
export const HAZIR_GORUNEN = 4;
export const TV_IMZA_METNI = "Bu sıra ekranı Zeytin Defteri ile";

export const AYAR_ANAHTARI = "zd_tv_ayar";
export const VARSAYILAN_KARSILAMA = "Mahsulünüz Bereketli Olsun";
export const VARSAYILAN_DUYURU = "ÜRETİMLER SIRA GELDİKTEN 1-2 SAAT İÇERİSİNDE TAMAMLANMAKTADIR.\nLÜTFEN SIRANIZ GELMEDEN İÇERİ GİRMEYİNİZ.";
export const QR_NOTU = "Sıranı telefonundan da takip edebilirsin: fişteki QR'ı okut ya da sira.zeytindefteri.tr/bul";
export const KARSILAMA_EN_COK = 80;
export const DUYURU_EN_COK = 400;

const AYLAR = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const GUNLER = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];
const RENKLER = ["mavi", "mor", "yesil", "turkuaz", "amber", "turuncu"];

const $ = (id) => document.getElementById(id);
const durum = {
  anahtar: null,
  iz: undefined,
  sesAcik: false,
  duyurulan: null,
  kuyruk: [],
  konusuyor: false,
  yukleniyor: false,
  ayar: null,
  sonVeri: null,
  kahramanImza: null,
  hazirImza: null,
  hazirListe: [],
  hazirSayfa: 0,
  ekranKilidi: null,
  saatFarki: 0,
  cagriZamanlayici: null,
  gecCagrilar: [],
};
const adBellek = new Map();
const kayma = { imza: null, y: 0, tur: 0, bekleyen: 0, sayfa: 0, son: 0, aktif: false };
const serit = { animasyon: null };
let d = null;

// ---------------------------------------------------------------- saf yardımcılar (Node testinde sınanır)

/**
 * Yağı hazır (yağ yazılmış, teslim edilmemiş) satırlar; bugun verilirse eski günler dışlanır, en yeni bitiş önce.
 * YD19.3: "bugün" bitiş günüdür (dün gelip bugün biten görünür).
 */
export function hazirlar(sira, bugun = null, baslangic = "05:00") {
  return sira
    .filter((s) => s.yag_kg && !s.teslim && gununBiteni(s, bugun, baslangic))
    .sort((a, b) => Number(b.bitis || 0) - Number(a.bitis || 0));
}

/** Yağı hazır olanlar şeridi için sayfa dilimi ve "+N kişi" kalan hesabı. */
export function hazirSayfasi(liste, sayfa = 0, boyut = HAZIR_GORUNEN) {
  const tumu = Array.isArray(liste) ? liste : [];
  const sinir = Math.max(1, Math.trunc(Number(boyut) || HAZIR_GORUNEN));
  if (!tumu.length) {
    return { gorunen: [], kalan: 0, sayfa: 0, sayfaSayisi: 0 };
  }
  if (tumu.length <= sinir) {
    return { gorunen: tumu, kalan: 0, sayfa: 0, sayfaSayisi: 1 };
  }
  const sayfaSayisi = Math.ceil(tumu.length / sinir);
  const indeks = ((Math.trunc(Number(sayfa) || 0) % sayfaSayisi) + sayfaSayisi) % sayfaSayisi;
  const bas = indeks * sinir;
  const gorunen = tumu.slice(bas, bas + sinir);
  return { gorunen, kalan: tumu.length - gorunen.length, sayfa: indeks, sayfaSayisi };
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

export function anonsMetni(siraNo, ad) {
  return "Sıra " + siraNo + ", " + ad + ", yağınız hazır.";
}

function ikiHane(n) {
  return String(n).padStart(2, "0");
}

/** Türkiye saati UTC+3'tür (2016'dan beri yaz/kış değişimi yok); televizyonun saat dilimi ayarına güvenilmez. */
const TR_FARK_MS = 3 * 60 * 60 * 1000;

/** Üst şeritteki tarih ve saat: "6 Aralık 2026 Pazar · 19:52" (YD25: her zaman Türkiye saati). */
export function tarihSaatMetni(an) {
  const t = new Date(an.getTime() + TR_FARK_MS);
  const tarih = t.getUTCDate() + " " + AYLAR[t.getUTCMonth()] + " " + t.getUTCFullYear();
  const saat = ikiHane(t.getUTCHours()) + ":" + ikiHane(t.getUTCMinutes());
  return tarih + " " + GUNLER[t.getUTCDay()] + " · " + saat;
}

/** YD25: bekleyenin satırındaki yazı: "Sıradaki · ~02:30" ya da "Önünde 9 kişi · ~yarın 02:30". */
export function onundeMetni(indeks, tahmini) {
  const onde = Math.max(0, Math.trunc(Number(indeks) || 0));
  const bas = onde === 0 ? "Sıradaki" : "Önünde " + onde + " kişi";
  return tahmini ? bas + " · " + tahmini : bas;
}

/** YD25: sıkımı bitti ama yağı henüz yazılmadı; en çok bu süre "yağı ölçülüyor" diye görünür. */
export const OLCULUYOR_MS = 45 * 60 * 1000;

export function olculenler(sira, simdi) {
  return (Array.isArray(sira) ? sira : [])
    .filter((s) => s.durum === "bitti" && !s.yag_kg && !s.teslim && Number(s.bitis) > 0 && simdi - Number(s.bitis) < OLCULUYOR_MS)
    .sort((a, b) => Number(b.bitis) - Number(a.bitis));
}

/**
 * YD25: 60 sn'lik çağrı kutusu yazısı (ad yok). Kod da yazılır: önceki günden aynı sıra no'lu biri olabilir.
 * Yağ henüz yazılmadıysa ofise çağrılmaz.
 */
export function cagriYazisi(aktif, satir) {
  if (!satir) {
    return aktif.metin;
  }
  const kim = String(satir.sira_no || "–") + (satir.kod ? " · Kod " + satir.kod : "");
  return satir.yag_kg ? "Yağınız çıktı · " + kim + " · Ofise geçebilirsiniz" : "Sıkımınız bitti · " + kim + " · Yağınız ölçülüyor";
}

/** Sıra no kutusunun rengi sıra numarasına bağlıdır; liste kaysa da bir kişinin rengi değişmez (11 turuncu, 12 mavi…). */
export function noRengi(siraNo) {
  const n = Math.abs(Math.trunc(Number(siraNo) || 0));
  return RENKLER[n % RENKLER.length];
}

/** Kantarla (cihazdan okunarak) tartıldı mı. */
export function kantarMi(s) {
  return Boolean(s) && s.tartim_kaynak === "KANTAR";
}

/** Satırın kilo yazısı: kantarda "NET: 1.015 kg", elle girilende "450 kg"; kilo yoksa boş. */
export function kiloMetni(s) {
  const deger = Number(s && s.kg);
  if (!Number.isFinite(deger) || deger <= 0) {
    return "";
  }
  const metin = kg(deger);
  if (kantarMi(s)) {
    return "NET: " + metin;
  }
  return metin;
}

/** İşlenenlerden üretime en son gireni (en yeni başlama) seçer; yoksa null. */
export function sonGiren(isleniyorlar) {
  let son = null;
  for (const s of isleniyorlar) {
    if (!son || Number(s.baslama || 0) >= Number(son.baslama || 0)) {
      son = s;
    }
  }
  return son;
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
    duyuru: metinAl(veri.duyuru, DUYURU_EN_COK, VARSAYILAN_DUYURU),
    tamAd: veri.tamAd === true,
  };
}

/** Kaydedilecek biçim (yalnız üç alan). */
export function tvAyarYaz(ayar) {
  const temiz = tvAyarOku(JSON.stringify(ayar || {}));
  return JSON.stringify(temiz);
}

/** Alt şeridin maddeleri: fabrikanın duyuruları, en sonda sabit QR notu (varsa yağhanenin kısa adıyla). */
export function seritMaddeleri(ayar, kisaAd) {
  const kisa = String(kisaAd || "").trim();
  const not = kisa ? QR_NOTU + " · Yağhane adı: " + kisa : QR_NOTU;
  return duyuruMaddeleri(ayar.duyuru).concat([not]);
}

/**
 * Otomatik kaymanın bir adımı. y: konum (px), dt: geçen süre (ms), hiz: px/sn, tur: bir liste kopyasının
 * yüksekliği + aradaki boşluk. Tur bitince başa sarılır (ikinci kopya aynı görüntüde olduğu için atlama görünmez).
 */
export function kaymaAdimi(y, dt, hiz, tur) {
  if (!(tur > 0)) {
    return { y: 0, sardi: false };
  }
  const yeni = y + (hiz * Math.max(0, dt)) / 1000;
  if (yeni >= tur) {
    return { y: yeni % tur, sardi: true };
  }
  return { y: yeni, sardi: false };
}

/** Görünen satırların imzası: değişmediyse DOM'a dokunulmaz (titreme olmaz). */
export function listeImzasi(satirlar) {
  return JSON.stringify(satirlar);
}

// ---------------------------------------------------------------- ad çözme

async function tamAdCoz(v, s) {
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

/** Anons ve kısaltılmış gösterim: her zaman kısa ad. */
async function kisaAd(v, s) {
  return adSecimi(await tamAdCoz(v, s), false, s.kod);
}

async function gosterilenAd(v, s) {
  return adSecimi(await tamAdCoz(v, s), durum.ayar.tamAd, s.kod);
}

// ---------------------------------------------------------------- ses

function zil() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) {
      return;
    }
    const ctx = zil.ctx || (zil.ctx = new Ctx());
    const t = ctx.currentTime;
    for (const [i, f] of [[0, 784], [1, 523]]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + i * 0.45);
      g.gain.exponentialRampToValueAtTime(0.3, t + i * 0.45 + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.45 + 0.6);
      o.connect(g).connect(ctx.destination);
      o.start(t + i * 0.45);
      o.stop(t + i * 0.45 + 0.65);
    }
  } catch (e) {
    // ses yoksa sessiz geç
  }
}

function konus(metin, bitince) {
  const s = window.speechSynthesis;
  if (!s || typeof SpeechSynthesisUtterance !== "function") {
    bitince();
    return;
  }
  const u = new SpeechSynthesisUtterance(metin);
  u.lang = "tr-TR";
  u.rate = 0.9;
  const tr = s.getVoices().find((v) => /^tr/i.test(v.lang));
  if (tr) {
    u.voice = tr;
  }
  u.onend = bitince;
  u.onerror = bitince;
  s.speak(u);
}

function siradakiAnons() {
  if (durum.konusuyor || durum.kuyruk.length === 0) {
    return;
  }
  durum.konusuyor = true;
  const metin = durum.kuyruk.shift();
  const bant = $("anons");
  bant.textContent = metin;
  bant.classList.remove("gizli");
  const bitti = () => {
    setTimeout(() => {
      bant.classList.add("gizli");
      durum.konusuyor = false;
      siradakiAnons();
    }, ANONS_MS);
  };
  if (durum.sesAcik) {
    zil();
    setTimeout(() => konus(metin, () => konus(metin, bitti)), 1200);
  } else {
    bitti();
  }
}

// ---------------------------------------------------------------- çizim

function azHareket() {
  return Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
}

function saatCiz() {
  // Cihazın saati yanlışsa sunucu saatiyle düzeltilir (farkı her /gun cevabı günceller).
  $("saat").textContent = tarihSaatMetni(new Date(Date.now() + durum.saatFarki));
}

async function kahramanModeli(v) {
  if (v.ayar.duraklama) {
    return { tur: "durakli" };
  }
  const isleniyor = v.sira.filter((s) => s.durum === "isleniyor");
  const son = sonGiren(isleniyor);
  if (!son) {
    return { tur: "bos" };
  }
  const digerleri = [];
  for (const s of isleniyor) {
    if (s !== son) {
      const diger = { no: s.sira_no, kod: s.kod, ad: await gosterilenAd(v, s) };
      // YD3: TV'de yalnız havuz numarası (göz yok); seçilmediyse alan hiç eklenmez.
      if (tvYerYazisi(s)) {
        diger.havuz = tvYerYazisi(s);
      }
      digerleri.push(diger);
    }
  }
  const model = {
    tur: "aktif",
    no: son.sira_no,
    kod: son.kod,
    ad: await gosterilenAd(v, son),
    kantar: kantarMi(son),
    kilo: kiloMetni(son),
    tahmini: son.tahmini || "",
    digerleri,
  };
  if (tvYerYazisi(son)) {
    model.havuz = tvYerYazisi(son);
  }
  return model;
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
  kart.classList.toggle("durakli", m.tur === "durakli");
  kart.classList.toggle("bos", m.tur === "bos");
  ad.textContent = "";
  alt.textContent = "";
  $("isleniyor-net").textContent = "";
  if (m.tur === "durakli") {
    $("kahraman-etiket").textContent = "HAT DURAKLATILDI";
    ad.textContent = "Kısa ara";
    alt.textContent = "Makineler durdu; saatler ara bitince güncellenir.";
    return true;
  }
  $("kahraman-etiket").textContent = "ŞU AN SIKILAN";
  if (m.tur === "bos") {
    ad.textContent = "Şu an işlenen yok";
    return true;
  }
  ad.append(el("span", null, "Sıra " + m.no + " · "), el("span", "tv2-buyuk", m.ad));
  if (m.kantar) {
    ad.append(el("span", "tv2-buyuk tv2-kantar", " (KANTAR)"));
  }
  if (m.havuz) {
    ad.append(el("span", "tv2-havuz", " · " + m.havuz));
  }
  $("isleniyor-net").textContent = m.kilo;
  if (m.digerleri.length) {
    alt.append(el("span", null, "Ayrıca işleniyor: "));
    m.digerleri.forEach((x, i) => {
      const ayrac = i > 0 ? ", " : "";
      alt.append(el("span", null, ayrac + "Sıra " + x.no + " · "), el("span", "tv2-buyuk", x.ad));
      if (x.havuz) {
        alt.append(el("span", "tv2-havuz", " (" + x.havuz + ")"));
      }
    });
  } else if (m.tahmini) {
    alt.textContent = "Tahmini bitiş ~" + m.tahmini;
  }
  return true;
}

function hazirCiz(liste, zorla = false) {
  durum.hazirListe = liste;
  const parca = hazirSayfasi(liste, durum.hazirSayfa, HAZIR_GORUNEN);
  durum.hazirSayfa = parca.sayfa;
  const imza = JSON.stringify({ gorunen: parca.gorunen, kalan: parca.kalan, sayfa: parca.sayfa, sayfaSayisi: parca.sayfaSayisi });
  if (!zorla && imza === durum.hazirImza) {
    return false;
  }
  durum.hazirImza = imza;
  const kutu = $("hazir");
  kutu.textContent = "";
  $("hazir-kutu").classList.toggle("gizli", liste.length === 0);
  for (const h of parca.gorunen) {
    const kart = el("div", "tv2-hazir-kart");
    kart.append(el("span", "tv2-hazir-no", String(h.no)), el("span", "tv2-buyuk", h.ad));
    if (h.olculuyor) {
      kart.classList.add("olculuyor");
      kart.append(el("span", "tv2-olculuyor", "yağı ölçülüyor"));
    }
    kutu.append(kart);
  }
  if (parca.kalan > 0) {
    const ek = "+" + parca.kalan + " kişi" + (parca.sayfaSayisi > 1 ? " · " + (parca.sayfa + 1) + "/" + parca.sayfaSayisi : "");
    kutu.append(el("span", "tv2-hazir-fazla", ek));
  }
  return true;
}

function hazirSayfaIlerle() {
  if (durum.hazirListe.length <= HAZIR_GORUNEN) {
    return;
  }
  durum.hazirSayfa += 1;
  hazirCiz(durum.hazirListe, true);
}

async function siraModeli(v) {
  const satirlar = [];
  for (const s of v.sira.filter((x) => x.durum === "sirada")) {
    satirlar.push({
      no: s.sira_no,
      kod: s.kod,
      ad: await gosterilenAd(v, s),
      kantar: kantarMi(s),
      tahmini: onundeMetni(satirlar.length, s.tahmini ? "~" + s.tahmini : ""),
      kilo: kiloMetni(s),
      renk: noRengi(s.sira_no),
    });
  }
  return satirlar;
}

function satirCiz(m) {
  const li = el("li", "tv2-satir");
  const ad = el("span", "tv2-ad");
  const adMetin = el("span", "tv2-ad-metin");
  adMetin.append(el("span", "tv2-buyuk", m.ad));
  if (m.kantar) {
    adMetin.append(el("span", "tv2-buyuk tv2-kantar", " (KANTAR)"));
  }
  ad.append(adMetin);
  if (m.tahmini) {
    ad.append(el("span", "tv2-tahmini", m.tahmini));
  }
  const kilo = el("span", m.kantar ? "tv2-kg" : "tv2-kg elle", m.kilo);
  li.append(el("span", "tv2-no renk-" + m.renk, String(m.no)), ad, kilo);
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
    liste.append(el("li", "tv2-bos", "Sırada bekleyen yok."));
  }
  for (const m of satirlar) {
    const li = satirCiz(m);
    liste.append(li);
    kopya.append(li.cloneNode(true));
  }
  kaymaYenile();
}

/** Liste pencereye sığıyorsa sabit durur; taşıyorsa ikinci kopya açılır ve kayma konumu korunarak sürer. */
function kaymaYenile() {
  const pencere = $("pencere");
  const liste = $("liste");
  const kopya = $("liste-kopya");
  kopya.classList.add("gizli");
  if (pencere.clientHeight <= 0 || liste.offsetHeight <= pencere.clientHeight + 1) {
    kayma.aktif = false;
    kayma.y = 0;
    kayma.tur = 0;
    pencere.scrollTop = 0;
    return;
  }
  kopya.classList.remove("gizli");
  kayma.tur = kopya.offsetTop - liste.offsetTop;
  if (kayma.y >= kayma.tur) {
    kayma.y = kayma.y % kayma.tur;
  }
  if (!kayma.aktif) {
    kayma.aktif = true;
    kayma.bekleyen = KAYMA_BEKLE_MS;
    kayma.sayfa = 0;
  }
  pencere.scrollTop = kayma.y;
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
}

function kaymaKare(zaman) {
  const dt = kayma.son ? Math.min(zaman - kayma.son, 100) : 0;
  kayma.son = zaman;
  if (kayma.aktif && kayma.tur > 0) {
    if (kayma.bekleyen > 0) {
      kayma.bekleyen -= dt;
    } else if (azHareket()) {
      sayfaCevir(dt);
    } else {
      const hiz = Math.max(12, (window.innerHeight * KAYMA_HIZ_VH) / 100);
      const adim = kaymaAdimi(kayma.y, dt, hiz, kayma.tur);
      kayma.y = adim.y;
      if (adim.sardi) {
        kayma.bekleyen = KAYMA_BEKLE_MS;
      }
    }
    $("pencere").scrollTop = kayma.y;
  }
  window.requestAnimationFrame(kaymaKare);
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
  const maddeler = seritMaddeleri(durum.ayar, kisa);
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
  $("dilek").textContent = durum.ayar.karsilama;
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

const GEC_CAGRI_MS = 60 * 1000;

/**
 * YD26: yağı Bitti'den sonra (60 sn'lik pencere kapanınca) yazılanlar da çağrı kutusunda görünür: art arda 60'ar sn.
 * Pencere bu ekranda tutulur (yağın yazıldığı an sunucudan gelmez).
 */
export function gecCagriEkle(liste, satirlar, sira, simdi, sureMs = GEC_CAGRI_MS) {
  const kalan = (liste || []).filter((g) => g.son > simdi);
  for (const s of satirlar) {
    const pencere = tvCagriHesapla(sira, simdi);
    if ((pencere && Number(pencere.id) === Number(s.id)) || kalan.some((g) => g.id === s.id)) {
      continue;
    }
    const basla = Math.max(simdi, kalan.length ? kalan[kalan.length - 1].son : 0);
    kalan.push({ id: s.id, basla, son: basla + sureMs });
  }
  return kalan;
}

function gecCagri(v, simdi) {
  const g = durum.gecCagrilar.find((x) => x.basla <= simdi && simdi < x.son);
  const s = g ? v.sira.find((x) => Number(x.id) === Number(g.id) && x.durum === "bitti" && !x.teslim) : null;
  return s ? { id: s.id, metin: "", kalanMs: g.son - simdi } : null;
}

/** YD16: Biten sırayı 60 sn büyük çağrı kutusunda gösterir (ad YOK, yalnız sıra no; çakışanlar art arda). */
function cagriCiz(v) {
  if (durum.cagriZamanlayici) {
    clearTimeout(durum.cagriZamanlayici);
    durum.cagriZamanlayici = null;
  }
  if (typeof document === "undefined" || !document.body) {
    return;
  }
  const simdi = Date.now() + durum.saatFarki;
  const aktif = v && Array.isArray(v.sira) ? tvCagriHesapla(v.sira, simdi) || gecCagri(v, simdi) : null;
  let kutu = $("tv-cagri");
  if (!aktif) {
    if (kutu) {
      kutu.classList.add("gizli");
      kutu.textContent = "";
    }
    return;
  }
  if (!kutu) {
    kutu = el("div", "tv2-cagri gizli");
    kutu.id = "tv-cagri";
    kutu.setAttribute("role", "status");
    kutu.setAttribute("aria-live", "polite");
    document.body.append(kutu);
  }
  kutu.textContent = cagriYazisi(aktif, v.sira.find((s) => Number(s.id) === Number(aktif.id)));
  kutu.classList.remove("gizli");
  const bekle = Math.max(250, Math.min(aktif.kalanMs + 100, 61000));
  durum.cagriZamanlayici = setTimeout(() => {
    if (durum.sonVeri) {
      cagriCiz(durum.sonVeri);
    }
  }, bekle);
}

async function ekranCiz(v) {
  $("baslik").textContent = v.yaghane.ad;
  document.title = v.yaghane.ad + " · sıra ekranı";

  // Önce bütün adlar çözülür, sonra ekran tek seferde çizilir (yarım çizim görünmez).
  const kahraman = await kahramanModeli(v);
  const hazir = hazirlar(v.sira, v.gun, v.ayar && v.ayar.gun_baslangic);
  const hazirListe = [];
  const adlar = new Map();
  for (const s of hazir) {
    adlar.set(s.id, await kisaAd(v, s));
    hazirListe.push({ no: s.sira_no, kod: s.kod, ad: await gosterilenAd(v, s) });
  }
  // YD25: sıkımı biten ama yağı yazılmayan kişi hiçbir listede kaybolmasın.
  for (const s of olculenler(v.sira, Date.now() + durum.saatFarki)) {
    hazirListe.push({ no: s.sira_no, kod: s.kod, ad: await gosterilenAd(v, s), olculuyor: true });
  }
  const satirlar = await siraModeli(v);

  // YD17.2 (C7): Ekranda aynı kısaltmaya düşen isimler kodla ayırt edilir.
  const tumGorunen = [];
  if (kahraman.tur === "aktif") {
    tumGorunen.push(kahraman);
    for (const x of kahraman.digerleri) {
      tumGorunen.push(x);
    }
  }
  for (const h of hazirListe) {
    tumGorunen.push(h);
  }
  for (const m of satirlar) {
    tumGorunen.push(m);
  }
  const ayirtEdilmis = ayniAdlariAyirt(tumGorunen);
  let idx = 0;
  if (kahraman.tur === "aktif") {
    kahraman.ad = ayirtEdilmis[idx++].ad;
    for (const x of kahraman.digerleri) {
      x.ad = ayirtEdilmis[idx++].ad;
    }
  }
  for (const h of hazirListe) {
    h.ad = ayirtEdilmis[idx++].ad;
  }
  for (const m of satirlar) {
    m.ad = ayirtEdilmis[idx++].ad;
  }

  const kahramanDegisti = kahramanCiz(kahraman);
  const hazirDegisti = hazirCiz(hazirListe);
  const ustDegisti = kahramanDegisti || hazirDegisti;
  const yeniler = yeniHazirlar(durum.duyurulan, hazir);
  durum.gecCagrilar = gecCagriEkle(durum.gecCagrilar, yeniler, v.sira, Date.now() + durum.saatFarki);
  for (const s of yeniler) {
    durum.kuyruk.push(anonsMetni(s.sira_no, adlar.get(s.id)));
  }
  durum.duyurulan = new Set(hazir.map((s) => s.id));
  siradakiAnons();
  listeCiz(satirlar, ustDegisti);
  cagriCiz(v);
  $("sayac").textContent = "Sırada bekleyen: " + satirlar.length + (v.ozet && v.ozet.biter ? " · Sıra biter ~" + v.ozet.biter : "");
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
  kutucuk.disabled = !durum.anahtar && !a.tamAd;
  $("ayar-tam-ad-not").textContent = durum.anahtar
    ? "Kapalıyken ad kısaltılır (Ayşe D.). Tam ad yalnız bu ekranda gösterilir."
    : "Bu tarayıcıda fabrika anahtarı yüklü değil; tam ad açılamaz.";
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
    $("ayar-tam-ad-not").textContent = "Salondaki herkes müşterilerin tam adını görecek. Müşterilerin izni varsa yeniden Kaydet'e bas.";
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
    kutu = el("span", "tv2-uyari gizli", "Ses kapalı · açmak için ekrana bir kez dokun");
    kutu.id = "tv-ses-kapali";
    alt.prepend(kutu);
  }
  kutu.classList.toggle("gizli", durum.sesAcik || d.getItem(SES_ANAHTARI) !== "1");
}

function sesiAc(metin) {
  durum.sesAcik = true;
  d.setItem(SES_ANAHTARI, "1");
  void ekranKilidiAl();
  zil();
  if (metin) {
    konus(metin, () => {});
  }
  $("ses").textContent = "Ses açık · Test et";
  sesUyarisiCiz();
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

function tamEkranGuncelle() {
  $("tam-ekran").textContent = document.fullscreenElement ? "Tam ekrandan çık" : "Tam ekran";
  imzaCiz();
  uyandir();
}

function baslat() {
  d = depo();
  durum.ayar = tvAyarOku(d.getItem(AYAR_ANAHTARI));
  $("ses").addEventListener("click", () => {
    sesiAc("Ses açık. Yağı hazır olanlar okunacak.");
  });
  for (const olay of ["pointerdown", "keydown"]) {
    document.addEventListener(olay, (e) => {
      if (!durum.sesAcik && d.getItem(SES_ANAHTARI) === "1" && e.target !== $("ses")) {
        sesiAc("");
      }
    });
  }
  sesUyarisiCiz();
  const siraEtiketi = document.querySelector(".tv2-etiket");
  if (siraEtiketi) {
    siraEtiketi.textContent = "SIRA BEKLEYENLER";
  }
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
  setInterval(hazirSayfaIlerle, SAYFA_MS);
  setInterval(() => {
    if (!kesintiBeklemedeMi()) {
      yukle();
    }
  }, YENILEME_MS);
  window.requestAnimationFrame(kaymaKare);
  yukle();
}

if (typeof window !== "undefined" && typeof document !== "undefined" && typeof document.createElement === "function") {
  baslat();
}
