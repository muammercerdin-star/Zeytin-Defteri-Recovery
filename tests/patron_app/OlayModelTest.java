package com.zeytindefteri.app;

import java.time.Instant;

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

    public static void main(String[] args) {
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
        esit("Sıra 7 · Randıman uyarısı · 14:25", metin(11, t2, "RANDIMAN", 7, 4.1, 5.6, null), "RANDIMAN");
        esit("Olay: YENI_KOD · havuz1 · 14:20", metin(12, t1, "YENI_KOD", null, null, null, "havuz1"), "bilinmeyen kod");
        esit("Bir sıra iptal edildi (1.250 kg) · ofis1 · 14:20", metin(13, t1, "IPTAL", null, 1250.0, null, "ofis1"), "sıra no yoksa");
        esit("Sıra 3 kilo değişti: 390,5 → 410 kg", metin(14, 0, "KILO_DEGISTI", 3, 390.5, 410.0, ""), "ondalıklı kilo, kişi ve saat yok");
        esit("Sıra 3 kilo değişti: ? → 410 kg · ofis1 · 14:20", metin(15, t1, "KILO_DEGISTI", 3, null, 410.0, "ofis1"), "eski kilo yok");

        OlayModel bos = OlayModel.oku("{\"olaylar\":[],\"okunmamis\":0}");
        esit(0, bos.olaylar.size(), "boş liste");
        esit(0L, bos.sonId(), "boş: son id 0");
        esit(0, OlayModel.oku("{}").olaylar.size(), "olaylar alanı yok → boş");
        esit(null, OlayModel.oku("bozuk"), "bozuk → null");
        esit(null, OlayModel.oku(null), "null → null");

        System.out.println("PASS " + gecen + "/" + toplam + " OlayModel");
        if (gecen != toplam) {
            System.exit(1);
        }
    }

    private static String metin(long id, long zaman, String kod, Integer no, Double eski, Double yeni, String kim) {
        return OlayModel.metin(new OlayModel.Olay(id, zaman, kod, no, eski, yeni, kim));
    }
}
