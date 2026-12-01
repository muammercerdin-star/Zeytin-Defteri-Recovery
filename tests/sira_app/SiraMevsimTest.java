package com.zeytindefteri.app;

/** SiraMevsim: Ekim–Şubat yağhane mevsimi, Mart–Eylül değil. */
public final class SiraMevsimTest {

    public static void main(String[] args) {
        int n = 0;
        int bad = 0;
        boolean[] beklenen = {true, true, false, false, false, false, false, false, false, true, true, true};
        for (int ay = 1; ay <= 12; ay++) {
            n++;
            if (SiraMevsim.yaghaneMevsimi(ay) != beklenen[ay - 1]) {
                bad++;
                System.out.println("FAIL ay " + ay);
            }
        }
        n++;
        if (SiraMevsim.yaghaneMevsimi(0) || SiraMevsim.yaghaneMevsimi(13)) {
            bad++;
            System.out.println("FAIL geçersiz ay");
        }
        System.out.println((bad == 0 ? "PASS " : "FAIL ") + (n - bad) + "/" + n + " SiraMevsim");
        System.exit(bad == 0 ? 0 : 1);
    }
}
