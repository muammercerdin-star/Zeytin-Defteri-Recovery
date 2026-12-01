package com.zeytindefteri.app;

/** SiraQr: fiş QR'ından token çıkarma; yabancı QR'lar reddedilir. */
public final class SiraQrTest {

    static int n = 0;
    static int bad = 0;

    static void esit(String gelen, String beklenen, String ad) {
        n++;
        boolean ok = beklenen == null ? gelen == null : beklenen.equals(gelen);
        if (!ok) {
            bad++;
            System.out.println("FAIL " + ad + " → " + gelen);
        }
    }

    public static void main(String[] args) {
        String t = "AbCdEfGhIjKlMnOpQr_-12";
        esit(SiraQr.tokenCikar(t), t, "çıplak token");
        esit(SiraQr.tokenCikar("  " + t + "\n"), t, "boşluklu token");
        esit(SiraQr.tokenCikar("https://sira.zeytindefteri.tr/" + t), t, "fiş linki");
        esit(SiraQr.tokenCikar("https://sira.zeytindefteri.tr/s/" + t), t, "uygulama linki");
        esit(SiraQr.tokenCikar("https://SIRA.zeytindefteri.tr/" + t + "/"), t, "büyük harf host + sondaki /");
        esit(SiraQr.tokenCikar("https://sira.zeytindefteri.tr/" + t + "?k=1#x"), t, "sorgu ve parça");
        esit(SiraQr.tokenCikar("http://sira.zeytindefteri.tr/" + t), t, "http");
        esit(SiraQr.tokenCikar("zeytin-sira://" + t), t, "özel şema");
        esit(SiraQr.tokenCikar("https://kotu.site/" + t), null, "yabancı site");
        esit(SiraQr.tokenCikar("https://sira.zeytindefteri.tr.kotu.site/" + t), null, "sahte alt alan");
        esit(SiraQr.tokenCikar("https://sira.zeytindefteri.tr/kisa"), null, "geçersiz token");
        esit(SiraQr.tokenCikar("https://sira.zeytindefteri.tr/x/" + t), null, "yanlış yol");
        esit(SiraQr.tokenCikar("WIFI:S:ev;T:WPA;P:123;;"), null, "alakasız QR");
        esit(SiraQr.tokenCikar(""), null, "boş");
        esit(SiraQr.tokenCikar(null), null, "null");
        System.out.println((bad == 0 ? "PASS " : "FAIL ") + (n - bad) + "/" + n + " SiraQr");
        System.exit(bad == 0 ? 0 : 1);
    }
}
