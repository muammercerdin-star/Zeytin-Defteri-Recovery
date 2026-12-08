package com.zeytindefteri.app;

import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.Arrays;
import java.util.List;

/**
 * T13 — Makine durumu ve bakım kayıtları (patron, salt okunur, exported=false):
 * makine çalışma sayaçları, bakım yaklaşma çubukları ve son 10 şifreli bakım/arıza kaydı.
 * Şifreli içerikler yalnız bellekte çözülür; diske yazılmaz.
 */
public final class PatronMakineActivity extends Activity {
    private static final int SON_KAYIT_LIMIT = 10;

    private PatronDepo depo;
    private SiraPatronIstemci istemci;
    private LinearLayout ust;
    private LinearLayout liste;
    private boolean yukleniyor;
    private PatronYanit.Hata sonHata;
    /** Yalnız bellekte; ekran kapanınca sıfırlanır. */
    private BakimModel model;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        depo = new PatronDepo(this);
        if (!depo.oturumVar()) {
            PatronEkran.giriseDon(this);
            return;
        }
        istemci = new SiraPatronIstemci(depo);
        LinearLayout body = PatronEkran.iskelet(this, -1);
        ust = new LinearLayout(this);
        ust.setOrientation(LinearLayout.VERTICAL);
        body.addView(ust);
        liste = new LinearLayout(this);
        liste.setOrientation(LinearLayout.VERTICAL);
        body.addView(liste, YaghaneUi.margins(this, -1, -2, 12));
        String alt = "Bakım ve arıza içerikleri bu telefonda fabrika parolasıyla çözülür; sunucu göremez.";
        body.addView(YaghaneUi.text(this, alt, 13, YaghaneUi.MUTED, false), YaghaneUi.margins(this, -1, -2, 12));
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
        super.onPause();
    }

    private void yenile() {
        if (yukleniyor) {
            return;
        }
        yukleniyor = true;
        ciz();
        SiraPatronIstemci.calistir(() -> {
            PatronYanit.Hata ilk = null;
            try {
                istemci.kokpit(null);
            } catch (PatronYanit.Hata h) {
                if (h.tur == PatronYanit.Tur.OTURUM_YOK) {
                    throw h;
                }
                ilk = h;
            }
            istemci.bakim();
            return ilk;
        }, (donen, atilan) -> {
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
        liste.removeAllViews();
        LinearLayout ustCubuk = YaghaneUi.row(this);
        TextView geri = PatronEkran.geriDugmesi(this, "‹ Geri", "Önceki ekrana dön", v -> finish());
        ustCubuk.addView(geri, new LinearLayout.LayoutParams(-2, -2));
        ustCubuk.addView(new View(this), new LinearLayout.LayoutParams(0, 1, 1));
        ustCubuk.addView(PatronEkran.yenileDugmesi(this, yukleniyor, "Makine durumunu yenile", v -> yenile()));
        ust.addView(ustCubuk, new LinearLayout.LayoutParams(-1, -2));
        KokpitModel k = PatronEkran.kayitliKokpit(depo);
        String fabrika = depo.fabrikaAd();
        String ustMetin = fabrika == null || fabrika.isEmpty() ? "Patron Kokpiti" : fabrika;
        PatronEkran.baslik(this, ust, ustMetin, "Makine durumu");
        PatronDepo.Onbellek ob = depo.bakimOnbellek();
        ust.addView(PatronEkran.guncellemeYazisi(this, ob == null ? 0 : ob.zaman, sonHata), YaghaneUi.margins(this, -1, -2, 4));
        if (sonHata != null && sonHata.tur != PatronYanit.Tur.CEVRIMDISI) {
            ust.addView(YaghaneUi.text(this, sonHata.getMessage(), 14, YaghaneUi.AMBER, true), YaghaneUi.margins(this, -1, -2, 8));
        }
        byte[] anahtar = k == null ? null : PatronEkran.veriAnahtari(depo, k);
        try {
            if (ob != null && k != null && anahtar != null) {
                model = BakimModel.kur(ob.json, anahtar, k.kisaAd);
            } else if (ob != null) {
                model = BakimModel.oku(ob.json);
            } else {
                model = null;
            }
            icerigiCiz(anahtar != null);
        } finally {
            if (anahtar != null) {
                Arrays.fill(anahtar, (byte) 0);
            }
        }
    }

    private void icerigiCiz(boolean anahtarVar) {
        if (model == null) {
            String bos = yukleniyor || sonHata == null ? "Makine durumu alınıyor…" : "Henüz kayıtlı bakım bilgisi yok.";
            liste.addView(PatronEkran.bilgiKarti(this, "Makine durumu", bos), YaghaneUi.margins(this, -1, -2, 8));
            return;
        }
        if (!model.bakimAcik) {
            String bilgi = "Makine ve bakım takibi bu fabrikada kapalı. Ofis panelinden (Ayarlar ve tarife) açılabilir.";
            liste.addView(PatronEkran.bilgiKarti(this, "Bakım takibi kapalı", bilgi), YaghaneUi.margins(this, -1, -2, 8));
            return;
        }
        if (!anahtarVar) {
            String pBilgi = "Bakım işleri, parça ve masraf tutarları için fabrika parolası gerekli. Girmek için dokunun.";
            liste.addView(YaghaneUi.navCard(this, "Fabrika parolası eksik", pBilgi, v -> PatronEkran.parolaEkrani(this)),
                    YaghaneUi.margins(this, -1, -2, 8));
        }
        liste.addView(ozetSatiri(), YaghaneUi.margins(this, -1, -2, 8));
        liste.addView(sayacKarti(), YaghaneUi.margins(this, -1, -2, 12));
        liste.addView(kayitlarKarti(), YaghaneUi.margins(this, -1, -2, 12));
    }

    private LinearLayout ozetSatiri() {
        LinearLayout r = YaghaneUi.row(this);
        int yak = model.yaklasanSayi();
        int yakRenk = yak > 0 ? YaghaneUi.CORAL : YaghaneUi.GREEN;
        r.addView(YaghaneUi.statBox(this, "Bakımı yaklaşan", yak + " makine", yakRenk), YaghaneUi.weight(this, 0));
        String hat = KokpitModel.sayiYaz(model.hatCalismaSaat, 0, 1) + " sa";
        r.addView(YaghaneUi.statBox(this, "Hat çalışma (sezon)", hat, YaghaneUi.TEXT), YaghaneUi.weight(this, 10));
        return r;
    }

    private LinearLayout sayacKarti() {
        LinearLayout kart = YaghaneUi.card(this);
        kart.addView(YaghaneUi.text(this, "MAKİNE SAYAÇLARI", 12, YaghaneUi.MUTED, true));
        if (model.makineler.isEmpty()) {
            kart.addView(YaghaneUi.text(this, "Henüz tanımlı makine yok.", 15, YaghaneUi.MUTED, false),
                    YaghaneUi.margins(this, -1, -2, 8));
            return kart;
        }
        for (int i = 0; i < model.makineler.size(); i++) {
            kart.addView(makineSatiri(model.makineler.get(i)), YaghaneUi.margins(this, -1, -2, 12));
        }
        return kart;
    }

    private LinearLayout makineSatiri(BakimModel.Makine m) {
        LinearLayout kutu = new LinearLayout(this);
        kutu.setOrientation(LinearLayout.VERTICAL);
        kutu.setMinimumHeight(YaghaneUi.dp(this, 48));
        int pv = YaghaneUi.dp(this, 4);
        kutu.setPadding(0, pv, 0, pv);
        LinearLayout ust = YaghaneUi.row(this);
        String bas = m.ad + (m.aktif ? "" : " (pasif)");
        ust.addView(YaghaneUi.text(this, bas, 16, YaghaneUi.TEXT, true), YaghaneUi.weight(this, 0));
        String saat = KokpitModel.sayiYaz(m.bakimdanBeri(), 0, 1) + " / " + KokpitModel.sayiYaz(m.periyotSaat, 0, 0) + " sa";
        ust.addView(YaghaneUi.text(this, saat, 14, YaghaneUi.MUTED, true));
        kutu.addView(ust);

        int renk = m.uyari ? YaghaneUi.CORAL : (m.sari() ? YaghaneUi.AMBER : YaghaneUi.GREEN);
        LinearLayout cubuk = new LinearLayout(this);
        cubuk.setOrientation(LinearLayout.HORIZONTAL);
        cubuk.setBackground(YaghaneUi.round(this, YaghaneUi.CARD_LIGHT, 0, 4));
        float oran = Math.max(0f, Math.min(100f, m.dolulukYuzde));
        if (oran > 0f) {
            View dolu = new View(this);
            dolu.setBackground(YaghaneUi.round(this, renk, 0, 4));
            cubuk.addView(dolu, new LinearLayout.LayoutParams(0, YaghaneUi.dp(this, 8), oran));
        }
        if (oran < 100f) {
            View bos = new View(this);
            cubuk.addView(bos, new LinearLayout.LayoutParams(0, YaghaneUi.dp(this, 8), 100f - oran));
        }
        kutu.addView(cubuk, YaghaneUi.margins(this, -1, YaghaneUi.dp(this, 8), 6));

        String alt = m.durumMetni() + " · Toplam " + KokpitModel.sayiYaz(m.guncelSaat, 0, 1) + " sa";
        int altRenk = m.uyari ? YaghaneUi.CORAL : (m.sari() ? YaghaneUi.AMBER : YaghaneUi.MUTED);
        kutu.addView(YaghaneUi.text(this, alt, 13, altRenk, m.uyari || m.sari()), YaghaneUi.margins(this, -1, -2, 4));
        return kutu;
    }

    private LinearLayout kayitlarKarti() {
        LinearLayout kart = YaghaneUi.card(this);
        kart.addView(YaghaneUi.text(this, "SON BAKIM VE ARIZA KAYITLARI", 12, YaghaneUi.MUTED, true));
        List<BakimModel.Kayit> son = model.sonKayitlar(SON_KAYIT_LIMIT);
        if (son.isEmpty()) {
            kart.addView(YaghaneUi.text(this, "Henüz bakım ya da arıza kaydı yok.", 15, YaghaneUi.MUTED, false),
                    YaghaneUi.margins(this, -1, -2, 8));
            return kart;
        }
        for (int i = 0; i < son.size(); i++) {
            kart.addView(kayitSatiri(son.get(i)), YaghaneUi.margins(this, -1, -2, 12));
        }
        return kart;
    }

    private LinearLayout kayitSatiri(BakimModel.Kayit k) {
        LinearLayout kutu = new LinearLayout(this);
        kutu.setOrientation(LinearLayout.VERTICAL);
        kutu.setMinimumHeight(YaghaneUi.dp(this, 48));
        int pv = YaghaneUi.dp(this, 4);
        kutu.setPadding(0, pv, 0, pv);
        LinearLayout bas = YaghaneUi.row(this);
        String ad = k.makineAd.isEmpty() ? "Makine" : k.makineAd;
        bas.addView(YaghaneUi.text(this, ad, 15, YaghaneUi.TEXT, true), YaghaneUi.weight(this, 0));
        int rozetRenk = BakimModel.TUR_ARIZA.equals(k.tur)
                ? YaghaneUi.CORAL
                : (BakimModel.TUR_PARCA.equals(k.tur) ? YaghaneUi.AMBER : YaghaneUi.GREEN);
        bas.addView(YaghaneUi.badge(this, BakimModel.turAdi(k.tur), rozetRenk));
        kutu.addView(bas);

        String tarih = k.zaman > 0 ? KokpitModel.tarih(k.zaman) + " " + KokpitModel.saat(k.zaman) : KokpitModel.YOK;
        String icerik = kayitMetni(k);
        kutu.addView(YaghaneUi.text(this, icerik, 14, k.cozulemedi ? YaghaneUi.MUTED : YaghaneUi.TEXT, false),
                YaghaneUi.margins(this, -1, -2, 4));
        String alt = tarih;
        if (k.durusDk > 0) {
            alt = alt + " · Duruş " + BakimModel.sureYazisi(k.durusDk);
        }
        if (!k.cozulemedi && k.tutarKurus > 0) {
            alt = alt + " · " + KokpitModel.tl(k.tutarKurus / 100.0);
        }
        if (k.iptal) {
            alt = alt + " · İPTAL";
        }
        kutu.addView(YaghaneUi.text(this, alt, 12, k.iptal ? YaghaneUi.CORAL : YaghaneUi.MUTED, k.iptal),
                YaghaneUi.margins(this, -1, -2, 2));
        return kutu;
    }

    private static String kayitMetni(BakimModel.Kayit k) {
        if (k.cozulemedi) {
            return "(bu telefondaki parolayla çözülemedi)";
        }
        StringBuilder b = new StringBuilder();
        b.append(k.yapilanIs == null || k.yapilanIs.isEmpty() ? KokpitModel.YOK : k.yapilanIs);
        if (k.degisenParca != null && !k.degisenParca.isEmpty()) {
            b.append(" · Parça: ").append(k.degisenParca);
        }
        if (k.ustaAdi != null && !k.ustaAdi.isEmpty()) {
            b.append(" · Usta: ").append(k.ustaAdi);
        }
        if (k.iptal && k.iptalSebep != null && !k.iptalSebep.isEmpty()) {
            b.append(" · İptal sebebi: ").append(k.iptalSebep);
        }
        return b.toString();
    }
}
