package com.zeytindefteri.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.database.sqlite.SQLiteDatabase;
import android.os.Bundle;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.View;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;

/**
 * Kantar & Sıra Defteri: günün tüm fişleri, arama, durum çipleri, 2x2 özet ve satıra göre hızlı işlemler.
 * Kayıt işlemlerinin (ara tartım, 2. tartım, sıkım, yağ hazır/anons, tahsilat, teslim, iptal) tek kapısı da buradadır;
 * Aktif Yağhane ekranı aynı statik yöntemleri çağırır.
 */
public final class YaghaneLedgerActivity extends Activity {
    public static final String EXTRA_FILTER = "filter";
    public static final String FILTER_ALL = "ALL";
    public static final String FILTER_QUEUED = "QUEUED";
    public static final String FILTER_READY = "READY";
    public static final String FILTER_WEIGHING = "WEIGHING_1";

    private static final String[] FILTERS = {FILTER_ALL, FILTER_QUEUED, FILTER_READY, FILTER_WEIGHING};
    private static final String[] FILTER_LABELS = {"Tümü", "Yalnız Sırada", "Yağı Hazır", "1. Tartım"};

    private DatabaseHelper helper;
    private SQLiteDatabase db;
    private String owner = "";
    private LinearLayout body;
    private LinearLayout listBox;
    private EditText search;
    private YaghaneUi.Chooser filterChips;
    private List<YaghaneQueue.Ticket> day = new ArrayList<>();

    public static void open(Context c, String filter) {
        Intent i = new Intent(c, YaghaneLedgerActivity.class);
        i.putExtra(EXTRA_FILTER, filter);
        c.startActivity(i);
    }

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
        root.addView(YaghaneUi.bottomNav(this, YaghaneUi.TAB_LEDGER), new LinearLayout.LayoutParams(-1, YaghaneUi.dp(this, 68)));
        setContentView(root);
        buildStatic();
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

    /** Başlık, arama kutusu ve çipler bir kez kurulur (yazarken klavye kapanmasın). */
    private void buildStatic() {
        body.addView(YaghaneUi.text(this, YaghaneUi.headerDate(), 13, YaghaneUi.MUTED, false));
        body.addView(YaghaneUi.text(this, "Kantar & Sıra Defteri", 26, YaghaneUi.TEXT, true), YaghaneUi.margins(this, -1, -2, 4));

        search = YaghaneUi.field(this, "Üretici ara · ad, telefon ya da plaka", false);
        search.addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int start, int count, int after) {
            }

            @Override
            public void onTextChanged(CharSequence s, int start, int before, int count) {
            }

            @Override
            public void afterTextChanged(Editable s) {
                renderList();
            }
        });
        body.addView(search, YaghaneUi.margins(this, -1, -2, 14));

        int initial = 0;
        String wanted = getIntent() == null ? null : getIntent().getStringExtra(EXTRA_FILTER);
        for (int i = 0; i < FILTERS.length; i++) {
            if (FILTERS[i].equals(wanted)) {
                initial = i;
            }
        }
        filterChips = YaghaneUi.chooser(this, FILTERS, FILTER_LABELS, initial);
        filterChips.setOnChange(this::renderList);
        body.addView(filterChips.view, YaghaneUi.margins(this, -1, -2, 12));

        LinearLayout summary = new LinearLayout(this);
        summary.setOrientation(LinearLayout.VERTICAL);
        summary.setTag("summary");
        body.addView(summary, YaghaneUi.margins(this, -1, -2, 14));

        listBox = new LinearLayout(this);
        listBox.setOrientation(LinearLayout.VERTICAL);
        body.addView(listBox, YaghaneUi.margins(this, -1, -2, 14));
    }

    private void render() {
        String date = YaghaneUi.today();
        day = YaghaneQueue.listDay(db, owner, date);
        LinearLayout summary = (LinearLayout) body.findViewWithTag("summary");
        summary.removeAllViews();
        fillSummary(summary, date);
        renderList();
    }

    private void fillSummary(LinearLayout summary, String date) {
        YaghaneQueue.DaySummary s = YaghaneQueue.daySummary(day);
        double netKg = 0;
        int moves = 0;
        for (YaghaneQueue.Ticket t : day) {
            if (YaghaneQueue.CANCELLED.equals(t.status)) {
                continue;
            }
            netKg += t.netKg;
            moves++;
        }
        double revenue = dayRevenue(db, owner, date);
        String yield = s.avgKgPerLitre > 0 ? YaghaneUi.num(s.avgKgPerLitre, 2) + " kg/lt" : "—";

        LinearLayout r1 = YaghaneUi.row(this);
        r1.addView(YaghaneUi.statBox(this, "TOPLAM TUTAR", YaghaneUi.tl(revenue), YaghaneUi.GREEN), YaghaneUi.weight(this, 0));
        r1.addView(YaghaneUi.statBox(this, "NET KİLO", YaghaneUi.kg(netKg), YaghaneUi.TEXT), YaghaneUi.weight(this, 10));
        summary.addView(r1);
        LinearLayout r2 = YaghaneUi.row(this);
        r2.addView(YaghaneUi.statBox(this, "ORTALAMA VERİM", yield, YaghaneUi.AMBER), YaghaneUi.weight(this, 0));
        String move = moves + " kantar · " + s.queuedCount + " sıra";
        r2.addView(YaghaneUi.statBox(this, "HAREKET", move, YaghaneUi.TEXT), YaghaneUi.weight(this, 10));
        summary.addView(r2, YaghaneUi.margins(this, -1, -2, 10));
    }

    /** Günün sıkım ve satış tutarı: sıkım ücretleri (tahakkuk) + dökme yağ ve pirina satışları. */
    static double dayRevenue(SQLiteDatabase db, String owner, String date) {
        double total = 0;
        for (YaghaneFinance.Entry e : YaghaneFinance.listEntries(db, owner, date, 0)) {
            boolean sale = YaghaneFinance.DOKME_SATIS.equals(e.kind) || YaghaneFinance.PIRINA_SATIS.equals(e.kind);
            if (sale || YaghaneFinance.SIKIM_ALACAK.equals(e.kind)) {
                total += e.amountTl;
            }
        }
        return total;
    }

    private boolean passesFilter(YaghaneQueue.Ticket t) {
        String f = filterChips.value();
        if (FILTER_QUEUED.equals(f)) {
            return YaghaneQueue.QUEUED.equals(t.status) || YaghaneQueue.PRESSING.equals(t.status);
        }
        if (FILTER_READY.equals(f)) {
            return YaghaneQueue.READY.equals(t.status);
        }
        if (FILTER_WEIGHING.equals(f)) {
            return YaghaneQueue.WEIGHING_1.equals(t.status);
        }
        return true;
    }

    private boolean passesSearch(YaghaneQueue.Ticket t, String q) {
        if (q.isEmpty()) {
            return true;
        }
        String name = TurkishText.fold(t.producerName);
        String phone = t.phone.replace(" ", "");
        String plate = YaghaneQueue.normalizePlate(t.plate);
        String digits = q.replace(" ", "");
        return name.contains(q) || phone.contains(digits) || plate.contains(YaghaneQueue.normalizePlate(q));
    }

    private void renderList() {
        if (listBox == null) {
            return;
        }
        listBox.removeAllViews();
        String q = TurkishText.fold(search.getText().toString().trim());
        int shown = 0;
        for (YaghaneQueue.Ticket t : day) {
            if (!passesFilter(t) || !passesSearch(t, q)) {
                continue;
            }
            listBox.addView(ticketRow(t), YaghaneUi.margins(this, -1, -2, shown == 0 ? 0 : 10));
            shown++;
        }
        if (shown == 0) {
            String empty = day.isEmpty() ? "Bugün henüz kantar kaydı yok. Aktif Yağhane'den 1. tartımı başlat." : "Bu filtrede kayıt yok.";
            listBox.addView(YaghaneUi.text(this, empty, 15, YaghaneUi.MUTED, false));
        }
    }

    private View ticketRow(YaghaneQueue.Ticket t) {
        LinearLayout card = YaghaneUi.card(this);
        LinearLayout top = YaghaneUi.row(this);
        top.addView(YaghaneUi.badge(this, "SIRA " + t.ticketNo, YaghaneUi.GREEN));
        TextView name = YaghaneUi.text(this, t.producerName, 17, YaghaneUi.TEXT, true);
        name.setPadding(YaghaneUi.dp(this, 10), 0, YaghaneUi.dp(this, 8), 0);
        top.addView(name, new LinearLayout.LayoutParams(0, -2, 1));
        top.addView(YaghaneUi.badge(this, YaghaneUi.statusLabel(t.status), YaghaneUi.statusColor(t.status)));
        card.addView(top);
        card.addView(YaghaneUi.text(this, placeLine(t), 13, YaghaneUi.MUTED, false), YaghaneUi.margins(this, -1, -2, 8));
        TextView w = YaghaneUi.text(this, weightLine(t), 14, YaghaneUi.TEXT, false);
        card.addView(w, YaghaneUi.margins(this, -1, -2, 4));
        card.setContentDescription("Sıra " + t.ticketNo + ", " + t.producerName + ", " + YaghaneUi.statusLabel(t.status)
                + ". " + weightLine(t) + ". İşlemler için dokun.");
        card.setOnClickListener(v -> actions(this, db, owner, t, this::render));
        return card;
    }

    static String placeLine(YaghaneQueue.Ticket t) {
        StringBuilder b = new StringBuilder();
        b.append(t.plate.isEmpty() ? "Plakasız" : t.plate);
        b.append(" · ");
        b.append(YaghaneUi.typeLabel(t.containerType));
        if (!t.containerLabel.isEmpty()) {
            b.append(" · ");
            b.append(t.containerLabel);
        }
        return b.toString();
    }

    static String weightLine(YaghaneQueue.Ticket t) {
        if (YaghaneQueue.WEIGHING_1.equals(t.status)) {
            return "Brüt " + YaghaneUi.kg(t.grossKg) + " · dara bekleniyor";
        }
        String line = "Brüt " + YaghaneUi.kg(t.grossKg) + " · Dara " + YaghaneUi.kg(t.tareKg) + " · NET " + YaghaneUi.kg(t.netKg);
        if (t.oilLitre > 0) {
            line = line + " · Çıkan yağ " + YaghaneUi.litre(t.oilLitre);
        }
        return line;
    }

    // ================================================================== ortak kayıt işlemleri

    /** Satırın durumuna göre hızlı işlem menüsü. */
    static void actions(Activity a, SQLiteDatabase db, String owner, YaghaneQueue.Ticket t, Runnable done) {
        List<String> labels = new ArrayList<>();
        List<Runnable> runs = new ArrayList<>();
        if (YaghaneQueue.WEIGHING_1.equals(t.status)) {
            labels.add("Ara Tartım (Parçalı)");
            runs.add(() -> partialDialog(a, db, owner, t, done));
            labels.add("2. Tartım Yap (Dara → Net)");
            runs.add(() -> tareDialog(a, db, owner, t, done));
            labels.add("İptal");
            runs.add(() -> cancel(a, db, owner, t, done));
        } else if (YaghaneQueue.QUEUED.equals(t.status)) {
            labels.add("Üretime Al (Sıkıma Sok)");
            runs.add(() -> startPressing(a, db, owner, t, done));
            labels.add("Sıkım Tahsilatı / Hak Yağ Al");
            runs.add(() -> feeDialog(a, db, owner, t, done));
            labels.add("İptal");
            runs.add(() -> cancel(a, db, owner, t, done));
        } else if (YaghaneQueue.PRESSING.equals(t.status)) {
            labels.add("Yağı Hazır (Çıkan Lt + Anons)");
            runs.add(() -> readyDialog(a, db, owner, t, done));
            labels.add("Sıkım Tahsilatı / Hak Yağ Al");
            runs.add(() -> feeDialog(a, db, owner, t, done));
        } else if (YaghaneQueue.READY.equals(t.status)) {
            labels.add("Tekrar Anons Et");
            runs.add(() -> announceAgain(a, db, owner, t, done));
            labels.add("Sıkım Tahsilatı / Hak Yağ Al");
            runs.add(() -> feeDialog(a, db, owner, t, done));
            labels.add("Teslim Edildi");
            runs.add(() -> deliver(a, db, owner, t, done));
        } else {
            YaghaneUi.info(a, "Sıra " + t.ticketNo + " · " + t.producerName,
                    YaghaneUi.statusLabel(t.status) + ". Bu kayıtta yapılacak işlem kalmadı.\n\n" + weightLine(t));
            return;
        }
        new AlertDialog.Builder(a)
                .setTitle("Sıra " + t.ticketNo + " · " + t.producerName)
                .setItems(labels.toArray(new String[0]), (d, which) -> runs.get(which).run())
                .show();
    }

    /** Ara tartım: bu üreticinin malı indi, kamyon yeniden tartıldı; kalan ağırlık sıradaki üreticinin brütü olur. */
    static void partialDialog(Activity a, SQLiteDatabase db, String owner, YaghaneQueue.Ticket t, Runnable done) {
        LinearLayout f = YaghaneUi.form(a);
        f.addView(YaghaneUi.text(a, t.producerName + " · " + placeLine(t) + "\nBrüt " + YaghaneUi.kg(t.grossKg),
                14, YaghaneUi.MUTED, false));
        EditText weight = YaghaneUi.field(a, "Kamyonun yeni ağırlığı (kg)", true);
        YaghaneUi.addField(f, "Yeni araç ağırlığı", weight);
        EditText name = YaghaneUi.field(a, "Sıradaki üreticinin adı", false);
        YaghaneUi.addField(f, "Sıradaki üretici", name);
        EditText phone = YaghaneUi.phoneField(a, "Telefon (isteğe bağlı)");
        YaghaneUi.addField(f, "Telefon", phone);
        YaghaneUi.Chooser type = typeChooser(a);
        YaghaneUi.addField(f, "Geliş tipi", type.view);
        EditText label = YaghaneUi.field(a, "Yer / etiket (ör. Havuz 14, 3 Box)", false);
        YaghaneUi.addField(f, "Yer / Etiket", label);
        YaghaneUi.formDialog(a, "Ara Tartım (Parçalı Kamyon)", f, "Kaydet", () -> {
            double w = YaghaneUi.parseNumber(weight.getText().toString());
            String next = name.getText().toString().trim();
            if (Double.isNaN(w) || w < 0) {
                return "Yeni araç ağırlığını yaz.";
            }
            if (w > t.grossKg) {
                return "Yeni ağırlık brütten (" + YaghaneUi.kg(t.grossKg) + ") büyük olamaz.";
            }
            if (next.isEmpty()) {
                return "Sıradaki üreticinin adını yaz.";
            }
            String lbl = label.getText().toString().trim();
            long id = YaghaneQueue.partialUnload(db, owner, t.id, w, next, phone.getText().toString(), type.value(),
                    lbl, YaghaneUi.leadingCount(lbl), "", System.currentTimeMillis());
            if (id < 0) {
                return "Kaydedilemedi: kayıt artık açık değil.";
            }
            double net = Math.max(0, t.grossKg - w);
            YaghaneUi.toast(a, t.producerName + " sıraya girdi · NET " + YaghaneUi.kg(net) + ". " + next + " için 1. tartım açıldı.");
            done.run();
            return null;
        });
    }

    /** 2. tartım (boş dara → net), kayıt sıraya girer. */
    static void tareDialog(Activity a, SQLiteDatabase db, String owner, YaghaneQueue.Ticket t, Runnable done) {
        LinearLayout f = YaghaneUi.form(a);
        f.addView(YaghaneUi.text(a, t.producerName + " · " + placeLine(t) + "\nBrüt " + YaghaneUi.kg(t.grossKg),
                14, YaghaneUi.MUTED, false));
        EditText tare = YaghaneUi.field(a, "Boş araç (dara) kg", true);
        YaghaneUi.addField(f, "Dara", tare);
        YaghaneUi.formDialog(a, "2. Tartım (Dara → Net)", f, "Sıraya al", () -> {
            double d = YaghaneUi.parseNumber(tare.getText().toString());
            if (Double.isNaN(d) || d < 0) {
                return "Darayı yaz.";
            }
            if (d > t.grossKg) {
                return "Dara brütten (" + YaghaneUi.kg(t.grossKg) + ") büyük olamaz.";
            }
            boolean ok = YaghaneQueue.secondWeighing(db, owner, t.id, d, System.currentTimeMillis());
            if (!ok) {
                return "Kaydedilemedi: kayıt artık açık değil.";
            }
            YaghaneUi.toast(a, t.producerName + " sıraya girdi · NET " + YaghaneUi.kg(t.grossKg - d));
            done.run();
            return null;
        });
    }

    static void startPressing(Activity a, SQLiteDatabase db, String owner, YaghaneQueue.Ticket t, Runnable done) {
        YaghaneQueue.DaySummary s = YaghaneQueue.daySummary(YaghaneQueue.listDay(db, owner, t.queueDate));
        String msg = t.producerName + " (NET " + YaghaneUi.kg(t.netKg) + ") sıkıma alınsın mı?";
        if (s.pressing != null && s.pressing.id != t.id) {
            msg = msg + "\n\nŞu an sıkımda olan " + s.pressing.producerName + " \"Yağı Hazır\"a geçer "
                    + "(çıkan yağı sonra satırından yazarsın).";
        }
        YaghaneUi.confirm(a, "Üretime Al", msg, "Sıkıma al", () -> {
            boolean ok = YaghaneQueue.startPressing(db, owner, t.id, System.currentTimeMillis());
            YaghaneUi.toast(a, ok ? t.producerName + " sıkımda (TV'de \"Üretime son giren\")." : "Kayıt artık sırada değil.");
            done.run();
        });
    }

    /** Yağ hazır: çıkan litre yazılır, anons sırası bir artar. */
    static void readyDialog(Activity a, SQLiteDatabase db, String owner, YaghaneQueue.Ticket t, Runnable done) {
        LinearLayout f = YaghaneUi.form(a);
        f.addView(YaghaneUi.text(a, t.producerName + " · NET " + YaghaneUi.kg(t.netKg), 14, YaghaneUi.MUTED, false));
        EditText oil = YaghaneUi.field(a, "Çıkan yağ (litre)", true);
        if (t.oilLitre > 0) {
            oil.setText(YaghaneUi.num(t.oilLitre, 1));
        }
        YaghaneUi.addField(f, "Çıkan yağ", oil);
        YaghaneUi.formDialog(a, "Yağı Hazır · Anons", f, "Kaydet ve anons et", () -> {
            double lt = YaghaneUi.parseNumber(oil.getText().toString());
            if (Double.isNaN(lt) || lt <= 0) {
                return "Çıkan yağı litre olarak yaz.";
            }
            boolean ok = YaghaneQueue.markOilReady(db, owner, t.id, lt, System.currentTimeMillis());
            if (!ok) {
                return "Kaydedilemedi: kaydın durumu değişmiş.";
            }
            String verim = t.netKg > 0 ? " · verim " + YaghaneUi.num(t.netKg / lt, 2) + " kg/lt" : "";
            YaghaneUi.toast(a, t.producerName + ": yağı hazır, " + YaghaneUi.litre(lt) + verim + ". Anons sırasına eklendi.");
            done.run();
            return null;
        });
    }

    static void announceAgain(Activity a, SQLiteDatabase db, String owner, YaghaneQueue.Ticket t, Runnable done) {
        boolean ok = YaghaneQueue.markOilReady(db, owner, t.id, 0, System.currentTimeMillis());
        YaghaneUi.toast(a, ok ? t.producerName + " için anons yeniden sıraya alındı." : "Anons edilemedi.");
        done.run();
    }

    static void deliver(Activity a, SQLiteDatabase db, String owner, YaghaneQueue.Ticket t, Runnable done) {
        String msg = t.producerName + " yağını teslim aldı mı?" + (t.oilLitre > 0 ? " (" + YaghaneUi.litre(t.oilLitre) + ")" : "");
        YaghaneUi.confirm(a, "Teslim Edildi", msg, "Teslim edildi", () -> {
            boolean ok = YaghaneQueue.markDelivered(db, owner, t.id, System.currentTimeMillis());
            YaghaneUi.toast(a, ok ? "Teslim kaydedildi." : "Kayıt artık hazır durumda değil.");
            done.run();
        });
    }

    static void cancel(Activity a, SQLiteDatabase db, String owner, YaghaneQueue.Ticket t, Runnable done) {
        String msg = "Sıra " + t.ticketNo + " · " + t.producerName + " iptal edilsin mi? Kayıt defterde \"İPTAL\" olarak kalır.";
        YaghaneUi.confirm(a, "İptal", msg, "İptal et", () -> {
            boolean ok = YaghaneQueue.cancelTicket(db, owner, t.id, System.currentTimeMillis());
            YaghaneUi.toast(a, ok ? "Kayıt iptal edildi." : "İptal edilemedi.");
            done.run();
        });
    }

    /** Sıkım ücreti: nakit / IBAN / POS / hak yağ / veresiye. Tahakkuk + tahsilat YaghaneFinance.addPressingFee ile. */
    static void feeDialog(Activity a, SQLiteDatabase db, String owner, YaghaneQueue.Ticket t, Runnable done) {
        LinearLayout f = YaghaneUi.form(a);
        f.addView(YaghaneUi.text(a, t.producerName + " · NET " + YaghaneUi.kg(t.netKg), 14, YaghaneUi.MUTED, false));
        String[] channels = {YaghaneFinance.NAKIT, YaghaneFinance.IBAN, YaghaneFinance.POS,
                YaghaneFinance.HAK_YAG, YaghaneFinance.VERESIYE};
        String[] labels = {"Nakit", "IBAN", "POS", "Hak Yağ (lt)", "Veresiye"};
        YaghaneUi.Chooser ch = YaghaneUi.chooser(a, channels, labels, 0);
        YaghaneUi.addField(f, "Kanal", ch.view);
        EditText amount = YaghaneUi.field(a, "Sıkım ücreti (₺)", true);
        YaghaneUi.addField(f, "Tutar", amount);
        EditText litre = YaghaneUi.field(a, "Bırakılan hak yağ (litre)", true);
        TextView litreLabel = YaghaneUi.text(a, "Hak yağ (hak yağda tutar = TL karşılığı, boş bırakılabilir)", 13, YaghaneUi.MUTED, true);
        f.addView(litreLabel, YaghaneUi.margins(a, -1, -2, 12));
        f.addView(litre, YaghaneUi.margins(a, -1, -2, 6));
        EditText note = YaghaneUi.field(a, "Not (isteğe bağlı)", false);
        YaghaneUi.addField(f, "Not", note);
        Runnable sync = () -> {
            boolean hak = YaghaneFinance.HAK_YAG.equals(ch.value());
            litre.setVisibility(hak ? View.VISIBLE : View.GONE);
            litreLabel.setVisibility(hak ? View.VISIBLE : View.GONE);
        };
        ch.setOnChange(sync);
        sync.run();
        YaghaneUi.formDialog(a, "Sıkım Tahsilatı / Hak Yağ", f, "Kaydet", () -> {
            String error = saveFee(db, owner, t.queueDate, t.id, t.producerName, ch.value(),
                    amount.getText().toString(), litre.getText().toString(), note.getText().toString());
            if (error != null) {
                return error;
            }
            YaghaneUi.toast(a, "Kaydedildi · " + YaghaneUi.channelLabel(ch.value()));
            done.run();
            return null;
        });
    }

    /** Ekran girdilerinden sıkım ücreti yazar; hata metni ya da null. Kasa ekranı da kullanır. */
    static String saveFee(SQLiteDatabase db, String owner, String date, long queueId, String party, String channel,
                          String amountRaw, String litreRaw, String note) {
        boolean hak = YaghaneFinance.HAK_YAG.equals(channel);
        double amount = YaghaneUi.parseNumber(amountRaw);
        double lt = YaghaneUi.parseNumber(litreRaw);
        if (hak && Double.isNaN(amount)) {
            amount = 0;
        }
        if (Double.isNaN(amount) || amount < 0) {
            return "Tutarı yaz.";
        }
        if (!hak && amount <= 0) {
            return "Tutarı yaz.";
        }
        if (hak && (Double.isNaN(lt) || lt <= 0)) {
            return "Bırakılan hak yağı litre olarak yaz.";
        }
        if (party == null || party.trim().isEmpty()) {
            return "Üretici adını yaz.";
        }
        double litre = hak ? lt : 0;
        long id = YaghaneFinance.addPressingFee(db, owner, date, queueId, party, channel, amount, litre, note,
                System.currentTimeMillis());
        return id > 0 ? null : "Kaydedilemedi.";
    }

    static YaghaneUi.Chooser typeChooser(Context c) {
        String[] values = {YaghaneQueue.TYPE_DOKME, YaghaneQueue.TYPE_BOX, YaghaneQueue.TYPE_CUVAL};
        String[] labels = {"Dökme", "Box", "Çuval"};
        return YaghaneUi.chooser(c, values, labels, 0);
    }
}
