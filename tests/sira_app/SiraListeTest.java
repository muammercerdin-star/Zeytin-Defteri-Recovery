package com.zeytindefteri.app;

import java.util.List;

/** SiraListe: sunucu cevabı, web ile aynı şifrenin Java'da çözülmesi, QR'dan liste anahtarı. */
public final class SiraListeTest {

    static int n = 0;
    static int bad = 0;

    static void check(boolean ok, String ad) {
        n++;
        if (!ok) {
            bad++;
            System.out.println("FAIL " + ad);
        }
    }

    // tests/sira_web/test.mjs'deki sabit vektör: anahtar 0..31, iv 100..111, düz metin "Al* Özd**".
    static final String ANAHTAR = "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8";
    static final String VEKTOR = "1.ZGVmZ2hpamtsbW5vCXf0Rrp_LPoUSL_nZl8Fa55JcQnudzKAWWU";

    public static void main(String[] args) {
        check("Al* Özd**".equals(SiraListe.maskeCoz(ANAHTAR, VEKTOR)), "web vektörü Java'da çözülür");
        String yanlis = "BAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8";
        check(SiraListe.maskeCoz(yanlis, VEKTOR) == null, "yanlış anahtar: null");
        String bozuk = VEKTOR.substring(0, VEKTOR.length() - 2) + "AA";
        check(SiraListe.maskeCoz(ANAHTAR, bozuk) == null, "değiştirilmiş şifre: null");
        check(SiraListe.maskeCoz(null, VEKTOR) == null, "anahtarsız: null");
        check(SiraListe.maskeCoz(ANAHTAR, null) == null, "maskesiz: null");
        check(SiraListe.maskeCoz(ANAHTAR, "2.xyz") == null, "bilinmeyen sürüm: null");

        check(SiraListe.maskeBicimi("Al* Özd**") && SiraListe.maskeBicimi("Me*"), "maske biçimi geçerli");
        check(!SiraListe.maskeBicimi("Ali Özdemir") && !SiraListe.maskeBicimi("Ali* Özd**"), "tam ad maske sayılmaz");

        String json = "{\"fabrika\":\"Ortahan\",\"liste\":["
                + "{\"sira_no\":1,\"durum\":\"isleniyor\",\"saat\":\"09:20\",\"maske\":null,\"sen\":false},"
                + "{\"sira_no\":3,\"durum\":\"sirada\",\"saat\":\"09:40\",\"maske\":\"" + VEKTOR + "\",\"sen\":true},"
                + "{\"sira_no\":4,\"durum\":\"sirada\",\"saat\":null,\"maske\":null,\"sen\":false}]}";
        List<SiraListe.Satir> l = SiraListe.coz(json);
        check(l.size() == 3, "üç satır");
        check(l.get(0).siraNo == 1 && "isleniyor".equals(l.get(0).durum) && "09:20".equals(l.get(0).saat), "ilk satır");
        check(l.get(0).maske == null && !l.get(0).sen, "maskesiz satır");
        check(l.get(1).sen && VEKTOR.equals(l.get(1).maske), "kendi satırım");
        check("".equals(l.get(2).saat), "saat yoksa boş");
        check(SiraListe.coz("bozuk").isEmpty() && SiraListe.coz("{}").isEmpty(), "bozuk cevap: boş liste");

        String t = "AbCdEfGhIjKlMnOpQr_-12";
        check(ANAHTAR.equals(SiraQr.listeAnahtari("https://sira.zeytindefteri.tr/s/" + t + "#l=" + ANAHTAR)), "QR'dan liste anahtarı");
        check(ANAHTAR.equals(SiraQr.listeAnahtari("https://sira.zeytindefteri.tr/" + t + "#x=1&l=" + ANAHTAR)), "başka parçayla birlikte");
        check(t.equals(SiraQr.tokenCikar("https://sira.zeytindefteri.tr/" + t + "#l=" + ANAHTAR)), "anahtarlı linkte token yine okunur");
        check(SiraQr.listeAnahtari("https://sira.zeytindefteri.tr/" + t) == null, "anahtarsız link: null");
        check(SiraQr.listeAnahtari("https://kotu.site/" + t + "#l=" + ANAHTAR) == null, "yabancı siteden anahtar alınmaz");
        check(SiraQr.listeAnahtari("https://sira.zeytindefteri.tr/" + t + "#l=kisa") == null, "bozuk anahtar: null");

        System.out.println((bad == 0 ? "PASS " : "FAIL ") + (n - bad) + "/" + n + " SiraListe");
        System.exit(bad == 0 ? 0 : 1);
    }
}
