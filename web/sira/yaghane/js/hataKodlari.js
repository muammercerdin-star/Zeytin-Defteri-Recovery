// YD18 (D6) — Web arıza kodu kataloğu ve Cloudflare sınır hatası tanıma.
// HATA_KODLARI, SUNUCU_HATA_ESLEME ve KATEGORI_VARSAYILAN_KOD sunucudaki
// cloud/zeytin-sira/src/hataKodlari.mjs ile birebir aynıdır (test JSON eşitliğiyle denetler).

export const KOD_DESENI = /^[BKYEAVMCSL]-[0-9]{3}$/;
export const ONEMLER = ["bilgi", "uyari", "is_durdu"];
export const COZUM_KARTLARI = ["kantar", "internet", "yazici", "ekran", "rakam", "kota", "anahtar", "diger"];
export const KESINTI_BEKLEME_MS = 5 * 60 * 1000;

export const HATA_KODLARI = [
  {
    kod: "B-101",
    ad: "internet_yok",
    mesaj: "İnternet bağlantısı yok; kayıtlarınız bu cihazda tutuluyor, bağlantı gelince gönderilecek.",
    onem: "is_durdu",
    cozum_kart: "internet",
    ajan_yetki: null,
  },
  {
    kod: "B-102",
    ad: "kuyruk_bekliyor",
    mesaj: "Bağlantı kesildiği için gönderilmeyi bekleyen kayıtlar var.",
    onem: "uyari",
    cozum_kart: "internet",
    ajan_yetki: null,
  },
  {
    kod: "B-103",
    ad: "liste_bayat",
    mesaj: "Ekran 30 saniyedir sunucudan yenilenemedi; bağlantıyı denetleyin.",
    onem: "uyari",
    cozum_kart: "internet",
    ajan_yetki: null,
  },
  {
    kod: "B-104",
    ad: "cevrimdisi_yapilamaz",
    mesaj: "Bu iş internet ister; bağlantı gelince yeniden deneyin.",
    onem: "bilgi",
    cozum_kart: "internet",
    ajan_yetki: null,
  },
  {
    kod: "B-105",
    ad: "son_veri_eski",
    mesaj: "Bu cihazdaki son veri 24 saatten eski; liste gösterilmiyor, bağlantı gelince yenilenir.",
    onem: "uyari",
    cozum_kart: "internet",
    ajan_yetki: null,
  },
  {
    kod: "B-106",
    ad: "cevrimdisi_kayit_eski",
    mesaj: "Bu kayıt 48 saatten önce internetsiz yazıldı; göndermeden önce kâtip onaylamalı.",
    onem: "uyari",
    cozum_kart: "internet",
    ajan_yetki: null,
  },
  {
    kod: "K-101",
    ad: "kantar_kapali",
    mesaj: "Kantar ya da mal kabul özelliği bu fabrikada kapalı.",
    onem: "bilgi",
    cozum_kart: "kantar",
    ajan_yetki: null,
  },
  {
    kod: "K-102",
    ad: "kantar_baglanti",
    mesaj: "Kantar bağlı değil ya da veri göndermiyor; elle giriş açık.",
    onem: "uyari",
    cozum_kart: "kantar",
    ajan_yetki: null,
  },
  {
    kod: "K-103",
    ad: "kabul_kaydedildi",
    mesaj: "Bu araç az önce başka bir ekrandan kaydedildi.",
    onem: "uyari",
    cozum_kart: "kantar",
    ajan_yetki: null,
  },
  {
    kod: "K-104",
    ad: "fark_onay_gerekli",
    mesaj: "Tank ile bidon kırılımı arasında fark var; onay gerekli.",
    onem: "uyari",
    cozum_kart: "kantar",
    ajan_yetki: null,
  },
  {
    kod: "Y-101",
    ad: "yazici_hata",
    mesaj: "Yazıcı yanıt vermiyor; kâğıt ve kabloyu denetleyin, gerekirse Fişsiz teslim et ile devam edin.",
    onem: "uyari",
    cozum_kart: "yazici",
    ajan_yetki: null,
  },
  {
    kod: "E-101",
    ad: "eski_surum",
    mesaj: "Programın yeni sürümü hazır; sayfayı yenileyin.",
    onem: "uyari",
    cozum_kart: "ekran",
    ajan_yetki: null,
  },
  {
    kod: "E-102",
    ad: "ekran_gorulmedi",
    mesaj: "TV ya da havuz/istasyon ekranından bir süredir haber alınamıyor.",
    onem: "uyari",
    cozum_kart: "ekran",
    ajan_yetki: null,
  },
  {
    kod: "E-103",
    ad: "ekran_dondu",
    mesaj: "Ekran beklenmedik bir hata verdi; sayfayı yenileyin.",
    onem: "uyari",
    cozum_kart: "ekran",
    ajan_yetki: null,
  },
  {
    kod: "A-101",
    ad: "anahtar_yok",
    mesaj: "Fabrika anahtarı henüz kurulmamış ya da bu cihazda yüklü değil.",
    onem: "uyari",
    cozum_kart: "anahtar",
    ajan_yetki: null,
  },
  {
    kod: "A-102",
    ad: "anahtar_uyusmaz",
    mesaj: "Bu cihazdaki fabrika anahtarı eski; patrondan yeniden isteyip girin.",
    onem: "is_durdu",
    cozum_kart: "anahtar",
    ajan_yetki: null,
  },
  {
    kod: "A-103",
    ad: "anahtar_izi_yok",
    mesaj: "Sayfa eski sürümde kaldığı için anahtar izi gönderilmedi; sayfayı yenileyin.",
    onem: "uyari",
    cozum_kart: "anahtar",
    ajan_yetki: null,
  },
  {
    kod: "A-104",
    ad: "anahtar_var",
    mesaj: "Fabrika anahtarı zaten oluşturulmuş.",
    onem: "bilgi",
    cozum_kart: "diger",
    ajan_yetki: null,
  },
  {
    kod: "A-105",
    ad: "fabrika_adi_gerekli",
    mesaj: "Anahtarı yenilemek için fabrika adını aynen yazmalısınız.",
    onem: "uyari",
    cozum_kart: "diger",
    ajan_yetki: null,
  },
  {
    kod: "V-101",
    ad: "gecersiz_istek",
    mesaj: "Girilen bilgiler eksik ya da biçimi geçersiz; değerleri kontrol edin.",
    onem: "uyari",
    cozum_kart: "rakam",
    ajan_yetki: null,
  },
  {
    kod: "V-102",
    ad: "kayit_yok",
    mesaj: "Aranan kayıt ya da sayfa bulunamadı.",
    onem: "uyari",
    cozum_kart: "rakam",
    ajan_yetki: null,
  },
  {
    kod: "V-103",
    ad: "kod_gecersiz",
    mesaj: "Sıra kodu 4 rakam olmalıdır.",
    onem: "uyari",
    cozum_kart: "rakam",
    ajan_yetki: null,
  },
  {
    kod: "V-104",
    ad: "cakisma",
    mesaj: "Kayıt başka bir ekrandan güncellenmiş; listeyi yenileyip kontrol edin.",
    onem: "uyari",
    cozum_kart: "ekran",
    ajan_yetki: null,
  },
  {
    kod: "V-105",
    ad: "hat_dolu",
    mesaj: "Hatta zaten işlenen müşteri var; liste yenilendi.",
    onem: "uyari",
    cozum_kart: "ekran",
    ajan_yetki: null,
  },
  {
    kod: "V-106",
    ad: "yag_yok",
    mesaj: "Teslimden önce çıkan yağ miktarını yazmalısınız.",
    onem: "uyari",
    cozum_kart: "rakam",
    ajan_yetki: null,
  },
  {
    kod: "V-107",
    ad: "geri_alma_siniri",
    mesaj: "Geri alma süresi dolmuş ya da geri alınacak işlem yok.",
    onem: "uyari",
    cozum_kart: "rakam",
    ajan_yetki: null,
  },
  {
    kod: "V-108",
    ad: "duzeltme_suresi_doldu",
    mesaj: "Bu cihazın 10 dakikalık düzeltme süresi dolmuş; düzeltmeyi ofis yapar.",
    onem: "uyari",
    cozum_kart: "diger",
    ajan_yetki: null,
  },
  {
    kod: "V-109",
    ad: "yedek_kod_kullanildi",
    mesaj: "Bu yedek kod daha önce bir kayıtta kullanıldı; kayıt zaten sırada.",
    onem: "uyari",
    cozum_kart: "rakam",
    ajan_yetki: null,
  },
  {
    kod: "V-110",
    ad: "yedek_kod_suresi_doldu",
    mesaj: "Yedek kodun 24 saatlik süresi doldu; kayıt yeni kodla gönderilmeli.",
    onem: "uyari",
    cozum_kart: "rakam",
    ajan_yetki: null,
  },
  {
    kod: "V-201",
    ad: "cari_duzeltme_gerekli",
    mesaj: "Ödemesi alınmış kaydın kilosu düzeltilirken cari fark satırı gerekir; yeni görünümde yapın.",
    onem: "uyari",
    cozum_kart: "rakam",
    ajan_yetki: null,
  },
  {
    kod: "V-202",
    ad: "kasa_kapali",
    mesaj: "Kasa ve cari modülü bu fabrikada kapalı.",
    onem: "bilgi",
    cozum_kart: "rakam",
    ajan_yetki: null,
  },
  {
    kod: "V-203",
    ad: "kasa_satir_kurali",
    mesaj: "Kasa hareketi kurala uymuyor ya da cari tahsilatından geldiği için cari kartından düzeltilmeli.",
    onem: "uyari",
    cozum_kart: "rakam",
    ajan_yetki: null,
  },
  {
    kod: "V-204",
    ad: "kapanis_cakisma",
    mesaj: "Bu gün az önce başka bir ekrandan kapatıldı ya da gelecek güne kayıt yapılamaz.",
    onem: "uyari",
    cozum_kart: "rakam",
    ajan_yetki: null,
  },
  {
    kod: "V-205",
    ad: "stok_kurali",
    mesaj: "Tank ya da emanet stoğu bu işlem için uygun değil.",
    onem: "uyari",
    cozum_kart: "rakam",
    ajan_yetki: null,
  },
  {
    kod: "V-206",
    ad: "bakim_kapali",
    mesaj: "Makine ve bakım takibi bu fabrikada kapalı.",
    onem: "bilgi",
    cozum_kart: "diger",
    ajan_yetki: null,
  },
  {
    kod: "V-301",
    ad: "ozet_tutarsiz",
    mesaj: "Özet tablosunda tutarsızlık bulundu ve otomatik düzeltildi.",
    onem: "uyari",
    cozum_kart: "rakam",
    ajan_yetki: null,
  },
  {
    kod: "M-101",
    ad: "sms_durdu",
    mesaj: "Otomatik SMS gönderimi hata ya da limit yüzünden durdurulmuş.",
    onem: "uyari",
    cozum_kart: "diger",
    ajan_yetki: null,
  },
  {
    kod: "M-102",
    ad: "sms_saglayici_yok",
    mesaj: "Otomatik SMS ya da bildirim sağlayıcısı henüz hazır değil.",
    onem: "uyari",
    cozum_kart: "diger",
    ajan_yetki: null,
  },
  {
    kod: "M-103",
    ad: "sms_kapali",
    mesaj: "Otomatik SMS ayarı kapalı ya da bu mesaj henüz tetiklenmedi.",
    onem: "bilgi",
    cozum_kart: "diger",
    ajan_yetki: null,
  },
  {
    kod: "M-104",
    ad: "sms_limit",
    mesaj: "Günlük SMS limiti doldu; gönderim durduruldu.",
    onem: "uyari",
    cozum_kart: "diger",
    ajan_yetki: null,
  },
  {
    kod: "C-101",
    ad: "oturum_yok",
    mesaj: "Oturum kapanmış; yeniden giriş yapın.",
    onem: "uyari",
    cozum_kart: "ekran",
    ajan_yetki: null,
  },
  {
    kod: "C-102",
    ad: "giris_hatali",
    mesaj: "Kullanıcı adı, şifre ya da kart geçersiz.",
    onem: "uyari",
    cozum_kart: "diger",
    ajan_yetki: null,
  },
  {
    kod: "C-103",
    ad: "yetki_yok",
    mesaj: "Bu işlem için yetkiniz yok; yalnız yetkili rol ya da patron yapabilir.",
    onem: "uyari",
    cozum_kart: "diger",
    ajan_yetki: null,
  },
  {
    kod: "C-104",
    ad: "destek_yasak",
    mesaj: "Uzaktan destek oturumu bu işlemi yapamaz ya da destek izni kapalı.",
    onem: "uyari",
    cozum_kart: "diger",
    ajan_yetki: null,
  },
  {
    kod: "C-105",
    ad: "cihaz_iptal",
    mesaj: "Bu cihazın yetkisi iptal edilmiş; patrondan yeniden eşleme isteyin.",
    onem: "is_durdu",
    cozum_kart: "diger",
    ajan_yetki: null,
  },
  {
    kod: "C-106",
    ad: "cihaz_yasak",
    mesaj: "Bu cihazın rolü bu işlemi yapmaya yetkili değil ya da kayıt başka cihaza ait.",
    onem: "uyari",
    cozum_kart: "diger",
    ajan_yetki: null,
  },
  {
    kod: "C-107",
    ad: "davet_gecersiz",
    mesaj: "Cihaz eşleşme daveti geçersiz, kullanılmış ya da süresi dolmuş.",
    onem: "uyari",
    cozum_kart: "diger",
    ajan_yetki: null,
  },
  {
    kod: "C-108",
    ad: "nobet_gerekli",
    mesaj: "Ortak cihazda işlem yapmak için önce kartınızla nöbet başlatın.",
    onem: "uyari",
    cozum_kart: "diger",
    ajan_yetki: null,
  },
  {
    kod: "C-109",
    ad: "cok_deneme",
    mesaj: "Çok fazla deneme ya da talep yapıldı; biraz bekleyip yeniden deneyin.",
    onem: "uyari",
    cozum_kart: "diger",
    ajan_yetki: null,
  },
  {
    kod: "S-101",
    ad: "sunucu_hatasi",
    mesaj: "Sunucuda beklenmeyen bir sorun oldu; birazdan tekrar deneyin.",
    onem: "is_durdu",
    cozum_kart: "diger",
    ajan_yetki: null,
  },
  {
    kod: "S-102",
    ad: "dis_servis_hatasi",
    mesaj: "Sunucu dış bildirim hizmetine ulaşamadı.",
    onem: "uyari",
    cozum_kart: "diger",
    ajan_yetki: null,
  },
  {
    kod: "S-201",
    ad: "goc_gerekli",
    mesaj: "Bu özellik için veritabanı güncellemesi henüz uygulanmadı.",
    onem: "bilgi",
    cozum_kart: "diger",
    ajan_yetki: null,
  },
  {
    kod: "S-202",
    ad: "yapilandirilmadi",
    mesaj: "Sunucu ayarı eksik; sistem yöneticisine bilgi verin.",
    onem: "is_durdu",
    cozum_kart: "diger",
    ajan_yetki: null,
  },
  {
    kod: "L-101",
    ad: "gunluk_istek_siniri",
    mesaj: "Sunucu geçici olarak kullanılamıyor (L-101). Kayıtlarınız bu cihazda tutuluyor, bağlantı gelince gönderilecek.",
    onem: "is_durdu",
    cozum_kart: "kota",
    ajan_yetki: null,
  },
  {
    kod: "L-102",
    ad: "kaynak_siniri",
    mesaj: "Sunucu geçici olarak kullanılamıyor (L-102). Kayıtlarınız bu cihazda tutuluyor, bağlantı gelince gönderilecek.",
    onem: "is_durdu",
    cozum_kart: "kota",
    ajan_yetki: null,
  },
  {
    kod: "L-200",
    ad: "kota_yaklasiyor",
    mesaj: "Günlük sunucu kotası sınıra yaklaşıyor; sistem yöneticisi bilgilendirildi.",
    onem: "uyari",
    cozum_kart: "kota",
    ajan_yetki: null,
  },
  {
    kod: "L-201",
    ad: "d1_okuma_siniri",
    mesaj: "Veritabanı günlük okuma sınırına ulaşıldı (L-201). Kayıtlarınız bu cihazda tutuluyor, kendiliğinden düzelecek.",
    onem: "is_durdu",
    cozum_kart: "kota",
    ajan_yetki: null,
  },
  {
    kod: "L-202",
    ad: "d1_yazma_siniri",
    mesaj: "Veritabanı günlük yazma sınırına ulaşıldı (L-202). Kayıtlarınız bu cihazda tutuluyor, kendiliğinden düzelecek.",
    onem: "is_durdu",
    cozum_kart: "kota",
    ajan_yetki: null,
  },
  {
    kod: "L-301",
    ad: "bulut_hatasi",
    mesaj: "Sunucu geçici olarak kullanılamıyor (L-301). Kayıtlarınız bu cihazda tutuluyor, bağlantı gelince gönderilecek.",
    onem: "is_durdu",
    cozum_kart: "kota",
    ajan_yetki: null,
  },
];

export const SUNUCU_HATA_ESLEME = {
  AD_ALINMIS: "C-103",
  ANAHTAR_IZI_YOK: "A-103",
  ANAHTAR_UYUSMAZ: "A-102",
  ANAHTAR_VAR: "A-104",
  ANAHTAR_YOK: "A-101",
  BAKIM_KAPALI: "V-206",
  BASKA_CIHAZ: "C-106",
  BASKA_PERSONEL: "C-106",
  BITTI: "V-104",
  BULUT_HATASI: "L-301",
  CAKISMA: "V-104",
  CEVRIMDISI_ESKI: "B-106",
  CARI_DUZELTME_GEREKLI: "V-201",
  CARI_SATIRI: "V-203",
  CIHAZ_IPTAL: "C-105",
  CIHAZ_YASAK: "C-106",
  COK_DENEME: "C-109",
  COK_FABRIKA: "V-102",
  COK_KULLANICI: "C-103",
  COK_TALEP: "C-109",
  D1_OKUMA_SINIRI: "L-201",
  D1_YAZMA_SINIRI: "L-202",
  DAVET_GECERSIZ: "C-107",
  DAVET_KULLANILDI: "C-107",
  DAVET_YETKISIZ: "C-107",
  DESTEK_IZNI_YOK: "C-104",
  DESTEK_YASAK: "C-104",
  DUZELTILMIS: "V-107",
  DUZELTME_SURESI_DOLDU: "V-108",
  EMANET_TESLIM_EDILMIS: "V-107",
  ESKI_SIFRE: "C-102",
  FABRIKA_ADI_GEREKLI: "A-105",
  FABRIKA_YOK: "V-102",
  FARK_ONAY_GEREKLI: "K-104",
  FCM_KAPALI: "M-102",
  GECERSIZ_ISTEK: "V-101",
  GELECEK_GUN: "V-204",
  GUN_KAPANDI: "V-204",
  GERI_SURE: "V-107",
  GERI_YOK: "V-107",
  GIRIS: "C-102",
  GOC_GEREKLI: "S-201",
  GOZ_DOLU: "V-105",
  HAT_DOLU: "V-105",
  IPTAL_EDILMIS: "V-203",
  ISTEMCI_ESKI: "E-101",
  KABUL_KAPALI: "K-101",
  KABUL_KAYDEDILDI: "K-103",
  KAPALI: "M-102",
  KAPANIS_VAR: "V-204",
  KART_GECERSIZ: "C-102",
  KASA_KAPALI: "V-202",
  KASA_SAYISI: "V-203",
  KAYNAK_SINIRI: "L-102",
  KENDIN: "C-103",
  KOD_GECERSIZ: "V-103",
  KOD_YOK: "S-101",
  KOTA_SINIRI: "L-101",
  KOTA_UYARI: "L-200",
  NOBET_GEREKLI: "C-108",
  ORTAK_CIHAZ_DEGIL: "C-106",
  OTURUM_YOK: "C-101",
  OZET_TUTARSIZ: "V-301",
  PASIF_TANK: "V-205",
  PATRON_GEREKLI: "C-103",
  PATRON_YOK: "C-103",
  SMS_DURDU: "M-101",
  SMS_KAPALI: "M-103",
  SMS_LIMIT: "M-104",
  SON_PATRON: "C-103",
  SUNUCU: "S-101",
  TANK_UYGUN_DEGIL: "V-205",
  TEKRAR_DENE: "S-101",
  TETIKLENMEDI: "M-103",
  YAG_DOLU: "V-105",
  YAG_YOK: "V-106",
  YAPILANDIRILMADI: "S-202",
  YEDEK_KULLANILDI: "V-109",
  YEDEK_SURESI_DOLDU: "V-110",
  YEDEK_YOK: "V-102",
  YETERSIZ_EMANET: "V-205",
  YETERSIZ_STOK: "V-205",
  YETKI_YOK: "C-103",
  YOK: "V-102",
  ZATEN_DUZELTILDI: "V-104",
};

export const KATEGORI_VARSAYILAN_KOD = {
  kantar: "K-102",
  internet: "B-101",
  yazici: "Y-101",
  ekran: "E-103",
  rakam: "V-101",
  kota: "L-101",
  diger: "S-101",
};

const KOD_HARITA = new Map(HATA_KODLARI.map((k) => [k.kod, k]));
const SONDA_KOD_DESENI = /\(([BKYEAVMCSL]-[0-9]{3})\)\s*\.?$/;

export function kodBilgisi(kod) {
  if (typeof kod !== "string") {
    return null;
  }
  return KOD_HARITA.get(kod) || null;
}

export function gecerliArizaKodu(kod) {
  return typeof kod === "string" && KOD_DESENI.test(kod) && KOD_HARITA.has(kod);
}

export function sunucuHataKodu(hataAdi) {
  if (typeof hataAdi !== "string" || hataAdi === "") {
    return "S-101";
  }
  if (gecerliArizaKodu(hataAdi)) {
    return hataAdi;
  }
  return SUNUCU_HATA_ESLEME[hataAdi] || "S-101";
}

/**
 * JSON olmayan sunucu cevabında Cloudflare hata sayfasını ya da durum kodunu tanır (L-101 / L-102 / L-301).
 * Cloudflare hatası değilse null döner.
 */
export function cloudflareHataKodu(httpStatus, hamMetin) {
  const metin = String(hamMetin || "");
  if (/\berror(?:\s+code)?[\s:#-]*1027\b/i.test(metin) || /exceeded the free tier|daily request limit/i.test(metin)) {
    return "L-101";
  }
  if (
    /\berror(?:\s+code)?[\s:#-]*1102\b/i.test(metin) ||
    /worker exceeded (?:resource|cpu|memory) limit|exceeded resource limits/i.test(metin)
  ) {
    return "L-102";
  }
  if (/\berror(?:\s+code)?[\s:#-]*1[0-9]{3}\b/i.test(metin)) {
    return "L-301";
  }
  const cfSayfa = /cloudflare|cf-error|cf-ray/i.test(metin);
  if (cfSayfa && Number(httpStatus) === 429) {
    return "L-101";
  }
  if (cfSayfa && Number(httpStatus) >= 500) {
    return "L-301";
  }
  return null;
}

/** L-101 / L-102 / L-301 için kâtibe gösterilecek standart gövdeyi üretir. */
export function cloudflareCevapGovdesi(kod) {
  const k = gecerliArizaKodu(kod) ? kod : "L-301";
  const hata = k === "L-101" ? "KOTA_SINIRI" : k === "L-102" ? "KAYNAK_SINIRI" : "BULUT_HATASI";
  const bilgi = kodBilgisi(k);
  const mesaj = bilgi
    ? bilgi.mesaj
    : "Sunucu geçici olarak kullanılamıyor (" + k + "). Kayıtlarınız bu cihazda tutuluyor, bağlantı gelince gönderilecek.";
  return { hata, kod: k, mesaj };
}

/** Bu kod Cloudflare / D1 kota kesintisi mi (5 dk geri çekilme gerektiren L-kodu). */
export function kesintiKoduMu(kod) {
  return kod === "L-101" || kod === "L-102" || kod === "L-201" || kod === "L-202" || kod === "L-301";
}

function metindenKodCikar(metin) {
  const m = String(metin || "").toLocaleLowerCase("tr-TR");
  if (!m) {
    return null;
  }
  if (/internet yok|sunucuya ulaşılamadı|bağlantı/.test(m)) {
    return "B-101";
  }
  if (/oturum/.test(m)) {
    return "C-101";
  }
  if (/anahtar/.test(m)) {
    return "A-101";
  }
  if (/hatta işlenen var/.test(m)) {
    return "V-105";
  }
  if (/destek oturumu/.test(m)) {
    return "C-104";
  }
  if (/kantar/.test(m)) {
    return "K-102";
  }
  if (/yazıcı|fiş/.test(m)) {
    return "Y-101";
  }
  if (/sms/.test(m)) {
    return "M-101";
  }
  if (/kilo|yağ|asit|dara|brüt|oran|ücret|tutar|cari|kasa|ödeme/.test(m)) {
    return "V-101";
  }
  return null;
}

/**
 * Kâtibin gördüğü hata/uyarı bildiriminin sonuna parantez içinde arıza kodunu ekler: ör. "... (V-201)".
 * Zaten kod içeriyorsa ikinci kez eklemez.
 */
export function bildirimMetniKodla(metin, kaynak, tur = "hata") {
  const yazi = String(metin || "").trim();
  if (!yazi) {
    return "";
  }
  if (tur !== "hata" && tur !== "uyari") {
    return yazi;
  }
  if (SONDA_KOD_DESENI.test(yazi) || /\([BKYEAVMCSL]-[0-9]{3}\)/.test(yazi)) {
    return yazi;
  }
  let kod = null;
  if (typeof kaynak === "string") {
    kod = gecerliArizaKodu(kaynak) ? kaynak : (SUNUCU_HATA_ESLEME[kaynak] || null);
  } else if (kaynak && typeof kaynak === "object") {
    if (gecerliArizaKodu(kaynak.kod)) {
      kod = kaynak.kod;
    } else if (typeof kaynak.hata === "string" && SUNUCU_HATA_ESLEME[kaynak.hata]) {
      kod = SUNUCU_HATA_ESLEME[kaynak.hata];
    }
  }
  if (!kod) {
    kod = metindenKodCikar(yazi);
  }
  if (!kod) {
    return yazi;
  }
  return yazi + " (" + kod + ")";
}

/** API cevabından kâtibe gösterilecek hata metnini (sonunda kodla) üretir. */
export function apiHataMetni(cevap, yedekMesaj, yedekKod = "B-101") {
  const body = cevap && cevap.body && typeof cevap.body === "object" ? cevap.body : null;
  const ham = (body && body.mesaj) || yedekMesaj || "İşlem tamamlanamadı.";
  const kod = (body && (body.kod || body.hata)) || yedekKod;
  return bildirimMetniKodla(ham, kod, "hata");
}
