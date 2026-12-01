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
        // Sıkım fişi uyarlaması: kg birimi, hak yağı, kalan, asit, teslim
        JSONObject f = new JSONObject();
        f.put("kod", "4821");
        f.put("fabrika", "Örnek Fabrika");
        f.put("durum", "bitti");
        f.put("kg", 517.1);
        f.put("yag_kg", 103.35);
        f.put("yag_birimi", "kg");
        f.put("hak_yag", 10.34);
        f.put("kalan_yag", 93.01);
        f.put("asit", 0.2);
        f.put("teslim", JSONObject.NULL);
        SiraDurumu fd = SiraDurumu.coz(f);
        esit(fd.yagMetni(), "103,35 kg", "kg birimi iki ondalık");
        esit(fd.yagKisaMetni(), "103,35 kg", "kg kısa");
        esit(fd.hakMetni(), "10,34 kg", "hak yağı");
        esit(fd.kalanMetni(), "93,01 kg", "kalan yağ");
        esit(fd.asitMetni(), "0,2", "asit");
        esit(fd.randimanMetni(), "5 kg zeytine 1 kg yağ", "kg randıman");
        esit(fd.teslimEdildi(), false, "teslim edilmedi");
        String fm = SiraSonucMesaji.metin("A", "1 Aralık 2026", fd);
        esit(fm.contains("103,35 kg yağınız çıktı (1 kg yağ için 5 kg zeytin). Hak yağı 10,34 kg, size kalan 93,01 kg. Asit 0,2. Bereketli olsun."), true, "mesajda hak, kalan, asit: " + fm);
        String fs = SiraSonucMesaji.sesli("A", "", fd);
        esit(fs.contains("103,35 kilo yağınız çıktı. Bir kilo yağ için 5 kilo zeytin. Hak yağı 10,34 kilo. Size kalan 93,01 kilo. Asit 0,2."), true, "seslide kilo okunur: " + fs);
        esit(SiraSonucMesaji.kisa(fd), "103,35 kg yağın çıktı · 1 kg yağ için 5 kg · kalan 93,01 kg", "kısa satırda kalan");
        f.put("teslim", "14:20");
        esit(SiraDurumu.coz(f).teslimEdildi(), true, "teslim edildi");
        // Hak yoksa ve asit yoksa eski mesaj aynen kalır (litre).
        JSONObject l = new JSONObject(f.toString());
        l.put("yag_birimi", JSONObject.NULL);
        l.put("hak_yag", JSONObject.NULL);
        l.put("kalan_yag", 103.35);
        l.put("asit", JSONObject.NULL);
        SiraDurumu ld = SiraDurumu.coz(l);
        esit(ld.yagMetni(), "103,4 litre", "birim yoksa litre");
        esit(ld.kalanMetni(), "", "hak yoksa kalan yazılmaz");
        esit(SiraSonucMesaji.sonucEki(ld), "", "ek yok");
        JSONObject u = new JSONObject(l.toString());
        u.put("kg", 800);
        u.put("yag_kg", 185);
        u.put("kalan_yag", 185);
        u.put("ucret", 4000);
        u.put("ucret_kg", 5);
        SiraDurumu ud = SiraDurumu.coz(u);
        esit(ud.ucretMetni(), "4.000 TL", "ücret");
        esit(ud.ucretAyrinti(), "800 kg × 5 TL", "ücret ayrıntısı");
        esit(SiraSonucMesaji.metin("A", "", ud).contains("Sıkım ücreti 4.000 TL (800 kg × 5 TL). Bereketli olsun."), true, "mesajda ücret");
        esit(SiraSonucMesaji.sesli("A", "", ud).contains("Sıkım ücreti 4.000 lira. Bereketli"), true, "seslide lira");
        esit(ld.ucretMetni(), "", "ücret yoksa boş");
        esit(SiraDurumu.ondalik2(1033.5), "1.033,5", "ondalik2 binlik");
        esit(SiraDurumu.ondalik2(10.05), "10,05", "ondalik2 baştaki sıfır");
        esit(SiraDurumu.ondalik2(93.0), "93", "ondalik2 tam");
        System.out.println((bad == 0 ? "PASS " : "FAIL ") + (n - bad) + "/" + n + " SiraSonucMesaji");
        System.exit(bad == 0 ? 0 : 1);
    }
}
