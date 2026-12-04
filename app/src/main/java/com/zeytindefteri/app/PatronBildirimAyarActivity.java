package com.zeytindefteri.app;

import android.app.Activity;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.widget.CheckBox;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * Daha Fazla → Bildirimler (Faz 3). Patron bildirimlerini açar/kapatır, gece ayarını ve hat durma uyarısını seçer.
 * - Bildirimler: açınca (Android 13+ izin istenir) bu telefon /patron/cihaz'a kaydedilir; kapatınca kayıt silinir.
 * - Gece de bildir (22:00–05:00): varsayılan açık; kayıt gece alanıyla yenilenir.
 * - Hat durma uyarısı: Kapalı / 30 / 60 / 90 / 120 dk → /patron/ayar (fabrikanın ayarı; ofis ekranında yok).
 * Ağ hataları mevcut hata eşlemesiyle (PatronYanit) gösterilir. exported=false.
 */
public final class PatronBildirimAyarActivity extends Activity {
    static final int IZIN_ISTEGI = 7301;
    static final String[] HAT_DEGERLERI = {"", "30", "60", "90", "120"};
    static final String[] HAT_ETIKETLERI = {"Kapalı", "30 dk", "60 dk", "90 dk", "120 dk"};
    private static final String IZIN = "android.permission.POST_NOTIFICATIONS";

    private PatronDepo depo;
    private SiraPatronIstemci istemci;
    private CheckBox acik;
    private CheckBox gece;
    private YaghaneUi.Chooser hat;
    private TextView durum;
    private TextView hatNotu;
    private boolean yukleniyor;
    private boolean kendiDegisiklik;
    /** Bu ekranda sunucuya yazılan son hat eşiği (kokpit önbelleği bir sonraki yenilemede tazelenir). */
    private boolean sonYazilanVar;
    private Integer sonYazilan;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        depo = new PatronDepo(this);
        if (!depo.oturumVar()) {
            PatronEkran.giriseDon(this);
            return;
        }
        istemci = new SiraPatronIstemci(depo);
        ciz();
    }

    private void ciz() {
        LinearLayout body = PatronEkran.iskelet(this, -1);
        TextView geri = YaghaneUi.text(this, "‹ Kokpit", 16, YaghaneUi.GREEN, true);
        int p = YaghaneUi.dp(this, 8);
        geri.setPadding(0, p, 0, p);
        geri.setOnClickListener(v -> finish());
        body.addView(geri);
        PatronEkran.baslik(this, body, "Patron Kokpiti", "Bildirimler");

        String aciklama = "Ofiste iptal, kilo değişikliği, düşük randıman ya da hat durunca bu telefona haber gelir. "
                + "Bildirimin içeriği Google'dan geçmez; telefon uyarıyı kendi bağlantısıyla çeker.";
        body.addView(PatronEkran.bilgiKarti(this, "Yağhane uyarıları", aciklama), YaghaneUi.margins(this, -1, -2, 12));

        LinearLayout kart = YaghaneUi.card(this);
        acik = onayKutusu("Bildirimler");
        acik.setChecked(depo.bildirimAcik() && PatronBildirim.izinVar(this));
        acik.setOnCheckedChangeListener((v, secili) -> acikDegisti(secili));
        kart.addView(acik);
        gece = onayKutusu("Gece de bildir (22:00–05:00)");
        gece.setChecked(depo.geceBildir());
        gece.setOnCheckedChangeListener((v, secili) -> geceDegisti(secili));
        kart.addView(gece, YaghaneUi.margins(this, -1, -2, 8));
        String geceNotu = "Kapalıyken gece olan uyarılar bildirilmez; sabah kokpitte görünür.";
        kart.addView(YaghaneUi.text(this, geceNotu, 13, YaghaneUi.MUTED, false), YaghaneUi.margins(this, -1, -2, 4));
        body.addView(kart, YaghaneUi.margins(this, -1, -2, 12));

        LinearLayout hatKart = YaghaneUi.card(this);
        hatKart.addView(YaghaneUi.text(this, "Hat durma uyarısı", 17, YaghaneUi.TEXT, true));
        String hatAciklama = "Sırada müşteri varken hat seçilen süre boyunca hareketsiz kalırsa (başlatma ya da bitirme "
                + "yoksa) uyarı gelir. Duraklatılmış sırada uyarı gelmez.";
        TextView ha = YaghaneUi.text(this, hatAciklama, 14, YaghaneUi.MUTED, false);
        hatKart.addView(ha, YaghaneUi.margins(this, -1, -2, 6));
        Integer simdiki = kayitliHatEsigi();
        hat = YaghaneUi.chooser(this, HAT_DEGERLERI, HAT_ETIKETLERI, hatIndeksi(simdiki));
        hat.setOnChange(this::hatDegisti);
        hatKart.addView(hat.view, YaghaneUi.margins(this, -1, -2, 10));
        hatNotu = YaghaneUi.text(this, hatNotuMetni(simdiki), 13, YaghaneUi.MUTED, false);
        hatKart.addView(hatNotu, YaghaneUi.margins(this, -1, -2, 6));
        body.addView(hatKart, YaghaneUi.margins(this, -1, -2, 12));

        durum = YaghaneUi.text(this, "", 14, YaghaneUi.AMBER, true);
        durum.setVisibility(TextView.GONE);
        body.addView(durum, YaghaneUi.margins(this, -1, -2, 12));
    }

    private CheckBox onayKutusu(String etiket) {
        CheckBox k = new CheckBox(this);
        k.setText(etiket);
        k.setTextColor(YaghaneUi.TEXT);
        k.setTextSize(16);
        return k;
    }

    // ------------------------------------------------------------------ bildirimler açık / kapalı

    private void acikDegisti(boolean secili) {
        if (kendiDegisiklik) {
            return;
        }
        if (!secili) {
            depo.bildirimAcikYaz(false);
            PatronBildirim.kapat(this);
            SiraPatronIstemci.calistir(() -> {
                PatronBildirimKayit.silArkaPlanda(depo, istemci);
                return Boolean.TRUE;
            }, (tamam, hata) -> sonucGoster(hata, "Bildirimler kapatıldı."));
            return;
        }
        if (!PatronBildirim.izinVar(this)) {
            requestPermissions(new String[] {IZIN}, IZIN_ISTEGI);
            return;
        }
        ac();
    }

    @Override
    public void onRequestPermissionsResult(int istek, String[] izinler, int[] sonuclar) {
        super.onRequestPermissionsResult(istek, izinler, sonuclar);
        if (istek != IZIN_ISTEGI) {
            return;
        }
        boolean verildi = sonuclar.length > 0 && sonuclar[0] == PackageManager.PERMISSION_GRANTED;
        if (verildi) {
            ac();
            return;
        }
        kutuyuAyarla(acik, false);
        mesaj("Bildirim izni verilmedi. Telefonun Ayarlar → Uygulamalar bölümünden açabilirsiniz.");
    }

    private void ac() {
        depo.bildirimAcikYaz(true);
        PatronBildirim.kanalKur(this);
        mesaj("Kaydediliyor…");
        PatronBildirimKayit.kaydet(this, true, (tamam, hata) -> sonucGoster(hata, "Bildirimler açık."));
    }

    // ------------------------------------------------------------------ gece

    private void geceDegisti(boolean secili) {
        if (kendiDegisiklik) {
            return;
        }
        depo.geceBildirYaz(secili);
        if (!PatronBildirimKayit.kayitYapilir(this, depo)) {
            return;
        }
        PatronBildirimKayit.kaydet(this, true, (tamam, hata) -> sonucGoster(hata, secili ? "Gece de bildirilecek." : "Gece bildirilmeyecek."));
    }

    // ------------------------------------------------------------------ hat durma uyarısı

    private void hatDegisti() {
        if (yukleniyor || kendiDegisiklik) {
            return;
        }
        Integer once = kayitliHatEsigi();
        String deger = hat.value();
        Integer yeni = deger.isEmpty() ? null : Integer.valueOf(deger);
        yukleniyor = true;
        mesaj("Kaydediliyor…");
        SiraPatronIstemci.calistir(() -> istemci.hatEsigiYaz(yeni), (yazilan, hata) -> {
            yukleniyor = false;
            if (isFinishing()) {
                return;
            }
            if (hata != null) {
                if (hata.tur == PatronYanit.Tur.OTURUM_YOK) {
                    PatronEkran.giriseDon(this);
                    return;
                }
                kendiDegisiklik = true;
                hat.select(hatIndeksi(once));
                kendiDegisiklik = false;
                mesaj(hata.getMessage());
                return;
            }
            hatEsigiSakla(yazilan);
            hatNotu.setText(hatNotuMetni(yazilan));
            mesaj(yazilan == null ? "Hat durma uyarısı kapalı." : "Hat " + yazilan + " dakika durursa uyarı gelecek.");
        });
    }

    /** Hat eşiği (null = kapalı): bu ekranda yazılan son değer, yoksa kokpit önbelleğindeki. */
    private Integer kayitliHatEsigi() {
        if (sonYazilanVar) {
            return sonYazilan;
        }
        PatronDepo.Onbellek ob = depo.kokpitOnbellek();
        KokpitModel k = ob == null ? null : KokpitModel.oku(ob.json);
        return k == null ? null : k.hatEsikDk;
    }

    private void hatEsigiSakla(Integer dakika) {
        sonYazilanVar = true;
        sonYazilan = dakika;
    }

    /** Seçenek indeksi. Listede olmayan bir değerde (ör. 45) "Kapalı" çipi seçili görünür; altındaki not gerçek değeri yazar. */
    static int hatIndeksi(Integer dakika) {
        if (dakika == null) {
            return 0;
        }
        for (int i = 1; i < HAT_DEGERLERI.length; i++) {
            if (HAT_DEGERLERI[i].equals(String.valueOf(dakika))) {
                return i;
            }
        }
        return 0;
    }

    static String hatNotuMetni(Integer dakika) {
        if (dakika == null) {
            return "Şu an kapalı.";
        }
        return "Şu an: " + dakika + " dakika.";
    }

    // ------------------------------------------------------------------ yardımcılar

    private void sonucGoster(PatronYanit.Hata hata, String basari) {
        if (isFinishing()) {
            return;
        }
        if (hata == null) {
            mesaj(basari);
            return;
        }
        if (hata.tur == PatronYanit.Tur.OTURUM_YOK) {
            PatronEkran.giriseDon(this);
            return;
        }
        mesaj(hata.getMessage());
    }

    private void kutuyuAyarla(CheckBox k, boolean secili) {
        kendiDegisiklik = true;
        k.setChecked(secili);
        kendiDegisiklik = false;
    }

    private void mesaj(String metin) {
        durum.setText(metin);
        durum.setVisibility(TextView.VISIBLE);
    }
}
