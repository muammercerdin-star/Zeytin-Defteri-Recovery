package com.zeytindefteri.app;

import android.content.ContentValues;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Yağhane (fabrika) kantar ve sıkım sırası çekirdeği. Arayüzsüz, çevrimdışı öncelikli, kendi tablosunu kurar.
 *
 * Akış: 1. tartım (brüt, WEIGHING_1) → boşaltma tartımı (dara → net, QUEUED) → sıkım (PRESSING)
 * → yağ hazır (READY, TV'de sesli anons) → teslim (DONE). Her an iptal (CANCELLED) olabilir.
 * Tek kamyonda birden çok üreticinin malı varsa partialUnload ile parça parça ara tartım yapılır.
 *
 * Tüm sorgular owner_uid (yağhane hesabı) ile sınırlanır; başka hesabın kaydına dokunulmaz.
 */
public final class YaghaneQueue {
    public static final String TABLE = "yaghane_queue";

    public static final String TYPE_DOKME = "DOKME";
    public static final String TYPE_BOX = "BOX";
    public static final String TYPE_CUVAL = "CUVAL";

    /** 1. tartım yapıldı (brüt), boşaltma tartımı bekleniyor. */
    public static final String WEIGHING_1 = "WEIGHING_1";
    /** Net kesinleşti, sıkım sırasında. */
    public static final String QUEUED = "QUEUED";
    /** Üretime son giren / sıkımda. */
    public static final String PRESSING = "PRESSING";
    /** Yağınız hazır. */
    public static final String READY = "READY";
    /** Teslim edildi. */
    public static final String DONE = "DONE";
    /** İptal. */
    public static final String CANCELLED = "CANCELLED";

    private static final String COLUMNS = "id, owner_uid, queue_date, ticket_no, plate, producer_name, phone, "
            + "container_type, container_label, container_count, gross_kg, tare_kg, net_kg, oil_litre, status, "
            + "note, announce_seq, notified_three, created_at, updated_at";

    private YaghaneQueue() {
    }

    /** Bir sıra kaydı (kantar fişi). */
    public static final class Ticket {
        public long id;
        public String ownerUid = "";
        public String queueDate = "";
        public int ticketNo;
        public String plate = "";
        public String producerName = "";
        public String phone = "";
        public String containerType = TYPE_DOKME;
        public String containerLabel = "";
        public int containerCount;
        public double grossKg;
        public double tareKg;
        public double netKg;
        public double oilLitre;
        public String status = WEIGHING_1;
        public String note = "";
        public int announceSeq;
        public boolean notifiedThree;
        public long createdAt;
        public long updatedAt;
    }

    /** Günün kantar/sıkım özeti. */
    public static final class DaySummary {
        /** Şu an sıkımda olan kayıt (yoksa null). */
        public Ticket pressing;
        /** Kantarda brüt tartılmış, boşaltma bekleyen araç sayısı. */
        public int weighingCount;
        /** Sırada bekleyen üretici sayısı (QUEUED). */
        public int queuedCount;
        /** Sırada bekleyenlerin toplam net kg'ı. */
        public double queuedNetKg;
        /** Yağı hazır olup henüz teslim edilmemiş kişi sayısı. */
        public int readyCount;
        /** Yağı belli olan (READY/DONE, oil_litre > 0) kayıtlardan ortalama kg/lt verim; veri yoksa 0. */
        public double avgKgPerLitre;
    }

    /** Tabloyu kurar (varsa dokunmaz). */
    public static void ensure(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE IF NOT EXISTS " + TABLE + " ("
                + "id INTEGER PRIMARY KEY AUTOINCREMENT, "
                + "owner_uid TEXT DEFAULT '', "
                + "queue_date TEXT NOT NULL, "
                + "ticket_no INTEGER NOT NULL, "
                + "plate TEXT DEFAULT '', "
                + "producer_name TEXT NOT NULL, "
                + "phone TEXT DEFAULT '', "
                + "container_type TEXT DEFAULT 'DOKME', "
                + "container_label TEXT DEFAULT '', "
                + "container_count INTEGER DEFAULT 0, "
                + "gross_kg REAL DEFAULT 0, "
                + "tare_kg REAL DEFAULT 0, "
                + "net_kg REAL DEFAULT 0, "
                + "oil_litre REAL DEFAULT 0, "
                + "status TEXT DEFAULT 'WEIGHING_1', "
                + "note TEXT DEFAULT '', "
                + "announce_seq INTEGER DEFAULT 0, "
                + "notified_three INTEGER DEFAULT 0, "
                + "created_at INTEGER DEFAULT 0, "
                + "updated_at INTEGER DEFAULT 0)");
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_yaghane_queue_day ON " + TABLE + " (owner_uid, queue_date)");
    }

    /** Plakayı büyük harfe çevirir, tüm boşlukları ve tireleri atar ("35 abc 123" → "35ABC123"). */
    public static String normalizePlate(String raw) {
        if (raw == null) {
            return "";
        }
        String upper = raw.toUpperCase(Locale.US);
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < upper.length(); i++) {
            char c = upper.charAt(i);
            if (Character.isWhitespace(c) || c == '-') {
                continue;
            }
            out.append(c);
        }
        return out.toString();
    }

    /** Bilinmeyen kap tipini dökme sayar. */
    public static String normalizeType(String raw) {
        String t = raw == null ? "" : raw.trim().toUpperCase(Locale.US);
        if (TYPE_BOX.equals(t) || TYPE_CUVAL.equals(t)) {
            return t;
        }
        return TYPE_DOKME;
    }

    private static String clean(String raw) {
        return raw == null ? "" : raw.trim();
    }

    private static String owner(String raw) {
        return raw == null ? "" : raw;
    }

    /** Günün sıradaki fiş numarası (1, 2, 3...). */
    static int nextTicketNo(SQLiteDatabase db, String owner, String date) {
        Cursor c = db.rawQuery("SELECT MAX(ticket_no) FROM " + TABLE + " WHERE owner_uid=? AND queue_date=?",
                new String[]{owner(owner), date});
        try {
            if (c.moveToFirst() && !c.isNull(0)) {
                return c.getInt(0) + 1;
            }
            return 1;
        } finally {
            c.close();
        }
    }

    /**
     * 1. tartım (brüt): yeni fiş açar, günlük fiş numarası atar, durum WEIGHING_1.
     *
     * @return yeni kaydın id'si; üretici adı boşsa ya da brüt 0'dan küçükse -1.
     */
    public static long firstWeighing(SQLiteDatabase db, String owner, String date, String plate,
                                     String producerName, String phone, String containerType,
                                     String containerLabel, int containerCount, double grossKg,
                                     String note, long now) {
        String name = clean(producerName);
        if (name.isEmpty() || date == null || date.trim().isEmpty() || grossKg < 0) {
            return -1;
        }
        ContentValues v = new ContentValues();
        v.put("owner_uid", owner(owner));
        v.put("queue_date", date.trim());
        v.put("ticket_no", nextTicketNo(db, owner, date.trim()));
        v.put("plate", normalizePlate(plate));
        v.put("producer_name", name);
        v.put("phone", clean(phone));
        v.put("container_type", normalizeType(containerType));
        v.put("container_label", clean(containerLabel));
        v.put("container_count", Math.max(0, containerCount));
        v.put("gross_kg", grossKg);
        v.put("tare_kg", 0.0);
        v.put("net_kg", 0.0);
        v.put("oil_litre", 0.0);
        v.put("status", WEIGHING_1);
        v.put("note", clean(note));
        v.put("announce_seq", 0);
        v.put("notified_three", 0);
        v.put("created_at", now);
        v.put("updated_at", now);
        return db.insert(TABLE, null, v);
    }

    /** O gün plakadaki açık (WEIGHING_1) aracı bulur; birden çoksa en son açılanı. Yoksa null. */
    public static Ticket findOpenByPlate(SQLiteDatabase db, String owner, String date, String plate) {
        String p = normalizePlate(plate);
        if (p.isEmpty()) {
            return null;
        }
        List<Ticket> list = query(db, "owner_uid=? AND queue_date=? AND plate=? AND status=?",
                new String[]{owner(owner), date, p, WEIGHING_1}, "id DESC", 1);
        return list.isEmpty() ? null : list.get(0);
    }

    /** Kaydı id ile getirir (yalnız bu hesabın). */
    public static Ticket get(SQLiteDatabase db, String owner, long id) {
        List<Ticket> list = query(db, "owner_uid=? AND id=?",
                new String[]{owner(owner), String.valueOf(id)}, "id", 1);
        return list.isEmpty() ? null : list.get(0);
    }

    /**
     * Tek kamyonda parçalı mal: açık kaydın malı indirildi, kamyon yeniden tartıldı.
     * Açık kayıt: dara = newVehicleWeightKg, net = brüt − dara, durum QUEUED.
     * Ardından kamyonda kalan ağırlık (newVehicleWeightKg) sıradaki üreticinin brütü olur; aynı plakayla yeni
     * WEIGHING_1 kaydı açılır.
     *
     * @return yeni açılan kaydın id'si; açık kayıt yoksa, ağırlık geçersizse ya da sıradaki ad boşsa -1.
     */
    public static long partialUnload(SQLiteDatabase db, String owner, long openTicketId, double newVehicleWeightKg,
                                     String nextProducerName, String nextPhone, String nextContainerType,
                                     String nextContainerLabel, int nextContainerCount, String nextNote, long now) {
        Ticket open = get(db, owner, openTicketId);
        if (open == null || !WEIGHING_1.equals(open.status)) {
            return -1;
        }
        if (newVehicleWeightKg < 0 || newVehicleWeightKg > open.grossKg) {
            return -1;
        }
        if (clean(nextProducerName).isEmpty()) {
            return -1;
        }
        db.beginTransaction();
        try {
            closeWeighing(db, open, newVehicleWeightKg, now);
            long nextId = firstWeighing(db, owner, open.queueDate, open.plate, nextProducerName, nextPhone,
                    nextContainerType, nextContainerLabel, nextContainerCount, newVehicleWeightKg, nextNote, now);
            db.setTransactionSuccessful();
            return nextId;
        } finally {
            db.endTransaction();
        }
    }

    /**
     * Son boşaltma tartımı: dara ve net hesaplanır, durum QUEUED.
     *
     * @return güncellendiyse true; kayıt yoksa, açık değilse ya da dara geçersizse false.
     */
    public static boolean secondWeighing(SQLiteDatabase db, String owner, long id, double tareKg, long now) {
        Ticket t = get(db, owner, id);
        if (t == null || !WEIGHING_1.equals(t.status) || tareKg < 0) {
            return false;
        }
        return closeWeighing(db, t, tareKg, now);
    }

    private static boolean closeWeighing(SQLiteDatabase db, Ticket t, double tareKg, long now) {
        double net = Math.max(0, t.grossKg - tareKg);
        ContentValues v = new ContentValues();
        v.put("tare_kg", tareKg);
        v.put("net_kg", net);
        v.put("status", QUEUED);
        v.put("updated_at", now);
        return update(db, t.ownerUid, t.id, v);
    }

    /**
     * Seçili kaydı sıkıma alır. O gün sıkımda olan başka kayıt varsa READY yapılır (anons artmaz; anons
     * yağ çıkışı girildiğinde markOilReady ile yapılır).
     *
     * @return kayıt sıradaysa (QUEUED) true.
     */
    public static boolean startPressing(SQLiteDatabase db, String owner, long id, long now) {
        Ticket t = get(db, owner, id);
        if (t == null || !QUEUED.equals(t.status)) {
            return false;
        }
        db.beginTransaction();
        try {
            List<Ticket> current = query(db, "owner_uid=? AND queue_date=? AND status=?",
                    new String[]{owner(owner), t.queueDate, PRESSING}, "id", 0);
            for (Ticket p : current) {
                ContentValues done = new ContentValues();
                done.put("status", READY);
                done.put("updated_at", now);
                update(db, owner, p.id, done);
            }
            ContentValues v = new ContentValues();
            v.put("status", PRESSING);
            v.put("updated_at", now);
            boolean ok = update(db, owner, id, v);
            db.setTransactionSuccessful();
            return ok;
        } finally {
            db.endTransaction();
        }
    }

    /**
     * Yağ hazır: çıkan yağ (oilLitre > 0 ise) yazılır, durum READY, TV anonsu için announce_seq bir artar.
     * Sırada (QUEUED), sıkımda (PRESSING) ya da zaten hazır (READY, yeniden anons) kayıt için çalışır.
     */
    public static boolean markOilReady(SQLiteDatabase db, String owner, long id, double oilLitre, long now) {
        Ticket t = get(db, owner, id);
        if (t == null) {
            return false;
        }
        boolean allowed = QUEUED.equals(t.status) || PRESSING.equals(t.status) || READY.equals(t.status);
        if (!allowed) {
            return false;
        }
        ContentValues v = new ContentValues();
        if (oilLitre > 0) {
            v.put("oil_litre", oilLitre);
        }
        v.put("status", READY);
        v.put("announce_seq", t.announceSeq + 1);
        v.put("updated_at", now);
        return update(db, owner, id, v);
    }

    /** Yağ teslim edildi (yalnız READY kayıt). */
    public static boolean markDelivered(SQLiteDatabase db, String owner, long id, long now) {
        Ticket t = get(db, owner, id);
        if (t == null || !READY.equals(t.status)) {
            return false;
        }
        ContentValues v = new ContentValues();
        v.put("status", DONE);
        v.put("updated_at", now);
        return update(db, owner, id, v);
    }

    /** Fişi iptal eder (teslim edilmiş ya da zaten iptal kayıt değişmez). */
    public static boolean cancelTicket(SQLiteDatabase db, String owner, long id, long now) {
        Ticket t = get(db, owner, id);
        if (t == null || DONE.equals(t.status) || CANCELLED.equals(t.status)) {
            return false;
        }
        ContentValues v = new ContentValues();
        v.put("status", CANCELLED);
        v.put("updated_at", now);
        return update(db, owner, id, v);
    }

    /** Günün tüm fişleri, fiş numarası sırasıyla. */
    public static List<Ticket> listDay(SQLiteDatabase db, String owner, String date) {
        return query(db, "owner_uid=? AND queue_date=?", new String[]{owner(owner), date}, "ticket_no, id", 0);
    }

    /** Gün özeti (iptaller sayılmaz). */
    public static DaySummary daySummary(List<Ticket> list) {
        DaySummary s = new DaySummary();
        double yieldKg = 0;
        double yieldLitre = 0;
        if (list == null) {
            return s;
        }
        for (Ticket t : list) {
            if (PRESSING.equals(t.status)) {
                s.pressing = t;
            } else if (WEIGHING_1.equals(t.status)) {
                s.weighingCount++;
            } else if (QUEUED.equals(t.status)) {
                s.queuedCount++;
                s.queuedNetKg += t.netKg;
            } else if (READY.equals(t.status)) {
                s.readyCount++;
            }
            boolean pressed = READY.equals(t.status) || DONE.equals(t.status);
            if (pressed && t.oilLitre > 0 && t.netKg > 0) {
                yieldKg += t.netKg;
                yieldLitre += t.oilLitre;
            }
        }
        if (yieldLitre > 0) {
            s.avgKgPerLitre = yieldKg / yieldLitre;
        }
        return s;
    }

    /**
     * TV panosu için JSON. Üretici tam adıyla yazılır (aynı köyde birden çok "Ahmet Y." olabildiği için).
     * Ekran herkese açık olduğundan telefon ve plaka hiçbir zaman yazılmaz.
     */
    public static String tvSnapshotJson(String millTitle, String date, List<Ticket> dayList) {
        return tvSnapshotJson(millTitle, date, dayList, false);
    }

    /**
     * TV panosu için JSON.
     *
     * @param maskNames true ise ad "Ahmet Y." biçiminde kısaltılır; false ise tam ad yazılır.
     *                  Telefon ve plaka her iki durumda da yazılmaz.
     */
    public static String tvSnapshotJson(String millTitle, String date, List<Ticket> dayList, boolean maskNames) {
        DaySummary s = daySummary(dayList);
        StringBuilder ready = new StringBuilder();
        StringBuilder queued = new StringBuilder();
        StringBuilder weighing = new StringBuilder();
        if (dayList != null) {
            for (Ticket t : dayList) {
                if (READY.equals(t.status)) {
                    appendItem(ready, t, maskNames);
                } else if (QUEUED.equals(t.status)) {
                    appendItem(queued, t, maskNames);
                } else if (WEIGHING_1.equals(t.status)) {
                    appendItem(weighing, t, maskNames);
                }
            }
        }
        StringBuilder out = new StringBuilder();
        out.append('{');
        out.append("\"millTitle\":").append(quote(millTitle)).append(',');
        out.append("\"date\":").append(quote(date)).append(',');
        out.append("\"pressing\":");
        if (s.pressing == null) {
            out.append("null");
        } else {
            out.append(itemJson(s.pressing, maskNames));
        }
        out.append(',');
        out.append("\"readyList\":[").append(ready).append("],");
        out.append("\"queuedList\":[").append(queued).append("],");
        out.append("\"weighing1List\":[").append(weighing).append("],");
        out.append("\"totalQueuedNetKg\":").append(number(s.queuedNetKg));
        out.append('}');
        return out.toString();
    }

    /** Herkese açık ekranlar için kısa ad: "ahmet yılmaz" → "Ahmet Y.". */
    public static String displayName(String full) {
        String name = clean(full);
        if (name.isEmpty()) {
            return "";
        }
        String[] parts = name.split("\\s+");
        StringBuilder out = new StringBuilder();
        out.append(capitalize(parts[0]));
        if (parts.length > 1) {
            String last = parts[parts.length - 1];
            String initial = last.substring(0, 1).toUpperCase(Locale.forLanguageTag("tr-TR"));
            out.append(' ').append(initial).append('.');
        }
        return out.toString();
    }

    private static String capitalize(String word) {
        Locale tr = Locale.forLanguageTag("tr-TR");
        String head = word.substring(0, 1).toUpperCase(tr);
        String tail = word.substring(1).toLowerCase(tr);
        return head + tail;
    }

    private static void appendItem(StringBuilder list, Ticket t, boolean maskNames) {
        if (list.length() > 0) {
            list.append(',');
        }
        list.append(itemJson(t, maskNames));
    }

    private static String itemJson(Ticket t, boolean maskNames) {
        StringBuilder out = new StringBuilder();
        out.append('{');
        out.append("\"ticketNo\":").append(t.ticketNo).append(',');
        String name = maskNames ? displayName(t.producerName) : t.producerName.trim();
        out.append("\"name\":").append(quote(name)).append(',');
        out.append("\"containerType\":").append(quote(t.containerType)).append(',');
        out.append("\"netKg\":").append(number(t.netKg)).append(',');
        out.append("\"oilLitre\":").append(number(t.oilLitre)).append(',');
        out.append("\"announceSeq\":").append(t.announceSeq);
        out.append('}');
        return out.toString();
    }

    static String number(double d) {
        if (Double.isNaN(d) || Double.isInfinite(d)) {
            return "0";
        }
        double rounded = Math.round(d * 100.0) / 100.0;
        if (rounded == Math.rint(rounded)) {
            return String.valueOf((long) rounded);
        }
        return String.valueOf(rounded);
    }

    static String quote(String s) {
        if (s == null) {
            return "null";
        }
        StringBuilder out = new StringBuilder();
        out.append('"');
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '"' || c == '\\') {
                out.append('\\').append(c);
            } else if (c == '\n') {
                out.append("\\n");
            } else if (c == '\r') {
                out.append("\\r");
            } else if (c == '\t') {
                out.append("\\t");
            } else if (c < 0x20) {
                out.append(String.format(Locale.US, "\\u%04x", (int) c));
            } else {
                out.append(c);
            }
        }
        out.append('"');
        return out.toString();
    }

    private static boolean update(SQLiteDatabase db, String owner, long id, ContentValues v) {
        int changed = db.update(TABLE, v, "owner_uid=? AND id=?", new String[]{owner(owner), String.valueOf(id)});
        return changed > 0;
    }

    private static List<Ticket> query(SQLiteDatabase db, String where, String[] args, String order, int limit) {
        String sql = "SELECT " + COLUMNS + " FROM " + TABLE + " WHERE " + where + " ORDER BY " + order;
        if (limit > 0) {
            sql = sql + " LIMIT " + limit;
        }
        List<Ticket> out = new ArrayList<>();
        Cursor c = db.rawQuery(sql, args);
        try {
            while (c.moveToNext()) {
                out.add(read(c));
            }
        } finally {
            c.close();
        }
        return out;
    }

    private static Ticket read(Cursor c) {
        Ticket t = new Ticket();
        t.id = c.getLong(0);
        t.ownerUid = nz(c.getString(1));
        t.queueDate = nz(c.getString(2));
        t.ticketNo = c.getInt(3);
        t.plate = nz(c.getString(4));
        t.producerName = nz(c.getString(5));
        t.phone = nz(c.getString(6));
        t.containerType = nz(c.getString(7));
        t.containerLabel = nz(c.getString(8));
        t.containerCount = c.getInt(9);
        t.grossKg = c.getDouble(10);
        t.tareKg = c.getDouble(11);
        t.netKg = c.getDouble(12);
        t.oilLitre = c.getDouble(13);
        t.status = nz(c.getString(14));
        t.note = nz(c.getString(15));
        t.announceSeq = c.getInt(16);
        t.notifiedThree = c.getInt(17) != 0;
        t.createdAt = c.getLong(18);
        t.updatedAt = c.getLong(19);
        return t;
    }

    private static String nz(String s) {
        return s == null ? "" : s;
    }
}
