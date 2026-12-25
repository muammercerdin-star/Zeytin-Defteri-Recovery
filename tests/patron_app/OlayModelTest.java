package com.zeytindefteri.app;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** OlayModel: /olaylar cevabının okunması ve Türkçe tek satır metinler. */
public final class OlayModelTest {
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

    private static long ms(String utc) {
        return Instant.parse(utc).toEpochMilli();
    }

    public static void main(String[] args) throws Exception {
        long t1 = ms("2026-11-22T11:20:00Z");
        long t2 = ms("2026-11-22T11:25:00Z");
        long t3 = ms("2026-11-22T14:55:00Z");
        String json = "{\"olaylar\":["
                + "{\"id\":5,\"zaman\":" + t1 + ",\"kod\":\"IPTAL\",\"sira_id\":14,\"sira_no\":4,\"eski\":200,\"yeni\":null,\"kullanici_adi\":\"ofis1\"},"
                + "{\"id\":6,\"zaman\":" + t2 + ",\"kod\":\"KILO_DEGISTI\",\"sira_id\":13,\"sira_no\":3,\"eski\":390,\"yeni\":410,\"kullanici_adi\":\"ofis1\"},"
                + "{\"id\":7,\"zaman\":" + t3 + ",\"kod\":\"HAT_DURDU\",\"sira_id\":null,\"sira_no\":null,\"eski\":null,\"yeni\":null,\"kullanici_adi\":null,\"yeni_alan\":1}"
                + "],\"okunmamis\":2}";
        OlayModel m = OlayModel.oku(json);
        esit(3, m.olaylar.size(), "3 olay");
        esit(2, m.okunmamis, "okunmamış 2");
        esit(7L, m.sonId(), "son id 7");
        esit(7L, m.yenidenEskiye().get(0).id, "en yeni üstte");
        esit("Sıra 4 iptal edildi (200 kg) · ofis1 · 14:20", OlayModel.metin(m.olaylar.get(0)), "IPTAL metni");
        esit("Sıra 3 kilo değişti: 390 → 410 kg · ofis1 · 14:25", OlayModel.metin(m.olaylar.get(1)), "KILO_DEGISTI metni");
        esit("Hat durdu · 17:55", OlayModel.metin(m.olaylar.get(2)), "HAT_DURDU genel metin");

        esit("Sıra 2 · Tarife altı ücret · ofis2 · 14:20", metin(9, t1, "TARIFE_ALTI", 2, null, null, "ofis2"), "TARIFE_ALTI");
        esit("Kasa kaydı silindi · ofis1 · 14:20", metin(10, t1, "KASA_SILINDI", null, null, null, "ofis1"), "KASA_SILINDI");
        esit("Sıra 7 randıman düşük: 6,1 kg/lt (7 günlük ort. 5,0) · 14:25", metin(11, t2, "RANDIMAN", 7, 5.0, 6.1, null), "RANDIMAN (Faz 3 metni)");
        esit("Sıra 7 randıman düşük: 6,3 kg/lt (7 günlük ort. 5,2) · 14:25", metin(16, t2, "RANDIMAN", 7, 5.17, 6.25, null), "RANDIMAN bir ondalık, yukarı yuvarlama");
        esit("Bir sıra randıman düşük: 6,0 kg/lt (7 günlük ort. 5,0) · 14:25", metin(17, t2, "RANDIMAN", null, 5.0, 6.0, null), "RANDIMAN sıra no yok");
        esit("Sıra 7 · Randıman uyarısı · 14:25", metin(18, t2, "RANDIMAN", 7, null, null, null), "RANDIMAN değer yoksa genel metin");
        esit("Hat 45 dakikadır durdu · 14:20", metin(19, t1, "HAT_DURDU", null, 45.0, null, null), "HAT_DURDU (Faz 3 metni)");
        esit("Hat 31 dakikadır durdu · 14:20", metin(20, t1, "HAT_DURDU", 3, 31.0, null, null), "HAT_DURDU sıra no gösterilmez");
        esit("Yağhane uyarısı", OlayModel.bildirimBasligi(1), "bildirim başlığı: tek uyarı");
        esit("Yağhane uyarısı", OlayModel.bildirimBasligi(0), "bildirim başlığı: 0 → tek");
        esit("2 yeni uyarı", OlayModel.bildirimBasligi(2), "bildirim başlığı: 2 yeni uyarı");
        esit("3 yeni uyarı", OlayModel.bildirimBasligi(3), "bildirim başlığı: 3 yeni uyarı");
        esit("Yağhane: yeni uyarı", OlayModel.KILIT_METNI, "kilit ekranı metni içeriksiz");
        esit(7L, m.enYeni().id, "en yeni olay");
        esit("Olay: YENI_KOD · havuz1 · 14:20", metin(12, t1, "YENI_KOD", null, null, null, "havuz1"), "bilinmeyen kod");
        esit("Bir sıra iptal edildi (1.250 kg) · ofis1 · 14:20", metin(13, t1, "IPTAL", null, 1250.0, null, "ofis1"), "sıra no yoksa");
        esit("Sıra 3 kilo değişti: 390,5 → 410 kg", metin(14, 0, "KILO_DEGISTI", 3, 390.5, 410.0, ""), "ondalıklı kilo, kişi ve saat yok");
        esit("Sıra 3 kilo değişti: ? → 410 kg · ofis1 · 14:20", metin(15, t1, "KILO_DEGISTI", 3, null, 410.0, "ofis1"), "eski kilo yok");

        OlayModel bos = OlayModel.oku("{\"olaylar\":[],\"okunmamis\":0}");
        esit(0, bos.olaylar.size(), "boş liste");
        esit(0L, bos.sonId(), "boş: son id 0");
        esit(null, bos.enYeni(), "boş: en yeni yok");
        esit(0, OlayModel.oku("{}").olaylar.size(), "olaylar alanı yok → boş");
        esit(null, OlayModel.oku("bozuk"), "bozuk → null");
        esit(null, OlayModel.oku(null), "null → null");

        if (args.length > 0) {
            adliOlaylar(args[0], t1);
        }
        if (args.length > 1) {
            uyariKodlariTesti(args[1], t1);
        }
        pencereTestleri(t1);
        System.out.println("PASS " + gecen + "/" + toplam + " OlayModel");
        if (gecen != toplam) {
            System.exit(1);
        }
    }

    /**
     * Şifreli adlı olay (Faz 3 ek): ad_sifreli JS'in (web/sira/yaghane/js/anahtar.js) şifrelediği metin; telefon
     * fabrika anahtarıyla çözer. Anahtar yoksa, yanlışsa ya da başka fabrikanınsa yalnız sıra no görünür.
     */
    private static void adliOlaylar(String vektorYolu, long t1) throws Exception {
        String ham = new String(Files.readAllBytes(Paths.get(vektorYolu)), StandardCharsets.UTF_8);
        JSONObject v = new JSONObject(ham);
        byte[] sir = FabrikaAnahtari.parolaOku(v.getString("parola"));
        byte[] baskaSir = FabrikaAnahtari.parolaOku(v.getString("parola_baska_sir"));
        String kisaAd = v.getString("kisa_ad");
        JSONObject a = v.getJSONArray("adlar").getJSONObject(1);
        String ad = a.getString("ad");
        JSONObject satir = new JSONObject();
        satir.put("id", 9);
        satir.put("zaman", t1);
        satir.put("kod", "IPTAL");
        satir.put("sira_no", 2);
        satir.put("eski", 600);
        satir.put("kullanici_adi", "ortahan.ofis");
        satir.put("ad_sifreli", a.getString("metin"));
        String json = "{\"olaylar\":[" + satir + "],\"okunmamis\":1}";
        OlayModel m = OlayModel.oku(json);
        esit(a.getString("metin"), m.olaylar.get(0).adSifreli, "ad_sifreli okunur");
        esit(null, m.olaylar.get(0).ad, "çözülmeden ad yok");
        esit("Sıra 2 iptal edildi (600 kg) · ortahan.ofis · 14:20", OlayModel.metin(m.olaylar.get(0)), "anahtarsız: yalnız sıra no");
        OlayModel cozulmus = m.adlariCoz(FabrikaAnahtari.adAnahtari(sir, kisaAd), kisaAd);
        esit(ad, cozulmus.olaylar.get(0).ad, "ad JS ile aynı çözülür");
        esit("Sıra 2 · " + ad + " iptal edildi (600 kg) · ortahan.ofis · 14:20", OlayModel.metin(cozulmus.olaylar.get(0)), "adlı IPTAL metni");
        esit("Sıra 2 · " + ad + " iptal edildi (600 kg) · ortahan.ofis · 14:20", OlayModel.metin(cozulmus.enYeni()), "bildirimdeki en yeni olay adlı");
        esit(1, cozulmus.okunmamis, "okunmamış korunur");
        OlayModel yanlis = m.adlariCoz(FabrikaAnahtari.adAnahtari(baskaSir, kisaAd), kisaAd);
        esit(null, yanlis.olaylar.get(0).ad, "başka fabrikanın anahtarı: ad yok");
        OlayModel baskaKisa = m.adlariCoz(FabrikaAnahtari.adAnahtari(sir, kisaAd), v.getString("baska_kisa_ad"));
        esit(null, baskaKisa.olaylar.get(0).ad, "başka kısa ad (AAD): ad yok");
        esit(true, m == m.adlariCoz(null, kisaAd), "anahtar yoksa aynı model");
        String tarife = "{\"olaylar\":[{\"id\":10,\"zaman\":" + t1 + ",\"kod\":\"TARIFE_ALTI\",\"sira_no\":2,"
                + "\"kullanici_adi\":\"ofis2\",\"ad_sifreli\":" + JSONObject.quote(a.getString("metin")) + "}],\"okunmamis\":0}";
        OlayModel t = OlayModel.oku(tarife).adlariCoz(FabrikaAnahtari.adAnahtari(sir, kisaAd), kisaAd);
        esit("Sıra 2 · " + ad + " · Tarife altı ücret · ofis2 · 14:20", OlayModel.metin(t.olaylar.get(0)), "genel metinde ad");

        // ------------------------------------------------------------ T3b: yeni olay metinleri
        long t1610 = ms("2026-12-05T13:10:00Z");
        long t1705 = ms("2026-12-05T14:05:00Z");
        String tarifeAd = "{\"olaylar\":[{\"id\":30,\"zaman\":" + t1610 + ",\"kod\":\"TARIFE_ALTI\",\"sira_no\":6,\"eski\":5,\"yeni\":4.2,"
                + "\"kullanici_adi\":\"ofis1\",\"ad_sifreli\":" + JSONObject.quote(a.getString("metin")) + "}],\"okunmamis\":1}";
        OlayModel ta = OlayModel.oku(tarifeAd).adlariCoz(FabrikaAnahtari.adAnahtari(sir, kisaAd), kisaAd);
        esit("Sıra 6 · " + ad + " tarife altı: 4,2 TL/kg (tarife 5 TL/kg) · 16:10", OlayModel.metin(ta.olaylar.get(0)), "TARIFE_ALTI adlı (iş emri metni)");
        esit("Sıra 6 tarife altı: 4,2 TL/kg (tarife 5 TL/kg) · 16:10", OlayModel.metin(OlayModel.oku(tarifeAd).olaylar.get(0)), "TARIFE_ALTI ad çözülemezse yalnız sıra no");
        esit("Sıra 6 tarife altı: 4,75 TL/kg (tarife 5,5 TL/kg) · 16:10", metin(31, t1610, "TARIFE_ALTI", 6, 5.5, 4.75, "ofis1"), "TARIFE_ALTI iki ondalık; eski = tarife, yeni = uygulanan");
        esit("Bir sıra tarife altı: 4 TL/kg (tarife 5 TL/kg) · 16:10", metin(32, t1610, "TARIFE_ALTI", null, 5.0, 4.0, null), "TARIFE_ALTI sıra no yok");
        esit("Sıra 6 · Tarife altı ücret · ofis1 · 16:10", metin(33, t1610, "TARIFE_ALTI", 6, 5.0, null, "ofis1"), "TARIFE_ALTI değer eksikse genel metin");
        esit("Cari kaydı düzeltildi (ters kayıt) · ofis1 · 17:05", metin(34, t1705, "CARI_DUZELTME", 6, null, null, "ofis1"), "CARI_DUZELTME (sıra no, tutar, isim yok)");
        String duzAd = "{\"olaylar\":[{\"id\":35,\"zaman\":" + t1705 + ",\"kod\":\"CARI_DUZELTME\",\"sira_no\":6,\"eski\":2350,\"yeni\":0,"
                + "\"kullanici_adi\":\"ofis1\",\"ad_sifreli\":" + JSONObject.quote(a.getString("metin")) + "}],\"okunmamis\":1}";
        String duz = OlayModel.metin(OlayModel.oku(duzAd).adlariCoz(FabrikaAnahtari.adAnahtari(sir, kisaAd), kisaAd).olaylar.get(0));
        esit("Cari kaydı düzeltildi (ters kayıt) · ofis1 · 17:05", duz, "CARI_DUZELTME: ad çözülse de ve sayı gelse de isim/tutar yazılmaz");
        esit(false, duz.contains(ad) || duz.contains("2350") || duz.contains("2.350"), "CARI_DUZELTME metninde isim ve tutar yok");
        esit("Cari kaydı düzeltildi (ters kayıt) · 17:05", metin(36, t1705, "CARI_DUZELTME", null, null, null, null), "CARI_DUZELTME kullanıcısız");
        esit("Kasa kaydı aynı anda değiştirildi · ofis2 · 17:05", metin(37, t1705, "KASA_EZILDI", null, null, null, "ofis2"), "KASA_EZILDI");
        esit("Gün sonu kapanışı değiştirildi · ofis1 · 17:05", metin(38, t1705, "KAPANIS_DEGISTI", null, null, null, "ofis1"), "KAPANIS_DEGISTI");
        esit("Stok uyarısı · 17:05", metin(39, t1705, "STOK_UYARI", null, null, null, null), "STOK_UYARI");
        esit("Sıra 6 · Tartım değiştirildi · havuz1 · 17:05", metin(40, t1705, "TARTIM_DEGISTI", 6, null, null, "havuz1"), "TARTIM_DEGISTI");
        esit("Cari kaydı düzeltildi (ters kayıt)", OlayModel.etiket("CARI_DUZELTME"), "etiket CARI_DUZELTME");
        esit("Kasa kaydı aynı anda değiştirildi", OlayModel.etiket("KASA_EZILDI"), "etiket KASA_EZILDI");
        esit("Gün sonu kapanışı değiştirildi", OlayModel.etiket("KAPANIS_DEGISTI"), "etiket KAPANIS_DEGISTI");
        esit("Stok uyarısı", OlayModel.etiket("STOK_UYARI"), "etiket STOK_UYARI");
        esit("Tartım değiştirildi", OlayModel.etiket("TARTIM_DEGISTI"), "etiket TARTIM_DEGISTI");
        esit("Otomatik SMS gönderimi durdu — bakiye veya limit kontrol edin · 17:05", metin(41, t1705, "SMS_DURDU", null, null, null, null), "SMS_DURDU");
        esit("Otomatik SMS gönderimi durdu — bakiye veya limit kontrol edin", OlayModel.etiket("SMS_DURDU"), "etiket SMS_DURDU");
        // Bildirim aynı metni kullanır (PatronBildirim.goster → OlayModel.metin); kilit ekranı yine içeriksiz.
        esit("Yağhane: yeni uyarı", OlayModel.KILIT_METNI, "kilit ekranı T3b'de de içeriksiz");

        // T8: Kantar elle kilo düzeltmesinde KILO_DEGISTI olayı müşteri adıyla ve Türkçe binlik ayraçla üretilir.
        String kantarKiloJson = "{\"olaylar\":[{\"id\":41,\"zaman\":" + t1610 + ",\"kod\":\"KILO_DEGISTI\",\"sira_no\":6,"
                + "\"eski\":3420,\"yeni\":850,\"kullanici_adi\":\"ofis1\",\"ad_sifreli\":"
                + JSONObject.quote(a.getString("metin")) + "}],\"okunmamis\":1}";
        OlayModel kantarKilo = OlayModel.oku(kantarKiloJson).adlariCoz(FabrikaAnahtari.adAnahtari(sir, kisaAd), kisaAd);
        esit("Sıra 6 · " + ad + " kilo değişti: 3.420 → 850 kg · ofis1 · 16:10",
                OlayModel.metin(kantarKilo.olaylar.get(0)), "T8 elle kilo değişimi adlı metin");
        esit("Sıra 6 kilo değişti: 3.420 → 850 kg · ofis1 · 16:10",
                OlayModel.metin(OlayModel.oku(kantarKiloJson).olaylar.get(0)), "T8 kilo değişimi ad çözülemezse sıra no");
        // ------------------------------------------------------------ T13: bakım ve arıza olayları
        String bakimJson = "{\"olaylar\":["
                + "{\"id\":50,\"zaman\":" + t1610 + ",\"kod\":\"BAKIM_UYARI\",\"eski\":20,\"yeni\":500,\"makine_ad\":\"Dekantör 1\"},"
                + "{\"id\":51,\"zaman\":" + t1705 + ",\"kod\":\"ARIZA_KAYDI\",\"kullanici_adi\":\"ofis1\",\"makine_ad\":\"Kırıcı\"}"
                + "],\"okunmamis\":2}";
        OlayModel bm = OlayModel.oku(bakimJson).adlariCoz(FabrikaAnahtari.adAnahtari(sir, kisaAd), kisaAd);
        esit("Dekantör 1 bakımına 20 saat kaldı · 16:10", OlayModel.metin(bm.olaylar.get(0)), "BAKIM_UYARI makine adlı");
        esit("Kırıcı arıza kaydı girildi · ofis1 · 17:05", OlayModel.metin(bm.olaylar.get(1)), "ARIZA_KAYDI makine adlı");
        esit("Bakım zamanı yaklaşıyor", OlayModel.etiket("BAKIM_UYARI"), "etiket BAKIM_UYARI");
        esit("Arıza kaydı", OlayModel.etiket("ARIZA_KAYDI"), "etiket ARIZA_KAYDI");
        // ------------------------------------------------------------ T4b: kasa olay metinleri
        esit("Kasa kaydı silindi · 17:05", metin(61, t1705, "KASA_SILINDI", null, null, null, null), "KASA_SILINDI kullanıcısız");
        esit("Kasa kaydı aynı anda değiştirildi (sürüm 1 → 2) · ofis2 · 17:05", metin(62, t1705, "KASA_EZILDI", null, 1.0, 2.0, "ofis2"), "KASA_EZILDI sürüm değişimi");
        esit("Gün sonu kapanışı değiştirildi (05.12 · 2. sürüm) · ofis1 · 17:05", metin(63, t1705, "KAPANIS_DEGISTI", null, 20261205.0, 2.0, "ofis1"), "KAPANIS_DEGISTI gün ve sürüm");
        esit("Gün sonu kapanışı değiştirildi (3. sürüm) · ofis1 · 17:05", metin(64, t1705, "KAPANIS_DEGISTI", null, 20260230.0, 3.0, "ofis1"), "KAPANIS_DEGISTI geçersiz gün atlanır");
        esit("05.12", OlayKasaMetin.gunMetni(20261205.0), "gün sayısı 05.12 biçimi");
        esit(null, OlayKasaMetin.gunMetni(null), "null gün sayısı");
        esit("Yağhane: yeni uyarı", OlayModel.KILIT_METNI, "kilit ekranı T4b'de de içeriksiz");
        // ------------------------------------------------------------ T5: STOK_UYARI ayrıntılı olay metinleri
        String stokJson = "{\"olaylar\":["
                + "{\"id\":70,\"zaman\":" + t1610 + ",\"kod\":\"STOK_UYARI\",\"eski\":1000,\"yeni\":950,\"stok_tur\":\"TANK\",\"tank_ad\":\"Hak Tankı\"},"
                + "{\"id\":71,\"zaman\":" + t1705 + ",\"kod\":\"STOK_UYARI\",\"eski\":20,\"yeni\":12,\"stok_tur\":\"TENEKE16\"},"
                + "{\"id\":72,\"zaman\":" + t1705 + ",\"kod\":\"STOK_UYARI\",\"eski\":15,\"yeni\":4,\"stok_tur\":\"BIDON5\"},"
                + "{\"id\":73,\"zaman\":" + t1705 + ",\"kod\":\"STOK_UYARI\",\"eski\":10,\"yeni\":6,\"stok_tur\":\"BIDON_YESIL\"}"
                + "],\"okunmamis\":4}";
        OlayModel sm = OlayModel.oku(stokJson);
        esit("Stok uyarısı · Hak Tankı %95 dolu (950 / 1.000 lt) · 16:10", OlayModel.metin(sm.olaylar.get(0)), "STOK_UYARI tank >%90");
        esit("Stok uyarısı · 16 lt teneke azaldı: 12 adet (eşik 20) · 17:05", OlayModel.metin(sm.olaylar.get(1)), "STOK_UYARI 16 lt teneke");
        esit("Stok uyarısı · 5 lt bidon azaldı: 4 adet (eşik 15) · 17:05", OlayModel.metin(sm.olaylar.get(2)), "STOK_UYARI 5 lt bidon");
        esit("Stok uyarısı · Yeşil bidon azaldı: 6 adet (eşik 10) · 17:05", OlayModel.metin(sm.olaylar.get(3)), "STOK_UYARI yeşil bidon");
    }

    private static void uyariKodlariTesti(String olayYolu, long t1) throws Exception {
        String ham = new String(Files.readAllBytes(Paths.get(olayYolu)), StandardCharsets.UTF_8);
        JSONObject kok = new JSONObject(ham);
        JSONArray kodlar = kok.getJSONArray("uyari_kodlari");
        JSONObject adlar = kok.getJSONObject("olay_adlari");
        esit(true, kodlar.length() >= 20, "/olaylar ucundan gelebilen en az 20 uyarı kodu");
        for (int i = 0; i < kodlar.length(); i++) {
            String kod = kodlar.getString(i);
            String etiket = OlayModel.etiket(kod);
            esit(false, etiket.startsWith("Olay:"), kod + " etiketinde 'Olay: KOD' çıkmaz (" + etiket + ")");
            String satir = metin(100 + i, t1, kod, null, null, null, "ofis1");
            esit(false, satir.contains("Olay:"), kod + " metninde 'Olay: KOD' çıkmaz (" + satir + ")");
        }
        String[] yeniKodlar = {
                OlayModel.DESTEK_ACILDI,
                OlayModel.DESTEK_KAPANDI,
                OlayModel.DESTEK_ISLEM,
                OlayModel.CIHAZ_EKLENDI,
                OlayModel.CIHAZ_IPTAL,
                OlayModel.KAYIT_DUZELTILDI
        };
        for (String kod : yeniKodlar) {
            esit(adlar.getString(kod), OlayModel.etiket(kod), kod + " izHesap.js OLAY_ADLARI ile aynı");
        }
        esit("Destek açıldı · Destek · 14:20", metin(201, t1, OlayModel.DESTEK_ACILDI, null, null, null, "Destek"), "DESTEK_ACILDI metni");
        esit("Destek kapandı · Destek · 14:20", metin(202, t1, OlayModel.DESTEK_KAPANDI, null, null, null, "Destek"), "DESTEK_KAPANDI metni");
        esit("Sıra 4 · Destek işlemi · Destek · 14:20", metin(203, t1, OlayModel.DESTEK_ISLEM, 4, null, null, "Destek"), "DESTEK_ISLEM metni");
        esit("Cihaz eklendi · patron · 14:20", metin(204, t1, OlayModel.CIHAZ_EKLENDI, null, null, null, "patron"), "CIHAZ_EKLENDI metni");
        esit("Cihaz iptal edildi · patron · 14:20", metin(205, t1, OlayModel.CIHAZ_IPTAL, null, null, null, "patron"), "CIHAZ_IPTAL metni");
        esit("Sıra 8 · Kayıt düzeltildi · ofis1 · 14:20", metin(206, t1, OlayModel.KAYIT_DUZELTILDI, 8, null, null, "ofis1"), "KAYIT_DUZELTILDI metni");
    }

    private static void pencereTestleri(long t1) throws Exception {
        // 1) Olay sayısı pencereyi (200) aştığında (450 olay → 3 sayfa) en yeni 200 uyarı gösterilir (450..251).
        final int toplamOlay = 450;
        final int[] istekSayisi = {0};
        OlayModel.SayfaKaynagi kaynak450 = new OlayModel.SayfaKaynagi() {
            @Override
            public String getir(long sonra, int limit) {
                istekSayisi[0]++;
                JSONArray dizi = new JSONArray();
                long bas = sonra + 1;
                long bit = Math.min(toplamOlay, sonra + limit);
                for (long id = bas; id <= bit; id++) {
                    JSONObject o = new JSONObject();
                    o.put("id", id);
                    o.put("zaman", t1 + id * 1000L);
                    o.put("kod", OlayModel.IPTAL);
                    o.put("sira_no", (int) id);
                    o.put("eski", 100);
                    o.put("kullanici_adi", "ofis1");
                    o.put("ad_sifreli", "1.sifreli_" + id);
                    dizi.put(o);
                }
                JSONObject cevap = new JSONObject();
                cevap.put("olaylar", dizi);
                cevap.put("okunmamis", 12);
                return cevap.toString();
            }
        };
        String birlesik450 = OlayModel.sonOlaylariCek(kaynak450, 0, 0, OlayModel.PENCERE);
        OlayModel m450 = OlayModel.oku(birlesik450);
        esit(3, istekSayisi[0], "450 olay için 3 sayfa (200+200+50) çekilir");
        esit(200, m450.olaylar.size(), "pencere aşımında tam 200 olay tutulur");
        esit(450L, m450.sonId(), "pencere aşımında sonId en yeni (450)");
        esit(12, m450.okunmamis, "pencere aşımında okunmamis korunur");
        List<OlayModel.Olay> sirali450 = m450.yenidenEskiye();
        esit(450L, sirali450.get(0).id, "ekranda en üstte en yeni uyarı (450)");
        esit(251L, sirali450.get(199).id, "ekranda en altta pencerenin en eskisi (251)");
        esit("1.sifreli_450", sirali450.get(0).adSifreli, "şifreli ad pencere birleştirmesinde korunur");

        // 2) Normal izler yüzünden kimlikler seyrekse (id 10, 500, 4950, 4990) eski uyarılar kaybolmaz.
        final long[] seyrekIdler = {10L, 500L, 4950L, 4990L};
        OlayModel.SayfaKaynagi seyrekKaynak = new OlayModel.SayfaKaynagi() {
            @Override
            public String getir(long sonra, int limit) {
                JSONArray dizi = new JSONArray();
                for (long id : seyrekIdler) {
                    if (id > sonra && dizi.length() < limit) {
                        JSONObject o = new JSONObject();
                        o.put("id", id);
                        o.put("zaman", t1);
                        o.put("kod", OlayModel.CIHAZ_EKLENDI);
                        o.put("kullanici_adi", "patron");
                        dizi.put(o);
                    }
                }
                JSONObject cevap = new JSONObject();
                cevap.put("olaylar", dizi);
                cevap.put("okunmamis", 1);
                return cevap.toString();
            }
        };
        OlayModel seyrek = OlayModel.oku(OlayModel.sonOlaylariCek(seyrekKaynak, 0, 4990L, OlayModel.PENCERE));
        esit(4, seyrek.olaylar.size(), "seyrek kimliklerde 4 uyarının tamamı gelir");
        esit(4990L, seyrek.yenidenEskiye().get(0).id, "seyrek kimliklerde en yeni (4990) üstte");
        esit(10L, seyrek.yenidenEskiye().get(3).id, "seyrek kimliklerde en eski (10) kaybolmaz");

        // 3) Tam pencere sınırında (200 olay, 2. sayfa boş) döngü güvenle biter.
        final int[] tamIstek = {0};
        OlayModel.SayfaKaynagi tam200 = new OlayModel.SayfaKaynagi() {
            @Override
            public String getir(long sonra, int limit) {
                tamIstek[0]++;
                JSONArray dizi = new JSONArray();
                if (sonra < 200) {
                    for (long id = sonra + 1; id <= Math.min(200, sonra + limit); id++) {
                        JSONObject o = new JSONObject();
                        o.put("id", id);
                        o.put("zaman", t1);
                        o.put("kod", OlayModel.STOK_UYARI);
                        dizi.put(o);
                    }
                }
                JSONObject cevap = new JSONObject();
                cevap.put("olaylar", dizi);
                cevap.put("okunmamis", 0);
                return cevap.toString();
            }
        };
        OlayModel m200 = OlayModel.oku(OlayModel.sonOlaylariCek(tam200, 0, 200, OlayModel.PENCERE));
        esit(2, tamIstek[0], "tam 200 olayda 2 istekte biter (2. boş)");
        esit(200, m200.olaylar.size(), "tam 200 olay eksiksiz");
        esit(200L, m200.yenidenEskiye().get(0).id, "tam 200 olayda en yeni 200");

        // 4) EN_COK_SAYFA (50 × 200 = 10.000) aşıldığında bilinenSonId ile son pencereye atlanır.
        final long asiriToplam = 10500L;
        OlayModel.SayfaKaynagi asiriKaynak = new OlayModel.SayfaKaynagi() {
            @Override
            public String getir(long sonra, int limit) {
                JSONArray dizi = new JSONArray();
                long bit = Math.min(asiriToplam, sonra + limit);
                for (long id = sonra + 1; id <= bit; id++) {
                    JSONObject o = new JSONObject();
                    o.put("id", id);
                    o.put("zaman", t1);
                    o.put("kod", OlayModel.HAT_DURDU);
                    dizi.put(o);
                }
                JSONObject cevap = new JSONObject();
                cevap.put("olaylar", dizi);
                cevap.put("okunmamis", 5);
                return cevap.toString();
            }
        };
        OlayModel mAsiri = OlayModel.oku(OlayModel.sonOlaylariCek(asiriKaynak, 0, asiriToplam, OlayModel.PENCERE));
        esit(200, mAsiri.olaylar.size(), "aşırı olayda son 200 tutulur");
        esit(10500L, mAsiri.yenidenEskiye().get(0).id, "aşırı olayda bilinenSonId ile en yeni 10500 yakalanır");
        esit(10301L, mAsiri.yenidenEskiye().get(199).id, "aşırı olayda son pencere 10301..10500");

        // 5) sonPencereJson yinelenen id'leri tekilleştirir ve en yenileri bırakır.
        String p1 = "{\"olaylar\":[{\"id\":1,\"zaman\":1,\"kod\":\"IPTAL\"},{\"id\":2,\"zaman\":2,\"kod\":\"IPTAL\"}],\"okunmamis\":1}";
        String p2 = "{\"olaylar\":[{\"id\":2,\"zaman\":2,\"kod\":\"IPTAL\"},{\"id\":3,\"zaman\":3,\"kod\":\"IPTAL\"}],\"okunmamis\":3}";
        OlayModel tekil = OlayModel.oku(OlayModel.sonPencereJson(Arrays.asList(p1, p2), 2));
        esit(2, tekil.olaylar.size(), "sonPencereJson tekilleştirip son 2'yi tutar");
        esit(3L, tekil.yenidenEskiye().get(0).id, "sonPencereJson en yeni 3");
        esit(2L, tekil.yenidenEskiye().get(1).id, "sonPencereJson ikinci 2");
        esit(3, tekil.okunmamis, "sonPencereJson son sayfanın okunmamis değeri");
    }

    private static String metin(long id, long zaman, String kod, Integer no, Double eski, Double yeni, String kim) {
        return OlayModel.metin(new OlayModel.Olay(id, zaman, kod, no, eski, yeni, kim));
    }
}
