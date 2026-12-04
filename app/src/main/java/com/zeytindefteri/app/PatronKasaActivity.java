package com.zeytindefteri.app;

/** Kasa sekmesi (patron, Faz 2): yalnız bilgi kartı. */
public final class PatronKasaActivity extends PatronBilgiActivity {
    @Override
    int sekme() {
        return YaghaneUi.TAB_KASA;
    }

    @Override
    String baslik() {
        return "Kasa";
    }
}
