package com.zeytindefteri.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;

/**
 * Patron bildirimi (Faz 3). Sunucudan gelen FCM iletisi İÇERİKSİZDİR (yalnız type=patron_olay): telefon olayları
 * kendi oturumuyla /api/yaghane/olaylar'dan çeker ve bildirimi burada kurar. Olay metni Google'dan geçmez.
 * - Tek bildirim, sabit etiket: yeni olay geldikçe aynı bildirim güncellenir ("3 yeni uyarı" + son olay metni).
 * - Görünürlük PRIVATE; kilit ekranında yalnız "Yağhane: yeni uyarı" (publicVersion) görünür.
 * - Dokununca PatronOlaylarActivity açılır.
 * - Bildirilen son olay kimliği "patron_onbellek"te; aynı olay iki kez bildirilmez.
 * - Android 13+ bildirim izni yoksa ya da uygulamada bildirim kapalıysa sessizce çıkar.
 * Çerez, jeton ve olay içeriği loglanmaz.
 */
final class PatronBildirim {

    /** FCM iletisindeki type değeri (sunucu: PATRON_ITME_TURU). */
    static final String TUR = "patron_olay";
    static final String KANAL = "yaghane_uyari";
    static final String KANAL_ADI = "Yağhane uyarıları";
    static final String ETIKET = "zd-patron-uyari";
    static final int KIMLIK = 0;
    /** Bir itmede en çok bu kadar sayfa (200'er) yeni olay okunur. */
    private static final int SAYFA_EN_COK = 3;
    private static final int SAYFA = 200;
    private static final String IZIN = "android.permission.POST_NOTIFICATIONS";

    private PatronBildirim() {
    }

    /** Android 13+ bildirim izni var mı (eski sürümlerde her zaman var sayılır). */
    static boolean izinVar(Context c) {
        if (Build.VERSION.SDK_INT < 33) {
            return true;
        }
        return c.checkSelfPermission(IZIN) == PackageManager.PERMISSION_GRANTED;
    }

    static void kanalKur(Context c) {
        if (Build.VERSION.SDK_INT < 26) {
            return;
        }
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) {
            return;
        }
        NotificationChannel ch = new NotificationChannel(KANAL, KANAL_ADI, NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("Ofiste iptal, kilo değişikliği, düşük randıman ya da hat durunca haber verir.");
        nm.createNotificationChannel(ch);
    }

    /**
     * FCM "patron_olay" iletisi geldi (ZeytinMessagingService, arka plan iş parçacığı). Yeni olaylar kısa zaman
     * aşımıyla çekilir ve bildirim kurulur. Ağ yoksa ya da oturum düştüyse sessizce çıkılır; olaylar kokpitte durur.
     */
    static void itmeGeldi(Context c) {
        Context app = c.getApplicationContext();
        if (!izinVar(app)) {
            return;
        }
        PatronDepo depo = new PatronDepo(app);
        if (!depo.oturumVar() || !depo.bildirimAcik()) {
            return;
        }
        SiraPatronIstemci istemci = new SiraPatronIstemci(depo);
        long sonra = depo.sonBildirilen();
        OlayModel.Olay son = null;
        int okunmamis = 0;
        try {
            for (int i = 0; i < SAYFA_EN_COK; i++) {
                OlayModel m = OlayModel.oku(istemci.yeniOlaylar(sonra, SAYFA));
                if (m == null || m.olaylar.isEmpty()) {
                    break;
                }
                son = PatronEkran.olayAdlariniCoz(depo, m).enYeni();
                okunmamis = m.okunmamis;
                sonra = son.id;
                if (m.olaylar.size() < SAYFA) {
                    break;
                }
            }
        } catch (PatronYanit.Hata h) {
            return;
        }
        if (son == null) {
            return;
        }
        synchronized (PatronBildirim.class) {
            if (son.id <= depo.sonBildirilen()) {
                return;
            }
            depo.sonBildirilenYaz(son.id);
        }
        goster(app, son, Math.max(1, okunmamis));
    }

    /** Bildirimi kurar (aynı etiketle günceller). Metin yalnız telefonda, olay cevabından kurulur. */
    @SuppressWarnings("deprecation")
    static void goster(Context c, OlayModel.Olay son, int okunmamis) {
        Context app = c.getApplicationContext();
        if (!izinVar(app)) {
            return;
        }
        NotificationManager nm = (NotificationManager) app.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || !nm.areNotificationsEnabled()) {
            return;
        }
        kanalKur(app);
        String baslik = OlayModel.bildirimBasligi(okunmamis);
        String metin = OlayModel.metin(son);
        Intent ac = new Intent(app, PatronOlaylarActivity.class);
        ac.putExtra(PatronOlaylarActivity.EK_SON_ID, son.id);
        ac.putExtra(PatronOlaylarActivity.EK_BILDIRIMDEN, true);
        ac.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int bayrak = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pending = PendingIntent.getActivity(app, ETIKET.hashCode(), ac, bayrak);

        Notification.Builder genel = yeniBuilder(app);
        genel.setSmallIcon(R.drawable.ic_bell_line);
        genel.setContentTitle(OlayModel.KILIT_METNI);
        genel.setContentIntent(pending);
        genel.setAutoCancel(true);

        Notification.Builder b = yeniBuilder(app);
        b.setSmallIcon(R.drawable.ic_bell_line);
        b.setContentTitle(baslik);
        b.setContentText(metin);
        b.setStyle(new Notification.BigTextStyle().bigText(metin));
        b.setContentIntent(pending);
        b.setAutoCancel(true);
        b.setCategory(Notification.CATEGORY_EVENT);
        b.setVisibility(Notification.VISIBILITY_PRIVATE);
        b.setPublicVersion(genel.build());
        b.setNumber(okunmamis);
        b.setPriority(Notification.PRIORITY_HIGH);
        try {
            nm.notify(ETIKET, KIMLIK, b.build());
        } catch (SecurityException ignored) {
            // İzin çalışma anında geri alınmış olabilir; uyarı kokpitte yine görünür.
            return;
        }
    }

    /** Uyarılar ekranı açılınca ya da çıkışta bildirim kaldırılır. */
    static void kapat(Context c) {
        NotificationManager nm = (NotificationManager) c.getApplicationContext().getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) {
            return;
        }
        nm.cancel(ETIKET, KIMLIK);
    }

    @SuppressWarnings("deprecation")
    private static Notification.Builder yeniBuilder(Context app) {
        if (Build.VERSION.SDK_INT >= 26) {
            return new Notification.Builder(app, KANAL);
        }
        return new Notification.Builder(app);
    }
}
