// YD7 — yeni panel düzeni (v6) "Sistem & Kullanım" (v6-19). Mevcut #kullanim sayfası (tahmin isabeti, teknik bilgiler,
// görünüm düğmesi, saha modu kartı) aynen kalır; üstüne salt görünüm kartları (data-v6) eklenir. v6Yonetim.js kurar
// (yalnız yeni görünüm). Değerler: /gun cevabı (isabet), navigator.onLine, saha modu bağlantı rozetinin metni ve
// önbellek adı (caches.keys → sw.js SURUM). Ek istek yoktur. Kapasite önerisi ve ayrıntılı saklama takvimi YD4 ile gelir.
import { el } from "./ortak.js";
import { v6Kartlar, v6Oge } from "./v6Para.js";
import { KISAYOLLAR, SAKLAMA_KURALLARI, YOK, baglantiOzeti, isabetOzeti, surumBul } from "./v6YonetimHesap.js";
import { SURUM } from "./surum.js";

/** Veri sorumlusu yağhanedir; Zeytin Defteri veri işleyendir. Liste hukuki görüş yerine geçmez. */
const KVKK_GOREVLERI = [
  "Aydınlatma metnini çiftçiye göster: salona as ya da QR ile ver (sira.zeytindefteri.tr/kvkk.html).",
  "Zeytin Defteri ile veri işleme sözleşmesi imzala.",
  "Telefon ve SMS için onayı yalnız çiftçi \"evet\" derse işaretle; istediğinde Telefonu sil.",
  "Fabrika anahtarını ve parolasını yalnız yetkili çalışanlarla paylaş; basılı yedeğini kilitli yerde tut.",
  "Çiftçinin bilgi, düzeltme ve silme başvurusunu en geç 30 gün içinde yanıtla.",
  "VERBİS kaydı gerekip gerekmediğini muhasebecine ya da avukatına sor.",
];

// YD19.4 (C7): sürüm, çalışan sayfanın kendi sürümüdür (surum.js, sw.js ile aynı); önbellek adı yalnız ek bilgi.
// Önbellek okunamasa ya da hiç yoksa (ilk açılış, gizli pencere) "—" yazılmaz.
const s = { kap: null, kartlar: null, isabet: null, veri: null, surum: YOK, cevrimici: true };

/** "zs-64" ve önbellek notu: önbellekteki sürüm aynıysa "önbellek güncel", farklıysa "önbellekte zs-63", yoksa "önbellek yok". */
export function surumKarti(onbellek) {
  let alt = "önbellek yok";
  if (onbellek && onbellek !== YOK) {
    alt = onbellek === SURUM ? "Bu tarayıcının önbelleği güncel" : "Önbellekte " + onbellek + " (yenilenince güncellenir)";
  }
  return { deger: SURUM, alt };
}

function $(id) {
  return document.getElementById(id);
}

function kart(id, baslik, alt) {
  const k = v6Oge("section", "kart v6-yonetim-kart");
  k.id = id;
  const h = el("h3", "v6-kart-baslik", baslik);
  h.id = id + "-baslik";
  k.setAttribute("aria-labelledby", h.id);
  k.append(h);
  if (alt) {
    k.append(el("p", "not", alt));
  }
  return k;
}

function sahaRozetMetni() {
  const r = $("saha-rozet");
  return r ? r.textContent : "";
}

function ustKartlar() {
  const b = baglantiOzeti(s.cevrimici, sahaRozetMetni());
  const i = isabetOzeti(s.veri ? s.veri.isabet : null);
  return v6Kartlar("v6-sistem-kartlar", [
    { id: "sistem-baglanti", etiket: "Bağlantı ve kuyruk", deger: b.deger, alt: b.alt },
    { id: "sistem-isabet", etiket: "Tahmin isabeti (son 7 gün)", deger: i.deger, alt: i.alt },
    { id: "sistem-saklama", etiket: "Veri silme kuralı", deger: "24 saat · 7 gün / 90 gün", alt: "Şifreli isim teslimden 24 saat sonra (yağını almamışta en çok 7 gün) · maske 24 saat · sıra satırları 90 gün" },
    { id: "sistem-surum", etiket: "Uygulama sürümü", ...surumKarti(s.surum) },
  ]);
}

function kartlariCiz() {
  if (!s.kap) {
    return;
  }
  const yeni = ustKartlar();
  if (s.kartlar && s.kartlar.parentElement) {
    s.kartlar.replaceWith(yeni);
  } else {
    s.kap.prepend(yeni);
  }
  s.kartlar = yeni;
  isabetCiz();
}

function isabetKarti() {
  const k = kart("v6-sistem-isabet-kart", "Tahmin isabeti", "Çiftçiye söylenen başlama saati ile gerçek başlama arasındaki fark (son 7 gün).");
  k.append(el("p", "v6-isabet-metin", YOK));
  const git = el("a", "v6-git", "Ayarlar ve tarife →");
  git.href = "#ayarlar";
  k.append(git);
  return k;
}

function isabetCiz() {
  if (!s.isabet) {
    return;
  }
  const i = isabetOzeti(s.veri ? s.veri.isabet : null);
  s.isabet.querySelector(".v6-isabet-metin").textContent = i.deger === YOK ? i.alt : i.deger + " · " + i.alt;
}

function saklamaKarti() {
  const k = kart("v6-sistem-saklama-kart", "KVKK ve veri saklama", "Sıfır bilgi düzeni: kişisel veriler aşağıdaki sürelerde silinir.");
  const liste = el("ul", "v6-saklama-liste");
  for (const r of SAKLAMA_KURALLARI) {
    const li = el("li", "v6-saklama");
    const govde = el("div");
    govde.append(el("strong", null, r.ad), el("p", "not", r.metin));
    li.append(govde, el("span", "v6-durum acik", r.sure));
    liste.append(li);
  }
  k.append(liste);
  k.append(el("p", "v6-alt-baslik", "Yağhanenin yapması gerekenler"));
  const gorev = el("ul", "v6-kvkk-gorev");
  for (const metin of KVKK_GOREVLERI) {
    gorev.append(el("li", null, metin));
  }
  k.append(gorev);
  const a = el("a", "v6-git", "Çiftçi aydınlatma metni →");
  a.href = "/kvkk.html";
  a.target = "_blank";
  a.rel = "noopener";
  k.append(a);
  return k;
}

function kisayolKarti() {
  const k = kart("v6-sistem-kisayol", "Klavye kısayolları");
  const izgara = el("ul", "v6-kisayollar");
  for (const x of KISAYOLLAR) {
    const li = el("li", "v6-kisayol");
    li.append(el("kbd", null, x.tus), el("span", null, x.metin));
    izgara.append(li);
  }
  k.append(izgara);
  return k;
}

async function surumOku() {
  if (typeof caches === "undefined" || !caches.keys) {
    return;
  }
  try {
    const adlar = await caches.keys();
    s.surum = surumBul(adlar);
  } catch {
    s.surum = YOK;
  }
  kartlariCiz();
}

function baglantiDegisti() {
  s.cevrimici = navigator.onLine !== false;
  kartlariCiz();
}

// ---------------------------------------------------------------- v6Yonetim.js'in çağırdıkları

export function v6SistemKur(kaplar) {
  const kap = kaplar.get("kullanim");
  if (!kap) {
    return;
  }
  s.kap = kap;
  kap.classList.add("v6-sistem");
  s.cevrimici = typeof navigator === "undefined" ? true : navigator.onLine !== false;
  s.isabet = isabetKarti();
  const izgara = v6Oge("div", "v6-sistem-izgara");
  izgara.id = "v6-sistem-izgara";
  const sol = el("div", "v6-sistem-sol");
  const sag = el("div", "v6-sistem-sag");
  sol.append(s.isabet, kisayolKarti());
  sag.append(saklamaKarti());
  izgara.append(sol, sag);
  kap.prepend(izgara);
  kartlariCiz();
  window.addEventListener("online", baglantiDegisti);
  window.addEventListener("offline", baglantiDegisti);
  surumOku();
}

export function v6SistemSayfa(sayfa) {
  if (sayfa === "kullanim" && s.kap) {
    kartlariCiz();
  }
}

export function v6SistemVerisi(veri) {
  s.veri = veri || null;
  kartlariCiz();
}
