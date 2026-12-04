package com.zeytindefteri.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Aktif Yağhane ekranının "Bilgisayara bağlan · Kantar & TV yayını" satırı: Tezgâh'taki bilgisayar bağlantısının
 * aynısı (TezgahWebService / TezgahWebReadyService, aynı QR, aynı şifreli kanal, aynı yetki ve onay kuralları),
 * TezgahHomeActivity'ye dokunmadan yağhane ekranından kullanılır.
 *
 * Ekran onResume'da start(), onPause'da pause() çağırır; satır her saniye durumu yoklar, yalnız değişince
 * ekranı yeniden çizer. İzin cevabı (bildirim izni) Activity'den permissionResult ile iletilir.
 *
 * Tercihler Tezgâh'la aynı anahtarlardadır ("zd_tezgah": web_full_ / web_notify_asked_ / web_battery_asked_ + hesap):
 * aynı hesabın bir kez verdiği "Tam kullanım / Yalnız görüntüleme" seçimi iki ekranda da geçerlidir.
 */
final class YaghaneWebBridge {
    static final int NOTIFY_REQUEST = 7322;
    static final String TITLE = "Bilgisayara bağlan · Kantar & TV yayını";
    private static final String PREFS = "zd_tezgah";
    private static final String NOTIFY = "android.permission.POST_NOTIFICATIONS";

    private final Activity activity;
    private final String owner;
    private final Runnable render;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private boolean wasReady;
    private boolean wasRunning;
    private boolean wasStuck;
    private String wasDiagnosis = "";
    private Runnable afterNotify;

    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            poll();
            handler.postDelayed(this, 1000);
        }
    };

    YaghaneWebBridge(Activity activity, String owner, Runnable render) {
        this.activity = activity;
        this.owner = owner == null ? "" : owner;
        this.render = render;
    }

    /** Bilgisayar bildirimine dokununca açılacak ekran: yağhane rolü Aktif Yağhane'ye, diğerleri Tezgâh'a. */
    static Class<? extends Activity> home(Context c) {
        try {
            if (UserRole.isMill(RoleActivity.role(c))) {
                return YaghaneHomeActivity.class;
            }
        } catch (RuntimeException ignored) {
            // Rol okunamazsa eski davranış: Tezgâh.
        }
        return TezgahHomeActivity.class;
    }

    static boolean configured() {
        return TezgahWebClient.configured();
    }

    private boolean signedIn() {
        return configured() && owner.equals(new SessionManager(activity).getUserUid());
    }

    // ------------------------------------------------------------------ yaşam döngüsü

    /**
     * Canlı yoklamayı (1 sn) başlatır. Ekran bundan önce onResume'da TezgahWebReadyService.prepare ve
     * TezgahWebService.review çağırır.
     */
    void start() {
        handler.removeCallbacks(tick);
        if (configured()) {
            remember();
            handler.post(tick);
        }
    }

    void pause() {
        handler.removeCallbacks(tick);
    }

    private void remember() {
        wasRunning = TezgahWebService.running(owner);
        wasReady = TezgahWebService.connected(owner);
        wasStuck = TezgahWebLink.stuck(wasRunning, wasReady, TezgahWebService.sinceMs(owner));
        wasDiagnosis = TezgahWebService.diagnosis(owner);
    }

    private void poll() {
        boolean running = TezgahWebService.running(owner);
        boolean ready = TezgahWebService.connected(owner);
        boolean stuck = TezgahWebLink.stuck(running, ready, TezgahWebService.sinceMs(owner));
        String diagnosis = TezgahWebService.diagnosis(owner);
        boolean changedDiagnosis = running && !ready && !diagnosis.equals(wasDiagnosis);
        boolean changed = ready != wasReady || running != wasRunning || stuck != wasStuck || changedDiagnosis;
        if (!changed || activity.isFinishing()) {
            return;
        }
        boolean justConnected = ready && !wasReady && running;
        wasReady = ready;
        wasRunning = running;
        wasStuck = stuck;
        wasDiagnosis = diagnosis;
        render.run();
        if (justConnected) {
            YaghaneUi.toast(activity, TezgahWebLink.connectedToast(TezgahWebService.writable(owner)));
        }
    }

    // ------------------------------------------------------------------ satır

    /** Satırın başlık / alt yazı / uyarı durumu; bağlantı bu sürümde kapalıysa null. */
    TezgahWebLink.Row row() {
        if (!configured()) {
            return null;
        }
        boolean running = TezgahWebService.running(owner);
        boolean ready = TezgahWebService.connected(owner);
        boolean stuck = TezgahWebLink.stuck(running, ready, TezgahWebService.sinceMs(owner));
        int saved = TezgahWebDevices.list(activity, owner).length();
        return TezgahWebLink.row(TezgahWebReadyService.connectedCount(owner), ready, running, stuck,
                TezgahWebService.diagnosis(owner), saved);
    }

    /** Satıra dokunuş: bağlıysa yönet, takıldıysa sebebini söyle, değilse QR okut. */
    void connect() {
        if (!signedIn()) {
            return;
        }
        boolean running = TezgahWebService.running(owner);
        boolean ready = TezgahWebService.connected(owner);
        if (running && !ready) {
            stuckDialog();
            return;
        }
        int saved = TezgahWebDevices.list(activity, owner).length();
        if (ready || TezgahWebReadyService.connectedCount(owner) > 0 || saved > 0) {
            computers();
            return;
        }
        pair();
    }

    private void stuckDialog() {
        String why = TezgahWebService.diagnosis(owner);
        boolean stuck = TezgahWebLink.stuck(true, false, TezgahWebService.sinceMs(owner));
        new AlertDialog.Builder(activity)
                .setTitle(stuck ? "Bağlanamadı" : "Bağlanıyor…")
                .setMessage(TezgahWebLink.advice(why))
                .setPositiveButton("Yeniden okut", (d, w) -> rescan())
                .setNeutralButton("Ayrıntı", (d, w) -> computers())
                .setNegativeButton("Bekle", null)
                .show();
    }

    private void rescan() {
        TezgahWebService.disconnect(activity);
        render.run();
        pair();
    }

    // ------------------------------------------------------------------ eşleştirme

    private SharedPreferences prefs() {
        return activity.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private void pair() {
        if (!signedIn()) {
            return;
        }
        if (!notifyReady(this::pair)) {
            return;
        }
        if (!batteryReady(this::pair)) {
            return;
        }
        final String key = "web_full_" + owner;
        if (prefs().contains(key)) {
            scan(prefs().getBoolean(key, false));
            return;
        }
        new AlertDialog.Builder(activity)
                .setTitle("Bilgisayar ne yapabilsin?")
                .setMessage("Bir kez sorulur; sonra Bağlı bilgisayarlar'dan değiştirebilirsin.\n\n"
                        + "Tam kullanım: kantar bilgisayarından tartım, sıra ve tahsilat girilebilir. "
                        + "Fiş iptali her zaman telefonda onaylanır.\n\n"
                        + "Yalnız görüntüleme: TV panosu ve kantar ekranı yalnız okur.")
                .setPositiveButton("Tam kullanım", (d, w) -> choose(key, true))
                .setNegativeButton("Yalnız görüntüleme", (d, w) -> choose(key, false))
                .show();
    }

    private void choose(String key, boolean full) {
        prefs().edit().putBoolean(key, full).apply();
        scan(full);
    }

    /**
     * Bağlantı açıkken bildirim görünsün diye (Android 13+) izin bir kez açıklanıp istenir; reddedilse de bağlantı
     * çalışır. İzin varsa ya da daha önce sorulduysa true döner ve akış hemen sürer.
     */
    private boolean notifyReady(Runnable then) {
        if (Build.VERSION.SDK_INT < 33) {
            return true;
        }
        if (activity.checkSelfPermission(NOTIFY) == PackageManager.PERMISSION_GRANTED) {
            return true;
        }
        final String asked = "web_notify_asked_" + owner;
        if (prefs().getBoolean(asked, false)) {
            YaghaneUi.toast(activity, TezgahWebLink.NOTIFY_OFF_HINT);
            return true;
        }
        prefs().edit().putBoolean(asked, true).apply();
        afterNotify = then;
        new AlertDialog.Builder(activity)
                .setTitle("Bağlantı bildirimi")
                .setMessage(TezgahWebLink.NOTIFY_WHY)
                .setPositiveButton("Devam", (d, w) -> activity.requestPermissions(new String[]{NOTIFY}, NOTIFY_REQUEST))
                .setNegativeButton("Şimdi değil", (d, w) -> runAfterNotify())
                .setOnCancelListener(d -> runAfterNotify())
                .show();
        return false;
    }

    /** Activity.onRequestPermissionsResult buraya iletilir; başka istekse false. */
    boolean permissionResult(int requestCode, int[] results) {
        if (requestCode != NOTIFY_REQUEST) {
            return false;
        }
        boolean granted = results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED;
        if (!granted) {
            YaghaneUi.toast(activity, TezgahWebLink.NOTIFY_OFF_HINT);
        }
        runAfterNotify();
        return true;
    }

    private void runAfterNotify() {
        Runnable r = afterNotify;
        afterNotify = null;
        if (r != null && !activity.isFinishing()) {
            r.run();
        }
    }

    /** Ekran kilitliyken bağlantı uyumasın diye pil ayarı bir kez açıklanır; izin istenmez, kullanıcı seçer. */
    private boolean batteryReady(Runnable then) {
        if (Build.VERSION.SDK_INT < 23) {
            return true;
        }
        PowerManager power = (PowerManager) activity.getSystemService(Context.POWER_SERVICE);
        if (power == null || power.isIgnoringBatteryOptimizations(activity.getPackageName())) {
            return true;
        }
        final String asked = "web_battery_asked_" + owner;
        if (prefs().getBoolean(asked, false)) {
            return true;
        }
        prefs().edit().putBoolean(asked, true).apply();
        new AlertDialog.Builder(activity)
                .setTitle("Ekran kapalıyken de bağlı kalsın")
                .setMessage(TezgahWebLink.BATTERY_WHY)
                .setPositiveButton("Ayarı aç", (d, w) -> batterySettings())
                .setNegativeButton("Şimdi değil", (d, w) -> then.run())
                .setOnCancelListener(d -> then.run())
                .show();
        return false;
    }

    private void batterySettings() {
        Intent settings = new Intent(android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
        try {
            activity.startActivity(settings);
        } catch (RuntimeException e) {
            YaghaneUi.toast(activity, TezgahWebLink.BATTERY_HINT);
        }
    }

    /** Google'ın QR okuyucusu (kamera izni istemez); Tezgâh'taki okuyucunun aynısı. */
    private void scan(final boolean full) {
        final String name = TezgahWebLink.computerName(TezgahWebDevices.list(activity, owner).length());
        TezgahQrUi.scan(activity, raw -> scanned(raw, name, full), message ->
                YaghaneUi.toast(activity, "QR okuyucu açılamadı. Google Play hizmetlerini güncelleyip tekrar dene."));
    }

    private void scanned(String raw, String name, boolean full) {
        if (!signedIn()) {
            return;
        }
        if (!TezgahWebLink.looksLikePairing(raw)) {
            YaghaneUi.toast(activity, "Bu QR bilgisayar bağlantısı için değil. Bilgisayarda "
                    + TezgahWebLink.WEB_HOST + " sayfasındaki QR'ı okut.");
            return;
        }
        try {
            long seconds = System.currentTimeMillis() / 1000;
            TezgahWebPhone.Qr qr = TezgahWebPhone.Qr.parse(raw, seconds);
            if (!qr.compact() && qr.expiresAt - seconds < 30) {
                throw new IllegalArgumentException("QR_SURESI");
            }
            TezgahWebService.launch(activity, qr, owner, name, full);
            YaghaneUi.toast(activity, "QR okundu · bağlanıyor…");
            render.run();
        } catch (Exception e) {
            YaghaneUi.toast(activity, "QR'ın süresi dolmuş. Sayfa yeni QR'ı kendisi gösterir; onu okut.");
        }
    }

    // ------------------------------------------------------------------ bağlı bilgisayarlar

    private TextView action(String label) {
        TextView t = YaghaneUi.text(activity, label, 16, YaghaneUi.GREEN, true);
        int h = YaghaneUi.dp(activity, 20);
        int v = YaghaneUi.dp(activity, 14);
        t.setPadding(h, v, h, v);
        return t;
    }

    private String sessionLines() {
        JSONArray list = TezgahWebSessions.recent(activity, owner);
        StringBuilder lines = new StringBuilder();
        for (int i = 0; i < list.length(); i++) {
            JSONObject row = list.optJSONObject(i);
            if (row == null) {
                continue;
            }
            String id = row.optString("id");
            String state = TezgahWebService.connected(owner, id) ? "Bağlı"
                    : TezgahWebService.running(owner, id) ? "Bağlantı bekleniyor" : "Kapatıldı";
            String right = row.optBoolean("tamKullanim") ? "Tam kullanım" : "Yalnız görüntüleme";
            lines.append(row.optString("ad", "Bilgisayar")).append(" · ").append(state).append(" · ").append(right);
            lines.append('\n');
            if (!row.optString("tani").isEmpty()) {
                lines.append(row.optString("tani")).append('\n');
            }
        }
        lines.append('\n').append(TezgahWebService.lastTrace(owner));
        return lines.toString();
    }

    private void addDevices(LinearLayout actions) {
        JSONArray devices = TezgahWebDevices.list(activity, owner);
        for (int i = 0; i < devices.length(); i++) {
            final JSONObject device = devices.optJSONObject(i);
            if (device == null) {
                continue;
            }
            String right = device.optBoolean("tamKullanim") ? "Tam kullanım" : "Yalnız görüntüleme";
            String status = TezgahWebReadyService.status(owner, device.optString("id"));
            TextView manage = action(device.optString("ad") + " · " + status + " · " + right);
            manage.setOnClickListener(view -> manageDevice(device));
            actions.addView(manage);
        }
    }

    private void manageDevice(JSONObject device) {
        new AlertDialog.Builder(activity)
                .setTitle(device.optString("ad"))
                .setItems(new String[]{"Yalnız görüntüleme", "Tam kullanım", "Çıkış yap"}, (d, which) ->
                        changeDevice(device, which))
                .setNegativeButton("Kapat", null)
                .show();
    }

    private void changeDevice(JSONObject device, int which) {
        try {
            if (which == 2) {
                TezgahWebDevices.forget(activity, owner, device.getString("id"));
            } else {
                device.put("tamKullanim", which == 1);
                TezgahWebDevices.save(activity, owner, device);
            }
            TezgahWebReadyService.changedDevice(activity, owner, device.getString("id"));
            render.run();
        } catch (Exception e) {
            YaghaneUi.toast(activity, "Cihaz güncellenemedi.");
        }
    }

    private void computers() {
        LinearLayout actions = new LinearLayout(activity);
        actions.setOrientation(LinearLayout.VERTICAL);
        addDevices(actions);
        TextView review = action("Bekleyen işlemi onayla / reddet");
        review.setOnClickListener(view -> TezgahWebService.review(activity, owner));
        if (TezgahWebService.hasReview(owner)) {
            actions.addView(review);
        }
        TextView scan = action("Yeni QR okut");
        actions.addView(scan);
        final String key = "web_full_" + owner;
        String right = prefs().getBoolean(key, false) ? "Tam kullanım" : "Yalnız görüntüleme";
        TextView perm = action("Yeni bilgisayarlara yetki: " + right + " · değiştir");
        actions.addView(perm);
        TextView clear = action("Geçmişi temizle");
        actions.addView(clear);
        AlertDialog.Builder dialog = new AlertDialog.Builder(activity)
                .setTitle("Bağlı bilgisayarlar")
                .setMessage(sessionLines())
                .setView(actions)
                .setPositiveButton("Bağlantıyı kes", (d, w) -> disconnect())
                .setNegativeButton("Kapat", null);
        if (TezgahWebService.writable(owner)) {
            dialog.setNeutralButton("Yalnız görüntülemeye düşür", (d, w) -> downgrade());
        }
        final AlertDialog shown = dialog.show();
        scan.setOnClickListener(view -> {
            shown.dismiss();
            TezgahWebService.disconnect(activity);
            pair();
        });
        perm.setOnClickListener(view -> {
            prefs().edit().putBoolean(key, !prefs().getBoolean(key, false)).apply();
            shown.dismiss();
            computers();
        });
        clear.setOnClickListener(view -> {
            TezgahWebSessions.clearHistory(activity, owner);
            shown.dismiss();
            computers();
        });
    }

    private void disconnect() {
        TezgahWebService.disconnect(activity);
        render.run();
    }

    private void downgrade() {
        TezgahWebService.downgrade(owner);
        render.run();
    }
}
