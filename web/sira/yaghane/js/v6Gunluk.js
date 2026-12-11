// YD5 — v6 Günlük iş sayfaları: Yeni müşteri (v6-02), Teslim ve tahsilat (v6-04), Bitenler (v6-05). Yalnız yeni
// görünümde (v6Kabuk → panel.js kur). Mevcut formlar, tablolar, id'ler ve olay dinleyicileri AYNEN kalır; burada yalnız
// başlık/özet/önizleme öğeleri eklenir ve görünüm sınıfları konur. Gönderim, kayıt, para ve kantar mantığı yoktur:
// yeni müşteri formunda yalnız alanlar okunup önizleme yazılır (değer değiştirilmez).
import { el, kg } from "./ortak.js";
import { netOnizleme, siraOnizleme, siraOzetiMetni, YOK } from "./v6Hesap.js";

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

// ---------------------------------------------------------------- v6Kabuk'un çağırdıkları

/** v6Kabuk → v6Kur: sayfa kapları (panel.js). */
export function v6GunlukKur(kaplar) {
  if (u.kuruldu) {
    return;
  }
  u.kuruldu = true;
  yeniKur();
  return kaplar;
}

/** Sayfa değişince. */
export function v6GunlukSayfa(sayfa) {
  u.sayfa = sayfa;
  onizlemeCiz();
}

/** Her /gun yüklemesinden sonra (ek istek yok). */
export function v6GunlukVerisi(veri) {
  u.veri = veri || null;
  onizlemeCiz();
}
