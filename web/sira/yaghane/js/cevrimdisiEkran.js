// YD19 (Ç4) — Kâtip ekranı: çevrimdışı tek satır, bekleyen kayıtlar, yerleşme bilgileri ve "Çakışan kayıtlar".
// - Üst satır: "Çevrimdışı · son veri 08:12 · 3 kayıt bekliyor" (internet varken yalnız bekleyen ya da çakışan varsa).
// - Çakışan kayıt: Yeniden gönder (48 saati geçen için "Onayla ve gönder", B-106), kapanmış güne düşen para için
//   "Bugünün kasasına yaz" (V-204), Düzelt (ilgili ekrana götürür), Sil (iki dokunuş). Hiçbiri sessizce düşmez.
// - T6: internet isteyen sayfalarda tek satır B-104 notu.
// Kuyruk metinleri yalnız özet ("Tahsilat · üretici no 12"); isim, telefon, plaka, tutar gösterilmez ve saklanmaz.
import { SUNUCU_HATA_ESLEME } from "./hataKodlari.js";
import { cihazKuyrugu } from "./cevrimdisiKuyruk.js";
import { BAYAT_NEDEN } from "./tazelik.js";

/** T6: çevrimdışında hiç yapılamayan işler (sayfa → tek satır mesaj). Kod hep B-104. */
export const CEVRIMDISI_YAPILAMAZ = {
  gunsonu: "Gün sonu kapanışı ve kasa sayımı internet varken yapılır.",
  rapor: "Raporlar internet varken hazırlanır.",
  kayitlar: "Kayıtlar internet varken açılır.",
  iz: "\"Kim ne yaptı\" internet varken açılır.",
  ayarlar: "Ayar ve tarife değişikliği internet varken yapılır.",
  anahtar: "Fabrika anahtarı internet varken değiştirilir; bekleyen kayıt varken anahtarı kaldırmayın.",
  kullanicilar: "Kullanıcı ve cihaz ekleme, silme internet varken yapılır.",
  kullanim: "Kullanım bilgisi internet varken açılır.",
  depo: "Stok hareketleri internet varken yazılır.",
  ambalaj: "Stok hareketleri internet varken yazılır.",
  pirina: "Stok hareketleri internet varken yazılır.",
  bakim: "Bakım kayıtları internet varken yazılır.",
};

/** Sayfa için B-104 satırı ("" ise sayfa çevrimdışı çalışır). */
export function cevrimdisiSayfaNotu(sayfa) {
  const m = CEVRIMDISI_YAPILAMAZ[sayfa];
  return m ? m + " (B-104)" : "";
}

function ss(zaman) {
  const t = new Date(Number(zaman));
  return String(t.getHours()).padStart(2, "0") + ":" + String(t.getMinutes()).padStart(2, "0");
}

/** YD19.1: liste bayatken satırın sonuna eklenen kısa not ("Bağlantı yok" bandı bu satır varken gizlenir). */
export const HAT_KAPALI_NOT = "Başlat/Bitti kapalı";

/**
 * Üst satır metni. cevrimdisi: saklı veriyle açık ya da son okuma bayat; sonVeri: son başarılı okuma saati.
 * hatKapali: liste bayat, Başlat / Bitti kapalı (YD17 tazelik kuralı).
 * İnternet varken ve kuyruk/çakışan boşken "" (satır gizlenir: internet varken ekran değişmez).
 */
export function ustSatirMetni({ cevrimdisi, sonVeri, bekleyen, cakisan, hatKapali = false }) {
  const parca = [];
  if (cevrimdisi) {
    parca.push("Çevrimdışı");
    if (sonVeri) {
      parca.push("son veri " + ss(sonVeri));
    }
  } else if (bekleyen > 0 || cakisan > 0) {
    parca.push("Çevrimiçi");
  } else {
    return "";
  }
  parca.push(bekleyen + " kayıt bekliyor");
  if (cakisan > 0) {
    parca.push(cakisan + " çakışan kayıt");
  }
  if (cevrimdisi && hatKapali) {
    parca.push(HAT_KAPALI_NOT);
  }
  return parca.join(" · ");
}

/** Çakışan kaydın arıza kodu (katalogdan; yoksa null). */
export function cakisanKodu(c) {
  if (!c || !c.hata) {
    return c && c.status === 0 ? "V-1xx" : null;
  }
  return SUNUCU_HATA_ESLEME[c.hata] || null;
}

/**
 * Çakışan kayıt için düğmeler (sıra önemli). Dönen: [{eylem, etiket}]. eylem: "gonder" | "onayla" | "bugune" |
 * "duzelt" | "sil".
 */
export function cakisanEylemleri(c) {
  const l = [];
  const hata = c && c.hata;
  if (hata === "CEVRIMDISI_ESKI") {
    l.push({ eylem: "onayla", etiket: "Onayla ve gönder" });
  } else if (hata === "GUN_KAPANDI") {
    l.push({ eylem: "bugune", etiket: "Bugünün kasasına yaz" });
  } else {
    l.push({ eylem: "gonder", etiket: "Yeniden gönder" });
  }
  if (duzeltAdresi(c)) {
    l.push({ eylem: "duzelt", etiket: "Düzelt" });
  }
  l.push({ eylem: "sil", etiket: "Sil" });
  return l;
}

/** Düzelt: kaydın ilgili ekranı (adres). Yoksa null. */
export function duzeltAdresi(c) {
  const is = c && c.islem;
  if (!is) {
    return null;
  }
  if (is.tur === "teslim" && is.id) {
    return "#teslim/" + is.id;
  }
  if (is.tur === "para" && /\/cari$/.test(String(is.yol)) && is.govde && is.govde.uretici_id) {
    return "#uretici/" + is.govde.uretici_id;
  }
  if (is.tur === "para" && /\/kasa$/.test(String(is.yol))) {
    return "#kasa";
  }
  if (is.tur === "yeni") {
    return "#sira";
  }
  return null;
}

/** Bekleyen kaydın satır metni: "08:12 · Tahsilat · üretici no 12 · G-K7-3 · eski anahtar". */
export function bekleyenSatirMetni(is, sunucuIzi) {
  const p = [ss(is.zaman || Date.now()), is.ozet || "Kayıt"];
  if (is.gecici) {
    p.push(is.gecici);
  }
  if (is.iz && sunucuIzi && is.iz !== sunucuIzi) {
    p.push("eski anahtarla yazıldı (A-102)");
  }
  return p.join(" · ");
}

// ---------------------------------------------------------------- DOM

const ek = { d: null, yardim: {}, acik: false, silOnay: null, silZaman: null, gorunur: false };

/** YD19.1: çevrimdışı satırı şu an görünüyor mu (son güncellemeye göre). "Bağlantı yok" bandı buna bakar. */
export function cevrimdisiSatirGorunur() {
  return ek.gorunur;
}

function el(tag, sinif, metin) {
  const e = document.createElement(tag);
  if (sinif) {
    e.className = sinif;
  }
  if (metin !== undefined && metin !== null) {
    e.textContent = metin;
  }
  return e;
}

/**
 * Bandı kurar (bir kez). yardim: {durum() → {cevrimdisi, sonVeri, sunucuIzi, saha, hatKapali}, gonder() (kuyruğu şimdi gönder),
 * yenile() (yerel yeniden çizim), mesaj(metin, tur, ek), gorunurlukDegisti(gorunur) (YD19.1: "Bağlantı yok" bandı için)}. Bant #baglanti-bant'ın arkasına konur.
 */
export function cevrimdisiEkranKur(d, yardim) {
  ek.d = d;
  ek.yardim = yardim || {};
  if (typeof document === "undefined" || document.getElementById("cevrimdisi-bant")) {
    return;
  }
  const bant = el("div", "cevrimdisi-bant gizli");
  bant.id = "cevrimdisi-bant";
  bant.setAttribute("role", "status");
  const satir = el("button", "cevrimdisi-satir");
  satir.type = "button";
  satir.id = "cevrimdisi-satir";
  satir.setAttribute("aria-expanded", "false");
  satir.setAttribute("aria-controls", "cevrimdisi-ayrinti");
  satir.addEventListener("click", () => {
    ek.acik = !ek.acik;
    cevrimdisiEkranGuncelle();
  });
  const ayrinti = el("div", "cevrimdisi-ayrinti gizli");
  ayrinti.id = "cevrimdisi-ayrinti";
  bant.append(satir, ayrinti);
  // YD19: kuyruğa kayıt eklenince ya da başka sekmede değişince satır hemen güncellenir.
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("zs-kuyruk-degisti", () => cevrimdisiEkranGuncelle());
    window.addEventListener("storage", () => cevrimdisiEkranGuncelle());
  }
  const once = document.getElementById("baglanti-bant") || document.getElementById("durakla-bant");
  if (once && once.parentNode) {
    once.after(bant);
  } else if (document.body) {
    document.body.prepend(bant);
  }
}

/** Satırı ve (açıksa) ayrıntıyı yeniden yazar. */
export function cevrimdisiEkranGuncelle() {
  if (typeof document === "undefined" || !ek.d) {
    return;
  }
  const bant = document.getElementById("cevrimdisi-bant");
  if (!bant) {
    return;
  }
  const dur = ek.yardim.durum ? ek.yardim.durum() : {};
  const k = cihazKuyrugu(ek.d);
  const bekleyen = k.liste();
  const cakisan = k.cakisanlar();
  const metin = dur.saha ? "" : ustSatirMetni({ cevrimdisi: Boolean(dur.cevrimdisi), sonVeri: dur.sonVeri, bekleyen: bekleyen.length, cakisan: cakisan.length, hatKapali: Boolean(dur.hatKapali) });
  bant.classList.toggle("gizli", !metin);
  ek.gorunur = Boolean(metin);
  if (ek.yardim.gorunurlukDegisti) {
    ek.yardim.gorunurlukDegisti(ek.gorunur);
  }
  bant.classList.toggle("cakisan-var", cakisan.length > 0);
  const satir = document.getElementById("cevrimdisi-satir");
  satir.textContent = metin + (metin ? (ek.acik ? " ▲" : " ▼") : "");
  satir.setAttribute("aria-expanded", String(ek.acik && Boolean(metin)));
  const ayrinti = document.getElementById("cevrimdisi-ayrinti");
  ayrinti.classList.toggle("gizli", !(ek.acik && metin));
  if (!(ek.acik && metin)) {
    return;
  }
  ayrinti.textContent = "";
  if (dur.cevrimdisi && dur.hatKapali) {
    ayrinti.append(el("p", "not", BAYAT_NEDEN));
  }
  // Bekleyenler
  const b = el("section", "cevrimdisi-bekleyen");
  b.append(el("h3", null, "Bekleyen kayıtlar (" + bekleyen.length + ")"));
  if (bekleyen.length) {
    const ul = el("ul");
    ul.id = "cevrimdisi-bekleyen-liste";
    for (const is of bekleyen) {
      ul.append(el("li", null, bekleyenSatirMetni(is, dur.sunucuIzi)));
    }
    b.append(ul);
    if (!dur.cevrimdisi && ek.yardim.gonder) {
      const g = el("button", "ana", "Şimdi gönder");
      g.type = "button";
      g.id = "cevrimdisi-simdi-gonder";
      g.addEventListener("click", async () => {
        g.disabled = true;
        await ek.yardim.gonder();
        cevrimdisiEkranGuncelle();
      });
      b.append(g);
    }
  } else {
    b.append(el("p", "not", "Bu cihazda gönderilmeyi bekleyen kayıt yok."));
  }
  b.append(el("p", "not", "Kayıtlar bu cihazda bekler; internet gelince kendiliğinden gider. Bekleyen kayıt varken çıkış yapmayın, anahtarı kaldırmayın."));
  ayrinti.append(b);
  // Yerleşme bilgileri (son 5)
  const bilgiler = k.bilgiler().slice(-5);
  if (bilgiler.length) {
    const s = el("section", "cevrimdisi-bilgi");
    s.append(el("h3", null, "Gerçek numaralar"));
    const ul = el("ul");
    ul.id = "cevrimdisi-bilgi-liste";
    for (const x of bilgiler) {
      ul.append(el("li", null, ss(x.zaman) + " · " + x.metin));
    }
    s.append(ul);
    ayrinti.append(s);
  }
  // Çakışanlar
  const c = el("section", "cevrimdisi-cakisan");
  c.id = "cevrimdisi-cakisan";
  c.append(el("h3", null, "Çakışan kayıtlar (" + cakisan.length + ")"));
  if (!cakisan.length) {
    c.append(el("p", "not", "Çakışan kayıt yok."));
  }
  for (const x of cakisan) {
    c.append(cakisanKarti(k, x));
  }
  ayrinti.append(c);
}

function cakisanKarti(k, x) {
  const op = x.islem && x.islem.govde ? x.islem.govde.op_id : "";
  const kart = el("div", "kart cevrimdisi-cakisan-kart");
  kart.dataset.op = op;
  const kod = cakisanKodu(x);
  kart.append(el("p", null, bekleyenSatirMetni(x.islem || {}, null)));
  kart.append(el("p", "uyari", (x.mesaj || "Sunucu kabul etmedi.") + (kod ? " (" + kod + ")" : "")));
  const dugmeler = el("div", "cevrimdisi-dugmeler");
  for (const e of cakisanEylemleri(x)) {
    const btn = el("button", e.eylem === "sil" ? "tehlike" : "ana", ek.silOnay === op && e.eylem === "sil" ? "Silmek için yeniden dokun" : e.etiket);
    btn.type = "button";
    btn.dataset.eylem = e.eylem;
    btn.addEventListener("click", () => cakisanEylem(k, x, e.eylem));
    dugmeler.append(btn);
  }
  kart.append(dugmeler);
  return kart;
}

/** Çakışan kayıt eylemi (test için dışa açık). Dönen: yapılan iş ("gonder" | "sil" | "sil-onay" | "duzelt" | null). */
export async function cakisanEylem(k, x, eylem) {
  const op = x.islem && x.islem.govde ? x.islem.govde.op_id : null;
  if (!op) {
    return null;
  }
  const mesaj = ek.yardim.mesaj || (() => {});
  let sonuc = null;
  if (eylem === "sil") {
    if (ek.silOnay !== op) {
      ek.silOnay = op;
      sonuc = "sil-onay";
    } else {
      ek.silOnay = null;
      k.cakisanSil(op);
      mesaj("Çakışan kayıt silindi: " + (x.islem.ozet || "kayıt") + ".", "uyari");
      sonuc = "sil";
    }
  } else if (eylem === "duzelt") {
    const adres = duzeltAdresi(x);
    if (adres && typeof window !== "undefined") {
      window.location.hash = adres;
    }
    mesaj("Kaydı düzeltip yeniden yazın; düzelttikten sonra bu çakışan kaydı silin.", "bilgilendirme");
    sonuc = "duzelt";
  } else {
    ek.silOnay = null;
    k.cakisanYenidenGonder(op, { onay: eylem === "onayla", bugune: eylem === "bugune" });
    mesaj("Kayıt yeniden gönderilecek: " + (x.islem.ozet || "kayıt") + ".", "bilgilendirme");
    if (ek.yardim.yenile) {
      await ek.yardim.yenile();
    }
    if (ek.yardim.gonder) {
      await ek.yardim.gonder();
    }
    sonuc = "gonder";
  }
  cevrimdisiEkranGuncelle();
  return sonuc;
}

/** Testler için iç durumu sıfırlar. */
export function cevrimdisiEkranSifirla() {
  ek.d = null;
  ek.yardim = {};
  ek.acik = false;
  ek.silOnay = null;
  ek.gorunur = false;
}

/** Testler için: yardım ve depo bağlar (DOM kurmadan). */
export function cevrimdisiEkranBagla(d, yardim) {
  ek.d = d;
  ek.yardim = yardim || {};
}
