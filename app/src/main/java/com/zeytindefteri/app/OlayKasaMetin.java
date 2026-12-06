package com.zeytindefteri.app;

/**
 * T4b kasa olayları (KASA_SILINDI, KASA_EZILDI, KAPANIS_DEGISTI) için zenginleştirilmiş tek satır metin yardımcısı
 * (saf Java, android.* yok). Olayda eski/yeni değeri yoksa null döner ve OlayModel'in mevcut genel biçimi korunur.
 */
final class OlayKasaMetin {

    private OlayKasaMetin() {
    }

    /**
     * KASA_EZILDI ve KAPANIS_DEGISTI için sunucunun gönderdiği sürüm/gün sayıları varsa anlaşılır metin üretir;
     * yoksa null döner (OlayModel mevcut etiket metnini kullanır).
     */
    static String metin(OlayModel.Olay o) {
        if (o == null) {
            return null;
        }
        if (OlayModel.KASA_EZILDI.equals(o.kod) && (o.eski != null || o.yeni != null)) {
            StringBuilder b = new StringBuilder(OlayModel.etiket(OlayModel.KASA_EZILDI));
            b.append(" (sürüm ");
            b.append(o.eski == null ? "?" : KokpitModel.sayiYaz(o.eski, 0, 0));
            b.append(" → ");
            b.append(o.yeni == null ? "?" : KokpitModel.sayiYaz(o.yeni, 0, 0));
            b.append(')');
            sonEk(b, o);
            return b.toString();
        }
        if (OlayModel.KAPANIS_DEGISTI.equals(o.kod) && (o.eski != null || o.yeni != null)) {
            StringBuilder b = new StringBuilder(OlayModel.etiket(OlayModel.KAPANIS_DEGISTI));
            String gun = gunMetni(o.eski);
            String surum = o.yeni == null ? null : KokpitModel.sayiYaz(o.yeni, 0, 0) + ". sürüm";
            if (gun != null || surum != null) {
                b.append(" (");
                if (gun != null) {
                    b.append(gun);
                }
                if (gun != null && surum != null) {
                    b.append(" · ");
                }
                if (surum != null) {
                    b.append(surum);
                }
                b.append(')');
            }
            sonEk(b, o);
            return b.toString();
        }
        return null;
    }

    /** api.mjs kapanisGunSayisi (20261205) → "05.12"; geçerli tarih değilse null. */
    static String gunMetni(Double eski) {
        if (eski == null) {
            return null;
        }
        long n = Math.round(eski);
        if (n < 20000101L || n > 20991231L || Math.abs(eski - n) > 0.0001) {
            return null;
        }
        int yil = (int) (n / 10000L);
        int ay = (int) ((n / 100L) % 100L);
        int gun = (int) (n % 100L);
        String iso = String.format(java.util.Locale.ROOT, "%04d-%02d-%02d", yil, ay, gun);
        if (!KasaOnbellek.gecerliGun(iso)) {
            return null;
        }
        return (gun < 10 ? "0" : "") + gun + "." + (ay < 10 ? "0" : "") + ay;
    }

    private static void sonEk(StringBuilder b, OlayModel.Olay o) {
        if (o.kullaniciAdi != null && !o.kullaniciAdi.isEmpty()) {
            b.append(" · ").append(o.kullaniciAdi);
        }
        if (o.zaman > 0L) {
            b.append(" · ").append(KokpitModel.saat(o.zaman));
        }
    }
}
