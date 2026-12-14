package com.zeytindefteri.app;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * Ekran C — Fabrika cihazı kurulum QR okutma ekranı (S3).
 * Mevcut Google Code Scanner (play-services-code-scanner) ile okur; CAMERA izni ve hesap girişi gerekmez.
 * QR içeriği (özellikle #d= gizli parçası) hiçbir log'a, dosyaya ya da tercih deposuna yazılmaz.
 */
public final class IstasyonKurActivity extends Activity {

    private LinearLayout hataKart;
    private TextView hataMetin;
    private TextView okutDugme;

    static void ac(Context from) {
        Intent i = new Intent(from, IstasyonKurActivity.class);
        from.startActivity(i);
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout body = PatronEkran.iskelet(this, -1);

        TextView geri = PatronEkran.geriDugmesi(this, "‹ Geri", "Geri dön", v -> finish());
        body.addView(geri, YaghaneUi.margins(this, -2, -2, 0));

        TextView baslik = YaghaneUi.text(this, "Kurulum QR'ını okut", 26, YaghaneUi.TEXT, true);
        body.addView(baslik, YaghaneUi.margins(this, -1, -2, 10));

        TextView alt = YaghaneUi.text(this, "Patronun ekranındaki karekodu çerçeveye getir.", 15, YaghaneUi.MUTED, false);
        alt.setLineSpacing(0, 1.15f);
        body.addView(alt, YaghaneUi.margins(this, -1, -2, 6));

        body.addView(qrCerceveKarti(), YaghaneUi.margins(this, -1, -2, 18));

        hataKart = YaghaneUi.card(this);
        hataKart.setBackground(YaghaneUi.round(this, YaghaneUi.CARD, YaghaneUi.CORAL, 16));
        hataMetin = YaghaneUi.text(this, "", 15, YaghaneUi.CORAL, true);
        hataMetin.setLineSpacing(0, 1.15f);
        hataKart.addView(hataMetin);
        hataKart.setVisibility(View.GONE);
        body.addView(hataKart, YaghaneUi.margins(this, -1, -2, 14));

        LinearLayout bilgi = PatronEkran.bilgiKarti(
                this,
                "QR yok mu?",
                "Patron açsın: Kokpit › Cihazlar › Cihaz ekle"
        );
        body.addView(bilgi, YaghaneUi.margins(this, -1, -2, 14));

        View bosluk = new View(this);
        body.addView(bosluk, new LinearLayout.LayoutParams(-1, 0, 1));

        okutDugme = YaghaneUi.button(this, "Kurulum QR'ını okut", true, YaghaneUi.GREEN);
        okutDugme.setTextSize(17);
        okutDugme.setMinHeight(YaghaneUi.dp(this, 56));
        okutDugme.setOnClickListener(v -> taramayiBaslat());
        body.addView(okutDugme, YaghaneUi.margins(this, -1, -2, 20));
    }

    private LinearLayout qrCerceveKarti() {
        LinearLayout kart = YaghaneUi.card(this);
        kart.setGravity(Gravity.CENTER_HORIZONTAL);
        int pad = YaghaneUi.dp(this, 24);
        kart.setPadding(pad, pad, pad, pad);

        LinearLayout cerceve = new LinearLayout(this);
        cerceve.setGravity(Gravity.CENTER);
        cerceve.setBackground(YaghaneUi.round(this, YaghaneUi.BG, YaghaneUi.GREEN, 20));
        ImageView simge = new ImageView(this);
        simge.setImageResource(R.drawable.ic_qr_code);
        simge.setColorFilter(YaghaneUi.GREEN);
        cerceve.addView(simge, new LinearLayout.LayoutParams(YaghaneUi.dp(this, 68), YaghaneUi.dp(this, 68)));
        kart.addView(cerceve, new LinearLayout.LayoutParams(YaghaneUi.dp(this, 136), YaghaneUi.dp(this, 136)));

        TextView not = YaghaneUi.text(this, "Kamera izni gerekmez; Google QR okuyucu açılır.", 13, YaghaneUi.MUTED, false);
        not.setGravity(Gravity.CENTER);
        kart.addView(not, YaghaneUi.margins(this, -1, -2, 12));
        return kart;
    }

    private void taramayiBaslat() {
        hataKart.setVisibility(View.GONE);
        TezgahQrUi.scan(this, this::qrOkundu, this::tarayiciHata);
    }

    private void qrOkundu(String ham) {
        if (isFinishing()) {
            return;
        }
        String gecerli = IstasyonQr.dogrula(ham);
        if (gecerli == null) {
            hataGoster(IstasyonQr.HATA_GECERSIZ);
            return;
        }
        IstasyonActivity.kurulumlaAc(this, gecerli);
    }

    private void tarayiciHata(String mesaj) {
        if (isFinishing()) {
            return;
        }
        String metin = mesaj == null || mesaj.trim().isEmpty() ? "QR okunamadı, tekrar dene." : mesaj;
        hataGoster(metin);
    }

    private void hataGoster(String mesaj) {
        hataMetin.setText(mesaj);
        hataKart.setVisibility(View.VISIBLE);
        okutDugme.setText("Tekrar dene");
        okutDugme.setContentDescription("Tekrar dene");
    }
}
