package com.zeytindefteri.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.SslErrorHandler;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebStorage;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

/**
 * Fabrika cihazı istasyon kabuğu (YD13, S4–S6, E1–E3).
 *
 * Yalnız https://sira.zeytindefteri.tr içinde gezinir; dosya/içerik erişimi, karışık içerik ve web izinleri
 * kapalıdır (CAMERA izni yok; onPermissionRequest her şeyi reddeder). Ekran tam ekran açık kalır, yön kilitlenmez.
 *
 * YD13-B hazırlığı: JS köprüsü (addJavascriptInterface) eklenmez; kantar kilo köprüsü (window.__zeytinKantar)
 * ve izinsiz Google QR okuyucu köprüsü ileride istasyonSayfasiHazir() kancasından bağlanacaktır.
 */
public final class IstasyonActivity extends Activity {

    private static final String EXTRA_KURULUM_URL = "kurulum_url";
    private static final long YENIDEN_DENE_MS = 10_000L;
    private static final long CIKIS_DOKUNUS_PENCERE_MS = 3_000L;
    private static final int CIKIS_DOKUNUS_ESIK = 5;

    private FrameLayout webKap;
    private LinearLayout hataKatmani;
    private WebView webView;
    private final Handler zamanlayici = new Handler(Looper.getMainLooper());
    private final Runnable yenidenDeneIsi = this::yenidenYukle;
    private Object geriTutamac;

    /** Yalnız kurulum tamamlanana kadar RAM'de tutulur; diske/log'a yazılmaz, kurulum bitince silinir. */
    private String kurulumAdresi;
    private boolean anaCerceveHatasi;
    private boolean sayfaAcildi;
    private boolean etkinlikAcik;
    private boolean cikildi;
    private boolean cikisAkisiAcik;
    private AlertDialog aktifCikisDiyalogu;
    private int kuyrukOkumaNo;
    private int geriIstekNo;
    private Runnable aktifKuyrukZamanAsimi;
    private int koseDokunusSayisi;
    private long ilkKoseDokunusMs;

    private interface SayiDinleyici {
        void alindi(int sayi);
    }

    /** Kurulu istasyon modunu açılışta başlatır; karşılama ve giriş yığınını temizler. */
    static void ac(Context from) {
        Intent i = new Intent(from, IstasyonActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        from.startActivity(i);
    }

    /** Doğrulanmış kurulum QR adresiyle YD11 /kur/ akışını WebView içinde açar. */
    static void kurulumlaAc(Activity from, String gecerliAdres) {
        Intent i = new Intent(from, IstasyonActivity.class);
        i.putExtra(EXTRA_KURULUM_URL, gecerliAdres);
        from.startActivity(i);
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setStatusBarColor(YaghaneUi.BG);
        getWindow().setNavigationBarColor(YaghaneUi.BG);
        kenarBosluguKur();

        String ilkAdres = ilkAdresiCoz();
        if (ilkAdres == null) {
            karsilamayaDon();
            return;
        }

        FrameLayout kok = new FrameLayout(this);
        kok.setBackgroundColor(YaghaneUi.BG);

        webKap = new FrameLayout(this);
        kok.addView(webKap, new FrameLayout.LayoutParams(-1, -1));

        hataKatmani = hataKatmaniKur();
        hataKatmani.setVisibility(View.GONE);
        kok.addView(hataKatmani, new FrameLayout.LayoutParams(-1, -1));

        setContentView(kok);
        tamEkranUygula();
        geriTutamac = BackCompat.register(this, this::geriBasildi);

        webViewKurVeYukle(ilkAdres);
    }

    private String ilkAdresiCoz() {
        Intent gelen = getIntent();
        String hamKurulum = gelen == null ? null : gelen.getStringExtra(EXTRA_KURULUM_URL);
        if (gelen != null) {
            gelen.removeExtra(EXTRA_KURULUM_URL);
        }
        String dogrulanmis = IstasyonQr.dogrula(hamKurulum);
        if (dogrulanmis != null) {
            kurulumAdresi = dogrulanmis;
            return dogrulanmis;
        }
        return IstasyonDepo.acilisAdresi(this);
    }

    /**
     * Android 15+ kenardan kenara çakışmasını önler: tam ekranı korur, kamera çentiği üst/yan boşluğunu
     * ve klavye alt boşluğunu uygular. Çentiksiz cihazda ve tablette boşluk 0 kalır.
     */
    private void kenarBosluguKur() {
        if (Build.VERSION.SDK_INT < 35) {
            return;
        }
        View content = findViewById(android.R.id.content);
        if (content == null) {
            return;
        }
        content.setBackgroundColor(YaghaneUi.BG);
        content.setTag(R.id.tagSystemBarInsets, Boolean.TRUE);
        content.setOnApplyWindowInsetsListener((view, insets) -> {
            android.graphics.Insets centik = insets.getInsets(WindowInsets.Type.displayCutout());
            android.graphics.Insets ime = insets.getInsets(WindowInsets.Type.ime());
            view.setPadding(centik.left, centik.top, centik.right, ime.bottom);
            return WindowInsets.CONSUMED;
        });
        content.requestApplyInsets();
    }

    private LinearLayout hataKatmaniKur() {
        LinearLayout katman = new LinearLayout(this);
        katman.setOrientation(LinearLayout.VERTICAL);
        katman.setGravity(Gravity.CENTER);
        katman.setBackgroundColor(YaghaneUi.BG);
        int pad = YaghaneUi.dp(this, 24);
        katman.setPadding(pad, pad, pad, pad);

        TextView baslik = YaghaneUi.text(this, "İnternet yok · tekrar deneniyor", 22, YaghaneUi.TEXT, true);
        baslik.setGravity(Gravity.CENTER);
        katman.addView(baslik);

        TextView alt = YaghaneUi.text(
                this,
                "Bağlantı gelince istasyon ekranı kendiliğinden yeniden açılır.",
                15,
                YaghaneUi.MUTED,
                false
        );
        alt.setGravity(Gravity.CENTER);
        alt.setLineSpacing(0, 1.15f);
        katman.addView(alt, YaghaneUi.margins(this, -1, -2, 10));

        TextView dene = YaghaneUi.button(this, "Şimdi dene", true, YaghaneUi.GREEN);
        dene.setMinHeight(YaghaneUi.dp(this, 56));
        dene.setOnClickListener(v -> yenidenYukle());
        katman.addView(dene, YaghaneUi.margins(this, -1, -2, 22));
        return katman;
    }

    private void webViewKurVeYukle(String adres) {
        eskiWebViewTemizle();
        WebView w = new WebView(this);
        w.setBackgroundColor(YaghaneUi.BG);
        webAyarlariniUygula(w);
        w.setWebChromeClient(new IstasyonChromeClient());
        w.setWebViewClient(new IstasyonWebClient());
        webView = w;
        webKap.addView(w, new FrameLayout.LayoutParams(-1, -1));
        anaCerceveHatasi = false;
        sayfaAcildi = false;
        hataKatmani.setVisibility(View.GONE);
        if (adres != null) {
            w.loadUrl(adres);
        }
    }

    @SuppressWarnings("deprecation")
    private void webAyarlariniUygula(WebView w) {
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        if (Build.VERSION.SDK_INT >= 26) {
            s.setSafeBrowsingEnabled(true);
        }
        s.setGeolocationEnabled(false);
        s.setSupportMultipleWindows(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setTextZoom(100);
        String ajan = IstasyonQr.kullaniciAjanEkle(s.getUserAgentString(), BuildConfig.VERSION_NAME);
        s.setUserAgentString(ajan);

        CookieManager cerez = CookieManager.getInstance();
        cerez.setAcceptCookie(true);
        cerez.setAcceptThirdPartyCookies(w, false);
    }

    private void eskiWebViewTemizle() {
        sayfaAcildi = false;
        if (webView == null) {
            return;
        }
        WebView eski = webView;
        webView = null;
        if (webKap != null) {
            webKap.removeView(eski);
        }
        try {
            eski.stopLoading();
            eski.setWebChromeClient(null);
            eski.setWebViewClient(new WebViewClient());
            eski.destroy();
        } catch (RuntimeException ignored) {
            // Çöken işleyici temizlenirken fırlatılan hata yutulur.
        }
    }

    private boolean istasyonYoluKaydetGerekirse(String url) {
        String yol = IstasyonQr.istasyonYoluCikar(url);
        if (yol == null) {
            return false;
        }
        boolean onceAcik = IstasyonDepo.acikMi(this);
        boolean yazildi = IstasyonDepo.kaydet(this, yol);
        if (yazildi) {
            kurulumAdresi = null;
            CookieManager.getInstance().flush();
        }
        return yazildi && !onceAcik;
    }

    /** YD13-B hazırlık kancası: köprü bu pakette eklenmez. */
    private void istasyonSayfasiHazir(String url) {
        // YD13-B'de yalnız https://sira.zeytindefteri.tr istasyon sayfalarına dar WebMessage köprüsü bağlanacak.
    }

    private String yenidenYuklemeAdresi() {
        String kayitli = IstasyonDepo.acilisAdresi(this);
        if (kayitli != null) {
            return kayitli;
        }
        if (webView != null) {
            String mevcut = webView.getUrl();
            if (IstasyonQr.izinliAdresMi(mevcut)) {
                return mevcut;
            }
        }
        return kurulumAdresi;
    }

    private void yenidenYukle() {
        zamanlayici.removeCallbacks(yenidenDeneIsi);
        if (isFinishing() || cikildi) {
            return;
        }
        anaCerceveHatasi = false;
        String hedef = yenidenYuklemeAdresi();
        if (webView == null) {
            webViewKurVeYukle(hedef);
            return;
        }
        if (hedef != null) {
            webView.loadUrl(hedef);
        } else {
            webView.reload();
        }
    }

    private void agHatasiGoster() {
        if (isFinishing() || cikildi) {
            return;
        }
        anaCerceveHatasi = true;
        sayfaAcildi = false;
        hataKatmani.setVisibility(View.VISIBLE);
        zamanlayici.removeCallbacks(yenidenDeneIsi);
        zamanlayici.postDelayed(yenidenDeneIsi, YENIDEN_DENE_MS);
    }

    private void disBaglantiAc(String url) {
        if (!IstasyonQr.guvenliDisBaglantiMi(url)) {
            return;
        }
        try {
            Intent dis = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            startActivity(dis);
        } catch (RuntimeException ignored) {
            Toast.makeText(this, "Bu bağlantıyı açacak uygulama bulunamadı.", Toast.LENGTH_SHORT).show();
        }
    }

    // ------------------------------------------------------------------ geri tuşu ve çıkış

    private void geriBasildi() {
        if (!IstasyonDepo.acikMi(this)) {
            if (webView != null && webView.canGoBack()) {
                webView.goBack();
                return;
            }
            finish();
            return;
        }
        if (anaCerceveHatasi || hataKatmani == null || hataKatmani.getVisibility() == View.VISIBLE) {
            patronOnayiUyarisiGoster();
            return;
        }
        if (webView == null || !IstasyonQr.izinliAdresMi(webView.getUrl())) {
            patronOnayiUyarisiGoster();
            return;
        }
        int istek = ++geriIstekNo;
        try {
            webView.evaluateJavascript(IstasyonCikis.GERI_ESCAPE_JS, ham -> {
                if (istek != geriIstekNo || !pencereAcilabilirMi()) {
                    return;
                }
                if (IstasyonCikis.geriUyariGosterilsinMi(ham)) {
                    patronOnayiUyarisiGoster();
                }
            });
        } catch (RuntimeException ignored) {
            // Belirsiz durumda uyarı gösterilmez.
        }
    }

    private void patronOnayiUyarisiGoster() {
        Toast.makeText(this, "Çıkmak için patron onayı gerekir", Toast.LENGTH_SHORT).show();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        geriBasildi();
    }

    @Override
    public boolean dispatchTouchEvent(MotionEvent ev) {
        if (ev != null && ev.getAction() == MotionEvent.ACTION_UP) {
            koseDokunusDenetle(ev.getRawX(), ev.getRawY());
        }
        return super.dispatchTouchEvent(ev);
    }

    private void koseDokunusDenetle(float x, float y) {
        if (cikildi || cikisAkisiAcik) {
            return;
        }
        int genislik = getResources().getDisplayMetrics().widthPixels;
        int alan = YaghaneUi.dp(this, 64);
        if (x < genislik - alan || y > alan) {
            return;
        }
        long simdi = SystemClock.elapsedRealtime();
        if (koseDokunusSayisi == 0 || simdi - ilkKoseDokunusMs > CIKIS_DOKUNUS_PENCERE_MS) {
            ilkKoseDokunusMs = simdi;
            koseDokunusSayisi = 1;
            return;
        }
        koseDokunusSayisi++;
        if (koseDokunusSayisi >= CIKIS_DOKUNUS_ESIK) {
            koseDokunusSayisi = 0;
            cikisOnayiBaslat();
        }
    }

    private boolean pencereAcilabilirMi() {
        return etkinlikAcik && !isFinishing() && !isDestroyed() && !cikildi;
    }

    private boolean kuyrukOkunabilirMi() {
        if (webView == null || !sayfaAcildi || anaCerceveHatasi) {
            return false;
        }
        if (hataKatmani != null && hataKatmani.getVisibility() == View.VISIBLE) {
            return false;
        }
        return IstasyonQr.izinliAdresMi(webView.getUrl());
    }

    private void kuyrukZamanAsimiIptal() {
        if (aktifKuyrukZamanAsimi != null) {
            zamanlayici.removeCallbacks(aktifKuyrukZamanAsimi);
            aktifKuyrukZamanAsimi = null;
        }
    }

    private void aktifDiyaloguKapat() {
        if (aktifCikisDiyalogu == null) {
            return;
        }
        AlertDialog eski = aktifCikisDiyalogu;
        aktifCikisDiyalogu = null;
        try {
            eski.dismiss();
        } catch (RuntimeException ignored) {
            // Activity kapanırken pencere zaten kalkmış olabilir.
        }
    }

    private void kuyrukSayisiniOku(SayiDinleyici dinleyici) {
        int no = ++kuyrukOkumaNo;
        kuyrukZamanAsimiIptal();
        if (!kuyrukOkunabilirMi()) {
            dinleyici.alindi(IstasyonCikis.OKUNAMADI);
            return;
        }
        boolean[] bitti = {false};
        Runnable zamanAsimi = () -> {
            if (bitti[0] || no != kuyrukOkumaNo) {
                return;
            }
            bitti[0] = true;
            aktifKuyrukZamanAsimi = null;
            dinleyici.alindi(IstasyonCikis.OKUNAMADI);
        };
        aktifKuyrukZamanAsimi = zamanAsimi;
        zamanlayici.postDelayed(zamanAsimi, IstasyonCikis.OKUMA_ZAMAN_ASIMI_MS);
        try {
            webView.evaluateJavascript(IstasyonCikis.KUYRUK_SAYISI_JS, ham -> {
                if (bitti[0] || no != kuyrukOkumaNo) {
                    return;
                }
                bitti[0] = true;
                kuyrukZamanAsimiIptal();
                int sayi = IstasyonCikis.cevapCoz(ham);
                dinleyici.alindi(sayi);
            });
        } catch (RuntimeException e) {
            if (!bitti[0] && no == kuyrukOkumaNo) {
                bitti[0] = true;
                kuyrukZamanAsimiIptal();
                dinleyici.alindi(IstasyonCikis.OKUNAMADI);
            }
        }
    }

    private void cikisOnayiBaslat() {
        if (!pencereAcilabilirMi() || cikisAkisiAcik) {
            return;
        }
        cikisAkisiAcik = true;
        kuyrukSayisiniOku(sayi -> {
            if (!pencereAcilabilirMi()) {
                cikisAkisiAcik = false;
                return;
            }
            cikisOnayiGoster(sayi);
        });
    }

    private void cikisOnayiGoster(int sayi) {
        if (!pencereAcilabilirMi()) {
            cikisAkisiAcik = false;
            return;
        }
        aktifDiyaloguKapat();
        IstasyonCikis.OnayMetni onay = IstasyonCikis.onayKur(sayi);
        boolean[] devam = {false};
        AlertDialog.Builder builder = new AlertDialog.Builder(this)
                .setTitle(onay.baslik)
                .setMessage(onay.metin);
        if (onay.ikiAsamali) {
            builder.setPositiveButton(onay.anaDugme, null);
            builder.setNegativeButton(onay.ikinciDugme, (d, w) -> {
                if (devam[0]) {
                    return;
                }
                devam[0] = true;
                cikisSonOnayiGoster(sayi, onay);
            });
        } else {
            builder.setPositiveButton(onay.anaDugme, (d, w) -> {
                if (devam[0]) {
                    return;
                }
                devam[0] = true;
                silmedenOnceYenidenOku(sayi);
            });
            builder.setNegativeButton(onay.ikinciDugme, null);
        }
        AlertDialog dialog = builder.create();
        dialog.setOnDismissListener(d -> {
            if (aktifCikisDiyalogu == dialog) {
                aktifCikisDiyalogu = null;
            }
            if (!devam[0]) {
                cikisAkisiAcik = false;
                tamEkranUygula();
            }
        });
        aktifCikisDiyalogu = dialog;
        dialog.show();
    }

    private void cikisSonOnayiGoster(int sayi, IstasyonCikis.OnayMetni onay) {
        if (!pencereAcilabilirMi()) {
            cikisAkisiAcik = false;
            return;
        }
        aktifDiyaloguKapat();
        boolean[] devam = {false};
        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle(onay.sonBaslik)
                .setMessage(onay.sonMetin)
                .setPositiveButton(onay.sonAnaDugme, null)
                .setNegativeButton(onay.sonIkinciDugme, (d, w) -> {
                    if (devam[0]) {
                        return;
                    }
                    devam[0] = true;
                    silmedenOnceYenidenOku(sayi);
                })
                .create();
        dialog.setOnDismissListener(d -> {
            if (aktifCikisDiyalogu == dialog) {
                aktifCikisDiyalogu = null;
            }
            if (!devam[0]) {
                cikisAkisiAcik = false;
                tamEkranUygula();
            }
        });
        aktifCikisDiyalogu = dialog;
        dialog.show();
    }

    private void silmedenOnceYenidenOku(int oncekiSayi) {
        if (!pencereAcilabilirMi()) {
            cikisAkisiAcik = false;
            return;
        }
        kuyrukSayisiniOku(yeniSayi -> {
            if (!pencereAcilabilirMi()) {
                cikisAkisiAcik = false;
                return;
            }
            if (IstasyonCikis.yenidenSorulmaliMi(oncekiSayi, yeniSayi)) {
                cikisOnayiGoster(yeniSayi);
                return;
            }
            cikisAkisiAcik = false;
            istasyondanCik(null);
        });
    }

    private void iptalIleCik() {
        kuyrukOkumaNo++;
        kuyrukZamanAsimiIptal();
        aktifDiyaloguKapat();
        cikisAkisiAcik = false;
        istasyondanCik("Bu cihazın yetkisi iptal edildi.");
    }

    private void istasyondanCik(String mesaj) {
        if (cikildi) {
            return;
        }
        cikildi = true;
        kurulumAdresi = null;
        zamanlayici.removeCallbacks(yenidenDeneIsi);
        IstasyonDepo.kapat(this);
        webVerisiniSil();
        if (mesaj != null) {
            Toast.makeText(getApplicationContext(), mesaj, Toast.LENGTH_LONG).show();
        }
        karsilamayaDon();
    }

    private void webVerisiniSil() {
        try {
            CookieManager cerez = CookieManager.getInstance();
            cerez.removeAllCookies(null);
            cerez.flush();
        } catch (RuntimeException ignored) {
            // Çerez silme başarısız olsa da çıkış tamamlanır.
        }
        try {
            WebStorage.getInstance().deleteAllData();
        } catch (RuntimeException ignored) {
            // WebStorage silme başarısız olsa da çıkış tamamlanır.
        }
        if (webView != null) {
            webView.clearCache(true);
            webView.clearFormData();
            webView.clearHistory();
        }
    }

    private void karsilamayaDon() {
        Intent i = new Intent(this, WelcomeActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        startActivity(i);
        finish();
    }

    // ------------------------------------------------------------------ yaşam döngüsü ve tam ekran

    @Override
    protected void onResume() {
        super.onResume();
        etkinlikAcik = true;
        tamEkranUygula();
        if (anaCerceveHatasi) {
            zamanlayici.removeCallbacks(yenidenDeneIsi);
            zamanlayici.postDelayed(yenidenDeneIsi, YENIDEN_DENE_MS);
        }
    }

    @Override
    protected void onPause() {
        etkinlikAcik = false;
        kuyrukOkumaNo++;
        geriIstekNo++;
        kuyrukZamanAsimiIptal();
        if (aktifCikisDiyalogu == null) {
            cikisAkisiAcik = false;
        }
        zamanlayici.removeCallbacks(yenidenDeneIsi);
        try {
            CookieManager.getInstance().flush();
        } catch (RuntimeException ignored) {
            // Çerez yazımı arka planda yeniden denenir.
        }
        super.onPause();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            tamEkranUygula();
        }
    }

    @Override
    protected void onDestroy() {
        etkinlikAcik = false;
        kuyrukOkumaNo++;
        geriIstekNo++;
        kuyrukZamanAsimiIptal();
        aktifDiyaloguKapat();
        cikisAkisiAcik = false;
        kurulumAdresi = null;
        zamanlayici.removeCallbacks(yenidenDeneIsi);
        BackCompat.unregister(this, geriTutamac);
        geriTutamac = null;
        eskiWebViewTemizle();
        super.onDestroy();
    }

    @SuppressWarnings("deprecation")
    private void tamEkranUygula() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController ctrl = getWindow().getInsetsController();
            if (ctrl != null) {
                ctrl.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                ctrl.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
            return;
        }
        int bayraklar = View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN;
        getWindow().getDecorView().setSystemUiVisibility(bayraklar);
    }

    // ------------------------------------------------------------------ WebView istemcileri

    private static final class IstasyonChromeClient extends WebChromeClient {
        @Override
        public void onPermissionRequest(PermissionRequest request) {
            if (request != null) {
                request.deny();
            }
        }
    }

    private final class IstasyonWebClient extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request == null ? null : request.getUrl();
            String url = uri == null ? null : uri.toString();
            if (IstasyonQr.iptalAdresiMi(url)) {
                iptalIleCik();
                return true;
            }
            if (IstasyonQr.izinliAdresMi(url)) {
                istasyonYoluKaydetGerekirse(url);
                return false;
            }
            disBaglantiAc(url);
            return true;
        }

        @Override
        public void onPageStarted(WebView view, String url, Bitmap favicon) {
            sayfaAcildi = false;
            if (IstasyonQr.iptalAdresiMi(url)) {
                iptalIleCik();
                return;
            }
            istasyonYoluKaydetGerekirse(url);
        }

        @Override
        public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) {
            if (IstasyonQr.iptalAdresiMi(url)) {
                iptalIleCik();
                return;
            }
            istasyonYoluKaydetGerekirse(url);
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            if (cikildi) {
                return;
            }
            if (IstasyonQr.iptalAdresiMi(url)) {
                iptalIleCik();
                return;
            }
            boolean yeniAcildi = istasyonYoluKaydetGerekirse(url);
            if (yeniAcildi && view != null) {
                view.clearHistory();
            }
            if (!anaCerceveHatasi) {
                sayfaAcildi = true;
                zamanlayici.removeCallbacks(yenidenDeneIsi);
                hataKatmani.setVisibility(View.GONE);
                istasyonSayfasiHazir(url);
            }
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request != null && request.isForMainFrame()) {
                agHatasiGoster();
            }
        }

        @Override
        public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
            if (handler != null) {
                handler.cancel();
            }
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            if (isFinishing() || cikildi) {
                return true;
            }
            String hedef = yenidenYuklemeAdresi();
            webViewKurVeYukle(hedef);
            return true;
        }
    }
}
