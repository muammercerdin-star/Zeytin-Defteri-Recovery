package com.zeytindefteri.app;

import android.app.Activity;
import android.database.sqlite.SQLiteDatabase;
import android.os.Bundle;
import android.view.View;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.util.List;

/**
 * Cari Hesap: sıkım ücretleri, yağ alım-satımı ve pirina. Üretici ve tüccar hareketleri burada toplanır.
 * Hesap kuralları YaghaneFinance'tadır; bu ekran yalnız girer ve gösterir.
 */
public final class YaghaneCariActivity extends Activity {
    private static final int LIST_LIMIT = 200;

    private DatabaseHelper helper;
    private SQLiteDatabase db;
    private String owner = "";
    private LinearLayout body;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (!new SessionManager(this).hasSession()) {
            finish();
            return;
        }
        helper = new DatabaseHelper(this);
        owner = YaghaneUi.owner(helper);
        db = YaghaneUi.open(helper);
        getWindow().setStatusBarColor(YaghaneUi.BG);
        getWindow().setNavigationBarColor(YaghaneUi.BG);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(YaghaneUi.BG);
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        body = new LinearLayout(this);
        body.setOrientation(LinearLayout.VERTICAL);
        int pad = YaghaneUi.dp(this, 16);
        body.setPadding(pad, YaghaneUi.dp(this, 14), pad, YaghaneUi.dp(this, 20));
        scroll.addView(body, new ScrollView.LayoutParams(-1, -2));
        root.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));
        root.addView(YaghaneUi.bottomNav(this, YaghaneUi.TAB_CARI), new LinearLayout.LayoutParams(-1, YaghaneUi.dp(this, 68)));
        setContentView(root);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (db != null) {
            render();
        }
    }

    @Override
    protected void onDestroy() {
        if (helper != null) {
            helper.close();
        }
        super.onDestroy();
    }

    private void render() {
        body.removeAllViews();
        body.addView(YaghaneUi.text(this, "Cari Hesap", 26, YaghaneUi.TEXT, true));
        TextView about = YaghaneUi.text(this, "Sıkım ücretleri, yağ alım-satımı ve pirina hesapları. "
                + "Üretici ve tüccar hareketleri burada toplanır.", 14, YaghaneUi.MUTED, false);
        body.addView(about, YaghaneUi.margins(this, -1, -2, 6));

        YaghaneFinance.Cari c = YaghaneFinance.cariSummary(db, owner);
        LinearLayout tops = YaghaneUi.row(this);
        tops.addView(YaghaneUi.statBox(this, "SIKIM & SATIŞ ALACAĞI", YaghaneUi.tl(c.receivableTl), YaghaneUi.GREEN),
                YaghaneUi.weight(this, 0));
        tops.addView(YaghaneUi.statBox(this, "FABRİKAYA YAĞ ALIMI", YaghaneUi.tl(c.oilPurchaseTl), YaghaneUi.AMBER),
                YaghaneUi.weight(this, 10));
        body.addView(tops, YaghaneUi.margins(this, -1, -2, 14));

        LinearLayout net = YaghaneUi.row(this);
        net.addView(YaghaneUi.text(this, "Net Durum", 15, YaghaneUi.MUTED, true), new LinearLayout.LayoutParams(0, -2, 1));
        int netColor = c.netTl < 0 ? YaghaneUi.CORAL : YaghaneUi.GREEN;
        net.addView(YaghaneUi.text(this, YaghaneUi.signedTl(c.netTl), 18, netColor, true));
        body.addView(net, YaghaneUi.margins(this, -1, -2, 12));

        LinearLayout buttons = YaghaneUi.row(this);
        TextView sale = YaghaneUi.button(this, "+ Sıkım / Satış", true, YaghaneUi.GREEN);
        sale.setOnClickListener(v -> saleDialog());
        buttons.addView(sale, YaghaneUi.weight(this, 0));
        TextView collect = YaghaneUi.button(this, "↓ Tahsilat / Yağ Al", false, YaghaneUi.GREEN);
        collect.setOnClickListener(v -> collectDialog());
        buttons.addView(collect, YaghaneUi.weight(this, 10));
        body.addView(buttons, YaghaneUi.margins(this, -1, -2, 14));

        body.addView(YaghaneUi.text(this, "CARİ KAYITLARI", 12, YaghaneUi.MUTED, true), YaghaneUi.margins(this, -1, -2, 20));
        List<YaghaneFinance.Entry> list = YaghaneFinance.listEntries(db, owner, null, LIST_LIMIT);
        if (list.isEmpty()) {
            body.addView(YaghaneUi.text(this, "Henüz cari hareket yok.", 15, YaghaneUi.MUTED, false), YaghaneUi.margins(this, -1, -2, 8));
        }
        for (YaghaneFinance.Entry e : list) {
            body.addView(entryRow(e), YaghaneUi.margins(this, -1, -2, 8));
        }
    }

    private View entryRow(YaghaneFinance.Entry e) {
        LinearLayout card = YaghaneUi.card(this);
        LinearLayout line = YaghaneUi.row(this);
        LinearLayout texts = new LinearLayout(this);
        texts.setOrientation(LinearLayout.VERTICAL);
        texts.addView(YaghaneUi.text(this, e.partyName, 16, YaghaneUi.TEXT, true));
        String sub = YaghaneUi.kindLabel(e.kind) + " · " + YaghaneUi.channelLabel(e.channel) + " · " + e.entryDate;
        if (!e.note.isEmpty()) {
            sub = sub + "\n" + e.note;
        }
        texts.addView(YaghaneUi.text(this, sub, 12, YaghaneUi.MUTED, false), YaghaneUi.margins(this, -1, -2, 3));
        line.addView(texts, new LinearLayout.LayoutParams(0, -2, 1));
        LinearLayout right = new LinearLayout(this);
        right.setOrientation(LinearLayout.VERTICAL);
        right.addView(YaghaneUi.text(this, amountText(e), 16, amountColor(e), true));
        if (e.oilLitre > 0) {
            right.addView(YaghaneUi.text(this, YaghaneUi.litre(e.oilLitre), 12, YaghaneUi.AMBER, false));
        }
        line.addView(right);
        card.addView(line);
        card.setContentDescription(e.partyName + ", " + sub + ", " + amountText(e));
        return card;
    }

    static String amountText(YaghaneFinance.Entry e) {
        boolean out = YaghaneFinance.MASRAF_CIKIS.equals(e.kind) || YaghaneFinance.YAG_ALIMI.equals(e.kind);
        boolean collect = YaghaneFinance.SIKIM_TAHSILAT.equals(e.kind) || YaghaneFinance.TAHSILAT_GIRIS.equals(e.kind);
        if (out) {
            return "-" + YaghaneUi.tl(e.amountTl);
        }
        if (collect) {
            return "↓ " + YaghaneUi.tl(e.amountTl);
        }
        return "+" + YaghaneUi.tl(e.amountTl);
    }

    static int amountColor(YaghaneFinance.Entry e) {
        if (YaghaneFinance.MASRAF_CIKIS.equals(e.kind)) {
            return YaghaneUi.CORAL;
        }
        if (YaghaneFinance.YAG_ALIMI.equals(e.kind) || YaghaneFinance.HAK_YAG.equals(e.channel)) {
            return YaghaneUi.AMBER;
        }
        return YaghaneUi.GREEN;
    }

    // ------------------------------------------------------------------ girişler

    private static final String KIND_FEE = "FEE";

    /** + Sıkım / Satış: sıkım ücreti, dökme yağ satışı ya da pirina satışı. */
    private void saleDialog() {
        LinearLayout f = YaghaneUi.form(this);
        EditText party = YaghaneUi.field(this, "Kişi ya da firma", false);
        YaghaneUi.addField(f, "Kişi / Firma", party);
        String[] kinds = {KIND_FEE, YaghaneFinance.DOKME_SATIS, YaghaneFinance.PIRINA_SATIS};
        String[] kindLabels = {"Sıkım Ücreti", "Dökme Yağ Satışı", "Pirina Satışı"};
        YaghaneUi.Chooser kind = YaghaneUi.chooser(this, kinds, kindLabels, 0);
        YaghaneUi.addField(f, "Tür", kind.view);
        String[] channels = {YaghaneFinance.VERESIYE, YaghaneFinance.NAKIT, YaghaneFinance.IBAN, YaghaneFinance.POS};
        String[] channelLabels = {"Veresiye", "Nakit", "IBAN", "POS"};
        YaghaneUi.Chooser channel = YaghaneUi.chooser(this, channels, channelLabels, 0);
        YaghaneUi.addField(f, "Kanal", channel.view);
        EditText amount = YaghaneUi.field(this, "Tutar (₺)", true);
        YaghaneUi.addField(f, "Tutar", amount);
        EditText note = YaghaneUi.field(this, "Not (isteğe bağlı)", false);
        YaghaneUi.addField(f, "Not", note);
        YaghaneUi.formDialog(this, "+ Sıkım / Satış", f, "Kaydet", () -> {
            String p = party.getText().toString().trim();
            double tl = YaghaneUi.parseNumber(amount.getText().toString());
            if (p.isEmpty()) {
                return "Kişi ya da firma adını yaz.";
            }
            if (Double.isNaN(tl) || tl <= 0) {
                return "Tutarı yaz.";
            }
            String n = note.getText().toString();
            long now = System.currentTimeMillis();
            long id;
            if (KIND_FEE.equals(kind.value())) {
                id = YaghaneFinance.addPressingFee(db, owner, YaghaneUi.today(), 0, p, channel.value(), tl, 0, n, now);
            } else {
                id = YaghaneFinance.addEntry(db, owner, YaghaneUi.today(), 0, p, kind.value(), channel.value(), tl, 0, n, now);
            }
            if (id <= 0) {
                return "Kaydedilemedi.";
            }
            YaghaneUi.toast(this, "Kaydedildi · " + p + " · " + YaghaneUi.tl(tl));
            render();
            return null;
        });
    }

    /** ↓ Tahsilat / Yağ Al: eski alacağın tahsili ya da fabrikanın üreticiden yağ alması. */
    private void collectDialog() {
        LinearLayout f = YaghaneUi.form(this);
        EditText party = YaghaneUi.field(this, "Kişi ya da firma", false);
        YaghaneUi.addField(f, "Kişi / Firma", party);
        String[] kinds = {YaghaneFinance.TAHSILAT_GIRIS, YaghaneFinance.YAG_ALIMI};
        String[] kindLabels = {"Cari Tahsilat", "Fabrikaya Yağ Alımı"};
        YaghaneUi.Chooser kind = YaghaneUi.chooser(this, kinds, kindLabels, 0);
        YaghaneUi.addField(f, "Tür", kind.view);
        String[] channels = {YaghaneFinance.NAKIT, YaghaneFinance.IBAN, YaghaneFinance.POS, YaghaneFinance.VERESIYE};
        String[] channelLabels = {"Nakit", "IBAN", "POS", "Veresiye"};
        YaghaneUi.Chooser channel = YaghaneUi.chooser(this, channels, channelLabels, 0);
        YaghaneUi.addField(f, "Kanal", channel.view);
        EditText amount = YaghaneUi.field(this, "Tutar (₺)", true);
        YaghaneUi.addField(f, "Tutar", amount);
        EditText litre = YaghaneUi.field(this, "Alınan yağ (litre)", true);
        TextView litreLabel = YaghaneUi.text(this, "Litre", 13, YaghaneUi.MUTED, true);
        f.addView(litreLabel, YaghaneUi.margins(this, -1, -2, 12));
        f.addView(litre, YaghaneUi.margins(this, -1, -2, 6));
        EditText note = YaghaneUi.field(this, "Not (isteğe bağlı)", false);
        YaghaneUi.addField(f, "Not", note);
        Runnable sync = () -> {
            boolean oil = YaghaneFinance.YAG_ALIMI.equals(kind.value());
            litre.setVisibility(oil ? View.VISIBLE : View.GONE);
            litreLabel.setVisibility(oil ? View.VISIBLE : View.GONE);
        };
        kind.setOnChange(sync);
        sync.run();
        YaghaneUi.formDialog(this, "↓ Tahsilat / Yağ Al", f, "Kaydet", () -> {
            String p = party.getText().toString().trim();
            double tl = YaghaneUi.parseNumber(amount.getText().toString());
            boolean oil = YaghaneFinance.YAG_ALIMI.equals(kind.value());
            double lt = oil ? YaghaneUi.parseNumber(litre.getText().toString()) : 0;
            if (p.isEmpty()) {
                return "Kişi ya da firma adını yaz.";
            }
            if (Double.isNaN(tl) || tl <= 0) {
                return "Tutarı yaz.";
            }
            if (Double.isNaN(lt) || lt < 0) {
                lt = 0;
            }
            if (!oil && YaghaneFinance.VERESIYE.equals(channel.value())) {
                return "Tahsilat veresiye olamaz: Nakit, IBAN ya da POS seç.";
            }
            long id = YaghaneFinance.addEntry(db, owner, YaghaneUi.today(), 0, p, kind.value(), channel.value(), tl, lt,
                    note.getText().toString(), System.currentTimeMillis());
            if (id <= 0) {
                return "Kaydedilemedi.";
            }
            YaghaneUi.toast(this, "Kaydedildi · " + p + " · " + YaghaneUi.tl(tl));
            render();
            return null;
        });
    }
}
