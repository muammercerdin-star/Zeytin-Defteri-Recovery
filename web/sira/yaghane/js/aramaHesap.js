// YD19.5 (1) — üst arama kutusunun sonuç listesi: saf hesaplar (DOM yok; testler doğrudan sınar).
// Kaynak eldeki /api/yaghane/gun listesidir (bugün ve teslim bekleyenler); yeni sunucu isteği yoktur. Arama metni
// yalnız bu bilgisayarda kullanılır: adrese, günlüğe ya da sunucuya yazılmaz. Eşleşme kuralı ortak.js aramaEslesir.
import { aramaEslesir, kg } from "./ortak.js";
import { gelisTakvimTarihi } from "./ozet.js";
import { ARAMA_SAYFALARI } from "./panel-menu.js";

/** Listede en çok kaç satır görünür; fazlası "N sonuç daha, biraz daha yaz" olur. */
export const ARAMA_EN_COK = 8;

/** Durum anahtarı → ekranda yazan ad. */
export const ARAMA_DURUM_ADLARI = {
  teslim: "Teslim bekliyor",
  isleniyor: "İşleniyor",
  sirada: "Sırada",
  yagsiz: "Yağ yazılmadı",
  teslimEdildi: "Teslim edildi",
  iptal: "İptal",
};

/** Sıralama: teslim bekleyen, işleniyor, sırada, yağ yazılmadı, teslim edildi, iptal. */
export const ARAMA_DURUM_SIRASI = ["teslim", "isleniyor", "sirada", "yagsiz", "teslimEdildi", "iptal"];

/** Hiç sonuç yokken yazan metin. */
export const ARAMA_SONUC_YOK = "Bu aramaya uyan kayıt yok (bugün ve teslim bekleyenler)";

/** Satırın arama listesindeki durumu (bilinmeyen durum null: listeye girmez). */
export function aramaDurumu(s) {
  if (!s) {
    return null;
  }
  if (s.durum === "sirada") {
    return "sirada";
  }
  if (s.durum === "isleniyor") {
    return "isleniyor";
  }
  if (s.durum === "iptal") {
    return "iptal";
  }
  if (s.durum !== "bitti") {
    return null;
  }
  if (s.teslim) {
    return "teslimEdildi";
  }
  const yag = Number(s.yag_kg);
  return Number.isFinite(yag) && yag > 0 ? "teslim" : "yagsiz";
}

/** Durumun satırı hangi sayfalarda görünür (o sayfadayken liste süzülür, sonuç orada görünür). */
export function aramaGorunduguSayfalar(durum) {
  if (durum === "sirada" || durum === "isleniyor") {
    return ["sira"];
  }
  if (durum === "teslim" || durum === "yagsiz") {
    return ["teslim", "bitenler"];
  }
  if (durum === "teslimEdildi" || durum === "iptal") {
    return ["bitenler"];
  }
  return [];
}

function sayi(x) {
  const n = Number(x);
  return Number.isFinite(n) ? n : 0;
}

/** Aynı durum içinde: sırada ve işleniyor sıra numarasına göre (önce gelen üstte), bitenler en yeni üstte. */
function gurupIciKarsilastir(durum, a, b) {
  if (durum === "sirada" || durum === "isleniyor") {
    return sayi(a.sira_no) - sayi(b.sira_no) || sayi(a.gelis) - sayi(b.gelis);
  }
  const zamanA = sayi(a.bitis) || sayi(a.gelis);
  const zamanB = sayi(b.bitis) || sayi(b.gelis);
  return zamanB - zamanA || sayi(b.sira_no) - sayi(a.sira_no);
}

/**
 * Arama sonuçları. adOf(s) → çözülmüş ad ya da "" (eşleşme için), plakaOf(s) → plaka ya da "".
 * Dönen: { satirlar: [{ s, durum, durumAd }], fazla (listeye sığmayan), toplam }.
 */
export function aramaSonuclari(sira, adOf, metin, plakaOf, enCok = ARAMA_EN_COK) {
  const q = String(metin || "").trim();
  if (!q || !Array.isArray(sira)) {
    return { satirlar: [], fazla: 0, toplam: 0 };
  }
  const bulunan = [];
  for (const s of sira) {
    const durum = aramaDurumu(s);
    if (!durum) {
      continue;
    }
    const ad = adOf ? adOf(s) : "";
    const plaka = plakaOf ? plakaOf(s) : "";
    if (aramaEslesir(s, ad, q, plaka)) {
      bulunan.push({ s, durum, durumAd: ARAMA_DURUM_ADLARI[durum] });
    }
  }
  bulunan.sort((a, b) => {
    const fark = ARAMA_DURUM_SIRASI.indexOf(a.durum) - ARAMA_DURUM_SIRASI.indexOf(b.durum);
    return fark || gurupIciKarsilastir(a.durum, a.s, b.s);
  });
  const sinir = Math.max(1, Math.floor(sayi(enCok)) || ARAMA_EN_COK);
  return { satirlar: bulunan.slice(0, sinir), fazla: Math.max(0, bulunan.length - sinir), toplam: bulunan.length };
}

/** "3 sonuç daha, biraz daha yaz" ya da "". */
export function aramaFazlaMetni(fazla) {
  const k = Math.max(0, Math.floor(sayi(fazla)));
  return k > 0 ? k + " sonuç daha, biraz daha yaz" : "";
}

/**
 * Satırın tek düğmesi. erisim: { sayfalar: gidilebilen menü sayfaları (dizi), teslimEkrani: kasa açık ve yeni görünüm,
 * destek değil }. Gidilemeyen sayfa için düğme verilmez; teslim sayfası yoksa Bitenler'e düşülür.
 * Dönen: { ad, sayfa, href, goster } ya da null. goster: aramayı koruyarak sayfayı açar (işlem yapmaz).
 */
export function aramaDugmesi(durum, s, erisim) {
  const sayfalar = erisim && Array.isArray(erisim.sayfalar) ? erisim.sayfalar : [];
  const gidilir = (sayfa) => sayfalar.includes(sayfa);
  const goster = (ad, sayfa) => (gidilir(sayfa) ? { ad, sayfa, href: "#" + sayfa, goster: true } : null);
  const bitenler = () => goster("Bitenler'de göster", "bitenler");
  if (durum === "sirada" || durum === "isleniyor") {
    return goster("Canlı sırada göster", "sira");
  }
  if (durum === "yagsiz") {
    return goster("Teslim sayfasında göster", "teslim") || bitenler();
  }
  if (durum === "teslim") {
    if (erisim && erisim.teslimEkrani && s && s.id !== undefined && s.id !== null) {
      return { ad: "Teslim et →", sayfa: "teslim-et", href: "#teslim/" + Number(s.id), goster: false };
    }
    return goster("Teslim sayfasında göster", "teslim") || bitenler();
  }
  if (durum === "teslimEdildi" || durum === "iptal") {
    return bitenler();
  }
  return null;
}

/**
 * Liste açılsın mı. Kilitli kantar cihazında (destek oturumu dışında) hiç açılmaz; metin boşsa kapalı. Canlı sıra,
 * Teslim ve Bitenler sayfasında tablo zaten süzülür: liste yalnız sonuçlardan biri başka sayfadaysa açılır.
 * Öteki sayfalarda sonuç olmasa da açılır ("Bu aramaya uyan kayıt yok …").
 */
export function aramaListesiAcilirMi(metin, sayfa, sonuc, kantarKilitli, destek = false) {
  if (kantarKilitli && !destek) {
    return false;
  }
  if (!String(metin || "").trim()) {
    return false;
  }
  if (!ARAMA_SAYFALARI.includes(sayfa)) {
    return true;
  }
  const satirlar = sonuc && Array.isArray(sonuc.satirlar) ? sonuc.satirlar : [];
  return satirlar.some((x) => !aramaGorunduguSayfalar(x.durum).includes(sayfa));
}

/** Satırın kimlik yazısı: "#12 · 4821" (sıra no yoksa "–"). Ad ayrı yazılır. */
export function aramaSatirKimligi(s) {
  return "#" + (s && s.sira_no ? s.sira_no : "–") + " · " + (s && s.kod ? s.kod : "–");
}

/** YD19.6: aynı sıra numaralı işler ayrılsın: "geliş 20.12 · 7.000 kg"; bugün gelen işte yalnız kilo. */
export function aramaSatirEki(s, veri) {
  if (!s) {
    return "";
  }
  const parca = [];
  if (s.gun && veri && veri.gun && s.gun !== veri.gun) {
    const t = gelisTakvimTarihi(s);
    if (t) {
      parca.push("geliş " + t);
    }
  }
  if (sayi(s.kg) > 0) {
    parca.push(kg(s.kg));
  }
  return parca.join(" · ");
}

/** Ok tuşuyla seçili satır: -1 (seçim yok) ile n−1 arasında döner. */
export function aramaSecimKaydir(aktif, adet, yon) {
  const n = Math.max(0, Math.floor(sayi(adet)));
  if (!n) {
    return -1;
  }
  const a = Number.isInteger(aktif) ? aktif : -1;
  if (yon > 0) {
    return a + 1 >= n ? 0 : a + 1;
  }
  return a - 1 < 0 ? n - 1 : a - 1;
}
