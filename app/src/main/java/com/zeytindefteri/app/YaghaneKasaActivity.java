package com.zeytindefteri.app;

import android.app.Activity;
import android.database.sqlite.SQLiteDatabase;
import android.os.Bundle;
import android.view.View;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/**
 * Fabrika Kasası (çift kasa): günlük Para Kasası (nakit/IBAN/POS) ve sıkım karşılığı bırakılan Hak Yağ Kasası.
 * Hesap kuralları YaghaneFinance'tadır; bu ekran yalnız girer ve gösterir.
 */
public final class YaghaneKasaActivity extends Activity {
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
        root.addView(YaghaneUi.bottomNav(this, YaghaneUi.TAB_KASA), new LinearLayout.LayoutParams(-1, YaghaneUi.dp(this, 68)));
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
        String date = YaghaneUi.today();
        body.addView(YaghaneUi.text(this, YaghaneUi.headerDate(), 13, YaghaneUi.MUTED, false));
        body.addView(YaghaneUi.text(this, "Fabrika Kasası", 26, YaghaneUi.TEXT, true), YaghaneUi.margins(this, -1, -2, 4));
        TextView about = YaghaneUi.text(this, "Nakit, IBAN, kredi kartı tahsilatları ve sıkım karşılığı bırakılan hak yağ stoku.",
                14, YaghaneUi.MUTED, false);
        body.addView(about, YaghaneUi.margins(this, -1, -2, 6));

        YaghaneFinance.Cashbox k = YaghaneFinance.cashboxDay(db, owner, date);
        LinearLayout tops = YaghaneUi.row(this);
        tops.addView(YaghaneUi.statBox(this, "GÜNLÜK PARA KASASI", YaghaneUi.tl(k.totalTl), YaghaneUi.GREEN),
                YaghaneUi.weight(this, 0));
        tops.addView(YaghaneUi.statBox(this, "HAK YAĞ KASASI", YaghaneUi.litre(k.hakYagLitre), YaghaneUi.AMBER),
                YaghaneUi.weight(this, 10));
        body.addView(tops, YaghaneUi.margins(this, -1, -2, 14));

        String split = "Nakit: " + YaghaneUi.tl(k.nakitTl) + " · IBAN: " + YaghaneUi.tl(k.ibanTl) + " · POS: " + YaghaneUi.tl(k.posTl);
        TextView strip = YaghaneUi.text(this, split, 14, YaghaneUi.TEXT, true);
        int p = YaghaneUi.dp(this, 12);
        strip.setPadding(p, YaghaneUi.dp(this, 10), p, YaghaneUi.dp(this, 10));
        strip.setBackground(YaghaneUi.round(this, YaghaneUi.CARD, YaghaneUi.LINE, 12));
        body.addView(strip, YaghaneUi.margins(this, -1, -2, 10));
        boolean outs = k.masrafTl > 0 || k.oilPaidTl > 0;
        if (outs) {
            String o = "Çıkış: masraf " + YaghaneUi.tl(k.masrafTl) + " · peşin yağ alımı " + YaghaneUi.tl(k.oilPaidTl);
            body.addView(YaghaneUi.text(this, o, 13, YaghaneUi.CORAL, false), YaghaneUi.margins(this, -1, -2, 6));
        }

        LinearLayout buttons = YaghaneUi.row(this);
        TextView in = YaghaneUi.button(this, "+ Tahsilat / Hak Yağ", true, YaghaneUi.GREEN);
        in.setOnClickListener(v -> collectDialog());
        buttons.addView(in, YaghaneUi.weight(this, 0));
        TextView out = YaghaneUi.button(this, "↓ Masraf / Çıkış", false, YaghaneUi.CORAL);
        out.setOnClickListener(v -> expenseDialog());
        buttons.addView(out, YaghaneUi.weight(this, 10));
        body.addView(buttons, YaghaneUi.margins(this, -1, -2, 14));

        body.addView(YaghaneUi.text(this, "BUGÜNÜN KASA KAYITLARI", 12, YaghaneUi.MUTED, true), YaghaneUi.margins(this, -1, -2, 20));
        int shown = 0;
        for (YaghaneFinance.Entry e : YaghaneFinance.listEntries(db, owner, date, 0)) {
            if (!touchesCashbox(e)) {
                continue;
            }
            body.addView(entryRow(e), YaghaneUi.margins(this, -1, -2, 8));
            shown++;
        }
        if (shown == 0) {
            body.addView(YaghaneUi.text(this, "Bugün kasaya giren ya da çıkan yok.", 15, YaghaneUi.MUTED, false),
                    YaghaneUi.margins(this, -1, -2, 8));
        }
    }

    /** Veresiye ve tahakkuk kasayı etkilemez; listede yalnız para ya da hak yağ hareketi görünür. */
    static boolean touchesCashbox(YaghaneFinance.Entry e) {
        if (YaghaneFinance.SIKIM_ALACAK.equals(e.kind)) {
            return false;
        }
        return !YaghaneFinance.VERESIYE.equals(e.channel);
    }

    private View entryRow(YaghaneFinance.Entry e) {
        LinearLayout card = YaghaneUi.card(this);
        LinearLayout line = YaghaneUi.row(this);
        LinearLayout texts = new LinearLayout(this);
        texts.setOrientation(LinearLayout.VERTICAL);
        texts.addView(YaghaneUi.text(this, e.partyName, 16, YaghaneUi.TEXT, true));
        String sub = YaghaneUi.kindLabel(e.kind) + " · " + YaghaneUi.channelLabel(e.channel);
        if (!e.note.isEmpty()) {
            sub = sub + "\n" + e.note;
        }
        texts.addView(YaghaneUi.text(this, sub, 12, YaghaneUi.MUTED, false), YaghaneUi.margins(this, -1, -2, 3));
        line.addView(texts, new LinearLayout.LayoutParams(0, -2, 1));
        String value;
        int color;
        boolean hak = YaghaneFinance.HAK_YAG.equals(e.channel);
        boolean out = YaghaneFinance.MASRAF_CIKIS.equals(e.kind) || YaghaneFinance.YAG_ALIMI.equals(e.kind);
        if (hak) {
            value = "+" + YaghaneUi.litre(e.oilLitre) + " yağ";
            color = YaghaneUi.AMBER;
        } else if (out) {
            value = "-" + YaghaneUi.tl(e.amountTl);
            color = YaghaneUi.CORAL;
        } else {
            value = "+" + YaghaneUi.tl(e.amountTl);
            color = YaghaneUi.GREEN;
        }
        line.addView(YaghaneUi.text(this, value, 16, color, true));
        card.addView(line);
        card.setContentDescription(e.partyName + ", " + sub + ", " + value);
        return card;
    }

    /** + Tahsilat / Hak Yağ: tezgâhta peşin alınan sıkım ücreti (para ya da hak yağ). */
    private void collectDialog() {
        LinearLayout f = YaghaneUi.form(this);
        EditText party = YaghaneUi.field(this, "Üreticinin adı", false);
        YaghaneUi.addField(f, "Üretici adı", party);
        String[] channels = {YaghaneFinance.NAKIT, YaghaneFinance.IBAN, YaghaneFinance.POS, YaghaneFinance.HAK_YAG};
        String[] labels = {"Nakit", "IBAN", "POS", "Hak Yağ (lt)"};
        YaghaneUi.Chooser ch = YaghaneUi.chooser(this, channels, labels, 0);
        YaghaneUi.addField(f, "Kanal", ch.view);
        EditText amount = YaghaneUi.field(this, "Tutar (₺)", true);
        TextView amountLabel = YaghaneUi.text(this, "Tutar (TL)", 13, YaghaneUi.MUTED, true);
        f.addView(amountLabel, YaghaneUi.margins(this, -1, -2, 12));
        f.addView(amount, YaghaneUi.margins(this, -1, -2, 6));
        EditText litre = YaghaneUi.field(this, "Hak yağ (litre)", true);
        TextView litreLabel = YaghaneUi.text(this, "Hak yağ litre", 13, YaghaneUi.MUTED, true);
        f.addView(litreLabel, YaghaneUi.margins(this, -1, -2, 12));
        f.addView(litre, YaghaneUi.margins(this, -1, -2, 6));
        EditText note = YaghaneUi.field(this, "Not (isteğe bağlı)", false);
        YaghaneUi.addField(f, "Not", note);
        Runnable sync = () -> {
            boolean hak = YaghaneFinance.HAK_YAG.equals(ch.value());
            litre.setVisibility(hak ? View.VISIBLE : View.GONE);
            litreLabel.setVisibility(hak ? View.VISIBLE : View.GONE);
            amountLabel.setText(hak ? "TL karşılığı (isteğe bağlı)" : "Tutar (TL)");
        };
        ch.setOnChange(sync);
        sync.run();
        YaghaneUi.formDialog(this, "+ Tahsilat / Hak Yağ", f, "Kaydet", () -> {
            String p = party.getText().toString().trim();
            String error = YaghaneLedgerActivity.saveFee(db, owner, YaghaneUi.today(), 0, p, ch.value(),
                    amount.getText().toString(), litre.getText().toString(), note.getText().toString());
            if (error != null) {
                return error;
            }
            YaghaneUi.toast(this, "Kasaya işlendi · " + p);
            render();
            return null;
        });
    }

    /** ↓ Masraf / Çıkış. */
    private void expenseDialog() {
        LinearLayout f = YaghaneUi.form(this);
        EditText what = YaghaneUi.field(this, "Ne için? (ör. Elektrik, işçi yevmiyesi)", false);
        YaghaneUi.addField(f, "Gider açıklaması", what);
        String[] channels = {YaghaneFinance.NAKIT, YaghaneFinance.IBAN, YaghaneFinance.POS};
        String[] labels = {"Nakit", "IBAN", "POS"};
        YaghaneUi.Chooser ch = YaghaneUi.chooser(this, channels, labels, 0);
        YaghaneUi.addField(f, "Kanal", ch.view);
        EditText amount = YaghaneUi.field(this, "Tutar (₺)", true);
        YaghaneUi.addField(f, "Tutar", amount);
        YaghaneUi.formDialog(this, "↓ Masraf / Çıkış", f, "Kaydet", () -> {
            String w = what.getText().toString().trim();
            double tl = YaghaneUi.parseNumber(amount.getText().toString());
            if (w.isEmpty()) {
                return "Gideri yaz.";
            }
            if (Double.isNaN(tl) || tl <= 0) {
                return "Tutarı yaz.";
            }
            long id = YaghaneFinance.addEntry(db, owner, YaghaneUi.today(), 0, w, YaghaneFinance.MASRAF_CIKIS, ch.value(),
                    tl, 0, "", System.currentTimeMillis());
            if (id <= 0) {
                return "Kaydedilemedi.";
            }
            YaghaneUi.toast(this, "Masraf işlendi · " + w + " · " + YaghaneUi.tl(tl));
            render();
            return null;
        });
    }
}
