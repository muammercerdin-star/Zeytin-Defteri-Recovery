package com.zeytindefteri.app;

import java.util.Locale;

/**
 * Fişteki QR'dan sıra token'ını çıkarır (saf mantık; host'ta test edilir).
 * Kabul edilenler:
 *   - https://sira.zeytindefteri.tr/<token>   (fişteki çiftçi linki)
 *   - https://sira.zeytindefteri.tr/s/<token> (uygulama linki)
 *   - zeytin-sira://<token>
 *   - yalnız <token>
 * Başka bir sitenin QR'ı kabul edilmez (null döner).
 */
final class SiraQr {

    static final String HOST = "sira.zeytindefteri.tr";

    private SiraQr() {
    }

    static String tokenCikar(String ham) {
        if (ham == null) {
            return null;
        }
        String s = ham.trim();
        if (gecerli(s)) {
            return s;
        }
        String kucuk = s.toLowerCase(Locale.ROOT);
        if (kucuk.startsWith("zeytin-sira://")) {
            return yolTokeni(s.substring("zeytin-sira://".length()));
        }
        String govde;
        if (kucuk.startsWith("https://")) {
            govde = s.substring("https://".length());
        } else if (kucuk.startsWith("http://")) {
            govde = s.substring("http://".length());
        } else {
            return null;
        }
        int bolu = govde.indexOf('/');
        if (bolu <= 0) {
            return null;
        }
        String host = govde.substring(0, bolu).toLowerCase(Locale.ROOT);
        if (!HOST.equals(host)) {
            return null;
        }
        return yolTokeni(govde.substring(bolu + 1));
    }

    /**
     * QR linkinin #l= parçasındaki liste anahtarı (sıra listesindeki maskeli adları çözmek için). Yalnız bizim
     * adresimizden gelen ve token'ı geçerli olan linkte okunur; yoksa null.
     */
    static String listeAnahtari(String ham) {
        if (ham == null || tokenCikar(ham) == null) {
            return null;
        }
        int diyez = ham.indexOf('#');
        if (diyez < 0) {
            return null;
        }
        for (String parca : ham.substring(diyez + 1).trim().split("&")) {
            if (parca.startsWith("l=")) {
                String a = parca.substring(2);
                return a.matches("[A-Za-z0-9_-]{43}") ? a : null;
            }
        }
        return null;
    }

    /** "s/<token>", "<token>", "<token>/", "<token>?x=1" gibi yollardan token'ı alır. */
    private static String yolTokeni(String yol) {
        String y = yol;
        int kes = enKucukIndeks(y, '?', '#');
        if (kes >= 0) {
            y = y.substring(0, kes);
        }
        while (y.endsWith("/")) {
            y = y.substring(0, y.length() - 1);
        }
        if (y.startsWith("s/")) {
            y = y.substring(2);
        }
        return gecerli(y) ? y : null;
    }

    private static int enKucukIndeks(String s, char a, char b) {
        int i = s.indexOf(a);
        int j = s.indexOf(b);
        if (i < 0) {
            return j;
        }
        if (j < 0) {
            return i;
        }
        return Math.min(i, j);
    }

    private static boolean gecerli(String t) {
        return t != null && t.matches("[A-Za-z0-9_-]{22}");
    }
}
