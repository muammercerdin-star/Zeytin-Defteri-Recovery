package com.zeytindefteri.app;

import android.app.Application;
import android.content.res.Resources;

/** Application resources only; never retains an Activity. */
public final class ZeytinApplication extends Application {
    private static Resources paletteResources;
    @Override public void onCreate() {
        super.onCreate();
        paletteResources = getResources();
        PushRegistration.init(this);
        new LocalReminderScheduler(this).createChannel();
        // Sıram bildirim kanalı açılışta hazır olmalı: anlık FCM "bildirim" mesajını sistem, uygulamayı
        // uyandırmadan bu kanalda gösterir (kilitli/boştayken de). Kanal yoksa arka plan bildirimi düşmez.
        SiraBildirimci.createChannel(this);
        // Telefonun ürettiği uyarılar (hava, alacak, gün sonu, takvim): kanal + ~4 saatte bir arka plan taraması.
        AlertCenter.onAppStart(this);
        // Activity resumes also reconcile locally restored/deleted cloud records; no cloud reads here.
        registerActivityLifecycleCallbacks(new ActivityLifecycleCallbacks() {
            private long last;
            private long fcmLast;
            public void onActivityResumed(android.app.Activity activity) {
                long now=android.os.SystemClock.elapsedRealtime();
                if(last==0 || now-last>60000){last=now;LocalReminderScheduler.requestReschedule(ZeytinApplication.this);}
                // Takip edilen sıra varsa FCM kaydını tazele (sunucudaki 24 saatlik satır düşmesin); en çok ~30 dk'da bir.
                if(fcmLast==0 || now-fcmLast>1800000){fcmLast=now;SiraFcmKayit.yenileTakip(ZeytinApplication.this);}
                // Zorunlu/isteğe bağlı güncelleme (GitHub Pages ayarı; Firebase kotası harcamaz).
                UpdateGate.onResume(activity);
                AlertCenter.onResume(activity);
            }
            // Ekranlar telefonun boyutuna göre ölçülür (dar/yakınlaştırılmış ekran, çok büyük yazı); setContentView'den önce.
            @Override public void onActivityPreCreated(android.app.Activity a,android.os.Bundle b){ScreenFit.apply(a);}
            public void onActivityCreated(android.app.Activity a,android.os.Bundle b){
                if(android.os.Build.VERSION.SDK_INT<29)ScreenFit.apply(a);
            }
            // Android 15+ (targetSdk 36): içerik çubukların altına uzanır; ekranlar setContentView'i
            // onCreate içinde çağırdığı için içerik çerçevesi burada hazırdır.
            @Override public void onActivityPostCreated(android.app.Activity a,android.os.Bundle b){SystemBarInsets.install(a);}
            private int started;
            public void onActivityStarted(android.app.Activity a){started++;}
            public void onActivityPaused(android.app.Activity a){}
            public void onActivityStopped(android.app.Activity a){
                started=Math.max(0,started-1);
                // Uygulama arka plana geçti: tezgah/ödeme/sıkım kayıtları değiştiyse buluta yedek (ücretsiz kota içinde).
                if(started==0 && new SessionManager(ZeytinApplication.this).hasSession())
                    TezgahCloudBackup.backup(ZeytinApplication.this,false,null);
            }
            public void onActivitySaveInstanceState(android.app.Activity a,android.os.Bundle b){}
            public void onActivityDestroyed(android.app.Activity a){}
        });
    }
    static Resources paletteResources() { return paletteResources; }
}
