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
  kap.append(koyKarti());
  sekmeSec(kap, r.sekme, cubuk);
}

/** v6Para.v6ParaKur'dan: rapor kabı izlemeye alınır. */
export function v6RaporKur(kaplar) {
  const kap = v6IcKap(kaplar, "rapor");
  if (kap) {
    v6Izle(kap, "rapor", raporIsle);
  }
}
