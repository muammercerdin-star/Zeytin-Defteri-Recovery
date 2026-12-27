import { hatOzeti } from "./gozHesap.js";
// Gösterge paneli (T2) sayfası: yalnız yeni görünümde, panel.js kurar. Hesap yok (hepsi ozet.js'te); burada çizim,
// "Bitti · yağı yaz" düğmesinin ofis.js'teki mevcut işleme bağlanması ve "Son 7 gün" için tek ek istek var.
// Ek istek Kayıtlar'ın kullandığı /api/yaghane/rapor ucudur: sayfa açılırken ve günde bir kez (yeni yağhane günü
// başlayınca); 15 sn'lik gün döngüsüne bağlanmaz, sayfa gizliyken atılmaz. Veri ekrana yalnız textContent ile yazılır.
import { sahaKartVerisi } from "./sahaHesap.js";
import { destekModu } from "./destekGorunum.js";
import { api, dugme, el, yagsizNotu } from "./ortak.js";
import { gunKaydir } from "./raporHesap.js";
import { hatDugmesi } from "./tazelik.js";
import { DIKKAT_YOK, besBasamak, bugunDarasizSayisi, bugunToplami, dikkatUyarilari, haftaAraligi, haftalikSeri, hatDurumu, islemGunGruplari, ozetKartlari, randimanEki, sonIslemler, takvimTarihliSaat, uyariMetni } from "./ozet.js";

const HAFTA_YENIDEN_DENE_MS = 5 * 60 * 1000;
const g = {
  kap: null,
  veri: null,
  anahtarDurumu: null,
  cari: null,
  adlar: new Map(),
  gorunur: false,
  yardim: {},
  hafta: null,
  haftaGun: null,
  haftaIstekte: false,
  haftaSonDeneme: 0,
  cizim: 0,
};

function $(id) {
  return document.getElementById(id);
}

function bolum(id, baslik, baglanti) {
  const s = el("section", "panel-ozet-bolum");
  s.id = id;
  const ust = el("div", "panel-ozet-bolum-ust");
  const h = el("h3", "panel-ozet-baslik", baslik);
  h.id = id + "-baslik";
  s.setAttribute("aria-labelledby", h.id);
  ust.append(h);
  if (baglanti) {
    const a = el("a", "panel-ozet-git", baglanti.ad);
    a.href = baglanti.href;
    ust.append(a);
  }
  const icerik = el("div", "panel-ozet-icerik");
  icerik.id = id + "-icerik";
  s.append(ust, icerik);
  return s;
}

/** Sayfanın iskeleti (bir kez). panel.js bunu "ozet" sayfa kabına koyar. */
export function gostergeKabi() {
  const kap = el("div", "panel-ozet");
  const kartlar = el("div", "panel-ozet-kartlar");
  kartlar.id = "ozet-kartlar";
  const izgara = el("div", "panel-ozet-izgara");
  const sol = el("div", "panel-ozet-sutun");
  const sag = el("div", "panel-ozet-sutun");
  sol.append(
    bolum("ozet-hat", "Hat durumu", { href: "#sira", ad: "Canlı sıraya git →" }),
    bolum("ozet-hafta", "Son 7 gün · işlenen zeytin", { href: "#kayitlar", ad: "Kayıtlar →" })
  );
  sag.append(bolum("ozet-islemler", "Son işlemler"), bolum("ozet-dikkat", "Dikkat"));
  izgara.append(sol, sag);
  kap.append(kartlar, izgara);
  g.kap = kap;
  return kap;
}

/** ofis.js'teki mevcut işlemler (panel.js aracılığıyla): adOf(s) ve bittiYagYaz(id). */
export function gostergeYardimi(yardim) {
  g.yardim = yardim || {};
}

// ---------------------------------------------------------------- çizim

function kartlarCiz() {
  const yer = $("ozet-kartlar");
  yer.textContent = "";
  for (const k of ozetKartlari(g.veri, g.cari)) {
    const kart = el("article", "panel-ozet-kart");
    kart.dataset.kart = k.id;
    const h = el("h3", "panel-ozet-kart-ad", k.baslik);
    h.id = "ozet-kart-" + k.id;
    kart.setAttribute("aria-labelledby", h.id);
    const deger = el("p", "panel-ozet-deger", k.deger);
    kart.append(h, deger);
    if (k.alt) {
      kart.append(el("p", "panel-ozet-alt", k.alt));
    }
    yer.append(kart);
  }
}

function ilerlemeCubugu(yuzde, ad) {
  const cubuk = el("div", "panel-ilerleme");
  cubuk.setAttribute("role", "progressbar");
  cubuk.setAttribute("aria-valuemin", "0");
  cubuk.setAttribute("aria-valuemax", "100");
  cubuk.setAttribute("aria-valuenow", String(yuzde));
  cubuk.setAttribute("aria-label", "İşlenme ilerlemesi · " + ad);
  const dolu = el("span", "panel-ilerleme-dolu panel-g-" + besBasamak(yuzde));
  cubuk.append(dolu);
  return cubuk;
}

function hatCiz() {
  const yer = $("ozet-hat-icerik");
  yer.textContent = "";
  const h = hatDurumu(g.veri, g.adlar, g.veri.simdi);
  if (h.islenen) {
    const i = h.islenen;
    const kutu = el("div", "panel-hat-simdi");
    const no = el("div", "panel-hat-no");
    no.append(el("span", "panel-hat-no-ad", "SIRA"), el("strong", null, String(i.siraNo)));
    const bilgi = el("div", "panel-hat-bilgi");
    bilgi.append(el("p", "panel-hat-ad", i.ad + " · " + i.kg));
    let alt = "başladı " + i.baslama;
    if (i.bitis) {
      alt += " · tahmini bitiş " + i.bitis;
    }
    alt += " · %" + i.yuzde;
    bilgi.append(el("p", "panel-hat-alt", alt), ilerlemeCubugu(i.yuzde, i.ad));
    const bitti = hatDugmesi(dugme("Sıkımı bitir · yağı yaz", "ana panel-hat-bitti", () => {
      bitti.disabled = true;
      if (g.yardim.bittiYagYaz) {
        g.yardim.bittiYagYaz(i.id);
      }
    }));
    bitti.setAttribute("aria-label", "Sıkımı bitir, yağı yaz · sıra " + i.siraNo);
    kutu.append(no, bilgi, bitti);
    yer.append(kutu);
    if (h.ayricaIslenen) {
      yer.append(el("p", "panel-ozet-not", "Ayrıca " + h.ayricaIslenen + " müşteri işleniyor (Canlı sıra)."));
    }
  } else {
    yer.append(el("p", "panel-ozet-bos", h.islenenYok));
  }
  if (!h.siradakiler.length) {
    yer.append(el("p", "panel-ozet-bos", h.siradaYok));
    return;
  }
  const liste = el("ol", "panel-siradakiler");
  liste.setAttribute("aria-label", "Sıradaki müşteriler");
  for (const s of h.siradakiler) {
    const li = el("li", "panel-siradaki");
    li.append(el("strong", null, s.siraNo + " · " + s.ad));
    li.append(el("span", null, s.kg + (s.tahmini ? " · " + s.tahmini : "")));
    liste.append(li);
  }
  yer.append(liste);
}

/** Bugünün canlı çubuk verisi; YD19.4 (B2): darası bekleyen araç sayısı da (çubuğun altında "dara?" ve notu). */
function canliGun(veri) {
  return { ...bugunToplami(veri), darasiz: bugunDarasizSayisi(veri) };
}

function haftaCiz() {
  const yer = $("ozet-hafta-icerik");
  yer.textContent = "";
  if (!g.hafta) {
    const metin = g.haftaIstekte || !g.haftaSonDeneme ? "Son 7 gün yükleniyor…" : "Kayıtlar alınamadı; birazdan yeniden denenecek.";
    yer.append(el("p", "panel-ozet-bos", metin));
    return;
  }
  const seri = haftalikSeri(g.hafta, g.veri.gun, canliGun(g.veri));
  const sekil = el("figure", "panel-hafta");
  sekil.setAttribute("aria-labelledby", "ozet-hafta-baslik");
  const cubuklar = el("div", "panel-cubuklar");
  // Görsel çubuklar ekran okuyucudan gizli; aynı değerler aşağıdaki görünmez tabloda okunur.
  cubuklar.setAttribute("aria-hidden", "true");
  // YD18.3: <table> genişliği 1px'e inmediği için gizli kap bir div; tablo onun içinde (390 px'te yatay taşmayı önler).
  const tabloKap = el("div", "gizli-etiket");
  const tablo = el("table");
  const baslik = el("caption", null, "Son 7 gün işlenen zeytin ve randıman");
  const thead = el("thead");
  const ustSatir = el("tr");
  ustSatir.append(el("th", null, "Gün"), el("th", null, "İşlenen"), el("th", null, "Randıman"));
  thead.append(ustSatir);
  const tbody = el("tbody");
  for (const gun of seri.gunler) {
    const sutun = el("div", "panel-cubuk-gun" + (gun.bugun ? " panel-cubuk-bugun" : ""));
    const kuyu = el("div", "panel-cubuk-kuyu");
    const cubuk = el("span", "panel-cubuk panel-y-" + gun.yukseklik + (gun.kayitYok ? " panel-cubuk-yok" : ""));
    // YD19.5 (5): çubuğun üstünde yalnız kilo; darasız gün altta "dara?" işareti ve alttaki notla anlatılır.
    cubuk.dataset.kg = gun.kgYazi;
    kuyu.append(cubuk);
    sutun.append(kuyu, el("span", "panel-cubuk-ad", gun.etiket), el("span", "panel-cubuk-rand", gun.randiman || "–"));
    if (gun.darasizNotu) {
      sutun.title = gun.etiket + ": " + gun.darasizNotu;
      sutun.append(el("span", "panel-cubuk-dara", "dara?"));
    }
    cubuklar.append(sutun);
    const tr = el("tr");
    const gunYagsiz = yagsizNotu(gun.yagsiz);
    let randHucre = gun.randiman
      ? gun.randiman + (gunYagsiz ? " (" + gunYagsiz + ")" : "")
      : gunYagsiz || "yağ yazılmadı";
    if (gun.kayitYok) {
      randHucre = "–";
    }
    const kgHucre = gun.kgYazi + (gun.darasizNotu ? " (" + gun.darasizNotu + ")" : "");
    tr.append(el("th", null, gun.etiket + (gun.bugun ? " (bugün)" : "")), el("td", null, kgHucre), el("td", null, randHucre));
    tbody.append(tr);
  }
  tablo.append(baslik, thead, tbody);
  let ozet = "Toplam " + seri.toplamYazi;
  if (seri.ortalama) {
    ozet += " · ortalama randıman " + seri.ortalama + randimanEki(g.veri) + " (alt satır: günlük randıman)";
  }
  const haftaYagsiz = yagsizNotu(seri.yagsiz);
  if (haftaYagsiz) {
    ozet += " · " + haftaYagsiz + " (7 gün)";
  }
  for (const gun of seri.gunler) {
    if (gun.darasizNotu) {
      ozet += " · " + gun.etiket + ": " + gun.darasizNotu;
    }
  }
  const alt = el("figcaption", "panel-hafta-ozet", ozet);
  tabloKap.append(tablo);
  sekil.append(cubuklar, tabloKap, alt);
  yer.append(sekil);
}

function islemlerCiz() {
  const yer = $("ozet-islemler-icerik");
  yer.textContent = "";
  const olaylar = sonIslemler(g.veri, g.adlar);
  if (!olaylar.length) {
    yer.append(el("p", "panel-ozet-bos", "Bugün henüz işlem yok."));
    return;
  }
  // YD19.2: gün başlıkları (Bugün / Dün / 20.12), fabrikanın gün başlangıcı ayarıyla.
  const gunBaslangic = g.veri.ayar && g.veri.ayar.gun_baslangic ? g.veri.ayar.gun_baslangic : "05:00";
  for (const grup of islemGunGruplari(olaylar, g.veri.gun, gunBaslangic)) {
    const baslik = el("h4", "panel-islem-gun", grup.baslik);
    const liste = el("ol", "panel-islemler");
    liste.setAttribute("aria-label", "Son işlemler · " + grup.baslik);
    for (const o of grup.olaylar) {
      const li = el("li", "panel-islem" + (o.iptal ? " panel-islem-iptal" : ""));
      // YD19.4 (C2): gece yarısından sonraki işlemin yanında gerçek takvim tarihi ("22.12 00:17").
      li.append(el("time", "panel-islem-saat", takvimTarihliSaat(o.zaman, grup.gun) || o.saat), el("span", null, o.metin));
      liste.append(li);
    }
    yer.append(baslik, liste);
  }
}

function dikkatCiz() {
  const yer = $("ozet-dikkat-icerik");
  yer.textContent = "";
  const uyarilar = dikkatUyarilari(g.veri, g.anahtarDurumu, g.veri.simdi);
  if (!uyarilar.length) {
    yer.append(el("p", "panel-dikkat-yok", DIKKAT_YOK));
    return;
  }
  for (const u of uyarilar) {
    const kutu = el("div", "panel-dikkat-oge");
    kutu.dataset.uyari = u.tur;
    kutu.setAttribute("aria-label", uyariMetni(u));
    const metin = el("p", null, u.metin);
    if (u.baglanti) {
      const a = el("a", null, u.baglanti.ad);
      a.href = u.baglanti.href;
      metin.append(" ", a, u.baglanti.son);
    }
    kutu.append(el("strong", null, u.baslik), metin);
    yer.append(kutu);
  }
}

async function adlariCoz() {
  const sira = g.veri && Array.isArray(g.veri.sira) ? g.veri.sira : [];
  const adOf = g.yardim.adOf;
  const adlar = new Map();
  if (!adOf) {
    return adlar;
  }
  const sonuc = await Promise.all(sira.map((s) => adOf(s).catch(() => "")));
  sira.forEach((s, i) => adlar.set(s.id, sonuc[i]));
  return adlar;
}

async function ciz() {
  if (!g.kap || !g.veri || !g.gorunur) {
    return;
  }
  const no = ++g.cizim;
  const adlar = await adlariCoz();
  // Bu arada daha yeni bir çizim başladıysa eskisi yazmaz.
  if (no !== g.cizim) {
    return;
  }
  g.adlar = adlar;
  if (g.sabah) {
    const destek = destekModu() || g.veri.destek;
    g.sabah.replaceChildren(...sabahKartlari(g.veri, adlar, g.yardim, destek));
  }
  kartlarCiz();
  hatCiz();
  haftaCiz();
  islemlerCiz();
  dikkatCiz();
}

// ---------------------------------------------------------------- son 7 gün (tek ek istek)

function haftaGerekli() {
  if (!g.gorunur || !g.veri || g.haftaIstekte || document.hidden) {
    return false;
  }
  if (g.hafta && g.haftaGun === g.veri.gun) {
    return false;
  }
  return Date.now() - g.haftaSonDeneme >= HAFTA_YENIDEN_DENE_MS || !g.haftaSonDeneme;
}

async function haftaYukle() {
  if (!haftaGerekli()) {
    return;
  }
  const gun = g.veri.gun;
  const bas = gunKaydir(gun, -7);
  g.haftaIstekte = true;
  g.haftaSonDeneme = Date.now();
  const r = await api("/api/yaghane/rapor?bas=" + bas + "&son=" + gun).catch(() => null);
  g.haftaIstekte = false;
  if (r && r.status === 200 && r.body) {
    g.hafta = r.body;
    g.haftaGun = gun;
  }
  await ciz();
}

// ---------------------------------------------------------------- panel.js'in çağırdıkları

/** YD19.4 (B4): haftalık raporun okuma durumu: "hazir" | "yukleniyor" | "hata" (salt okunur, istek atmaz). */
export function gostergeRaporDurumu() {
  if (g.hafta) {
    return "hazir";
  }
  return g.haftaIstekte || !g.haftaSonDeneme ? "yukleniyor" : "hata";
}

/** Her /gun yüklemesinden sonra (ofis.js → panelVerisi). Sayfa görünmüyorsa yalnız saklar. */
export function gostergeVerisi(veri, anahtarDurumu, cariHareketler = null) {
  g.veri = veri || null;
  g.anahtarDurumu = anahtarDurumu || null;
  g.cari = Array.isArray(cariHareketler) ? cariHareketler : null;
  haftaYukle();
  return ciz();
}

/** Gösterge sayfası açılınca ya da kapanınca. */
export function gostergeGorunur(gorunur) {
  g.gorunur = Boolean(gorunur);
  if (!g.gorunur) {
    return;
  }
  haftaYukle();
  ciz();
}

/** YD5 v6: son 7 gün serisinin salt okunur hâli (yeni istek atmaz; mevcut rapor cevabından); veri yoksa null. */
export function gostergeHaftaSerisi() {
  if (!g.hafta || !g.veri) {
    return null;
  }
  return haftalikSeri(g.hafta, g.veri.gun, canliGun(g.veri));
}

/** YD19.2: Bu bilgisayarda çözülmüş adların salt okunur kopyası (v6 sıra kartındaki "Sıradaki"; istek yok). */
export function gostergeAdlari() {
  return new Map(g.adlar);
}

/** YD17.4 (P3/P4): Gösterge rapor cevabının salt okunur hâli (yeni istek atmaz). */
export function gostergeRaporVerisi() {
  return g.hafta || null;
}

export function sabahKabi() {
  g.sabah = el("section", "panel-saha-kartlar");
  g.sabah.id = "ozet-sabah";
  g.sabah.setAttribute("aria-label", "Hattaki ve bekleyen işler");
  return g.sabah;
}

function sabahKarti(tur, etiket, is, bos) {
  const kart = el("article", "panel-saha-kart panel-saha-" + tur);
  const ad = is ? (is.siraNo ? is.siraNo + " · " : "") + is.ad : bos;
  kart.append(el("p", "panel-saha-etiket", etiket), el("p", "panel-saha-baslik", ad));
  if (is) {
    kart.append(el("p", "panel-saha-alt", is.tartim));
  }
  return kart;
}

export function sabahKartlari(veri, adlar, yardim, destek) {
  const toplam = veri.goz ? hatOzeti(veri.sira.filter(s => s.durum === "isleniyor")) : null;
  const { hatta, siradaki, teslim } = sahaKartVerisi(veri, adlar);
  const hat = sabahKarti("hatta", "Hatta", toplam ? null : hatta, toplam || "Şu an işlenen yok");
  const sira = sabahKarti("siradaki", "Sıradaki", siradaki, "Sırada bekleyen yok");
  const ilk = teslim.ilk;
  const bekleyen = sabahKarti("teslim", "Teslim bekleyen · " + teslim.toplam, ilk, "Teslim bekleyen yok");
  if (!toplam && hatta?.ayricaIslenen) {
    hat.append(el("p", "panel-saha-alt", "+" + hatta.ayricaIslenen + " kişi daha işleniyor"));
  }
  if (!toplam && hatta && !destek) {
    const bitir = dugme("Sıkımı bitir", "ana destek-yasak", () => yardim.bittiYapBildir(hatta.ham, bitir));
    hat.append(hatDugmesi(bitir));
  }
  if (siradaki && !destek) {
    if (siradaki.gecici) {
      sira.append(el("p", "panel-saha-alt", "Gönderilmeyi bekliyor"));
    } else {
      const baslat = dugme(veri.goz ? "Havuza al" : "Sıkımı başlat", "ana destek-yasak", () => yardim.baslatYap(siradaki.ham, baslat));
      sira.append(hatDugmesi(baslat));
    }
  }
  if (ilk && !destek) {
    if (ilk.hazir) {
      const ver = dugme("Teslim et", "ana teslim-et destek-yasak", () => {
        return yardim.teslimEt(ilk.ham, "/api/yaghane/sira/" + ilk.id + "/", ver);
      });
      bekleyen.append(ver);
    } else {
      const git = el("a", "dugme", "Yağ yazılmadı · Teslim listesi");
      git.href = "#teslim";
      bekleyen.append(git);
    }
  }
  return [hat, sira, bekleyen];
}
