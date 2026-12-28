import { ONAY_KORUMA_MS, api, ayarDoldur, ayarTemizle, dugme, el, kg } from "./ortak.js";
import { hatDugmesi, gozIslemKilidi } from "./tazelik.js";
import { islemKimligi } from "./kuyruk.js";
import { destekModu } from "./destekGorunum.js";
import {
  VARSAYILAN_GOZ, asama, bitisYazisi, cevrimdisiIsMi, gidenIs, iyelikliAd, sureUyarisi,
  gozPaneliAcikMi, gozYeri, ilerleme, patronGozYetkiliMi,
} from "./gozHesap.js";

const durum = {
  yardim: {},
  cizimNo: 0,
  kilit: new Map(),
  ayarMesaj: "",
};

function ad(s) {
  return durum.adlar.get(s.id) || "Sıra " + s.sira_no;
}

function baglantiYok() {
  return globalThis.navigator?.onLine === false || durum.veri.cevrimdisi || durum.yardim.agYok?.();
}

function kilitli(no) {
  return durum.gonderiliyor || baglantiYok() || durum.kilit.get(no) > Date.now();
}

function istek(s, no, tur) {
  return {
    s, no, tur,
    yol: "/api/yaghane/sira/" + s.id + "/goz/" + tur,
    govde: { baslama: s.baslama, goz_no: no, op_id: islemKimligi() },
  };
}

async function gonder(is) {
  const { no, tur, s, yol, govde } = is;
  if (kilitli(no) || (durum.belirsiz && durum.belirsiz !== is)) {
    return;
  }
  durum.gonderiliyor = true;
  durum.soru = null;
  durum.bant = null;
  gozIslemKilidi(true);
  void ciz();
  try {
    const dogru = r => tur === "bitti" ? r?.body?.durum === "bitti" : r?.body?.islem === tur;
    const sor = () => api(yol, "POST", govde, { zamanAsimiMs: 10000 }).catch(() => null);
    let r = await sor();
    if (!r || r.status >= 500 || (r.status === 200 && !dogru(r))) {
      r = await sor();
    }
    durum.belirsiz = null;
    if (r?.status === 200 && dogru(r)) {
      if (tur === "bitti") {
        durum.secim = null;
      } else if (tur !== "geri") {
        durum.bant = { s, no, tur, son: Date.now() + 12000 };
        setTimeout(ciz, 12050);
      }
    } else if (!r || r.status >= 500 || r.status === 200) {
      durum.belirsiz = is;
    } else {
      const mesaj = r.status === 409
        ? "Göz " + no + " değişti veya geri alma süresi doldu. Listeyi kontrol edin."
        : r.body?.mesaj || "Göz işlemi yapılamadı.";
      durum.yardim.mesaj(mesaj, "uyari");
    }
    await durum.yardim.yenile();
  } finally {
    durum.kilit.set(no, Date.now() + 2000);
    durum.gonderiliyor = false;
    gozIslemKilidi(false);
    void ciz();
    setTimeout(ciz, 2010);
  }
}

function gozDugmesi(s, no, tur, metin, sinif, eylem) {
  const b = dugme(metin, sinif, () => {
    if (!kilitli(no) && !durum.belirsiz) {
      if (eylem) {
        eylem();
      } else {
        void gonder(istek(s, no, tur));
      }
    }
  });
  b.disabled = Boolean(kilitli(no) || durum.belirsiz || cevrimdisiIsMi(s));
  return b;
}

const SVG_NS = "http://www.w3.org/2000/svg";

function svgOge(etiket, sinif, oznitelikler = {}) {
  const oge = document.createElementNS(SVG_NS, etiket);
  if (sinif) {
    oge.setAttribute("class", sinif);
  }
  for (const [ad, deger] of Object.entries(oznitelikler)) {
    oge.setAttribute(ad, String(deger));
  }
  return oge;
}

function tekneSvgKur(gozNo) {
  const kirpId = "goz-hazne-kirp-" + gozNo;
  const svg = svgOge("svg", "goz-svg", {
    viewBox: "0 0 200 92",
    "aria-hidden": "true",
    focusable: "false",
  });
  const defs = svgOge("defs");
  const clip = svgOge("clipPath", "", { id: kirpId });
  clip.append(svgOge("rect", "", { x: 18, y: 16, width: 164, height: 60, rx: 30, ry: 30 }));
  defs.append(clip);

  const disTekne = svgOge("rect", "goz-svg-dis", { x: 10, y: 8, width: 180, height: 76, rx: 38, ry: 38 });
  const icTekne = svgOge("rect", "goz-svg-ic", { x: 18, y: 16, width: 164, height: 60, rx: 30, ry: 30 });

  const hazneGrup = svgOge("g", "", { "clip-path": "url(#" + kirpId + ")" });
  const hamur = svgOge("rect", "goz-svg-hamur", { x: 18, y: 16, width: 164, height: 60, rx: 30, ry: 30 });
  hamur.dataset.seviye = "0";
  hazneGrup.append(hamur);

  const solYatak = svgOge("rect", "goz-svg-yatak", { x: 4, y: 41, width: 10, height: 10, rx: 3, ry: 3 });
  const sagYatak = svgOge("rect", "goz-svg-yatak", { x: 186, y: 41, width: 10, height: 10, rx: 3, ry: 3 });
  const mil = svgOge("line", "goz-svg-mil", { x1: 14, y1: 46, x2: 186, y2: 46 });

  const kurekGrup = svgOge("g", "goz-svg-kurekler");
  const konumlar = [48, 82, 118, 152];
  for (let i = 0; i < konumlar.length; i++) {
    const x = konumlar[i];
    const ters = i % 2 === 1;
    const kanat = svgOge("g", ters ? "goz-svg-kurek goz-svg-kurek-ters" : "goz-svg-kurek");
    kanat.append(
      svgOge("line", "goz-svg-kol", { x1: x, y1: 24, x2: x, y2: 68 }),
      svgOge("rect", "goz-svg-bicak", { x: x - 6, y: 22, width: 12, height: 6, rx: 2, ry: 2 }),
      svgOge("rect", "goz-svg-bicak", { x: x - 6, y: 64, width: 12, height: 6, rx: 2, ry: 2 })
    );
    kurekGrup.append(kanat);
  }

  svg.append(defs, disTekne, icTekne, hazneGrup, solYatak, sagYatak, kurekGrup, mil);
  return { svg, hamur };
}

function gozRenkNo(siraNo) {
  return Math.abs(Math.trunc(Number(siraNo) || 0)) % 6 + 1;
}

function kartKur(no) {
  const kart = el("article", "goz-kart");
  const ust = el("div", "goz-kart-ust");
  const rozet = el("span", "goz-durum");
  ust.append(el("strong", "goz-no", "Göz " + no), rozet);
  const { svg, hamur } = tekneSvgKur(no);
  const isim = el("b");
  const saat = el("span", "goz-sure");
  const cubuk = el("progress");
  cubuk.setAttribute("aria-label", "Göz " + no + " yoğurma süresi");
  const tuslar = el("div", "goz-tuslar");
  kart.append(ust, svg, isim, saat, cubuk, tuslar);
  return { kart, rozet, hamur, isim, saat, cubuk, tuslar };
}

function tekGoz(d, no, goz, isler, giden, salt, simdi) {
  const a = goz.atama.find(x => x.goz_no === no);
  const s = a ? isler.find(x => x.id === a.sira_id) : giden;
  const ara = a && (durum.veri.ayar?.duraklama || a.bitis_ms == null);
  const bitti = a && !ara && a.bitis_ms <= simdi;
  const renk = a && s ? " goz-renk-" + gozRenkNo(s.sira_no) : "";
  const hal = ara ? " goz-duraklatildi" : bitti ? " goz-suresi-doldu" : "";
  const sinif = "goz-kart" + (a ? " goz-dolu" : "") + renk + hal;
  if (d.kart.className !== sinif) {
    d.kart.className = sinif;
    d.hamur.dataset.seviye = a ? "100" : "0";
  }
  metinGuncelle(d.rozet, !a ? "Boş" : ara ? "Arada" : bitti ? "Süresi doldu" : "Dolu");
  metinGuncelle(d.isim, a && s ? ad(s) : "");
  const saat = a && !ara ? bitisYazisi(a, simdi) : "";
  metinGuncelle(d.saat, bitti ? saat.slice(0, 5) : saat);
  if (saat) {
    // Ham bitiş dolumdan sonraki araları da içerir.
    const oran = 1 - (a.bitis_ms - simdi) / (goz.sure_dk * 60000);
    const deger = Math.max(0, Math.min(1, oran));
    if (d.cubuk.value !== deger) {
      d.cubuk.value = deger;
    }
  }
  const son = a && goz.atama.filter(x => x.sira_id === a.sira_id).length === 1;
  const geri = Boolean(a?.dolum_ms && simdi - a.dolum_ms <= 1800000);
  const imza = JSON.stringify([salt, s?.id, s?.baslama, !!a, a?.dolum_ms, son]);
  if (d.imza !== imza) {
    d.imza = imza;
    d.tuslar.textContent = "";
    d.geri = null;
    if (s && !salt) {
      anaTusKur(d.tuslar, s, no, a, son);
    }
  }
  if (!s || salt) {
    return;
  }
  if (!a) {
    const b = d.tuslar.children[0];
    const metin = "Doldur: " + ad(s);
    if (b.textContent !== metin) {
      metinGuncelle(b, metin);
      b.setAttribute("aria-label", metin);
    }
  }
  if (geri && !d.geri) {
    d.geri = gozDugmesi(s, no, "geri", "Yanlış göz, geri al", "goz-geri");
    d.tuslar.append(d.geri);
  } else if (!geri && d.geri) {
    d.geri.remove();
    d.geri = null;
  }
  const pasif = Boolean(kilitli(no) || durum.belirsiz || cevrimdisiIsMi(s));
  for (const b of d.tuslar.children) {
    if (b.disabled !== pasif) {
      b.disabled = pasif;
    }
  }
}

function anaTusKur(tuslar, s, no, a, son) {
  if (!a) {
    const b = gozDugmesi(s, no, "doldur", durum.usta ? "DOLDUR" : "", "ana");
    if (durum.usta) {
      b.setAttribute("aria-label", "Göz " + no + ", " + ad(s) + ", doldur");
    }
    tuslar.append(b);
    return;
  }
  tuslar.append(gozDugmesi(s, no, "bosalt", durum.usta ? "BOŞALDI" : "Boşaldı", "", son ? () => {
    durum.soru = a;
    durum.degistir = false;
    if (durum.usta) {
      durum.kilit.set(no, Date.now() + ONAY_KORUMA_MS);
      setTimeout(ciz, ONAY_KORUMA_MS + 10);
    }
    void ciz().then(() => {
      durum.kap?.querySelector?.(".goz-soru")?.scrollIntoView({ block: "nearest" });
    });
  } : null));
}

function sonSoru(kart, s, no) {
  const soru = el("div", "goz-soru");
  soru.append(el("strong", "", iyelikliAd(ad(s)) + " malı bitti mi?"));
  const eksik = s.goz_dolum < s.goz_plan;
  if (durum.usta) {
    soru.append(ustaBitir(s, no));
  } else {
    soru.append(ofisBitir(s, eksik));
  }
  const hayir = durum.usta ? "HAYIR, GÖZ BEKLİYOR" : "Hayır, göz bekliyor";
  soru.append(gozDugmesi(s, no, "bosalt", hayir, eksik && !durum.usta ? "ana" : ""));
  soru.append(dugme("Vazgeç", "", () => {
    durum.soru = null;
    if (durum.usta) {
      durum.kilit.delete(no);
    }
    void ciz();
  }));
  kart.append(soru);
}

function ofisBitir(s, eksik) {
  const evet = dugme("Evet, sıkımı bitir", eksik ? "" : "ana", () => {
    durum.soru = null;
    void durum.yardim.bittiYapBildir(s, evet, true);
  });
  return hatDugmesi(evet);
}

function secimYap(s) {
  const ekDolum = s.goz_dolum >= s.goz_plan ? s.goz_dolum : null;
  durum.secim = { id: s.id, baslama: s.baslama, ekDolum };
  durum.degistir = false;
  void ciz();
}

function isSatiri(s, giden, goz, salt) {
  const aktif = s.durum === "isleniyor";
  const secili = giden === s;
  const kart = el("div", "goz-is" + (secili ? " goz-secili" : ""));
  kart.classList.add("goz-renk-" + gozRenkNo(s.sira_no));
  const secilebilir = aktif && !salt;
  const sec = () => secimYap(s);
  const bilgi = el("div", "goz-bilgi");
  bilgi.append(el("strong", "", ad(s) + " · " + kg(s.kg)));
  kart.append(bilgi);
  if (aktif) {
    bilgi.append(el("span", "", ilerleme(s, goz)));
    if (secilebilir) {
      if (secili) {
        bilgi.append(el("strong", "goz-secim", "Göze giden mal"));
      } else {
        kart.append(dugme("Bunu seç", "goz-sec", sec));
      }
      kart.addEventListener("click", e => {
        if (!e.target.closest("button")) {
          sec();
        }
      });
    }
  }
  if (salt || s.gecici) {
    return kart;
  }
  const a = durum.soru;
  if (aktif && a?.sira_id === s.id) {
    sonSoru(kart, s, a.goz_no);
  } else {
    const eylem = aktif ? durum.yardim.bittiYapBildir : durum.yardim.baslatYap;
    const b = dugme(aktif ? "Sıkımı bitir" : "Havuza al", aktif ? "" : "ana", () => eylem(s, b));
    kart.append(hatDugmesi(b));
  }
  return kart;
}

function bantCiz(kap) {
  if (baglantiYok()) {
    const metin = durum.usta ? "İnternet yok" : "İnternet yok. Göz işlemleri için bağlantı gerekli.";
    kap.append(el("div", "uyari", metin));
  }
  const is = durum.belirsiz;
  if (is) {
    const b = dugme("Sonucu tekrar sor", "", () => gonder(is));
    b.disabled = Boolean(kilitli(is.no));
    kap.append(el("span", "", "Göz " + is.no + " · İşlem sonucu bilinmiyor."), b);
  }
  if (durum.bant?.son > Date.now()) {
    const { s, no, tur } = durum.bant;
    const bant = el("div", "goz-bant");
    bant.setAttribute("role", "status");
    bant.append(el("span", "", "Göz " + no + " · " + ad(s) + (tur === "doldur" ? " doldu" : " boşaldı")));
    bant.append(gozDugmesi(s, no, "geri", "Geri al", ""));
    kap.append(bant);
  }
}

function kurekHareketi() {
  const { kap, veri } = durum;
  const simdi = Date.now() + durum.sunucuFarkMs;
  const donmeli = durum.panel && !document.hidden && !durum.hareket?.matches
    && !veri.ayar?.duraklama && veri.goz.atama.some(a => a.bitis_ms > simdi);
  if (!donmeli) {
    clearInterval(durum.kurekZamanlayici);
    durum.kurekZamanlayici = null;
  } else if (!durum.kurekZamanlayici) {
    const evir = () => kap.classList.toggle("goz-kurek-evir");
    globalThis.requestAnimationFrame?.(evir);
    durum.kurekZamanlayici = setInterval(evir, 4500);
  }
}

async function ciz() {
  const { kap, veri } = durum;
  const no = ++durum.cizimNo;
  clearTimeout(durum.saat);
  if (!kap) {
    return;
  }
  kap.hidden = !gozPaneliAcikMi(veri);
  if (kap.hidden || !durum.ozetGorunur || !veri.goz.akis) {
    durum.panel = null;
    kurekHareketi();
    kap.textContent = !kap.hidden && !veri.goz.akis ? "Malaksör güncellemesi bekleniyor" : "";
    durum.soru = null;
    return;
  }
  const adlar = await adlariCoz(veri);
  if (no !== durum.cizimNo) {
    return;
  }
  durum.adlar = adlar;
  const { goz, sira } = veri;
  const salt = destekModu() || veri.destek;
  const isler = sira.filter(s => s.durum === "isleniyor");
  const giden = gidenIs(isler, durum.secim);
  if (giden?.id !== durum.secim?.id || giden?.baslama !== durum.secim?.baslama) {
    durum.secim = null;
  }
  const a = durum.soru;
  if (a) {
    const acik = goz.atama.filter(x => x.sira_id === a.sira_id);
    if (acik.length !== 1 || acik[0].goz_no !== a.goz_no || acik[0].dolum_ms !== a.dolum_ms) {
      durum.soru = null;
    }
  }
  if (durum.usta) {
    ustaCiz(kap, goz, isler, giden, salt);
    return;
  }
  if (!durum.panel) {
    kap.textContent = "";
    const baslik = el("div", "goz-baslik");
    const alan = el("div", "goz-yerlesim");
    const izgara = el("div", "goz-izgara");
    const liste = el("div", "goz-isler");
    alan.append(izgara, liste);
    kap.append(baslik, alan);
    durum.panel = { baslik, izgara, liste, kartlar: [] };
  }
  const panel = durum.panel;
  const { baslik, izgara, kartlar } = panel;
  const simdi = Date.now() + durum.sunucuFarkMs;
  while (kartlar.length > goz.adet) {
    kartlar.pop().kart.remove();
  }
  for (let i = 1; i <= goz.adet; i++) {
    if (!kartlar[i - 1]) {
      const d = kartKur(i);
      kartlar.push(d);
      izgara.append(d.kart);
    }
    tekGoz(kartlar[i - 1], i, goz, isler, giden, salt, simdi);
  }
  const bant = durum.bant?.son > Date.now() ? durum.bant : null;
  const is = durum.belirsiz || bant;
  const ustImza = JSON.stringify([salt, goz.adet, goz.atama.length, !!baglantiYok(),
    is, is && ad(is.s), is && !!kilitli(is.no)]);
  if (panel.ustImza !== ustImza) {
    panel.ustImza = ustImza;
    baslik.textContent = "";
    baslik.append(el("strong", "", "Malaksör · " + goz.adet + " göz · " + goz.atama.length + " dolu"));
    if (!salt) {
      bantCiz(baslik);
    }
  }
  const ilk = sira.find(s => s.durum === "sirada");
  const soru = durum.soru;
  const listeImza = JSON.stringify([salt, giden?.id, soru, soru && !!(kilitli(soru.goz_no) || durum.belirsiz),
    ilk && [ilk.id, ilk.sira_no, ilk.kod, ad(ilk), ilk.kg, ilk.gecici],
    isler.map(s => [s.id, s.baslama, s.sira_no, s.kod, ad(s), s.kg, s.asama, s.gecici, s.bekliyor,
      s.goz_dolum, s.goz_plan, gozYeri(s, goz)])]);
  if (panel.listeImza !== listeImza) {
    panel.listeImza = listeImza;
    listeCiz(panel.liste, ilk, isler, giden, goz, salt);
  }
  kurekHareketi();
  durum.saat = setTimeout(ciz, 15000);
}

function listeCiz(liste, ilk, isler, giden, goz, salt) {
  liste.textContent = "";
  for (const grup of ["Sıradaki", "Havuzda", "Malaksörde"]) {
    const satirlar = grup === "Sıradaki" ? [ilk].filter(Boolean) : isler.filter(s => asama(s) === grup);
    if (satirlar.length) {
      liste.append(el("strong", "", grup));
      for (const s of satirlar) {
        liste.append(isSatiri(s, giden, goz, salt));
      }
    }
  }
}

function metinGuncelle(oge, yeniMetin) {
  const hedef = yeniMetin === undefined || yeniMetin === null ? "" : String(yeniMetin);
  if (oge.textContent !== hedef) {
    oge.textContent = hedef;
  }
}

async function adlariCoz(veri) {
  const sira = veri && Array.isArray(veri.sira) ? veri.sira : [];
  const adOf = durum.yardim.adOf;
  const harita = new Map();
  if (!adOf || destekModu() || (veri && veri.destek)) {
    return harita;
  }
  const aktifVeSiradaki = sira.filter((s) => s && (s.durum === "isleniyor" || s.durum === "sirada"));
  const cozulmus = await Promise.all(aktifVeSiradaki.map((s) => adOf(s).catch(() => "")));
  aktifVeSiradaki.forEach((s, i) => {
    harita.set(s.id, cozulmus[i] || "");
  });
  return harita;
}

async function patronAyarYukle() {
  if (!patronGozYetkiliMi(durum.veri, destekModu())) {
    return;
  }
  if (durum.ayarYukleniyor || durum.ayarGocYok) {
    return;
  }
  durum.ayarYukleniyor = true;
  const r = await api("/api/yaghane/goz/ayar", "GET").catch(() => null);
  durum.ayarYukleniyor = false;
  if (r && r.status === 503) {
    durum.ayarGocYok = true;
    durum.ayarVeri = null;
    ayarKartiCiz();
    return;
  }
  if (r && r.status === 200 && r.body) {
    durum.ayarVeri = r.body;
    ayarKartiCiz();
  }
}

async function patronAyarKaydet(kismiGovde, basariMetni) {
  const r = await api("/api/yaghane/goz/ayar", "PUT", kismiGovde).catch(() => null);
  if (!r || r.status !== 200 || !r.body) {
    const hataMetni = (r && r.body && r.body.mesaj) || "Malaksör ayarı kaydedilemedi.";
    durum.ayarMesaj = hataMetni;
    if (durum.yardim.mesaj) {
      durum.yardim.mesaj(hataMetni, "uyari");
    }
    ayarKartiCiz();
    return;
  }
  durum.ayarVeri = r.body;
  durum.ayarMesaj = basariMetni;
  if (durum.ayarKap) {
    ayarTemizle(durum.ayarKap);
  }
  ayarKartiCiz();
  if (durum.yardim.mesaj) {
    durum.yardim.mesaj(basariMetni, "bilgilendirme");
  }
  if (durum.yardim.yenile) {
    await durum.yardim.yenile();
  }
}

function ayarAlanSatiri(etiketMetni, id, min, max) {
  const kapsayici = el("label", "goz-ayar-alan", etiketMetni);
  const girdi = el("input");
  girdi.type = "number";
  girdi.id = id;
  girdi.min = String(min);
  girdi.max = String(max);
  girdi.step = "1";
  girdi.required = true;
  kapsayici.append(girdi);
  return { kapsayici, girdi };
}

function ayarKartiIskeletiKur(kap) {
  const h = el("h2", null, "Malaksör");
  h.id = "goz-ayar-baslik";
  const not = el("p", "not");

  const acKapatSatir = el("div", "dugmeler");
  const acKapat = el("button", "", "");
  acKapat.type = "button";
  acKapat.id = "goz-ayar-ac-kapat";
  acKapat.addEventListener("click", () => {
    const mevcut = durum.ayarVeri || VARSAYILAN_GOZ;
    const yeniAcik = Number(mevcut.acik) === 1 ? 0 : 1;
    const ileti = yeniAcik === 1 ? "Malaksör açıldı." : "Malaksör kapatıldı.";
    void patronAyarKaydet({ acik: yeniAcik }, ileti);
  });
  acKapatSatir.append(acKapat);

  const form = el("form", "goz-ayar-form");
  form.id = "goz-ayar-form";
  const izgara = el("div", "goz-ayar-izgara");
  const adetAlan = ayarAlanSatiri("Göz sayısı (1–12)", "goz-ayar-adet", 1, 12);
  const hedefAlan = ayarAlanSatiri("Hedef kilo (kg)", "goz-ayar-hedef", 1, 100000);
  const enCokAlan = ayarAlanSatiri("En çok kilo (kg)", "goz-ayar-encok", 1, 100000);
  const sureAlan = ayarAlanSatiri("Süre (dakika)", "goz-ayar-sure", 1, 1440);
  izgara.append(adetAlan.kapsayici, hedefAlan.kapsayici, enCokAlan.kapsayici, sureAlan.kapsayici);

  const kaydetSatir = el("div", "dugmeler");
  const kaydet = el("button", "ana", "Göz ayarını kaydet");
  kaydet.type = "submit";
  kaydet.id = "goz-ayar-kaydet";
  kaydetSatir.append(kaydet);
  form.append(izgara, kaydetSatir);

  form.addEventListener("submit", (olay) => {
    olay.preventDefault();
    const mevcut = durum.ayarVeri || VARSAYILAN_GOZ;
    const govde = {
      acik: Number(mevcut.acik) === 1 ? 1 : 0,
      adet: Number(adetAlan.girdi.value),
      hedef_kg: Number(hedefAlan.girdi.value),
      en_cok_kg: Number(enCokAlan.girdi.value),
      sure_dk: Number(sureAlan.girdi.value),
    };
    void patronAyarKaydet(govde, "Malaksör ayarı kaydedildi.");
  });

  const bilgi = el("p", "not goz-ayar-bilgi", "");
  bilgi.setAttribute("role", "status");

  kap.append(h, not, acKapatSatir, form, bilgi);
  durum.ayarFormElemanlari = {
    not,
    acKapat,
    adet: adetAlan.girdi,
    hedef: hedefAlan.girdi,
    enCok: enCokAlan.girdi,
    sure: sureAlan.girdi,
    bilgi,
  };
}

function ayarKartiCiz() {
  const kap = durum.ayarKap;
  if (!kap) {
    return;
  }
  if (!patronGozYetkiliMi(durum.veri, destekModu()) || durum.ayarGocYok) {
    kap.hidden = true;
    kap.textContent = "";
    durum.ayarFormElemanlari = null;
    return;
  }
  if (!durum.ayarVeri) {
    if (durum.veri && durum.veri.goz) {
      durum.ayarVeri = {
        acik: 1,
        adet: durum.veri.goz.adet,
        hedef_kg: durum.veri.goz.hedef_kg,
        en_cok_kg: durum.veri.goz.en_cok_kg,
        sure_dk: durum.veri.goz.sure_dk,
      };
    } else {
      kap.hidden = true;
      void patronAyarYukle();
      return;
    }
  }

  kap.hidden = false;
  if (!durum.ayarFormElemanlari) {
    ayarKartiIskeletiKur(kap);
  }
  const f = durum.ayarFormElemanlari;
  const a = durum.ayarVeri;
  const acik = Number(a.acik) === 1;
  metinGuncelle(f.not, acik
    ? "Müşteriyi havuza alın. Ana sayfadan her gözün dolumunu ve boşalmasını ayrı kaydedin."
    : "Ana sayfada malaksör gözlerinin doluluğunu, sıra payını ve kalan süresini gösterir. Sıkım akışını değiştirmez.");
  f.acKapat.className = acik ? "" : "ana";
  f.acKapat.setAttribute("aria-pressed", acik ? "true" : "false");
  metinGuncelle(f.acKapat, acik ? "Malaksör: açık (kapat)" : "Malaksör: kapalı (aç)");

  ayarDoldur(f.adet, a.adet);
  ayarDoldur(f.hedef, a.hedef_kg);
  ayarDoldur(f.enCok, a.en_cok_kg);
  ayarDoldur(f.sure, a.sure_dk);
  metinGuncelle(f.bilgi, durum.ayarMesaj);
  f.bilgi.hidden = !durum.ayarMesaj;
}

// ---------------------------------------------------------------- panel.js ve ofis.js dış arayüzü

export function gozPanelKabi() {
  durum.hareket = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  durum.hareket?.addEventListener?.("change", kurekHareketi);
  document.addEventListener("visibilitychange", kurekHareketi);
  window.addEventListener?.("online", ciz);
  window.addEventListener?.("offline", ciz);
  const kap = el("section", "kart goz-panel");
  kap.id = "ozet-goz-panel";
  kap.hidden = true;
  durum.panel = null;
  durum.kap = kap;
  return kap;
}

export function gozAyarKabi() {
  const kap = el("section", "kart goz-ayar-kart");
  kap.id = "goz-ayar-kart";
  kap.setAttribute("aria-labelledby", "goz-ayar-baslik");
  kap.hidden = true;
  durum.ayarKap = kap;
  return kap;
}

export function gozPanelYardimi(yardim) {
  durum.yardim = yardim || {};
}

export function gozPanelGorunur(ozetAcik, ayarlarAcik = false) {
  durum.ozetGorunur = Boolean(ozetAcik);
  durum.ayarGorunur = Boolean(ayarlarAcik);
  if (durum.ayarGorunur && patronGozYetkiliMi(durum.veri, destekModu())) {
    void patronAyarYukle();
  }
  void ciz();
}

export function gozPanelVerisi(veri) {
  durum.veri = veri || null;
  if (veri && Number.isFinite(Number(veri.simdi))) {
    durum.sunucuFarkMs = Number(veri.simdi) - Date.now();
  }
  if (veri && veri.goz && durum.ayarVeri) {
    durum.ayarVeri = {
      acik: 1,
      adet: veri.goz.adet,
      hedef_kg: veri.goz.hedef_kg,
      en_cok_kg: veri.goz.en_cok_kg,
      sure_dk: veri.goz.sure_dk,
    };
  }
  ayarKartiCiz();
  return ciz();
}

export function ustaAc(ekran, yardim, ses) {
  durum.usta = { ses, ekran };
  durum.yardim = yardim;
  durum.kap = el("div", "usta-icerik");
  ekran.prepend(durum.kap);
  durum.ozetGorunur = true;
  window.addEventListener("online", ciz);
  window.addEventListener("offline", ciz);
  void gozPanelVerisi(yardim.veri());
}

export function ustaKapat() {
  if (!durum.usta) {
    return;
  }
  clearTimeout(durum.saat);
  durum.cizimNo++;
  durum.kap = null;
  durum.usta = null;
  durum.soru = null;
  durum.degistir = false;
  window.removeEventListener("online", ciz);
  window.removeEventListener("offline", ciz);
}

function ustaBaslik(kap, isler, giden, goz) {
  const ust = el("div", "usta-baslik");
  const isim = giden ? ad(giden) + " · " + kg(giden.kg) : "–";
  ust.append(el("strong", "", "Göze giden: " + isim));
  const degistir = dugme(durum.degistir ? "Vazgeç" : "Değiştir", "", () => {
    durum.degistir = !durum.degistir;
    durum.soru = null;
    void ciz();
  });
  degistir.disabled = !isler.length;
  ust.append(degistir);
  kap.append(ust);
  if (durum.degistir) {
    const liste = el("div", "usta-secimler");
    for (const s of isler) {
      const metin = ad(s) + " · " + kg(s.kg) + " · " + ilerleme(s, goz);
      const sec = dugme(metin, "", () => secimYap(s));
      if (durum.adlar.get(s.id)) {
        sec.textContent = "";
        sec.append(el("b", "", ad(s)), el("small", "", "Sıra " + s.sira_no));
        sec.append(el("div", "", kg(s.kg) + " · " + ilerleme(s, goz)));
      }
      liste.append(sec);
    }
    kap.append(liste);
  }
}

function ustaBitir(s, no) {
  const bitir = () => gonder({
    s, no, tur: "bitti",
    yol: "/api/yaghane/sira/" + s.id + "/bitti",
    govde: { op_id: islemKimligi(), baslama: s.baslama, kg: s.kg },
  });
  return gozDugmesi(s, no, "bitti", "EVET, BİTTİ", "ana", bitir);
}

function doldurmaEngeli(s, no, isler, salt) {
  if (salt) {
    return "Yetki yok";
  }
  if (baglantiYok()) {
    return "Bağlantı yok";
  }
  if (durum.belirsiz) {
    return "Sonucu tekrar sor";
  }
  if (kilitli(no) || cevrimdisiIsMi(s)) {
    return "İşlem sürüyor";
  }
  if (!s) {
    const dolu = isler.length && isler.every(is => is.goz_plan > 0 && is.goz_dolum >= is.goz_plan);
    return dolu ? "Planı doldu" : "İş seçilmedi";
  }
  return "";
}

function ustaKart(no, goz, isler, giden, simdi, salt) {
  const a = goz.atama.find(x => x.goz_no === no);
  const s = a ? isler.find(x => x.id === a.sira_id) : giden;
  const dk = durum.veri.ayar?.duraklama || a?.bitis_ms == null ? null : Math.ceil((a.bitis_ms - simdi) / 60000);
  const doldu = dk != null && dk <= 0;
  const kart = el("article", "usta-kart");
  kart.classList.toggle("usta-dolu", Boolean(a));
  kart.classList.toggle("usta-sure", doldu);
  if (a && s && durum.soru?.goz_no === no) {
    sonSoru(kart, s, no);
    return kart;
  }
  kart.append(el("strong", "usta-no", String(no)));
  kart.append(el("b", "", a && s ? ad(s) : ""));
  if (a && s && durum.adlar.get(s.id)) {
    kart.append(el("small", "", "Sıra " + s.sira_no));
  }
  const kalan = dk == null ? "Arada" : doldu ? "SÜRESİ DOLDU" : dk + " dk kaldı";
  kart.append(el("span", "", a ? kalan : "Boş"));
  if (!s) {
    const bos = dugme("DOLDUR", "", () => {});
    bos.disabled = true;
    kart.append(bos);
  } else {
    const son = a && goz.atama.filter(x => x.sira_id === a.sira_id).length === 1;
    const tuslar = el("div", "usta-tus");
    anaTusKur(tuslar, s, no, a, son);
    kart.append(tuslar);
  }
  if (!a) {
    const neden = doldurmaEngeli(s, no, isler, salt);
    if (neden) {
      kart.append(el("small", "usta-neden", neden));
    }
  }
  return kart;
}

function ustaCiz(kap, goz, isler, giden, salt) {
  const { ekran, ses } = durum.usta;
  const simdi = Date.now() + durum.sunucuFarkMs;
  const yok = baglantiYok();
  const fabrika = durum.veri.yaghane.kisa_ad;
  let uyar = false;
  let bekle = 15000;
  for (const a of goz.atama) {
    if (!yok && !durum.veri.ayar?.duraklama && sureUyarisi(durum.yardim.depo, fabrika, a, simdi)) {
      uyar = true;
    }
    if (a.bitis_ms > simdi) {
      bekle = Math.min(bekle, (a.bitis_ms - simdi) % 60000 + 50);
    }
  }
  if (uyar) {
    ses();
  }
  const imza = JSON.stringify([goz, durum.veri.ayar?.duraklama, isler.map(s => [s.id, ad(s), s.sira_no, cevrimdisiIsMi(s), s.kg, s.baslama, s.goz_dolum, s.goz_plan]),
    goz.atama.map(a => a.bitis_ms == null ? null : Math.ceil((a.bitis_ms - simdi) / 60000)),
    Array.from(durum.kilit, ([n]) => kilitli(n)), durum.gonderiliyor, giden?.id, durum.soru,
    durum.degistir, durum.belirsiz, durum.bant?.son > Date.now() && durum.bant, salt, !!yok]);
  if (durum.usta.imza !== imza) {
    const kaydirma = kap.querySelector?.(".usta-izgara")?.scrollTop || 0;
    durum.usta.imza = imza;
    kap.textContent = "";
    bantCiz(kap);
    ustaBaslik(kap, isler, giden, goz);
    const izgara = el("div", "usta-izgara");
    for (let no = 1; no <= goz.adet; no++) {
      izgara.append(ustaKart(no, goz, isler, giden, simdi, salt));
    }
    kap.append(izgara);
    izgara.scrollTop = kaydirma;
    for (const b of ekran.querySelectorAll("button")) {
      if (!kap.contains(b)) {
        b.disabled = Boolean(yok || durum.gonderiliyor);
      } else if (yok || salt || durum.gonderiliyor) {
        b.disabled = true;
      }
    }
  }
  durum.saat = setTimeout(ciz, bekle);
}
