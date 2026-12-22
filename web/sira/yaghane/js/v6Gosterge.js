// YD5 — v6 Gösterge paneli (v6-01). Yalnız yeni görünümde (v6Kabuk → panel.js kur). T2 gösterge (gosterge.js),
// kasa kartı (kasaDefteri.js) ve stok kartı (stok.js) AYNEN çalışır; burada yalnız:
//  - üstte üç kart (Sıra & hat · Üretim & randıman · Günlük kasa & hak ediş) ve Dikkat şeridi eklenir,
//  - "Son 7 gün" bölümüne günlük randıman noktaları eklenir (mevcut rapor cevabından; ek istek yok),
//  - stok kartı alt ızgaraya taşınır (öğeler ve id'ler aynı).
// YD19.2: uyarılar tek yerde en üstte (her uyarının kendi düğmesi); "Teslim bekleyen / Henüz ödenmeyen / Toplam
// veresiye" şeridi; T2'nin Dikkat kutusu, Kasa & günlük hareketler kutusu (#ozet-kasa) ve Hat durumunun üst kartla
// tekrar eden kısmı v6.css ile gizlenir (DOM'da kalır; "Bitti · yağı yaz", ilerleme çubuğu ve sıradakiler görünür).
// Veri ekrana yalnız textContent ile yazılır. Ad yalnız bu bilgisayarda çözülmüş olarak (gosterge.js) "Sıradaki"
// satırında görünür; sunucuya hiçbir şey gönderilmez, yeni istek yoktur. Kasa ve cari tutarları önbelleklerden okunur.
import { el } from "./ortak.js";
import { gostergeAdlari, gostergeHaftaSerisi, gostergeRaporDurumu, gostergeRaporVerisi } from "./gosterge.js";
import { cariV6Durumu, kasaVeresiyeOzeti } from "./kasa.js";
import { gunSonuAcikMi, kasaBugunDevri, kasaBugunDurumu, kasaBugunSatirlari, kasaGunSatirlari, kasaKiyasDurumu, kasaOncekiKapanis } from "./kasaDefteri.js";
import { gunKaydir } from "./raporHesap.js";
import { stokV6Ozeti } from "./stok.js";
import { bekleyenlerSeridi, bugunKazancOzeti, farkAnlami, islemlerBaglantisi, patronTelefonOzeti, randimanNoktalari, v6UstKartlar, v6Uyarilar } from "./v6Hesap.js";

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

/** YD19.2: tek uyarı yeri (en üstte); her uyarı ayrı satır ve kendi düğmesiyle. */
function dikkatKur() {
  const serit = el("section", "v6-dikkat gizli");
  serit.id = "v6-dikkat";
  serit.setAttribute("role", "status");
  serit.setAttribute("aria-label", "Uyarılar");
  return serit;
}

/** YD19.2: Teslim bekleyen · Henüz ödenmeyen · Toplam veresiye (ayrı satırlar; tutarlar toplanmaz). */
function bekleyenlerKur() {
  const serit = el("section", "v6-bekleyenler");
  serit.id = "v6-bekleyenler";
  serit.setAttribute("aria-label", "Bekleyen işler ve alacak");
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

/**
 * Stok (#ozet-depo) kartı alt ızgaraya taşınır; boşken açıklama satırı görünür. YD19.2: Kasa & günlük hareketler
 * kutusu artık kurulmaz (üst kasa kartıyla tekrar ediyordu; havale ve bugün alınan hak yağı üst kartlarda).
 * #ozet-kasa öğesi yerinde kalır (kasaDefteri çizer; v6.css gizler) — eski görünüm ve kasa önbelleği değişmez.
 */
function altIzgaraKur(kap) {
  const izgara = el("div", "v6-alt-izgara");
  izgara.id = "v6-ozet-alt";
  const stok = altSutun("v6-ozet-stok", "Yağ deposu & stok durumu");
  const stokBos = el("p", "v6-bos", "Yükleniyor…");
  stokBos.id = "v6-stok-bos";
  const stokKart = $("ozet-depo");
  stok.append(stokBos);
  if (stokKart) {
    stok.append(stokKart);
  }
  izgara.append(stok);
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
    // YD19.4 (C3): adres ve ad veriye göre (islemlerBaglantisi); ilk çizimde gün toplamları.
    const a = baglanti("#kayitlar", "Gün toplamları →");
    a.id = "v6-tum-islemler";
    alt.append(a);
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
  const dikkat = dikkatKur();
  const patronOzet = patronOzetKur();
  const ust = ustKartlarKur();
  const bekleyenler = bekleyenlerKur();
  const kazanc = kazancSeridiKur();
  if (ozet) {
    ozet.before(dikkat, patronOzet, ust, bekleyenler, kazanc);
  } else {
    kap.append(dikkat, patronOzet, ust, bekleyenler, kazanc);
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
  if (k.devir) {
    kart.append(el("p", "v6-ust-devir", k.devir));
  }
  if (k.not) {
    kart.append(el("p", "v6-ust-not", k.not));
  }
  if (k.alt) {
    kart.append(el("p", "v6-ust-alt", k.alt));
  }
  const alt = el("div", "v6-ust-kart-alt");
  const sol = el("div", "v6-ust-kart-sol");
  sol.append(el("strong", "v6-ust-satir", k.satir));
  if (k.ipucu) {
    sol.append(el("span", "v6-ust-ipucu", k.ipucu));
  }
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
  const kartlar = v6UstKartlar(g.veri, kasaSatirlari, gunSonuAcikMi(), kasaBugunDevri(), g.cari, stok, gostergeAdlari(), kasaBugunDurumu());
  for (const k of kartlar) {
    kartCiz(k);
  }
}

function dikkatCiz() {
  const serit = $("v6-dikkat");
  if (!serit) {
    return;
  }
  const uyarilar = v6Uyarilar(g.veri, g.anahtarDurumu, g.veri.simdi);
  serit.textContent = "";
  serit.classList.toggle("gizli", !uyarilar.length);
  if (!uyarilar.length) {
    return;
  }
  const liste = el("ul", "v6-uyari-liste");
  for (const u of uyarilar) {
    const li = el("li", "v6-uyari");
    li.dataset.uyari = u.tur;
    const metin = el("p", "v6-dikkat-metin");
    metin.append(el("strong", null, u.baslik + ": "), u.metin);
    li.append(metin, baglanti(u.dugme.href, u.dugme.ad));
    liste.append(li);
  }
  serit.append(liste);
}

function bekleyenlerCiz() {
  const yer = $("v6-bekleyenler");
  if (!yer) {
    return;
  }
  yer.textContent = "";
  const kalemler = bekleyenlerSeridi(g.veri, g.cari, kasaVeresiyeOzeti(), cariV6Durumu());
  yer.classList.toggle("gizli", !kalemler.length);
  for (const k of kalemler) {
    const kutu = el("div", "v6-bekleyen");
    kutu.dataset.kalem = k.id;
    if (k.id === "teslim") {
      kutu.append(baglanti(k.href, k.ad));
    } else {
      kutu.append(el("strong", "v6-bekleyen-metin", k.metin));
    }
    if (k.alt) {
      kutu.append(el("span", "v6-bekleyen-alt", k.alt));
    }
    if (k.not) {
      kutu.append(el("span", "v6-bekleyen-not", k.not));
    }
    if (k.id !== "teslim" && k.href) {
      kutu.append(baglanti(k.href, k.ad));
    }
    yer.append(kutu);
  }
}

/** Hat durumu bölümü: işlenen de sıradaki de yoksa v6'da tamamen gizlenir (üst kart "Hatta: işlenen yok" der). */
function hatCiz() {
  const hat = $("ozet-hat");
  if (!hat) {
    return;
  }
  const sira = g.veri && Array.isArray(g.veri.sira) ? g.veri.sira : [];
  const dolu = sira.some((s) => s.durum === "isleniyor" || s.durum === "sirada");
  hat.classList.toggle("v6-hat-bos", !dolu);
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

function altCiz() {
  const ayar = (g.veri && g.veri.ayar) || {};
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
    veresiyeOzeti: kasaVeresiyeOzeti(),
    kasaDurum: kasaBugunDurumu(),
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
      const anlam = farkAnlami(k.id, k.yon);
      sag.append(el("span", "patron-ozet-fark" + (anlam ? " " + anlam : ""), k.fark));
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
    // YD19.4 (B4): veri gelmeden "0 TL" / "Dün: 0 TL" yazılmasın; "Okunamadı" (—) yalnız gerçek hatada.
    durumlar: {
      bugun: kasaBugunDurumu(),
      dun: dun ? kasaKiyasDurumu(dun) : null,
      hafta: hafta ? kasaKiyasDurumu(hafta) : null,
      rapor: gostergeRaporDurumu(),
      cari: cariV6Durumu(),
    },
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
    if (k.not) {
      kutu.append(el("span", "v6-kazanc-not", k.not));
    }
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
  dikkatCiz();
  patronOzetCiz(kasaSatirlari);
  kartlarCiz(kasaSatirlari, stok);
  bekleyenlerCiz();
  kazancCiz(kasaSatirlari);
  hatCiz();
  randimanCiz();
  altCiz();
  islemBaglantisiCiz();
}

function islemBaglantisiCiz() {
  const a = $("v6-tum-islemler");
  if (!a) {
    return;
  }
  const b = islemlerBaglantisi(g.veri);
  a.href = b.href;
  a.textContent = b.ad;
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
