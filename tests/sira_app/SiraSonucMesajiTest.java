package com.zeytindefteri.app;

import org.json.JSONObject;

/** Telefonda kurulan "Yağın hazır" mesajı. */
public final class SiraSonucMesajiTest {

    static int n = 0;
    static int bad = 0;

    static void esit(Object a, Object b, String ad) {
        n++;
        if (!b.equals(a)) {
            bad++;
            System.out.println("FAIL " + ad + " → '" + a + "'");
        }
    }

    static SiraDurumu d(String durum, double kg, Double yag, String fabrika) {
        JSONObject o = new JSONObject();
        o.put("durum", durum);
        o.put("kg", kg);
        o.put("kasa", 0);
        o.put("fabrika", fabrika);
        o.put("yag_kg", yag == null ? JSONObject.NULL : yag);
        return SiraDurumu.coz(o);
    }

    public static void main(String[] args) {
        SiraDurumu tam = d("bitti", 718, 153.0, "Ortahan Zeytin Yağı Fabrikası");
        esit(SiraSonucMesaji.metin("M. Çerdin", "1 Aralık 2026", tam),
                "Sayın M. Çerdin,\n1 Aralık 2026 tarihli sıkımınız tamamlandı. 718 kg zeytininizden 153 litre yağınız çıktı"
                        + " (1 litre için 4,7 kg zeytin). Bereketli olsun. Yağınızı teslim almaya gelebilirsiniz."
                        + "\n— Ortahan Zeytin Yağı Fabrikası",
                "tam mesaj");
        esit(SiraSonucMesaji.metin("", "1 Aralık 2026", tam).startsWith("Merhaba,\n"), true, "isimsiz: Merhaba");
        esit(SiraSonucMesaji.metin(null, "", tam).contains("\nSıkımınız tamamlandı."), true, "tarihsiz");
        esit(SiraSonucMesaji.metin("A", "1 Aralık 2026", d("bitti", 718, null, "F")), "", "yağ yoksa mesaj yok");
        esit(SiraSonucMesaji.metin("A", "1 Aralık 2026", d("isleniyor", 718, 153.0, "F")), "", "bitmeden mesaj yok");
        esit(SiraSonucMesaji.metin("A", "x", d("bitti", 2400, 480.5, "")).contains("2.400 kg zeytininizden 480,5 litre"), true, "binlik ve ondalık");
        esit(SiraSonucMesaji.metin("A", "x", d("bitti", 2400, 480.5, "")).contains("—"), false, "fabrika adı yoksa imza yok");
        esit(SiraSonucMesaji.kisa(tam), "153 litre yağın çıktı · 1 litre için 4,7 kg", "kısa satır");
        esit(SiraSonucMesaji.baslik(tam), "Yağın hazır · Ortahan Zeytin Yağı Fabrikası", "başlık");
        esit(SiraSonucMesaji.baslik(d("bitti", 1, 1.0, "")), "Yağın hazır", "fabrikasız başlık");
        esit(SiraSonucMesaji.sesli("M. Çerdin", "1 Aralık 2026", tam),
                "Sayın M. Çerdin. 1 Aralık 2026 tarihli sıkımınız tamamlandı. 718 kilo zeytininizden 153 litre yağınız"
                        + " çıktı. Bir litre için 4,7 kilo zeytin. Bereketli olsun. Yağınızı teslim almaya gelebilirsiniz."
                        + " Ortahan Zeytin Yağı Fabrikası.",
                "sesli metin");
        esit(SiraSonucMesaji.sesli("", "x", tam).startsWith("Merhaba. "), true, "sesli isimsiz");
        esit(SiraSonucMesaji.sesli("A", "x", tam).contains(" kg"), false, "seslide kısaltma yok");
        esit(SiraSonucMesaji.sesli("A", "x", d("bitti", 718, null, "F")), "", "seslide yağ yoksa boş");
        esit(SiraSonucMesaji.okunsunMu(false, false, false), true, "zil açık ya da titreşimde okunur");
        esit(SiraSonucMesaji.okunsunMu(true, false, false), false, "sesli takibi kapattıysa okunmaz");
        esit(SiraSonucMesaji.okunsunMu(false, true, false), false, "tam sessizde okunmaz");
        esit(SiraSonucMesaji.okunsunMu(false, false, true), false, "Rahatsız Etmeyin'de okunmaz");
        esit(SiraSonucMesaji.tarih(1, 12, 2026), "1 Aralık 2026", "tarih");
        esit(SiraSonucMesaji.tarih(30, 11, 2026), "30 Kasım 2026", "Kasım");
        esit(SiraSonucMesaji.tarih(5, 13, 2026), "", "geçersiz ay");
        System.out.println((bad == 0 ? "PASS " : "FAIL ") + (n - bad) + "/" + n + " SiraSonucMesaji");
        System.exit(bad == 0 ? 0 : 1);
    }
}
