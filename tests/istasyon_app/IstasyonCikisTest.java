package com.zeytindefteri.app;

/**
 * YD45 İş 1 host testleri: istasyon çıkışında kuyruk sayısı çözümleme, onay metinleri ve yeniden okuma kararı.
 */
final class IstasyonCikisTest {

    private static int gecen;

    private IstasyonCikisTest() {
    }

    private static void kontrol(boolean kosul, String aciklama) {
        if (!kosul) {
            throw new AssertionError("BAŞARISIZ: " + aciklama);
        }
        gecen++;
    }

    private static void esit(Object beklenen, Object gercek, String aciklama) {
        boolean ayni = beklenen == null ? gercek == null : beklenen.equals(gercek);
        if (!ayni) {
            throw new AssertionError("BAŞARISIZ: " + aciklama + " | beklenen=" + beklenen + " gerçek=" + gercek);
        }
        gecen++;
    }

    public static void main(String[] args) {
        // 1. cevapCoz: geçerli sayılar ve bozuk cevaplar
        esit(0, IstasyonCikis.cevapCoz("0"), "cevap 0");
        esit(1, IstasyonCikis.cevapCoz("1"), "cevap 1");
        esit(3, IstasyonCikis.cevapCoz("3"), "cevap 3");
        esit(12, IstasyonCikis.cevapCoz("  12  "), "boşluklu tam sayı");
        esit(IstasyonCikis.OKUNAMADI, IstasyonCikis.cevapCoz(null), "null cevap okunamadı");
        esit(IstasyonCikis.OKUNAMADI, IstasyonCikis.cevapCoz(""), "boş cevap okunamadı");
        esit(IstasyonCikis.OKUNAMADI, IstasyonCikis.cevapCoz("null"), "JS null okunamadı");
        esit(IstasyonCikis.OKUNAMADI, IstasyonCikis.cevapCoz("undefined"), "JS undefined okunamadı");
        esit(IstasyonCikis.OKUNAMADI, IstasyonCikis.cevapCoz("-1"), "eksi sayı okunamadı");
        esit(IstasyonCikis.OKUNAMADI, IstasyonCikis.cevapCoz("-0"), "eksi sıfır okunamadı");
        esit(IstasyonCikis.OKUNAMADI, IstasyonCikis.cevapCoz("3.5"), "ondalık okunamadı");
        esit(IstasyonCikis.OKUNAMADI, IstasyonCikis.cevapCoz("\"0\""), "tırnaklı metin okunamadı");
        esit(IstasyonCikis.OKUNAMADI, IstasyonCikis.cevapCoz("{}"), "JSON nesne okunamadı");
        esit(IstasyonCikis.OKUNAMADI, IstasyonCikis.cevapCoz("bozuk"), "bozuk cevap okunamadı");
        esit(IstasyonCikis.OKUNAMADI, IstasyonCikis.cevapCoz("999999999999999999"), "taşan sayı okunamadı");

        // 2. Sayı 0 → bugünkü tek aşamalı onay
        IstasyonCikis.OnayMetni sifir = IstasyonCikis.onayKur(0);
        esit(IstasyonCikis.Tur.NORMAL, sifir.tur, "0 → normal tür");
        kontrol(!sifir.ikiAsamali, "0 → tek aşamalı");
        esit("İstasyon modundan çık", sifir.baslik, "0 başlık");
        esit("Bu cihaz fabrikadan çıkarılacak. Patronun bilgisi var mı?", sifir.metin, "0 metin");
        esit("Çık", sifir.anaDugme, "0 ana düğme");
        esit("Vazgeç", sifir.ikinciDugme, "0 ikinci düğme");

        // 3. Sayı 1 → iki aşamalı uyarı
        IstasyonCikis.OnayMetni bir = IstasyonCikis.onayKur(1);
        esit(IstasyonCikis.Tur.UYARI, bir.tur, "1 → uyarı türü");
        kontrol(bir.ikiAsamali, "1 → iki aşamalı");
        esit("Gönderilmemiş 1 kayıt var", bir.baslik, "1 başlık");
        esit("Çıkarsan bu kayıtlar silinir ve geri gelmez. İnterneti aç, kayıtlar gönderilince çık.", bir.metin, "1 metin");
        esit("Geri dön", bir.anaDugme, "1 ana düğme");
        esit("Yine de çık", bir.ikinciDugme, "1 ikinci düğme");
        esit("1 kayıt silinecek. Emin misin?", bir.sonMetin, "1 ikinci adım metin");
        esit("Geri dön", bir.sonAnaDugme, "1 ikinci adım ana düğme");
        esit("Sil ve çık", bir.sonIkinciDugme, "1 ikinci adım ikinci düğme");

        // 4. Sayı 3 → iki aşamalı uyarı
        IstasyonCikis.OnayMetni uc = IstasyonCikis.onayKur(3);
        esit(IstasyonCikis.Tur.UYARI, uc.tur, "3 → uyarı türü");
        kontrol(uc.ikiAsamali, "3 → iki aşamalı");
        esit("Gönderilmemiş 3 kayıt var", uc.baslik, "3 başlık");
        esit("Çıkarsan bu kayıtlar silinir ve geri gelmez. İnterneti aç, kayıtlar gönderilince çık.", uc.metin, "3 metin");
        esit("Geri dön", uc.anaDugme, "3 ana düğme");
        esit("Yine de çık", uc.ikinciDugme, "3 ikinci düğme");
        esit("3 kayıt silinecek. Emin misin?", uc.sonMetin, "3 ikinci adım metin");
        esit("Geri dön", uc.sonAnaDugme, "3 ikinci adım ana düğme");
        esit("Sil ve çık", uc.sonIkinciDugme, "3 ikinci adım ikinci düğme");

        // 5. Okunamadı → 0 sayılmaz, iki aşamalı onay
        IstasyonCikis.OnayMetni okunamadi = IstasyonCikis.onayKur(IstasyonCikis.OKUNAMADI);
        esit(IstasyonCikis.Tur.OKUNAMADI, okunamadi.tur, "okunamadı türü");
        kontrol(okunamadi.ikiAsamali, "okunamadı iki aşamalı");
        kontrol(okunamadi.metin.contains("Gönderilmemiş kayıt olup olmadığı okunamadı."), "okunamadı metni");
        esit("Geri dön", okunamadi.anaDugme, "okunamadı ana düğme");
        esit("Yine de çık", okunamadi.ikinciDugme, "okunamadı ikinci düğme");
        kontrol(okunamadi.sonMetin.contains("Gönderilmemiş kayıt olup olmadığı okunamadı."), "okunamadı son metin");
        esit("Geri dön", okunamadi.sonAnaDugme, "okunamadı son ana düğme");
        esit("Sil ve çık", okunamadi.sonIkinciDugme, "okunamadı son ikinci düğme");

        // 6. Onay sırasında sayı değişimi (silmeden hemen önce yeniden okuma)
        kontrol(!IstasyonCikis.yenidenSorulmaliMi(0, 0), "0 -> 0: yeniden sorulmaz");
        kontrol(IstasyonCikis.yenidenSorulmaliMi(0, 1), "0 -> 1: artış, yeniden sorulur");
        kontrol(IstasyonCikis.yenidenSorulmaliMi(0, IstasyonCikis.OKUNAMADI), "0 -> okunamadı: yeniden sorulur");
        kontrol(!IstasyonCikis.yenidenSorulmaliMi(3, 3), "3 -> 3: aynı, yeniden sorulmaz");
        kontrol(!IstasyonCikis.yenidenSorulmaliMi(3, 1), "3 -> 1: azaldı, yeniden sorulmaz");
        kontrol(!IstasyonCikis.yenidenSorulmaliMi(3, 0), "3 -> 0: temizlendi, yeniden sorulmaz");
        kontrol(IstasyonCikis.yenidenSorulmaliMi(1, 3), "1 -> 3: artış, yeniden sorulur");
        kontrol(IstasyonCikis.yenidenSorulmaliMi(3, IstasyonCikis.OKUNAMADI), "3 -> okunamadı: yeniden sorulur");
        kontrol(!IstasyonCikis.yenidenSorulmaliMi(IstasyonCikis.OKUNAMADI, IstasyonCikis.OKUNAMADI),
                "okunamadı -> okunamadı: iki adım onaylandı, sonsuz döngü yok");
        kontrol(!IstasyonCikis.yenidenSorulmaliMi(IstasyonCikis.OKUNAMADI, 0),
                "okunamadı -> 0: artık temiz, yeniden sorulmaz");
        kontrol(IstasyonCikis.yenidenSorulmaliMi(IstasyonCikis.OKUNAMADI, 2),
                "okunamadı -> 2: somut sayı çıktı, yeniden sorulur");

        // 7. JS sorgu sabitleri
        kontrol(IstasyonCikis.KUYRUK_SAYISI_JS.contains("zs_kuyruk")
                && IstasyonCikis.KUYRUK_SAYISI_JS.contains("zs_ofis_kuyruk")
                && IstasyonCikis.KUYRUK_SAYISI_JS.contains("Array.isArray")
                && IstasyonCikis.KUYRUK_SAYISI_JS.contains("d.length"),
                "JS yalnız iki kuyruk dizisinin uzunluğunu okur");
        esit(2_000L, IstasyonCikis.OKUMA_ZAMAN_ASIMI_MS, "okuma zaman aşımı 2 saniye");

        // 8. YD45 İş 2: Escape keydown geri tuşu kararı
        kontrol(IstasyonCikis.geriUyariGosterilsinMi("\"islenmedi\""), "islenmedi -> uyarı gösterilir");
        kontrol(!IstasyonCikis.geriUyariGosterilsinMi("\"islendi\""), "islendi -> uyarı gösterilmez");
        kontrol(!IstasyonCikis.geriUyariGosterilsinMi("\"belirsiz\""), "belirsiz -> uyarı gösterilmez");
        kontrol(!IstasyonCikis.geriUyariGosterilsinMi(null), "null -> uyarı gösterilmez");
        kontrol(!IstasyonCikis.geriUyariGosterilsinMi("null"), "JS null -> uyarı gösterilmez");
        kontrol(!IstasyonCikis.geriUyariGosterilsinMi(""), "boş -> uyarı gösterilmez");
        kontrol(IstasyonCikis.GERI_ESCAPE_JS.contains("KeyboardEvent")
                && IstasyonCikis.GERI_ESCAPE_JS.contains("Escape")
                && IstasyonCikis.GERI_ESCAPE_JS.contains("bubbles:true")
                && IstasyonCikis.GERI_ESCAPE_JS.contains("cancelable:true")
                && IstasyonCikis.GERI_ESCAPE_JS.contains("defaultPrevented"),
                "Escape JS olayı bubbles ve cancelable true ile gönderilir");

        System.out.println("PASS: " + gecen + " IstasyonCikis testi");
    }
}
