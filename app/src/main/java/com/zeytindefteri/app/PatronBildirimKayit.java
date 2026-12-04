package com.zeytindefteri.app;

import android.content.Context;

import com.google.firebase.messaging.FirebaseMessaging;

/**
 * Patron telefonunun bildirim kaydı (Faz 3): FCM jetonu alınır ve /api/yaghane/patron/cihaz'a gönderilir.
 * Kayıt yalnız patron oturumu varken, bildirim uygulamada açıkken ve (Android 13+) izin verilmişken yapılır.
 * Ne zaman: patron girişinden sonra, kokpit açılışında, kokpit "cihaz_kayitli: false" derse (en çok 10 dakikada bir)
 * ve FCM jetonu yenilenince (onNewToken). 503 FCM_KAPALI, 404 (sunucu güncellenmedi) ve ağ hatası sessizce geçilir;
 * kokpit bozulmaz. Jeton hiçbir yere loglanmaz.
 */
final class PatronBildirimKayit {

    /** Kokpit "kayıtlı değil" dedikçe yeniden denemenin en kısa aralığı. */
    static final long YENIDEN_DENEME_MS = 10L * 60 * 1000;

    private static volatile long sonDeneme;

    private PatronBildirimKayit() {
    }

    /** Kayıt şartları: oturum var, bildirim açık, izin var. */
    static boolean kayitYapilir(Context c, PatronDepo depo) {
        return depo.oturumVar() && depo.bildirimAcik() && PatronBildirim.izinVar(c);
    }

    /**
     * Şartlar tutarsa jetonu alıp kaydeder. zorla=false iken son denemeden bu yana 10 dakika geçmediyse çıkılır.
     * sonuc (ana iş parçacığında, null olabilir): kayıt başarılıysa null, değilse hata (sessiz hatalar dahil).
     */
    static void kaydet(Context c, boolean zorla, SiraPatronIstemci.Sonuc<Boolean> sonuc) {
        Context app = c.getApplicationContext();
        PatronDepo depo = new PatronDepo(app);
        if (!kayitYapilir(app, depo)) {
            return;
        }
        long simdi = System.currentTimeMillis();
        if (!zorla && simdi - sonDeneme < YENIDEN_DENEME_MS) {
            return;
        }
        sonDeneme = simdi;
        FirebaseMessaging.getInstance().getToken().addOnSuccessListener(fcm -> {
            if (fcm == null || fcm.isEmpty()) {
                bildir(sonuc, PatronYanit.cevrimdisi());
                return;
            }
            gonder(app, depo, fcm, sonuc);
        }).addOnFailureListener(e -> bildir(sonuc, PatronYanit.cevrimdisi()));
    }

    /** FCM jetonu yenilendi (ZeytinMessagingService.onNewToken): şartlar tutarsa yeni jeton hemen kaydedilir. */
    static void yeniJeton(Context c, String fcm) {
        if (fcm == null || fcm.isEmpty()) {
            return;
        }
        Context app = c.getApplicationContext();
        PatronDepo depo = new PatronDepo(app);
        if (!kayitYapilir(app, depo)) {
            return;
        }
        gonder(app, depo, fcm, null);
    }

    /** Jeton alınamadı: sonuç (varsa) hatayla bildirilir. Görev dinleyicileri ana iş parçacığında çalışır. */
    private static void bildir(SiraPatronIstemci.Sonuc<Boolean> sonuc, PatronYanit.Hata hata) {
        if (sonuc != null) {
            sonuc.geldi(null, hata);
        }
    }

    private static void gonder(Context app, PatronDepo depo, String fcm, SiraPatronIstemci.Sonuc<Boolean> sonuc) {
        boolean gece = depo.geceBildir();
        SiraPatronIstemci istemci = new SiraPatronIstemci(depo);
        SiraPatronIstemci.calistir(() -> {
            istemci.cihazKaydet(fcm, gece);
            depo.kayitliFcmYaz(fcm);
            return Boolean.TRUE;
        }, (tamam, hata) -> {
            if (sonuc != null) {
                sonuc.geldi(tamam, hata);
            }
        });
    }

    /**
     * Bildirimler kapatıldı ya da çıkış: kayıtlı jeton sunucudan silinir. Arka plan iş parçacığından çağrılır.
     * Hata çağırana atılır; çıkış akışı hatayı yutar ve sürer.
     */
    static void silArkaPlanda(PatronDepo depo, SiraPatronIstemci istemci) throws PatronYanit.Hata {
        String fcm = depo.kayitliFcm();
        if (fcm == null || fcm.isEmpty()) {
            return;
        }
        istemci.cihazSil(fcm);
        depo.kayitliFcmYaz(null);
    }
}
