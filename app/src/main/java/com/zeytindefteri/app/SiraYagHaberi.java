package com.zeytindefteri.app;

import android.content.Context;
import android.content.SharedPreferences;

import java.util.Calendar;
import java.util.TimeZone;

/**
 * "Yağın hazır" bildirimini telefonda kurar ve gösterir. İki yerden çağrılır: sunucunun boş sinyali (FCM,
 * ZeytinMessagingService) ve yedek olarak sesli takip servisi (sinyal gecikirse). Aynı sıra için bir kez gösterilir.
 */
final class SiraYagHaberi {

    private static final String DOSYA = "sira_yag_haberi";

    private SiraYagHaberi() {
    }

    /** Durumu ağdan çeker; yağ yazıldıysa bildirimi gösterir. Ağ yoksa ya da yağ yoksa false (çağıran yedeğe düşer). */
    static boolean dene(Context c, String token) {
        SiraDurumu d = SiraBulut.durum(token);
        if (d == null) {
            return false;
        }
        return goster(c, token, d);
    }

    /** Elde olan durumla gösterir. Yağ yoksa false; bu sıra için zaten gösterildiyse sessizce true. */
    static boolean goster(Context c, String token, SiraDurumu d) {
        String metin = SiraSonucMesaji.metin(ad(c), bugun(), d);
        if (metin.isEmpty()) {
            return false;
        }
        SharedPreferences p = c.getApplicationContext().getSharedPreferences(DOSYA, Context.MODE_PRIVATE);
        synchronized (SiraYagHaberi.class) {
            if (p.getBoolean(token, false)) {
                return true;
            }
            p.edit().putBoolean(token, true).apply();
        }
        SiraBildirimci.goster(c, token, SiraSonucMesaji.baslik(d), SiraSonucMesaji.kisa(d), metin);
        return true;
    }

    /** Bu sıra için "Yağın hazır" zaten gösterildi mi. */
    static boolean gosterildiMi(Context c, String token) {
        return c.getApplicationContext().getSharedPreferences(DOSYA, Context.MODE_PRIVATE).getBoolean(token, false);
    }

    /** Sıram ekranındaki "Paylaş" için aynı metin. */
    static String paylasimMetni(Context c, SiraDurumu d) {
        return SiraSonucMesaji.metin(ad(c), bugun(), d);
    }

    /** Telefondaki hesap adı (sunucuya gitmez); yoksa boş. */
    static String ad(Context c) {
        if (TanitimModu.active(c)) {
            return TanitimModu.NAME;
        }
        try {
            com.google.firebase.auth.FirebaseUser u = com.google.firebase.auth.FirebaseAuth.getInstance().getCurrentUser();
            if (u != null && u.getDisplayName() != null) {
                return u.getDisplayName().trim();
            }
        } catch (RuntimeException ignored) {
            // Firebase hazır değilse isimsiz ("Merhaba,") yazılır.
        }
        return "";
    }

    private static String bugun() {
        Calendar k = Calendar.getInstance(TimeZone.getTimeZone("Europe/Istanbul"));
        return SiraSonucMesaji.tarih(k.get(Calendar.DAY_OF_MONTH), k.get(Calendar.MONTH) + 1, k.get(Calendar.YEAR));
    }
}
