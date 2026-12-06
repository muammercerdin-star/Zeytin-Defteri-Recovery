package com.zeytindefteri.app;

import org.json.JSONObject;

/**
 * KantarModel (T8): salt okunur brüt / ara / dara okuma ve Defter satırı metni testleri.
 */
public final class KantarModelTest {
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

    private static void bak(boolean kosul, String ne) {
        esit(Boolean.TRUE, kosul, ne);
    }

    public static void main(String[] args) throws Exception {
        esit(null, KantarModel.oku(null), "null JSON -> null");
        esit(null, KantarModel.oku(new JSONObject("{\"id\":1,\"kg\":500}")), "kantar alansız eski satır -> null");
        esit(null, KantarModel.defterSatiri(null), "null satır -> defter metni yok");

        KantarModel.Satir tamam = KantarModel.oku(new JSONObject(
                "{\"brut_kg\":3420,\"dara_kg\":2570,\"tartim_kaynak\":\"KANTAR\"}"));
        bak(tamam != null, "tam tartım okunur");
        esit(Double.valueOf(3420.0), tamam.brutKg, "brüt kg");
        esit(null, tamam.araKg, "ara kg yok");
        esit(Double.valueOf(2570.0), tamam.daraKg, "dara kg");
        esit("KANTAR", tamam.tartimKaynak, "kaynak KANTAR");
        bak(!tamam.daraBekliyor(), "dara varsa beklemiyor");
        bak(tamam.kantarKaydiMi(), "KANTAR kaydı true");
        esit("Brüt 3.420 · dara 2.570 kg", KantarModel.defterSatiri(tamam), "brüt + dara defter satırı");

        KantarModel.Satir bekleyen = KantarModel.oku(new JSONObject(
                "{\"brut_kg\":3420,\"dara_kg\":null,\"tartim_kaynak\":\"ELLE\"}"));
        bak(bekleyen != null && bekleyen.daraBekliyor(), "dara null ise dara bekleniyor");
        bak(!bekleyen.kantarKaydiMi(), "ELLE kaydında kantarKaydiMi false");
        esit("Brüt 3.420 kg · dara bekleniyor", KantarModel.defterSatiri(bekleyen), "dara bekleyen defter satırı");

        KantarModel.Satir parcaBekleyen = KantarModel.oku(new JSONObject(
                "{\"brut_kg\":10000,\"ara_kg\":6000,\"tartim_kaynak\":\"KANTAR\"}"));
        bak(parcaBekleyen != null && parcaBekleyen.daraBekliyor(), "parçalı tartımda dara bekliyor");
        esit("Brüt 10.000 · ara 6.000 kg · dara bekleniyor",
                KantarModel.defterSatiri(parcaBekleyen), "brüt + ara bekleyen satır");

        KantarModel.Satir parcaBiten = KantarModel.oku(new JSONObject(
                "{\"brut_kg\":10000,\"ara_kg\":6000,\"dara_kg\":4000}"));
        esit("Brüt 10.000 · ara 6.000 · dara 4.000 kg",
                KantarModel.defterSatiri(parcaBiten), "brüt + ara + dara satırı");

        KantarModel.Satir ondalik = KantarModel.oku(new JSONObject(
                "{\"brut_kg\":3420.5,\"dara_kg\":2570.5}"));
        esit("Brüt 3.420,5 · dara 2.570,5 kg", KantarModel.defterSatiri(ondalik), "ondalıklı Türkçe biçim");

        KantarModel.Satir kaynaksizBrutYok = KantarModel.oku(new JSONObject("{\"tartim_kaynak\":\"ELLE\"}"));
        bak(kaynaksizBrutYok != null, "yalnız kaynak varsa nesne okunur");
        esit(null, KantarModel.defterSatiri(kaynaksizBrutYok), "brüt yoksa defter metni üretilmez");

        System.out.println("PASS " + gecen + "/" + toplam + " KantarModel");
        if (gecen != toplam) {
            System.exit(1);
        }
    }
}
