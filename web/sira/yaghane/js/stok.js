// T5: Yağ deposu (#depo), Teneke ve bidon (#ambalaj), Pirina (#pirina) sayfaları ve Gösterge (#ozet) "Yağ deposu" kartı.
// Yalnız yeni görünümde ve stok_acik (kasa_acik=1 + goc-stok.sql) açıkken görünür. Açıklama, düzeltme sebebi, tedarikçi,
// birim fiyat, tutar ve not bu bilgisayarda fabrika anahtarından türetilen veri anahtarıyla şifrelenir; sunucu okuyamaz.
// Çözülmüş hiçbir veri tarayıcı deposuna yazılmaz; DOM'a yalnız textContent ile yazılır (CSP uyumlu).
import { kritikSayisi } from "./v6ParaHesap.js";
import { kayitCoz, kayitSifrele } from "./anahtar.js";
import { kurusOku, tlYaz } from "./cari.js";
import { sayiOku } from "./kantar.js";
import { islemKimligi } from "./kuyruk.js";
import { api, dugme, el } from "./ortak.js";
import { YETKI_MESAJI, yetkiKisitliMi } from "./yetki.js";
import {
  stokTurleri,
  TANK_TURLERI,
  ambalajAciklamaNesnesi,
  ambalajTuruAdi,
  litreMetni,
  stokAciklamaNesnesi,
  tankDurumu,
  tankTuruAdi,
  teslimStokPlani,
  tonMetni,
} from "./stokHesap.js";

const s = {
  veri: null,
  anahtarDurumu: null,
  yardim: {},
  sayfa: null,
  ozetGorunur: false,
  kaplar: new Map(),
  ozetKap: null,
  ayarKap: null,
  yukleniyor: false,
  yuklendi: false,
  sonSurum: undefined,
  tekrarOku: false,
  okuma: null,
  yukGun: null,
  hata: null,
  sonAnahtar: null,
  depo: null,
  ambalaj: null,
  pirina: null,
  ureticiAdlari: new Map(),
  stokCozulen: new Map(),
  ambalajCozulen: new Map(),
  tankForm: null,
  hareketForm: { tankId: "", yon: "GIRIS", lt: "", ureticiId: "", sebep: "", not: "", teneke16: "", bidon5: "", op: null, iz: "", gonderiliyor: false },
  ambalajForm: { tur: "TENEKE16", yon: "GIRIS", adet: "", tedarikci: "", birimTl: "", tutarTl: "", sebep: "", not: "", op: null, iz: "", gonderiliyor: false },
  pirinaForm: { gun: "", ton: "", gonderiliyor: false },
};

/** Yazılan tam sayı (adet): boş 0; buçuklu, eksi ya da okunamayan null. */
function adetOku(metin) {
  if (String(metin || "").trim() === "") {
    return 0;
  }
  const n = sayiOku(String(metin));
  return n !== null && Number.isInteger(n) && n >= 0 ? n : null;
}

function kimYaziyor() {
  return s.yardim.kim ? String(s.yardim.kim() || "") : "";
}

/** YD38: form yarım doluyken form elemanına dokunmadan yalnız adı verilen bölümü tazeler. */
function bolumYenile(kap, ad, yeni) {
  const eski = typeof kap.querySelector === "function" ? kap.querySelector('[data-bolum="' + ad + '"]') : null;
  if (eski && typeof eski.replaceWith === "function") {
    yeni.dataset.bolum = ad;
    eski.replaceWith(yeni);
  }
}

function bolum(ad, oge) {
  oge.dataset.bolum = ad;
  return oge;
}

function ayar() {
  return (s.veri && s.veri.ayar) || {};
}

function kisaAd() {
  return s.veri && s.veri.yaghane ? s.veri.yaghane.kisa_ad : "";
}

function veriAnahtari() {
  const a = s.yardim.anahtarlar ? s.yardim.anahtarlar() : null;
  return a && a.veri ? a.veri : null;
}

function anahtarHazir() {
  return s.anahtarDurumu === "tamam" && Boolean(veriAnahtari());
}

function stokAcikMi() {
  return Boolean(ayar().stok_acik);
}

function mesaj(metin, tur) {
  if (s.yardim.mesaj) {
    s.yardim.mesaj(metin, tur);
  }
}

function rozetYenile() {
  if (s.yardim.rozet) {
    s.yardim.rozet();
  }
}

function baglanti(href, metin, sinif) {
  const a = el("a", sinif || null, metin);
  a.href = href;
  return a;
}

function tarihSaatYaz(ms) {
  const t = new Date(Number(ms));
  const gun = t.toLocaleDateString("tr-TR", { day: "2-digit", month: "2-digit", timeZone: "Europe/Istanbul" });
  const saat = t.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });
  return gun + " " + saat;
}

function girisAlani(etiketMetni, id, deger, ek) {
  const kutu = el("div", "panel-kasa-alan");
  const l = el("label", null, etiketMetni);
  l.htmlFor = id;
  const g = el("input");
  g.id = id;
  g.autocomplete = "off";
  g.value = deger === undefined || deger === null ? "" : String(deger);
  if (ek && ek.tip) {
    g.type = ek.tip;
  }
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

function secimAlani(etiketMetni, id, secenekler, secili) {
  const kutu = el("div", "panel-kasa-alan");
  const l = el("label", null, etiketMetni);
  l.htmlFor = id;
  const sel = el("select");
  sel.id = id;
  for (const [deger, ad] of secenekler) {
    const opt = el("option", null, ad);
    opt.value = String(deger);
    if (String(deger) === String(secili)) {
      opt.selected = true;
    }
    sel.append(opt);
  }
  kutu.append(l, sel);
  return { kutu, secim: sel };
}

function dolulukCubugu(durum, ad) {
  const cubuk = el("div", "panel-ilerleme" + (durum.uyari ? " panel-ilerleme-uyari" : ""));
  cubuk.setAttribute("role", "progressbar");
  cubuk.setAttribute("aria-valuemin", "0");
  cubuk.setAttribute("aria-valuemax", "100");
  cubuk.setAttribute("aria-valuenow", String(Math.round(durum.dolulukYuzde)));
  cubuk.setAttribute("aria-label", ad + " doluluk %" + durum.dolulukYuzde);
  const sinif = "panel-ilerleme-dolu panel-g-" + durum.cubukBasamak + (durum.uyari ? " uyari" : "");
  cubuk.append(el("span", sinif));
  return cubuk;
}

// ---------------------------------------------------------------- Panel ve kasa bağlantıları

export function stokKabi(sayfa) {
  const kap = el("div", "panel-stok-sayfa");
  kap.id = "panel-stok-" + sayfa;
  s.kaplar.set(sayfa, kap);
  return kap;
}

export function stokGostergeKabi() {
  const kap = el("section", "panel-ozet-bolum panel-ozet-stok");
  kap.id = "ozet-depo";
  kap.hidden = true;
  s.ozetKap = kap;
  return kap;
}

/** YD17.4 (P5): Ayarlar sayfası için varsayılan hak yağı tankı kartı (goc-hak-tank.sql varken görünür). */
export function stokAyarKabi() {
  const kap = el("section", "kart panel-stok-ayar gizli");
  kap.id = "stok-ayar-kart";
  kap.setAttribute("aria-labelledby", "stok-ayar-baslik");
  s.ayarKap = kap;
  ayarKartiCiz();
  return kap;
}

function ayarKartiCiz() {
  const kap = s.ayarKap;
  if (!kap) {
    return;
  }
  const a = ayar();
  const gocVar = a.stok_acik && Object.prototype.hasOwnProperty.call(a, "varsayilan_hak_tank_id");
  kap.classList.toggle("gizli", !gocVar);
  if (!gocVar) {
    kap.textContent = "";
    return;
  }
  const odak = typeof document !== "undefined" ? document.activeElement : null;
  if (odak && kap.contains(odak) && odak.tagName === "SELECT") {
    return;
  }
  const kisitli = yetkiKisitliMi(s.veri);
  kap.textContent = "";
  const baslik = el("h2", null, "Yağ deposu · varsayılan hak yağı tankı");
  baslik.id = "stok-ayar-baslik";
  kap.append(
    baslik,
    el(
      "p",
      "not",
      "Yağla veya karışık ödenen teslimde alınan hak yağı önce aktif hak yağı tankına, yoksa burada seçili varsayılan tanka giriş yazılır."
    )
  );
  if (kisitli) {
    kap.append(el("p", "not yetki-not", YETKI_MESAJI));
  }
  const form = el("form", "panel-stok-ayar-form");
  form.noValidate = true;
  const tanklar = (s.depo && Array.isArray(s.depo.tanklar) ? s.depo.tanklar : []).filter(
    (t) => t && Number(t.aktif) !== 0 && t.tur !== "EMANET"
  );
  const secenekler = [["", "Otomatik (Hak yağı tankı)"]];
  for (const t of tanklar) {
    secenekler.push([String(t.id), t.ad + " (" + tankTuruAdi(t.tur) + ")"]);
  }
  const mevcut = a.varsayilan_hak_tank_id ? String(a.varsayilan_hak_tank_id) : "";
  if (mevcut && !secenekler.some(([v]) => v === mevcut)) {
    secenekler.push([mevcut, "Tank #" + mevcut]);
  }
  const alan = secimAlani("Varsayılan hak yağı tankı", "ayar-hak-tank", secenekler, mevcut);
  alan.secim.disabled = kisitli;
  const dugmeler = el("div", "dugmeler");
  const kaydet = el("button", "ana", "Kaydet");
  kaydet.type = "submit";
  kaydet.disabled = kisitli;
  if (kisitli) {
    kaydet.setAttribute("aria-disabled", "true");
    kaydet.title = YETKI_MESAJI;
  }
  dugmeler.append(kaydet);
  form.append(alan.kutu, dugmeler);
  form.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    if (kisitli) {
      return;
    }
    const secilen = alan.secim.value ? Number(alan.secim.value) : null;
    kaydet.disabled = true;
    try {
      const r = await api("/api/yaghane/ayar", "PUT", { varsayilan_hak_tank_id: secilen }).catch(() => null);
      if (!r || r.status !== 200) {
        mesaj((r && r.body && r.body.mesaj) || "Varsayılan hak yağı tankı kaydedilemedi.", "hata");
        return;
      }
      mesaj("Varsayılan hak yağı tankı kaydedildi.");
      if (s.yardim.yenile) {
        await s.yardim.yenile();
      }
    } finally {
      kaydet.disabled = false;
    }
  });
  kap.append(form);
}

export function stokYardimi(yardim) {
  s.yardim = yardim || {};
}

export function stokUyariSayilari() {
  if (!stokAcikMi()) {
    return {};
  }
  let depoSayi = Number(ayar().depo_uyari_sayisi || 0);
  let ambSayi = Number(ayar().ambalaj_uyari_sayisi || 0);
  if (s.depo && Array.isArray(s.depo.tanklar)) {
    depoSayi = s.depo.tanklar.filter((t) => tankDurumu(t).uyari).length;
  }
  if (s.ambalaj && s.ambalaj.stok) {
    // YD43: yeşil bidon da sayılır; menüdeki rozet sayfadaki "çeşit kritik" ile aynıdır.
    ambSayi = kritikSayisi(s.ambalaj);
  }
  return { depo: depoSayi, ambalaj: ambSayi };
}

export function stokOnbellekTemizle() {
  s.yuklendi = false;
  s.stokCozulen.clear();
  s.ambalajCozulen.clear();
  if (stokAcikMi() && (s.ozetGorunur || s.kaplar.has(s.sayfa))) {
    void verileriYukle(true);
  }
}

/** YD50: teslim ekranı açılınca bidon stoğu arkadan okunur; okunamazsa uyarı çıkmaz, teslim sürer. */
export async function kapStoguOku() {
  if (!stokAcikMi()) {
    return;
  }
  const r = await api("/api/yaghane/ambalaj").catch(() => null);
  if (r?.status === 200 && r.body?.stok) {
    s.ambalaj = r.body;
  }
}

/** Okunamayan stok ile hiç alım yapılmamış türü ayır. tur: { id, eski_tur }. */
export function kapStokMetni(stok, tur, adet) {
  const k = stok?.[tur.eski_tur || "K" + tur.id];
  if (!k || !(Number(adet) > 0)) {
    return "";
  }
  if (k.giris === 0) {
    return "Bu bidonun alımı girilmemiş, stok eksiye düşer.";
  }
  if (!(Number(adet) > k.mevcut)) {
    return "";
  }
  return k.mevcut > 0 ? "Stokta " + k.mevcut + " adet görünüyor. Adedi kontrol edin." : "Stokta görünmüyor. Adedi kontrol edin.";
}

export function kapStokUyarisi(tur, adet) {
  return stokAcikMi() ? kapStokMetni(s.ambalaj?.stok, tur, adet) : "";
}

export function teslimStokEkle(govde, girdi) {
  if (!govde || !stokAcikMi()) {
    return;
  }
  const plan = teslimStokPlani(girdi);
  if (girdi.bidonlar?.length) {
    govde.stok = {...plan,bidonlar:girdi.bidonlar.map(b=>({tur_id:b.tur_id,adet:b.adet}))};
    return;
  }
  if (plan) {
    govde.stok = plan;
  }
}

/**
 * YD6 v6 (para ve stok kartları): sunucudan gelen depo/ambalaj/pirina gövdelerinin kopyası. Salt okunur: istek atmaz,
 * şifre çözmez, önbelleği değiştirmez (kopya döner). Stok kapalıysa ya da yüklenmediyse alanlar null.
 */
export function stokV6Ozeti() {
  const kopya = (x) => (x ? structuredClone(x) : null);
  return { depo: kopya(s.depo), ambalaj: kopya(s.ambalaj), pirina: kopya(s.pirina), ayar: kopya(ayar()) };
}

export function stokGorunur(gorunur) {
  s.ozetGorunur = Boolean(gorunur);
  if (s.ozetGorunur && stokAcikMi() && !s.yuklendi) {
    void verileriYukle(false);
  }
  ozetKartiCiz();
}

export function stokSayfa(sayfa) {
  // YD41: sayfaya her girişte arkada yeniden okunur (başka ekranda yapılan teslim görünsün); eski sayılar o arada durur.
  const taze = s.sayfa !== sayfa && s.yuklendi;
  s.sayfa = sayfa;
  if ((sayfa === "gunsonu" || sayfa === "ayarlar" || sayfa === "bitenler") && stokAcikMi()) {
    void verileriYukle(taze && sayfa === "gunsonu");
    if (sayfa === "ayarlar") {
      ayarKartiCiz();
    }
    return;
  }
  if (s.kaplar.has(sayfa)) {
    if (stokAcikMi()) {
      void verileriYukle(taze);
    }
    aktifSayfayiCiz(true);
  }
}

export function stokVerisi(veri, anahtarDurumu) {
  s.veri = veri || null;
  s.anahtarDurumu = anahtarDurumu || null;
  const yeniAnahtar = veriAnahtari();
  if (yeniAnahtar !== s.sonAnahtar) {
    s.sonAnahtar = yeniAnahtar;
    s.stokCozulen.clear();
    s.ambalajCozulen.clear();
    s.ureticiAdlari.clear();
    if (s.yuklendi && stokAcikMi()) {
      void sifreleriCozVeCiz();
    }
  }
  if (!stokAcikMi()) {
    s.depo = null;
    s.ambalaj = null;
    s.pirina = null;
    s.yuklendi = false;
    ozetKartiCiz();
    ayarKartiCiz();
    return;
  }
  const gun = veri ? veri.gun : null;
  const surum = veri ? veri.veri_surum : undefined;
  const yazildi = surum !== undefined && s.sonSurum !== undefined && surum !== s.sonSurum;
  if (surum !== undefined) {
    s.sonSurum = surum;
  }
  if (yazildi && s.yuklendi && (s.sayfa === "gunsonu" || s.kaplar.has(s.sayfa))) {
    void verileriYukle(true);
  } else if ((s.ozetGorunur || ["ayarlar", "gunsonu", "bitenler"].includes(s.sayfa) || s.kaplar.has(s.sayfa)) && (!s.yuklendi || (gun && gun !== s.yukGun))) {
    void verileriYukle(false);
  }
  ozetKartiCiz();
  ayarKartiCiz();
  if (s.kaplar.has(s.sayfa)) {
    aktifSayfayiCiz();
  }
}

// ---------------------------------------------------------------- Yükleme ve şifre çözme

async function ureticileriCoz() {
  const vk = veriAnahtari();
  if (!vk || !kisaAd()) {
    return;
  }
  const r = await api("/api/yaghane/uretici").catch(() => null);
  if (!r || r.status !== 200 || !r.body || !Array.isArray(r.body.ureticiler)) {
    return;
  }
  const harita = new Map();
  for (const u of r.body.ureticiler) {
    const cozulen = await kayitCoz(vk, kisaAd(), "uretici", u.op_id, u.veri_sifreli);
    if (cozulen && cozulen.ad) {
      harita.set(Number(u.id), String(cozulen.ad));
    }
  }
  s.ureticiAdlari = harita;
}

async function hareketleriCoz() {
  const vk = veriAnahtari();
  if (!vk || !kisaAd()) {
    return;
  }
  if (s.depo && Array.isArray(s.depo.hareketler)) {
    for (const h of s.depo.hareketler) {
      if (h.aciklama_sifreli && h.op_id && !s.stokCozulen.has(h.id)) {
        const cozulen = await kayitCoz(vk, kisaAd(), "stok_hareket", h.op_id, h.aciklama_sifreli);
        s.stokCozulen.set(h.id, cozulen || { cozulemedi: true });
      }
    }
  }
  if (s.ambalaj && Array.isArray(s.ambalaj.hareketler)) {
    for (const h of s.ambalaj.hareketler) {
      if (h.aciklama_sifreli && h.op_id && !s.ambalajCozulen.has(h.id)) {
        const cozulen = await kayitCoz(vk, kisaAd(), "ambalaj_hareket", h.op_id, h.aciklama_sifreli);
        s.ambalajCozulen.set(h.id, cozulen || { cozulemedi: true });
      }
    }
  }
}

async function sifreleriCozVeCiz() {
  await Promise.all([ureticileriCoz(), hareketleriCoz()]);
  ozetKartiCiz();
  aktifSayfayiCiz();
}

async function verileriYukle(zorla) {
  if (!stokAcikMi()) {
    return;
  }
  if (s.yukleniyor) {
    s.tekrarOku = s.tekrarOku || Boolean(zorla);
    return s.okuma;
  }
  s.okuma = verileriOku(zorla);
  await s.okuma;
  if (s.tekrarOku) {
    s.tekrarOku = false;
    await verileriYukle(true);
  }
}

async function verileriOku(zorla) {
  if (s.yuklendi && !zorla && (!s.veri || s.veri.gun === s.yukGun)) {
    return;
  }
  s.yukleniyor = true;
  s.hata = null;
  aktifSayfayiCiz();
  try {
    const [rDepo, rAmb, rPir] = await Promise.all([
      api("/api/yaghane/depo").catch(() => null),
      api("/api/yaghane/ambalaj").catch(() => null),
      api("/api/yaghane/pirina").catch(() => null),
    ]);
    if (!rDepo || !rAmb || !rPir) {
      s.hata = "Depo bilgileri alınamadı; internet bağlantısını kontrol edin.";
      return;
    }
    if (rDepo.status !== 200 || rAmb.status !== 200 || rPir.status !== 200) {
      const ilk = [rDepo, rAmb, rPir].find((x) => x.status !== 200);
      s.hata = (ilk && ilk.body && ilk.body.mesaj) || "Depo bilgileri alınamadı.";
      return;
    }
    s.depo = rDepo.body;
    s.ambalaj = rAmb.body;
    s.pirina = rPir.body;
    if (!s.pirinaForm.gun && s.pirina && s.pirina.bugun) {
      s.pirinaForm.gun = s.pirina.bugun;
    }
    s.yuklendi = true;
    s.yukGun = s.veri ? s.veri.gun : null;
    if (anahtarHazir()) {
      await Promise.all([ureticileriCoz(), hareketleriCoz()]);
    }
  } finally {
    s.yukleniyor = false;
    rozetYenile();
    ozetKartiCiz();
    ayarKartiCiz();
    aktifSayfayiCiz();
    if (s.yardim.stokGuncellendi) {
      s.yardim.stokGuncellendi();
    }
  }
}

function ureticiEtiketi(uid) {
  if (uid === null || uid === undefined) {
    return "—";
  }
  const ad = s.ureticiAdlari.get(Number(uid));
  if (ad) {
    return ad;
  }
  return "Üretici #" + uid;
}

// ---------------------------------------------------------------- Gösterge paneli (#ozet) "Yağ deposu" kartı

function ozetKartiCiz() {
  const kap = s.ozetKap;
  if (!kap) {
    return;
  }
  if (!stokAcikMi()) {
    kap.hidden = true;
    kap.textContent = "";
    return;
  }
  kap.hidden = false;
  kap.textContent = "";
  const ust = el("div", "panel-ozet-bolum-ust");
  const h = el("h3", "panel-ozet-baslik", "Yağ deposu");
  h.id = "ozet-depo-baslik";
  kap.setAttribute("aria-labelledby", h.id);
  ust.append(h, baglanti("#depo", "Yağ deposu →", "panel-ozet-git"));
  const icerik = el("div", "panel-ozet-icerik");
  if (!s.depo || !s.ambalaj) {
    const bilgi = s.hata ? s.hata : "Depo durumu yükleniyor…";
    icerik.append(el("p", "panel-ozet-bos", bilgi));
    kap.append(ust, icerik);
    return;
  }
  const aktifTanklar = (s.depo.tanklar || []).filter((t) => Number(t.aktif) !== 0);
  if (!aktifTanklar.length) {
    icerik.append(el("p", "panel-ozet-bos", "Henüz tank tanımlanmadı; Yağ deposu ekranından tank ekleyin."));
  } else {
    const tankIzgara = el("div", "panel-stok-ozet-tanklar");
    for (const t of aktifTanklar) {
      const durum = tankDurumu(t);
      const kutu = el("div", "panel-stok-ozet-tank" + (durum.uyari ? " uyari" : ""));
      const satir = el("div", "panel-stok-tank-ust");
      satir.append(
        el("strong", null, t.ad + " · " + tankTuruAdi(t.tur)),
        el("span", durum.uyari ? "panel-stok-etiket uyari" : "panel-stok-etiket", litreMetni(durum.doluLt) + " / " + litreMetni(durum.kapasiteLt) + " (%" + durum.dolulukYuzde + ")")
      );
      kutu.append(satir, dolulukCubugu(durum, t.ad));
      tankIzgara.append(kutu);
    }
    icerik.append(tankIzgara);
  }
  const altSerit = el("div", "panel-stok-ozet-alt");
  const emanetKisi = (s.depo.emanetler || []).length;
  const emanetYazi = litreMetni(s.depo.emanet_toplam_lt || 0) + (emanetKisi ? " (" + emanetKisi + " üretici)" : "");
  altSerit.append(ozetAltKutu("Emanet toplamı", emanetYazi, false, "#depo"));
  const t16 = s.ambalaj.stok && s.ambalaj.stok.TENEKE16 ? s.ambalaj.stok.TENEKE16 : { mevcut: 0, uyari: false };
  const b5 = s.ambalaj.stok && s.ambalaj.stok.BIDON5 ? s.ambalaj.stok.BIDON5 : { mevcut: 0, uyari: false };
  const by = s.ambalaj.stok && s.ambalaj.stok.BIDON_YESIL ? s.ambalaj.stok.BIDON_YESIL : { mevcut: 0, uyari: false };
  altSerit.append(ozetAltKutu("16 lt teneke", t16.mevcut + " adet" + (t16.uyari ? " · azaldı" : ""), t16.uyari, "#ambalaj"));
  altSerit.append(ozetAltKutu("5 lt bidon", b5.mevcut + " adet" + (b5.uyari ? " · azaldı" : ""), b5.uyari, "#ambalaj"));
  altSerit.append(ozetAltKutu("Yeşil bidon", by.mevcut + " adet" + (by.uyari ? " · azaldı" : ""), by.uyari, "#ambalaj"));
  icerik.append(altSerit);
  kap.append(ust, icerik);
}

function ozetAltKutu(etiket, deger, uyari, href) {
  const a = baglanti(href, "", "panel-stok-mini" + (uyari ? " uyari" : ""));
  a.append(el("span", "panel-stok-mini-ad", etiket), el("strong", "panel-stok-mini-deger", deger));
  return a;
}

// ---------------------------------------------------------------- Sayfa yönlendirici

function aktifSayfayiCiz(zorla = false) {
  if (s.sayfa === "depo") {
    depoSayfasiCiz(zorla);
  } else if (s.sayfa === "ambalaj") {
    ambalajSayfasiCiz(zorla);
  } else if (s.sayfa === "pirina") {
    pirinaSayfasiCiz(zorla);
  }
}

const KORUNAN_GIRISLER = new Set([
  "stok-hr-lt",
  "stok-hr-sebep",
  "stok-hr-not",
  "stok-hr-t16",
  "stok-hr-b5",
  "amb-adet",
  "amb-ted",
  "amb-birim",
  "amb-sebep",
  "pirina-ton",
]);

function odakKorumaliMi(kap, sayfa) {
  if (!kap) {
    return false;
  }
  if (sayfa === "depo" && s.tankForm) {
    return true;
  }
  const odak = typeof document !== "undefined" ? document.activeElement : null;
  if (odak && kap.contains(odak)) {
    const etiket = odak.tagName;
    if (etiket === "INPUT" || etiket === "SELECT" || etiket === "TEXTAREA") {
      return true;
    }
  }
  if (typeof kap.querySelectorAll === "function") {
    for (const g of kap.querySelectorAll("input, textarea")) {
      if (KORUNAN_GIRISLER.has(g.id) && String(g.value || "").trim() !== "") {
        return true;
      }
    }
  }
  return false;
}

function parolaUyariSeridi() {
  if (anahtarHazir()) {
    return null;
  }
  const kutu = el("section", "kart panel-kasa-kilit");
  const yazi = s.anahtarDurumu === "uyumsuz"
    ? "Bu bilgisayardaki fabrika parolası fabrikanın güncel anahtarıyla eşleşmiyor. Açıklamaları, fiyatları ve üretici adlarını görmek ve stok düzeltmesi yazmak için doğru parolayı girin."
    : "Açıklamaları, fiyatları ve üretici adlarını çözmek ve stok düzeltmesi yazmak için fabrika parolası gerekli.";
  kutu.append(el("p", null, yazi), baglanti("#anahtar", "Fabrika anahtarı →", "panel-ozet-git"));
  return kutu;
}

// ---------------------------------------------------------------- #depo sayfası

function depoSayfasiCiz(zorla = false) {
  const kap = s.kaplar.get("depo");
  if (!kap) {
    return;
  }
  if (!zorla && odakKorumaliMi(kap, "depo")) {
    // YD38: yarım kalan yazı korunur ama sayılar eskide kalmaz.
    if (s.depo && !s.hata) {
      bolumYenile(kap, "tanklar", tankIzgarasiCiz());
      bolumYenile(kap, "emanet", emanetBolumuCiz());
      bolumYenile(kap, "hareketler", depoHareketListesiCiz());
    }
    return;
  }
  kap.textContent = "";
  if (s.hata) {
    const kart = el("section", "kart");
    kart.append(el("p", "hata", s.hata), dugme("Yeniden dene", "ana", () => verileriYukle(true)));
    kap.append(kart);
    return;
  }
  if (!s.depo) {
    kap.append(el("p", "panel-bos", "Yağ deposu yükleniyor…"));
    return;
  }
  const kilit = parolaUyariSeridi();
  if (kilit) {
    kap.append(kilit);
  }
  kap.append(tankBolumuCiz(), bolum("emanet", emanetBolumuCiz()));
  if (anahtarHazir()) {
    kap.append(depoHareketFormuCiz());
  }
  kap.append(bolum("hareketler", depoHareketListesiCiz()));
}

function tankBolumuCiz() {
  const kart = el("section", "kart panel-stok-bolum");
  const ust = el("div", "panel-stok-baslik-satir");
  ust.append(el("h3", null, "Yağ tankları"));
  const yeniDugme = dugme(s.tankForm && !s.tankForm.id ? "Formu kapat" : "+ Tank ekle", "", () => {
    s.tankForm = s.tankForm && !s.tankForm.id ? null : { id: null, ad: "", tur: "HAK", kapasite: "2000", aktif: true };
    kapOdakSifirlaVeCiz();
  });
  ust.append(yeniDugme);
  kart.append(ust);
  if (s.tankForm) {
    kart.append(tankFormuCiz());
  }
  kart.append(bolum("tanklar", tankIzgarasiCiz()));
  return kart;
}

function tankIzgarasiCiz() {
  const tanklar = s.depo.tanklar || [];
  if (!tanklar.length) {
    return el("p", "not", "Henüz tank eklenmedi. Teslimde hak yağı ve emanet yağın izlenmesi için tank tanımlayın.");
  }
  const izgara = el("div", "panel-stok-kartlar");
  for (const t of tanklar) {
    const durum = tankDurumu(t);
    const kutu = el("article", "panel-stok-kart" + (durum.uyari ? " uyari" : "") + (!durum.aktif ? " pasif" : ""));
    const bas = el("div", "panel-stok-tank-ust");
    bas.append(
      el("strong", null, t.ad),
      el("span", "panel-stok-tur", tankTuruAdi(t.tur) + (!durum.aktif ? " · pasif" : ""))
    );
    const miktar = el("p", "panel-stok-deger", litreMetni(durum.doluLt) + " / " + litreMetni(durum.kapasiteLt));
    const yuzdeMetin = "%" + durum.dolulukYuzde + " dolu" + (durum.uyari ? " · %90 üstü uyarı" : "");
    const alt = el("div", "panel-stok-tank-alt");
    alt.append(el("span", durum.uyari ? "panel-stok-etiket uyari" : "not", yuzdeMetin));
    const duzenle = dugme("Düzenle", "kucuk", () => {
      s.tankForm = { id: t.id, ad: t.ad, tur: t.tur, kapasite: String(t.kapasite_lt), aktif: Number(t.aktif) !== 0 };
      kapOdakSifirlaVeCiz();
    });
    alt.append(duzenle);
    kutu.append(bas, miktar, dolulukCubugu(durum, t.ad), alt);
    izgara.append(kutu);
  }
  return izgara;
}

function tankFormuCiz() {
  const tf = s.tankForm;
  const form = el("form", "panel-stok-form");
  form.noValidate = true;
  const ad = girisAlani("Tank adı", "stok-tank-ad", tf.ad, { yer: "örn. Hak Tankı 1", uzunluk: 60 });
  const tur = secimAlani("Tank türü", "stok-tank-tur", TANK_TURLERI, tf.tur);
  const kap = girisAlani("Kapasite (litre)", "stok-tank-kap", tf.kapasite, { mod: "decimal", yer: "örn. 5000" });
  const aktifSec = secimAlani("Durum", "stok-tank-aktif", [["1", "Aktif"], ["0", "Pasif"]], tf.aktif ? "1" : "0");
  const kaydet = el("button", "ana", tf.id ? "Tankı güncelle" : "Tankı ekle");
  kaydet.type = "submit";
  const vazgec = dugme("Vazgeç", "", () => {
    s.tankForm = null;
    kapOdakSifirlaVeCiz();
  });
  const dugmeler = el("div", "dugmeler");
  dugmeler.append(kaydet, vazgec);
  form.append(ad.kutu, tur.kutu, kap.kutu, aktifSec.kutu, dugmeler);
  form.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    const temizAd = ad.giris.value.trim();
    const kapasiteLt = sayiOku(kap.giris.value);
    if (!temizAd || !(kapasiteLt > 0)) {
      mesaj("Tank adı ve 0'dan büyük kapasite yazılmalı.", "hata");
      return;
    }
    const govde = {
      islem: tf.id ? "tank_duzenle" : "tank_ekle",
      ad: temizAd,
      tur: tur.secim.value,
      kapasite_lt: kapasiteLt,
      aktif: aktifSec.secim.value === "1" ? 1 : 0,
    };
    if (tf.id) {
      govde.id = tf.id;
    }
    const r = await api("/api/yaghane/depo", "POST", govde).catch(() => null);
    if (!r || (r.status !== 200 && r.status !== 201)) {
      mesaj((r && r.body && r.body.mesaj) || "Tank kaydedilemedi.", "hata");
      return;
    }
    s.tankForm = null;
    mesaj(tf.id ? "Tank güncellendi." : "Tank eklendi.");
    await verileriYukle(true);
    if (s.yardim.yenile) {
      await s.yardim.yenile();
    }
  });
  return form;
}

function emanetBolumuCiz() {
  const kart = el("section", "kart panel-stok-bolum");
  const ust = el("div", "panel-stok-baslik-satir");
  ust.append(
    el("h3", null, "Emanetteki yağlar"),
    el("strong", "panel-stok-toplam", "Toplam: " + litreMetni(s.depo.emanet_toplam_lt || 0))
  );
  kart.append(ust);
  const liste = s.depo.emanetler || [];
  if (!liste.length) {
    kart.append(el("p", "not", "Depoda bekleyen üretici emaneti yok."));
    return kart;
  }
  const tabloKutu = el("div", "tablo-kutu");
  const tablo = el("table", "panel-stok-tablo");
  const thead = el("thead");
  const basSatir = el("tr");
  basSatir.append(el("th", null, "Üretici"), el("th", null, "Giren"), el("th", null, "Çıkan"), el("th", null, "Kalan emanet"), el("th", null, "İşlem"));
  thead.append(basSatir);
  const tbody = el("tbody");
  const emanetTank = (s.depo.tanklar || []).find((t) => t.tur === "EMANET" && Number(t.aktif) !== 0);
  for (const e of liste) {
    const tr = el("tr");
    tr.append(
      el("td", null, ureticiEtiketi(e.uretici_id)),
      el("td", null, litreMetni(e.giris_lt)),
      el("td", null, litreMetni(e.cikis_lt)),
      el("td", null, litreMetni(e.bakiye_lt))
    );
    const islemTd = el("td");
    if (anahtarHazir() && emanetTank) {
      const cikisDugme = dugme("Teslim çıkışı", "kucuk", () => {
        s.hareketForm.tankId = String(emanetTank.id);
        s.hareketForm.yon = "CIKIS";
        s.hareketForm.ureticiId = String(e.uretici_id);
        s.hareketForm.lt = String(e.bakiye_lt).replace(".", ",");
        s.hareketForm.sebep = "Emanet yağ teslimi";
        kapOdakSifirlaVeCiz();
      });
      islemTd.append(cikisDugme);
    }
    tr.append(islemTd);
    tbody.append(tr);
  }
  tablo.append(thead, tbody);
  tabloKutu.append(tablo);
  kart.append(tabloKutu);
  return kart;
}

function depoHareketFormuCiz() {
  const kart = el("section", "kart panel-stok-bolum");
  kart.append(el("h3", null, "Elle stok düzeltme / emanet teslim çıkışı"));
  const aktifTanklar = (s.depo.tanklar || []).filter((t) => Number(t.aktif) !== 0);
  if (!aktifTanklar.length) {
    kart.append(el("p", "not", "Hareket yazmak için önce aktif bir tank ekleyin."));
    return kart;
  }
  const hf = s.hareketForm;
  if (!hf.tankId || !aktifTanklar.some((t) => String(t.id) === String(hf.tankId))) {
    hf.tankId = String(aktifTanklar[0].id);
  }
  const tankSecenekleri = aktifTanklar.map((t) => [String(t.id), t.ad + " (" + tankTuruAdi(t.tur) + ")"]);
  const ureticiSecenekleri = [["", "— Üretici seçilmedi —"]];
  for (const [id, ad] of s.ureticiAdlari.entries()) {
    ureticiSecenekleri.push([String(id), ad]);
  }
  const form = el("form", "panel-stok-form");
  form.noValidate = true;
  const tankAlani = secimAlani("Tank", "stok-hr-tank", tankSecenekleri, hf.tankId);
  const yonAlani = secimAlani("İşlem yönü", "stok-hr-yon", [["GIRIS", "Giriş (+)"], ["CIKIS", "Çıkış (−)"]], hf.yon);
  const ltAlani = girisAlani("Miktar (litre)", "stok-hr-lt", hf.lt, { mod: "decimal", yer: "örn. 50" });
  const ureticiAlani = secimAlani("Üretici (emanet için)", "stok-hr-uretici", ureticiSecenekleri, hf.ureticiId);
  const sebepAlani = girisAlani("Sebep (zorunlu, şifreli)", "stok-hr-sebep", hf.sebep, { yer: "örn. Ölçüm farkı / Emanet yağ teslimi", uzunluk: 240 });
  const notAlani = girisAlani("Not (isteğe bağlı, şifreli)", "stok-hr-not", hf.not, { yer: "ek açıklama", uzunluk: 240 });
  const t16Alani = girisAlani("Verilen 16 lt teneke (adet, isteğe bağlı)", "stok-hr-t16", hf.teneke16, { mod: "numeric", yer: "0" });
  const b5Alani = girisAlani("Verilen 5 lt bidon (adet, isteğe bağlı)", "stok-hr-b5", hf.bidon5, { mod: "numeric", yer: "0" });
  const kaydet = el("button", "ana", hf.gonderiliyor ? "Kaydediliyor…" : "Hareketi kaydet");
  kaydet.type = "submit";
  kaydet.disabled = hf.gonderiliyor;
  const dugmeler = el("div", "dugmeler");
  dugmeler.append(kaydet);
  form.append(tankAlani.kutu, yonAlani.kutu, ltAlani.kutu, ureticiAlani.kutu, sebepAlani.kutu, notAlani.kutu, t16Alani.kutu, b5Alani.kutu, dugmeler);
  form.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    if (hf.gonderiliyor) {
      return;
    }
    hf.tankId = tankAlani.secim.value;
    hf.yon = yonAlani.secim.value;
    hf.lt = ltAlani.giris.value;
    hf.ureticiId = ureticiAlani.secim.value;
    hf.sebep = sebepAlani.giris.value;
    hf.not = notAlani.giris.value;
    hf.teneke16 = t16Alani.giris.value;
    hf.bidon5 = b5Alani.giris.value;
    const lt = sayiOku(hf.lt);
    if (!(lt > 0)) {
      mesaj("0'dan büyük bir litre yazın.", "hata");
      return;
    }
    const t16 = adetOku(hf.teneke16);
    const b5 = adetOku(hf.bidon5);
    if (t16 === null || b5 === null) {
      mesaj("Teneke ve bidon adedi tam sayı olmalı (örn. 2).", "hata");
      return;
    }
    const secilenTank = aktifTanklar.map((t) => (s.depo.tanklar || []).find((x) => x.id === t.id) || t).find((t) => String(t.id) === String(hf.tankId));
    if (hf.yon === "GIRIS" && secilenTank) {
      const dolu = tankDurumu(secilenTank);
      const yer = Math.max(0, Math.round((dolu.kapasiteLt - dolu.doluLt) * 100) / 100);
      if (lt > yer + 0.005) {
        mesaj(secilenTank.ad + " tankında " + litreMetni(yer) + " yer var, " + litreMetni(lt) + " sığmaz. Tankın kapasitesi yanlışsa önce Düzenle'den düzelt.", "hata");
        return;
      }
    }
    const tur = hf.ureticiId && hf.yon === "CIKIS" ? "EMANET_CIKIS" : "DUZELTME";
    const icerik = stokAciklamaNesnesi({ tur, sebep: hf.sebep, not: hf.not, kim: kimYaziyor() });
    if (icerik.hata) {
      mesaj(icerik.hata, "hata");
      return;
    }
    const iz = JSON.stringify([hf.tankId, hf.yon, lt, hf.ureticiId, icerik.nesne, hf.teneke16, hf.bidon5]);
    if (hf.iz !== iz || !hf.op) {
      hf.op = islemKimligi();
      hf.iz = iz;
    }
    hf.gonderiliyor = true;
    try {
      const sifreli = await kayitSifrele(veriAnahtari(), kisaAd(), "stok_hareket", hf.op, icerik.nesne);
      const govde = {
        islem: tur === "EMANET_CIKIS" ? "emanet_cikis" : "duzeltme",
        op_id: hf.op,
        tank_id: Number(hf.tankId),
        yon: hf.yon,
        lt,
        aciklama_sifreli: sifreli,
      };
      if (hf.ureticiId) {
        govde.uretici_id = Number(hf.ureticiId);
      }
      if (t16 > 0 || b5 > 0) {
        govde.ambalaj = { teneke16: t16 > 0 ? t16 : 0, bidon5: b5 > 0 ? b5 : 0 };
      }
      const r = await api("/api/yaghane/depo", "POST", govde).catch(() => null);
      if (!r || (r.status !== 200 && r.status !== 201)) {
        mesaj((r && r.body && r.body.mesaj) || "Stok hareketi kaydedilemedi.", "hata");
        return;
      }
      hf.lt = "";
      hf.sebep = "";
      hf.not = "";
      hf.teneke16 = "";
      hf.bidon5 = "";
      hf.op = null;
      hf.iz = "";
      mesaj("Stok hareketi kaydedildi.");
      // YD41: form hemen boşalır; toplam okunurken aynı hareket ikinci kez yazılamaz.
      hf.gonderiliyor = false;
      kapOdakSifirlaVeCiz();
      await verileriYukle(true);
      if (s.yardim.yenile) {
        await s.yardim.yenile();
      }
    } finally {
      hf.gonderiliyor = false;
      kapOdakSifirlaVeCiz();
    }
  });
  kart.append(form);
  return kart;
}

function depoHareketListesiCiz() {
  const kart = el("section", "kart panel-stok-bolum");
  kart.append(el("h3", null, "Son stok hareketleri"));
  const hareketler = (s.depo.hareketler || []).filter((h) => Number(h.silindi) !== 1);
  if (!hareketler.length) {
    kart.append(el("p", "not", "Henüz stok hareketi yok."));
    return kart;
  }
  const tabloKutu = el("div", "tablo-kutu");
  const tablo = el("table", "panel-stok-tablo");
  const thead = el("thead");
  const ust = el("tr");
  ust.append(el("th", null, "Zaman"), el("th", null, "Tank"), el("th", null, "Yön"), el("th", null, "Litre"), el("th", null, "Kaynak / Açıklama"));
  thead.append(ust);
  const tbody = el("tbody");
  for (const h of hareketler) {
    const tr = el("tr");
    const yonMetin = h.yon === "GIRIS" ? "+ Giriş" : "− Çıkış";
    const aciklamaParca = [];
    if (h.sira_no) {
      aciklamaParca.push("Sıra " + h.sira_no + " teslimi");
    }
    if (h.uretici_id) {
      aciklamaParca.push(ureticiEtiketi(h.uretici_id));
    }
    const cozulen = s.stokCozulen.get(h.id);
    if (cozulen && !cozulen.cozulemedi) {
      if (cozulen.sebep) {
        aciklamaParca.push(cozulen.sebep);
      }
      if (cozulen.not) {
        aciklamaParca.push(cozulen.not);
      }
      if (cozulen.kim) {
        aciklamaParca.push("yazan: " + cozulen.kim);
      }
    } else if (h.aciklama_sifreli && !anahtarHazir()) {
      aciklamaParca.push("(şifreli açıklama)");
    }
    tr.append(
      el("td", null, tarihSaatYaz(h.zaman)),
      el("td", null, h.tank_ad || ("Tank #" + h.tank_id)),
      el("td", null, yonMetin),
      el("td", null, litreMetni(h.lt)),
      el("td", null, aciklamaParca.length ? aciklamaParca.join(" · ") : "—")
    );
    tbody.append(tr);
  }
  tablo.append(thead, tbody);
  tabloKutu.append(tablo);
  kart.append(tabloKutu);
  return kart;
}

// ---------------------------------------------------------------- #ambalaj sayfası

function ambalajSayfasiCiz(zorla = false) {
  const kap = s.kaplar.get("ambalaj");
  if (!kap) {
    return;
  }
  if (!zorla && odakKorumaliMi(kap, "ambalaj")) {
    if (s.ambalaj && !s.hata) {
      bolumYenile(kap, "stok", ambalajStokCiz());
      bolumYenile(kap, "hareketler", ambalajHareketListesiCiz());
    }
    return;
  }
  kap.textContent = "";
  if (s.hata) {
    const kart = el("section", "kart");
    kart.append(el("p", "hata", s.hata), dugme("Yeniden dene", "ana", () => verileriYukle(true)));
    kap.append(kart);
    return;
  }
  if (!s.ambalaj) {
    kap.append(el("p", "panel-bos", "Ambalaj stoğu yükleniyor…"));
    return;
  }
  const kilit = parolaUyariSeridi();
  if (kilit) {
    kap.append(kilit);
  }
  kap.append(bolum("stok", ambalajStokCiz()));
  if (anahtarHazir()) {
    kap.append(ambalajAlimFormuCiz());
  }
  if (!s.ambalaj.bidonlar) kap.append(ambalajEsikFormuCiz());
  kap.append(bolum("hareketler", ambalajHareketListesiCiz()));
}

function kapTurleri() {
  return stokTurleri(s.ambalaj?.bidonlar);
}

function ambalajStokCiz() {
  const kart = el("section", "kart panel-stok-bolum");
  kart.append(el("h3", null, "Mevcut teneke ve bidon stoğu"));
  const izgara = el("div", "panel-stok-kartlar");
  for (const [kod, ad] of kapTurleri()) {
    const k = (s.ambalaj.stok && s.ambalaj.stok[kod]) || { mevcut: 0, giris: 0, cikis: 0, esik: null, uyari: false };
    const kutu = el("article", "panel-stok-kart" + (k.uyari ? " uyari" : ""));
    kutu.append(
      el("strong", null, ad),
      el("p", "panel-stok-deger", k.mevcut + " adet"),
      el("p", k.uyari ? "panel-stok-etiket uyari" : "not", "Giren " + k.giris + " · Çıkan " + k.cikis + (k.esik !== null ? " · Şu kadar kalınca uyar: " + k.esik : ""))
    );
    izgara.append(kutu);
  }
  kart.append(izgara);
  return kart;
}

function ambalajAlimFormuCiz() {
  const af = s.ambalajForm;
  const kart = el("section", "kart panel-stok-bolum");
  kart.append(el("h3", null, "Teneke ve bidon ekle"));
  const form = el("form", "panel-stok-form");
  form.noValidate = true;
  const turAlani = secimAlani("Ambalaj türü", "amb-tur", kapTurleri(), af.tur);
  const yonAlani = secimAlani("İşlem", "amb-yon", [["GIRIS", "Alım girişi (+)"], ["CIKIS", "Kırılan, eksilen"]], af.yon);
  const adetAlani = girisAlani("Adet", "amb-adet", af.adet, { mod: "numeric", yer: "örn. 200" });
  const tedAlani = girisAlani("Tedarikçi (isteğe bağlı, şifreli)", "amb-ted", af.tedarikci, { yer: "örn. Ege Teneke", uzunluk: 120 });
  const birimAlani = girisAlani("Birim alış fiyatı (TL, isteğe bağlı, şifreli)", "amb-birim", af.birimTl, { mod: "decimal", yer: "örn. 85" });
  birimAlani.kutu.append(el("p", "not", "Bu tutar kasaya yazılmaz. Ödemeyi Kasa → Masraf gir'den yaz. Müşteriye satış fiyatı Ayarlar ve tarife → Kasa ve cari'de."));
  const sebepAlani = girisAlani("Sebep / not (düşümde zorunlu, şifreli)", "amb-sebep", af.sebep, { yer: "örn. Fatura no / ezik teneke düşümü", uzunluk: 240 });
  const kaydet = el("button", "ana", af.gonderiliyor ? "Kaydediliyor…" : "Kaydet");
  kaydet.type = "submit";
  kaydet.disabled = af.gonderiliyor;
  const dugmeler = el("div", "dugmeler");
  dugmeler.append(kaydet);
  form.append(turAlani.kutu, yonAlani.kutu, adetAlani.kutu, tedAlani.kutu, birimAlani.kutu, sebepAlani.kutu, dugmeler);
  form.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    if (af.gonderiliyor) {
      return;
    }
    af.tur = turAlani.secim.value;
    af.yon = yonAlani.secim.value;
    af.adet = adetAlani.giris.value;
    af.tedarikci = tedAlani.giris.value;
    af.birimTl = birimAlani.giris.value;
    af.sebep = sebepAlani.giris.value;
    const adet = adetOku(af.adet);
    if (adet === null || adet < 1) {
      mesaj("Adet tam sayı olmalı, en az 1 (örn. 200).", "hata");
      return;
    }
    let birimKurus = null;
    if (af.birimTl.trim() !== "") {
      birimKurus = kurusOku(af.birimTl);
      if (birimKurus === null) {
        mesaj("Birim fiyatı TL olarak yazın (örn. 85 ya da 87,50).", "hata");
        return;
      }
    }
    const tutarKurus = birimKurus !== null ? birimKurus * adet : null;
    const icerik = ambalajAciklamaNesnesi({
      tur: af.yon === "CIKIS" ? "DUZELTME" : "ALIM",
      sebep: af.sebep,
      kim: kimYaziyor(),
      tedarikci: af.tedarikci,
      birimKurus,
      tutarKurus,
    });
    if (icerik.hata) {
      mesaj(icerik.hata, "hata");
      return;
    }
    const iz = JSON.stringify([af.tur, af.yon, adet, icerik.nesne]);
    if (af.iz !== iz || !af.op) {
      af.op = islemKimligi();
      af.iz = iz;
    }
    af.gonderiliyor = true;
    try {
      const sifreli = await kayitSifrele(veriAnahtari(), kisaAd(), "ambalaj_hareket", af.op, icerik.nesne);
      const r = await api("/api/yaghane/ambalaj", "POST", {
        islem: af.yon === "CIKIS" ? "duzeltme" : "alim",
        op_id: af.op,
        tur: af.tur,
        tur_id: af.tur.startsWith("K") ? Number(af.tur.slice(1)) : undefined,
        yon: af.yon,
        adet,
        aciklama_sifreli: sifreli,
      }).catch(() => null);
      if (!r || (r.status !== 200 && r.status !== 201)) {
        mesaj((r && r.body && r.body.mesaj) || "Ambalaj hareketi kaydedilemedi.", "hata");
        return;
      }
      af.adet = "";
      af.tedarikci = "";
      af.birimTl = "";
      af.sebep = "";
      af.op = null;
      af.iz = "";
      mesaj("Ambalaj hareketi kaydedildi.");
      await verileriYukle(true);
      if (s.yardim.yenile) {
        await s.yardim.yenile();
      }
    } finally {
      af.gonderiliyor = false;
      kapOdakSifirlaVeCiz();
    }
  });
  kart.append(form);
  return kart;
}

function ambalajEsikFormuCiz() {
  const kart = el("section", "kart panel-stok-bolum");
  kart.append(el("h3", null, "Şu kadar kalınca uyar"));
  const esik = s.ambalaj.esik || { teneke16_esik: 20, bidon5_esik: 20 };
  const yesilVar = esik.bidon_yesil_esik !== undefined && esik.bidon_yesil_esik !== null;
  const form = el("form", "panel-stok-form");
  form.noValidate = true;
  const tAlani = girisAlani("16 lt teneke · şu kadar kalınca uyar (adet)", "amb-esik-t16", esik.teneke16_esik, { mod: "numeric" });
  const bAlani = girisAlani("5 lt bidon · şu kadar kalınca uyar (adet)", "amb-esik-b5", esik.bidon5_esik, { mod: "numeric" });
  const yAlani = yesilVar ? girisAlani("Yeşil bidon · şu kadar kalınca uyar (adet)", "amb-esik-yesil", esik.bidon_yesil_esik, { mod: "numeric" }) : null;
  const kaydet = el("button", "", "Uyarı sayılarını kaydet");
  kaydet.type = "submit";
  const dugmeler = el("div", "dugmeler");
  dugmeler.append(kaydet);
  if (yAlani) {
    form.append(tAlani.kutu, bAlani.kutu, yAlani.kutu, dugmeler);
  } else {
    form.append(tAlani.kutu, bAlani.kutu, dugmeler);
  }
  form.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    const tEsik = Number(tAlani.giris.value.trim());
    const bEsik = Number(bAlani.giris.value.trim());
    const yEsik = yAlani ? Number(yAlani.giris.value.trim()) : 0;
    if (!Number.isInteger(tEsik) || tEsik < 0 || !Number.isInteger(bEsik) || bEsik < 0 || (yAlani && (!Number.isInteger(yEsik) || yEsik < 0))) {
      mesaj("Uyarı sayıları 0 veya pozitif tam sayı olmalı.", "hata");
      return;
    }
    const govde = {
      islem: "esik",
      teneke16_esik: tEsik,
      bidon5_esik: bEsik,
    };
    if (yAlani) {
      govde.bidon_yesil_esik = yEsik;
    }
    const r = await api("/api/yaghane/ambalaj", "POST", govde).catch(() => null);
    if (!r || r.status !== 200) {
      mesaj((r && r.body && r.body.mesaj) || "Uyarı sayıları kaydedilemedi.", "hata");
      return;
    }
    mesaj("Uyarı sayıları kaydedildi.");
    await verileriYukle(true);
    if (s.yardim.yenile) {
      await s.yardim.yenile();
    }
  });
  kart.append(form);
  return kart;
}

function ambalajHareketListesiCiz() {
  const kart = el("section", "kart panel-stok-bolum");
  kart.append(el("h3", null, "Son ambalaj hareketleri"));
  const liste = (s.ambalaj.hareketler || []).filter((h) => Number(h.silindi) !== 1);
  if (!liste.length) {
    kart.append(el("p", "not", "Henüz ambalaj hareketi yok."));
    return kart;
  }
  const tabloKutu = el("div", "tablo-kutu");
  const tablo = el("table", "panel-stok-tablo");
  const thead = el("thead");
  const ust = el("tr");
  ust.append(el("th", null, "Zaman"), el("th", null, "Tür"), el("th", null, "Yön"), el("th", null, "Adet"), el("th", null, "Kaynak / Açıklama"));
  thead.append(ust);
  const tbody = el("tbody");
  for (const h of liste) {
    const tr = el("tr");
    const parca = [];
    if (h.sira_no) {
      parca.push("Sıra " + h.sira_no + " teslimi");
    }
    const cozulen = s.ambalajCozulen.get(h.id);
    if (cozulen && !cozulen.cozulemedi) {
      if (cozulen.tedarikci) {
        parca.push(cozulen.tedarikci);
      }
      if (Number.isInteger(cozulen.birim_kurus)) {
        parca.push(tlYaz(cozulen.birim_kurus) + "/adet");
      }
      if (Number.isInteger(cozulen.tutar_kurus)) {
        parca.push("toplam " + tlYaz(cozulen.tutar_kurus));
      }
      if (cozulen.sebep) {
        parca.push(cozulen.sebep);
      }
      if (cozulen.kim) {
        parca.push("yazan: " + cozulen.kim);
      }
    } else if (h.aciklama_sifreli && !anahtarHazir()) {
      parca.push("(şifreli açıklama)");
    }
    tr.append(
      el("td", null, tarihSaatYaz(h.zaman)),
      el("td", null, kapTurleri().find(([kod])=>kod===(h.tur_id?"K"+h.tur_id:h.tur))?.[1] || ambalajTuruAdi(h.tur)),
      el("td", null, h.yon === "GIRIS" ? "+ Giriş" : "− Çıkış"),
      el("td", null, h.adet + " adet"),
      el("td", null, parca.length ? parca.join(" · ") : "—")
    );
    tbody.append(tr);
  }
  tablo.append(thead, tbody);
  tabloKutu.append(tablo);
  kart.append(tabloKutu);
  return kart;
}

// ---------------------------------------------------------------- #pirina sayfası

function pirinaSayfasiCiz(zorla = false) {
  const kap = s.kaplar.get("pirina");
  if (!kap) {
    return;
  }
  if (!zorla && odakKorumaliMi(kap, "pirina")) {
    if (s.pirina && !s.hata) {
      bolumYenile(kap, "ozet", pirinaOzetCiz());
      bolumYenile(kap, "gunler", pirinaGunleriCiz());
    }
    return;
  }
  kap.textContent = "";
  if (s.hata) {
    const kart = el("section", "kart");
    kart.append(el("p", "hata", s.hata), dugme("Yeniden dene", "ana", () => verileriYukle(true)));
    kap.append(kart);
    return;
  }
  if (!s.pirina) {
    kap.append(el("p", "panel-bos", "Pirina kayıtları yükleniyor…"));
    return;
  }
  kap.append(bolum("ozet", pirinaOzetCiz()), pirinaFormuCiz(), bolum("gunler", pirinaGunleriCiz()));
}

function pirinaOzetCiz() {
  const ozetKart = el("section", "kart panel-stok-bolum");
  ozetKart.append(el("h3", null, "Pirina özeti"));
  const izgara = el("div", "panel-stok-kartlar");
  const bugunKutu = el("article", "panel-stok-kart");
  bugunKutu.append(el("strong", null, "Bugün (" + s.pirina.bugun + ")"), el("p", "panel-stok-deger", tonMetni(s.pirina.bugun_ton)));
  const toplamKutu = el("article", "panel-stok-kart");
  toplamKutu.append(el("strong", null, "Toplam pirina çıkışı"), el("p", "panel-stok-deger", tonMetni(s.pirina.toplam_ton)));
  izgara.append(bugunKutu, toplamKutu);
  ozetKart.append(izgara);
  return ozetKart;
}

function pirinaFormuCiz() {
  const pf = s.pirinaForm;
  if (!pf.gun) {
    pf.gun = s.pirina.bugun;
  }
  const formKart = el("section", "kart panel-stok-bolum");
  formKart.append(el("h3", null, "Günlük pirina girişi"));
  const form = el("form", "panel-stok-form");
  form.noValidate = true;
  const gunAlani = girisAlani("Gün (YYYY-AA-GG)", "pirina-gun", pf.gun, { tip: "date" });
  const tonAlani = girisAlani("Çıkan pirina (ton)", "pirina-ton", pf.ton, { mod: "decimal", yer: "örn. 4,5" });
  const kaydet = el("button", "ana", pf.gonderiliyor ? "Kaydediliyor…" : "Pirina kaydet");
  kaydet.type = "submit";
  kaydet.disabled = pf.gonderiliyor;
  const dugmeler = el("div", "dugmeler");
  dugmeler.append(kaydet);
  form.append(gunAlani.kutu, tonAlani.kutu, dugmeler);
  form.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    if (pf.gonderiliyor) {
      return;
    }
    pf.gun = gunAlani.giris.value.trim();
    pf.ton = tonAlani.giris.value;
    const ton = sayiOku(pf.ton);
    if (ton === null || ton < 0) {
      mesaj("Çıkan pirinayı ton olarak rakamla yazın (örn. 4,5).", "hata");
      return;
    }
    if (pf.gun && s.pirina && pf.gun > s.pirina.bugun) {
      mesaj("İleri bir güne pirina yazılamaz. Günü kontrol edin.", "hata");
      return;
    }
    pf.gonderiliyor = true;
    try {
      const r = await api("/api/yaghane/pirina", "POST", { gun: pf.gun, ton }).catch(() => null);
      if (!r || r.status !== 200) {
        mesaj((r && r.body && r.body.mesaj) || "Pirina kaydedilemedi.", "hata");
        return;
      }
      pf.ton = "";
      mesaj("Pirina kaydı güncellendi.");
      await verileriYukle(true);
    } finally {
      pf.gonderiliyor = false;
      kapOdakSifirlaVeCiz();
    }
  });
  formKart.append(form);
  return formKart;
}

function pirinaGunleriCiz() {
  const listeKart = el("section", "kart panel-stok-bolum");
  listeKart.append(el("h3", null, "Geçmiş günler"));
  const gunler = s.pirina.gunler || [];
  if (!gunler.length) {
    listeKart.append(el("p", "not", "Henüz pirina girişi yapılmadı."));
  } else {
    const tabloKutu = el("div", "tablo-kutu");
    const tablo = el("table", "panel-stok-tablo");
    const thead = el("thead");
    const ust = el("tr");
    ust.append(el("th", null, "Gün"), el("th", null, "Ton"), el("th", null, "İşlem"));
    thead.append(ust);
    const tbody = el("tbody");
    for (const g of gunler) {
      const tr = el("tr");
      const islemTd = el("td");
      islemTd.append(
        dugme("Düzenle", "kucuk", () => {
          s.pirinaForm.gun = g.gun;
          s.pirinaForm.ton = String(g.ton).replace(".", ",");
          kapOdakSifirlaVeCiz();
        })
      );
      tr.append(el("td", null, g.gun), el("td", null, tonMetni(g.ton)), islemTd);
      tbody.append(tr);
    }
    tablo.append(thead, tbody);
    tabloKutu.append(tablo);
    listeKart.append(tabloKutu);
  }
  return listeKart;
}

function kapOdakSifirlaVeCiz() {
  if (typeof document !== "undefined" && document.activeElement && typeof document.activeElement.blur === "function") {
    document.activeElement.blur();
  }
  aktifSayfayiCiz(true);
}
