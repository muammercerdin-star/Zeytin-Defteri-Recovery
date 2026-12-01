package com.zeytindefteri.app;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/**
 * "Sıram" detay ekranı: büyük sıra no, adımlar, tahmin, bilgi. Durumu arka planda SiraBulut'tan çeker.
 *
 * Buraya iki yoldan düşülür: ofis QR'ının derin linki (sira.zeytindefteri.tr/&lt;token&gt;) ya da Sıram
 * bildirimine dokunma. Token YALNIZ telefonda saklanır (SiraDefteri), sunucuya gitmez; sunucu çiftçiyi tanımaz.
 */
public final class SiramActivity extends Activity {

    static final String EXTRA_TOKEN = "zd_sira_token";

    private final int BG = GreenTheme.color(R.color.zd_bg);
    private final int CARD = GreenTheme.color(R.color.zd_card);
    private final int GREEN = GreenTheme.color(R.color.zd_green);
    private final int GREEN_SOFT = GreenTheme.color(R.color.zd_green_soft);
    private final int TEXT = GreenTheme.color(R.color.zd_text);
    private final int MUTED = GreenTheme.color(R.color.zd_muted);
    private final int BORDER = GreenTheme.color(R.color.zd_border);
    private final int WARN = GreenTheme.color(R.color.zd_warning);

    private String token;
    private LinearLayout govde;
    private volatile boolean canli;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        token = tokenBul();
        if (token == null) {
            finish();
            return;
        }
        new SiraDefteri(new SiraDepo(this)).ekle(token);
        SiraFcmKayit.kaydet(this, token);
        // Uygulama linkiyle (…/s/<token>#l=…) açıldıysa liste anahtarını sakla.
        if (getIntent() != null && getIntent().getData() != null) {
            SiraListeAnahtar.linktenKaydet(this, token, getIntent().getData().toString());
        }
        ScrollView sv = new ScrollView(this);
        sv.setBackgroundColor(BG);
        govde = new LinearLayout(this);
        govde.setOrientation(LinearLayout.VERTICAL);
        govde.setPadding(dp(16), dp(14), dp(16), dp(28));
        sv.addView(govde, new ScrollView.LayoutParams(-1, -2));
        setContentView(sv);
        baslik();
        bilgiSatiri("Sıran yükleniyor…");
    }

    @Override
    protected void onResume() {
        super.onResume();
        canli = true;
        yenile();
    }

    @Override
    protected void onPause() {
        canli = false;
        zamanlayici.removeCallbacks(yenileIs);
        // Ekrandan çıkınca sesli okuma susar.
        if (tts != null) {
            tts.stop();
        }
        okuYazisi(false);
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (tts != null) {
            tts.shutdown();
            tts = null;
        }
        super.onDestroy();
    }

    // ----------------------------------------------------------------- "Sesli oku" (yağ sonucu)

    private android.speech.tts.TextToSpeech tts;
    private boolean ttsHazir = false;
    private String bekleyenOkuma = null;
    private TextView okuDugmesi;

    /** "Sesli oku" düğmesi: aynı mesajı (telefonda kurulan, isimli) Türkçe sesle okur; okurken "Durdur" olur. */
    private void okuDokun(SiraDurumu d) {
        if (tts != null && tts.isSpeaking()) {
            tts.stop();
            okuYazisi(false);
            return;
        }
        String metin = SiraYagHaberi.sesliMetin(this, d);
        if (metin.isEmpty()) {
            return;
        }
        if (tts == null) {
            bekleyenOkuma = metin;
            okuYazisi(true);
            tts = new android.speech.tts.TextToSpeech(getApplicationContext(), durum -> runOnUiThread(() -> ttsKuruldu(durum)));
            return;
        }
        if (ttsHazir) {
            oku(metin);
        }
    }

    private void ttsKuruldu(int durum) {
        if (tts == null) {
            return;
        }
        if (durum == android.speech.tts.TextToSpeech.SUCCESS) {
            int sonuc = tts.setLanguage(new java.util.Locale("tr", "TR"));
            ttsHazir = sonuc != android.speech.tts.TextToSpeech.LANG_MISSING_DATA
                    && sonuc != android.speech.tts.TextToSpeech.LANG_NOT_SUPPORTED;
        }
        if (!ttsHazir) {
            okuYazisi(false);
            android.widget.Toast.makeText(this, "Telefonda Türkçe ses paketi yok; ses ayarlarından indirilebilir.",
                    android.widget.Toast.LENGTH_LONG).show();
            return;
        }
        tts.setOnUtteranceProgressListener(new android.speech.tts.UtteranceProgressListener() {
            @Override
            public void onStart(String id) {
                runOnUiThread(() -> okuYazisi(true));
            }

            @Override
            public void onDone(String id) {
                runOnUiThread(() -> okuYazisi(false));
            }

            @Override
            public void onError(String id) {
                runOnUiThread(() -> okuYazisi(false));
            }
        });
        if (bekleyenOkuma != null) {
            oku(bekleyenOkuma);
            bekleyenOkuma = null;
        }
    }

    private void oku(String metin) {
        okuYazisi(true);
        tts.speak(metin, android.speech.tts.TextToSpeech.QUEUE_FLUSH, null, "zd-yag-sonuc");
    }

    private void okuYazisi(boolean okuyor) {
        if (okuDugmesi == null) {
            return;
        }
        okuDugmesi.setText(okuyor ? "■ Durdur" : "▶ Sesli oku");
        okuDugmesi.setContentDescription(okuyor ? "Sesli okumayı durdur" : "Yağ sonucunu sesli oku");
    }

    private static final long YENILEME_MS = 30_000L;
    private final Handler zamanlayici = new Handler(Looper.getMainLooper());
    private final Runnable yenileIs = () -> {
        if (canli) {
            yenile();
        }
    };

    private void sonrakiYenileme() {
        zamanlayici.removeCallbacks(yenileIs);
        if (canli) {
            zamanlayici.postDelayed(yenileIs, YENILEME_MS);
        }
    }

    // ----------------------------------------------------------------- token

    private String tokenBul() {
        String t = getIntent() != null ? getIntent().getStringExtra(EXTRA_TOKEN) : null;
        if (gecerli(t)) {
            return t;
        }
        // Anlık FCM bildirimine dokunma: veri alanları intent ekstrası olarak gelir (sira_token).
        String f = getIntent() != null ? getIntent().getStringExtra("sira_token") : null;
        if (gecerli(f)) {
            return f;
        }
        Uri u = getIntent() != null ? getIntent().getData() : null;
        if (u == null) {
            return null;
        }
        if (gecerli(u.getLastPathSegment())) {
            return u.getLastPathSegment();
        }
        if (gecerli(u.getHost())) {
            return u.getHost();
        }
        return null;
    }

    private static boolean gecerli(String t) {
        return t != null && t.matches("[A-Za-z0-9_-]{22}");
    }

    // ----------------------------------------------------------------- çizim

    private void baslik() {
        TextView geri = metin("‹  Geri", 16, GREEN, true);
        geri.setPadding(0, dp(4), 0, dp(12));
        geri.setOnClickListener(v -> finish());
        govde.addView(geri);
    }

    private void icerikTemizle() {
        while (govde.getChildCount() > 1) {
            govde.removeViewAt(1);
        }
    }

    private void bilgiSatiri(String s) {
        icerikTemizle();
        govde.addView(metin(s, 16, MUTED, false));
    }

    private void yenile() {
        final String t = token;
        new Thread(() -> {
            final SiraDurumu d = SiraBulut.durum(t);
            final java.util.List<SiraListe.Satir> l = d != null && d.aktif() ? SiraBulut.liste(t) : null;
            if (!canli) {
                return;
            }
            runOnUiThread(() -> {
                ciz(d);
                if (d != null && d.aktif() && l != null && !l.isEmpty()) {
                    govde.addView(listeKart(l));
                }
            });
        }, "zd-siram").start();
    }

    private void ciz(SiraDurumu d) {
        icerikTemizle();
        if (d == null) {
            govde.addView(metin("Sıraya ulaşılamadı. Sıran tamamlanmış ya da bağlantın yok olabilir.", 16, MUTED, false));
            return;
        }
        TextView fab = metin(d.fabrika, 14, MUTED, true);
        fab.setGravity(Gravity.CENTER);
        govde.addView(fab);
        govde.addView(kodSatiri(d));

        if (d.aktif()) {
            // Büyük rakam: önünde kaç kişi (fişin sıra no'su yanıltıyordu: "11" görünce 11. sırada sanılıyordu).
            govde.addView(buyukDurum(d));
        } else if (d.durum.equals("iptal")) {
            TextView ip = metin("Bu sıra iptal edildi.", 18, WARN, true);
            ip.setGravity(Gravity.CENTER);
            ip.setPadding(0, dp(12), 0, dp(4));
            govde.addView(ip);
        }

        String tah = d.gosterilenTahmin();
        if (d.durakli()) {
            govde.addView(araKutu(d));
        } else if (!tah.isEmpty()) {
            govde.addView(tahminKutu(tah));
        }
        // Tartım: araç zeytini aldıysa çiftçi evde; kantarda kaç kilo geldiğini buradan görür.
        if (!d.tartimMetni().isEmpty()) {
            govde.addView(tartimKutu(d));
        }

        govde.addView(adimlar(d));

        if (d.durum.equals("bitti")) {
            govde.addView(yagKutu(d));
        }
        // Sıra sürerken ya da yağ henüz yazılmamışken ekran açıkken kendiliğinden yenilenir.
        if (d.aktif() || d.yagBekleniyor()) {
            sonrakiYenileme();
        }

        if (d.aktif()) {
            // Canlı sesli takip varsayılan AÇIK: kullanıcı bu sıra için kapatmadıysa kendiliğinden başlar.
            if (!otoDenendi && !SiraTakipServisi.calisiyorMu() && !SiraTakipServisi.kapaliMi(this, token)) {
                otoDenendi = true;
                try {
                    sesliTakipBaslat();
                    otoBasladi = true;
                } catch (RuntimeException ignored) {
                    // Servis başlatılamadıysa düğme kapalı görünür; kullanıcı elle açabilir.
                }
            }
            govde.addView(sesliTakipDugmesi());
            govde.addView(not("Canlı sesli takip açık: telefon kilitliyken de sıran yaklaşınca sesle söyler. "
                    + "İstemezsen durdurabilirsin; beklemeden gidebilirsin."));
        }
    }

    /** "Kod 6202" etiketi (tezgâhta göstermek için) ve yanında küçük "Fiş no 11". */
    private View kodSatiri(SiraDurumu d) {
        LinearLayout r = new LinearLayout(this);
        r.setOrientation(LinearLayout.HORIZONTAL);
        r.setGravity(Gravity.CENTER);
        r.setPadding(0, dp(8), 0, 0);
        if (!d.kod.isEmpty()) {
            TextView kod = metin("Kod " + d.kod, 17, GREEN, true);
            kod.setPadding(dp(14), dp(5), dp(14), dp(5));
            kod.setBackground(round(GREEN_SOFT, 999, Color.TRANSPARENT));
            r.addView(kod);
        }
        if (d.siraNo > 0) {
            TextView no = metin("Fiş no " + d.siraNo, 14, MUTED, false);
            no.setPadding(dp(10), 0, 0, 0);
            r.addView(no);
        }
        return r;
    }

    /** Aktif sırada büyük gösterge: önünde kaç kişi; 0 ise "Sıradaki sensin", işleniyorsa "Sıra sende". */
    private View buyukDurum(SiraDurumu d) {
        LinearLayout k = new LinearLayout(this);
        k.setOrientation(LinearLayout.VERTICAL);
        k.setGravity(Gravity.CENTER_HORIZONTAL);
        k.setPadding(0, dp(10), 0, 0);
        TextView ust;
        TextView alt;
        if (d.adim() == SiraDurumu.ADIM_ISLENIYOR) {
            ust = metin("Sıra sende", 40, GREEN, true);
            alt = metin("Zeytinin işleniyor", 16, MUTED, false);
        } else if (d.onunde <= 0) {
            ust = metin("Sıradaki sensin", 36, GREEN, true);
            alt = metin("Hazırlan, birazdan başlıyor", 16, MUTED, false);
        } else {
            ust = metin(String.valueOf(d.onunde), 72, TEXT, true);
            alt = metin("kişi önünde", 16, MUTED, false);
        }
        ust.setGravity(Gravity.CENTER);
        alt.setGravity(Gravity.CENTER);
        k.addView(ust);
        k.addView(alt);
        return k;
    }

    /** Ekran açılınca bir kez kendiliğinden başlatma denendi mi. */
    private boolean otoDenendi = false;
    /** Kendiliğinden başlatıldı, servis henüz ayağa kalkmamış olabilir: düğme açık görünsün. */
    private boolean otoBasladi = false;

    private View sesliTakipDugmesi() {
        boolean acik = SiraTakipServisi.calisiyorMu() || otoBasladi;
        TextView d = metin(acik ? "⏹  Sesli takibi durdur" : "🔊  Canlı sesli takip", 16, acik ? TEXT : BG, true);
        d.setGravity(Gravity.CENTER);
        d.setPadding(dp(16), dp(14), dp(16), dp(14));
        d.setBackground(round(acik ? CARD : GREEN, 14, acik ? BORDER : Color.TRANSPARENT));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.topMargin = dp(20);
        d.setLayoutParams(lp);
        d.setOnClickListener(v -> {
            if (SiraTakipServisi.calisiyorMu() || otoBasladi) {
                otoBasladi = false;
                sesliTakipDurdur();
            } else {
                sesliTakipBaslat();
            }
            yenile();
        });
        return d;
    }

    private void sesliTakipBaslat() {
        SiraTakipServisi.kapatmayiUnut(this, token);
        Intent i = new Intent(this, SiraTakipServisi.class);
        i.setAction(SiraTakipServisi.EYLEM_BASLAT);
        i.putExtra(SiraTakipServisi.EK_TOKEN, token);
        if (Build.VERSION.SDK_INT >= 26) {
            startForegroundService(i);
        } else {
            startService(i);
        }
    }

    private void sesliTakipDurdur() {
        // Kullanıcı durdurdu: bu sıra için ekran açılınca kendiliğinden yeniden başlamasın.
        SiraTakipServisi.kullaniciKapatti(this, token);
        Intent i = new Intent(this, SiraTakipServisi.class);
        i.setAction(SiraTakipServisi.EYLEM_DURDUR);
        startService(i);
    }

    /** Fabrikada kısa ara (arıza/mola): saat yerine bu kutu çıkar. */
    private View araKutu(SiraDurumu d) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(16), dp(13), dp(16), dp(13));
        box.setBackground(round(CARD, 16, WARN));
        box.addView(metin("FABRİKADA KISA ARA", 12, WARN, true));
        TextView t = metin(d.duraklamaMetni(), 15, TEXT, false);
        t.setPadding(0, dp(4), 0, 0);
        box.addView(t);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.topMargin = dp(12);
        box.setLayoutParams(lp);
        return box;
    }

    /** Sıkım bitti: çıkan yağ (operatörün yazdığı) ve randıman; yazılmadıysa "tartılıyor". */
    private View yagKutu(SiraDurumu d) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(16), dp(14), dp(16), dp(14));
        box.setBackground(round(GREEN_SOFT, 16, GREEN));
        box.addView(metin("ÇIKAN YAĞ", 12, GREEN, true));
        String yag = d.yagMetni();
        if (yag.isEmpty()) {
            box.addView(metin("Yağın tartılıyor…", 20, TEXT, true));
            TextView not = metin("Operatör yağı yazınca burada görünür; bu ekran kendini yeniler.", 13, MUTED, false);
            not.setPadding(0, dp(4), 0, 0);
            box.addView(not);
        } else {
            box.addView(metin(yag, 30, GREEN, true));
            String rand = d.randimanMetni();
            if (!rand.isEmpty()) {
                TextView rm = metin("Randıman: " + rand, 15, TEXT, true);
                rm.setPadding(0, dp(4), 0, 0);
                box.addView(rm);
            }
            if (!d.tartimMetni().isEmpty()) {
                TextView z = metin(d.tartimMetni() + " zeytinden", 13, MUTED, false);
                z.setPadding(0, dp(2), 0, 0);
                box.addView(z);
            }
            // Sıkım fişindeki gibi: fabrikanın hak yağı ve çiftçiye kalan; asit.
            if (!d.kalanMetni().isEmpty()) {
                TextView h = metin("Hak yağı: " + d.hakMetni(), 15, TEXT, false);
                h.setPadding(0, dp(8), 0, 0);
                box.addView(h);
                TextView k = metin("Size kalan: " + d.kalanMetni(), 20, GREEN, true);
                k.setPadding(0, dp(2), 0, 0);
                box.addView(k);
            }
            if (!d.asitMetni().isEmpty()) {
                TextView a = metin("Asit: " + d.asitMetni(), 15, TEXT, false);
                a.setPadding(0, dp(4), 0, 0);
                box.addView(a);
            }
            if (!d.ucretMetni().isEmpty()) {
                TextView u = metin("Sıkım ücreti: " + d.ucretMetni() + " (" + d.ucretAyrinti() + ")", 15, TEXT, true);
                u.setPadding(0, dp(4), 0, 0);
                box.addView(u);
            }
            if (d.teslimEdildi()) {
                TextView t = metin("✓ Yağınız teslim edildi · " + d.teslim, 15, GREEN, true);
                t.setPadding(0, dp(6), 0, 0);
                box.addView(t);
            }
            // Telefonda kurulan "Yağın hazır" mesajı (isimli): sesli okunur ya da eşine/ortağına gönderilir.
            LinearLayout dugmeler = new LinearLayout(this);
            dugmeler.setOrientation(LinearLayout.HORIZONTAL);
            TextView oku = metin("▶ Sesli oku", 15, CARD, true);
            oku.setPadding(dp(16), dp(10), dp(16), dp(10));
            oku.setBackground(round(GREEN, 999, GREEN));
            oku.setOnClickListener(v -> okuDokun(d));
            okuDugmesi = oku;
            boolean okuyor = tts != null && tts.isSpeaking();
            okuYazisi(okuyor);
            dugmeler.addView(oku, new LinearLayout.LayoutParams(-2, -2));
            TextView paylas = metin("Sonucu paylaş", 15, GREEN, true);
            paylas.setPadding(dp(14), dp(10), dp(14), dp(10));
            paylas.setBackground(round(CARD, 999, GREEN));
            paylas.setContentDescription("Yağ sonucunu paylaş");
            paylas.setOnClickListener(v -> sonucPaylas(d));
            LinearLayout.LayoutParams sp = new LinearLayout.LayoutParams(-2, -2);
            sp.leftMargin = dp(10);
            dugmeler.addView(paylas, sp);
            LinearLayout.LayoutParams pp = new LinearLayout.LayoutParams(-2, -2);
            pp.topMargin = dp(12);
            box.addView(dugmeler, pp);
        }
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.topMargin = dp(12);
        box.setLayoutParams(lp);
        return box;
    }

    private void sonucPaylas(SiraDurumu d) {
        String metin = SiraYagHaberi.paylasimMetni(this, d);
        if (metin.isEmpty()) {
            return;
        }
        android.content.Intent i = new android.content.Intent(android.content.Intent.ACTION_SEND);
        i.setType("text/plain");
        i.putExtra(android.content.Intent.EXTRA_TEXT, metin);
        try {
            startActivity(android.content.Intent.createChooser(i, "Sonucu paylaş"));
        } catch (RuntimeException ignored) {
            // Paylaşım uygulaması yoksa sessizce geçilir.
        }
    }

    private View tartimKutu(SiraDurumu d) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(16), dp(13), dp(16), dp(13));
        box.setBackground(round(CARD, 16, BORDER));
        box.addView(metin("TARTIM", 12, GREEN, true));
        box.addView(metin(d.tartimMetni(), 19, TEXT, true));
        if (!d.gelis.isEmpty()) {
            TextView saat = metin(d.gelis + "'de fabrikada tartıldı", 13, MUTED, false);
            saat.setPadding(0, dp(2), 0, 0);
            box.addView(saat);
        }
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.topMargin = dp(12);
        box.setLayoutParams(lp);
        return box;
    }

    private View tahminKutu(String deger) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(16), dp(13), dp(16), dp(13));
        box.setBackground(round(GREEN_SOFT, 16, Color.TRANSPARENT));
        box.addView(metin("TAHMİNİ İŞLENME", 12, GREEN, true));
        box.addView(metin(deger, 19, TEXT, true));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.topMargin = dp(16);
        box.setLayoutParams(lp);
        return box;
    }

    /**
     * Sıra listesi: aynı yağhanenin işlenen ve bekleyen satırları. Adlar maskeli ("Al* Özd**") ve telefonda,
     * fişteki QR'dan gelen liste anahtarıyla çözülür; anahtar yoksa ad yerine "Müşteri" yazar.
     */
    private View listeKart(java.util.List<SiraListe.Satir> l) {
        String anahtar = SiraListeAnahtar.al(this, token);
        LinearLayout kart = new LinearLayout(this);
        kart.setOrientation(LinearLayout.VERTICAL);
        kart.setPadding(dp(16), dp(14), dp(16), dp(10));
        kart.setBackground(round(CARD, 18, BORDER));
        LinearLayout.LayoutParams kp = new LinearLayout.LayoutParams(-1, -2);
        kp.topMargin = dp(16);
        kart.setLayoutParams(kp);
        kart.addView(metin("SIRA LİSTESİ", 12, GREEN, true));

        boolean sifreliVar = false;
        for (SiraListe.Satir s : l) {
            if (s.maske != null) {
                sifreliVar = true;
            }
            kart.addView(listeSatiri(s, anahtar));
        }
        if (sifreliVar && anahtar == null) {
            TextView n = metin("Adları görmek için fişteki QR'ı okut.", 12, MUTED, false);
            n.setPadding(0, dp(6), 0, 0);
            kart.addView(n);
        }
        return kart;
    }

    /** Telefondaki giriş adı (tanıtım modunda tanıtım adı); yoksa null. */
    private String kendiAdim() {
        if (TanitimModu.active(this)) {
            return TanitimModu.NAME;
        }
        try {
            com.google.firebase.auth.FirebaseUser u = com.google.firebase.auth.FirebaseAuth.getInstance().getCurrentUser();
            if (u != null && u.getDisplayName() != null && !u.getDisplayName().trim().isEmpty()) {
                return u.getDisplayName().trim();
            }
        } catch (RuntimeException ignored) {
            // Firebase hazır değilse maske/“Müşteri”ye düşülür.
        }
        return null;
    }

    private View listeSatiri(SiraListe.Satir s, String anahtar) {
        LinearLayout r = new LinearLayout(this);
        r.setOrientation(LinearLayout.HORIZONTAL);
        r.setGravity(Gravity.CENTER_VERTICAL);
        r.setPadding(dp(10), dp(9), dp(10), dp(9));
        if (s.sen) {
            r.setBackground(round(GREEN_SOFT, 12, Color.TRANSPARENT));
        }
        LinearLayout.LayoutParams rp = new LinearLayout.LayoutParams(-1, -2);
        rp.topMargin = dp(6);
        r.setLayoutParams(rp);

        TextView no = metin(String.valueOf(s.siraNo), 16, s.sen ? GREEN : TEXT, true);
        r.addView(no, new LinearLayout.LayoutParams(dp(34), -2));

        // Kendi satırın: telefondaki giriş adın tam yazılır (yalnız bu telefonda; sunucudan gelmez).
        // Diğerleri: maskeli ad ("Al* Özd**"); maske yoksa ya da çözülemezse "Müşteri".
        String ad = s.sen ? kendiAdim() : null;
        if (ad == null) {
            ad = SiraListe.maskeCoz(anahtar, s.maske);
        }
        if (ad == null) {
            ad = "Müşteri";
        }
        if (s.sen) {
            ad = ad + "  · Sen";
        }
        TextView adT = metin(ad, 15, s.sen ? GREEN : TEXT, s.sen);
        r.addView(adT, new LinearLayout.LayoutParams(0, -2, 1));

        String durum = "isleniyor".equals(s.durum) ? "İşleniyor" : "Sırada";
        if (!s.saat.isEmpty()) {
            durum = durum + " · ~" + s.saat;
        }
        TextView du = metin(durum, 13, "isleniyor".equals(s.durum) ? GREEN : MUTED, false);
        r.addView(du, new LinearLayout.LayoutParams(-2, -2));
        return r;
    }

    private View adimlar(SiraDurumu d) {
        String[] adlar = {"Teslim alındı", "Sırada", "İşleniyor", "Bitti · yağ hazır", "Yağ teslim edildi"};
        int simdi = d.teslimEdildi() ? SiraDurumu.ADIM_TESLIM_EDILDI : d.adim();
        LinearLayout kart = new LinearLayout(this);
        kart.setOrientation(LinearLayout.VERTICAL);
        kart.setPadding(dp(16), dp(10), dp(16), dp(10));
        kart.setBackground(round(CARD, 18, BORDER));
        LinearLayout.LayoutParams klp = new LinearLayout.LayoutParams(-1, -2);
        klp.topMargin = dp(14);
        kart.setLayoutParams(klp);
        for (int i = 0; i < adlar.length; i++) {
            boolean tamam = simdi > i && simdi >= 0;
            boolean su = simdi == i;
            int renk = su ? WARN : tamam ? GREEN : BORDER;
            LinearLayout satir = new LinearLayout(this);
            satir.setOrientation(LinearLayout.HORIZONTAL);
            satir.setGravity(Gravity.CENTER_VERTICAL);
            satir.setPadding(0, dp(9), 0, dp(9));
            View nokta = new View(this);
            nokta.setBackground(round(renk, 9, Color.TRANSPARENT));
            LinearLayout.LayoutParams np = new LinearLayout.LayoutParams(dp(16), dp(16));
            np.rightMargin = dp(13);
            satir.addView(nokta, np);
            int yaziRenk = su || tamam ? TEXT : MUTED;
            satir.addView(metin(adlar[i], 16, yaziRenk, su));
            kart.addView(satir);
        }
        return kart;
    }

    private View not(String s) {
        TextView t = metin(s, 13, MUTED, false);
        t.setPadding(dp(2), dp(16), dp(2), 0);
        return t;
    }

    // ----------------------------------------------------------------- yardımcılar

    private TextView metin(String s, int sp, int renk, boolean kalin) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setTextColor(renk);
        if (kalin) {
            t.setTypeface(t.getTypeface(), android.graphics.Typeface.BOLD);
        }
        return t;
    }

    private GradientDrawable round(int renk, int kose, int cizgi) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(renk);
        g.setCornerRadius(dp(kose));
        if (cizgi != Color.TRANSPARENT) {
            g.setStroke(dp(1), cizgi);
        }
        return g;
    }

    private int dp(int v) {
        float d = getResources().getDisplayMetrics().density;
        return Math.round(v * d);
    }
}
