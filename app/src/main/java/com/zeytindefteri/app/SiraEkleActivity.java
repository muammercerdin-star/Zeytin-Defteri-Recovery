package com.zeytindefteri.app;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.text.InputType;
import android.util.TypedValue;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.util.Locale;

/**
 * "Sıra ekle" — üç yol: (1) fişteki QR'ı kamerayla okut, (2) fişin fotoğrafını galeriden seç (QR telefonda
 * çözülür), (3) QR yoksa elle giriş: yağhane kısa adı + kod + (telefon son 2 hanesi ya da kasa sayısı).
 * Yalnız sira.zeytindefteri.tr QR'ları kabul edilir (SiraQr). Token yalnız telefonda saklanır.
 */
public final class SiraEkleActivity extends Activity {

    private final int BG = GreenTheme.color(R.color.zd_bg);
    private final int CARD = GreenTheme.color(R.color.zd_card);
    private final int GREEN = GreenTheme.color(R.color.zd_green);
    private final int TEXT = GreenTheme.color(R.color.zd_text);
    private final int MUTED = GreenTheme.color(R.color.zd_muted);
    private final int BORDER = GreenTheme.color(R.color.zd_border);
    private final int WARN = GreenTheme.color(R.color.zd_warning);

    private EditText fabrika;
    private EditText kod;
    private EditText ek;
    private TextView mesaj;
    private Button dugme;
    private Button qrDugme;
    private Button galeriDugme;
    private TextView qrMesaj;

    private static final int GALERI_ISTEGI = 4711;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        ScrollView sv = new ScrollView(this);
        sv.setBackgroundColor(BG);
        LinearLayout body = new LinearLayout(this);
        body.setOrientation(LinearLayout.VERTICAL);
        body.setPadding(dp(18), dp(16), dp(18), dp(28));
        sv.addView(body);
        setContentView(sv);

        TextView geri = metin("‹  Geri", 16, GREEN, true);
        geri.setPadding(0, dp(4), 0, dp(10));
        geri.setOnClickListener(v -> finish());
        body.addView(geri);

        body.addView(metin("Sıranı ekle", 24, TEXT, true));
        body.addView(not("Fişteki QR'ı okut ya da fişin fotoğrafını galeriden seç; sıran yaklaşınca haber veririz."));

        qrDugme = buyukDugme("QR okut", true);
        qrDugme.setOnClickListener(v -> qrOkut());
        body.addView(qrDugme, params(dp(16)));

        galeriDugme = buyukDugme("Galeriden seç", false);
        galeriDugme.setOnClickListener(v -> galeridenSec());
        body.addView(galeriDugme, params(dp(10)));

        qrMesaj = metin("", 14, WARN, false);
        qrMesaj.setPadding(0, dp(8), 0, 0);
        body.addView(qrMesaj);

        TextView ayrac = metin("QR yoksa elle gir", 13, MUTED, true);
        ayrac.setPadding(0, dp(22), 0, 0);
        body.addView(ayrac);

        fabrika = alan(body, "Yağhane (kısa ad)", InputType.TYPE_CLASS_TEXT);
        kod = alan(body, "Kod (fişteki 4 hane)", InputType.TYPE_CLASS_NUMBER);
        ek = alan(body, "Telefonunun son 2 hanesi (telefon vermediysen kasa sayısı)", InputType.TYPE_CLASS_NUMBER);

        dugme = new Button(this);
        dugme.setText("Sıramı bul");
        dugme.setAllCaps(false);
        dugme.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17);
        dugme.setTextColor(0xFF0B1D28);
        dugme.setBackground(round(GREEN, 16, Color.TRANSPARENT));
        LinearLayout.LayoutParams dlp = new LinearLayout.LayoutParams(-1, -2);
        dlp.topMargin = dp(18);
        dugme.setLayoutParams(dlp);
        dugme.setOnClickListener(v -> bul());
        body.addView(dugme);

        mesaj = metin("", 15, WARN, false);
        mesaj.setPadding(0, dp(12), 0, 0);
        body.addView(mesaj);
    }

    private void bul() {
        final String f = fabrika.getText().toString().trim().toLowerCase(Locale.ROOT);
        final String k = kod.getText().toString().trim();
        final String e = ek.getText().toString().trim();
        if (f.isEmpty() || k.isEmpty() || e.isEmpty()) {
            mesaj.setTextColor(WARN);
            mesaj.setText("Üç alanı da doldur.");
            return;
        }
        dugme.setEnabled(false);
        mesaj.setTextColor(MUTED);
        mesaj.setText("Aranıyor…");
        new Thread(() -> {
            final String token = SiraBulut.bul(f, k, e);
            runOnUiThread(() -> {
                dugme.setEnabled(true);
                if (token == null) {
                    mesaj.setTextColor(WARN);
                    mesaj.setText("Bu bilgilerle sıra bulunamadı. Yağhane adını, kodu ve son 2 haneyi kontrol et.");
                    return;
                }
                siraAc(token);
            });
        }, "zd-sira-bul").start();
    }

    // ----------------------------------------------------------------- QR

    /** Kamerayla okut (Google kod okuyucu; kamera izni istemez). */
    private void qrOkut() {
        qrBilgi(MUTED, "");
        TezgahQrUi.scan(this, this::qrMetniGeldi, mesaj -> qrBilgi(WARN, mesaj));
    }

    /** Fişin fotoğrafını galeriden seç (izin gerekmez; resim telefonda çözülür, hiçbir yere gönderilmez). */
    private void galeridenSec() {
        qrBilgi(MUTED, "");
        Intent i = new Intent(Intent.ACTION_GET_CONTENT);
        i.setType("image/*");
        i.addCategory(Intent.CATEGORY_OPENABLE);
        try {
            startActivityForResult(Intent.createChooser(i, "Fişin fotoğrafını seç"), GALERI_ISTEGI);
        } catch (RuntimeException e) {
            qrBilgi(WARN, "Galeri açılamadı.");
        }
    }

    @Override
    protected void onActivityResult(int istek, int sonuc, Intent veri) {
        super.onActivityResult(istek, sonuc, veri);
        if (istek != GALERI_ISTEGI || sonuc != RESULT_OK || veri == null || veri.getData() == null) {
            return;
        }
        final android.net.Uri uri = veri.getData();
        qrDugmeleri(false);
        qrBilgi(MUTED, "Fotoğraftaki QR okunuyor…");
        new Thread(() -> {
            final String ham = SiraQrResim.coz(getApplicationContext(), uri);
            runOnUiThread(() -> {
                qrDugmeleri(true);
                if (ham == null) {
                    qrBilgi(WARN, "Bu fotoğrafta QR bulunamadı. QR'ın net ve tamamı görünen bir fotoğrafını seç.");
                    return;
                }
                qrMetniGeldi(ham);
            });
        }, "zd-sira-qr-resim").start();
    }

    /** Okunan QR metni: bizim sıra linkimiz mi? Öyleyse sırayı sunucuda doğrula ve aç. */
    private void qrMetniGeldi(final String ham) {
        final String token = SiraQr.tokenCikar(ham);
        if (token == null) {
            qrBilgi(WARN, "Bu bir yağhane sıra QR'ı değil. Fişteki QR'ı okut.");
            return;
        }
        qrDugmeleri(false);
        qrBilgi(MUTED, "Sıran aranıyor…");
        new Thread(() -> {
            final SiraDurumu d = SiraBulut.durum(token);
            runOnUiThread(() -> {
                qrDugmeleri(true);
                if (d == null) {
                    qrBilgi(WARN, "Sıra bulunamadı ya da internet yok. Biraz sonra tekrar dene.");
                    return;
                }
                // Fiş QR'ındaki #l= liste anahtarı: sıra listesindeki maskeli adları bu telefonda çözmek için.
                SiraListeAnahtar.linktenKaydet(this, token, ham);
                siraAc(token);
            });
        }, "zd-sira-qr").start();
    }

    /** Token'ı deftere ekler, anlık bildirime kaydeder ve Sıram ekranını açar. */
    private void siraAc(String token) {
        new SiraDefteri(new SiraDepo(this)).ekle(token);
        SiraFcmKayit.kaydet(this, token);
        startActivity(new Intent(this, SiramActivity.class).putExtra(SiramActivity.EXTRA_TOKEN, token));
        finish();
    }

    private void qrBilgi(int renk, String yazi) {
        qrMesaj.setTextColor(renk);
        qrMesaj.setText(yazi);
    }

    private void qrDugmeleri(boolean acik) {
        qrDugme.setEnabled(acik);
        galeriDugme.setEnabled(acik);
    }

    private Button buyukDugme(String yazi, boolean dolu) {
        Button b = new Button(this);
        b.setText(yazi);
        b.setAllCaps(false);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17);
        b.setTextColor(dolu ? 0xFF0B1D28 : GREEN);
        b.setBackground(round(dolu ? GREEN : CARD, 16, dolu ? Color.TRANSPARENT : GREEN));
        b.setPadding(dp(14), dp(12), dp(14), dp(12));
        return b;
    }

    private EditText alan(LinearLayout body, String etiket, int tur) {
        body.addView(metin(etiket, 13, MUTED, false), params(dp(14)));
        EditText e = new EditText(this);
        e.setInputType(tur);
        e.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        e.setTextColor(TEXT);
        e.setPadding(dp(14), dp(12), dp(14), dp(12));
        e.setBackground(round(CARD, 14, BORDER));
        body.addView(e, params(dp(5)));
        return e;
    }

    private LinearLayout.LayoutParams params(int top) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2);
        p.topMargin = top;
        return p;
    }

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

    private TextView not(String s) {
        TextView t = metin(s, 14, MUTED, false);
        t.setPadding(0, dp(6), 0, dp(4));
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
