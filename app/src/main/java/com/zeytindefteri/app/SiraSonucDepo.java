package com.zeytindefteri.app;

import android.content.Context;
import android.content.SharedPreferences;

/** SiraSonuc için telefonda tutulan "bitti ilk görülme anı" (token → ms). Sunucuya gitmez. */
final class SiraSonucDepo {

    private static final String DOSYA = "sira_sonuc";

    private SiraSonucDepo() {
    }

    /** Bu sıranın "bitti" olarak ilk görüldüğü an; ilk kez görülüyorsa şimdi yazılır. */
    static long ilkGorulme(Context c, String token, long simdi) {
        SharedPreferences p = c.getSharedPreferences(DOSYA, Context.MODE_PRIVATE);
        long v = p.getLong(token, 0L);
        if (v > 0) {
            return v;
        }
        p.edit().putLong(token, simdi).apply();
        return simdi;
    }

    static void unut(Context c, String token) {
        c.getSharedPreferences(DOSYA, Context.MODE_PRIVATE).edit().remove(token).apply();
    }
}
