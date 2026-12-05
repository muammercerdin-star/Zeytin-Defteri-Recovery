package com.zeytindefteri.app;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** T3b cari önbelleği kuralları: sayfa birleştirme, son kimlik, devam, günde bir tam yenileme (Türkiye saati). */
public final class CariOnbellekTest {
    private static int gecen;
    private static int toplam;

    private static void bak(boolean kosul, String ne) {
        toplam++;
        if (kosul) {
            gecen++;
            return;
        }
        System.out.println("FAIL " + ne);
    }

    private static String sayfa(boolean devam, String... satirlar) {
        return "{\"hareketler\":[" + String.join(",", satirlar) + "],\"devam\":" + devam + "}";
    }

    private static String h(long id, int silindi) {
        return "{\"id\":" + id + ",\"uretici_id\":1,\"sira_id\":null,\"zaman\":" + (1000 + id) + ",\"veri_sifreli\":\"1.x" + id
                + "\",\"ters_id\":null,\"silindi\":" + silindi + ",\"op_id\":\"op-" + id + "\",\"kullanici_adi\":\"ofis1\"}";
    }

    private static List<Long> kimlikler(String json) throws Exception {
        JSONArray d = new JSONObject(json).getJSONArray("hareketler");
        List<Long> l = new ArrayList<>();
        for (int i = 0; i < d.length(); i++) {
            l.add(d.getJSONObject(i).getLong("id"));
        }
        return l;
    }

    public static void main(String[] args) throws Exception {
        String s1 = sayfa(true, h(1, 0), h(2, 0), h(3, 0));
        String s2 = sayfa(false, h(4, 0), h(5, 0));
        bak(CariOnbellek.sayfaGecerli(s1), "sayfa geçerli");
        bak(!CariOnbellek.sayfaGecerli("{\"hata\":\"YOK\"}") && !CariOnbellek.sayfaGecerli("bozuk") && !CariOnbellek.sayfaGecerli(null), "geçersiz sayfa");
        bak(CariOnbellek.ureticiGecerli("{\"ureticiler\":[]}") && !CariOnbellek.ureticiGecerli("{\"hareketler\":[]}"), "üretici cevabı denetimi");
        bak(CariOnbellek.devam(s1) && !CariOnbellek.devam(s2) && !CariOnbellek.devam("bozuk"), "devam alanı");
        bak(CariOnbellek.sonKimlik(s1) == 3 && CariOnbellek.sonKimlik(s2) == 5, "sayfanın son kimliği");
        bak(CariOnbellek.sonKimlik(sayfa(false)) == 0 && CariOnbellek.sonKimlik(null) == 0, "boş sayfa → 0");

        String tam = CariOnbellek.birlestir(null, Arrays.asList(s1, s2));
        bak(kimlikler(tam).equals(Arrays.asList(1L, 2L, 3L, 4L, 5L)), "tam yenileme: sayfalar birleşir");
        bak(!CariOnbellek.devam(tam) && CariOnbellek.satirSayisi(tam) == 5, "birleşik: devam false, 5 satır");

        // Artımlı: yalnız son kimlikten sonrası gelir, eski satırlar korunur.
        String artimli = CariOnbellek.birlestir(tam, Arrays.asList(sayfa(false, h(6, 0))));
        bak(kimlikler(artimli).equals(Arrays.asList(1L, 2L, 3L, 4L, 5L, 6L)), "artımlı: yeni satır eklenir");
        // Aynı kimlik yeniden gelirse yenisi kalır (tam yenilemede silindi = 1 eskiyi ezer).
        String ezilen = CariOnbellek.birlestir(artimli, Arrays.asList(sayfa(false, h(3, 1))));
        JSONObject uc = new JSONObject(ezilen).getJSONArray("hareketler").getJSONObject(2);
        bak(uc.getLong("id") == 3 && uc.getInt("silindi") == 1 && CariOnbellek.satirSayisi(ezilen) == 6, "aynı kimlik: yenisi kalır (silindi değişimi)");
        // Sıra dışı gelen sayfa yine kimliğe göre dizilir; bozuk sayfa atlanır; kimliksiz satır atlanır.
        String karisik = CariOnbellek.birlestir(null, Arrays.asList(sayfa(false, h(9, 0), h(7, 0)), "bozuk", sayfa(false, "{\"id\":0}", h(8, 0))));
        bak(kimlikler(karisik).equals(Arrays.asList(7L, 8L, 9L)), "kimliğe göre sıralı, bozuk/kimliksiz atlanır");
        // Tam yenileme eski önbelleği taşımaz: sunucuda artık olmayan satır kalmaz.
        String yeniden = CariOnbellek.birlestir(null, Arrays.asList(sayfa(false, h(1, 0))));
        bak(kimlikler(yeniden).equals(Arrays.asList(1L)), "tam yenileme eskiyi atar");
        bak(CariOnbellek.satirSayisi(CariOnbellek.birlestir(null, null)) == 0, "sayfasız birleştirme boş");
        // Birleşik çıktı CariModel'e verilebilir.
        bak(CariModel.kur("{\"ureticiler\":[]}", artimli, null, "ortahan").hareketler.size() == 6, "birleşik önbellek modele girer");

        // Günde bir tam yenileme (Türkiye saati): 2026-12-05 09:00 TR = 1796450400000.
        long gun5_0900 = 1796450400000L;
        long gun5_2350 = gun5_0900 + 14 * 3600_000L + 50 * 60_000L;
        long gun6_0010 = gun5_2350 + 20 * 60_000L;
        bak(CariModel.kisaTarih(gun5_0900).equals("05.12") && CariModel.kisaTarih(gun6_0010).equals("06.12"), "test saatleri doğru gün");
        bak(CariOnbellek.tamGerekli(0, gun5_0900), "hiç tam yenileme yok → tam");
        bak(!CariOnbellek.tamGerekli(gun5_0900, gun5_2350), "aynı gün → artımlı");
        bak(CariOnbellek.tamGerekli(gun5_2350, gun6_0010), "gece yarısı geçti (TR) → tam");
        bak(CariOnbellek.tamGerekli(gun5_2350, gun5_0900), "saat geri gitti → tam");
        bak(CariOnbellek.SAYFA_LIMIT == 500, "sayfa sınırı 500 (sunucu en çok)");

        System.out.println((gecen == toplam ? "PASS " : "FAIL ") + gecen + "/" + toplam + " CariOnbellek");
        if (gecen != toplam) {
            System.exit(1);
        }
    }
}
