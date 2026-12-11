// YD6 — v6 "Para ve stok": Yağ deposu (v6-09), Teneke ve bidon (v6-11), Pirina (v6-12) ekleri. v6Para.js kurar
// (yalnız yeni görünüm). stok.js aynen çizer; burada yalnız yeni kartlar (data-v6) eklenir ve kaba sınıf konur. Form
// sağ sütuna CSS grid ile (:has(#id)) yerleşir; mevcut form, input, düğme ve tablo öğelerine dokunulmaz.
// Veri stok.js'in salt okunur özetinden (stokV6Ozeti) gelir; istek, şifreleme ve stok yazımı yoktur.
import { el } from "./ortak.js";
import { stokV6Ozeti } from "./stok.js";
import { depoKartlari, YOK } from "./v6ParaHesap.js";
import { v6IcKap, v6Izle, v6Kartlar, v6Oge, v6ParaVeri, v6Temizle } from "./v6Para.js";

function kapHazir(kap, sinif) {
  v6Temizle(kap);
  kap.classList.add("v6-stok", sinif);
  return stokV6Ozeti();
}

function depoIsle(kap) {
  const o = kapHazir(kap, "v6-sayfa-depo");
  if (!o.depo) {
    return;
  }
  kap.prepend(v6Kartlar("v6-depo-kartlar", depoKartlari(o.depo)));
}

/** v6Para.v6ParaKur'dan: üç stok sayfasının kapları izlemeye alınır. */
export function v6StokKur(kaplar) {
  const sayfalar = [["depo", depoIsle]];
  for (const [sayfa, isle] of sayfalar) {
    const kap = v6IcKap(kaplar, sayfa);
    if (kap) {
      v6Izle(kap, sayfa, isle);
    }
  }
}
