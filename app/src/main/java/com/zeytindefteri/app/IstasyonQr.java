package com.zeytindefteri.app;

import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Fabrika cihazı (YD13) kurulum QR doğrulaması, WebView adres sınırı ve açılış yönlendirme kuralları.
 * Saf Java'dır (android.* bağımlılığı yoktur); host testlerinde doğrudan doğrulanır.
 *
 * Kabul edilen tek kurulum QR biçimi (web/sira/yaghane/js/eslesme.js ile birebir uyumlu):
 *   https://sira.zeytindefteri.tr/kur/#d=<belirteç>.<gizli>
 * Gizli parça hiçbir log'a, dosyaya ya da tercih deposuna yazılmaz.
 */
final class IstasyonQr {

    static final String HOST = "sira.zeytindefteri.tr";
    static final String KOKEN = "https://" + HOST;
    static final String KUR_YOLU = "/kur/";
    static final String PARCA_DESENI = "[A-Za-z0-9_-]{43}";
    static final String HATA_GECERSIZ = "Bu bir Zeytin Defteri kurulum kodu değil.";
    static final String UA_ONEK = " ZeytinDefteriIstasyon/";
    static final String HEDEF_ISTASYON = "ISTASYON";
    static final String HEDEF_NORMAL = "NORMAL";

    private static final Pattern PARCA_REGEX = Pattern.compile("^" + PARCA_DESENI + "$");
    /**
     * Cloudflare statik dosyaları ".html" olmadan sunar (/yaghane/ofis.html → 307 → /yaghane/ofis);
     * WebView'in vardığı son adres uzantısız olur. İki biçim de istasyon sayfasıdır.
     */
    private static final String[] ISTASYON_YOLLARI = {
        "/yaghane/ofis.html",
        "/yaghane/ofis",
        "/yaghane/havuzcu.html",
        "/yaghane/havuzcu",
        "/yaghane/tv.html",
        "/yaghane/tv"
    };
    private static final String[] GUVENLI_DIS_SEMALAR = {
        "https://",
        "http://",
        "tel:",
        "sms:",
        "mailto:"
    };

    private IstasyonQr() {
    }

    /**
     * Kurulum QR metnini doğrular. Geçerliyse normalleştirilmiş tam kurulum adresini,
     * geçersizse null döner.
     */
    static String dogrula(String ham) {
        if (ham == null) {
            return null;
        }
        String s = ham.trim();
        if (s.isEmpty() || kontrolVeyaBoslukVarMi(s)) {
            return null;
        }
        if (s.length() <= 8 || !s.substring(0, 8).equalsIgnoreCase("https://")) {
            return null;
        }
        String kalan = s.substring(8);
        int bolu = kalan.indexOf('/');
        if (bolu <= 0) {
            return null;
        }
        String yetki = kalan.substring(0, bolu);
        if (yetki.indexOf('@') >= 0 || yetki.indexOf(':') >= 0) {
            return null;
        }
        if (!HOST.equalsIgnoreCase(yetki)) {
            return null;
        }
        String devam = kalan.substring(bolu);
        int diyez = devam.indexOf('#');
        if (diyez < 0) {
            return null;
        }
        String yolVeSorgu = devam.substring(0, diyez);
        if (!KUR_YOLU.equals(yolVeSorgu)) {
            return null;
        }
        String parca = devam.substring(diyez + 1);
        if (!parca.startsWith("d=")) {
            return null;
        }
        String deger = parca.substring(2);
        if (deger.indexOf('&') >= 0 || deger.indexOf('#') >= 0) {
            return null;
        }
        int nokta = deger.indexOf('.');
        if (nokta <= 0 || nokta != deger.lastIndexOf('.')) {
            return null;
        }
        String belirtec = deger.substring(0, nokta);
        String gizli = deger.substring(nokta + 1);
        if (!gecerliParca(belirtec) || !gecerliParca(gizli)) {
            return null;
        }
        return KOKEN + KUR_YOLU + "#d=" + belirtec + "." + gizli;
    }

    /** WebView içinde gezinmesine izin verilen tek köken: https://sira.zeytindefteri.tr. */
    static boolean izinliAdresMi(String url) {
        if (url == null) {
            return false;
        }
        String s = url.trim();
        if (s.length() < 8 || kontrolVeyaBoslukVarMi(s)) {
            return false;
        }
        if (!s.substring(0, 8).equalsIgnoreCase("https://")) {
            return false;
        }
        String kalan = s.substring(8);
        if (kalan.indexOf('\\') >= 0) {
            return false;
        }
        int bitis = yetkiSonu(kalan);
        String yetki = bitis < 0 ? kalan : kalan.substring(0, bitis);
        if (yetki.isEmpty() || yetki.indexOf('@') >= 0) {
            return false;
        }
        if (bitis >= 0 && kalan.charAt(bitis) != '/' && kalan.charAt(bitis) != '?' && kalan.charAt(bitis) != '#') {
            return false;
        }
        String kucukYetki = yetki.toLowerCase(Locale.ROOT);
        if (HOST.equals(kucukYetki)) {
            return true;
        }
        return (HOST + ":443").equals(kucukYetki);
    }

    /**
     * WebView dışına yönlendirilebilecek güvenli bağlantılar (WhatsApp, tel:, sms:, mailto:, web).
     * javascript:, file:, content:, intent:, data: gibi tehlikeli şemalar engellenir.
     */
    static boolean guvenliDisBaglantiMi(String url) {
        if (url == null) {
            return false;
        }
        String s = url.trim();
        if (s.isEmpty() || kontrolVeyaBoslukVarMi(s)) {
            return false;
        }
        String kucuk = s.toLowerCase(Locale.ROOT);
        for (String sema : GUVENLI_DIS_SEMALAR) {
            if (kucuk.startsWith(sema) && s.length() > sema.length()) {
                return true;
            }
        }
        return false;
    }

    /**
     * Verilen adres kurulu bir istasyon sayfasıysa (/yaghane/ofis.html, havuzcu.html, tv.html)
     * gizli parça içermeyen göreli yolu (yol + isteğe bağlı sorgu/hash) döner; değilse null.
     */
    static String istasyonYoluCikar(String url) {
        if (!izinliAdresMi(url)) {
            return null;
        }
        String s = url.trim();
        String kalan = s.substring(8);
        int bitis = yetkiSonu(kalan);
        if (bitis < 0 || kalan.charAt(bitis) != '/') {
            return null;
        }
        String goreli = kalan.substring(bitis);
        int diyez = goreli.indexOf('#');
        String hash = diyez >= 0 ? goreli.substring(diyez + 1) : "";
        if (gizliParcaVarMi(hash)) {
            return null;
        }
        String on = diyez >= 0 ? goreli.substring(0, diyez) : goreli;
        int soru = on.indexOf('?');
        String yol = soru >= 0 ? on.substring(0, soru) : on;
        if (!istasyonSayfasiMi(yol)) {
            return null;
        }
        return goreli;
    }

    /** Sunucu 401 CIHAZ_IPTAL sonrası web'in yönlendirdiği /kur/?iptal=1 adresi mi. */
    static boolean iptalAdresiMi(String url) {
        if (!izinliAdresMi(url)) {
            return false;
        }
        String s = url.trim();
        String kalan = s.substring(8);
        int bitis = yetkiSonu(kalan);
        if (bitis < 0 || kalan.charAt(bitis) != '/') {
            return false;
        }
        String goreli = kalan.substring(bitis);
        int diyez = goreli.indexOf('#');
        String on = diyez >= 0 ? goreli.substring(0, diyez) : goreli;
        int soru = on.indexOf('?');
        if (soru < 0) {
            return false;
        }
        String yol = on.substring(0, soru);
        if (!"/kur".equals(yol) && !KUR_YOLU.equals(yol)) {
            return false;
        }
        String sorgu = on.substring(soru + 1);
        String[] ogeler = sorgu.split("&");
        for (String oge : ogeler) {
            if ("iptal=1".equals(oge)) {
                return true;
            }
        }
        return false;
    }

    /** Kayıtlı göreli istasyon yolundan güvenli tam adresi kurar; geçersizse null. */
    static String tamAdres(String sonYol) {
        if (sonYol == null) {
            return null;
        }
        String s = sonYol.trim();
        if (!s.startsWith("/")) {
            return null;
        }
        String temiz = istasyonYoluCikar(KOKEN + s);
        if (temiz == null) {
            return null;
        }
        return KOKEN + temiz;
    }

    /**
     * Uygulama açılışında saf yönlendirme kararı: istasyon modu açık ve geçerli bir son yol varsa
     * doğrudan IstasyonActivity açılır; aksi hâlde normal karşılama/giriş akışı çalışır.
     */
    static String baslangicHedefi(boolean istasyonAcik, String sonYol) {
        if (!istasyonAcik) {
            return HEDEF_NORMAL;
        }
        if (tamAdres(sonYol) == null) {
            return HEDEF_NORMAL;
        }
        return HEDEF_ISTASYON;
    }

    /** E3: WebView User-Agent sonuna yalnız " ZeytinDefteriIstasyon/<sürüm>" ekler. */
    static String kullaniciAjanEkle(String mevcut, String surum) {
        String temel = mevcut == null ? "" : mevcut.trim();
        String s = surum == null ? "" : surum.trim();
        if (s.isEmpty()) {
            return temel;
        }
        String ek = UA_ONEK + s;
        if (temel.contains(ek)) {
            return temel;
        }
        return temel + ek;
    }

    private static boolean gecerliParca(String parca) {
        if (parca == null) {
            return false;
        }
        return PARCA_REGEX.matcher(parca).matches();
    }

    private static boolean istasyonSayfasiMi(String yol) {
        for (String izinli : ISTASYON_YOLLARI) {
            if (izinli.equals(yol)) {
                return true;
            }
        }
        return false;
    }

    private static boolean gizliParcaVarMi(String hash) {
        if (hash == null || hash.isEmpty()) {
            return false;
        }
        String[] ogeler = hash.split("&");
        for (String oge : ogeler) {
            if (oge.startsWith("d=")) {
                return true;
            }
        }
        return false;
    }

    private static boolean kontrolVeyaBoslukVarMi(String s) {
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c <= 0x20 || c == 0x7F) {
                return true;
            }
        }
        return false;
    }

    private static int yetkiSonu(String kalan) {
        int en = -1;
        char[] ayiricilar = {'/', '?', '#'};
        for (char a : ayiricilar) {
            int idx = kalan.indexOf(a);
            if (idx >= 0 && (en < 0 || idx < en)) {
                en = idx;
            }
        }
        return en;
    }
}
