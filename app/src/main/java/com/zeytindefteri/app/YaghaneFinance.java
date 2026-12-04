package com.zeytindefteri.app;

import android.content.ContentValues;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Yağhane (fabrika) cari ve çift kasa motoru: Para Kasası (TL) + Hak Yağ Kasası (litre).
 * Arayüzsüz, çevrimdışı öncelikli, kendi tablosunu kurar.
 *
 * Fabrika gerçekliği: üreticiye zeytin borcu yazılmaz. Üretici sıkım bedelini öder ya da hak yağ bırakır;
 * isterse yağını fabrikaya satar (YAG_ALIMI).
 *
 * Kurallar:
 * - SIKIM_ALACAK yalnız tahakkuktur: kasaya girmez, açık alacağı artırır.
 * - SIKIM_TAHSILAT ve TAHSILAT_GIRIS açık alacağı düşer. NAKIT/IBAN/POS ise Para Kasası'na girer;
 *   HAK_YAG ise litre Hak Yağ Kasası'na girer, amount_tl (hak yağın TL karşılığı) yalnız alacaktan düşülür.
 * - DOKME_SATIS / PIRINA_SATIS: NAKIT/IBAN/POS ise o an tahsil edilmiş sayılır (kasaya girer);
 *   VERESIYE ise açık alacak olur.
 * - YAG_ALIMI: NAKIT/IBAN/POS ise kasadan çıkar; VERESIYE ise üreticiye açık borç (ödenecek) olur.
 * - MASRAF_CIKIS kasadan çıkar.
 */
public final class YaghaneFinance {
    public static final String TABLE = "yaghane_finance";

    public static final String SIKIM_ALACAK = "SIKIM_ALACAK";
    public static final String SIKIM_TAHSILAT = "SIKIM_TAHSILAT";
    public static final String DOKME_SATIS = "DOKME_SATIS";
    public static final String PIRINA_SATIS = "PIRINA_SATIS";
    public static final String YAG_ALIMI = "YAG_ALIMI";
    public static final String TAHSILAT_GIRIS = "TAHSILAT_GIRIS";
    public static final String MASRAF_CIKIS = "MASRAF_CIKIS";

    public static final String NAKIT = "NAKIT";
    public static final String IBAN = "IBAN";
    public static final String POS = "POS";
    public static final String HAK_YAG = "HAK_YAG";
    public static final String VERESIYE = "VERESIYE";

    private static final String[] KINDS = {
            SIKIM_ALACAK, SIKIM_TAHSILAT, DOKME_SATIS, PIRINA_SATIS, YAG_ALIMI, TAHSILAT_GIRIS, MASRAF_CIKIS
    };
    private static final String[] CHANNELS = {NAKIT, IBAN, POS, HAK_YAG, VERESIYE};

    private static final String COLUMNS = "id, owner_uid, entry_date, queue_id, party_name, kind, channel, "
            + "amount_tl, oil_litre, note, created_at";

    private YaghaneFinance() {
    }

    /** Bir cari / kasa hareketi. */
    public static final class Entry {
        public long id;
        public String ownerUid = "";
        public String entryDate = "";
        public long queueId;
        public String partyName = "";
        public String kind = "";
        public String channel = NAKIT;
        public double amountTl;
        public double oilLitre;
        public String note = "";
        public long createdAt;
    }

    /** Günlük çift kasa. */
    public static final class Cashbox {
        /** Kasaya giren nakit. */
        public double nakitTl;
        /** Hesaba IBAN ile giren. */
        public double ibanTl;
        /** POS ile giren. */
        public double posTl;
        /** İşletme gideri (MASRAF_CIKIS). */
        public double masrafTl;
        /** Peşin ödenen yağ alımı (NAKIT/IBAN/POS ile YAG_ALIMI). */
        public double oilPaidTl;
        /** Net Para Kasası: nakit + iban + pos − masraf − peşin yağ alımı. */
        public double totalTl;
        /** Hak Yağ Kasası (litre). */
        public double hakYagLitre;
    }

    /** Cari özet (açık bakiyeler). */
    public static final class Cari {
        /** Açık Sıkım & Satış Alacağı: tahakkuk + veresiye satış − tahsilatlar (hak yağın TL karşılığı dahil). */
        public double receivableTl;
        /** Fabrikaya Yağ Alımı: üreticiye henüz ödenmemiş (VERESIYE) yağ alımı. */
        public double oilPurchaseTl;
        /** Net Durum = receivableTl − oilPurchaseTl. */
        public double netTl;
    }

    /** Tabloyu kurar (varsa dokunmaz). */
    public static void ensure(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE IF NOT EXISTS " + TABLE + " ("
                + "id INTEGER PRIMARY KEY AUTOINCREMENT, "
                + "owner_uid TEXT DEFAULT '', "
                + "entry_date TEXT NOT NULL, "
                + "queue_id INTEGER DEFAULT 0, "
                + "party_name TEXT NOT NULL, "
                + "kind TEXT NOT NULL, "
                + "channel TEXT DEFAULT 'NAKIT', "
                + "amount_tl REAL DEFAULT 0, "
                + "oil_litre REAL DEFAULT 0, "
                + "note TEXT DEFAULT '', "
                + "created_at INTEGER DEFAULT 0)");
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_yaghane_finance_day ON " + TABLE + " (owner_uid, entry_date)");
    }

    /** Bilinen işlem türü mü? Büyük harfe çevrilmiş değeri, bilinmiyorsa "" döner. */
    public static String parseKind(String raw) {
        return pick(raw, KINDS);
    }

    /** Bilinen ödeme kanalı mı? Bilinmiyorsa "" döner. */
    public static String parseChannel(String raw) {
        return pick(raw, CHANNELS);
    }

    private static String pick(String raw, String[] allowed) {
        String r = raw == null ? "" : raw.trim().toUpperCase(Locale.US);
        for (String a : allowed) {
            if (a.equals(r)) {
                return a;
            }
        }
        return "";
    }

    /**
     * Hareket ekler.
     *
     * @return yeni id; tür/kanal bilinmiyorsa, taraf adı ya da tarih boşsa, tutar/litre negatifse,
     *         HAK_YAG kanalı sıkım tahsilatı dışında kullanıldıysa -1.
     */
    public static long addEntry(SQLiteDatabase db, String owner, String date, long queueId, String partyName,
                                String kind, String channel, double amountTl, double oilLitre, String note,
                                long now) {
        String k = parseKind(kind);
        String ch = parseChannel(channel);
        String party = partyName == null ? "" : partyName.trim();
        if (k.isEmpty() || ch.isEmpty() || party.isEmpty()) {
            return -1;
        }
        if (date == null || date.trim().isEmpty()) {
            return -1;
        }
        if (amountTl < 0 || oilLitre < 0) {
            return -1;
        }
        if (HAK_YAG.equals(ch) && !SIKIM_TAHSILAT.equals(k)) {
            return -1;
        }
        ContentValues v = new ContentValues();
        v.put("owner_uid", owner == null ? "" : owner);
        v.put("entry_date", date.trim());
        v.put("queue_id", Math.max(0, queueId));
        v.put("party_name", party);
        v.put("kind", k);
        v.put("channel", ch);
        v.put("amount_tl", amountTl);
        v.put("oil_litre", oilLitre);
        v.put("note", note == null ? "" : note.trim());
        v.put("created_at", now);
        return db.insert(TABLE, null, v);
    }

    /**
     * Sıkım ücreti (ekranların tek kapısı). Ücret önce tahakkuk eder (SIKIM_ALACAK, VERESIYE), kanal veresiye
     * değilse aynı anda tahsil edilir (SIKIM_TAHSILAT); böylece peşin ödeme açık alacağı eksiye düşürmez.
     * HAK_YAG kanalında litre zorunludur; amountTl hak yağın TL karşılığıdır ve 0 olabilir (o zaman tahakkuk yazılmaz).
     *
     * @return son yazılan hareketin id'si; kanal bilinmiyorsa, tutar/litre geçersizse ya da ad boşsa -1.
     */
    public static long addPressingFee(SQLiteDatabase db, String owner, String date, long queueId, String partyName,
                                      String channel, double amountTl, double oilLitre, String note, long now) {
        String ch = parseChannel(channel);
        if (ch.isEmpty() || amountTl < 0 || oilLitre < 0) {
            return -1;
        }
        boolean hakYag = HAK_YAG.equals(ch);
        if (hakYag && oilLitre <= 0) {
            return -1;
        }
        if (!hakYag && amountTl <= 0) {
            return -1;
        }
        if (partyName == null || partyName.trim().isEmpty()) {
            return -1;
        }
        double litre = hakYag ? oilLitre : 0;
        db.beginTransaction();
        try {
            long id = 0;
            if (amountTl > 0) {
                id = addEntry(db, owner, date, queueId, partyName, SIKIM_ALACAK, VERESIYE, amountTl, 0, note, now);
            }
            if (id < 0) {
                return -1;
            }
            if (!VERESIYE.equals(ch)) {
                id = addEntry(db, owner, date, queueId, partyName, SIKIM_TAHSILAT, ch, amountTl, litre, note, now);
            }
            if (id <= 0) {
                return -1;
            }
            db.setTransactionSuccessful();
            return id;
        } finally {
            db.endTransaction();
        }
    }

    /** Günün Para Kasası ve Hak Yağ Kasası. */
    public static Cashbox cashboxDay(SQLiteDatabase db, String owner, String date) {
        return cashbox(listEntries(db, owner, date, 0));
    }

    /** Verilen hareketlerden kasa hesabı (saf; test ve ekran için). */
    public static Cashbox cashbox(List<Entry> entries) {
        Cashbox c = new Cashbox();
        for (Entry e : entries) {
            boolean paidNow = NAKIT.equals(e.channel) || IBAN.equals(e.channel) || POS.equals(e.channel);
            if (MASRAF_CIKIS.equals(e.kind)) {
                c.masrafTl += e.amountTl;
                continue;
            }
            if (YAG_ALIMI.equals(e.kind)) {
                if (paidNow) {
                    c.oilPaidTl += e.amountTl;
                }
                continue;
            }
            if (SIKIM_TAHSILAT.equals(e.kind) && HAK_YAG.equals(e.channel)) {
                c.hakYagLitre += e.oilLitre;
                continue;
            }
            if (SIKIM_ALACAK.equals(e.kind) || !paidNow) {
                continue;
            }
            if (NAKIT.equals(e.channel)) {
                c.nakitTl += e.amountTl;
            } else if (IBAN.equals(e.channel)) {
                c.ibanTl += e.amountTl;
            } else {
                c.posTl += e.amountTl;
            }
        }
        c.totalTl = c.nakitTl + c.ibanTl + c.posTl - c.masrafTl - c.oilPaidTl;
        return c;
    }

    /** Tüm zamanların cari özeti. */
    public static Cari cariSummary(SQLiteDatabase db, String owner) {
        return cari(listEntries(db, owner, null, 0));
    }

    /** Verilen hareketlerden cari hesabı (saf). */
    public static Cari cari(List<Entry> entries) {
        Cari c = new Cari();
        for (Entry e : entries) {
            boolean veresiye = VERESIYE.equals(e.channel);
            if (SIKIM_ALACAK.equals(e.kind)) {
                c.receivableTl += e.amountTl;
            } else if (DOKME_SATIS.equals(e.kind) || PIRINA_SATIS.equals(e.kind)) {
                if (veresiye) {
                    c.receivableTl += e.amountTl;
                }
            } else if (SIKIM_TAHSILAT.equals(e.kind) || TAHSILAT_GIRIS.equals(e.kind)) {
                if (!veresiye) {
                    c.receivableTl -= e.amountTl;
                }
            } else if (YAG_ALIMI.equals(e.kind)) {
                if (veresiye) {
                    c.oilPurchaseTl += e.amountTl;
                }
            }
        }
        c.netTl = c.receivableTl - c.oilPurchaseTl;
        return c;
    }

    /**
     * Hareketleri yeniden eskiye listeler.
     *
     * @param dateOrNull null ise tüm günler
     * @param limit      0 ya da daha küçükse sınırsız
     */
    public static List<Entry> listEntries(SQLiteDatabase db, String owner, String dateOrNull, int limit) {
        String sql = "SELECT " + COLUMNS + " FROM " + TABLE + " WHERE owner_uid=?";
        String[] args;
        if (dateOrNull == null) {
            args = new String[]{owner == null ? "" : owner};
        } else {
            sql = sql + " AND entry_date=?";
            args = new String[]{owner == null ? "" : owner, dateOrNull};
        }
        sql = sql + " ORDER BY entry_date DESC, id DESC";
        if (limit > 0) {
            sql = sql + " LIMIT " + limit;
        }
        List<Entry> out = new ArrayList<>();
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

    private static Entry read(Cursor c) {
        Entry e = new Entry();
        e.id = c.getLong(0);
        e.ownerUid = nz(c.getString(1));
        e.entryDate = nz(c.getString(2));
        e.queueId = c.getLong(3);
        e.partyName = nz(c.getString(4));
        e.kind = nz(c.getString(5));
        e.channel = nz(c.getString(6));
        e.amountTl = c.getDouble(7);
        e.oilLitre = c.getDouble(8);
        e.note = nz(c.getString(9));
        e.createdAt = c.getLong(10);
        return e;
    }

    private static String nz(String s) {
        return s == null ? "" : s;
    }
}
