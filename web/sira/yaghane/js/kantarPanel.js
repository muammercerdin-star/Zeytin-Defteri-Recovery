// Ofis panelinde kantar tartımı (T8): Web Serial bağlanma ve ayarları, yeni müşteri formuna brüt/ara/dara/plaka
// alanları, dara bekleyen satırlarda 2. tartım / parçalı ara tartım ve yeni görünümde #kantar sayfası.
// Ayarlar → kantar_acik=0 iken gizlidir ve mevcut elle kilo girişi birebir korunur.
// CSP: satır içi stil ve HTML yok; plaka bu cihazda fabrika anahtarıyla şifrelenir/çözülür, depoya yazılmaz.
import { plakaCoz, plakaSifrele } from "./anahtar.js";
import {
  AYRAC_SECENEKLERI, BAUD_SECENEKLERI, DUR_BIT_SECENEKLERI, ESLIK_SECENEKLERI,
  KantarOkuyucu, VERI_BIT_SECENEKLERI, kantarAyarKaydet, kantarAyarOku, netKiloHesapla, serialSupported,
} from "./kantar.js";
import { islemKimligi } from "./kuyruk.js";
import { api, dugme, el, kg } from "./ortak.js";

const kp = {
  yardim: null,
  veri: null,
  anahtarDurumu: null,
  plakalar: new Map(),
  ayar: null,
  okuyucu: null,
  baglantiDurum: "kapali",
  sonOkuma: null,
  sayfaKap: null,
  ayarKap: null,
  eskiAyarKap: null,
  yeniKutu: null,
  yeniEleman: null,
  tartimKaynak: "ELLE",
  satirFormId: null,
  satirFormTur: null,
  aktifHedef: null,
  sayfa: null,
};

function $(id) {
  return document.getElementById(id);
}

function kantarAcikMi() {
  return Boolean(kp.veri && kp.veri.ayar && kp.veri.ayar.kantar_acik);
}

function kisaAd() {
  return kp.veri && kp.veri.yaghane ? kp.veri.yaghane.kisa_ad : "";
}

function plakaAnahtari() {
  return kp.yardim && kp.yardim.durum ? kp.yardim.durum.plakaAnahtar || null : null;
}

function depoOku() {
  return kp.yardim && kp.yardim.d ? kp.yardim.d : null;
}

function mesaj(metin, tur) {
  if (kp.yardim && kp.yardim.mesajGoster) {
    kp.yardim.mesajGoster(metin, tur);
  }
}

function sayiMetin(v) {
  if (v === null || v === undefined || v === "") {
    return "";
  }
  return Number(v).toLocaleString("tr-TR", { maximumFractionDigits: 2 });
}

function girisSayisi(v) {
  const t = String(v === undefined || v === null ? "" : v).replace(",", ".").trim();
  if (!t) {
    return null;
  }
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}

function okuyucuyuHazirla() {
  if (kp.ayar === null) {
    kp.ayar = kantarAyarOku(depoOku());
  }
  if (kp.okuyucu) {
    return kp.okuyucu;
  }
  kp.okuyucu = new KantarOkuyucu({
    ayar: kp.ayar,
    onReading: (okuma) => {
      kp.sonOkuma = okuma;
      canliGostergeGuncelle();
      if (okuma.kararli && kp.aktifHedef) {
        kp.aktifHedef(okuma.kg);
      }
    },
    onState: (durum) => {
      kp.baglantiDurum = durum;
      if (durum !== "bagli") {
        kp.sonOkuma = null;
      }
      canliGostergeGuncelle();
    },
  });
  return kp.okuyucu;
}

/** "Kantardan al" kilidi: yalnız bağlı + kararlı + >0 kg okumayı kabul eder. */
export function kararliKantarOkumasi(baglantiDurum, sonOkuma) {
  if (baglantiDurum !== "bagli") {
    return { hata: "Önce kantara bağlanın." };
  }
  if (!sonOkuma || !(sonOkuma.kg > 0)) {
    return { hata: "Kantardan 0'dan büyük bir ağırlık okunmadı." };
  }
  if (!sonOkuma.kararli) {
    return { hata: "Kantar değeri sabitlenmedi; kararlı okuma bekleyin." };
  }
  return { kg: sonOkuma.kg };
}

function canliDurumMetni() {
  if (!serialSupported()) {
    return "Kablo bağlantısı Chrome/Edge masaüstü tarayıcısında açılır; elle giriş yapabilirsiniz.";
  }
  if (kp.baglantiDurum === "koptu") {
    return "Kantar bağlantısı koptu. Yeniden bağlan ya da kiloyu elle yaz.";
  }
  if (kp.baglantiDurum !== "bagli") {
    return "Kantar bağlı değil (elle giriş her zaman açık).";
  }
  if (!kp.sonOkuma) {
    return "Kantar bağlı · okuma bekleniyor…";
  }
  const sabit = kp.sonOkuma.kararli ? " · sabit (" + kp.sonOkuma.sayac + "/" + kp.sonOkuma.esik + ")" : " · okunuyor (" + kp.sonOkuma.sayac + "/" + kp.sonOkuma.esik + ")";
  return "Canlı kantar: " + sayiMetin(kp.sonOkuma.kg) + " kg" + sabit;
}

function canliGostergeGuncelle() {
  for (const id of ["yk-canli", "kantar-sayfa-canli"]) {
    const elG = $(id);
    if (elG) {
      elG.textContent = canliDurumMetni();
    }
  }
  const degerEl = $("kantar-sayfa-deger");
  if (degerEl) {
    degerEl.textContent = kp.sonOkuma && kp.baglantiDurum === "bagli" ? sayiMetin(kp.sonOkuma.kg) + " kg" : "–";
  }
  const baglanD = $("kantar-baglan-dugme");
  if (baglanD) {
    baglanD.textContent = kp.baglantiDurum === "bagli" ? "Bağlantıyı kes" : "Kantara bağlan";
  }
}

async function baglanTikla() {
  const ok = okuyucuyuHazirla();
  if (kp.baglantiDurum === "bagli") {
    await ok.disconnect();
    return;
  }
  try {
    await ok.connect(kp.ayar);
    mesaj("Kantar bağlandı.", "bilgilendirme");
  } catch (e) {
    mesaj((e && e.message) || "Kantardan bağlantı alınamadı; elle giriş yapabilirsin.", "uyari");
  }
}

function alanKutusu(etiket, id, tip = "text", mod = "") {
  const sar = el("div");
  const l = el("label", null, etiket);
  l.htmlFor = id;
  const g = el("input");
  g.id = id;
  g.type = tip;
  g.autocomplete = "off";
  if (mod) {
    g.inputMode = mod;
  }
  sar.append(l, g);
  return { sar, g };
}

function yeniFormKantarKur() {
  const yeniForm = $("yeni-form");
  if (!yeniForm || kp.yeniKutu) {
    return;
  }
  const ayarlar = yeniForm.querySelector(".ayarlar");
  const kgKutu = $("y-kg") ? $("y-kg").parentElement : null;
  if (!ayarlar || !kgKutu) {
    return;
  }
  const kutu = el("div", "ayarlar panel-kantar-yeni gizli");
  kutu.id = "yk-kutu";
  const plaka = alanKutusu("Plaka (isteğe bağlı, şifreli gider)", "yk-plaka");
  plaka.g.maxLength = 20;
  const brut = alanKutusu("Brüt kilo (kantar)", "yk-brut", "text", "decimal");
  const tahmini = alanKutusu("Tahmini dara (dara yoksa, boş olabilir)", "yk-tahmini-dara", "text", "decimal");
  const dara = alanKutusu("Dara kilo (boşsa sonra girilir)", "yk-dara", "text", "decimal");
  const canli = el("p", "not panel-kantar-canli", canliDurumMetni());
  canli.id = "yk-canli";
  const hataEl = el("p", "hata panel-kantar-hata gizli", "");
  hataEl.id = "yk-hata";
  hataEl.setAttribute("role", "alert");
  const dugmeler = el("div", "dugmeler");
  if (serialSupported()) {
    const bAl = dugme("Brütü kantardan al", "kucuk", () => {
      const ok = kararliKantarOkumasi(kp.baglantiDurum, kp.sonOkuma);
      if (ok.hata) {
        mesaj(ok.hata, "uyari");
        return;
      }
      brut.g.value = String(ok.kg).replace(".", ",");
      kp.tartimKaynak = "KANTAR";
      yeniFormNetGuncelle();
    });
    const dAl = dugme("Darayı kantardan al", "kucuk", () => {
      const ok = kararliKantarOkumasi(kp.baglantiDurum, kp.sonOkuma);
      if (ok.hata) {
        mesaj(ok.hata, "uyari");
        return;
      }
      dara.g.value = String(ok.kg).replace(".", ",");
      kp.tartimKaynak = "KANTAR";
      yeniFormNetGuncelle();
    });
    const baglan = dugme("Kantara bağlan", "kucuk", baglanTikla);
    dugmeler.append(baglan, bAl, dAl);
  }
  const guncelle = () => {
    kp.tartimKaynak = "ELLE";
    yeniFormNetGuncelle();
  };
  brut.g.addEventListener("input", guncelle);
  dara.g.addEventListener("input", guncelle);
  tahmini.g.addEventListener("input", guncelle);
  $("y-kg").addEventListener("input", () => {
    kp.tartimKaynak = "ELLE";
  });
  kutu.append(plaka.sar, brut.sar, tahmini.sar, dara.sar, hataEl, canli, dugmeler);
  ayarlar.insertBefore(kutu, kgKutu);
  kp.yeniKutu = kutu;
  kp.yeniEleman = { plaka: plaka.g, brut: brut.g, tahmini: tahmini.g, dara: dara.g, hata: hataEl };
}

function yeniFormNetGuncelle() {
  if (!kp.yeniEleman || !kantarAcikMi()) {
    return;
  }
  const hataEl = kp.yeniEleman.hata;
  const b = kp.yeniEleman.brut.value.trim();
  if (!b) {
    if (hataEl) {
      hataEl.textContent = "";
      hataEl.classList.add("gizli");
    }
    return;
  }
  const sonuc = netKiloHesapla({
    brut: b,
    dara: kp.yeniEleman.dara.value.trim(),
    tahminiDara: kp.yeniEleman.tahmini.value.trim(),
  });
  if (sonuc.hata) {
    if (hataEl) {
      hataEl.textContent = sonuc.hata;
      hataEl.classList.remove("gizli");
    }
    return;
  }
  if (hataEl) {
    hataEl.textContent = "";
    hataEl.classList.add("gizli");
  }
  if ($("y-kg")) {
    $("y-kg").value = String(sonuc.kg).replace(".", ",");
  }
}

export function kantarFormOku() {
  if (!kantarAcikMi() || !kp.yeniEleman) {
    return {};
  }
  return {
    plaka: kp.yeniEleman.plaka.value,
    brutKg: kp.yeniEleman.brut.value,
    tahminiDara: kp.yeniEleman.tahmini.value,
    daraKg: kp.yeniEleman.dara.value,
    tartimKaynak: kp.tartimKaynak,
    plakaAnahtar: plakaAnahtari(),
  };
}

export function kantarFormSifirla() {
  if (!kp.yeniEleman) {
    return;
  }
  kp.yeniEleman.plaka.value = "";
  kp.yeniEleman.brut.value = "";
  kp.yeniEleman.tahmini.value = "";
  kp.yeniEleman.dara.value = "";
  if (kp.yeniEleman.hata) {
    kp.yeniEleman.hata.textContent = "";
    kp.yeniEleman.hata.classList.add("gizli");
  }
  kp.tartimKaynak = "ELLE";
}

// ---------------------------------------------------------------- plaka çözme & fiş / tablo

export async function plakaOf(s) {
  if (!s || !s.plaka_sifreli || !plakaAnahtari()) {
    return "";
  }
  if (!kp.plakalar.has(s.plaka_sifreli)) {
    kp.plakalar.set(s.plaka_sifreli, await plakaCoz(plakaAnahtari(), kisaAd(), s.plaka_sifreli));
  }
  return kp.plakalar.get(s.plaka_sifreli) || "";
}

export function kantarFisEkBilgi(s) {
  if (!s) {
    return {};
  }
  const brut = s.brutKg !== undefined ? s.brutKg : s.brut_kg;
  const ara = s.araKg !== undefined ? s.araKg : s.ara_kg;
  const dara = s.daraKg !== undefined ? s.daraKg : s.dara_kg;
  let plaka = s.plaka || "";
  if (!plaka && s.plaka_sifreli && kp.plakalar.has(s.plaka_sifreli)) {
    plaka = kp.plakalar.get(s.plaka_sifreli) || "";
  }
  return { brutKg: brut ?? null, araKg: ara ?? null, daraKg: dara ?? null, plaka };
}

/** Tablodaki Tartım hücresine brüt/dara ve (çözülmüşse) plaka alt satırı ekler. */
export function kantarSatirBilgisi(s, td) {
  if (!s || !td) {
    return;
  }
  const parcalar = [];
  if (s.brut_kg !== null && s.brut_kg !== undefined) {
    if (s.dara_kg !== null && s.dara_kg !== undefined) {
      parcalar.push("brüt " + sayiMetin(s.brut_kg) + " · dara " + sayiMetin(s.dara_kg));
    } else if (s.ara_kg !== null && s.ara_kg !== undefined) {
      parcalar.push("brüt " + sayiMetin(s.brut_kg) + " · ara " + sayiMetin(s.ara_kg) + " · dara bekleniyor");
    } else {
      parcalar.push("brüt " + sayiMetin(s.brut_kg) + " · dara bekleniyor");
    }
  }
  const plaka = s.plaka_sifreli ? kp.plakalar.get(s.plaka_sifreli) : "";
  if (plaka) {
    parcalar.push(plaka);
  }
  if (!parcalar.length) {
    return;
  }
  td.append(el("div", "not panel-kantar-alt", parcalar.join(" · ")));
}

/** T8-gorsel.png referansı: Teslim ve tahsilat kartında Zeytin (net) altında brüt · dara gösterimi. */
export function kantarTeslimOzeti(izgara, s) {
  if (!izgara || !s || s.brut_kg === null || s.brut_kg === undefined) {
    return;
  }
  const ilk = izgara.querySelector(".panel-kasa-sayi");
  if (!ilk) {
    return;
  }
  const baslik = ilk.querySelector(".panel-kasa-sayi-ad");
  const alt = ilk.querySelector(".panel-kasa-sayi-alt");
  if (baslik) {
    baslik.textContent = "Zeytin (net)";
  }
  const metin = s.dara_kg !== null && s.dara_kg !== undefined
    ? "brüt " + sayiMetin(s.brut_kg) + " · dara " + sayiMetin(s.dara_kg)
    : "brüt " + sayiMetin(s.brut_kg) + " · dara bekleniyor";
  if (alt) {
    alt.textContent = metin;
  } else {
    ilk.append(el("span", "panel-kasa-sayi-alt", metin));
  }
}

// ---------------------------------------------------------------- satır içi 2. tartım (dara / ara)

export function kantarSatirFormuAcikMi(id) {
  return kantarAcikMi() && kp.satirFormId === id;
}

export function kantarSatirFormuVarMi() {
  return kantarAcikMi() && kp.satirFormId !== null;
}

export function kantarSatirFormuKapat() {
  if (kp.satirFormId === null) {
    return false;
  }
  kp.satirFormId = null;
  if (kp.yardim && kp.yardim.ciz) {
    kp.yardim.ciz(true);
  }
  return true;
}

export function kantarSatirDugmesi(s) {
  if (!kantarAcikMi() || !s || s.durum === "iptal" || s.teslim) {
    return null;
  }
  if (s.brut_kg === null || s.brut_kg === undefined || s.dara_kg !== null && s.dara_kg !== undefined) {
    return null;
  }
  return dugme("Dara gir", "ana kucuk", () => {
    kp.satirFormId = s.id;
    kp.satirFormTur = "tartim";
    if (kp.yardim && kp.yardim.ciz) {
      kp.yardim.ciz(true);
    }
  });
}

export function kantarSatirFormuGetir(s) {
  const form = el("form", "duzenle-form");
  const baslik = el("span", "not", "Brüt " + kg(s.brut_kg));
  const dara = el("input");
  dara.inputMode = "decimal";
  dara.placeholder = "Dara kg";
  dara.setAttribute("aria-label", "Dara kilosu, kod " + s.kod);
  const uyari = el("span", "hata panel-kantar-hata gizli", "");
  uyari.setAttribute("role", "alert");
  let daraKaynak = "ELLE";
  const daraDenetle = () => {
    const val = girisSayisi(dara.value);
    if (val !== null && (!Number.isFinite(val) || val < 0 || val >= Number(s.brut_kg))) {
      uyari.textContent = "Dara 0 ile brüt kilo (" + s.brut_kg + " kg) arasında olmalı.";
      uyari.classList.remove("gizli");
      return false;
    }
    uyari.textContent = "";
    uyari.classList.add("gizli");
    return true;
  };
  dara.addEventListener("input", () => {
    daraKaynak = "ELLE";
    daraDenetle();
  });
  const kaydet = el("button", "ana kucuk", "Neti kesinleştir");
  kaydet.type = "submit";
  const vazgec = dugme("Vazgeç", "kucuk", () => {
    kp.satirFormId = null;
    if (kp.yardim && kp.yardim.ciz) {
      kp.yardim.ciz(true);
    }
  });
  form.append(baslik, dara);
  if (serialSupported()) {
    form.append(dugme("Kantardan al", "kucuk", () => {
      const ok = kararliKantarOkumasi(kp.baglantiDurum, kp.sonOkuma);
      if (ok.hata) {
        mesaj(ok.hata, "uyari");
        return;
      }
      dara.value = String(ok.kg).replace(".", ",");
      daraKaynak = "KANTAR";
      daraDenetle();
    }));
  }
  form.append(kaydet, vazgec, uyari);
  let gonderiliyor = false;
  form.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    if (gonderiliyor) {
      return;
    }
    const d = girisSayisi(dara.value);
    if (d === null || !Number.isFinite(d) || d < 0 || d >= Number(s.brut_kg)) {
      daraDenetle();
      mesaj("Dara 0 ile brüt kilo (" + s.brut_kg + " kg) arasında olmalı.", "hata");
      return;
    }
    gonderiliyor = true;
    kaydet.disabled = true;
    try {
      const r = await api("/api/yaghane/sira/" + s.id + "/tartim", "POST", {
        op_id: islemKimligi(),
        dara_kg: d,
        tartim_kaynak: daraKaynak,
      }).catch(() => null);
      if (!r || r.status !== 200) {
        mesaj((r && r.body && r.body.mesaj) || "Tartım kaydedilemedi.", "hata");
        return;
      }
      kp.satirFormId = null;
      mesaj("Net kilo kesinleşti: " + kg(r.body.kg));
      if (kp.yardim && kp.yardim.yukle) {
        await kp.yardim.yukle();
      }
    } finally {
      gonderiliyor = false;
      kaydet.disabled = false;
    }
  });
  setTimeout(() => dara.focus(), 0);
  return form;
}

// ---------------------------------------------------------------- Ayarlar kartı

function ayarKartiIcerigi(kap) {
  if (!kap) {
    return;
  }
  const acik = kantarAcikMi();
  kap.textContent = "";
  const h = el("h2", null, "Kantar tartımı (deneme)");
  h.id = "kantar-ayar-baslik";
  kap.append(h);
  kap.append(el("p", "not", "Açınca yeni müşteri eklerken brüt, ara ve dara tartımı girilir; net kilo otomatik hesaplanır. Plaka fabrika anahtarıyla şifreli gider. Kapalıyken bugünkü elle kilo girişi aynen kalır."));
  const dugmeMetni = acik ? "Kantar tartımı: açık (kapat)" : "Kantar tartımı: kapalı (aç)";
  const anahtar = dugme(dugmeMetni, acik ? "" : "ana", async () => {
    const r = await api("/api/yaghane/ayar", "PUT", { kantar_acik: acik ? 0 : 1 }).catch(() => null);
    if (!r || r.status !== 200) {
      mesaj((r && r.body && r.body.mesaj) || "İnternet yok; kantar ayarı değişmedi.", "hata");
      return;
    }
    mesaj(acik ? "Kantar tartımı kapatıldı." : "Kantar tartımı açıldı.");
    if (kp.yardim && kp.yardim.yukle) {
      await kp.yardim.yukle();
    }
  });
  anahtar.id = kap === kp.eskiAyarKap ? "kantar-ayar-dugme-eski" : "kantar-ayar-dugme";
  anahtar.setAttribute("aria-pressed", acik ? "true" : "false");
  const kutu = el("div", "dugmeler");
  kutu.append(anahtar);
  kap.append(kutu);
}

export function kantarAyarKabi() {
  const kap = el("section", "kart");
  kap.id = "kantar-ayar-kart";
  kp.ayarKap = kap;
  return kap;
}

// ---------------------------------------------------------------- #kantar sayfası (yeni görünüm)

export function kantarSayfaKabi() {
  const kap = el("div", "panel-kantar");
  kap.id = "kantar-sayfa-kap";
  kp.sayfaKap = kap;
  return kap;
}

function secenekEkle(select, liste, secili, etiketFn = (x) => String(x)) {
  for (const x of liste) {
    const o = el("option", null, etiketFn(x));
    o.value = String(x);
    o.selected = String(x) === String(secili);
    select.append(o);
  }
}

function seriAyarFormu() {
  okuyucuyuHazirla();
  const detay = el("details", "panel-kantar-ayar");
  detay.append(el("summary", null, "Seri kablo ve gösterge ayarları"));
  const form = el("form", "panel-kasa-dortlu");
  form.noValidate = true;
  const secim = (etiket, id, liste, deger, fn) => {
    const d = el("div", "panel-kasa-alan");
    const l = el("label", null, etiket);
    l.htmlFor = id;
    const s = el("select");
    s.id = id;
    secenekEkle(s, liste, deger, fn);
    d.append(l, s);
    return { d, s };
  };
  const baud = secim("Baud hızı", "ka-baud", BAUD_SECENEKLERI, kp.ayar.baudRate);
  const veriBit = secim("Veri biti", "ka-databits", VERI_BIT_SECENEKLERI, kp.ayar.dataBits);
  const durBit = secim("Dur biti", "ka-stopbits", DUR_BIT_SECENEKLERI, kp.ayar.stopBits);
  const eslik = secim("Eşlik", "ka-parity", ESLIK_SECENEKLERI, kp.ayar.parity, (x) => ({ none: "Yok", even: "Çift", odd: "Tek" }[x]));
  const ayrac = secim("Satır ayraç", "ka-ayrac", AYRAC_SECENEKLERI, kp.ayar.ayrac, (x) => ({ auto: "Otomatik (CR/LF)", crlf: "CRLF", cr: "CR", lf: "LF" }[x]));

  const esik = el("div", "panel-kasa-alan");
  const lEsik = el("label", null, "Kararlı okuma eşiği (N kez)");
  lEsik.htmlFor = "ka-esik";
  const gEsik = el("input");
  gEsik.id = "ka-esik";
  gEsik.inputMode = "numeric";
  gEsik.value = String(kp.ayar.kararliEsik);
  esik.append(lEsik, gEsik);

  const regex = el("div", "panel-kasa-alan");
  const lRegex = el("label", null, "Özel regex (boş = otomatik)");
  lRegex.htmlFor = "ka-regex";
  const gRegex = el("input");
  gRegex.id = "ka-regex";
  gRegex.placeholder = "örn. ST,([0-9.]+)";
  gRegex.value = kp.ayar.regex || "";
  regex.append(lRegex, gRegex);

  const kaydet = el("button", "ana", "Kantar ayarını kaydet");
  kaydet.type = "submit";
  const btnKutu = el("div", "dugmeler");
  btnKutu.append(kaydet);
  form.append(baud.d, veriBit.d, durBit.d, eslik.d, ayrac.d, esik, regex, btnKutu);
  form.addEventListener("submit", (olay) => {
    olay.preventDefault();
    const sonuc = kantarAyarKaydet(depoOku(), {
      baudRate: Number(baud.s.value),
      dataBits: Number(veriBit.s.value),
      stopBits: Number(durBit.s.value),
      parity: eslik.s.value,
      ayrac: ayrac.s.value,
      kararliEsik: Number(gEsik.value),
      regex: gRegex.value,
    });
    if (sonuc.hata) {
      mesaj(sonuc.hata, "hata");
      return;
    }
    kp.ayar = sonuc.ayar;
    okuyucuyuHazirla().ayarUygula(kp.ayar);
    mesaj("Kantar bağlantı ayarları kaydedildi.");
  });
  detay.append(form);
  return detay;
}

function kantarSayfasiKorumaliMi(kap) {
  const odak = typeof document !== "undefined" ? document.activeElement : null;
  if (odak && kap.contains(odak)) {
    const et = odak.tagName;
    if (et === "INPUT" || et === "SELECT" || et === "TEXTAREA") {
      return true;
    }
  }
  if (typeof kap.querySelector === "function" && kap.querySelector("details[open]")) {
    return true;
  }
  if (typeof kap.querySelectorAll === "function") {
    for (const g of kap.querySelectorAll(".panel-kantar-satir input")) {
      if (String(g.value || "").trim() !== "") {
        return true;
      }
    }
  }
  return false;
}

function kantarSayfasiCiz(zorla = false) {
  const kap = kp.sayfaKap;
  if (!kap || kp.sayfa !== "kantar") {
    return;
  }
  if (!zorla && kantarSayfasiKorumaliMi(kap)) {
    return;
  }
  kap.textContent = "";
  const gostergeKart = el("section", "kart panel-kantar-kart");
  const ust = el("div", "panel-kantar-ust");
  const sol = el("div");
  sol.append(el("span", "not", "Kantar göstergesi"));
  const deger = el("strong", "panel-kantar-deger", kp.sonOkuma && kp.baglantiDurum === "bagli" ? sayiMetin(kp.sonOkuma.kg) + " kg" : "–");
  deger.id = "kantar-sayfa-deger";
  const canli = el("p", "not", canliDurumMetni());
  canli.id = "kantar-sayfa-canli";
  sol.append(deger, canli);
  ust.append(sol);
  if (serialSupported()) {
    const dugmeB = dugme(kp.baglantiDurum === "bagli" ? "Bağlantıyı kes" : "Kantara bağlan", "ana", baglanTikla);
    dugmeB.id = "kantar-baglan-dugme";
    ust.append(dugmeB);
  }
  gostergeKart.append(ust, seriAyarFormu());
  kap.append(gostergeKart);

  const bekleyenKart = el("section", "kart panel-kantar-kart");
  bekleyenKart.append(el("h3", "panel-kasa-baslik", "Dara bekleyen araçlar"));
  const bekleyenler = (kp.veri && kp.veri.sira ? kp.veri.sira : []).filter(
    (s) => s.durum !== "iptal" && s.brut_kg !== null && s.brut_kg !== undefined && (s.dara_kg === null || s.dara_kg === undefined)
  );
  if (!bekleyenler.length) {
    bekleyenKart.append(el("p", "not", "Dara tartımı bekleyen araç yok. Yeni aracı + Yeni müşteri ile ekleyebilirsin."));
  } else {
    for (const s of bekleyenler) {
      bekleyenKart.append(bekleyenSatirKarti(s));
    }
  }
  kap.append(bekleyenKart);
}

function bekleyenSatirKarti(s) {
  const kart = el("div", "panel-kantar-satir");
  const plaka = s.plaka_sifreli ? kp.plakalar.get(s.plaka_sifreli) || "" : "";
  const ust = el("div", "panel-kantar-satir-ust");
  ust.append(
    el("strong", null, "Sıra " + (s.sira_no || "–") + " · Kod " + s.kod + (plaka ? " · " + plaka : "")),
    el("span", "not", "Brüt: " + kg(s.brut_kg) + " · Geçici: " + kg(s.kg))
  );
  const form = el("form", "panel-kasa-satir-form");
  const daraAlan = el("div", "panel-kasa-alan");
  const lDara = el("label", null, "Boş araç darası (kg)");
  const gDara = el("input");
  gDara.inputMode = "decimal";
  gDara.placeholder = "örn. 2570";
  daraAlan.append(lDara, gDara);
  const daraHata = el("p", "hata panel-kantar-hata gizli", "");
  daraHata.setAttribute("role", "alert");
  let daraKaynak = "ELLE";
  const daraKontrol = () => {
    const val = girisSayisi(gDara.value);
    if (val !== null && (!Number.isFinite(val) || val < 0 || val >= Number(s.brut_kg))) {
      daraHata.textContent = "Dara 0 ile brüt kilo (" + s.brut_kg + " kg) arasında olmalı.";
      daraHata.classList.remove("gizli");
      return false;
    }
    daraHata.textContent = "";
    daraHata.classList.add("gizli");
    return true;
  };
  gDara.addEventListener("input", () => {
    daraKaynak = "ELLE";
    daraKontrol();
  });
  const btn = el("button", "ana", "Dara kaydet (neti kesinleştir)");
  btn.type = "submit";
  const btnKutu = el("div", "dugmeler");
  if (serialSupported()) {
    btnKutu.append(dugme("Kantardan al", "", () => {
      const ok = kararliKantarOkumasi(kp.baglantiDurum, kp.sonOkuma);
      if (ok.hata) {
        mesaj(ok.hata, "uyari");
        return;
      }
      gDara.value = String(ok.kg).replace(".", ",");
      daraKaynak = "KANTAR";
      daraKontrol();
    }));
  }
  btnKutu.append(btn);
  form.append(daraAlan, btnKutu, daraHata);
  let daraGonderiliyor = false;
  form.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    if (daraGonderiliyor) {
      return;
    }
    const d = girisSayisi(gDara.value);
    if (d === null || !Number.isFinite(d) || d < 0 || d >= Number(s.brut_kg)) {
      daraKontrol();
      mesaj("Dara 0 ile brüt kilo arasında olmalı.", "hata");
      return;
    }
    daraGonderiliyor = true;
    btn.disabled = true;
    try {
      const r = await api("/api/yaghane/sira/" + s.id + "/tartim", "POST", {
        op_id: islemKimligi(),
        dara_kg: d,
        tartim_kaynak: daraKaynak,
      }).catch(() => null);
      if (!r || r.status !== 200) {
        mesaj((r && r.body && r.body.mesaj) || "Dara kaydedilemedi.", "hata");
        return;
      }
      mesaj("Sıra " + (s.sira_no || "") + " net kilo kesinleşti: " + kg(r.body.kg));
      if (kp.yardim && kp.yardim.yukle) {
        await kp.yardim.yukle();
      }
      kantarSayfasiCiz(true);
    } finally {
      daraGonderiliyor = false;
      btn.disabled = false;
    }
  });
  const parcaDetay = el("details", "panel-kantar-parca");
  parcaDetay.append(el("summary", null, "Parçalı kamyon (ara tartım)"));
  const pForm = el("form", "panel-kasa-satir-form");
  const araAlan = el("div", "panel-kasa-alan");
  const lAra = el("label", null, "Boşaltma sonrası araç ağırlığı (ara kg)");
  const gAra = el("input");
  gAra.inputMode = "decimal";
  gAra.placeholder = "örn. 8500";
  araAlan.append(lAra, gAra);
  const araHata = el("p", "hata panel-kantar-hata gizli", "");
  araHata.setAttribute("role", "alert");
  let araKaynak = "ELLE";
  const araKontrol = () => {
    const val = girisSayisi(gAra.value);
    if (val !== null && (!Number.isFinite(val) || val < 1 || val >= Number(s.brut_kg))) {
      araHata.textContent = "Ara tartım 1 ile brüt kilo (" + s.brut_kg + " kg) arasında olmalı.";
      araHata.classList.remove("gizli");
      return false;
    }
    araHata.textContent = "";
    araHata.classList.add("gizli");
    return true;
  };
  gAra.addEventListener("input", () => {
    araKaynak = "ELLE";
    araKontrol();
  });
  const pBtn = el("button", "", "Ara tartımı kaydet");
  pBtn.type = "submit";
  const pBtnKutu = el("div", "dugmeler");
  if (serialSupported()) {
    pBtnKutu.append(dugme("Kantardan al", "", () => {
      const ok = kararliKantarOkumasi(kp.baglantiDurum, kp.sonOkuma);
      if (ok.hata) {
        mesaj(ok.hata, "uyari");
        return;
      }
      gAra.value = String(ok.kg).replace(".", ",");
      araKaynak = "KANTAR";
      araKontrol();
    }));
  }
  pBtnKutu.append(pBtn);
  pForm.append(araAlan, pBtnKutu, araHata);
  let araGonderiliyor = false;
  pForm.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    if (araGonderiliyor) {
      return;
    }
    const a = girisSayisi(gAra.value);
    if (a === null || !Number.isFinite(a) || a < 1 || a >= Number(s.brut_kg)) {
      araKontrol();
      mesaj("Ara tartım 1 ile brüt kilo arasında olmalı.", "hata");
      return;
    }
    araGonderiliyor = true;
    pBtn.disabled = true;
    try {
      const r = await api("/api/yaghane/sira/" + s.id + "/parca", "POST", {
        op_id: islemKimligi(),
        ara_kg: a,
        tartim_kaynak: araKaynak,
      }).catch(() => null);
      if (!r || r.status !== 200) {
        mesaj((r && r.body && r.body.mesaj) || "Ara tartım kaydedilemedi.", "hata");
        return;
      }
      mesaj("Ara tartım kaydedildi: net " + kg(r.body.kg) + ", araçta kalan " + kg(r.body.kalan_brut_kg) + ".");
      if (kp.yardim && kp.yardim.yukle) {
        await kp.yardim.yukle();
      }
      kantarSayfasiCiz(true);
    } finally {
      araGonderiliyor = false;
      pBtn.disabled = false;
    }
  });
  parcaDetay.append(pForm);
  kart.append(ust, form, parcaDetay);
  return kart;
}

// ---------------------------------------------------------------- yaşam döngüsü bağlantıları

export function kantarBagla(yardim) {
  kp.yardim = yardim;
  okuyucuyuHazirla();
  yeniFormKantarKur();
  if (!document.documentElement.classList.contains("yeni-panel") && $("ayar-form") && !kp.eskiAyarKap) {
    const kap = el("section", "kart");
    kap.id = "kantar-ayar-kart-eski";
    $("ayar-form").parentElement.append(kap);
    kp.eskiAyarKap = kap;
  }
}

export async function kantarVerisi(veri, anahtarDurumu) {
  kp.veri = veri || null;
  kp.anahtarDurumu = anahtarDurumu || null;
  if (kp.yeniKutu) {
    kp.yeniKutu.classList.toggle("gizli", !kantarAcikMi());
  }
  if (kp.veri && Array.isArray(kp.veri.sira) && plakaAnahtari()) {
    await Promise.all(kp.veri.sira.map(plakaOf));
  }
  ayarKartiIcerigi(kp.ayarKap);
  ayarKartiIcerigi(kp.eskiAyarKap);
  kantarSayfasiCiz();
}

export function kantarSayfa(sayfa) {
  kp.sayfa = sayfa;
  kantarSayfasiCiz(true);
}
