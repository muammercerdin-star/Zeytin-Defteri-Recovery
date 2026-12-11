// YD6 — v6 "Para ve stok": Yağ deposu (v6-09), Teneke ve bidon (v6-11), Pirina (v6-12) ekleri. v6Para.js kurar
// (yalnız yeni görünüm). stok.js aynen çizer; burada yalnız yeni kartlar (data-v6) eklenir ve kaba sınıf konur. Form
// sağ sütuna CSS grid ile (:has(#id)) yerleşir; mevcut form, input, düğme ve tablo öğelerine dokunulmaz.
// Veri stok.js'in salt okunur özetinden (stokV6Ozeti) gelir; istek, şifreleme ve stok yazımı yoktur.
import { el } from "./ortak.js";
import { stokV6Ozeti } from "./stok.js";
import { ambalajKartlari, depoKartlari, YOK } from "./v6ParaHesap.js";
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

function rozetSeridi(rozetler) {
  const kutu = v6Oge("div", "v6-amb-rozetler");
  kutu.id = "v6-amb-rozetler";
  for (const r of rozetler) {
    const rozet = el("span", "v6-amb-rozet " + r.durum.kod, r.ad + ": " + r.durum.ad);
    rozet.dataset.tur = r.tur;
    kutu.append(rozet);
  }
  return kutu;
}

/** Kasa entegrasyonu: yalnız bilgi (mevcut davranış). Onay kutusu yok; ambalaj alımı kasaya kendiliğinden yazılmaz. */
function kasaBilgiKarti() {
  const k = v6Oge("section", "kart v6-amb-kasa");
  k.id = "v6-amb-kasa";
  k.append(el("h3", null, "Kasa entegrasyonu"));
  k.append(el("p", "not", "Ambalaj alımı kasaya kendiliğinden yazılmaz. Ödediğiniz tutarı Kasa → Hızlı masraf → \"Ambalaj alımı\" ile girin."));
  k.append(el("p", "not", "Teslimde verilen teneke ve bidon stoktan kendiliğinden düşer; bedeli teslim tahsilatına eklenir."));
  return k;
}

function ambalajIsle(kap) {
  const o = kapHazir(kap, "v6-sayfa-ambalaj");
  if (!o.ambalaj) {
    return;
  }
  const veri = v6ParaVeri();
  const sonuc = ambalajKartlari(o.ambalaj, o.ayar, veri ? veri.gun : null);
  const kartlar = v6Kartlar("v6-amb-kartlar", sonuc.kartlar);
  kap.prepend(kartlar);
  if (sonuc.rozetler.length) {
    kartlar.after(rozetSeridi(sonuc.rozetler));
  }
  kap.append(kasaBilgiKarti());
}

/** v6Para.v6ParaKur'dan: üç stok sayfasının kapları izlemeye alınır. */
export function v6StokKur(kaplar) {
  const sayfalar = [["depo", depoIsle], ["ambalaj", ambalajIsle]];
  for (const [sayfa, isle] of sayfalar) {
    const kap = v6IcKap(kaplar, sayfa);
    if (kap) {
      v6Izle(kap, sayfa, isle);
    }
  }
}
