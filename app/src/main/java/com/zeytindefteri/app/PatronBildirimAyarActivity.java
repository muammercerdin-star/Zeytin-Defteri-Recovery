package com.zeytindefteri.app;

import android.app.Activity;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.view.Gravity;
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
    /** Hat seçenekleri dar ekranda sağdan taşmasın diye iki satıra bölünür: ilk satırda bu kadar seçenek. */
    static final int HAT_ILK_SATIR = 3;
    private static final String IZIN = "android.permission.POST_NOTIFICATIONS";

    private PatronDepo depo;
    private SiraPatronIstemci istemci;
    private CheckBox acik;
    private CheckBox gece;
    private HatSecici hat;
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
        TextView geri = PatronEkran.geriDugmesi(this, "‹ Kokpit", "Kokpite dön", v -> finish());
        body.addView(geri, new LinearLayout.LayoutParams(-2, -2));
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
        hat = new HatSecici(this, HAT_DEGERLERI, HAT_ETIKETLERI, hatIndeksi(simdiki));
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
        k.setMinHeight(YaghaneUi.dp(this, 48));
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

    /**
     * Hat durma seçenekleri: tek seçimli çipler iki satırda (Kapalı · 30 · 60 / 90 · 120), her çip satırını eşit
     * paylaşır. YaghaneUi.Chooser yatay kayar ve dar ekranda "120 dk" kesik görünüyordu; görünüm ve renkler aynı.
     */
    static final class HatSecici {
        final LinearLayout view;
        private final String[] degerler;
        private final TextView[] cipler;
        private int secili;
        private Runnable degisince;

        HatSecici(Activity a, String[] degerler, String[] etiketler, int ilk) {
            this.degerler = degerler;
            this.cipler = new TextView[degerler.length];
            this.secili = ilk;
            view = new LinearLayout(a);
            view.setOrientation(LinearLayout.VERTICAL);
            LinearLayout satir = null;
            for (int i = 0; i < degerler.length; i++) {
                boolean satirBasi = i == 0 || i == HAT_ILK_SATIR;
                if (satirBasi) {
                    satir = YaghaneUi.row(a);
                    view.addView(satir, YaghaneUi.margins(a, -1, -2, i == 0 ? 0 : 8));
                }
                cipler[i] = cip(a, etiketler[i], i);
                int sol = satirBasi ? 0 : 8;
                satir.addView(cipler[i], YaghaneUi.weight(a, sol));
            }
            // İkinci satır ilk satırla aynı çip genişliğinde kalsın: eksik yerler boş tutulur.
            int bos = HAT_ILK_SATIR - (degerler.length - HAT_ILK_SATIR);
            for (int i = 0; i < bos && satir != null; i++) {
                TextView yer = new TextView(a);
                satir.addView(yer, YaghaneUi.weight(a, 8));
            }
            boya();
        }

        private TextView cip(Activity a, String etiket, int indeks) {
            TextView c = YaghaneUi.text(a, etiket, 14, YaghaneUi.MUTED, true);
            c.setGravity(Gravity.CENTER);
            c.setMinHeight(YaghaneUi.dp(a, 48));
            c.setMinWidth(YaghaneUi.dp(a, 48));
            int yatay = YaghaneUi.dp(a, 6);
            int dikey = YaghaneUi.dp(a, 9);
            c.setPadding(yatay, dikey, yatay, dikey);
            c.setOnClickListener(v -> select(indeks));
            return c;
        }

        void select(int indeks) {
            secili = indeks;
            boya();
            if (degisince != null) {
                degisince.run();
            }
        }

        void setOnChange(Runnable r) {
            degisince = r;
        }

        String value() {
            return degerler[secili];
        }

        private void boya() {
            for (int i = 0; i < cipler.length; i++) {
                boolean on = i == secili;
                TextView c = cipler[i];
                c.setTextColor(on ? YaghaneUi.GREEN : YaghaneUi.MUTED);
                c.setBackground(YaghaneUi.round(c.getContext(), on ? YaghaneUi.GREEN_DIM : YaghaneUi.CARD, on ? YaghaneUi.GREEN : YaghaneUi.LINE, 14));
                String etiket = c.getText().toString();
                c.setContentDescription(etiket + (on ? ", seçili" : ""));
            }
        }
    }
}
