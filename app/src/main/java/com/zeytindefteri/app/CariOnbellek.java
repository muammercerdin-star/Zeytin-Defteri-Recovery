package com.zeytindefteri.app;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Patron telefonundaki cari önbelleğinin saf kuralları (T3b; android.* yok, host'ta test edilir).
 * Önbellekte yalnız sunucunun HAM (şifreli) cevabı durur: üretici listesi ve bütün cari hareketleri tek
 * {"hareketler":[…]} dizisinde, kimliğe göre. Çözme yalnız ekranda, bellekte yapılır.
 * - Açılışta yalnız son kimlikten sonrası (?sonra=son_id) çekilir, satırlar kimliğe göre birleştirilir
 *   (aynı kimlik gelirse yenisi kalır).
 * - Geri alınan teslim (silindi = 1) eski satırı değiştirir; artımlı çekim bunu görmez. Bu yüzden Türkiye saatiyle
 *   günde bir kez (ya da önbellek hiç yoksa) baştan tam yenileme yapılır.
 */
final class CariOnbellek {

    /** Sunucunun cari sayfa sınırı (api.mjs CARI_LIMIT_EN_COK). */
    static final int SAYFA_LIMIT = 500;
    /** Tek yenilemede en çok sayfa (500 × 200 = 100.000 satır); fazlası bir sonraki yenilemede devam eder. */
    static final int EN_COK_SAYFA = 200;

    private static final TimeZone TR_SAAT = TimeZone.getTimeZone("Europe/Istanbul");

    private CariOnbellek() {
    }

    /** /uretici cevabı geçerli mi: {"ureticiler": [...]}. */
    static boolean ureticiGecerli(String json) {
        try {
            return json != null && new JSONObject(json).optJSONArray("ureticiler") != null;
        } catch (Exception e) {
            return false;
        }
    }

    /** /cari sayfası geçerli mi: {"hareketler": [...], "devam": bool}. */
    static boolean sayfaGecerli(String json) {
        try {
            return json != null && new JSONObject(json).optJSONArray("hareketler") != null;
        } catch (Exception e) {
            return false;
        }
    }

    /** Sayfanın "devam" alanı (sonraki sayfa var mı); bozuksa false. */
    static boolean devam(String sayfa) {
        try {
            return new JSONObject(sayfa).optBoolean("devam", false);
        } catch (Exception e) {
            return false;
        }
    }

    /** Dizideki en büyük hareket kimliği; boşsa ya da bozuksa 0. */
    static long sonKimlik(String json) {
        if (json == null) {
            return 0;
        }
        try {
            JSONArray d = new JSONObject(json).optJSONArray("hareketler");
            long son = 0;
            if (d == null) {
                return 0;
            }
            for (int i = 0; i < d.length(); i++) {
                JSONObject h = d.optJSONObject(i);
                if (h != null) {
                    son = Math.max(son, h.optLong("id", 0));
                }
            }
            return son;
        } catch (Exception e) {
            return 0;
        }
    }

    /** Hareket sayısı (bozuksa 0). */
    static int satirSayisi(String json) {
        try {
            JSONArray d = new JSONObject(json).optJSONArray("hareketler");
            return d == null ? 0 : d.length();
        } catch (Exception e) {
            return 0;
        }
    }

    /**
     * Eski önbellek (null = tam yenileme, baştan) ile yeni sayfaları kimliğe göre birleştirir: aynı kimlik gelirse
     * yenisi kalır. Sonuç {"hareketler":[…], "devam": false} (kimliğe göre artan). Bozuk sayfa atlanır.
     */
    static String birlestir(String eski, List<String> sayfalar) {
        Map<Long, JSONObject> satirlar = new LinkedHashMap<>();
        ekle(satirlar, eski);
        if (sayfalar != null) {
            for (String s : sayfalar) {
                ekle(satirlar, s);
            }
        }
        List<JSONObject> l = new ArrayList<>(satirlar.values());
        Collections.sort(l, new Comparator<JSONObject>() {
            @Override
            public int compare(JSONObject a, JSONObject b) {
                return Long.compare(a.optLong("id", 0), b.optLong("id", 0));
            }
        });
        JSONArray d = new JSONArray();
        for (JSONObject o : l) {
            d.put(o);
        }
        JSONObject sonuc = new JSONObject();
        try {
            sonuc.put("hareketler", d);
            sonuc.put("devam", false);
        } catch (Exception e) {
            return "{\"hareketler\":[],\"devam\":false}";
        }
        return sonuc.toString();
    }

    private static void ekle(Map<Long, JSONObject> satirlar, String json) {
        if (json == null) {
            return;
        }
        try {
            JSONArray d = new JSONObject(json).optJSONArray("hareketler");
            if (d == null) {
                return;
            }
            for (int i = 0; i < d.length(); i++) {
                JSONObject h = d.optJSONObject(i);
                if (h == null) {
                    continue;
                }
                long id = h.optLong("id", 0);
                if (id <= 0) {
                    continue;
                }
                satirlar.remove(id);
                satirlar.put(id, h);
            }
        } catch (Exception e) {
            return;
        }
    }

    /**
     * Tam yenileme gerekli mi: hiç tam yenileme yapılmadıysa, saat geri gittiyse ya da son tam yenileme Türkiye
     * saatiyle başka bir gündeyse.
     */
    static boolean tamGerekli(long sonTam, long simdi) {
        if (sonTam <= 0 || simdi < sonTam) {
            return true;
        }
        return gunNo(sonTam) != gunNo(simdi);
    }

    private static long gunNo(long ms) {
        Calendar c = Calendar.getInstance(TR_SAAT);
        c.setTimeInMillis(ms);
        return c.get(Calendar.YEAR) * 1000L + c.get(Calendar.DAY_OF_YEAR);
    }
}
