package com.zeytindefteri.app;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.List;

/**
 * Uyarılar (denetim olayları): /api/yaghane/olaylar listesi, en yeni üstte. Liste gelince
 * /olaylar/okundu çağrılır (patron telefonunun bu fazdaki tek yazması). Ağ yoksa son kayıtlı liste gösterilir.
 */
public final class PatronOlaylarActivity extends Activity {
    static final String EK_SON_ID = "son_olay_id";
    static final String EK_BILDIRIMDEN = "bildirimden";
    /** Bir istekte en çok bu kadar olay (sunucu sınırı 200). */
    static final int PENCERE = 200;

    private PatronDepo depo;
    private SiraPatronIstemci istemci;
    private LinearLayout body;
    private long sonOlayId;
    private boolean bildirimden;
    private boolean yukleniyor;
    private String durum = "Uyarılar alınıyor…";

    /** Kokpitteki son olay kimliğiyle açar (son PENCERE kadar olay istenir). */
    static void ac(Activity a, long sonOlayId) {
        Intent i = new Intent(a, PatronOlaylarActivity.class);
        i.putExtra(EK_SON_ID, sonOlayId);
        a.startActivity(i);
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        depo = new PatronDepo(this);
        if (!depo.oturumVar()) {
            PatronEkran.giriseDon(this);
            return;
        }
        istemci = new SiraPatronIstemci(depo);
        // Bildirimden ya da kokpitten açıldı: uyarılar görüldü, bildirim kaldırılır (Faz 3).
        PatronBildirim.kapat(this);
        Intent i = getIntent();
        sonOlayId = i == null ? 0 : i.getLongExtra(EK_SON_ID, 0);
        bildirimden = i != null && i.getBooleanExtra(EK_BILDIRIMDEN, false);
        body = PatronEkran.iskelet(this, -1);
        ciz(depo.olayOnbellek());
        getir();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        geriDon();
    }

    private void geriDon() {
        if (bildirimden || isTaskRoot()) {
            PatronEkran.kokpiteDon(this);
            return;
        }
        finish();
    }

    private void getir() {
        if (yukleniyor) {
            return;
        }
        yukleniyor = true;
        ciz(depo.olayOnbellek());
        final long bilinenSon = sonOlayId;
        SiraPatronIstemci.calistir(() -> {
            String json = istemci.olaylar(0, PENCERE, bilinenSon);
            OlayModel m = OlayModel.oku(json);
            long son = m == null ? 0 : m.sonId();
            if (son > 0) {
                istemci.okundu(son);
            }
            return json;
        }, (json, hata) -> {
            yukleniyor = false;
            if (isFinishing()) {
                return;
            }
            if (hata != null && hata.tur == PatronYanit.Tur.OTURUM_YOK) {
                PatronEkran.giriseDon(this);
                return;
            }
            if (hata == null) {
                durum = null;
                OlayModel m = OlayModel.oku(json);
                long son = m == null ? 0 : m.sonId();
                if (son > sonOlayId) {
                    sonOlayId = son;
                }
            } else if (hata.tur == PatronYanit.Tur.CEVRIMDISI) {
                durum = "⚠ Çevrimdışı · son kayıtlı liste";
            } else {
                durum = hata.getMessage();
            }
            ciz(depo.olayOnbellek());
        });
    }

    private void ciz(PatronDepo.Onbellek ob) {
        body.removeAllViews();
        LinearLayout ustCubuk = YaghaneUi.row(this);
        TextView geri = PatronEkran.geriDugmesi(this, "‹ Kokpit", "Kokpite dön", v -> geriDon());
        ustCubuk.addView(geri, new LinearLayout.LayoutParams(-2, -2));
        ustCubuk.addView(new View(this), new LinearLayout.LayoutParams(0, 1, 1));
        ustCubuk.addView(PatronEkran.yenileDugmesi(this, yukleniyor, "Uyarıları yenile", v -> getir()));
        body.addView(ustCubuk, new LinearLayout.LayoutParams(-1, -2));
        PatronEkran.baslik(this, body, "Patron Kokpiti", "Uyarılar");
        if (durum != null) {
            body.addView(YaghaneUi.text(this, durum, 14, YaghaneUi.AMBER, true), YaghaneUi.margins(this, -1, -2, 8));
        }
        OlayModel m = ob == null ? null : OlayModel.oku(ob.json);
        m = PatronEkran.olayAdlariniCoz(depo, m);
        if (m == null || m.olaylar.isEmpty()) {
            String bos = "Kayıtlı uyarı yok. Ofiste bir sıra iptal edilir ya da kilosu değiştirilirse burada görünür.";
            body.addView(PatronEkran.bilgiKarti(this, "Uyarı yok", bos), YaghaneUi.margins(this, -1, -2, 12));
            return;
        }
        List<OlayModel.Olay> liste = m.yenidenEskiye();
        LinearLayout card = YaghaneUi.card(this);
        int pv = YaghaneUi.dp(this, 6);
        for (int i = 0; i < liste.size(); i++) {
            if (i > 0) {
                View cizgi = new View(this);
                cizgi.setBackgroundColor(YaghaneUi.LINE);
                card.addView(cizgi, YaghaneUi.margins(this, -1, Math.max(1, YaghaneUi.dp(this, 1)), 4));
            }
            OlayModel.Olay o = liste.get(i);
            int renk = OlayModel.IPTAL.equals(o.kod) ? YaghaneUi.CORAL : YaghaneUi.TEXT;
            TextView t = YaghaneUi.text(this, OlayModel.metin(o), 15, renk, false);
            t.setLineSpacing(0, 1.1f);
            t.setGravity(Gravity.CENTER_VERTICAL);
            t.setMinHeight(YaghaneUi.dp(this, 48));
            t.setPadding(0, pv, 0, pv);
            card.addView(t, YaghaneUi.margins(this, -1, -2, i == 0 ? 0 : 4));
        }
        body.addView(card, YaghaneUi.margins(this, -1, -2, 12));
    }
}
