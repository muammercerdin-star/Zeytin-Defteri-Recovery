package com.zeytindefteri.app;

/**
 * YD13 saf Java host testleri (Android runtime yok):
 *  - Kurulum QR doğrulaması (geçerli / geçersiz örnekler)
 *  - Açılış yönlendirmesi (istasyon modu açık / kapalı / geçersiz yol)
 *  - WebView köken kilidi, güvenli dış bağlantılar, istasyon yolu çıkarma, iptal adresi ve E3 User-Agent
 */
public final class IstasyonQrTest {

    private static final String B43 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijk0123_-";
    private static final String G43 = "0123456789abcdefghijklmnopqrstuvwxyzABCDE_-";
    private static final String GECERLI_QR = "https://sira.zeytindefteri.tr/kur/#d=" + B43 + "." + G43;

    private static int gecti;

    private IstasyonQrTest() {
    }

    private static void kontrol(boolean kosul, String aciklama) {
        if (!kosul) {
            throw new AssertionError("BAŞARISIZ: " + aciklama);
        }
        gecti++;
    }

    public static void main(String[] args) {
        qrDogrulamaTestleri();
        baslangicYonlendirmeTestleri();
        webviewSinirTestleri();
        iptalVeIstasyonYoluTestleri();
        kullaniciAjaniTestleri();
        System.out.println("PASS: " + gecti + " YD13 istasyon QR ve yönlendirme kontrolü");
    }

    private static void qrDogrulamaTestleri() {
        kontrol(GECERLI_QR.equals(IstasyonQr.dogrula(GECERLI_QR)), "geçerli kurulum QR'ı kabul edilir");
        kontrol(
                GECERLI_QR.equals(IstasyonQr.dogrula("  " + GECERLI_QR + "\n")),
                "baştaki/sondaki boşluk kırpılır"
        );
        kontrol(
                GECERLI_QR.equals(IstasyonQr.dogrula("HTTPS://SIRA.ZEYTINDEFTERI.TR/kur/#d=" + B43 + "." + G43)),
                "büyük harf şema/host normalleştirilir"
        );

        kontrol(IstasyonQr.dogrula(null) == null, "null reddedilir");
        kontrol(IstasyonQr.dogrula("") == null, "boş metin reddedilir");
        kontrol(IstasyonQr.dogrula("   ") == null, "yalnız boşluk reddedilir");

        // Başka alan adı ve host kandırmaları
        kontrol(
                IstasyonQr.dogrula("https://example.com/kur/#d=" + B43 + "." + G43) == null,
                "başka alan adı reddedilir"
        );
        kontrol(
                IstasyonQr.dogrula("https://zeytindefteri.tr/kur/#d=" + B43 + "." + G43) == null,
                "kök alan adı (sira. yok) reddedilir"
        );
        kontrol(
                IstasyonQr.dogrula("https://sira.zeytindefteri.tr.evil.com/kur/#d=" + B43 + "." + G43) == null,
                "son ek host kandırması reddedilir"
        );
        kontrol(
                IstasyonQr.dogrula("https://evil.sira.zeytindefteri.tr/kur/#d=" + B43 + "." + G43) == null,
                "alt alan adı reddedilir"
        );
        kontrol(
                IstasyonQr.dogrula("https://sira.zeytindefteri.tr@evil.com/kur/#d=" + B43 + "." + G43) == null,
                "userinfo (@) reddedilir"
        );
        kontrol(
                IstasyonQr.dogrula("https://sira.zeytindefteri.tr:8443/kur/#d=" + B43 + "." + G43) == null,
                "özel port reddedilir"
        );
        kontrol(
                IstasyonQr.dogrula("https://sira.zeytindefteri.tr:443/kur/#d=" + B43 + "." + G43) == null,
                "açık port yazılı QR reddedilir"
        );

        // http şeması
        kontrol(
                IstasyonQr.dogrula("http://sira.zeytindefteri.tr/kur/#d=" + B43 + "." + G43) == null,
                "http şeması reddedilir"
        );

        // #d= boş veya eksik
        kontrol(IstasyonQr.dogrula("https://sira.zeytindefteri.tr/kur/#d=") == null, "boş #d= reddedilir");
        kontrol(IstasyonQr.dogrula("https://sira.zeytindefteri.tr/kur/#") == null, "boş # reddedilir");
        kontrol(IstasyonQr.dogrula("https://sira.zeytindefteri.tr/kur/") == null, "hash olmayan /kur/ reddedilir");
        kontrol(
                IstasyonQr.dogrula("https://sira.zeytindefteri.tr/kur/#x=" + B43 + "." + G43) == null,
                "yanlış hash anahtarı reddedilir"
        );

        // #d= içinde nokta yok / fazla nokta / boş taraf
        kontrol(
                IstasyonQr.dogrula("https://sira.zeytindefteri.tr/kur/#d=" + B43) == null,
                "#d= içinde nokta yok reddedilir"
        );
        kontrol(
                IstasyonQr.dogrula("https://sira.zeytindefteri.tr/kur/#d=" + B43 + G43) == null,
                "noktasız 86 karakter reddedilir"
        );
        kontrol(
                IstasyonQr.dogrula("https://sira.zeytindefteri.tr/kur/#d=" + B43 + "." + G43 + ".ek") == null,
                "birden fazla nokta reddedilir"
        );
        kontrol(
                IstasyonQr.dogrula("https://sira.zeytindefteri.tr/kur/#d=." + G43) == null,
                "boş belirteç reddedilir"
        );
        kontrol(
                IstasyonQr.dogrula("https://sira.zeytindefteri.tr/kur/#d=" + B43 + ".") == null,
                "boş gizli parça reddedilir"
        );

        // Uzunluk ve karakter kontrolü (tam 43 karakter b64u)
        kontrol(
                IstasyonQr.dogrula("https://sira.zeytindefteri.tr/kur/#d=" + B43.substring(1) + "." + G43) == null,
                "42 karakterlik belirteç reddedilir"
        );
        kontrol(
                IstasyonQr.dogrula("https://sira.zeytindefteri.tr/kur/#d=" + B43 + "A." + G43) == null,
                "44 karakterlik belirteç reddedilir"
        );
        kontrol(
                IstasyonQr.dogrula("https://sira.zeytindefteri.tr/kur/#d=" + B43 + "." + G43.substring(0, 42) + "+") == null,
                "b64u dışı '+' karakteri reddedilir"
        );
        kontrol(
                IstasyonQr.dogrula("https://sira.zeytindefteri.tr/kur/#d=" + B43 + "." + G43 + "&foo=1") == null,
                "ek fragment parametresi reddedilir"
        );

        // Ek yol ve sorgu
        kontrol(
                IstasyonQr.dogrula("https://sira.zeytindefteri.tr/kur/ek/#d=" + B43 + "." + G43) == null,
                "ek yol (/kur/ek/) reddedilir"
        );
        kontrol(
                IstasyonQr.dogrula("https://sira.zeytindefteri.tr/kur/index.html#d=" + B43 + "." + G43) == null,
                "/kur/index.html ek yolu reddedilir"
        );
        kontrol(
                IstasyonQr.dogrula("https://sira.zeytindefteri.tr/kur#d=" + B43 + "." + G43) == null,
                "eğik çizgisiz /kur reddedilir"
        );
        kontrol(
                IstasyonQr.dogrula("https://sira.zeytindefteri.tr/yaghane/#d=" + B43 + "." + G43) == null,
                "/yaghane/ yolu reddedilir"
        );
        kontrol(
                IstasyonQr.dogrula("https://sira.zeytindefteri.tr/kur/?x=1#d=" + B43 + "." + G43) == null,
                "sorgu parametreli /kur/ reddedilir"
        );
        kontrol(
                IstasyonQr.dogrula("https://sira.zeytindefteri.tr/kur/#d=" + B43 + " ." + G43) == null,
                "iç boşluk reddedilir"
        );
    }

    private static void baslangicYonlendirmeTestleri() {
        kontrol(
                IstasyonQr.HEDEF_ISTASYON.equals(
                        IstasyonQr.baslangicHedefi(true, "/yaghane/ofis.html?gorunum=yeni#kantar")
                ),
                "istasyon modu açık + kantar yolu → ISTASYON"
        );
        kontrol(
                IstasyonQr.HEDEF_ISTASYON.equals(IstasyonQr.baslangicHedefi(true, "/yaghane/havuzcu.html")),
                "istasyon modu açık + havuzcu yolu → ISTASYON"
        );
        kontrol(
                IstasyonQr.HEDEF_ISTASYON.equals(IstasyonQr.baslangicHedefi(true, "/yaghane/tv.html")),
                "istasyon modu açık + tv yolu → ISTASYON"
        );
        kontrol(
                IstasyonQr.HEDEF_ISTASYON.equals(IstasyonQr.baslangicHedefi(true, "/yaghane/ofis.html")),
                "istasyon modu açık + ofis yolu → ISTASYON"
        );
        kontrol(
                IstasyonQr.HEDEF_NORMAL.equals(
                        IstasyonQr.baslangicHedefi(false, "/yaghane/ofis.html?gorunum=yeni#kantar")
                ),
                "istasyon modu kapalı → NORMAL"
        );
        kontrol(
                IstasyonQr.HEDEF_NORMAL.equals(IstasyonQr.baslangicHedefi(true, "")),
                "istasyon modu açık ama yol boş → NORMAL"
        );
        kontrol(
                IstasyonQr.HEDEF_NORMAL.equals(IstasyonQr.baslangicHedefi(true, null)),
                "istasyon modu açık ama yol null → NORMAL"
        );
        kontrol(
                IstasyonQr.HEDEF_NORMAL.equals(IstasyonQr.baslangicHedefi(true, "/kur/")),
                "/kur/ yolu açılış istasyonu sayılmaz → NORMAL"
        );
        kontrol(
                IstasyonQr.HEDEF_NORMAL.equals(IstasyonQr.baslangicHedefi(true, "/yaghane/")),
                "/yaghane/ giriş sayfası istasyon sayılmaz → NORMAL"
        );
        kontrol(
                IstasyonQr.HEDEF_NORMAL.equals(
                        IstasyonQr.baslangicHedefi(true, "/yaghane/ofis.html#d=" + B43 + "." + G43)
                ),
                "#d= taşıyan yol reddedilir → NORMAL"
        );
        kontrol(
                IstasyonQr.HEDEF_NORMAL.equals(
                        IstasyonQr.baslangicHedefi(true, "https://evil.com/yaghane/ofis.html")
                ),
                "tam dış URL yol olarak kabul edilmez → NORMAL"
        );
    }

    private static void webviewSinirTestleri() {
        kontrol(IstasyonQr.izinliAdresMi("https://sira.zeytindefteri.tr/yaghane/ofis.html"), "kendi kökeni izinli");
        kontrol(IstasyonQr.izinliAdresMi("https://sira.zeytindefteri.tr:443/yaghane/tv.html"), "varsayılan 443 izinli");
        kontrol(IstasyonQr.izinliAdresMi("https://sira.zeytindefteri.tr"), "kök adres izinli");
        kontrol(!IstasyonQr.izinliAdresMi("http://sira.zeytindefteri.tr/yaghane/ofis.html"), "http izinli değil");
        kontrol(!IstasyonQr.izinliAdresMi("https://zeytindefteri.tr/"), "ana site WebView dışı");
        kontrol(!IstasyonQr.izinliAdresMi("https://wa.me/905321112233"), "WhatsApp WebView dışı");
        kontrol(!IstasyonQr.izinliAdresMi("https://sira.zeytindefteri.tr@evil.com/"), "@ hilesi engelli");
        kontrol(!IstasyonQr.izinliAdresMi("https://sira.zeytindefteri.tr.evil.com/"), "son ek hilesi engelli");
        kontrol(!IstasyonQr.izinliAdresMi("https://sira.zeytindefteri.tr\\evil.com"), "ters eğik çizgi engelli");
        kontrol(!IstasyonQr.izinliAdresMi("file:///etc/hosts"), "file:// engelli");
        kontrol(!IstasyonQr.izinliAdresMi("javascript:alert(1)"), "javascript: engelli");

        kontrol(IstasyonQr.guvenliDisBaglantiMi("https://wa.me/905321112233"), "WhatsApp dış uygulama izinli");
        kontrol(IstasyonQr.guvenliDisBaglantiMi("tel:+905321112233"), "tel: dış uygulama izinli");
        kontrol(IstasyonQr.guvenliDisBaglantiMi("sms:+905321112233"), "sms: dış uygulama izinli");
        kontrol(IstasyonQr.guvenliDisBaglantiMi("mailto:test@example.com"), "mailto: dış uygulama izinli");
        kontrol(IstasyonQr.guvenliDisBaglantiMi("https://zeytindefteri.tr/"), "harici https izinli");
        kontrol(!IstasyonQr.guvenliDisBaglantiMi("javascript:alert(1)"), "javascript: dışa da kapalı");
        kontrol(!IstasyonQr.guvenliDisBaglantiMi("file:///sdcard/x"), "file:// dışa da kapalı");
        kontrol(!IstasyonQr.guvenliDisBaglantiMi("content://foo/bar"), "content:// dışa da kapalı");
        kontrol(!IstasyonQr.guvenliDisBaglantiMi("intent://foo"), "intent:// dışa da kapalı");
        kontrol(!IstasyonQr.guvenliDisBaglantiMi("data:text/html,hi"), "data: dışa da kapalı");
    }

    private static void iptalVeIstasyonYoluTestleri() {
        kontrol(
                "/yaghane/ofis.html?gorunum=yeni#kantar".equals(
                        IstasyonQr.istasyonYoluCikar("https://sira.zeytindefteri.tr/yaghane/ofis.html?gorunum=yeni#kantar")
                ),
                "kantar istasyon yolu çıkarılır"
        );
        kontrol(
                "/yaghane/havuzcu.html".equals(
                        IstasyonQr.istasyonYoluCikar("https://sira.zeytindefteri.tr/yaghane/havuzcu.html")
                ),
                "havuzcu istasyon yolu çıkarılır"
        );
        kontrol(
                "/yaghane/ofis?gorunum=yeni#kantar".equals(
                        IstasyonQr.istasyonYoluCikar("https://sira.zeytindefteri.tr/yaghane/ofis?gorunum=yeni#kantar")
                ),
                "Cloudflare uzantısız kantar adresi (/yaghane/ofis) istasyon yoludur"
        );
        kontrol(
                "/yaghane/havuzcu".equals(IstasyonQr.istasyonYoluCikar("https://sira.zeytindefteri.tr/yaghane/havuzcu")),
                "Cloudflare uzantısız havuzcu adresi istasyon yoludur"
        );
        kontrol(
                IstasyonQr.HEDEF_ISTASYON.equals(IstasyonQr.baslangicHedefi(true, "/yaghane/ofis?gorunum=yeni#kantar")),
                "uzantısız kayıtlı yolla açılışta istasyon açılır"
        );
        kontrol(
                IstasyonQr.istasyonYoluCikar("https://sira.zeytindefteri.tr/yaghane/ofisx") == null,
                "benzer ama farklı yol istasyon yolu değildir"
        );
        kontrol(
                IstasyonQr.istasyonYoluCikar("https://sira.zeytindefteri.tr/kur/") == null,
                "/kur/ istasyon yolu değildir"
        );
        kontrol(
                IstasyonQr.istasyonYoluCikar(GECERLI_QR) == null,
                "kurulum QR adresi istasyon yolu değildir"
        );
        kontrol(
                IstasyonQr.istasyonYoluCikar("https://sira.zeytindefteri.tr/yaghane/") == null,
                "/yaghane/ giriş sayfası istasyon yolu değildir"
        );
        kontrol(
                IstasyonQr.istasyonYoluCikar("https://sira.zeytindefteri.tr/yaghane/ofis.html#d=" + B43 + "." + G43) == null,
                "gizli #d= içeren yol istasyon yolu olarak kabul edilmez"
        );

        kontrol(IstasyonQr.iptalAdresiMi("https://sira.zeytindefteri.tr/kur/?iptal=1"), "/kur/?iptal=1 algılanır");
        kontrol(IstasyonQr.iptalAdresiMi("https://sira.zeytindefteri.tr/kur?iptal=1"), "/kur?iptal=1 algılanır");
        kontrol(
                IstasyonQr.iptalAdresiMi("https://sira.zeytindefteri.tr/kur/?a=2&iptal=1"),
                "ek sorguyla iptal=1 algılanır"
        );
        kontrol(!IstasyonQr.iptalAdresiMi("https://sira.zeytindefteri.tr/kur/?iptal=0"), "iptal=0 iptal değildir");
        kontrol(!IstasyonQr.iptalAdresiMi("https://sira.zeytindefteri.tr/kur/"), "sorgusuz /kur/ iptal değildir");
        kontrol(
                !IstasyonQr.iptalAdresiMi("https://evil.com/kur/?iptal=1"),
                "başka alandaki iptal=1 yok sayılır"
        );
    }

    private static void kullaniciAjaniTestleri() {
        String ekli = IstasyonQr.kullaniciAjanEkle("Mozilla/5.0 Chrome/120.0", "1.7.0");
        kontrol("Mozilla/5.0 Chrome/120.0 ZeytinDefteriIstasyon/1.7.0".equals(ekli), "E3 User-Agent eki doğru");
        kontrol(ekli.equals(IstasyonQr.kullaniciAjanEkle(ekli, "1.7.0")), "E3 User-Agent iki kez eklenmez");
    }
}
