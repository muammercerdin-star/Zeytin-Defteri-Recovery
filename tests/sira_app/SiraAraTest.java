package com.zeytindefteri.app;

import org.json.JSONObject;

/** Fabrikada kısa ara (duraklatma): saat yerine ara metni. */
public final class SiraAraTest {

    static int n = 0;
    static int bad = 0;

    static void esit(Object a, Object b, String ad) {
        n++;
        if (!b.equals(a)) {
            bad++;
            System.out.println("FAIL " + ad + " → '" + a + "'");
        }
    }

    static SiraDurumu d(String durum, Object duraklama, Object tahmini) {
        JSONObject o = new JSONObject();
        o.put("kod", "9224");
        o.put("durum", durum);
        o.put("onunde", 2);
        o.put("kasa", 80);
        o.put("kg", 800);
        o.put("duraklama", duraklama == null ? JSONObject.NULL : duraklama);
        o.put("tahmini", tahmini == null ? JSONObject.NULL : tahmini);
        return SiraDurumu.coz(o);
    }

    public static void main(String[] args) {
        esit(d("sirada", "11:10", null).durakli(), true, "sırada + ara");
        esit(d("isleniyor", "11:10", null).durakli(), true, "işleniyor + ara");
        esit(d("bitti", "11:10", null).durakli(), false, "bitti: ara söylenmez");
        esit(d("sirada", null, "12:00").durakli(), false, "ara yok");
        esit(d("sirada", "11:10", null).duraklamaMetni().contains("11:10"), true, "ara saati metinde");
        esit(d("sirada", "11:10", null).gosterilenTahmin(), "", "arada saat yok");
        esit(d("sirada", null, "12:00").duraklamaMetni(), "", "ara yoksa metin boş");
        JSONObject eski = new JSONObject();
        eski.put("durum", "sirada");
        esit(SiraDurumu.coz(eski).durakli(), false, "eski sunucu (alan yok) ara demez");
        System.out.println((bad == 0 ? "PASS " : "FAIL ") + (n - bad) + "/" + n + " SiraAra");
        System.exit(bad == 0 ? 0 : 1);
    }
}
