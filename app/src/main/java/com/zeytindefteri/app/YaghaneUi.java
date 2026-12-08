package com.zeytindefteri.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.database.sqlite.SQLiteDatabase;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import java.text.NumberFormat;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Yağhane (fabrika) ekranlarının ortak görsel yardımcıları: palet, kart/buton/rozet, TL/kg/litre biçimleri,
 * form diyaloğu, seçim çipleri ve 5 sekmeli sabit alt menü (Kokpit · Defter · Cari · Kasa · Daha Fazla).
 * İş kuralı içermez; kayıtlar YaghaneQueue ve YaghaneFinance üzerinden yazılır.
 */
public final class YaghaneUi {
    public static final int BG = Color.parseColor("#050F16");
    public static final int CARD = Color.parseColor("#0F2230");
    public static final int LINE = Color.parseColor("#2A4452");
    public static final int TEXT = Color.parseColor("#FFFFFF");
    public static final int MUTED = Color.parseColor("#A9BAB6");
    public static final int GREEN = Color.parseColor("#8BE06A");
    public static final int AMBER = Color.parseColor("#F2C35B");
    public static final int CORAL = Color.parseColor("#E86F5C");
    public static final int GREEN_DIM = Color.parseColor("#1E3D2C");
    public static final int AMBER_DIM = Color.parseColor("#3A3018");
    /** T3b: cari borç (B) tutarları ve "Borçta" rozeti. */
    public static final int ORANGE = Color.parseColor("#F0A15A");
    public static final int ORANGE_DIM = Color.parseColor("#3D2618");
    /** T3b: nötr rozet zemini ("Teslim edilmedi", "Cari kaydı yok"). */
    public static final int CARD_LIGHT = Color.parseColor("#1B3341");
    private static final int NAV_BG = Color.parseColor("#0A1A24");
    private static final int NAV_LINE = Color.parseColor("#1B3341");

    public static final int TAB_HOME = 0;
    public static final int TAB_LEDGER = 1;
    public static final int TAB_CARI = 2;
    public static final int TAB_KASA = 3;

    static final Locale TR = new Locale("tr", "TR");

    private YaghaneUi() {
    }

    // ------------------------------------------------------------------ veri erişimi

    /** Yazılabilir veritabanı; yağhane tabloları yoksa kurulur. */
    public static SQLiteDatabase open(DatabaseHelper helper) {
        SQLiteDatabase w = helper.getWritableDatabase();
        YaghaneQueue.ensure(w);
        YaghaneFinance.ensure(w);
        return w;
    }

    /** Etkin hesap (yağhane) kimliği; yoksa "". */
    public static String owner(DatabaseHelper helper) {
        String o = helper.getActiveOwnerUid();
        return o == null ? "" : o;
    }

    /** Bugün (yyyy-MM-dd). */
    public static String today() {
        SimpleDateFormat iso = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
        return iso.format(new Date());
    }

    /** Üst başlık tarihi: "4 Aralık 2026 · Cuma". */
    public static String headerDate() {
        SimpleDateFormat f = new SimpleDateFormat("d MMMM yyyy · EEEE", TR);
        return f.format(new Date());
    }

    // ------------------------------------------------------------------ biçimler

    static String num(double v, int maxFraction) {
        NumberFormat f = NumberFormat.getNumberInstance(TR);
        f.setMinimumFractionDigits(0);
        f.setMaximumFractionDigits(maxFraction);
        return f.format(v);
    }

    /** "12.450 ₺" (kuruş varsa iki hane). */
    public static String tl(double v) {
        return num(v, 2) + " ₺";
    }

    /** "+12.450 ₺" / "-1.750 ₺". */
    public static String signedTl(double v) {
        String sign = v < 0 ? "-" : "+";
        return sign + tl(Math.abs(v));
    }

    /** "12.400 kg". */
    public static String kg(double v) {
        return num(v, 1) + " kg";
    }

    /** "85,5 lt". */
    public static String litre(double v) {
        return num(v, 1) + " lt";
    }

    /**
     * Elle yazılan sayıyı okur: "12400", "12.400", "12 400", "85,5", "1.250,75". Okunamazsa NaN.
     * Virgül varsa ondalık virgüldür; yalnız nokta varsa ve binlik düzenindeyse ("12.400") binlik sayılır.
     */
    public static double parseNumber(String raw) {
        if (raw == null) {
            return Double.NaN;
        }
        String s = raw.trim().replace(" ", "");
        if (s.isEmpty()) {
            return Double.NaN;
        }
        if (s.contains(",")) {
            s = s.replace(".", "");
            s = s.replace(',', '.');
        } else if (s.matches("\\d{1,3}(\\.\\d{3})+")) {
            s = s.replace(".", "");
        }
        try {
            return Double.parseDouble(s);
        } catch (NumberFormatException e) {
            return Double.NaN;
        }
    }

    /** "3 Box" → 3; sayı yoksa 0. */
    public static int leadingCount(String label) {
        if (label == null) {
            return 0;
        }
        String t = label.trim();
        int end = 0;
        while (end < t.length() && Character.isDigit(t.charAt(end)) && end < 6) {
            end++;
        }
        if (end == 0) {
            return 0;
        }
        return Integer.parseInt(t.substring(0, end));
    }

    // ------------------------------------------------------------------ etiketler

    public static String statusLabel(String status) {
        if (YaghaneQueue.WEIGHING_1.equals(status)) {
            return "1. TARTIM";
        }
        if (YaghaneQueue.QUEUED.equals(status)) {
            return "SIRADA";
        }
        if (YaghaneQueue.PRESSING.equals(status)) {
            return "SIKIMDA (TV)";
        }
        if (YaghaneQueue.READY.equals(status)) {
            return "YAĞI HAZIR";
        }
        if (YaghaneQueue.DONE.equals(status)) {
            return "TESLİM";
        }
        return "İPTAL";
    }

    public static int statusColor(String status) {
        if (YaghaneQueue.WEIGHING_1.equals(status)) {
            return MUTED;
        }
        if (YaghaneQueue.READY.equals(status)) {
            return AMBER;
        }
        if (YaghaneQueue.CANCELLED.equals(status)) {
            return CORAL;
        }
        return GREEN;
    }

    public static String typeLabel(String type) {
        if (YaghaneQueue.TYPE_BOX.equals(type)) {
            return "Box";
        }
        if (YaghaneQueue.TYPE_CUVAL.equals(type)) {
            return "Çuval";
        }
        return "Dökme";
    }

    public static String kindLabel(String kind) {
        switch (kind == null ? "" : kind) {
            case YaghaneFinance.SIKIM_ALACAK:
                return "Sıkım ücreti";
            case YaghaneFinance.SIKIM_TAHSILAT:
                return "Sıkım tahsilatı";
            case YaghaneFinance.DOKME_SATIS:
                return "Dökme yağ satışı";
            case YaghaneFinance.PIRINA_SATIS:
                return "Pirina satışı";
            case YaghaneFinance.YAG_ALIMI:
                return "Fabrikaya yağ alımı";
            case YaghaneFinance.TAHSILAT_GIRIS:
                return "Cari tahsilat";
            case YaghaneFinance.MASRAF_CIKIS:
                return "Masraf";
            default:
                return kind;
        }
    }

    public static String channelLabel(String channel) {
        switch (channel == null ? "" : channel) {
            case YaghaneFinance.NAKIT:
                return "Nakit";
            case YaghaneFinance.IBAN:
                return "IBAN";
            case YaghaneFinance.POS:
                return "POS";
            case YaghaneFinance.HAK_YAG:
                return "Hak yağ";
            case YaghaneFinance.VERESIYE:
                return "Veresiye";
            default:
                return channel;
        }
    }

    // ------------------------------------------------------------------ görünüm parçaları

    public static int dp(Context c, int v) {
        float density = c.getResources().getDisplayMetrics().density;
        return Math.round(v * density);
    }

    public static TextView text(Context c, String v, int sp, int color, boolean bold) {
        TextView t = new TextView(c);
        t.setText(v);
        t.setTextSize(sp);
        t.setTextColor(color);
        if (bold) {
            t.setTypeface(Typeface.DEFAULT_BOLD);
        }
        return t;
    }

    public static GradientDrawable round(Context c, int fill, int stroke, int radiusDp) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(fill);
        g.setCornerRadius(dp(c, radiusDp));
        if (stroke != 0) {
            g.setStroke(Math.max(1, dp(c, 1)), stroke);
        }
        return g;
    }

    /** w/h: piksel ya da -1 (MATCH_PARENT) / -2 (WRAP_CONTENT); topDp: üst boşluk (dp). */
    public static LinearLayout.LayoutParams margins(Context c, int w, int h, int topDp) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(w, h);
        lp.topMargin = dp(c, topDp);
        return lp;
    }

    /** Yan yana eşit genişlik; araya leftDp boşluk. */
    public static LinearLayout.LayoutParams weight(Context c, int leftDp) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, -2, 1);
        lp.leftMargin = dp(c, leftDp);
        return lp;
    }

    public static LinearLayout card(Context c) {
        LinearLayout card = new LinearLayout(c);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(c, 16), dp(c, 14), dp(c, 16), dp(c, 14));
        card.setBackground(round(c, CARD, LINE, 18));
        return card;
    }

    public static LinearLayout row(Context c) {
        LinearLayout r = new LinearLayout(c);
        r.setOrientation(LinearLayout.HORIZONTAL);
        r.setGravity(Gravity.CENTER_VERTICAL);
        return r;
    }

    /** Dolu (filled) ya da çerçeveli buton. */
    public static TextView button(Context c, String label, boolean filled, int color) {
        TextView b = text(c, label, 16, filled ? BG : color, true);
        b.setGravity(Gravity.CENTER);
        b.setPadding(dp(c, 12), dp(c, 12), dp(c, 12), dp(c, 12));
        b.setMinHeight(dp(c, 52));
        if (filled) {
            b.setBackground(round(c, color, 0, 16));
        } else {
            b.setBackground(round(c, CARD, color, 16));
        }
        b.setContentDescription(label);
        return b;
    }

    public static TextView badge(Context c, String label, int color) {
        TextView b = text(c, label, 11, color, true);
        b.setGravity(Gravity.CENTER);
        b.setPadding(dp(c, 8), dp(c, 3), dp(c, 8), dp(c, 3));
        b.setBackground(round(c, BG, color, 10));
        return b;
    }

    /** Başlık + alt satır + ok işaretli dokunulabilir kart. */
    public static LinearLayout navCard(Context c, String title, String sub, View.OnClickListener click) {
        LinearLayout card = card(c);
        LinearLayout line = row(c);
        LinearLayout texts = new LinearLayout(c);
        texts.setOrientation(LinearLayout.VERTICAL);
        texts.addView(text(c, title, 17, TEXT, true));
        texts.addView(text(c, sub, 13, MUTED, false), margins(c, -1, -2, 3));
        line.addView(texts, new LinearLayout.LayoutParams(0, -2, 1));
        line.addView(text(c, "›", 24, GREEN, true));
        card.addView(line);
        card.setMinimumHeight(dp(c, 48));
        card.setOnClickListener(click);
        card.setContentDescription(title + ". " + sub);
        return card;
    }

    /** Küçük başlıklı değer kutusu (özet kartları için). */
    public static LinearLayout statBox(Context c, String label, String value, int color) {
        LinearLayout box = card(c);
        box.addView(text(c, label, 11, MUTED, true));
        TextView v = text(c, value, 20, color, true);
        box.addView(v, margins(c, -1, -2, 6));
        box.setContentDescription(label + ": " + value);
        return box;
    }

    public static EditText field(Context c, String hint, boolean number) {
        EditText e = new EditText(c);
        e.setHint(hint);
        if (number) {
            e.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL);
        } else {
            e.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_WORDS);
        }
        e.setTextColor(TEXT);
        e.setHintTextColor(MUTED);
        e.setTextSize(17);
        e.setSingleLine(true);
        e.setPadding(dp(c, 12), 0, dp(c, 12), 0);
        e.setBackground(round(c, CARD, LINE, 12));
        e.setMinHeight(dp(c, 50));
        return e;
    }

    public static EditText phoneField(Context c, String hint) {
        EditText e = field(c, hint, false);
        e.setInputType(InputType.TYPE_CLASS_PHONE);
        return e;
    }

    /** Diyalog gövdesi: dikey, kenar boşluklu. */
    public static LinearLayout form(Context c) {
        LinearLayout f = new LinearLayout(c);
        f.setOrientation(LinearLayout.VERTICAL);
        f.setPadding(dp(c, 20), dp(c, 8), dp(c, 20), dp(c, 4));
        return f;
    }

    /** Forma etiketli alan ekler. */
    public static void addField(LinearLayout form, String label, View input) {
        Context c = form.getContext();
        form.addView(text(c, label, 13, MUTED, true), margins(c, -1, -2, 12));
        form.addView(input, margins(c, -1, -2, 6));
    }

    // ------------------------------------------------------------------ seçim çipleri

    /** Tek seçimli çip dizisi (Dökme / Box / Çuval gibi). */
    public static final class Chooser {
        public final HorizontalScrollView view;
        private final String[] values;
        private final TextView[] chips;
        private int selected;
        private Runnable onChange;

        Chooser(Context c, String[] values, String[] labels, int initial) {
            this.values = values;
            this.chips = new TextView[values.length];
            this.selected = initial;
            view = new HorizontalScrollView(c);
            view.setHorizontalScrollBarEnabled(false);
            LinearLayout line = row(c);
            for (int i = 0; i < values.length; i++) {
                final int k = i;
                TextView chip = text(c, labels[i], 14, MUTED, true);
                chip.setGravity(Gravity.CENTER);
                chip.setMinHeight(dp(c, 48));
                chip.setMinWidth(dp(c, 48));
                chip.setPadding(dp(c, 14), dp(c, 10), dp(c, 14), dp(c, 10));
                chip.setOnClickListener(v -> select(k));
                chips[i] = chip;
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-2, -2);
                lp.rightMargin = dp(c, 8);
                line.addView(chip, lp);
            }
            view.addView(line);
            paint();
        }

        public void select(int index) {
            selected = index;
            paint();
            if (onChange != null) {
                onChange.run();
            }
        }

        public void setOnChange(Runnable r) {
            onChange = r;
        }

        public String value() {
            return values[selected];
        }

        public int index() {
            return selected;
        }

        private void paint() {
            for (int i = 0; i < chips.length; i++) {
                boolean on = i == selected;
                Context c = chips[i].getContext();
                chips[i].setTextColor(on ? GREEN : MUTED);
                chips[i].setBackground(round(c, on ? GREEN_DIM : CARD, on ? GREEN : LINE, 14));
                String label = chips[i].getText().toString();
                chips[i].setContentDescription(label + (on ? ", seçili" : ""));
            }
        }
    }

    public static Chooser chooser(Context c, String[] values, String[] labels, int initial) {
        return new Chooser(c, values, labels, initial);
    }

    // ------------------------------------------------------------------ diyaloglar

    /** Formun "Kaydet" işi: null dönerse diyalog kapanır, dönen metin hata olarak gösterilir ve form açık kalır. */
    public interface Submit {
        String run();
    }

    public static void toast(Context c, String msg) {
        Toast.makeText(c, msg, Toast.LENGTH_LONG).show();
    }

    /** Doğrulamalı form diyaloğu: hatalı girişte kapanmaz. */
    public static AlertDialog formDialog(Activity a, String title, View content, String okLabel, Submit submit) {
        android.widget.ScrollView scroll = new android.widget.ScrollView(a);
        scroll.addView(content);
        final AlertDialog dialog = new AlertDialog.Builder(a)
                .setTitle(title)
                .setView(scroll)
                .setPositiveButton(okLabel, null)
                .setNegativeButton("Vazgeç", null)
                .create();
        dialog.setOnShowListener(d -> {
            Button ok = dialog.getButton(AlertDialog.BUTTON_POSITIVE);
            ok.setOnClickListener(v -> {
                String error = submit.run();
                if (error == null) {
                    dialog.dismiss();
                } else {
                    toast(a, error);
                }
            });
        });
        dialog.show();
        return dialog;
    }

    public static void confirm(Activity a, String title, String message, String okLabel, Runnable yes) {
        new AlertDialog.Builder(a)
                .setTitle(title)
                .setMessage(message)
                .setPositiveButton(okLabel, (d, w) -> yes.run())
                .setNegativeButton("Vazgeç", null)
                .show();
    }

    public static void info(Activity a, String title, String message) {
        new AlertDialog.Builder(a)
                .setTitle(title)
                .setMessage(message)
                .setPositiveButton("Tamam", null)
                .show();
    }

    // ------------------------------------------------------------------ alt menü

    /** 5 sekmeli sabit alt menü. selected: TAB_HOME / TAB_LEDGER / TAB_CARI / TAB_KASA. */
    public static View bottomNav(Activity a, int selected) {
        LinearLayout nav = new LinearLayout(a);
        nav.setGravity(Gravity.CENTER_VERTICAL);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(NAV_BG);
        bg.setStroke(dp(a, 1), NAV_LINE);
        nav.setBackground(bg);
        // Faz 2: sekmeler Patron Kokpiti ekranlarına gider. Eski yerel Defter/Cari/Kasa ekranları (YaghaneLedger/
        // Cari/KasaActivity) menüden kalktı; sınıflar Faz 6 temizliğine kadar dokunulmadan durur.
        nav.addView(navItem(a, R.drawable.ic_elek_nav, "Kokpit", selected == TAB_HOME,
                v -> go(a, YaghaneHomeActivity.class)), new LinearLayout.LayoutParams(0, -1, 1));
        nav.addView(navItem(a, R.drawable.ic_op_note, "Defter", selected == TAB_LEDGER,
                v -> go(a, PatronDefterActivity.class)), new LinearLayout.LayoutParams(0, -1, 1));
        nav.addView(navItem(a, R.drawable.ic_settings_users, "Cari", selected == TAB_CARI,
                v -> go(a, PatronCariActivity.class)), new LinearLayout.LayoutParams(0, -1, 1));
        nav.addView(navItem(a, R.drawable.ic_patron_kasa, "Kasa", selected == TAB_KASA,
                v -> go(a, PatronKasaActivity.class)), new LinearLayout.LayoutParams(0, -1, 1));
        nav.addView(navItem(a, R.drawable.ic_settings_nav, "Daha Fazla", false,
                v -> more(a)), new LinearLayout.LayoutParams(0, -1, 1));
        return nav;
    }

    private static View navItem(Activity a, int icon, String label, boolean on, View.OnClickListener click) {
        LinearLayout c = new LinearLayout(a);
        c.setOrientation(LinearLayout.VERTICAL);
        c.setGravity(Gravity.CENTER);
        c.setMinimumHeight(dp(a, 48));
        ImageView i = new ImageView(a);
        i.setImageResource(icon);
        i.setColorFilter(on ? GREEN : MUTED);
        c.addView(i, new LinearLayout.LayoutParams(dp(a, 24), dp(a, 24)));
        TextView t = text(a, label, 11, on ? GREEN : MUTED, on);
        t.setGravity(Gravity.CENTER);
        t.setSingleLine(true);
        c.addView(t, margins(a, -2, -2, 3));
        c.setContentDescription(label + (on ? ", seçili" : ""));
        if (!on) {
            c.setOnClickListener(click);
        }
        return c;
    }

    /**
     * Sekme geçişi: geri yığını hep "Aktif Yağhane → (tek sekme)" kalır.
     * Ana ekrana dönerken üstteki sekme kapanır; başka sekmeye geçerken ana ekran dışındaki sekme kapanır.
     */
    static void go(Activity from, Class<?> target) {
        if (target == from.getClass()) {
            return;
        }
        Intent i = new Intent(from, target);
        if (target == YaghaneHomeActivity.class) {
            i.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        }
        from.startActivity(i);
        from.overridePendingTransition(0, 0);
        if (!(from instanceof YaghaneHomeActivity)) {
            from.finish();
        }
    }

    /**
     * Daha Fazla (Patron Kokpiti): fabrika parolasını yeniden gir, bildirimler (Faz 3), kullanım şekli (rol değiştir),
     * ayarlar, yedekle, onaylı çıkış ve sürüm bilgisi.
     */
    public static void more(Activity a) {
        String role = UserRole.label(RoleActivity.role(a));
        final String[] items = {
            "Fabrika parolasını yeniden gir",
            "Bildirimler",
            "Makine durumu",
            "Yağ deposu",
            "Raporlar",
            "Kullanım şekli · " + role,
            "Ayarlar",
            "Yedekle / Geri yükle",
            "Çıkış",
            "Sürüm " + BuildConfig.VERSION_NAME,
        };
        new AlertDialog.Builder(a)
                .setItems(items, (dlg, which) -> moreSecildi(a, which))
                .show();
    }

    private static void moreSecildi(Activity a, int which) {
        if (which == 0) {
            PatronEkran.parolaEkrani(a);
        } else if (which == 1) {
            a.startActivity(new Intent(a, PatronBildirimAyarActivity.class));
        } else if (which == 2) {
            a.startActivity(new Intent(a, PatronMakineActivity.class));
        } else if (which == 3) {
            a.startActivity(new Intent(a, PatronDepoActivity.class));
        } else if (which == 4) {
            a.startActivity(new Intent(a, PatronRaporActivity.class));
        } else if (which == 5) {
            RoleActivity.open(a, false);
        } else if (which == 6) {
            Intent settings = new Intent(a, MainActivity.class);
            settings.putExtra("open_section", "PROFILE");
            a.startActivity(settings);
        } else if (which == 7) {
            a.startActivity(new Intent(a, BackupActivity.class));
        } else if (which == 8) {
            PatronEkran.cikis(a);
        } else {
            String surum = "Zeytin Defteri " + BuildConfig.VERSION_NAME + "\n\n"
                    + "Patron Kokpiti salt okunurdur: veriler ofis bilgisayarından (sira.zeytindefteri.tr) girilir.";
            info(a, "Sürüm", surum);
        }
    }
}
