package com.zeytindefteri.app;

/**
 * T5 — DepoModel ve OlayStokMetin saf Java birim testleri (sabit, deterministik örneklerle).
 */
public final class DepoModelTest {
    private static int n;

    private DepoModelTest() {
    }

    private static void esit(Object beklenen, Object gelen, String ad) {
        n++;
        boolean ok = beklenen == null ? gelen == null : beklenen.equals(gelen);
        if (!ok) {
            throw new AssertionError("BAŞARISIZ [" + ad + "]: beklenen=" + beklenen + " gelen=" + gelen);
        }
    }

    public static void main(String[] args) {
        esit(null, DepoModel.oku(null, null, null), "null JSON -> null");
        esit(null, DepoModel.oku("{bozuk", null, null), "bozuk JSON -> null");
        esit(false, DepoModel.depoGecerli("{\"hata\":\"GOC_GEREKLI\"}"), "503 gövdesi depoGecerli false");
        esit(false, DepoModel.ambalajGecerli("{\"hata\":\"GOC_GEREKLI\"}"), "503 gövdesi ambalajGecerli false");
        esit(false, DepoModel.pirinaGecerli("{\"hata\":\"GOC_GEREKLI\"}"), "503 gövdesi pirinaGecerli false");

        String bosDepo = "{\"kasa_acik\":true,\"tanklar\":[],\"emanetler\":[],\"emanet_toplam_lt\":0,\"hareketler\":[]}";
        String bosAmb = "{\"kasa_acik\":true,\"stok\":{\"TENEKE16\":{\"giris\":0,\"cikis\":0,\"mevcut\":0,\"esik\":20,\"uyari\":false},"
                + "\"BIDON5\":{\"giris\":0,\"cikis\":0,\"mevcut\":0,\"esik\":20,\"uyari\":false}}}";
        String bosPir = "{\"kasa_acik\":true,\"bugun\":\"2026-12-07\",\"bugun_ton\":0,\"toplam_ton\":0,\"gunler\":[]}";
        DepoModel bos = DepoModel.oku(bosDepo, bosAmb, bosPir);
        esit(true, bos != null, "boş model okunur");
        esit(false, bos.veriVar(), "hiç tank, emanet, ambalaj ve pirina yokken veriVar false");
        esit(0, bos.uyariSayisi(), "boş modelde uyarı 0");

        String depoJson = "{\"kasa_acik\":true,\"tanklar\":["
                + "{\"id\":1,\"ad\":\"Hak Tankı\",\"tur\":\"HAK\",\"kapasite_lt\":1000,\"aktif\":1,\"dolu_lt\":925.5,\"doluluk_yuzde\":92.6,\"uyari\":true},"
                + "{\"id\":2,\"ad\":\"Emanet Tankı\",\"tur\":\"EMANET\",\"kapasite_lt\":2000,\"aktif\":1,\"dolu_lt\":180,\"doluluk_yuzde\":9,\"uyari\":false},"
                + "{\"id\":3,\"ad\":\"Eski Tank\",\"tur\":\"DIGER\",\"kapasite_lt\":500,\"aktif\":0,\"dolu_lt\":490,\"doluluk_yuzde\":98,\"uyari\":false}"
                + "],\"emanetler\":[{\"uretici_id\":7,\"giris_lt\":200,\"cikis_lt\":20,\"bakiye_lt\":180}],\"emanet_toplam_lt\":180}";
        String ambJson = "{\"kasa_acik\":true,\"stok\":{"
                + "\"TENEKE16\":{\"giris\":100,\"cikis\":88,\"mevcut\":12,\"esik\":20,\"uyari\":true},"
                + "\"BIDON5\":{\"giris\":50,\"cikis\":10,\"mevcut\":40,\"esik\":15,\"uyari\":false},"
                + "\"DIGER\":{\"giris\":0,\"cikis\":0,\"mevcut\":0,\"esik\":null,\"uyari\":false}}}";
        String pirJson = "{\"kasa_acik\":true,\"bugun\":\"2026-12-07\",\"bugun_ton\":4.5,\"toplam_ton\":12.75,"
                + "\"gunler\":[{\"gun\":\"2026-12-07\",\"ton\":4.5},{\"gun\":\"2026-12-06\",\"ton\":8.25}]}";

        DepoModel m = DepoModel.oku(depoJson, ambJson, pirJson);
        esit(true, m.kasaAcik, "kasaAcik true");
        esit(true, m.veriVar(), "dolu modelde veriVar true");
        esit(3, m.tanklar.size(), "3 tank okundu");
        esit(2, m.aktifTanklar().size(), "2 aktif tank");
        esit(1105.5, m.toplamDepoLt(), "aktif tankların toplam litresi (pasif hariç)");
        esit(true, m.tanklar.get(0).uyari, "Hak tankı %92.6 > %90 uyarı");
        esit(false, m.tanklar.get(2).uyari, "pasif tank uyarı üretmez");
        esit(180.0, m.emanetToplamLt, "emanet toplamı 180 lt");
        esit(1, m.emanetler.size(), "1 emanet üreticisi");
        esit(7L, m.emanetler.get(0).ureticiId, "emanet üretici kimliği");
        esit(12, m.teneke16.mevcut, "16 lt teneke mevcut 12");
        esit(true, m.teneke16.uyari, "16 lt teneke eşik altı uyarı");
        esit(40, m.bidon5.mevcut, "5 lt bidon mevcut 40");
        esit(false, m.bidon5.uyari, "5 lt bidon normal");
        esit(2, m.uyariSayisi(), "toplam uyarı sayısı (1 tank + 1 teneke)");
        esit(4.5, m.pirinaBugunTon, "bugünkü pirina 4.5 ton");
        esit(12.75, m.pirinaToplamTon, "toplam pirina 12.75 ton");
        esit(2, m.pirinaGunler.size(), "2 pirina günü");
        esit("Hak yağı", DepoModel.turAdi("HAK"), "HAK etiketi");
        esit("Emanet yağ", DepoModel.turAdi("EMANET"), "EMANET etiketi");
        esit("1.105,5 lt", DepoModel.litreYaz(1105.5), "litre biçimi");
        esit("12,75 ton", DepoModel.tonYaz(12.75), "ton biçimi");

        System.out.println("PASS: " + n + " DepoModel kontrolü");
    }
}
