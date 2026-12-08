package com.zeytindefteri.app;

import android.app.Activity;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.view.inputmethod.EditorInfo;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * Patron girişi: sira.zeytindefteri.tr'deki patron hesabının kullanıcı adı ve şifresi.
 * Şifre gizli alandadır, hiçbir yere kaydedilmez; istek bitince alan temizlenir.
 */
public final class PatronGirisActivity extends Activity {
    private EditText ad;
    private EditText sifre;
    private TextView hata;
    private TextView gir;
    private boolean bekliyor;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        RoleActivity.setLastView(this, UserRole.VIEW_MILL);
        LinearLayout body = PatronEkran.iskelet(this, -1);
        PatronEkran.baslik(this, body, "Patron Kokpiti", "Patron girişi");
        String aciklama = "sira.zeytindefteri.tr'deki patron hesabınız. Ofis panelinde \"Patron\" olarak "
                + "işaretlenen kullanıcı adı ve şifreyle girin.";
        TextView a = YaghaneUi.text(this, aciklama, 15, YaghaneUi.MUTED, false);
        a.setLineSpacing(0, 1.15f);
        body.addView(a, YaghaneUi.margins(this, -1, -2, 8));

        LinearLayout form = YaghaneUi.form(this);
        ad = YaghaneUi.field(this, "Kullanıcı adı", false);
        ad.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        ad.setImeOptions(EditorInfo.IME_ACTION_NEXT);
        String onceki = new PatronDepo(this).kullaniciAdi();
        if (onceki != null && !onceki.isEmpty()) {
            ad.setText(onceki);
        }
        YaghaneUi.addField(form, "Kullanıcı adı", ad);
        sifre = YaghaneUi.field(this, "Şifre", false);
        sifre.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        sifre.setImeOptions(EditorInfo.IME_ACTION_DONE);
        sifre.setOnEditorActionListener((v, actionId, event) -> {
            boolean tamam = actionId == EditorInfo.IME_ACTION_DONE || actionId == EditorInfo.IME_NULL;
            if (!tamam) {
                return false;
            }
            girisYap();
            return true;
        });
        YaghaneUi.addField(form, "Şifre", sifre);
        body.addView(form, YaghaneUi.margins(this, -1, -2, 14));

        hata = YaghaneUi.text(this, "", 15, YaghaneUi.CORAL, true);
        hata.setVisibility(TextView.GONE);
        body.addView(hata, YaghaneUi.margins(this, -1, -2, 12));

        gir = YaghaneUi.button(this, "Giriş yap", true, YaghaneUi.GREEN);
        gir.setTextSize(18);
        gir.setMinHeight(YaghaneUi.dp(this, 60));
        gir.setOnClickListener(v -> girisYap());
        body.addView(gir, YaghaneUi.margins(this, -1, -2, 16));

        TextView rol = YaghaneUi.text(this, "Kullanım şeklini değiştir ›", 15, YaghaneUi.GREEN, true);
        rol.setGravity(Gravity.CENTER_VERTICAL);
        rol.setMinHeight(YaghaneUi.dp(this, 48));
        int p = YaghaneUi.dp(this, 12);
        rol.setPadding(0, p, 0, p);
        rol.setOnClickListener(v -> RoleActivity.open(this, false));
        body.addView(rol, YaghaneUi.margins(this, -1, -2, 18));
    }

    private void girisYap() {
        if (bekliyor) {
            return;
        }
        String kullanici = ad.getText().toString().trim().toLowerCase(java.util.Locale.ROOT);
        String s = sifre.getText().toString();
        if (kullanici.isEmpty() || s.isEmpty()) {
            hataGoster("Kullanıcı adı ve şifreyi yazın.");
            return;
        }
        bekliyor = true;
        gir.setText("Giriş yapılıyor…");
        hata.setVisibility(TextView.GONE);
        PatronDepo depo = new PatronDepo(this);
        SiraPatronIstemci istemci = new SiraPatronIstemci(depo);
        SiraPatronIstemci.calistir(() -> istemci.giris(kullanici, s), (g, h) -> {
            bekliyor = false;
            gir.setText("Giriş yap");
            if (isFinishing()) {
                sifre.setText("");
                return;
            }
            if (h != null) {
                if (h.tur == PatronYanit.Tur.GIRIS_HATALI) {
                    sifre.setText("");
                }
                hataGoster(h.getMessage());
                return;
            }
            sifre.setText("");
            // Faz 3: bildirim açıksa (ve izin varsa) bu telefon patron bildirimine kaydedilir; hata sessizdir.
            PatronBildirimKayit.kaydet(this, true, null);
            if (depo.sir() == null && !depo.parolaAtlandi()) {
                PatronEkran.parolaEkrani(this);
                finish();
                return;
            }
            PatronEkran.kokpiteDon(this);
        });
    }

    private void hataGoster(String mesaj) {
        hata.setText(mesaj);
        hata.setVisibility(TextView.VISIBLE);
    }
}
