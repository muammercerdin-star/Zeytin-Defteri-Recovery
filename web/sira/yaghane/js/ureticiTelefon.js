// YD2 — Üretici kartında telefon (Karar A1): kart, liste maskesi ve Ayarlar kartı. Saf hesaplar telefonHesap.js'te.
// Varsayılan KAPALI (bu tarayıcının ayarı zd_uretici_tel; göç ve sunucu değişikliği yok). Kapalıyken telefon alanı,
// onay kutusu, maske, Ara/SMS ve telefonla arama yoktur; yalnız kayıtlı numara not/plaka yazımında korunur ve
// kartta numara varsa "Telefonu sil" çalışır (silme hakkı kapanmaz).
// Onay kutusu işaretsizken hiçbir istek gönderilmez. Numara ekrana yalnız maskeli yazılır; tam numara DOM'a hiç
// girmez, yalnız "Ara" / "SMS" tıklandığı an tel: / sms: adresine verilir. Veri yalnız textContent ile yazılır.
import { kayitCoz, kayitSifrele } from "./anahtar.js";
import { api, depo, dugme, el } from "./ortak.js";
import {
  PASIF_GUNLERI, PASIF_VARSAYILAN, araAdresi, pasifUreticiler, smsAdresi, telAlanlari, telAramasiAyarla, telefonMaskele,
  telefonuKoru, telGecerli, telKaydi, telSil,
} from "./telefonHesap.js";

export { telAlanlari, telefonuKoru };

export const AYAR_ANAHTARI = "zd_uretici_tel";
const ESKI_NOT = "Telefon numarası tutulmaz.";
const YENI_NOT = "Telefon yalnız çiftçinin açık onayıyla, fabrika anahtarıyla şifreli tutulur; ekranda maskelidir.";

const t = {
  ayarBolumu: null,
  ayarBaglam: null,
  pasifGun: PASIF_VARSAYILAN,
  pasifListe: null,
  silOnayi: null,
};

/** Özellik bu tarayıcıda açık mı (varsayılan kapalı). */
export function telefonOzelligiAcik() {
  if (typeof window === "undefined") {
    return false;
  }
  return depo().getItem(AYAR_ANAHTARI) === "1";
}

function ozellikYaz(acik) {
  if (acik) {
    depo().setItem(AYAR_ANAHTARI, "1");
  } else {
    depo().removeItem(AYAR_ANAHTARI);
  }
  telAramasiAyarla(acik);
}

telAramasiAyarla(telefonOzelligiAcik());

/** Kayıtlı numara var mı (geçerli tel + onay). */
function telVar(u) {
  return Boolean(telAlanlari(u).tel);
}

/** Liste / cari satırında adın altına maske: özellik kapalıysa ya da numara yoksa boş dizi. */
export function telefonMaskesi(u) {
  if (!telefonOzelligiAcik() || !u || !telVar(u)) {
    return [];
  }
  return [el("span", "uretici-tel-maske", telefonMaskele(u.tel))];
}

/**
 * PUT gövdesi (saf; testlerde de kullanılır): sunucudaki ham satırı çözer, donustur(nesne) → {nesne} | {hata} uygular
 * ve AYNI op_id ile (yeni rastgele IV) yeniden şifreler (Karar B1). iv yalnız testler içindir.
 */
export async function telefonGovdesi(anahtar, kisaAd, ham, donustur, iv) {
  const n = await kayitCoz(anahtar, kisaAd, "uretici", ham.op_id, ham.veri_sifreli);
  if (!n) {
    return { hata: "Üretici kaydı bu anahtarla okunamadı." };
  }
  const sonuc = donustur(n);
  if (sonuc.hata) {
    return { hata: sonuc.hata };
  }
  const veriSifreli = await kayitSifrele(anahtar, kisaAd, "uretici", ham.op_id, sonuc.nesne, iv);
  return { govde: { veri_sifreli: veriSifreli } };
}

/** Eşzamanlı yazımı ezmemek için güncel listeyi okur, her kimlik için gövdeyi kurar ve PUT eder. */
async function telefonlariYaz(anahtar, kisaAd, kimlikler, donustur) {
  const liste = await api("/api/yaghane/uretici").catch(() => null);
  if (!liste || liste.status !== 200) {
    return { hata: "Üretici listesi alınamadı.", yazilan: 0 };
  }
  let yazilan = 0;
  for (const id of kimlikler) {
    const ham = (liste.body.ureticiler || []).find((x) => Number(x.id) === Number(id));
    if (!ham) {
      continue;
    }
    const g = await telefonGovdesi(anahtar, kisaAd, ham, donustur);
    if (g.hata) {
      return { hata: g.hata, yazilan };
    }
    const r = await api("/api/yaghane/uretici/" + ham.id, "PUT", g.govde).catch(() => null);
    if (!r || r.status !== 200) {
      return { hata: (r && r.body && r.body.mesaj) || "İnternet yok; kaydedilmedi.", yazilan };
    }
    yazilan += 1;
  }
  return { yazilan };
}

/** YD12: kabul parça formundan açık YD2 onayıyla üretici kartına şifreli telefon kaydeder. Onaysızsa istek atmaz. */
export async function ureticiTelefonKaydet(anahtar, kisaAd, ureticiId, tel, onay) {
  if (!onay || !anahtar || !kisaAd || !ureticiId || !String(tel || "").trim()) {
    return { atlandi: true };
  }
  const simdi = Date.now();
  const denetim = telKaydi({}, tel, true, simdi);
  if (denetim.hata) {
    return { hata: denetim.hata };
  }
  return telefonlariYaz(anahtar, kisaAd, [ureticiId], (n) => telKaydi(n, tel, true, simdi));
}

/** Kartın eski "Telefon numarası tutulmaz." notunu günceller (mevcut satır kasa.js'te değişmez; yalnız ekranda). */
function notuGuncelle(sag) {
  for (const p of sag.querySelectorAll("p.not")) {
    if (p.textContent.includes(ESKI_NOT)) {
      p.textContent = p.textContent.replace(ESKI_NOT, YENI_NOT);
    }
  }
}

function durumYaz(kart, metin, tur) {
  const p = kart.querySelector(".panel-tel-durum");
  if (p) {
    p.textContent = metin;
    p.className = "panel-tel-durum " + (tur === "hata" ? "uyari" : "not");
  }
}

function adresAc(adres) {
  if (adres) {
    window.location.assign(adres);
  }
}

function silDugmeleri(kart, u, anahtar, kisaAd, yenile) {
  const d = el("div", "dugmeler");
  if (t.silOnayi !== u.id) {
    const sil = dugme("Telefonu sil", "kucuk", () => {
      t.silOnayi = u.id;
      d.replaceWith(silDugmeleri(kart, u, anahtar, kisaAd, yenile));
    });
    sil.id = "uretici-tel-sil";
    d.append(sil);
    return d;
  }
  const evet = dugme("Evet, numarayı sil", "kucuk panel-tel-tehlike", async () => {
    evet.disabled = true;
    const r = await telefonlariYaz(anahtar, kisaAd, [u.id], (n) => ({ nesne: telSil(n) }));
    t.silOnayi = null;
    if (r.hata) {
      evet.disabled = false;
      durumYaz(kart, r.hata, "hata");
      return;
    }
    await yenile();
  });
  evet.id = "uretici-tel-sil-evet";
  const vazgec = dugme("Vazgeç", "kucuk", () => {
    t.silOnayi = null;
    d.replaceWith(silDugmeleri(kart, u, anahtar, kisaAd, yenile));
  });
  d.append(el("span", "not", "Numara bu üreticinin şifreli kaydından silinir. "), evet, vazgec);
  return d;
}

function kayitFormu(kart, u, anahtar, kisaAd, yenile) {
  const form = el("form", "panel-tel-form");
  form.noValidate = true;
  const etiket = el("label", null, "Telefon (isteğe bağlı)");
  etiket.htmlFor = "uretici-tel";
  const giris = el("input");
  giris.id = "uretici-tel";
  giris.type = "tel";
  giris.autocomplete = "off";
  giris.inputMode = "tel";
  giris.maxLength = 20;
  giris.placeholder = "0532 111 22 33";
  const onayKutu = el("input");
  onayKutu.type = "checkbox";
  onayKutu.id = "uretici-tel-onay";
  const onayEtiket = el("label", "panel-tel-onay");
  onayEtiket.htmlFor = "uretici-tel-onay";
  onayEtiket.append(onayKutu, " Çiftçi telefonunun kaydedilmesini kabul etti");
  const kaydet = el("button", "kucuk", telVar(u) ? "Numarayı değiştir" : "Telefonu kaydet");
  kaydet.type = "submit";
  kaydet.id = "uretici-tel-kaydet";
  kaydet.disabled = true;
  const bilgi = el("p", "not", "Onay yoksa numara kaydedilmez ve hiçbir yere gönderilmez; günlük müşterinin numarası Yeni müşteri ekranında, yalnız bu cihazda tutulur.");
  onayKutu.addEventListener("change", () => {
    kaydet.disabled = !onayKutu.checked;
  });
  form.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    if (!onayKutu.checked) {
      durumYaz(kart, "Çiftçinin onayı işaretli değil; numara kaydedilmedi.", "hata");
      return;
    }
    const denetim = telKaydi({}, giris.value, true, Date.now());
    if (denetim.hata) {
      durumYaz(kart, denetim.hata, "hata");
      return;
    }
    kaydet.disabled = true;
    const simdi = Date.now();
    const r = await telefonlariYaz(anahtar, kisaAd, [u.id], (n) => telKaydi(n, giris.value, true, simdi));
    if (r.hata) {
      kaydet.disabled = false;
      durumYaz(kart, r.hata, "hata");
      return;
    }
    giris.value = "";
    await yenile();
  });
  form.append(etiket, giris, onayEtiket, bilgi, kaydet);
  return form;
}

/**
 * Üretici kartındaki "Telefon" bölümü. sag: kartın sağ sütunu (eski notu güncellemek için). Özellik kapalı ve numara
 * yoksa hiçbir şey eklenmez.
 */
export function ureticiTelefonKarti(u, anahtar, kisaAd, yenile, sag) {
  const acik = telefonOzelligiAcik();
  const kayitli = telVar(u);
  const bos = document.createDocumentFragment();
  if (!u || u.cozulemedi || !anahtar || (!acik && !kayitli)) {
    return bos;
  }
  if (sag) {
    notuGuncelle(sag);
  }
  const kart = el("section", "kart panel-kasa-kart panel-tel-kart");
  kart.append(el("h3", null, "Telefon"));
  if (kayitli) {
    const satir = el("div", "dugmeler");
    satir.append(el("span", "uretici-tel-maske", telefonMaskele(u.tel)));
    if (acik) {
      const ara = dugme("Ara", "kucuk", () => adresAc(araAdresi(u.tel)));
      ara.id = "uretici-tel-ara";
      const sms = dugme("SMS", "kucuk", () => adresAc(smsAdresi(u.tel)));
      sms.id = "uretici-tel-sms";
      satir.append(ara, sms);
    }
    kart.append(satir, silDugmeleri(kart, u, anahtar, kisaAd, yenile));
  }
  if (acik) {
    kart.append(kayitFormu(kart, u, anahtar, kisaAd, yenile));
  }
  kart.append(el("p", "panel-tel-durum not", ""));
  return kart;
}

function pasifBolumu(b) {
  const kutu = el("div", "panel-tel-pasif");
  kutu.append(el("h3", null, "Pasif üreticilerin telefonlarını temizle"));
  if (!b.hazir) {
    kutu.append(el("p", "not", "Kasa ve cari açık ve kayıtlar bu bilgisayarda çözülmüşken kullanılabilir."));
    return kutu;
  }
  const etiket = el("label", null, "Son kaç gündür işlemi olmayanlar");
  etiket.htmlFor = "uretici-tel-pasif-gun";
  const secim = el("select");
  secim.id = "uretici-tel-pasif-gun";
  for (const gun of PASIF_GUNLERI) {
    const s = el("option", null, gun + " gün");
    s.value = String(gun);
    s.selected = gun === t.pasifGun;
    secim.append(s);
  }
  secim.addEventListener("change", () => {
    t.pasifGun = Number(secim.value);
    t.pasifListe = null;
    ayarCiz();
  });
  const onizle = dugme("Listele", "kucuk", () => {
    t.pasifListe = pasifUreticiler(b.ureticiler(), b.hareketler(), t.pasifGun, Date.now()).map((u) => u.id);
    ayarCiz();
  });
  onizle.id = "uretici-tel-pasif-listele";
  kutu.append(etiket, secim, onizle);
  if (t.pasifListe) {
    kutu.append(pasifOnayi(b));
  }
  return kutu;
}

function pasifOnayi(b) {
  const d = el("div", "dugmeler");
  const sayi = t.pasifListe.length;
  if (!sayi) {
    d.append(el("span", "not", "Silinecek telefon yok."));
    return d;
  }
  const sil = dugme(sayi + " üreticinin telefonunu sil", "kucuk panel-tel-tehlike", async () => {
    sil.disabled = true;
    const r = await telefonlariYaz(b.anahtar, b.kisaAd, t.pasifListe, (n) => ({ nesne: telSil(n) }));
    t.pasifListe = null;
    const durum = r.hata ? r.hata + " (" + r.yazilan + " silindi)" : r.yazilan + " üreticinin telefonu silindi.";
    if (b.yenile) {
      await b.yenile();
    }
    ayarCiz();
    durumYaz(t.ayarBolumu, durum, r.hata ? "hata" : "");
  });
  sil.id = "uretici-tel-pasif-sil";
  const vazgec = dugme("Vazgeç", "kucuk", () => {
    t.pasifListe = null;
    ayarCiz();
  });
  d.append(el("span", "not", sayi + " üreticinin telefonu silinecek. "), sil, vazgec);
  return d;
}

function ayarCiz() {
  const s = t.ayarBolumu;
  const b = t.ayarBaglam;
  if (!s || !b) {
    return;
  }
  const acik = telefonOzelligiAcik();
  s.textContent = "";
  s.append(el("h2", null, "Üretici telefonu (deneme)"));
  s.append(el("p", "not", "Açınca üretici kartında isteğe bağlı telefon alanı çıkar. Numara yalnız çiftçinin açık onayıyla, fabrika anahtarıyla şifreli saklanır; ekranda maskelidir. Bu ayar yalnız bu tarayıcıyı etkiler. Kapalıyken kayıtlı numaralar silinmez; kartta \"Telefonu sil\" çalışır."));
  const anahtar = dugme(acik ? "Üretici telefonu: açık (kapat)" : "Üretici telefonu: kapalı (aç)", acik ? "" : "ana", () => {
    ozellikYaz(!acik);
    t.pasifListe = null;
    ayarCiz();
  });
  anahtar.id = "uretici-tel-anahtar";
  anahtar.setAttribute("aria-pressed", acik ? "true" : "false");
  const d = el("div", "dugmeler");
  d.append(anahtar);
  s.append(d);
  if (acik) {
    s.append(pasifBolumu(b));
  }
  s.append(el("p", "panel-tel-durum not", ""));
}

/**
 * Ayarlar'daki "Üretici telefonu" bölümü. Kalıcı tek öğe döner (kasa.js kartı yeniden çizdikçe aynı öğe eklenir;
 * seçim ve önizleme kaybolmaz). b: {anahtar, kisaAd, ureticiler(), hareketler(), hazir, yenile}.
 */
export function telefonAyarBolumu(b) {
  const oncekiHazir = Boolean(t.ayarBaglam && t.ayarBaglam.hazir);
  t.ayarBaglam = b;
  if (t.ayarBolumu && oncekiHazir !== Boolean(b && b.hazir)) {
    ayarCiz();
  }
  if (!t.ayarBolumu) {
    t.ayarBolumu = el("div", "panel-tel-ayar");
    t.ayarBolumu.id = "uretici-tel-ayar";
    ayarCiz();
  }
  return t.ayarBolumu;
}

export { telGecerli };
