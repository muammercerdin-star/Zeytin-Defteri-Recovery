// YD18 (D1) — "Yardım ve destek" paneli (ofis yeni/eski görünüm ve havuzcu).
// - Sol menünün en altında (eski görünüm/havuzcuda sabit düğme) durum noktası + kısa özet ("Sistem izleniyor · 1 uyarı").
// - Basınca sağdan açılan çekmece panel (masaüstünde 470 px, telefonda tam ekran):
//   a) SİSTEM DURUMU (6 kart; sorunlu kart turuncu + farklı şekil + arıza kodu)
//   b) SORUN MU VAR? (6 tek dokunuşluk kategori, ≤ 200 krk temizlenen not, teşhis bilgisi, "Destek iste")
//   c) AÇIK TALEP (DT-xxxx, durum, arıza kodu, çözüm kartı, destek cevabı, "Düzeldi" / "Düzelmedi, bizi arayın")
// - Panel kapalıyken /api/yaghane/destek/talep HİÇ okunmaz; açıkken 30 sn'de bir okunur.
// - Destek oturumunda talep açılamaz. Göç yoksa durum kartları çalışır, "Destek iste" gizlenir.
import { SURUM } from "./surum.js";
import { cozumKartiDom } from "./cozumKartlari.js";
import { destekModu } from "./destekGorunum.js";
import { kuyrukSayisi } from "./guncelle.js";
import { buSayfa, notTemizle, sonHatalar } from "./hataBildir.js";
import { apiHataMetni } from "./hataKodlari.js";
import { api, depo, dugme, el, kesintiDurumu, sonGunOlcumu } from "./ortak.js";
import { bayatsaMetin, sonOkuma } from "./tazelik.js";
import {
  DURUM_ETIKETLERI,
  SORUN_KATEGORILERI,
  TALEP_YOKLAMA_MS,
  genelDurumOzeti,
  seciliArizaKodu,
  sistemDurumKartlari,
  teshisPaketiKur,
  trSaat,
} from "./yardimHesap.js";

const y = {
  kuruldu: false,
  acik: false,
  veri: null,
  ekranlar: [],
  talep: null,
  gocYok: false,
  seciliKategori: null,
  notMetin: "",
  gonderiliyor: false,
  mesajMetin: "",
  mesajTur: "",
  zamanlayici: null,
  kantarOku: null,
  mesajGoster: null,
  cozumCiz: null,
  tetikDugme: null,
  perde: null,
  panel: null,
};

function sekilSimgesi(sekil) {
  if (sekil === "ucgen") {
    return "▲";
  }
  if (sekil === "kare") {
    return "■";
  }
  return "●";
}

function mevcutRol() {
  if (destekModu()) {
    return "destek";
  }
  if (y.veri && y.veri.yetki && y.veri.yetki.ben_patron) {
    return "patron";
  }
  if (y.veri && y.veri.ben && y.veri.ben.rol === "havuzcu") {
    return "havuzcu";
  }
  return "ofis";
}

function kartlariHesapla() {
  const olcum = sonGunOlcumu();
  const kantar = typeof y.kantarOku === "function" ? y.kantarOku() : null;
  const bayat = Boolean(bayatsaMetin());
  return sistemDurumKartlari({
    veri: y.veri,
    surum: SURUM,
    sonOkumaMs: sonOkuma() || olcum.zaman || 0,
    rttMs: olcum.rttMs,
    bayat,
    kesinti: kesintiDurumu(),
    kuyrukSayisi: kuyrukSayisi(depo()),
    kantarDurum: kantar,
    ekranlar: y.ekranlar,
    simdi: Date.now(),
  });
}

function tetikDugmeGuncelle(kartlar) {
  if (!y.tetikDugme) {
    return;
  }
  const oz = genelDurumOzeti(kartlar);
  y.tetikDugme.dataset.durum = oz.durum;
  const simge = y.tetikDugme.querySelector(".yardim-nokta");
  if (simge) {
    simge.textContent = sekilSimgesi(oz.sekil);
    simge.className = "yardim-nokta " + oz.durum;
  }
  const alt = y.tetikDugme.querySelector(".yardim-menu-alt");
  if (alt) {
    alt.textContent = oz.metin;
  }
}

/** D2 çözüm kartı çizici kancası (cozumKartlari.js bu kancayla bağlanır). */
export function yardimCozumBagla(fn) {
  y.cozumCiz = typeof fn === "function" ? fn : null;
  if (y.acik) {
    panelCiz();
  }
}

function yardimStilYukle() {
  if (typeof document === "undefined" || !document.head) {
    return;
  }
  if (document.querySelector('link[href="/yaghane/yardim.css"]')) {
    return;
  }
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = "/yaghane/yardim.css";
  document.head.append(link);
}

/** Sol menü altındaki sabit "Yardım ve destek" düğmesini oluşturur (ofis yeni/eski görünüm ve havuzcu). */
export function yardimDugmesiOlustur(sinif = "") {
  yardimStilYukle();
  if (y.tetikDugme && y.tetikDugme.isConnected) {
    return y.tetikDugme;
  }
  const b = el("button", "yardim-menu-dugme" + (sinif ? " " + sinif : ""));
  b.type = "button";
  b.id = "yardim-destek-dugme";
  b.setAttribute("aria-haspopup", "dialog");
  b.setAttribute("aria-expanded", "false");
  const nokta = el("span", "yardim-nokta tamam", "●");
  nokta.setAttribute("aria-hidden", "true");
  const yazi = el("span", "yardim-menu-yazi");
  yazi.append(el("strong", "yardim-menu-baslik", "Yardım ve destek"));
  yazi.append(el("span", "yardim-menu-alt", "Sistem izleniyor · sorun yok"));
  b.append(nokta, yazi);
  b.addEventListener("click", () => {
    if (y.acik) {
      yardimKapat();
    } else {
      yardimAc();
    }
  });
  y.tetikDugme = b;
  tetikDugmeGuncelle(kartlariHesapla());
  return b;
}

function panelKabiKur() {
  yardimStilYukle();
  if (y.panel && y.panel.isConnected) {
    return;
  }
  const perde = el("div", "yardim-perde gizli");
  perde.id = "yardim-perde";
  perde.addEventListener("click", yardimKapat);
  const panel = el("aside", "yardim-panel gizli");
  panel.id = "yardim-panel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  panel.setAttribute("aria-labelledby", "yardim-panel-baslik");
  document.body.append(perde, panel);
  y.perde = perde;
  y.panel = panel;
}

function durumKartiCiz(k) {
  const kart = el("div", "yardim-durum-kart " + k.durum);
  kart.dataset.durumKart = k.id;
  const ust = el("div", "yardim-durum-ust");
  const isaret = el("span", "yardim-sekil " + k.durum, sekilSimgesi(k.sekil));
  isaret.setAttribute("aria-hidden", "true");
  ust.append(isaret, el("strong", "yardim-durum-ad", k.baslik));
  if (k.kod) {
    ust.append(el("span", "yardim-kod-rozet", k.kod));
  }
  kart.append(ust);
  kart.append(el("p", "yardim-durum-alt", k.alt));
  if (k.eylem === "yenile") {
    const yen = dugme("Yenile", "kucuk yardim-yenile-dugme", () => {
      if (typeof window !== "undefined" && window.location) {
        window.location.reload();
      }
    });
    kart.append(yen);
  }
  return kart;
}

function talepBolumuCiz(talep) {
  const bolum = el("section", "yardim-bolum yardim-acik-talep");
  bolum.id = "yardim-acik-talep";
  const ust = el("div", "yardim-bolum-ust");
  ust.append(el("h3", "yardim-bolum-baslik", "AÇIK TALEP · " + talep.kod));
  const durumYazi = DURUM_ETIKETLERI[talep.durum] || talep.durum;
  const rozet = el("span", "yardim-talep-durum " + talep.durum, durumYazi);
  ust.append(rozet);
  bolum.append(ust);

  const meta = el("p", "yardim-talep-meta", "Arıza kodu: " + talep.ariza_kodu + " · " + trSaat(talep.olusturma));
  bolum.append(meta);

  const cozumFn = typeof y.cozumCiz === "function" ? y.cozumCiz : cozumKartiDom;
  const kart = cozumFn(talep);
  if (kart) {
    bolum.append(kart);
  }

  if (talep.cevap_metni) {
    const cevapKutu = el("div", "yardim-cevap-kutu");
    cevapKutu.append(el("p", "yardim-cevap-baslik", "Destek cevabı · " + trSaat(talep.cevap_zamani)));
    cevapKutu.append(el("p", "yardim-cevap-metin", talep.cevap_metni));
    bolum.append(cevapKutu);
  }

  const acikMi = talep.durum === "otomatik_cevap" || talep.durum === "insan_bekliyor";
  if (acikMi && !destekModu()) {
    const dugmeler = el("div", "yardim-sonuc-dugmeler");
    const duzeldi = dugme("Düzeldi", "yardim-duzeldi-dugme", () => talepSonucGonder(talep.id, "duzeldi"));
    duzeldi.id = "yardim-duzeldi";
    duzeldi.disabled = y.gonderiliyor;
    const duzelmedi = dugme("Düzelmedi, bizi arayın", "yardim-duzelmedi-dugme", () => talepSonucGonder(talep.id, "duzelmedi"));
    duzelmedi.id = "yardim-duzelmedi";
    duzelmedi.disabled = y.gonderiliyor || talep.durum === "insan_bekliyor";
    if (talep.durum === "insan_bekliyor") {
      duzelmedi.textContent = "Sorumlu kişiye iletildi";
    }
    dugmeler.append(duzeldi, duzelmedi);
    bolum.append(dugmeler);
    bolum.append(el("p", "not yardim-sonuc-not", "Düzelmezse sorumlu kişiye iletilir, aynı gün dönüş yapılır."));
  }
  return bolum;
}

function panelCiz() {
  if (!y.panel) {
    return;
  }
  const kartlar = kartlariHesapla();
  tetikDugmeGuncelle(kartlar);
  if (!y.acik) {
    return;
  }
  y.panel.textContent = "";

  // Üst başlık
  const ust = el("div", "yardim-panel-ust");
  const baslikKutu = el("div");
  const h2 = el("h2", "yardim-panel-baslik", "Yardım ve destek");
  h2.id = "yardim-panel-baslik";
  baslikKutu.append(h2);
  baslikKutu.append(el("p", "yardim-panel-alt", "Sistem 7/24 kendini izler. Sorun olursa önce hazır adımlar, gerekirse sorumlu kişi."));
  const kapat = dugme("✕", "yardim-kapat", yardimKapat);
  kapat.id = "yardim-kapat";
  kapat.setAttribute("aria-label", "Yardım ve destek panelini kapat");
  ust.append(baslikKutu, kapat);
  y.panel.append(ust);

  // a) SİSTEM DURUMU
  const durumBolum = el("section", "yardim-bolum");
  const saatYazi = trSaat(Date.now());
  durumBolum.append(el("h3", "yardim-bolum-baslik", "SİSTEM DURUMU · " + saatYazi + "'DE DENETLENDİ"));
  const izgara = el("div", "yardim-durum-izgara");
  for (const k of kartlar) {
    izgara.append(durumKartiCiz(k));
  }
  durumBolum.append(izgara);
  y.panel.append(durumBolum);

  // b) SORUN MU VAR?
  const destekOturumu = destekModu();
  if (destekOturumu) {
    const bilgi = el("section", "yardim-bolum");
    bilgi.append(el("p", "not", "Uzaktan destek oturumunda yeni destek talebi açılamaz."));
    y.panel.append(bilgi);
  } else if (!y.gocYok) {
    const formBolum = el("section", "yardim-bolum");
    formBolum.id = "yardim-sorun-bolum";
    formBolum.append(el("h3", "yardim-bolum-baslik", "SORUN MU VAR?"));
    const katKutu = el("div", "yardim-kategoriler");
    katKutu.setAttribute("role", "radiogroup");
    katKutu.setAttribute("aria-label", "Sorun kategorisi");
    for (const k of SORUN_KATEGORILERI) {
      const secili = y.seciliKategori === k.id;
      const b = dugme(k.etiket, "yardim-kat-dugme" + (secili ? " secili" : ""), () => {
        y.seciliKategori = k.id;
        panelCiz();
      });
      b.dataset.kategori = k.id;
      b.setAttribute("aria-pressed", secili ? "true" : "false");
      katKutu.append(b);
    }
    formBolum.append(katKutu);

    const notLabel = el("label", "yardim-not-uyari", "Müşteri adı, telefon ya da tutar yazmayın.");
    notLabel.setAttribute("for", "yardim-not");
    const notInput = el("textarea", "yardim-not-girdi");
    notInput.id = "yardim-not";
    notInput.rows = 2;
    notInput.maxLength = 200;
    notInput.placeholder = "İsteğe bağlı kısa not (en fazla 200 karakter)…";
    notInput.value = y.notMetin;
    notInput.addEventListener("input", () => {
      y.notMetin = notInput.value.slice(0, 200);
    });
    formBolum.append(notLabel, notInput);

    const teshisNot = el(
      "p",
      "yardim-teshis-not",
      "Teşhis bilgisi eklenir: sürüm, son hatalar, bulunduğun ekran. Müşteri isimleri ve tutarlar gönderilmez."
    );
    formBolum.append(teshisNot);

    if (y.mesajMetin) {
      const m = el("p", "yardim-panel-mesaj " + (y.mesajTur || "bilgi"), y.mesajMetin);
      m.setAttribute("role", y.mesajTur === "hata" ? "alert" : "status");
      formBolum.append(m);
    }

    const kategoriSecili = Boolean(y.seciliKategori);
    const gonder = dugme(y.gonderiliyor ? "Gönderiliyor…" : "Destek iste", "ana yardim-gonder-dugme", () => talepGonder(kartlar));
    gonder.id = "yardim-gonder";
    gonder.disabled = y.gonderiliyor || !kategoriSecili;
    formBolum.append(gonder);
    if (!kategoriSecili && !y.gonderiliyor) {
      const ipucu = el("p", "not yardim-secim-ipucu", "Önce sorunu seçin");
      ipucu.id = "yardim-secim-ipucu";
      formBolum.append(ipucu);
    }
    y.panel.append(formBolum);
  }

  // c) AÇIK TALEP
  if (y.talep) {
    y.panel.append(talepBolumuCiz(y.talep));
  }
}

async function talepYenile() {
  if (!y.acik) {
    return null;
  }
  const r = await api("/api/yaghane/destek/talep").catch(() => null);
  if (!r) {
    return null;
  }
  if (r.status === 503 && r.body && r.body.hata === "GOC_GEREKLI") {
    y.gocYok = true;
    if (Array.isArray(r.body.ekranlar)) {
      y.ekranlar = r.body.ekranlar;
    }
    yoklamayiDurdur();
    panelCiz();
    return r;
  }
  if (r.status === 200 && r.body) {
    y.gocYok = false;
    y.talep = r.body.talep || null;
    if (Array.isArray(r.body.ekranlar)) {
      y.ekranlar = r.body.ekranlar;
    }
    panelCiz();
  }
  return r;
}

async function talepGonder(kartlar) {
  if (y.gonderiliyor || destekModu() || y.gocYok || !y.seciliKategori) {
    return null;
  }
  y.gonderiliyor = true;
  y.mesajMetin = "";
  panelCiz();
  const sayfa = buSayfa();
  const arizaKodu = seciliArizaKodu(y.seciliKategori, kartlar);
  const temizNot = notTemizle(y.notMetin, 200);
  const teshis = teshisPaketiKur({
    surum: SURUM,
    sayfa: sayfa.sayfa,
    gorunum: sayfa.gorunum,
    rol: mevcutRol(),
    bayat: Boolean(bayatsaMetin()),
    kesinti: kesintiDurumu(),
    kuyrukSayisi: kuyrukSayisi(depo()),
    sonHatalar: sonHatalar(),
    ua: typeof navigator !== "undefined" ? navigator.userAgent : "",
  });
  const r = await api("/api/yaghane/destek/talep", "POST", {
    kategori: y.seciliKategori,
    ariza_kodu: arizaKodu,
    not: temizNot,
    teshis,
  }).catch(() => null);
  y.gonderiliyor = false;
  if (!r || r.status !== 201 || !r.body || !r.body.talep) {
    if (r && r.status === 503 && r.body && r.body.hata === "GOC_GEREKLI") {
      y.gocYok = true;
      yoklamayiDurdur();
      panelCiz();
      return r;
    }
    y.mesajMetin = apiHataMetni(r, "Talep gönderilemedi; bağlantıyı denetleyin.", "B-101");
    y.mesajTur = "hata";
    panelCiz();
    return r;
  }
  y.talep = r.body.talep;
  y.seciliKategori = null;
  y.notMetin = "";
  y.mesajMetin = "Talep açıldı (" + y.talep.kod + ").";
  y.mesajTur = "bilgi";
  panelCiz();
  return r;
}

async function talepSonucGonder(id, sonuc) {
  if (y.gonderiliyor || destekModu()) {
    return null;
  }
  y.gonderiliyor = true;
  y.mesajMetin = "";
  panelCiz();
  const r = await api("/api/yaghane/destek/talep/" + id + "/sonuc", "PUT", { sonuc }).catch(() => null);
  y.gonderiliyor = false;
  if (!r || r.status !== 200 || !r.body || !r.body.talep) {
    y.mesajMetin = apiHataMetni(r, "Durum güncellenemedi.", "B-101");
    y.mesajTur = "hata";
    panelCiz();
    return r;
  }
  if (sonuc === "duzeldi") {
    y.talep = null;
    y.mesajMetin = "Talep çözüldü olarak kapatıldı. İyi çalışmalar.";
    y.mesajTur = "bilgi";
  } else {
    y.talep = r.body.talep;
    y.mesajMetin = "Sorumlu kişiye acil bildirim gönderildi.";
    y.mesajTur = "bilgi";
  }
  panelCiz();
  return r;
}

function yoklamayiBaslat() {
  yoklamayiDurdur();
  if (y.gocYok) {
    return;
  }
  y.zamanlayici = setInterval(() => {
    if (y.acik && (typeof document === "undefined" || document.visibilityState === "visible")) {
      talepYenile();
    }
  }, TALEP_YOKLAMA_MS);
}

function yoklamayiDurdur() {
  if (y.zamanlayici) {
    clearInterval(y.zamanlayici);
    y.zamanlayici = null;
  }
}

export function yardimAc() {
  panelKabiKur();
  y.acik = true;
  y.mesajMetin = "";
  if (y.perde) {
    y.perde.classList.remove("gizli");
  }
  if (y.panel) {
    y.panel.classList.remove("gizli");
  }
  if (y.tetikDugme) {
    y.tetikDugme.setAttribute("aria-expanded", "true");
  }
  panelCiz();
  talepYenile();
  yoklamayiBaslat();
}

export function yardimKapat() {
  y.acik = false;
  yoklamayiDurdur();
  if (y.perde) {
    y.perde.classList.add("gizli");
  }
  if (y.panel) {
    y.panel.classList.add("gizli");
  }
  if (y.tetikDugme) {
    y.tetikDugme.setAttribute("aria-expanded", "false");
  }
}

export function yardimAcikMi() {
  return y.acik;
}

/** Ofis / havuzcu açılışında bir kez bağlanır. */
export function yardimBagla(secenek = {}) {
  if (secenek.kantarOku) {
    y.kantarOku = secenek.kantarOku;
  }
  if (secenek.mesajGoster) {
    y.mesajGoster = secenek.mesajGoster;
  }
  if (!y.kuruldu && typeof document !== "undefined") {
    y.kuruldu = true;
    document.addEventListener("keydown", (olay) => {
      if (y.acik && olay.key === "Escape") {
        olay.preventDefault();
        yardimKapat();
      }
    });
  }
}

/** Her /gun cevabında çağrılır; ek istek atmaz, yalnız durum noktası ve açık paneli günceller. */
export function yardimVerisi(veri) {
  y.veri = veri || null;
  if (y.acik) {
    panelCiz();
  } else {
    tetikDugmeGuncelle(kartlariHesapla());
  }
}

/** Yalnız testler için durumu sıfırlar. */
export function yardimSifirla() {
  yoklamayiDurdur();
  y.acik = false;
  y.veri = null;
  y.ekranlar = [];
  y.talep = null;
  y.gocYok = false;
  y.seciliKategori = null;
  y.notMetin = "";
  y.gonderiliyor = false;
  y.mesajMetin = "";
  y.mesajTur = "";
  y.tetikDugme = null;
  y.perde = null;
  y.panel = null;
}
