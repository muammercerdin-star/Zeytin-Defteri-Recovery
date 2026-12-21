// YD18 (D2) — Hazır çözüm kartları (bilinen sorunlar listesi).
// İleride ajanların (yd18-3) kullanacağı bilinen sorunlar listesinin ilk sürümüdür.
// Kart, arıza koduna ya da kategoriye göre seçilir; sade Türkçe, 2–4 adım.
import { kodBilgisi } from "./hataKodlari.js";

export const COZUM_KART_LISTESI = [
  {
    id: "kantar",
    baslik: "Kantar okumuyor",
    ozet: "Kantar bağlantısını yenileyin; gerekirse elle kilo girişiyle işinizi aksatmadan devam edin.",
    adimlar: [
      "Kantar kablosunu tabletten ya da bilgisayardan çıkarın, 5 saniye bekleyip geri takın.",
      "Kantar ekranında \"Kantara bağlan\" düğmesine basın.",
      "Yine okumazsa elle kilo girişiyle tartıma devam edin; destek ekibi bilgilendirildi.",
    ],
  },
  {
    id: "internet",
    baslik: "İnternet yok",
    // YD19 (Ç4): soğuk çevrimdışı açılışın gerçeğine göre yeniden yazıldı.
    ozet: "Bu cihaz en az bir kez internetle açıldıysa son veriyle çalışır; kayıtlar şifreli bekler, internet gelince gider.",
    adimlar: [
      "Üstteki satıra bakın: \"Çevrimdışı · son veri 08:12 · 3 kayıt bekliyor\". Yeni müşteri, kantar brütü, tahsilat, masraf ve teslim yazılabilir; yeni müşteri geçici numara (ör. G-K7-3) alır.",
      "Gün sonu kapanışı, kasa sayımı, düzeltme ve iptal, kullanıcı ve anahtar işlemleri, raporlar internet ister (B-104). Son veri 24 saatten eskiyse liste gösterilmez (B-105).",
      "Modemi kapatıp 10 saniye bekledikten sonra yeniden başlatın. Bekleyen kayıt varken çıkış yapmayın ve anahtarı kaldırmayın.",
      "İnternet gelince kayıtlar kendiliğinden gider, gerçek sıra numaraları verilir. Kabul edilmeyenler \"Çakışan kayıtlar\" listesinde kalır; hiçbiri sessizce silinmez.",
    ],
  },
  {
    id: "yazici",
    baslik: "Yazıcı basmıyor",
    ozet: "Yazıcı yokken teslimi bekletmeyin; fiş sonradan basılabilir.",
    adimlar: [
      "Yazıcının kâğıt rulosunu, kapağını ve güç/USB kablosunu kontrol edin.",
      "Teslim sırasında \"Fişsiz teslim et\" düğmesiyle sırayı bekletmeden devam edin.",
      "Yazıcı düzelince fişi Bitenler ekranındaki \"Sıkım fişi\" düğmesinden sonradan basabilirsiniz.",
    ],
  },
  {
    id: "ekran",
    baslik: "Ekran dondu ya da eski sürüm",
    ozet: "Sayfayı yenilemek kayıtlarınızı silmez, güncel sürümü yükler.",
    adimlar: [
      "Sayfayı arka arkaya iki kez yenileyin.",
      "Düzelmezse tarayıcı sekmesini kapatıp yeniden açın.",
      "Yeni sürüm uyarısı varsa \"Yenile\" düğmesine basın.",
    ],
  },
  {
    id: "rakam",
    baslik: "Rakam yanlış görünüyor",
    ozet: "Hangi ekranda ve hangi kayıtta fark olduğunu belirleyin; destek inceleyecek.",
    adimlar: [
      "Hangi ekranda ve hangi sıra kodunda fark gördüğünüzü not edin (isim ve tutar yazmayın).",
      "Sayfayı bir kez yenileyip başka bir ekrandan yapılan düzeltme olup olmadığını kontrol edin.",
      "Fark sürüyorsa \"Düzelmedi, bizi arayın\" düğmesine basın; destek ekibi inceleyecek.",
    ],
  },
  {
    id: "kota",
    baslik: "Sunucu geçici olarak yoğun",
    ozet: "Kayıtlarınız bu cihazda tutuluyor; kendiliğinden düzelecek, destek bilgilendirildi.",
    adimlar: [
      "Kayıtlarınız bu cihazda güvenle tutuluyor; işinize devam edebilirsiniz.",
      "Ekran kendiliğinden aralıklarla bağlantıyı deneyecek; sürekli yenilemeye gerek yoktur.",
      "Destek ekibi otomatik olarak bilgilendirildi; bağlantı açılınca bekleyenler gönderilecek.",
    ],
  },
  {
    id: "anahtar",
    baslik: "Fabrika anahtarı gerekli",
    ozet: "Fabrika anahtarını patrondan isteyip yeniden girin. Anahtarı kimseyle, destekle de paylaşmayın; destek anahtarı asla sormaz.",
    adimlar: [
      "Fabrika anahtarını patrondan isteyip \"Fabrika anahtarı\" ekranından yeniden girin.",
      "Anahtarı kimseyle, destekle de paylaşmayın; destek anahtarı asla sormaz.",
    ],
  },
  {
    id: "diger",
    baslik: "Destek inceleyecek",
    ozet: "Talebiniz ve isimsiz teşhis bilgisi destek merkezine iletildi.",
    adimlar: [
      "Talebiniz destek merkezine düştü; sorumlular teşhis paketini inceleyecek.",
      "İşinizi durduran acil bir durumsa \"Düzelmedi, bizi arayın\" düğmesine basın.",
    ],
  },
];

const KART_HARITA = new Map(COZUM_KART_LISTESI.map((k) => [k.id, k]));

/**
 * Arıza kodu ya da kategoriye göre hazır çözüm kartını seçer.
 * Öncelik: arıza kodunun katalogdaki çözüm kartı → kategori adı → "diger".
 */
export function cozumKartiSec(girdi) {
  if (typeof girdi === "string") {
    const bilgi = kodBilgisi(girdi);
    if (bilgi && KART_HARITA.has(bilgi.cozum_kart)) {
      return KART_HARITA.get(bilgi.cozum_kart);
    }
    if (KART_HARITA.has(girdi)) {
      return KART_HARITA.get(girdi);
    }
    return KART_HARITA.get("diger");
  }
  const o = girdi && typeof girdi === "object" ? girdi : {};
  if (o.ariza_kodu) {
    const bilgi = kodBilgisi(o.ariza_kodu);
    if (bilgi && KART_HARITA.has(bilgi.cozum_kart) && bilgi.cozum_kart !== "diger") {
      return KART_HARITA.get(bilgi.cozum_kart);
    }
  }
  if (o.kategori && KART_HARITA.has(o.kategori)) {
    return KART_HARITA.get(o.kategori);
  }
  if (o.ariza_kodu) {
    const bilgi = kodBilgisi(o.ariza_kodu);
    if (bilgi && KART_HARITA.has(bilgi.cozum_kart)) {
      return KART_HARITA.get(bilgi.cozum_kart);
    }
  }
  return KART_HARITA.get("diger");
}

/** Talep için hazır çözüm kartının DOM öğesini üretir (yalnız textContent). */
export function cozumKartiDom(talep, doc) {
  const belge = doc || (typeof document !== "undefined" ? document : null);
  if (!belge) {
    return null;
  }
  const kart = cozumKartiSec(talep);
  const kutu = belge.createElement("div");
  kutu.className = "yardim-cozum-kutu";
  kutu.dataset.cozumKart = kart.id;
  const baslik = belge.createElement("p");
  baslik.className = "yardim-cozum-baslik";
  baslik.textContent = "Hazır çözüm · " + kart.baslik;
  const ozet = belge.createElement("p");
  ozet.className = "yardim-cozum-ozet";
  ozet.textContent = kart.ozet;
  const liste = belge.createElement("ol");
  liste.className = "yardim-cozum-adimlar";
  for (const adim of kart.adimlar) {
    const li = belge.createElement("li");
    li.textContent = adim;
    liste.append(li);
  }
  kutu.append(baslik, ozet, liste);
  return kutu;
}
