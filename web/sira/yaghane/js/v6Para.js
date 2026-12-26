// YD6 — v6 "Para ve stok": Gün sonu (v6-08) ve Kasa (v6-10) ekleri; Yağ deposu, Teneke ve bidon, Pirina (v6Stok.js) ve
// Raporlar (v6Rapor.js) buradan kurulur. Yalnız yeni görünümde (v6Kabuk → panel.js kur) ve <html class="yeni-panel">
// iken. Mevcut ekranlar (kasaDefteri.js, stok.js, raporPanel.js) aynen çizer; burada sayfa kabı izlenir, kap yeniden
// çizilince yalnız YENİ kartlar (data-v6 işaretli) eklenir ve kaba sınıf konur. Mevcut form, input, düğme ve tablo
// öğeleri taşınmaz, değiştirilmez, kopyalanmaz; iki sütun yalnız CSS grid ile. İstek, şifreleme ve para yazımı yoktur.
import { el } from "./ortak.js";
import { cariV6Hareketleri } from "./kasa.js";
import { stokV6Ozeti } from "./stok.js";
import { gozcuKur, gunSonuKartlari, kontrolSeridi, v6DugumMu } from "./v6ParaHesap.js";
import { v6StokKur } from "./v6Stok.js";
import { v6RaporKur } from "./v6Rapor.js";

const p = { veri: null, izlenen: [] };

function kok() {
  return document.documentElement;
}

/** v6 hatası yutulur (konsola kişisel veri yazılmaz); son hata yalnız <html data-v6-hata> içinde yer adıyla. */
export function v6HataYaz(yer, e) {
  kok().dataset.v6Hata = yer + (e && e.name ? ":" + e.name : "");
}

/** Yeni öğeyi data-v6 ile işaretler (gözcü bu öğelerin eklenip silinmesiyle yeniden tetiklenmez). */
export function v6Oge(etiket, sinif, metin) {
  const e = el(etiket, sinif, metin);
  e.dataset.v6 = "1";
  return e;
}

/** Kabın doğrudan altındaki v6 öğelerini siler (mevcut öğelere dokunmaz). */
export function v6Temizle(kap) {
  for (const c of Array.from(kap.children)) {
    if (v6DugumMu(c)) {
      c.remove();
    }
  }
}

export function v6Baglanti(href, ad) {
  const a = el("a", "v6-git", ad);
  a.href = href;
  return a;
}

/** Dört özet kart (YD5'in .v6-ozet-kart görünümü). kartlar: [{id, etiket, deger, alt, satirlar?}]. */
export function v6Kartlar(id, kartlar) {
  const kutu = v6Oge("div", "v6-ozet-kartlar v6-para-kartlar");
  kutu.id = id;
  for (const k of kartlar) {
    const a = el("article", "v6-ozet-kart");
    a.id = "v6-" + k.id;
    const h = el("h3", "v6-kart-etiket", k.etiket);
    h.id = a.id + "-ad";
    a.setAttribute("aria-labelledby", h.id);
    a.append(h);
    if (Array.isArray(k.satirlar)) {
      const liste = el("div", "v6-kart-satirlar");
      for (const s of k.satirlar) {
        const pSatir = el("p", "v6-kart-satir" + (s.sinif ? " " + s.sinif : ""));
        pSatir.append(el("span", null, s.etiket), el("strong", null, s.deger));
        liste.append(pSatir);
      }
      a.append(liste);
      if (k.alt) {
        a.append(el("p", "v6-ozet-alt", k.alt));
      }
    } else {
      a.append(el("p", "v6-ozet-deger", k.deger), el("p", "v6-ozet-alt", k.alt));
    }
    kutu.append(a);
  }
  return kutu;
}

/** Sayfa kabının (panel.js sayfaKabi) içindeki çizim kabı: kasaDefteri/stok/raporPanel'in kendi kabı. */
export function v6IcKap(kaplar, sayfa) {
  const dis = kaplar && kaplar.get(sayfa);
  return dis ? dis.firstElementChild : null;
}

/** Kabı izlemeye alır; kap yeniden çizilince ve /gun verisi gelince isle(kap) çalışır (hata paneli bozmaz). */
export function v6Izle(kap, yer, isle) {
  const guvenli = (k) => {
    try {
      isle(k);
    } catch (e) {
      v6HataYaz(yer, e);
    }
  };
  const g = gozcuKur(kap, kok(), typeof MutationObserver === "undefined" ? null : MutationObserver, guvenli);
  if (!g) {
    return;
  }
  p.izlenen.push({ kap, isle: guvenli });
  if (kap.children.length) {
    guvenli(kap);
  }
}

export function v6ParaVeri() {
  return p.veri;
}

// Gün sonu (v6-08): dört üst kart, kontrol şeridi; iki sütun ve alt şerit CSS'te (.v6-sayfa-gunsonu).

function seritOgesi(o) {
  const kutu = v6Oge("div", "v6-serit-oge" + (o.uyari ? " uyari" : " tamam"));
  kutu.id = "v6-serit-" + o.id;
  if (o.uyari) {
    kutu.setAttribute("role", "alert");
  }
  kutu.append(el("span", "v6-serit-isaret", o.uyari ? "!" : "✓"));
  const govde = el("div", "v6-serit-govde");
  govde.append(el("strong", null, o.baslik), el("p", null, o.metin));
  if (o.baglanti) {
    govde.append(v6Baglanti(o.baglanti.href, o.baglanti.ad));
  }
  kutu.append(govde);
  return kutu;
}

function gunSonuIsle(kap) {
  v6Temizle(kap);
  kap.classList.remove("v6-serit-kantar");
  kap.classList.add("v6-sayfa-gunsonu");
  const izgara = kap.querySelector(":scope > .panel-kasa-izgara");
  if (!izgara || !p.veri) {
    return;
  }
  const tarih = kap.querySelector("#gunsonu-gun");
  const bugunMu = Boolean(tarih) && tarih.value === (p.veri.ayar && p.veri.ayar.kasa_gunu);
  izgara.before(v6Kartlar("v6-gunsonu-kartlar", gunSonuKartlari(p.veri, stokV6Ozeti(), bugunMu, cariV6Hareketleri())));
  if (!bugunMu) {
    return;
  }
  const ogeler = kontrolSeridi(p.veri);
  const serit = v6Oge("section", "v6-serit");
  serit.id = "v6-gunsonu-serit";
  serit.setAttribute("aria-label", "Gün sonu kontrolü");
  for (const o of ogeler) {
    serit.append(seritOgesi(o));
  }
  if (ogeler.every(o => !o.uyari)) {
    serit.classList.add("tamam");
  }
  kap.querySelector("#v6-gunsonu-kartlar").before(serit);
  // Eski kantar uyarı kartı yalnız şeridin kantar öğesi gerçekten çizildiyse gizlenir (CSS bu sınıfa bağlı).
  if (serit.querySelector("#v6-serit-kantar")) {
    kap.classList.add("v6-serit-kantar");
  }
}

// Kasa (v6-10): YD17.1 (K1) ile dünden kalan para doğrudan Kasa sayfasının en üstünde (kasaDefteri.js) girilir.

function kasaIsle(kap) {
  v6Temizle(kap);
  kap.classList.add("v6-sayfa-kasa");
}

/** v6Kabuk.v6Kur'dan bir kez: para, stok ve rapor sayfalarının kapları izlemeye alınır. */
export function v6ParaKur(kaplar) {
  if (!kok().classList.contains("yeni-panel")) {
    return;
  }
  const gunsonu = v6IcKap(kaplar, "gunsonu");
  if (gunsonu) {
    v6Izle(gunsonu, "gün sonu", gunSonuIsle);
  }
  const kasa = v6IcKap(kaplar, "kasa");
  if (kasa) {
    v6Izle(kasa, "kasa", kasaIsle);
  }
  v6StokKur(kaplar);
  v6RaporKur(kaplar);
}

/** v6Kabuk.v6Verisi'nden: aynı /gun cevabı (ek istek yok); dolu kaplar yeniden işlenir. */
export function v6ParaVerisi(veri) {
  p.veri = veri || null;
  for (const iz of p.izlenen) {
    if (iz.kap.children.length) {
      iz.isle(iz.kap);
    }
  }
}
