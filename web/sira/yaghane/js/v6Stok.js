// YD6 — v6 "Para ve stok": Yağ deposu (v6-09), Teneke ve bidon (v6-11), Pirina (v6-12) ekleri. v6Para.js kurar
// (yalnız yeni görünüm). stok.js aynen çizer; burada yalnız yeni kartlar (data-v6) eklenir ve kaba sınıf konur. Form
// sağ sütuna CSS grid ile (:has(#id)) yerleşir; mevcut form, input, düğme ve tablo öğelerine dokunulmaz.
// Veri stok.js'in salt okunur özetinden (stokV6Ozeti) gelir; istek, şifreleme ve stok yazımı yoktur.
import { el } from "./ortak.js";
import { stokV6Ozeti } from "./stok.js";
import { ambalajKartlari, depoKartlari, pirinaKartlari, YOK } from "./v6ParaHesap.js";
import { v6IcKap, v6Izle, v6Kartlar, v6Oge, v6ParaVeri, v6Temizle } from "./v6Para.js";

const PIRINA_SEKMELERI = [
  ["tumu", "Tümü"],
  ["uretim", "Günlük üretim (+)"],
  ["sevkiyat", "Sevkiyat / satış (−)"],
];

const st = { pirinaSekme: "tumu" };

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
  k.append(el("h3", null, "Kasaya ne yazılır?"));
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

/** Pirina oranı göstergesi: %45'in altı, %45–50, %50'nin üstü bantları; değer sınıfla işaretlenir (satır içi stil yok). */
function oranGostergesi(oran) {
  const kutu = el("div", "v6-pirina-oran " + (oran ? oran.bant : "yok"));
  kutu.id = "v6-pirina-oran";
  kutu.append(el("span", "v6-pirina-oran-ad", "Pirina oranı (kg pirina / kg zeytin): " + (oran ? oran.metin : YOK)));
  const bantlar = el("div", "v6-pirina-bantlar");
  bantlar.setAttribute("aria-hidden", "true");
  for (const [kod, ad] of [["dusuk", "< %45"], ["aralik", "%45–50"], ["yuksek", "> %50"]]) {
    bantlar.append(el("span", "v6-pirina-bant " + kod + (oran && oran.bant === kod ? " secili" : ""), ad));
  }
  kutu.append(bantlar);
  return kutu;
}

function pirinaSekmeSec(kap, deger, cubuk) {
  st.pirinaSekme = deger;
  kap.classList.toggle("v6-pirina-sevkiyat", deger === "sevkiyat");
  for (const b of cubuk.querySelectorAll("button")) {
    b.setAttribute("aria-pressed", b.dataset.sekme === deger ? "true" : "false");
  }
}

function pirinaSekmeleri(kap) {
  const cubuk = v6Oge("div", "v6-pirina-sekmeler");
  cubuk.id = "v6-pirina-sekmeler";
  const dugmeler = el("div", "v6-cipler");
  dugmeler.setAttribute("role", "group");
  dugmeler.setAttribute("aria-label", "Pirina geçmişi");
  for (const [deger, ad] of PIRINA_SEKMELERI) {
    const b = el("button", "v6-cip", ad);
    b.type = "button";
    b.dataset.sekme = deger;
    b.addEventListener("click", () => pirinaSekmeSec(kap, deger, cubuk));
    dugmeler.append(b);
  }
  cubuk.append(dugmeler, el("p", "not v6-pirina-sevkiyat-not", "Sevkiyat / satış kaydı bu sürümde tutulmuyor: liste " + YOK + "."));
  pirinaSekmeSec(kap, st.pirinaSekme, cubuk);
  return cubuk;
}

function pirinaIsle(kap) {
  const o = kapHazir(kap, "v6-sayfa-pirina");
  if (!o.pirina) {
    return;
  }
  const sonuc = pirinaKartlari(o.pirina, v6ParaVeri());
  const kartlar = v6Kartlar("v6-pirina-kartlar", sonuc.kartlar);
  const bugun = kartlar.querySelector("#v6-pir-bugun");
  if (bugun) {
    bugun.append(oranGostergesi(sonuc.oran));
  }
  kap.prepend(kartlar);
  const liste = Array.from(kap.children).find((c) => !c.dataset.v6 && c.querySelector(":scope > h3") && c.querySelector(":scope > h3").textContent === "Geçmiş günler");
  if (liste) {
    liste.before(pirinaSekmeleri(kap));
  }
}

/** v6Para.v6ParaKur'dan: üç stok sayfasının kapları izlemeye alınır. */
export function v6StokKur(kaplar) {
  const sayfalar = [["depo", depoIsle], ["ambalaj", ambalajIsle], ["pirina", pirinaIsle]];
  for (const [sayfa, isle] of sayfalar) {
    const kap = v6IcKap(kaplar, sayfa);
    if (kap) {
      v6Izle(kap, sayfa, isle);
    }
  }
}
