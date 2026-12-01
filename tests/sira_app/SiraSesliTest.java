package com.zeytindefteri.app;

import org.json.JSONObject;

/** SiraSesli anons kararı testleri: başlangıç, kilometre taşları (5·3·1), sıradaki, işleniyor, bitti, iptal. */
public final class SiraSesliTest {

    static int n = 0;
    static int bad = 0;

    static void check(boolean ok, String ad) {
        n++;
        if (!ok) {
            bad++;
            System.out.println("FAIL " + ad);
        }
    }

    static SiraDurumu durum(String d, int onunde) {
        JSONObject o = new JSONObject();
        o.put("kod", "0000");
        o.put("durum", d);
        o.put("onunde", onunde);
        return SiraDurumu.coz(o);
    }

    public static void main(String[] args) {
        // Senaryo 1: uzaktan başla (önünde 8), eşiklere in, sıra sende, işleniyor, bitti.
        SiraSesli.Hafiza h = new SiraSesli.Hafiza();

        SiraSesli.Anons a = SiraSesli.karar(durum("sirada", 8), h);
        check(a.konus && a.metin.contains("8 kişi var") && !a.dur, "başlangıç: önünde 8");

        a = SiraSesli.karar(durum("sirada", 6), h);
        check(!a.konus, "6: eşik değil, sessiz");

        a = SiraSesli.karar(durum("sirada", 5), h);
        check(a.konus && a.metin.contains("5 kişi kaldı"), "eşik 5");

        a = SiraSesli.karar(durum("sirada", 5), h);
        check(!a.konus, "5 tekrar: sessiz");

        a = SiraSesli.karar(durum("sirada", 4), h);
        check(!a.konus, "4: eşik değil");

        a = SiraSesli.karar(durum("sirada", 3), h);
        check(a.konus && a.metin.contains("3 kişi kaldı"), "eşik 3");

        a = SiraSesli.karar(durum("sirada", 1), h);
        check(a.konus && a.metin.contains("1 kişi kaldı"), "eşik 1");

        a = SiraSesli.karar(durum("sirada", 0), h);
        check(a.konus && a.metin.contains("Sıradaki sensin"), "önünde 0: sıradaki sensin");

        a = SiraSesli.karar(durum("sirada", 0), h);
        check(!a.konus, "sıradaki sensin tekrar: sessiz");

        a = SiraSesli.karar(durum("isleniyor", 0), h);
        check(a.konus && a.metin.contains("makineye giriyor") && !a.dur, "işleniyor: sıra sende");

        a = SiraSesli.karar(durum("isleniyor", 0), h);
        check(!a.konus, "işleniyor tekrar: sessiz");

        a = SiraSesli.karar(durum("bitti", 0), h);
        check(a.konus && a.metin.contains("yağın hazır") && a.dur, "bitti: dur");
        a = SiraSesli.karar(durum("bitti", 0), h);
        check(!a.konus && a.dur, "bitti ikinci kez söylenmez (servis yağı beklerken)");

        // Senaryo 2: yakın başla (önünde 2) → geçilmiş eşikler (5,3) tekrar anons edilmez.
        SiraSesli.Hafiza h2 = new SiraSesli.Hafiza();
        a = SiraSesli.karar(durum("sirada", 2), h2);
        check(a.konus && a.metin.contains("2 kişi var"), "yakın başlangıç: önünde 2");
        a = SiraSesli.karar(durum("sirada", 1), h2);
        check(a.konus && a.metin.contains("1 kişi kaldı"), "yakın: eşik 1 yine söylenir");
        a = SiraSesli.karar(durum("sirada", 3), h2);
        check(!a.konus, "yakın: sıra geri gitse 3 tekrar söylenmez");

        // Senaryo 3: işleniyorken başla → doğrudan sıra sende.
        SiraSesli.Hafiza h3 = new SiraSesli.Hafiza();
        a = SiraSesli.karar(durum("isleniyor", 0), h3);
        check(a.konus && a.metin.contains("Sıra sende"), "işleniyorken başlangıç");

        // Senaryo 4: önünde 0'da başla → sıradaki sensin.
        SiraSesli.Hafiza h4 = new SiraSesli.Hafiza();
        a = SiraSesli.karar(durum("sirada", 0), h4);
        check(a.konus && a.metin.contains("Sıradaki sensin"), "sıfırda başlangıç");

        // Senaryo 5: iptal → sessiz ama dur.
        SiraSesli.Hafiza h5 = new SiraSesli.Hafiza();
        SiraSesli.karar(durum("sirada", 4), h5);
        a = SiraSesli.karar(durum("iptal", 0), h5);
        check(!a.konus && a.dur, "iptal: sessiz dur");

        // Senaryo 6: ulaşılamadı (null) → sessiz, dur değil.
        SiraSesli.Hafiza h6 = new SiraSesli.Hafiza();
        a = SiraSesli.karar(null, h6);
        check(!a.konus && !a.dur, "null: sessiz, takip sürer");

        System.out.println((bad == 0 ? "PASS " : "FAIL ") + (n - bad) + "/" + n + " SiraSesli");
        System.exit(bad == 0 ? 0 : 1);
    }
}
