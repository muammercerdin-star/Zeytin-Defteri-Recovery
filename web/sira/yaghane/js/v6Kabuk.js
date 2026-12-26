// YD5 — yeni panel düzeni (v6), ortak kabuk. Yalnız yeni görünümde çalışır: panel.js düzeni kurduktan sonra v6Kur'u,
// sayfa değişince v6Sayfa'yı, her /gun yüklemesinden sonra v6Verisi'ni çağırır. Eski görünümde panel.js kur()'u hiç
// çalıştırmadığı için bu dosyanın hiçbir işlevi çağrılmaz. İş mantığı yoktur: mevcut öğeler (aynı id'lerle) yerinden
// taşınır, sınıf/öznitelik konur. v6'daki bir hata paneli bozmasın diye her giriş try/catch içindedir.
import { v6GostergeKur, v6GostergeSayfa, v6GostergeVerisi } from "./v6Gosterge.js";
import { v6GunlukKur, v6GunlukSayfa, v6GunlukVerisi } from "./v6Gunluk.js";
// YD17.3 (H7): Bitenler "Kapanan tahsilat" kartı için salt okunur kasa okuma durumu.
import { kasaBugunDurumu } from "./kasaDefteri.js";
import { cariV6Durumu } from "./kasa.js";
// YD6: para ve stok sayfaları (gün sonu, kasa, yağ deposu, teneke-bidon, pirina, raporlar).
import { v6ParaKur, v6ParaVerisi } from "./v6Para.js";
// YD7: yönetim sayfaları (makine, ayarlar, anahtar, kullanıcılar, sistem) ve menü sadeleştirme.
import { v6YonetimKur, v6YonetimSayfa, v6YonetimVerisi } from "./v6Yonetim.js";

const k = { kuruldu: false, gozcu: null, yeniAcik: false, eskiBaslik: "" };

function $(id) {
  return document.getElementById(id);
}

function kok() {
  return document.documentElement;
}

/** v6 hatası yutulur (konsola kişisel veri yazılmaz kuralı); son hata yalnız <html data-v6-hata> içinde yer adıyla. */
function hataYaz(yer, e) {
  kok().dataset.v6Hata = yer + (e && e.name ? ":" + e.name : "");
}

/** Arama kutusu (mevcut .ara-kutu, id "ara") üst şeritten başlığın altındaki tam genişlik satıra taşınır. */
function aramaSatiriKur() {
  const ust = document.querySelector(".panel-ust");
  const araKutu = document.querySelector(".panel-araclar .ara-kutu");
  if (!ust || !araKutu) {
    return;
  }
  const satir = document.createElement("div");
  satir.className = "v6-ara-satir";
  satir.id = "v6-ara-satir";
  satir.append(araKutu);
  ust.after(satir);
}

// ---------------------------------------------------------------- Yeni müşteri modu

function yeniFormuAcikMi() {
  const form = $("yeni-form");
  if (!form) {
    return false;
  }
  return !form.classList.contains("gizli") && kok().dataset.sayfa === "sira";
}

function menuIsaretle(acik) {
  const yeni = document.querySelector('.panel-oge[data-oge="yeni"]');
  const sira = document.querySelector('.panel-oge[data-oge="sira"]');
  if (acik) {
    if (yeni) {
      yeni.setAttribute("aria-current", "page");
    }
    if (sira) {
      sira.removeAttribute("aria-current");
    }
    return;
  }
  if (yeni) {
    yeni.removeAttribute("aria-current");
  }
  if (sira && kok().dataset.sayfa === "sira") {
    sira.setAttribute("aria-current", "page");
  }
}

function baslikYaz(acik) {
  const baslik = $("panel-baslik");
  const telefon = $("panel-telefon-baslik");
  if (!baslik) {
    return;
  }
  if (acik) {
    if (baslik.textContent !== "Yeni müşteri") {
      k.eskiBaslik = baslik.textContent;
    }
    document.title = "Yeni müşteri · Yağhane paneli";
    baslik.textContent = "Yeni müşteri";
    if (telefon) {
      telefon.textContent = "Yeni müşteri";
    }
    return;
  }
  if (baslik.textContent === "Yeni müşteri" && k.eskiBaslik) {
    document.title = k.eskiBaslik + " · Yağhane paneli";
    baslik.textContent = k.eskiBaslik;
    if (telefon) {
      telefon.textContent = k.eskiBaslik;
    }
  }
}

/**
 * Yeni müşteri formu Canlı sıra sayfasında açıkken v6'daki gibi ayrı sayfa görünür: html.v6-yeni-acik (CSS sıra
 * içeriğini gizler), menüde "Yeni müşteri" seçili, başlık "Yeni müşteri". Yönlendirme (#yeni → #sira) değişmez.
 */
function yeniModu() {
  const acik = yeniFormuAcikMi();
  const degisti = acik !== k.yeniAcik;
  k.yeniAcik = acik;
  kok().classList.toggle("v6-yeni-acik", acik);
  if (acik || degisti) {
    menuIsaretle(acik);
    baslikYaz(acik);
  }
}

function yeniGozcusuKur() {
  const form = $("yeni-form");
  if (!form || typeof MutationObserver === "undefined") {
    return;
  }
  k.gozcu = new MutationObserver(() => {
    try {
      yeniModu();
    } catch (e) {
      hataYaz("yeni müşteri", e);
    }
  });
  k.gozcu.observe(form, { attributes: true, attributeFilter: ["class"] });
}

// ---------------------------------------------------------------- panel.js'in çağırdıkları

/** panel.js kur() düzeni kurduktan sonra bir kez (kaplar: sayfa kimliği → sayfa kabı). */
export function v6Kur(kaplar) {
  if (k.kuruldu) {
    return;
  }
  k.kuruldu = true;
  kok().classList.add("v6");
  try {
    aramaSatiriKur();
    yeniGozcusuKur();
  } catch (e) {
    hataYaz("kabuk", e);
  }
  try {
    v6GostergeKur(kaplar.get("ozet"));
  } catch (e) {
    hataYaz("gösterge", e);
  }
  try {
    v6GunlukKur(kaplar);
  } catch (e) {
    hataYaz("günlük iş", e);
  }
  try {
    v6ParaKur(kaplar);
  } catch (e) {
    hataYaz("para ve stok", e);
  }
  try {
    v6YonetimKur(kaplar);
  } catch (e) {
    hataYaz("yönetim", e);
  }
}

/** panel.js sayfaGoster sonunda (seçili menü ve başlık yazıldıktan sonra). */
export function v6Sayfa(sayfa) {
  if (!k.kuruldu) {
    return;
  }
  try {
    yeniModu();
    v6GostergeSayfa(sayfa);
    v6GunlukSayfa(sayfa, kasaBugunDurumu());
  } catch (e) {
    hataYaz("sayfa", e);
  }
  try {
    v6YonetimSayfa(sayfa);
  } catch (e) {
    hataYaz("yönetim sayfa", e);
  }
}

/** panel.js panelVerisi sonunda (aynı /api/yaghane/gun cevabı; ek istek yok). */
export function v6Verisi(veri, anahtarDurumu, cariHareketler = null) {
  if (!k.kuruldu) {
    return;
  }
  try {
    yeniModu();
    v6GostergeVerisi(veri, anahtarDurumu, cariHareketler);
    v6GunlukVerisi(veri, cariHareketler, kasaBugunDurumu(), cariV6Durumu());
    v6ParaVerisi(veri);
  } catch (e) {
    hataYaz("veri", e);
  }
  try {
    v6YonetimVerisi(veri, anahtarDurumu);
  } catch (e) {
    hataYaz("yönetim veri", e);
  }
}
