// YD9-C — "Uzaktan destek erişimi" kartı (Ayarlar, ayar formunun altında) ve "Destek işlemleri" listesi.
// - Kart yalnız göç (goc-destek.sql) varken görünür: patron açıp kapatır; ofis yalnız izin açıkken salt okunur görür.
//   Varsayılan izin KAPALIDIR; kapalıyken ofis ekranı bugünkü gibidir.
// - Patron, destek oturumlarının açılış, kapanış ve yaptığı işlemleri listede görür (isim, telefon, tutar yok).
// - Destek oturumunun kendisi bu kartı görmez ve izni değiştiremez (sunucu 403).
import { api, el } from "./ortak.js";
import { bitisSaati, destekModu } from "./destekGorunum.js";
import { islemSatiri } from "./destekEkrani.js";

export const LISTE_ARALIK_MS = 60 * 1000;

const ISLEM_ADI = {
  ayar: "Ayar değiştirildi",
  baslat: "Sıkım başlatıldı",
  bitti: "Bitti işaretlendi",
  tasi: "Sıra taşındı",
  geri: "Geri alındı",
  durakla: "Duraklatma değiştirildi",
  sms_ayar: "SMS ayarı değiştirildi",
};

const d = { veri: null, yenile: null, mesaj: "", liste: null, listeZaman: 0, okuma: "" };

/** Kart görünür mü: göç var, destek oturumu değil; patron ya da izin açık. Saf. */
export function destekKartiGorunur(veri, destek) {
  if (!veri || veri.destek_izni === undefined || destek) {
    return false;
  }
  const patron = Boolean(veri.yetki && veri.yetki.ben_patron === true);
  return patron || Number(veri.destek_izni) === 1;
}

/** Listedeki bir satırın metni ("14:20 · Sıkım başlatıldı · sıra 5"). Saf. */
export function islemMetni(x) {
  let metin = "İşlem";
  if (x.kod === "DESTEK_ACILDI") {
    metin = "Destek oturumu açıldı";
  } else if (x.kod === "DESTEK_KAPANDI") {
    metin = "Destek oturumu kapandı";
  } else if (x.islem && ISLEM_ADI[x.islem]) {
    metin = ISLEM_ADI[x.islem];
    // YD9.1: birden çok alan değiştiyse sayısı ("Ayar değiştirildi (2 alan)").
    if ((x.islem === "ayar" || x.islem === "sms_ayar") && Number(x.yeni) >= 2) {
      metin += " (" + Number(x.yeni) + " alan)";
    }
  } else if (x.islem && /^(ayar|sms_ayar)_[a-z_]+$/.test(x.islem)) {
    // YD9.1: tek sayısal alan → önce → sonra (destek ekranıyla aynı metin).
    metin = islemSatiri(x);
  }
  if (x.sira_no) {
    metin += " · sıra " + x.sira_no;
  }
  return bitisSaati(x.zaman) + " · " + metin;
}

async function kaydet(deger) {
  const r = await api("/api/yaghane/ayar", "PUT", { destek_izni: deger }).catch(() => null);
  if (!r || r.status !== 200) {
    d.mesaj = (r && r.body && r.body.mesaj) || "İnternet yok; uzaktan destek izni değişmedi.";
    kartCiz();
    return;
  }
  d.mesaj = deger === 1 ? "Uzaktan destek erişimi açıldı." : "Uzaktan destek erişimi kapatıldı; açık destek oturumu sonlandı.";
  d.listeZaman = 0;
  if (d.yenile) {
    await d.yenile();
  }
}

async function listeYukle() {
  const simdi = Date.now();
  if (simdi - d.listeZaman < LISTE_ARALIK_MS) {
    return;
  }
  d.listeZaman = simdi;
  const r = await api("/api/yaghane/destek-islemleri").catch(() => null);
  d.liste = r && r.status === 200 && r.body ? r.body : null;
  d.okuma = d.liste ? "tamam" : "hata";
  kartCiz();
}

function kartIcerigi(kart, veri, patron) {
  kart.textContent = "";
  const h = el("h2", null, "Uzaktan destek erişimi");
  h.id = "destek-izni-baslik";
  kart.append(h);
  kart.append(el("p", "not", "Açıkken sistemi kuran destek görevlisi fabrikaya gelmeden 2 saatlik bir destek oturumu açabilir: ayarları ve sırayı düzeltebilir, duraklatmayı kaldırabilir, SMS'i durdurabilir. Müşteri isimlerini göremez; kayıt, iptal, teslim, kasa/cari, kullanıcı ve anahtar işlemlerini yapamaz. Yaptığı her işlem aşağıda listelenir."));
  const acik = Number(veri.destek_izni) === 1;
  kart.append(el("p", "yetki-durum", acik ? "Durum: açık" : "Durum: kapalı (varsayılan)"));
  if (patron) {
    const b = el("button", acik ? "" : "ana", acik ? "Erişimi kapat" : "Erişimi aç");
    b.type = "button";
    b.id = "destek-izni-dugme";
    b.addEventListener("click", () => kaydet(acik ? 0 : 1));
    const dg = el("div", "dugmeler");
    dg.append(b);
    kart.append(dg);
  } else {
    kart.append(el("p", "not", "Bu ayarı yalnız patron değiştirebilir."));
  }
  if (d.mesaj) {
    const bilgi = el("p", "not", d.mesaj);
    bilgi.setAttribute("role", "status");
    kart.append(bilgi);
  }
  if (!patron) {
    return;
  }
  kart.append(el("h3", null, "Destek işlemleri"));
  const liste = d.liste && Array.isArray(d.liste.islemler) ? d.liste.islemler : [];
  if (d.liste && d.liste.acik_bitis) {
    kart.append(el("p", "uyari", "Şu an açık bir destek oturumu var · bitiş " + bitisSaati(d.liste.acik_bitis)));
  }
  if (!liste.length) {
    const bos = d.okuma === "tamam" ? "Henüz destek işlemi yok." : d.okuma === "hata" ? "Destek işlemleri okunamadı." : "Yükleniyor…";
    kart.append(el("p", "not", bos));
    return;
  }
  const ul = el("ul", "destek-islemleri");
  for (const x of liste.slice(0, 30)) {
    ul.append(el("li", null, islemMetni(x)));
  }
  kart.append(ul);
}

function kartCiz() {
  const form = document.getElementById("ayar-form");
  if (!form) {
    return;
  }
  let kart = document.getElementById("destek-izni-kart");
  if (!destekKartiGorunur(d.veri, destekModu())) {
    if (kart) {
      kart.remove();
    }
    return;
  }
  if (!kart) {
    kart = el("section", "kart destek-izni-kart");
    kart.id = "destek-izni-kart";
    kart.setAttribute("aria-labelledby", "destek-izni-baslik");
    const yetkiKarti = document.getElementById("yetki-kart");
    (yetkiKarti || form).after(kart);
  }
  const patron = Boolean(d.veri.yetki && d.veri.yetki.ben_patron === true);
  kartIcerigi(kart, d.veri, patron);
}

/** ofis.js her /gun yüklemesinden sonra çağırır. */
export function destekIzniCiz(veri, yenile) {
  try {
    d.veri = veri || null;
    d.yenile = yenile || null;
    kartCiz();
    if (destekKartiGorunur(d.veri, destekModu()) && d.veri.yetki && d.veri.yetki.ben_patron === true) {
      listeYukle();
    }
  } catch (e) {
    document.documentElement.dataset.destekIzniHata = String((e && e.name) || "Hata");
  }
}
