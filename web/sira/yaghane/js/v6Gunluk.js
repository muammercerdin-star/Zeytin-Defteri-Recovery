// YD5 — v6 Günlük iş sayfaları: Yeni müşteri (v6-02), Teslim ve tahsilat (v6-04), Bitenler (v6-05). Yalnız yeni
// görünümde (v6Kabuk → panel.js kur). Mevcut formlar, tablolar, id'ler ve olay dinleyicileri AYNEN kalır; burada yalnız
// başlık/özet/önizleme öğeleri eklenir ve görünüm sınıfları konur. Gönderim, kayıt, para ve kantar mantığı yoktur:
// yeni müşteri formunda yalnız alanlar okunup önizleme yazılır (değer değiştirilmez).
import { el, kg, kasaUyarisi } from "./ortak.js";
import { yeniMusteriBoxHesapla } from "./musteri.js";
import { BITENLER_SUZGECLERI, TESLIM_CIPLERI, TESLIM_SUZGECLERI, bitenlerOzeti, netOnizleme, siraOzetiMetni, suzgecDegeri, teslimOzeti, teslimSuzgecSayilari, YOK } from "./v6Hesap.js";
// Yalnız okuma: bugünkü kasa satırlarının önbellek kopyası (Kapanan tahsilat kartı); istek atmaz, yazmaz.
import { kasaBugunSatirlari } from "./kasaDefteri.js";
import { bitenleriGrupla, satirBeklenenUcret } from "./ozet.js";
import { teslimBekliyor } from "./panel-menu.js";

const u = { veri: null, sayfa: null, kuruldu: false, suzgec: "", kasaDurum: null, cariDurum: null };

function $(id) {
  return document.getElementById(id);
}

function deger(id) {
  const e = $(id);
  return e ? String(e.value || "").trim() : "";
}

function baglanti(href, ad) {
  const a = el("a", "v6-git", ad);
  a.href = href;
  return a;
}

// ---------------------------------------------------------------- Yeni müşteri & tartım (v6-02)

function onizlemeBlogu(id, etiket) {
  const kutu = el("div", "v6-onizleme-blok");
  const ust = el("p", "v6-onizleme-ust");
  const ad = el("span", "v6-onizleme-etiket", etiket);
  const deg = el("strong", "v6-onizleme-deger", YOK);
  deg.id = id;
  ust.append(ad, " ", deg);
  const alt = el("p", "v6-onizleme-alt", "");
  alt.id = id + "-alt";
  kutu.append(ust, alt);
  return kutu;
}

/**
 * Mevcut #yeni-form'a (ofis.js) yalnız görünüm öğeleri eklenir: net zeytin önizlemesi ve altta bugünkü sıra özeti.
 * YD17.1 (K5): Sıra İsim → nasıl geldi → kaç çuval → kaç kilo → araçla tartılacak; "Verilecek sıra #N" kaldırıldı.
 */
function yeniKur() {
  const form = $("yeni-form");
  const ayarlar = form ? form.querySelector(".ayarlar") : null;
  if (!form || !ayarlar) {
    return;
  }
  form.classList.add("v6-yeni-form");
  const onizleme = el("details", "v6-yeni-onizleme");
  onizleme.open = true;
  onizleme.append(el("summary", "", "Kayıt özeti"));
  const bilgi = el("p", "kayit-bilgi");
  bilgi.id = "kayit-bilgi";
  onizleme.append(bilgi);
  onizleme.id = "v6-yeni-onizleme";
  onizleme.setAttribute("aria-live", "polite");
  onizleme.append(onizlemeBlogu("v6-yeni-net", "NET ZEYTİN:"));
  ayarlar.append(onizleme);
  // YD46: Telefon, SMS ve QR açıklaması "Ek bilgi" altında kapalı gelir; içinde yazı ya da işaret varsa açık kalır.
  const telGiris = $("y-tel");
  const telKutu = telGiris ? telGiris.parentElement : null;
  const qrNot = form.querySelector(":scope > p.not");
  if (telKutu) {
    const ekBilgi = el("details", "yeni-ek-bilgi");
    ekBilgi.id = "y-ek-bilgi";
    const ekIcerik = el("div", "yeni-ek-bilgi-ic");
    ekBilgi.append(el("summary", "", "Ek bilgi (telefon, SMS, QR)"), ekIcerik);
    telKutu.before(ekBilgi);
    ekIcerik.append(telKutu);
    if (qrNot) {
      ekIcerik.append(qrNot);
    }
    const ekDoluMu = () => {
      const sms = $("y-sms-izin");
      return Boolean((telGiris && telGiris.value.trim()) || (sms && sms.checked));
    };
    const ekDurumGuncelle = () => {
      if (ekDoluMu()) {
        ekBilgi.open = true;
      }
    };
    ekBilgi.open = ekDoluMu();
    ekBilgi.addEventListener("toggle", () => {
      if (!ekBilgi.open && ekDoluMu()) {
        ekBilgi.open = true;
      }
    });
    form.addEventListener("input", ekDurumGuncelle);
    form.addEventListener("change", ekDurumGuncelle);
  }
  const ozet = el("div", "v6-sira-ozeti");
  ozet.id = "v6-sira-ozeti";
  const metin = el("p", "v6-sira-ozeti-metin");
  const yazi = el("span", null, YOK);
  yazi.id = "v6-sira-ozeti-yazi";
  metin.append(el("strong", null, "Bugünkü sıra özeti: "), yazi);
  const canliGit = baglanti("#sira", "Canlı sıraya git →");
  canliGit.id = "v6-canli-sira-git";
  canliGit.addEventListener("click", (olay) => {
    const f = $("yeni-form");
    if (f && !f.classList.contains("gizli")) {
      f.classList.add("gizli");
      // YD17.1 (E3): zaten Canlı sıradaysa adres değişmez; başka sayfadaysa (Büyük düğmeli ekran) bağlantı gider.
      if (document.documentElement.dataset.sayfa === "sira") {
        olay.preventDefault();
      }
    }
  });
  ozet.append(metin, canliGit);
  form.after(ozet);
  // Yalnız okuma: alanlar değişince önizleme yeniden yazılır; form gönderimine ve alanlara dokunulmaz.
  form.addEventListener("input", onizlemeCiz);
  form.addEventListener("change", onizlemeCiz);
}

function kantarAlanlariAcikMi() {
  const kutu = $("yk-kutu");
  const aracli = $("yk-aracli");
  return Boolean(kutu && !kutu.classList.contains("gizli") && aracli && aracli.checked);
}

function onizlemeCiz() {
  const netEl = $("v6-yeni-net");
  if (!netEl) {
    return;
  }
  const secili = document.querySelector('input[name="y-kap"]:checked');
  const seciliKap = secili ? secili.value : "";
  const ayar = u.veri?.ayar;
  const hak = ayar?.hak_orani > 0
    ? "\nHak yağı · %" + Number(ayar.hak_orani).toLocaleString("tr-TR") + " (sıkım sonrası)" : "";

  if (seciliKap === "box") {
    const modEl = document.querySelector('input[name="y-box-tartim"]:checked');
    const box = yeniMusteriBoxHesapla({
      kasa: deger("y-kasa"),
      kg: deger("y-kg"),
      boxTartim: modEl ? modEl.value : "",
      boxDaraKg: ayar?.kabul?.box_dara_kg ?? null,
      brutKg: kantarAlanlariAcikMi() ? deger("yk-brut") : "",
      daraKg: kantarAlanlariAcikMi() ? deger("yk-dara") : "",
    });
    const adetYazi = " · " + (deger("y-kasa") || "Adet eksik");
    if (box.hata) {
      netEl.textContent = YOK;
      $("kayit-bilgi").textContent = (deger("y-ad") || "İsim girilmedi") + "\nBox" + adetYazi + "\nTahmini ücret · Hesaplanamadı" + hak;
      $("v6-yeni-net-alt").textContent = box.hata;
      $("v6-yeni-net-alt").classList.add("uyarili");
    } else {
      const net = { kg: box.netKg, gecici: false, hata: "" };
      netEl.textContent = kg(box.netKg);
      const fiyat = satirBeklenenUcret(net, ayar?.ucret_kg);
      const tutar = fiyat === null ? "Hesaplanamadı" : fiyat.toLocaleString("tr-TR", { style: "currency", currency: "TRY" });
      let tartim = "";
      if (box.mod === "brut") {
        tartim = "\nTartılan " + kg(box.tartilanKg) + " · Dara " + kg(box.daraKg) + " · Net " + kg(box.netKg);
      } else {
        tartim = "\nKutusuz net · " + kg(box.netKg);
      }
      $("kayit-bilgi").textContent = (deger("y-ad") || "İsim girilmedi") + "\nBox" + adetYazi + tartim + "\nTahmini ücret · " + tutar + hak;
      $("v6-yeni-net-alt").textContent = box.uyari ? "⚠ " + box.uyari : box.bilgi;
      $("v6-yeni-net-alt").classList.toggle("uyarili", Boolean(box.uyari));
    }
    const ozet = $("v6-sira-ozeti-yazi");
    if (ozet) {
      ozet.textContent = siraOzetiMetni(u.veri);
    }
    return;
  }

  const alanlar = { kg: deger("y-kg") };
  if (kantarAlanlariAcikMi()) {
    alanlar.brut = deger("yk-brut");
    alanlar.dara = deger("yk-dara");
    alanlar.tahminiDara = deger("yk-tahmini-dara");
  }
  const net = netOnizleme(alanlar);
  netEl.textContent = net.kg === null ? YOK :
    net.gecici ? kg(net.brut) + " brüt · dara bekleniyor" : kg(net.kg);
  // YD24: kap başına kilo ya da toplam olağan dışıysa yazarken görünür (kaydederken yine bir kez sorulur).
  const kap = { kasa: "Kasa", cuval: "Çuval", dokme: "Dökme", box: "Box" }[seciliKap] || "Geliş şekli eksik";
  const adet = kap === "Dökme" ? "" : " · " + (deger("y-kasa") || "Adet eksik");
  const gecerli = net.kg >= 1 && net.kg <= 100000 && !net.hata;
  const fiyat = gecerli ? satirBeklenenUcret(net, ayar?.ucret_kg) : null;
  const tartim = net.brut == null ? "" : "\nBrüt " + kg(net.brut) + " · " +
    (net.dara == null ? "Dara bekleniyor" : (net.gecici ? "Yaklaşık boş araç " : "Dara ") + kg(net.dara));
  const tutar = fiyat === null ? "Hesaplanamadı" : fiyat.toLocaleString("tr-TR", { style: "currency", currency: "TRY" });
  $("kayit-bilgi").textContent = (deger("y-ad") || "İsim girilmedi") + "\n" + kap + adet + tartim + "\nTahmini ücret · " + tutar + hak;
  const uyari = net.kg === null || net.gecici || net.hata ? "" : kasaUyarisi(deger("y-kasa"), net.kg, secili ? secili.value : "kasa");
  $("v6-yeni-net-alt").textContent = net.hata || (uyari ? "⚠ " + uyari : tartim ? "" : net.metin || "kilo girilince hesaplanır");
  $("v6-yeni-net-alt").classList.toggle("uyarili", Boolean(uyari));
  const ozet = $("v6-sira-ozeti-yazi");
  if (ozet) {
    ozet.textContent = siraOzetiMetni(u.veri);
  }
}

// ---------------------------------------------------------------- Teslim ve tahsilat (v6-04)

/** Özet kartı iskeleti (Teslim ve Bitenler ortak): article#<id> içinde etiket, değer, alt satır. */
function ozetKarti(id) {
  const kart = el("article", "v6-ozet-kart");
  kart.id = "v6-kart-" + id;
  kart.dataset.kart = id;
  const h = el("h3", "v6-kart-etiket", "");
  h.id = kart.id + "-ad";
  kart.setAttribute("aria-labelledby", h.id);
  kart.append(h, el("p", "v6-ozet-deger", YOK), el("p", "v6-ozet-alt", ""));
  return kart;
}

function kartlariYaz(liste) {
  for (const k of liste) {
    const kart = $("v6-kart-" + k.id);
    if (!kart) {
      continue;
    }
    kart.querySelector(".v6-kart-etiket").textContent = k.etiket;
    kart.querySelector(".v6-ozet-deger").textContent = k.deger;
    kart.querySelector(".v6-ozet-alt").textContent = k.alt || "";
  }
}

function listeBasligi(id, baslik, alt) {
  const kutu = el("div", "v6-liste-baslik");
  kutu.id = id;
  const sol = el("div");
  sol.append(el("h3", "v6-alt-baslik", baslik), el("p", "v6-liste-alt", alt));
  kutu.append(sol);
  return kutu;
}

/**
 * Teslim sayfası (Bitenler ile aynı kap; tablo ofis.js'te ve CSS ile süzülür): üstte çipler ve üç özet kartı, tablonun
 * üstünde liste başlığı. Çipler mevcut sayfalara gider; "Teslim Et" düğmesi ve #teslim/ID onay sayfası aynen.
 */
function teslimKur(kap) {
  const ust = el("div", "v6-sayfa-ust v6-teslim-ust");
  ust.id = "v6-teslim-ust";
  const cipler = el("nav", "v6-cipler");
  cipler.id = "v6-teslim-cipler";
  cipler.setAttribute("aria-label", "Teslim görünümleri");
  for (const c of TESLIM_CIPLERI) {
    const a = el("a", "v6-cip", c.ad);
    a.href = c.href;
    a.dataset.cip = c.sayfa;
    if (c.kosul) {
      a.dataset.kosul = c.kosul;
    }
    cipler.append(a);
  }
  const kartlar = el("div", "v6-ozet-kartlar");
  kartlar.id = "v6-teslim-kartlar";
  kartlar.append(ozetKarti("teslim-kisi"), ozetKarti("teslim-yag"), ozetKarti("teslim-ucret"));
  const ozet = el("details", "teslim-ozeti");
  ozet.open = window.innerWidth > 768;
  ozet.append(el("summary", "", "Teslim özeti"), kartlar);
  ust.append(cipler, ozet);
  const baslik = listeBasligi("v6-teslim-liste-baslik", "Teslimat bekleyenler listesi", "Sıkımı bitmiş, yağ teslimi ve ödeme bekleyen üreticiler");
  const suzgec = el("div", "v6-cipler v6-teslim-suzgec");
  suzgec.id = "v6-teslim-suzgec";
  suzgec.setAttribute("role", "group");
  suzgec.setAttribute("aria-label", "Teslim bekleyenleri süz");
  for (const c of TESLIM_SUZGECLERI) {
    const b = el("button", "v6-cip", c.ad);
    b.type = "button";
    b.dataset.teslimSuzgec = c.deger;
    b.setAttribute("aria-pressed", c.deger === "" ? "true" : "false");
    b.addEventListener("click", () => teslimSuzgecSec(c.deger));
    suzgec.append(b);
  }
  baslik.append(suzgec);
  kap.prepend(ust, baslik);
}

/** YD23: Teslim süzgeci yalnız görünümdür: <html data-v6-teslim> değerine göre CSS satır gizler. */
function teslimSuzgecSec(deger) {
  if (deger) {
    document.documentElement.dataset.v6Teslim = deger;
  } else {
    delete document.documentElement.dataset.v6Teslim;
  }
  for (const b of document.querySelectorAll("#v6-teslim-suzgec .v6-cip")) {
    b.setAttribute("aria-pressed", b.dataset.teslimSuzgec === (deger || "") ? "true" : "false");
  }
}

/** YD23: süzgeç sayıları; seçili grup boşalırsa süzgeç "Hepsi"ne döner (liste boş görünmesin). */
function teslimSuzgecCiz() {
  const sayilar = teslimSuzgecSayilari(u.veri);
  for (const b of document.querySelectorAll("#v6-teslim-suzgec .v6-cip")) {
    const c = TESLIM_SUZGECLERI.find((x) => x.deger === b.dataset.teslimSuzgec);
    b.textContent = u.veri ? c.ad + " (" + sayilar[c.deger] + ")" : c.ad;
    b.disabled = Boolean(c.deger) && Boolean(u.veri) && sayilar[c.deger] === 0;
  }
  const secili = document.documentElement.dataset.v6Teslim || "";
  if (secili && u.veri && !sayilar[secili]) {
    teslimSuzgecSec("");
  }
}

function teslimCiz() {
  if (!$("v6-teslim-ust")) {
    return;
  }
  const ayar = (u.veri && u.veri.ayar) || {};
  const sira = u.veri && Array.isArray(u.veri.sira) ? u.veri.sira : [];
  const bekleyen = sira.filter(teslimBekliyor).length;
  for (const a of document.querySelectorAll("#v6-teslim-cipler .v6-cip")) {
    const c = TESLIM_CIPLERI.find((x) => x.sayfa === a.dataset.cip);
    // YD19.5 (6): veri gelmeden sayı yazılmaz ("(0)" yanıltıyordu).
    a.textContent = c.sayfa === "teslim" && u.veri ? c.ad + " (" + bekleyen + ")" : c.ad;
    a.classList.toggle("gizli", Boolean(c.kosul) && !ayar[c.kosul]);
    if (u.sayfa === c.sayfa) {
      a.setAttribute("aria-current", "page");
    } else {
      a.removeAttribute("aria-current");
    }
  }
  teslimSuzgecCiz();
  kartlariYaz(teslimOzeti(u.veri, u.cari, u.cariDurum));
}

// ---------------------------------------------------------------- Bitenler (v6-05)

/** Süzgeç yalnız görünümdür: <html data-v6-suzgec> değerine göre CSS tablo satırlarını gizler (ofis.js aynı). */
function suzgecSec(deger) {
  u.suzgec = suzgecDegeri(deger);
  if (u.suzgec) {
    document.documentElement.dataset.v6Suzgec = u.suzgec;
  } else {
    delete document.documentElement.dataset.v6Suzgec;
  }
  for (const b of document.querySelectorAll("#v6-bitenler-cipler .v6-cip")) {
    b.setAttribute("aria-pressed", b.dataset.suzgec === u.suzgec ? "true" : "false");
  }
}

/** YD19.5 (1): aramadan "Bitenler'de göster" basılınca süzgeç "Tümü"ne döner (aranan satır gizli kalmasın). */
export function v6SuzgecSifirla() {
  teslimSuzgecSec("");
  if (u.suzgec) {
    suzgecSec("");
  }
}

function bitenlerKur() {
  const bolum = $("bitenler");
  if (!bolum) {
    return;
  }
  const ust = el("div", "v6-sayfa-ust v6-bitenler-ust");
  ust.id = "v6-bitenler-ust";
  const cipler = el("div", "v6-cipler");
  cipler.id = "v6-bitenler-cipler";
  cipler.setAttribute("role", "group");
  cipler.setAttribute("aria-label", "Bitenleri süz");
  for (const c of BITENLER_SUZGECLERI) {
    const b = el("button", "v6-cip", c.ad);
    b.type = "button";
    b.dataset.suzgec = c.deger;
    b.setAttribute("aria-pressed", c.deger === "" ? "true" : "false");
    b.addEventListener("click", () => suzgecSec(c.deger));
    cipler.append(b);
  }
  const kartlar = el("div", "v6-ozet-kartlar");
  kartlar.id = "v6-bitenler-kartlar";
  kartlar.append(ozetKarti("biten-kisi"), ozetKarti("biten-yag"), ozetKarti("biten-tahsilat"), ozetKarti("biten-hak"));
  const ozet = el("details", "teslim-ozeti");
  ozet.open = window.innerWidth > 768;
  ozet.append(el("summary", "", "Teslim özeti"), kartlar);
  ust.append(cipler, ozet);
  const baslik = listeBasligi("v6-bitenler-liste-baslik", "Tamamlanan işlemler arşivi · Bugün", "Bugün sıkımı biten, teslim edilen ve iptal edilen kayıtlar");
  const gunsonu = baglanti("#gunsonu", "Gün sonu özetine git →");
  gunsonu.id = "v6-gunsonu-git";
  gunsonu.classList.add("gizli");
  baslik.append(gunsonu);
  bolum.before(ust, baslik);
  // Teslim sayfasındaki "Teslim edilenler" çipi Bitenler'i teslim edilenlere süzülmüş açar.
  const teslimEdilen = document.querySelector('#v6-teslim-cipler .v6-cip[data-cip="bitenler"]');
  if (teslimEdilen) {
    teslimEdilen.addEventListener("click", () => suzgecSec("teslim"));
  }
}

function bitenlerCiz() {
  if (!$("v6-bitenler-ust")) {
    return;
  }
  const ayar = (u.veri && u.veri.ayar) || {};
  const sira = u.veri && Array.isArray(u.veri.sira) ? u.veri.sira : [];
  const sayilar = {
    "": sira.filter((s) => s.durum === "bitti" || s.durum === "iptal").length,
    teslim: sira.filter((s) => s.durum === "bitti" && s.teslim).length,
    bitti: sira.filter(teslimBekliyor).length,
    iptal: sira.filter((s) => s.durum === "iptal").length,
  };
  for (const b of document.querySelectorAll("#v6-bitenler-cipler .v6-cip")) {
    const c = BITENLER_SUZGECLERI.find((x) => x.deger === b.dataset.suzgec);
    b.textContent = u.veri ? c.ad + " (" + sayilar[c.deger] + ")" : c.ad;
  }
  const bitenListe = sira.filter((s) => s.durum === "bitti" || s.durum === "iptal");
  const gruplar = bitenleriGrupla(bitenListe, u.veri ? u.veri.gun : null, u.veri && u.veri.ayar ? u.veri.ayar.gun_baslangic : "05:00");
  const baslikKutu = $("v6-bitenler-liste-baslik");
  if (baslikKutu) {
    const h = baslikKutu.querySelector("h3");
    const alt = baslikKutu.querySelector(".v6-liste-alt");
    if (h) {
      h.textContent = gruplar.oncekiler.length ? "Tamamlanan işlemler arşivi · Bugün ve önceki günler" : "Tamamlanan işlemler arşivi · Bugün";
    }
    if (alt) {
      alt.textContent = gruplar.oncekiler.length
        ? "Bugün tamamlananlar üstte; teslim bekleyen önceki günler aşağıda tarihle"
        : "Bugün sıkımı biten, teslim edilen ve iptal edilen kayıtlar";
    }
  }
  const gunsonu = $("v6-gunsonu-git");
  if (gunsonu) {
    gunsonu.classList.toggle("gizli", !(ayar.kasa_acik && ayar.kasa_gunu));
  }
  const kasaSatirlari = u.sayfa === "bitenler" ? kasaBugunSatirlari() : null;
  const kasaDurum = u.sayfa === "bitenler" ? u.kasaDurum : null;
  kartlariYaz(bitenlerOzeti(u.veri, kasaSatirlari, kasaDurum));
}

// ---------------------------------------------------------------- v6Kabuk'un çağırdıkları

/** v6Kabuk → v6Kur: sayfa kapları (panel.js). */
export function v6GunlukKur(kaplar) {
  if (u.kuruldu) {
    return;
  }
  u.kuruldu = true;
  yeniKur();
  const listeKabi = kaplar.get("bitenler");
  if (listeKabi) {
    teslimKur(listeKabi);
  }
  bitenlerKur();
}

/** Sayfa değişince. */
export function v6GunlukSayfa(sayfa, kasaDurum = null) {
  u.sayfa = sayfa;
  u.kasaDurum = kasaDurum;
  onizlemeCiz();
  teslimCiz();
  bitenlerCiz();
}

/** Her /gun yüklemesinden sonra (ek istek yok). */
export function v6GunlukVerisi(veri, cariHareketler = null, kasaDurum = null, cariDurum = null) {
  u.veri = veri || null;
  u.cari = Array.isArray(cariHareketler) ? cariHareketler : null;
  u.kasaDurum = kasaDurum;
  // YD19.4 (B4): cari okunurken Teslim "Beklenen sıkım ücreti" "Yükleniyor…" yazar (v6Kabuk → kasa.cariV6Durumu).
  u.cariDurum = cariDurum;
  onizlemeCiz();
  teslimCiz();
  bitenlerCiz();
}
