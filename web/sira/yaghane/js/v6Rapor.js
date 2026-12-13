// YD6 — v6 "Para ve stok": Raporlar (v6-15) sekmeleri. v6Para.js kurar (yalnız yeni görünüm). raporPanel.js aynen
// çizer; burada araç çubuğunun altına sekme çubuğu (data-v6) eklenir, bölüm kaplarına sınıf konur. Sekmeler yalnız
// EKRANDA bölüm gösterir/gizler (CSS @media screen); CSV, A4 ve Gün sonu raporu veriden üretilir, sekmeden etkilenmez.
import { el } from "./ortak.js";
import { raporBolumu, raporSekmesi, RAPOR_SEKMELERI, YOK } from "./v6ParaHesap.js";
import { v6IcKap, v6Izle, v6Oge, v6Temizle } from "./v6Para.js";

const r = { sekme: "genel" };

function sekmeSec(kap, deger, cubuk) {
  r.sekme = raporSekmesi(deger);
  for (const s of RAPOR_SEKMELERI) {
    kap.classList.toggle("v6-sekme-" + s.deger, s.deger === r.sekme);
  }
  for (const b of cubuk.querySelectorAll("button")) {
    b.setAttribute("aria-pressed", b.dataset.sekme === r.sekme ? "true" : "false");
  }
}

function sekmeCubugu(kap) {
  const cubuk = v6Oge("div", "v6-rapor-sekmeler");
  cubuk.id = "v6-rapor-sekmeler";
  cubuk.setAttribute("role", "group");
  cubuk.setAttribute("aria-label", "Rapor bölümleri");
  for (const s of RAPOR_SEKMELERI) {
    const b = el("button", "v6-rapor-sekme", s.ad);
    b.type = "button";
    b.dataset.sekme = s.deger;
    b.addEventListener("click", () => sekmeSec(kap, s.deger, cubuk));
    cubuk.append(b);
  }
  return cubuk;
}

/** Köy dağılımı verisi yok: yalnız Randıman sekmesinde "—" kartı. */
function koyKarti() {
  const k = v6Oge("section", "kart panel-kasa-kart v6-r-koy v6-s-randiman");
  k.id = "v6-rapor-koy";
  k.append(el("h3", "panel-kasa-baslik", "Köy dağılımı"), el("p", "not", "Köy bilgisi kayıtlarda tutulmuyor: " + YOK));
  return k;
}

function raporIsle(kap) {
  v6Temizle(kap);
  kap.classList.add("v6-rapor");
  const arac = kap.querySelector(":scope > .panel-rapor-arac");
  if (!arac) {
    return;
  }
  for (const c of Array.from(kap.children)) {
    if (c === arac || c.tagName !== "SECTION") {
      continue;
    }
    const baslik = c.querySelector("h3");
    const b = raporBolumu(baslik ? baslik.textContent : "", c.classList.contains("panel-rapor-bolum"));
    c.classList.add("v6-r-" + b.anahtar);
    for (const s of b.sekmeler) {
      c.classList.add("v6-s-" + s);
    }
  }
  const cubuk = sekmeCubugu(kap);
  arac.after(cubuk);
  if (!kap.querySelector("#rapor-yer-kart")) {
    kap.append(koyKarti());
  }
  sekmeSec(kap, r.sekme, cubuk);
  kayitlarSekmesi(kap, cubuk);
}

// YD7: "Kayıtlar" sekmesi. v6Yonetim.js mevcut Kayıtlar kartını (ofis.html .rapor-kart, id'ler aynı) Raporlar sayfasının
// dış kabına alır; sekme yalnız ekranda o kartı gösterir, öteki bölümleri gizler (CSS). "#kayitlar" buraya yönlenir.
const kayit = { acik: false };

/** Eski "#kayitlar" yer imi ve Gösterge'deki bağlantılar: Raporlar açılınca Kayıtlar sekmesi seçili gelir. */
export function v6KayitlarAc() {
  kayit.acik = true;
}

function kayitlarUygula(kap, cubuk) {
  const dis = kap.parentElement;
  kap.classList.toggle("v6-sekme-kayitlar", kayit.acik);
  if (dis) {
    dis.classList.toggle("v6-kayitlar-acik", kayit.acik);
  }
  if (!kayit.acik) {
    return;
  }
  for (const b of cubuk.querySelectorAll("button")) {
    b.setAttribute("aria-pressed", b.dataset.sekme === "kayitlar" ? "true" : "false");
  }
}

function kayitlarSekmesi(kap, cubuk) {
  for (const b of cubuk.querySelectorAll("button")) {
    b.addEventListener("click", () => {
      kayit.acik = false;
      kayitlarUygula(kap, cubuk);
    });
  }
  const b = el("button", "v6-rapor-sekme", "Kayıtlar");
  b.type = "button";
  b.dataset.sekme = "kayitlar";
  b.addEventListener("click", () => {
    kayit.acik = true;
    kayitlarUygula(kap, cubuk);
  });
  cubuk.append(b);
  kayitlarUygula(kap, cubuk);
}

/** v6Para.v6ParaKur'dan: rapor kabı izlemeye alınır. */
export function v6RaporKur(kaplar) {
  const kap = v6IcKap(kaplar, "rapor");
  if (kap) {
    v6Izle(kap, "rapor", raporIsle);
  }
}
