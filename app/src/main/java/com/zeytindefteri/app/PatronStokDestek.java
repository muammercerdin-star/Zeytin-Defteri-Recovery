package com.zeytindefteri.app;

import android.app.Activity;
import android.content.Intent;
import android.view.View;
import android.widget.LinearLayout;

import java.util.List;

/**
 * T5 — Patron Kokpiti "Depodaki yağ" kartı ve arka plan stok yenileme yardımcısı (salt okunur).
 * kasa_acik=0 iken stok uçlarına istek atılmaz ve önbellek silinir. Önbellekte yalnız ham sunucu JSON'u tutulur.
 */
final class PatronStokDestek {

    private PatronStokDestek() {
    }

    /** Önbellekteki ham JSON'lardan bellekte DepoModel kurar; kasa kapalıysa ya da veri yoksa null döner. */
    static DepoModel depoModeli(PatronDepo depo, KokpitModel k) {
        if (k != null && !k.kasaAcik) {
            return null;
        }
        PatronDepo.StokKayit ob = depo.stokOnbellek();
        if (ob == null) {
            return null;
        }
        try {
            return DepoModel.oku(ob.depo, ob.ambalaj, ob.pirina);
        } catch (RuntimeException | LinkageError e) {
            return null;
        }
    }

    /**
     * Arka planda (SiraPatronIstemci.calistir içinde) depo, ambalaj ve pirina verisini çeker.
     * kasa_acik=0 ise ağa çıkmaz ve stok önbelleğini temizler. Göç uygulanmamışsa (503) sessizce döner.
     */
    static PatronYanit.Hata stokArkaPlanda(PatronDepo depo, SiraPatronIstemci istemci,
            boolean kokpitTazele) throws PatronYanit.Hata {
        PatronYanit.Hata ilk = null;
        if (kokpitTazele) {
            try {
                istemci.kokpit(null);
            } catch (PatronYanit.Hata h) {
                if (h.tur == PatronYanit.Tur.OTURUM_YOK) {
                    throw h;
                }
                ilk = h;
            }
        }
        KokpitModel k = PatronEkran.kayitliKokpit(depo);
        if (k == null || !k.kasaAcik) {
            depo.stokOnbellekSil();
            return ilk;
        }
        try {
            istemci.stokYenile();
        } catch (PatronYanit.Hata h) {
            if (h.tur == PatronYanit.Tur.OTURUM_YOK) {
                throw h;
            }
            return h;
        }
        return ilk;
    }

    /**
     * Kokpit "Depodaki yağ" kartı (kasa_acik=1 ve veri varsa).
     * Tank doluluk çubuklarını, emanet toplamını ve teneke/bidon adetlerini gösterir; dokununca PatronDepoActivity açar.
     */
    static LinearLayout kokpitDepoKarti(Activity a, PatronDepo depo, KokpitModel k) {
        if (k == null || !k.kasaAcik) {
            return null;
        }
        DepoModel m = depoModeli(depo, k);
        if (m == null || !m.veriVar()) {
            return null;
        }
        LinearLayout card = YaghaneUi.card(a);
        int cerceve = m.uyariSayisi() > 0 ? YaghaneUi.CORAL : YaghaneUi.LINE;
        card.setBackground(YaghaneUi.round(a, YaghaneUi.CARD, cerceve, 18));
        card.addView(YaghaneUi.text(a, "DEPODAKİ YAĞ", 12, YaghaneUi.MUTED, true));

        String toplam = DepoModel.litreYaz(m.toplamDepoLt());
        int baslikRenk = m.uyariSayisi() > 0 ? YaghaneUi.CORAL : YaghaneUi.AMBER;
        card.addView(YaghaneUi.text(a, toplam, 26, baslikRenk, true), YaghaneUi.margins(a, -1, -2, 6));

        List<DepoModel.Tank> aktif = m.aktifTanklar();
        int gosterilecek = Math.min(3, aktif.size());
        for (int i = 0; i < gosterilecek; i++) {
            card.addView(tankSatiri(a, aktif.get(i)), YaghaneUi.margins(a, -1, -2, 8));
        }

        String alt = "Emanet " + DepoModel.litreYaz(m.emanetToplamLt)
                + " · 16 lt teneke " + m.teneke16.mevcut
                + " · 5 lt bidon " + m.bidon5.mevcut;
        if (m.bidonYesil != null) {
            alt = alt + " · Yeşil bidon " + m.bidonYesil.mevcut;
        }
        card.addView(YaghaneUi.text(a, alt, 13, YaghaneUi.MUTED, false), YaghaneUi.margins(a, -1, -2, 8));
        card.addView(YaghaneUi.text(a, "Yağ deposuna git ›", 16, YaghaneUi.GREEN, true), YaghaneUi.margins(a, -1, -2, 10));
        card.setContentDescription("Depodaki yağ " + toplam + ". " + alt + ". Yağ deposuna git.");
        card.setOnClickListener(v -> a.startActivity(new Intent(a, PatronDepoActivity.class)));
        return card;
    }

    static LinearLayout tankSatiri(Activity a, DepoModel.Tank t) {
        LinearLayout kutu = new LinearLayout(a);
        kutu.setOrientation(LinearLayout.VERTICAL);
        LinearLayout ust = YaghaneUi.row(a);
        String ad = t.ad + " · " + DepoModel.turAdi(t.tur);
        ust.addView(YaghaneUi.text(a, ad, 14, YaghaneUi.TEXT, true), YaghaneUi.weight(a, 0));
        String sag = DepoModel.litreYaz(t.doluLt) + " (%" + KokpitModel.sayiYaz(t.dolulukYuzde, 0, 1) + ")";
        int sagRenk = t.uyari ? YaghaneUi.CORAL : YaghaneUi.MUTED;
        ust.addView(YaghaneUi.text(a, sag, 13, sagRenk, t.uyari));
        kutu.addView(ust);

        int renk = t.uyari ? YaghaneUi.CORAL : YaghaneUi.GREEN;
        LinearLayout cubuk = new LinearLayout(a);
        cubuk.setOrientation(LinearLayout.HORIZONTAL);
        cubuk.setBackground(YaghaneUi.round(a, YaghaneUi.CARD_LIGHT, 0, 4));
        float oran = Math.max(0f, Math.min(100f, t.dolulukYuzde));
        if (oran > 0f) {
            View dolu = new View(a);
            dolu.setBackground(YaghaneUi.round(a, renk, 0, 4));
            cubuk.addView(dolu, new LinearLayout.LayoutParams(0, YaghaneUi.dp(a, 7), oran));
        }
        if (oran < 100f) {
            View bos = new View(a);
            cubuk.addView(bos, new LinearLayout.LayoutParams(0, YaghaneUi.dp(a, 7), 100f - oran));
        }
        kutu.addView(cubuk, YaghaneUi.margins(a, -1, YaghaneUi.dp(a, 7), 4));
        return kutu;
    }
}
