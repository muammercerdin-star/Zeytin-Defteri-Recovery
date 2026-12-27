import { api, ayarDoldur, ayarTemizle, dugme, el, kg } from "./ortak.js";
import { hatDugmesi, gozIslemKilidi } from "./tazelik.js";
import { islemKimligi } from "./kuyruk.js";
import { destekModu } from "./destekGorunum.js";
import {
  VARSAYILAN_GOZ, asama, bitisYazisi, cevrimdisiIsMi, gidenIs,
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
    const sor = () => api(yol, "POST", govde, { zamanAsimiMs: 10000 }).catch(() => null);
    let r = await sor();
    if (!r || r.status >= 500 || (r.status === 200 && !r.body?.islem)) {
      r = await sor();
    }
    durum.belirsiz = null;
    if (r?.status === 200 && r.body?.islem === tur) {
      if (tur !== "geri") {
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

function tekGoz(no, goz, isler, giden, salt, simdi) {
  const a = goz.atama.find(x => x.goz_no === no);
  const s = a ? isler.find(x => x.id === a.sira_id) : giden;
  const kart = el("article", "goz-kart" + (a ? " goz-dolu" : ""));
  kart.append(el("strong", "", "Göz " + no + (a ? "" : " · Boş")));
  if (!s) {
    return kart;
  }
  kart.append(el("b", "", ad(s)));
  if (a) {
    kart.append(el("span", "goz-sure", bitisYazisi(a, simdi)));
  }
  if (salt) {
    return kart;
  }
  if (!a) {
    kart.append(gozDugmesi(s, no, "doldur", "Doldur", "ana"));
    return kart;
  }
  const son = goz.atama.filter(x => x.sira_id === s.id).length === 1;
  kart.append(gozDugmesi(s, no, "bosalt", "Boşaldı", "", son ? () => {
    durum.soru = a;
    void ciz().then(() => {
      durum.kap.querySelector?.(".goz-soru")?.scrollIntoView({ block: "nearest" });
    });
  } : null));
  if (a.dolum_ms && simdi - a.dolum_ms <= 1800000) {
    kart.append(gozDugmesi(s, no, "geri", "Yanlış göz, geri al", "goz-geri"));
  }
  return kart;
}

function sonSoru(kart, s, no) {
  const soru = el("div", "goz-soru");
  const isim = ad(s);
  const ses = isim.toLocaleLowerCase("tr").match(/[aeıioöuü]/g)?.pop();
  const ek = { a: "ın", ı: "ın", o: "un", u: "un", ö: "ün", ü: "ün" }[ses] || "in";
  const iyelik = /[aeıioöuü]$/i.test(isim) ? "n" + ek : ek;
  soru.append(el("strong", "", isim + "'" + iyelik + " malı bitti mi?"));
  const eksik = s.goz_dolum < s.goz_plan;
  const evet = dugme("Evet, sıkımı bitir", eksik ? "" : "ana", () => {
    durum.soru = null;
    void durum.yardim.bittiYapBildir(s, evet);
  });
  soru.append(hatDugmesi(evet));
  soru.append(gozDugmesi(s, no, "bosalt", "Hayır, göz bekliyor", eksik ? "ana" : ""));
  soru.append(dugme("Vazgeç", "", () => {
    durum.soru = null;
    void ciz();
  }));
  kart.append(soru);
}

function isSatiri(s, giden, goz, salt) {
  const aktif = s.durum === "isleniyor";
  const secili = giden === s;
  const kart = el("div", "goz-is" + (secili ? " goz-secili" : ""));
  const secilebilir = aktif && !salt;
  const sec = () => {
    durum.secim = s;
    void ciz();
  };
  const bilgi = secilebilir ? dugme("", "goz-sec", sec) : el("div");
  bilgi.append(el("strong", "", ad(s) + " · " + kg(s.kg)));
  if (aktif) {
    bilgi.append(el("span", "", [ilerleme(s), gozYeri(s, goz)].filter(Boolean).join(" · ")));
    if (secilebilir) {
      bilgi.setAttribute("aria-pressed", String(secili));
      bilgi.append(el("span", "goz-secim", secili ? "✓ Göze giden" : "Göze seç"));
      kart.addEventListener("click", e => {
        if (!e.target.closest("button")) {
          sec();
        }
      });
    }
  }
  kart.append(bilgi);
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
    kap.append(el("div", "uyari", "İnternet yok. Göz işlemleri için bağlantı gerekli."));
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

async function ciz() {
  const { kap, veri } = durum;
  const no = ++durum.cizimNo;
  clearTimeout(durum.saat);
  if (!kap) {
    return;
  }
  kap.hidden = !gozPaneliAcikMi(veri);
  if (kap.hidden || !durum.ozetGorunur || !veri.goz.akis) {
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
  if (giden?.id !== durum.secim?.id) {
    durum.secim = null;
  }
  const a = durum.soru;
  if (a) {
    const acik = goz.atama.filter(x => x.sira_id === a.sira_id);
    if (acik.length !== 1 || acik[0].goz_no !== a.goz_no || acik[0].dolum_ms !== a.dolum_ms) {
      durum.soru = null;
    }
  }
  kap.textContent = "";
  const baslik = el("div", "goz-baslik");
  baslik.append(el("strong", "", "Malaksör · " + goz.adet + " göz · " + goz.atama.length + " dolu"));
  if (!salt) {
    bantCiz(baslik);
  }
  const alan = el("div", "goz-yerlesim");
  const izgara = el("div", "goz-izgara");
  const simdi = Date.now() + durum.sunucuFarkMs;
  for (let i = 1; i <= goz.adet; i++) {
    izgara.append(tekGoz(i, goz, isler, giden, salt, simdi));
  }
  const liste = el("div", "goz-isler");
  const ilk = sira.find(s => s.durum === "sirada");
  for (const grup of ["Sıradaki", "Havuzda", "Malaksörde"]) {
    const satirlar = grup === "Sıradaki" ? [ilk].filter(Boolean) : isler.filter(s => asama(s) === grup);
    if (satirlar.length) {
      liste.append(el("strong", "", grup));
      for (const s of satirlar) {
        liste.append(isSatiri(s, giden, goz, salt));
      }
    }
  }
  alan.append(izgara, liste);
  kap.append(baslik, alan);
  durum.saat = setTimeout(ciz, 15000);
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
  window.addEventListener?.("online", ciz);
  window.addEventListener?.("offline", ciz);
  const kap = el("section", "kart goz-panel");
  kap.id = "ozet-goz-panel";
  kap.hidden = true;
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
