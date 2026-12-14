// YD7 — yeni panel düzeni (v6) "Yönetim": menü sadeleştirme, eski yer imlerinin yönlendirmesi, Makine ve bakım (v6-14)
// ve Ayarlar ve tarife (v6-16). Fabrika anahtarı ve Kullanıcılar v6Guvenlik.js'te, Sistem & Kullanım v6Sistem.js'te.
// Yalnız yeni görünümde çalışır: v6Kabuk.js (panel.js kur() içinden) çağırır; eski görünümde ve havuzcuda hiçbir işlevi
// çağrılmaz. Yeni sunucu ucu, istek, şifreleme ya da para yazımı yoktur. Mevcut kartlar (aynı düğüm, id ve dinleyiciyle)
// yalnız aynı sayfa içinde sütun kabına alınır; içerikleri ve akışları değişmez.
import { el } from "./ortak.js";
import { v6HataYaz, v6IcKap, v6Izle, v6Oge } from "./v6Para.js";
import { v6KayitlarAc } from "./v6Rapor.js";
import { V6_GIZLI_OGELER, V6_MENU_ADLARI, YD4_GELECEK, modulSatirlari, v6SayfaAdi, v6Yonlendirme } from "./v6YonetimHesap.js";
import { MASRAF_DOKUM, masrafDokumuGosterilsinMi, v6MenuAnaOgesi } from "./v6YonetimHesap.js";
import { v6GuvenlikKur, v6GuvenlikVerisi } from "./v6Guvenlik.js";
import { v6SistemKur, v6SistemSayfa, v6SistemVerisi } from "./v6Sistem.js";

const y = { kuruldu: false, veri: null, sol: null, sag: null, moduller: null };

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
  anaOgeIsaretle();
}

/** Gizli öğenin sayfası açıkken (Masraflar) menüde ana öğe (Kasa) seçili görünür. */
function anaOgeIsaretle() {
  const ana = v6MenuAnaOgesi(document.documentElement.dataset.sayfa);
  if (!ana) {
    return;
  }
  const oge = document.querySelector('.panel-oge[data-oge="' + ana + '"]');
  if (oge && oge.getAttribute("aria-current") !== "page") {
    oge.setAttribute("aria-current", "page");
  }
}

// ---------------------------------------------------------------- Kasa: dönemlik masraf dökümü bağlantısı (karar M/a)

/**
 * kasaDefteri.js Kasa sayfasını her çizişte: "Masraflar" süzgeci basılıysa süzgeç çubuğunun ardına #masraflar
 * bağlantısı. Bağlantı süzgeç çubuğunun yanına (kabın doğrudan altına değil) konur; v6Para kasaIsle'nin temizliği
 * yalnız kabın doğrudan altındaki v6 öğelerini siler. kasaDefteri.js'e dokunulmaz; kayıt yazılmaz.
 */
function kasaIsle(kap) {
  const suz = kap.querySelector(".panel-kasa-suz");
  if (!suz || !suz.parentElement) {
    return;
  }
  const dugmeler = Array.from(suz.querySelectorAll("button")).map((b) => ({ filtre: b.dataset.filtre, basili: b.getAttribute("aria-pressed") === "true" }));
  const mevcut = suz.parentElement.querySelector(".v6-masraf-dokum");
  if (!masrafDokumuGosterilsinMi(dugmeler)) {
    if (mevcut) {
      mevcut.remove();
    }
    return;
  }
  if (mevcut) {
    return;
  }
  const a = v6Oge("a", "v6-git v6-masraf-dokum", MASRAF_DOKUM.ad);
  a.id = "v6-masraf-dokum";
  a.href = MASRAF_DOKUM.href;
  suz.after(a);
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

// ---------------------------------------------------------------- Ayarlar ve tarife (v6-16)

const SOL_KARTLAR = ["ayar-form", "kasa-ayar-kart", "dolum-ayar-kart", "kantar-ayar-kart", "kabul-ayar-kart", "arac-ayar-kart", "bakim-ayar-kart"];
const SAG_KARTLAR = ["v6-moduller", "yetki-kart", "personel-kart", "sms-ayar-kart", "v6-yd4"];

function sutun(id) {
  const s = v6Oge("div", "v6-ayar-sutun");
  s.id = id;
  return s;
}

function modulKarti() {
  const kart = v6Oge("section", "kart v6-moduller");
  kart.id = "v6-moduller";
  const h = el("h3", "v6-kart-baslik", "Aktif modüller");
  h.id = "v6-moduller-baslik";
  kart.setAttribute("aria-labelledby", h.id);
  kart.append(h, el("ul", "v6-modul-liste"));
  return kart;
}

function modulCiz() {
  const liste = y.moduller ? y.moduller.querySelector(".v6-modul-liste") : null;
  if (!liste) {
    return;
  }
  liste.textContent = "";
  for (const m of modulSatirlari(y.veri ? y.veri.ayar : null)) {
    const li = el("li", "v6-modul");
    li.dataset.modul = m.kod;
    const govde = el("div", "v6-modul-govde");
    govde.append(el("strong", null, m.ad), el("p", "not", m.alt));
    const sag = el("div", "v6-modul-sag");
    sag.append(el("span", "v6-durum " + (m.acik ? "acik" : "kapali"), m.durum));
    if (m.kart && $(m.kart)) {
      const git = el("button", "v6-git-dugme", "Ayara git →");
      git.type = "button";
      git.addEventListener("click", () => $(m.kart).scrollIntoView({ block: "start" }));
      sag.append(git);
    }
    li.append(govde, sag);
    liste.append(li);
  }
}

function yd4Karti() {
  const kart = v6Oge("section", "kart v6-yd4");
  kart.id = "v6-yd4";
  kart.append(el("h3", "v6-kart-baslik", "Yoğunluk ve kapasite önerisi"), el("p", "not", YD4_GELECEK));
  return kart;
}

/** Kartlar sütunlara yerleşir; sonradan eklenen kart (yetki.js #yetki-kart'ı formun ardına koyar) sağa alınır. */
function ayarYerlestir() {
  if (!y.sol || !y.sag) {
    return;
  }
  for (const id of SOL_KARTLAR) {
    const k = $(id);
    if (k && k.parentElement !== y.sol) {
      y.sol.append(k);
    }
  }
  const sag = SAG_KARTLAR.map((id) => $(id)).filter(Boolean);
  const yerinde = sag.every((k, i) => k.parentElement === y.sag && y.sag.children[i] === k);
  if (!yerinde) {
    y.sag.append(...sag);
  }
}

function ayarlarKur(kaplar) {
  const kap = kaplar.get("ayarlar");
  if (!kap) {
    return;
  }
  kap.classList.add("v6-ayarlar");
  const form = $("ayar-form");
  if (form) {
    const h = v6Oge("h3", "v6-kart-baslik", "Kapasite, vardiya ve sıkım tarifesi");
    form.prepend(h);
  }
  y.sol = sutun("v6-ayar-sol");
  y.sag = sutun("v6-ayar-sag");
  y.moduller = modulKarti();
  kap.prepend(y.sol, y.sag);
  y.sag.append(y.moduller);
  ayarYerlestir();
  y.sag.append(yd4Karti());
  ayarYerlestir();
  if (typeof MutationObserver === "undefined") {
    return;
  }
  const g = new MutationObserver(() => guvenli("ayarlar", ayarYerlestir));
  g.observe(y.sol, { childList: true });
  g.observe(kap, { childList: true });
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
  guvenli("kasa", () => {
    const kap = v6IcKap(kaplar, "kasa");
    if (kap) {
      v6Izle(kap, "masraf dökümü", kasaIsle);
    }
  });
  guvenli("bakım", () => {
    const kap = v6IcKap(kaplar, "bakim");
    if (kap) {
      v6Izle(kap, "bakım", bakimIsle);
    }
  });
  guvenli("ayarlar", () => ayarlarKur(kaplar));
  guvenli("anahtar ve kullanıcılar", () => v6GuvenlikKur(kaplar));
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
  guvenli("ayarlar", () => {
    ayarYerlestir();
    modulCiz();
  });
  guvenli("anahtar ve kullanıcılar", () => v6GuvenlikVerisi(veri, anahtarDurumu));
  guvenli("sistem", () => v6SistemVerisi(veri));
}
