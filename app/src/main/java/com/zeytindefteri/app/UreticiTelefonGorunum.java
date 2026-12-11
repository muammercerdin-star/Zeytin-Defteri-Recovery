package com.zeytindefteri.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * YD2 — Patron üretici ekranındaki telefon satırı: maskeli numara ve "Ara". ACTION_DIAL izin gerektirmez; numarayı
 * çevirici ekranına koyar, aramayı kullanıcı başlatır. Tam numara ekrana yazılmaz, yalnız tıklama anında çevirici
 * adresine verilir. Yeni izin ya da bağımlılık yok.
 */
final class UreticiTelefonGorunum {
    private UreticiTelefonGorunum() {
    }

    /** Numara yoksa (ya da onaysızsa) null: ekran bugünkü gibi kalır. */
    static View satir(Activity a, String tel) {
        String maske = UreticiTelefon.maskele(tel);
        if (maske.isEmpty()) {
            return null;
        }
        LinearLayout satir = YaghaneUi.row(a);
        satir.setGravity(Gravity.CENTER_VERTICAL);
        TextView yazi = YaghaneUi.text(a, "Telefon " + maske, 16, YaghaneUi.MUTED, false);
        satir.addView(yazi, YaghaneUi.weight(a, 0));
        TextView ara = YaghaneUi.button(a, "Ara", false, YaghaneUi.GREEN);
        ara.setMinHeight(YaghaneUi.dp(a, 48));
        ara.setMinWidth(YaghaneUi.dp(a, 48));
        ara.setContentDescription("Üreticiyi ara (" + maske + ")");
        ara.setOnClickListener(v -> cevir(a, tel));
        satir.addView(ara, new LinearLayout.LayoutParams(-2, -2));
        return satir;
    }

    private static void cevir(Activity a, String tel) {
        String adres = UreticiTelefon.aramaAdresi(tel);
        if (adres == null) {
            return;
        }
        try {
            a.startActivity(new Intent(Intent.ACTION_DIAL, Uri.parse(adres)));
        } catch (ActivityNotFoundException e) {
            YaghaneUi.toast(a, "Bu cihazda arama uygulaması bulunamadı.");
        }
    }
}
