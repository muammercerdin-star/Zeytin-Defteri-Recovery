import { bitirOnayi } from "./ortak.js";
import { asama, hatOzeti } from "./gozHesap.js";
// Tablet saha modu (T15): büyük dokunma hedefleri, kaydırmasız hızlı kartlar, bağlantı rozeti ve
// mevcut kuyruk.js deseniyle çevrimdışı ofis kuyruğu. Yalnız yeni görünümde kurulur; saha modu
// kapalıyken yalnız "Saha modu" anahtarı ve ≤ 1024 px'te tek seferlik öneri şeridi görünür.
import { Kuyruk, YedekKodlar, islemKimligi, yerelGorunum } from "./kuyruk.js";
import { geciciNumara, kuyrukGonder, yedekAl, yedekGeriKoy, yedekHavuzuTamamla } from "./cevrimdisiKuyruk.js";
import { yeniMusteriGovdesi } from "./musteri.js";
import { api, dugme, el, tartimYazi } from "./ortak.js";
import { bayatsaMetin, hatDugmeleriniGuncelle, hatDugmesi, hatKilitle, hatDurumuSimdi } from "./tazelik.js";
import {
  GERI_CEVRIMDISI_MESAJI,
  SAHA_ANAHTARI,
  baglantiRozeti,
  kuyrugaGuvenliEkle,
  oneriGosterilsinMi,
  oneriyiKapat,
  paraTekrarGonder,
  sahaKartVerisi,
} from "./sahaHesap.js";

const YENILEME_MS = 15000;

const s = {
  ofis: null,
  kuyruk: null,
  yedek: null,
  veri: null,
  anahtarDurumu: null,
  adlar: new Map(),
  cevrimici: typeof navigator === "undefined" ? true : navigator.onLine !== false,
  gonderiliyor: false,
  basarisiz: false,
  kilitli: new Set(),
  bekleyenPara: null,
  paraGonderiliyor: false,
  paraHata: "",
  paraKap: null,
  kap: null,
  rozetKap: null,
  gorunur: false,
  cizim: 0,
  hatId: undefined,
  yeniOp: null,
  yeniIz: null,
  yeniKilit: false,
};

function $(id) {
  return document.getElementById(id);
}

function depoOku() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function yeniGorunumMu() {
  return document.documentElement.classList.contains("yeni-panel");
}

export function sahaModuAcikMi() {
  return yeniGorunumMu() && document.documentElement.classList.contains("saha-modu");
}

function yolBilgisi(yol) {
  const m = /^\/api\/yaghane\/sira\/(\d+)\/([a-z]+)$/.exec(String(yol || ""));
  if (!m) {
    return { id: null, tur: "diger" };
  }
  return { id: Number(m[1]), tur: m[2] };
}

function kuyrukSayisi() {
  return s.kuyruk ? s.kuyruk.sayi() : 0;
}

function gorunenVeri() {
  if (!s.veri || !s.kuyruk || s.kuyruk.sayi() === 0) {
    return s.veri;
  }
  return { ...s.veri, sira: yerelGorunum(s.veri.sira, s.kuyruk.liste(), Date.now()) };
}

function mesaj(metin, tur) {
  if (s.ofis && s.ofis.mesajGoster) {
    s.ofis.mesajGoster(metin, tur);
  }
}

// ---------------------------------------------------------------- anahtar ve tek seferlik öneri (yalnız yeni görünüm)

function sahaDegistir(ac) {
  const d = depoOku();
  if (d) {
    try {
      d.setItem(SAHA_ANAHTARI, ac ? "1" : "0");
    } catch {
      // depolama kapalı: adresle seçilir
    }
    if (ac) {
      oneriyiKapat(d);
    }
  }
  const adres = new URL(window.location.href);
  adres.searchParams.set("gorunum", "yeni");
  adres.searchParams.set("saha", ac ? "1" : "0");
  if (ac) {
    adres.hash = "#ozet";
  }
  window.location.replace(adres.toString());
}

/** Üst şerit ya da Kullanım kartı için "Büyük düğmeli ekran" (Saha modu) anahtarı (eski görünümde kurulmaz). */
export function sahaAnahtariDugmesi(id, etiket, sinif) {
  const acik = sahaModuAcikMi();
  const yazi = etiket || (acik ? "Büyük düğmeli ekran: açık" : "Büyük düğmeli ekran");
  const b = dugme(yazi, sinif || "panel-saha-anahtar", () => sahaDegistir(!acik));
  b.id = id;
  b.setAttribute("aria-pressed", acik ? "true" : "false");
  return b;
}

/** Kullanım kartına büyük düğmeli ekran anahtarını ve kısa açıklamasını ekler (yalnız yeni görünümde). */
export function sahaKullanimKartiBagla(kullanimKart) {
  if (!kullanimKart || !yeniGorunumMu() || $("saha-kullanim-dugme")) {
    return;
  }
  const acik = sahaModuAcikMi();
  const kutu = el("div", "dugmeler panel-saha-kullanim");
  const b = sahaAnahtariDugmesi(
    "saha-kullanim-dugme",
    acik ? "Büyük düğmeli ekran: açık" : "Büyük düğmeli ekran: kapalı",
    acik ? "ana" : ""
  );
  kutu.append(b);
  const not = el(
    "p",
    "not",
    "Büyük düğmeli ekran tablet ve dokunmatik ekranlar için büyük düğmeli, kaydırmasız hızlı kartlar ve çevrimdışı kuyruk açar. Yalnız bu tarayıcıda saklanır."
  );
  const gorunumDugme = $("gorunum-dugme");
  const hedef = gorunumDugme ? gorunumDugme.parentElement : kullanimKart.querySelector("details.teknik");
  if (hedef && hedef.parentElement === kullanimKart) {
    hedef.after(kutu, not);
    return;
  }
  kullanimKart.append(kutu, not);
}

/** Ekran ≤ 1024 px iken tek seferlik "Büyük düğmeli ekranı aç?" öneri şeridi. Masaüstünde null döner. */
export function sahaOneriSeridi() {
  const d = depoOku();
  const genislik = typeof window === "undefined" ? 0 : window.innerWidth;
  if (!oneriGosterilsinMi(yeniGorunumMu(), sahaModuAcikMi(), genislik, d)) {
    return null;
  }
  const serit = el("div", "uyari panel-saha-oneri");
  serit.id = "saha-oneri";
  serit.setAttribute("role", "region");
  serit.setAttribute("aria-label", "Büyük düğmeli ekran önerisi");
  serit.append(el("span", "panel-saha-oneri-yazi", "Büyük düğmeli ekranı aç? Büyük düğmeler ve hızlı kartlar tablet için hazır."));
  const dugmeler = el("div", "panel-saha-oneri-dugmeler");
  const ac = dugme("Büyük düğmeli ekranı aç", "ana kucuk", () => sahaDegistir(true));
  ac.id = "saha-oneri-ac";
  const kapat = dugme("Kapat", "kucuk", () => {
    oneriyiKapat(d);
    serit.remove();
  });
  kapat.id = "saha-oneri-kapat";
  dugmeler.append(ac, kapat);
  serit.append(dugmeler);
  return serit;
}

// ---------------------------------------------------------------- bağlantı rozeti ve çevrimdışı kuyruk

/** Üst şeritteki bağlantı durumu rozeti (yalnız saha modu açıkken kurulur). */
export function sahaRozetKabi() {
  if (!sahaModuAcikMi()) {
    return null;
  }
  const kap = el("div", "panel-saha-baglanti");
  kap.id = "saha-baglanti";
  kap.setAttribute("role", "status");
  kap.setAttribute("aria-live", "polite");
  const rozet = el("span", "panel-saha-rozet acik", "● Çevrimiçi");
  rozet.id = "saha-rozet";
  const tekrar = dugme("Tekrar gönder", "kucuk panel-saha-tekrar gizli", () => sahaKuyrukGonder());
  tekrar.id = "saha-tekrar-gonder";
  kap.append(rozet, tekrar);
  s.rozetKap = kap;
  rozetCiz();
  return kap;
}

function rozetCiz() {
  if (!s.rozetKap) {
    return;
  }
  const rozet = $("saha-rozet");
  const tekrar = $("saha-tekrar-gonder");
  // YD17.1 (K10a): İlk /gun okuması gelmeden "Bağlantı yok" deme; "Yükleniyor…" göster.
  if (!s.veri && !s.bekleyenPara && kuyrukSayisi() === 0) {
    if (rozet) {
      rozet.textContent = "Yükleniyor…";
      rozet.className = "panel-saha-rozet";
    }
    if (tekrar) {
      tekrar.classList.add("gizli");
    }
    return;
  }
  const b = baglantiRozeti(s.cevrimici, kuyrukSayisi(), s.basarisiz, bayatsaMetin());
  if (rozet) {
    rozet.textContent = b.metin;
    rozet.className = "panel-saha-rozet " + b.durum;
  }
  if (tekrar) {
    tekrar.classList.toggle("gizli", !b.tekrarGonder);
    tekrar.disabled = s.gonderiliyor;
    tekrar.textContent = s.gonderiliyor ? "Gönderiliyor…" : "Tekrar gönder";
  }
}

/**
 * Para kayıtları (teslim/tahsilat, masraf) için bellekte bekletme ve elle "Tekrar gönder" bandı.
 * Arka planda otomatik gönderim yapmaz; aynı govde ve aynı op_id korunur.
 */
export function sahaParaKabi() {
  if (!sahaModuAcikMi()) {
    return null;
  }
  const kap = el("div", "panel-saha-para gizli");
  kap.id = "saha-para-uyari";
  kap.setAttribute("role", "alert");
  s.paraKap = kap;
  paraUyariCiz();
  return kap;
}

function paraUyariCiz() {
  if (!s.paraKap) {
    return;
  }
  s.paraKap.textContent = "";
  if (!s.bekleyenPara) {
    s.paraKap.classList.add("gizli");
    return;
  }
  s.paraKap.classList.remove("gizli");
  const kutu = el("div", "uyari panel-saha-para-kutu");
  const metin = s.paraHata
    ? s.bekleyenPara.ozet + ": " + s.paraHata
    : "Bağlantı yok — kayıt gönderilmedi (" + s.bekleyenPara.ozet + ").";
  kutu.append(el("span", "panel-saha-para-yazi", metin));
  const dugmeler = el("div", "panel-saha-para-dugmeler");
  const tekrar = dugme(s.paraGonderiliyor ? "Gönderiliyor…" : "Tekrar gönder", "ana kucuk", () => sahaParaTekrarGonder());
  tekrar.id = "saha-para-tekrar";
  tekrar.disabled = s.paraGonderiliyor;
  const vazgec = dugme("Kapat", "kucuk", () => {
    s.bekleyenPara = null;
    s.paraHata = "";
    paraUyariCiz();
  });
  vazgec.id = "saha-para-kapat";
  vazgec.disabled = s.paraGonderiliyor;
  dugmeler.append(tekrar, vazgec);
  kutu.append(dugmeler);
  s.paraKap.append(kutu);
}

/**
 * Yalnız saha modu açıkken para kaydını bellekte saklar (mevcut govde ve op_id ile).
 * Otomatik kuyruğa EKLEMEZ. Saha kapalıyken false döner (eski davranış aynen sürer).
 */
export function sahaParaBeklet(kayit) {
  if (!sahaModuAcikMi() || !kayit || !kayit.yol || !kayit.govde) {
    return false;
  }
  s.bekleyenPara = kayit;
  s.paraHata = "";
  s.cevrimici = false;
  rozetCiz();
  paraUyariCiz();
  return true;
}

/** Kullanıcı "Tekrar gönder" düğmesine basınca bellekteki para kaydını AYNI govde ve op_id ile gönderir. */
export async function sahaParaTekrarGonder() {
  if (!s.bekleyenPara || s.paraGonderiliyor) {
    return null;
  }
  s.paraGonderiliyor = true;
  paraUyariCiz();
  const kayit = s.bekleyenPara;
  const sonuc = await paraTekrarGonder(kayit, (yol, govde) => api(yol, "POST", govde));
  s.paraGonderiliyor = false;
  if (sonuc.durum === "tamam") {
    s.bekleyenPara = null;
    s.paraHata = "";
    s.cevrimici = true;
    rozetCiz();
    paraUyariCiz();
    if (kayit.basari) {
      await kayit.basari(sonuc.cevap);
    }
    if (s.ofis && s.ofis.yukle) {
      await s.ofis.yukle();
    }
    return sonuc;
  }
  if (sonuc.durum === "tekrar") {
    s.bekleyenPara = null;
    s.paraHata = "";
    s.cevrimici = true;
    rozetCiz();
    paraUyariCiz();
    mesaj(sonuc.mesaj, "uyari");
    if (s.ofis && s.ofis.yukle) {
      await s.ofis.yukle();
    }
    return sonuc;
  }
  if (sonuc.durum === "ag") {
    s.cevrimici = false;
    s.paraHata = "";
  } else {
    s.cevrimici = true;
    s.paraHata = sonuc.mesaj;
    mesaj(sonuc.mesaj, "hata");
  }
  rozetCiz();
  paraUyariCiz();
  return sonuc;
}

/**
 * Mevcut kuyruk.js örneğine op_id korumalı ekleme (yalnız para tutmayan işlemler: başlat, bitti, yağ, yeni).
 * Saha modu kapalıyken hiçbir şey yapmaz.
 */
export function sahaKuyrugaEkle(islemBilgi) {
  if (!sahaModuAcikMi() || !s.kuyruk) {
    return { eklendi: false, opId: null };
  }
  let bilgi = islemBilgi;
  if (islemBilgi && islemBilgi.tur === "yeni" && s.ofis && s.ofis.d) {
    // YD19 (Ç2): yeni kayıt kayıt anını, geçici numarayı ve şifrelendiği anahtarın izini taşır.
    bilgi = {
      ...islemBilgi,
      cevrimdisi: true,
      gecici: geciciNumara(s.ofis.d, s.veri),
      iz: s.veri && s.veri.ayar ? s.veri.ayar.anahtar_izi || null : null,
    };
  }
  const sonuc = kuyrugaGuvenliEkle(s.kuyruk, bilgi);
  if (!sonuc.opId) {
    return sonuc;
  }
  s.cevrimici = false;
  s.basarisiz = false;
  rozetCiz();
  ciz();
  return sonuc;
}

/**
 * ofis.js ağ hatası yakalayıcısı: yalnız saha modu açıkken çağrılır.
 * Mevcut govde.op_id korunur (yeni kimlik üretilmez). Teslim otomatik kuyruğa girmez, bellekte bekletilir.
 */
export function sahaAgHatasi(yol, govde, ozet, ek) {
  if (!sahaModuAcikMi() || !s.kuyruk) {
    return null;
  }
  const tur = ek && ek.tur ? ek.tur : yolBilgisi(yol).tur;
  if (tur === "geri" || /\/geri$/.test(String(yol || ""))) {
    s.cevrimici = false;
    rozetCiz();
    mesaj(GERI_CEVRIMDISI_MESAJI, "hata");
    return null;
  }
  if (tur === "teslim") {
    sahaParaBeklet({
      yol,
      govde,
      ozet,
      basari: async () => {
        mesaj(ozet + " uygulandı.");
        if (s.ofis && s.ofis.yukle) {
          await s.ofis.yukle();
        }
      },
    });
    return null;
  }
  const id = tur === "yeni" ? null : yolBilgisi(yol).id;
  const ky = sahaKuyrugaEkle({ tur, id, yol, govde, ozet });
  if (tur === "yeni") {
    const sonucEl = $("y-sonuc");
    if (sonucEl) {
      const kayit = s.kuyruk.liste().find((x) => x.govde && x.govde.op_id === ky.opId);
      let metin = "✓ Çevrimdışı sıraya alındı";
      if (kayit && kayit.gecici) {
        metin += " · geçici no " + kayit.gecici;
      }
      if (govde.yedek) {
        metin += " · kod " + govde.yedek.kod;
      }
      sonucEl.textContent = ky.eklendi
        ? metin + " · gerçek sıra numarası bağlantı gelince verilecek."
        : "Bu kayıt zaten gönderilmeyi bekliyor.";
      sonucEl.classList.remove("gizli");
    }
    const hataEl = $("y-hata");
    if (hataEl) {
      hataEl.classList.add("gizli");
    }
    if (ek && ek.tel && govde.yedek && s.ofis && s.ofis.defter) {
      s.ofis.defter().kaydet(govde.yedek.kod, { tel: ek.tel });
    }
    temizleYeniForm();
    return { status: 0, body: { kuyrukta: true, op_id: govde.op_id } };
  }
  mesaj(
    ky.eklendi
      ? "Çevrimdışı: " + ozet + " sıraya alındı; bağlantı gelince gönderilecek."
      : "Bu işlem zaten gönderilmeyi bekliyor.",
    "uyari"
  );
  return { status: 0, body: { kuyrukta: true, op_id: govde.op_id } };
}

function temizleYeniForm() {
  for (const id of ["y-ad", "y-kasa", "y-kg", "y-tel"]) {
    const elGiris = $(id);
    if (elGiris) {
      elGiris.value = "";
    }
  }
  if (s.ofis && s.ofis.durum && s.ofis.durum.kapSecim) {
    s.ofis.durum.kapSecim.sifirla();
  }
  const yeniForm = $("yeni-form");
  if (yeniForm) {
    for (const r of yeniForm.querySelectorAll('input[name="y-box-tartim"]')) {
      r.checked = false;
    }
    const boxKutu = $("y-box-kutu");
    if (boxKutu) {
      boxKutu.classList.add("gizli");
    }
    const boxBilgi = $("y-box-bilgi");
    if (boxBilgi) {
      boxBilgi.textContent = "";
      boxBilgi.className = "box-bilgi gizli";
    }
  }
  s.yeniOp = null;
  s.yeniIz = null;
}

/** Kuyruktaki bekleyen kayıtları sırayla gönderir; aynı op_id iki kez gitmez. */
export async function sahaKuyrukGonder() {
  if (!sahaModuAcikMi() || !s.kuyruk || s.gonderiliyor || s.kuyruk.sayi() === 0) {
    return null;
  }
  s.gonderiliyor = true;
  s.basarisiz = false;
  rozetCiz();
  // YD19 (Ç2): ofis sayfasının tek göndericisi (kilit ortak); farklı anahtarla şifrelenen kayıt gönderilmez.
  const sonuc = await kuyrukGonder(s.ofis.d, api, { sunucuIzi: s.veri && s.veri.ayar ? s.veri.ayar.anahtar_izi : null });
  s.gonderiliyor = false;
  if (!sonuc) {
    rozetCiz();
    return null;
  }
  for (const m of sonuc.mesajlar) {
    mesaj(m, "uyari");
  }
  if (sonuc.durdu === "oturum") {
    s.basarisiz = true;
    mesaj("Oturum kapanmış. Bekleyen kayıtlar duruyor; yeniden giriş yap.", "hata");
  } else if (sonuc.durdu === "kosul" || sonuc.durdu === "anahtar") {
    // Nöbet, anahtar ya da eski sürüm: kayıtlar silinmez, durum düzelince yeniden gönderilir.
    s.basarisiz = true;
    const neden = sonuc.durdu === "anahtar"
      ? "Fabrika anahtarı değişmiş; bekleyen kayıtlar eski anahtarla yazıldı ve duruyor. Yeni anahtarı bu cihaza girin."
      : (sonuc.kosul && sonuc.kosul.mesaj) || "Bekleyen kayıtlar duruyor.";
    mesaj(neden, "hata");
  } else if (sonuc.durdu === "ag") {
    s.cevrimici = false;
    s.basarisiz = true;
  } else if (sonuc.durdu === "sunucu") {
    s.basarisiz = true;
  } else {
    s.cevrimici = true;
    s.basarisiz = false;
  }
  rozetCiz();
  if (sonuc.gonderilen > 0 && s.ofis && s.ofis.yukle) {
    await s.ofis.yukle();
  } else {
    await ciz();
  }
  return sonuc;
}

/** YD19 (E2): yedek havuzu en çok 20 kod, 24 saat; 5 ya da az kalınca internet varken tamamlanır. */
async function yedekTamamla() {
  if (!s.veri || !s.ofis || !s.ofis.d) {
    return;
  }
  await yedekHavuzuTamamla(s.ofis.d, api, s.veri);
}

async function cevrimdisiYeniMusteri(olay) {
  if (s.cevrimici || !s.ofis || !s.ofis.durum || !s.ofis.durum.veri) {
    return;
  }
  olay.preventDefault();
  olay.stopImmediatePropagation();
  if (s.yeniKilit) {
    return;
  }
  s.yeniKilit = true;
  try {
    const v = s.ofis.durum.veri;
    const kap = s.ofis.durum.kapSecim ? s.ofis.durum.kapSecim.kap() : "kasa";
    const form = {
      ad: $("y-ad").value,
      telefon: $("y-tel").value,
      kap,
      kasa: $("y-kasa").value,
      kg: $("y-kg").value,
    };
    if (kap === "box") {
      const boxSecili = document.querySelector('input[name="y-box-tartim"]:checked');
      form.boxTartim = boxSecili ? boxSecili.value : "";
      form.boxDaraKg = v && v.ayar && v.ayar.kabul ? v.ayar.kabul.box_dara_kg : null;
      const aracli = Boolean($("yk-aracli") && $("yk-aracli").checked);
      const ykBrut = aracli && $("yk-brut") ? String($("yk-brut").value || "").trim() : "";
      const ykDara = aracli && $("yk-dara") ? String($("yk-dara").value || "").trim() : "";
      if (ykBrut !== "") {
        form.brutKg = ykBrut;
      }
      if (ykDara !== "") {
        form.daraKg = ykDara;
      }
    }
    const iz = JSON.stringify(form);
    if (s.yeniIz !== iz || !s.yeniOp) {
      s.yeniOp = islemKimligi();
      s.yeniIz = iz;
    }
    const yedek = yedekAl(s.ofis.d, v);
    const g = await yeniMusteriGovdesi(
      form,
      s.ofis.durum.anahtar,
      v.yaghane.kisa_ad,
      s.yeniOp,
      yedek,
      s.ofis.durum.listeHam
    );
    if (g.hata) {
      yedekGeriKoy(s.ofis.d, yedek);
      $("y-hata").textContent = g.hata;
      $("y-hata").classList.remove("gizli");
      return;
    }
    const ozet = "Yeni müşteri · " + tartimYazi(g.govde.kap, g.govde.kasa, g.govde.kg);
    sahaAgHatasi("/api/yaghane/sira", g.govde, ozet, { tur: "yeni", form, tel: g.tel });
  } finally {
    s.yeniKilit = false;
  }
}

// ---------------------------------------------------------------- hızlı kartlar ekranı

/** Saha ekranı kabı (yalnız saha modu açıkken kurulur; kapalıyken null döner). */
export function sahaKabi() {
  if (!sahaModuAcikMi()) {
    return null;
  }
  const kap = el("div", "panel-saha");
  kap.id = "saha-ekran";
  s.kap = kap;
  return kap;
}

async function kilitliCalistir(anahtar, dugmeEl, fn) {
  if (s.kilitli.has(anahtar)) {
    return;
  }
  s.kilitli.add(anahtar);
  const eskiMetin = dugmeEl ? dugmeEl.textContent : "";
  if (dugmeEl) {
    dugmeEl.disabled = true;
    // YD17 (M2): istek sürerken hatDugmeleriniGuncelle bu düğmeyi (kilit süresi dolsa da) yeniden açmaz.
    dugmeEl.dataset.gonderiliyor = "1";
    dugmeEl.textContent = "Kaydediliyor…";
  }
  try {
    await fn();
  } finally {
    s.kilitli.delete(anahtar);
    if (dugmeEl) {
      delete dugmeEl.dataset.gonderiliyor;
    }
    if (dugmeEl && dugmeEl.isConnected) {
      dugmeEl.disabled = false;
      dugmeEl.textContent = eskiMetin;
    }
    // YD17 (M2): hat düğmeleri bayat liste / kısa kilit varsa pasif kalır.
    hatDugmeleriniGuncelle();
  }
}

function baslatTik(satir, dugmeEl) {
  if (!s.ofis || !satir || satir.gecici) {
    return;
  }
  const yol = "/api/yaghane/sira/" + satir.id + "/baslat";
  kilitliCalistir("baslat-" + satir.id, dugmeEl, async () => {
    const ekle = kontrol => sahaAgHatasi(yol, { ...kontrol, op_id: islemKimligi() }, "Başlat · kod " + satir.kod);
    await s.ofis.baslatYap(satir.ham || satir, null, () => gorunenVeri().sira, s.cevrimici ? null : ekle);
  });
}

function bittiTik(hatta, dugmeEl) {
  if (!s.ofis || !hatta) {
    return;
  }
  kilitliCalistir("bitti-" + hatta.id, dugmeEl, async () => {
    const goz = s.ofis.durum.veri?.goz;
    if (goz && s.cevrimici) {
      await s.ofis.bittiYapBildir(hatta.ham, dugmeEl);
      return;
    }
    if (!s.cevrimici) {
      if (goz && !await bitirOnayi(hatta.ham, goz, s.ofis.adOf)) {
        return;
      }
      const yol = "/api/yaghane/sira/" + hatta.id + "/bitti";
      // Yerel başlangıç saati yalnız gösterim içindir. Eşitlemede kendi
      // başlatma isteğimizin sunucudaki gerçek saatine bağlanırız.
      const bekleyen = s.kuyruk.liste().find(x => x.id === hatta.id && x.tur === "baslat");
      const baslangic = bekleyen ? { baslat_op: bekleyen.govde.op_id } : { baslama: hatta.ham.baslama };
      const govde = { op_id: islemKimligi(), kg: hatta.ham.kg, ...baslangic };
      sahaAgHatasi(yol, govde, "Bitti · kod " + hatta.kod);
      return;
    }
    await s.ofis.bittiYagYaz(hatta.id);
  });
}

function teslimTik(ilk, dugmeEl) {
  if (!s.ofis || !ilk) {
    return;
  }
  if (!ilk.hazir) {
    s.ofis.durum.acik = ilk.id;
    window.location.hash = "#bitenler";
    s.ofis.ciz(true);
    return;
  }
  kilitliCalistir("teslim-" + ilk.id, dugmeEl, async () => {
    const yol = "/api/yaghane/sira/" + ilk.id + "/";
    await s.ofis.teslimEt(ilk.ham, yol);
  });
}

function hattaKarti(hatta, isler) {
  const k = el("article", "panel-saha-kart panel-saha-hatta");
  k.dataset.sahaKart = "hatta";
  k.append(el("p", "panel-saha-etiket", "HATTA"));
  if (isler) {
    k.append(el("p", "panel-saha-baslik", hatOzeti(isler.map(x => x.ham))));
    for (const is of isler) {
      const satir = el("div", "saha-is");
      satir.append(el("p", "panel-saha-alt", asama(is.ham) + " · " + is.kg + " · " + (is.tahmini || "–")));
      const ad = is.siraNo + " · " + is.ad;
      const b = dugme(ad + " · Sıkımı bitir", "ana panel-saha-dugme", () => bittiTik(is, b));
      satir.append(hatDugmesi(b));
      k.append(satir);
    }
    pasifNedeni(k);
    return k;
  }
  if (!hatta) {
    k.append(el("p", "panel-saha-baslik", "Şu an işlenen yok"));
    k.append(el("p", "panel-saha-alt", "Sıradaki müşteriyi başlatabilirsin."));
    return k;
  }
  k.append(el("p", "panel-saha-baslik", (hatta.siraNo ? hatta.siraNo + " · " : "") + hatta.ad));
  let alt = hatta.tartim;
  if (hatta.baslama) {
    alt += " · başladı " + hatta.baslama;
  }
  if (hatta.tahmini) {
    alt += " · tahmini bitiş " + hatta.tahmini;
  }
  k.append(el("p", "panel-saha-alt", alt));
  const b = hatDugmesi(dugme("Sıkımı bitir · yağı yaz", "ana panel-saha-dugme", () => bittiTik(hatta, b)));
  b.id = "saha-hatta-bitti";
  k.append(b);
  pasifNedeni(k);
  return k;
}

function siradakiKarti(siradaki) {
  const k = el("article", "panel-saha-kart panel-saha-siradaki");
  k.dataset.sahaKart = "siradaki";
  k.append(el("p", "panel-saha-etiket", "SIRADAKİ"));
  if (!siradaki) {
    k.append(el("p", "panel-saha-baslik", "Sırada bekleyen yok"));
    k.append(el("p", "panel-saha-alt", "Yeni müşteri ekleyebilirsin."));
    return k;
  }
  k.append(el("p", "panel-saha-baslik", (siradaki.siraNo ? siradaki.siraNo + " · " : "") + siradaki.ad));
  let alt = siradaki.tartim;
  if (siradaki.tahmini) {
    alt += " · " + siradaki.tahmini;
  }
  if (siradaki.gecici) {
    alt += " · gönderilmeyi bekliyor";
  }
  k.append(el("p", "panel-saha-alt", alt));
  const b = dugme(s.ofis.durum.veri?.goz ? "Havuza al" : "Sıkımı başlat", "ana panel-saha-dugme", () => baslatTik(siradaki, b));
  b.id = "saha-siradaki-baslat";
  if (siradaki.gecici) {
    b.disabled = true;
  } else {
    hatDugmesi(b);
  }
  k.append(b);
  pasifNedeni(k);
  return k;
}

function teslimKarti(teslim) {
  const k = el("article", "panel-saha-kart panel-saha-teslim");
  k.dataset.sahaKart = "teslim";
  k.append(el("p", "panel-saha-etiket", "TESLİM BEKLEYEN · " + teslim.toplam));
  if (!teslim.ilk) {
    k.append(el("p", "panel-saha-baslik", "Teslim bekleyen yok"));
    k.append(el("p", "panel-saha-alt", "Biten sıkımlar burada görünür."));
    return k;
  }
  const ilk = teslim.ilk;
  k.append(el("p", "panel-saha-baslik", (ilk.siraNo ? ilk.siraNo + " · " : "") + ilk.ad));
  const altParca = [];
  if (ilk.kod) {
    altParca.push("Kod " + ilk.kod);
  }
  if (ilk.eskiTarih) {
    altParca.push(ilk.eskiTarih);
  }
  altParca.push(ilk.tartim);
  if (!ilk.hazir) {
    altParca.push("yağ yazılmadı");
  }
  k.append(el("p", "panel-saha-alt", altParca.join(" · ")));
  const digerler = Array.isArray(teslim.liste) ? teslim.liste.slice(1) : [];
  if (digerler.length) {
    const ul = el("ul", "panel-saha-teslim-diger");
    for (const x of digerler.slice(0, 2)) {
      const parca = [(x.siraNo ? "#" + x.siraNo + " " : "") + x.ad];
      if (x.kod) {
        parca.push("Kod " + x.kod);
      }
      if (x.eskiTarih) {
        parca.push(x.eskiTarih);
      }
      if (!x.hazir) {
        parca.push("yağ yok");
      }
      ul.append(el("li", null, parca.join(" · ")));
    }
    if (digerler.length > 2) {
      const kalan = el("li", "panel-saha-teslim-fazla");
      const git = el("a", null, "+" + (digerler.length - 2) + " kişi daha →");
      git.href = "#teslim";
      kalan.append(git);
      ul.append(kalan);
    }
    k.append(ul);
  }
  const etiket = ilk.hazir ? "Teslim et" : "Yağ yaz";
  const b = dugme(etiket, "ana panel-saha-dugme destek-yasak", () => teslimTik(ilk, b));
  b.id = "saha-teslim-et";
  k.append(b);
  return k;
}

function depoKarti() {
  const k = el("article", "panel-saha-kart panel-saha-depo");
  k.dataset.sahaKart = "depo";
  k.append(el("p", "panel-saha-etiket", "DEPO / TENEKE"));
  k.append(el("p", "panel-saha-baslik", "Depo ve teneke hareketi"));
  const a = el("a", "dugme panel-saha-dugme", "Depoyu aç");
  a.href = "#depo";
  k.append(a);
  return k;
}

function bekleyenlerBolumu(bekleyenler) {
  const bolum = el("section", "kart panel-saha-bekleyen");
  bolum.setAttribute("aria-label", "Bekleyenler listesi");
  const baslik = el("h3", "panel-saha-bolum-baslik", "Bekleyenler (" + bekleyenler.length + ")");
  bolum.append(baslik);
  if (!bekleyenler.length) {
    bolum.append(el("p", "not", "Sırada bekleyen müşteri yok."));
    return bolum;
  }
  const liste = el("ul", "panel-saha-liste");
  for (const x of bekleyenler) {
    const li = el("li", "panel-saha-satir");
    li.dataset.siraId = String(x.id);
    const no = el("span", "panel-saha-no", x.siraNo ? String(x.siraNo) : "–");
    const bilgi = el("div", "panel-saha-satir-bilgi");
    bilgi.append(el("strong", null, x.ad));
    let alt = x.tartim;
    if (x.tahmini) {
      alt += " · " + x.tahmini;
    }
    if (x.gecici) {
      alt += " · gönderilmeyi bekliyor";
    }
    bilgi.append(el("span", null, alt));
    li.append(no, bilgi);
    liste.append(li);
    if (x === bekleyenler[0]) {
      continue;
    }
    const b = dugme(s.ofis.durum.veri?.goz ? "Havuza al" : "Başlat", "ana panel-saha-satir-dugme", () => baslatTik(x, b));
    if (x.gecici) {
      b.disabled = true;
    } else {
      hatDugmesi(b);
    }
    li.append(b);
  }
  bolum.append(liste);
  return bolum;
}

function altDugmeler(kasaAcik) {
  const kap = el("div", "panel-saha-alt-dugmeler");
  const yeni = dugme("+ Yeni müşteri", "ana panel-saha-dugme destek-yasak", () => {
    const b = $("yeni-ac");
    if (b) {
      b.click();
    }
  });
  yeni.id = "saha-yeni-musteri";
  kap.append(yeni);
  if (kasaAcik) {
    const masraf = dugme("− Masraf gir", "panel-saha-dugme destek-yasak", () => {
      const b = $("ust-masraf-gir");
      if (b) {
        b.click();
      }
    });
    masraf.id = "saha-masraf-gir";
    kap.append(masraf);
  }
  const sira = el("a", "dugme panel-saha-dugme", "Canlı sıra");
  sira.id = "saha-canli-sira";
  sira.href = "#sira";
  kap.append(sira);
  return kap;
}

async function adlariCoz(liste) {
  const adlar = new Map();
  if (!s.ofis || !s.ofis.adOf) {
    return adlar;
  }
  const sonuclar = await Promise.all(liste.map((x) => s.ofis.adOf(x).catch(() => "")));
  liste.forEach((x, i) => adlar.set(x.id, sonuclar[i]));
  return adlar;
}

async function ciz() {
  if (!s.kap || !sahaModuAcikMi()) {
    return;
  }
  const v = gorunenVeri();
  if (!v) {
    return;
  }
  const no = ++s.cizim;
  const liste = Array.isArray(v.sira) ? v.sira : [];
  const adlar = await adlariCoz(liste);
  if (no !== s.cizim) {
    return;
  }
  s.adlar = adlar;
  const veri = sahaKartVerisi(v, adlar);
  // Adların çözülmesi ağ yanıtından sonra bitebilir. İlk açılışı ve aynı kartın yenilenmesini kilitleme.
  const hatId = veri.isler ? veri.isler.map(x => x.id).join(",") : veri.hatta?.id ?? null;
  if (s.hatId !== undefined && s.hatId !== hatId) {
    hatKilitle();
  }
  s.hatId = hatId;
  s.kap.textContent = "";
  const kartlar = el("div", "panel-saha-kartlar" + (veri.depoAcik ? " dortlu" : ""));
  kartlar.append(hattaKarti(veri.hatta, veri.isler), siradakiKarti(veri.siradaki), teslimKarti(veri.teslim));
  if (veri.depoAcik) {
    kartlar.append(depoKarti());
  }
  s.kap.append(kartlar, bekleyenlerBolumu(veri.bekleyenler), altDugmeler(veri.kasaAcik));
  rozetCiz();
}

// ---------------------------------------------------------------- ofis.js ve panel.js bağlantısı

/** YD17 (M2): liste bayatsa kartın altına nedeni yazar (düğme pasif). */
function pasifNedeni(kart) {
  const h = hatDurumuSimdi();
  if (h.bayat) {
    const p = el("p", "panel-saha-alt panel-saha-bayat", h.neden);
    p.dataset.sahaBayat = "1";
    kart.append(p);
  }
}

/** YD17 (M2): ofis.js tazelik denetiminde çağırır; rozet ve kartlardaki "bayat" nedeni güncellenir. */
export function sahaTazelikCiz() {
  if (!sahaModuAcikMi()) {
    return;
  }
  rozetCiz();
  const bayat = Boolean(hatDurumuSimdi().bayat);
  const kap = s.kap;
  if (!kap || !kap.querySelectorAll) {
    return;
  }
  const varMi = kap.querySelectorAll('[data-saha-bayat="1"]').length > 0;
  if (varMi !== bayat) {
    ciz();
  }
}

/** panel.js her /gun verisinde çağırır. Saha kapalıyken hiçbir şey yapmaz. */
export function sahaVerisi(veri, anahtarDurumu) {
  if (!sahaModuAcikMi()) {
    return;
  }
  s.veri = veri || null;
  s.anahtarDurumu = anahtarDurumu || null;
  // YD19 (Ç1): çevrimdışı açılışta saklı veri gelir; çevrimiçi sayılmaz, yeniden yazılmaz, yedek kod istenmez.
  if (veri && veri.cevrimdisi) {
    s.cevrimici = false;
  } else if (veri) {
    s.cevrimici = true;
    if (s.ofis && s.ofis.d && veri.destek !== true) {
      try {
        s.ofis.d.setItem("zs_ofis_son_liste", JSON.stringify(veri));
      } catch {
        // depolama dolu
      }
    }
    yedekTamamla();
  }
  rozetCiz();
  ciz();
}

/** panel.js sayfa görünürlüğünü bildirir. */
export function sahaGorunur(gorunur) {
  if (!sahaModuAcikMi()) {
    return;
  }
  s.gorunur = Boolean(gorunur);
  if (s.gorunur) {
    ciz();
  }
}

/**
 * ofis.js yalnız html.saha-modu açıkken bir kez çağırır.
 * Mevcut ofis fonksiyonlarını bağlar, kuyruğu ve çevrimiçi/çevrimdışı olaylarını başlatır.
 */
export function sahaBaslat(ofis) {
  if (!sahaModuAcikMi() || !ofis) {
    return;
  }
  s.ofis = ofis;
  s.kuyruk = new Kuyruk(ofis.d, "zs_ofis_kuyruk");
  s.yedek = new YedekKodlar(ofis.d, "zs_ofis_yedek");
  const yeniForm = $("yeni-form");
  if (yeniForm) {
    yeniForm.addEventListener("submit", cevrimdisiYeniMusteri, true);
  }
  const cikis = $("cikis");
  if (cikis) {
    cikis.addEventListener(
      "click",
      (olay) => {
        if (kuyrukSayisi() > 0) {
          olay.preventDefault();
          olay.stopImmediatePropagation();
          mesaj("Gönderilmeyi bekleyen kayıt var; bağlantı gelince çıkış yap.", "uyari");
        }
      },
      true
    );
  }
  window.addEventListener("online", () => {
    s.cevrimici = true;
    rozetCiz();
    sahaKuyrukGonder();
  });
  window.addEventListener("offline", () => {
    s.cevrimici = false;
    rozetCiz();
  });
  window.setInterval(() => {
    if (document.visibilityState === "visible" && kuyrukSayisi() > 0) {
      sahaKuyrukGonder();
    }
  }, YENILEME_MS);
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/yaghane/sw.js", { scope: "/yaghane/" }).catch(() => null);
  }
  if (!s.veri) {
    try {
      const kayitli = JSON.parse(ofis.d.getItem("zs_ofis_son_liste") || "null");
      if (kayitli) {
        s.veri = kayitli;
      }
    } catch {
      // önbellek okunamadı
    }
  }
  rozetCiz();
  if (kuyrukSayisi() > 0) {
    sahaKuyrukGonder();
  }
}
