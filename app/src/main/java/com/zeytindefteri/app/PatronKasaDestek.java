package com.zeytindefteri.app;

import android.app.Activity;
import android.view.Gravity;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;

/**
 * Patron Kasa ekranı ve Kokpit kasa kartı için ortak akış ve bellek içi model kurma yardımcısı (T4b, salt okunur).
 * Kasa verisi yalnız kasa_acik=1 ve fabrika parolası doğruyken çekilir; çözülmüş tutar, açıklama ve not yalnız
 * bellekte tutulur ve asla diske yazılmaz.
 */
final class PatronKasaDestek {

    private PatronKasaDestek() {
    }

    /** Bugünkü kasa günü (kokpit günü, yoksa Türkiye saati + gün başlangıcından hesaplanır). */
    static String bugunKasaGunu(PatronDepo depo, KokpitModel k) {
        if (k != null && KasaOnbellek.gecerliGun(k.gun)) {
            return k.gun;
        }
        String baslangic = k == null ? "05:00" : k.gunBaslangic;
        return KasaModel.kasaGunu(System.currentTimeMillis(), baslangic);
    }

    /** Kasa kapalıyken gösterilecek bilgi kartı (T4b: kasa_acik=0). */
    static LinearLayout kasaKapaliKarti(Activity a) {
        return PatronEkran.bilgiKarti(a, "Kasa", PatronBilgiActivity.YAKINDA);
    }

    /** Parola yokken / eşleşmezken gösterilecek uyarı kartı + parola ekranı bağlantısı. */
    static LinearLayout kasaParolaKarti(Activity a) {
        String alt = "Tutarlar, masraflar ve gün sonu kapanışı bu telefonda fabrika parolasıyla çözülür. "
                + "Parolayı girmek için dokunun.";
        return YaghaneUi.navCard(a, "Kasa için fabrika parolasını girin", alt, v -> PatronEkran.parolaEkrani(a));
    }

    /**
     * Önbellekteki ham (şifreli) JSON'dan seçilen günün KasaModel'ini bellekte kurar.
     * Kasa kapalıysa, parola yoksa ya da önbellekte o gün yoksa null döner. Anahtar iş bitince sıfırlanır.
     */
    static KasaModel kasaModeli(PatronDepo depo, KokpitModel k, String gun) {
        if (k == null || !k.kasaAcik || !KasaOnbellek.gecerliGun(gun)) {
            return null;
        }
        PatronDepo.KasaKayit ob = depo.kasaOnbellek(gun);
        if (ob == null) {
            return null;
        }
        byte[] anahtar = PatronEkran.veriAnahtari(depo, k);
        if (anahtar == null) {
            return null;
        }
        try {
            return KasaModel.kur(gun, ob.kasa, ob.kapanis, ob.onceki, ob.acilis, anahtar, k.kisaAd);
        } catch (RuntimeException | LinkageError e) {
            return null;
        } finally {
            Arrays.fill(anahtar, (byte) 0);
        }
    }

    /** CARI kaynaklı kasa satırlarında üretici adı göstermek için bellek içi üretici kimlik → ad haritası. */
    static Map<Long, String> ureticiAdlari(PatronDepo depo, KokpitModel k) {
        Map<Long, String> harita = new HashMap<>();
        CariModel cari = PatronEkran.cariModeli(depo, k);
        if (cari == null) {
            return harita;
        }
        for (CariModel.Uretici u : cari.ureticiler) {
            if (!u.cozulemedi && u.ad != null && !u.ad.isEmpty()) {
                harita.put(u.id, u.ad);
            }
        }
        return harita;
    }

    /**
     * ARKA PLANDA (SiraPatronIstemci.calistir içinde) kasa verisi çeker.
     * kasa_acik=0 ise kasa uçlarına istek atmaz ve önbelleği siler; parola yoksa istek atmaz.
     */
    static PatronYanit.Hata kasaArkaPlanda(PatronDepo depo, SiraPatronIstemci istemci,
            boolean kokpitTazele, String gun) throws PatronYanit.Hata {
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
        PatronEkran.CariHal hal = PatronEkran.cariHali(depo, k);
        if (hal == PatronEkran.CariHal.KASA_KAPALI) {
            depo.kasaOnbellekSil();
            return ilk;
        }
        if (hal != PatronEkran.CariHal.HAZIR) {
            return ilk;
        }
        String bugun = bugunKasaGunu(depo, k);
        String hedef = KasaOnbellek.gecerliGun(gun) ? gun : bugun;
        boolean bugunMu = hedef.equals(bugun);
        try {
            istemci.kasaYenile(hedef, bugunMu);
        } catch (PatronYanit.Hata h) {
            if (h.tur == PatronYanit.Tur.OTURUM_YOK) {
                throw h;
            }
            return h;
        }
        return ilk;
    }

    /**
     * Kokpit "Kasa · bugün net" kartı: yalnız kasa_acik=1, parola doğru ve bugünün kasa verisi varsa döner.
     * Veri yoksa ya da hesap hatasında null döner (kokpit bozulmaz).
     */
    static LinearLayout kokpitKasaKarti(Activity a, PatronDepo depo, KokpitModel k) {
        if (PatronEkran.cariHali(depo, k) != PatronEkran.CariHal.HAZIR) {
            return null;
        }
        String bugun = bugunKasaGunu(depo, k);
        KasaModel m = kasaModeli(depo, k, bugun);
        if (m == null) {
            return null;
        }
        try {
            return kartKur(a, m);
        } catch (RuntimeException | LinkageError e) {
            return null;
        }
    }

    private static LinearLayout kartKur(Activity a, KasaModel m) {
        LinearLayout card = YaghaneUi.card(a);
        LinearLayout basSatir = YaghaneUi.row(a);
        basSatir.addView(YaghaneUi.text(a, "KASA BUGÜN NET", 12, YaghaneUi.MUTED, true),
                new LinearLayout.LayoutParams(0, -2, 1));
        if (m.kapanis != null) {
            basSatir.addView(farkRozeti(a, m.kapanis));
        }
        card.addView(basSatir);
        int netRenk = m.toplam.net < 0L ? YaghaneUi.ORANGE : YaghaneUi.GREEN;
        String netYazi = CariModel.tlYaz(m.toplam.net);
        card.addView(YaghaneUi.text(a, netYazi, 30, netRenk, true), YaghaneUi.margins(a, -1, -2, 6));
        String alt = "Giren " + CariModel.tutarYaz(m.toplam.giris.toplam)
                + " · Çıkan " + CariModel.tutarYaz(m.toplam.cikis.toplam);
        if (m.tahminiNakit != null) {
            alt = alt + " · nakit " + CariModel.tlYaz(m.tahminiNakit);
        } else if (m.devir != null && m.devir.cozulemedi) {
            alt = alt + " · devir bilinmiyor";
        }
        card.addView(YaghaneUi.text(a, alt, 14, YaghaneUi.MUTED, false), YaghaneUi.margins(a, -1, -2, 4));
        card.addView(YaghaneUi.text(a, "Kasa defterine git ›", 16, YaghaneUi.GREEN, true),
                YaghaneUi.margins(a, -1, -2, 10));
        card.setContentDescription("Kasa bugün net " + netYazi + ". " + alt + ". Kasa defterine git.");
        card.setOnClickListener(v -> YaghaneUi.go(a, PatronKasaActivity.class));
        return card;
    }

    /** Gün sonu kapanışı fark rozeti: fark == 0 yeşil, fark != 0 turuncu (ORANGE). */
    static TextView farkRozeti(Activity a, KasaModel.Kapanis kp) {
        if (kp.cozulemedi) {
            return rozetKur(a, "Kapanış okunamadı", YaghaneUi.AMBER, YaghaneUi.AMBER_DIM);
        }
        if (kp.farkKurus == 0L) {
            return rozetKur(a, "Fark 0 TL", YaghaneUi.GREEN, YaghaneUi.GREEN_DIM);
        }
        return rozetKur(a, "Fark " + KasaModel.farkYaz(kp.farkKurus), YaghaneUi.ORANGE, YaghaneUi.ORANGE_DIM);
    }

    private static TextView rozetKur(Activity a, String metin, int renk, int zemin) {
        TextView b = YaghaneUi.text(a, metin, 12, renk, true);
        b.setGravity(Gravity.CENTER);
        b.setPadding(YaghaneUi.dp(a, 10), YaghaneUi.dp(a, 4), YaghaneUi.dp(a, 10), YaghaneUi.dp(a, 4));
        b.setBackground(YaghaneUi.round(a, zemin, 0, 10));
        b.setContentDescription(metin);
        return b;
    }
}
