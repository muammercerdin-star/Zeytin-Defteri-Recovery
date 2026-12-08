package com.zeytindefteri.app;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.text.SimpleDateFormat;
import java.util.Arrays;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

/**
 * Patron Kokpiti (Faz 2, salt okunur): yağhane rolünün açılış ekranı. Veri sira.zeytindefteri.tr'deki
 * /api/yaghane/kokpit'ten gelir; ekran açıkken 30 sn'de bir yenilenir, ağ yoksa son kayıtlı cevap gösterilir.
 * İsimler fabrika parolasıyla telefonda çözülür (anahtar yoksa "Kod …"). Bu ekran veri yazmaz.
 */
public final class YaghaneHomeActivity extends Activity {
    static final long YENILEME_MS = 30_000L;
    /** T3b: kokpit 30 sn'de bir yenilenir; cari (Veresiye alacak kartı) en çok 2 dakikada bir. */
    static final long CARI_YENILEME_MS = 120_000L;

    private PatronDepo depo;
    private SiraPatronIstemci istemci;
    private LinearLayout body;
    private final Handler zamanlayici = new Handler(Looper.getMainLooper());
    private final Runnable periyodik = this::zamanliYenile;
    private boolean acik;
    private boolean yukleniyor;
    private boolean cariYukleniyor;
    private boolean kasaYukleniyor;
    private boolean stokYukleniyor;
    private boolean bakimYukleniyor;
    /** Çözülmüş cari yalnız bellekte; önbellek zamanı değişmedikçe yeniden çözülmez (30 sn'lik çizimde). */
    private CariModel cariModel;
    private long cariModelZaman = -1;
    private PatronYanit.Hata sonHata;

    /**
     * Uygulama açılışında (ProducerFeedActivity) yağhane rolü bu ekrana yönlendirilir.
     *
     * @return yönlendirildiyse true (çağıran ekran kapanmalı)
     */
    public static boolean redirect(Activity from, boolean explicitTarget) {
        if (!new SessionManager(from).hasSession()) {
            return false;
        }
        String role = RoleActivity.role(from);
        String view = RoleActivity.lastView(from);
        if (!UserRole.opensMill(role, view, explicitTarget)) {
            return false;
        }
        from.startActivity(new Intent(from, YaghaneHomeActivity.class));
        return true;
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (!new SessionManager(this).hasSession()) {
            startActivity(new Intent(this, WelcomeActivity.class));
            finish();
            return;
        }
        RoleActivity.setLastView(this, UserRole.VIEW_MILL);
        depo = new PatronDepo(this);
        istemci = new SiraPatronIstemci(depo);
        body = PatronEkran.iskelet(this, YaghaneUi.TAB_HOME);
        // Faz 3: kokpit açılışında bildirim kaydı (açıksa ve izin varsa; en çok 10 dakikada bir, hata sessiz).
        PatronBildirimKayit.kaydet(this, false, null);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (depo == null) {
            return;
        }
        if (!depo.oturumVar()) {
            PatronEkran.giriseDon(this);
            return;
        }
        if (depo.sir() == null && !depo.parolaAtlandi()) {
            PatronEkran.parolaEkrani(this);
            finish();
            return;
        }
        acik = true;
        ciz();
        yenile();
    }

    @Override
    protected void onPause() {
        acik = false;
        cariModel = null;
        cariModelZaman = -1;
        zamanlayici.removeCallbacks(periyodik);
        super.onPause();
    }

    private void zamanliYenile() {
        if (acik) {
            yenile();
        }
    }

    /** Kokpiti sunucudan çeker; sonuç gelince çizer ve 30 sn sonrasını kurar. */
    private void yenile() {
        zamanlayici.removeCallbacks(periyodik);
        if (yukleniyor) {
            return;
        }
        yukleniyor = true;
        SiraPatronIstemci.calistir(() -> istemci.kokpit(null), (json, hata) -> {
            yukleniyor = false;
            if (isFinishing()) {
                return;
            }
            if (hata != null && hata.tur == PatronYanit.Tur.OTURUM_YOK) {
                PatronEkran.giriseDon(this);
                return;
            }
            sonHata = hata;
            if (hata == null) {
                kayitDenetle(json);
                cariGerekirseYenile();
                kasaGerekirseYenile();
                stokGerekirseYenile();
                bakimGerekirseYenile();
            }
            ciz();
            if (acik) {
                zamanlayici.postDelayed(periyodik, YENILEME_MS);
            }
        });
    }

    /**
     * T3b: kasa açık ve parola doğruysa, cari önbelleği 2 dakikadan eskiyse arka planda yenilenir. Kasa KAPALIYSA
     * cari uçlarına istek atılmaz (cariArkaPlanda önbelleği siler). Hata kokpiti bozmaz: kart son veriyle ya da "—" durur.
     */
    private void cariGerekirseYenile() {
        if (cariYukleniyor) {
            return;
        }
        KokpitModel k = PatronEkran.kayitliKokpit(depo);
        if (k == null || !k.kasaAcik) {
            if (depo.cariOnbellek() != null) {
                depo.cariOnbellekSil();
            }
            return;
        }
        PatronDepo.CariKayit ob = depo.cariOnbellek();
        if (ob != null && System.currentTimeMillis() - ob.zaman < CARI_YENILEME_MS) {
            return;
        }
        cariYukleniyor = true;
        SiraPatronIstemci.calistir(() -> PatronEkran.cariArkaPlanda(depo, istemci, false), (donen, atilan) -> {
            cariYukleniyor = false;
            if (isFinishing() || !acik) {
                return;
            }
            if (atilan != null && atilan.tur == PatronYanit.Tur.OTURUM_YOK) {
                PatronEkran.giriseDon(this);
                return;
            }
            ciz();
        });
    }

    /**
     * T4b: kasa açık ve parola doğruysa, bugünkü kasa önbelleği 2 dakikadan eskiyse arka planda yenilenir.
     * Kasa KAPALIYSA kasa uçlarına istek atılmaz ve önbellek silinir. Hata kokpiti bozmaz.
     */
    private void kasaGerekirseYenile() {
        if (kasaYukleniyor) {
            return;
        }
        KokpitModel k = PatronEkran.kayitliKokpit(depo);
        if (k == null || !k.kasaAcik) {
            depo.kasaOnbellekSil();
            return;
        }
        String bugun = PatronKasaDestek.bugunKasaGunu(depo, k);
        PatronDepo.KasaKayit ob = depo.kasaOnbellek(bugun);
        if (ob != null && System.currentTimeMillis() - ob.zaman < CARI_YENILEME_MS) {
            return;
        }
        kasaYukleniyor = true;
        SiraPatronIstemci.calistir(() -> PatronKasaDestek.kasaArkaPlanda(depo, istemci, false, bugun), (donen, atilan) -> {
            kasaYukleniyor = false;
            if (isFinishing() || !acik) {
                return;
            }
            if (atilan != null && atilan.tur == PatronYanit.Tur.OTURUM_YOK) {
                PatronEkran.giriseDon(this);
                return;
            }
            ciz();
        });
    }

    /** Kokpit "bildirim.cihaz_kayitli: false" derse (sunucu kaydı düşmüşse) yeniden kayıt denenir. */
    private void kayitDenetle(String json) {
        KokpitModel k = KokpitModel.oku(json);
        if (k == null || !Boolean.FALSE.equals(k.cihazKayitli)) {
            return;
        }
        PatronBildirimKayit.kaydet(this, false, null);
    }

    /** Makine bakım uyarı şeridi için bakım önbelleğini en çok 2 dakikada bir yeniler. */
    private void bakimGerekirseYenile() {
        if (bakimYukleniyor) {
            return;
        }
        PatronDepo.Onbellek ob = depo.bakimOnbellek();
        if (ob != null && System.currentTimeMillis() - ob.zaman < CARI_YENILEME_MS) {
            return;
        }
        bakimYukleniyor = true;
        SiraPatronIstemci.calistir(() -> istemci.bakim(), (json, hata) -> {
            bakimYukleniyor = false;
            if (isFinishing() || !acik) {
                return;
            }
            if (hata != null && hata.tur == PatronYanit.Tur.OTURUM_YOK) {
                PatronEkran.giriseDon(this);
                return;
            }
            if (hata == null) {
                ciz();
            }
        });
    }

    private void stokGerekirseYenile() {
        if (stokYukleniyor) {
            return;
        }
        KokpitModel k = PatronEkran.kayitliKokpit(depo);
        if (k == null || !k.kasaAcik) {
            depo.stokOnbellekSil();
            return;
        }
        PatronDepo.StokKayit ob = depo.stokOnbellek();
        if (ob != null && System.currentTimeMillis() - ob.zaman < CARI_YENILEME_MS) {
            return;
        }
        stokYukleniyor = true;
        SiraPatronIstemci.calistir(() -> PatronStokDestek.stokArkaPlanda(depo, istemci, false), (donen, atilan) -> {
            stokYukleniyor = false;
            if (isFinishing() || !acik) {
                return;
            }
            if (atilan != null && atilan.tur == PatronYanit.Tur.OTURUM_YOK) {
                PatronEkran.giriseDon(this);
                return;
            }
            ciz();
        });
    }

    // ------------------------------------------------------------------ çizim

    private void ciz() {
        body.removeAllViews();
        PatronDepo.Onbellek ob = depo.kokpitOnbellek();
        KokpitModel k = ob == null ? null : KokpitModel.oku(ob.json);
        String fabrika = k != null && !k.fabrikaAd.isEmpty() ? k.fabrikaAd : depo.fabrikaAd();
        String ust = k == null ? "Patron Kokpiti" : gunBasligi(k.gun);
        PatronEkran.baslik(this, body, ust, fabrika == null || fabrika.isEmpty() ? "Patron Kokpiti" : fabrika);

        LinearLayout satir = YaghaneUi.row(this);
        satir.addView(guncellemeYazisi(ob), new LinearLayout.LayoutParams(0, -2, 1));
        TextView yenileDugme = PatronEkran.yenileDugmesi(this, yukleniyor, "↻ Yenile",
                "Kokpiti şimdi yenile", v -> yenile());
        satir.addView(yenileDugme);
        body.addView(satir, YaghaneUi.margins(this, -1, -2, 8));

        if (sonHata != null && sonHata.tur != PatronYanit.Tur.CEVRIMDISI) {
            body.addView(hataKarti(sonHata), YaghaneUi.margins(this, -1, -2, 12));
        }
        if (k == null) {
            String bos = sonHata == null ? "Kokpit bilgisi alınıyor…" : "Henüz kayıtlı kokpit bilgisi yok.";
            body.addView(PatronEkran.bilgiKarti(this, "Kokpit", bos), YaghaneUi.margins(this, -1, -2, 12));
            return;
        }
        if (k.duraklatildi()) {
            TextView durak = PatronEkran.serit(this, k.duraklamaMetni(), YaghaneUi.CORAL, YaghaneUi.BG);
            durak.setMinHeight(YaghaneUi.dp(this, 48));
            body.addView(durak, YaghaneUi.margins(this, -1, -2, 12));
        }
        if (k.okunmamis > 0) {
            body.addView(uyariKarti(k), YaghaneUi.margins(this, -1, -2, 12));
        }
        TextView kasaFark = kasaFarkUyarisi(k);
        if (kasaFark != null) {
            body.addView(kasaFark, YaghaneUi.margins(this, -1, -2, 12));
        }
        TextView bakimUyari = bakimUyariSeridi();
        if (bakimUyari != null) {
            body.addView(bakimUyari, YaghaneUi.margins(this, -1, -2, 12));
        }
        boolean cariHazir = PatronEkran.cariHali(depo, k) == PatronEkran.CariHal.HAZIR;
        byte[] anahtar = PatronEkran.adAnahtari(depo, k);
        try {
            if (anahtar == null) {
                body.addView(parolaSatiri(k), YaghaneUi.margins(this, -1, -2, 12));
            }
            if (cariHazir) {
                LinearLayout kasaKart = PatronKasaDestek.kokpitKasaKarti(this, depo, k);
                if (kasaKart != null) {
                    body.addView(kasaKart, YaghaneUi.margins(this, -1, -2, 12));
                }
                body.addView(veresiyeKarti(k), YaghaneUi.margins(this, -1, -2, 12));
            }
            body.addView(isleniyorKarti(k, anahtar), YaghaneUi.margins(this, -1, -2, 12));
        } finally {
            if (anahtar != null) {
                Arrays.fill(anahtar, (byte) 0);
            }
        }
        body.addView(bugunKarti(k), YaghaneUi.margins(this, -1, -2, 12));
        body.addView(siradaKarti(k), YaghaneUi.margins(this, -1, -2, 12));
        body.addView(teslimKarti(k), YaghaneUi.margins(this, -1, -2, 12));
        LinearLayout depoKart = PatronStokDestek.kokpitDepoKarti(this, depo, k);
        if (depoKart != null) {
            body.addView(depoKart, YaghaneUi.margins(this, -1, -2, 12));
        }
        if (k.okunmamis == 0) {
            body.addView(uyariKarti(k), YaghaneUi.margins(this, -1, -2, 12));
        }
    }

    /** Bugünün gün sonu kapanışında nakit farkı varsa Kokpit üstüne uyarı şeridi kurar. */
    private TextView kasaFarkUyarisi(KokpitModel k) {
        if (PatronEkran.cariHali(depo, k) != PatronEkran.CariHal.HAZIR) {
            return null;
        }
        String bugun = PatronKasaDestek.bugunKasaGunu(depo, k);
        KasaModel km = PatronKasaDestek.kasaModeli(depo, k, bugun);
        if (km == null || km.kapanis == null || km.kapanis.cozulemedi || km.kapanis.farkKurus == 0L) {
            return null;
        }
        String metin = "⚠ Gün sonu kasa farkı: " + KasaModel.farkYaz(km.kapanis.farkKurus) + " ›";
        TextView s = PatronEkran.serit(this, metin, YaghaneUi.ORANGE, YaghaneUi.ORANGE_DIM);
        s.setMinHeight(YaghaneUi.dp(this, 48));
        s.setContentDescription(metin + " Kasa ekranını aç.");
        s.setOnClickListener(v -> YaghaneUi.go(this, PatronKasaActivity.class));
        return s;
    }

    /** Bakım zamanı yaklaşan veya aşan makine varsa Kokpit üstüne uyarı şeridi kurar. */
    private TextView bakimUyariSeridi() {
        PatronDepo.Onbellek ob = depo.bakimOnbellek();
        if (ob == null) {
            return null;
        }
        BakimModel bm = BakimModel.oku(ob.json);
        if (bm == null || !bm.bakimAcik) {
            return null;
        }
        int sayi = 0;
        boolean asildi = false;
        BakimModel.Makine ilk = null;
        for (BakimModel.Makine m : bm.makineler) {
            if (!m.aktif) {
                continue;
            }
            if (m.asildi() || m.uyari) {
                sayi++;
                if (m.asildi()) {
                    asildi = true;
                }
                if (ilk == null) {
                    ilk = m;
                }
            }
        }
        if (sayi == 0 || ilk == null) {
            return null;
        }
        String metin;
        if (sayi == 1) {
            metin = "⚠ Makine bakımı: " + ilk.ad + " · " + ilk.durumMetni() + " ›";
        } else if (asildi) {
            metin = "⚠ " + sayi + " makinede bakım zamanı geldi / yaklaşıyor ›";
        } else {
            metin = "⚠ " + sayi + " makinede bakım zamanı yaklaşıyor ›";
        }
        int renk = asildi ? YaghaneUi.CORAL : YaghaneUi.AMBER;
        int zemin = asildi ? YaghaneUi.BG : YaghaneUi.AMBER_DIM;
        TextView s = PatronEkran.serit(this, metin, renk, zemin);
        s.setMinHeight(YaghaneUi.dp(this, 48));
        s.setContentDescription(metin + " Makine durumunu aç.");
        s.setOnClickListener(v -> startActivity(new Intent(this, PatronMakineActivity.class)));
        return s;
    }

    /**
     * T3b "Veresiye alacak" kartı (yalnız kasa_acik ve doğru parola varken): toplam veresiye, borçlu sayısı, bugünkü
     * veresiye ve tahsilat; dokununca Cari. Veri yoksa ya da çözülemezse "—" ile durur, kokpit bozulmaz.
     */
    private LinearLayout veresiyeKarti(KokpitModel k) {
        LinearLayout card = YaghaneUi.card(this);
        card.setBackground(YaghaneUi.round(this, YaghaneUi.CARD, YaghaneUi.ORANGE_DIM, 18));
        card.addView(YaghaneUi.text(this, "VERESİYE ALACAK", 12, YaghaneUi.MUTED, true));
        CariModel m = cariModeli(k);
        String toplam = m == null ? KokpitModel.YOK : CariModel.tlYaz(m.toplamVeresiye());
        int renk = m == null ? YaghaneUi.MUTED : YaghaneUi.ORANGE;
        card.addView(YaghaneUi.text(this, toplam, 30, renk, true), YaghaneUi.margins(this, -1, -2, 6));
        String alt;
        if (m == null) {
            alt = cariYukleniyor ? "Cari hesaplar alınıyor…" : "Cari bilgisi henüz alınamadı.";
        } else if (k.gunBaslangic != null && !k.gunBaslangic.isEmpty()
                && !CariModel.VARSAYILAN_GUN_BASLANGIC.equals(k.gunBaslangic)) {
            alt = guvenliAltYazi(m, k.gun, k.gunBaslangic);
        } else {
            alt = guvenliAltYazi(m, k.gun);
        }
        card.addView(YaghaneUi.text(this, alt, 14, YaghaneUi.MUTED, false), YaghaneUi.margins(this, -1, -2, 4));
        card.addView(YaghaneUi.text(this, "Cari hesaplara git ›", 16, YaghaneUi.GREEN, true), YaghaneUi.margins(this, -1, -2, 10));
        card.setContentDescription("Veresiye alacak " + toplam + ". " + alt + ". Cari hesaplara git.");
        card.setOnClickListener(v -> YaghaneUi.go(this, PatronCariActivity.class));
        return card;
    }

    private CariModel cariModeli(KokpitModel k) {
        PatronDepo.CariKayit ob = depo.cariOnbellek();
        long zaman = ob == null ? 0 : ob.zaman;
        if (cariModel != null && zaman == cariModelZaman) {
            return cariModel;
        }
        try {
            cariModel = PatronEkran.cariModeli(depo, k);
        } catch (RuntimeException | LinkageError e) {
            cariModel = null;
        }
        cariModelZaman = zaman;
        return cariModel;
    }

    /** Alt yazı hesabı hata verirse kokpit kapanmaz; kısa yazı gösterilir. */
    private static String guvenliAltYazi(CariModel m, String gun) {
        try {
            return veresiyeAltYazisi(m, gun);
        } catch (RuntimeException | LinkageError e) {
            return "Bugünkü cari özeti hesaplanamadı.";
        }
    }

    /** Özel gun_baslangic saatine göre korumalı veresiye alt yazısı. */
    private static String guvenliAltYazi(CariModel m, String gun, String gunBaslangic) {
        try {
            return veresiyeAltYazisi(m, gun, gunBaslangic);
        } catch (RuntimeException | LinkageError e) {
            return "Bugünkü cari özeti hesaplanamadı.";
        }
    }

    /** "18 üretici · bugün +2.350 TL veresiye, 3.000 TL tahsilat" (varsayılan 05:00 iş günü). */
    static String veresiyeAltYazisi(CariModel m, String gun) {
        String metin = m.borcluSayisi() + " üretici";
        long veresiye = m.bugunVeresiye(gun);
        long tahsilat = m.bugunTahsilat(gun);
        return metin + " · bugün +" + CariModel.tlYaz(veresiye) + " veresiye, " + CariModel.tlYaz(tahsilat) + " tahsilat";
    }

    /** Fabrikanın gun_baslangic saatine göre bugünkü veresiye ve tahsilat özeti. */
    static String veresiyeAltYazisi(CariModel m, String gun, String gunBaslangic) {
        if (gunBaslangic == null || gunBaslangic.isEmpty()) {
            return veresiyeAltYazisi(m, gun);
        }
        String metin = m.borcluSayisi() + " üretici";
        long veresiye = m.bugunVeresiye(gun, gunBaslangic);
        long tahsilat = m.bugunTahsilat(gun, gunBaslangic);
        return metin + " · bugün +" + CariModel.tlYaz(veresiye) + " veresiye, " + CariModel.tlYaz(tahsilat) + " tahsilat";
    }

    /** "Son güncelleme 17:55" ya da (önbellekten / ağ yok) "Çevrimdışı · son güncelleme …". */
    private TextView guncellemeYazisi(PatronDepo.Onbellek ob) {
        if (ob == null) {
            return YaghaneUi.text(this, yukleniyor ? "Bağlanıyor…" : "Henüz güncellenmedi", 13, YaghaneUi.MUTED, false);
        }
        String zaman = KokpitModel.saat(ob.zaman);
        if (!KokpitModel.tarih(ob.zaman).equals(KokpitModel.tarih(System.currentTimeMillis()))) {
            zaman = KokpitModel.tarih(ob.zaman) + " " + zaman;
        }
        boolean cevrimdisi = sonHata != null && sonHata.tur == PatronYanit.Tur.CEVRIMDISI;
        if (cevrimdisi) {
            return YaghaneUi.text(this, "⚠ Çevrimdışı · son güncelleme " + zaman, 13, YaghaneUi.AMBER, true);
        }
        return YaghaneUi.text(this, "Son güncelleme " + zaman, 13, YaghaneUi.MUTED, false);
    }

    private LinearLayout hataKarti(PatronYanit.Hata h) {
        LinearLayout card = PatronEkran.bilgiKarti(this, "Kokpit güncellenemedi", h.getMessage());
        card.setBackground(YaghaneUi.round(this, YaghaneUi.CARD, YaghaneUi.CORAL, 18));
        if (h.tur == PatronYanit.Tur.PATRON_DEGIL) {
            TextView cikis = YaghaneUi.button(this, "Çıkış yap ve başka hesapla gir", false, YaghaneUi.CORAL);
            cikis.setOnClickListener(v -> PatronEkran.cikis(this));
            card.addView(cikis, YaghaneUi.margins(this, -1, -2, 10));
        }
        return card;
    }

    private LinearLayout parolaSatiri(KokpitModel k) {
        byte[] sir = depo.sir();
        boolean eski = sir != null;
        if (sir != null) {
            Arrays.fill(sir, (byte) 0);
        }
        String alt = eski
                ? "Kayıtlı parola bu fabrikanın anahtarıyla eşleşmiyor; yeniden girin."
                : "İsimler şimdilik kodla görünüyor.";
        if (k.anahtarIzi == null) {
            alt = "Ofis panelinde fabrika anahtarı henüz kurulmamış.";
        }
        return YaghaneUi.navCard(this, "İsimleri görmek için fabrika parolasını girin", alt, v -> PatronEkran.parolaEkrani(this));
    }

    private LinearLayout isleniyorKarti(KokpitModel k, byte[] anahtar) {
        LinearLayout card = YaghaneUi.card(this);
        card.addView(YaghaneUi.text(this, "ŞİMDİ İŞLENİYOR", 12, YaghaneUi.MUTED, true));
        KokpitModel.Satir s = k.isleniyor();
        if (s == null) {
            card.addView(YaghaneUi.text(this, "Şu an işlenen yok", 20, YaghaneUi.MUTED, true), YaghaneUi.margins(this, -1, -2, 6));
            return card;
        }
        String ad = k.gorunenAd(s, anahtar);
        TextView adYazi = YaghaneUi.text(this, ad, 24, YaghaneUi.GREEN, true);
        card.addView(adYazi, YaghaneUi.margins(this, -1, -2, 6));
        StringBuilder alt = new StringBuilder();
        if (s.siraNo != null) {
            alt.append("Sıra ").append(s.siraNo).append(" · ");
        }
        alt.append(KokpitModel.kg(s.kg));
        if (s.tahmini != null && !k.duraklatildi()) {
            alt.append(" · biter ").append(s.tahmini);
        }
        card.addView(YaghaneUi.text(this, alt.toString(), 15, YaghaneUi.TEXT, false), YaghaneUi.margins(this, -1, -2, 4));
        card.setContentDescription("Şimdi işleniyor: " + ad + ". " + alt);
        return card;
    }

    private LinearLayout bugunKarti(KokpitModel k) {
        LinearLayout card = YaghaneUi.card(this);
        card.addView(YaghaneUi.text(this, "BUGÜN", 12, YaghaneUi.MUTED, true));
        LinearLayout cols = YaghaneUi.row(this);
        cols.addView(kutu("İşlenen", KokpitModel.kg(k.islenenKg), YaghaneUi.TEXT), YaghaneUi.weight(this, 0));
        cols.addView(kutu("Çıkan yağ", KokpitModel.yag(k.cikanYag, k.yagBirimi), YaghaneUi.AMBER), YaghaneUi.weight(this, 8));
        cols.addView(kutu("Randıman", KokpitModel.randimanMetni(k.randiman, k.yagBirimi), YaghaneUi.GREEN), YaghaneUi.weight(this, 8));
        card.addView(cols, YaghaneUi.margins(this, -1, -2, 8));
        card.setContentDescription("Bugün: " + k.bugunMetni());
        return card;
    }

    private LinearLayout siradaKarti(KokpitModel k) {
        LinearLayout card = YaghaneUi.card(this);
        LinearLayout bas = YaghaneUi.row(this);
        bas.addView(YaghaneUi.text(this, "SIRADA", 12, YaghaneUi.MUTED, true),
                new LinearLayout.LayoutParams(0, -2, 1));
        bas.addView(YaghaneUi.text(this, "Deftere git ›", 13, YaghaneUi.GREEN, true));
        card.addView(bas);
        LinearLayout cols = YaghaneUi.row(this);
        cols.addView(kutu("Bekleyen", k.siradaMetni(), YaghaneUi.TEXT), new LinearLayout.LayoutParams(0, -2, 2));
        cols.addView(kutu("Tahmini bitiş", k.biterMetni(), YaghaneUi.GREEN), YaghaneUi.weight(this, 8));
        card.addView(cols, YaghaneUi.margins(this, -1, -2, 8));
        card.setContentDescription("Sırada: " + k.siradaMetni() + ". Tahmini bitiş " + k.biterMetni() + ". Deftere git.");
        card.setOnClickListener(v -> YaghaneUi.go(this, PatronDefterActivity.class));
        return card;
    }

    private LinearLayout teslimKarti(KokpitModel k) {
        LinearLayout card = YaghaneUi.card(this);
        card.addView(YaghaneUi.text(this, "TESLİM VE HAK", 12, YaghaneUi.MUTED, true));
        LinearLayout cols = YaghaneUi.row(this);
        cols.addView(kutu("Teslim bekleyen", k.teslimMetni(), YaghaneUi.AMBER), YaghaneUi.weight(this, 0));
        cols.addView(kutu("Hak yağı", KokpitModel.yag(k.hakYagToplam, k.yagBirimi), YaghaneUi.TEXT), YaghaneUi.weight(this, 8));
        card.addView(cols, YaghaneUi.margins(this, -1, -2, 8));
        String ucret = "Beklenen sıkım ücreti: " + KokpitModel.tl(k.beklenenUcretToplam);
        card.addView(YaghaneUi.text(this, ucret, 16, YaghaneUi.TEXT, true), YaghaneUi.margins(this, -1, -2, 10));
        return card;
    }

    private LinearLayout uyariKarti(KokpitModel k) {
        LinearLayout card = YaghaneUi.card(this);
        if (k.okunmamis > 0) {
            card.setBackground(YaghaneUi.round(this, YaghaneUi.CARD, YaghaneUi.CORAL, 18));
        }
        card.setMinimumHeight(YaghaneUi.dp(this, 48));
        LinearLayout line = YaghaneUi.row(this);
        LinearLayout texts = new LinearLayout(this);
        texts.setOrientation(LinearLayout.VERTICAL);
        texts.addView(YaghaneUi.text(this, "Uyarılar", 17, YaghaneUi.TEXT, true));
        String alt = k.okunmamis == 0 ? "Yeni uyarı yok" : "İptal, kilo değişikliği ve diğer olaylar";
        texts.addView(YaghaneUi.text(this, alt, 13, YaghaneUi.MUTED, false), YaghaneUi.margins(this, -1, -2, 3));
        line.addView(texts, new LinearLayout.LayoutParams(0, -2, 1));
        if (k.okunmamis > 0) {
            TextView rozet = YaghaneUi.text(this, String.valueOf(k.okunmamis), 15, YaghaneUi.TEXT, true);
            rozet.setGravity(Gravity.CENTER);
            int p = YaghaneUi.dp(this, 10);
            rozet.setPadding(p, YaghaneUi.dp(this, 4), p, YaghaneUi.dp(this, 4));
            rozet.setBackground(YaghaneUi.round(this, YaghaneUi.CORAL, 0, 14));
            line.addView(rozet);
        }
        line.addView(YaghaneUi.text(this, "  ›", 24, YaghaneUi.GREEN, true));
        card.addView(line);
        card.setContentDescription("Uyarılar: " + k.okunmamis + " okunmamış");
        card.setOnClickListener(v -> PatronOlaylarActivity.ac(this, k.sonOlayId));
        return card;
    }

    private LinearLayout kutu(String etiket, String deger, int renk) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        int p = YaghaneUi.dp(this, 10);
        box.setPadding(p, p, p, p);
        box.setBackground(YaghaneUi.round(this, YaghaneUi.BG, YaghaneUi.LINE, 12));
        box.addView(YaghaneUi.text(this, etiket, 12, YaghaneUi.MUTED, false));
        box.addView(YaghaneUi.text(this, deger, 18, renk, true), YaghaneUi.margins(this, -1, -2, 4));
        box.setContentDescription(etiket + ": " + deger);
        return box;
    }

    /** "2026-11-22" → "22 Kasım 2026 · Pazar". */
    static String gunBasligi(String gun) {
        try {
            SimpleDateFormat iso = new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT);
            iso.setTimeZone(TimeZone.getTimeZone("UTC"));
            Date d = iso.parse(gun);
            SimpleDateFormat f = new SimpleDateFormat("d MMMM yyyy · EEEE", YaghaneUi.TR);
            f.setTimeZone(TimeZone.getTimeZone("UTC"));
            return f.format(d);
        } catch (Exception e) {
            return gun == null ? "" : gun;
        }
    }
}
