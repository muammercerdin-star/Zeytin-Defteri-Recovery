package com.zeytindefteri.app;

/**
 * Bitmiş sıranın sonuç kartı (çıkan yağ) ana ekranda ne kadar kalır.
 * Sunucu satırı 90 gün tutar; bu yüzden süreyi telefon kendisi sayar: bitti ilk görüldüğü andan
 * yağ yazılmışsa 24 saat, yağ hâlâ yazılmamışsa 48 saat. Sonra token defterden silinir.
 */
final class SiraSonuc {

    static final long SAAT_MS = 60L * 60L * 1000L;
    static final long YAGLI_OMUR_MS = 24L * SAAT_MS;
    static final long YAGSIZ_OMUR_MS = 48L * SAAT_MS;

    private SiraSonuc() {
    }

    /** Saf karar: ilkGorulme (ms) ile simdi arasındaki süre ömrü aşmadıysa kart kalır. */
    static boolean tutulsunMu(long ilkGorulme, long simdi, boolean yagVar) {
        if (ilkGorulme <= 0 || simdi < ilkGorulme) {
            return true;
        }
        long omur = yagVar ? YAGLI_OMUR_MS : YAGSIZ_OMUR_MS;
        return simdi - ilkGorulme < omur;
    }
}
