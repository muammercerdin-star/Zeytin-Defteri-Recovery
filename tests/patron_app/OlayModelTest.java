package com.zeytindefteri.app;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.time.Instant;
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
    }

    private static String metin(long id, long zaman, String kod, Integer no, Double eski, Double yeni, String kim) {
        return OlayModel.metin(new OlayModel.Olay(id, zaman, kod, no, eski, yeni, kim));
    }
}
