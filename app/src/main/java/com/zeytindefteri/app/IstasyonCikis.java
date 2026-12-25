package com.zeytindefteri.app;

/**
 * İstasyon modundan çıkışta çevrimdışı kuyruk kontrolü karar ve metin kuralları (YD45, saf Java).
 *
 * android.* bağımlılığı yoktur; host testlerinde doğrudan doğrulanır.
 * Kuyruk kayıtlarının içeriği okunmaz ve loglanmaz; yalnız localStorage'daki "zs_kuyruk" ve
 * "zs_ofis_kuyruk" JSON dizilerinin toplam uzunluğu (sayı) değerlendirilir.
 */
final class IstasyonCikis {

    static final int OKUNAMADI = -1;
    static final long OKUMA_ZAMAN_ASIMI_MS = 2_000L;
    static final String KUYRUK_ANAHTAR_HAVUZ = "zs_kuyruk";
    static final String KUYRUK_ANAHTAR_OFIS = "zs_ofis_kuyruk";

    /**
     * WebView içinde çalıştırılan salt okunur JS: iki dizinin yalnız toplam uzunluğunu döner.
     * Anahtar yoksa 0 sayılır; localStorage kapalıysa, JSON bozuksa ya da dizi değilse -1 döner.
     */
    static final String KUYRUK_SAYISI_JS =
            "(function(){"
            + "try{"
            + "if(!window.localStorage){return -1;}"
            + "var ks=[\"" + KUYRUK_ANAHTAR_HAVUZ + "\",\"" + KUYRUK_ANAHTAR_OFIS + "\"];"
            + "var n=0;"
            + "for(var i=0;i<ks.length;i++){"
            + "var v=window.localStorage.getItem(ks[i]);"
            + "if(v===null){continue;}"
            + "var d=JSON.parse(v);"
            + "if(!Array.isArray(d)){return -1;}"
            + "n+=d.length;"
            + "}"
            + "return n;"
            + "}catch(e){return -1;}"
            + "})()";

    /**
     * İstasyon modu açıkken geri tuşunda sayfaya gönderilen Escape keydown olayı (YD45 İş 2).
     * - ofis.js (eski görünüm / kantar) ve panel.js + yardimPanel.js (yeni görünüm) bir şey kapattığında
     *   preventDefault() çağırır; defaultPrevented true ise "islendi" döner.
     * - havuzcu.js ve tv.js preventDefault() çağırmadığı için defaultPrevented false iken "belirsiz" döner.
     * - Kantar istasyonu yeni görünümde klavye kısayolunu dinlemez (panel.js kantarKilitli). Bu yüzden ekrandaki
     *   "Vazgeç" (sonuç ekranında ana ekran) düğmesine basılır: form doluysa web kendi onayını sorar. Onay açıkken geri
     *   tuşu "kal" demektir. Kayıt gönderilirken düğme kilitlidir, geri tuşu bir şey yapmaz. K1'de "islenmedi" döner.
     * - Yalnız ofis sayfasında sayfa tamamlanmış, açık dialog yok ve kantar/yeni-panel çakışması yokken
     *   defaultPrevented false ise "islenmedi" döner.
     */
    static final String GERI_ESCAPE_JS =
            "(function(){"
            + "try{"
            + "var ev=new KeyboardEvent(\"keydown\",{"
            + "key:\"Escape\","
            + "code:\"Escape\","
            + "keyCode:27,"
            + "which:27,"
            + "bubbles:true,"
            + "cancelable:true"
            + "});"
            + "var aktif=document.activeElement;"
            + "var hedef=(aktif&&aktif.isConnected)?aktif:document;"
            + "hedef.dispatchEvent(ev);"
            + "if(ev.defaultPrevented){return \"islendi\";}"
            + "var kantar=document.documentElement.classList.contains(\"kantar-istasyon-acik\")"
            + "?document.getElementById(\"kantar-istasyon\"):null;"
            + "if(kantar){"
            + "var d=kantar.querySelector(\"[data-ki-eylem=vazgec-hayir],[data-ts-eylem=vazgec-iptal]\")"
            + "||kantar.querySelector(\"[data-ki-eylem=vazgec],[data-ki-eylem=k5-ana]\");"
            + "if(d){"
            + "if(d.disabled){return \"belirsiz\";}"
            + "d.click();"
            + "return \"islendi\";"
            + "}"
            + "return kantar.getAttribute(\"data-ki-ekran\")===\"K1\"?\"islenmedi\":\"belirsiz\";"
            + "}"
            + "var yol=String((window.location&&window.location.pathname)||\"\");"
            + "var ofisSayfasi=yol===\"/yaghane/ofis\"||yol===\"/yaghane/ofis.html\";"
            + "if(!ofisSayfasi){return \"belirsiz\";}"
            + "if(document.readyState!==\"complete\"){return \"belirsiz\";}"
            + "if(document.querySelector&&document.querySelector(\"dialog[open]\")){return \"belirsiz\";}"
            + "var kok=document.documentElement;"
            + "if(kok&&kok.classList&&kok.classList.contains(\"yeni-panel\")){"
            + "if(!kok.classList.contains(\"panel-hazir\")||kok.classList.contains(\"cihaz-rol-kantar\")){"
            + "return \"belirsiz\";"
            + "}"
            + "}"
            + "return \"islenmedi\";"
            + "}catch(e){return \"belirsiz\";}"
            + "})()";

    enum Tur {
        NORMAL,
        UYARI,
        OKUNAMADI
    }

    static final class OnayMetni {
        final Tur tur;
        final boolean ikiAsamali;
        final String baslik;
        final String metin;
        final String anaDugme;
        final String ikinciDugme;
        final String sonBaslik;
        final String sonMetin;
        final String sonAnaDugme;
        final String sonIkinciDugme;

        private OnayMetni(
                Tur tur,
                boolean ikiAsamali,
                String baslik,
                String metin,
                String anaDugme,
                String ikinciDugme,
                String sonBaslik,
                String sonMetin,
                String sonAnaDugme,
                String sonIkinciDugme) {
            this.tur = tur;
            this.ikiAsamali = ikiAsamali;
            this.baslik = baslik;
            this.metin = metin;
            this.anaDugme = anaDugme;
            this.ikinciDugme = ikinciDugme;
            this.sonBaslik = sonBaslik;
            this.sonMetin = sonMetin;
            this.sonAnaDugme = sonAnaDugme;
            this.sonIkinciDugme = sonIkinciDugme;
        }
    }

    private IstasyonCikis() {
    }

    /**
     * WebView.evaluateJavascript yanıtını çözümler.
     * Yalnız eksi olmayan tam sayı metni ("0", "1", "3"…) geçerlidir; başka her şey OKUNAMADI (-1) döner.
     */
    static int cevapCoz(String ham) {
        if (ham == null) {
            return OKUNAMADI;
        }
        String s = ham.trim();
        if (s.isEmpty()) {
            return OKUNAMADI;
        }
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c < '0' || c > '9') {
                return OKUNAMADI;
            }
        }
        try {
            return Integer.parseInt(s);
        } catch (NumberFormatException e) {
            return OKUNAMADI;
        }
    }

    /** Okunan kuyruk sayısına göre çıkış onay penceresi metinlerini kurar. */
    static OnayMetni onayKur(int sayi) {
        if (sayi == 0) {
            return new OnayMetni(
                    Tur.NORMAL,
                    false,
                    "İstasyon modundan çık",
                    "Bu cihaz fabrikadan çıkarılacak. Patronun bilgisi var mı?",
                    "Çık",
                    "Vazgeç",
                    null,
                    null,
                    null,
                    null
            );
        }
        if (sayi > 0) {
            return new OnayMetni(
                    Tur.UYARI,
                    true,
                    "Gönderilmemiş " + sayi + " kayıt var",
                    "Çıkarsan bu kayıtlar silinir ve geri gelmez. İnterneti aç, kayıtlar gönderilince çık.",
                    "Geri dön",
                    "Yine de çık",
                    "Emin misin?",
                    sayi + " kayıt silinecek. Emin misin?",
                    "Geri dön",
                    "Sil ve çık"
            );
        }
        return new OnayMetni(
                Tur.OKUNAMADI,
                true,
                "Gönderilmemiş kayıt okunamadı",
                "Gönderilmemiş kayıt olup olmadığı okunamadı. Çıkarsan varsa gönderilmemiş kayıtlar silinir "
                        + "ve geri gelmez. İnterneti açıp sayfayı yeniledikten sonra çık.",
                "Geri dön",
                "Yine de çık",
                "Emin misin?",
                "Gönderilmemiş kayıt olup olmadığı okunamadı. Çıkarsan varsa kayıtlar silinecek. Emin misin?",
                "Geri dön",
                "Sil ve çık"
        );
    }

    /**
     * Silmeden hemen önce yapılan ikinci okumada yeniden onay gerekip gerekmediğini belirler.
     * Sayı arttıysa, önceden okunabiliyorken artık okunamıyorsa ya da okunamazken 1+ kayıt göründüyse true.
     * Okunamıyor iken hâlâ okunamıyorsa kullanıcı iki aşamalı onayı verdiği için sonsuz döngüye girmez (false).
     */
    static boolean yenidenSorulmaliMi(int oncekiSayi, int yeniSayi) {
        int eski = oncekiSayi < 0 ? OKUNAMADI : oncekiSayi;
        int yeni = yeniSayi < 0 ? OKUNAMADI : yeniSayi;
        if (yeni == OKUNAMADI) {
            return eski != OKUNAMADI;
        }
        if (eski == OKUNAMADI) {
            return yeni > 0;
        }
        return yeni > eski;
    }

    /**
     * Escape keydown sonrası evaluateJavascript yanıtından patron onayı uyarısı gerekip gerekmediğini döner.
     * Yalnız kesin işlenmediği ("\"islenmedi\"") durumda true; işlendiyse ya da belirsizse false.
     */
    static boolean geriUyariGosterilsinMi(String ham) {
        if (ham == null) {
            return false;
        }
        return "\"islenmedi\"".equals(ham.trim());
    }
}
