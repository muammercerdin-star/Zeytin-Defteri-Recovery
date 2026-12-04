package com.zeytindefteri.app;

/** Yağhane ekranlarının saf yardımcıları: TL/kg/litre biçimi, elle yazılan sayı, kap sayısı, durum etiketleri. */
public final class YaghaneUiTest {
    private static int checks;

    private YaghaneUiTest() {
    }

    static void eq(Object expected, Object actual, String what) {
        checks++;
        if (!expected.equals(actual)) {
            throw new AssertionError("BAŞARISIZ: " + what + " beklenen=" + expected + " gelen=" + actual);
        }
    }

    public static void main(String[] args) {
        eq("12.450 ₺", YaghaneUi.tl(12450), "TL binlik");
        eq("1.250,75 ₺", YaghaneUi.tl(1250.75), "TL kuruş");
        eq("+1.800 ₺", YaghaneUi.signedTl(1800), "artı");
        eq("-1.750 ₺", YaghaneUi.signedTl(-1750), "eksi");
        eq("12.400 kg", YaghaneUi.kg(12400), "kg");
        eq("85,5 lt", YaghaneUi.litre(85.5), "litre");
        eq(12400.0, YaghaneUi.parseNumber("12400"), "düz sayı");
        eq(12400.0, YaghaneUi.parseNumber("12.400"), "binlik nokta");
        eq(12400.0, YaghaneUi.parseNumber("12 400"), "boşluklu");
        eq(85.5, YaghaneUi.parseNumber("85,5"), "ondalık virgül");
        eq(1250.75, YaghaneUi.parseNumber("1.250,75"), "binlik + virgül");
        eq(2.5, YaghaneUi.parseNumber("2.5"), "ondalık nokta");
        eq(true, Double.isNaN(YaghaneUi.parseNumber("")), "boş");
        eq(true, Double.isNaN(YaghaneUi.parseNumber("abc")), "harf");
        eq(3, YaghaneUi.leadingCount("3 Box"), "kap sayısı");
        eq(0, YaghaneUi.leadingCount("Havuz 14"), "havuz numarası kap sayılmaz");
        eq("SIKIMDA (TV)", YaghaneUi.statusLabel(YaghaneQueue.PRESSING), "durum etiketi");
        eq("YAĞI HAZIR", YaghaneUi.statusLabel(YaghaneQueue.READY), "yağı hazır");
        eq("Çuval", YaghaneUi.typeLabel(YaghaneQueue.TYPE_CUVAL), "kap tipi");
        eq("Hak yağ", YaghaneUi.channelLabel(YaghaneFinance.HAK_YAG), "kanal");
        System.out.println("PASS: " + checks + " yağhane ekran yardımcısı kontrolü");
    }
}
