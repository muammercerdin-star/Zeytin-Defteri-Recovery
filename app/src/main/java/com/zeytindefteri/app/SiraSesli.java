package com.zeytindefteri.app;

/**
 * Canlı sesli takip için ANONS kararı (saf mantık; host'ta test edilir, Android'den bağımsız).
 * Ne zaman ne söyleneceğini belirler; sesli okuma (TTS) ve ön plan servisi Android katmanındadır
 * (SiraTakipServisi). Böylece "ne konuşulacak" kısmı güvenle test edilir.
 *
 * Kilometre taşları: önünde 5 · 3 · 1 kişi; sıradaki sensin; sıra sende (işleniyor); işlem bitti.
 * Her eşik BİR KEZ. Sayı artsa bile (sıra geri gitse) tekrar anons edilmez; yalnız ilk kez, azalırken.
 */
final class SiraSesli {

    static final int[] ESIKLER = {5, 3, 1};

    /** Takip boyunca taşınan hafıza (servis saklar). */
    static final class Hafiza {
        boolean baslangic;   // "canlı takip başladı" anonsu yapıldı mı
        int esikBiti;        // anons edilen önünde kilometre taşlarının biti (ESIKLER indeksleri)
        boolean siradaki;    // "sıradaki sensin" anonsu yapıldı mı
        boolean isleniyor;   // "sıra sende / işleniyor" anonsu yapıldı mı
        boolean bitti;       // "işlem bitti" anonsu yapıldı mı (servis yağı beklerken tekrar söylenmez)
    }

    /** Bir anons sonucu: konuşulacak mı, metin, ve takip bitsin mi. */
    static final class Anons {
        final boolean konus;
        final String metin;
        final boolean dur;
        Anons(boolean konus, String metin, boolean dur) {
            this.konus = konus;
            this.metin = metin;
            this.dur = dur;
        }
        static final Anons SESSIZ = new Anons(false, "", false);
    }

    private SiraSesli() {
    }

    /** d: güncel durum (null = ulaşılamadı → sessiz, takip sürer). h: hafıza (yerinde güncellenir). */
    static Anons karar(SiraDurumu d, Hafiza h) {
        if (d == null) {
            return Anons.SESSIZ;
        }
        int adim = d.adim();
        if (adim == SiraDurumu.ADIM_BITTI) {
            boolean ilk = !h.bitti;
            h.bitti = true;
            return new Anons(ilk, ilk ? "İşlem bitti, yağın hazır." : "", true);
        }
        if (adim == SiraDurumu.ADIM_IPTAL) {
            return new Anons(false, "", true);
        }
        if (!h.baslangic) {
            h.baslangic = true;
            // Başlangıçta geçilmiş kilometre taşlarını işaretle: aynı sayıyı iki kez söylemeyelim.
            for (int i = 0; i < ESIKLER.length; i++) {
                if (d.onunde <= ESIKLER[i]) {
                    h.esikBiti |= (1 << i);
                }
            }
            if (adim == SiraDurumu.ADIM_ISLENIYOR) {
                h.isleniyor = true;
                return new Anons(true, "Canlı takip açık. Sıra sende, zeytinin makineye giriyor.", false);
            }
            if (d.onunde > 0) {
                return new Anons(true, "Canlı takip başladı. Önünde " + d.onunde + " kişi var.", false);
            }
            h.siradaki = true;
            return new Anons(true, "Canlı takip başladı. Sıradaki sensin, hazırlan.", false);
        }
        if (adim == SiraDurumu.ADIM_ISLENIYOR) {
            if (!h.isleniyor) {
                h.isleniyor = true;
                return new Anons(true, "Sıra sana geldi. Zeytinin makineye giriyor.", false);
            }
            return Anons.SESSIZ;
        }
        if (adim == SiraDurumu.ADIM_SIRADA) {
            if (d.onunde == 0) {
                if (!h.siradaki) {
                    h.siradaki = true;
                    return new Anons(true, "Sıradaki sensin, hazırlan.", false);
                }
                return Anons.SESSIZ;
            }
            for (int i = 0; i < ESIKLER.length; i++) {
                int bit = 1 << i;
                if (d.onunde <= ESIKLER[i] && (h.esikBiti & bit) == 0) {
                    h.esikBiti |= bit;
                    return new Anons(true, "Önünde " + d.onunde + " kişi kaldı.", false);
                }
            }
        }
        return Anons.SESSIZ;
    }
}
