package com.zeytindefteri.app;

/**
 * Yağhane mevsimi kararı (saf mantık; host'ta test edilir).
 * Sıkım Ekim'de başlar, bölgeye göre Şubat'a kadar sürer. Bu aylarda boş "Sıra ekle" kartı ana ekranda
 * yukarıda, belirgin gösterilir; mevsim dışında aşağıda kalır.
 */
final class SiraMevsim {

    private SiraMevsim() {
    }

    /** ay: 1 (Ocak) – 12 (Aralık). */
    static boolean yaghaneMevsimi(int ay) {
        if (ay >= 10 && ay <= 12) {
            return true;
        }
        return ay == 1 || ay == 2;
    }
}
