// YD11 (K8) — İlk fabrika kurulum sihirbazı (anahtarsız fabrikaya ilk kez giren patron).
// Adımlar: 1. Fabrika bilgisi (ad, gün başı, kapasite, havuz/göz) → 2. Anahtar üretimi → 3. Kurtarma kartı ("Kartı aldım").
// "Sonra" seçeneği yoktur; anahtarı zaten olan fabrikalarda (ör. Ortahan) sihirbaz hiç açılmaz.
import { iz, parolaYaz, yeniSir } from "./anahtar.js";
import { kurtarmaKartiDom, kurtarmaKartiVerisi, kurtarmaKartiYazdir } from "./kurtarma.js";
import { anahtariKaydet, api, dugme, el } from "./ortak.js";

const s = {
  kaplama: null,
  adim: 1,
  veri: null,
  d: null,
  yenile: null,
  sir: null,
  fabrikaAd: "",
  hata: "",
};

/** K8: Sihirbaz açılmalı mı (saf; testlerde doğrudan sınanır). */
export function sihirbazGerekliMi(veri) {
  if (!veri || veri.destek || veri.cihaz) {
    return false;
  }
  if (!veri.yetki || veri.yetki.ben_patron !== true) {
    return false;
  }
  // goc-cihaz.sql yoksa sihirbaz açılmaz (kurtarma kartı işareti sütunu yok).
  if (veri.kurtarma_karti_zaman === undefined) {
    return false;
  }
  const anahtarIzi = veri.ayar && veri.ayar.anahtar_izi;
  return !anahtarIzi;
}

function kapat() {
  if (s.kaplama) {
    s.kaplama.remove();
    s.kaplama = null;
  }
  s.adim = 1;
  s.sir = null;
  s.hata = "";
}

function ciz() {
  if (!s.kaplama) {
    s.kaplama = el("div", "sihirbaz-kaplama");
    s.kaplama.id = "ilk-kurulum-sihirbazi";
    s.kaplama.setAttribute("role", "dialog");
    s.kaplama.setAttribute("aria-modal", "true");
    s.kaplama.setAttribute("aria-labelledby", "sihirbaz-baslik");
    document.body.append(s.kaplama);
  }
  s.kaplama.textContent = "";
  const kart = el("div", "sihirbaz-kart");
  const baslik = el("h2", null, "İlk fabrika kurulumu");
  baslik.id = "sihirbaz-baslik";
  kart.append(baslik);
  const adimlar = el("ol", "sihirbaz-adimlar");
  for (const [no, ad] of [
    [1, "1. Fabrika bilgisi"],
    [2, "2. Fabrika anahtarı"],
    [3, "3. Kurtarma kartı"],
  ]) {
    const li = el("li", no < s.adim ? "tamam" : no === s.adim ? "etkin" : "", ad);
    adimlar.append(li);
  }
  kart.append(adimlar);
  if (s.hata) {
    const h = el("p", "hata", s.hata);
    h.setAttribute("role", "alert");
    kart.append(h);
  }
  if (s.adim === 1) {
    adim1Ciz(kart);
  } else if (s.adim === 2) {
    adim2Ciz(kart);
  } else {
    adim3Ciz(kart);
  }
  s.kaplama.append(kart);
}

function alanSatiri(id, etiketMetin, tur, deger) {
  const kap = el("div");
  const lab = el("label", null, etiketMetin);
  lab.htmlFor = id;
  const inp = el("input");
  inp.id = id;
  inp.type = tur;
  inp.value = deger === null || deger === undefined ? "" : String(deger);
  kap.append(lab, inp);
  return { kap, inp };
}

function adim1Ciz(kart) {
  const v = s.veri;
  const ayar = (v && v.ayar) || {};
  const ist = ayar.istasyon || {};
  const form = el("form");
  const fAd = alanSatiri("sih-ad", "Fabrika adı", "text", (v && v.yaghane && v.yaghane.ad) || "");
  const fGun = alanSatiri("sih-gun", "Gün başlangıcı (SS:DD)", "text", ayar.gun_baslangic || "05:00");
  const fKap = alanSatiri("sih-kap", "Saatlik kapasite (kg/saat)", "number", ayar.kapasite_kg_saat || 1200);
  const fHavuz = alanSatiri("sih-havuz", "Havuz sayısı", "number", ist.havuz_sayisi || 1);
  const fGoz = alanSatiri("sih-goz", "Malaksör göz sayısı", "number", ist.goz_sayisi || 0);
  form.append(fAd.kap, fGun.kap, fKap.kap, fHavuz.kap, v?.goz ? el("p", "not", "Göz sayısı Malaksör ayarından gelir") : fGoz.kap);
  const ileri = el("button", "ana", "Kaydet ve devam et");
  ileri.type = "submit";
  const dugmeler = el("div", "dugmeler");
  dugmeler.append(ileri);
  form.append(dugmeler);
  form.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    s.hata = "";
    ileri.disabled = true;
    const govde = {
      ad: fAd.inp.value.trim(),
      gun_baslangic: fGun.inp.value.trim(),
      kapasite_kg_saat: Number(fKap.inp.value),
    };
    if (ist.goc) {
      govde.havuz_sayisi = Number(fHavuz.inp.value);
      if (!v.goz) {
        govde.goz_sayisi = Number(fGoz.inp.value);
      }
    }
    const r = await api("/api/yaghane/ayar", "PUT", govde).catch(() => null);
    ileri.disabled = false;
    if (!r || r.status !== 200) {
      s.hata = (r && r.body && r.body.mesaj) || "Fabrika bilgileri kaydedilemedi.";
      ciz();
      return;
    }
    s.fabrikaAd = govde.ad || (v && v.yaghane && v.yaghane.ad) || "Yağhane";
    s.adim = 2;
    ciz();
  });
  kart.append(form);
}

function adim2Ciz(kart) {
  kart.append(
    el(
      "p",
      null,
      "Müşteri isimleri sunucuda hiçbir zaman okunabilir tutulmaz. Şimdi bu tarayıcıda fabrikanızın isim kilidini oluşturun; anahtar sunucuya gönderilmez."
    )
  );
  const uretBtn = dugme("Fabrika anahtarı oluştur", "ana", async () => {
    s.hata = "";
    uretBtn.disabled = true;
    const sir = yeniSir();
    const kisaAd = s.veri.yaghane.kisa_ad;
    const parmakIzi = await iz(sir, kisaAd);
    const r = await api("/api/yaghane/anahtar", "PUT", { iz: parmakIzi, yenile: false }).catch(() => null);
    uretBtn.disabled = false;
    if (!r || r.status !== 200) {
      s.hata = (r && r.body && r.body.mesaj) || "Fabrika anahtarı oluşturulamadı.";
      ciz();
      return;
    }
    anahtariKaydet(s.d, kisaAd, parolaYaz(sir));
    s.sir = sir;
    s.adim = 3;
    ciz();
  });
  const dugmeler = el("div", "dugmeler");
  dugmeler.append(uretBtn);
  kart.append(dugmeler);
}

function adim3Ciz(kart) {
  const veri = kurtarmaKartiVerisi({ fabrikaAd: s.fabrikaAd, sir: s.sir, zaman: Date.now() });
  kart.append(
    el(
      "p",
      null,
      "Şimdi kurtarma kartını yazdırıp kasaya kaldırın. Bu adımı tamamlamadan kurulum bitmez."
    )
  );
  kart.append(kurtarmaKartiDom(veri));
  const dugmeler = el("div", "dugmeler");
  dugmeler.append(dugme("Kurtarma kartını yazdır", "", () => kurtarmaKartiYazdir(veri)));
  const aldimBtn = dugme("Kartı aldım", "ana", async () => {
    s.hata = "";
    aldimBtn.disabled = true;
    const r = await api("/api/yaghane/kurtarma-karti", "POST", {}).catch(() => null);
    aldimBtn.disabled = false;
    if (!r || r.status !== 200) {
      s.hata = (r && r.body && r.body.mesaj) || "Onay kaydedilemedi, tekrar deneyin.";
      ciz();
      return;
    }
    const yenile = s.yenile;
    kapat();
    if (yenile) {
      await yenile();
    }
  });
  dugmeler.append(aldimBtn);
  kart.append(dugmeler);
}

/** ofis.js her /gun yüklemesinden sonra çağırır. */
export function sihirbazDenetle(veri, d, yenile) {
  s.veri = veri;
  s.d = d;
  s.yenile = yenile;
  if (s.kaplama) {
    return;
  }
  if (!sihirbazGerekliMi(veri)) {
    return;
  }
  s.adim = 1;
  s.fabrikaAd = (veri.yaghane && veri.yaghane.ad) || "Yağhane";
  ciz();
}
