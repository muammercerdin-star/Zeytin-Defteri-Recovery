package com.zeytindefteri.app;

import android.app.Activity;
import android.os.Bundle;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.Arrays;

/**
 * Defter sekmesi (patron): bugünün sıra listesi, kokpit cevabının "sira" dizisinden (sıra no, ad, kg, durum,
 * yağ, randıman). Salt okunur; önce kayıtlı cevap gösterilir, sonra sunucudan yenilenir.
 * T3b: kasa açık ve fabrika parolası doğruysa her satırda ödeme rozeti (CariModel.rozet, sira_id üzerinden):
 * "Ödendi · nakit", "Borçta · 2.350 TL", "Yağ ile · 10 lt", "Karışık …", teslim edilmediyse "Teslim edilmedi".
 * Kasa kapalı ya da parola yoksa rozet yok.
 */
public final class PatronDefterActivity extends Activity {
    private PatronDepo depo;
    private SiraPatronIstemci istemci;
    private LinearLayout body;
    private boolean yukleniyor;
    private PatronYanit.Hata sonHata;
    private String durum;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        depo = new PatronDepo(this);
        if (!depo.oturumVar()) {
            PatronEkran.giriseDon(this);
            return;
        }
        istemci = new SiraPatronIstemci(depo);
        body = PatronEkran.iskelet(this, YaghaneUi.TAB_LEDGER);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (body == null) {
            return;
        }
        ciz();
        yenile();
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
            if (sonHata == null) {
                durum = null;
            } else if (sonHata.tur == PatronYanit.Tur.CEVRIMDISI) {
                durum = "⚠ Çevrimdışı · son kayıtlı liste";
            } else {
                durum = sonHata.getMessage();
            }
            ciz();
        });
    }

    private void ciz() {
        body.removeAllViews();
        PatronDepo.Onbellek ob = depo.kokpitOnbellek();
        KokpitModel k = ob == null ? null : KokpitModel.oku(ob.json);
        String ust = k == null ? "Patron Kokpiti" : YaghaneHomeActivity.gunBasligi(k.gun);
        PatronEkran.baslik(this, body, ust, "Defter");
        LinearLayout durumSatir = YaghaneUi.row(this);
        durumSatir.addView(
                PatronEkran.guncellemeYazisi(this, ob == null ? 0L : ob.zaman, sonHata),
                new LinearLayout.LayoutParams(0, -2, 1)
        );
        TextView yenileDugme = PatronEkran.yenileDugmesi(this, yukleniyor, "Defteri yenile", v -> yenile());
        durumSatir.addView(yenileDugme);
        body.addView(durumSatir, YaghaneUi.margins(this, -1, -2, 6));
        if (durum != null && (sonHata == null || sonHata.tur != PatronYanit.Tur.CEVRIMDISI)) {
            body.addView(YaghaneUi.text(this, durum, 14, YaghaneUi.AMBER, true), YaghaneUi.margins(this, -1, -2, 8));
        }
        if (k == null || k.sira.isEmpty()) {
            String bos = k == null ? "Sıra listesi alınıyor…" : "Bugün sırada kimse yok.";
            body.addView(PatronEkran.bilgiKarti(this, "Bugünün sırası", bos), YaghaneUi.margins(this, -1, -2, 12));
            return;
        }
        // Kasa kapalı ya da parola yoksa model null: rozet çizilmez.
        CariModel cari = PatronEkran.cariModeli(depo, k);
        byte[] anahtar = PatronEkran.adAnahtari(depo, k);
        try {
            for (KokpitModel.Satir s : k.sira) {
                body.addView(satirKarti(k, s, anahtar, cari), YaghaneUi.margins(this, -1, -2, 10));
            }
            if (cari != null) {
                String not = "Rozet, o sıranın teslimde yazılan cari kayıtlarından çıkar. Kasa kapalıysa rozet görünmez.";
                body.addView(YaghaneUi.text(this, not, 13, YaghaneUi.MUTED, false), YaghaneUi.margins(this, -1, -2, 8));
            }
        } finally {
            if (anahtar != null) {
                Arrays.fill(anahtar, (byte) 0);
            }
        }
    }

    private LinearLayout satirKarti(KokpitModel k, KokpitModel.Satir s, byte[] anahtar, CariModel cari) {
        LinearLayout card = YaghaneUi.card(this);
        card.setMinimumHeight(YaghaneUi.dp(this, 48));
        LinearLayout ust = YaghaneUi.row(this);
        String no = s.siraNo == null ? "—" : String.valueOf(s.siraNo);
        ust.addView(YaghaneUi.text(this, no, 22, YaghaneUi.GREEN, true));
        String ad = k.gorunenAd(s, anahtar);
        TextView adYazi = YaghaneUi.text(this, "  " + ad, 17, YaghaneUi.TEXT, true);
        ust.addView(adYazi, new LinearLayout.LayoutParams(0, -2, 1));
        boolean teslimDurum = s.teslim && !KokpitModel.IPTAL.equals(s.durum);
        String durumYazi = teslimDurum ? CariModel.ROZET_TESLIM : KokpitModel.durumEtiketi(s.durum);
        ust.addView(YaghaneUi.badge(this, durumYazi, durumRengi(s.durum)));
        card.addView(ust);
        StringBuilder alt = new StringBuilder(KokpitModel.kg(s.kg));
        if (s.yagKg != null) {
            alt.append(" · ").append(KokpitModel.yag(s.yagKg, k.yagBirimi));
            alt.append(" · ").append(KokpitModel.randimanMetni(s.randiman(), k.yagBirimi));
        } else if (s.tahmini != null && !k.duraklatildi()) {
            alt.append(" · tahmini ").append(s.tahmini);
        }
        card.addView(YaghaneUi.text(this, alt.toString(), 14, YaghaneUi.MUTED, false), YaghaneUi.margins(this, -1, -2, 4));
        String kantarYazi = KantarModel.defterSatiri(s.kantar);
        if (kantarYazi != null) {
            card.addView(YaghaneUi.text(this, kantarYazi, 13, YaghaneUi.MUTED, false), YaghaneUi.margins(this, -1, -2, 2));
        }
        String odeme = "";
        if (cari != null && !KokpitModel.IPTAL.equals(s.durum)) {
            TextView rozet = odemeRozeti(cari, s);
            LinearLayout satir = YaghaneUi.row(this);
            satir.addView(rozet, new LinearLayout.LayoutParams(-2, -2));
            card.addView(satir, YaghaneUi.margins(this, -1, -2, 8));
            odeme = " Ödeme: " + rozet.getText() + ".";
        }
        card.setContentDescription("Sıra " + no + ", " + ad + ", " + durumYazi + ". " + alt + "." + odeme);
        return card;
    }

    /**
     * Satırın ödeme rozeti (YD36): kasa açıkken teslim edilmiş ama hiç geçerli cari satırı olmayan iş
     * "Teslim edildi · Parası yazılmadı" görünür. Teslim edilmemiş ve cari kaydı olmayan sıra "Teslim edilmedi".
     */
    private TextView odemeRozeti(CariModel cari, KokpitModel.Satir s) {
        CariModel.Rozet r = cari.rozet(s.id);
        if (cari.parasizTeslimMi(s.id, s.teslim)) {
            String metin = CariModel.ROZET_TESLIM + " · " + CariModel.ROZET_PARASIZ;
            return PatronEkran.rozet(this, metin, YaghaneUi.CORAL, YaghaneUi.ORANGE_DIM);
        }
        if (r.durum == CariModel.Durum.KAYIT_YOK && !s.teslim) {
            return PatronEkran.rozet(this, "Teslim edilmedi", YaghaneUi.MUTED, YaghaneUi.CARD_LIGHT);
        }
        return PatronEkran.rozet(this, r.metin(), rozetRengi(r.durum), rozetZemini(r.durum));
    }

    static int rozetRengi(CariModel.Durum d) {
        if (d == CariModel.Durum.ODENDI) {
            return YaghaneUi.GREEN;
        }
        if (d == CariModel.Durum.BORCTA) {
            return YaghaneUi.ORANGE;
        }
        if (d == CariModel.Durum.YAG_ILE || d == CariModel.Durum.KARISIK) {
            return YaghaneUi.AMBER;
        }
        if (d == CariModel.Durum.OKUNAMADI) {
            return YaghaneUi.CORAL;
        }
        return YaghaneUi.MUTED;
    }

    static int rozetZemini(CariModel.Durum d) {
        if (d == CariModel.Durum.ODENDI) {
            return YaghaneUi.GREEN_DIM;
        }
        if (d == CariModel.Durum.BORCTA) {
            return YaghaneUi.ORANGE_DIM;
        }
        if (d == CariModel.Durum.YAG_ILE || d == CariModel.Durum.KARISIK) {
            return YaghaneUi.AMBER_DIM;
        }
        return YaghaneUi.CARD_LIGHT;
    }

    private static int durumRengi(String durum) {
        if (KokpitModel.ISLENIYOR.equals(durum)) {
            return YaghaneUi.GREEN;
        }
        if (KokpitModel.IPTAL.equals(durum)) {
            return YaghaneUi.CORAL;
        }
        if (KokpitModel.BITTI.equals(durum)) {
            return YaghaneUi.MUTED;
        }
        return YaghaneUi.AMBER;
    }
}
