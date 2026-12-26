import { kapKart } from "./bidon.js";
// YD16 — Yağcı istasyonu ve bidon etiketi ayarları kartı (yeşil bidon hacmi lt + SKT süresi ay).
// ofis.html gövdesine dokunmaz; yeni görünümde panel.js (#dolum-ayar-kart, Kasa ve cari kartının hemen yanında),
// eski görünümde ofis.js (#dolum-ayar-kart-eski) kurar. Göç yoksa ya da destek oturumunda gizlidir.
// CSP uyumlu: satır içi stil ve HTML yok.
import { kurusOku, tutarYaz } from "./cari.js";
import { destekModu } from "./destekGorunum.js";
import { api, el } from "./ortak.js";
import { YETKI_MESAJI, yetkiKisitliMi } from "./yetki.js";

const KURUS_EN_COK = 10000000;

const da = {
  veri: null,
  yardim: null,
  ayarKap: null,
  eskiAyarKap: null,
};

function $(id) {
  return document.getElementById(id);
}

function dolumAyari() {
  return (da.veri && da.veri.ayar && da.veri.ayar.dolum) || null;
}

function gocVarMi() {
  const d = dolumAyari();
  return Boolean(d && d.goc);
}

function mesaj(metin, tur) {
  if (da.yardim && da.yardim.mesajGoster) {
    da.yardim.mesajGoster(metin, tur);
  }
}

function sayiOku(ham) {
  const temiz = String(ham === undefined || ham === null ? "" : ham).trim().replace(",", ".");
  if (!temiz) {
    return NaN;
  }
  return Number(temiz);
}

function kartCiz(kap) {
  if (!kap) {
    return;
  }
  const gorunur = gocVarMi() && !destekModu();
  kap.classList.toggle("gizli", !gorunur);
  if (!gorunur) {
    kap.textContent = "";
    return;
  }
  if (kap.querySelector(".kap-editor")) return;
  const odak = typeof document !== "undefined" ? document.activeElement : null;
  if (odak && kap.contains(odak) && odak.tagName === "INPUT") {
    return;
  }
  const ayar = dolumAyari() || {};
  const kisitli = yetkiKisitliMi(da.veri);
  const eski = kap === da.eskiAyarKap;
  kap.textContent = "";

  const baslik = el("h2", null, "Dolum ve yağ etiketi");
  baslik.id = eski ? "dolum-ayar-baslik-eski" : "dolum-ayar-baslik";
  kap.append(baslik);
  kap.append(
    el(
      "p",
      "not",
      da.veri.ayar.bidonlar ? "Ofiste basılan yağ etiketlerinin son kullanma süresi." :
      "Yağcı istasyonunda dolu yeşil bidon hacmi ve ofiste basılan bidon etiketlerinin son kullanma süresi."
    )
  );
  if (kisitli) {
    kap.append(el("p", "not yetki-not", YETKI_MESAJI));
  }

  const form = el("form", "panel-kasa-fiyat");
  form.noValidate = true;

  const bidonKutu = el("div", "panel-kasa-alan");
  const bidonId = eski ? "dolum-yesil-bidon-lt-eski" : "dolum-yesil-bidon-lt";
  const bidonEtiket = el("label", null, "Yeşil bidon hacmi (lt, 1–250)");
  bidonEtiket.htmlFor = bidonId;
  const bidonGiris = el("input");
  bidonGiris.id = bidonId;
  bidonGiris.type = "text";
  bidonGiris.inputMode = "decimal";
  bidonGiris.autocomplete = "off";
  bidonGiris.placeholder = "55";
  bidonGiris.value = String(ayar.yesil_bidon_lt || 55).replace(".", ",");
  bidonGiris.disabled = kisitli;
  bidonKutu.append(bidonEtiket, bidonGiris);

  const sktKutu = el("div", "panel-kasa-alan");
  const sktId = eski ? "dolum-skt-ay-eski" : "dolum-skt-ay";
  const sktEtiket = el("label", null, "Yağ etiketi SKT süresi (ay, 1–36)");
  sktEtiket.htmlFor = sktId;
  const sktGiris = el("input");
  sktGiris.id = sktId;
  sktGiris.type = "number";
  sktGiris.min = "1";
  sktGiris.max = "36";
  sktGiris.autocomplete = "off";
  sktGiris.placeholder = "12";
  sktGiris.value = String(ayar.skt_ay || 12);
  sktGiris.disabled = kisitli;
  sktKutu.append(sktEtiket, sktGiris);

  const liste = da.veri.ayar.bidonlar;
  const goc2 = Boolean(ayar.goc2 && !liste);
  let yesilFiyatKutu = null;
  let yesilFiyatGiris = null;
  if (goc2) {
    yesilFiyatKutu = el("div", "panel-kasa-alan");
    const fiyatId = eski ? "dolum-bidon-yesil-fiyat-eski" : "dolum-bidon-yesil-fiyat";
    const fiyatEtiket = el("label", null, "Yeşil bidon fiyatı (TL; boş = verilmiyor)");
    fiyatEtiket.htmlFor = fiyatId;
    yesilFiyatGiris = el("input");
    yesilFiyatGiris.id = fiyatId;
    yesilFiyatGiris.type = "text";
    yesilFiyatGiris.inputMode = "decimal";
    yesilFiyatGiris.autocomplete = "off";
    yesilFiyatGiris.placeholder = "örn. 250";
    const mevcutKurus = da.veri && da.veri.ayar ? da.veri.ayar.bidon_yesil_kurus : null;
    yesilFiyatGiris.value =
      mevcutKurus === null || mevcutKurus === undefined ? "" : tutarYaz(mevcutKurus).replace("−", "-");
    yesilFiyatGiris.disabled = kisitli;
    yesilFiyatKutu.append(fiyatEtiket, yesilFiyatGiris);
  }

  const kaydet = el("button", "", "Dolum ayarlarını kaydet");
  kaydet.type = "submit";
  kaydet.id = eski ? "dolum-ayar-kaydet-eski" : "dolum-ayar-kaydet";
  kaydet.disabled = kisitli;
  const dugmeler = el("div", "dugmeler");
  dugmeler.append(kaydet);
  if (liste) {
    form.append(sktKutu,dugmeler);
  } else if (yesilFiyatKutu) {
    form.append(bidonKutu, sktKutu, yesilFiyatKutu, dugmeler);
  } else {
    form.append(bidonKutu, sktKutu, dugmeler);
  }

  form.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    if (kisitli) {
      return;
    }
    const lt = sayiOku(bidonGiris.value);
    const ay = Number(sktGiris.value);
    if (!Number.isFinite(lt) || lt < 1 || lt > 250) {
      mesaj("Yeşil bidon hacmi 1 ile 250 litre arasında olmalı.", "hata");
      return;
    }
    if (!Number.isInteger(ay) || ay < 1 || ay > 36) {
      mesaj("SKT süresi 1 ile 36 ay arasında tam sayı olmalı.", "hata");
      return;
    }
    const govde = {
      yesil_bidon_lt: Math.round(lt * 100) / 100,
      skt_ay: ay,
    };
    if (liste) delete govde.yesil_bidon_lt;
    if (yesilFiyatGiris) {
      const hamFiyat = yesilFiyatGiris.value.trim();
      const okunanKurus = hamFiyat === "" ? null : kurusOku(hamFiyat);
      if (hamFiyat !== "" && (okunanKurus === null || okunanKurus < 0 || okunanKurus > KURUS_EN_COK)) {
        mesaj("Yeşil bidon fiyatını 0 ile 100.000 TL arasında yaz (örn. 250 ya da 250,50).", "hata");
        return;
      }
      govde.bidon_yesil_kurus = okunanKurus;
    }
    if (typeof document !== "undefined" && document.activeElement && typeof document.activeElement.blur === "function") {
      document.activeElement.blur();
    }
    kaydet.disabled = true;
    const r = await api("/api/yaghane/ayar", "PUT", govde).catch(() => null);
    kaydet.disabled = false;
    if (!r || r.status !== 200) {
      mesaj((r && r.body && r.body.mesaj) || "Dolum ayarları kaydedilemedi.", "hata");
      return;
    }
    mesaj("Dolum ve yağ etiketi ayarları kaydedildi.");
    if (da.yardim && da.yardim.yukle) {
      await da.yardim.yukle();
    }
  });

  kap.append(form);
  if (liste) kap.prepend(kapKart(liste,kisitli,()=>da.yardim.yukle()));
}

/** panel.js Ayarlar sayfasına ekler (#kasa-ayar-kart'ın hemen yanında). */
export function dolumAyarKabi() {
  const kap = el("section", "kart gizli");
  kap.id = "dolum-ayar-kart";
  kap.setAttribute("aria-labelledby", "dolum-ayar-baslik");
  da.ayarKap = kap;
  return kap;
}

/** ofis.js açılışında bağlar; eski görünümde #ayar-form'un ardına kartı koyar. */
export function dolumAyarBagla(yardim) {
  da.yardim = yardim || {};
  if (
    typeof document !== "undefined" &&
    !document.documentElement.classList.contains("yeni-panel") &&
    $("ayar-form") &&
    !da.eskiAyarKap
  ) {
    const kap = el("section", "kart gizli");
    kap.id = "dolum-ayar-kart-eski";
    kap.setAttribute("aria-labelledby", "dolum-ayar-baslik-eski");
    $("ayar-form").after(kap);
    da.eskiAyarKap = kap;
  }
}

/** Her /gun yüklemesinden sonra çağrılır. */
export function dolumAyarVerisi(veri) {
  da.veri = veri || null;
  kartCiz(da.ayarKap);
  kartCiz(da.eskiAyarKap);
}
