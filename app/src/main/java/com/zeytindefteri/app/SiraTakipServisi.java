package com.zeytindefteri.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.speech.tts.TextToSpeech;
import java.util.HashMap;
import java.util.Locale;

/**
 * Canlı SESLİ takip: çiftçi "Canlı sesli takip" deyince çalışır. Telefon kilitliyken de, ön plan servisi
 * olarak ayakta kalır; sunucudan kendi sırasını yoklar ve kilometre taşlarında (önünde 5·3·1, sıradaki
 * sensin, sıra sende, işlem bitti) Türkçe sesle anons eder. Ne zaman ne söyleneceği saf SiraSesli'de karara
 * bağlanır; bu servis yalnız onu çağırır, konuşur ve ekranda sabit bir bildirim tutar.
 *
 * Kişisel veri taşımaz: yalnız bu çiftçinin kendi token'ı ile kendi sırası çekilir. Ses kapatılabilir
 * (bildirimdeki düğme); kapalıyken takip sürer ama konuşmaz. Bitti/iptal olunca servis kendini durdurur.
 */
public final class SiraTakipServisi extends Service {

    static final String CHANNEL = "zeytin_sira_takip";
    static final String EYLEM_BASLAT = "com.zeytindefteri.app.TAKIP_BASLAT";
    static final String EYLEM_DURDUR = "com.zeytindefteri.app.TAKIP_DURDUR";
    static final String EYLEM_SES = "com.zeytindefteri.app.TAKIP_SES";
    static final String EK_TOKEN = "zd_takip_token";
    /** "Yağın hazır" mesajını sesli oku (FCM sinyalinden); okunacak metin telefonda kurulmuş olarak gelir. */
    static final String EYLEM_YAG_OKU = "com.zeytindefteri.app.TAKIP_YAG_OKU";
    static final String EK_OKUNACAK = "zd_okunacak";
    /** Tek bir okuma en çok bu kadar sürer; sonra servis kapanır. */
    private static final long OKUMA_EN_COK_MS = 90000L;
    static final int NID = 0x5E51;
    private static final long ARALIK_MS = 20000L;
    /** Sıkım bittikten sonra yağ yazılana kadar bakma aralığı ve en uzun süre (sinyal gecikirse yedek). */
    static final long YAG_ARALIK_MS = 60000L;
    static final long YAG_BEKLEME_MS = 3L * 60L * 60L * 1000L;
    private long yagBeklemeBasi = 0L;

    private static volatile boolean calisiyor = false;

    private final SiraSesli.Hafiza hafiza = new SiraSesli.Hafiza();
    private volatile boolean canli = false;
    private volatile boolean sesli = true;
    private volatile boolean ttsHazir = false;
    /** Bir "Yağın hazır" okuması sürüyor: servis kapanmadan önce bitmesi beklenir (yarıda kesilmesin). */
    private volatile boolean okunuyor = false;
    private String token;
    private String sonDurumMetni = "Sıra bekleniyor…";
    private TextToSpeech tts;
    private Thread dongu;

    // ----------------------------------------------------------------- kullanıcı tercihi

    private static final String PREF = "sira_sesli";

    /** Kullanıcı bu sıranın sesli takibini kapattı: Sıram ekranı açılınca kendiliğinden başlatılmaz. */
    static void kullaniciKapatti(Context c, String siraToken) {
        if (siraToken == null) {
            return;
        }
        c.getSharedPreferences(PREF, Context.MODE_PRIVATE).edit().putBoolean("kapali_" + siraToken, true).apply();
    }

    /** Kullanıcı yeniden açtı: kapatma kaydını sil. */
    static void kapatmayiUnut(Context c, String siraToken) {
        if (siraToken == null) {
            return;
        }
        c.getSharedPreferences(PREF, Context.MODE_PRIVATE).edit().remove("kapali_" + siraToken).apply();
    }

    static boolean kapaliMi(Context c, String siraToken) {
        if (siraToken == null) {
            return true;
        }
        return c.getSharedPreferences(PREF, Context.MODE_PRIVATE).getBoolean("kapali_" + siraToken, false);
    }

    /** Servis şu an bir sırayı takip ediyor mu (ekranda düğme durumunu göstermek için). */
    static boolean calisiyorMu() {
        return calisiyor;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        tts = new TextToSpeech(getApplicationContext(), durum -> {
            if (durum == TextToSpeech.SUCCESS) {
                int sonuc = tts.setLanguage(new Locale("tr", "TR"));
                ttsHazir = sonuc != TextToSpeech.LANG_MISSING_DATA && sonuc != TextToSpeech.LANG_NOT_SUPPORTED;
            }
        });
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String eylem = intent != null ? intent.getAction() : null;
        if (EYLEM_DURDUR.equals(eylem)) {
            // Kullanıcı kendisi durdurdu (bildirim ya da ekran düğmesi): bu sıra için bir daha kendiliğinden açılmasın.
            if (token != null) {
                kullaniciKapatti(this, token);
            }
            durdur();
            return START_NOT_STICKY;
        }
        if (EYLEM_YAG_OKU.equals(eylem)) {
            String metin = intent.getStringExtra(EK_OKUNACAK);
            String t = intent.getStringExtra(EK_TOKEN);
            if (metin == null || metin.isEmpty() || !SiraBulut.gecerliToken(t)) {
                if (dongu == null) {
                    stopSelf();
                }
                return START_NOT_STICKY;
            }
            if (dongu != null) {
                // Servis zaten takipte: burada oku (sessize alınmadıysa); döngü yağı görünce kendisi kapanır.
                if (sesli) {
                    new Thread(() -> okuVeBekle(metin), "zd-sira-oku").start();
                }
                return START_STICKY;
            }
            token = t;
            sonDurumMetni = "Yağın hazır · mesaj okunuyor";
            olusturKanal(this);
            startForeground(NID, bildirimKur());
            calisiyor = true;
            canli = true;
            dongu = new Thread(() -> {
                okuVeBekle(metin);
                durdur();
            }, "zd-sira-oku");
            dongu.start();
            return START_NOT_STICKY;
        }
        if (EYLEM_SES.equals(eylem)) {
            sesli = !sesli;
            if (!sesli && tts != null) {
                tts.stop();
            }
            bildirimGuncelle();
            return START_STICKY;
        }
        String yeni = intent != null ? intent.getStringExtra(EK_TOKEN) : null;
        if (yeni != null && SiraBulut.gecerliToken(yeni)) {
            token = yeni;
        }
        if (token == null) {
            stopSelf();
            return START_NOT_STICKY;
        }
        olusturKanal(this);
        startForeground(NID, bildirimKur());
        calisiyor = true;
        if (dongu == null) {
            canli = true;
            dongu = new Thread(this::donguCalis, "zd-sira-takip");
            dongu.start();
        }
        return START_STICKY;
    }

    private void donguCalis() {
        while (canli) {
            final SiraDurumu d = SiraBulut.durum(token);
            if (!canli) {
                return;
            }
            SiraSesli.Anons anons = SiraSesli.karar(d, hafiza);
            if (d != null) {
                sonDurumMetni = ekranMetni(d);
                bildirimGuncelle();
            }
            if (anons.konus && sesli) {
                konus(anons.metin);
            }
            // Sıkım bitti: yağ yazılana kadar (en çok 3 saat) dakikada bir bak; yazılınca "Yağın hazır" mesajını
            // telefonda kur. FCM sinyali önce gelirse SiraYagHaberi aynı sıra için ikinci kez göstermez.
            if (d != null && d.durum.equals("bitti")) {
                if (!d.yagMetni().isEmpty()) {
                    boolean yeni = !SiraYagHaberi.gosterildiMi(this, token);
                    SiraYagHaberi.goster(this, token, d);
                    boolean oku = SiraSonucMesaji.okunsunMu(kapaliMi(this, token), SiraYagHaberi.zilNormal(this));
                    if (yeni && sesli && oku) {
                        sonDurumMetni = "Yağın hazır · mesaj okunuyor";
                        bildirimGuncelle();
                        okuVeBekle(SiraYagHaberi.sesliMetin(this, d));
                    }
                    // Sinyal önce geldiyse okuma başka iş parçacığında sürüyor olabilir: bitmeden kapanma.
                    long son = System.currentTimeMillis() + OKUMA_EN_COK_MS;
                    bekle(1500L);
                    while (okunuyor && System.currentTimeMillis() < son) {
                        bekle(300L);
                    }
                    durdur();
                    return;
                }
                long simdi = System.currentTimeMillis();
                if (yagBeklemeBasi == 0L) {
                    yagBeklemeBasi = simdi;
                }
                if (simdi - yagBeklemeBasi < YAG_BEKLEME_MS) {
                    sonDurumMetni = "Sıkım bitti · yağ tartılıyor";
                    bildirimGuncelle();
                    bekle(YAG_ARALIK_MS);
                    continue;
                }
            }
            if (anons.dur) {
                bekle(3500L);
                durdur();
                return;
            }
            bekle(ARALIK_MS);
        }
    }

    private String ekranMetni(SiraDurumu d) {
        int adim = d.adim();
        if (adim == SiraDurumu.ADIM_ISLENIYOR) {
            return "Sıra sende · zeytinin işleniyor";
        }
        if (adim == SiraDurumu.ADIM_BITTI) {
            return "İşlem bitti · yağın hazır";
        }
        if (adim == SiraDurumu.ADIM_IPTAL) {
            return "Sıra iptal edildi";
        }
        if (d.onunde == 0) {
            return "Sıradaki sensin";
        }
        return "Önünde " + d.onunde + " kişi var";
    }

    private void konus(String metin) {
        if (!ttsHazir || tts == null) {
            return;
        }
        HashMap<String, String> par = new HashMap<>();
        par.put(TextToSpeech.Engine.KEY_PARAM_UTTERANCE_ID, "zd-sira-" + System.currentTimeMillis());
        tts.speak(metin, TextToSpeech.QUEUE_ADD, par);
    }

    /** TextToSpeech hazır olunca metni okur ve bitene kadar bekler (en çok OKUMA_EN_COK_MS). */
    private void okuVeBekle(String metin) {
        okunuyor = true;
        try {
            okuVeBekleIc(metin);
        } finally {
            okunuyor = false;
        }
    }

    private void okuVeBekleIc(String metin) {
        long son = System.currentTimeMillis() + OKUMA_EN_COK_MS;
        while (!ttsHazir && System.currentTimeMillis() < son && canli) {
            bekle(300L);
        }
        if (!ttsHazir || tts == null) {
            return;
        }
        konus(metin);
        bekle(1200L);
        while (tts != null && tts.isSpeaking() && System.currentTimeMillis() < son) {
            bekle(300L);
        }
    }

    private void bekle(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            canli = false;
        }
    }

    private void durdur() {
        canli = false;
        calisiyor = false;
        if (Build.VERSION.SDK_INT >= 24) {
            stopForeground(Service.STOP_FOREGROUND_REMOVE);
        } else {
            stopForeground(true);
        }
        stopSelf();
    }

    // ----------------------------------------------------------------- bildirim

    static void olusturKanal(Context c) {
        if (Build.VERSION.SDK_INT < 26) {
            return;
        }
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) {
            return;
        }
        NotificationChannel ch = new NotificationChannel(CHANNEL, "Canlı sesli takip", NotificationManager.IMPORTANCE_LOW);
        ch.setDescription("Sıra takibi açıkken ekranda duran bildirim; sesle haber verir.");
        ch.setSound(null, null);
        nm.createNotificationChannel(ch);
    }

    private Notification bildirimKur() {
        Intent ac = new Intent(this, SiramActivity.class);
        ac.setData(Uri.parse("zeytin-sira://" + token));
        ac.putExtra(SiramActivity.EXTRA_TOKEN, token);
        ac.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent ac1 = PendingIntent.getActivity(this, 1, ac, pending());

        Intent ses = new Intent(this, SiraTakipServisi.class);
        ses.setAction(EYLEM_SES);
        PendingIntent ses1 = PendingIntent.getService(this, 2, ses, pending());

        Intent dur = new Intent(this, SiraTakipServisi.class);
        dur.setAction(EYLEM_DURDUR);
        PendingIntent dur1 = PendingIntent.getService(this, 3, dur, pending());

        Notification.Builder b = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(this, CHANNEL)
                : new Notification.Builder(this);
        b.setSmallIcon(R.drawable.ic_bell_line);
        b.setContentTitle("Canlı sesli takip açık");
        b.setContentText(sonDurumMetni);
        b.setStyle(new Notification.BigTextStyle().bigText(sonDurumMetni));
        b.setContentIntent(ac1);
        b.setOngoing(true);
        b.setOnlyAlertOnce(true);
        b.setVisibility(Notification.VISIBILITY_PUBLIC);
        b.addAction(new Notification.Action.Builder(null, sesli ? "Sesi kapat" : "Sesi aç", ses1).build());
        b.addAction(new Notification.Action.Builder(null, "Takibi durdur", dur1).build());
        return b.build();
    }

    private void bildirimGuncelle() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) {
            return;
        }
        try {
            nm.notify(NID, bildirimKur());
        } catch (SecurityException ignored) {
            // İzin çalışma anında geri alınmış olabilir; takip sürer, ekran bildirimi güncellenemez.
        }
    }

    private int pending() {
        int bayrak = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) {
            bayrak |= PendingIntent.FLAG_IMMUTABLE;
        }
        return bayrak;
    }

    @Override
    public void onDestroy() {
        canli = false;
        calisiyor = false;
        if (tts != null) {
            tts.stop();
            tts.shutdown();
            tts = null;
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
