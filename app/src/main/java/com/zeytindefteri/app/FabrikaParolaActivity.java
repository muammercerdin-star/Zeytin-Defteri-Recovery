package com.zeytindefteri.app;

import android.app.Activity;
import android.os.Bundle;
import android.text.InputType;
import android.view.WindowManager;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.Arrays;

/**
 * Fabrika parolası (FLAG_SECURE: ekran görüntüsü ve son uygulamalar önizlemesi alınamaz).
 * Parola ofis panelindeki "Fabrika anahtarı" kartından ya da basılı yedekten yazılır. Basılı yedek uyarısı
 * zorunludur: "Basılı yedeğim var" işaretlenmeden kaydedilemez. Parola doğrulanınca (iz eşleşmesi) sır
 * Keystore ile saklanır; parolanın kendisi saklanmaz. "Şimdilik atla" ile isimler "Kod …" olarak görünür.
 */
public final class FabrikaParolaActivity extends Activity {
    static final String UYARI = "Fabrika parolasının basılı bir yedeğini ofiste güvenli bir yerde saklayın. "
            + "Kaybolursa müşteri isimleri ve ileride kasa kayıtları okunamaz.";

    private PatronDepo depo;
    private EditText parola;
    private CheckBox yedek;
    private TextView kaydet;
    private TextView durum;
    private String sunucuIzi;
    private boolean izHazir;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE);
        depo = new PatronDepo(this);
        if (!depo.oturumVar()) {
            PatronEkran.giriseDon(this);
            return;
        }
        LinearLayout body = PatronEkran.iskelet(this, -1);
        String fabrika = depo.fabrikaAd();
        PatronEkran.baslik(this, body, fabrika == null || fabrika.isEmpty() ? "Patron Kokpiti" : fabrika, "Fabrika parolası");
        String aciklama = "Müşteri isimleri sunucuda şifreli durur; bu telefonda görmek için fabrika parolası gerekir. "
                + "Parolayı ofis panelindeki \"Fabrika anahtarı\" kartından ya da basılı yedekten yazın.";
        TextView a = YaghaneUi.text(this, aciklama, 15, YaghaneUi.MUTED, false);
        a.setLineSpacing(0, 1.15f);
        body.addView(a, YaghaneUi.margins(this, -1, -2, 8));

        LinearLayout uyari = YaghaneUi.card(this);
        uyari.setBackground(YaghaneUi.round(this, YaghaneUi.AMBER_DIM, YaghaneUi.AMBER, 18));
        uyari.addView(YaghaneUi.text(this, "⚠ Basılı yedek", 16, YaghaneUi.AMBER, true));
        TextView u = YaghaneUi.text(this, UYARI, 15, YaghaneUi.TEXT, false);
        u.setLineSpacing(0, 1.15f);
        uyari.addView(u, YaghaneUi.margins(this, -1, -2, 6));
        yedek = new CheckBox(this);
        yedek.setText("Basılı yedeğim var");
        yedek.setTextSize(16);
        yedek.setTextColor(YaghaneUi.TEXT);
        yedek.setOnCheckedChangeListener((b, isaretli) -> dugmeyiGuncelle());
        uyari.addView(yedek, YaghaneUi.margins(this, -1, -2, 8));
        body.addView(uyari, YaghaneUi.margins(this, -1, -2, 14));

        LinearLayout form = YaghaneUi.form(this);
        parola = YaghaneUi.field(this, "XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-X", false);
        int tur = InputType.TYPE_CLASS_TEXT
                | InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD
                | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
                | InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS;
        parola.setInputType(tur);
        YaghaneUi.addField(form, "Fabrika parolası", parola);
        body.addView(form, YaghaneUi.margins(this, -1, -2, 14));

        durum = YaghaneUi.text(this, "", 15, YaghaneUi.CORAL, true);
        durum.setVisibility(TextView.GONE);
        body.addView(durum, YaghaneUi.margins(this, -1, -2, 10));

        kaydet = YaghaneUi.button(this, "Parolayı kaydet", true, YaghaneUi.GREEN);
        kaydet.setTextSize(18);
        kaydet.setMinHeight(YaghaneUi.dp(this, 60));
        kaydet.setOnClickListener(v -> kaydet());
        body.addView(kaydet, YaghaneUi.margins(this, -1, -2, 14));

        TextView atla = YaghaneUi.button(this, "Şimdilik atla (isimler kodla görünür)", false, YaghaneUi.MUTED);
        atla.setOnClickListener(v -> {
            depo.parolaAtla(true);
            PatronEkran.kokpiteDon(this);
        });
        body.addView(atla, YaghaneUi.margins(this, -1, -2, 10));
        dugmeyiGuncelle();
        izGetir();
    }

    @Override
    protected void onPause() {
        // Parola ekranda kalmasın (FLAG_SECURE'a ek).
        if (parola != null && isFinishing()) {
            parola.setText("");
        }
        super.onPause();
    }

    private void dugmeyiGuncelle() {
        boolean hazir = yedek != null && yedek.isChecked();
        kaydet.setEnabled(hazir);
        kaydet.setAlpha(hazir ? 1f : 0.45f);
    }

    /**
     * Sunucudaki anahtar izi her açılışta sunucudan taze alınır: ofiste "Anahtarı yenile" yapıldıysa önbellekteki
     * eski iz doğru parolayı reddettirirdi. Önbelleğe yalnız sunucuya ulaşılamazsa bakılır.
     */
    private void izGetir() {
        durumYaz("Fabrika bilgisi alınıyor…", YaghaneUi.MUTED);
        SiraPatronIstemci istemci = new SiraPatronIstemci(depo);
        SiraPatronIstemci.calistir(() -> istemci.kokpit(null), (json, h) -> {
            if (isFinishing()) {
                return;
            }
            if (h != null && h.tur == PatronYanit.Tur.OTURUM_YOK) {
                PatronEkran.giriseDon(this);
                return;
            }
            if (h != null) {
                izOnbellektenAyarla(h.getMessage());
                return;
            }
            durum.setVisibility(TextView.GONE);
            izAyarla(KokpitModel.oku(json));
        });
    }

    /** Sunucuya ulaşılamadığında son kayıtlı kokpitteki izi kullanır; o da yoksa hatayı gösterir. */
    private void izOnbellektenAyarla(String hata) {
        PatronDepo.Onbellek o = depo.kokpitOnbellek();
        KokpitModel k = o == null ? null : KokpitModel.oku(o.json);
        if (k == null) {
            durumYaz(hata, YaghaneUi.CORAL);
            return;
        }
        durum.setVisibility(TextView.GONE);
        izAyarla(k);
    }

    private void izAyarla(KokpitModel k) {
        sunucuIzi = k == null ? null : k.anahtarIzi;
        izHazir = true;
        if (sunucuIzi == null) {
            durumYaz("Bu fabrikada ofis panelinde fabrika anahtarı henüz kurulmamış. Şimdilik atlayabilirsiniz.",
                    YaghaneUi.AMBER);
        }
    }

    private void kaydet() {
        if (!yedek.isChecked()) {
            durumYaz("Önce \"Basılı yedeğim var\" kutusunu işaretleyin.", YaghaneUi.CORAL);
            return;
        }
        if (!izHazir) {
            durumYaz("Fabrika bilgisi henüz alınamadı. İnternet bağlantısını kontrol edip yeniden açın.", YaghaneUi.CORAL);
            return;
        }
        byte[] sir = FabrikaAnahtari.parolaOku(parola.getText().toString());
        if (sir == null) {
            durumYaz("Parola hatalı (bir harf yanlış olabilir).", YaghaneUi.CORAL);
            return;
        }
        try {
            if (!FabrikaAnahtari.izTutar(sir, depo.kisaAd(), sunucuIzi)) {
                durumYaz("Bu parola bu fabrikanın değil.", YaghaneUi.CORAL);
                return;
            }
            boolean kalici = depo.sirKaydet(sir);
            parola.setText("");
            if (!kalici) {
                YaghaneUi.toast(this, "Bu telefonda güvenli saklama kullanılamadı; parola uygulama kapanana kadar hatırlanır.");
            }
            PatronEkran.kokpiteDon(this);
        } finally {
            Arrays.fill(sir, (byte) 0);
        }
    }

    private void durumYaz(String mesaj, int renk) {
        durum.setText(mesaj);
        durum.setTextColor(renk);
        durum.setVisibility(TextView.VISIBLE);
    }
}
