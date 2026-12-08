package com.zeytindefteri.app;

import android.app.Activity;
import android.os.Bundle;
import android.widget.LinearLayout;

/**
 * Patron Kokpiti'nde Kasa/Cari kapalıyken (kasa_acik=0) gösterilen bilgi ekranı temel sınıfı.
 * Kasa ve cari ofis panelinden açıldığında ilgili ekranlarda şifreli olarak görünür; telefondaki eski yerel
 * tablolar burada GÖSTERİLMEZ.
 */
abstract class PatronBilgiActivity extends Activity {
    static final String YAKINDA = "Kasa ve cari takibi bu fabrikada henüz açılmamış. "
            + "Ofis panelinden (sira.zeytindefteri.tr) açıldığında bu ekranda görünür.";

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
