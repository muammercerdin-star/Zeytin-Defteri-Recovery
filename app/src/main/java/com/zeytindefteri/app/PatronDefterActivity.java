package com.zeytindefteri.app;

import android.app.Activity;
import android.os.Bundle;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.Arrays;

/**
 * Defter sekmesi (patron): bugünün sıra listesi, kokpit cevabının "sira" dizisinden (sıra no, ad, kg, durum,
 * yağ, randıman). Salt okunur; önce kayıtlı cevap gösterilir, sonra sunucudan yenilenir.
 */
public final class PatronDefterActivity extends Activity {
    private PatronDepo depo;
    private SiraPatronIstemci istemci;
    private LinearLayout body;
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
        SiraPatronIstemci.calistir(() -> istemci.kokpit(null), (json, hata) -> {
            if (isFinishing()) {
                return;
            }
            if (hata != null && hata.tur == PatronYanit.Tur.OTURUM_YOK) {
                PatronEkran.giriseDon(this);
                return;
            }
            if (hata == null) {
                durum = null;
            } else if (hata.tur == PatronYanit.Tur.CEVRIMDISI) {
                durum = "⚠ Çevrimdışı · son kayıtlı liste";
            } else {
                durum = hata.getMessage();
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
        if (durum != null) {
            body.addView(YaghaneUi.text(this, durum, 14, YaghaneUi.AMBER, true), YaghaneUi.margins(this, -1, -2, 8));
        }
        if (k == null || k.sira.isEmpty()) {
            String bos = k == null ? "Sıra listesi alınıyor…" : "Bugün sırada kimse yok.";
            body.addView(PatronEkran.bilgiKarti(this, "Bugünün sırası", bos), YaghaneUi.margins(this, -1, -2, 12));
            return;
        }
        byte[] anahtar = PatronEkran.adAnahtari(depo, k);
        try {
            for (KokpitModel.Satir s : k.sira) {
                body.addView(satirKarti(k, s, anahtar), YaghaneUi.margins(this, -1, -2, 10));
            }
        } finally {
            if (anahtar != null) {
                Arrays.fill(anahtar, (byte) 0);
            }
        }
    }

    private LinearLayout satirKarti(KokpitModel k, KokpitModel.Satir s, byte[] anahtar) {
        LinearLayout card = YaghaneUi.card(this);
        LinearLayout ust = YaghaneUi.row(this);
        String no = s.siraNo == null ? "—" : String.valueOf(s.siraNo);
        ust.addView(YaghaneUi.text(this, no, 22, YaghaneUi.GREEN, true));
        String ad = k.gorunenAd(s, anahtar);
        TextView adYazi = YaghaneUi.text(this, "  " + ad, 17, YaghaneUi.TEXT, true);
        ust.addView(adYazi, new LinearLayout.LayoutParams(0, -2, 1));
        ust.addView(YaghaneUi.badge(this, KokpitModel.durumEtiketi(s.durum), durumRengi(s.durum)));
        card.addView(ust);
        StringBuilder alt = new StringBuilder(KokpitModel.kg(s.kg));
        if (s.yagKg != null) {
            alt.append(" · ").append(KokpitModel.yag(s.yagKg, k.yagBirimi));
            alt.append(" · ").append(KokpitModel.randimanMetni(s.randiman(), k.yagBirimi));
        } else if (s.tahmini != null && !k.duraklatildi()) {
            alt.append(" · tahmini ").append(s.tahmini);
        }
        card.addView(YaghaneUi.text(this, alt.toString(), 14, YaghaneUi.MUTED, false), YaghaneUi.margins(this, -1, -2, 4));
        card.setContentDescription("Sıra " + no + ", " + ad + ", " + KokpitModel.durumEtiketi(s.durum) + ". " + alt);
        return card;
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
