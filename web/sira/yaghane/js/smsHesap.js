// T11 otomatik SMS saf hesap modülü: şifreli kayıt gövdesi, görünürlük, şablon önizleme, durum özeti ve Dikkat uyarısı.
// DOM, tarayıcı depolaması ve ağ yok; testler Node 22+ ve tarayıcıda aynı kodu çalıştırır.
import { kayitSifrele } from "./anahtar.js";
import { smsSayfaSayisi } from "./kabulHesap.js";
import { telefonDuzelt } from "./telefon.js";

export { smsSayfaSayisi };

/** SMS önizlemesi altında gösterilen karakter ve TR GSM sayfa özeti ("168 karakter · 2 SMS"). */
export function smsSayfaOzeti(metin) {
  const s = smsSayfaSayisi(metin);
  return s.karakter + " karakter · " + s.sayfa + " SMS";
}

export const SMS_TURLER = ["SIRA_YAKLASTI", "SIKIM_BITTI"];

export const SMS_TUR_ADLARI = {
  SIRA_YAKLASTI: "Sıra yaklaştı",
  SIKIM_BITTI: "Sıkım bitti",
  RANDEVU_HATIRLATMA: "Randevu hatırlatma",
  KAYIT_ALINDI: "Sıra alındı",
  ISLEME_BASLADI: "İşleme başladı",
};

/**
 * YD3: yeni müşteri kaydında şifrelenecek türler. Bugünkü iki tür her zaman; istasyon türleri yalnız Ayarlar'da
 * açıksa (/gun → sms.kayit_acik / sms.isleme_acik). Kapalı türün numarası şifrelenmez, gönderilmez.
 */
export function smsKayitTurleri(veri) {
  const turler = SMS_TURLER.slice();
  const sms = veri && veri.sms;
  if (sms && sms.kayit_acik) {
    turler.push("KAYIT_ALINDI");
  }
  if (sms && sms.isleme_acik) {
    turler.push("ISLEME_BASLADI");
  }
  return turler;
}

export const SMS_DURUM_ADLARI = {
  BEKLIYOR: "Bekliyor",
  GONDERILDI: "Gönderildi",
  HATA: "Hata",
  IPTAL: "İptal",
};

export const SMS_SAGLAYICI_ADLARI = {
  netgsm: "Netgsm",
  mutlucell: "Mutlucell",
  webhook: "Genel webhook",
};

/** Sunucudan gelen /gun cevabında SMS açık mı? */
export function smsAcikMi(veri) {
  return Boolean(veri && veri.sms && veri.sms.acik);
}

/** Yeni müşteri formunda SMS izin kutusu gösterilsin mi? */
export function smsIzinGorunurMu(veri) {
  return smsAcikMi(veri);
}

/** Deterministic op_id: sunucu ve şifreleme AAD'si aynı anahtarı kullanır. */
export function smsOpId(yaghaneId, siraId, tur) {
  return "sms:" + yaghaneId + ":" + siraId + ":" + tur;
}

/**
 * Üretici SMS onayı verdiyse ve sms_acik=1 ise numarayı fabrika veri anahtarıyla şifreler (tablo="sms_kuyruk",
 * AAD=op_id). Kapalıyken veya izin yoksa hiçbir şey şifrelemeden null döner.
 */
export async function smsKayitGovdesi({ yaghaneId, siraId, tel, izinVerildi, acik, veriAnahtari, kisaAd, turler = SMS_TURLER, iv }) {
  if (!acik || !izinVerildi) {
    return null;
  }
  const hamTel = String(tel || "").trim();
  if (!hamTel) {
    return null;
  }
  const temizTel = telefonDuzelt(hamTel);
  if (!temizTel) {
    return { hata: "SMS için geçerli bir cep telefonu (05xx xxx xx xx) yaz." };
  }
  if (!veriAnahtari || !yaghaneId || !siraId || !kisaAd) {
    return { hata: "Fabrika anahtarı hazır değil; SMS numarası şifrelenemedi." };
  }
  const paketler = [];
  for (const tur of turler) {
    const opId = smsOpId(yaghaneId, siraId, tur);
    const telSifreli = await kayitSifrele(veriAnahtari, kisaAd, "sms_kuyruk", opId, { tel: temizTel }, iv);
    paketler.push({ tur, tel_sifreli: telSifreli });
  }
  return { govde: { sira_id: siraId, paketler } };
}

function fabrikaKisalt(ad) {
  const temiz = String(ad || "Yağhane").replace(/\s+/g, " ").trim();
  if (temiz.length <= 32) {
    return temiz || "Yağhane";
  }
  return temiz.slice(0, 31) + "…";
}

/** Ayar kartı şablon önizlemeleri: KVKK gereği isim, kg ve tutar içermez. */
export function smsSablonOnizlemeleri(fabrikaAdi, esikKisi = 2) {
  const ad = fabrikaKisalt(fabrikaAdi);
  const kisi = Number.isInteger(Number(esikKisi)) && Number(esikKisi) >= 1 ? Number(esikKisi) : 2;
  return {
    SIRA_YAKLASTI: ad + ": Sıranıza " + kisi + " kişi kaldı. Sıra kodunuz 4821. Takip: https://sira.zeytindefteri.tr/ornek-kod",
    SIKIM_BITTI: ad + ": Zeytininiz sıkıldı, teslime hazır. Sıra kodunuz 4821.",
    RANDEVU_HATIRLATMA: ad + ": Randevunuz yaklaşıyor. Sıra kodunuz 4821. Takip: https://sira.zeytindefteri.tr/ornek-kod",
  };
}

/** Son 20 tablosu için telefon numarasız / maskeli özet satırı. */
export function smsDurumOzetiSatiri(satir) {
  const r = satir || {};
  const siraYazi = r.sira_no ? "Sıra " + r.sira_no + (r.kod ? " (" + r.kod + ")" : "") : r.kod ? "Kod " + r.kod : "Sıra #" + (r.sira_id || "–");
  const turYazi = SMS_TUR_ADLARI[r.tur] || String(r.tur || "–");
  const durumYazi = SMS_DURUM_ADLARI[r.durum] || String(r.durum || "–");
  const saatYazi = r.saat ? String(r.saat) : "–";
  const hataYazi = r.hata_kod ? String(r.hata_kod) : "";
  return { siraYazi, turYazi, durumYazi, saatYazi, hataYazi };
}

/** Gösterge paneli Dikkat kartına eklenen SMS durdurma uyarısı (yalnız SMS açık ve durmuşsa). */
export function smsDikkatUyarilari(veri) {
  if (!veri || !veri.sms || !veri.sms.acik || !veri.sms.durdu) {
    return [];
  }
  return [
    {
      tur: "sms",
      baslik: "Otomatik SMS durdu",
      metin: "Sağlayıcı hatası, bakiye bitimi ya da günlük limit nedeniyle SMS gönderimi durduruldu.",
      baglanti: { href: "#ayarlar", ad: "Ayarlar ve tarife", son: " sayfasından kontrol et." },
    },
  ];
}

/** Ofis tarayıcı köprüsü bu turda çalışmalı mı? Harici SMS_KOPRU_URL varsa tarayıcı göndermez. */
export function kopruCalismaliMi(veri, gizliMi, mesgulMu) {
  if (gizliMi || mesgulMu || !veri || !veri.sms) {
    return false;
  }
  const s = veri.sms;
  return Boolean(s.acik && !s.durdu && !s.kopru && s.saglayici_hazir && Number(s.bekleyen) > 0);
}
