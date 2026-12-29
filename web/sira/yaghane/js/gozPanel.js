import { satirKg } from "./ortak.js";
import { ONAY_KORUMA_MS, api, ayarDoldur, ayarTemizle, dugme, el, kg } from "./ortak.js";
import { hatDugmesi, gozIslemKilidi } from "./tazelik.js";
import { islemKimligi } from "./kuyruk.js";
import { destekModu } from "./destekGorunum.js";
import {
  VARSAYILAN_GOZ, asama, bitisYazisi, cevrimdisiIsMi, adayImzasi, gozAdaylari, gidenIs, iyelikliAd, sureUyarisi,
  gozPaneliAcikMi, gozYeri, ilerleme, patronGozYetkiliMi, yagAkisiAcikMi, yagaGidenAtama,
  yagSureYazisi,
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

async function gonder(is, sonra = null) {
  const { no, tur, s, yol, govde } = is;
  if (kilitli(no) || (durum.belirsiz && durum.belirsiz !== is)) {
    return false;
  }
  durum.gonderiliyor = true;
  durum.soru = null;
  durum.bant = null;
  gozIslemKilidi(true);
  void ciz();
  let basarili = false;
  try {
    const dogru = r => tur === "bitti" ? r?.body?.durum === "bitti" : r?.body?.islem === tur;
    const sor = () => api(yol, "POST", govde, { zamanAsimiMs: 10000 }).catch(() => null);
    let r = await sor();
    if (!r || r.status >= 500 || (r.status === 200 && !dogru(r))) {
      r = await sor();
    }
    durum.belirsiz = null;
    if (r?.status === 200 && dogru(r)) {
      basarili = true;
      if (tur === "bitti") {
        if (durum.secim?.id === s.id) {
          durum.secim = null;
        }
      } else if (tur !== "geri") {
        durum.bant = { s, no, tur, son: Date.now() + 12000 };
        setTimeout(ciz, 12050);
      }
    } else if (!r || r.status >= 500 || r.status === 200) {
      durum.belirsiz = is;
    } else {
      const mesaj = r.status === 409 && r.body?.hata === "YAG_DOLU"
        ? r.body.mesaj || ("Göz " + (r.body.dolu_goz_no || "") + " şu an yağa gidiyor.")
        : r.status === 409
          ? "Göz " + no + " değişti veya geri alma süresi doldu. Listeyi kontrol edin."
          : r.body?.mesaj || "Göz işlemi yapılamadı.";
      durum.yardim.mesaj?.(mesaj, "uyari");
    }
    if (!basarili || !sonra) {
      await durum.yardim.yenile();
    }
  } finally {
    durum.kilit.set(no, Date.now() + 2000);
    durum.gonderiliyor = false;
    gozIslemKilidi(false);
    void ciz();
    setTimeout(ciz, 2010);
  }
  if (basarili && sonra) {
    return gonder(istek(sonra.s, sonra.no, "yag"));
  }
  return basarili;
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

function yagAkisSvgKur(anahtar) {
  const kirpId = "yag-tekne-kirp-" + anahtar;
  const svg = svgOge("svg", "yag-svg", {
    viewBox: "0 0 160 64",
    "aria-hidden": "true",
    focusable: "false",
  });
  const defs = svgOge("defs");
  const clip = svgOge("clipPath", "", { id: kirpId });
  clip.append(svgOge("rect", "", { x: 20, y: 44, width: 120, height: 15, rx: 7, ry: 7 }));
  defs.append(clip);

  const tekneDis = svgOge("rect", "yag-tekne-dis", { x: 16, y: 41, width: 128, height: 20, rx: 9, ry: 9 });
  const havuzGrup = svgOge("g", "", { "clip-path": "url(#" + kirpId + ")" });
  const havuz = svgOge("rect", "yag-havuz", { x: 20, y: 44, width: 120, height: 15 });
  const havuzKoyu = svgOge("rect", "yag-havuz-koyu", { x: 20, y: 53, width: 120, height: 6 });
  const dalga = svgOge("path", "yag-dalga", {
    d: "M 0 47 Q 10 44 20 47 T 40 47 T 60 47 T 80 47 T 100 47 T 120 47 T 140 47 T 160 47 T 180 47 T 200 47",
  });
  const dalgaAlt = svgOge("path", "yag-dalga-alt", {
    d: "M -10 52 Q 0 50 10 52 T 30 52 T 50 52 T 70 52 T 90 52 T 110 52 T 130 52 T 150 52 T 170 52 T 190 52",
  });
  havuzGrup.append(havuz, havuzKoyu, dalga, dalgaAlt);

  const akis = svgOge("path", "yag-akis", {
    d: "M 70 12 C 71 24 72 34 69 47 L 91 47 C 88 34 89 24 90 12 Z",
  });
  const akisKoyu = svgOge("path", "yag-akis-koyu", {
    d: "M 86 13 C 85 24 86 35 88 46",
  });
  const parlak1 = svgOge("path", "yag-parlak yag-parlak-1", {
    d: "M 75 13 L 75 46",
  });
  const parlak2 = svgOge("path", "yag-parlak yag-parlak-2", {
    d: "M 80 12 L 80 47",
  });
  const parlak3 = svgOge("path", "yag-parlak yag-parlak-3", {
    d: "M 84 14 L 84 46",
  });
  const dalgaUst = svgOge("ellipse", "yag-dalga-ust", { cx: 80, cy: 46, rx: 16, ry: 2.5 });
  const agiz = svgOge("path", "yag-agiz", { d: "M 58 2 L 102 2 L 96 13 L 64 13 Z" });
  const agizIc = svgOge("rect", "yag-agiz-ic", { x: 67, y: 9, width: 26, height: 4, rx: 2, ry: 2 });

  svg.append(defs, tekneDis, havuzGrup, akis, akisKoyu, parlak1, parlak2, parlak3, dalgaUst, agiz, agizIc);
  return svg;
}

function gozRenkNo(siraNo) {
  return Math.abs(Math.trunc(Number(siraNo) || 0)) % 6 + 1;
}

function kartKur(no) {
  const kart = el("article", "goz-kart");
  const ust = el("div", "goz-kart-ust");
  const rozet = el("span", "goz-durum");
  ust.append(el("strong", "goz-no", "Göz " + no), rozet);
  const cizimSlot = el("div", "goz-cizim");
  const { svg, hamur } = tekneSvgKur(no);
  cizimSlot.append(svg);
  const isim = el("b");
  const saat = el("span", "goz-sure");
  const cubuk = el("progress");
  cubuk.setAttribute("aria-label", "Göz " + no + " yoğurma süresi");
  const tuslar = el("div", "goz-tuslar");
  kart.append(ust, cizimSlot, isim, saat, cubuk, tuslar);
  return { kart, rozet, cizimSlot, tekneSvg: svg, yagSvg: null, hamur, isim, saat, cubuk, tuslar };
}

function tekGoz(d, no, goz, isler, giden, salt, simdi, secenekler) {
  const a = goz.atama.find(x => x.goz_no === no);
  const s = a ? isler.find(x => x.id === a.sira_id) : giden;
  const yagAcik = yagAkisiAcikMi(goz);
  const yagda = Boolean(yagAcik && a && a.yag_ms != null);
  const ara = a && (durum.veri.ayar?.duraklama || a.bitis_ms == null);
  const bitti = Boolean(a && !ara && !yagda && a.bitis_ms <= simdi);
  const renk = a && s && !yagda ? " goz-renk-" + gozRenkNo(s.sira_no) : "";
  const hal = yagda
    ? " goz-yag" + (ara ? " goz-duraklatildi" : "")
    : ara ? " goz-duraklatildi" : bitti ? " goz-suresi-doldu" : "";
  const sinif = "goz-kart" + (a ? " goz-dolu" : "") + renk + hal;
  if (d.kart.className !== sinif) {
    d.kart.className = sinif;
    d.hamur.dataset.seviye = a ? "100" : "0";
  }
  if (yagda && !d.yagSvg) {
    d.yagSvg = yagAkisSvgKur("ofis-" + no);
    d.tekneSvg.remove();
    d.cizimSlot.append(d.yagSvg);
  } else if (!yagda && d.yagSvg) {
    d.yagSvg.remove();
    d.yagSvg = null;
    d.cizimSlot.append(d.tekneSvg);
  }
  metinGuncelle(d.rozet, !a ? "Boş" : yagda ? "Yağa gidiyor" : ara ? "Arada" : bitti ? "Süresi doldu" : "Dolu");
  metinGuncelle(d.isim, a && s ? ad(s) : "");
  const saat = !a ? "" : yagda ? yagSureYazisi(a, simdi) : ara ? "" : bitisYazisi(a, simdi);
  metinGuncelle(d.saat, !yagda && bitti ? saat.slice(0, 5) : saat);
  if (saat && !yagda) {
    // Ham bitiş dolumdan sonraki araları da içerir.
    const oran = 1 - (a.bitis_ms - simdi) / (goz.sure_dk * 60000);
    const deger = Math.max(0, Math.min(1, oran));
    if (d.cubuk.value !== deger) {
      d.cubuk.value = deger;
    }
  }
  const son = Boolean(a && goz.atama.filter(x => x.sira_id === a.sira_id).length === 1);
  const geri = Boolean(
    yagda
      ? a?.yag_ms != null && simdi - a.yag_ms <= 1800000
      : a?.dolum_ms && simdi - a.dolum_ms <= 1800000
  );
  const secimBekliyor = !a && Boolean(secenekler);
  const imza = JSON.stringify([salt, secimBekliyor, s?.id, s?.baslama, !!a, a?.dolum_ms, a?.yag_ms ?? null, son, yagAcik, yagda, bitti]);
  if (d.imza !== imza) {
    d.imza = imza;
    d.tuslar.textContent = "";
    d.geri = null;
    if (s && !salt) {
      anaTusKur(d.tuslar, s, no, a, son, goz, bitti, yagda);
    } else if (secimBekliyor && !salt) {
      const doldur = el("button", "", "Doldur");
      doldur.disabled = true;
      d.tuslar.append(doldur, el("small", "", "Önce kimin malı olduğunu seçin"));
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
    const geriMetin = yagda ? "Yağa vermeyi geri al" : "Yanlış göz, geri al";
    d.geri = gozDugmesi(s, no, "geri", geriMetin, "goz-geri");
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

function soruAc(yeniSoru, koruNo) {
  durum.soru = yeniSoru;
  durum.degistir = false;
  if (durum.usta && koruNo) {
    durum.kilit.set(koruNo, Date.now() + ONAY_KORUMA_MS);
    setTimeout(ciz, ONAY_KORUMA_MS + 10);
  }
  void ciz().then(() => {
    durum.kap?.querySelector?.(".goz-soru")?.scrollIntoView?.({ block: "nearest" });
  });
}

function yagaVerBaslat(s, no, a, goz) {
  const baska = goz.atama.find(x => x.yag_ms != null && x.goz_no !== no);
  if (baska) {
    soruAc({ tur: "baska", goz_no: a.goz_no, sira_id: a.sira_id, dolum_ms: a.dolum_ms, a, baska }, no);
    return;
  }
  void gonder(istek(s, no, "yag"));
}

function yagaVerTetikle(s, no, a, goz, doldu) {
  if (!doldu) {
    soruAc({ tur: "erken", goz_no: a.goz_no, sira_id: a.sira_id, dolum_ms: a.dolum_ms, a }, no);
    return;
  }
  yagaVerBaslat(s, no, a, goz);
}

function bosaltEylem(s, no, a, son) {
  if (!son) {
    return null;
  }
  return () => soruAc({ tur: "son", goz_no: a.goz_no, sira_id: a.sira_id, dolum_ms: a.dolum_ms, sonra: null }, no);
}

function anaTusKur(tuslar, s, no, a, son, goz = null, doldu = false, yagda = false) {
  if (!a) {
    const b = gozDugmesi(s, no, "doldur", durum.usta ? "DOLDUR" : "", "ana");
    if (durum.usta) {
      b.setAttribute("aria-label", "Göz " + no + ", " + ad(s) + ", doldur");
    }
    tuslar.append(b);
    return;
  }
  const yagAcik = yagAkisiAcikMi(goz);
  const bosaltGec = bosaltEylem(s, no, a, son);
  if (!yagAcik) {
    tuslar.append(gozDugmesi(s, no, "bosalt", durum.usta ? "BOŞALDI" : "Boşaldı", "", bosaltGec));
    return;
  }
  if (yagda) {
    tuslar.append(gozDugmesi(s, no, "bosalt", "BOŞALDI", "ana", bosaltGec));
    return;
  }
  const ikincilSinif = durum.usta ? "usta-ikincil" : "goz-ikincil";
  if (doldu) {
    tuslar.append(
      gozDugmesi(s, no, "yag", "YAĞA VER", "ana", () => yagaVerTetikle(s, no, a, goz, true)),
      gozDugmesi(s, no, "bosalt", "Boşaldı", ikincilSinif, bosaltGec)
    );
    return;
  }
  tuslar.append(
    gozDugmesi(s, no, "bosalt", durum.usta ? "BOŞALDI" : "Boşaldı", "", bosaltGec),
    gozDugmesi(s, no, "yag", "Yağa ver", ikincilSinif, () => yagaVerTetikle(s, no, a, goz, false))
  );
}

function soruKapat(no) {
  durum.soru = null;
  if (durum.usta && no) {
    durum.kilit.delete(no);
  }
  void ciz();
}

function sonSoru(kart, s, no, sonra = null) {
  const soru = el("div", "goz-soru");
  soru.append(el("strong", "", iyelikliAd(ad(s)) + " malı bitti mi?"));
  const eksik = s.goz_plan == null || s.goz_dolum < s.goz_plan;
  if (durum.usta) {
    soru.append(ustaBitir(s, no, sonra));
  } else {
    soru.append(ofisBitir(s, eksik, sonra));
  }
  const hayir = durum.usta ? "HAYIR, GÖZ BEKLİYOR" : "Hayır, göz bekliyor";
  const hayirEylem = sonra ? () => void gonder(istek(s, no, "bosalt"), sonra) : null;
  soru.append(gozDugmesi(s, no, "bosalt", hayir, eksik && !durum.usta ? "ana" : "", hayirEylem));
  soru.append(dugme("Vazgeç", "", () => soruKapat(no)));
  kart.append(soru);
}

function erkenSoru(kart, s, no, soruVeri, goz) {
  const soru = el("div", "goz-soru");
  soru.append(el("strong", "", "Süresi dolmadı. Yine de yağa verilsin mi?"));
  soru.append(gozDugmesi(s, no, "yag", "Evet, yağa ver", "ana", () => yagaVerBaslat(s, no, soruVeri.a, goz)));
  soru.append(dugme("Vazgeç", "", () => soruKapat(no)));
  kart.append(soru);
}

function baskaYagSoru(kart, s, no, soruVeri, goz, isler) {
  const { baska } = soruVeri;
  const soru = el("div", "goz-soru");
  soru.append(el("strong", "", baska.goz_no + ". göz boşaldı mı?"));
  const evet = gozDugmesi(s, no, "yag", "Evet, boşaldı", "ana", () => {
    const baskaS = isler.find(x => x.id === baska.sira_id);
    if (!baskaS) {
      soruKapat(no);
      return;
    }
    const baskaSon = goz.atama.filter(x => x.sira_id === baska.sira_id).length === 1;
    if (baskaSon) {
      soruAc({
        tur: "son",
        goz_no: baska.goz_no,
        sira_id: baska.sira_id,
        dolum_ms: baska.dolum_ms,
        sonra: { s, no, a: soruVeri.a },
      }, baska.goz_no);
      return;
    }
    void gonder(istek(baskaS, baska.goz_no, "bosalt"), { s, no });
  });
  if (kilitli(baska.goz_no)) {
    evet.disabled = true;
  }
  soru.append(evet);
  soru.append(dugme("Vazgeç", "", () => soruKapat(no)));
  kart.append(soru);
}

function soruCiz(kart, s, soruVeri, goz, isler) {
  if (soruVeri.tur === "son") {
    sonSoru(kart, s, soruVeri.goz_no, soruVeri.sonra);
    return;
  }
  if (soruVeri.tur === "erken") {
    erkenSoru(kart, s, soruVeri.goz_no, soruVeri, goz);
    return;
  }
  if (soruVeri.tur === "baska") {
    baskaYagSoru(kart, s, soruVeri.goz_no, soruVeri, goz, isler);
  }
}

function ofisBitir(s, eksik, sonra = null) {
  const evet = dugme("Evet, sıkımı bitir", eksik ? "" : "ana", async () => {
    durum.soru = null;
    const r = await durum.yardim.bittiYapBildir(s, evet, true);
    if (sonra && r && r.status === 200) {
      await gonder(istek(sonra.s, sonra.no, "yag"));
    }
  });
  return hatDugmesi(evet);
}

function secimYap(s) {
  const ekDolum = s.goz_plan != null && s.goz_dolum >= s.goz_plan ? s.goz_dolum : null;
  const adaylar = gozAdaylari(durum.veri.sira.filter(x => x.durum === "isleniyor"));
  durum.secim = {
    id: s.id,
    baslama: s.baslama,
    ekDolum,
    adaylar: adayImzasi(adaylar),
    isaretliIlk: adaylar[0]?.goz_plan === null && adaylar[0].dokuldu_ms != null,
  };
  durum.degistir = false;
  void ciz();
}

function isSatiri(s, giden, goz, salt, isler) {
  const aktif = s.durum === "isleniyor";
  const secili = giden === s;
  const kart = el("div", "goz-is" + (secili ? " goz-secili" : ""));
  kart.classList.add("goz-renk-" + gozRenkNo(s.sira_no));
  const secilebilir = aktif && !salt;
  const sec = () => secimYap(s);
  const bilgi = el("div", "goz-bilgi");
  bilgi.append(el("strong", "", ad(s) + " · " + satirKg(s)));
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
    soruCiz(kart, s, a, goz, isler);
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
    const eylemYazi = tur === "doldur" ? " doldu" : tur === "yag" ? " yağa verildi" : " boşaldı";
    bant.append(el("span", "", "Göz " + no + " · " + ad(s) + eylemYazi));
    bant.append(gozDugmesi(s, no, "geri", "Geri al", ""));
    kap.append(bant);
  }
}

function kurekHareketi() {
  const { kap, veri } = durum;
  const simdi = Date.now() + durum.sunucuFarkMs;
  const donmeli = durum.panel && !document.hidden && !durum.hareket?.matches
    && !veri.ayar?.duraklama && veri.goz.atama.some(a => a.yag_ms == null && a.bitis_ms > simdi);
  if (!donmeli) {
    clearInterval(durum.kurekZamanlayici);
    durum.kurekZamanlayici = null;
  } else if (!durum.kurekZamanlayici) {
    const evir = () => kap.classList.toggle("goz-kurek-evir");
    globalThis.requestAnimationFrame?.(evir);
    durum.kurekZamanlayici = setInterval(evir, 4500);
  }
}

function soruGecerliMi(soru, goz) {
  if (!soru) {
    return false;
  }
  const hedef = goz.atama.find(
    x => x.goz_no === soru.goz_no && x.sira_id === soru.sira_id && x.dolum_ms === soru.dolum_ms
  );
  if (!hedef) {
    return false;
  }
  if (soru.tur === "son") {
    const acik = goz.atama.filter(x => x.sira_id === soru.sira_id);
    if (acik.length !== 1) {
      return false;
    }
    if (soru.sonra) {
      const sHedef = goz.atama.find(
        x => x.goz_no === soru.sonra.no && x.sira_id === soru.sonra.s.id &&
          x.dolum_ms === soru.sonra.a.dolum_ms && x.yag_ms == null
      );
      if (!sHedef) {
        return false;
      }
    }
    return true;
  }
  if (hedef.yag_ms != null) {
    return false;
  }
  if (soru.tur === "baska") {
    return goz.atama.some(
      x => x.goz_no === soru.baska.goz_no && x.sira_id === soru.baska.sira_id &&
        x.yag_ms != null && x.yag_ms === soru.baska.yag_ms
    );
  }
  return soru.tur === "erken";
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
  const adaylar = gozAdaylari(isler);
  if (durum.secim && (durum.secim.adaylar !== adayImzasi(adaylar) ||
      (durum.secim.isaretliIlk && adaylar[0]?.dokuldu_ms == null))) {
    durum.secim = null;
  }
  const giden = gidenIs(isler, durum.secim, adaylar);
  const secenekler = !giden && adaylar.length > 1 ? adaylar : null;
  if (secenekler) {
    durum.degistir = false;
  }
  if (giden?.id !== durum.secim?.id || giden?.baslama !== durum.secim?.baslama) {
    durum.secim = null;
  }
  if (durum.soru && !soruGecerliMi(durum.soru, goz)) {
    durum.soru = null;
  }
  if (durum.usta) {
    ustaCiz(kap, goz, isler, giden, salt, secenekler);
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
    tekGoz(kartlar[i - 1], i, goz, isler, giden, salt, simdi, secenekler);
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
    soru?.baska && kilitli(soru.baska.goz_no),
    ilk && [ilk.id, ilk.sira_no, ilk.kod, ad(ilk), satirKg(ilk), ilk.gecici],
    isler.map(s => [s.id, s.baslama, s.sira_no, s.kod, ad(s), s.kg, s.asama, s.gecici, s.bekliyor,
      s.goz_dolum, s.goz_plan, s.dokuldu_ms, satirKg(s), gozYeri(s, goz)])]);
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
        liste.append(isSatiri(s, giden, goz, salt, isler));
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
  durum.yardim = yardim;
  durum.ozetGorunur = true;
  if (durum.usta && durum.kap) {
    durum.usta.ses = ses;
    durum.usta.ekran = ekran;
    const ust = durum.kap.parentElement || durum.kap.parentNode;
    if (ust !== ekran) {
      ekran.prepend(durum.kap);
    }
    void gozPanelVerisi(yardim.veri());
    return;
  }
  durum.usta = { ses, ekran };
  durum.kap = el("div", "usta-icerik");
  ekran.prepend(durum.kap);
  if (!durum.ustaDinleyici) {
    window.addEventListener("online", ciz);
    window.addEventListener("offline", ciz);
    durum.ustaDinleyici = true;
  }
  void gozPanelVerisi(yardim.veri());
}

export function ustaKapat(secenek = {}) {
  if (!durum.usta) {
    return;
  }
  clearTimeout(durum.saat);
  durum.saat = null;
  durum.cizimNo++;
  if (durum.kap && typeof durum.kap.remove === "function") {
    durum.kap.remove();
  }
  durum.kap = null;
  durum.usta = null;
  if (!secenek.durumuKoru) {
    durum.soru = null;
    durum.degistir = false;
  }
  if (durum.ustaDinleyici) {
    window.removeEventListener("online", ciz);
    window.removeEventListener("offline", ciz);
    durum.ustaDinleyici = false;
  }
}

function gidenBasligi(kap, isler, giden, goz) {
  const ust = el("div", "usta-baslik");
  const isim = giden ? ad(giden) + " · " + satirKg(giden) : "–";
  ust.append(el("strong", "", "Göze giden: " + isim));
  const degistir = dugme(durum.degistir ? "Vazgeç" : "Değiştir", "", () => {
    durum.degistir = !durum.degistir;
    durum.soru = null;
    void ciz();
  });
  degistir.disabled = !isler.length;
  ust.append(degistir);
  kap.append(ust);
  for (const s of isler.filter(s => s.goz_plan === null)) {
    kap.append(el("div", "usta-net", ad(s) + " · " + ilerleme(s, goz)));
  }
}

function ustaBaslik(kap, isler, giden, goz, secenekler) {
  if (secenekler) {
    kap.append(el("strong", "usta-kimin", "Şimdi göze giren kimin malı?"));
  } else {
    gidenBasligi(kap, isler, giden, goz);
  }
  if (yagAkisiAcikMi(goz)) {
    const yagA = yagaGidenAtama(goz);
    const yagS = yagA ? isler.find(s => s.id === yagA.sira_id) : null;
    const metin = yagA && yagS
      ? "Yağa giden: " + ad(yagS) + " · göz " + yagA.goz_no
      : "Yağa giden: –";
    const satir = el("div", "usta-yag-satir" + (yagA && yagS ? " aktif" : ""), metin);
    kap.append(satir);
  }
  if (secenekler || durum.degistir) {
    const liste = el("div", "usta-secimler");
    for (const s of secenekler || isler) {
      const sec = dugme("", "", () => secimYap(s));
      sec.append(el("b", "", ad(s)));
      if (durum.adlar.get(s.id)) {
        sec.append(el("small", "", "Sıra " + s.sira_no));
      }
      const bilgi = secenekler
        ? (s.goz_dolum || 0) + " göz doldu"
        : satirKg(s) + " · " + ilerleme(s, goz);
      sec.append(el("div", "", bilgi));
      liste.append(sec);
    }
    kap.append(liste);
  }
}

function ustaBitir(s, no, sonra = null) {
  const bitir = () => gonder({
    s, no, tur: "bitti",
    yol: "/api/yaghane/sira/" + s.id + "/bitti",
    govde: { op_id: islemKimligi(), baslama: s.baslama, kg: s.kg },
  }, sonra);
  return gozDugmesi(s, no, "bitti", "EVET, BİTTİ", "ana", bitir);
}

function doldurmaEngeli(s, no, isler, salt, secenekler) {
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
    if (secenekler) {
      return "Önce kimin malı olduğunu seçin";
    }
    const dolu = isler.length && isler.every(is => is.goz_plan > 0 && is.goz_dolum >= is.goz_plan);
    return dolu ? "Planı doldu" : "İş seçilmedi";
  }
  return "";
}

function ustaKartKur(no) {
  const kart = el("article", "usta-kart");
  const noEl = el("strong", "usta-no", String(no));
  const adEl = el("b");
  const siraEl = el("small");
  const cizimSlot = el("div", "usta-cizim");
  const sureEl = el("span");
  const tuslar = el("div", "usta-tus");
  const nedenEl = el("small", "usta-neden");
  const soruSlot = el("div", "usta-soru-slot");
  kart.append(noEl, adEl, siraEl, cizimSlot, sureEl, tuslar, nedenEl, soruSlot);
  return { kart, noEl, adEl, siraEl, cizimSlot, sureEl, tuslar, nedenEl, soruSlot, yagSvg: null, tusImza: "", soruImza: "" };
}

function ustaTekGoz(d, no, goz, isler, giden, simdi, salt, secenekler) {
  const a = goz.atama.find(x => x.goz_no === no);
  const s = a ? isler.find(x => x.id === a.sira_id) : giden;
  const yagAcik = yagAkisiAcikMi(goz);
  const yagda = Boolean(yagAcik && a && a.yag_ms != null);
  const ara = Boolean(durum.veri.ayar?.duraklama || a?.bitis_ms == null);
  const dk = ara ? null : Math.ceil((a.bitis_ms - simdi) / 60000);
  const doldu = Boolean(a && !yagda && dk != null && dk <= 0);
  const sorulu = Boolean(a && s && durum.soru?.goz_no === no);
  const sinif = "usta-kart"
    + (a ? " usta-dolu" : "")
    + (yagda ? " usta-yag" : "")
    + (doldu ? " usta-sure" : "")
    + (yagda && ara ? " usta-duraklatildi" : "")
    + (sorulu ? " usta-sorulu" : "");
  if (d.kart.className !== sinif) {
    d.kart.className = sinif;
  }
  if (yagda && !d.yagSvg) {
    d.yagSvg = yagAkisSvgKur("usta-" + no);
    d.cizimSlot.append(d.yagSvg);
  } else if (!yagda && d.yagSvg) {
    d.yagSvg.remove();
    d.yagSvg = null;
  }
  metinGuncelle(d.adEl, a && s ? ad(s) : "");
  metinGuncelle(d.siraEl, a && s && durum.adlar.get(s.id) ? "Sıra " + s.sira_no : "");
  const sureMetin = !a
    ? "Boş"
    : yagda
      ? yagSureYazisi(a, simdi)
      : dk == null
        ? "Arada"
        : doldu
          ? "SÜRESİ DOLDU"
          : dk + " dk kaldı";
  metinGuncelle(d.sureEl, sureMetin);
  metinGuncelle(d.nedenEl, !a ? doldurmaEngeli(s, no, isler, salt, secenekler) : "");
  if (sorulu) {
    if (d.tusImza !== "") {
      d.tuslar.textContent = "";
      d.tusImza = "";
    }
    const sImza = JSON.stringify([
      durum.soru,
      ad(s),
      s.goz_dolum,
      s.goz_plan,
      kilitli(no),
      durum.soru.baska ? kilitli(durum.soru.baska.goz_no) : false,
      Boolean(durum.belirsiz),
      salt,
      Boolean(baglantiYok()),
    ]);
    if (d.soruImza !== sImza) {
      d.soruImza = sImza;
      d.soruSlot.textContent = "";
      soruCiz(d.soruSlot, s, durum.soru, goz, isler);
    }
    return;
  }
  if (d.soruImza !== "") {
    d.soruSlot.textContent = "";
    d.soruImza = "";
  }
  const son = Boolean(a && goz.atama.filter(x => x.sira_id === a.sira_id).length === 1);
  const tImza = JSON.stringify([
    salt,
    s?.id ?? null,
    s?.baslama ?? null,
    s ? ad(s) : "",
    Boolean(a),
    a?.dolum_ms ?? null,
    a?.yag_ms ?? null,
    son,
    yagAcik,
    yagda,
    doldu,
  ]);
  if (d.tusImza !== tImza) {
    d.tusImza = tImza;
    d.tuslar.textContent = "";
    if (!s) {
      const bos = dugme("DOLDUR", "", () => {});
      bos.disabled = true;
      d.tuslar.append(bos);
    } else {
      anaTusKur(d.tuslar, s, no, a, son, goz, doldu, yagda);
    }
  }
  const pasif = Boolean(!s || salt || kilitli(no) || durum.belirsiz || cevrimdisiIsMi(s));
  for (const b of d.tuslar.children) {
    if (b.disabled !== pasif) {
      b.disabled = pasif;
    }
  }
}

function ustaCiz(kap, goz, isler, giden, salt, secenekler) {
  const { ekran, ses } = durum.usta;
  const simdi = Date.now() + durum.sunucuFarkMs;
  const yok = baglantiYok();
  const fabrika = durum.veri.yaghane.kisa_ad;
  let uyar = false;
  let bekle = 15000;
  for (const a of goz.atama) {
    if (!yok && !durum.veri.ayar?.duraklama && a.yag_ms == null && sureUyarisi(durum.yardim.depo, fabrika, a, simdi)) {
      uyar = true;
    }
    if (a.yag_ms != null) {
      const gecen = Math.max(0, simdi - a.yag_ms);
      bekle = Math.min(bekle, 60000 - (gecen % 60000) + 50);
    } else if (a.bitis_ms > simdi) {
      bekle = Math.min(bekle, (a.bitis_ms - simdi) % 60000 + 50);
    }
  }
  if (uyar) {
    ses();
  }
  if (!durum.usta.panel) {
    kap.textContent = "";
    const bantKap = el("div", "usta-bantlar");
    const baslikKap = el("div", "usta-ust");
    const izgara = el("div", "usta-izgara");
    kap.append(bantKap, baslikKap, izgara);
    durum.usta.panel = { bantKap, baslikKap, izgara, kartlar: [], bantImza: "", baslikImza: "" };
  }
  const panel = durum.usta.panel;
  const bant = durum.bant?.son > Date.now() ? durum.bant : null;
  const is = durum.belirsiz || bant;
  const bantImza = JSON.stringify([!!yok, is, is && ad(is.s), is && !!kilitli(is.no), salt, durum.gonderiliyor]);
  if (panel.bantImza !== bantImza) {
    panel.bantImza = bantImza;
    panel.bantKap.textContent = "";
    bantCiz(panel.bantKap);
  }
  const yagA = yagAkisiAcikMi(goz) ? yagaGidenAtama(goz) : null;
  const yagS = yagA ? isler.find(s => s.id === yagA.sira_id) : null;
  const baslikImza = JSON.stringify([
    giden?.id ?? null,
    giden ? ad(giden) : "",
    giden?.kg ?? null,
    durum.degistir,
    yagAkisiAcikMi(goz),
    yagA?.goz_no ?? null,
    yagS ? ad(yagS) : "",
    !!yok,
    durum.gonderiliyor,
    salt,
    isler.map(s => [s.id, s.baslama, ad(s), s.sira_no, s.kg, s.goz_dolum, s.goz_plan, s.dokuldu_ms, satirKg(s), gozYeri(s, goz)]),
  ]);
  if (panel.baslikImza !== baslikImza) {
    panel.baslikImza = baslikImza;
    panel.baslikKap.textContent = "";
    ustaBaslik(panel.baslikKap, isler, giden, goz, secenekler);
  }
  while (panel.kartlar.length > goz.adet) {
    panel.kartlar.pop().kart.remove();
  }
  panel.izgara.dataset.gozAdet = String(goz.adet);
  for (let no = 1; no <= goz.adet; no++) {
    if (!panel.kartlar[no - 1]) {
      const d = ustaKartKur(no);
      panel.kartlar.push(d);
      panel.izgara.append(d.kart);
    }
    ustaTekGoz(panel.kartlar[no - 1], no, goz, isler, giden, simdi, salt, secenekler);
  }
  for (const b of ekran.querySelectorAll("button")) {
    if (!kap.contains(b)) {
      b.disabled = Boolean(yok || durum.gonderiliyor);
    } else if (yok || salt || durum.gonderiliyor) {
      b.disabled = true;
    }
  }
  durum.saat = setTimeout(ciz, bekle);
}
