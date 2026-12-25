package com.zeytindefteri.app;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * T5 + YD42 — DepoModel ve OlayStokMetin saf Java birim testleri (web/sira/yaghane/js/stokHesap.js ile ortak doğrulama).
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

    public static void main(String[] args) throws Exception {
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
        esit(null, m.bidonYesil, "BIDON_YESIL alanı gelmezse null (satır çıkmaz)");
        esit(2, m.uyariSayisi(), "toplam uyarı sayısı (1 tank + 1 teneke)");
        esit(4.5, m.pirinaBugunTon, "bugünkü pirina 4.5 ton");
        esit(12.75, m.pirinaToplamTon, "toplam pirina 12.75 ton");
        esit(2, m.pirinaGunler.size(), "2 pirina günü");
        esit("Hak yağı", DepoModel.turAdi("HAK"), "HAK etiketi");
        esit("Emanet yağ", DepoModel.turAdi("EMANET"), "EMANET etiketi");
        esit("1.105,5 lt", DepoModel.litreYaz(1105.5), "litre biçimi");
        esit("12,75 ton", DepoModel.tonYaz(12.75), "ton biçimi");

        // YD42 İş 2: BIDON_YESIL sunucu cevabında varsa okunur, eşik ve uyarı kuralı web ile aynı.
        String yesilBosDepo = "{\"kasa_acik\":true,\"tanklar\":[],\"emanetler\":[],\"emanet_toplam_lt\":0}";
        String yesilAmb = "{\"kasa_acik\":true,\"stok\":{"
                + "\"TENEKE16\":{\"giris\":0,\"cikis\":0,\"mevcut\":0,\"esik\":20,\"uyari\":false},"
                + "\"BIDON5\":{\"giris\":0,\"cikis\":0,\"mevcut\":0,\"esik\":20,\"uyari\":false},"
                + "\"BIDON_YESIL\":{\"giris\":20,\"cikis\":14,\"mevcut\":6}}}";
        DepoModel ym = DepoModel.oku(yesilBosDepo, yesilAmb, null);
        esit(true, ym != null && ym.bidonYesil != null, "BIDON_YESIL okunur");
        esit(6, ym.bidonYesil.mevcut, "yeşil bidon mevcut 6");
        esit(Integer.valueOf(10), ym.bidonYesil.esik, "yeşil bidon varsayılan eşik 10");
        esit(true, ym.bidonYesil.uyari, "yeşil bidon 6 < 10 ve hareket var → uyarı");
        esit(1, ym.uyariSayisi(), "yeşil bidon uyarısı uyariSayisi'na girer");
        esit(true, ym.veriVar(), "yalnız yeşil bidon hareketi varken veriVar true");

        String yesilEsikNullAmb = "{\"kasa_acik\":true,\"stok\":{"
                + "\"BIDON_YESIL\":{\"giris\":5,\"cikis\":3,\"mevcut\":2,\"esik\":null}}}";
        DepoModel ymNullEsik = DepoModel.oku(yesilBosDepo, yesilEsikNullAmb, null);
        esit(true, ymNullEsik != null && ymNullEsik.bidonYesil != null, "esik:null yeşil bidon okunur");
        esit(null, ymNullEsik.bidonYesil.esik, "açık esik:null korunur");
        esit(false, ymNullEsik.bidonYesil.uyari, "esik:null iken uyarı false");

        if (args.length > 0) {
            webStokDogrula(args[0]);
        }

        System.out.println("PASS: " + n + " DepoModel kontrolü");
    }

    private static void webStokDogrula(String yol) throws Exception {
        String ham = new String(Files.readAllBytes(Paths.get(yol)), StandardCharsets.UTF_8);
        JSONObject v = new JSONObject(ham);
        JSONObject adlar = v.getJSONObject("adlar");
        esit(adlar.getString("TENEKE16"), DepoModel.ambalajTuruAdi(DepoModel.AMB_TENEKE16), "web ad TENEKE16");
        esit(adlar.getString("BIDON5"), DepoModel.ambalajTuruAdi(DepoModel.AMB_BIDON5), "web ad BIDON5");
        esit(adlar.getString("BIDON_YESIL"), DepoModel.ambalajTuruAdi(DepoModel.AMB_BIDON_YESIL), "web ad BIDON_YESIL");
        esit(adlar.getString("DIGER"), DepoModel.ambalajTuruAdi(DepoModel.AMB_DIGER), "web ad DIGER");

        String bosDepo = "{\"kasa_acik\":true,\"tanklar\":[],\"emanetler\":[],\"emanet_toplam_lt\":0}";
        JSONObject sen = v.getJSONObject("senaryolar");
        String[] adListesi = {"varsayilan_uyari", "varsayilan_yeterli", "hareketsiz", "ozel_esik"};
        for (String ad : adListesi) {
            JSONObject beklenenYesil = sen.getJSONObject(ad).getJSONObject("BIDON_YESIL");
            JSONObject hamYesil = new JSONObject();
            hamYesil.put("giris", beklenenYesil.getInt("giris"));
            hamYesil.put("cikis", beklenenYesil.getInt("cikis"));
            hamYesil.put("mevcut", beklenenYesil.getInt("mevcut"));
            if ("ozel_esik".equals(ad)) {
                hamYesil.put("esik", beklenenYesil.getInt("esik"));
            }
            JSONObject ambObj = new JSONObject();
            ambObj.put("stok", new JSONObject().put("BIDON_YESIL", hamYesil));
            DepoModel dm = DepoModel.oku(bosDepo, ambObj.toString(), null);
            esit(true, dm != null && dm.bidonYesil != null, ad + ": bidonYesil dolu");
            esit(beklenenYesil.getInt("mevcut"), dm.bidonYesil.mevcut, ad + ": mevcut web ile aynı");
            esit(Integer.valueOf(beklenenYesil.getInt("esik")), dm.bidonYesil.esik, ad + ": esik web ile aynı");
            esit(beklenenYesil.getBoolean("uyari"), dm.bidonYesil.uyari, ad + ": uyari web ile aynı");
        }

        JSONObject depoObj = new JSONObject();
        depoObj.put("tanklar", v.getJSONArray("tanklar"));
        DepoModel tm = DepoModel.oku(depoObj.toString(), null, null);
        esit(v.getDouble("aktif_tank_toplam_lt"), tm.toplamDepoLt(), "aktif tank toplamı web ile aynı (pasif hariç)");
        JSONArray td = v.getJSONArray("tank_durumlari");
        for (int i = 0; i < td.length(); i++) {
            JSONObject bek = td.getJSONObject(i);
            DepoModel.Tank tank = tm.tanklar.get(i);
            esit(bek.getBoolean("aktif"), tank.aktif, "tank[" + i + "] aktif");
            esit(bek.getBoolean("uyari"), tank.uyari, "tank[" + i + "] uyari");
        }
    }
}
