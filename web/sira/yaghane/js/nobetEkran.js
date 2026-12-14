// YD15 — Ortak cihaz nöbet ekranı ve üst nöbet çubuğu (kantar, havuz, dolum ve ortak ofis cihazları).
// - HASAT KURALI: cihaz ortak işaretli değilse (veri.cihaz.ortak !== true) DOM'a HİÇBİR öğe eklemez.
// - Anahtarlı cihazda (kantar/dolum/ofis): QR okut + 4 haneli kart no + "Kartım yok · listeden seç" (çözülmüş adlar);
//   üst çubukta "Nöbet: Ahmet · Bitir".
// - Anahtarsız cihazda (havuz): QR okut + 4 haneli kart no (isim listesi hiç gösterilmez); üst çubukta "Nöbet açık · Bitir".
// - CSP uyumlu: satır içi stil ve HTML yoktur.
import { personelAdCoz } from "./anahtar.js";
import { kartQrCoz, nobetCubukMetni } from "./izHesap.js";
import { kameraDugmesi } from "./okutma.js";
import { api, dugme, el } from "./ortak.js";

/**
 * Ortak cihaz nöbet arayüzünü kurar.
 * yardim: { durum, yukle, mesajGoster }
 * Dönen: { verisi(veri, anahtarDurumu), aktifMi(), nobetVarMi() }
 */
export function nobetEkranKur(yardim = {}) {
  const st = {
    veri: null,
    anahtarDurumu: null,
    ekranKap: null,
    cubukKap: null,
    kamera: null,
    secimAcik: false,
    personeller: null,
    hata: "",
    gonderiliyor: false,
    adOnbellek: new Map(),
  };

  function kisaAd() {
    return st.veri && st.veri.yaghane ? st.veri.yaghane.kisa_ad : "";
  }

  function personelAnahtarAl() {
    const d = yardim && yardim.durum ? yardim.durum : {};
    return d.personelAnahtar || null;
  }

  function cihazAl() {
    return st.veri && st.veri.cihaz ? st.veri.cihaz : null;
  }

  function ortakMi() {
    const c = cihazAl();
    return Boolean(c && c.ortak);
  }

  function kameraKapat() {
    if (st.kamera) {
      st.kamera.kapat();
      st.kamera = null;
    }
  }

  function temizleHepsini() {
    kameraKapat();
    if (st.ekranKap) {
      st.ekranKap.remove();
      st.ekranKap = null;
    }
    if (st.cubukKap) {
      st.cubukKap.remove();
      st.cubukKap = null;
    }
    if (typeof document !== "undefined") {
      document.documentElement.classList.remove("nobet-ekran-acik", "nobet-cubuk-acik");
    }
  }

  async function personelAdiniCoz(adSifreli) {
    if (!adSifreli) {
      return "";
    }
    const anahtar = personelAnahtarAl();
    if (!anahtar || !kisaAd()) {
      return "";
    }
    if (!st.adOnbellek.has(adSifreli)) {
      const acik = await personelAdCoz(anahtar, kisaAd(), adSifreli);
      st.adOnbellek.set(adSifreli, acik || "");
    }
    return st.adOnbellek.get(adSifreli) || "";
  }

  async function nobetBaslatIstek(govde) {
    if (st.gonderiliyor) {
      return;
    }
    st.gonderiliyor = true;
    st.hata = "";
    try {
      const r = await api("/api/yaghane/nobet/baslat", "POST", govde).catch(() => null);
      if (!r || r.status !== 200) {
        st.hata = (r && r.body && r.body.mesaj) || "Nöbet başlatılamadı; bağlantıyı denetleyin.";
        ekranCiz(true);
        return;
      }
      st.secimAcik = false;
      st.personeller = null;
      st.hata = "";
      kameraKapat();
      if (yardim && yardim.yukle) {
        await yardim.yukle();
      }
    } finally {
      st.gonderiliyor = false;
    }
  }

  async function kartGirdisiGonder(ham) {
    const coz = kartQrCoz(ham);
    if (!coz) {
      st.hata = "Kart okunamadı. QR kartı okutun ya da 4 haneli kart numarasını yazın.";
      ekranCiz(true);
      return;
    }
    if (coz.tur === "qr") {
      await nobetBaslatIstek({ kart_belirtec: coz.belirtec });
      return;
    }
    await nobetBaslatIstek({ kisa_kod: coz.kisaKod });
  }

  async function nobetBitirIstek() {
    if (st.gonderiliyor) {
      return;
    }
    st.gonderiliyor = true;
    try {
      const r = await api("/api/yaghane/nobet/bitir", "POST", {}).catch(() => null);
      if (!r || r.status !== 200) {
        if (yardim && yardim.mesajGoster) {
          yardim.mesajGoster((r && r.body && r.body.mesaj) || "Nöbet bitirilemedi.", "hata");
        }
        return;
      }
      if (yardim && yardim.yukle) {
        await yardim.yukle();
      }
    } finally {
      st.gonderiliyor = false;
    }
  }

  async function secimListesiYukle() {
    st.hata = "";
    const r = await api("/api/yaghane/nobet", "GET").catch(() => null);
    if (!r || r.status !== 200 || !r.body) {
      st.hata = (r && r.body && r.body.mesaj) || "Personel listesi alınamadı.";
      ekranCiz(true);
      return;
    }
    const liste = Array.isArray(r.body.personeller) ? r.body.personeller : [];
    const cozulmus = [];
    for (const p of liste) {
      const ad = await personelAdiniCoz(p.ad_sifreli);
      cozulmus.push({ id: Number(p.id), ad: ad || "Personel #" + p.id });
    }
    st.personeller = cozulmus;
    st.secimAcik = true;
    ekranCiz(true);
  }

  function ekranCiz(zorla = false) {
    if (typeof document === "undefined" || !document.body) {
      return;
    }
    const c = cihazAl();
    if (!c || !c.ortak || c.nobet) {
      return;
    }
    if (st.cubukKap) {
      st.cubukKap.remove();
      st.cubukKap = null;
    }
    document.documentElement.classList.remove("nobet-cubuk-acik");
    document.documentElement.classList.add("nobet-ekran-acik");
    if (st.ekranKap && st.ekranKap.isConnected && !zorla) {
      return;
    }
    kameraKapat();
    if (!st.ekranKap) {
      st.ekranKap = el("section", "nobet-ekran");
      st.ekranKap.id = "nobet-ekran";
      st.ekranKap.dataset.nobetEkran = "1";
      st.ekranKap.setAttribute("role", "dialog");
      st.ekranKap.setAttribute("aria-modal", "true");
      st.ekranKap.setAttribute("aria-labelledby", "nobet-baslik");
      document.body.append(st.ekranKap);
    }
    st.ekranKap.textContent = "";

    const kart = el("div", "nobet-kart");
    const baslik = el("h1", "nobet-baslik", "Nöbete başla · kartını okut");
    baslik.id = "nobet-baslik";
    kart.append(baslik);
    kart.append(
      el(
        "p",
        "nobet-alt",
        (c.ad ? c.ad + " · " : "") + "Bu ortak cihazda işlem yapmadan önce personel kartını okut."
      )
    );

    if (st.hata) {
      const hataEl = el("div", "nobet-hata", st.hata);
      hataEl.id = "nobet-hata";
      hataEl.setAttribute("role", "alert");
      kart.append(hataEl);
    }

    const form = el("form", "nobet-giris-form");
    form.id = "nobet-giris-form";
    const etiket = el("label", "nobet-etiket", "QR kartı okutun ya da 4 haneli kart numarasını yazın");
    const giris = el("input", "nobet-giris");
    giris.id = "nobet-kart-giris";
    giris.autocomplete = "off";
    giris.spellcheck = false;
    giris.placeholder = "Kartı okutun veya 4 haneli kart no";
    etiket.htmlFor = giris.id;
    const baslatBtn = el("button", "ana nobet-baslat-btn", "Nöbete başla");
    baslatBtn.type = "submit";
    baslatBtn.dataset.nobetBaslat = "1";
    form.append(etiket, giris, baslatBtn);
    form.addEventListener("submit", async (olay) => {
      olay.preventDefault();
      const deger = giris.value;
      giris.value = "";
      await kartGirdisiGonder(deger);
    });
    kart.append(form);

    const cam = kameraDugmesi(
      (okunan) => kartGirdisiGonder(okunan),
      (hataMetni) => {
        st.hata = hataMetni;
        ekranCiz(true);
      }
    );
    if (cam) {
      st.kamera = cam;
      kart.append(cam.kap);
    }

    if (c.anahtarli) {
      const yedekKap = el("div", "nobet-yedek");
      const secBtn = dugme(
        st.secimAcik ? "Listeyi gizle" : "Kartım yok · listeden seç",
        "nobet-secim-btn",
        async () => {
          if (st.secimAcik) {
            st.secimAcik = false;
            ekranCiz(true);
            return;
          }
          await secimListesiYukle();
        }
      );
      secBtn.dataset.nobetSecimAc = "1";
      yedekKap.append(secBtn);
      if (st.secimAcik) {
        const pListe = el("div", "nobet-personel-liste");
        const liste = st.personeller || [];
        if (liste.length === 0) {
          pListe.append(el("p", "not", "Etkin personel bulunamadı. Ofisten personel ekleyin."));
        } else {
          for (const p of liste) {
            const pBtn = dugme(p.ad, "nobet-personel-btn", () => nobetBaslatIstek({ personel_id: p.id }));
            pBtn.dataset.nobetPersonelId = String(p.id);
            pListe.append(pBtn);
          }
        }
        yedekKap.append(pListe);
      }
      kart.append(yedekKap);
    } else {
      kart.append(
        el(
          "p",
          "not nobet-anahtarsiz-not",
          "Kamera yoksa kartınızın üstündeki 4 haneli numarayı yukarıdaki kutuya yazın."
        )
      );
    }

    st.ekranKap.append(kart);
    try {
      giris.focus({ preventScroll: true });
    } catch {
      // odak verilemedi
    }
  }

  async function cubukCiz() {
    if (typeof document === "undefined" || !document.body) {
      return;
    }
    const c = cihazAl();
    if (!c || !c.ortak || !c.nobet) {
      return;
    }
    kameraKapat();
    if (st.ekranKap) {
      st.ekranKap.remove();
      st.ekranKap = null;
    }
    document.documentElement.classList.remove("nobet-ekran-acik");
    document.documentElement.classList.add("nobet-cubuk-acik");

    let ad = "";
    if (c.anahtarli && c.nobet.ad_sifreli) {
      ad = await personelAdiniCoz(c.nobet.ad_sifreli);
    }
    const etiketMetni = nobetCubukMetni(c, ad);

    if (!st.cubukKap) {
      st.cubukKap = el("div", "nobet-cubuk");
      st.cubukKap.id = "nobet-cubuk";
      st.cubukKap.dataset.nobetCubuk = "1";
      st.cubukKap.setAttribute("role", "status");
      document.body.prepend(st.cubukKap);
    }
    st.cubukKap.textContent = "";
    st.cubukKap.append(el("span", "nobet-cubuk-metin", etiketMetni));
    const bitirBtn = dugme("Bitir", "kucuk nobet-bitir-btn", () => nobetBitirIstek());
    bitirBtn.dataset.nobetBitir = "1";
    st.cubukKap.append(bitirBtn);
  }

  async function verisi(veri, anahtarDurumu) {
    st.veri = veri || null;
    st.anahtarDurumu = anahtarDurumu || null;
    if (!ortakMi()) {
      temizleHepsini();
      return;
    }
    const c = cihazAl();
    if (c.nobet) {
      await cubukCiz();
      return;
    }
    ekranCiz(false);
  }

  return {
    verisi,
    aktifMi: ortakMi,
    nobetVarMi: () => Boolean(ortakMi() && cihazAl().nobet),
  };
}
