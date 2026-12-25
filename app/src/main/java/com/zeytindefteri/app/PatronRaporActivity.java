package com.zeytindefteri.app;

import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.Arrays;
import java.util.List;

/**
 * T9 + YD42 — Patron dönem raporları ekranı (Daha Fazla -> Raporlar; salt okunur, exported=false).
 * Dönemler: Bugün, Dün, Son 7 gün, Bu ay, Geçen ay, Son 30 gün, Sezon. İşletme, para/cari, stok/pirina ve
 * varsa personel özetlerini saf Java RaporModel ile (web #rapor ile birebir aynı hesapla) gösterir.
 * Şifreli kayıtlar yalnız bellekte çözülür; önbellekte yalnız ham sunucu JSON'u tutulur.
 */
public final class PatronRaporActivity extends Activity {

    private static final int GUN_LISTE_LIMIT = 31;

    private PatronDepo depo;
    private SiraPatronIstemci istemci;
    private LinearLayout ust;
    private LinearLayout icerik;
    private String seciliDonem = RaporModel.DONEM_GUN;
    private boolean yukleniyor;
    private int istekNo;
    private PatronYanit.Hata sonHata;
    private RaporModel model;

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
        TextView geri = PatronEkran.geriDugmesi(this, "‹ Geri", "Önceki ekrana dön", v -> finish());
        body.addView(geri, new LinearLayout.LayoutParams(-2, -2));
        ust = new LinearLayout(this);
        ust.setOrientation(LinearLayout.VERTICAL);
        body.addView(ust);
        icerik = new LinearLayout(this);
        icerik.setOrientation(LinearLayout.VERTICAL);
        body.addView(icerik, YaghaneUi.margins(this, -1, -2, 10));
        String not = "Raporlar salt okunur; şifreli tutarlar bu telefonda fabrika parolasıyla çözülür, sunucu göremez.";
        body.addView(YaghaneUi.text(this, not, 13, YaghaneUi.MUTED, false), YaghaneUi.margins(this, -1, -2, 12));
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (ust == null) {
            return;
        }
        ciz();
        yenile(seciliDonem);
    }

    @Override
    protected void onPause() {
        model = null;
        super.onPause();
    }

    private void donemSec(String donem) {
        String yeni = RaporModel.donemNormalize(donem);
        if (yeni.equals(seciliDonem) && yukleniyor) {
            return;
        }
        seciliDonem = yeni;
        sonHata = null;
        ciz();
        yenile(seciliDonem);
    }

    private void yenile(final String istenenDonem) {
        final int no = ++istekNo;
        yukleniyor = true;
        ciz();
        SiraPatronIstemci.calistir(() -> arkaPlandaYenile(istenenDonem), (donen, atilan) -> {
            if (no != istekNo) {
                return;
            }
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

    private PatronYanit.Hata arkaPlandaYenile(String istenenDonem) throws PatronYanit.Hata {
        PatronYanit.Hata ilk = null;
        try {
            istemci.kokpit(null);
        } catch (PatronYanit.Hata h) {
            if (h.tur == PatronYanit.Tur.OTURUM_YOK) {
                throw h;
            }
            ilk = h;
        }
        KokpitModel k = PatronEkran.kayitliKokpit(depo);
        String bugunTahmin = k != null && RaporModel.gecerliGun(k.gun) ? k.gun : null;
        boolean parolaHazir = PatronEkran.cariHali(depo, k) == PatronEkran.CariHal.HAZIR;
        try {
            istemci.raporYenile(istenenDonem, bugunTahmin, parolaHazir);
        } catch (PatronYanit.Hata h) {
            if (h.tur == PatronYanit.Tur.OTURUM_YOK) {
                throw h;
            }
            return h;
        }
        return ilk;
    }

    private RaporModel modeliKur(KokpitModel k) {
        PatronDepo.RaporKayit ob = uyumluOnbellek(k);
        if (ob == null) {
            return null;
        }
        String yagBirimiYedek = k == null ? "litre" : k.yagBirimi;
        String gunBaslangicYedek = k == null ? RaporModel.VARSAYILAN_GUN_BASLANGIC : k.gunBaslangic;
        boolean kasaAcik = RaporModel.raporAyarAcikMi(ob.rapor, "kasa_acik") || (k != null && k.kasaAcik);
        boolean stokAcik = RaporModel.raporAyarAcikMi(ob.rapor, "stok_acik");
        boolean parolaHazir = kasaAcik && PatronEkran.cariHali(depo, k) == PatronEkran.CariHal.HAZIR;

        PatronDepo.CariKayit cariOb = parolaHazir ? depo.cariOnbellek() : null;
        String cariJson = cariOb == null ? null : cariOb.cari;
        byte[] anahtar = parolaHazir ? PatronEkran.veriAnahtari(depo, k) : null;
        String kisaAd = k == null ? depo.kisaAd() : k.kisaAd;
        try {
            return RaporModel.kur(
                    seciliDonem,
                    ob.rapor,
                    ob.kasa,
                    cariJson,
                    ob.depo,
                    ob.pirina,
                    null,
                    yagBirimiYedek,
                    gunBaslangicYedek,
                    parolaHazir && anahtar != null,
                    stokAcik,
                    false,
                    anahtar,
                    kisaAd
            );
        } catch (RuntimeException | LinkageError e) {
            return null;
        } finally {
            if (anahtar != null) {
                Arrays.fill(anahtar, (byte) 0);
            }
        }
    }

    private PatronDepo.RaporKayit uyumluOnbellek(KokpitModel k) {
        PatronDepo.RaporKayit ob = depo.raporOnbellek(seciliDonem);
        if (ob == null) {
            return null;
        }
        String beklenenBugun = k != null && RaporModel.gecerliGun(k.gun) ? k.gun : null;
        if (!RaporModel.onbellekUyarMi(seciliDonem, ob.rapor, beklenenBugun)) {
            return null;
        }
        return ob;
    }

    private void ciz() {
        ust.removeAllViews();
        icerik.removeAllViews();
        KokpitModel k = PatronEkran.kayitliKokpit(depo);
        String fabrika = depo.fabrikaAd();
        String ustMetin = fabrika == null || fabrika.isEmpty() ? "Patron Kokpiti" : fabrika;
        PatronEkran.baslik(this, ust, ustMetin, "Raporlar");
        PatronDepo.RaporKayit ob = uyumluOnbellek(k);
        LinearLayout durumSatir = YaghaneUi.row(this);
        durumSatir.addView(
                PatronEkran.guncellemeYazisi(this, ob == null ? 0L : ob.zaman, sonHata),
                YaghaneUi.weight(this, 0)
        );
        TextView yenileDugme = PatronEkran.yenileDugmesi(this, yukleniyor, "Raporu yenile", v -> yenile(seciliDonem));
        durumSatir.addView(yenileDugme);
        ust.addView(durumSatir, YaghaneUi.margins(this, -1, -2, 4));
        if (sonHata != null && sonHata.tur != PatronYanit.Tur.CEVRIMDISI) {
            ust.addView(
                    YaghaneUi.text(this, sonHata.getMessage(), 14, YaghaneUi.AMBER, true),
                    YaghaneUi.margins(this, -1, -2, 6)
            );
        }
        ust.addView(donemSecici(), YaghaneUi.margins(this, -1, -2, 10));

        model = modeliKur(k);
        if (model == null) {
            String bos = yukleniyor || sonHata == null
                    ? "Rapor hazırlanıyor…"
                    : "Bu dönem için kayıtlı rapor alınamadı.";
            icerik.addView(PatronEkran.bilgiKarti(this, "Raporlar", bos), YaghaneUi.margins(this, -1, -2, 6));
            return;
        }

        String aralik = model.bas.equals(model.son)
                ? RaporModel.tarihTamYaz(model.bas)
                : RaporModel.tarihTamYaz(model.bas) + " – " + RaporModel.tarihTamYaz(model.son);
        String donemYazi = RaporModel.donemEtiketi(model.donem);
        String bilgi = donemYazi + " · " + aralik + " · Gün başı " + model.gunBaslangic;
        icerik.addView(YaghaneUi.text(this, bilgi, 13, YaghaneUi.MUTED, false));

        if (model.bos) {
            icerik.addView(
                    PatronEkran.bilgiKarti(this, donemYazi, "Bu dönemde kayıt bulunmuyor."),
                    YaghaneUi.margins(this, -1, -2, 8)
            );
            return;
        }

        icerik.addView(isletmeKutulari(), YaghaneUi.margins(this, -1, -2, 10));
        icerik.addView(isletmeDetayKarti(), YaghaneUi.margins(this, -1, -2, 10));

        if (model.kasaAcik) {
            if (model.para == null) {
                icerik.addView(parolaUyariKarti(), YaghaneUi.margins(this, -1, -2, 10));
            } else {
                icerik.addView(paraKarti(model.para), YaghaneUi.margins(this, -1, -2, 10));
            }
        }
        if (model.stok != null) {
            icerik.addView(stokKarti(model.stok), YaghaneUi.margins(this, -1, -2, 10));
        }
        if (model.personel != null) {
            icerik.addView(personelKarti(model.personel), YaghaneUi.margins(this, -1, -2, 10));
        }
        icerik.addView(gunlukKart(), YaghaneUi.margins(this, -1, -2, 10));
    }

    private View donemSecici() {
        String[] etiketler = new String[RaporModel.DONEMLER.length];
        int secili = 0;
        for (int i = 0; i < RaporModel.DONEMLER.length; i++) {
            String id = RaporModel.DONEMLER[i];
            etiketler[i] = RaporModel.donemEtiketi(id);
            if (id.equals(seciliDonem)) {
                secili = i;
            }
        }
        YaghaneUi.Chooser secici = YaghaneUi.chooser(this, RaporModel.DONEMLER, etiketler, secili);
        secici.setOnChange(() -> donemSec(secici.value()));
        // Ekran her seçimde yeniden çizilir; sağdaki seçili düğme (Sezon) görünür kalsın.
        final int seciliSira = secili;
        secici.view.post(() -> {
            LinearLayout satir = (LinearLayout) secici.view.getChildAt(0);
            View dugme = satir.getChildAt(seciliSira);
            secici.view.scrollTo(Math.max(0, dugme.getLeft() - YaghaneUi.dp(this, 16)), 0);
        });
        return secici.view;
    }

    private LinearLayout isletmeKutulari() {
        LinearLayout kutu = new LinearLayout(this);
        kutu.setOrientation(LinearLayout.VERTICAL);
        RaporModel.IsletmeOzet iz = model.isletme;

        LinearLayout ustSatir = YaghaneUi.row(this);
        ustSatir.addView(
                YaghaneUi.statBox(this, "İşlenen zeytin", RaporModel.kgYaz(iz.islenenKg), YaghaneUi.TEXT),
                YaghaneUi.weight(this, 0)
        );
        ustSatir.addView(
                YaghaneUi.statBox(this, "Çıkan yağ", RaporModel.yagYaz(iz.yag, model.yagBirimi), YaghaneUi.AMBER),
                YaghaneUi.weight(this, 10)
        );
        kutu.addView(ustSatir);

        LinearLayout altSatir = YaghaneUi.row(this);
        String randMetin = iz.ortalamaRandiman == null
                ? "–"
                : RaporModel.randimanYaz(iz.ortalamaRandiman, null);
        altSatir.addView(
                YaghaneUi.statBox(this, "Ort. randıman", randMetin, YaghaneUi.GREEN),
                YaghaneUi.weight(this, 0)
        );
        altSatir.addView(
                YaghaneUi.statBox(this, "Ort. bekleme", RaporModel.beklemeYaz(iz.ortalamaBeklemeDk), YaghaneUi.TEXT),
                YaghaneUi.weight(this, 10)
        );
        kutu.addView(altSatir, YaghaneUi.margins(this, -1, -2, 10));
        return kutu;
    }

    private LinearLayout isletmeDetayKarti() {
        LinearLayout kart = YaghaneUi.card(this);
        RaporModel.IsletmeOzet iz = model.isletme;
        kart.addView(YaghaneUi.text(this, "İŞLETME ÖZETİ", 12, YaghaneUi.MUTED, true));
        satirEkle(kart, "Müşteri sayısı", iz.musteriSayisi + " (" + iz.islenenSayisi + " işlendi)", YaghaneUi.TEXT);
        if (iz.gelenKg > 0.0) {
            satirEkle(kart, "Gelen zeytin", RaporModel.kgYaz(iz.gelenKg), YaghaneUi.TEXT);
        }
        if (iz.ortalamaRandiman != null) {
            satirEkle(kart, "Randıman birimi", RaporModel.randimanBirimi(model.yagBirimi), YaghaneUi.MUTED);
        }
        if (iz.yagsizSayisi > 0) {
            satirEkle(kart, "Randıman notu", "yağı yazılmamış " + iz.yagsizSayisi + " kayıt", YaghaneUi.MUTED);
        }
        if (iz.iptalSayisi > 0) {
            satirEkle(kart, "İptal", String.valueOf(iz.iptalSayisi), YaghaneUi.MUTED);
        }
        return kart;
    }

    private LinearLayout parolaUyariKarti() {
        String alt = "Tahsilat, veresiye ve masraf özetleri bu telefonda fabrika parolasıyla çözülür. "
                + "Parolayı girmek için dokunun.";
        return YaghaneUi.navCard(this, "Para özeti için fabrika parolasını girin", alt,
                v -> PatronEkran.parolaEkrani(this));
    }

    private LinearLayout paraKarti(RaporModel.ParaOzet p) {
        LinearLayout kart = YaghaneUi.card(this);
        kart.addView(YaghaneUi.text(this, "PARA VE CARİ ÖZETİ", 12, YaghaneUi.MUTED, true));
        satirEkle(kart, "Net tahsilat", RaporModel.tlYaz(p.tahsilatNet), YaghaneUi.GREEN);
        String sekiller = "Nakit " + RaporModel.tlYaz(p.tahsilatNakit)
                + " · Kart " + RaporModel.tlYaz(p.tahsilatKart)
                + " · Havale " + RaporModel.tlYaz(p.tahsilatHavale);
        kart.addView(YaghaneUi.text(this, sekiller, 12, YaghaneUi.MUTED, false), YaghaneUi.margins(this, -1, -2, 3));
        int veresiyeRenk = p.veresiyeDegisimi > 0L ? YaghaneUi.ORANGE : YaghaneUi.GREEN;
        satirEkle(kart, "Veresiye değişimi", RaporModel.isaretliTlYaz(p.veresiyeDegisimi), veresiyeRenk);
        String veresiyeDetay = "Hesap " + RaporModel.tlYaz(p.toplamHesap)
                + " · Peşin " + RaporModel.tlYaz(p.pesinAlinan)
                + " · Veresiye " + RaporModel.tlYaz(p.veresiyeYazilan)
                + " · Eski borç " + RaporModel.tlYaz(p.eskiBorctanToplanan);
        kart.addView(YaghaneUi.text(this, veresiyeDetay, 12, YaghaneUi.MUTED, false), YaghaneUi.margins(this, -1, -2, 3));
        satirEkle(kart, "Toplam masraf", RaporModel.tlYaz(p.masrafToplam), YaghaneUi.CORAL);
        int netRenk = p.netKurus < 0L ? YaghaneUi.CORAL : YaghaneUi.GREEN;
        satirEkle(kart, "Kasa net", RaporModel.isaretliTlYaz(p.netKurus), netRenk);

        if (!p.masrafDagilimi.isEmpty()) {
            kart.addView(
                    YaghaneUi.text(this, "MASRAF DAĞILIMI", 11, YaghaneUi.MUTED, true),
                    YaghaneUi.margins(this, -1, -2, 10)
            );
            for (int i = 0; i < p.masrafDagilimi.size(); i++) {
                RaporModel.MasrafKalem m = p.masrafDagilimi.get(i);
                String deger = RaporModel.tlYaz(m.kurus) + " (%" + RaporModel.sayiYaz(m.yuzde, 1, 0) + ")";
                satirEkle(kart, m.ad, deger, YaghaneUi.TEXT);
            }
        }
        if (p.kasaCozulemeyen > 0 || p.cariCozulemeyen > 0) {
            String uyari = "Çözülemeyen kayıtlar toplama alınmadı (kasa: " + p.kasaCozulemeyen
                    + ", cari: " + p.cariCozulemeyen + ").";
            kart.addView(YaghaneUi.text(this, uyari, 12, YaghaneUi.AMBER, false), YaghaneUi.margins(this, -1, -2, 8));
        }
        return kart;
    }

    private LinearLayout stokKarti(RaporModel.StokOzet s) {
        LinearLayout kart = YaghaneUi.card(this);
        kart.addView(YaghaneUi.text(this, "STOK VE PİRİNA", 12, YaghaneUi.MUTED, true));
        satirEkle(kart, "Tank girişi", "+" + RaporModel.ltYaz(s.tankGirisLt), YaghaneUi.GREEN);
        satirEkle(kart, "Alınan hak yağı", RaporModel.ltYaz(s.hakYagGirisLt), YaghaneUi.AMBER);
        satirEkle(kart, "Tank çıkışı", "−" + RaporModel.ltYaz(s.tankCikisLt), YaghaneUi.CORAL);
        String netMetin = (s.tankNetLt > 0.0 ? "+" : "") + RaporModel.ltYaz(s.tankNetLt);
        satirEkle(kart, "Tank net hareket", netMetin, YaghaneUi.TEXT);
        for (int i = 0; i < s.tankTurleri.size(); i++) {
            RaporModel.TankTurOzet t = s.tankTurleri.get(i);
            String oz = "+" + RaporModel.ltYaz(t.girisLt) + " / −" + RaporModel.ltYaz(t.cikisLt);
            satirEkle(kart, "  " + t.ad, oz, YaghaneUi.MUTED);
        }
        String pirinaMetin = RaporModel.tonYaz(s.pirinaTon) + " (" + s.pirinaGunSayisi + " gün)";
        satirEkle(kart, "Pirina", pirinaMetin, YaghaneUi.AMBER);
        return kart;
    }

    private LinearLayout personelKarti(RaporModel.PersonelOzet per) {
        LinearLayout kart = YaghaneUi.card(this);
        kart.addView(YaghaneUi.text(this, "PERSONEL YEVMİYE", 12, YaghaneUi.MUTED, true));
        satirEkle(kart, "Yevmiye toplamı", RaporModel.tlYaz(per.yevmiyeToplam), YaghaneUi.TEXT);
        satirEkle(kart, "Ödeme sayısı", String.valueOf(per.odemeSayisi), YaghaneUi.MUTED);
        return kart;
    }

    private LinearLayout gunlukKart() {
        LinearLayout kart = YaghaneUi.card(this);
        kart.addView(YaghaneUi.text(this, "GÜNLÜK DAĞILIM", 12, YaghaneUi.MUTED, true));
        List<RaporModel.GunSatir> gunler = model.isletme.gunler;
        if (gunler.isEmpty()) {
            kart.addView(
                    YaghaneUi.text(this, "Bu dönemde günlük sıkım kaydı yok.", 14, YaghaneUi.MUTED, false),
                    YaghaneUi.margins(this, -1, -2, 6)
            );
            return kart;
        }
        int limit = Math.min(GUN_LISTE_LIMIT, gunler.size());
        for (int i = 0; i < limit; i++) {
            RaporModel.GunSatir g = gunler.get(i);
            String sol = RaporModel.tarihTamYaz(g.gun) + (g.ozet ? "*" : "");
            String sag = RaporModel.kgYaz(g.islenenKg)
                    + " · " + RaporModel.yagYaz(g.yag, model.yagBirimi)
                    + (g.randiman != null ? " · " + RaporModel.randimanYaz(g.randiman, null) : "");
            satirEkle(kart, sol, sag, YaghaneUi.TEXT);
        }
        if (gunler.size() > limit) {
            String ek = "Dönemin son " + limit + " günü gösteriliyor (toplam " + gunler.size() + " gün).";
            kart.addView(YaghaneUi.text(this, ek, 12, YaghaneUi.MUTED, false), YaghaneUi.margins(this, -1, -2, 6));
        }
        if (model.isletme.eskiOzetVar) {
            String ozetNot = "* 90 günden eski günler yalnız özet toplamlarını içerir.";
            kart.addView(YaghaneUi.text(this, ozetNot, 12, YaghaneUi.MUTED, false), YaghaneUi.margins(this, -1, -2, 4));
        }
        return kart;
    }

    private void satirEkle(LinearLayout kart, String etiket, String deger, int degerRenk) {
        LinearLayout satir = YaghaneUi.row(this);
        satir.setMinimumHeight(YaghaneUi.dp(this, 48));
        int pv = YaghaneUi.dp(this, 4);
        satir.setPadding(0, pv, 0, pv);
        satir.addView(YaghaneUi.text(this, etiket, 14, YaghaneUi.MUTED, false), YaghaneUi.weight(this, 0));
        satir.addView(YaghaneUi.text(this, deger, 14, degerRenk, true));
        kart.addView(satir, YaghaneUi.margins(this, -1, -2, 2));
    }
}
