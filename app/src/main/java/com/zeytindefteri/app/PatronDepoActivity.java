package com.zeytindefteri.app;

import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.List;
import java.util.Map;

/**
 * T5 — Yağ deposu, ambalaj ve pirina ekranı (Daha Fazla -> Yağ deposu; patron, salt okunur, exported=false).
 * Tank doluluklarını, emanet yağ özetini, 16 lt teneke / 5 lt bidon stoğunu ve günlük pirina tonlarını gösterir.
 * Önbellekte yalnız ham sunucu JSON'u tutulur; çözülmüş hiçbir veri diske yazılmaz.
 */
public final class PatronDepoActivity extends Activity {
    private static final int PIRINA_GUN_LIMIT = 14;

    private PatronDepo depo;
    private SiraPatronIstemci istemci;
    private LinearLayout ust;
    private LinearLayout liste;
    private boolean yukleniyor;
    private PatronYanit.Hata sonHata;
    private DepoModel model;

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
        String not = "Kayıtlar salt okunur; tank, ambalaj ve pirina girişleri ofis bilgisayarından yapılır.";
        body.addView(YaghaneUi.text(this, not, 13, YaghaneUi.MUTED, false), YaghaneUi.margins(this, -1, -2, 12));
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
        SiraPatronIstemci.calistir(() -> PatronStokDestek.stokArkaPlanda(depo, istemci, true), (donen, atilan) -> {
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
        ustCubuk.addView(PatronEkran.yenileDugmesi(this, yukleniyor, "Yağ deposunu yenile", v -> yenile()));
        ust.addView(ustCubuk, new LinearLayout.LayoutParams(-1, -2));
        KokpitModel k = PatronEkran.kayitliKokpit(depo);
        String fabrika = depo.fabrikaAd();
        String ustMetin = fabrika == null || fabrika.isEmpty() ? "Patron Kokpiti" : fabrika;
        PatronEkran.baslik(this, ust, ustMetin, "Yağ deposu");
        PatronDepo.StokKayit ob = depo.stokOnbellek();
        ust.addView(PatronEkran.guncellemeYazisi(this, ob == null ? 0L : ob.zaman, sonHata),
                YaghaneUi.margins(this, -1, -2, 4));
        if (sonHata != null && sonHata.tur != PatronYanit.Tur.CEVRIMDISI) {
            ust.addView(YaghaneUi.text(this, sonHata.getMessage(), 14, YaghaneUi.AMBER, true),
                    YaghaneUi.margins(this, -1, -2, 8));
        }
        if (k != null && !k.kasaAcik) {
            String kapali = "Kasa ve stok takibi bu fabrikada kapalı. Ofis panelinden (Ayarlar ve tarife) açılabilir.";
            liste.addView(PatronEkran.bilgiKarti(this, "Yağ deposu", kapali), YaghaneUi.margins(this, -1, -2, 8));
            return;
        }
        model = PatronStokDestek.depoModeli(depo, k);
        if (model == null) {
            String bos = yukleniyor || sonHata == null ? "Yağ deposu bilgileri alınıyor…" : "Henüz kayıtlı depo bilgisi yok.";
            liste.addView(PatronEkran.bilgiKarti(this, "Yağ deposu", bos), YaghaneUi.margins(this, -1, -2, 8));
            return;
        }
        liste.addView(ozetKutulari(), YaghaneUi.margins(this, -1, -2, 8));
        liste.addView(tanklarKarti(), YaghaneUi.margins(this, -1, -2, 12));
        liste.addView(emanetKarti(k), YaghaneUi.margins(this, -1, -2, 12));
        liste.addView(ambalajKarti(), YaghaneUi.margins(this, -1, -2, 12));
        liste.addView(pirinaKarti(), YaghaneUi.margins(this, -1, -2, 12));
    }

    private LinearLayout ozetKutulari() {
        LinearLayout r = YaghaneUi.row(this);
        r.addView(YaghaneUi.statBox(this, "Depodaki yağ", DepoModel.litreYaz(model.toplamDepoLt()), YaghaneUi.AMBER),
                YaghaneUi.weight(this, 0));
        r.addView(YaghaneUi.statBox(this, "Emanet toplamı", DepoModel.litreYaz(model.emanetToplamLt), YaghaneUi.GREEN),
                YaghaneUi.weight(this, 10));
        return r;
    }

    private LinearLayout tanklarKarti() {
        LinearLayout kart = YaghaneUi.card(this);
        kart.addView(YaghaneUi.text(this, "YAĞ TANKLARI", 12, YaghaneUi.MUTED, true));
        if (model.tanklar.isEmpty()) {
            kart.addView(YaghaneUi.text(this, "Henüz tanımlı yağ tankı yok.", 15, YaghaneUi.MUTED, false),
                    YaghaneUi.margins(this, -1, -2, 8));
            return kart;
        }
        for (int i = 0; i < model.tanklar.size(); i++) {
            DepoModel.Tank t = model.tanklar.get(i);
            kart.addView(PatronStokDestek.tankSatiri(this, t), YaghaneUi.margins(this, -1, -2, 10));
            String alt = "Kapasite " + DepoModel.litreYaz(t.kapasiteLt)
                    + (t.aktif ? "" : " · pasif")
                    + (t.uyari ? " · %90 üstü doluluk uyarısı" : "");
            int renk = t.uyari ? YaghaneUi.CORAL : YaghaneUi.MUTED;
            kart.addView(YaghaneUi.text(this, alt, 12, renk, t.uyari), YaghaneUi.margins(this, -1, -2, 3));
        }
        return kart;
    }

    private LinearLayout emanetKarti(KokpitModel k) {
        LinearLayout kart = YaghaneUi.card(this);
        kart.addView(YaghaneUi.text(this, "EMANETTEKİ YAĞLAR", 12, YaghaneUi.MUTED, true));
        if (model.emanetler.isEmpty()) {
            kart.addView(YaghaneUi.text(this, "Depoda bekleyen üretici emaneti yok.", 15, YaghaneUi.MUTED, false),
                    YaghaneUi.margins(this, -1, -2, 8));
            return kart;
        }
        String baslik = model.emanetler.size() + " üretici · toplam " + DepoModel.litreYaz(model.emanetToplamLt);
        kart.addView(YaghaneUi.text(this, baslik, 16, YaghaneUi.GREEN, true), YaghaneUi.margins(this, -1, -2, 6));
        Map<Long, String> adlar = PatronKasaDestek.ureticiAdlari(depo, k);
        int pv = YaghaneUi.dp(this, 6);
        for (int i = 0; i < model.emanetler.size(); i++) {
            DepoModel.EmanetSatir e = model.emanetler.get(i);
            LinearLayout satir = YaghaneUi.row(this);
            satir.setMinimumHeight(YaghaneUi.dp(this, 48));
            satir.setPadding(0, pv, 0, pv);
            String ad = adlar.get(e.ureticiId);
            String etiket = (ad != null && !ad.isEmpty()) ? ad : ("Üretici #" + e.ureticiId);
            satir.addView(YaghaneUi.text(this, etiket, 14, YaghaneUi.TEXT, false), YaghaneUi.weight(this, 0));
            satir.addView(YaghaneUi.text(this, DepoModel.litreYaz(e.bakiyeLt), 14, YaghaneUi.TEXT, true));
            kart.addView(satir, YaghaneUi.margins(this, -1, -2, 2));
        }
        return kart;
    }

    private LinearLayout ambalajKarti() {
        LinearLayout kart = YaghaneUi.card(this);
        kart.addView(YaghaneUi.text(this, "TENEKE VE BİDON STOĞU", 12, YaghaneUi.MUTED, true));
        kart.addView(ambalajSatiri(DepoModel.ambalajTuruAdi(DepoModel.AMB_TENEKE16), model.teneke16),
                YaghaneUi.margins(this, -1, -2, 8));
        kart.addView(ambalajSatiri(DepoModel.ambalajTuruAdi(DepoModel.AMB_BIDON5), model.bidon5),
                YaghaneUi.margins(this, -1, -2, 8));
        if (model.bidonYesil != null) {
            kart.addView(ambalajSatiri(DepoModel.ambalajTuruAdi(DepoModel.AMB_BIDON_YESIL), model.bidonYesil),
                    YaghaneUi.margins(this, -1, -2, 8));
        }
        if (model.digerAmbalaj.hareketVar()) {
            kart.addView(ambalajSatiri(DepoModel.ambalajTuruAdi(DepoModel.AMB_DIGER), model.digerAmbalaj),
                    YaghaneUi.margins(this, -1, -2, 8));
        }
        return kart;
    }

    private LinearLayout ambalajSatiri(String etiket, DepoModel.AmbalajDurum d) {
        LinearLayout kutu = new LinearLayout(this);
        kutu.setOrientation(LinearLayout.VERTICAL);
        kutu.setMinimumHeight(YaghaneUi.dp(this, 48));
        int pv = YaghaneUi.dp(this, 4);
        kutu.setPadding(0, pv, 0, pv);
        LinearLayout ust = YaghaneUi.row(this);
        ust.addView(YaghaneUi.text(this, etiket, 15, YaghaneUi.TEXT, true), YaghaneUi.weight(this, 0));
        int renk = d.uyari ? YaghaneUi.CORAL : YaghaneUi.GREEN;
        String adet = d.mevcut + " adet" + (d.uyari ? " · azaldı" : "");
        ust.addView(YaghaneUi.badge(this, adet, renk));
        kutu.addView(ust);
        String alt = "Giren " + d.giris + " · Çıkan " + d.cikis
                + (d.esik != null ? " · Eşik " + d.esik + " adet" : "");
        kutu.addView(YaghaneUi.text(this, alt, 12, YaghaneUi.MUTED, false), YaghaneUi.margins(this, -1, -2, 3));
        return kutu;
    }

    private LinearLayout pirinaKarti() {
        LinearLayout kart = YaghaneUi.card(this);
        kart.addView(YaghaneUi.text(this, "GÜNLÜK PİRİNA", 12, YaghaneUi.MUTED, true));
        String ustOzet = "Bugün " + DepoModel.tonYaz(model.pirinaBugunTon)
                + " · Toplam " + DepoModel.tonYaz(model.pirinaToplamTon);
        kart.addView(YaghaneUi.text(this, ustOzet, 16, YaghaneUi.TEXT, true), YaghaneUi.margins(this, -1, -2, 6));
        List<DepoModel.PirinaGun> gunler = model.pirinaGunler;
        if (gunler.isEmpty()) {
            kart.addView(YaghaneUi.text(this, "Henüz pirina kaydı girilmedi.", 14, YaghaneUi.MUTED, false),
                    YaghaneUi.margins(this, -1, -2, 6));
            return kart;
        }
        int limit = Math.min(PIRINA_GUN_LIMIT, gunler.size());
        int pv = YaghaneUi.dp(this, 6);
        for (int i = 0; i < limit; i++) {
            DepoModel.PirinaGun g = gunler.get(i);
            LinearLayout satir = YaghaneUi.row(this);
            satir.setMinimumHeight(YaghaneUi.dp(this, 48));
            satir.setPadding(0, pv, 0, pv);
            satir.addView(YaghaneUi.text(this, g.gun, 14, YaghaneUi.MUTED, false), YaghaneUi.weight(this, 0));
            satir.addView(YaghaneUi.text(this, DepoModel.tonYaz(g.ton), 14, YaghaneUi.TEXT, true));
            kart.addView(satir, YaghaneUi.margins(this, -1, -2, 2));
        }
        return kart;
    }
}
