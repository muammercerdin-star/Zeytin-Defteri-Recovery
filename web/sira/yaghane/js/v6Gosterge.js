// YD5 — v6 Gösterge paneli (v6-01). Yalnız yeni görünümde (v6Kabuk → panel.js kur). T2 gösterge (gosterge.js),
// kasa kartı (kasaDefteri.js) ve stok kartı (stok.js) AYNEN çalışır; burada yalnız:
//  - üstte üç kart (Sıra & hat · Üretim & randıman · Günlük kasa & hak ediş) ve Dikkat şeridi eklenir,
//  - "Son 7 gün" bölümüne günlük randıman noktaları eklenir (mevcut rapor cevabından; ek istek yok),
//  - kasa ve stok kartları alt ızgarada iki sütuna taşınır (öğeler ve id'ler aynı).
// Veri ekrana yalnız textContent ile yazılır; isim gösterilmez. Kasa tutarları kasaDefteri önbelleğinden okunur.
import { el } from "./ortak.js";
import { gostergeHaftaSerisi, gostergeRaporVerisi } from "./gosterge.js";
import { gunSonuAcikMi, kasaBugunDevri, kasaBugunSatirlari, kasaGunSatirlari, kasaOncekiKapanis } from "./kasaDefteri.js";
import { gunKaydir } from "./raporHesap.js";
import { stokV6Ozeti } from "./stok.js";
import { YOK, bugunAlinanHakYagi, bugunKazancOzeti, dikkatSeridi, kasaSekilOzeti, patronTelefonOzeti, randimanNoktalari, v6UstKartlar } from "./v6Hesap.js";

const GECIKMELI_CIZIM_MS = 1500;
const g = { kap: null, veri: null, anahtarDurumu: null, cari: null, gorunur: false, zamanlayici: 0 };

function $(id) {
  return document.getElementById(id);
}

function baglanti(href, ad) {
  const a = el("a", "v6-git", ad);
  a.href = href;
  return a;
}

// ---------------------------------------------------------------- iskelet (bir kez)

function patronOzetKur() {
  const kart = el("section", "patron-telefon-ozet");
  kart.id = "patron-telefon-ozet";
  kart.setAttribute("aria-label", "Bugünün patron özeti");
  kart.append(el("p", "v6-bos", "Yükleniyor…"));
  return kart;
}

function ustKartlarKur() {
  const yer = el("div", "v6-ust-kartlar");
  yer.id = "v6-ust-kartlar";
  for (const id of ["sira", "uretim", "kasa"]) {
    const kart = el("article", "v6-ust-kart");
    kart.id = "v6-kart-" + id;
    kart.dataset.kart = id;
    kart.append(el("p", "v6-bos", "Yükleniyor…"));
    yer.append(kart);
  }
  return yer;
}

function kazancSeridiKur() {
  const serit = el("section", "v6-kazanc-serit");
  serit.id = "v6-bugun-kazanc";
  serit.setAttribute("aria-label", "Bugünün finans özeti");
  return serit;
}

function dikkatKur() {
  const serit = el("div", "v6-dikkat gizli");
  serit.id = "v6-dikkat";
  serit.setAttribute("role", "status");
  return serit;
}

function altSutun(id, baslik) {
  const s = el("section", "v6-alt-sutun");
  s.id = id;
  const h = el("h3", "v6-alt-baslik", baslik);
  h.id = id + "-baslik";
  s.setAttribute("aria-labelledby", h.id);
  s.append(h);
  return s;
}

/** Kasa (#ozet-kasa) ve stok (#ozet-depo) kartları alt ızgaraya taşınır; boşken açıklama satırı görünür. */
function altIzgaraKur(kap) {
  const izgara = el("div", "v6-alt-izgara");
  izgara.id = "v6-ozet-alt";
  const kasa = altSutun("v6-ozet-kasa", "Kasa & günlük hareketler");
  const kasaBos = el("p", "v6-bos", "Yükleniyor…");
  kasaBos.id = "v6-kasa-bos";
  const sekil = el("p", "v6-kasa-sekil gizli");
  sekil.id = "v6-kasa-sekil";
  const kasaKart = $("ozet-kasa");
  kasa.append(kasaBos);
  if (kasaKart) {
    kasa.append(kasaKart);
  }
  kasa.append(sekil, baglanti("#kasa", "Kasa hareketlerine git →"));
  const stok = altSutun("v6-ozet-stok", "Yağ deposu & stok durumu");
  const stokBos = el("p", "v6-bos", "Yükleniyor…");
  stokBos.id = "v6-stok-bos";
  const stokKart = $("ozet-depo");
  stok.append(stokBos);
  if (stokKart) {
    stok.append(stokKart);
  }
  izgara.append(kasa, stok);
  kap.append(izgara);
}

/** "Son 7 gün" bölümüne randıman satırı ve başlık; "Son işlemler"e "Tüm işlemleri gör" bağlantısı. */
function bolumleriDuzenle() {
  const haftaBaslik = $("ozet-hafta-baslik");
  if (haftaBaslik) {
    haftaBaslik.textContent = "Son 7 gün · işlenen zeytin ve günlük randıman";
  }
  const hafta = $("ozet-hafta");
  if (hafta) {
    const satir = el("div", "v6-randiman");
    satir.id = "v6-randiman";
    satir.setAttribute("aria-hidden", "true");
    hafta.append(satir);
  }
  const islemler = $("ozet-islemler");
  if (islemler) {
    const alt = el("p", "v6-bolum-alt");
    alt.append(baglanti("#kayitlar", "Tüm işlemleri gör →"));
    islemler.append(alt);
  }
}

/** v6Kabuk → v6Kur: Gösterge sayfa kabı (panel.js "ozet"). */
export function v6GostergeKur(kap) {
  if (!kap || g.kap) {
    return;
  }
  g.kap = kap;
  const ozet = kap.querySelector(".panel-ozet");
  const patronOzet = patronOzetKur();
  const ust = ustKartlarKur();
  const kazanc = kazancSeridiKur();
  const dikkat = dikkatKur();
  if (ozet) {
    ozet.before(patronOzet, ust, kazanc, dikkat);
  } else {
    kap.append(patronOzet, ust, kazanc, dikkat);
  }
  bolumleriDuzenle();
  altIzgaraKur(kap);
}

// ---------------------------------------------------------------- çizim

function kartCiz(k) {
  const kart = $("v6-kart-" + k.id);
  if (!kart) {
    return;
  }
  kart.textContent = "";
  const ust = el("div", "v6-ust-kart-ust");
  const h = el("h3", "v6-kart-etiket", k.etiket);
  h.id = "v6-kart-" + k.id + "-ad";
  kart.setAttribute("aria-labelledby", h.id);
  ust.append(h);
  if (k.rozet) {
    ust.append(el("span", "v6-rozet", k.rozet));
  }
  kart.append(ust, el("p", "v6-ust-deger", k.deger));
  if (k.alt) {
    kart.append(el("p", "v6-ust-alt", k.alt));
  }
  const alt = el("div", "v6-ust-kart-alt");
  const sol = el("div", "v6-ust-kart-sol");
  sol.append(el("strong", "v6-ust-satir", k.satir));
  if (k.satirAlt) {
    sol.append(el("span", "v6-ust-satir-alt", k.satirAlt));
  }
  alt.append(sol);
  if (k.satirEk) {
    alt.append(el("span", "v6-ust-satir-ek", k.satirEk));
  }
  if (k.baglanti) {
    alt.append(baglanti(k.baglanti.href, k.baglanti.ad));
  }
  kart.append(alt);
}

function kartlarCiz(kasaSatirlari, stok) {
  const kartlar = v6UstKartlar(g.veri, kasaSatirlari, gunSonuAcikMi(), kasaBugunDevri(), g.cari, stok);
  for (const k of kartlar) {
    kartCiz(k);
  }
}

function dikkatCiz() {
  const serit = $("v6-dikkat");
  if (!serit) {
    return;
  }
  const d = dikkatSeridi(g.veri, g.anahtarDurumu, g.veri.simdi);
  serit.textContent = "";
  serit.classList.toggle("gizli", !d);
  if (!d) {
    return;
  }
  const metin = el("p", "v6-dikkat-metin");
  metin.append(el("strong", null, "DİKKAT: "), d.maddeler.join(" • "));
  serit.append(metin);
  if (d.dugme) {
    serit.append(baglanti(d.dugme.href, d.dugme.ad));
  }
}

function randimanCiz() {
  const satir = $("v6-randiman");
  if (!satir) {
    return;
  }
  satir.textContent = "";
  const noktalar = randimanNoktalari(gostergeHaftaSerisi());
  satir.classList.toggle("gizli", !noktalar.length);
  for (const n of noktalar) {
    const sutun = el("div", "v6-randiman-gun" + (n.bugun ? " v6-randiman-bugun" : ""));
    const kuyu = el("div", "v6-randiman-kuyu");
    if (n.basamak !== null) {
      const nokta = el("span", "v6-nokta v6-r-" + n.basamak);
      nokta.append(el("span", "v6-nokta-deger", n.randiman));
      kuyu.append(nokta);
    }
    sutun.append(kuyu);
    satir.append(sutun);
  }
}

function altCiz(kasaSatirlari, stok) {
  const ayar = (g.veri && g.veri.ayar) || {};
  const defter = Boolean(ayar.kasa_acik && ayar.kasa_gunu);
  const kasaBos = $("v6-kasa-bos");
  if (kasaBos) {
    kasaBos.textContent = "Kasa defteri kapalı.";
    kasaBos.classList.toggle("gizli", defter);
  }
  const sekil = $("v6-kasa-sekil");
  if (sekil) {
    const birim = ayar.yag_birimi === "kg" ? "kg" : "litre";
    const bugunHak = bugunAlinanHakYagi(g.veri, stok);
    const parcalar = kasaSekilOzeti(kasaSatirlari, bugunHak, birim);
    sekil.textContent = parcalar ? parcalar.join(" · ") : YOK;
    sekil.classList.toggle("gizli", !defter);
  }
  const kasaGit = document.querySelector('#v6-ozet-kasa > a.v6-git');
  if (kasaGit) {
    kasaGit.classList.toggle("gizli", !defter);
  }
  const stokBos = $("v6-stok-bos");
  if (stokBos) {
    stokBos.textContent = "Stok takibi kapalı.";
    stokBos.classList.toggle("gizli", Boolean(ayar.stok_acik));
  }
}

function patronOzetCiz(kasaSatirlari) {
  const yer = $("patron-telefon-ozet");
  if (!yer) {
    return;
  }
  yer.textContent = "";
  const bugun = g.veri && g.veri.gun ? g.veri.gun : null;
  const dun = bugun ? gunKaydir(bugun, -1) : null;
  const kalemler = patronTelefonOzeti({
    veri: g.veri,
    rapor: gostergeRaporVerisi(),
    kasaSatirlari,
    gunDevri: kasaBugunDevri(),
    dunKasaSatirlari: dun ? kasaGunSatirlari(dun) : null,
    dunKapanis: kasaOncekiKapanis(),
    cariHareketler: g.cari,
  });
  if (!kalemler.length) {
    yer.append(el("p", "v6-bos", "Veri bekleniyor…"));
    return;
  }
  const baslik = el("h3", "v6-kart-etiket", "Bugünün özeti · dünle fark");
  yer.append(baslik);
  const liste = el("dl", "patron-ozet-liste");
  for (const k of kalemler) {
    const satir = el("div", "patron-ozet-satir");
    satir.dataset.kalem = k.id;
    const sol = el("dt", "patron-ozet-ad", k.etiket);
    if (k.alt) {
      sol.append(el("span", "patron-ozet-alt", k.alt));
    }
    const sag = el("dd", "patron-ozet-sag");
    sag.append(el("strong", "patron-ozet-deger", k.deger));
    if (k.fark) {
      sag.append(el("span", "patron-ozet-fark" + (k.yon ? " " + k.yon : ""), k.fark));
    }
    satir.append(sol, sag);
    liste.append(satir);
  }
  yer.append(liste);
}

function kazancCiz(kasaSatirlari) {
  const yer = $("v6-bugun-kazanc");
  if (!yer) {
    return;
  }
  yer.textContent = "";
  const gun = g.veri && g.veri.gun ? g.veri.gun : null;
  const dun = gun ? gunKaydir(gun, -1) : null;
  const hafta = gun ? gunKaydir(gun, -7) : null;
  const oz = bugunKazancOzeti({
    veri: g.veri,
    rapor: gostergeRaporVerisi(),
    bugunKasa: kasaSatirlari,
    dunKasa: dun ? kasaGunSatirlari(dun) : null,
    haftaKasa: hafta ? kasaGunSatirlari(hafta) : null,
    cariHareketler: g.cari,
  });
  yer.classList.toggle("gizli", !oz);
  if (!oz) {
    return;
  }
  const satir = el("div", "v6-kazanc-satir");
  for (const k of oz.kalemler) {
    const kutu = el("div", "v6-kazanc-kutu" + (k.id === "net" ? " net" : ""));
    kutu.dataset.kalem = k.id;
    kutu.append(
      el("span", "v6-kazanc-ad", k.etiket),
      el("strong", "v6-kazanc-deger", k.deger),
      el("span", "v6-kazanc-kiyas", "Dün: " + k.dun + " · Geçen hafta: " + k.gecenHafta)
    );
    satir.append(kutu);
  }
  yer.append(satir);
}

function ciz() {
  if (!g.kap || !g.veri || !g.gorunur) {
    return;
  }
  const kasaSatirlari = kasaBugunSatirlari();
  const stok = stokV6Ozeti();
  patronOzetCiz(kasaSatirlari);
  kartlarCiz(kasaSatirlari, stok);
  kazancCiz(kasaSatirlari);
  dikkatCiz();
  randimanCiz();
  altCiz(kasaSatirlari, stok);
}

/** Kasa satırları ve haftalık rapor kendi modüllerinde eşzamansız gelir; kısa bir gecikmeyle bir kez daha çizilir. */
function gecikmeliCiz() {
  if (g.zamanlayici) {
    clearTimeout(g.zamanlayici);
  }
  g.zamanlayici = setTimeout(() => {
    g.zamanlayici = 0;
    ciz();
  }, GECIKMELI_CIZIM_MS);
}

// ---------------------------------------------------------------- v6Kabuk'un çağırdıkları

/** Sayfa değişince: yalnız Gösterge açıkken çizilir. */
export function v6GostergeSayfa(sayfa) {
  g.gorunur = sayfa === "ozet";
  if (g.gorunur) {
    ciz();
    gecikmeliCiz();
  }
}

/** Her /gun yüklemesinden sonra (ek istek yok). */
export function v6GostergeVerisi(veri, anahtarDurumu, cariHareketler = null) {
  g.veri = veri || null;
  g.anahtarDurumu = anahtarDurumu || null;
  g.cari = Array.isArray(cariHareketler) ? cariHareketler : null;
  ciz();
  if (g.gorunur) {
    gecikmeliCiz();
  }
}
