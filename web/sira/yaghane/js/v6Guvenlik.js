// YD7 — yeni panel düzeni (v6) "Yönetim": Fabrika anahtarı (v6-17) ve Kullanıcılar (v6-18). v6Yonetim.js kurar (yalnız
// yeni görünüm). Mevcut #anahtar-kart (QR/parola aktarımı, parola ile yükleme, iki adımlı "Anahtarı yenile") ve
// #kullanici-kart (liste, Şifre değiştir, Sil, Kullanıcı ekle; YD1 pasif düğmeleri) ofis.js'te aynen çizilir; burada
// yalnız yanlarına salt görünüm kartları (data-v6) ve satırlara rozet eklenir. Şifreleme, anahtar akışı, istek yoktur.
// Hesap pasifleştirme düğmesi yoktur (sunucu ucu yok). Kâğıda kurtarma çıktısı ve anahtar dosyası indirme yoktur (karar R1).
import { el } from "./ortak.js";
import { v6Oge } from "./v6Para.js";
import { SIFRELI_KAPSAM, YENILEME_UYARISI, YOK, anahtarDurumMetni, parmakIziYaz } from "./v6YonetimHesap.js";

const g = { durum: null, cihaz: null, veri: null, anahtarDurumu: null };

function $(id) {
  return document.getElementById(id);
}

function kart(id, baslik, sinif) {
  const k = v6Oge("section", "kart v6-yonetim-kart" + (sinif ? " " + sinif : ""));
  k.id = id;
  const h = el("h3", "v6-kart-baslik", baslik);
  h.id = id + "-baslik";
  k.setAttribute("aria-labelledby", h.id);
  k.append(h);
  return k;
}

// ---------------------------------------------------------------- Fabrika anahtarı (v6-17)

function durumKarti() {
  const k = kart("v6-anahtar-durum", "Anahtar ve sıfır bilgi şifreleme durumu");
  k.append(el("div", "v6-anahtar-bant bekle", YOK));
  k.append(el("p", null, "Müşteri isimleri, plakalar ve tutarlar bu anahtarla bu bilgisayarda ve havuzcunun telefonunda şifrelenir. Sunucu okuyamaz; sunucuda yalnız anahtarın parmak izi durur. Anahtar giriş şifresinden ayrıdır; kaybolursa şifreli bilgiler okunamaz, sıra çalışmaya devam eder."));
  const iz = el("p", "v6-anahtar-iz");
  iz.append(el("span", null, "Parmak izi (doğrulama kodu): "), el("code", "v6-iz", YOK));
  k.append(iz);
  k.append(el("p", "v6-alt-baslik", "Şifrelenen bilgiler"));
  const cipler = el("ul", "v6-kapsam");
  for (const metin of SIFRELI_KAPSAM) {
    cipler.append(el("li", "v6-kapsam-cip", "✓ " + metin));
  }
  k.append(cipler);
  return k;
}

function cihazKarti() {
  const k = kart("v6-anahtar-cihazlar", "Anahtar yüklü cihazlar");
  const liste = el("ul", "v6-cihaz-liste");
  const bu = el("li", "v6-cihaz");
  bu.append(el("strong", null, "Bu bilgisayar"), el("span", "v6-durum bekle", YOK));
  const oteki = el("li", "v6-cihaz");
  oteki.append(el("strong", null, "Öteki cihazlar (havuzcu telefonu, tablet)"), el("span", "v6-durum kapali", YOK));
  liste.append(bu, oteki);
  k.append(liste, el("p", "not", "Anahtarın hangi cihazlara aktarıldığı hiçbir yerde kaydedilmez; bu yüzden liste yalnız bu bilgisayarı gösterir."));
  return k;
}

function yenilemeKarti() {
  const k = kart("v6-anahtar-yenileme", "Kontrollü anahtar yenileme");
  const not = el("div", "v6-uyari-kutu");
  const liste = el("ul", "v6-madde-liste");
  for (const metin of YENILEME_UYARISI) {
    liste.append(el("li", null, metin));
  }
  not.append(el("strong", null, "Güvenlik notu"), liste);
  k.append(not, el("p", "not", "Yenileme düğmesi yandaki \"Fabrika anahtarı\" kartındadır."));
  return k;
}

function anahtarKur(kaplar) {
  const kap = kaplar.get("anahtar");
  if (!kap) {
    return;
  }
  kap.classList.add("v6-anahtar");
  g.durum = durumKarti();
  g.cihaz = cihazKarti();
  kap.prepend(g.durum);
  kap.append(yenilemeKarti(), g.cihaz);
}

function anahtarCiz() {
  if (!g.durum) {
    return;
  }
  const d = anahtarDurumMetni(g.anahtarDurumu);
  const bant = g.durum.querySelector(".v6-anahtar-bant");
  bant.className = "v6-anahtar-bant " + d.tur;
  bant.textContent = d.metin;
  const ayar = g.veri && g.veri.ayar ? g.veri.ayar : {};
  g.durum.querySelector(".v6-iz").textContent = parmakIziYaz(ayar.anahtar_izi);
  const bu = g.cihaz.querySelector(".v6-cihaz .v6-durum");
  const yuklu = g.anahtarDurumu === "tamam";
  bu.className = "v6-durum " + (yuklu ? "acik" : "kapali");
  bu.textContent = g.anahtarDurumu ? (yuklu ? "Yüklü" : "Yüklü değil") : YOK;
}

// ---------------------------------------------------------------- v6Yonetim.js'in çağırdıkları

export function v6GuvenlikKur(kaplar) {
  anahtarKur(kaplar);
}

export function v6GuvenlikVerisi(veri, anahtarDurumu) {
  g.veri = veri || null;
  g.anahtarDurumu = anahtarDurumu || null;
  anahtarCiz();
}
