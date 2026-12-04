package com.zeytindefteri.app;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.List;

/**
 * Uyarılar (denetim olayları): /api/yaghane/olaylar listesi, en yeni üstte. Liste gelince
 * /olaylar/okundu çağrılır (patron telefonunun bu fazdaki tek yazması). Ağ yoksa son kayıtlı liste gösterilir.
 */
public final class PatronOlaylarActivity extends Activity {
    static final String EK_SON_ID = "son_olay_id";
    /** Bir istekte en çok bu kadar olay (sunucu sınırı 200). */
    static final int PENCERE = 200;

    private PatronDepo depo;
    private SiraPatronIstemci istemci;
    private LinearLayout body;
    private long sonOlayId;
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
        body = PatronEkran.iskelet(this, -1);
        ciz(depo.olayOnbellek());
        getir();
    }

    private void getir() {
        long sonra = Math.max(0, sonOlayId - PENCERE);
        SiraPatronIstemci.calistir(() -> {
            String json = istemci.olaylar(sonra, PENCERE);
            OlayModel m = OlayModel.oku(json);
            long son = m == null ? 0 : m.sonId();
            if (son > 0) {
                istemci.okundu(son);
            }
            return json;
        }, (json, hata) -> {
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
            ciz(depo.olayOnbellek());
        });
    }

    private void ciz(PatronDepo.Onbellek ob) {
        body.removeAllViews();
        TextView geri = YaghaneUi.text(this, "‹ Kokpit", 16, YaghaneUi.GREEN, true);
        int p = YaghaneUi.dp(this, 8);
        geri.setPadding(0, p, 0, p);
        geri.setOnClickListener(v -> finish());
        body.addView(geri);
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
        for (int i = 0; i < liste.size(); i++) {
            OlayModel.Olay o = liste.get(i);
            int renk = OlayModel.IPTAL.equals(o.kod) ? YaghaneUi.CORAL : YaghaneUi.TEXT;
            TextView t = YaghaneUi.text(this, OlayModel.metin(o), 15, renk, false);
            t.setLineSpacing(0, 1.1f);
            card.addView(t, YaghaneUi.margins(this, -1, -2, i == 0 ? 0 : 12));
        }
        body.addView(card, YaghaneUi.margins(this, -1, -2, 12));
    }
}
