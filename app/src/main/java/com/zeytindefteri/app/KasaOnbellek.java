package com.zeytindefteri.app;

import java.text.ParseException;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Patron telefonundaki kasa önbelleğinin saf kuralları (T4b; android.* yok, host'ta test edilir).
 * Önbellekte yalnız sunucunun HAM (şifreli) cevapları durur: /kasa sayfası birleşimi ve /gun-kapanis cevapları.
 * Çözme yalnız ekranda, bellekte yapılır; çözülmüş tutar ve not diske yazılmaz.
 */
final class KasaOnbellek {

    /** Sunucunun kasa sayfa sınırı (api.mjs KASA_LIMIT_EN_COK). */
    static final int SAYFA_LIMIT = 500;
    /** Tek günde en çok sayfa. */
    static final int EN_COK_SAYFA = 200;

    private static final TimeZone UTC = TimeZone.getTimeZone("UTC");

    private KasaOnbellek() {
    }

    /** /kasa sayfası geçerli mi: {"hareketler": [...]}. */
    static boolean sayfaGecerli(String json) {
        try {
            return json != null && new JSONObject(json).optJSONArray("hareketler") != null;
        } catch (Exception e) {
            return false;
        }
    }

    /** /gun-kapanis?gun= cevabı geçerli mi: {"kapanis": {...}|null}. */
    static boolean kapanisGecerli(String json) {
        try {
            return json != null && new JSONObject(json).has("kapanis");
        } catch (Exception e) {
            return false;
        }
    }

    /** /gun-kapanis?son= cevabı geçerli mi: {"kapanislar": [...]}. */
    static boolean kapanisListesiGecerli(String json) {
        try {
            return json != null && new JSONObject(json).optJSONArray("kapanislar") != null;
        } catch (Exception e) {
            return false;
        }
    }

    /** /kasa-acilis?gun= cevabı geçerli mi: {"acilis": {...}|null}. */
    static boolean acilisGecerli(String json) {
        if (json == null) {
            return false;
        }
        try {
            JSONObject o = new JSONObject(json);
            if (!o.has("acilis")) {
                return false;
            }
            Object a = o.opt("acilis");
            return a == null || JSONObject.NULL.equals(a) || a instanceof JSONObject;
        } catch (Exception e) {
            return false;
        }
    }

    /**
     * GET /api/yaghane/kasa-acilis çağrısında yalnız 503 GOC_GEREKLI eski yola (önceki kapanış) düşer.
     * Diğer hatalarda eksik veri doğruymuş gibi kaydedilmez.
     */
    static boolean acilisGocEksik(PatronYanit.Hata hata) {
        return hata != null && hata.tur == PatronYanit.Tur.GOC_GEREKLI;
    }

    /** Bir günün ham (şifreli) kasa önbellek paketi; çözülmüş değer taşımaz. */
    static final class Paket {
        final String gun;
        final String kasa;
        final String kapanis;
        final String onceki;
        final String acilis;
        final long zaman;

        Paket(String gun, String kasa, String kapanis, String onceki, String acilis, long zaman) {
            this.gun = gun;
            this.kasa = kasa;
            this.kapanis = kapanis;
            this.onceki = onceki;
            this.acilis = acilis;
            this.zaman = zaman;
        }
    }

    /**
     * Bir günün ham sunucu yanıtlarını (şifreli) tek JSON zarfında paketler; çözülmüş veri girmez.
     */
    static String paketle(String gun, String kasaJson, String kapanisJson, String oncekiJson,
            String acilisJson, long zaman) {
        if (!gecerliGun(gun) || kasaJson == null) {
            return null;
        }
        JSONObject o = new JSONObject();
        try {
            o.put("gun", gun);
            o.put("kasa", kasaJson);
            if (kapanisJson != null) {
                o.put("kapanis", kapanisJson);
            }
            if (oncekiJson != null) {
                o.put("onceki", oncekiJson);
            }
            if (acilisJson != null) {
                o.put("acilis", acilisJson);
            }
            o.put("zaman", zaman);
            return o.toString();
        } catch (Exception e) {
            return null;
        }
    }

    /**
     * Ham kasa önbellek zarfını okur. Eski biçimli (acilis alanı olmayan ya da null olan) zarflar
     * uygulamayı düşürmeden okunur; bozuk JSON veya zorunlu alan eksiğinde null döner.
     */
    static Paket paketOku(String json) {
        if (json == null || json.isEmpty()) {
            return null;
        }
        try {
            JSONObject o = new JSONObject(json);
            String gun = KokpitModel.metin(o, "gun");
            String kasa = KokpitModel.metin(o, "kasa");
            if (!gecerliGun(gun) || kasa == null) {
                return null;
            }
            String kapanis = KokpitModel.metin(o, "kapanis");
            String onceki = KokpitModel.metin(o, "onceki");
            String acilis = KokpitModel.metin(o, "acilis");
            long zaman = o.optLong("zaman", 0L);
            return new Paket(gun, kasa, kapanis, onceki, acilis, zaman);
        } catch (Exception e) {
            return null;
        }
    }

    /** Cevap gövdesindeki "kasa_gunu" (YYYY-AA-GG) geçerliyse döner; yoksa null. */
    static String kasaGunuOku(String json) {
        if (json == null) {
            return null;
        }
        try {
            String g = KokpitModel.metin(new JSONObject(json), "kasa_gunu");
            return gecerliGun(g) ? g : null;
        } catch (Exception e) {
            return null;
        }
    }

    /** Sayfanın "devam" alanı; bozuksa false. */
    static boolean devam(String sayfa) {
        try {
            return new JSONObject(sayfa).optBoolean("devam", false);
        } catch (Exception e) {
            return false;
        }
    }

    /** Sayfadaki en büyük hareket kimliği; boşsa ya da bozuksa 0. */
    static long sonKimlik(String json) {
        if (json == null) {
            return 0L;
        }
        try {
            JSONArray d = new JSONObject(json).optJSONArray("hareketler");
            if (d == null) {
                return 0L;
            }
            long son = 0L;
            for (int i = 0; i < d.length(); i++) {
                JSONObject h = d.optJSONObject(i);
                if (h != null) {
                    son = Math.max(son, h.optLong("id", 0L));
                }
            }
            return son;
        } catch (Exception e) {
            return 0L;
        }
    }

    /**
     * Bir günün kasa sayfalarını kimliğe göre artan sırada tek {"hareketler":[...],"devam":false,"kasa_gunu":...}
     * cevabında birleştirir. Aynı kimlik gelirse yenisi kalır; bozuk sayfalar atlanır.
     */
    static String birlestir(List<String> sayfalar, String kasaGunu) {
        Map<Long, JSONObject> satirlar = new LinkedHashMap<>();
        String sonGun = gecerliGun(kasaGunu) ? kasaGunu : null;
        if (sayfalar != null) {
            for (String s : sayfalar) {
                String g = kasaGunuOku(s);
                if (g != null) {
                    sonGun = g;
                }
                ekle(satirlar, s);
            }
        }
        List<JSONObject> l = new ArrayList<>(satirlar.values());
        Collections.sort(l, new Comparator<JSONObject>() {
            @Override
            public int compare(JSONObject a, JSONObject b) {
                return Long.compare(a.optLong("id", 0L), b.optLong("id", 0L));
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
            if (sonGun != null) {
                sonuc.put("kasa_gunu", sonGun);
            }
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
                long id = h.optLong("id", 0L);
                if (id <= 0L) {
                    continue;
                }
                satirlar.remove(id);
                satirlar.put(id, h);
            }
        } catch (Exception e) {
            return;
        }
    }

    /** "YYYY-AA-GG" biçiminde ve takvimde gerçekten var olan bir tarih mi? */
    static boolean gecerliGun(String gun) {
        if (gun == null || !gun.matches("\\d{4}-\\d{2}-\\d{2}")) {
            return false;
        }
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT);
        f.setTimeZone(UTC);
        f.setLenient(false);
        try {
            f.parse(gun);
            return true;
        } catch (ParseException e) {
            return false;
        }
    }

    /** "2026-12-06" için son N gün listesi (bugün dahil, geriye doğru). */
    static List<String> sonGunler(String bugun, int adet) {
        List<String> l = new ArrayList<>();
        if (!gecerliGun(bugun) || adet <= 0) {
            return l;
        }
        for (int i = 0; i < adet; i++) {
            l.add(KasaModel.gunKaydir(bugun, -i));
        }
        return l;
    }
}
