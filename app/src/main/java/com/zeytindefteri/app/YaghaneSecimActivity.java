package com.zeytindefteri.app;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * Ekran B — "Yağhaneciyim (Fabrika)" sonrası seçim: patron telefonu mu, fabrika cihazı mı?
 * Fabrika cihazında çalışan rol seçmez; Kantar/Havuz/Dolum/Ofis etiketleri yalnız bilgidir ve seçilemez.
 */
public final class YaghaneSecimActivity extends Activity {

    private boolean firstRun;
    private boolean patronSecili = true;
    private LinearLayout patronKart;
    private LinearLayout cihazKart;
    private TextView devamDugme;

    static void ac(Activity from, boolean firstRun, boolean fromFeed) {
        Intent i = new Intent(from, YaghaneSecimActivity.class);
        i.putExtra(RoleActivity.EXTRA_FIRST_RUN, firstRun);
        i.putExtra(RoleActivity.EXTRA_FROM_FEED, fromFeed);
        from.startActivity(i);
    }

    /** Kurulum QR okutma ekranına (C) geçer; hesap girişi gerektirmez. */
    static void istasyonKurAc(Context from) {
        Intent i = new Intent();
        i.setClassName(from, "com.zeytindefteri.app.IstasyonKurActivity");
        from.startActivity(i);
    }

    @Override
    protected void onCreate(android.os.Bundle state) {
        super.onCreate(state);
        firstRun = getIntent().getBooleanExtra(RoleActivity.EXTRA_FIRST_RUN, false);
        LinearLayout body = PatronEkran.iskelet(this, -1);

        TextView geri = PatronEkran.geriDugmesi(this, "‹ Geri", "Geri dön", v -> finish());
        body.addView(geri, YaghaneUi.margins(this, -2, -2, 0));

        TextView ust = YaghaneUi.text(this, "Yağhane", 14, YaghaneUi.MUTED, true);
        body.addView(ust, YaghaneUi.margins(this, -1, -2, 10));

        TextView baslik = YaghaneUi.text(this, "Bu telefonu ya da tableti kim kullanacak?", 26, YaghaneUi.TEXT, true);
        baslik.setLineSpacing(0, 1.08f);
        body.addView(baslik, YaghaneUi.margins(this, -1, -2, 6));

        TextView alt = YaghaneUi.text(this, "Doğru ekranı açalım.", 15, YaghaneUi.MUTED, false);
        body.addView(alt, YaghaneUi.margins(this, -1, -2, 6));

        patronKart = secimKarti(
                "Fabrikanın sahibiyim",
                "Patron kokpiti: canlı sıra, kasa, cari, raporlar. Cihaz ekleyip çalışanlara QR verirsin.",
                false
        );
        patronKart.setOnClickListener(v -> sec(true));
        body.addView(patronKart, YaghaneUi.margins(this, -1, -2, 20));

        cihazKart = secimKarti(
                "Bu cihaz fabrikada çalışacak",
                "Kantar, havuz, yağ dolum ya da ofis tableti. Patronun verdiği QR'ı okutursun, şifre yok.",
                true
        );
        cihazKart.setOnClickListener(v -> sec(false));
        body.addView(cihazKart, YaghaneUi.margins(this, -1, -2, 12));

        View bosluk = new View(this);
        body.addView(bosluk, new LinearLayout.LayoutParams(-1, 0, 1));

        devamDugme = YaghaneUi.text(this, "", 17, YaghaneUi.BG, true);
        devamDugme.setGravity(Gravity.CENTER);
        devamDugme.setMinHeight(YaghaneUi.dp(this, 56));
        devamDugme.setBackground(YaghaneUi.round(this, YaghaneUi.GREEN, 0, 18));
        devamDugme.setOnClickListener(v -> devamEt());
        body.addView(devamDugme, YaghaneUi.margins(this, -1, YaghaneUi.dp(this, 56), 24));

        boya();
    }

    private LinearLayout secimKarti(String baslik, String aciklama, boolean etiketli) {
        LinearLayout kart = new LinearLayout(this);
        kart.setOrientation(LinearLayout.VERTICAL);
        int yatay = YaghaneUi.dp(this, 18);
        int dikey = YaghaneUi.dp(this, 16);
        kart.setPadding(yatay, dikey, yatay, dikey);
        kart.setMinimumHeight(YaghaneUi.dp(this, 96));

        TextView t = YaghaneUi.text(this, baslik, 20, YaghaneUi.TEXT, true);
        kart.addView(t);

        TextView s = YaghaneUi.text(this, aciklama, 14, YaghaneUi.MUTED, false);
        s.setLineSpacing(0, 1.15f);
        kart.addView(s, YaghaneUi.margins(this, -1, -2, 6));

        if (etiketli) {
            kart.addView(bilgiEtiketleri(), YaghaneUi.margins(this, -1, -2, 12));
        }
        return kart;
    }

    /** Rol bilgisi yalnız bilgilendirme amaçlıdır; seçilemez (rol QR'dan gelir). */
    private LinearLayout bilgiEtiketleri() {
        LinearLayout satir = YaghaneUi.row(this);
        String[] adlar = {"Kantar", "Havuz", "Dolum", "Ofis"};
        for (int i = 0; i < adlar.length; i++) {
            TextView chip = YaghaneUi.text(this, adlar[i], 12, YaghaneUi.MUTED, true);
            chip.setGravity(Gravity.CENTER);
            chip.setPadding(YaghaneUi.dp(this, 10), YaghaneUi.dp(this, 4), YaghaneUi.dp(this, 10), YaghaneUi.dp(this, 4));
            chip.setBackground(YaghaneUi.round(this, YaghaneUi.BG, YaghaneUi.LINE, 10));
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-2, -2);
            if (i > 0) {
                lp.leftMargin = YaghaneUi.dp(this, 8);
            }
            satir.addView(chip, lp);
        }
        return satir;
    }

    private void sec(boolean patron) {
        patronSecili = patron;
        boya();
    }

    private void boya() {
        patronKart.setBackground(YaghaneUi.round(
                this,
                patronSecili ? YaghaneUi.GREEN_DIM : YaghaneUi.CARD,
                patronSecili ? YaghaneUi.GREEN : YaghaneUi.LINE,
                20
        ));
        patronKart.setContentDescription("Fabrikanın sahibiyim" + (patronSecili ? ", seçili" : ""));

        boolean cihaz = !patronSecili;
        cihazKart.setBackground(YaghaneUi.round(
                this,
                cihaz ? YaghaneUi.GREEN_DIM : YaghaneUi.CARD,
                cihaz ? YaghaneUi.GREEN : YaghaneUi.LINE,
                20
        ));
        cihazKart.setContentDescription("Bu cihaz fabrikada çalışacak" + (cihaz ? ", seçili" : ""));

        String etiket = patronSecili ? "Devam → Patron girişi" : "Devam → QR okut";
        devamDugme.setText(etiket);
        devamDugme.setContentDescription(etiket);
    }

    private void devamEt() {
        if (!patronSecili) {
            istasyonKurAc(this);
            return;
        }
        RoleActivity.setRole(this, UserRole.MILL);
        if (firstRun) {
            getSharedPreferences("ZeytinDefteriPrefs", MODE_PRIVATE)
                    .edit()
                    .putBoolean("welcome_completed", true)
                    .putBoolean("onboarding_completed", true)
                    .apply();
        }
        RoleActivity.setLastView(this, UserRole.VIEW_MILL);
        Intent next = new Intent(this, YaghaneHomeActivity.class);
        next.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        startActivity(next);
        finish();
    }
}
