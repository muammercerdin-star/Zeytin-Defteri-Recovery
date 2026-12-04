package com.zeytindefteri.app;

import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;

/**
 * İş Emri #03: Kantar bilgisayarı / TV panosu köprüsü (TezgahWebCommands + TezgahWebMill) ve yağhane yedeği.
 * Gerçek SQLite dosyasında, gerçek transaction/rollback ile çalışır (tests/web_commands SQLiteDatabase stub'ı +
 * sql_bridge.py). Host ortamında org.json JAR'ı olmadığı için tests/yaghane/stubs/org/json kullanılır.
 *
 * Kullanım: YaghaneWebTest <db dosyası> <sql_bridge.py>
 */
public final class YaghaneWebTest {
    private static final String MILL = "yaghane-uid-1";
    private static final String OTHER = "baska-yaghane";
    private static final String PHONE = "05551112233";
    private static final String[] WRITES = {
            "kantar_ilk_tartim",
            "kantar_ara_tartim",
            "kantar_ikinci_tartim",
            "yaghane_uretime_al",
            "yaghane_yag_hazir",
            "yaghane_teslim",
            "yaghane_tahsilat",
            "yaghane_iptal"};

    private static int checks;
    private static SQLiteDatabase db;
    private static TezgahWebCommands engine;
    private static final AtomicLong mono = new AtomicLong(10000);
    private static long wall;
    private static final List<JSONObject> events = new ArrayList<>();
    private static final List<String> prompts = new ArrayList<>();

    private static final TezgahWebCommands.Host HOST = new TezgahWebCommands.Host() {
        @Override
        public void approval(String id, String message) {
            prompts.add(message);
        }

        @Override
        public void trace(String message) {
        }

        @Override
        public void backup(String id) {
        }
    };

    private YaghaneWebTest() {
    }

    static void ok(boolean value, String what) {
        checks++;
        if (!value) {
            throw new AssertionError("BAŞARISIZ: " + what);
        }
    }

    static JSONObject j(Object... pairs) {
        return TezgahWebDto.json(pairs);
    }

    static JSONObject command(String type, JSONObject fields) {
        String id = TezgahWebCrypto.base64(TezgahWebCrypto.random(16));
        return j("v", 1, "type", "komut", "id", id, "tur", type, "alanlar", fields);
    }

    static JSONObject send(TezgahWebCommands e, JSONObject request) {
        mono.addAndGet(1100);
        return e.submit(request);
    }

    static JSONObject run(String type, JSONObject fields, String state) {
        JSONObject result = send(engine, command(type, fields));
        ok(state.equals(result.optString("durum")), type + " → " + state + " beklendi: " + result);
        return result;
    }

    static long saved(JSONObject result) {
        return Long.parseLong(result.optJSONObject("ozet").optString("kayitId"));
    }

    static YaghaneQueue.Ticket ticket(long id) {
        return YaghaneQueue.get(db, MILL, id);
    }

    static int rows(String table, String owner) {
        Cursor c = db.rawQuery("SELECT COUNT(*) FROM " + table + " WHERE owner_uid=?", new String[]{owner});
        try {
            c.moveToFirst();
            return c.getInt(0);
        } finally {
            c.close();
        }
    }

    static void near(double expected, double actual, String what) {
        ok(Math.abs(expected - actual) < 0.001, what + " beklenen=" + expected + " gelen=" + actual);
    }

    public static void main(String[] args) throws Exception {
        db = new SQLiteDatabase(args[0], args[1]);
        SimpleDateFormat at = new SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US);
        wall = at.parse("2026-12-04 12:00").getTime();
        engine = new TezgahWebCommands(db, MILL, "room", true, () -> true, HOST, () -> wall, mono::get, () -> 0);
        engine.output(events::add);

        tablesReady();
        long[] ids = fullFlow();
        readOnly();
        idempotency();
        cancelNeedsPhone(ids);
        isolation(ids);
        backup(args[0], args[1]);

        System.out.println("PASS: " + checks + " yağhane web köprüsü / yedek kontrolü");
    }

    /** Kurucu yağhane tablolarını kurar; LocalAccountWipe'ın tanıdığı owner_uid sütunu iki tabloda da var. */
    static void tablesReady() {
        List<String> queueCols = TezgahBackup.columns(db, YaghaneQueue.TABLE);
        List<String> financeCols = TezgahBackup.columns(db, YaghaneFinance.TABLE);
        ok(queueCols.contains("owner_uid"), "yaghane_queue kuruldu ve owner_uid var");
        ok(financeCols.contains("owner_uid"), "yaghane_finance kuruldu ve owner_uid var");
    }

    // ------------------------------------------------------------------ 1) + 2) tam akış ve okumalar

    static long[] fullFlow() throws Exception {
        JSONObject first = run("kantar_ilk_tartim", j(
                "plaka", "35 abc 123",
                "uretici", "Ahmet Yılmaz",
                "telefon", PHONE,
                "kap_tipi", "DOKME",
                "kap_etiket", "Havuz 14",
                "brut_kg", "12000.0",
                "not", "sabah"), "tamam");
        long a = saved(first);
        JSONObject fis = first.optJSONObject("ozet").optJSONObject("fis");
        ok(fis != null && fis.optInt("sira") == 1, "ilk fiş SIRA 1");
        ok("35ABC123".equals(fis.optString("plaka")), "plaka normalize edildi");
        ok(!fis.has("telefon") && !fis.toString().contains(PHONE), "fiş sonucunda telefon yok");
        ok(YaghaneQueue.WEIGHING_1.equals(ticket(a).status), "1. tartım WEIGHING_1");
        ok(PHONE.equals(ticket(a).phone), "telefon yalnız telefonda saklandı");
        ok(first.optJSONObject("ozet").optString("mesaj").contains("kaydedildi"), "mesaj geçmiş zaman");

        run("kantar_ilk_tartim", j("plaka", "35ABC9", "uretici", "X", "kap_tipi", "TENEKE", "brut_kg", "10"), "reddedildi");
        run("kantar_ilk_tartim", j("plaka", "", "uretici", "X", "kap_tipi", "BOX", "brut_kg", "10"), "reddedildi");
        run("kantar_ilk_tartim", j("plaka", "35ABC9", "uretici", "X", "kap_tipi", "BOX", "brut_kg", "0"), "reddedildi");
        run("kantar_ilk_tartim", j("plaka", "35ABC9", "uretici", "X", "kap_tipi", "BOX", "brut_kg", "1e5"), "reddedildi");
        run("kantar_ilk_tartim", j("plaka", "35ABC9", "uretici", "X", "kap_tipi", "BOX", "brut_kg", "10", "fazla", "1"),
                "reddedildi");
        run("kantar_ilk_tartim", j("plaka", "35ABC9", "uretici", "X", "kap_tipi", "BOX", "brut_kg", "10", "kap_adet", 1.5),
                "reddedildi");
        ok(rows(YaghaneQueue.TABLE, MILL) == 1, "hatalı tartımlar kayıt açmadı");

        JSONObject partial = run("kantar_ara_tartim", j(
                "plaka", "35ABC123",
                "yeni_agirlik_kg", "9000.0",
                "sonraki_uretici", "Mehmet Kaya",
                "sonraki_kap_tipi", "BOX",
                "sonraki_kap_etiket", "3 Box",
                "sonraki_kap_adet", 3), "tamam");
        long b = saved(partial);
        ok(b != a, "ara tartım yeni fiş açtı");
        ok(YaghaneQueue.QUEUED.equals(ticket(a).status), "ilk üretici sıraya girdi");
        near(3000, ticket(a).netKg, "ilk üretici net");
        near(9000, ticket(b).grossKg, "ikinci üreticinin brütü kamyonda kalan");
        ok("35ABC123".equals(ticket(b).plate) && ticket(b).containerCount == 3, "ikinci fiş plaka ve kap adedi");
        run("kantar_ara_tartim", j("id", Long.toString(b), "plaka", "35ABC123", "yeni_agirlik_kg", "1",
                "sonraki_uretici", "Z", "sonraki_kap_tipi", "BOX"), "reddedildi");
        run("kantar_ara_tartim", j("id", Long.toString(b), "yeni_agirlik_kg", "9000.0",
                "sonraki_uretici", "Z", "sonraki_kap_tipi", "BOX"), "reddedildi");

        run("kantar_ikinci_tartim", j("id", Long.toString(b), "dara_kg", "9500.0"), "reddedildi");
        JSONObject second = run("kantar_ikinci_tartim", j("id", Long.toString(b), "dara_kg", "8000.0"), "tamam");
        ok(saved(second) == b, "2. tartım aynı fiş");
        near(1000, ticket(b).netKg, "ikinci üretici net");
        run("kantar_ikinci_tartim", j("plaka", "35ABC123", "dara_kg", "8000.0"), "reddedildi");

        run("yaghane_yag_hazir", j("id", Long.toString(a), "yag_litre", "-1"), "reddedildi");
        run("yaghane_teslim", j("id", Long.toString(a)), "reddedildi");
        run("yaghane_uretime_al", j("id", Long.toString(a)), "tamam");
        ok(YaghaneQueue.PRESSING.equals(ticket(a).status), "ilk üretici sıkımda");

        JSONObject board = engine.read("yaghane_pano", j());
        JSONObject summary = board.getJSONObject("ozet");
        ok("Ahmet Yılmaz".equals(summary.getJSONObject("sikimda").getString("uretici")), "pano: sıkımdaki");
        ok(summary.getInt("siradaUretici") == 1 && "1000.0".equals(summary.getString("siradaNetKg")), "pano: sıra");

        JSONObject next = run("yaghane_uretime_al", j("id", Long.toString(b)), "tamam");
        ok(next.optJSONObject("ozet").optString("mesaj").contains("alındı"), "sıkım mesajı");
        ok(YaghaneQueue.READY.equals(ticket(a).status), "önceki sıkım yağı hazıra geçti");
        ok(ticket(a).announceSeq == 0, "otomatik geçişte anons artmadı");

        run("yaghane_yag_hazir", j("id", Long.toString(a), "yag_litre", "600"), "tamam");
        ok(ticket(a).announceSeq == 1, "yağ hazır anonsu");
        near(600, ticket(a).oilLitre, "çıkan yağ");
        run("yaghane_yag_hazir", j("id", Long.toString(b), "yag_litre", "200.5"), "tamam");

        run("yaghane_tahsilat", j("uretici", "Ahmet Yılmaz", "kanal", "VERESIYE", "tutar_tl", "100"), "reddedildi");
        run("yaghane_tahsilat", j("uretici", "Ahmet Yılmaz", "kanal", "NAKIT", "tutar_tl", "100", "hak_yag_litre", "2"),
                "reddedildi");
        run("yaghane_tahsilat", j("uretici", "Ahmet Yılmaz", "kanal", "HAK_YAG", "tutar_tl", "100"), "reddedildi");
        run("yaghane_tahsilat", j("uretici", "Başka Biri", "kanal", "NAKIT", "tutar_tl", "100",
                "queue_id", Long.toString(a)), "reddedildi");
        run("yaghane_tahsilat", j("uretici", "Ahmet Yılmaz", "kanal", "NAKIT", "tutar_tl", "0"), "reddedildi");
        ok(rows(YaghaneFinance.TABLE, MILL) == 0, "hatalı tahsilatlar yazılmadı");

        JSONObject cash = run("yaghane_tahsilat", j("uretici", "ahmet  yılmaz", "kanal", "nakit", "tutar_tl", "1500.00",
                "queue_id", Long.toString(a), "not", "peşin"), "tamam");
        ok(!cash.optJSONObject("ozet").has("fis"), "tahsilat sonucu fiş döndürmez");
        run("yaghane_tahsilat", j("uretici", "Mehmet Kaya", "kanal", "HAK_YAG", "hak_yag_litre", "20",
                "tutar_tl", "800.00", "queue_id", Long.toString(b)), "tamam");

        run("yaghane_teslim", j("id", Long.toString(a)), "tamam");
        run("yaghane_teslim", j("id", Long.toString(b)), "tamam");
        ok(YaghaneQueue.DONE.equals(ticket(a).status) && YaghaneQueue.DONE.equals(ticket(b).status), "teslim edildi");

        boardChecks(a);
        summaryChecks();
        return new long[]{a, b};
    }

    static void boardChecks(long a) throws Exception {
        JSONObject live = engine.read("yaghane_pano", j("baslik", "Kuzey Yağhanesi"));
        JSONObject tv = live.getJSONObject("tv");
        ok("Kuzey Yağhanesi".equals(tv.getString("millTitle")), "TV başlığı");
        ok("2026-12-04".equals(live.getString("tarih")), "boş tarih = bugün");
        String tvText = tv.toString();
        ok(!tvText.contains("35ABC123") && !tvText.contains(PHONE), "TV JSON'unda plaka ve telefon yok");
        ok(!tvText.contains("plate") && !tvText.contains("phone"), "TV JSON'unda plaka/telefon alanı yok");
        JSONArray tickets = live.getJSONArray("biletler");
        ok(tickets.length() == 2, "günün ham bilet listesi");
        JSONObject row = tickets.getJSONObject(0);
        ok(Long.toString(a).equals(row.getString("id")) && "35ABC123".equals(row.getString("plaka")), "kantar satırında plaka");
        ok("Havuz 14".equals(row.getString("kapEtiket")) && "DOKME".equals(row.getString("kapTipi")), "kap/etiket alanı");
        ok("3 Box".equals(tickets.getJSONObject(1).getString("kapEtiket")), "ikinci fişin etiketi");
        ok(!live.toString().contains(PHONE) && !row.has("telefon"), "pano yanıtında telefon hiç yok");
        ok(row.has("surum") && "600.00".equals(row.getString("yagLitre")), "sürüm ve yağ litresi");
        ok(live.getJSONObject("ozet").isNull("sikimda"), "teslimden sonra sıkımda kimse yok");

        JSONObject old = engine.read("yaghane_pano", j("tarih", "2026-12-01"));
        ok(old.getJSONArray("biletler").length() == 0 && "Yağhane".equals(old.getString("baslik")), "geçmiş gün boş");
        expectReadError("yaghane_pano", j("tarih", "2026-12-05"));
        expectReadError("yaghane_pano", j("tarih", "2026-02-30"));
        expectReadError("yaghane_pano", j("plaka", "1"));
    }

    static void summaryChecks() throws Exception {
        JSONObject sum = engine.read("yaghane_ozet", j());
        JSONObject money = sum.getJSONObject("paraKasasi");
        ok("1500.00".equals(money.getString("nakitTl")), "kasa nakit");
        ok("0.00".equals(money.getString("ibanTl")) && "0.00".equals(money.getString("posTl")), "kasa iban/pos");
        ok("0.00".equals(money.getString("masrafTl")) && "1500.00".equals(money.getString("totalTl")), "kasa toplam");
        ok("20.00".equals(sum.getJSONObject("hakYagKasasi").getString("hakYagLitre")), "hak yağ kasası");
        JSONObject cari = sum.getJSONObject("cari");
        ok("0.00".equals(cari.getString("receivableTl")), "peşin ücret cariyi eksiye düşürmedi");
        ok("0.00".equals(cari.getString("oilPurchaseTl")) && "0.00".equals(cari.getString("netTl")), "cari net");
        JSONArray recent = sum.getJSONArray("sonKayitlar");
        ok(recent.length() == 4, "son finans kayıtları (2 tahakkuk + 2 tahsilat)");
        ok("SIKIM_TAHSILAT".equals(recent.getJSONObject(0).getString("tur")), "en yeni kayıt önce");
        ok(!sum.toString().contains(PHONE), "özet yanıtında telefon yok");
        JSONObject empty = engine.read("yaghane_ozet", j("tarih", "2026-11-30"));
        ok("0.00".equals(empty.getJSONObject("paraKasasi").getString("totalTl")), "geçmiş günün kasası boş");
        expectReadError("yaghane_ozet", j("tarih", "yarin"));
    }

    static void expectReadError(String op, JSONObject args) {
        boolean failed = false;
        try {
            engine.read(op, args);
        } catch (Exception e) {
            failed = true;
        }
        ok(failed, op + " geçersiz argümanı reddetti: " + args);
    }

    // ------------------------------------------------------------------ 3) yalnız görüntüleme

    static void readOnly() throws Exception {
        TezgahWebCommands viewer = new TezgahWebCommands(db, MILL, "device:izleyici", false, () -> true, HOST,
                () -> wall, mono::get, () -> 0);
        int queue = rows(YaghaneQueue.TABLE, MILL);
        int finance = rows(YaghaneFinance.TABLE, MILL);
        JSONObject[] samples = {
                j("plaka", "35RO1", "uretici", "Okur", "kap_tipi", "BOX", "brut_kg", "100"),
                j("plaka", "35RO1", "yeni_agirlik_kg", "1", "sonraki_uretici", "Z", "sonraki_kap_tipi", "BOX"),
                j("plaka", "35RO1", "dara_kg", "1"),
                j("id", "1"),
                j("id", "1", "yag_litre", "1"),
                j("id", "1"),
                j("uretici", "Okur", "kanal", "NAKIT", "tutar_tl", "10"),
                j("id", "1")};
        for (int i = 0; i < WRITES.length; i++) {
            JSONObject r = send(viewer, command(WRITES[i], samples[i]));
            ok("reddedildi".equals(r.optString("durum")), WRITES[i] + " yalnız görüntülemede reddedildi");
            ok(r.optString("hata").contains("yalnız görüntüleme"), WRITES[i] + " yetki mesajı");
        }
        ok(rows(YaghaneQueue.TABLE, MILL) == queue && rows(YaghaneFinance.TABLE, MILL) == finance, "hiçbir kayıt yazılmadı");
        ok(viewer.read("yaghane_pano", j()).getJSONArray("biletler").length() == 2, "yalnız görüntüleme panoyu okur");
        ok(viewer.read("yaghane_ozet", j()).has("paraKasasi"), "yalnız görüntüleme özeti okur");

        TezgahWebCommands full = new TezgahWebCommands(db, MILL, "device:sonra-dusen", true, () -> true, HOST,
                () -> wall, mono::get, () -> 0);
        full.downgrade();
        JSONObject r = send(full, command("kantar_ilk_tartim", samples[0]));
        ok("reddedildi".equals(r.optString("durum")), "telefondan yetkisi düşürülen bilgisayar yazamaz");
        ok(rows(YaghaneQueue.TABLE, MILL) == queue, "düşürülen yetkiyle kayıt yok");
    }

    // ------------------------------------------------------------------ 4) idempotency

    static void idempotency() throws Exception {
        int queue = rows(YaghaneQueue.TABLE, MILL);
        JSONObject request = command("kantar_ilk_tartim",
                j("plaka", "35 TT 1", "uretici", "Ayşe Demir", "kap_tipi", "CUVAL", "kap_adet", 12, "brut_kg", "800"));
        JSONObject first = send(engine, request);
        JSONObject again = send(engine, new JSONObject(request.toString()));
        ok("tamam".equals(first.optString("durum")), "ilk gönderim kaydedildi");
        ok(first.toString().equals(again.toString()), "tekrar gönderim aynı sonucu döndürdü");
        ok(rows(YaghaneQueue.TABLE, MILL) == queue + 1, "aynı komut ID çift fiş açmadı");

        JSONObject changed = new JSONObject(request.toString());
        changed.getJSONObject("alanlar").put("brut_kg", "900");
        JSONObject clash = send(engine, changed);
        ok("reddedildi".equals(clash.optString("durum")), "aynı ID farklı alanlarla reddedildi");
        ok(clash.optString("hata").contains("farklı alanlarla"), "aynı ID farklı alanlarla kullanılamaz");
        ok(rows(YaghaneQueue.TABLE, MILL) == queue + 1, "farklı alanlı tekrar da fiş açmadı");

        int finance = rows(YaghaneFinance.TABLE, MILL);
        JSONObject fee = command("yaghane_tahsilat", j("uretici", "Ayşe Demir", "kanal", "POS", "tutar_tl", "250.00"));
        send(engine, fee);
        send(engine, new JSONObject(fee.toString()));
        send(engine, new JSONObject(fee.toString()));
        ok(rows(YaghaneFinance.TABLE, MILL) == finance + 2, "üç gönderim tek tahsilat (tahakkuk + tahsilat)");

        JSONObject stored = engine.read("komut_sonucu", j("id", request.getString("id")));
        ok("tamam".equals(stored.optString("durum")), "komut sonucu sonradan okunur");
    }

    // ------------------------------------------------------------------ 5) iptal telefon onayı ister

    static void cancelNeedsPhone(long[] ids) throws Exception {
        long open = YaghaneQueue.findOpenByPlate(db, MILL, "2026-12-04", "35TT1").id;
        int before = prompts.size();
        JSONObject pending = run("yaghane_iptal", j("id", Long.toString(open)), "onay_bekleniyor");
        ok(prompts.size() == before + 1 && prompts.get(before).contains("iptal edilecek"), "telefona onay soruldu");
        ok(YaghaneQueue.WEIGHING_1.equals(ticket(open).status), "onaydan önce fiş değişmedi");
        run("yaghane_iptal", j("id", Long.toString(ids[1])), "reddedildi");

        engine.decide(pending.getString("id"), false);
        ok("iptal".equals(last().optString("durum")), "telefonda reddedilen iptal uygulanmadı");
        ok(YaghaneQueue.WEIGHING_1.equals(ticket(open).status), "reddedince fiş açık kaldı");

        JSONObject stale = run("yaghane_iptal", j("id", Long.toString(open)), "onay_bekleniyor");
        run("kantar_ikinci_tartim", j("id", Long.toString(open), "dara_kg", "100"), "tamam");
        engine.decide(stale.getString("id"), true);
        ok("reddedildi".equals(last().optString("durum")), "onay beklerken değişen fiş iptal edilmedi");
        ok(YaghaneQueue.QUEUED.equals(ticket(open).status), "değişen fiş sırada kaldı");

        JSONObject approveRequest = command("yaghane_iptal", j("id", Long.toString(open)));
        JSONObject approve = send(engine, approveRequest);
        ok("onay_bekleniyor".equals(approve.optString("durum")), "iptal yeniden onaya gitti");
        engine.decide(approve.getString("id"), true);
        JSONObject done = last();
        ok("tamam".equals(done.optString("durum")), "telefonda onaylanan iptal uygulandı: " + done);
        ok(done.getJSONObject("ozet").getString("mesaj").contains("iptal edildi"), "iptal mesajı");
        ok(YaghaneQueue.CANCELLED.equals(ticket(open).status), "fiş iptal edildi");
        JSONObject again = send(engine, new JSONObject(approveRequest.toString()));
        ok("tamam".equals(again.optString("durum")), "onaylanmış iptalin tekrarı aynı sonucu döndürür");
        run("yaghane_iptal", j("id", Long.toString(open)), "reddedildi");
    }

    static JSONObject last() {
        ok(!events.isEmpty(), "telefon kararı bilgisayara bildirildi");
        return events.get(events.size() - 1);
    }

    // ------------------------------------------------------------------ hesap yalıtımı

    static void isolation(long[] ids) throws Exception {
        TezgahWebCommands other = new TezgahWebCommands(db, OTHER, "room", true, () -> true, HOST,
                () -> wall, mono::get, () -> 0);
        JSONObject r = send(other, command("yaghane_uretime_al", j("id", Long.toString(ids[0]))));
        ok("reddedildi".equals(r.optString("durum")), "başka hesap fişe dokunamaz");
        JSONObject t = send(other, command("yaghane_tahsilat", j("uretici", "Ahmet Yılmaz", "kanal", "NAKIT",
                "tutar_tl", "5", "queue_id", Long.toString(ids[0]))));
        ok("reddedildi".equals(t.optString("durum")), "başka hesabın fişine tahsilat yazılmaz");
        ok(other.read("yaghane_pano", j()).getJSONArray("biletler").length() == 0, "başka hesabın panosu boş");
        ok("0.00".equals(other.read("yaghane_ozet", j()).getJSONObject("paraKasasi").getString("nakitTl")),
                "başka hesabın kasası boş");
    }

    // ------------------------------------------------------------------ 6) yedek

    static void backup(String dbFile, String bridge) throws Exception {
        Map<String, Object> prefs = new LinkedHashMap<>();
        prefs.put("tare", 2L);
        int queue = rows(YaghaneQueue.TABLE, MILL);
        int finance = rows(YaghaneFinance.TABLE, MILL);
        String text = TezgahBackup.export(db, MILL, prefs, wall);
        ok(text.contains("#TABLE yaghane_queue") && text.contains("#TABLE yaghane_finance"), "yeni yedekte yağhane");
        ok(!text.contains("owner_uid"), "yedek dosyasında owner_uid yok");
        TezgahBackup.Data data = TezgahBackup.parse(text);
        ok(data.rowCount(YaghaneQueue.TABLE) == queue && data.rowCount(YaghaneFinance.TABLE) == finance, "satır sayıları");
        ok(TezgahBackup.describe(data).contains("yağhane fişi"), "özet yağhane fişini söyler");
        ok(TezgahBackup.describe(data).contains("yağhane kasa"), "özet yağhane kasasını söyler");

        db.execSQL("UPDATE yaghane_queue SET producer_name='BOZULDU' WHERE owner_uid=?", new Object[]{MILL});
        db.execSQL("DELETE FROM yaghane_finance WHERE owner_uid=?", new Object[]{MILL});
        int written = TezgahBackup.restore(db, MILL, data);
        ok(written >= queue + finance, "yeni yedek geri yüklendi");
        ok(rows(YaghaneQueue.TABLE, MILL) == queue && rows(YaghaneFinance.TABLE, MILL) == finance, "satırlar döndü");
        ok("Ahmet Yılmaz".equals(YaghaneQueue.listDay(db, MILL, "2026-12-04").get(0).producerName), "içerik döndü");
        ok(PHONE.equals(YaghaneQueue.listDay(db, MILL, "2026-12-04").get(0).phone), "telefon yerel yedekte korunur");
        List<YaghaneFinance.Entry> entries = YaghaneFinance.listEntries(db, MILL, null, 0);
        int linked = 0;
        for (YaghaneFinance.Entry e : entries) {
            if (e.queueId > 0) {
                linked++;
                ok(YaghaneQueue.get(db, MILL, e.queueId) != null, "finans ↔ fiş bağı (id) korundu");
            }
        }
        ok(linked == 4, "fişe bağlı dört finans hareketi geri geldi");
        ok("1500.00".equals(engine.read("yaghane_ozet", j()).getJSONObject("paraKasasi").getString("nakitTl")),
                "geri yükleme sonrası kasa aynı");

        // Aynı telefonda başka hesap: id'ler korunduğu için çakışır; işlem bütünüyle geri alınır (mevcut davranış).
        ok(TezgahBackup.restore(db, "ayni-telefon-baska-hesap", data) == -1, "aynı telefonda id çakışması reddedilir");
        ok(rows(YaghaneQueue.TABLE, "ayni-telefon-baska-hesap") == 0, "reddedilen yükleme yarım satır bırakmadı");
        ok(rows(YaghaneQueue.TABLE, MILL) == queue && rows(YaghaneFinance.TABLE, MILL) == finance, "bu hesap değişmedi");

        // Yeni telefon (boş veritabanı): satırlar yeni hesabın owner_uid'iyle yazılır.
        SQLiteDatabase fresh = new SQLiteDatabase(dbFile + ".yeni", bridge);
        ok(TezgahBackup.restore(fresh, "yeni-telefon", data) == written, "yeni telefonda geri yükleme");
        ok(YaghaneQueue.listDay(fresh, "yeni-telefon", "2026-12-04").size() == queue, "fişler yeni hesapta");
        ok(YaghaneQueue.listDay(fresh, MILL, "2026-12-04").isEmpty(), "eski hesap adına satır yazılmadı");
        near(1500, YaghaneFinance.cashboxDay(fresh, "yeni-telefon", "2026-12-04").nakitTl, "yeni telefonda kasa");
        fresh.close();

        String legacy = "ZEYTIN-DEFTERI-YEDEK 1\n"
                + "@created 1761330000000\n"
                + "#TABLE tezgah_purchases\n"
                + "#COLS id\trecord_date\tseller_name\tcreated_at\n"
                + "I501\tS2026-10-24\tSEski Üretici\tI1\n"
                + "#PREF tare\tI2\n";
        TezgahBackup.Data old = TezgahBackup.parse(legacy);
        ok(old.rowCount(YaghaneQueue.TABLE) == 0 && !old.cols.containsKey(YaghaneQueue.TABLE), "eski yedekte yağhane yok");
        int oldWritten = TezgahBackup.restore(db, MILL, old);
        ok(oldWritten == 1, "yağhanesiz eski yedek hatasız yüklendi");
        ok(rows(YaghaneQueue.TABLE, MILL) == queue && rows(YaghaneFinance.TABLE, MILL) == finance,
                "eski yedek yağhane kayıtlarına dokunmadı");
        ok(TezgahPurchases.get(db, MILL, 501) != null, "eski yedeğin alımı geldi");
        ok(TezgahBackup.describe(old).equals("1 alım"), "eski yedeğin özeti değişmedi");

        String counted = "ZEYTIN-DEFTERI-YEDEK 1\n"
                + "@created 1\n"
                + "@tables 2\n"
                + "@rows 2\n"
                + "#TABLE yaghane_queue\n"
                + "#COLS id\tqueue_date\tticket_no\tproducer_name\tgelecek_surum_sutunu\n"
                + "I900\tS2026-12-03\tI1\tSYarın Gelen\tSx\n"
                + "#TABLE gelecekte_eklenen_tablo\n"
                + "#COLS id\n"
                + "I1\n";
        TezgahBackup.Data future = TezgahBackup.parse(counted);
        ok(TezgahBackup.restore(db, "ileri", future) == 1, "bilinmeyen sütun/tablo atlanır, yağhane satırı yazılır");
        ok(YaghaneQueue.get(db, "ileri", 900) != null, "kısmi sütunlu yağhane satırı geri geldi");
    }
}
