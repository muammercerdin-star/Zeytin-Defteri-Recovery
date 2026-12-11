// YD5 — v6 Günlük iş sayfaları: Yeni müşteri (v6-02), Teslim ve tahsilat (v6-04), Bitenler (v6-05). Yalnız yeni
// görünümde (v6Kabuk → panel.js kur). Mevcut formlar, tablolar, id'ler ve olay dinleyicileri AYNEN kalır; burada yalnız
// başlık/özet/önizleme öğeleri eklenir ve görünüm sınıfları konur. Gönderim, kayıt, para ve kantar mantığı yoktur:
// yeni müşteri formunda yalnız alanlar okunup önizleme yazılır (değer değiştirilmez).
import { el, kg } from "./ortak.js";
import { TESLIM_CIPLERI, netOnizleme, siraOnizleme, siraOzetiMetni, teslimOzeti, YOK } from "./v6Hesap.js";
import { teslimBekliyor } from "./panel-menu.js";

const u = { veri: null, sayfa: null, kuruldu: false };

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
 * Mevcut #yeni-form'a (ofis.js) yalnız görünüm öğeleri eklenir: iki sütun başlığı, net zeytin ve verilecek sıra
 * önizlemesi, altta bugünkü sıra özeti. Alanların yeri CSS ızgarasıyla değişir (DOM sırası ve id'ler aynı;
 * kantarPanel'in #y-kg'ye göre eklediği #yk-kutu da yerinde kalır).
 */
function yeniKur() {
  const form = $("yeni-form");
  const ayarlar = form ? form.querySelector(".ayarlar") : null;
  if (!form || !ayarlar) {
    return;
  }
  form.classList.add("v6-yeni-form");
  const s1 = el("h3", "v6-yeni-sutun v6-yeni-sutun-1", "1. Üretici & geliş şekli");
  s1.id = "v6-yeni-sutun-1";
  const s2 = el("h3", "v6-yeni-sutun v6-yeni-sutun-2", "2. Kantar & tartım hesabı");
  s2.id = "v6-yeni-sutun-2";
  ayarlar.prepend(s1, s2);
  const onizleme = el("div", "v6-yeni-onizleme");
  onizleme.id = "v6-yeni-onizleme";
  onizleme.setAttribute("aria-live", "polite");
  onizleme.append(onizlemeBlogu("v6-yeni-net", "NET ZEYTİN:"), onizlemeBlogu("v6-yeni-sira", "VERİLECEK SIRA:"));
  ayarlar.append(onizleme);
  const ozet = el("div", "v6-sira-ozeti");
  ozet.id = "v6-sira-ozeti";
  const metin = el("p", "v6-sira-ozeti-metin");
  const yazi = el("span", null, YOK);
  yazi.id = "v6-sira-ozeti-yazi";
  metin.append(el("strong", null, "Bugünkü sıra özeti: "), yazi);
  ozet.append(metin, baglanti("#sira", "Canlı sıraya git →"));
  form.after(ozet);
  // Yalnız okuma: alanlar değişince önizleme yeniden yazılır; form gönderimine ve alanlara dokunulmaz.
  form.addEventListener("input", onizlemeCiz);
  form.addEventListener("change", onizlemeCiz);
}

function kantarAlanlariAcikMi() {
  const kutu = $("yk-kutu");
  return Boolean(kutu) && !kutu.classList.contains("gizli");
}

function onizlemeCiz() {
  const netEl = $("v6-yeni-net");
  if (!netEl) {
    return;
  }
  const alanlar = { kg: deger("y-kg") };
  if (kantarAlanlariAcikMi()) {
    alanlar.brut = deger("yk-brut");
    alanlar.dara = deger("yk-dara");
    alanlar.tahminiDara = deger("yk-tahmini-dara");
  }
  const net = netOnizleme(alanlar);
  netEl.textContent = net.kg === null ? YOK : kg(net.kg) + (net.gecici ? " (geçici)" : "");
  $("v6-yeni-net-alt").textContent = net.hata || net.metin || "kilo girilince hesaplanır";
  const s = siraOnizleme(u.veri);
  $("v6-yeni-sira").textContent = u.veri ? "#" + s.no : YOK;
  let alt = "kod sıraya ekleyince verilir";
  if (s.sonTahmini) {
    alt += " · sıra sonu " + s.sonTahmini;
  }
  $("v6-yeni-sira-alt").textContent = alt;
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
  ust.append(cipler, kartlar);
  const baslik = listeBasligi("v6-teslim-liste-baslik", "Teslimat bekleyenler listesi", "Sıkımı bitmiş, yağ teslimi ve ödeme bekleyen üreticiler");
  kap.prepend(ust, baslik);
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
    a.textContent = c.sayfa === "teslim" ? c.ad + " (" + bekleyen + ")" : c.ad;
    a.classList.toggle("gizli", Boolean(c.kosul) && !ayar[c.kosul]);
    if (u.sayfa === c.sayfa) {
      a.setAttribute("aria-current", "page");
    } else {
      a.removeAttribute("aria-current");
    }
  }
  kartlariYaz(teslimOzeti(u.veri));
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
}

/** Sayfa değişince. */
export function v6GunlukSayfa(sayfa) {
  u.sayfa = sayfa;
  onizlemeCiz();
  teslimCiz();
}

/** Her /gun yüklemesinden sonra (ek istek yok). */
export function v6GunlukVerisi(veri) {
  u.veri = veri || null;
  onizlemeCiz();
  teslimCiz();
}
