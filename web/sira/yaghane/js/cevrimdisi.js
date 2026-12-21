// YD19 (Ç1) — Çevrimdışı açılış: son görülen /gun verisinin cihazda saklanması ve geçerlilik süreleri.
// - Saklanan gövde sunucunun gönderdiğinin aynısıdır (isimler, plakalar zaten şifreli; telefon yoktur). Sunucuya bir şey gitmez.
// - Destek oturumunun verisi (destek: true) asla saklanmaz; destek alanları kayıttan önce silinir.
// - Liste (sıra, kabul, bekleyenler) 24 saat gösterilir: sunucudaki şifreli ad ömrüyle aynı. 24 saatten eski kayıtta
//   yalnız kişisel verisiz ayarlar (fabrika kısa adı, anahtar izi, modül ayarları) kalır; 7 günden eskisi silinir.
// - Anahtar izi gizli değildir (parmak izi). Çevrimdışı açılışta saklı anahtardan türetilen iz bununla karşılaştırılır.
// - "zs_" önekli olduğu için çıkışta (cikisYap) ve cihaz iptalinde silinir.

export const SON_GUN_ANAHTARI = "zs_cevrimdisi_gun";
export const LISTE_OMRU_MS = 24 * 60 * 60 * 1000;
export const AYAR_OMRU_MS = 7 * 24 * 60 * 60 * 1000;
/** Cihaz saati geri alınmışsa küçük kaymalar kabul edilir; daha ilerideki kayıt güvenilmez sayılır. */
export const SAAT_KAYMA_PAYI_MS = 10 * 60 * 1000;
/** Aynı veriyi her 15 sn'de yeniden yazmamak için en kısa yazma aralığı (değişen veri hemen yazılır). */
export const YAZMA_ARALIGI_MS = 60 * 1000;

const DESTEK_ALANLARI = ["destek", "destek_bitis", "destek_ekrani", "bekleyen_davetler", "destek_talepleri"];
// 24 saatten eski kayıtta kalan alanlar: kişisel veri ya da kayıt taşımaz.
const AYAR_ALANLARI = ["yaghane", "ben", "cihaz", "ayar", "yetki", "gun", "web_surum"];

const son = { zaman: 0, imza: "" };

function sayiMi(x) {
  return typeof x === "number" && Number.isFinite(x);
}

/** Saklanacak gövde: destek oturumu ise null; değilse destek alanları çıkarılmış kopya. */
export function saklanacakGovde(govde) {
  if (!govde || typeof govde !== "object" || Array.isArray(govde) || govde.destek === true) {
    return null;
  }
  if (!govde.yaghane || !govde.yaghane.kisa_ad || !govde.ayar) {
    return null;
  }
  const kopya = { ...govde };
  for (const a of DESTEK_ALANLARI) {
    delete kopya[a];
  }
  delete kopya.cevrimdisi;
  return kopya;
}

/**
 * Başarılı /gun cevabını cihaza yazar. Dönen: true (yazıldı) | false (yazılmadı: destek, depo dolu, kısa aralık).
 * zorla verilmezse aynı gövde 60 sn içinde yeniden yazılmaz.
 */
export function sonGunKaydet(d, govde, simdi = Date.now(), zorla = false) {
  const temiz = saklanacakGovde(govde);
  if (!temiz || !d || typeof d.setItem !== "function") {
    return false;
  }
  const metin = JSON.stringify(temiz);
  const imza = metin.length + ":" + String(temiz.ayar.anahtar_izi || "") + ":" + String(temiz.gun || "");
  if (!zorla && imza === son.imza && Number(simdi) - son.zaman < YAZMA_ARALIGI_MS) {
    return false;
  }
  try {
    d.setItem(SON_GUN_ANAHTARI, JSON.stringify({ v: 1, zaman: Number(simdi), govde: temiz }));
  } catch {
    return false;
  }
  son.zaman = Number(simdi);
  son.imza = imza;
  return true;
}

/** Saklı kaydı siler (çıkış, anahtar kaldırma, testler). */
export function sonGunSil(d) {
  son.zaman = 0;
  son.imza = "";
  if (d && typeof d.removeItem === "function") {
    try {
      d.removeItem(SON_GUN_ANAHTARI);
    } catch {
      // depo kapalı
    }
  }
}

/**
 * Saklı /gun verisini geçerlilik kurallarıyla okur. Dönen null ya da
 * { govde, zaman, yas, listeEski } — govde.cevrimdisi = { zaman, liste_eski } işaretlidir.
 * 7 günden eski ya da cihaz saatinin çok ilerisinde görünen kayıt silinir ve null döner.
 */
export function sonGunOku(d, simdi = Date.now()) {
  if (!d || typeof d.getItem !== "function") {
    return null;
  }
  let ham = null;
  try {
    ham = d.getItem(SON_GUN_ANAHTARI);
  } catch {
    return null;
  }
  if (!ham) {
    return null;
  }
  let kayit = null;
  try {
    kayit = JSON.parse(ham);
  } catch {
    kayit = null;
  }
  const govde = kayit && kayit.v === 1 ? saklanacakGovde(kayit.govde) : null;
  if (!govde || !sayiMi(kayit.zaman)) {
    sonGunSil(d);
    return null;
  }
  const yas = Number(simdi) - kayit.zaman;
  if (yas > AYAR_OMRU_MS || yas < -SAAT_KAYMA_PAYI_MS) {
    sonGunSil(d);
    return null;
  }
  const listeEski = yas > LISTE_OMRU_MS;
  let gosterilen = govde;
  if (listeEski) {
    gosterilen = {};
    for (const a of AYAR_ALANLARI) {
      if (govde[a] !== undefined) {
        gosterilen[a] = govde[a];
      }
    }
    gosterilen.sira = [];
  }
  gosterilen.cevrimdisi = { zaman: kayit.zaman, liste_eski: listeEski };
  return { govde: gosterilen, zaman: kayit.zaman, yas: Math.max(0, yas), listeEski };
}

/** Gövde cihazdaki saklı veriden mi geliyor (çevrimdışı açılış). */
export function cevrimdisiGovdeMi(govde) {
  return Boolean(govde && typeof govde === "object" && govde.cevrimdisi && sayiMi(govde.cevrimdisi.zaman));
}

/**
 * Saklı kayıt bu cihazın fabrikasına mı ait: cihazın kayıtlı kısa adı varsa eşleşmeli (başka fabrikanın verisi açılmaz).
 */
export function sonGunBuCihazinMi(sonuc, kayitliKisaAd) {
  if (!sonuc || !sonuc.govde || !sonuc.govde.yaghane) {
    return false;
  }
  if (!kayitliKisaAd) {
    return true;
  }
  return String(sonuc.govde.yaghane.kisa_ad) === String(kayitliKisaAd);
}

function saatYaz(ms) {
  return new Date(Number(ms)).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });
}

/** "Son veri 08:12" (24 saatten eskiyse "Son veri 21 Ara 08:12 · liste gösterilmiyor"). */
export function sonVeriMetni(zaman, simdi = Date.now()) {
  if (!sayiMi(Number(zaman)) || Number(zaman) <= 0) {
    return "";
  }
  const yas = Number(simdi) - Number(zaman);
  if (yas > LISTE_OMRU_MS) {
    const gun = new Date(Number(zaman)).toLocaleDateString("tr-TR", { day: "numeric", month: "short", timeZone: "Europe/Istanbul" });
    return "Son veri " + gun + " " + saatYaz(zaman) + " · liste 24 saati geçtiği için gösterilmiyor";
  }
  return "Son veri " + saatYaz(zaman);
}

/** Testler için iç durum sıfırlama. */
export function cevrimdisiSifirla() {
  son.zaman = 0;
  son.imza = "";
}
