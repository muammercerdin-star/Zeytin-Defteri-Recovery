// YD7 — yeni panel düzeni (v6) "Yönetim": Fabrika anahtarı (v6-17) ve Kullanıcılar (v6-18). v6Yonetim.js kurar (yalnız
// yeni görünüm). Mevcut #anahtar-kart (QR/parola aktarımı, parola ile yükleme, iki adımlı "Anahtarı yenile") ve
// #kullanici-kart (liste, Şifre değiştir, Sil, Kullanıcı ekle; YD1 pasif düğmeleri) ofis.js'te aynen çizilir; burada
// yalnız yanlarına salt görünüm kartları (data-v6) ve satırlara rozet eklenir. Şifreleme, anahtar akışı, istek yoktur.
// Hesap pasifleştirme düğmesi yoktur (sunucu ucu yok). Kâğıda kurtarma çıktısı ve anahtar dosyası indirme yoktur (karar R1).
import { el } from "./ortak.js";
import { v6Oge } from "./v6Para.js";
import { SIFRELI_KAPSAM, YENILEME_UYARISI, YOK, anahtarDurumMetni, anahtarTeknikAyrinti, rolRozeti, yetkiMatrisi } from "./v6YonetimHesap.js";

const g = { durum: null, cihaz: null, yenileme: null, matris: null, veri: null, anahtarDurumu: null };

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
  const k = kart("v6-anahtar-durum", "İsim kilidi");
  k.append(el("div", "v6-anahtar-bant bekle", YOK));
  k.append(el("p", null, "Müşteri isimleri, plakalar ve tutarlar bu kilit ile bu bilgisayarda ve yetkili cihazlarda korunur. Giriş şifresinden ayrıdır; kaybolursa kilitli bilgiler okunamaz, sıra çalışmaya devam eder."));
  const ayrinti = el("details", "v6-anahtar-ayrinti gizli");
  k.append(ayrinti);
  k.append(el("p", "v6-alt-baslik", "Kilitlenen bilgiler"));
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
  k.append(liste, el("p", "not", "Davetle kurulan cihazların anahtarlı/anahtarsız durumu Cihazlar listesinde görünür. Parola ya da QR ile ayrıca yüklenen tarayıcı ve cihazlar kaydedilmez; bu kutu yalnız bu tarayıcıdaki durumu gösterir."));
  return k;
}

function yenilemeKarti() {
  const k = kart("v6-anahtar-yenileme", "Kontrollü anahtar yenileme", "gizli");
  const not = el("div", "v6-uyari-kutu");
  const liste = el("ul", "v6-madde-liste");
  for (const metin of YENILEME_UYARISI) {
    liste.append(el("li", null, metin));
  }
  not.append(el("strong", null, "Güvenlik notu"), liste);
  k.append(not, el("p", "not", "Yenileme düğmesi yandaki \"Fabrika anahtarı\" kartında Gelişmiş altındadır."));
  return k;
}

function anahtarKur(kaplar) {
  const kap = kaplar.get("anahtar");
  if (!kap) {
    return;
  }
  kap.classList.add("v6-anahtar");
  g.durum = durumKarti();
  g.yenileme = yenilemeKarti();
  g.cihaz = cihazKarti();
  kap.prepend(g.durum);
  kap.append(g.yenileme, g.cihaz);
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
  const patron = Boolean(g.veri && g.veri.yetki && g.veri.yetki.ben_patron === true);
  const ayrintiEl = g.durum.querySelector(".v6-anahtar-ayrinti");
  if (ayrintiEl) {
    const teknik = anahtarTeknikAyrinti(patron, ayar.anahtar_izi);
    if (!teknik) {
      ayrintiEl.open = false;
      ayrintiEl.textContent = "";
      ayrintiEl.classList.add("gizli");
    } else {
      const acik = ayrintiEl.open;
      ayrintiEl.textContent = "";
      ayrintiEl.append(el("summary", null, teknik.baslik));
      ayrintiEl.append(el("p", "not", teknik.aciklama));
      const iz = el("p", "v6-anahtar-iz");
      iz.append(el("span", null, teknik.parmakIziEtiket), el("code", "v6-iz", teknik.parmakIzi));
      ayrintiEl.append(iz);
      ayrintiEl.open = acik;
      ayrintiEl.classList.remove("gizli");
    }
  }
  const bu = g.cihaz.querySelector(".v6-cihaz .v6-durum");
  const yuklu = g.anahtarDurumu === "tamam";
  bu.className = "v6-durum " + (yuklu ? "acik" : "kapali");
  bu.textContent = g.anahtarDurumu ? (yuklu ? "Yüklü" : "Yüklü değil") : YOK;
  if (g.yenileme) {
    g.yenileme.classList.toggle("gizli", !patron);
  }
}

// ---------------------------------------------------------------- Kullanıcılar (v6-18)

/** ofis.js listeyi her çizişte: satıra rol / oturum / korumalı rozetleri (yalnız satırdaki mevcut bilgiden). */
function satirlariSusle() {
  const liste = $("kullanici-liste");
  if (!liste) {
    return;
  }
  for (const satir of liste.querySelectorAll(":scope > .kullanici-satir")) {
    const ad = satir.querySelector(".ad");
    if (!ad || ad.querySelector(".v6-rozetler")) {
      continue;
    }
    const rolYazi = ad.querySelector(".rol");
    const r = rolRozeti(rolYazi ? rolYazi.textContent : "");
    const rozetler = v6Oge("span", "v6-rozetler");
    rozetler.append(el("span", "v6-rol-rozet " + r.rol, r.ad));
    if (satir.dataset.ben === "1") {
      rozetler.append(el("span", "v6-oturum-rozet", "Bu oturum (sen)"));
    }
    if (r.rol === "patron" && !satir.querySelector("button")) {
      rozetler.append(el("span", "v6-korumali", "Korumalı hesap (yalnız patron yönetir)"));
    }
    ad.append(rozetler);
    satir.classList.add("v6-kullanici-satir");
  }
}

function hatirlatma() {
  const k = v6Oge("div", "v6-bilgi-kutu");
  k.id = "v6-kullanici-hatirlatma";
  const a = el("a", "v6-git", "Fabrika anahtarı →");
  a.href = "#anahtar";
  k.append(el("strong", null, "Güvenlik hatırlatması: "), el("span", null, "Yeni personelin cihazında isim ve plakaların görünmesi için o cihaza fabrika anahtarı (QR / parola) aktarılmalıdır. "), a);
  return k;
}

function matrisCiz() {
  if (!g.matris) {
    return;
  }
  const izgara = g.matris.querySelector(".v6-matris");
  izgara.textContent = "";
  for (const r of yetkiMatrisi(g.veri ? g.veri.yetki : null)) {
    const sutun = el("article", "v6-matris-rol");
    sutun.dataset.rol = r.rol;
    const bas = el("div", "v6-matris-bas");
    bas.append(el("strong", null, r.ad), el("span", "v6-matris-rozet", r.rozet));
    const liste = el("ul", "v6-matris-liste");
    for (const m of r.maddeler) {
      const li = el("li", m.var ? "var" : "yok");
      li.append(el("span", "v6-isaret", m.var ? "✓" : "✕"), el("span", null, m.metin));
      liste.append(li);
    }
    sutun.append(bas, liste);
    izgara.append(sutun);
  }
}

function kullanicilarKur(kaplar) {
  const kap = kaplar.get("kullanicilar");
  const kk = $("kullanici-kart");
  if (!kap || !kk) {
    return;
  }
  kap.classList.add("v6-kullanicilar");
  kk.classList.add("v6-kullanici-kart");
  const form = $("kullanici-form");
  if (form) {
    form.after(hatirlatma());
  }
  g.matris = kart("v6-yetki-matrisi", "Rol yetki matrisi");
  g.matris.append(el("p", "not", "Her rolün açabildiği ekran ve işlemler. Kural sunucudadır; bu kart yalnız özetler."), el("div", "v6-matris"));
  kap.append(g.matris);
  matrisCiz();
  const liste = $("kullanici-liste");
  if (liste && typeof MutationObserver !== "undefined") {
    const gozcu = new MutationObserver(() => satirlariSusle());
    gozcu.observe(liste, { childList: true });
  }
  satirlariSusle();
}

// ---------------------------------------------------------------- v6Yonetim.js'in çağırdıkları

export function v6GuvenlikKur(kaplar) {
  anahtarKur(kaplar);
  kullanicilarKur(kaplar);
}

export function v6GuvenlikVerisi(veri, anahtarDurumu) {
  g.veri = veri || null;
  g.anahtarDurumu = anahtarDurumu || null;
  anahtarCiz();
  matrisCiz();
}
