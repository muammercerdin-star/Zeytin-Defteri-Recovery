package com.zeytindefteri.app;

import org.json.JSONObject;

/**
 * YD45 İş 4 host testleri: patron ekranlarında işaretli tutar ve miktar biçimleme.
 * Sıfır, artı, eksi ve yuvarlanınca sıfır görünen çok küçük değerler doğrulanır.
 */
final class PatronBicimTest {

    private static int gecen;

    private PatronBicimTest() {
    }

    private static void esit(Object beklenen, Object gercek, String aciklama) {
        boolean ayni = beklenen == null ? gercek == null : beklenen.equals(gercek);
        if (!ayni) {
            throw new AssertionError("BAŞARISIZ: " + aciklama + " | beklenen=" + beklenen + " gerçek=" + gercek);
        }
        gecen++;
    }

    public static void main(String[] args) throws Exception {
        // 1. Kuruş: sıfır, artı, eksi (TL ve yalın)
        esit("0 TL", PatronBicim.yonluTl(0L, true), "giren 0 → işaretsiz 0 TL");
        esit("0 TL", PatronBicim.yonluTl(0L, false), "çıkan 0 → işaretsiz 0 TL");
        esit("+1.250 TL", PatronBicim.yonluTl(125000L, true), "giren artı TL");
        esit("−1.250 TL", PatronBicim.yonluTl(125000L, false), "çıkan eksi TL");
        esit("+1.250,50 TL", PatronBicim.yonluTl(125050L, true), "giren kuruşlu TL");
        esit("−50,05 TL", PatronBicim.yonluTl(5005L, false), "çıkan tek hane kuruş TL");

        esit("0", PatronBicim.yonluTutar(0L, true), "yönlü tutar 0 (+)");
        esit("0", PatronBicim.yonluTutar(0L, false), "yönlü tutar 0 (−)");
        esit("+500", PatronBicim.yonluTutar(50000L, true), "yönlü tutar +500");
        esit("−500", PatronBicim.yonluTutar(50000L, false), "yönlü tutar −500");

        esit("0 TL", PatronBicim.isaretliTl(0L), "işaretli TL 0");
        esit("+2.350 TL", PatronBicim.isaretliTl(235000L), "işaretli TL artı");
        esit("−2.350 TL", PatronBicim.isaretliTl(-235000L), "işaretli TL eksi");
        esit("−50,25 TL", PatronBicim.isaretliTl(-5025L), "işaretli TL eksi kuruşlu");

        // 2. Ödeme şekline göre satır
        esit("0 TL", PatronBicim.girisCikisTl(0L, 0L), "ödeme şekli 0 / 0 → 0 TL");
        esit("+1.000 TL", PatronBicim.girisCikisTl(100000L, 0L), "ödeme şekli yalnız giriş");
        esit("+1.000 / −500 TL", PatronBicim.girisCikisTl(100000L, 50000L), "ödeme şekli giriş ve çıkış");
        esit("0 / −500 TL", PatronBicim.girisCikisTl(0L, 50000L), "ödeme şekli giriş 0, çıkış var");

        // 3. Litre: sıfır, artı, eksi, yuvarlanınca sıfır
        esit("0 lt", PatronBicim.yonluLt(0.0, true), "tank giriş 0 → 0 lt");
        esit("0 lt", PatronBicim.yonluLt(0.0, false), "tank çıkış 0 → 0 lt");
        esit("0 lt", PatronBicim.yonluLt(-0.0, false), "tank çıkış -0.0 → 0 lt");
        esit("0 lt", PatronBicim.yonluLt(0.004, true), "tank giriş yuvarlanınca 0 → 0 lt");
        esit("0 lt", PatronBicim.yonluLt(-0.004, false), "tank çıkış yuvarlanınca 0 → 0 lt");
        esit("+0,01 lt", PatronBicim.yonluLt(0.005, true), "tank giriş 0,005 → +0,01 lt");
        esit("−0,01 lt", PatronBicim.yonluLt(0.005, false), "tank çıkış 0,005 → −0,01 lt");
        esit("+1.250,5 lt", PatronBicim.yonluLt(1250.5, true), "tank giriş binlik");
        esit("−40 lt", PatronBicim.yonluLt(40.0, false), "tank çıkış tam");

        esit("0 lt", PatronBicim.isaretliLt(0.0), "tank net 0");
        esit("0 lt", PatronBicim.isaretliLt(-0.0), "tank net -0.0");
        esit("0 lt", PatronBicim.isaretliLt(0.004), "tank net +0.004 yuvarlanınca 0");
        esit("0 lt", PatronBicim.isaretliLt(-0.004), "tank net -0.004 yuvarlanınca 0");
        esit("0 lt", PatronBicim.isaretliLt(-0.0001), "tank net -0.0001 yuvarlanınca 0");
        esit("+12,5 lt", PatronBicim.isaretliLt(12.5), "tank net artı");
        esit("−12,5 lt", PatronBicim.isaretliLt(-12.5), "tank net eksi");
        esit("−0,01 lt", PatronBicim.isaretliLt(-0.005), "tank net -0.005 → −0,01 lt");

        esit("0 lt / 0 lt", PatronBicim.girisCikisLt(0.0, 0.0), "tank türü 0 / 0");
        esit("0 lt / 0 lt", PatronBicim.girisCikisLt(0.001, -0.001), "tank türü yuvarlanınca 0 / 0");
        esit("+120 lt / 0 lt", PatronBicim.girisCikisLt(120.0, 0.0), "tank türü yalnız giriş");
        esit("0 lt / −40 lt", PatronBicim.girisCikisLt(0.0, 40.0), "tank türü yalnız çıkış");
        esit("+120 lt / −40 lt", PatronBicim.girisCikisLt(120.0, 40.0), "tank türü giriş ve çıkış");

        // 4. sayiYaz ve sıfır işareti temizleme: yuvarlanınca 0 olan çok küçük eksi değerler
        esit("0", PatronBicim.sayiYaz(-0.0, 2, 0), "sayiYaz -0.0");
        esit("0", PatronBicim.sayiYaz(-0.004, 2, 0), "sayiYaz -0.004 (2 ondalık)");
        esit("0,00", PatronBicim.sayiYaz(-0.004, 2, 2), "sayiYaz -0.004 (min 2 ondalık)");
        esit("0", PatronBicim.sayiYaz(-0.04, 1, 0), "sayiYaz -0.04 (1 ondalık)");
        esit("0", PatronBicim.sayiYaz(-0.4, 0, 0), "sayiYaz -0.4 (0 ondalık)");
        esit("−0,01", PatronBicim.sayiYaz(-0.005, 2, 0), "sayiYaz -0.005 → −0,01");
        esit("–", PatronBicim.sayiYaz(Double.NaN, 2, 0), "sayiYaz NaN");
        esit("0", PatronBicim.sifirIsaretiTemizle("-0"), "temizle -0");
        esit("0", PatronBicim.sifirIsaretiTemizle("−0"), "temizle −0");
        esit("0,00", PatronBicim.sifirIsaretiTemizle("-0,00"), "temizle -0,00");
        esit("0", PatronBicim.sifirIsaretiTemizle("+0"), "temizle +0");
        esit("-0,01", PatronBicim.sifirIsaretiTemizle("-0,01"), "temizle sıfır dışı eksi korunur");

        // 5. Patron modellerinden doğrudan doğrulama
        esit("0 TL", RaporModel.isaretliTlYaz(0L), "RaporModel.isaretliTlYaz(0)");
        esit("0 lt", RaporModel.ltYaz(-0.001), "RaporModel.ltYaz(-0.001)");
        esit("0 kg", RaporModel.kgYaz(-0.04), "RaporModel.kgYaz(-0.04)");
        esit("0 ton", RaporModel.tonYaz(-0.001), "RaporModel.tonYaz(-0.001)");
        esit("0 TL", KasaModel.farkYaz(0L), "KasaModel.farkYaz(0)");
        KasaModel.Hareket sifirCikis = new KasaModel.Hareket(
                new JSONObject("{\"id\":1,\"zaman\":1000,\"gun\":\"2026-12-05\",\"kaynak\":\"MASRAF\",\"iptal\":0,\"surum\":1,\"op_id\":\"s1\"}"),
                new JSONObject("{\"yon\":\"C\",\"kategori\":\"diger\",\"tutar_kurus\":0,\"sekil\":\"nakit\",\"aciklama\":\"\"}")
        );
        esit("0 TL", KasaModel.yonluTlYaz(sifirCikis), "KasaModel.yonluTlYaz(0 çıkış)");
        esit("2 üretici · bugün 0 TL veresiye, 0 TL tahsilat",
                CariModel.veresiyeKokpitAltYazisi(2, 0, 0L, 0L),
                "CariModel.veresiyeKokpitAltYazisi bugunVeresiye=0 işaretsiz");
        esit("2 üretici · bugün +2.350 TL veresiye, 3.000 TL tahsilat",
                CariModel.veresiyeKokpitAltYazisi(2, 0, 235000L, 300000L),
                "CariModel.veresiyeKokpitAltYazisi bugunVeresiye>0 artı işaretli");
        esit("0 lt", CariModel.ltYaz(-0.001), "CariModel.ltYaz(-0.001) → 0 lt");
        esit("0,00", KokpitModel.sayiYaz(-0.001, 2, 2), "KokpitModel.sayiYaz(-0.001, 2, 2) → 0,00");
        esit("0 TL", KokpitModel.tl(-0.001), "KokpitModel.tl(-0.001) → 0 TL");
        esit("0 lt", DepoModel.litreYaz(-0.001), "DepoModel.litreYaz(-0.001) → 0 lt");
        esit("0 ton", DepoModel.tonYaz(-0.001), "DepoModel.tonYaz(-0.001) → 0 ton");

        System.out.println("PASS: " + gecen + " PatronBicim testi");
    }
}
