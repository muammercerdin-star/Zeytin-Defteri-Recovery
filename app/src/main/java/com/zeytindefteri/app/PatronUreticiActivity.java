package com.zeytindefteri.app;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Typeface;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.List;

/**
 * Üretici ekstresi (patron, T3b; salt okunur, exported=false): bakiye kartı, bu sezon sıkım ve toplam yağ, ekstre
 * satırları (borç / alacak, yürüyen bakiye; ters kayıt ve düzeltilmiş satır italik ve işaretli; geri alınmış satır yok)
 * ve not. Veri Cari sekmesinin ham önbelleğinden bellekte çözülür; bu ekran ağa gitmez, veri yazmaz.
 */
public final class PatronUreticiActivity extends Activity {
    static final String EK_URETICI = "uretici_id";

    private PatronDepo depo;
    private LinearLayout body;
    private long ureticiId;

    /** Cari listesinden açılır. */
    static void ac(Activity a, long ureticiId) {
        Intent i = new Intent(a, PatronUreticiActivity.class);
        i.putExtra(EK_URETICI, ureticiId);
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
        Intent i = getIntent();
        ureticiId = i == null ? 0 : i.getLongExtra(EK_URETICI, 0);
        body = PatronEkran.iskelet(this, YaghaneUi.TAB_CARI);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (body == null) {
            return;
        }
        ciz();
    }

    private void ciz() {
        body.removeAllViews();
        TextView geri = PatronEkran.geriDugmesi(this, "‹ Cari", "Cari hesaplara dön", v -> finish());
        body.addView(geri, new LinearLayout.LayoutParams(-2, -2));
        KokpitModel k = PatronEkran.kayitliKokpit(depo);
        PatronEkran.CariHal hal = PatronEkran.cariHali(depo, k);
        if (hal == PatronEkran.CariHal.KASA_KAPALI || hal == PatronEkran.CariHal.KOKPIT_YOK) {
            PatronEkran.baslik(this, body, "Üretici", "Cari");
            body.addView(PatronEkran.cariKapaliKarti(this), YaghaneUi.margins(this, -1, -2, 14));
            return;
        }
        if (hal == PatronEkran.CariHal.PAROLA_YOK) {
            PatronEkran.baslik(this, body, "Üretici", "Cari");
            body.addView(PatronEkran.cariParolaKarti(this), YaghaneUi.margins(this, -1, -2, 14));
            return;
        }
        CariModel m = PatronEkran.cariModeli(depo, k);
        CariModel.Uretici u = m == null ? null : m.uretici(ureticiId);
        if (u == null) {
            PatronEkran.baslik(this, body, "Üretici", "Bulunamadı");
            body.addView(PatronEkran.bilgiKarti(this, "Üretici", "Bu üretici kayıtlı cari bilgisinde yok. Cari sekmesinden yenileyin."), YaghaneUi.margins(this, -1, -2, 14));
            return;
        }
        String ust = u.koy == null || u.koy.isEmpty() ? "Üretici" : "Üretici · " + u.koy;
        PatronEkran.baslik(this, body, ust, u.ad);
        View telefon = UreticiTelefonGorunum.satir(this, u.tel);
        if (telefon != null) {
            body.addView(telefon, YaghaneUi.margins(this, -1, -2, 10));
        }
        List<CariModel.Hareket> hs = m.ureticininHareketleri(u.id);
        CariModel.Ozet oz = CariModel.ozet(hs, System.currentTimeMillis());
        body.addView(bakiyeKarti(k, hs, oz), YaghaneUi.margins(this, -1, -2, 14));
        if (oz.eksik > 0) {
            String uyari = oz.eksik + " kayıt bu telefondaki fabrika parolasıyla okunamadı; borcu bilinmiyor. "
                    + "Okunabilen kayıtlara göre: " + CariModel.bakiyeCumlesi(oz.bakiye) + ".";
            body.addView(PatronEkran.serit(this, uyari, YaghaneUi.AMBER, YaghaneUi.AMBER_DIM), YaghaneUi.margins(this, -1, -2, 10));
        }
        body.addView(ekstreKarti(hs, oz), YaghaneUi.margins(this, -1, -2, 12));
        if (u.not != null && !u.not.trim().isEmpty()) {
            body.addView(PatronEkran.bilgiKarti(this, "Not", u.not.trim()), YaghaneUi.margins(this, -1, -2, 12));
        }
        String salt = "Kayıtlar salt okunur; tahsilat ve düzeltme ofisten yapılır.";
        body.addView(YaghaneUi.text(this, salt, 13, YaghaneUi.MUTED, false), YaghaneUi.margins(this, -1, -2, 12));
    }

    private LinearLayout bakiyeKarti(KokpitModel k, List<CariModel.Hareket> hs, CariModel.Ozet oz) {
        LinearLayout card = YaghaneUi.card(this);
        card.addView(YaghaneUi.text(this, "BAKİYE", 12, YaghaneUi.MUTED, true));
        String cumle = CariModel.bakiyeCumlesi(oz.bakiye, oz.eksik);
        int renk = oz.eksik > 0 ? YaghaneUi.AMBER : PatronCariActivity.bakiyeRengi(oz.bakiye);
        card.addView(YaghaneUi.text(this, cumle, 28, renk, true), YaghaneUi.margins(this, -1, -2, 6));
        String son = "henüz ödeme yok";
        if (oz.sonOdeme != null) {
            son = "son ödeme " + CariModel.uzunTarih(oz.sonOdeme);
            String sekil = CariModel.sonOdemeSekli(hs);
            if (sekil != null && !sekil.isEmpty()) {
                son = son + " · " + sekil;
            }
        }
        card.addView(YaghaneUi.text(this, son, 14, YaghaneUi.MUTED, false), YaghaneUi.margins(this, -1, -2, 4));
        LinearLayout cols = YaghaneUi.row(this);
        cols.addView(kutu("Bu sezon", oz.sikim + " sıkım"), YaghaneUi.weight(this, 0));
        cols.addView(kutu("Toplam yağ", KokpitModel.yag(oz.yag, k.yagBirimi)), YaghaneUi.weight(this, 10));
        card.addView(cols, YaghaneUi.margins(this, -1, -2, 12));
        card.setContentDescription("Bakiye " + cumle + ". " + son + ". Bu sezon " + oz.sikim + " sıkım.");
        return card;
    }

    private LinearLayout kutu(String etiket, String deger) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        int p = YaghaneUi.dp(this, 12);
        box.setPadding(p, p, p, p);
        box.setBackground(YaghaneUi.round(this, YaghaneUi.BG, YaghaneUi.LINE, 12));
        box.addView(YaghaneUi.text(this, etiket, 13, YaghaneUi.MUTED, false));
        box.addView(YaghaneUi.text(this, deger, 20, YaghaneUi.TEXT, true), YaghaneUi.margins(this, -1, -2, 4));
        box.setContentDescription(etiket + ": " + deger);
        return box;
    }

    private LinearLayout ekstreKarti(List<CariModel.Hareket> hs, CariModel.Ozet oz) {
        LinearLayout card = YaghaneUi.card(this);
        card.addView(YaghaneUi.text(this, "EKSTRE · " + oz.sezon, 12, YaghaneUi.MUTED, true));
        List<CariModel.EkstreSatiri> satirlar = CariModel.ekstre(hs);
        if (satirlar.isEmpty()) {
            card.addView(YaghaneUi.text(this, "Henüz kayıt yok.", 15, YaghaneUi.MUTED, false), YaghaneUi.margins(this, -1, -2, 8));
            return card;
        }
        for (CariModel.EkstreSatiri s : satirlar) {
            View cizgi = new View(this);
            cizgi.setBackgroundColor(YaghaneUi.LINE);
            card.addView(cizgi, YaghaneUi.margins(this, -1, Math.max(1, YaghaneUi.dp(this, 1)), 10));
            card.addView(ekstreSatiri(s), YaghaneUi.margins(this, -1, -2, 10));
        }
        return card;
    }

    private LinearLayout ekstreSatiri(CariModel.EkstreSatiri s) {
        LinearLayout r = YaghaneUi.row(this);
        r.setMinimumHeight(YaghaneUi.dp(this, 48));
        int pv = YaghaneUi.dp(this, 4);
        r.setPadding(0, pv, 0, pv);
        LinearLayout sol = new LinearLayout(this);
        sol.setOrientation(LinearLayout.VERTICAL);
        String islem = CariModel.islemMetni(s.h);
        if (s.ters) {
            islem = "↺ " + islem;
        } else if (s.duzeltildi != null) {
            islem = islem + " (düzeltildi)";
        }
        int renk = s.isaretli() ? YaghaneUi.MUTED : YaghaneUi.TEXT;
        TextView islemYazi = YaghaneUi.text(this, islem, 16, renk, !s.isaretli());
        if (s.isaretli()) {
            islemYazi.setTypeface(Typeface.defaultFromStyle(Typeface.ITALIC));
        }
        sol.addView(islemYazi);
        sol.addView(YaghaneUi.text(this, CariModel.kisaTarih(s.h.zaman), 13, YaghaneUi.MUTED, false), YaghaneUi.margins(this, -1, -2, 2));
        r.addView(sol, new LinearLayout.LayoutParams(0, -2, 1));
        LinearLayout sag = new LinearLayout(this);
        sag.setOrientation(LinearLayout.VERTICAL);
        sag.setGravity(Gravity.END);
        String tutar = tutarYazisi(s);
        TextView tutarYazi = YaghaneUi.text(this, tutar, 16, YaghaneUi.TEXT, false);
        tutarYazi.setGravity(Gravity.END);
        sag.addView(tutarYazi);
        String bakiye = CariModel.bakiyeYaz(s.bakiye);
        TextView bakiyeYazi = YaghaneUi.text(this, bakiye, 13, YaghaneUi.MUTED, true);
        bakiyeYazi.setGravity(Gravity.END);
        sag.addView(bakiyeYazi, YaghaneUi.margins(this, -2, -2, 2));
        r.addView(sag);
        String isaret = s.ters ? " Ters kayıt." : (s.duzeltildi != null ? " Sonradan düzeltildi." : "");
        r.setContentDescription(islem + ", " + CariModel.kisaTarih(s.h.zaman) + ", " + tutar + ", bakiye " + bakiye + "." + isaret);
        return r;
    }

    /** Borç "4.000", alacak "−4.000", sıfır "0", ikisi de yoksa (yağ ile ödeme, okunamayan satır) "—". */
    static String tutarYazisi(CariModel.EkstreSatiri s) {
        if (s.borc != null) {
            return CariModel.tutarYaz(s.borc);
        }
        if (s.alacak != null) {
            return PatronBicim.yonluTutar(s.alacak, false);
        }
        return "—";
    }
}
