package com.zeytindefteri.app;

import android.app.Activity;
import android.os.Bundle;
import android.widget.LinearLayout;

/**
 * Patron Kokpiti'nde Kasa sekmesinin bilgi ekranı (Faz 2; T3b'den beri Cari sekmesi kendi ekranında, kasa kapalıyken
 * aynı YAKINDA metnini gösterir; Kasa T4b'ye kadar burada kalır). Kasa ve cari Faz 4'te ofis
 * bilgisayarından şifreli girilecek; o zamana kadar bu ekran yalnız bilgi verir. Telefondaki eski yerel
 * kasa/cari verisi (Faz 6'ya kadar duran eski yerel tablolar) burada GÖSTERİLMEZ.
 */
abstract class PatronBilgiActivity extends Activity {
    static final String YAKINDA = "Kasa ve cari ofis bilgisayarından girilecek; bu ekran yakında burada görünecek.";

    abstract int sekme();

    abstract String baslik();

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout body = PatronEkran.iskelet(this, sekme());
        String fabrika = new PatronDepo(this).fabrikaAd();
        PatronEkran.baslik(this, body, fabrika == null || fabrika.isEmpty() ? "Patron Kokpiti" : fabrika, baslik());
        body.addView(PatronEkran.bilgiKarti(this, baslik(), YAKINDA), YaghaneUi.margins(this, -1, -2, 14));
    }
}
