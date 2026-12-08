package com.zeytindefteri.app;

import android.app.Activity;
import android.content.Intent;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

/**
 * Patron Kokpiti ekranlarının ortak parçaları (YaghaneUi koyu teması üstüne): sayfa iskeleti, bilgi kartı,
 * oturum yönlendirmesi ve onaylı çıkış. Ağ çağrıları SiraPatronIstemci.calistir ile arka planda yapılır.
 */
final class PatronEkran {

    private PatronEkran() {
    }

    /**
     * Kaydırılabilir gövde + (tab >= 0 ise) alt menü. Gövde döner; içerik ona eklenir.
     * tab < 0: alt menüsüz alt ekran (giriş, parola, olaylar).
     */
    static LinearLayout iskelet(Activity a, int tab) {
        a.getWindow().setStatusBarColor(YaghaneUi.BG);
        a.getWindow().setNavigationBarColor(YaghaneUi.BG);
        LinearLayout root = new LinearLayout(a);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(YaghaneUi.BG);
        ScrollView scroll = new ScrollView(a);
        scroll.setFillViewport(true);
        LinearLayout body = new LinearLayout(a);
        body.setOrientation(LinearLayout.VERTICAL);
        int pad = YaghaneUi.dp(a, 16);
        body.setPadding(pad, YaghaneUi.dp(a, 14), pad, YaghaneUi.dp(a, 20));
        scroll.addView(body, new ScrollView.LayoutParams(-1, -2));
        root.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));
        if (tab >= 0) {
            root.addView(YaghaneUi.bottomNav(a, tab), new LinearLayout.LayoutParams(-1, YaghaneUi.dp(a, 68)));
        }
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            Insets ust = insets.getInsets(WindowInsetsCompat.Type.statusBars());
            Insets alt = insets.getInsets(WindowInsetsCompat.Type.navigationBars());
            Insets klavye = insets.getInsets(WindowInsetsCompat.Type.ime());
            int sol = Math.max(ust.left, alt.left);
            int sag = Math.max(ust.right, alt.right);
            int asagi = Math.max(alt.bottom, klavye.bottom);
            v.setPadding(sol, ust.top, sag, asagi);
            return WindowInsetsCompat.CONSUMED;
        });
        a.setContentView(root);
        ViewCompat.requestApplyInsets(root);
        return body;
    }

    /** Üst çubuk geri düğmesi (en az 48 dp dokunma hedefi). */
    static TextView geriDugmesi(Activity a, String etiket, String aciklama, View.OnClickListener tikla) {
        TextView g = YaghaneUi.text(a, etiket, 15, YaghaneUi.GREEN, true);
        g.setGravity(Gravity.CENTER_VERTICAL);
        g.setMinHeight(YaghaneUi.dp(a, 48));
        g.setMinWidth(YaghaneUi.dp(a, 48));
        g.setPadding(YaghaneUi.dp(a, 4), YaghaneUi.dp(a, 8), YaghaneUi.dp(a, 14), YaghaneUi.dp(a, 8));
        g.setContentDescription(aciklama);
        g.setOnClickListener(tikla);
        return g;
    }

    /** Üst çubuk yenileme düğmesi (en az 48 dp dokunma hedefi). */
    static TextView yenileDugmesi(Activity a, boolean yukleniyor, String aciklama, View.OnClickListener tikla) {
        return yenileDugmesi(a, yukleniyor, "↻ Yenile", aciklama, tikla);
    }

    /** Üst çubuk yenileme düğmesi (özel etiketle, en az 48 dp dokunma hedefi). */
    static TextView yenileDugmesi(Activity a, boolean yukleniyor, String etiket, String aciklama,
            View.OnClickListener tikla) {
        String metin = yukleniyor ? "Yenileniyor…" : etiket;
        int renk = yukleniyor ? YaghaneUi.MUTED : YaghaneUi.GREEN;
        TextView y = YaghaneUi.text(a, metin, 14, renk, true);
        y.setGravity(Gravity.CENTER);
        y.setMinHeight(YaghaneUi.dp(a, 48));
        y.setMinWidth(YaghaneUi.dp(a, 48));
        y.setPadding(YaghaneUi.dp(a, 12), YaghaneUi.dp(a, 8), YaghaneUi.dp(a, 12), YaghaneUi.dp(a, 8));
        y.setBackground(YaghaneUi.round(a, YaghaneUi.CARD, YaghaneUi.LINE, 12));
        y.setContentDescription(aciklama);
        y.setEnabled(!yukleniyor);
        if (!yukleniyor && tikla != null) {
            y.setOnClickListener(tikla);
        }
        return y;
    }

    /** Başlık bloğu: küçük üst satır + büyük başlık. */
    static void baslik(Activity a, LinearLayout body, String ust, String baslik) {
        body.addView(YaghaneUi.text(a, ust, 13, YaghaneUi.MUTED, false));
        body.addView(YaghaneUi.text(a, baslik, 28, YaghaneUi.TEXT, true), YaghaneUi.margins(a, -1, -2, 2));
    }

    /** Başlıklı, açıklamalı salt bilgi kartı. */
    static LinearLayout bilgiKarti(Activity a, String baslik, String metin) {
        LinearLayout card = YaghaneUi.card(a);
        card.addView(YaghaneUi.text(a, baslik, 17, YaghaneUi.TEXT, true));
        TextView t = YaghaneUi.text(a, metin, 15, YaghaneUi.MUTED, false);
        t.setLineSpacing(0, 1.15f);
        card.addView(t, YaghaneUi.margins(a, -1, -2, 6));
        card.setContentDescription(baslik + ". " + metin);
        return card;
    }

    /** Uyarı şeridi (kırmızı ya da sarı zemin). */
    static TextView serit(Activity a, String metin, int renk, int zemin) {
        TextView t = YaghaneUi.text(a, metin, 15, renk, true);
        int p = YaghaneUi.dp(a, 12);
        t.setPadding(p, YaghaneUi.dp(a, 10), p, YaghaneUi.dp(a, 10));
        t.setGravity(Gravity.CENTER_VERTICAL);
        t.setBackground(YaghaneUi.round(a, zemin, renk, 12));
        return t;
    }

    /** Giriş ekranına döner; geri yığını temizlenir. */
    static void giriseDon(Activity a) {
        Intent i = new Intent(a, PatronGirisActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        a.startActivity(i);
        a.finish();
    }

    /** Kokpite döner (giriş/parola sonrası); geri yığını temizlenir. */
    static void kokpiteDon(Activity a) {
        Intent i = new Intent(a, YaghaneHomeActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        a.startActivity(i);
        a.finish();
    }

    /** Fabrika parolası ekranını açar. */
    static void parolaEkrani(Activity a) {
        a.startActivity(new Intent(a, FabrikaParolaActivity.class));
    }

    /**
     * Onaylı çıkış: önce bu telefonun bildirim kaydı silinir (DELETE /patron/cihaz; başarısızsa da çıkış sürer),
     * sonra sunucu oturumu kapatılır (ağ yoksa yine de), çerez, sır ve önbellek silinir, bildirim kaldırılır.
     */
    static void cikis(Activity a) {
        String mesaj = "Bu telefondaki patron oturumu, fabrika parolası ve kayıtlı kokpit bilgileri silinir. "
                + "Yeniden girmek için kullanıcı adı, şifre ve fabrika parolası gerekir.";
        YaghaneUi.confirm(a, "Çıkış yapılsın mı?", mesaj, "Çıkış yap", () -> {
            PatronDepo depo = new PatronDepo(a);
            SiraPatronIstemci istemci = new SiraPatronIstemci(depo);
            SiraPatronIstemci.calistir(() -> {
                try {
                    bildirimKaydiniSil(depo, istemci);
                    istemci.cikis();
                } finally {
                    depo.cikis();
                }
                return Boolean.TRUE;
            }, (tamam, hata) -> {
                PatronBildirim.kapat(a);
                giriseDon(a);
            });
        });
    }

    /** Çıkışta bildirim kaydını siler; ağ ya da sunucu hatası çıkışı durdurmaz. */
    private static void bildirimKaydiniSil(PatronDepo depo, SiraPatronIstemci istemci) {
        try {
            PatronBildirimKayit.silArkaPlanda(depo, istemci);
        } catch (PatronYanit.Hata h) {
            // Sunucudaki kayıt ilk itmede (oturum yok → kokpit çekilemez) işe yaramaz; jeton ölünce de silinir.
            return;
        }
    }

    /**
     * Olay listesindeki şifreli adları, son kayıtlı kokpitteki fabrika bilgisi ve telefondaki sırla çözer.
     * Parola girilmemişse ya da anahtar değişmişse model aynen döner (metinde yalnız sıra no görünür).
     */
    static OlayModel olayAdlariniCoz(PatronDepo depo, OlayModel m) {
        if (m == null) {
            return null;
        }
        PatronDepo.Onbellek ob = depo.kokpitOnbellek();
        KokpitModel k = ob == null ? null : KokpitModel.oku(ob.json);
        if (k == null) {
            return m;
        }
        byte[] anahtar = adAnahtari(depo, k);
        if (anahtar == null) {
            return m;
        }
        try {
            return m.adlariCoz(anahtar, k.kisaAd);
        } finally {
            java.util.Arrays.fill(anahtar, (byte) 0);
        }
    }

    // ------------------------------------------------------------------ cari (T3b, salt okunur)

    /** Cari ekranlarının hâli: kokpit yok, kasa kapalı, parola yok / eşleşmiyor, hazır. */
    enum CariHal {
        KOKPIT_YOK,
        KASA_KAPALI,
        PAROLA_YOK,
        HAZIR
    }

    /** Kasa/cari açık mı ve bu telefonda doğru fabrika parolası var mı. */
    static CariHal cariHali(PatronDepo depo, KokpitModel k) {
        if (k == null) {
            return CariHal.KOKPIT_YOK;
        }
        if (!k.kasaAcik) {
            return CariHal.KASA_KAPALI;
        }
        byte[] anahtar = veriAnahtari(depo, k);
        if (anahtar == null) {
            return CariHal.PAROLA_YOK;
        }
        java.util.Arrays.fill(anahtar, (byte) 0);
        return CariHal.HAZIR;
    }

    /** Sır varsa ve sunucudaki izle eşleşiyorsa veri anahtarı (kasa/cari; çağıran sıfırlar); yoksa null. */
    static byte[] veriAnahtari(PatronDepo depo, KokpitModel k) {
        byte[] sir = depo.sir();
        if (sir == null || k == null || k.kisaAd == null) {
            if (sir != null) {
                java.util.Arrays.fill(sir, (byte) 0);
            }
            return null;
        }
        try {
            if (!FabrikaAnahtari.izTutar(sir, k.kisaAd, k.anahtarIzi)) {
                return null;
            }
            return FabrikaAnahtari.veriAnahtari(sir, k.kisaAd);
        } finally {
            java.util.Arrays.fill(sir, (byte) 0);
        }
    }

    /**
     * Önbellekteki ham cari cevaplarından modeli bellekte kurar (çözülmüş veri diske yazılmaz). Kasa kapalıysa,
     * parola yoksa ya da önbellek boşsa null. Anahtar iş bitince sıfırlanır.
     */
    static CariModel cariModeli(PatronDepo depo, KokpitModel k) {
        if (k == null || !k.kasaAcik) {
            return null;
        }
        PatronDepo.CariKayit ob = depo.cariOnbellek();
        if (ob == null) {
            return null;
        }
        byte[] anahtar = veriAnahtari(depo, k);
        if (anahtar == null) {
            return null;
        }
        try {
            return CariModel.kur(ob.uretici, ob.cari, anahtar, k.kisaAd);
        } catch (RuntimeException | LinkageError e) {
            // Cari hesabındaki beklenmedik bir hata ekranı (kokpit, Cari, Defter) kapatmasın: model yok sayılır.
            return null;
        } finally {
            java.util.Arrays.fill(anahtar, (byte) 0);
        }
    }

    /** Son kayıtlı kokpit (önbellekten); yoksa null. */
    static KokpitModel kayitliKokpit(PatronDepo depo) {
        PatronDepo.Onbellek ob = depo.kokpitOnbellek();
        return ob == null ? null : KokpitModel.oku(ob.json);
    }

    /** "Son güncelleme 18:40" ya da hata ağ yoksa "⚠ Çevrimdışı · son güncelleme 18:40" (gün farklıysa tarihle). */
    static TextView guncellemeYazisi(Activity a, long zaman, PatronYanit.Hata hata) {
        if (zaman <= 0) {
            return YaghaneUi.text(a, "Henüz güncellenmedi", 13, YaghaneUi.MUTED, false);
        }
        String saat = KokpitModel.saat(zaman);
        if (!KokpitModel.tarih(zaman).equals(KokpitModel.tarih(System.currentTimeMillis()))) {
            saat = KokpitModel.tarih(zaman) + " " + saat;
        }
        if (hata != null && hata.tur == PatronYanit.Tur.CEVRIMDISI) {
            return YaghaneUi.text(a, "⚠ Çevrimdışı · son güncelleme " + saat, 13, YaghaneUi.AMBER, true);
        }
        return YaghaneUi.text(a, "Son güncelleme " + saat, 13, YaghaneUi.MUTED, false);
    }

    /**
     * ARKA PLANDA (SiraPatronIstemci.calistir içinde) çağrılır. kokpitTazele ise önce kokpit çekilir (kasa_acik ve iz
     * oradan gelir; ağ yoksa son kayıtlı kokpit kullanılır). Kasa açık ve parola doğruysa cari önbelleği yenilenir;
     * kasa KAPALIYSA cari uçlarına hiç istek atılmaz ve eski cari önbelleği silinir. Oturum düştüyse OTURUM_YOK
     * fırlatılır (giriş ekranına dönülür); öteki hatalar döner (null = sorunsuz) ve ekran önbellekle sürer.
     */
    static PatronYanit.Hata cariArkaPlanda(PatronDepo depo, SiraPatronIstemci istemci, boolean kokpitTazele)
            throws PatronYanit.Hata {
        return cariArkaPlanda(depo, istemci, kokpitTazele, false);
    }

    /** tamYenile: Cari ve Defter ekranları için baştan çekim (geri alınan teslimler hemen yansısın). */
    static PatronYanit.Hata cariArkaPlanda(PatronDepo depo, SiraPatronIstemci istemci, boolean kokpitTazele,
            boolean tamYenile) throws PatronYanit.Hata {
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
        KokpitModel k = kayitliKokpit(depo);
        CariHal hal = cariHali(depo, k);
        if (hal == CariHal.KASA_KAPALI) {
            depo.cariOnbellekSil();
            return ilk;
        }
        if (hal != CariHal.HAZIR) {
            return ilk;
        }
        try {
            if (tamYenile) {
                istemci.cariYenile(true);
            } else {
                istemci.cariYenile();
            }
        } catch (PatronYanit.Hata h) {
            if (h.tur == PatronYanit.Tur.OTURUM_YOK) {
                throw h;
            }
            return h;
        }
        return ilk;
    }

    /** İçi dolu rozet (Defter ödeme durumu): renkli yazı, koyu zemin. */
    static TextView rozet(Activity a, String metin, int renk, int zemin) {
        TextView b = YaghaneUi.text(a, metin, 13, renk, true);
        b.setGravity(Gravity.CENTER);
        b.setPadding(YaghaneUi.dp(a, 10), YaghaneUi.dp(a, 4), YaghaneUi.dp(a, 10), YaghaneUi.dp(a, 4));
        b.setBackground(YaghaneUi.round(a, zemin, 0, 10));
        b.setContentDescription("Ödeme durumu: " + metin);
        return b;
    }

    /** Kasa kapalıyken Cari sekmesinin bilgi kartı (T3b'den önceki kartla aynı metin). */
    static LinearLayout cariKapaliKarti(Activity a) {
        return bilgiKarti(a, "Cari", PatronBilgiActivity.YAKINDA);
    }

    /** Parola yoksa ya da eşleşmiyorsa: bilgi + parola ekranına bağlantı. */
    static LinearLayout cariParolaKarti(Activity a) {
        String alt = "İsimler ve tutarlar bu telefonda fabrika parolasıyla çözülür. Parolayı girmek için dokunun.";
        return YaghaneUi.navCard(a, "Kasa ve cari için fabrika parolası gerekli", alt, v -> parolaEkrani(a));
    }

    /** Sır varsa ve sunucudaki izle eşleşiyorsa ad anahtarı (çağıran işi bitince sıfırlar); yoksa null. */
    static byte[] adAnahtari(PatronDepo depo, KokpitModel k) {
        byte[] sir = depo.sir();
        if (sir == null || k.kisaAd == null) {
            return null;
        }
        try {
            if (!FabrikaAnahtari.izTutar(sir, k.kisaAd, k.anahtarIzi)) {
                return null;
            }
            return FabrikaAnahtari.adAnahtari(sir, k.kisaAd);
        } finally {
            java.util.Arrays.fill(sir, (byte) 0);
        }
    }
}
