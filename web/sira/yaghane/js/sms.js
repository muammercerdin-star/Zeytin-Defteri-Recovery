// T11 otomatik SMS ofis arayüzü ve tarayıcı köprüsü (yalnız yeni görünüm).
// sms_acik = 0 iken yeni müşteri formuna kutu eklemez, numara şifrelenmez ve sunucuya gönderilmez.
import { adCoz, kayitCoz } from "./anahtar.js";
import { api, dugme, el } from "./ortak.js";
import { telefonDuzelt } from "./telefon.js";
import {
  SMS_SAGLAYICI_ADLARI,
  SMS_TUR_ADLARI,
  kopruCalismaliMi,
  smsAcikMi,
  smsDurumOzetiSatiri,
  smsIzinGorunurMu,
  smsKayitGovdesi,
  smsKayitTurleri,
  smsSablonOnizlemeleri,
  smsSayfaOzeti,
} from "./smsHesap.js";

const s = {
  veri: null,
  anahtarDurumu: null,
  yardim: {},
  ayarKap: null,
  durum: null,
  gocYok: false,
  yukleniyor: false,
  kopruMesgul: false,
  izinKutu: null,
  izinGiris: null,
};

function $(id) {
  return document.getElementById(id);
}

function veriAnahtari() {
  const a = s.yardim.anahtarlar ? s.yardim.anahtarlar() : null;
  return a ? a.veri : null;
}

function adAnahtari() {
  const a = s.yardim.anahtarlar ? s.yardim.anahtarlar() : null;
  return a ? a.ad : null;
}

function kabulAcikMi(veri) {
  return Boolean(veri && veri.ayar && veri.ayar.kabul && veri.ayar.kabul.acik);
}

function kantarCihaziMi(veri) {
  return Boolean(veri && veri.destek !== true && veri.cihaz && veri.cihaz.rol === "kantar");
}

function mesaj(metin, tur) {
  if (s.yardim.mesaj) {
    s.yardim.mesaj(metin, tur);
  }
}

function kisaAd() {
  return s.veri && s.veri.yaghane ? s.veri.yaghane.kisa_ad : "";
}

function fabrikaAdi() {
  return s.veri && s.veri.yaghane ? s.veri.yaghane.ad : "Yağhane";
}

function yeniGorunumMu() {
  return typeof document !== "undefined" && document.documentElement.classList.contains("yeni-panel");
}

// ---------------------------------------------------------------- Yeni müşteri formu izin kutusu

function izinKutusunuGuncelle() {
  if (typeof document === "undefined" || !yeniGorunumMu()) {
    return;
  }
  const telGiris = $("y-tel");
  if (!telGiris || !telGiris.parentElement) {
    return;
  }
  const goster = smsIzinGorunurMu(s.veri);
  if (!goster) {
    if (s.izinKutu) {
      s.izinKutu.classList.add("gizli");
    }
    if (s.izinGiris) {
      s.izinGiris.checked = false;
    }
    return;
  }
  if (!s.izinKutu) {
    const kutu = el("div", "panel-sms-izin");
    kutu.id = "y-sms-kutu";
    const etiket = el("label", "panel-sms-izin-etiket");
    const onay = document.createElement("input");
    onay.type = "checkbox";
    onay.id = "y-sms-izin";
    etiket.append(onay, " Üretici SMS almayı kabul etti (numara yalnız SMS için, şifreli ve geçici olarak gider)");
    kutu.append(etiket);
    telGiris.parentElement.append(kutu);
    s.izinKutu = kutu;
    s.izinGiris = onay;
  }
  s.izinKutu.classList.remove("gizli");
}

/** ofis.js yeniEkle başarılı olduktan hemen sonra çağırır. Kapalıyken/izinsizken hiçbir şey yapmaz. */
export async function smsKayitGonder(siraYanit, tel) {
  if (!yeniGorunumMu() || !smsAcikMi(s.veri) || !s.izinGiris || !s.izinGiris.checked || !siraYanit || !siraYanit.id) {
    if (s.izinGiris) {
      s.izinGiris.checked = false;
    }
    return;
  }
  const sonuc = await smsKayitGovdesi({
    yaghaneId: s.veri.sms.yaghane_id,
    siraId: siraYanit.id,
    tel,
    izinVerildi: true,
    acik: true,
    veriAnahtari: veriAnahtari(),
    kisaAd: kisaAd(),
    turler: smsKayitTurleri(s.veri),
  });
  s.izinGiris.checked = false;
  if (!sonuc) {
    return;
  }
  if (sonuc.hata) {
    mesaj(sonuc.hata, "hata");
    return;
  }
  const r = await api("/api/yaghane/sms/kayit", "POST", sonuc.govde).catch(() => null);
  if (!r || r.status !== 201) {
    mesaj((r && r.body && r.body.mesaj) || "SMS kaydı eklenemedi; sıra kaydedildi.", "hata");
    return;
  }
  smsDurumYukle();
}

/** YD12 + YD15: kabul parça ve düzeltme formundan açık T11 SMS onayıyla kayıt (eski ve yeni görünümde çalışır). */
export async function smsKayitGonderKabul(siraYanit, tel, izinVerildi, secenek = {}) {
  if (!smsAcikMi(s.veri)) {
    return { ok: false, durum: "kapali" };
  }
  if (!String(tel || "").trim()) {
    return { ok: false, durum: "tel_yok" };
  }
  if (!izinVerildi) {
    return { ok: false, durum: "izinsiz" };
  }
  if (!siraYanit || !siraYanit.id) {
    return { ok: false, durum: "hata" };
  }
  const sonuc = await smsKayitGovdesi({
    yaghaneId: s.veri.sms.yaghane_id,
    siraId: siraYanit.id,
    tel,
    izinVerildi: true,
    acik: true,
    veriAnahtari: veriAnahtari(),
    kisaAd: kisaAd(),
    turler: smsKayitTurleri(s.veri),
  });
  if (!sonuc) {
    return { ok: false, durum: "hata" };
  }
  if (sonuc.hata) {
    mesaj(sonuc.hata, "hata");
    return { ok: false, durum: "hata", mesaj: sonuc.hata };
  }
  const govde = secenek && secenek.guncelle ? { ...sonuc.govde, guncelle: true } : sonuc.govde;
  const r = await api("/api/yaghane/sms/kayit", "POST", govde).catch(() => null);
  if (!r || (r.status !== 201 && r.status !== 200)) {
    const hata = (r && r.body && r.body.mesaj) || "SMS kaydı eklenemedi; sıra kaydedildi.";
    mesaj(hata, "hata");
    return { ok: false, durum: "hata", mesaj: hata };
  }
  if (r.body && r.body.gonderilmisti) {
    return { ok: true, durum: "gonderilmisti" };
  }
  if (!kantarCihaziMi(s.veri)) {
    smsDurumYukle();
    kopruCalistir();
  }
  const smsAyar = s.veri && s.veri.sms ? s.veri.sms : {};
  const saglayiciHazir = Boolean((smsAyar.saglayici_hazir || smsAyar.kopru) && !smsAyar.durdu);
  return {
    ok: true,
    durum: "kuyrukta",
    kayitAcik: Boolean(smsAyar.kayit_acik),
    saglayiciHazir,
  };
}

// ---------------------------------------------------------------- Ofis tarayıcı köprüsü (K1-A)

async function kopruCalistir() {
  if (typeof document === "undefined" || kantarCihaziMi(s.veri) || (!yeniGorunumMu() && !kabulAcikMi(s.veri))) {
    return;
  }
  if (!kopruCalismaliMi(s.veri, document.hidden, s.kopruMesgul)) {
    return;
  }
  const anahtar = veriAnahtari();
  const adKey = adAnahtari();
  const fabrika = kisaAd();
  if (!anahtar || !fabrika) {
    return;
  }
  s.kopruMesgul = true;
  let degisti = false;
  try {
    const r = await api("/api/yaghane/sms/bekleyen").catch(() => null);
    if (!r || r.status !== 200 || !r.body || !Array.isArray(r.body.bekleyen) || r.body.bekleyen.length === 0) {
      return;
    }
    for (const satir of r.body.bekleyen) {
      const cozulen = await kayitCoz(anahtar, fabrika, "sms_kuyruk", satir.op_id, satir.tel_sifreli);
      const tel = cozulen && cozulen.tel ? telefonDuzelt(cozulen.tel) : null;
      if (!tel) {
        continue;
      }
      const govde = { id: satir.id, tel };
      // YD12 + YD16: kayıt ve kabul açık sıkım bitti SMS'inde ad yalnız tarayıcıda çözülür ve gönderim isteğinde geçici iletilir.
      const adGerekli = satir.tur === "KAYIT_ALINDI" || (satir.tur === "SIKIM_BITTI" && kabulAcikMi(s.veri));
      if (adGerekli && satir.ad_sifreli && adKey) {
        const ad = await adCoz(adKey, fabrika, satir.ad_sifreli);
        if (ad) {
          govde.ad = ad;
        }
      }
      const g = await api("/api/yaghane/sms/gonder", "POST", govde).catch(() => null);
      if (!g) {
        break;
      }
      degisti = true;
      if (g.status >= 400 && g.status !== 409) {
        break;
      }
      if (g.body && g.body.durdu) {
        break;
      }
    }
  } finally {
    s.kopruMesgul = false;
  }
  if (degisti) {
    await smsDurumYukle();
    if (s.yardim.yenile) {
      s.yardim.yenile();
    }
  }
}

// ---------------------------------------------------------------- Ayarlar kartı (#ayarlar)

async function smsDurumYukle() {
  if (!s.ayarKap || s.yukleniyor) {
    return;
  }
  s.yukleniyor = true;
  s.durumHatasi = false;
  try {
    const r = await api("/api/yaghane/sms").catch(() => null);
    if (!r) {
      s.durumHatasi = true;
      if (!s.durum) {
        ayarKartiCiz();
      }
      return;
    }
    if (r.status === 503 && r.body && r.body.hata === "GOC_GEREKLI") {
      s.gocYok = true;
      s.durum = null;
      ayarKartiCiz();
      return;
    }
    if (r.status === 200 && r.body) {
      s.gocYok = false;
      s.durum = r.body;
      ayarKartiCiz();
    } else {
      s.durumHatasi = true;
      if (!s.durum) {
        ayarKartiCiz();
      }
    }
  } finally {
    s.yukleniyor = false;
  }
}

async function smsAyarYaz(govde, basari) {
  const r = await api("/api/yaghane/sms/ayar", "PUT", govde).catch(() => null);
  if (!r || r.status !== 200) {
    mesaj((r && r.body && r.body.mesaj) || "SMS ayarı kaydedilemedi.", "hata");
    return;
  }
  mesaj(basari);
  await smsDurumYukle();
  if (s.yardim.yenile) {
    await s.yardim.yenile();
  }
}

async function bekleyenleriTemizle() {
  const r = await api("/api/yaghane/sms/temizle", "POST", {}).catch(() => null);
  if (!r || r.status !== 200) {
    mesaj((r && r.body && r.body.mesaj) || "Bekleyen numaralar temizlenemedi.", "hata");
    return;
  }
  mesaj("Bekleyen şifreli numaralar temizlendi (" + Number(r.body.temizlenen || 0) + " kayıt).");
  await smsDurumYukle();
  if (s.yardim.yenile) {
    await s.yardim.yenile();
  }
}

function sablonKutusu(d) {
  const kap = el("div", "panel-sms-bolum");
  const baslik = kabulAcikMi(s.veri)
    ? "Şablon önizlemeleri (kayıt ve sıkım bitti SMS'leri yalnız gönderimde ad ve kg/lt içerir)"
    : "Şablon önizlemeleri (isim, kg ve tutar içermez)";
  kap.append(el("h3", "panel-sms-alt-baslik", baslik));
  const liste = el("ul", "panel-sms-sablonlar");
  const ornekler = (d && d.sablonlar) || smsSablonOnizlemeleri(fabrikaAdi(), d ? d.esik_kisi : 2);
  const turler = ["SIRA_YAKLASTI", "SIKIM_BITTI", "RANDEVU_HATIRLATMA"];
  // YD3: istasyon türleri yalnız goc-istasyon.sql uygulanmışsa (sunucu önizlemesi geldiyse) listelenir.
  if (d && d.istasyon_goc) {
    turler.push("KAYIT_ALINDI", "ISLEME_BASLADI");
  }
  for (const tur of turler) {
    const li = el("li", "panel-sms-sablon");
    const ek = tur === "RANDEVU_HATIRLATMA" ? " (önizleme)" : "";
    const metin = ornekler[tur] || "";
    const sayfa = metin ? " (" + smsSayfaOzeti(metin) + ")" : "";
    li.append(el("strong", null, (SMS_TUR_ADLARI[tur] || tur) + ek + sayfa), el("span", null, metin));
    liste.append(li);
  }
  kap.append(liste);
  return kap;
}

function son20Kutusu(d) {
  const kap = el("div", "panel-sms-bolum");
  kap.append(el("h3", "panel-sms-alt-baslik", "Son 20 SMS durumu (numarasız özet)"));
  const liste = d && Array.isArray(d.son20) ? d.son20 : [];
  if (!liste.length) {
    kap.append(el("p", "not", "Henüz SMS kaydı yok."));
    return kap;
  }
  const ul = el("ul", "panel-sms-son20");
  for (const satir of liste) {
    const oz = smsDurumOzetiSatiri(satir);
    const li = el("li", "panel-sms-son-satir");
    const metin = oz.siraYazi + " · " + oz.turYazi + " · " + oz.durumYazi + " · " + oz.saatYazi + (oz.hataYazi ? " (" + oz.hataYazi + ")" : "");
    li.append(el("span", null, metin));
    ul.append(li);
  }
  kap.append(ul);
  return kap;
}

function ayarFormu(d) {
  const form = el("form", "panel-sms-form");
  form.noValidate = true;

  const sKutu = el("div");
  const sEtiket = el("label", null, "SMS sağlayıcısı");
  sEtiket.htmlFor = "sms-saglayici";
  const sSecim = document.createElement("select");
  sSecim.id = "sms-saglayici";
  for (const [val, ad] of [["", "Seçilmedi"], ...Object.entries(SMS_SAGLAYICI_ADLARI)]) {
    const opt = document.createElement("option");
    opt.value = val;
    opt.textContent = ad;
    sSecim.append(opt);
  }
  sSecim.value = d.saglayici || "";
  sKutu.append(sEtiket, sSecim);

  const eKutu = el("div");
  const eEtiket = el("label", null, "Eşik kişi sayısı (1–10)");
  eEtiket.htmlFor = "sms-esik";
  const eGiris = document.createElement("input");
  eGiris.id = "sms-esik";
  eGiris.type = "number";
  eGiris.min = "1";
  eGiris.max = "10";
  eGiris.value = String(d.esik_kisi || 2);
  eKutu.append(eEtiket, eGiris);

  const lKutu = el("div");
  const lEtiket = el("label", null, "Günlük gönderim limiti (1–2000)");
  lEtiket.htmlFor = "sms-limit";
  const lGiris = document.createElement("input");
  lGiris.id = "sms-limit";
  lGiris.type = "number";
  lGiris.min = "1";
  lGiris.max = "2000";
  lGiris.value = String(d.gunluk_limit || 200);
  lKutu.append(lEtiket, lGiris);

  const kaydet = el("button", "ana", "SMS ayarını kaydet");
  kaydet.type = "submit";
  const dugmeler = el("div", "dugmeler");
  dugmeler.append(kaydet);
  form.append(sKutu, eKutu, lKutu, dugmeler);

  form.addEventListener("submit", (olay) => {
    olay.preventDefault();
    const esik = Number(eGiris.value);
    const limit = Number(lGiris.value);
    if (!Number.isInteger(esik) || esik < 1 || esik > 10) {
      mesaj("Eşik kişi sayısı 1 ile 10 arasında tam sayı olmalı.", "hata");
      return;
    }
    if (!Number.isInteger(limit) || limit < 1 || limit > 2000) {
      mesaj("Günlük gönderim limiti 1 ile 2000 arasında tam sayı olmalı.", "hata");
      return;
    }
    document.activeElement.blur();
    smsAyarYaz({ sms_saglayici: sSecim.value || null, sms_esik_kisi: esik, sms_gunluk_limit: limit }, "Otomatik SMS ayarları kaydedildi.");
  });
  return form;
}

function ayarKartiCiz() {
  const kap = s.ayarKap;
  if (!kap) {
    return;
  }
  const odak = typeof document !== "undefined" ? document.activeElement : null;
  if (odak && kap.contains(odak) && (odak.tagName === "INPUT" || odak.tagName === "SELECT")) {
    return;
  }
  kap.textContent = "";
  const h = el("h2", null, "Otomatik SMS bildirimleri (deneme)");
  h.id = "sms-ayar-baslik";
  kap.append(h);
  kap.append(
    el(
      "p",
      "not",
      "Varsayılan kapalıdır. Açıldığında üreticinin izniyle telefon numarası bu bilgisayarda şifrelenip kuyruğa alınır; SMS gönderilince ya da iptal/teslimde veritabanından silinir."
    )
  );
  if (s.gocYok) {
    kap.append(el("p", "not", "Veritabanı güncellemesi (goc-sms.sql) henüz uygulanmadı; SMS ayarı şimdilik kapalı."));
    return;
  }
  const d = s.durum;
  if (!d) {
    // YD43: gerçek durum okunmadan "kapalı (aç)" düğmesi çıkmaz.
    kap.append(el("p", "not", s.durumHatasi ? "SMS ayarı okunamadı." : "Yükleniyor…"));
    if (s.durumHatasi) {
      kap.append(dugme("Yeniden dene", "", () => {
        void smsDurumYukle();
      }));
    }
    return;
  }
  const acik = Boolean(d.acik);
  const anahtar = dugme(acik ? "Otomatik SMS: açık (kapat)" : "Otomatik SMS: kapalı (aç)", acik ? "" : "ana", () => {
    const yeni = acik ? 0 : 1;
    smsAyarYaz({ sms_acik: yeni }, yeni ? "Otomatik SMS bildirimleri açıldı." : "Otomatik SMS kapatıldı ve bekleyen numaralar silindi.");
  });
  anahtar.id = "sms-anahtar";
  anahtar.setAttribute("aria-pressed", acik ? "true" : "false");
  const ustSatir = el("div", "dugmeler");
  ustSatir.append(anahtar);
  kap.append(ustSatir);
  if (!acik) {
    return;
  }
  if (d.durdu) {
    const uyari = el("div", "panel-sms-durdu");
    uyari.append(
      el("strong", null, "Otomatik SMS gönderimi durduruldu"),
      el("p", "not", "Sağlayıcı hatası, bakiye bitimi ya da günlük limit aşımı nedeniyle gönderim duraklatıldı."),
      dugme("Gönderimi yeniden başlat", "ana", () => smsAyarYaz({ devam: true }, "SMS gönderimi yeniden başlatıldı."))
    );
    kap.append(uyari);
  }
  const hazirNot = d.saglayici_hazir
    ? d.kopru
      ? "Köprü bağlantısı (SMS_KOPRU_URL) hazır."
      : "Sağlayıcı kimlik bilgileri sunucuda tanımlı."
    : "Uyarı: Sağlayıcı seçilmedi ya da sunucu sırları (NETGSM_* / MUTLUCELL_* / SMS_WEBHOOK_URL) eksik.";
  kap.append(
    el(
      "p",
      "not",
      "Bugün gönderilen: " + d.bugun_gonderilen + " / " + d.gunluk_limit + " · Tetikli bekleyen: " + d.bekleyen + " · Şifreli kayıtlı: " + d.kayitli + " · " + hazirNot
    )
  );
  kap.append(ayarFormu(d));
  if (d.istasyon_goc) {
    kap.append(istasyonSmsSatiri(d));
  }
  const temizleSatir = el("div", "dugmeler");
  const temizleBtn = dugme("Bekleyen numaraları hemen temizle", "", bekleyenleriTemizle);
  temizleBtn.id = "sms-temizle";
  temizleSatir.append(temizleBtn);
  kap.append(temizleSatir, sablonKutusu(d), son20Kutusu(d));
}

/**
 * YD3: istasyon SMS'leri (her biri ayrı, varsayılan kapalı). Genel "Otomatik SMS" kapalıyken hiçbiri gitmez.
 * Sıkım bitti SMS'i bugünkü gibi genel ayara bağlıdır; istasyon akışı açıkken metni "Yağınız hazır, ofise geçebilirsiniz".
 */
function istasyonSmsSatiri(d) {
  const kap = el("div", "panel-sms-bolum");
  kap.append(el("h3", "panel-sms-alt-baslik", "İstasyon SMS'leri (her biri sıra başına en çok bir kez)"));
  const satir = el("div", "dugmeler");
  const kayit = Boolean(d.kayit_acik);
  const isleme = Boolean(d.isleme_acik);
  const k = dugme(kayit ? "Sıra alındı SMS'i: açık (kapat)" : "Sıra alındı SMS'i: kapalı (aç)", kayit ? "" : "ana", () => {
    smsAyarYaz({ sms_kayit_acik: kayit ? 0 : 1 }, kayit ? "Sıra alındı SMS'i kapatıldı." : "Sıra alındı SMS'i açıldı.");
  });
  k.setAttribute("aria-pressed", kayit ? "true" : "false");
  const i = dugme(isleme ? "İşleme başladı SMS'i: açık (kapat)" : "İşleme başladı SMS'i: kapalı (aç)", isleme ? "" : "ana", () => {
    smsAyarYaz({ sms_isleme_acik: isleme ? 0 : 1 }, isleme ? "İşleme başladı SMS'i kapatıldı." : "İşleme başladı SMS'i açıldı.");
  });
  i.setAttribute("aria-pressed", isleme ? "true" : "false");
  satir.append(k, i);
  kap.append(satir);
  kap.append(el("p", "not", "Sıra alındı: kayıtta. İşleme başladı: mal havuza okutulunca (ya da Başlat'a basılınca). Yağ hazır: dolumda yağ onaylanınca."));
  return kap;
}

/** panel.js Ayarlar sayfasına SMS ayar kartını ekler (bir kez). */
export function smsAyarKabi() {
  const kap = el("section", "kart panel-sms-ayar");
  kap.id = "sms-ayar-kart";
  kap.setAttribute("aria-labelledby", "sms-ayar-baslik");
  s.ayarKap = kap;
  if (typeof window !== "undefined") {
    window.addEventListener("hashchange", () => {
      if (window.location.hash === "#ayarlar" && !s.gocYok) {
        smsDurumYukle();
      }
    });
  }
  ayarKartiCiz();
  return kap;
}

/** panelBagla üzerinden yardımcıları alır: { anahtarlar, yenile, mesaj }. */
export function smsYardimi(yardim) {
  s.yardim = yardim || {};
}

/** Her /gun yüklemesinden sonra çağrılır. */
export function smsVerisi(veri, anahtarDurumu) {
  s.veri = veri || null;
  s.anahtarDurumu = anahtarDurumu || null;
  if (kantarCihaziMi(veri)) {
    return;
  }
  izinKutusunuGuncelle();
  const ayarAcik = typeof window !== "undefined" && window.location.hash === "#ayarlar";
  if (s.ayarKap && !s.gocYok && (!s.durum || ayarAcik)) {
    smsDurumYukle();
  } else {
    ayarKartiCiz();
  }
  kopruCalistir();
}
