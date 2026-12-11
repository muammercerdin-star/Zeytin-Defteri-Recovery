// YD7 — yeni panel düzeni (v6) "Yönetim": menü sadeleştirme, eski yer imlerinin yönlendirmesi, Makine ve bakım (v6-14)
// ve Ayarlar ve tarife (v6-16). Fabrika anahtarı ve Kullanıcılar v6Guvenlik.js'te, Sistem & Kullanım v6Sistem.js'te.
// Yalnız yeni görünümde çalışır: v6Kabuk.js (panel.js kur() içinden) çağırır; eski görünümde ve havuzcuda hiçbir işlevi
// çağrılmaz. Yeni sunucu ucu, istek, şifreleme ya da para yazımı yoktur. Mevcut kartlar (aynı düğüm, id ve dinleyiciyle)
// yalnız aynı sayfa içinde sütun kabına alınır; içerikleri ve akışları değişmez.
import { v6HataYaz, v6IcKap, v6Izle, v6Oge } from "./v6Para.js";
import { v6KayitlarAc } from "./v6Rapor.js";
import { V6_GIZLI_OGELER, V6_MENU_ADLARI, v6SayfaAdi, v6Yonlendirme } from "./v6YonetimHesap.js";
import { v6SistemKur, v6SistemSayfa, v6SistemVerisi } from "./v6Sistem.js";

const y = { kuruldu: false, veri: null };

function $(id) {
  return document.getElementById(id);
}

function guvenli(yer, is) {
  try {
    is();
  } catch (e) {
    v6HataYaz(yer, e);
  }
}

// ---------------------------------------------------------------- menü ve yönlendirme

/** Menü her çizildiğinde: yeni adlar yazılır, gizli öğeler işaretlenir (MENU dizisi ve panel.js değişmez). */
function menuDuzenle() {
  for (const [id, ad] of Object.entries(V6_MENU_ADLARI)) {
    const oge = document.querySelector('.panel-oge[data-oge="' + id + '"] .panel-oge-ad');
    if (oge && oge.textContent !== ad) {
      oge.textContent = ad;
    }
  }
  for (const id of V6_GIZLI_OGELER) {
    const oge = document.querySelector('.panel-oge[data-oge="' + id + '"]');
    if (oge && oge.parentElement) {
      oge.parentElement.classList.add("v6-menu-gizli");
    }
  }
}

function menuGozcusu() {
  const nav = $("panel-nav");
  if (!nav || typeof MutationObserver === "undefined") {
    return;
  }
  const g = new MutationObserver(() => guvenli("menü", menuDuzenle));
  g.observe(nav, { childList: true, subtree: true });
}

/**
 * Eski yer imi (#kayitlar) yeni yerine: adres replaceState ile değişir. panel.js'in hashchange dinleyicisi bundan
 * SONRA kayıtlıdır (v6Kur, kur() içinde dinleyiciden önce çağrılır); o yeni adresi okur. İlk açılışta da aynı.
 */
function yonlendir() {
  const h = v6Yonlendirme(window.location.hash);
  if (!h) {
    return;
  }
  if (h.sekme === "kayitlar") {
    v6KayitlarAc();
  }
  history.replaceState(null, "", "#" + h.sayfa);
}

/** Kayıtlar kartı (ofis.html .rapor-kart; ofis.js id'lerle çizer) Raporlar sayfasının dış kabına alınır. */
function kayitlarTasi(kaplar) {
  const eski = kaplar.get("kayitlar");
  const rapor = kaplar.get("rapor");
  const kart = eski ? eski.querySelector(".rapor-kart") : null;
  if (!kart || !rapor) {
    return;
  }
  kart.classList.add("v6-kayitlar-kart");
  rapor.append(kart);
}

// ---------------------------------------------------------------- Makine ve bakım (v6-14)

/** bakim.js sayfayı her çizişte: kaba sınıf (sıra, iki sütun ve rozetler CSS'te). Yeni öğe yok. */
function bakimIsle(kap) {
  kap.classList.add("v6-bakim");
}

// ---------------------------------------------------------------- v6Kabuk.js'in çağırdıkları

/** Sayfa başlığı v6 adıyla (yalnız yeni adı olan sayfada; panel.js ustBaslik'ten sonra). */
function baslikDuzelt(sayfa) {
  const ad = v6SayfaAdi(sayfa);
  if (!ad) {
    return;
  }
  const baslik = $("panel-baslik");
  const telefon = $("panel-telefon-baslik");
  if (baslik && baslik.textContent !== ad) {
    baslik.textContent = ad;
  }
  if (telefon && telefon.textContent !== ad) {
    telefon.textContent = ad;
  }
  document.title = ad + " · Yağhane paneli";
}

/** v6Kur'dan bir kez (kaplar: sayfa kimliği → sayfa kabı). */
export function v6YonetimKur(kaplar) {
  if (y.kuruldu || !kaplar) {
    return;
  }
  y.kuruldu = true;
  guvenli("yönlendirme", () => {
    yonlendir();
    window.addEventListener("hashchange", () => guvenli("yönlendirme", yonlendir));
    menuGozcusu();
    kayitlarTasi(kaplar);
  });
  guvenli("bakım", () => {
    const kap = v6IcKap(kaplar, "bakim");
    if (kap) {
      v6Izle(kap, "bakım", bakimIsle);
    }
  });
  guvenli("sistem", () => v6SistemKur(kaplar));
}

/** v6Sayfa'dan: sayfa başlığının v6 adı (Sistem & Kullanım). */
export function v6YonetimSayfa(sayfa) {
  if (!y.kuruldu) {
    return;
  }
  guvenli("menü", menuDuzenle);
  guvenli("başlık", () => baslikDuzelt(sayfa));
  guvenli("sistem", () => v6SistemSayfa(sayfa));
}

/** v6Verisi'nden (aynı /gun cevabı; ek istek yok). */
export function v6YonetimVerisi(veri, anahtarDurumu) {
  if (!y.kuruldu) {
    return;
  }
  y.veri = veri || null;
  guvenli("başlık", () => baslikDuzelt(document.documentElement.dataset.sayfa));
  guvenli("sistem", () => v6SistemVerisi(veri));
}
