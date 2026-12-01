package com.zeytindefteri.app;

import org.json.JSONObject;

/** Bitmiş sıranın sonucu: yağ/randıman yazısı ve ana ekranda kalma süresi. */
public final class SiraSonucTest {

    static int n = 0;
    static int bad = 0;

    static void esit(Object a, Object b, String ad) {
        n++;
        if (!b.equals(a)) {
            bad++;
            System.out.println("FAIL " + ad + " → '" + a + "'");
        }
    }

    static SiraDurumu d(String durum, double kg, Double yag) {
        JSONObject o = new JSONObject();
        o.put("kod", "9224");
        o.put("durum", durum);
        o.put("onunde", 0);
        o.put("kasa", 80);
        o.put("kg", kg);
        if (yag == null) {
            o.put("yag_kg", JSONObject.NULL);
        } else {
            o.put("yag_kg", yag);
        }
        return SiraDurumu.coz(o);
    }

    public static void main(String[] args) {
        long S = SiraSonuc.SAAT_MS;

        esit(d("bitti", 800, 150.0).yagMetni(), "150 litre", "tam litre");
        esit(d("bitti", 800, 92.46).yagMetni(), "92,5 litre", "bir ondalık, virgül");
        esit(d("bitti", 9000, 1040.0).yagMetni(), "1.040 litre", "binlik nokta");
        esit(d("bitti", 800, null).yagMetni(), "", "yağ yazılmadı");
        esit(d("bitti", 800, 150.0).yagKisaMetni(), "150 lt", "kısa litre");
        esit(d("bitti", 800, null).yagKisaMetni(), "", "kısa: yağ yok");
        esit(d("isleniyor", 800, 150.0).yagMetni(), "", "bitmeden yağ gösterilmez");

        esit(d("bitti", 800, 150.0).randimanMetni(), "5,3 kg zeytine 1 litre yağ", "randıman");
        esit(d("bitti", 1000, 200.0).randimanMetni(), "5 kg zeytine 1 litre yağ", "yuvarlak randıman");
        esit(d("bitti", 0, 50.0).randimanMetni(), "", "zeytin kilosu yoksa randıman yok");
        esit(d("bitti", 800, null).randimanMetni(), "", "yağ yoksa randıman yok");

        esit(d("bitti", 800, null).yagBekleniyor(), true, "bitti, yağ bekleniyor");
        esit(d("bitti", 800, 150.0).yagBekleniyor(), false, "yağ yazıldı");
        esit(d("sirada", 800, null).yagBekleniyor(), false, "sıradayken beklenmez");

        esit(SiraSonuc.tutulsunMu(1000, 1000 + 23 * S, true), true, "yağlı 23 saat kalır");
        esit(SiraSonuc.tutulsunMu(1000, 1000 + 24 * S, true), false, "yağlı 24 saatte kalkar");
        esit(SiraSonuc.tutulsunMu(1000, 1000 + 47 * S, false), true, "yağsız 47 saat kalır");
        esit(SiraSonuc.tutulsunMu(1000, 1000 + 48 * S, false), false, "yağsız 48 saatte kalkar");
        esit(SiraSonuc.tutulsunMu(0, 5 * 24 * S, true), true, "kayıt yoksa kalır");
        esit(SiraSonuc.tutulsunMu(5000, 1000, true), true, "saat geri gittiyse kalır");

        esit(SiraDurumu.ondalik(0.04), "0", "sıfıra yuvarlanır");
        esit(SiraDurumu.ondalik(12.95), "13", "üste yuvarlanır");

        System.out.println((bad == 0 ? "PASS " : "FAIL ") + (n - bad) + "/" + n + " SiraSonuc");
        System.exit(bad == 0 ? 0 : 1);
    }
}
