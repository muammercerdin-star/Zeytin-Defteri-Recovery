package com.zeytindefteri.app;

import android.os.Bundle;

/** Kasa sekmesi (patron, Faz 2): yalnız bilgi kartı. */
/** T4b: salt okunur kasa defteri; PatronKasaEkran sınıfına bağlanır. */
public final class PatronKasaActivity extends PatronBilgiActivity {
    @Override
    int sekme() {
        return YaghaneUi.TAB_KASA;
    }

    @Override
    String baslik() {
        return "Kasa";
    }

    private PatronKasaEkran ekran;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        ekran = new PatronKasaEkran(this);
        ekran.olustur(state);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (ekran != null) {
            ekran.devamEt();
        }
    }

    @Override
    protected void onPause() {
        if (ekran != null) {
            ekran.duraklat();
        }
        super.onPause();
    }
}
