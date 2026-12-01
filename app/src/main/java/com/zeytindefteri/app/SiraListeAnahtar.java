package com.zeytindefteri.app;

import android.content.Context;
import android.content.SharedPreferences;

/**
 * Sıra listesi anahtarı telefonda, sıra token'ıyla birlikte saklanır (yalnız bu telefonda; sunucuya gitmez).
 * QR okutulunca ya da uygulama linki (…/s/<token>#l=…) açılınca yazılır.
 */
final class SiraListeAnahtar {

    private static final String PREF = "sira_liste_anahtar";

    private SiraListeAnahtar() {
    }

    static void kaydet(Context c, String token, String anahtar) {
        if (token == null || !SiraListe.anahtarGecerli(anahtar)) {
            return;
        }
        prefs(c).edit().putString(token, anahtar).apply();
    }

    /** QR/link metninden anahtarı çıkarır ve o token için saklar. */
    static void linktenKaydet(Context c, String token, String ham) {
        kaydet(c, token, SiraQr.listeAnahtari(ham));
    }

    static String al(Context c, String token) {
        if (token == null) {
            return null;
        }
        return prefs(c).getString(token, null);
    }

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREF, Context.MODE_PRIVATE);
    }
}
