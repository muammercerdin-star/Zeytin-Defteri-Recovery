// YD1 — Yönetim yetkisi (ofis ekranı). Sunucu kuralı cloud/zeytin-sira/src/yetki.mjs'tedir; bu dosya yalnız görünüm:
// - Ayarlar'da "Yönetim yetkisi" kartı (patron düzenler; ofiste salt okunur açıklama).
// - yonetim_patron = 1 ve oturum patron değilse kısıtlı ekranlardaki düğmeler GİZLENMEZ, pasif olur ve yanlarında
//   "Bu ayarı yalnız patron değiştirebilir." yazar. Menü öğeleri ve okuma açık kalır.
// - Açık kalanlar: kişinin kendi satırındaki "Şifre değiştir", anahtarı bu tarayıcıya yükleme (parola / QR okutma),
//   günlük iş. Sunucu zaten 403 verir; bu yalnız kullanıcıya önceden söylemek içindir.
// Varsayılan (0) ya da göç yokken hiçbir düğmeye dokunulmaz.
import { api, el } from "./ortak.js";

export const YETKI_MESAJI = "Bu ayarı yalnız patron değiştirebilir.";

/** Kısıtlı ekranlar: kap seçicisi + içindeki pasif olacak denetimler. Saf veri; testte sınanır. */
export const KISITLI_KAPLAR = [
  { kap: "#ayar-form", denetim: "input, select, textarea, button" },
  { kap: "#kullanici-form", denetim: "input, select, textarea, button" },
  { kap: "#kullanici-liste", denetim: '.kullanici-satir:not([data-ben="1"]) button' },
  { kap: "#anahtar-icerik", denetim: "button" },
  { kap: "#kasa-ayar-kart", denetim: "input, select, textarea, button" },
  { kap: "#kantar-ayar-kart", denetim: "button" },
  { kap: "#bakim-ayar-kart", denetim: "input, select, textarea, button" },
  { kap: "#istasyon-kart", denetim: "input, select, textarea, button" },
  { kap: "#kabul-ayar-kart", denetim: "input, select, textarea, button" },
  { kap: "#sms-ayar-kart", denetim: "input, select, textarea, button" },
  { kap: "#bakim-kap", denetim: "#bakim-makine-ekle, button.panel-bakim-mini" },
];

/** Eski görünümdeki kantar aç/kapa düğmesi (ayrı kartta değil). */
const TEK_DUGMELER = ["#kantar-ayar-dugme-eski"];

const y = {
  veri: null,
  yenile: null,
  gozcu: null,
  bekliyor: false,
  mesaj: "",
};

/** Kısıt bu oturumda geçerli mi: yonetim_patron = 1 ve oturum patron değil. */
export function yetkiKisitliMi(veri) {
  const yetki = veri && veri.yetki;
  if (!yetki || !yetki.goc) {
    return false;
  }
  return Number(yetki.yonetim_patron) === 1 && yetki.ben_patron !== true;
}

/**
 * Anahtar kartında kısıtlanan düğme mi: yalnız sunucuya iz yazan "Fabrika anahtarı oluştur" ve "Anahtarı yenile"
 * (tehlike sınıfı, onay metni değişse de) ile anahtarı DIŞARI veren "Havuzcu telefonuna aktar" ve "Kurtarma kartı"
 * (YD39). "Gizle", "Kurtarma kartını okut" ve parola "Kaydet" (bu tarayıcıya yükleme) açık kalır.
 */
export function anahtarDugmesiKisitliMi(metin, tehlike) {
  if (tehlike) {
    return true;
  }
  const m = String(metin || "").trim();
  return m === "Fabrika anahtarı oluştur" || m === "Kurtarma kartı" || m.startsWith("Havuzcu telefonuna aktar");
}

/** Kartta gösterilecek metinler (saf). */
export function kartMetni(yetki) {
  if (!yetki || !yetki.goc) {
    return { durum: "Veritabanı güncellemesi (goc-yetki.sql) henüz uygulanmadı; ofis de yönetebilir (bugünkü gibi).", duzenlenir: false };
  }
  const yalnizPatron = Number(yetki.yonetim_patron) === 1;
  const durum = yalnizPatron ? "Şu an: yönetim işleri yalnız patronda." : "Şu an: ofis de yönetebilir (varsayılan).";
  return { durum, duzenlenir: yetki.ben_patron === true };
}

function kok() {
  return document.documentElement;
}

function pasifYap(e) {
  if (e.dataset.yetkiPasif === "1") {
    if (!e.disabled) {
      e.disabled = true;
    }
    return;
  }
  if (e.disabled) {
    return;
  }
  e.disabled = true;
  e.dataset.yetkiPasif = "1";
  e.setAttribute("aria-disabled", "true");
  e.title = YETKI_MESAJI;
}

function etkinYap(e) {
  e.disabled = false;
  delete e.dataset.yetkiPasif;
  e.removeAttribute("aria-disabled");
  e.removeAttribute("title");
}

function notEkle(kap) {
  if (!kap || kap.querySelector(":scope > .yetki-not")) {
    return;
  }
  const not = el("p", "not yetki-not", YETKI_MESAJI);
  const baslik = kap.querySelector(":scope > h2, :scope > h3");
  if (baslik) {
    baslik.after(not);
    return;
  }
  kap.prepend(not);
}

function notKabi(kap) {
  if (kap.id === "kullanici-liste" || kap.id === "kullanici-form" || kap.id === "anahtar-icerik") {
    return kap.parentElement;
  }
  return kap;
}

function denetimler(hedef, kap) {
  const liste = [...kap.querySelectorAll(hedef.denetim)];
  if (hedef.kap !== "#anahtar-icerik") {
    return liste;
  }
  return liste.filter((b) => anahtarDugmesiKisitliMi(b.textContent, b.classList.contains("tehlike")));
}

function kisitla() {
  for (const hedef of KISITLI_KAPLAR) {
    const kap = document.querySelector(hedef.kap);
    if (!kap) {
      continue;
    }
    const liste = denetimler(hedef, kap);
    for (const e of liste) {
      pasifYap(e);
    }
    if (liste.length > 0) {
      notEkle(notKabi(kap));
    }
  }
  for (const secici of TEK_DUGMELER) {
    const b = document.querySelector(secici);
    if (b) {
      pasifYap(b);
      notEkle(b.parentElement);
    }
  }
}

function serbestBirak() {
  for (const e of document.querySelectorAll('[data-yetki-pasif="1"]')) {
    etkinYap(e);
  }
  for (const not of document.querySelectorAll(".yetki-not")) {
    not.remove();
  }
}

function uygula() {
  y.bekliyor = false;
  const kisitli = yetkiKisitliMi(y.veri);
  kok().classList.toggle("yetki-yalniz-patron", kisitli);
  if (kisitli) {
    kisitla();
    return;
  }
  if (document.querySelector('[data-yetki-pasif="1"], .yetki-not')) {
    serbestBirak();
  }
}

function zamanla() {
  if (y.bekliyor) {
    return;
  }
  y.bekliyor = true;
  queueMicrotask(uygula);
}

/** Kısıtlı kartlar kendini yeniden çizdiği için DOM değişince yeniden uygulanır (kendi değişikliği bir tur sürer). */
function gozcuKur() {
  if (y.gozcu) {
    return;
  }
  y.gozcu = new MutationObserver(zamanla);
  y.gozcu.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled"] });
}

async function kaydet(deger) {
  const r = await api("/api/yaghane/ayar", "PUT", { yonetim_patron: deger }).catch(() => null);
  if (!r || r.status !== 200) {
    y.mesaj = (r && r.body && r.body.mesaj) || "İnternet yok; yönetim yetkisi değişmedi.";
    kartCiz();
    return;
  }
  y.mesaj = deger === 1 ? "Kaydedildi: yönetim işleri artık yalnız patronda." : "Kaydedildi: ofis de yönetebilir.";
  if (y.yenile) {
    await y.yenile();
  }
}

function secenek(ad, deger, metin, secili, pasif) {
  const etiket = el("label", "yetki-secenek");
  const giris = el("input");
  giris.type = "radio";
  giris.name = ad;
  giris.value = String(deger);
  giris.checked = secili;
  giris.disabled = pasif;
  etiket.append(giris, el("span", null, metin));
  return etiket;
}

function kartIcerigi(kart, yetki) {
  const m = kartMetni(yetki);
  kart.textContent = "";
  const h = el("h2", null, "Yönetim yetkisi");
  h.id = "yetki-baslik";
  kart.append(h);
  kart.append(el("p", "not", "\"Yalnız patron\" seçilirse kullanıcı ekleme/silme, başkasının şifresi, ayarlar ve tarife, kasa/kantar/bakım/SMS açma-kapama, teneke fiyatı, fabrika anahtarı ve makine tanımı yalnız patron hesabıyla değişir. Günlük iş (sıra, teslim, kasa, masraf, gün sonu, duraklatma) ve okuma herkese açık kalır; herkes kendi şifresini değiştirebilir."));
  const durum = el("p", "yetki-durum", m.durum);
  durum.id = "yetki-durum";
  kart.append(durum);
  if (!yetki || !yetki.goc) {
    return;
  }
  const yalnizPatron = Number(yetki.yonetim_patron) === 1;
  const form = el("form", "yetki-form");
  form.id = "yetki-form";
  const grup = el("fieldset");
  grup.append(el("legend", null, "Kim yönetebilir?"));
  grup.append(secenek("yetki-secim", 0, "Ofis de yönetebilir (varsayılan)", !yalnizPatron, !m.duzenlenir));
  grup.append(secenek("yetki-secim", 1, "Yalnız patron", yalnizPatron, !m.duzenlenir));
  form.append(grup);
  if (m.duzenlenir) {
    const d = el("div", "dugmeler");
    const b = el("button", "ana", "Kaydet");
    b.type = "submit";
    b.id = "yetki-kaydet";
    d.append(b);
    form.append(d);
    form.addEventListener("submit", (olay) => {
      olay.preventDefault();
      const secili = form.querySelector('input[name="yetki-secim"]:checked');
      kaydet(secili && secili.value === "1" ? 1 : 0);
    });
  } else {
    form.append(el("p", "not yetki-salt-okunur", YETKI_MESAJI));
  }
  kart.append(form);
  if (y.mesaj) {
    const bilgi = el("p", "not", y.mesaj);
    bilgi.setAttribute("role", "status");
    kart.append(bilgi);
  }
}

/** Kart eski görünümde yalnız patrona ya da kısıt açıkken görünür; varsayılan ofis ekranı aynı kalır. */
export function kartGorunurMu(veri, yeniGorunum) {
  if (yeniGorunum) {
    return true;
  }
  const yetki = veri && veri.yetki;
  if (!yetki || !yetki.goc) {
    return false;
  }
  return yetki.ben_patron === true || Number(yetki.yonetim_patron) === 1;
}

function kartCiz() {
  const form = document.getElementById("ayar-form");
  if (!form) {
    return;
  }
  let kart = document.getElementById("yetki-kart");
  const gorunur = kartGorunurMu(y.veri, kok().classList.contains("yeni-panel"));
  if (!gorunur) {
    if (kart) {
      kart.remove();
    }
    return;
  }
  if (!kart) {
    kart = el("section", "kart yetki-kart");
    kart.id = "yetki-kart";
    kart.setAttribute("aria-labelledby", "yetki-baslik");
    form.after(kart);
  }
  kartIcerigi(kart, y.veri && y.veri.yetki);
}

/** ofis.js her /gun yüklemesinden sonra çağırır. yenile: listeyi yeniden yükleyen işlev (ofis.js yukle). */
export function yetkiCiz(veri, yenile) {
  if (veri && veri.destek !== true && veri.cihaz && veri.cihaz.rol === "kantar") {
    return;
  }
  try {
    y.veri = veri || null;
    y.yenile = yenile || null;
    kartCiz();
    uygula();
    if (yetkiKisitliMi(y.veri)) {
      gozcuKur();
    }
  } catch (e) {
    kok().dataset.yetkiHata = String((e && e.name) || "Hata");
  }
}
