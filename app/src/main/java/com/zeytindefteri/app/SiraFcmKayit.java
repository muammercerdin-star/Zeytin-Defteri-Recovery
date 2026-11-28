package com.zeytindefteri.app;

import android.content.Context;
import com.google.firebase.messaging.FirebaseMessaging;
import java.util.List;

/**
 * Çiftçinin cihazını sıra sunucusuna (sira.zeytindefteri.tr) kaydeder; böylece fabrikacı "Başlat" der demez
 * sunucu ANLIK bildirim itebilir (uygulama kapalıyken de). Kişisel veri gitmez: yalnız sıra token'ı + cihazın
 * FCM kayıt anahtarı (bir cihaz tanımlayıcısı). Sunucu çiftçinin kim olduğunu bilmez.
 *
 * Android katmanı: FCM anahtarını almak Firebase'e bağlıdır (host'ta derlenmez), bu yüzden ayrı tutulur.
 * POST'un saf mantığı SiraBulut.fcmKaydet'tedir (host'ta derlenir). Ağ çağrısı arka planda yapılır.
 */
final class SiraFcmKayit {

    private SiraFcmKayit() {
    }

    /** Bir sıra eklenince cihazı o sıraya kaydeder. Başarısızlık sessizdir; yerel yoklama (SiraYoklama) yedektir. */
    static void kaydet(Context c, final String siraToken) {
        if (!SiraBulut.gecerliToken(siraToken)) {
            return;
        }
        FirebaseMessaging.getInstance().getToken().addOnSuccessListener(fcm -> {
            if (fcm == null || fcm.isEmpty()) {
                return;
            }
            new Thread(() -> SiraBulut.fcmKaydet(siraToken, fcm), "zd-sira-fcm").start();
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
            for (String t : tokenlar) {
                SiraBulut.fcmKaydet(t, fcm);
            }
        }, "zd-sira-fcm-yenile").start();
    }
}
