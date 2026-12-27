// Yeni ofis paneli (T1): solda sabit menü, sayfalara bölünmüş içerik. İsteğe bağlıdır; varsayılan eski görünümdür.
// Bu dosya ofis.js'in mantığına dokunmaz: ofis.html'deki MEVCUT bölümleri (aynı id'lerle) sayfa kaplarına taşır,
// menüyü ve hash yönlendirmesini kurar. Eski görünümde yalnız Kullanım kartındaki görünüm düğmesini bağlar.
// Rozetler ofis.js'in zaten çektiği /api/yaghane/gun cevabından gelir (panelVerisi); ek istek yok.
// T2: açılış sayfası Gösterge paneli (#ozet); çizimi gosterge.js yapar (haftalık grafik isteği de orada).
import { kirliAyarVarMi } from "./ortak.js";
import { sabahKabi, gostergeGorunur, gostergeKabi, gostergeVerisi, gostergeYardimi } from "./gosterge.js";
import { gozAyarKabi, gozBaslatSonrasi, gozSecimi, gozPanelGorunur, gozPanelKabi, gozPanelVerisi, gozPanelYardimi } from "./gozPanel.js";
import { cariOnbellekTemizle, cariV6Hareketleri, kasaAyarKabi, kasaBorcluSayisi, kasaKabi, kasaSayfa, kasaVerisi, kasaYardimi, siraKoyleri, ureticiListesiAl } from "./kasa.js";
import { eskiMusteriOneriOzeti } from "./cari.js";
import { cevrimdisiSayfaNotu } from "./cevrimdisiEkran.js";
import { gunSonuAcikMi, kasaDefteriKabi, kasaDefteriSayfa, kasaDefteriVerisi, kasaDefteriYardimi, kasaGostergeKabi, kasaAdlariYenile, kasaOnbellekTemizle, kasaUstDugmeleri } from "./kasaDefteri.js";
import { bakimAyarKabi, bakimKabi, bakimSayfa, bakimUyariSayisi, bakimVerisi, bakimYardimi } from "./bakim.js";
import { stokAyarKabi, stokGorunur, stokGostergeKabi, stokKabi, stokOnbellekTemizle, stokSayfa, stokUyariSayilari, stokVerisi, stokYardimi } from "./stok.js";
import { raporPanelKabi, raporPanelSayfa, raporPanelVerisi, raporPanelYardimi } from "./raporPanel.js";
import { grupRozeti, GORUNUM_ANAHTARI, MENU, SIRA_SAYFASI, VARSAYILAN_SAYFA, anaSayfa, gorunurOgeler, teslimBosMetni, kisayolEylemi, menuGruplari, ogeAdi, rozetSayilari, sayfaBasligi, baslikOdaklanir, menuFormuKapatir, sayfaCoz, sayfaDegisinceAramaTemizlenirMi, yeniAcHedefSayfa } from "./panel-menu.js";
import { sahaAnahtariDugmesi, sahaGorunur, sahaKabi, sahaKullanimKartiBagla, sahaModuAcikMi, sahaOneriSeridi, sahaParaBeklet, sahaParaKabi, sahaRozetKabi, sahaVerisi } from "./saha.js";
import { kantarAyarKabi, kantarKaydinaGit, kantarPlakasi, kantarSayfa, kantarSayfaKabi, kantarUreticilerYenilendi } from "./kantarPanel.js";
// YD19.5 (1): üst aramanın sonuç listesi (sayfa değişmez; eldeki /gun listesinden, yeni istek yok).
import { ARAMA_SONUC_YOK, aramaDugmesi, aramaKabulMu, aramaFazlaMetni, aramaListesiAcilirMi, aramaSatirEki, aramaSatirKimligi, aramaSeciliKoruma, aramaSecimKaydir, aramaSonuclari, aramaYenilemedeAcilirMi } from "./aramaHesap.js";
import { kabulAyarKabi } from "./kabulPanel.js";
import { aracAyarKabi } from "./aracPanel.js";
import { dolumAyarKabi } from "./dolumAyar.js";
import { personelAyarKabi } from "./personelPanel.js";
import { izPanelKabi, izPanelSayfa, izPanelVerisi, izPanelYardimi } from "./izPanel.js";
import { yetkiKisitliMi } from "./yetki.js";
import { smsAyarKabi, smsVerisi, smsYardimi } from "./sms.js";
// YD5: v6 düzeni (yalnız yeni görünüm; kur() içinden bağlanır).
import { v6Kur, v6Sayfa, v6Verisi } from "./v6Kabuk.js";
import { v6SuzgecSifirla } from "./v6Gunluk.js";
// YD9.1-D1: destek oturumunda yasak sayfalar menüde yok, adresle de açılmaz.
import { destekModu, destekYasakMesaji } from "./destekGorunum.js";
// YD12.1 (S7) + YD18.2: kantar cihazında menü ve ofis düğmeleri DOM'a hiç eklenmez; destek oturumunda kilit uygulanmaz.
import { cihazDomKilitle, etkinCihazRolu, kilitliCihazRoluOku } from "./cihazEkran.js";
// YD18 (D1): Sol menü altında sabit "Yardım ve destek" düğmesi ve çekmece paneli.
import { yardimDugmesiOlustur, yardimVerisi } from "./yardimPanel.js";

const SAAT_MS = 15000;
const panel = { kuruldu: false, kantarYeniKuruldu: false, cihazBekliyor: false, bekleyenYardim: null, arayuz: null, sayfa: null, kimlik: null, veri: null, anahtarDurumu: null, menuIzi: "", kaplar: new Map(), ozelUst: false, kapat: null, cihazRol: null, kantarKilitli: false };

function $(id) {
  return document.getElementById(id);
}

function yeni(etiket, sinif, metin) {
  const e = document.createElement(etiket);
  if (sinif) {
    e.className = sinif;
  }
  if (metin !== undefined && metin !== null) {
    e.textContent = String(metin);
  }
  return e;
}

function yeniGorunumMu() {
  return document.documentElement.classList.contains("yeni-panel");
}

// ---------------------------------------------------------------- görünüm düğmesi (her iki görünümde)

function gorunumDugmesiBagla() {
  const b = $("gorunum-dugme");
  if (!b) {
    return;
  }
  const acik = yeniGorunumMu();
  b.setAttribute("aria-pressed", acik ? "true" : "false");
  b.textContent = acik ? "Yeni panel görünümü (deneme): açık" : "Yeni panel görünümü (deneme): kapalı";
  b.addEventListener("click", () => {
    const deger = acik ? "eski" : "yeni";
    try {
      window.localStorage.setItem(GORUNUM_ANAHTARI, deger);
    } catch {
      // depolama kapalı: adresle seçilir
    }
    const adres = new URL(window.location.href);
    adres.searchParams.set("gorunum", deger);
    adres.hash = deger === "yeni" ? "#kullanim" : "";
    window.location.replace(adres.toString());
  });
}

// ---------------------------------------------------------------- iskelet

function markaKur(p) {
  const marka = yeni("div", "panel-marka");
  const isaret = yeni("span", "isaret", "Z");
  isaret.setAttribute("aria-hidden", "true");
  const yazi = yeni("div", "panel-marka-yazi");
  yazi.append(yeni("strong", null, "Zeytin Defteri"));
  // Fabrika adı ofis.js'in yazdığı #fabrika başlığıdır (taşınır, id aynı kalır).
  yazi.append(p.fabrika);
  marka.append(isaret, yazi);
  return marka;
}

function kullaniciKur(p) {
  const kutu = yeni("div", "panel-kullanici");
  const harf = yeni("span", "panel-avatar", "–");
  harf.id = "panel-avatar";
  harf.setAttribute("aria-hidden", "true");
  const ad = yeni("div", "panel-kullanici-ad");
  const isim = yeni("strong", null, "");
  isim.id = "panel-kullanici-adi";
  const rol = yeni("span", null, "Ofis");
  rol.id = "panel-kullanici-rol";
  ad.append(isim, rol);
  kutu.append(harf, ad, p.cikis);
  return kutu;
}

function yanMenuKur(p) {
  const yan = yeni("aside", "panel-yan");
  yan.id = "panel-yan";
  const durum = yeni("p", "panel-sira-durum", "Yükleniyor…");
  durum.id = "panel-sira-durum";
  const nav = yeni("nav", "panel-nav");
  nav.setAttribute("aria-label", "Ana menü");
  nav.id = "panel-nav";
  yan.append(markaKur(p), durum, nav, kullaniciKur(p), yardimDugmesiOlustur());
  return yan;
}

function telefonCubukKur() {
  const cubuk = yeni("div", "panel-telefon-cubuk");
  const isaret = yeni("span", "isaret", "Z");
  isaret.setAttribute("aria-hidden", "true");
  const baslik = yeni("span", "panel-telefon-baslik", sayfaBasligi(VARSAYILAN_SAYFA));
  baslik.id = "panel-telefon-baslik";
  const dugme = yeni("button", "panel-menu-dugme", "☰ Menü");
  dugme.type = "button";
  dugme.id = "panel-menu-dugme";
  dugme.setAttribute("aria-controls", "panel-yan");
  dugme.setAttribute("aria-expanded", "false");
  dugme.addEventListener("click", () => menuAcKapat(!document.body.classList.contains("panel-menu-acik")));
  cubuk.append(isaret, baslik, dugme);
  return cubuk;
}

function ustKur(p) {
  const ust = yeni("header", "panel-ust");
  const sol = yeni("div", "panel-ust-sol");
  const tarih = yeni("p", "panel-tarih");
  tarih.id = "panel-tarih";
  const baslik = yeni("h2", "panel-baslik", sayfaBasligi(VARSAYILAN_SAYFA));
  baslik.id = "panel-baslik";
  baslik.tabIndex = -1;
  sol.append(tarih, baslik);
  const araclar = yeni("div", "panel-araclar");
  araclar.id = "panel-araclar";
  const islemlerBtn = yeni("button", "patron-islemler-dugme", "İşlemler ▾");
  islemlerBtn.type = "button";
  islemlerBtn.id = "patron-islemler-ac";
  islemlerBtn.setAttribute("aria-expanded", "false");
  islemlerBtn.setAttribute("aria-controls", "panel-araclar");
  islemlerBtn.addEventListener("click", () => {
    const acik = !ust.classList.contains("patron-islemler-acik");
    ust.classList.toggle("patron-islemler-acik", acik);
    islemlerBtn.setAttribute("aria-expanded", String(acik));
    islemlerBtn.textContent = acik ? "İşlemler ▴" : "İşlemler ▾";
  });
  // Arama, Duraklat ve + Yeni müşteri: mevcut öğeler (aynı id'ler) üst şeride taşınır. T4a: kasa açıkken
  // "− Masraf gir" ve "₺ Tahsilat al" kısayolları (kapalıyken gizli; kasaDefteri.js).
  const sahaRozet = sahaRozetKabi();
  if (sahaRozet) {
    araclar.append(sahaRozet);
  }
  araclar.append(sahaAnahtariDugmesi("saha-ust-dugme"));
  araclar.append(p.araKutu, p.duraklaYer, kasaUstDugmeleri(), p.yeniAc);
  ust.append(sol, islemlerBtn, araclar);
  return ust;
}

function sayfaKabi(id, ...parcalar) {
  const kap = yeni("section", "panel-sayfa");
  kap.dataset.sayfa = id;
  kap.setAttribute("aria-labelledby", "panel-baslik");
  kap.hidden = true;
  for (const p of parcalar) {
    if (p) {
      kap.append(p);
    }
  }
  panel.kaplar.set(id, kap);
  return kap;
}

/** Eski başlıklar (Kayıtlar, Ayarlar), eski üst bölüm ve boşalan kaplar görünmez bir kaba alınır (DOM'dan silinmez). */
function artikKabi(parcalar) {
  const artik = yeni("div", "panel-artik");
  artik.hidden = true;
  artik.setAttribute("aria-hidden", "true");
  for (const p of parcalar) {
    if (p) {
      artik.append(p);
    }
  }
  return artik;
}

/** Bölümün hemen önündeki eski h2 başlığı (yoksa null). */
function oncekiBaslik(bolum) {
  const once = bolum ? bolum.previousElementSibling : null;
  return once && once.tagName === "H2" ? once : null;
}

/**
 * Taşınacak mevcut parçalar, DOM'a dokunmadan ÖNCE toplanır (taşınan öğe belgeden ayrıyken getElementById bulamaz).
 * Hepsi ofis.html'de var olan öğelerdir; id'leri ve sınıfları değişmez.
 */
function parcalariTopla(main) {
  const raporKart = $("rapor-tablo").closest("section");
  // Ayarlar kabı: ayar formunun bulunduğu .ayarlar (Yeni müşteri formunun içinde de .ayarlar sınıfı var).
  const ayarlarKabi = $("ayar-form").parentElement;
  const tv = main.querySelector('a[href="/yaghane/tv.html"]');
  return {
    fabrika: $("fabrika"),
    cikis: $("cikis"),
    araKutu: main.querySelector(".ara-kutu"),
    duraklaYer: $("durakla-yer"),
    yeniAc: $("yeni-ac"),
    tvAdres: tv ? tv.getAttribute("href") : "/yaghane/tv.html",
    mesajlar: $("mesajlar"),
    uyarilar: [$("anahtar-uyari"), $("durakla-bant"), $("baglanti-bant"), $("takili-uyari")],
    ortak: [$("ara-sonuc"), $("yeni-form"), $("qr-panel")],
    sira: [main.querySelector(".sira-baslik"), $("tablo").closest(".tablo-kutu"), main.querySelector(".ofis-ust.alti")],
    bitenler: $("bitenler"),
    raporKart,
    ayarForm: $("ayar-form"),
    anahtarKart: $("anahtar-kart"),
    kullaniciKart: $("kullanici-kart"),
    kullanim: $("isabet").closest("section"),
    eski: [main.querySelector(".ust"), oncekiBaslik(raporKart), oncekiBaslik(ayarlarKabi), ayarlarKabi],
  };
}

function sayfalariKur(main, p) {
  const teslimBos = yeni("p", "panel-bos gizli", teslimBosMetni(null));
  teslimBos.id = "panel-teslim-bos";
  const uyarilar = yeni("div", "panel-uyarilar");
  const sahaOneri = sahaOneriSeridi();
  if (sahaOneri) {
    uyarilar.append(sahaOneri);
  }
  const sahaPara = sahaParaKabi();
  if (sahaPara) {
    uyarilar.append(sahaPara);
  }
  uyarilar.append(...p.uyarilar.filter(Boolean));
  // Yeni müşteri formu ve QR paneli her sayfanın üstünde açılabilir (üst bölüm).
  const ortak = yeni("div", "panel-ortak");
  ortak.append(...p.ortak);
  const kaplar = [
    sayfaKabi("ozet", sabahKabi(), gostergeKabi(), kasaGostergeKabi()),
    sayfaKabi("sira", ...p.sira),
    sayfaKabi("bitenler", teslimBos, p.bitenler),
    sayfaKabi("kayitlar", p.raporKart),
    sayfaKabi("rapor", raporPanelKabi()),
    sayfaKabi("ayarlar", p.ayarForm, kasaAyarKabi()),
    sayfaKabi("anahtar", p.anahtarKart),
    sayfaKabi("kullanicilar", p.kullaniciKart),
    sayfaKabi("kullanim", p.kullanim),
    // T3a: kasa ve cari sayfaları (yalnız kasa_acik iken menüde; çizimi kasa.js'te).
    sayfaKabi("teslim-et", kasaKabi("teslim-et")),
    sayfaKabi("ureticiler", kasaKabi("ureticiler")),
    sayfaKabi("cari", kasaKabi("cari")),
    sayfaKabi("uretici", kasaKabi("uretici")),
    // T4a: kasa defteri sayfaları (yalnız kasa_acik ve goc-kasa varken menüde; çizimi kasaDefteri.js'te).
    sayfaKabi("kasa", kasaDefteriKabi("kasa")),
    sayfaKabi("masraflar", kasaDefteriKabi("masraflar")),
    sayfaKabi("gunsonu", kasaDefteriKabi("gunsonu")),
    // T8: Kantar sayfası (yalnız kantar_acik=1 iken menüde).
    sayfaKabi("kantar", kantarSayfaKabi()),
    sayfaKabi("bakim", bakimKabi()),
    sayfaKabi("depo", stokKabi("depo")),
    sayfaKabi("ambalaj", stokKabi("ambalaj")),
    sayfaKabi("pirina", stokKabi("pirina")),
    sayfaKabi("iz", izPanelKabi()),
  ];
  panel.kaplar.get("ayarlar").append(dolumAyarKabi());
  panel.kaplar.get("ayarlar").append(kantarAyarKabi());
  panel.kaplar.get("ayarlar").append(kabulAyarKabi());
  panel.kaplar.get("ayarlar").append(aracAyarKabi());
  panel.kaplar.get("ayarlar").append(personelAyarKabi());
  panel.kaplar.get("ayarlar").append(bakimAyarKabi());
  panel.kaplar.get("ayarlar").append(stokAyarKabi());
  panel.kaplar.get("ozet").querySelector("#ozet-sabah").after(gozPanelKabi());
  panel.kaplar.get("ozet").append(stokGostergeKabi());
  // Teslim bekleyenler aynı Bitenler bölümünü süzerek gösterir (tek tablo; ofis.js aynı kalır).
  panel.kaplar.set("teslim", panel.kaplar.get("bitenler"));
  const sahaKap = sahaKabi();
  if (sahaKap) {
    panel.kaplar.get("ozet").prepend(sahaKap);
  }
  sahaKullanimKartiBagla(p.kullanim);
  panel.kaplar.get("ayarlar").append(smsAyarKabi());
  panel.kaplar.get("ayarlar").append(gozAyarKabi());
  const ust = ustKur(p);
  const artik = artikKabi(p.eski);
  main.prepend(...[p.mesajlar, ust, uyarilar, ortak].filter(Boolean));
  main.append(...kaplar, artik);
}

/** YD12.1 (S7): Kantar cihazı açılışta tanındıysa sol menü, üst ofis düğmeleri ve ofis sayfaları DOM'a hiç eklenmez. */
function kantarKabuguKur(main) {
  panel.kantarYeniKuruldu = true;
  cihazDomKilitle("kantar", document);
  const kap = sayfaKabi("kantar", kantarSayfaKabi());
  kap.hidden = false;
  main.append(kap);
  panel.kantarKilitli = true;
  panel.cihazRol = "kantar";
  panel.kuruldu = true;
  panel.sayfa = "kantar";
  document.documentElement.dataset.sayfa = "kantar";
  kantarSayfa("kantar");
  document.documentElement.classList.add("panel-hazir");
}

/** YD12.1 (S7): Kantar rolü /gun cevabında sonradan öğrenilirse kurulmuş tüm menü ve ofis öğelerini DOM'dan söker. */
function panelCihazKilitle() {
  panel.cihazRol = "kantar";
  document.documentElement.classList.remove("saha-modu");
  if (panel.kantarKilitli) {
    cihazDomKilitle("kantar", document);
    return;
  }
  panel.kantarKilitli = true;
  let kantarKap = panel.kaplar.get("kantar");
  const main = document.querySelector("main.genis");
  if (!kantarKap && main) {
    kantarKap = sayfaKabi("kantar", kantarSayfaKabi());
    main.append(kantarKap);
  }
  if (kantarKap) {
    kantarKap.hidden = false;
  }
  cihazDomKilitle("kantar", document);
  panel.kaplar.clear();
  if (kantarKap) {
    panel.kaplar.set("kantar", kantarKap);
  }
  panel.sayfa = "kantar";
  document.documentElement.dataset.sayfa = "kantar";
  kantarSayfa("kantar");
}

function tamKabuguKur(main) {
  const p = parcalariTopla(main);
  const kabuk = yeni("div", "panel-kabuk");
  kabuk.id = "panel-kabuk";
  const icerik = yeni("div", "panel-icerik");
  panel.tvAdres = p.tvAdres;
  const yan = yanMenuKur(p);
  sayfalariKur(main, p);
  document.body.insertBefore(kabuk, main);
  icerik.append(main);
  kabuk.append(telefonCubukKur(), yan, icerik);
  panel.kuruldu = true;
  panel.kantarKilitli = false;
  v6Kur(panel.kaplar);
  menuCiz();
  saatCiz();
  window.setInterval(saatCiz, SAAT_MS);
  window.addEventListener("hashchange", () => yonlendir(true));
  document.addEventListener("keydown", kisayol);
  aramaListesiKur();
  // YD17.1 (K4): Sağ üst "+ Yeni müşteri" düğmesi her sayfada menüdeki "Yeni müşteri" ile aynı formu açar.
  const araclar = document.querySelector(".panel-araclar");
  if (araclar) {
    araclar.addEventListener("click", (olay) => {
      const hedef = olay.target && olay.target.closest ? olay.target.closest("#yeni-ac") : null;
      if (!hedef || panel.kantarKilitli) {
        return;
      }
      // YD17.1 (E2): Büyük düğmeli ekranda form yerinde açılır (kâtip Canlı sıraya atılmaz); bkz. yeniAcHedefSayfa.
      const hedefSayfa = yeniAcHedefSayfa(panel.sayfa, document.documentElement.classList.contains("saha-modu"));
      if (hedefSayfa) {
        history.pushState(null, "", "#" + hedefSayfa);
        sayfaGoster(hedefSayfa, false);
      }
      menuAcKapat(false);
      window.scrollTo(0, 0);
    }, true);
  }
  yonlendir(false);
  document.documentElement.classList.add("panel-hazir");
}

function kur() {
  const main = document.querySelector("main.genis");
  if (!main || !$("tablo")) {
    return;
  }
  // YD18.2: Kayıtlı kilitli cihazda /gun yanıtı gelmeden önce DOM erken silinmez ve tam kabuk açılmaz;
  // sunucu 200 ile destek: true dönerse tam kabuk, cihaz kilidi dönerse kantar kabuğu kurulur.
  if (kilitliCihazRoluOku()) {
    panel.cihazBekliyor = true;
    return;
  }
  tamKabuguKur(main);
}

/**
 * YD18.2: Kantar kabuğu /gun cevabından sonra kurulduysa bir kez true döner. ofis.js kantarVerisi'nden sonra kantar
 * sayfasını ayarlarla (kantar_acik → "1. Tartım" kartı) yeniden çizer; ilk çizim ayarlar gelmeden yapılmıştı.
 */
export function panelKantarYeniKurulduMu() {
  const sonuc = panel.kantarYeniKuruldu;
  panel.kantarYeniKuruldu = false;
  return sonuc;
}

/** YD18.2: Destek oturumu kapandığında veya 401/304 süre dolumunda kantar kilidini anında geri uygular. */
export function panelCihazKilidiniUygula() {
  const bekliyordu = panel.cihazBekliyor;
  panel.cihazBekliyor = false;
  if (!yeniGorunumMu() && !panel.kuruldu) {
    return;
  }
  // Kabuk hiç kurulmadıysa (ör. /gun'a ulaşılamadı) açılıştaki gibi yalnız kantar kabuğu kurulur.
  if (bekliyordu && !panel.kuruldu) {
    const main = document.querySelector("main.genis");
    if (main) {
      kantarKabuguKur(main);
      if (panel.bekleyenYardim) {
        panel.arayuz = tamYardimBagla(panel.bekleyenYardim);
        panel.bekleyenYardim = null;
      }
    }
    return;
  }
  panelCihazKilitle();
  document.documentElement.classList.add("panel-hazir");
}

// ---------------------------------------------------------------- menü

function rozetYaz(span, sayi) {
  span.textContent = String(sayi);
  span.classList.toggle("gizli", !sayi);
}

function ogeCiz(o, ayar) {
  const a = yeni("a", "panel-oge");
  a.dataset.oge = o.id;
  const ad = yeni("span", "panel-oge-ad", ogeAdi(o, ayar));
  a.append(ad);
  if (o.dis) {
    a.href = panel.tvAdres || o.dis;
    a.target = "_blank";
    a.rel = "noopener";
  } else {
    a.href = "#" + o.id;
  }
  if (o.kisayol) {
    const k = yeni("span", "panel-kisayol", o.kisayol);
    k.setAttribute("aria-hidden", "true");
    a.setAttribute("aria-keyshortcuts", o.kisayol);
    a.append(k);
  }
  if (o.rozet) {
    const r = yeni("span", "panel-rozet" + (o.rozetRenk === "sari" ? " sari" : ""));
    r.dataset.rozet = o.rozet;
    rozetYaz(r, 0);
    a.append(r);
  }
  if (o.nokta) {
    const n = yeni("span", "panel-nokta gizli");
    n.dataset.nokta = o.nokta;
    n.title = "Fabrika anahtarı bu bilgisayarda yok";
    n.append(yeni("span", "gizli-etiket", "(uyarı: anahtar yok)"));
    a.append(n);
  }
  a.addEventListener("click", (olay) => {
    menuAcKapat(false);
    panel.qrKapat?.();
    // YD17.1 (K3 + E3): açık Yeni müşteri formu yalnız MENÜDEN bir sayfaya geçerken kapanır ("Yeni müşteri"
    // ögesi hariç). sayfaGoster formu kapatmaz: F2 / "+ Yeni müşteri" ile Canlı sırada açılan form hemen kapanmasın.
    if (menuFormuKapatir(o.id, Boolean(o.dis)) && $("yeni-form") && !$("yeni-form").classList.contains("gizli")) {
      $("yeni-form").classList.add("gizli");
      if (panel.sayfa === o.id) {
        olay.preventDefault();
        sayfaGoster(o.id, false);
      }
    }
  });
  return a;
}

const katliGruplar = [];

function grupAc(grup, acik, hatirla = false) {
  grup.liste.hidden = !acik;
  grup.baslik.setAttribute("aria-expanded", String(acik));
  grup.rozet.hidden = acik;
  if (hatirla) {
    try {
      localStorage.setItem(grup.anahtar, acik ? "1" : "0");
    } catch {
      // Tarayıcı depolamaya izin vermese de düğme çalışır.
    }
  }
}

export function grupDugmesi(g, liste) {
  const baslik = yeni("button", "panel-grup-ac", g.grup);
  baslik.type = "button";
  liste.id = "panel-grup-" + g.ogeler[0].id;
  baslik.setAttribute("aria-controls", liste.id);
  const rozet = yeni("span", "panel-rozet sari gizli");
  baslik.append(rozet);
  const grup = { baslik, liste, rozet, ogeler: g.ogeler, anahtar: "zd_menu_" + g.grup };
  let acik = false;
  try {
    acik = localStorage.getItem(grup.anahtar) === "1";
  } catch {
    // İlk açılışta kapalı.
  }
  grupAc(grup, acik);
  baslik.addEventListener("click", () => grupAc(grup, liste.hidden, true));
  return grup;
}

function menuCiz() {
  if (panel.kantarKilitli) {
    return;
  }
  const nav = $("panel-nav");
  if (!nav) {
    return;
  }
  if (!panel.veri?.ayar) {
    if (!panel.menuIzi) {
      nav.setAttribute("aria-busy", "true");
      nav.textContent = "Menü yükleniyor…";
    }
    return;
  }
  nav.removeAttribute("aria-busy");
  const ayar = panel.veri.ayar;
  const ogelerHam = gorunurOgeler(MENU, ayar, { destek: destekModu() });
  const ogeler = yetkiKisitliMi(panel.veri) ? ogelerHam.filter((o) => o.id !== "iz") : ogelerHam;
  const iz = ogeler.map((o) => o.id + ":" + ogeAdi(o, ayar)).join(",");
  if (iz === panel.menuIzi) {
    return;
  }
  panel.menuIzi = iz;
  nav.textContent = "";
  katliGruplar.length = 0;
  for (const g of menuGruplari(ogeler)) {
    const liste = yeni("ul", "panel-liste");
    if (g.grup === "Günlük iş" || g.grup === "Para") {
      liste.classList.add("panel-sabit");
      nav.append(yeni("p", "panel-grup", g.grup));
    } else {
      const grup = grupDugmesi(g, liste);
      katliGruplar.push(grup);
      nav.append(grup.baslik);
    }
    for (const o of g.ogeler) {
      const li = yeni("li");
      li.append(ogeCiz(o, ayar));
      liste.append(li);
    }
    nav.append(liste);
  }
  seciliIsaretle();
  rozetleriYaz();
}

function seciliIsaretle() {
  const ana = anaSayfa(panel.sayfa);
  for (const grup of katliGruplar) {
    if (grup.ogeler.some(o => o.id === ana || (panel.sayfa === "uretici" && o.id === "ureticiler"))) {
      grupAc(grup, true);
    }
  }
  for (const a of document.querySelectorAll(".panel-oge")) {
    if (a.dataset.oge === ana) {
      a.setAttribute("aria-current", "page");
    } else {
      a.removeAttribute("aria-current");
    }
  }
}

function rozetleriYaz() {
  const sayilar = rozetSayilari(panel.veri, { borclu: kasaBorcluSayisi(), gunsonu: gunSonuAcikMi() });
  const bakim = bakimUyariSayisi();
  if (bakim !== undefined) {
    sayilar.bakim = bakim;
  }
  const stokRozet = stokUyariSayilari();
  if (stokRozet.depo !== undefined) {
    sayilar.depo = stokRozet.depo;
  }
  if (stokRozet.ambalaj !== undefined) {
    sayilar.ambalaj = stokRozet.ambalaj;
  }
  for (const r of document.querySelectorAll(".panel-rozet[data-rozet]")) {
    rozetYaz(r, sayilar[r.dataset.rozet] || 0);
  }
  const anahtarYok = Boolean(panel.veri) && panel.anahtarDurumu !== "tamam";
  for (const grup of katliGruplar) {
    rozetYaz(grup.rozet, grupRozeti(grup.ogeler, sayilar, anahtarYok));
  }
  for (const n of document.querySelectorAll('.panel-nokta[data-nokta="anahtar"]')) {
    n.classList.toggle("gizli", !anahtarYok);
  }
  const bos = $("panel-teslim-bos");
  if (bos) {
    // YD19.5 (6): /gun gelmeden "Teslim bekleyen müşteri yok." yerine "Yükleniyor…".
    bos.textContent = teslimBosMetni(panel.veri);
    bos.classList.toggle("gizli", !(panel.sayfa === "teslim" && sayilar.teslim === 0));
  }
}

function menuAcKapat(ac) {
  const dugme = $("panel-menu-dugme");
  if (!dugme) {
    return;
  }
  document.body.classList.toggle("panel-menu-acik", ac);
  dugme.setAttribute("aria-expanded", ac ? "true" : "false");
  dugme.textContent = ac ? "✕ Kapat" : "☰ Menü";
}

// ---------------------------------------------------------------- sayfalar

function sayfaDegisimiTemizle(oncekiSayfa, hedefSayfa) {
  const aramadan = panel.aramadanGecis;
  panel.aramadanGecis = false;
  if (!oncekiSayfa || oncekiSayfa === hedefSayfa) {
    return;
  }
  // YD24: önceki sayfanın kırmızı hata bildirimi yeni sayfada kalmasın (başarı ve uyarı bildirimleri kalır).
  const eskiHata = document.querySelector("#mesajlar > .mesaj-oge.hata");
  if (eskiHata) {
    eskiHata.remove();
  }
  // YD39: değiştirilip kaydedilmeyen ayar sessizce unutulmaz; Ayarlar'ın "kaydedildi" bildirimi de başka sayfada kalmaz.
  if (oncekiSayfa === "ayarlar") {
    const eskiBasari = document.querySelector("#mesajlar > .mesaj-oge");
    if (eskiBasari) {
      eskiBasari.remove();
    }
    if (kirliAyarVarMi(panel.kaplar.get("ayarlar")) && panel.mesaj) {
      panel.mesaj("Ayarlarda değişiklik yaptın ama kaydetmedin.", "uyari", { href: "#ayarlar", etiket: "Ayarlara dön" });
    }
  }
  // YD17.2 (B6): Bir önceki müşterinin QR kartı başka sayfalarda açık kalmasın.
  if (panel.qrKapat) {
    panel.qrKapat();
  } else if ($("qr-panel")) {
    $("qr-panel").classList.add("gizli");
  }
  // YD17.2 (B3): Sayfa değişince üst arama boşalsın (aramayla Canlı sıraya geçerken değil).
  const araEl = $("ara");
  if (sayfaDegisinceAramaTemizlenirMi(oncekiSayfa, hedefSayfa, araEl ? araEl.value : "", aramadan)) {
    if (panel.aramaTemizle) {
      panel.aramaTemizle();
    } else if (araEl) {
      araEl.value = "";
    }
  }
}

/**
 * YD19 (Ç4, T6): çevrimdışı açılışta internet isteyen sayfanın üstünde tek satır B-104 notu. Not sayfa kabının
 * kardeşidir (sayfa kendini yeniden çizince silinmez); internet varken hep gizli.
 */
function sayfaNotuYaz() {
  const kap = panel.kaplar.get(panel.sayfa);
  if (!kap || !kap.parentNode) {
    return;
  }
  let not = $("cevrimdisi-sayfa-notu");
  const metin = panel.veri && panel.veri.cevrimdisi ? cevrimdisiSayfaNotu(panel.sayfa) : "";
  if (!not) {
    if (!metin) {
      return;
    }
    not = yeni("p", "uyari cevrimdisi-sayfa-notu");
    not.id = "cevrimdisi-sayfa-notu";
    not.setAttribute("role", "status");
  }
  if (not.nextSibling !== kap) {
    kap.before(not);
  }
  not.textContent = metin;
  not.classList.toggle("gizli", !metin);
}

function sayfaGoster(sayfa, odakla, kimlik) {
  if (panel.kantarKilitli) {
    panel.sayfa = "kantar";
    document.documentElement.dataset.sayfa = "kantar";
    kantarSayfa("kantar");
    return;
  }
  const oncekiSayfa = panel.sayfa;
  const hedefSayfa = panel.kaplar.has(sayfa) ? sayfa : VARSAYILAN_SAYFA;
  sayfaDegisimiTemizle(oncekiSayfa, hedefSayfa);
  if (oncekiSayfa !== hedefSayfa || hedefSayfa === "teslim-et") {
    document.querySelector('#mesajlar [data-uyari-kaynak="yag-kaydi"]')?.remove();
  }
  // YD46: başka işin teslim ekranı açılınca önceki işin "teslim edildi · Geri al" bildirimi kalkar (listede ve Bitenler'de kalır).
  if (hedefSayfa === "teslim-et") {
    const teslimMesaj = document.querySelector('#mesajlar > .mesaj-oge[data-teslim-bildirim="1"]');
    if (teslimMesaj && (!kimlik || teslimMesaj.dataset.siraId !== String(kimlik))) {
      teslimMesaj.remove();
    }
  }
  panel.sayfa = hedefSayfa;
  panel.kimlik = kimlik === undefined ? null : kimlik;
  const gorunen = panel.kaplar.get(panel.sayfa);
  for (const kap of new Set(panel.kaplar.values())) {
    kap.hidden = kap !== gorunen;
  }
  document.documentElement.dataset.sayfa = panel.sayfa;
  if ((panel.sayfa === "teslim" || panel.sayfa === "bitenler") && $("bitenler")) {
    $("bitenler").open = true;
  }
  gostergeGorunur(panel.sayfa === "ozet");
  gozPanelGorunur(panel.sayfa === "ozet", panel.sayfa === "ayarlar");
  stokGorunur(panel.sayfa === "ozet");
  sahaGorunur(panel.sayfa === "ozet");
  panel.ozelUst = false;
  saatCiz();
  ustBaslik(sayfaBasligi(panel.sayfa, panel.veri ? panel.veri.ayar : null), null);
  seciliIsaretle();
  rozetleriYaz();
  // T3a: kasa sayfaları kasa.js'te çizilir; öteki sayfalarda yalnız hangi sayfada olunduğu bildirilir.
  const araOdak = panel.ureticiAraOdak && panel.sayfa === "ureticiler";
  panel.ureticiAraOdak = false;
  const hazir = kasaSayfa(panel.sayfa, panel.kimlik);
  if (araOdak) {
    void hazir.then(() => {
      const odak = document.activeElement;
      if (panel.sayfa === "ureticiler" && (odak === document.body || odak === $("panel-baslik"))) {
        $("ureticiler-ara")?.focus();
      }
    });
  }
  kasaDefteriSayfa(panel.sayfa);
  kantarSayfa(panel.sayfa);
  bakimSayfa(panel.sayfa);
  stokSayfa(panel.sayfa);
  izPanelSayfa(panel.sayfa);
  raporPanelSayfa(panel.sayfa);
  v6Sayfa(panel.sayfa);
  sayfaNotuYaz();
  aramaYenile();
  if (odakla) {
    window.scrollTo(0, 0);
    // YD17.1 (E4): Yeni müşteri formunda yazılırken gelen gecikmiş adres değişimi (ör. tıklanan "#sira" bağlantısı
    // F2'den sonra işlenince) odağı sayfa başlığına çalmaz; isim kutusundaki imleç yerinde kalır.
    const form = $("yeni-form");
    const aktif = document.activeElement;
    const formdaOdak = Boolean(form && !form.classList.contains("gizli") && aktif && aktif !== document.body && form.contains(aktif));
    if (baslikOdaklanir(odakla, formdaOdak) && $("panel-baslik")) {
      $("panel-baslik").focus({ preventScroll: true });
    }
  }
}

function yeniMusteri(secim) {
  if (panel.kantarKilitli) {
    return;
  }
  if (panel.sayfa !== SIRA_SAYFASI) {
    history.pushState(null, "", "#" + SIRA_SAYFASI);
    sayfaGoster(SIRA_SAYFASI, false);
  }
  menuAcKapat(false);
  // ofis.js'in kendi düğmesi: formu açar ve alana odaklanır.
  if ($("yeni-ac")) {
    $("yeni-ac").click();
  }
  if (secim && panel.yeniUreticiSec) {
    panel.yeniUreticiSec(secim);
  }
  window.scrollTo(0, 0);
}

function yonlendir(odakla) {
  if (panel.kantarKilitli) {
    if (window.location.hash !== "#kantar") {
      history.replaceState(null, "", "#kantar");
    }
    sayfaGoster("kantar", false);
    return;
  }
  const c = sayfaCoz(window.location.hash, panel.veri ? panel.veri.ayar : null, { destek: destekModu() });
  if (c.destekYasak) {
    history.replaceState(null, "", "#" + c.sayfa);
    destekYasakMesaji();
  }
  if (c.eylem === "yeni") {
    history.replaceState(null, "", "#" + SIRA_SAYFASI);
    sayfaGoster(SIRA_SAYFASI, false);
    yeniMusteri();
    return;
  }
  sayfaGoster(c.sayfa, odakla, c.kimlik);
}

/**
 * Sayfa başlığı ve üstteki satır. ust verilirse (kasa sayfalarının "‹ Teslim ve tahsilat · kod …" satırı) tarih yerine
 * o yazılır ve saat döngüsü dokunmaz; null ise tarih/saat döner. kasa.js bunu yardım olarak alır.
 */
function ustBaslik(ad, ust) {
  if ($("panel-baslik")) {
    $("panel-baslik").textContent = ad;
  }
  if ($("panel-telefon-baslik")) {
    $("panel-telefon-baslik").textContent = ad;
  }
  document.title = ad + " · Yağhane paneli";
  const tarih = $("panel-tarih");
  if (!tarih) {
    return;
  }
  if (ust) {
    panel.ozelUst = true;
    tarih.textContent = "";
    tarih.append(ust);
    return;
  }
  if (panel.ozelUst) {
    panel.ozelUst = false;
    saatCiz();
  }
}

// ---------------------------------------------------------------- YD19.5 (1): arama sonuç listesi

/**
 * Üst aramaya yazınca sayfa değişmez; kutunun altında en çok 8 satırlık sonuç listesi açılır (aramaHesap.js). Canlı
 * sıra, Teslim ve Bitenler'de tablo bugünkü gibi süzülür; liste orada yalnız sonuçlardan biri başka sayfadaysa açılır.
 * Veri ekrana yalnız textContent ile yazılır; arama metni adrese, günlüğe ya da sunucuya gitmez.
 */
function aramaListesiKur() {
  const araEl = $("ara");
  const kutu = araEl ? araEl.closest(".ara-kutu") : null;
  if (!araEl || !kutu) {
    return;
  }
  const liste = yeni("div", "ara-liste gizli");
  liste.id = "ara-liste";
  const satirlar = yeni("ul", "ara-liste-satirlar");
  satirlar.id = "ara-liste-satirlar";
  satirlar.setAttribute("role", "listbox");
  satirlar.setAttribute("aria-label", "Arama sonuçları");
  const alt = yeni("p", "ara-liste-alt gizli");
  alt.setAttribute("role", "status");
  liste.append(satirlar, alt);
  kutu.classList.add("ara-kutu-listeli");
  kutu.append(liste);
  araEl.setAttribute("role", "combobox");
  araEl.setAttribute("aria-autocomplete", "list");
  araEl.setAttribute("aria-controls", "ara-liste-satirlar");
  araEl.setAttribute("aria-expanded", "false");
  panel.arama = { liste, satirlar, alt, kutu, aktif: -1, kapali: false, sayac: 0, secenekler: [] };
  araEl.addEventListener("input", () => {
    panel.arama.kapali = false;
    panel.arama.aktif = -1;
    aramaListesiCiz();
  });
  araEl.addEventListener("focus", () => {
    if (araEl.dataset.programOdak === "1") {
      delete araEl.dataset.programOdak;
      return;
    }
    if (String(araEl.value || "").trim()) {
      panel.arama.kapali = false;
      aramaListesiCiz();
    }
  });
  araEl.addEventListener("keydown", aramaKlavye);
  document.addEventListener("pointerdown", (olay) => {
    if (aramaListesiAcik() && !kutu.contains(olay.target)) {
      aramaListesiKapat(true);
    }
  });
}

function aramaListesiAcik() {
  return Boolean(panel.arama) && !panel.arama.liste.classList.contains("gizli");
}

/** Listeyi gizler. kalici: yeni bir şey yazılana (ya da aşağı ok basılana) kadar yeniden açılmaz. */
function aramaListesiKapat(kalici) {
  const a = panel.arama;
  if (!a) {
    return;
  }
  if (kalici) {
    a.kapali = true;
  }
  a.sayac += 1;
  a.aktif = -1;
  a.secenekler = [];
  a.liste.classList.add("gizli");
  const araEl = $("ara");
  if (araEl) {
    araEl.setAttribute("aria-expanded", "false");
    araEl.removeAttribute("aria-activedescendant");
  }
}

/** Gidilebilen sayfalar (menüdeki gibi; destek oturumunda yasak sayfalar yok) ve teslim ekranı açılabilir mi. */
function aramaErisimi() {
  const ayar = panel.veri && panel.veri.ayar ? panel.veri.ayar : {};
  const destek = destekModu();
  const sayfalar = gorunurOgeler(MENU, ayar, { destek }).map((o) => o.id);
  return { sayfalar, teslimEkrani: !destek && Boolean(ayar.kasa_acik) && sayfalar.includes("teslim") };
}

async function aramaAdlari(sira) {
  // Destek oturumunda ad hiç çözülmez ve gösterilmez.
  if (destekModu() || !panel.adOf) {
    return sira.map(() => "");
  }
  return Promise.all(sira.map((s) => Promise.resolve().then(() => panel.adOf(s)).catch(() => "")));
}

async function aramaListesiCiz() {
  const a = panel.arama;
  const araEl = $("ara");
  if (!a || !araEl) {
    return;
  }
  const metin = araEl.value;
  const destek = destekModu();
  a.sayac += 1;
  const sayac = a.sayac;
  if (a.kapali || !String(metin).trim() || (panel.kantarKilitli && !destek)) {
    aramaListesiKapat(false);
    return;
  }
  const sira = panel.veri && Array.isArray(panel.veri.sira) ? panel.veri.sira : [];
  const adlar = await aramaAdlari(sira);
  if (sayac !== a.sayac) {
    return;
  }
  const koyler = destek ? new Map() : siraKoyleri(sira, adlar);
  const adHarita = new Map(sira.map((s, i) => [s, adlar[i] || ""]));
  // YD21 (A3): isim bekleyen kabuller de aranır (yalnız plakayla; destek oturumunda /gun kabul taşımaz, plaka aranmaz).
  const kabuller = !destek && panel.veri && Array.isArray(panel.veri.kabuller) ? panel.veri.kabuller : [];
  const plakaOf = destek ? () => "" : kantarPlakasi;
  const sonuc = aramaSonuclari(sira, (s) => adHarita.get(s) || "", metin, plakaOf, undefined, kabuller);
  const etkinSayfa = document.documentElement.classList.contains("v6-yeni-acik") ? "yeni" : panel.sayfa;
  if (panel.veri && !aramaListesiAcilirMi(metin, etkinSayfa, sonuc, panel.kantarKilitli, destek)) {
    aramaListesiKapat(false);
    return;
  }
  const erisim = aramaErisimi();
  const kartOzet = destek || panel.kantarKilitli
    ? { satirlar: [], fazla: 0, toplam: 0, fazlaMetni: "" }
    : eskiMusteriOneriOzeti(ureticiListesiAl(), metin, 4);
  const kartlar = kartOzet.satirlar;
  // YD19.6: içerik aynıysa satırlar yeniden kurulmaz; tıklama tam yenilenme anına denk gelince boşa gitmesin.
  const imza = JSON.stringify([
    Boolean(panel.veri), sonuc.fazla, kartOzet.fazla, erisim, kartlar.map((u) => [u.id, u.ad, u.koy]),
    sonuc.satirlar.map((x) => [x.s.id, x.durum, koyler.get(x.s.id), aramaSatirKimligi(x.s), destek ? "" : adHarita.get(x.s) || kantarPlakasi(x.s), aramaSatirEki(x.s, panel.veri)]),
  ]);
  if (aramaListesiAcik() && a.imza === imza) {
    return;
  }
  a.imza = imza;
  // Veri yenilenince yeniden çizilir; ok tuşuyla seçilen satır kimliğine göre korunur.
  const oncekiAktif = a.aktif;
  const oncekiAnahtar = a.aktif >= 0 && a.secenekler[a.aktif] ? a.secenekler[a.aktif].anahtar : null;
  a.satirlar.textContent = "";
  a.secenekler = [];
  a.aktif = -1;
  sonuc.satirlar.forEach((x, i) => {
    const li = yeni("li", "ara-liste-satir");
    li.id = "ara-secenek-" + i;
    li.setAttribute("role", "option");
    li.setAttribute("aria-selected", "false");
    const bilgi = yeni("div", "ara-liste-bilgi");
    bilgi.append(yeni("strong", "ara-liste-kimlik", aramaSatirKimligi(x.s)));
    const ad = destek ? "" : adHarita.get(x.s);
    if (ad) {
      const isim = yeni("span", "ara-liste-ad", ad);
      if (koyler.has(x.s.id)) {
        isim.append(yeni("small", "sira-koy", koyler.get(x.s.id)));
      }
      bilgi.append(isim);
    }
    // YD21 (A3): kabul satırının adı yoktur; destek oturumu dışında plakası yazılır.
    const kabulPlaka = destek || !aramaKabulMu(x.s) ? "" : kantarPlakasi(x.s);
    if (kabulPlaka) {
      bilgi.append(yeni("span", "ara-liste-ad", kabulPlaka));
    }
    const ek = aramaSatirEki(x.s, panel.veri);
    if (ek) {
      bilgi.append(yeni("span", "ara-liste-ek", ek));
    }
    bilgi.append(yeni("span", "ara-liste-durum ara-durum-" + x.durum, x.durumAd));
    li.append(bilgi);
    const hedef = aramaDugmesi(x.durum, x.s, erisim);
    let dugme = null;
    if (hedef) {
      dugme = yeni("button", "kucuk ara-liste-dugme" + (hedef.goster ? "" : " ana"), hedef.ad);
      dugme.type = "button";
      dugme.addEventListener("click", () => aramaSec(hedef, x.s));
      li.append(dugme);
    }
    const anahtar = (aramaKabulMu(x.s) ? "kabul:" : "sira:") + x.s.id;
    a.secenekler.push({ li, dugme, anahtar });
    a.satirlar.append(li);
  });
  // YD32: aynı kutu müşteri kartlarını da bulur (bellekte çözülmüş liste; sunucuya isim gitmez).
  for (const u of kartlar) {
    const satir = aramaKartSatiri(u, a.secenekler.length);
    a.secenekler.push(satir);
    a.satirlar.append(satir.li);
  }
  let altMetin = "";
  if (!panel.veri) {
    altMetin = "Yükleniyor…";
  } else if (!sonuc.satirlar.length && kartlar.length) {
    altMetin = kartOzet.fazlaMetni;
  } else if (!sonuc.satirlar.length) {
    altMetin = ARAMA_SONUC_YOK;
  } else {
    altMetin = [aramaFazlaMetni(sonuc.fazla), kartOzet.fazlaMetni].filter(Boolean).join(" · ");
  }
  a.alt.textContent = altMetin;
  a.alt.classList.toggle("gizli", !altMetin);
  a.liste.classList.remove("gizli");
  araEl.setAttribute("aria-expanded", "true");
  a.aktif = aramaSeciliKoruma(oncekiAnahtar, a.secenekler.map((o) => o.anahtar), oncekiAktif);
  aramaAktifYaz(false);
}

/** YD46: Sayfa ya da /gun verisi değişince kapalı listeyi kendiliğinden açmaz; yalnız açıksa günceller. */
function aramaYenile() {
  const a = panel.arama;
  const araEl = $("ara");
  if (!a || !araEl || !String(araEl.value).trim()) {
    if (a && araEl && !String(araEl.value).trim()) {
      aramaListesiKapat(false);
    }
    return;
  }
  if (!aramaYenilemedeAcilirMi(aramaListesiAcik())) {
    return;
  }
  aramaListesiCiz();
}

/** Seçili satırı işaretler; kaydir: ok tuşuyla seçildiyse satır listede görünür kılınır. */
function aramaAktifYaz(kaydir) {
  const a = panel.arama;
  const araEl = $("ara");
  a.secenekler.forEach((o, i) => {
    o.li.setAttribute("aria-selected", i === a.aktif ? "true" : "false");
    o.li.classList.toggle("ara-liste-aktif", i === a.aktif);
  });
  const secili = a.secenekler[a.aktif];
  if (secili && araEl) {
    araEl.setAttribute("aria-activedescendant", secili.li.id);
    if (kaydir && secili.li.scrollIntoView) {
      secili.li.scrollIntoView({ block: "nearest" });
    }
  } else if (araEl) {
    araEl.removeAttribute("aria-activedescendant");
  }
}

/** Aşağı/yukarı ok satır seçer, Enter seçili (yoksa ilk) satırın düğmesine basar, Esc listeyi kapatır. */
function aramaKlavye(olay) {
  const a = panel.arama;
  if (!a || olay.isComposing) {
    return;
  }
  const acik = aramaListesiAcik();
  if (olay.key === "ArrowDown" || olay.key === "ArrowUp") {
    if (!acik) {
      if (olay.key === "ArrowDown" && String(olay.target.value || "").trim()) {
        olay.preventDefault();
        a.kapali = false;
        aramaListesiCiz();
      }
      return;
    }
    if (!a.secenekler.length) {
      return;
    }
    olay.preventDefault();
    a.aktif = aramaSecimKaydir(a.aktif, a.secenekler.length, olay.key === "ArrowDown" ? 1 : -1);
    aramaAktifYaz(true);
    return;
  }
  if (olay.key === "Enter" && acik) {
    olay.preventDefault();
    const secili = a.secenekler[a.aktif >= 0 ? a.aktif : 0];
    if (secili && secili.dugme) {
      secili.dugme.click();
    }
    return;
  }
  if (olay.key === "Escape" && acik) {
    olay.preventDefault();
    olay.stopPropagation();
    aramaListesiKapat(true);
  }
}

/** YD32: arama listesindeki müşteri kartı satırı. */
function aramaKartSatiri(u, sira) {
  const li = yeni("li", "ara-liste-satir");
  li.id = "ara-secenek-" + sira;
  li.setAttribute("role", "option");
  li.setAttribute("aria-selected", "false");
  const bilgi = yeni("div", "ara-liste-bilgi");
  bilgi.append(yeni("strong", "ara-liste-kimlik", "Müşteri kartı"), yeni("span", "ara-liste-ad", u.ad + (u.koy ? " · " + u.koy : "")));
  const dugme = yeni("button", "kucuk ara-liste-dugme", "Kartı aç");
  dugme.type = "button";
  dugme.addEventListener("click", () => {
    aramaListesiKapat(true);
    window.location.hash = "#uretici/" + u.id;
  });
  li.append(bilgi, dugme);
  return { li, dugme, anahtar: "kart:" + u.id };
}

/**
 * Satırın düğmesi. "…göster": aramayı koruyarak sayfayı açar ve satırı ekrana getirir (işlem yapmaz).
 * "Teslim et →": yalnız teslim ekranını (#teslim/ID) açar; teslim orada onayla yapılır.
 */
function aramaSec(hedef, s) {
  aramaListesiKapat(true);
  if (!hedef.goster) {
    window.location.hash = hedef.href;
    return;
  }
  if (hedef.sayfa === "kantar") {
    // YD21 (A3): isim bekleyen araç Kantar sayfasındaki kaydında açılır (sıra tablosunda yoktur).
    if (panel.sayfa !== "kantar") {
      history.pushState(null, "", hedef.href);
      panel.aramadanGecis = true;
      sayfaGoster("kantar", false);
    }
    kantarKaydinaGit({ kaynak: "kabul", id: s.id });
    return;
  }
  if (hedef.sayfa === "bitenler" || hedef.sayfa === "teslim") {
    // Bitenler süzgeci (ör. yalnız iptaller) aranan satırı gizlemesin; eski görünümdeki katlanır bölüm açık olsun.
    v6SuzgecSifirla();
    if ($("bitenler")) {
      $("bitenler").open = true;
    }
  }
  if (hedef.sayfa !== panel.sayfa) {
    history.pushState(null, "", hedef.href);
    panel.aramadanGecis = true;
    sayfaGoster(hedef.sayfa, false);
  }
  if (hedef.sayfa === "sira") {
    if ($("yeni-form") && !$("yeni-form").classList.contains("gizli")) {
      $("yeni-form").classList.add("gizli");
    }
    if (!$("tablo").querySelector('tr[data-sira-id="' + Number(s.id) + '"]')) {
      $("sira-sec")?.firstElementChild?.click();
    }
  }
  aramaSatiriGoster(s.id, 0);
}

/** Süzülmüş tablo yeniden çizildikten sonra aranan satırı ekranın ortasına getirir ve kısa süre işaretler. */
function aramaSatiriGoster(siraId, deneme) {
  window.setTimeout(() => {
    const tablo = panel.sayfa === "sira" ? $("tablo") : $("biten-tablo");
    const satir = tablo.querySelector('tr[data-sira-id="' + Number(siraId) + '"]');
    if (!satir) {
      if (deneme < 5) {
        aramaSatiriGoster(siraId, deneme + 1);
      }
      return;
    }
    if (satir.scrollIntoView) {
      satir.scrollIntoView({ block: "center" });
    }
    satir.classList.add("ara-vurgu");
    window.setTimeout(() => satir.classList.remove("ara-vurgu"), 2500);
  }, deneme ? 120 : 0);
}

function kisayol(olay) {
  if (panel.kantarKilitli) {
    return;
  }
  if (olay.defaultPrevented || olay.isComposing || olay.repeat || document.querySelector("dialog[open]")) {
    return;
  }
  // İmleç boş bir kutudaysa (Kantar ve Üreticiler açılınca öyle) kısayol çalışır; yazı varsa çalışmaz.
  const kutu = olay.target.closest?.("input, textarea, select, [contenteditable]");
  const yaziyor = Boolean(kutu) && (kutu.tagName !== "INPUT" || String(kutu.value || "").trim() !== "");
  const odakForm = document.activeElement && document.activeElement.closest ? document.activeElement.closest("form") : null;
  const formDolu = Boolean(odakForm) && [...odakForm.querySelectorAll("input, textarea")]
    .some((g) => !["checkbox", "radio", "hidden", "date"].includes(g.type) && String(g.value || "").trim() !== "");
  const acikForm = panel.sayfa === "teslim-et" ||
    Boolean(document.querySelector("#tablo form, #biten-tablo form"));
  const duzenliyor = acikForm || formDolu;
  if (olay.altKey && olay.shiftKey && !olay.ctrlKey && !olay.metaKey && !yaziyor) {
    const hedef = { Digit3: "sira", Digit4: "kantar", Digit6: "teslim", Digit7: "ureticiler", Digit8: "cari" }[olay.code];
    const oge = hedef && document.querySelector('.panel-oge[data-oge="' + hedef + '"]');
    if (oge && $("yeni-form").classList.contains("gizli") && !duzenliyor) {
      olay.preventDefault();
      if (hedef === "ureticiler" && panel.sayfa === hedef && $("ureticiler-ara")) {
        $("ureticiler-ara").focus();
        return;
      }
      panel.ureticiAraOdak = hedef === "ureticiler";
      oge.click();
    }
    return;
  }
  const eylem = kisayolEylemi(olay);
  if (eylem === "kapat") {
    if (document.body.classList.contains("panel-menu-acik")) {
      olay.preventDefault();
      menuAcKapat(false);
      if ($("panel-menu-dugme")) {
        $("panel-menu-dugme").focus();
      }
      return;
    }
    if (panel.kapat && panel.kapat()) {
      olay.preventDefault();
    }
    return;
  }
  if (eylem === "yeni") {
    olay.preventDefault();
    if (acikForm && panel.sayfa !== "kantar") {
      panel.mesaj?.("Önce açık formu kaydet ya da kapat, sonra F2'ye bas.", "uyari");
      return;
    }
    $("y-sonuc")?.classList.add("gizli");
    yeniMusteri();
    return;
  }
  if (eylem === "ara") {
    olay.preventDefault();
    menuAcKapat(false);
    const ara = $("ara");
    if (ara) {
      ara.focus();
      ara.select();
    }
  }
}

// ---------------------------------------------------------------- üst şerit ve yan bilgiler

function saatCiz() {
  const tarih = $("panel-tarih");
  if (!tarih || panel.ozelUst) {
    return;
  }
  const simdi = new Date();
  const gun = simdi.toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric", weekday: "long", timeZone: "Europe/Istanbul" });
  const saat = simdi.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });
  tarih.textContent = gun + " · ";
  tarih.append(yeni("strong", null, saat));
}

function siraDurumuYaz(ayar) {
  const p = $("panel-sira-durum");
  if (!p || !ayar) {
    return;
  }
  if (ayar.duraklama) {
    const saat = new Date(Number(ayar.duraklama)).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });
    p.textContent = "Sıra duraklatıldı · " + saat;
    p.classList.add("durdu");
    return;
  }
  p.textContent = "Sıra açık · gün başı " + (ayar.gun_baslangic || "–");
  p.classList.remove("durdu");
}

function kullaniciYaz(ben, yetki) {
  if (!ben) {
    return;
  }
  const ad = String(ben.kullanici_adi || "");
  if ($("panel-kullanici-adi")) {
    $("panel-kullanici-adi").textContent = ad;
  }
  const rol = $("panel-kullanici-rol");
  if (rol) {
    rol.textContent = yetki && yetki.ben_patron === true ? "Patron" : "Ofis";
  }
  if ($("panel-avatar")) {
    $("panel-avatar").textContent = ad ? ad.charAt(0).toLocaleUpperCase("tr-TR") : "–";
  }
}

/**
 * ofis.js her yüklemeden sonra çağırır (aynı /api/yaghane/gun cevabı; ek istek yok). Eski görünümde hiçbir şey yapmaz.
 */
export function panelVerisi(veri, anahtarDurumu) {
  const etkinRol = etkinCihazRolu(veri);
  if (panel.cihazBekliyor) {
    const main = document.querySelector("main.genis");
    panel.cihazBekliyor = false;
    if (main) {
      if (etkinRol === "kantar") {
        kantarKabuguKur(main);
      } else if ($("tablo")) {
        tamKabuguKur(main);
      }
      if (panel.bekleyenYardim) {
        panel.arayuz = tamYardimBagla(panel.bekleyenYardim);
        panel.bekleyenYardim = null;
      }
    }
  }
  if (!panel.kuruldu) {
    return;
  }
  if (etkinRol === "kantar") {
    panelCihazKilitle();
    panel.veri = veri;
    panel.anahtarDurumu = anahtarDurumu || null;
    kasaVerisi(veri, anahtarDurumu);
    smsVerisi(veri, anahtarDurumu);
    return;
  }
  if (panel.kantarKilitli) {
    return;
  }
  const ilkVeri = !panel.veri && Boolean(veri);
  panel.veri = veri || null;
  panel.anahtarDurumu = anahtarDurumu || null;
  const patronMu = Boolean(veri && veri.yetki && veri.yetki.ben_patron === true && !veri.cihaz && !veri.destek);
  document.documentElement.classList.toggle("rol-patron", patronMu);
  menuCiz();
  rozetleriYaz();
  if (veri) {
    siraDurumuYaz(veri.ayar);
    kullaniciYaz(veri.ben, veri.yetki);
  }
  gostergeVerisi(veri, anahtarDurumu, cariV6Hareketleri());
  gozPanelVerisi(veri);
  sahaVerisi(veri, anahtarDurumu);
  kasaVerisi(veri, anahtarDurumu);
  kasaDefteriVerisi(veri, anahtarDurumu);
  smsVerisi(veri, anahtarDurumu);
  bakimVerisi(veri, anahtarDurumu);
  stokVerisi(veri, anahtarDurumu);
  izPanelVerisi(veri, anahtarDurumu);
  raporPanelVerisi(veri, anahtarDurumu);
  v6Verisi(veri, anahtarDurumu, cariV6Hareketleri());
  yardimVerisi(veri);
  sayfaNotuYaz();
  aramaYenile();
  if (veri) {
    // Ayar gelince adres yeniden çözülür: kasa kapalıyken #cari gibi adresler Gösterge paneline düşer; başlık
    // koşullu adı ("Teslim ve tahsilat") alır.
    const c = sayfaCoz(window.location.hash, veri.ayar, { destek: destekModu() });
    if (c.destekYasak) {
      history.replaceState(null, "", "#" + c.sayfa);
    }
    if (c.sayfa !== panel.sayfa && c.eylem !== "yeni") {
      sayfaGoster(c.sayfa, false, c.kimlik);
    } else if (ilkVeri && !panel.ozelUst) {
      ustBaslik(sayfaBasligi(panel.sayfa, veri.ayar), null);
    }
  }
}

function tamYardimBagla(yardim) {
  panel.kapat = yardim && yardim.kapat ? yardim.kapat : null;
  panel.qrKapat = yardim && yardim.qrKapat ? yardim.qrKapat : null;
  panel.aramaTemizle = yardim && yardim.aramaTemizle ? yardim.aramaTemizle : null;
  panel.adOf = yardim && yardim.adOf ? yardim.adOf : null;
  panel.mesaj = yardim && yardim.mesaj ? yardim.mesaj : null;
  panel.yeniUreticiSec = yardim && yardim.yeniUreticiSec ? yardim.yeniUreticiSec : null;
  if (panel.kantarKilitli) {
    kasaYardimi({
      ...yardim,
      ureticilerHazir: () => kantarUreticilerYenilendi(),
    });
    smsYardimi(yardim);
    return {};
  }
  const paraBeklet = sahaModuAcikMi() ? sahaParaBeklet : null;
  gostergeYardimi(yardim);
  gozPanelYardimi(yardim);
  kasaYardimi({
    ...yardim,
    baslik: ustBaslik,
    rozet: rozetleriYaz,
    paraBeklet,
    kasaTemizle: kasaOnbellekTemizle,
    ureticilerHazir: () => kantarUreticilerYenilendi(),
    yeniSiraAc: (u) => yeniMusteri(u),
    cariGuncellendi: () => {
      gostergeVerisi(panel.veri, panel.anahtarDurumu, cariV6Hareketleri());
      v6Verisi(panel.veri, panel.anahtarDurumu, cariV6Hareketleri());
      kasaAdlariYenile();
    },
  });
  kasaDefteriYardimi({
    ...yardim,
    baslik: ustBaslik,
    rozet: rozetleriYaz,
    paraBeklet,
    kasaGuncellendi: () => v6Verisi(panel.veri, panel.anahtarDurumu, cariV6Hareketleri()),
  });
  smsYardimi(yardim);
  bakimYardimi({ ...yardim, baslik: ustBaslik, rozet: rozetleriYaz });
  stokYardimi({
    ...yardim,
    baslik: ustBaslik,
    rozet: rozetleriYaz,
    stokGuncellendi: () => v6Verisi(panel.veri, panel.anahtarDurumu, cariV6Hareketleri()),
  });
  izPanelYardimi({ ...yardim, baslik: ustBaslik });
  raporPanelYardimi({ ...yardim, baslik: ustBaslik, rozet: rozetleriYaz });
  return {
    teslimGeri() {
      kasaOnbellekTemizle();
      stokOnbellekTemizle();
      return cariOnbellekTemizle();
    },
    yeniMusteriAc(secim) {
      yeniMusteri(secim);
    },
    gozSecimi,
    gozBaslatSonrasi,
  };
}

/**
 * ofis.js açılışta bir kez verir: adOf(s) (adı bu bilgisayarda çözer) ve bittiYagYaz(id) (Canlı sıradaki "Bitti"nin
 * aynısı, ardından mevcut yağ formu). Eski görünümde hiçbir şey yapmaz.
 */
export function panelBagla(yardim) {
  if (panel.cihazBekliyor) {
    panel.bekleyenYardim = yardim;
    return {
      teslimGeri() {
        return panel.arayuz && panel.arayuz.teslimGeri ? panel.arayuz.teslimGeri() : undefined;
      },
      yeniMusteriAc(secim) {
        if (panel.arayuz && panel.arayuz.yeniMusteriAc) {
          panel.arayuz.yeniMusteriAc(secim);
        }
      },
      gozSecimi(siraId) {
        return panel.arayuz?.gozSecimi(siraId);
      },
      gozBaslatSonrasi(siraId, guncelVeri, secim) {
        if (panel.arayuz && panel.arayuz.gozBaslatSonrasi) {
          return panel.arayuz.gozBaslatSonrasi(siraId, guncelVeri, secim);
        }
        return undefined;
      },
    };
  }
  if (!panel.kuruldu) {
    return;
  }
  panel.arayuz = tamYardimBagla(yardim);
  return panel.arayuz;
}

if (typeof document !== "undefined") {
  gorunumDugmesiBagla();
  if (yeniGorunumMu()) {
    kur();
  }
}
