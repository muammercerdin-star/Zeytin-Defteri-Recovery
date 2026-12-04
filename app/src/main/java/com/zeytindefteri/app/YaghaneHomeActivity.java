package com.zeytindefteri.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.database.sqlite.SQLiteDatabase;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;

/**
 * Aktif Yağhane: yağ fabrikası patronunun ana ekranı. Kantar tartımı ve sıra başlatma, bugünün aktif sırası
 * (TV pano özeti), anons, gün sonu özeti ve defter/cari geçişleri.
 */
public final class YaghaneHomeActivity extends Activity {
    private DatabaseHelper helper;
    private SQLiteDatabase db;
    private String owner = "";
    private LinearLayout body;
    /** Kantar bilgisayarı ve TV panosu bağlantısı (Tezgâh'taki bilgisayar bağlantısının aynısı). */
    private YaghaneWebBridge web;

    /**
     * Uygulama açılışında (ProducerFeedActivity) yağhane rolü bu ekrana yönlendirilir.
     *
     * @return yönlendirildiyse true (çağıran ekran kapanmalı)
     */
    public static boolean redirect(Activity from, boolean explicitTarget) {
        if (!new SessionManager(from).hasSession()) {
            return false;
        }
        String role = RoleActivity.role(from);
        String view = RoleActivity.lastView(from);
        if (!UserRole.opensMill(role, view, explicitTarget)) {
            return false;
        }
        from.startActivity(new Intent(from, YaghaneHomeActivity.class));
        return true;
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (!new SessionManager(this).hasSession()) {
            startActivity(new Intent(this, WelcomeActivity.class));
            finish();
            return;
        }
        RoleActivity.setLastView(this, UserRole.VIEW_MILL);
        helper = new DatabaseHelper(this);
        owner = YaghaneUi.owner(helper);
        db = YaghaneUi.open(helper);
        web = new YaghaneWebBridge(this, owner, this::refresh);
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
        root.addView(YaghaneUi.bottomNav(this, YaghaneUi.TAB_HOME), new LinearLayout.LayoutParams(-1, YaghaneUi.dp(this, 68)));
        setContentView(root);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (db == null) {
            return;
        }
        render();
        // Kayıtlı bilgisayarlar (kantar PC, TV) kendiliğinden bağlansın; bekleyen telefon onayı varsa gösterilsin.
        TezgahWebReadyService.prepare(this);
        TezgahWebService.review(this, owner);
        web.start();
    }

    @Override
    protected void onPause() {
        if (web != null) {
            web.pause();
        }
        super.onPause();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (web != null) {
            web.permissionResult(requestCode, results);
        }
    }

    /** Bağlantı durumu değişince ekranı yeniler (ekran kapanıyorsa dokunmaz). */
    private void refresh() {
        if (body != null && !isFinishing()) {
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
        List<YaghaneQueue.Ticket> day = YaghaneQueue.listDay(db, owner, date);

        body.addView(YaghaneUi.text(this, YaghaneUi.headerDate(), 13, YaghaneUi.MUTED, false));
        body.addView(YaghaneUi.text(this, "Yağhane", 30, YaghaneUi.TEXT, true), YaghaneUi.margins(this, -1, -2, 2));

        body.addView(connectionRow(), YaghaneUi.margins(this, -1, -2, 12));

        TextView start = YaghaneUi.button(this, "▶  Kantar Tartımı & Sıra Başlat", true, YaghaneUi.GREEN);
        start.setTextSize(18);
        start.setMinHeight(YaghaneUi.dp(this, 64));
        start.setOnClickListener(v -> weighMenu());
        body.addView(start, YaghaneUi.margins(this, -1, -2, 14));

        body.addView(queueCard(day), YaghaneUi.margins(this, -1, -2, 16));

        body.addView(YaghaneUi.navCard(this, "Sıra Listesi & TV Pano", "Sıradakiler ve sıkımdaki üretici",
                v -> YaghaneLedgerActivity.open(this, YaghaneLedgerActivity.FILTER_QUEUED)), YaghaneUi.margins(this, -1, -2, 16));
        body.addView(YaghaneUi.navCard(this, "Kantar & Sıra Defteri", "Bugünün tüm tartımları, brüt/dara/net",
                v -> YaghaneLedgerActivity.open(this, YaghaneLedgerActivity.FILTER_ALL)), YaghaneUi.margins(this, -1, -2, 10));
        body.addView(YaghaneUi.navCard(this, "Cari Hesap", "Sıkım ücreti, yağ alım-satımı, pirina",
                v -> startActivity(new Intent(this, YaghaneCariActivity.class))), YaghaneUi.margins(this, -1, -2, 10));
    }

    /** "Bilgisayara bağlan · Kantar & TV yayını" satırı: canlı durum, dokununca QR / bağlı bilgisayarlar. */
    private LinearLayout connectionRow() {
        TezgahWebLink.Row r = web.row();
        if (r == null) {
            String off = "Bu sürümde bilgisayar bağlantısı kapalı";
            return YaghaneUi.navCard(this, YaghaneWebBridge.TITLE, off, v -> connectionInfo());
        }
        String title = r.title.equals("Bilgisayara bağlan") ? YaghaneWebBridge.TITLE : r.title + " · Kantar & TV";
        String sub = r.warn ? "⚠ " + r.sub : r.sub;
        LinearLayout row = YaghaneUi.navCard(this, title, sub, v -> web.connect());
        if (r.warn) {
            row.setBackground(YaghaneUi.round(this, YaghaneUi.CARD, YaghaneUi.AMBER, 18));
        }
        return row;
    }

    private void connectionInfo() {
        String msg = "Kantar bilgisayarı ve TV panosu, Tezgâh'taki bilgisayar bağlantısının aynısıyla bağlanır.\n\n"
                + "TV panosunda üreticinin adı yazar; telefon ve plaka hiçbir zaman gösterilmez.\n\n"
                + "Bu sürümde bağlantı adresi tanımlı değil; sıra ve kasa şimdilik yalnız bu telefonda tutulur.";
        YaghaneUi.info(this, "Kantar & TV yayını", msg);
    }

    // ------------------------------------------------------------------ aktif sıra kartı

    private LinearLayout queueCard(List<YaghaneQueue.Ticket> day) {
        YaghaneQueue.DaySummary s = YaghaneQueue.daySummary(day);
        LinearLayout card = YaghaneUi.card(this);
        card.addView(YaghaneUi.text(this, "BUGÜN · AKTİF SIRA (TV PANO)", 12, YaghaneUi.MUTED, true));

        YaghaneQueue.Ticket last = lastPressed(day, s);
        String stripText = last == null
                ? "Henüz sıkıma alınan yok"
                : "Üretime Son Giren: " + last.producerName + " · NET " + YaghaneUi.kg(last.netKg);
        TextView strip = YaghaneUi.text(this, stripText, 15, last == null ? YaghaneUi.MUTED : YaghaneUi.GREEN, true);
        int p = YaghaneUi.dp(this, 12);
        strip.setPadding(p, YaghaneUi.dp(this, 10), p, YaghaneUi.dp(this, 10));
        strip.setBackground(YaghaneUi.round(this, YaghaneUi.GREEN_DIM, 0, 12));
        card.addView(strip, YaghaneUi.margins(this, -1, -2, 10));

        LinearLayout cols = YaghaneUi.row(this);
        cols.addView(column("Kantarda (Brüt)", s.weighingCount + " araç", YaghaneUi.TEXT), YaghaneUi.weight(this, 0));
        cols.addView(column("Yağı Hazır", s.readyCount + " kişi", YaghaneUi.AMBER), YaghaneUi.weight(this, 10));
        card.addView(cols, YaghaneUi.margins(this, -1, -2, 12));

        LinearLayout bottom = YaghaneUi.row(this);
        String queued = "Sırada (Net): " + s.queuedCount + " üretici · " + YaghaneUi.kg(s.queuedNetKg);
        bottom.addView(YaghaneUi.text(this, queued, 14, YaghaneUi.TEXT, true), new LinearLayout.LayoutParams(0, -2, 1));
        TextView announce = YaghaneUi.badge(this, "📢 Anons", YaghaneUi.AMBER);
        announce.setTextSize(14);
        announce.setPadding(YaghaneUi.dp(this, 14), YaghaneUi.dp(this, 8), YaghaneUi.dp(this, 14), YaghaneUi.dp(this, 8));
        announce.setContentDescription("Anons: yağı hazır üreticiyi seç");
        announce.setOnClickListener(v -> announcePicker(day));
        bottom.addView(announce);
        card.addView(bottom, YaghaneUi.margins(this, -1, -2, 12));

        TextView evening = YaghaneUi.text(this, "Akşam hesabı · gün sonu özeti ›", 15, YaghaneUi.GREEN, true);
        evening.setGravity(Gravity.CENTER);
        evening.setPadding(p, p, p, p);
        evening.setBackground(YaghaneUi.round(this, YaghaneUi.BG, YaghaneUi.LINE, 12));
        evening.setOnClickListener(v -> eveningSummary(day));
        card.addView(evening, YaghaneUi.margins(this, -1, -2, 12));
        return card;
    }

    /** Sıkımdaki üretici; yoksa en son sıkımı biten (yağı hazır / teslim). */
    private static YaghaneQueue.Ticket lastPressed(List<YaghaneQueue.Ticket> day, YaghaneQueue.DaySummary s) {
        if (s.pressing != null) {
            return s.pressing;
        }
        YaghaneQueue.Ticket best = null;
        for (YaghaneQueue.Ticket t : day) {
            boolean pressed = YaghaneQueue.READY.equals(t.status) || YaghaneQueue.DONE.equals(t.status);
            if (pressed && (best == null || t.updatedAt > best.updatedAt)) {
                best = t;
            }
        }
        return best;
    }

    private LinearLayout column(String label, String value, int color) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        int p = YaghaneUi.dp(this, 12);
        box.setPadding(p, p, p, p);
        box.setBackground(YaghaneUi.round(this, YaghaneUi.BG, YaghaneUi.LINE, 12));
        box.addView(YaghaneUi.text(this, label, 12, YaghaneUi.MUTED, false));
        box.addView(YaghaneUi.text(this, value, 20, color, true), YaghaneUi.margins(this, -1, -2, 4));
        box.setContentDescription(label + ": " + value);
        return box;
    }

    /** Anons: sıkımdaki (yağı hazır yap) ya da yağı hazır (yeniden anons) üretici seçilir. */
    private void announcePicker(List<YaghaneQueue.Ticket> day) {
        List<YaghaneQueue.Ticket> pick = new ArrayList<>();
        List<String> labels = new ArrayList<>();
        for (YaghaneQueue.Ticket t : day) {
            if (YaghaneQueue.PRESSING.equals(t.status)) {
                pick.add(t);
                labels.add("SIRA " + t.ticketNo + " · " + t.producerName + " · sıkımda → yağı hazır");
            } else if (YaghaneQueue.READY.equals(t.status)) {
                pick.add(t);
                labels.add("SIRA " + t.ticketNo + " · " + t.producerName + " · yeniden anons");
            }
        }
        if (pick.isEmpty()) {
            YaghaneUi.toast(this, "Anons edilecek üretici yok: önce birini sıkıma al.");
            return;
        }
        new AlertDialog.Builder(this)
                .setTitle("Kimi anons edelim?")
                .setItems(labels.toArray(new String[0]), (d, which) -> {
                    YaghaneQueue.Ticket t = pick.get(which);
                    if (YaghaneQueue.PRESSING.equals(t.status)) {
                        YaghaneLedgerActivity.readyDialog(this, db, owner, t, this::render);
                    } else {
                        YaghaneLedgerActivity.announceAgain(this, db, owner, t, this::render);
                    }
                })
                .show();
    }

    /** Gün sonu: net kilo, çıkan yağ, verim, para kasası kırılımı ve hak yağ. */
    private void eveningSummary(List<YaghaneQueue.Ticket> day) {
        String date = YaghaneUi.today();
        double net = 0;
        double oil = 0;
        int count = 0;
        for (YaghaneQueue.Ticket t : day) {
            if (YaghaneQueue.CANCELLED.equals(t.status)) {
                continue;
            }
            net += t.netKg;
            oil += t.oilLitre;
            count++;
        }
        YaghaneQueue.DaySummary s = YaghaneQueue.daySummary(day);
        YaghaneFinance.Cashbox k = YaghaneFinance.cashboxDay(db, owner, date);
        StringBuilder b = new StringBuilder();
        b.append("Kantar: ").append(count).append(" kayıt · NET ").append(YaghaneUi.kg(net)).append('\n');
        b.append("Çıkan yağ: ").append(YaghaneUi.litre(oil));
        if (s.avgKgPerLitre > 0) {
            b.append(" · ortalama ").append(YaghaneUi.num(s.avgKgPerLitre, 2)).append(" kg/lt");
        }
        b.append('\n');
        b.append("Sıkım & satış tutarı: ").append(YaghaneUi.tl(YaghaneLedgerActivity.dayRevenue(db, owner, date))).append("\n\n");
        b.append("PARA KASASI: ").append(YaghaneUi.tl(k.totalTl)).append('\n');
        b.append("  Nakit ").append(YaghaneUi.tl(k.nakitTl)).append('\n');
        b.append("  IBAN ").append(YaghaneUi.tl(k.ibanTl)).append('\n');
        b.append("  POS ").append(YaghaneUi.tl(k.posTl)).append('\n');
        b.append("  Masraf −").append(YaghaneUi.tl(k.masrafTl)).append('\n');
        b.append("  Peşin yağ alımı −").append(YaghaneUi.tl(k.oilPaidTl)).append("\n\n");
        b.append("HAK YAĞ KASASI: ").append(YaghaneUi.litre(k.hakYagLitre));
        YaghaneUi.info(this, "Akşam hesabı · " + YaghaneUi.headerDate(), b.toString());
    }

    // ------------------------------------------------------------------ kantar

    private void weighMenu() {
        String[] items = {"1. Tartım (Brüt Giriş)", "Ara Tartım (Parçalı Kamyon)", "2. Tartım (Dara → Net)"};
        new AlertDialog.Builder(this)
                .setTitle("Kantar Tartımı & Sıra")
                .setItems(items, (d, which) -> {
                    if (which == 0) {
                        firstWeighingDialog();
                    } else {
                        pickOpen(which == 1);
                    }
                })
                .show();
    }

    private void firstWeighingDialog() {
        LinearLayout f = YaghaneUi.form(this);
        EditText plate = YaghaneUi.field(this, "Plaka (ör. 35 ABC 123)", false);
        YaghaneUi.addField(f, "Plaka", plate);
        EditText name = YaghaneUi.field(this, "Üreticinin adı soyadı", false);
        YaghaneUi.addField(f, "Üretici adı", name);
        EditText phone = YaghaneUi.phoneField(this, "Telefon (isteğe bağlı)");
        YaghaneUi.addField(f, "Telefon", phone);
        YaghaneUi.Chooser type = YaghaneLedgerActivity.typeChooser(this);
        YaghaneUi.addField(f, "Geliş tipi", type.view);
        EditText label = YaghaneUi.field(this, "Yer / etiket (ör. Havuz 14, 3 Box)", false);
        YaghaneUi.addField(f, "Yer / Etiket", label);
        EditText gross = YaghaneUi.field(this, "Brüt (kg)", true);
        YaghaneUi.addField(f, "Brüt kg", gross);
        YaghaneUi.formDialog(this, "1. Tartım (Brüt Giriş)", f, "Kaydet", () -> {
            String n = name.getText().toString().trim();
            double g = YaghaneUi.parseNumber(gross.getText().toString());
            if (n.isEmpty()) {
                return "Üreticinin adını yaz.";
            }
            if (Double.isNaN(g) || g <= 0) {
                return "Brüt kiloyu yaz.";
            }
            String lbl = label.getText().toString().trim();
            long id = YaghaneQueue.firstWeighing(db, owner, YaghaneUi.today(), plate.getText().toString(), n,
                    phone.getText().toString(), type.value(), lbl, YaghaneUi.leadingCount(lbl), g, "",
                    System.currentTimeMillis());
            if (id < 0) {
                return "Kaydedilemedi.";
            }
            YaghaneQueue.Ticket t = YaghaneQueue.get(db, owner, id);
            String no = t == null ? "" : "SIRA " + t.ticketNo + " · ";
            YaghaneUi.toast(this, no + n + " · brüt " + YaghaneUi.kg(g) + ". Boşaltınca 2. tartımı yap.");
            render();
            return null;
        });
    }

    /** Açık (1. tartımı yapılmış) araç seçilir; ara tartım ya da 2. tartım açılır. */
    private void pickOpen(boolean partial) {
        List<YaghaneQueue.Ticket> open = new ArrayList<>();
        List<String> labels = new ArrayList<>();
        for (YaghaneQueue.Ticket t : YaghaneQueue.listDay(db, owner, YaghaneUi.today())) {
            if (!YaghaneQueue.WEIGHING_1.equals(t.status)) {
                continue;
            }
            open.add(t);
            String plate = t.plate.isEmpty() ? "Plakasız" : t.plate;
            labels.add(plate + " · " + t.producerName + " · brüt " + YaghaneUi.kg(t.grossKg));
        }
        if (open.isEmpty()) {
            YaghaneUi.toast(this, "Kantarda açık araç yok. Önce 1. tartımı yap.");
            return;
        }
        new AlertDialog.Builder(this)
                .setTitle(partial ? "Ara tartım · plakayı seç" : "2. tartım · plakayı seç")
                .setItems(labels.toArray(new String[0]), (d, which) -> {
                    YaghaneQueue.Ticket t = open.get(which);
                    if (partial) {
                        YaghaneLedgerActivity.partialDialog(this, db, owner, t, this::render);
                    } else {
                        YaghaneLedgerActivity.tareDialog(this, db, owner, t, this::render);
                    }
                })
                .show();
    }
}
