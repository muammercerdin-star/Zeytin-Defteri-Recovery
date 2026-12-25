package com.zeytindefteri.app;

import android.app.Activity;
import android.os.Bundle;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.View;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.List;

/**
 * Cari sekmesi (patron, T3b; salt okunur): toplam veresiye alacak, Türkçe harf duyarsız arama, üretici listesi
 * (borçlular büyükten küçüğe, sonra alacaklılar, bakiyesi 0 olanlar en altta); dokununca üretici ekstresi.
 * - kokpitte kasa_acik = false ise bugünkü bilgi kartı aynen;
 * - fabrika parolası yoksa / eşleşmiyorsa "Kasa ve cari için fabrika parolası gerekli" + parola ekranı;
 * - veri telefonda ham (şifreli) önbellekten bellekte çözülür; ağ yoksa "Çevrimdışı · son güncelleme …".
 * Bu ekran veri YAZMAZ; çözülmüş isim ve tutar yalnız bellekte durur.
 */
public final class PatronCariActivity extends Activity {
    private PatronDepo depo;
    private SiraPatronIstemci istemci;
    private LinearLayout ust;
    private EditText arama;
    private LinearLayout listeKap;
    private TextView alt;
    private boolean yukleniyor;
    private PatronYanit.Hata sonHata;
    /** Yalnız bellekte; ekran kapanınca bırakılır. */
    private CariModel model;
    private List<CariModel.Satir> satirlar;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        depo = new PatronDepo(this);
        if (!depo.oturumVar()) {
            PatronEkran.giriseDon(this);
            return;
        }
        istemci = new SiraPatronIstemci(depo);
        LinearLayout body = PatronEkran.iskelet(this, YaghaneUi.TAB_CARI);
        ust = new LinearLayout(this);
        ust.setOrientation(LinearLayout.VERTICAL);
        body.addView(ust);
        arama = YaghaneUi.field(this, "⌕ Üretici ara", false);
        arama.setContentDescription("Üretici ara (ad ya da köy)");
        arama.addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int start, int count, int after) {
                // Yalnız sonrası gerekir.
            }

            @Override
            public void onTextChanged(CharSequence s, int start, int before, int count) {
                // Yalnız sonrası gerekir.
            }

            @Override
            public void afterTextChanged(Editable s) {
                listeyiCiz();
            }
        });
        body.addView(arama, YaghaneUi.margins(this, -1, -2, 12));
        listeKap = new LinearLayout(this);
        listeKap.setOrientation(LinearLayout.VERTICAL);
        body.addView(listeKap, YaghaneUi.margins(this, -1, -2, 12));
        alt = YaghaneUi.text(this, "İsimler ve tutarlar bu telefonda fabrika parolasıyla çözülür; sunucu göremez.", 13, YaghaneUi.MUTED, false);
        body.addView(alt, YaghaneUi.margins(this, -1, -2, 12));
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (ust == null) {
            return;
        }
        ciz();
        yenile();
    }

    @Override
    protected void onPause() {
        model = null;
        satirlar = null;
        super.onPause();
    }

    private void yenile() {
        if (yukleniyor) {
            return;
        }
        yukleniyor = true;
        ciz();
        SiraPatronIstemci.calistir(() -> PatronEkran.cariArkaPlanda(depo, istemci, true, true), (donen, atilan) -> {
            yukleniyor = false;
            if (isFinishing()) {
                return;
            }
            if (atilan != null && atilan.tur == PatronYanit.Tur.OTURUM_YOK) {
                PatronEkran.giriseDon(this);
                return;
            }
            sonHata = atilan != null ? atilan : donen;
            ciz();
        });
    }

    private void ciz() {
        ust.removeAllViews();
        KokpitModel k = PatronEkran.kayitliKokpit(depo);
        String ustYazi = k == null ? depo.fabrikaAd() : YaghaneHomeActivity.gunBasligi(k.gun);
        PatronEkran.baslik(this, ust, ustYazi == null || ustYazi.isEmpty() ? "Patron Kokpiti" : ustYazi, "Cari hesaplar");
        PatronEkran.CariHal hal = PatronEkran.cariHali(depo, k);
        if (hal != PatronEkran.CariHal.HAZIR) {
            LinearLayout ustSatir = YaghaneUi.row(this);
            ustSatir.addView(new View(this), new LinearLayout.LayoutParams(0, 1, 1));
            ustSatir.addView(PatronEkran.yenileDugmesi(this, yukleniyor, "Cari hesapları yenile", v -> yenile()));
            ust.addView(ustSatir, YaghaneUi.margins(this, -1, -2, 6));
            gizle();
            if (hal == PatronEkran.CariHal.KOKPIT_YOK) {
                String bos = yukleniyor ? "Kokpit bilgisi alınıyor…" : "Henüz kayıtlı kokpit bilgisi yok.";
                ust.addView(PatronEkran.bilgiKarti(this, "Cari", bos), YaghaneUi.margins(this, -1, -2, 14));
            } else if (hal == PatronEkran.CariHal.KASA_KAPALI) {
                ust.addView(PatronEkran.cariKapaliKarti(this), YaghaneUi.margins(this, -1, -2, 14));
            } else {
                ust.addView(PatronEkran.cariParolaKarti(this), YaghaneUi.margins(this, -1, -2, 14));
            }
            return;
        }
        PatronDepo.CariKayit ob = depo.cariOnbellek();
        LinearLayout durumSatir = YaghaneUi.row(this);
        durumSatir.addView(
                PatronEkran.guncellemeYazisi(this, ob == null ? 0 : ob.zaman, sonHata),
                new LinearLayout.LayoutParams(0, -2, 1)
        );
        durumSatir.addView(PatronEkran.yenileDugmesi(this, yukleniyor, "Cari hesapları yenile", v -> yenile()));
        ust.addView(durumSatir, YaghaneUi.margins(this, -1, -2, 6));
        if (sonHata != null && sonHata.tur != PatronYanit.Tur.CEVRIMDISI) {
            ust.addView(YaghaneUi.text(this, sonHata.getMessage(), 14, YaghaneUi.AMBER, true), YaghaneUi.margins(this, -1, -2, 8));
        }
        model = PatronEkran.cariModeli(depo, k);
        if (model == null) {
            gizle();
            String bos = yukleniyor || sonHata == null ? "Cari hesaplar alınıyor…" : "Henüz kayıtlı cari bilgisi yok.";
            ust.addView(PatronEkran.bilgiKarti(this, "Cari hesaplar", bos), YaghaneUi.margins(this, -1, -2, 14));
            return;
        }
        int okunamayanHareket = model.okunamayanHareketSayisi();
        int okunamayanKisi = model.okunamayanUreticiSayisi();
        if (okunamayanHareket > 0) {
            String m = okunamayanHareket + " kayıt bu telefondaki fabrika parolasıyla okunamadı. "
                    + okunamayanKisi + " kişinin borcu \"Bilinmiyor\" yazar; toplam en az tutardır. Parolayı yeniden girin.";
            TextView serit = PatronEkran.serit(this, m, YaghaneUi.AMBER, YaghaneUi.AMBER_DIM);
            serit.setMinHeight(YaghaneUi.dp(this, 48));
            serit.setOnClickListener(v -> PatronEkran.parolaEkrani(this));
            ust.addView(serit, YaghaneUi.margins(this, -1, -2, 10));
        } else if (model.cozulemeyen > 0) {
            String m = model.cozulemeyen + " kayıt bu telefondaki fabrika parolasıyla okunamadı; bakiyeler eksik olabilir. Parolayı yeniden girin.";
            TextView serit = PatronEkran.serit(this, m, YaghaneUi.AMBER, YaghaneUi.AMBER_DIM);
            serit.setMinHeight(YaghaneUi.dp(this, 48));
            serit.setOnClickListener(v -> PatronEkran.parolaEkrani(this));
            ust.addView(serit, YaghaneUi.margins(this, -1, -2, 10));
        }
        ust.addView(toplamKarti(model), YaghaneUi.margins(this, -1, -2, 12));
        satirlar = model.liste(System.currentTimeMillis());
        arama.setVisibility(View.VISIBLE);
        listeKap.setVisibility(View.VISIBLE);
        alt.setVisibility(View.VISIBLE);
        listeyiCiz();
    }

    private void gizle() {
        model = null;
        satirlar = null;
        arama.setVisibility(View.GONE);
        listeKap.removeAllViews();
        listeKap.setVisibility(View.GONE);
        alt.setVisibility(View.GONE);
    }

    private LinearLayout toplamKarti(CariModel m) {
        LinearLayout card = YaghaneUi.card(this);
        card.addView(YaghaneUi.text(this, "TOPLAM VERESİYE ALACAK", 12, YaghaneUi.MUTED, true));
        String toplam = CariModel.tlYaz(m.toplamVeresiye());
        card.addView(YaghaneUi.text(this, toplam, 32, YaghaneUi.ORANGE, true), YaghaneUi.margins(this, -1, -2, 6));
        String altYazi = CariModel.toplamVeresiyeAltYazisi(
                m.borcluSayisi(),
                m.fabrikaninBorcu(),
                m.okunamayanHareketSayisi(),
                m.okunamayanUreticiSayisi()
        );
        card.addView(YaghaneUi.text(this, altYazi, 14, YaghaneUi.MUTED, false), YaghaneUi.margins(this, -1, -2, 4));
        card.setContentDescription("Toplam veresiye alacak " + toplam + ". " + altYazi);
        return card;
    }

    /** Arama kutusuna göre listeyi yeniden çizer (yalnız bellekteki modelden; ağ yok). */
    private void listeyiCiz() {
        listeKap.removeAllViews();
        if (satirlar == null) {
            return;
        }
        CharSequence yazilan = arama.getText();
        List<CariModel.Satir> l = CariModel.ara(satirlar, yazilan == null ? "" : yazilan.toString());
        if (l.isEmpty()) {
            String bos = satirlar.isEmpty() ? "Henüz üretici kaydı yok." : "Aramaya uyan üretici yok.";
            listeKap.addView(PatronEkran.bilgiKarti(this, "Üreticiler", bos));
            return;
        }
        LinearLayout card = YaghaneUi.card(this);
        boolean ilk = true;
        for (CariModel.Satir s : l) {
            if (!ilk) {
                View cizgi = new View(this);
                cizgi.setBackgroundColor(YaghaneUi.LINE);
                card.addView(cizgi, YaghaneUi.margins(this, -1, Math.max(1, YaghaneUi.dp(this, 1)), 10));
            }
            card.addView(satir(s), YaghaneUi.margins(this, -1, -2, ilk ? 0 : 10));
            ilk = false;
        }
        listeKap.addView(card);
    }

    private LinearLayout satir(CariModel.Satir s) {
        LinearLayout r = YaghaneUi.row(this);
        r.setMinimumHeight(YaghaneUi.dp(this, 48));
        int pv = YaghaneUi.dp(this, 6);
        r.setPadding(0, pv, 0, pv);
        LinearLayout sol = new LinearLayout(this);
        sol.setOrientation(LinearLayout.VERTICAL);
        sol.addView(YaghaneUi.text(this, s.uretici.ad, 17, YaghaneUi.TEXT, true));
        String bilgi = s.ozet.sikim + " sıkım";
        if (s.uretici.koy != null && !s.uretici.koy.isEmpty()) {
            bilgi = s.uretici.koy + " · " + bilgi;
        }
        sol.addView(YaghaneUi.text(this, bilgi, 13, YaghaneUi.MUTED, false), YaghaneUi.margins(this, -1, -2, 2));
        r.addView(sol, new LinearLayout.LayoutParams(0, -2, 1));
        String bakiye = CariModel.bakiyeYaz(s.bakiye, s.okunamayan);
        int renk = s.bakiyeBilinmiyor() ? YaghaneUi.AMBER : bakiyeRengi(s.bakiye);
        r.addView(YaghaneUi.text(this, bakiye, 17, renk, true));
        r.setContentDescription(s.uretici.ad + ", " + bilgi + ", bakiye " + CariModel.bakiyeCumlesi(s.bakiye, s.okunamayan));
        final long id = s.uretici.id;
        r.setOnClickListener(v -> PatronUreticiActivity.ac(this, id));
        return r;
    }

    static int bakiyeRengi(long kurus) {
        if (kurus > 0) {
            return YaghaneUi.ORANGE;
        }
        return kurus < 0 ? YaghaneUi.GREEN : YaghaneUi.MUTED;
    }
}
