package com.zeytindefteri.app;

/**
 * T5 — STOK_UYARI olayları için saf Java metin yardımcısı (android.* içermez).
 * Tank doluluğu %90 üstüne çıktığında veya teneke/bidon stoğu eşik altına indiğinde yalnız kod ve sayılarla
 * (isim ve tutar olmadan) Türkçe tek satır uyarı metni üretir. Sayı/tür yoksa null döner (OlayModel genel metni korunur).
 */
final class OlayStokMetin {

    private OlayStokMetin() {
    }

    static String metin(OlayModel.Olay o) {
        if (o == null || !OlayModel.STOK_UYARI.equals(o.kod)) {
            return null;
        }
        if (o.eski == null || o.yeni == null || o.stokTur == null) {
            return null;
        }
        StringBuilder b = new StringBuilder("Stok uyarısı · ");
        if ("TENEKE16".equals(o.stokTur)) {
            b.append("16 lt teneke azaldı: ");
            b.append(KokpitModel.sayiYaz(o.yeni, 0, 0)).append(" adet (eşik ");
            b.append(KokpitModel.sayiYaz(o.eski, 0, 0)).append(')');
        } else if ("BIDON5".equals(o.stokTur)) {
            b.append("5 lt bidon azaldı: ");
            b.append(KokpitModel.sayiYaz(o.yeni, 0, 0)).append(" adet (eşik ");
            b.append(KokpitModel.sayiYaz(o.eski, 0, 0)).append(')');
        } else if ("BIDON_YESIL".equals(o.stokTur)) {
            b.append("Yeşil bidon azaldı: ");
            b.append(KokpitModel.sayiYaz(o.yeni, 0, 0)).append(" adet (eşik ");
            b.append(KokpitModel.sayiYaz(o.eski, 0, 0)).append(')');
        } else if ("TANK".equals(o.stokTur)) {
            String ad = (o.tankAd != null && !o.tankAd.isEmpty()) ? o.tankAd : "Yağ tankı";
            int yuzde = o.eski > 0.0 ? (int) Math.round((o.yeni / o.eski) * 100.0) : 0;
            b.append(ad).append(" %").append(yuzde).append(" dolu (");
            b.append(KokpitModel.sayiYaz(o.yeni, 0, 1)).append(" / ");
            b.append(KokpitModel.sayiYaz(o.eski, 0, 0)).append(" lt)");
        } else {
            return null;
        }
        if (o.zaman > 0L) {
            b.append(" · ").append(KokpitModel.saat(o.zaman));
        }
        return b.toString();
    }
}
