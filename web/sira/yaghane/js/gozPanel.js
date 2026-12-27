// YD65 — Ana sayfada makine gözleri paneli ve Ayarlar'daki patron "Makine gözleri" kartı.
// Göz düğümleri korunur; hareket yalnız CSS transform ve opacity ile yapılır.
import { api, ayarDoldur, ayarTemizle, dugme, el, kg } from "./ortak.js";
import { hatDugmesi } from "./tazelik.js";
import { islemKimligi } from "./kuyruk.js";
import { destekModu } from "./destekGorunum.js";
import {
  VARSAYILAN_GOZ,
  cevrimdisiIsMi,
  gozDurumuCoz,
  gozOnerisi,
  gozPaneliAcikMi,
  gozPayHesabi,
  gozRenkNo,
  gozSureHesabi,
  gozUstOzetMetni,
  gozsuzIsMetni,
  patronGozYetkiliMi,
} from "./gozHesap.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const SURE_ARALIK_MS = 30 * 1000;
const KUREK_EVRE_MS = 4500;

const durum = {
  kap: null,
  ayarKap: null,
  ustOzet: null,
  uyariAlani: null,
  duzenAlani: null,
  isAlani: null,
  oneriSatiri: null,
  izgara: null,
  dugumler: new Map(),
  veri: null,
  adlar: new Map(),
  yardim: {},
  ozetGorunur: false,
  ayarGorunur: false,
  ilkCizimTamam: false,
  sunucuFarkMs: 0,
  zamanlayici: 0,
  kurekZamanlayici: 0,
  siradakiId: null,
  siradakiKg: null,
  elleSecildi: false,
  seciliGozler: new Set(),
  duzenleme: null,
  baslatUyariSiraId: null,
  gonderiliyor: false,
  cizimNo: 0,
  ayarVeri: null,
  ayarGocYok: false,
  ayarYukleniyor: false,
  ayarMesaj: "",
  ayarFormElemanlari: null,
  dinleyicilerKuruldu: false,
};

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

function metinGuncelle(oge, yeniMetin) {
  const hedef = yeniMetin === undefined || yeniMetin === null ? "" : String(yeniMetin);
  if (oge.textContent !== hedef) {
    oge.textContent = hedef;
  }
}

function simdiHesapla() {
  return Date.now() + durum.sunucuFarkMs;
}

function hareketAzaltildiMi() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function sayfaArkadaMi() {
  if (typeof document === "undefined") {
    return false;
  }
  return document.visibilityState === "hidden" || Boolean(document.hidden);
}

function hareketDurumuUygula() {
  if (!durum.kap) {
    return;
  }
  const hareketsiz = hareketAzaltildiMi() || sayfaArkadaMi();
  durum.kap.classList.toggle("goz-hareket-yok", hareketsiz);
}

function zamanlayiciYonet() {
  const cozum = gozDurumuCoz(durum.veri);
  const aktifIsVar = Boolean(cozum && cozum.islenenler.length > 0);
  const sureGerekli = Boolean(durum.ozetGorunur && !sayfaArkadaMi() && aktifIsVar);
  if (!sureGerekli) {
    if (durum.zamanlayici) {
      clearInterval(durum.zamanlayici);
      durum.zamanlayici = 0;
    }
  } else if (!durum.zamanlayici) {
    durum.zamanlayici = setInterval(() => {
      sureleriTazele(true);
    }, SURE_ARALIK_MS);
  }

  const kurekDonmeli = Boolean(
    durum.ozetGorunur &&
      !sayfaArkadaMi() &&
      !hareketAzaltildiMi() &&
      cozum &&
      cozum.doluSayi > 0 &&
      !cozum.duraklama
  );
  if (!kurekDonmeli) {
    if (durum.kurekZamanlayici) {
      clearInterval(durum.kurekZamanlayici);
      durum.kurekZamanlayici = 0;
    }
    return;
  }
  if (!durum.kurekZamanlayici) {
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => {
        if (durum.kap && kurekDonmeli) {
          durum.kap.classList.toggle("goz-kurek-evir");
        }
      });
    }
    durum.kurekZamanlayici = setInterval(() => {
      if (durum.kap) {
        durum.kap.classList.toggle("goz-kurek-evir");
      }
    }, KUREK_EVRE_MS);
  }
}

function globalDinleyicileriKur() {
  if (durum.dinleyicilerKuruldu || typeof document === "undefined") {
    return;
  }
  durum.dinleyicilerKuruldu = true;
  document.addEventListener("visibilitychange", () => {
    hareketDurumuUygula();
    zamanlayiciYonet();
    if (!sayfaArkadaMi() && durum.ozetGorunur) {
      sureleriTazele(true);
    }
  });
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    const sorgu = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (typeof sorgu.addEventListener === "function") {
      sorgu.addEventListener("change", () => {
        hareketDurumuUygula();
        zamanlayiciYonet();
      });
    }
  }
}

/** Üstten oval tekne, uzun mil, kürekler ve zeytin hamuru renginde doluluk (createElementNS ile). */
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

function gozDugumuOlustur(gozNo) {
  const kart = el("article", "goz-kart");
  kart.dataset.gozNo = String(gozNo);
  kart.addEventListener("click", (olay) => {
    const hedef = olay.target;
    if (hedef && typeof hedef.closest === "function" && hedef.closest("button")) {
      return;
    }
    gozeDokunuldu(gozNo);
  });

  const ust = el("div", "goz-kart-ust");
  const baslik = el("strong", "goz-no", "Göz " + gozNo);
  const durumEtiketi = el("span", "goz-durum", "Boş");
  ust.append(baslik, durumEtiketi);

  const cizim = tekneSvgKur(gozNo);

  const govde = el("div", "goz-kart-govde");
  const musteriSatiri = el("p", "goz-musteri", "");
  const paySatiri = el("p", "goz-pay", "");
  const sureSatiri = el("p", "goz-sure", "");

  const ilerlemeKutu = el("div", "goz-ilerleme");
  const ilerlemeCubuk = el("div", "goz-ilerleme-ic");
  ilerlemeCubuk.dataset.ilerleme = "0";
  const ilerlemeMetni = el("span", "goz-ilerleme-yazi", "");
  ilerlemeKutu.append(ilerlemeCubuk, ilerlemeMetni);

  const secDugme = el("button", "goz-sec-dugme", "Seç");
  secDugme.type = "button";
  secDugme.addEventListener("click", () => {
    gozeDokunuldu(gozNo);
  });

  govde.append(musteriSatiri, paySatiri, sureSatiri, ilerlemeKutu, secDugme);
  kart.append(ust, cizim.svg, govde);

  return {
    gozNo,
    kart,
    durumEtiketi,
    hamur: cizim.hamur,
    musteriSatiri,
    paySatiri,
    sureSatiri,
    ilerlemeKutu,
    ilerlemeCubuk,
    ilerlemeMetni,
    secDugme,
    sonSureMs: 0,
    sonSureImza: "",
  };
}

function gozeDokunuldu(gozNo) {
  if (durum.gonderiliyor) {
    return;
  }
  const destek = destekModu() || Boolean(durum.veri && durum.veri.destek);
  if (destek) {
    return;
  }
  const cozum = gozDurumuCoz(durum.veri);
  if (!cozum) {
    return;
  }

  if (durum.duzenleme) {
    const mevcutSahip = cozum.gozdenSiraya.get(gozNo);
    if (mevcutSahip && mevcutSahip.id !== durum.duzenleme.siraId) {
      return;
    }
    if (durum.duzenleme.secili.has(gozNo)) {
      durum.duzenleme.secili.delete(gozNo);
    } else {
      durum.duzenleme.secili.add(gozNo);
    }
    paneliGuncelle(cozum, false);
    return;
  }

  if (!cozum.siradaki || cevrimdisiIsMi(cozum.siradaki, durum.veri)) {
    return;
  }
  if (cozum.gozdenSiraya.has(gozNo)) {
    return;
  }
  durum.elleSecildi = true;
  if (durum.seciliGozler.has(gozNo)) {
    durum.seciliGozler.delete(gozNo);
  } else {
    durum.seciliGozler.add(gozNo);
  }
  paneliGuncelle(cozum, false);
}

function siradakiSeciminiSenkronla(cozum) {
  const s = cozum.siradaki;
  if (!s || cevrimdisiIsMi(s, durum.veri)) {
    durum.siradakiId = s ? s.id : null;
    durum.siradakiKg = s ? Number(s.kg) : null;
    durum.elleSecildi = false;
    durum.seciliGozler = new Set();
    return { oneri: null };
  }

  const oneri = gozOnerisi(s.kg, durum.veri.goz, cozum.bosGozler);
  const bosKume = new Set(cozum.bosGozler);
  const musteriDegisti = durum.siradakiId !== s.id || durum.siradakiKg !== Number(s.kg);

  if (musteriDegisti) {
    durum.siradakiId = s.id;
    durum.siradakiKg = Number(s.kg);
    durum.elleSecildi = false;
    durum.seciliGozler = new Set(oneri.gozler);
    return { oneri };
  }

  let kirpildi = false;
  for (const no of [...durum.seciliGozler]) {
    if (!bosKume.has(no)) {
      durum.seciliGozler.delete(no);
      kirpildi = true;
    }
  }

  if (!durum.elleSecildi || (kirpildi && durum.seciliGozler.size === 0)) {
    durum.elleSecildi = false;
    durum.seciliGozler = new Set(oneri.gozler);
  }
  return { oneri };
}

function duzenlemeAc(satir, cozum) {
  if (!satir || cevrimdisiIsMi(satir, durum.veri)) {
    return;
  }
  const mevcutGozler = cozum.siradanGozlere.get(satir.id) || [];
  let baslangicSecim = mevcutGozler;
  if (mevcutGozler.length === 0) {
    const oneri = gozOnerisi(satir.kg, durum.veri.goz, cozum.bosGozler);
    baslangicSecim = oneri.gozler;
  }
  durum.duzenleme = {
    siraId: satir.id,
    siraNo: satir.sira_no,
    kg: satir.kg,
    baslama: satir.baslama,
    secili: new Set(baslangicSecim),
  };
  paneliGuncelle(cozum, false);
}

async function gozAtamasiGonder(siraId, baslama, gozler) {
  const seciliListe = [...gozler].sort((a, b) => a - b);
  const govde = {
    op_id: islemKimligi(),
    baslama: Number(baslama),
    gozler: seciliListe,
  };
  return api("/api/yaghane/sira/" + siraId + "/goz", "PUT", govde).catch(() => null);
}

async function duzenlemeKaydet() {
  if (!durum.duzenleme || durum.gonderiliyor) {
    return;
  }
  const hedef = durum.duzenleme;
  durum.gonderiliyor = true;
  const cozumOnce = gozDurumuCoz(durum.veri);
  if (cozumOnce) {
    paneliGuncelle(cozumOnce, false);
  }
  const r = await gozAtamasiGonder(hedef.siraId, hedef.baslama, [...hedef.secili]);
  durum.gonderiliyor = false;
  if (r && r.status === 200) {
    if (durum.baslatUyariSiraId === hedef.siraId) {
      durum.baslatUyariSiraId = null;
    }
    durum.duzenleme = null;
    if (durum.yardim.yenile) {
      await durum.yardim.yenile();
    }
    return;
  }
  const mesaj = (r && r.body && r.body.mesaj) || "Göz seçimi kaydedilemedi.";
  if (durum.yardim.mesaj) {
    durum.yardim.mesaj(mesaj, "uyari");
  }
  if (durum.yardim.yenile) {
    await durum.yardim.yenile();
  }
}

function adGetir(siraId) {
  const destek = destekModu() || Boolean(durum.veri && durum.veri.destek);
  if (destek) {
    return "";
  }
  return durum.adlar.get(siraId) || "";
}

function ustUyarilariCiz(cozum) {
  durum.uyariAlani.textContent = "";
  const destek = destekModu() || Boolean(durum.veri && durum.veri.destek);

  if (durum.baslatUyariSiraId !== null) {
    const bagli = cozum.islenenler.find((s) => s.id === durum.baslatUyariSiraId);
    if (!bagli || cozum.siradanGozlere.has(bagli.id)) {
      durum.baslatUyariSiraId = null;
    } else {
      const kutu = el("div", "goz-uyari-satir goz-baslat-uyari");
      kutu.setAttribute("role", "status");
      kutu.append(el("span", "goz-uyari-metin", "Sıkım başladı, göz seçilemedi"));
      if (!destek && !cevrimdisiIsMi(bagli, durum.veri)) {
        const sec = dugme("Göz seç", "kucuk ana", () => duzenlemeAc(bagli, cozum));
        kutu.append(sec);
      }
      durum.uyariAlani.append(kutu);
    }
  }

  for (const s of cozum.gozsuzler) {
    const satir = el("div", "goz-uyari-satir goz-gozsuz-satir");
    satir.dataset.siraId = String(s.id);
    const metin = gozsuzIsMetni(s, adGetir(s.id));
    satir.append(el("span", "goz-uyari-metin", metin));
    if (!destek) {
      const eylemler = el("div", "goz-satir-dugmeler");
      const cevrimdisi = cevrimdisiIsMi(s, durum.veri);
      const sec = dugme("Göz seç", "kucuk", () => duzenlemeAc(s, cozum));
      sec.disabled = cevrimdisi || durum.gonderiliyor;
      eylemler.append(sec);
      if (durum.yardim.bittiYapBildir && !cevrimdisi) {
        const bitir = dugme("Sıkımı bitir", "kucuk", () => durum.yardim.bittiYapBildir(s, bitir));
        eylemler.append(hatDugmesi(bitir));
      }
      satir.append(eylemler);
    }
    durum.uyariAlani.append(satir);
  }
}

function duzenlemeCubuguCiz(cozum) {
  durum.duzenAlani.textContent = "";
  if (!durum.duzenleme) {
    durum.duzenAlani.hidden = true;
    return;
  }
  const bagli = cozum.islenenler.find((s) => s.id === durum.duzenleme.siraId);
  if (!bagli || bagli.baslama !== durum.duzenleme.baslama) {
    durum.duzenleme = null;
    durum.duzenAlani.hidden = true;
    return;
  }
  for (const no of [...durum.duzenleme.secili]) {
    const sahip = cozum.gozdenSiraya.get(no);
    if (no > cozum.adet || (sahip && sahip.id !== bagli.id)) {
      durum.duzenleme.secili.delete(no);
    }
  }
  durum.duzenAlani.hidden = false;
  const ad = adGetir(bagli.id);
  const kim = "Sıra " + bagli.sira_no + (ad ? " · " + ad : "") + " · " + kg(bagli.kg);
  const seciliListe = [...durum.duzenleme.secili].sort((a, b) => a - b);
  let aciklama = "Boş gözlere dokunarak seçin (boş bırakılırsa atama kalkar).";
  if (seciliListe.length > 0) {
    const pay = gozPayHesabi(bagli.kg, seciliListe.length, cozum.enCokKg);
    aciklama = "Göz " + seciliListe.join(", ") + " seçildi · göz başına " + pay.metin;
  }

  const metinKutu = el("div", "goz-duzen-bilgi");
  metinKutu.append(el("strong", null, kim), el("span", null, aciklama));

  const dugmeler = el("div", "goz-satir-dugmeler");
  const kaydet = dugme(durum.gonderiliyor ? "Kaydediliyor…" : "Gözleri kaydet", "kucuk ana", () => {
    void duzenlemeKaydet();
  });
  kaydet.disabled = durum.gonderiliyor;
  const vazgec = dugme("Vazgeç", "kucuk", () => {
    durum.duzenleme = null;
    paneliGuncelle(cozum, false);
  });
  vazgec.disabled = durum.gonderiliyor;
  dugmeler.append(kaydet, vazgec);
  durum.duzenAlani.append(metinKutu, dugmeler);
}

function aktifIslerSeridiCiz(cozum) {
  durum.isAlani.textContent = "";
  if (cozum.gozluler.length === 0) {
    durum.isAlani.hidden = true;
    return;
  }
  durum.isAlani.hidden = false;
  const destek = destekModu() || Boolean(durum.veri && durum.veri.destek);

  for (const s of cozum.gozluler) {
    const gozler = cozum.siradanGozlere.get(s.id) || [];
    const renk = gozRenkNo(s.sira_no);
    const satir = el("div", "goz-aktif-is goz-renk-" + renk);
    satir.dataset.siraId = String(s.id);
    const ad = adGetir(s.id);
    const baslik = "Sıra " + s.sira_no + (ad ? " · " + ad : "") + " · " + kg(s.kg) + " · Göz " + gozler.join(", ");
    satir.append(el("span", "goz-aktif-metin", baslik));
    if (!destek) {
      const eylemler = el("div", "goz-satir-dugmeler");
      const cevrimdisi = cevrimdisiIsMi(s, durum.veri);
      const degistir = dugme("Gözleri değiştir", "kucuk", () => duzenlemeAc(s, cozum));
      degistir.disabled = cevrimdisi || durum.gonderiliyor;
      eylemler.append(degistir);
      if (durum.yardim.bittiYapBildir && !cevrimdisi) {
        const bitir = dugme("Sıkımı bitir", "kucuk ana", () => durum.yardim.bittiYapBildir(s, bitir));
        eylemler.append(hatDugmesi(bitir));
      }
      satir.append(eylemler);
    }
    durum.isAlani.append(satir);
  }
}

function oneriBilgisiCiz(cozum, oneri) {
  if (durum.duzenleme) {
    durum.oneriSatiri.hidden = true;
    metinGuncelle(durum.oneriSatiri, "");
    return;
  }
  const s = cozum.siradaki;
  if (!s) {
    durum.oneriSatiri.hidden = true;
    metinGuncelle(durum.oneriSatiri, "");
    return;
  }
  durum.oneriSatiri.hidden = false;
  if (cevrimdisiIsMi(s, durum.veri)) {
    metinGuncelle(durum.oneriSatiri, "Bekleyen çevrimdışı işte göz seçimi kapalı.");
    return;
  }
  const ad = adGetir(s.id);
  const kim = "Sıradaki: Sıra " + (s.sira_no || "–") + (ad ? " · " + ad : "") + " (" + kg(s.kg) + ")";
  if (oneri && oneri.neden && durum.seciliGozler.size === 0) {
    metinGuncelle(durum.oneriSatiri, kim + " — " + oneri.neden);
    return;
  }
  const seciliListe = [...durum.seciliGozler].sort((a, b) => a - b);
  if (seciliListe.length === 0) {
    metinGuncelle(durum.oneriSatiri, kim + " — Göz seçilmedi; boş göze dokunarak seçebilirsiniz.");
    return;
  }
  const pay = gozPayHesabi(s.kg, seciliListe.length, cozum.enCokKg);
  metinGuncelle(durum.oneriSatiri, kim + " — Önerilen/seçili: Göz " + seciliListe.join(", ") + " (" + pay.metin + "/göz)");
}

function tekGozGuncelle(dugum, cozum, simdiMs, zorlaSure) {
  const no = dugum.gozNo;
  const s = cozum.gozdenSiraya.get(no) || null;
  const destek = destekModu() || Boolean(durum.veri && durum.veri.destek);
  const duzenAktif = Boolean(durum.duzenleme);

  for (let r = 1; r <= 6; r++) {
    dugum.kart.classList.remove("goz-renk-" + r);
  }

  if (s) {
    const isinGozleri = cozum.siradanGozlere.get(s.id) || [no];
    const pay = gozPayHesabi(s.kg, isinGozleri.length, cozum.enCokKg);
    const sure = gozSureHesabi(s, cozum.sureDk, cozum.duraklama, simdiMs);
    const renk = gozRenkNo(s.sira_no);
    const kendiDuzenleniyor = duzenAktif && durum.duzenleme.siraId === s.id;
    const duzendeSecili = kendiDuzenleniyor && durum.duzenleme.secili.has(no);

    dugum.kart.classList.add("goz-dolu", "goz-renk-" + renk);
    dugum.kart.classList.remove("goz-bos");
    dugum.kart.classList.toggle("goz-secili", Boolean(duzendeSecili));
    dugum.kart.classList.toggle("goz-duraklatildi", sure.arada);
    dugum.kart.classList.toggle("goz-suresi-doldu", sure.suresiDoldu && !sure.arada);

    if (dugum.hamur.dataset.seviye !== String(pay.seviye)) {
      dugum.hamur.dataset.seviye = String(pay.seviye);
    }

    const ad = adGetir(s.id);
    const musteriYazi = "Sıra " + s.sira_no + (ad ? " · " + ad : "");
    metinGuncelle(dugum.durumEtiketi, kendiDuzenleniyor ? (duzendeSecili ? "Seçildi" : "Bırakıldı") : sure.durumMetni);
    metinGuncelle(dugum.musteriSatiri, musteriYazi);
    metinGuncelle(dugum.paySatiri, pay.metin);

    const sureImza = [s.id, s.baslama, s.tahmini, s.goz_bitis_ms, sure.suresiDoldu, Boolean(cozum.duraklama), cozum.sureDk].join(":");
    const sureZamanGeldi = zorlaSure || dugum.sonSureImza !== sureImza || Date.now() - dugum.sonSureMs >= SURE_ARALIK_MS;
    if (sureZamanGeldi) {
      dugum.sonSureImza = sureImza;
      dugum.sonSureMs = Date.now();
      metinGuncelle(dugum.sureSatiri, sure.sureMetni);
      const yuvarlakIlerleme = Math.round(sure.ilerleme / 5) * 5;
      dugum.ilerlemeCubuk.dataset.ilerleme = String(yuvarlakIlerleme);
      metinGuncelle(dugum.ilerlemeMetni, "%" + sure.ilerleme);
    }
    dugum.ilerlemeKutu.hidden = false;

    if (kendiDuzenleniyor && !destek) {
      dugum.kart.classList.add("goz-tiklanir");
      dugum.secDugme.hidden = false;
      dugum.secDugme.disabled = durum.gonderiliyor;
      dugum.secDugme.setAttribute("aria-pressed", duzendeSecili ? "true" : "false");
      metinGuncelle(dugum.secDugme, duzendeSecili ? "Seçildi" : "Bu gözü seç");
    } else {
      dugum.kart.classList.remove("goz-tiklanir");
      dugum.secDugme.hidden = true;
    }
    return;
  }

  // Boş göz
  dugum.kart.classList.add("goz-bos");
  dugum.kart.classList.remove("goz-dolu", "goz-duraklatildi", "goz-suresi-doldu");
  if (dugum.hamur.dataset.seviye !== "0") {
    dugum.hamur.dataset.seviye = "0";
  }
  dugum.sonSureImza = "";
  dugum.sonSureMs = 0;

  const seciliMi = duzenAktif ? durum.duzenleme.secili.has(no) : durum.seciliGozler.has(no);
  const siradakiCevrimdisi = !duzenAktif && cozum.siradaki && cevrimdisiIsMi(cozum.siradaki, durum.veri);
  const secilebilir = !destek && (duzenAktif || (Boolean(cozum.siradaki) && !siradakiCevrimdisi));

  dugum.kart.classList.toggle("goz-secili", Boolean(seciliMi && secilebilir));
  metinGuncelle(dugum.durumEtiketi, seciliMi && secilebilir ? "Seçildi" : "Boş");

  if (seciliMi && secilebilir) {
    const hedefSiraNo = duzenAktif ? durum.duzenleme.siraNo : cozum.siradaki.sira_no;
    const hedefKg = duzenAktif ? durum.duzenleme.kg : cozum.siradaki.kg;
    const toplamSecili = duzenAktif ? durum.duzenleme.secili.size : durum.seciliGozler.size;
    const pay = gozPayHesabi(hedefKg, toplamSecili, cozum.enCokKg);
    metinGuncelle(dugum.musteriSatiri, "Sıra " + hedefSiraNo + " için");
    metinGuncelle(dugum.paySatiri, pay.metin);
  } else {
    metinGuncelle(dugum.musteriSatiri, "Hazır");
    metinGuncelle(dugum.paySatiri, "");
  }
  metinGuncelle(dugum.sureSatiri, "");
  dugum.ilerlemeKutu.hidden = true;
  dugum.ilerlemeCubuk.dataset.ilerleme = "0";
  metinGuncelle(dugum.ilerlemeMetni, "");

  if (secilebilir) {
    dugum.kart.classList.add("goz-tiklanir");
    dugum.secDugme.hidden = false;
    dugum.secDugme.disabled = durum.gonderiliyor;
    dugum.secDugme.setAttribute("aria-pressed", seciliMi ? "true" : "false");
    metinGuncelle(dugum.secDugme, seciliMi ? "Seçildi" : "Seç");
  } else {
    dugum.kart.classList.remove("goz-tiklanir");
    dugum.secDugme.hidden = true;
  }
}

function izgarayiSenkronla(adet) {
  for (let no = 1; no <= adet; no++) {
    let dugum = durum.dugumler.get(no);
    if (!dugum) {
      dugum = gozDugumuOlustur(no);
      durum.dugumler.set(no, dugum);
    }
    if (dugum.kart.parentElement !== durum.izgara) {
      durum.izgara.append(dugum.kart);
    }
  }
  for (const [no, dugum] of [...durum.dugumler.entries()]) {
    if (no > adet) {
      dugum.kart.remove();
      durum.dugumler.delete(no);
    }
  }
}

function paneliSifirlaVeGizle() {
  if (durum.zamanlayici) {
    clearInterval(durum.zamanlayici);
    durum.zamanlayici = 0;
  }
  if (durum.kurekZamanlayici) {
    clearInterval(durum.kurekZamanlayici);
    durum.kurekZamanlayici = 0;
  }
  durum.dugumler.clear();
  durum.ilkCizimTamam = false;
  durum.duzenleme = null;
  durum.seciliGozler = new Set();
  durum.elleSecildi = false;
  durum.siradakiId = null;
  durum.siradakiKg = null;
  durum.baslatUyariSiraId = null;
  if (durum.kap) {
    durum.kap.hidden = true;
    durum.kap.classList.remove("gecis-acik");
    durum.kap.textContent = "";
    durum.izgara = null;
  }
}

function panelIskeletiKur() {
  if (!durum.kap || durum.izgara) {
    return;
  }
  const baslikSatir = el("div", "goz-panel-baslik");
  const baslik = el("h2", "goz-panel-ad", "Makine gözleri");
  baslik.id = "ozet-goz-baslik";
  durum.ustOzet = el("p", "goz-panel-ozet", "");
  baslikSatir.append(baslik, durum.ustOzet);

  durum.uyariAlani = el("div", "goz-uyarilar");
  durum.duzenAlani = el("div", "goz-duzen-cubuk");
  durum.duzenAlani.hidden = true;
  durum.isAlani = el("div", "goz-aktif-isler");
  durum.isAlani.hidden = true;
  durum.oneriSatiri = el("p", "goz-oneri-satir", "");
  durum.izgara = el("div", "goz-izgara");

  durum.kap.setAttribute("aria-labelledby", "ozet-goz-baslik");
  durum.kap.append(baslikSatir, durum.uyariAlani, durum.duzenAlani, durum.isAlani, durum.oneriSatiri, durum.izgara);
}

function paneliGuncelle(cozum, zorlaSure) {
  if (!durum.kap) {
    return;
  }
  panelIskeletiKur();
  durum.kap.hidden = false;
  hareketDurumuUygula();

  const { oneri } = siradakiSeciminiSenkronla(cozum);
  metinGuncelle(durum.ustOzet, gozUstOzetMetni(cozum.adet, cozum.doluSayi));
  ustUyarilariCiz(cozum);
  duzenlemeCubuguCiz(cozum);
  aktifIslerSeridiCiz(cozum);
  oneriBilgisiCiz(cozum, oneri);

  izgarayiSenkronla(cozum.adet);
  const simdiMs = simdiHesapla();
  for (let no = 1; no <= cozum.adet; no++) {
    const dugum = durum.dugumler.get(no);
    if (dugum) {
      tekGozGuncelle(dugum, cozum, simdiMs, zorlaSure);
    }
  }

  if (!durum.ilkCizimTamam) {
    durum.ilkCizimTamam = true;
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (durum.kap && !durum.kap.hidden) {
            durum.kap.classList.add("gecis-acik");
          }
        });
      });
    } else {
      durum.kap.classList.add("gecis-acik");
    }
  }
  zamanlayiciYonet();
}

function sureleriTazele(zorla) {
  if (!durum.kap || durum.kap.hidden || !gozPaneliAcikMi(durum.veri)) {
    return;
  }
  const cozum = gozDurumuCoz(durum.veri);
  if (!cozum) {
    return;
  }
  const simdiMs = simdiHesapla();
  for (let no = 1; no <= cozum.adet; no++) {
    const dugum = durum.dugumler.get(no);
    if (dugum && cozum.gozdenSiraya.has(no)) {
      tekGozGuncelle(dugum, cozum, simdiMs, zorla);
    }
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

async function ciz() {
  if (!durum.kap) {
    return;
  }
  if (!gozPaneliAcikMi(durum.veri)) {
    paneliSifirlaVeGizle();
    return;
  }
  if (!durum.ozetGorunur) {
    zamanlayiciYonet();
    return;
  }
  const no = ++durum.cizimNo;
  const adlar = await adlariCoz(durum.veri);
  if (no !== durum.cizimNo) {
    return;
  }
  durum.adlar = adlar;
  const cozum = gozDurumuCoz(durum.veri);
  if (!cozum) {
    paneliSifirlaVeGizle();
    return;
  }
  paneliGuncelle(cozum, false);
}

// ---------------------------------------------------------------- Ayarlar: yalnız patronun gördüğü "Makine gözleri" kartı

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
    const hataMetni = (r && r.body && r.body.mesaj) || "Makine gözleri ayarı kaydedilemedi.";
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
  const h = el("h2", null, "Makine gözleri");
  h.id = "goz-ayar-baslik";
  const not = el("p", "not", "Ana sayfada malaksör gözlerinin doluluğunu, sıra payını ve kalan süresini gösterir. Sıkım akışını değiştirmez.");

  const acKapatSatir = el("div", "dugmeler");
  const acKapat = el("button", "", "");
  acKapat.type = "button";
  acKapat.id = "goz-ayar-ac-kapat";
  acKapat.addEventListener("click", () => {
    const mevcut = durum.ayarVeri || VARSAYILAN_GOZ;
    const yeniAcik = Number(mevcut.acik) === 1 ? 0 : 1;
    const ileti = yeniAcik === 1 ? "Makine gözleri açıldı." : "Makine gözleri kapatıldı.";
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
    void patronAyarKaydet(govde, "Makine gözleri ayarı kaydedildi.");
  });

  const bilgi = el("p", "not goz-ayar-bilgi", "");
  bilgi.setAttribute("role", "status");

  kap.append(h, not, acKapatSatir, form, bilgi);
  durum.ayarFormElemanlari = {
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
  f.acKapat.className = acik ? "" : "ana";
  f.acKapat.setAttribute("aria-pressed", acik ? "true" : "false");
  metinGuncelle(f.acKapat, acik ? "Makine gözleri: açık (kapat)" : "Makine gözleri: kapalı (aç)");

  ayarDoldur(f.adet, a.adet);
  ayarDoldur(f.hedef, a.hedef_kg);
  ayarDoldur(f.enCok, a.en_cok_kg);
  ayarDoldur(f.sure, a.sure_dk);
  metinGuncelle(f.bilgi, durum.ayarMesaj);
  f.bilgi.hidden = !durum.ayarMesaj;
}

// ---------------------------------------------------------------- panel.js ve ofis.js dış arayüzü

export function gozPanelKabi() {
  globalDinleyicileriKur();
  const kap = el("section", "kart goz-panel");
  kap.id = "ozet-goz-panel";
  kap.hidden = true;
  durum.kap = kap;
  durum.izgara = null;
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
  if (durum.ozetGorunur) {
    void ciz();
  } else {
    zamanlayiciYonet();
  }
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

/**
 * Ofisteki Başlat sunucuda 200 döndükten hemen sonra çağrılır.
 * Seçili gözleri ayrı PUT isteğiyle yazar; başarısız olursa sıkım aynen sürer,
 * panelde "Sıkım başladı, göz seçilemedi" uyarısı ve "Göz seç" düğmesi açılır.
 */
export function gozSecimi(siraId) {
  if (durum.siradakiId !== siraId) {
    return null;
  }
  return { siraId, gozler: [...durum.seciliGozler], elle: durum.elleSecildi };
}

export async function gozBaslatSonrasi(siraId, guncelVeri, secim) {
  const veri = guncelVeri || durum.veri;
  if (!gozPaneliAcikMi(veri) || destekModu() || veri.destek) {
    return;
  }
  const cozum = gozDurumuCoz(veri);
  if (!cozum) {
    return;
  }
  const satir = cozum.islenenler.find((s) => s.id === siraId);
  if (!satir || !satir.baslama || cevrimdisiIsMi(satir, veri)) {
    return;
  }

  const eslesir = secim?.siraId === siraId;
  if (eslesir && secim.elle && !secim.gozler.length) {
    return;
  }
  let istenenGozler = eslesir ? secim.gozler.filter(no => cozum.bosGozler.includes(no)) : [];
  if (!istenenGozler.length && !(eslesir && secim.elle)) {
    istenenGozler = gozOnerisi(satir.kg, veri.goz, cozum.bosGozler).gozler;
  }
  if (!istenenGozler.length) {
    durum.baslatUyariSiraId = siraId;
    await ciz();
    return;
  }

  const r = await gozAtamasiGonder(siraId, satir.baslama, istenenGozler);
  if (r && r.status === 200) {
    durum.baslatUyariSiraId = null;
    if (durum.yardim.yenile) {
      await durum.yardim.yenile();
    }
    return;
  }

  durum.baslatUyariSiraId = siraId;
  if (durum.yardim.mesaj) {
    durum.yardim.mesaj("Sıkım başladı, göz seçilemedi", "uyari");
  }
  await ciz();
  if (durum.yardim.yenile) {
    await durum.yardim.yenile();
  }
}
