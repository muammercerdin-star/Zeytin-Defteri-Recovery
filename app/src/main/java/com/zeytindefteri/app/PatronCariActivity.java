package com.zeytindefteri.app;

/** Cari sekmesi (patron, Faz 2): yalnız bilgi kartı. */
public final class PatronCariActivity extends PatronBilgiActivity {
    @Override
    int sekme() {
        return YaghaneUi.TAB_CARI;
    }

    @Override
    String baslik() {
        return "Cari";
    }
}
