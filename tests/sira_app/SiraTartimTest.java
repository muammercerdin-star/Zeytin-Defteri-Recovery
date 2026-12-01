package com.zeytindefteri.app;

import org.json.JSONObject;

/** SiraDurumu.tartimMetni: fabrikanın kantar bilgisi çiftçiye nasıl yazılır. */
public final class SiraTartimTest {

    static int n = 0;
    static int bad = 0;

    static void esit(String a, String b, String ad) {
        n++;
        if (!b.equals(a)) {
            bad++;
            System.out.println("FAIL " + ad + " → '" + a + "'");
        }
    }

    static SiraDurumu d(int kasa, double kg) {
        JSONObject o = new JSONObject();
        o.put("kod", "9224");
        o.put("durum", "sirada");
        o.put("onunde", 3);
        o.put("kasa", kasa);
        o.put("kg", kg);
        return SiraDurumu.coz(o);
    }

    static SiraDurumu kap(String kap, int kasa, double kg) {
        JSONObject o = new JSONObject();
        o.put("durum", "sirada");
        o.put("kap", kap);
        o.put("kasa", kasa);
        o.put("kg", kg);
        return SiraDurumu.coz(o);
    }

    public static void main(String[] args) {
        esit(d(80, 800).tartimMetni(), "800 kg · 80 kasa", "kg ve kasa");
        esit(d(70, 1500).tartimMetni(), "1.500 kg · 70 kasa", "binlik ayraç");
        esit(d(0, 600).tartimMetni(), "600 kg", "kasa yoksa yalnız kg");
        esit(d(10, 45.6).tartimMetni(), "46 kg · 10 kasa", "kg yuvarlanır");
        esit(d(5, 0).tartimMetni(), "", "kg yoksa boş");
        esit(kap("cuval", 12, 600).tartimMetni(), "600 kg · 12 çuval", "çuval");
        esit(kap("dokme", 0, 2400).tartimMetni(), "2.400 kg · dökme", "dökme");
        esit(kap("dokme", 7, 2400).tartimMetni(), "2.400 kg · dökme", "dökmede adet yazılmaz");
        esit(kap("kamyon", 5, 300).tartimMetni(), "300 kg · 5 kasa", "bilinmeyen kap kasa sayılır");
        esit(SiraDurumu.binlik(1234567), "1.234.567", "milyon");
        esit(SiraDurumu.binlik(999), "999", "üç hane");
        System.out.println((bad == 0 ? "PASS " : "FAIL ") + (n - bad) + "/" + n + " SiraTartim");
        System.exit(bad == 0 ? 0 : 1);
    }
}
