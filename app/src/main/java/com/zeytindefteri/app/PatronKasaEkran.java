package com.zeytindefteri.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.graphics.Typeface;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.List;
import java.util.Map;

/**
 * Kasa sekmesi ekranı (patron, T4b; salt okunur):
 * - kasa_acik=0 iken bilgi kartı; parola yoksa "fabrika parolasını girin" kartı (ağa gitmez).
 * - gün seçici (Bugün / Dün / Tarih), net kartı, gün sonu kapanışı ve fark rozeti (fark != 0 ise turuncu),
 *   ödeme şekli dağılımı, masraf kategorileri dağılımı, süzgeçli hareket listesi.
 * Çözülmüş tutar ve açıklamalar yalnız bellekte tutulur; ekran kapanınca bırakılır.
 */
final class PatronKasaEkran {

    private static final int GECMIS_GUN_LISTESI = 14;

    private final Activity a;
    private PatronDepo depo;
    private SiraPatronIstemci istemci;
    private LinearLayout ust;
    private LinearLayout icerikKap;
    private LinearLayout hareketKap;
    private TextView alt;
    private boolean yukleniyor;
    private PatronYanit.Hata sonHata;
    private String seciliGun;
    private String filtre = "hepsi";
    /** Yalnız bellekte; onPause sırasında temizlenir. */
    private KasaModel model;
    private Map<Long, String> ureticiAdlari;

    PatronKasaEkran(Activity activity) {
        this.a = activity;
    }

    void olustur(Bundle state) {
        depo = new PatronDepo(a);
        if (!depo.oturumVar()) {
            PatronEkran.giriseDon(a);
            return;
        }
        istemci = new SiraPatronIstemci(depo);
        LinearLayout body = PatronEkran.iskelet(a, YaghaneUi.TAB_KASA);
        ust = new LinearLayout(a);
        ust.setOrientation(LinearLayout.VERTICAL);
        body.addView(ust);
        icerikKap = new LinearLayout(a);
        icerikKap.setOrientation(LinearLayout.VERTICAL);
        body.addView(icerikKap, YaghaneUi.margins(a, -1, -2, 8));
        hareketKap = new LinearLayout(a);
        hareketKap.setOrientation(LinearLayout.VERTICAL);
        body.addView(hareketKap, YaghaneUi.margins(a, -1, -2, 12));
        String not = "Kayıtlar salt okunur; masraf ve gün sonu kapanışı ofisten yapılır. "
                + "Tutarlar bu telefonda fabrika parolasıyla çözülür; sunucu göremez.";
        alt = YaghaneUi.text(a, not, 13, YaghaneUi.MUTED, false);
        body.addView(alt, YaghaneUi.margins(a, -1, -2, 12));
    }

    void devamEt() {
        if (ust == null) {
            return;
        }
        ciz();
        yenile();
    }

    void duraklat() {
        model = null;
        ureticiAdlari = null;
    }

    private void yenile() {
        if (yukleniyor) {
            return;
        }
        yukleniyor = true;
        ciz();
        final String istenenGun = seciliGun;
        SiraPatronIstemci.calistir(() -> PatronKasaDestek.kasaArkaPlanda(depo, istemci, true, istenenGun),
                (donen, atilan) -> {
                    yukleniyor = false;
                    if (a.isFinishing()) {
                        return;
                    }
                    if (atilan != null && atilan.tur == PatronYanit.Tur.OTURUM_YOK) {
                        PatronEkran.giriseDon(a);
                        return;
                    }
                    sonHata = atilan != null ? atilan : donen;
                    ciz();
                });
    }

    private void ciz() {
        ust.removeAllViews();
        icerikKap.removeAllViews();
        hareketKap.removeAllViews();
        KokpitModel k = PatronEkran.kayitliKokpit(depo);
        String ustYazi = k == null ? depo.fabrikaAd() : YaghaneHomeActivity.gunBasligi(k.gun);
        PatronEkran.baslik(a, ust, ustYazi == null || ustYazi.isEmpty() ? "Patron Kokpiti" : ustYazi, "Kasa");
        PatronEkran.CariHal hal = PatronEkran.cariHali(depo, k);
        if (hal != PatronEkran.CariHal.HAZIR) {
            LinearLayout ustSatir = YaghaneUi.row(a);
            ustSatir.addView(new View(a), new LinearLayout.LayoutParams(0, 1, 1));
            ustSatir.addView(PatronEkran.yenileDugmesi(a, yukleniyor, "Kasayı yenile", v -> yenile()));
            ust.addView(ustSatir, YaghaneUi.margins(a, -1, -2, 6));
            model = null;
            ureticiAdlari = null;
            alt.setVisibility(View.GONE);
            if (hal == PatronEkran.CariHal.KOKPIT_YOK) {
                String bos = yukleniyor ? "Kokpit bilgisi alınıyor…" : "Henüz kayıtlı kokpit bilgisi yok.";
                ust.addView(PatronEkran.bilgiKarti(a, "Kasa", bos), YaghaneUi.margins(a, -1, -2, 14));
            } else if (hal == PatronEkran.CariHal.KASA_KAPALI) {
                ust.addView(PatronKasaDestek.kasaKapaliKarti(a), YaghaneUi.margins(a, -1, -2, 14));
            } else {
                ust.addView(PatronKasaDestek.kasaParolaKarti(a), YaghaneUi.margins(a, -1, -2, 14));
            }
            return;
        }
        String bugun = PatronKasaDestek.bugunKasaGunu(depo, k);
        String gun = KasaOnbellek.gecerliGun(seciliGun) && seciliGun.compareTo(bugun) <= 0 ? seciliGun : bugun;
        boolean bugunMu = gun.equals(bugun);
        ust.addView(gunSeciciKutu(bugun, gun), YaghaneUi.margins(a, -1, -2, 10));
        String durumNotu = bugunMu ? "Bugün · kasa günü " + k.gunBaslangic + "'te başladı"
                : KasaModel.kisaGunYazisi(gun) + " · geçmiş kasa günü";
        ust.addView(YaghaneUi.text(a, durumNotu, 13, YaghaneUi.MUTED, false), YaghaneUi.margins(a, -1, -2, 4));
        PatronDepo.KasaKayit ob = depo.kasaOnbellek(gun);
        LinearLayout durumSatir = YaghaneUi.row(a);
        durumSatir.addView(
                PatronEkran.guncellemeYazisi(a, ob == null ? 0L : ob.zaman, sonHata),
                new LinearLayout.LayoutParams(0, -2, 1)
        );
        durumSatir.addView(PatronEkran.yenileDugmesi(a, yukleniyor, "Kasayı yenile", v -> yenile()));
        ust.addView(durumSatir, YaghaneUi.margins(a, -1, -2, 4));
        if (sonHata != null && sonHata.tur != PatronYanit.Tur.CEVRIMDISI) {
            ust.addView(hataYazisi(sonHata), YaghaneUi.margins(a, -1, -2, 8));
        }
        model = PatronKasaDestek.kasaModeli(depo, k, gun);
        ureticiAdlari = PatronKasaDestek.ureticiAdlari(depo, k);
        if (model == null) {
            alt.setVisibility(View.GONE);
            String bos = yukleniyor || sonHata == null ? "Kasa bilgileri alınıyor…" : "Bu gün için kayıtlı kasa bilgisi yok.";
            ust.addView(PatronEkran.bilgiKarti(a, "Kasa", bos), YaghaneUi.margins(a, -1, -2, 14));
            return;
        }
        alt.setVisibility(View.VISIBLE);
        if (model.cozulemeyen > 0) {
            String m = model.cozulemeyen + " kayıt bu telefondaki fabrika parolasıyla okunamadı; "
                    + "toplamlar eksik olabilir. Parolayı yeniden girin.";
            TextView serit = PatronEkran.serit(a, m, YaghaneUi.AMBER, YaghaneUi.AMBER_DIM);
            serit.setMinHeight(YaghaneUi.dp(a, 48));
            serit.setOnClickListener(v -> PatronEkran.parolaEkrani(a));
            ust.addView(serit, YaghaneUi.margins(a, -1, -2, 10));
        }
        icerikKap.addView(netKarti(model, bugunMu), YaghaneUi.margins(a, -1, -2, 4));
        icerikKap.addView(kapanisKarti(model), YaghaneUi.margins(a, -1, -2, 12));
        icerikKap.addView(odemeDagilimKarti(model), YaghaneUi.margins(a, -1, -2, 12));
        icerikKap.addView(masrafKategoriKarti(model), YaghaneUi.margins(a, -1, -2, 12));
        hareketKartiniCiz();
    }

    private TextView hataYazisi(PatronYanit.Hata h) {
        String mesaj = h.tur == PatronYanit.Tur.GOC_GEREKLI
                ? "Kasa defteri sunucuda henüz güncellenmemiş; daha sonra yeniden deneyin."
                : h.getMessage();
        return YaghaneUi.text(a, mesaj, 14, YaghaneUi.AMBER, true);
    }

    private View gunSeciciKutu(String bugun, String gun) {
        String dun = KasaModel.gunKaydir(bugun, -1);
        int baslangic = 2;
        String ucuncuEtiket = "Tarih seç";
        if (gun.equals(bugun)) {
            baslangic = 0;
        } else if (gun.equals(dun)) {
            baslangic = 1;
        } else {
            ucuncuEtiket = KasaModel.kisaGunYazisi(gun);
        }
        String[] degerler = {"bugun", "dun", "tarih"};
        String[] etiketler = {"Bugün", "Dün", ucuncuEtiket};
        YaghaneUi.Chooser secici = YaghaneUi.chooser(a, degerler, etiketler, baslangic);
        secici.setOnChange(() -> {
            String sec = secici.value();
            if ("bugun".equals(sec)) {
                gunDegistir(null);
            } else if ("dun".equals(sec)) {
                gunDegistir(dun);
            } else {
                tarihListesiGoster(bugun);
            }
        });
        return secici.view;
    }

    private void gunDegistir(String yeniGun) {
        seciliGun = yeniGun;
        sonHata = null;
        ciz();
        yenile();
    }

    private void tarihListesiGoster(String bugun) {
        final List<String> gunler = KasaOnbellek.sonGunler(bugun, GECMIS_GUN_LISTESI);
        String[] etiketler = new String[gunler.size() + 1];
        for (int i = 0; i < gunler.size(); i++) {
            String g = gunler.get(i);
            if (i == 0) {
                etiketler[i] = "Bugün (" + KasaModel.kisaGunYazisi(g) + ")";
            } else if (i == 1) {
                etiketler[i] = "Dün (" + KasaModel.kisaGunYazisi(g) + ")";
            } else {
                etiketler[i] = YaghaneHomeActivity.gunBasligi(g);
            }
        }
        etiketler[gunler.size()] = "Başka tarih yaz…";
        new AlertDialog.Builder(a)
                .setTitle("Kasa günü seç")
                .setItems(etiketler, (dlg, which) -> {
                    if (which < gunler.size()) {
                        String secilen = gunler.get(which);
                        gunDegistir(secilen.equals(bugun) ? null : secilen);
                    } else {
                        ciz();
                        manuelTarihSor(bugun);
                    }
                })
                .setNegativeButton("Vazgeç", (d, w) -> ciz())
                .setOnCancelListener(d -> ciz())
                .show();
    }

    private void manuelTarihSor(String bugun) {
        LinearLayout form = YaghaneUi.form(a);
        EditText giris = YaghaneUi.field(a, "2026-12-05", false);
        giris.setText(seciliGun != null ? seciliGun : bugun);
        YaghaneUi.addField(form, "Tarih (YYYY-AA-GG)", giris);
        YaghaneUi.formDialog(a, "Tarih seç", form, "Göster", () -> {
            String ham = giris.getText() == null ? "" : giris.getText().toString().trim();
            if (!KasaOnbellek.gecerliGun(ham)) {
                return "Tarihi YYYY-AA-GG biçiminde yazın (örn. 2026-12-05).";
            }
            if (ham.compareTo(bugun) > 0) {
                return "Gelecekteki bir gün seçilemez.";
            }
            gunDegistir(ham.equals(bugun) ? null : ham);
            return null;
        });
    }

    // ------------------------------------------------------------------ kartlar

    private LinearLayout netKarti(KasaModel m, boolean bugunMu) {
        LinearLayout card = YaghaneUi.card(a);
        String baslik = bugunMu ? "BUGÜN NET" : KasaModel.kisaGunYazisi(m.gun).toUpperCase(YaghaneUi.TR) + " NET";
        card.addView(YaghaneUi.text(a, baslik, 12, YaghaneUi.MUTED, true));
        int netRenk = m.toplam.net < 0L ? YaghaneUi.ORANGE : YaghaneUi.GREEN;
        String netYazi = CariModel.tlYaz(m.toplam.net);
        card.addView(YaghaneUi.text(a, netYazi, 32, netRenk, true), YaghaneUi.margins(a, -1, -2, 6));
        LinearLayout cols = YaghaneUi.row(a);
        cols.addView(kutu("Giren", "+" + CariModel.tlYaz(m.toplam.giris.toplam), YaghaneUi.GREEN),
                YaghaneUi.weight(a, 0));
        cols.addView(kutu("Çıkan", "−" + CariModel.tlYaz(m.toplam.cikis.toplam), YaghaneUi.ORANGE),
                YaghaneUi.weight(a, 8));
        card.addView(cols, YaghaneUi.margins(a, -1, -2, 10));
        if (m.tahminiNakit != null) {
            String nakitAlt = "Tahmini kasadaki nakit: " + CariModel.tlYaz(m.tahminiNakit)
                    + " (devir " + CariModel.tutarYaz(m.devir.devir) + ")";
            card.addView(YaghaneUi.text(a, nakitAlt, 13, YaghaneUi.MUTED, false), YaghaneUi.margins(a, -1, -2, 8));
        } else if (m.devir != null && m.devir.cozulemedi) {
            String devirUyari = KasaModel.DEVIR_KAYNAK_ACILIS.equals(m.devir.kaynak)
                    ? "Dünden kalan para okunamadı; devir bilinmiyor."
                    : "Önceki kapanış okunamadı; devir bilinmiyor.";
            card.addView(YaghaneUi.text(a, devirUyari, 13, YaghaneUi.AMBER, false),
                    YaghaneUi.margins(a, -1, -2, 8));
        } else {
            card.addView(YaghaneUi.text(a, "Devir bilinmiyor (dünden kalan para girilmemiş).", 13, YaghaneUi.MUTED, false),
                    YaghaneUi.margins(a, -1, -2, 8));
        }
        card.setContentDescription(baslik + ": " + netYazi);
        return card;
    }

    private LinearLayout kutu(String etiket, String deger, int renk) {
        LinearLayout box = new LinearLayout(a);
        box.setOrientation(LinearLayout.VERTICAL);
        int p = YaghaneUi.dp(a, 10);
        box.setPadding(p, p, p, p);
        box.setBackground(YaghaneUi.round(a, YaghaneUi.BG, YaghaneUi.LINE, 12));
        box.addView(YaghaneUi.text(a, etiket, 12, YaghaneUi.MUTED, false));
        box.addView(YaghaneUi.text(a, deger, 18, renk, true), YaghaneUi.margins(a, -1, -2, 4));
        box.setContentDescription(etiket + ": " + deger);
        return box;
    }

    private LinearLayout kapanisKarti(KasaModel m) {
        LinearLayout card = YaghaneUi.card(a);
        LinearLayout ustSatir = YaghaneUi.row(a);
        ustSatir.addView(YaghaneUi.text(a, "GÜN SONU KAPANIŞI", 12, YaghaneUi.MUTED, true),
                new LinearLayout.LayoutParams(0, -2, 1));
        KasaModel.Kapanis kp = m.kapanis;
        if (kp != null) {
            ustSatir.addView(PatronKasaDestek.farkRozeti(a, kp));
        }
        card.addView(ustSatir);
        if (kp == null) {
            card.addView(YaghaneUi.text(a, "Bu gün henüz kapatılmadı.", 15, YaghaneUi.MUTED, false),
                    YaghaneUi.margins(a, -1, -2, 8));
            return card;
        }
        String kim = "Saat " + KasaModel.saatYaz(kp.zaman);
        if (kp.kullaniciAdi != null && !kp.kullaniciAdi.isEmpty()) {
            kim = kim + " · " + kp.kullaniciAdi;
        }
        if (kp.surum > 1L) {
            kim = kim + " (" + kp.surum + ". kez)";
        }
        card.addView(YaghaneUi.text(a, kim, 14, YaghaneUi.TEXT, false), YaghaneUi.margins(a, -1, -2, 6));
        if (kp.cozulemedi) {
            card.addView(YaghaneUi.text(a, "Kapanış rakamları bu parolayla okunamadı.", 14, YaghaneUi.AMBER, false),
                    YaghaneUi.margins(a, -1, -2, 6));
            return card;
        }
        LinearLayout cols = YaghaneUi.row(a);
        cols.addView(kutu("Beklenen nakit", CariModel.tlYaz(kp.beklenenKurus), YaghaneUi.TEXT),
                YaghaneUi.weight(a, 0));
        int sayRenk = kp.farkKurus != 0L ? YaghaneUi.ORANGE : YaghaneUi.GREEN;
        cols.addView(kutu("Sayılan nakit", CariModel.tlYaz(kp.sayilanKurus), sayRenk), YaghaneUi.weight(a, 8));
        card.addView(cols, YaghaneUi.margins(a, -1, -2, 8));
        String ek = "Kart " + CariModel.tlYaz(kp.kartKurus) + " · Havale " + CariModel.tlYaz(kp.havaleKurus);
        card.addView(YaghaneUi.text(a, ek, 13, YaghaneUi.MUTED, false), YaghaneUi.margins(a, -1, -2, 8));
        if (!kp.not.isEmpty()) {
            card.addView(YaghaneUi.text(a, "Not: " + kp.not, 14, YaghaneUi.TEXT, false),
                    YaghaneUi.margins(a, -1, -2, 6));
        }
        return card;
    }

    private LinearLayout odemeDagilimKarti(KasaModel m) {
        LinearLayout card = YaghaneUi.card(a);
        card.addView(YaghaneUi.text(a, "ÖDEME ŞEKLİNE GÖRE", 12, YaghaneUi.MUTED, true));
        for (String sekil : KasaModel.SEKILLER) {
            long giris = m.toplam.giris.tutar(sekil);
            long cikis = m.toplam.cikis.tutar(sekil);
            LinearLayout satir = YaghaneUi.row(a);
            satir.addView(YaghaneUi.text(a, KasaModel.sekilAdi(sekil), 15, YaghaneUi.TEXT, true),
                    new LinearLayout.LayoutParams(0, -2, 1));
            String yazi = "+" + CariModel.tutarYaz(giris);
            if (cikis > 0L) {
                yazi = yazi + " / −" + CariModel.tutarYaz(cikis);
            }
            satir.addView(YaghaneUi.text(a, yazi + " TL", 15, YaghaneUi.TEXT, false));
            card.addView(satir, YaghaneUi.margins(a, -1, -2, 8));
        }
        return card;
    }

    private LinearLayout masrafKategoriKarti(KasaModel m) {
        LinearLayout card = YaghaneUi.card(a);
        card.addView(YaghaneUi.text(a, "MASRAF KATEGORİLERİ", 12, YaghaneUi.MUTED, true));
        List<KasaModel.KategoriToplam> liste = KasaModel.kategoriListesi(m.toplam.kategoriler);
        if (liste.isEmpty()) {
            card.addView(YaghaneUi.text(a, "Bu gün masraf / çıkış kaydı yok.", 14, YaghaneUi.MUTED, false),
                    YaghaneUi.margins(a, -1, -2, 8));
            return card;
        }
        long cikisToplam = m.toplam.cikis.toplam;
        for (KasaModel.KategoriToplam kt : liste) {
            int oran = cikisToplam > 0L ? (int) Math.round((kt.kurus * 100.0) / cikisToplam) : 0;
            LinearLayout satir = YaghaneUi.row(a);
            satir.addView(YaghaneUi.text(a, kt.ad, 15, YaghaneUi.TEXT, true),
                    new LinearLayout.LayoutParams(0, -2, 1));
            String sag = CariModel.tlYaz(kt.kurus) + " · %" + oran;
            satir.addView(YaghaneUi.text(a, sag, 14, YaghaneUi.ORANGE, true));
            card.addView(satir, YaghaneUi.margins(a, -1, -2, 8));
        }
        return card;
    }

    private void hareketKartiniCiz() {
        hareketKap.removeAllViews();
        if (model == null) {
            return;
        }
        LinearLayout card = YaghaneUi.card(a);
        card.addView(YaghaneUi.text(a, "KASA HAREKETLERİ", 12, YaghaneUi.MUTED, true));
        String[] etiketler = new String[KasaModel.FILTRELER.length];
        int secili = 0;
        for (int i = 0; i < KasaModel.FILTRELER.length; i++) {
            etiketler[i] = KasaModel.filtreAdi(KasaModel.FILTRELER[i]);
            if (KasaModel.FILTRELER[i].equals(filtre)) {
                secili = i;
            }
        }
        YaghaneUi.Chooser suz = YaghaneUi.chooser(a, KasaModel.FILTRELER, etiketler, secili);
        suz.setOnChange(() -> {
            filtre = suz.value();
            hareketKartiniCiz();
        });
        card.addView(suz.view, YaghaneUi.margins(a, -1, -2, 10));
        List<KasaModel.Hareket> liste = KasaModel.yenidenEskiye(KasaModel.kasaSuz(model.hareketler, filtre));
        if (liste.isEmpty()) {
            card.addView(YaghaneUi.text(a, "Bu görünümde kasa hareketi yok.", 14, YaghaneUi.MUTED, false),
                    YaghaneUi.margins(a, -1, -2, 8));
            hareketKap.addView(card);
            return;
        }
        for (KasaModel.Hareket s : liste) {
            View cizgi = new View(a);
            cizgi.setBackgroundColor(YaghaneUi.LINE);
            card.addView(cizgi, YaghaneUi.margins(a, -1, Math.max(1, YaghaneUi.dp(a, 1)), 10));
            card.addView(hareketSatiri(s), YaghaneUi.margins(a, -1, -2, 10));
        }
        hareketKap.addView(card);
    }

    private LinearLayout hareketSatiri(KasaModel.Hareket s) {
        LinearLayout r = YaghaneUi.row(a);
        r.setMinimumHeight(YaghaneUi.dp(a, 48));
        int pv = YaghaneUi.dp(a, 4);
        r.setPadding(0, pv, 0, pv);
        LinearLayout sol = new LinearLayout(a);
        sol.setOrientation(LinearLayout.VERTICAL);
        KasaModel.SatirMetni m = KasaModel.satirMetni(s, ureticiAdlari);
        int anaRenk = s.iptal ? YaghaneUi.MUTED : YaghaneUi.TEXT;
        TextView baslik = YaghaneUi.text(a, m.ana, 15, anaRenk, !s.iptal);
        if (s.iptal) {
            baslik.setTypeface(Typeface.defaultFromStyle(Typeface.ITALIC));
        }
        sol.addView(baslik);
        StringBuilder altYazi = new StringBuilder(KasaModel.saatYaz(s.zaman));
        if (!s.cozulemedi) {
            altYazi.append(" · ").append(KasaModel.sekilAdi(s.sekil));
        }
        if (!m.alt.isEmpty()) {
            altYazi.append(" · ").append(m.alt);
        }
        sol.addView(YaghaneUi.text(a, altYazi.toString(), 13, YaghaneUi.MUTED, false), YaghaneUi.margins(a, -1, -2, 2));
        r.addView(sol, new LinearLayout.LayoutParams(0, -2, 1));
        String tutar = KasaModel.yonluTlYaz(s);
        int tutarRenk = tutarRengi(s);
        TextView tutarYazi = YaghaneUi.text(a, tutar, 15, tutarRenk, !s.iptal);
        tutarYazi.setGravity(Gravity.END);
        r.addView(tutarYazi);
        r.setContentDescription(m.ana + ", " + altYazi + ", " + tutar);
        return r;
    }

    private static int tutarRengi(KasaModel.Hareket s) {
        if (s.cozulemedi || s.iptal) {
            return YaghaneUi.MUTED;
        }
        return KasaModel.YON_GIRIS.equals(s.yon) ? YaghaneUi.GREEN : YaghaneUi.ORANGE;
    }
}
