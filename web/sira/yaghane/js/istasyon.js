import { ustaAc, ustaKapat, gozPanelVerisi } from "./gozPanel.js";
import { asama, iyelikliAd, yagaGidenGoz } from "./gozHesap.js";
// İstasyon ve Malaksör birlikte kapalıysa serbest tablette yalnız liste görünür.
// Havuz: isimli canlı liste (Şimdi havuzda, Sıradaki/Seçilen, Bekleyenler, geri alınabilir döküldü, fiş/kod adımı).
// Kart/satır ve etiket okutma aynı havuzOkut(satir) akışına girer; 10 sn "Geri al" = mevcut "geri".
// Dolum: etiket okutulunca yağ girilir; mevcut "bitti" (yağla) / "yag" işlemleri. Hepsi havuzcunun çevrimdışı
// kuyruğundan geçer (islem). Okutulan link ya da kod sunucuya gönderilmez; eşleştirme /gun listesinde yapılır.
import { islemKimligi } from "./kuyruk.js";
import { ONAY_KORUMA_MS, dugme, el, onaylandiMi, yagSinirMetni, yagUyarisi } from "./ortak.js";
import { bidonOzeti, bidonUyarisi, satirDaraBekliyorMu } from "./kabulHesap.js";
import { ekranUyanik, haberVer, kameraDugmesi, okutmaKutusu } from "./okutma.js";
import {
  HER_SEFER,
  ayniAdKumesi,
  dolumIslemleri,
  dolumKarari,
  havuzBekleyenler,
  havuzGeriDokuldu,
  havuzKapKiloYazisi,
  havuzKarari,
  havuzOku,
  havuzYaz,
  havuzYedekAd,
  istasyonAcikMi,
  istasyonOku,
  istasyonSecenekleri,
  istasyonYaz,
  normalAd,
  okutulanCoz,
  onundeUyarisi,
  satirBul,
  tabletCiftSutunMu,
  tabletGenisMi,
  tusEkle,
  yagOku,
  yerAdimlari,
  yerYazisi,
} from "./okutmaHesap.js";
import { yagciIstasyonAcikMi } from "./yagciHesap.js";

export function eskiHavuzListesiniSil(depo, rol) {
  if (rol !== "havuz") {
    return;
  }
  try {
    const v = JSON.parse(depo.getItem("zs_son_liste"));
    if (v?.cihaz?.rol === "havuz" && v.havuz_bicim === 1) {
      return;
    }
  } catch {
    // Bozuk kayıt da çevrimdışı kullanılamaz.
  }
  depo.removeItem("zs_son_liste");
}

const GERI_AL_SN = 10;
const BILGI_MS = 4000;
const CIFT_BASLAT_MS = 1500;
const TARAYICI_ZAMAN_ASIMI_MS = 250;
const TUSLAR = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ",", "0", "⌫"];
const ADLAR = { liste: "Liste", havuz: "Havuz", malaksor: "Malaksör", dolum: "Dolum" };

function metinGuncelle(oge, yeni) {
  const metin = yeni === null || yeni === undefined ? "" : String(yeni);
  if (oge.textContent !== metin) {
    oge.textContent = metin;
  }
}

function metinAlaniOdaktaMi(hedef) {
  const ogeler = [hedef, typeof document !== "undefined" ? document.activeElement : null];
  for (const o of ogeler) {
    if (!o) {
      continue;
    }
    const tag = String(o.tagName || "").toUpperCase();
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || o.isContentEditable) {
      return true;
    }
  }
  return false;
}

/**
 * b: { depo, veri(), liste(), adOf(s), plakaOf?(s), yerOf?(s), islem(tur, id, yol, govde, ozet), yagBirimi(), mesaj(metin, tur) }.
 * Dönen: { ciz() } — havuzcu her çizimde çağırır (seçiciyi ve modu ayara göre günceller).
 */
export function istasyonKur(b) {
  const $ = (id) => document.getElementById(id);
  const uyanik = ekranUyanik();
  const d = {
    mod: "liste",
    adim: "okut",
    satir: null,
    havuz: null,
    onay: {},
    tus: "",
    zaman: null,
    kamera: null,
    seciliBekleyenId: null,
    onundeListe: null,
    sonBaslat: null,
    havuzPanel: null,
    soruDom: null,
    tabletCift: false,
    sutunlar: null,
    boyutBagli: false,
    mql: null,
    tarayici: { tampon: "", zaman: null, bagli: false },
    cozum: {
      iz: null,
      anahtarli: null,
      ad: new Map(),
      plaka: new Map(),
      yer: new Map(),
      suruyor: new Map(),
    },
  };

  function ayar() {
    const v = b.veri();
    return v ? v.ayar : null;
  }

  function istasyonAyari() {
    const a = ayar();
    return (a && a.istasyon) || { havuz_sayisi: 1, goz_sayisi: 0 };
  }

  function birimYazi() {
    return b.yagBirimi() === "kg" ? "kg" : "litre";
  }

  function sayiYaz(n) {
    return Number(n).toLocaleString("tr-TR", { maximumFractionDigits: 2 });
  }

  function kilitliRolBul() {
    const v = b.veri();
    return v && v.destek !== true && v.cihaz && (v.cihaz.rol === "havuz" || v.cihaz.rol === "dolum") ? v.cihaz.rol : null;
  }

  function isimliHavuz() {
    return kilitliRolBul() === "havuz" && Boolean(b.veri()?.cihaz?.anahtarli);
  }

  function anahtarsizHavuz() {
    return kilitliRolBul() === "havuz" && !b.veri()?.cihaz?.anahtarli;
  }

  function havuzAcikMi() {
    return d.tabletCift || d.mod === "havuz";
  }

  function ekranGenisligi() {
    if (typeof window === "undefined") {
      return 0;
    }
    if (typeof window.matchMedia === "function") {
      const m = window.matchMedia("(min-width: 760px)");
      if (m && typeof m.matches === "boolean") {
        return m.matches
          ? Math.max(760, Number(window.innerWidth) || 760)
          : Math.min(759, Number(window.innerWidth) || 393);
      }
    }
    return Number(window.innerWidth) || 0;
  }

  function boyutDegisti() {
    if (!d.aktif) {
      return;
    }
    ciz();
  }

  function boyutDinleyiciBagla(ac) {
    if (typeof window === "undefined") {
      return;
    }
    if (ac && !d.boyutBagli) {
      if (typeof window.addEventListener === "function") {
        window.addEventListener("resize", boyutDegisti);
      }
      if (typeof window.matchMedia === "function") {
        d.mql = window.matchMedia("(min-width: 760px)");
        if (d.mql && typeof d.mql.addEventListener === "function") {
          d.mql.addEventListener("change", boyutDegisti);
        }
      }
      d.boyutBagli = true;
      return;
    }
    if (!ac && d.boyutBagli) {
      if (typeof window.removeEventListener === "function") {
        window.removeEventListener("resize", boyutDegisti);
      }
      if (d.mql && typeof d.mql.removeEventListener === "function") {
        d.mql.removeEventListener("change", boyutDegisti);
      }
      d.mql = null;
      d.boyutBagli = false;
    }
  }

  function baglantiYok() {
    return Boolean(b.agYok?.() || navigator.onLine === false);
  }

  function siraAdi(s) {
    return "Sıra " + (s && s.sira_no ? s.sira_no : "–");
  }

  function aktifHavuzNo() {
    const sayi = Number(istasyonAyari().havuz_sayisi);
    const no = sayi > 1 ? Number(havuzOku(b.depo, sayi)) : 0;
    return no > 0 ? no : null;
  }

  // ---------------------------------------------------------------- isim / plaka / yer önbelleği

  function cozumDurumuDenetle() {
    const iz = ayar()?.anahtar_izi || null;
    const anahtarli = b.veri()?.cihaz?.anahtarli ?? null;
    if (d.cozum.iz !== iz || d.cozum.anahtarli !== anahtarli) {
      d.cozum.iz = iz;
      d.cozum.anahtarli = anahtarli;
      d.cozum.ad.clear();
      d.cozum.plaka.clear();
      d.cozum.yer.clear();
      d.cozum.suruyor.clear();
    }
  }

  function alanSifresi(s, alan) {
    if (!s) {
      return "";
    }
    if (alan === "ad") {
      return s.ad_sifreli || "";
    }
    if (alan === "plaka") {
      return s.plaka_sifreli || "";
    }
    return s.yer_sifreli || "";
  }

  function alanAnahtari(s, alan) {
    const sif = alanSifresi(s, alan);
    return sif ? "s:" + sif : "id:" + (s ? s.id : "");
  }

  function onbellekOku(s, alan) {
    if (!s || anahtarsizHavuz()) {
      return "";
    }
    return d.cozum[alan].get(alanAnahtari(s, alan)) || "";
  }

  function adGetirSenkron(s) {
    return onbellekOku(s, "ad");
  }

  function alanCoz(s, alan, zorla = false) {
    if (!s || anahtarsizHavuz()) {
      return Promise.resolve({ deger: "", degisti: false });
    }
    cozumDurumuDenetle();
    const k = alanAnahtari(s, alan);
    const sif = alanSifresi(s, alan);
    if (sif && d.cozum[alan].has(k)) {
      return Promise.resolve({ deger: d.cozum[alan].get(k), degisti: false });
    }
    if (!sif && !zorla && d.cozum[alan].has(k)) {
      return Promise.resolve({ deger: d.cozum[alan].get(k), degisti: false });
    }
    const fn = alan === "ad" ? b.adOf : alan === "plaka" ? b.plakaOf : b.yerOf;
    if (typeof fn !== "function") {
      if (!sif) {
        d.cozum[alan].set(k, "");
      }
      return Promise.resolve({ deger: "", degisti: false });
    }
    const isAnahtar = alan + ":" + k;
    if (d.cozum.suruyor.has(isAnahtar)) {
      return d.cozum.suruyor.get(isAnahtar);
    }
    const eski = d.cozum[alan].get(k);
    const istek = Promise.resolve()
      .then(() => fn(s))
      .catch(() => "")
      .then((ham) => {
        d.cozum.suruyor.delete(isAnahtar);
        const deger = String(ham || "").trim();
        if (!sif || deger) {
          d.cozum[alan].set(k, deger);
        }
        return { deger, degisti: (eski ?? "") !== deger };
      });
    d.cozum.suruyor.set(isAnahtar, istek);
    return istek;
  }

  function satirAlanlariCoz(s, alanlar, sonra, zorla = false) {
    if (!s || anahtarsizHavuz()) {
      return;
    }
    Promise.all(alanlar.map((a) => alanCoz(s, a, zorla))).then((sonuclar) => {
      if (sonuclar.some((x) => x.degisti) && typeof sonra === "function") {
        sonra();
      }
    });
  }

  // ---------------------------------------------------------------- zamanlayıcı ve klavye tipi QR okuyucu

  function zamanlayiciSil() {
    if (d.zaman) {
      clearInterval(d.zaman);
      clearTimeout(d.zaman);
      d.zaman = null;
    }
  }

  function tarayiciTemizle() {
    d.tarayici.tampon = "";
    if (d.tarayici.zaman) {
      clearTimeout(d.tarayici.zaman);
      d.tarayici.zaman = null;
    }
  }

  function tarayiciTusu(olay) {
    if (!havuzAcikMi() || d.adim !== "okut") {
      tarayiciTemizle();
      return;
    }
    if (!olay || olay.ctrlKey || olay.altKey || olay.metaKey) {
      return;
    }
    if (metinAlaniOdaktaMi(olay.target)) {
      tarayiciTemizle();
      return;
    }
    const tus = olay.key;
    if (!tus || tus === "Shift" || tus === "AltGraph" || tus === "CapsLock") {
      return;
    }
    if (tus === "Enter" || (tus === "Tab" && d.tarayici.tampon.length >= 4 && okutulanCoz(d.tarayici.tampon))) {
      if (d.tarayici.tampon.trim() !== "") {
        olay.preventDefault?.();
        olay.stopPropagation?.();
        const metin = d.tarayici.tampon;
        tarayiciTemizle();
        okut(metin);
      }
      return;
    }
    if (tus.length === 1) {
      if (d.tarayici.tampon === "" && tus === " ") {
        return;
      }
      d.tarayici.tampon += tus;
      if (d.tarayici.zaman) {
        clearTimeout(d.tarayici.zaman);
      }
      d.tarayici.zaman = setTimeout(tarayiciTemizle, TARAYICI_ZAMAN_ASIMI_MS);
      return;
    }
    tarayiciTemizle();
  }

  function tarayiciBagla(ac) {
    if (ac && !d.tarayici.bagli && typeof document !== "undefined" && typeof document.addEventListener === "function") {
      document.addEventListener("keydown", tarayiciTusu);
      d.tarayici.bagli = true;
      return;
    }
    if (!ac && d.tarayici.bagli) {
      tarayiciTemizle();
      if (typeof document !== "undefined" && typeof document.removeEventListener === "function") {
        document.removeEventListener("keydown", tarayiciTusu);
      }
      d.tarayici.bagli = false;
    }
  }

  function adimaGec(adim) {
    d.okuma = null;
    tarayiciTemizle();
    zamanlayiciSil();
    if (d.kamera) {
      d.kamera.kapat();
      d.kamera = null;
    }
    d.havuzPanel = null;
    d.soruDom = null;
    d.adim = adim;
    cizEkran();
  }

  function okutmaya() {
    d.satir = null;
    d.havuz = null;
    d.tus = "";
    d.onay = {};
    d.onundeListe = null;
    d.soru = null;
    adimaGec("okut");
  }

  function bilgi(metin, tur) {
    d.bilgi = { metin, tur };
    haberVer(tur === "tamam" ? "tamam" : "uyari");
    adimaGec("bilgi");
    d.zaman = setTimeout(okutmaya, BILGI_MS);
  }

  function havuzBilgisi(s, metin) {
    const onEk = isimliHavuz() ? "" : siraAdi(s) + " ";
    bilgi(onEk + metin, "uyari");
  }

  // ---------------------------------------------------------------- seçici

  function seciciCiz(kap) {
    kap.textContent = "";
    kap.append(el("span", "istasyon-sec-etiket", "Bu tablet:"));
    for (const m of istasyonSecenekleri(b.veri()?.goz, kilitliRolBul())) {
      const db = dugme(ADLAR[m], m === d.mod ? "ana istasyon-sec-dugme" : "istasyon-sec-dugme", () => modSec(m));
      db.setAttribute("aria-pressed", m === d.mod ? "true" : "false");
      db.dataset.mod = m;
      kap.append(db);
    }
  }

  function modSec(m) {
    if (d.adim === "dokuldu" && d.soru && d.soru.govde) {
      return;
    }
    istasyonYaz(b.depo, m);
    ciz();
  }

  // ---------------------------------------------------------------- okutma ve havuza alma (tek yol)

  function guncelSatirBul(id) {
    if (id === null || id === undefined) {
      return null;
    }
    return b.liste().find((s) => s && s.id === id) || null;
  }

  function okut(metin) {
    d.okuma = Symbol();
    const okunan = okutulanCoz(metin);
    if (!okunan) {
      bilgi("Etiket okunamadı. Etiketteki 4 haneli kodu kutuya yaz.", "uyari");
      return;
    }
    const v = b.veri();
    const satir = satirBul(b.liste(), okunan, v ? v.gun : "");
    if (havuzAcikMi()) {
      void havuzOkut(satir);
      return;
    }
    dolumOkut(satir);
  }

  function havuzaAlTikla(id) {
    if (!havuzAcikMi() || d.adim !== "okut") {
      return;
    }
    if (d.sonBaslat && d.sonBaslat.id === id && Date.now() - d.sonBaslat.zaman < CIFT_BASLAT_MS) {
      return;
    }
    d.okuma = Symbol();
    const guncel = guncelSatirBul(id);
    void havuzOkut(guncel);
  }

  async function havuzOkut(satir) {
    const karar = havuzKarari(b.liste(), satir);
    if (karar.tur === "yok") {
      d.satir = null;
      bilgi("Bu etiket bugünkü sırada yok.", "uyari");
      return;
    }
    d.satir = satir;
    if (karar.tur === "iptal") {
      havuzBilgisi(satir, "iptal edilmiş; hiçbir şey değişmedi.");
      return;
    }
    if (karar.tur === "zaten_islemde") {
      if (b.veri()?.goz) {
        const okuma = d.okuma;
        const metin = await islemAsamasi(satir, b.yenile);
        if (okuma === d.okuma && havuzAcikMi()) {
          bilgi(metin, "uyari");
        }
        return;
      }
      const yer = yerYazisi(satir);
      havuzBilgisi(satir, "bu mal zaten işlemde" + (yer ? " (" + yer + ")" : "") + ". Hiçbir şey değişmedi.");
      return;
    }
    if (karar.tur === "zaten_bitti") {
      havuzBilgisi(satir, "bu mal zaten bitti. Hiçbir şey değişmedi.");
      return;
    }
    if (karar.onunde.length > 0) {
      d.onundeListe = karar.onunde;
      d.onundeMetni = onundeUyarisi(satir, karar.onunde, adGetirSenkron);
      haberVer("uyari");
      adimaGec("onunde");
      return;
    }
    havuzAdimi();
  }

  function onundeOnayla() {
    if (d.adim !== "onunde") {
      return;
    }
    const guncel = guncelSatirBul(d.satir?.id);
    const karar = havuzKarari(b.liste(), guncel);
    if (karar.tur !== "baslat") {
      void havuzOkut(guncel);
      return;
    }
    d.satir = guncel;
    havuzAdimi();
  }

  function havuzAdimi() {
    const ist = istasyonAyari();
    const tablet = havuzOku(b.depo, ist.havuz_sayisi);
    const adimlar = yerAdimlari(ayar(), tablet);
    if (adimlar.havuz) {
      adimaGec("havuz");
      return;
    }
    d.havuz = Number(ist.havuz_sayisi) > 1 ? tablet : null;
    gozAdimi();
  }

  function gozAdimi() {
    if (!b.veri()?.goz && yerAdimlari(ayar(), 1).goz) {
      adimaGec("goz");
      return;
    }
    baslat(null);
  }

  function adaylar(havuz) {
    return (b.veri()?.sira || []).filter((s) =>
      s &&
      s.durum === "isleniyor" &&
      s.baslama &&
      s.havuz_rev != null &&
      s.dokuldu_ms == null &&
      (!havuz || Number(s.havuz_no) === havuz)
    );
  }

  function baslat(goz) {
    const guncel = guncelSatirBul(d.satir?.id);
    const karar = havuzKarari(b.liste(), guncel);
    if (karar.tur !== "baslat") {
      void havuzOkut(guncel);
      return;
    }
    d.satir = guncel;
    const liste = adaylar(d.havuz);
    if (!baglantiYok() && liste.length) {
      d.soru = { liste, goz, baslat: true };
      adimaGec("dokuldu");
      return;
    }
    baslatGonder(goz);
  }

  function baslatGonder(goz) {
    const guncel = guncelSatirBul(d.satir?.id);
    const karar = havuzKarari(b.liste(), guncel);
    if (karar.tur !== "baslat") {
      void havuzOkut(guncel);
      return;
    }
    if (d.sonBaslat && d.sonBaslat.id === guncel.id && Date.now() - d.sonBaslat.zaman < CIFT_BASLAT_MS) {
      return;
    }
    d.satir = guncel;
    d.sonBaslat = { id: guncel.id, zaman: Date.now() };
    if (d.seciliBekleyenId === guncel.id) {
      d.seciliBekleyenId = null;
    }
    const govde = {};
    if (d.havuz) {
      govde.havuz_no = d.havuz;
    }
    if (goz) {
      govde.goz_no = goz;
    }
    b.islem("baslat", guncel.id, "/api/yaghane/sira/" + guncel.id + "/baslat", govde, "Başlat · kod " + guncel.kod);
    d.yer = yerYazisi({ havuz_no: govde.havuz_no, goz_no: govde.goz_no });
    d.geriKalan = GERI_AL_SN;
    haberVer("tamam");
    adimaGec("basladi");
    d.zaman = setInterval(() => {
      d.geriKalan -= 1;
      if (d.geriKalan <= 0) {
        okutmaya();
        return;
      }
      const g = $("istasyon-geri");
      if (g) {
        g.textContent = "Geri al (" + d.geriKalan + ")";
      }
    }, 1000);
  }

  function geriAl() {
    if (d.adim !== "basladi" || !d.satir) {
      return;
    }
    const s = d.satir;
    d.sonBaslat = null;
    b.islem("geri", s.id, "/api/yaghane/sira/" + s.id + "/geri", { beklenen: "isleniyor" }, "Başlatma geri alındı · kod " + s.kod);
    havuzBilgisi(s, "geri alındı; yeniden sırada.");
  }

  function dolumOkut(satir) {
    const karar = dolumKarari(satir);
    if (karar.tur === "yok") {
      bilgi("Bu etiket bugünkü sırada yok.", "uyari");
      return;
    }
    if (karar.tur === "iptal") {
      bilgi(siraAdi(satir) + " iptal edilmiş; hiçbir şey değişmedi.", "uyari");
      return;
    }
    if (karar.tur === "teslim_edildi") {
      bilgi(siraAdi(satir) + " teslim edilmiş; yağ buradan değiştirilmez.", "uyari");
      return;
    }
    if (karar.tur === "havuzsuz" && kilitliRolBul() === "dolum") {
      bilgi(siraAdi(satir) + " henüz havuzda başlatılmamış; önce havuz istasyonunda okutulmalı.", "uyari");
      return;
    }
    d.satir = satir;
    d.mevcut = karar.tur === "duzelt" ? karar.mevcut : null;
    d.tus = d.mevcut ? String(d.mevcut).replace(".", ",") : "";
    d.onay = {};
    if (karar.tur === "havuzsuz") {
      haberVer("uyari");
      adimaGec("havuzsuz");
      return;
    }
    adimaGec("tus");
  }

  function onayla() {
    const s = guncelSatirBul(d.satir.id);
    if (!s || s.durum === "iptal" || s.teslim || (d.mevcut == null && s.yag_kg != null)) {
      bilgi("Kayıt değişti. Yağ bilgisi üzerine yazılmadı.", "uyari");
      return;
    }
    const yag = yagOku(d.tus, s.kg);
    const hata = $("istasyon-hata");
    if (yag === null) {
      hata.textContent = yagSinirMetni(birimYazi(), s.kg);
      hata.classList.remove("gizli");
      haberVer("uyari");
      return;
    }
    const uyari = satirDaraBekliyorMu(s) ? null : yagUyarisi(s.kg, yag);
    if (uyari && !onaylandiMi(d.onay, "yag-" + s.id, String(yag))) {
      hata.textContent = uyari + " Doğruysa yeniden Onayla'ya bas.";
      hata.classList.remove("gizli");
      haberVer("uyari");
      return;
    }
    for (const is of dolumIslemleri(s, yag)) {
      b.islem(is.tur, s.id, is.yol, is.govde, (is.tur === "baslat" ? "Başlat" : "Yağ") + " · kod " + s.kod);
    }
    bilgi(siraAdi(s) + " — yağ yazıldı: " + sayiYaz(yag) + " " + birimYazi() + ".", "tamam");
  }

  // ---------------------------------------------------------------- kimlik kartları

  function buyukDugmeler(sayi, onEk, sec) {
    const kap = el("div", "istasyon-secimler");
    for (let i = 1; i <= sayi; i += 1) {
      kap.append(dugme(onEk + " " + i, "ana istasyon-buyuk", () => sec(i)));
    }
    return kap;
  }

  function havuzBaslik(s) {
    const kart = el("div", "istasyon-kart havuz-kimlik");
    const ilkAd = onbellekOku(s, "ad");
    const ilkPlaka = onbellekOku(s, "plaka");
    const ilkYer = onbellekOku(s, "yer");
    const isim = el("strong", "istasyon-ad", ilkAd || havuzYedekAd(s));
    const kapKilo = el("div", "havuz-kap-kilo", havuzKapKiloYazisi(s));
    const ayrinti = el("div", "havuz-ayrinti", [ilkPlaka, ilkYer].filter(Boolean).join(" · "));
    const no = el("small", "havuz-sira-no", ilkAd ? siraAdi(s) : "");
    kart.append(isim, kapKilo, ayrinti, no);
    if (!anahtarsizHavuz()) {
      Promise.all([
        alanCoz(s, "ad", true),
        alanCoz(s, "plaka", true),
        alanCoz(s, "yer", true),
      ]).then(([adS, plakaS, yerS]) => {
        const ad = adS.deger;
        metinGuncelle(isim, ad || havuzYedekAd(s));
        metinGuncelle(no, ad ? siraAdi(s) : "");
        metinGuncelle(ayrinti, [plakaS.deger, yerS.deger].filter(Boolean).join(" · "));
      });
    }
    return kart;
  }

  function kartBaslik(s) {
    if (havuzAcikMi()) {
      return havuzBaslik(s);
    }
    const k = el("div", "istasyon-kart");
    k.append(el("div", "istasyon-no", siraAdi(s)), el("div", "istasyon-kod", "Kod " + s.kod));
    const ad = el("div", "istasyon-ad");
    k.append(ad);
    // Ad yalnız bu cihazda fabrika anahtarı varsa çözülür; yoksa hiç gösterilmez.
    Promise.resolve(b.adOf(s)).then((x) => {
      ad.textContent = x || "";
    }).catch(() => {});
    return k;
  }

  function adEkle(btn, s, sonek = "") {
    const mevcut = onbellekOku(s, "ad");
    if (mevcut) {
      btn.textContent = mevcut + " · " + siraAdi(s) + sonek;
    }
    if (anahtarsizHavuz()) {
      return;
    }
    alanCoz(s, "ad", true).then(({ deger }) => {
      if (deger) {
        btn.textContent = deger + " · " + siraAdi(s) + sonek;
      }
    });
  }

  // ---------------------------------------------------------------- döküldü sorusu

  function dokulduSoruMetni(q, s, ad) {
    const ek = q.geriAl
      ? " döküldü işareti geri alınsın mı?"
      : q.baslat
        ? " malı tamamen döküldü mü?"
        : " malının hepsi döküldü mü?";
    const ozne = ad ? iyelikliAd(ad) : siraAdi(s);
    return ozne + ek;
  }

  async function isaretGonder(q, s) {
    if (q !== d.soru || d.adim !== "dokuldu" || q.kilit || baglantiYok() || Date.now() - q.soruldu < ONAY_KORUMA_MS) {
      return;
    }
    q.kilit = true;
    q.govde ??= {
      op_id: islemKimligi(),
      baslama: s.baslama,
      havuz_rev: s.havuz_rev,
      ...(q.geriAl ? { dokuldu_ms: s.dokuldu_ms } : {}),
    };
    cizEkran();
    const yol = "/api/yaghane/sira/" + s.id + "/dokuldu" + (q.geriAl ? "/geri" : "");
    const r = await b.havuzIsareti(yol, q.govde).catch(() => null);
    if (!r || !r.status || r.status >= 500 || (r.status === 200 && r.body?.id !== s.id)) {
      q.kilit = false;
      cizEkran();
      return;
    }
    if (r.status !== 200) {
      await b.yenile();
      bilgi(r.body?.mesaj || "İşaret kaydedilemedi.", "uyari");
      return;
    }
    await b.yenile();
    if (q.baslat && d.satir && d.adim === "dokuldu") {
      baslatGonder(q.goz);
    } else {
      okutmaya();
    }
  }

  function soruBaglantiGuncelle() {
    if (d.adim !== "dokuldu" || !d.soru || !d.soruDom) {
      return;
    }
    const yok = baglantiYok();
    if (d.soruDom.evet) {
      d.soruDom.evet.disabled = Boolean(d.soru.kilit || yok);
    }
    if (d.soruDom.agUyari) {
      d.soruDom.agUyari.classList.toggle("gizli", !yok);
    }
  }

  function soruCiz(ic) {
    const q = d.soru;
    d.soruDom = null;
    const s = q.liste.length === 1 ? q.liste[0] : null;
    if (!s) {
      ic.append(el("p", "istasyon-yonerge", "Hangi mal döküldü?"));
      for (const aday of q.liste) {
        const sec = dugme(havuzYedekAd(aday), "istasyon-buyuk", () => {
          q.liste = [aday];
          cizEkran();
        });
        adEkle(sec, aday);
        ic.append(sec);
      }
    } else {
      q.soruldu ??= Date.now();
      const ilkAd = onbellekOku(s, "ad");
      const soru = el("p", "istasyon-yonerge", dokulduSoruMetni(q, s, ilkAd));
      if (!anahtarsizHavuz()) {
        alanCoz(s, "ad", true).then(({ deger }) => {
          if (deger) {
            metinGuncelle(soru, dokulduSoruMetni(q, s, deger));
          }
        });
      }
      const yazi = q.kilit
        ? "Kaydediliyor…"
        : q.govde
          ? "Sonucu tekrar sor"
          : q.geriAl
            ? "Geri al"
            : "Evet, döküldü";
      const evet = dugme(yazi, "ana istasyon-buyuk", () => isaretGonder(q, s));
      evet.disabled = Boolean(q.kilit || baglantiYok());
      const agUyari = el("p", "istasyon-uyari havuz-soru-ag", "İnternet yok. Bağlantıyı bekleyin.");
      agUyari.classList.toggle("gizli", !baglantiYok());
      d.soruDom = { evet, agUyari };
      ic.append(havuzBaslik(s), soru, evet, agUyari);
    }
    if (!q.govde) {
      if (q.baslat) {
        ic.append(dugme("İşaretlemeden devam et", "istasyon-buyuk", () => {
          if (d.adim !== "dokuldu" || q.kilit || q.govde) {
            return;
          }
          baslatGonder(q.goz);
        }));
      }
      ic.append(dugme("Vazgeç", "istasyon-buyuk", okutmaya));
    }
  }

  // ---------------------------------------------------------------- havuz canlı liste (Commit 1)

  function havuzAnaCiz(ic) {
    const cevrimdisi = el("div", "havuz-cevrimdisi gizli", "İnternet yok · saklı liste gösteriliyor.");
    cevrimdisi.id = "havuz-cevrimdisi";
    cevrimdisi.setAttribute("role", "status");

    const simdiKap = el("section", "havuz-bolum");
    simdiKap.id = "simdi-havuzda";

    const siradakiKap = el("section", "havuz-bolum");
    siradakiKap.id = "havuz-siradaki";

    const bekleyenKap = el("section", "havuz-bolum");
    bekleyenKap.id = "havuz-bekleyenler";
    const bekleyenBaslik = el("h2", "havuz-bolum-baslik", "Bekleyenler · 0 kişi");
    bekleyenBaslik.id = "havuz-bekleyen-baslik";
    const bekleyenListe = el("div", "havuz-liste");
    bekleyenListe.id = "havuz-bekleyen-liste";
    bekleyenListe.setAttribute("role", "list");
    bekleyenKap.append(bekleyenBaslik, bekleyenListe);

    const geriKap = el("section", "havuz-dokuldu-geri gizli");
    geriKap.id = "dokuldu-geri";

    const okutAlt = el("div", "havuz-okut-alt");
    const okutDugme = dugme("Fiş okut ya da kod yaz", "havuz-okut-dugme", () => adimaGec("kod"));
    okutDugme.id = "havuz-okut-ac";
    okutAlt.append(okutDugme);

    ic.append(cevrimdisi, simdiKap, siradakiKap, bekleyenKap, geriKap, okutAlt);
    d.havuzPanel = {
      cevrimdisi,
      simdiKap,
      siradakiKap,
      bekleyenBaslik,
      bekleyenListe,
      geriKap,
      satirlar: new Map(),
      bosMesaj: null,
      simdiImza: "",
      simdiTekId: null,
      simdiSureEl: null,
      simdiIsaretBtn: null,
      siradakiImza: "",
      geriImza: "",
    };
    havuzAnaYenile();
  }

  function simdiHavuzdaGuncelle(panel, yok, simdi) {
    const liste = adaylar(aktifHavuzNo());
    const secili = liste.length === 1 ? liste[0] : liste.find((s) => s.id === d.secim) || null;
    const gozVar = Boolean(b.veri()?.goz);
    for (const s of liste) {
      satirAlanlariCoz(s, s === secili ? ["ad", "plaka", "yer"] : ["ad"], havuzAnaYenile, true);
    }
    const dk = secili ? Math.max(0, Math.floor((simdi - secili.baslama) / 60000)) : -1;
    const gozMetin = secili && (gozVar || secili.goz_dolum != null) ? " · " + (secili.goz_dolum || 0) + " göz doldu" : "";
    const yapiImza = JSON.stringify([
      liste.map((s) => [s.id, s.sira_no, s.kod, onbellekOku(s, "ad")]),
      secili
        ? [
            secili.id,
            secili.sira_no,
            secili.kod,
            secili.kap,
            secili.kasa,
            secili.kg,
            secili.brut_kg,
            secili.dara_kg,
            onbellekOku(secili, "ad"),
            onbellekOku(secili, "plaka"),
            onbellekOku(secili, "yer"),
          ]
        : null,
    ]);
    if (panel.simdiImza === yapiImza) {
      if (secili && panel.simdiSureEl) {
        metinGuncelle(panel.simdiSureEl, dk + " dk" + gozMetin);
      }
      if (panel.simdiIsaretBtn) {
        panel.simdiIsaretBtn.disabled = yok;
      }
      return liste.length > 0;
    }
    panel.simdiImza = yapiImza;
    panel.simdiSureEl = null;
    panel.simdiIsaretBtn = null;
    const kap = panel.simdiKap;
    kap.textContent = "";
    kap.append(el("h2", "havuz-bolum-baslik", "Şimdi havuzda"));
    if (!liste.length) {
      const bos = el("div", "havuz-bos-kart");
      bos.append(el("strong", "havuz-bos-baslik", "Havuz boş"), el("p", "havuz-bos-not", "Aşağıdan sıradakini alın"));
      kap.append(bos);
      return false;
    }
    if (liste.length > 1) {
      const secimler = el("div", "havuz-aday-sec");
      for (const s of liste) {
        const ad = onbellekOku(s, "ad");
        const etiket = ad ? ad + " · " + siraAdi(s) : havuzYedekAd(s);
        const sec = dugme(etiket, secili && secili.id === s.id ? "ana kucuk" : "kucuk", () => {
          d.secim = s.id;
          havuzAnaYenile();
        });
        sec.setAttribute("aria-pressed", secili && secili.id === s.id ? "true" : "false");
        secimler.append(sec);
      }
      kap.append(secimler);
    }
    if (secili) {
      const kart = havuzBaslik(secili);
      const sureEl = el("div", "havuz-sure-bilgi", dk + " dk" + gozMetin);
      const isaret = dugme("Mal tamamen döküldü", "ana istasyon-buyuk", () => {
        d.soru = { liste: [secili], geriAl: false };
        adimaGec("dokuldu");
      });
      isaret.disabled = yok;
      panel.simdiSureEl = sureEl;
      panel.simdiIsaretBtn = isaret;
      kart.append(sureEl, isaret);
      kap.append(kart);
    }
    return true;
  }

  function siradakiKartGuncelle(panel, hedef, secilenBaska, havuzDolu) {
    if (hedef) {
      satirAlanlariCoz(hedef.satir, ["ad", "plaka", "yer"], havuzAnaYenile, true);
    }
    const s = hedef ? hedef.satir : null;
    const imza = JSON.stringify([
      secilenBaska,
      havuzDolu,
      s
        ? [
            s.id,
            s.sira_no,
            s.kod,
            s.kap,
            s.kasa,
            s.kg,
            s.brut_kg,
            s.dara_kg,
            onbellekOku(s, "ad"),
            onbellekOku(s, "plaka"),
            onbellekOku(s, "yer"),
          ]
        : null,
    ]);
    if (panel.siradakiImza === imza) {
      return;
    }
    panel.siradakiImza = imza;
    const kap = panel.siradakiKap;
    kap.textContent = "";
    const ust = el("div", "havuz-bolum-ust");
    ust.append(el("h2", "havuz-bolum-baslik", secilenBaska ? "Seçilen" : "Sıradaki"));
    if (secilenBaska) {
      const don = dugme("Sıradakine dön", "havuz-don-dugme", () => {
        d.seciliBekleyenId = null;
        havuzAnaYenile();
      });
      don.id = "havuz-siradakine-don";
      ust.append(don);
    }
    kap.append(ust);
    if (!s) {
      const bos = el("div", "havuz-bos-kart");
      bos.append(el("strong", "havuz-bos-baslik", "Sırada kimse yok"));
      kap.append(bos);
      return;
    }
    const kart = havuzBaslik(s);
    kart.classList.add("havuz-siradaki-kart");
    const dugmeSinif = havuzDolu ? "istasyon-buyuk havuz-al-dugme havuz-ikincil" : "ana istasyon-buyuk havuz-al-dugme";
    const al = dugme("Havuza al", dugmeSinif, () => havuzaAlTikla(s.id));
    al.id = "havuz-al-dugme";
    kart.append(al);
    kap.append(kart);
  }

  function bekleyenSatirKur(s) {
    const btn = el("button", "havuz-satir");
    btn.type = "button";
    btn.setAttribute("role", "listitem");
    const noEl = el("span", "havuz-satir-no");
    const govde = el("span", "havuz-satir-govde");
    const adEl = el("span", "havuz-satir-ad");
    const altEl = el("span", "havuz-satir-alt");
    const ayrintiEl = el("span", "havuz-satir-ayrinti gizli");
    govde.append(adEl, altEl, ayrintiEl);
    const durumEl = el("span", "havuz-satir-durum gizli");
    btn.append(noEl, govde, durumEl);
    const kayit = { id: s.id, btn, noEl, adEl, altEl, ayrintiEl, durumEl, imza: "", gonderilecek: false };
    btn.addEventListener("click", () => {
      if (kayit.gonderilecek) {
        return;
      }
      const bekleyenler = havuzBekleyenler(b.veri()?.sira, b.liste());
      const ilk = bekleyenler.find((x) => !x.gonderilecek);
      d.seciliBekleyenId = ilk && ilk.satir.id === kayit.id ? null : kayit.id;
      havuzAnaYenile();
      if (d.havuzPanel && d.havuzPanel.siradakiKap && typeof d.havuzPanel.siradakiKap.scrollIntoView === "function") {
        d.havuzPanel.siradakiKap.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    });
    return kayit;
  }

  function bekleyenListeGuncelle(panel, bekleyenler, alinabilirSayi, secilenBaska) {
    metinGuncelle(panel.bekleyenBaslik, "Bekleyenler · " + alinabilirSayi + " kişi");
    const listeKap = panel.bekleyenListe;
    if (!bekleyenler.length) {
      for (const kayit of panel.satirlar.values()) {
        kayit.btn.remove();
      }
      panel.satirlar.clear();
      if (!panel.bosMesaj) {
        panel.bosMesaj = el("p", "havuz-liste-bos", "Sırada kimse yok");
        listeKap.append(panel.bosMesaj);
      }
      return;
    }
    if (panel.bosMesaj) {
      panel.bosMesaj.remove();
      panel.bosMesaj = null;
    }
    for (const oge of bekleyenler) {
      satirAlanlariCoz(oge.satir, ["ad"], havuzAnaYenile, true);
    }
    const cokluAdlar = ayniAdKumesi(bekleyenler, adGetirSenkron);
    const aktifIdler = new Set();
    for (let i = 0; i < bekleyenler.length; i += 1) {
      const { satir: s, gonderilecek } = bekleyenler[i];
      aktifIdler.add(s.id);
      const ad = onbellekOku(s, "ad");
      const ayniAdMi = Boolean(ad && cokluAdlar.has(normalAd(ad)));
      if (ayniAdMi) {
        satirAlanlariCoz(s, ["yer", "plaka"], havuzAnaYenile, true);
      }
      const yer = ayniAdMi ? onbellekOku(s, "yer") : "";
      const plaka = ayniAdMi ? onbellekOku(s, "plaka") : "";
      const ayrinti = ayniAdMi ? [yer, plaka].filter(Boolean).join(" · ") : "";
      const seciliMi = Boolean(secilenBaska && d.seciliBekleyenId === s.id);
      let kayit = panel.satirlar.get(s.id);
      if (!kayit) {
        kayit = bekleyenSatirKur(s);
        panel.satirlar.set(s.id, kayit);
      }
      kayit.gonderilecek = gonderilecek;
      const satirImza = JSON.stringify([
        s.sira_no || "–",
        s.kod || "····",
        ad || "",
        havuzKapKiloYazisi(s),
        ayrinti,
        gonderilecek,
        seciliMi,
      ]);
      if (kayit.imza !== satirImza) {
        kayit.imza = satirImza;
        metinGuncelle(kayit.noEl, String(s.sira_no || "–"));
        metinGuncelle(kayit.adEl, ad || havuzYedekAd(s));
        metinGuncelle(kayit.altEl, havuzKapKiloYazisi(s));
        metinGuncelle(kayit.ayrintiEl, ayrinti);
        kayit.ayrintiEl.classList.toggle("gizli", !ayrinti);
        metinGuncelle(kayit.durumEl, gonderilecek ? "gönderilecek" : "");
        kayit.durumEl.classList.toggle("gizli", !gonderilecek);
        kayit.btn.disabled = gonderilecek;
        kayit.btn.classList.toggle("havuz-satir-gonderilecek", gonderilecek);
        kayit.btn.classList.toggle("secili", seciliMi);
        if (seciliMi) {
          kayit.btn.setAttribute("aria-current", "true");
        } else if (typeof kayit.btn.removeAttribute === "function") {
          kayit.btn.removeAttribute("aria-current");
        } else {
          kayit.btn.setAttribute("aria-current", "false");
        }
      }
      const mevcut = listeKap.children[i];
      if (mevcut !== kayit.btn) {
        if (mevcut) {
          listeKap.insertBefore(kayit.btn, mevcut);
        } else {
          listeKap.append(kayit.btn);
        }
      }
    }
    for (const [id, kayit] of panel.satirlar) {
      if (!aktifIdler.has(id)) {
        kayit.btn.remove();
        panel.satirlar.delete(id);
      }
    }
  }

  function dokulduGeriGuncelle(panel, yok, simdi) {
    const geriListe = havuzGeriDokuldu(b.veri()?.sira, simdi);
    for (const s of geriListe) {
      satirAlanlariCoz(s, ["ad"], havuzAnaYenile, true);
    }
    const imza = JSON.stringify([
      yok,
      geriListe.map((s) => [s.id, s.sira_no, s.kod, s.dokuldu_ms, onbellekOku(s, "ad")]),
    ]);
    if (panel.geriImza === imza) {
      return;
    }
    panel.geriImza = imza;
    const kap = panel.geriKap;
    kap.textContent = "";
    kap.classList.toggle("gizli", !geriListe.length);
    if (!geriListe.length) {
      return;
    }
    kap.append(el("span", "havuz-geri-etiket", "Döküldü işaretleri:"));
    for (const s of geriListe) {
      const ad = onbellekOku(s, "ad");
      const metin = (ad ? ad + " · " + siraAdi(s) : havuzYedekAd(s)) + " · Geri al";
      const btn = dugme(metin, "kucuk havuz-geri-dugme", () => {
        d.soru = { liste: [s], geriAl: true };
        adimaGec("dokuldu");
      });
      btn.disabled = yok;
      kap.append(btn);
    }
  }

  function havuzAnaYenile() {
    if (!havuzAcikMi() || d.adim !== "okut" || !d.havuzPanel) {
      return;
    }
    cozumDurumuDenetle();
    const panel = d.havuzPanel;
    const yok = baglantiYok();
    const simdi = b.veri()?.simdi || Date.now();
    panel.cevrimdisi.classList.toggle("gizli", !yok);
    const havuzDolu = simdiHavuzdaGuncelle(panel, yok, simdi);
    const bekleyenler = havuzBekleyenler(b.veri()?.sira, b.liste());
    const alinabilir = bekleyenler.filter((x) => !x.gonderilecek);
    const ilk = alinabilir[0] || null;
    if (d.seciliBekleyenId !== null) {
      const varMi = alinabilir.some((x) => x.satir.id === d.seciliBekleyenId);
      if (!varMi || (ilk && ilk.satir.id === d.seciliBekleyenId)) {
        d.seciliBekleyenId = null;
      }
    }
    const secilenBaska = Boolean(d.seciliBekleyenId !== null && ilk && d.seciliBekleyenId !== ilk.satir.id);
    const hedef = secilenBaska ? alinabilir.find((x) => x.satir.id === d.seciliBekleyenId) || ilk : ilk;
    siradakiKartGuncelle(panel, hedef, secilenBaska, havuzDolu);
    bekleyenListeGuncelle(panel, bekleyenler, alinabilir.length, secilenBaska);
    dokulduGeriGuncelle(panel, yok, simdi);
  }

  // ---------------------------------------------------------------- okutma ve dolum adımları

  function okutCiz(ic, listeyeDon) {
    const ust = havuzAcikMi() ? "Havuza giren malın etiketini okut" : "Dolumdaki malın etiketini okut";
    ic.append(el("p", "istasyon-yonerge", ust));
    const kutu = okutmaKutusu({ etiket: "Etiket (QR) ya da 4 haneli kod", ipucu: "Kod", sayisal: true, okut });
    ic.append(kutu.kutu);
    d.kamera = kameraDugmesi(okut, (m) => bilgi(m, "uyari"));
    if (d.kamera) {
      ic.append(d.kamera.kap);
    }
    if (listeyeDon) {
      const don = dugme("Listeye dön", "istasyon-buyuk havuz-listeye-don", okutmaya);
      don.id = "havuz-listeye-don";
      ic.append(don);
    }
    setTimeout(() => kutu.odakla(), 0);
  }

  function tusCiz(ic) {
    const s = d.satir;
    ic.append(kartBaslik(s));
    const bidonYazi = bidonOzeti(s.bidon_adet, s.bidon_lt);
    if (bidonYazi) {
      ic.append(el("p", "istasyon-not", "Getirilen bidon: " + bidonYazi));
    }
    const a = ayar();
    const sezonRandiman = a && a.kabul ? a.kabul.sezon_randiman : null;
    const bidonUyari = bidonUyarisi({
      netKg: s.kg,
      bidonAdet: s.bidon_adet,
      bidonLt: s.bidon_lt,
      sezonRandiman,
      gercekYagLt: s.yag_kg,
      daraBekliyor: satirDaraBekliyorMu(s),
    });
    if (bidonUyari) {
      const u = el("p", "istasyon-bidon-uyari", bidonUyari.metin);
      u.setAttribute("role", "status");
      ic.append(u);
    }
    if (d.mevcut) {
      ic.append(el("p", "istasyon-not", "Yağı zaten yazılmış (" + sayiYaz(d.mevcut) + " " + birimYazi() + "). Düzeltebilirsin; SMS yeniden gitmez."));
    }
    const gosterge = el("div", "istasyon-gosterge", (d.tus || "0") + " " + birimYazi());
    gosterge.setAttribute("aria-live", "polite");
    ic.append(gosterge);
    const tuslar = el("div", "istasyon-tuslar");
    for (const t of TUSLAR) {
      const db = dugme(t, "istasyon-tus", () => {
        d.tus = tusEkle(d.tus, t);
        gosterge.textContent = (d.tus || "0") + " " + birimYazi();
        $("istasyon-hata").classList.add("gizli");
      });
      if (t === "⌫") {
        db.setAttribute("aria-label", "Sil");
      }
      tuslar.append(db);
    }
    ic.append(tuslar);
    const hata = el("div", "hata gizli");
    hata.id = "istasyon-hata";
    hata.setAttribute("role", "alert");
    ic.append(hata);
    const alt = el("div", "dugmeler istasyon-alt");
    alt.append(dugme("Vazgeç", "istasyon-buyuk", okutmaya), dugme("Onayla", "ana istasyon-buyuk", onayla));
    ic.append(alt);
  }

  function cizHavuzVeyaDolum(kap) {
    kap.textContent = "";
    d.havuzPanel = null;
    d.soruDom = null;
    const havuzModu = havuzAcikMi();
    if (kilitliRolBul() === "havuz" && !b.veri().cihaz.anahtarli) {
      kap.append(el("div", "havuz-davet", "İsimler için patrondan yeni davet isteyin."));
    }
    const ust = el("div", "istasyon-ust");
    ust.append(el("h1", "istasyon-baslik", havuzModu ? "Havuz istasyonu" : "Dolum istasyonu"));
    if (!kilitliRolBul()) {
      const sec = el("div", "istasyon-sec");
      seciciCiz(sec);
      ust.append(sec);
    } else if (kilitliRolBul() === "havuz" && b.veri()?.goz && !d.tabletCift) {
      const sec = el("nav", "usta-sec");
      seciciCiz(sec);
      ust.append(sec);
    }
    const ist = istasyonAyari();
    if (havuzModu && Number(ist.havuz_sayisi) > 1) {
      const tablet = havuzOku(b.depo, ist.havuz_sayisi);
      const yazi = tablet === HER_SEFER ? "her okutmada sorulur" : tablet ? "Havuz " + tablet : "seçilmedi";
      const satir = el("div", "istasyon-tablet-havuz", "Bu tablet: " + yazi + " ");
      if (d.adim !== "dokuldu") {
        satir.append(dugme("Değiştir", "kucuk", () => adimaGec("tablet_havuz")));
      }
      ust.append(satir);
    }
    kap.append(ust);
    if (!havuzModu && d.mod === "dolum") {
      const gelen = yagaGidenGoz(b.veri()?.goz, b.liste());
      if (gelen) {
        const serit = el("div", "istasyon-yag-serit", "Şu an yağı gelen: " + siraAdi(gelen.satir) + " · göz " + gelen.atama.goz_no);
        serit.id = "istasyon-yag-serit";
        serit.setAttribute("role", "status");
        kap.append(serit);
        Promise.resolve(b.adOf(gelen.satir))
          .then((coz) => {
            if (coz) {
              serit.textContent = "Şu an yağı gelen: " + coz + " · göz " + gelen.atama.goz_no;
            }
          })
          .catch(() => {});
      }
    }
    const ic = el("div", "istasyon-ic");
    kap.append(ic);
    if (havuzModu && Number(ist.havuz_sayisi) > 1 && havuzOku(b.depo, ist.havuz_sayisi) === null && d.adim === "okut") {
      d.adim = "tablet_havuz";
    }
    if (d.adim === "dokuldu") {
      soruCiz(ic);
      return;
    }
    if (d.adim === "tablet_havuz") {
      ic.append(el("p", "istasyon-yonerge", "Bu tablet hangi havuzda?"));
      ic.append(buyukDugmeler(Number(ist.havuz_sayisi), "Havuz", (i) => {
        havuzYaz(b.depo, i);
        okutmaya();
      }));
      ic.append(dugme("Her okutmada sor", "istasyon-buyuk", () => {
        havuzYaz(b.depo, HER_SEFER);
        okutmaya();
      }));
      return;
    }
    if (d.adim === "okut") {
      if (havuzModu) {
        havuzAnaCiz(ic);
      } else {
        okutCiz(ic, false);
      }
      return;
    }
    if (d.adim === "kod") {
      okutCiz(ic, true);
      return;
    }
    if (d.adim === "bilgi") {
      const k = el("div", "istasyon-bilgi " + (d.bilgi.tur === "tamam" ? "tamam" : "uyari"), d.bilgi.metin);
      k.setAttribute("role", d.bilgi.tur === "tamam" ? "status" : "alert");
      if (havuzModu && d.satir) {
        ic.append(havuzBaslik(d.satir));
      }
      ic.append(k, dugme("Tamam", "istasyon-buyuk", okutmaya));
      return;
    }
    if (d.adim === "onunde") {
      const uyari = el("p", "istasyon-uyari", d.onundeMetni);
      const s = d.satir;
      const onunde = d.onundeListe || [];
      if (!anahtarsizHavuz() && s && onunde.length) {
        Promise.all([alanCoz(s, "ad", true), alanCoz(onunde[0], "ad", true)]).then(() => {
          metinGuncelle(uyari, onundeUyarisi(s, onunde, adGetirSenkron));
        });
      }
      ic.append(kartBaslik(s), uyari);
      const alt = el("div", "dugmeler istasyon-alt");
      alt.append(dugme("Vazgeç", "istasyon-buyuk", okutmaya), dugme("Evet, başlat", "ana istasyon-buyuk", onundeOnayla));
      ic.append(alt);
      return;
    }
    if (d.adim === "havuz") {
      ic.append(kartBaslik(d.satir), el("p", "istasyon-yonerge", "Hangi havuz?"));
      ic.append(buyukDugmeler(Number(ist.havuz_sayisi), "Havuz", (i) => {
        if (d.adim !== "havuz") {
          return;
        }
        d.havuz = i;
        gozAdimi();
      }));
      ic.append(dugme("Vazgeç", "istasyon-buyuk", okutmaya));
      return;
    }
    if (d.adim === "goz") {
      ic.append(kartBaslik(d.satir), el("p", "istasyon-yonerge", "Hangi malaksör gözü?"));
      ic.append(buyukDugmeler(Number(ist.goz_sayisi), "Göz", (i) => {
        if (d.adim !== "goz") {
          return;
        }
        baslat(i);
      }));
      ic.append(dugme("Vazgeç", "istasyon-buyuk", okutmaya));
      return;
    }
    if (d.adim === "basladi") {
      const k = el("div", "istasyon-bilgi tamam");
      k.setAttribute("role", "status");
      if (isimliHavuz()) {
        ic.append(havuzBaslik(d.satir));
        k.append(el("div", "", b.veri()?.goz ? "Havuzda" : "İşleme alındı"));
      } else {
        if (havuzModu && d.satir) {
          ic.append(havuzBaslik(d.satir));
        }
        k.append(el("div", "istasyon-no", siraAdi(d.satir) + (b.veri()?.goz ? " · Havuzda" : " — işleme alındı")));
      }
      if (d.yer) {
        k.append(el("div", "istasyon-yer", d.yer));
      }
      ic.append(k);
      const alt = el("div", "dugmeler istasyon-alt");
      const geri = dugme("Geri al (" + d.geriKalan + ")", "istasyon-buyuk", geriAl);
      geri.id = "istasyon-geri";
      alt.append(geri, dugme("Sonraki", "ana istasyon-buyuk", okutmaya));
      ic.append(alt);
      return;
    }
    if (d.adim === "havuzsuz") {
      ic.append(kartBaslik(d.satir), el("p", "istasyon-uyari", "Bu mal havuza okutulmamış, yine de bitireyim mi?"));
      const alt = el("div", "dugmeler istasyon-alt");
      alt.append(dugme("Vazgeç", "istasyon-buyuk", okutmaya), dugme("Evet, devam", "ana istasyon-buyuk", () => adimaGec("tus")));
      ic.append(alt);
      return;
    }
    if (d.adim === "tus") {
      tusCiz(ic);
    }
  }

  function cizEkran() {
    const kap = $("istasyon");
    if (!kap) {
      return;
    }
    if (d.tabletCift) {
      if (!d.sutunlar) {
        kap.textContent = "";
        const sol = el("div", "istasyon-sol");
        sol.id = "istasyon-sol";
        const sag = el("div", "istasyon-sag usta");
        sag.id = "istasyon-sag";
        kap.append(sol, sag);
        d.sutunlar = { sol, sag };
        ustaAc(sag, b, () => haberVer("uyari"));
      }
      cizHavuzVeyaDolum(d.sutunlar.sol);
      return;
    }
    d.sutunlar = null;
    if (d.mod === "malaksor") {
      kap.textContent = "";
      d.havuzPanel = null;
      d.soruDom = null;
      if (kilitliRolBul() === "havuz" && !b.veri().cihaz.anahtarli) {
        kap.append(el("div", "havuz-davet", "İsimler için patrondan yeni davet isteyin."));
      }
      const sec = el("nav", "usta-sec");
      seciciCiz(sec);
      kap.append(sec);
      ustaAc(kap, b, () => haberVer("uyari"));
      return;
    }
    cizHavuzVeyaDolum(kap);
  }

  /**
   * Seçici (#istasyon-sec, başlığın altında) ve tam ekran istasyon (#istasyon, body'de) yalnız akış ilk kez açık
   * görülünce oluşturulur; havuzcu.html değişmez, ayar kapalıyken DOM bugünküyle aynıdır.
   */
  function ogeleriKur() {
    const kilitli = Boolean(kilitliRolBul());
    if ($("istasyon") && (kilitli || $("istasyon-sec"))) {
      return true;
    }
    const ust = document.querySelector("main .ust");
    if (!ust) {
      return false;
    }
    if (!kilitli && !$("istasyon-sec")) {
      const sec = el("div", "istasyon-sec gizli");
      sec.id = "istasyon-sec";
      sec.setAttribute("role", "group");
      sec.setAttribute("aria-label", "Bu tabletin istasyonu");
      ust.after(sec);
    }
    if (!$("istasyon")) {
      const ekran = el("section", "istasyon gizli");
      ekran.id = "istasyon";
      ekran.setAttribute("aria-live", "polite");
      document.body.append(ekran);
    }
    return true;
  }

  /** Ayara ve cihaz seçimine göre seçiciyi ve modu kurar. Ayar kapalıyken hiçbir şey görünmez (bugünkü ekran). */
  function ciz() {
    if (yagciIstasyonAcikMi(b.veri())) {
      ustaKapat();
      tarayiciBagla(false);
      boyutDinleyiciBagla(false);
      d.tabletCift = false;
      d.sutunlar = null;
      const ekran = $("istasyon");
      if (ekran) {
        ekran.classList.add("gizli");
        ekran.textContent = "";
      }
      document.body.classList.remove("istasyon-acik");
      if (d.aktif) {
        d.aktif = null;
        zamanlayiciSil();
        if (d.kamera) {
          d.kamera.kapat();
          d.kamera = null;
        }
        uyanik.birak();
      }
      return;
    }
    const kilitliRol = kilitliRolBul();
    const goz = b.veri()?.goz;
    const acik = Boolean(kilitliRol || goz) || istasyonAcikMi(ayar());
    if (!acik && !$("istasyon")) {
      return;
    }
    if (!ogeleriKur()) {
      return;
    }
    const seciciKap = $("istasyon-sec");
    const ekran = $("istasyon");
    const mod = istasyonOku(b.depo, ayar(), goz, kilitliRol);
    const istasyonModu = acik && mod !== "liste";
    const genis = ekranGenisligi();
    const cift = istasyonModu && tabletCiftSutunMu(genis, b.veri(), mod, kilitliRol);
    const daralmaKoru = Boolean(d.tabletCift && !cift && d.adim !== "okut" && mod === "malaksor");
    const efektifMod = daralmaKoru ? "havuz" : mod;
    const havuzGenis = Boolean(istasyonModu && !cift && efektifMod === "havuz" && tabletGenisMi(genis));
    ekran.classList.toggle("tablet-cift", cift);
    ekran.classList.toggle("havuz-genis", havuzGenis);
    ekran.classList.toggle("usta", !cift && efektifMod === "malaksor");
    if (!cift && efektifMod !== "malaksor") {
      ustaKapat({ durumuKoru: Boolean(d.tabletCift && goz && efektifMod === "havuz") });
    }
    const anahtarli = b.veri()?.cihaz?.anahtarli;
    const degisti = d.goz !== Boolean(goz) || d.rol !== kilitliRol || d.anahtarli !== anahtarli;
    d.anahtarli = anahtarli;
    d.rol = kilitliRol;
    d.goz = Boolean(goz);
    if (kilitliRol && seciciKap) {
      seciciKap.remove();
    } else if (seciciKap) {
      seciciKap.classList.toggle("gizli", !acik);
      if (acik) {
        d.mod = efektifMod;
        seciciCiz(seciciKap);
      } else {
        seciciKap.textContent = "";
      }
    }
    const akis = Boolean(goz) && (cift || efektifMod === "havuz");
    ekran.classList.toggle("goz-akis", akis);
    if (akis && d.adim === "goz") {
      okutmaya();
    }
    ekran.classList.toggle("gizli", !istasyonModu);
    document.body.classList.toggle("istasyon-acik", istasyonModu);
    if (!istasyonModu) {
      ustaKapat();
      tarayiciBagla(false);
      boyutDinleyiciBagla(false);
      d.tabletCift = false;
      d.sutunlar = null;
      if (d.aktif) {
        d.aktif = null;
        d.havuzPanel = null;
        d.soruDom = null;
        zamanlayiciSil();
        if (d.kamera) {
          d.kamera.kapat();
          d.kamera = null;
        }
        ekran.textContent = "";
        uyanik.birak();
      }
      return;
    }
    boyutDinleyiciBagla(true);
    tarayiciBagla(cift || efektifMod === "havuz");
    const hedefAktif = cift ? "tablet" : efektifMod;
    const yalnizBoyutDegisti = Boolean(
      d.aktif &&
      !degisti &&
      cift !== d.tabletCift &&
      d.aktif !== "dolum" &&
      efektifMod !== "dolum"
    );
    if (yalnizBoyutDegisti) {
      d.tabletCift = cift;
      d.sutunlar = null;
      d.mod = efektifMod;
      d.aktif = hedefAktif;
      cizEkran();
      return;
    }
    if (cift && d.tabletCift && !degisti) {
      d.mod = efektifMod;
      void gozPanelVerisi(b.veri());
      if (d.adim === "dokuldu") {
        soruBaglantiGuncelle();
      } else if (d.adim === "okut") {
        havuzAnaYenile();
      }
      return;
    }
    if (!cift && !d.tabletCift && d.aktif === hedefAktif && !degisti) {
      if (efektifMod === "malaksor") {
        void gozPanelVerisi(b.veri());
      } else if (efektifMod === "havuz" && d.adim === "dokuldu") {
        soruBaglantiGuncelle();
      } else if (efektifMod === "havuz" && d.adim === "okut") {
        havuzAnaYenile();
      }
      return;
    }
    d.tabletCift = cift;
    d.sutunlar = null;
    d.aktif = hedefAktif;
    d.mod = efektifMod;
    uyanik.ac();
    okutmaya();
  }

  return { ciz };
}

export async function islemAsamasi(satir, yenile) {
  let veri;
  try {
    veri = await yenile?.();
  } catch {
    return "zaten işlemde";
  }
  const yeni = veri?.sira?.find((s) => s.id === satir.id && s.durum === "isleniyor");
  if (!veri?.goz || !["havuzda", "malaksorde"].includes(yeni?.asama)) {
    return "zaten işlemde";
  }
  return "zaten " + asama(yeni).toLocaleLowerCase("tr");
}
