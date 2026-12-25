package com.zeytindefteri.app;

/**
 * Patron ekranlarında işaretli tutar ve miktar biçimleme yardımcısı (YD45, saf Java).
 *
 * android.* bağımlılığı yoktur; host testlerinde doğrudan doğrulanır.
 * Sıfır ve yuvarlanınca sıfır görünen çok küçük değerler her zaman işaretsiz yazılır ("0 TL", "0 lt", "0"):
 * "+0 TL", "−0 TL", "+0 lt", "−0 lt" ve "−0" hiçbir patron ekranında oluşmaz. Hesap mantığına dokunmaz.
 */
final class PatronBicim {

    static final String EKSI = "−";

    private PatronBicim() {
    }

    /** Kuruş tutarının mutlak değerini tr-TR biçiminde yazar ("0", "2.350", "2.350,50"). */
    static String mutlakTutar(long kurus) {
        long mutlak = kurus == Long.MIN_VALUE ? Long.MAX_VALUE : Math.abs(kurus);
        String tam = binlik(String.valueOf(mutlak / 100L));
        long artik = mutlak % 100L;
        if (artik == 0L) {
            return tam;
        }
        String kurusYazi = artik < 10L ? "0" + artik : String.valueOf(artik);
        return tam + "," + kurusYazi;
    }

    /** Kuruş tutarını işaretli yazar: >0 "+1.250", <0 "−1.250", 0 "0". */
    static String isaretliTutar(long kurus) {
        if (kurus == 0L) {
            return "0";
        }
        String isaret = kurus > 0L ? "+" : EKSI;
        return isaret + mutlakTutar(kurus);
    }

    /** Kuruş tutarını işaretli TL olarak yazar: >0 "+1.250 TL", <0 "−1.250 TL", 0 "0 TL". */
    static String isaretliTl(long kurus) {
        return isaretliTutar(kurus) + " TL";
    }

    /**
     * Yönü bilinen kuruş miktarını yazar (Giren / Çıkan / Alacak):
     * 0 → "0", arti=true → "+1.250", arti=false → "−1.250".
     */
    static String yonluTutar(long kurus, boolean arti) {
        if (kurus == 0L) {
            return "0";
        }
        String isaret = arti ? "+" : EKSI;
        return isaret + mutlakTutar(kurus);
    }

    /**
     * Yönü bilinen kuruş miktarını TL ile yazar:
     * 0 → "0 TL", arti=true → "+1.250 TL", arti=false → "−1.250 TL".
     */
    static String yonluTl(long kurus, boolean arti) {
        return yonluTutar(kurus, arti) + " TL";
    }

    /**
     * Ödeme şekli satırı: (0, 0) → "0 TL", (100000, 0) → "+1.000 TL",
     * (100000, 50000) → "+1.000 / −500 TL", (0, 50000) → "0 / −500 TL".
     */
    static String girisCikisTl(long girisKurus, long cikisKurus) {
        String giris = yonluTutar(girisKurus, true);
        if (cikisKurus == 0L) {
            return giris + " TL";
        }
        return giris + " / " + yonluTutar(cikisKurus, false) + " TL";
    }

    /**
     * Ondalıklı sayıyı tr-TR biçiminde yazar; yuvarlanınca sıfır görünen çok küçük değerler
     * (-0.0, -0.004, 0.004 vb.) işaretsiz "0" (veya minOndalik > 0 ise "0,00") döner.
     */
    static String sayiYaz(double deger, int maxOndalik, int minOndalik) {
        if (Double.isNaN(deger) || Double.isInfinite(deger)) {
            return "–";
        }
        int enCok = Math.max(0, maxOndalik);
        int enAz = Math.max(0, Math.min(minOndalik, enCok));
        double carpan = Math.pow(10.0, enCok);
        long olcekli = Math.round(Math.abs(deger) * carpan + 1e-9);
        if (olcekli == 0L) {
            return sifirGovde(enAz);
        }
        boolean negatif = deger < 0.0;
        return (negatif ? EKSI : "") + olcekliGovde(olcekli, enCok, enAz);
    }

    /** Litre: "0 lt", "12,5 lt", "−12,5 lt"; yuvarlanınca sıfır olan küçük değer "0 lt". */
    static String ltYaz(double miktar) {
        return sayiYaz(miktar, 2, 0) + " lt";
    }

    /** İşaretli litre: >0 "+12,5 lt", <0 "−12,5 lt", yuvarlanınca 0 → "0 lt". */
    static String isaretliLt(double miktar) {
        if (Double.isNaN(miktar) || Double.isInfinite(miktar)) {
            return "– lt";
        }
        long olcekli = Math.round(Math.abs(miktar) * 100.0 + 1e-9);
        if (olcekli == 0L) {
            return "0 lt";
        }
        String isaret = miktar > 0.0 ? "+" : EKSI;
        return isaret + olcekliGovde(olcekli, 2, 0) + " lt";
    }

    /** Yönü bilinen litre: yuvarlanınca 0 → "0 lt", arti=true → "+12,5 lt", arti=false → "−12,5 lt". */
    static String yonluLt(double miktar, boolean arti) {
        if (Double.isNaN(miktar) || Double.isInfinite(miktar)) {
            return "– lt";
        }
        long olcekli = Math.round(Math.abs(miktar) * 100.0 + 1e-9);
        if (olcekli == 0L) {
            return "0 lt";
        }
        String isaret = arti ? "+" : EKSI;
        return isaret + olcekliGovde(olcekli, 2, 0) + " lt";
    }

    /** Tank türü satırı: (0, 0) → "0 lt / 0 lt", (120, 0) → "+120 lt / 0 lt", (120, 40) → "+120 lt / −40 lt". */
    static String girisCikisLt(double girisLt, double cikisLt) {
        return yonluLt(girisLt, true) + " / " + yonluLt(cikisLt, false);
    }

    /**
     * Yuvarlanmış sayı metninde yalnız sıfırlardan oluşan işaret varsa kaldırır:
     * "-0" → "0", "−0" → "0", "-0,00" → "0,00", "+0" → "0". Sıfır dışı sayılar değişmez.
     */
    static String sifirIsaretiTemizle(String metin) {
        if (metin == null || metin.isEmpty()) {
            return metin;
        }
        char ilk = metin.charAt(0);
        if (ilk != '-' && ilk != '+' && ilk != '\u2212') {
            return metin;
        }
        String kalan = metin.substring(1);
        if (sifirMetniMi(kalan)) {
            return kalan;
        }
        return metin;
    }

    private static boolean sifirMetniMi(String s) {
        if (s.isEmpty()) {
            return false;
        }
        boolean rakamVar = false;
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '0') {
                rakamVar = true;
            } else if (c != ',' && c != '.') {
                return false;
            }
        }
        return rakamVar;
    }

    private static String sifirGovde(int minOndalik) {
        if (minOndalik <= 0) {
            return "0";
        }
        StringBuilder sb = new StringBuilder(minOndalik + 2);
        sb.append("0,");
        for (int i = 0; i < minOndalik; i++) {
            sb.append('0');
        }
        return sb.toString();
    }

    private static String olcekliGovde(long olcekli, int maxOndalik, int minOndalik) {
        long bolen = Math.round(Math.pow(10.0, maxOndalik));
        long tamKisim = bolen > 0L ? olcekli / bolen : olcekli;
        long kesirKisim = bolen > 0L ? olcekli % bolen : 0L;
        String tamStr = binlik(String.valueOf(tamKisim));
        if (maxOndalik <= 0) {
            return tamStr;
        }
        StringBuilder kesir = new StringBuilder(String.valueOf(kesirKisim));
        while (kesir.length() < maxOndalik) {
            kesir.insert(0, '0');
        }
        while (kesir.length() > minOndalik && kesir.charAt(kesir.length() - 1) == '0') {
            kesir.setLength(kesir.length() - 1);
        }
        if (kesir.length() > 0) {
            return tamStr + "," + kesir;
        }
        return tamStr;
    }

    private static String binlik(String tam) {
        StringBuilder sb = new StringBuilder();
        int len = tam.length();
        for (int i = 0; i < len; i++) {
            if (i > 0 && (len - i) % 3 == 0) {
                sb.append('.');
            }
            sb.append(tam.charAt(i));
        }
        return sb.toString();
    }
}
