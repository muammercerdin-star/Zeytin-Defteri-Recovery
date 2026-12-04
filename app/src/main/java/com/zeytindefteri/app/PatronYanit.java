package com.zeytindefteri.app;

import java.util.List;
import java.util.Locale;
import org.json.JSONObject;

/**
 * Patron istemcisinin saf kuralları (OkHttp'siz, host'ta test edilir): Set-Cookie'den oturum çerezini ayıklama,
 * giriş cevabını okuma ve HTTP durumlarını kullanıcıya gösterilecek hatalara eşleme.
 * Çerez değeri hiçbir mesaja ya da loga konmaz.
 */
final class PatronYanit {

    static final String CEREZ_ADI = "zs_oturum";

    /** Hata türleri; ekran neye göre davranacağını buradan seçer. */
    enum Tur {
        /** 401 (oturum düştü): giriş ekranına dön. */
        OTURUM_YOK,
        /** 401 girişte: kullanıcı adı ya da şifre yanlış. */
        GIRIS_HATALI,
        /** 403 ya da giriş cevabında patron:false. */
        PATRON_DEGIL,
        /** 429: çok deneme. */
        COK_DENEME,
        /** 503 GOC_GEREKLI. */
        GOC_GEREKLI,
        /** 503 FCM_KAPALI: sunucuda anlık bildirim kapalı (Faz 3). */
        FCM_KAPALI,
        /** Ağ yok / zaman aşımı / sunucuya ulaşılamıyor. */
        CEVRIMDISI,
        /** Diğer her şey. */
        SUNUCU
    }

    /** Kullanıcıya gösterilecek hata. */
    static final class Hata extends Exception {
        private static final long serialVersionUID = 1L;
        final Tur tur;
        final int http;

        Hata(Tur tur, int http, String mesaj) {
            super(mesaj);
            this.tur = tur;
            this.http = http;
        }
    }

    /** Başarılı giriş cevabı. */
    static final class Giris {
        final String rol;
        final String kullaniciAdi;
        final boolean patron;
        final String fabrikaAd;
        final String kisaAd;

        Giris(String rol, String kullaniciAdi, boolean patron, String fabrikaAd, String kisaAd) {
            this.rol = rol;
            this.kullaniciAdi = kullaniciAdi;
            this.patron = patron;
            this.fabrikaAd = fabrikaAd;
            this.kisaAd = kisaAd;
        }
    }

    private PatronYanit() {
    }

    /**
     * Set-Cookie başlıklarından zs_oturum değerini alır. Silme çerezi (boş değer ya da Max-Age=0) ve başka
     * çerezler yok sayılır. Bulunamazsa null.
     */
    static String oturumCerezi(List<String> setCookie) {
        if (setCookie == null) {
            return null;
        }
        String bulunan = null;
        for (String baslik : setCookie) {
            String deger = tekCerez(baslik);
            if (deger != null) {
                bulunan = deger;
            }
        }
        return bulunan;
    }

    private static String tekCerez(String baslik) {
        if (baslik == null) {
            return null;
        }
        String[] parcalar = baslik.split(";");
        String ilk = parcalar[0].trim();
        int esit = ilk.indexOf('=');
        if (esit <= 0 || !CEREZ_ADI.equals(ilk.substring(0, esit).trim())) {
            return null;
        }
        String deger = ilk.substring(esit + 1).trim();
        if (deger.isEmpty() || !deger.matches("[A-Za-z0-9._~+/=-]{1,512}")) {
            return null;
        }
        for (int i = 1; i < parcalar.length; i++) {
            String p = parcalar[i].trim().toLowerCase(Locale.ROOT);
            if (p.equals("max-age=0") || p.startsWith("max-age=-")) {
                return null;
            }
        }
        return deger;
    }

    /** Giriş cevabını okur; bozuksa null. */
    static Giris girisOku(String govde) {
        try {
            JSONObject o = new JSONObject(govde);
            JSONObject y = o.optJSONObject("yaghane");
            String rol = KokpitModel.metin(o, "rol");
            String ad = KokpitModel.metin(o, "kullanici_adi");
            boolean patron = KokpitModel.dogru(o, "patron");
            String fabrika = KokpitModel.metin(y, "ad");
            String kisaAd = KokpitModel.metin(y, "kisa_ad");
            if (kisaAd == null || kisaAd.isEmpty()) {
                return null;
            }
            return new Giris(rol, ad, patron, fabrika == null ? "" : fabrika, kisaAd);
        } catch (Exception e) {
            return null;
        }
    }

    /**
     * HTTP durumunu hataya eşler. girisIstegi: 401 girişte "şifre yanlış", diğer uçlarda "oturum yok" demektir.
     * govde: sunucunun {hata, mesaj, bekle_sn} cevabı (olmayabilir).
     */
    static Hata hata(int http, String govde, boolean girisIstegi) {
        JSONObject o = null;
        try {
            o = govde == null || govde.isEmpty() ? null : new JSONObject(govde);
        } catch (Exception e) {
            o = null;
        }
        String kod = KokpitModel.metin(o, "hata");
        if (http == 401 && girisIstegi) {
            return new Hata(Tur.GIRIS_HATALI, http, "Kullanıcı adı ya da şifre yanlış.");
        }
        if (http == 401) {
            return new Hata(Tur.OTURUM_YOK, http, "Oturum kapandı. Yeniden giriş yapın.");
        }
        if (http == 403) {
            return patronDegil();
        }
        if (http == 429) {
            long bekle = KokpitModel.uzun(o, "bekle_sn", 0);
            return new Hata(Tur.COK_DENEME, http, cokDenemeMesaji(bekle));
        }
        if (http == 503 && "FCM_KAPALI".equals(kod)) {
            return new Hata(Tur.FCM_KAPALI, http, "Anlık bildirim şu an sunucuda kapalı. Uyarılar kokpitte görünmeye devam eder.");
        }
        if (http == 503 && "GOC_GEREKLI".equals(kod)) {
            return new Hata(Tur.GOC_GEREKLI, http, "Sunucu güncelleniyor. Biraz sonra yeniden deneyin.");
        }
        return new Hata(Tur.SUNUCU, http, "Sunucuda bir sorun oldu (HTTP " + http + "). Biraz sonra yeniden deneyin.");
    }

    /**
     * Bildirim kaydında sessizce geçilecek hata mı: sunucuda FCM kapalı (503 FCM_KAPALI), sunucu henüz güncellenmedi
     * (404) ya da göç eksik (503 GOC_GEREKLI). Kokpit bu hatalarla bozulmaz; kayıt sonra yeniden denenir.
     */
    static boolean bildirimSessiz(Hata h) {
        if (h == null) {
            return true;
        }
        return h.tur == Tur.FCM_KAPALI || h.tur == Tur.GOC_GEREKLI || h.http == 404;
    }

    static Hata patronDegil() {
        return new Hata(Tur.PATRON_DEGIL, 403, "Bu hesap patron değil. Ofis panelinde patron olarak işaretli hesapla giriş yapın.");
    }

    static Hata cevrimdisi() {
        return new Hata(Tur.CEVRIMDISI, 0, "Çevrimdışı: internet yok ya da sunucuya ulaşılamıyor.");
    }

    /** "Çok fazla deneme. 45 sn bekleyin." / "… 3 dk bekleyin." */
    static String cokDenemeMesaji(long bekleSn) {
        if (bekleSn <= 0) {
            return "Çok fazla deneme. Biraz bekleyip yeniden deneyin.";
        }
        if (bekleSn < 90) {
            return "Çok fazla deneme. " + bekleSn + " sn bekleyin.";
        }
        long dk = (bekleSn + 59) / 60;
        return "Çok fazla deneme. " + dk + " dk bekleyin.";
    }
}
