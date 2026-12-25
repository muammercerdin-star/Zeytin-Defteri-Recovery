package com.zeytindefteri.app;

import java.util.Arrays;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** T4b kasa önbelleği kuralları: sayfa geçerliliği, birleştirme, kapanış doğrulama, tarih ve gün kaydırma. */
public final class KasaOnbellekTest {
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

    private static String sayfa(boolean devam, String gun, String... satirlar) {
        return "{\"hareketler\":[" + String.join(",", satirlar) + "],\"devam\":" + devam + ",\"kasa_gunu\":\"" + gun + "\"}";
    }

    private static String h(long id, int iptal) {
        return "{\"id\":" + id + ",\"zaman\":" + (1000L + id) + ",\"gun\":\"2026-12-05\",\"veri_sifreli\":\"1.x" + id
                + "\",\"kaynak\":\"MASRAF\",\"cari_id\":null,\"uretici_id\":null,\"sira_id\":null,\"iptal\":" + iptal
                + ",\"surum\":1,\"op_id\":\"op-" + id + "\",\"kullanici_adi\":\"ofis1\"}";
    }

    public static void main(String[] args) throws Exception {
        String s1 = sayfa(true, "2026-12-05", h(1, 0), h(2, 0));
        String s2 = sayfa(false, "2026-12-05", h(3, 0), h(2, 1));
        bak(KasaOnbellek.sayfaGecerli(s1), "kasa sayfası geçerli");
        bak(!KasaOnbellek.sayfaGecerli("{\"hata\":\"YOK\"}") && !KasaOnbellek.sayfaGecerli(null), "geçersiz kasa sayfası");
        bak(KasaOnbellek.kapanisGecerli("{\"kapanis\":null}") && KasaOnbellek.kapanisGecerli("{\"kapanis\":{}}"), "kapanış geçerli (null dahil)");
        bak(!KasaOnbellek.kapanisGecerli("{\"hata\":\"GOC_GEREKLI\"}") && !KasaOnbellek.kapanisGecerli("bozuk"), "geçersiz kapanış");
        bak(KasaOnbellek.kapanisListesiGecerli("{\"kapanislar\":[]}") && !KasaOnbellek.kapanisListesiGecerli("{}"), "kapanış listesi geçerliliği");
        bak("2026-12-05".equals(KasaOnbellek.kasaGunuOku(s1)) && KasaOnbellek.kasaGunuOku("{\"kasa_gunu\":\"bozuk\"}") == null, "kasa_gunu okunur");
        bak(KasaOnbellek.devam(s1) && !KasaOnbellek.devam(s2) && !KasaOnbellek.devam("bozuk"), "devam");
        bak(KasaOnbellek.sonKimlik(s1) == 2L && KasaOnbellek.sonKimlik(s2) == 3L && KasaOnbellek.sonKimlik(null) == 0L, "sonKimlik");

        String birlesik = KasaOnbellek.birlestir(Arrays.asList(s1, "bozuk", s2), "2026-12-05");
        JSONObject jo = new JSONObject(birlesik);
        JSONArray arr = jo.getJSONArray("hareketler");
        bak(arr.length() == 3 && !jo.getBoolean("devam"), "sayfalar birleşir, devam false");
        bak(arr.getJSONObject(1).getLong("id") == 2L && arr.getJSONObject(1).getInt("iptal") == 1, "aynı kimlikte yenisi kalır");
        bak("2026-12-05".equals(jo.getString("kasa_gunu")), "kasa_gunu korunur");

        bak(KasaOnbellek.gecerliGun("2026-12-05") && KasaOnbellek.gecerliGun("2024-02-29"), "geçerli tarihler");
        bak(!KasaOnbellek.gecerliGun("2026-02-29") && !KasaOnbellek.gecerliGun("2026-13-01") && !KasaOnbellek.gecerliGun("05.12.2026"), "geçersiz tarihler reddedilir");

        List<String> son3 = KasaOnbellek.sonGunler("2026-12-01", 3);
        bak(son3.equals(Arrays.asList("2026-12-01", "2026-11-30", "2026-11-29")), "son 3 gün listesi (ay geçişi dahil)");
        bak(KasaOnbellek.SAYFA_LIMIT == 500, "sayfa sınırı 500");

        // YD42 İş 1: /kasa-acilis geçerlilik, 503 GOC_GEREKLI düşme kuralı ve paketleme/eski biçim uyumu.
        bak(KasaOnbellek.acilisGecerli("{\"acilis\":null,\"kasa_gunu\":\"2026-12-05\"}"), "açılış null geçerli");
        bak(KasaOnbellek.acilisGecerli("{\"acilis\":{\"gun\":\"2026-12-05\",\"veri_sifreli\":\"1.abc\"},\"kasa_gunu\":\"2026-12-05\"}"), "açılış nesneli geçerli");
        bak(!KasaOnbellek.acilisGecerli("{\"acilis\":\"metin\"}"), "açılış metin ise geçersiz");
        bak(!KasaOnbellek.acilisGecerli("{\"hata\":\"GOC_GEREKLI\"}") && !KasaOnbellek.acilisGecerli(null) && !KasaOnbellek.acilisGecerli("bozuk"), "bozuk/hatalı açılış geçersiz");

        PatronYanit.Hata goc503 = PatronYanit.hata(503, "{\"hata\":\"GOC_GEREKLI\"}", false);
        PatronYanit.Hata diger503 = PatronYanit.hata(503, "{\"hata\":\"BAKIM\"}", false);
        PatronYanit.Hata sunucu500 = PatronYanit.hata(500, null, false);
        PatronYanit.Hata cevrimdisi = PatronYanit.cevrimdisi();
        PatronYanit.Hata oturum401 = PatronYanit.hata(401, null, false);
        bak(KasaOnbellek.acilisGocEksik(goc503), "503 GOC_GEREKLI eski yola düşer");
        bak(!KasaOnbellek.acilisGocEksik(diger503), "503 başka hata eski yola düşmez");
        bak(!KasaOnbellek.acilisGocEksik(sunucu500), "500 eski yola düşmez");
        bak(!KasaOnbellek.acilisGocEksik(cevrimdisi), "çevrimdışı eski yola düşmez");
        bak(!KasaOnbellek.acilisGocEksik(oturum401), "401 eski yola düşmez");
        bak(!KasaOnbellek.acilisGocEksik(null), "null hata false");

        String acJson = "{\"acilis\":{\"gun\":\"2026-12-05\",\"veri_sifreli\":\"1.xyz\"},\"kasa_gunu\":\"2026-12-05\"}";
        String paket = KasaOnbellek.paketle("2026-12-05", s1, "{\"kapanis\":null}", "{\"kapanislar\":[]}", acJson, 123456L);
        KasaOnbellek.Paket okunan = KasaOnbellek.paketOku(paket);
        bak(okunan != null && "2026-12-05".equals(okunan.gun) && s1.equals(okunan.kasa) && acJson.equals(okunan.acilis) && okunan.zaman == 123456L, "paket round-trip açılış dahil");
        String eskiBicim = "{\"gun\":\"2026-12-05\",\"kasa\":\"{\\\"hareketler\\\":[]}\",\"zaman\":99}";
        KasaOnbellek.Paket eskiOkunan = KasaOnbellek.paketOku(eskiBicim);
        bak(eskiOkunan != null && eskiOkunan.acilis == null && eskiOkunan.kapanis == null && eskiOkunan.onceki == null, "eski biçimli paket düşmez");
        bak(KasaOnbellek.paketOku("bozuk") == null && KasaOnbellek.paketOku("{}") == null && KasaOnbellek.paketOku(null) == null, "bozuk paket null döner");

        System.out.println((gecen == toplam ? "PASS " : "FAIL ") + gecen + "/" + toplam + " KasaOnbellek");
        if (gecen != toplam) {
            System.exit(1);
        }
    }
}
