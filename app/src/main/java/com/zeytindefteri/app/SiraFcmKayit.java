package com.zeytindefteri.app;

import android.content.Context;
import android.content.SharedPreferences;
import com.google.firebase.messaging.FirebaseMessaging;
import java.util.List;

/**
 * Çiftçinin cihazını sıra sunucusuna (sira.zeytindefteri.tr) kaydeder; böylece fabrikacı "Başlat" der demez
 * sunucu ANLIK bildirim itebilir (uygulama kapalıyken de). Kişisel veri gitmez: yalnız sıra token'ı + cihazın
 * FCM kayıt anahtarı (bir cihaz tanımlayıcısı). Sunucu çiftçinin kim olduğunu bilmez.
 *
 * Android katmanı: FCM anahtarını almak Firebase'e bağlıdır (host'ta derlenmez), bu yüzden ayrı tutulur.
 * POST'un saf mantığı SiraBulut.fcmKaydet'tedir (host'ta derlenir). Ağ çağrısı arka planda yapılır.
 *
 * Başarılı kayıt bir bayrakla işaretlenir: yerel yoklama (SiraYoklama), FCM aktifken bildirim ATMAZ (çift
 * bildirimi önler); yalnız FCM yoksa/başarısızsa yedek bildirir.
 */
final class SiraFcmKayit {

    private static final String PREF = "sira_fcm";
    private static final String ANAHTAR_OK = "kayit_ts";
    // Sunucu kaydı 24 saat yaşar; cihaz normal kullanımda (Sıram'ı açma, resume) tazelenir. 36 saat tolerans.
    private static final long AKTIF_MS = 36L * 3600 * 1000;

    private SiraFcmKayit() {
    }

    private static SharedPreferences pref(Context c) {
        return c.getApplicationContext().getSharedPreferences(PREF, Context.MODE_PRIVATE);
    }

    private static void basariIsaretle(Context c) {
        pref(c).edit().putLong(ANAHTAR_OK, System.currentTimeMillis()).apply();
    }

    /** Bu cihaz için anlık FCM çalışıyor sayılır mı (son başarılı kayıt yeterince taze mi). */
    static boolean aktif(Context c) {
        long ts = pref(c).getLong(ANAHTAR_OK, 0);
        return ts > 0 && (System.currentTimeMillis() - ts) < AKTIF_MS;
    }

    /** Bir sıra eklenince cihazı o sıraya kaydeder. Başarısızlık sessizdir; yerel yoklama (SiraYoklama) yedektir. */
    static void kaydet(Context c, final String siraToken) {
        if (!SiraBulut.gecerliToken(siraToken)) {
            return;
        }
        final Context app = c.getApplicationContext();
        FirebaseMessaging.getInstance().getToken().addOnSuccessListener(fcm -> {
            if (fcm == null || fcm.isEmpty()) {
                return;
            }
            new Thread(() -> {
                if (SiraBulut.fcmKaydet(siraToken, fcm)) {
                    basariIsaretle(app);
                }
            }, "zd-sira-fcm").start();
        });
    }

    /** FCM anahtarı yenilenince (onNewToken) takip edilen tüm sıralar yeni anahtarla yeniden kaydedilir. */
    static void yenile(Context c, final String fcm) {
        if (fcm == null || fcm.isEmpty()) {
            return;
        }
        final Context app = c.getApplicationContext();
        new Thread(() -> {
            List<String> tokenlar = new SiraDefteri(new SiraDepo(app)).tokenlar();
            boolean ok = false;
            for (String t : tokenlar) {
                if (SiraBulut.fcmKaydet(t, fcm)) {
                    ok = true;
                }
            }
            if (ok) {
                basariIsaretle(app);
            }
        }, "zd-sira-fcm-yenile").start();
    }

    /** Takip edilen sıralar varsa kaydı tazeler (sunucudaki 24 saatlik satır düşmesin, bayrak taze kalsın). */
    static void yenileTakip(Context c) {
        final Context app = c.getApplicationContext();
        if (new SiraDefteri(new SiraDepo(app)).tokenlar().isEmpty()) {
            return;
        }
        FirebaseMessaging.getInstance().getToken().addOnSuccessListener(fcm -> {
            if (fcm != null && !fcm.isEmpty()) {
                yenile(app, fcm);
            }
        });
    }
}
