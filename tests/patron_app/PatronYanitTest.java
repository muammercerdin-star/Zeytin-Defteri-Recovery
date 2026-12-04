package com.zeytindefteri.app;

import java.util.Arrays;
import java.util.Collections;

/** PatronYanit: çerez ayıklama, giriş cevabı ve HTTP hata eşlemesi. */
public final class PatronYanitTest {
    private static int gecen;
    private static int toplam;

    private static void esit(Object beklenen, Object gelen, String ne) {
        toplam++;
        boolean ayni = beklenen == null ? gelen == null : beklenen.equals(gelen);
        if (ayni) {
            gecen++;
            return;
        }
        System.out.println("FAIL " + ne + " · beklenen <" + beklenen + "> gelen <" + gelen + ">");
    }

    public static void main(String[] args) {
        String c = "zs_oturum=Abc_def-123; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=2592000";
        esit("Abc_def-123", PatronYanit.oturumCerezi(Collections.singletonList(c)), "çerez değeri alınır");
        esit("X1", PatronYanit.oturumCerezi(Arrays.asList("baska=1; Path=/", "zs_oturum=X1; Path=/")), "başka çerezler atlanır");
        esit(null, PatronYanit.oturumCerezi(Collections.singletonList("zs_oturum=; Path=/; Max-Age=0")), "silme çerezi yok sayılır");
        esit(null, PatronYanit.oturumCerezi(Collections.singletonList("zs_oturum=abc; Max-Age=0")), "Max-Age=0 yok sayılır");
        esit(null, PatronYanit.oturumCerezi(Collections.singletonList("zs_oturumx=abc")), "benzer ad yok sayılır");
        esit(null, PatronYanit.oturumCerezi(Collections.singletonList("zs_oturum=a b;")), "geçersiz karakter yok sayılır");
        esit(null, PatronYanit.oturumCerezi(null), "başlık yok");

        String govde = "{\"rol\":\"ofis\",\"kullanici_adi\":\"bilal\",\"yaghane\":{\"ad\":\"[FABRİKA]\",\"kisa_ad\":\"ortahan\"},\"patron\":true}";
        PatronYanit.Giris g = PatronYanit.girisOku(govde);
        esit("bilal", g.kullaniciAdi, "giriş: kullanıcı adı");
        esit(Boolean.TRUE, g.patron, "giriş: patron");
        esit("ortahan", g.kisaAd, "giriş: kısa ad");
        esit("[FABRİKA]", g.fabrikaAd, "giriş: fabrika adı");
        PatronYanit.Giris ofis = PatronYanit.girisOku(govde.replace("\"patron\":true", "\"patron\":false"));
        esit(Boolean.FALSE, ofis.patron, "giriş: patron false");
        PatronYanit.Giris eski = PatronYanit.girisOku("{\"rol\":\"ofis\",\"yaghane\":{\"ad\":\"x\",\"kisa_ad\":\"k\"}}");
        esit(Boolean.FALSE, eski.patron, "giriş: patron alanı yoksa false");
        esit(null, PatronYanit.girisOku("{}"), "giriş: yağhane yoksa null");
        esit(null, PatronYanit.girisOku("bozuk"), "giriş: bozuk null");

        esit(PatronYanit.Tur.GIRIS_HATALI, PatronYanit.hata(401, "{\"hata\":\"GIRIS\"}", true).tur, "401 girişte");
        esit(PatronYanit.Tur.OTURUM_YOK, PatronYanit.hata(401, "{\"hata\":\"OTURUM_YOK\"}", false).tur, "401 → OTURUM_YOK");
        esit(PatronYanit.Tur.PATRON_DEGIL, PatronYanit.hata(403, "{\"hata\":\"YETKI_YOK\"}", false).tur, "403 → patron değil");
        PatronYanit.Hata cok = PatronYanit.hata(429, "{\"hata\":\"COK_DENEME\",\"bekle_sn\":45}", true);
        esit(PatronYanit.Tur.COK_DENEME, cok.tur, "429 → çok deneme");
        esit("Çok fazla deneme. 45 sn bekleyin.", cok.getMessage(), "429 mesajı bekle_sn ile");
        esit("Çok fazla deneme. 15 dk bekleyin.", PatronYanit.hata(429, "{\"bekle_sn\":900}", true).getMessage(), "429 dakika");
        esit("Çok fazla deneme. Biraz bekleyip yeniden deneyin.", PatronYanit.hata(429, null, true).getMessage(), "429 gövdesiz");
        PatronYanit.Hata goc = PatronYanit.hata(503, "{\"hata\":\"GOC_GEREKLI\",\"mesaj\":\"…\"}", false);
        esit(PatronYanit.Tur.GOC_GEREKLI, goc.tur, "503 GOC_GEREKLI");
        esit("Sunucu güncelleniyor. Biraz sonra yeniden deneyin.", goc.getMessage(), "503 mesajı");
        esit(PatronYanit.Tur.SUNUCU, PatronYanit.hata(503, "<html>", false).tur, "503 başka → SUNUCU");
        PatronYanit.Hata fcm = PatronYanit.hata(503, "{\"hata\":\"FCM_KAPALI\",\"mesaj\":\"…\"}", false);
        esit(PatronYanit.Tur.FCM_KAPALI, fcm.tur, "503 FCM_KAPALI");
        esit(true, PatronYanit.bildirimSessiz(fcm), "FCM_KAPALI sessiz geçilir");
        esit(true, PatronYanit.bildirimSessiz(PatronYanit.hata(404, "{\"hata\":\"YOK\"}", false)), "404 (sunucu güncellenmedi) sessiz");
        esit(true, PatronYanit.bildirimSessiz(goc), "GOC_GEREKLI sessiz");
        esit(false, PatronYanit.bildirimSessiz(PatronYanit.hata(500, null, false)), "500 sessiz değil");
        esit(false, PatronYanit.bildirimSessiz(PatronYanit.hata(403, null, false)), "403 sessiz değil");
        esit(PatronYanit.Tur.SUNUCU, PatronYanit.hata(500, null, false).tur, "500 → SUNUCU");
        esit(PatronYanit.Tur.CEVRIMDISI, PatronYanit.cevrimdisi().tur, "ağ yok → ÇEVRİMDIŞI");
        esit(PatronYanit.Tur.PATRON_DEGIL, PatronYanit.patronDegil().tur, "patron:false → patron değil");
        esit(false, PatronYanit.hata(401, null, false).getMessage().contains("zs_oturum"), "mesajda çerez yok");

        System.out.println("PASS " + gecen + "/" + toplam + " PatronYanit");
        if (gecen != toplam) {
            System.exit(1);
        }
    }
}
