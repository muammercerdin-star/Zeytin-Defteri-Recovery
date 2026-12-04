package com.zeytindefteri.app;

import android.database.sqlite.SQLiteDatabase;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Yağhane (fabrika) komutları ve görünümleri: kantar bilgisayarı ile TV panosunun telefondaki şifreli köprüsü.
 * TezgahWebCommands yetki (writable), idempotency, hız sınırı ve telefon onayını aynen uygular; bu sınıf yalnız
 * alanları doğrular, kaydı YaghaneQueue / YaghaneFinance ile yazar ve okuma JSON'unu üretir.
 *
 * Gizlilik: telefon numarası web'e hiç gönderilmez. Plaka ve kap/etiket yalnız kantar ekranının ayrı
 * "biletler" alanındadır; TV panosu JSON'u (tv) YaghaneQueue.tvSnapshotJson'dan gelir ve telefonsuz, plakasızdır.
 */
final class TezgahWebMill {
    static final double MAX_KG = 100000;
    static final double MAX_LITRE = 100000;
    static final int MAX_COUNT = 100000;
    static final int RECENT_FINANCE = 30;
    static final String DEFAULT_TITLE = "Yağhane";

    private static final Set<String> WRITES = new HashSet<>(Arrays.asList(
            "kantar_ilk_tartim",
            "kantar_ara_tartim",
            "kantar_ikinci_tartim",
            "yaghane_uretime_al",
            "yaghane_yag_hazir",
            "yaghane_teslim",
            "yaghane_tahsilat",
            "yaghane_iptal"));

    private static final Set<String> READS = new HashSet<>(Arrays.asList("yaghane_pano", "yaghane_ozet"));

    private static final Set<String> TYPES = new HashSet<>(Arrays.asList(
            YaghaneQueue.TYPE_DOKME,
            YaghaneQueue.TYPE_BOX,
            YaghaneQueue.TYPE_CUVAL));

    private static final Set<String> FEE_CHANNELS = new HashSet<>(Arrays.asList(
            YaghaneFinance.NAKIT,
            YaghaneFinance.IBAN,
            YaghaneFinance.POS,
            YaghaneFinance.HAK_YAG));

    private final SQLiteDatabase db;
    private final String owner;

    TezgahWebMill(SQLiteDatabase db, String owner) {
        this.db = db;
        this.owner = owner;
        YaghaneQueue.ensure(db);
        YaghaneFinance.ensure(db);
    }

    /** Fabrika yazma komutu mu? */
    static boolean writes(String type) {
        return WRITES.contains(type);
    }

    /** Fabrika okuma görünümü mü? */
    static boolean reads(String op) {
        return READS.contains(op);
    }

    /** Sonucunda fiş (bilet) döndüren komut mu? */
    static boolean returnsTicket(String type) {
        return writes(type) && !"yaghane_tahsilat".equals(type);
    }

    // ------------------------------------------------------------------ doğrulama yardımcıları

    private static void require(boolean value, String message) {
        if (!value) {
            throw new IllegalArgumentException(message);
        }
    }

    private static long id(JSONObject a, String key) throws Exception {
        String s = TezgahWebCommands.text(a, key, 18, false);
        require(s.matches("[1-9][0-9]{0,17}"), "Kayıt numarası geçersiz.");
        return Long.parseLong(s);
    }

    private static int count(JSONObject a, String key) throws Exception {
        if (!a.has(key)) {
            return 0;
        }
        Object raw = a.get(key);
        require(raw instanceof Number, key + " tam sayı olmalı.");
        double d = ((Number) raw).doubleValue();
        boolean whole = Double.isFinite(d) && d == Math.floor(d);
        require(whole && d >= 0 && d <= MAX_COUNT, key + " izin verilen aralık dışında.");
        return (int) d;
    }

    private static String type(JSONObject a, String key) throws Exception {
        String raw = TezgahWebCommands.text(a, key, 10, false);
        String t = raw.toUpperCase(Locale.US);
        require(TYPES.contains(t), "Geliş tipi DOKME, BOX ya da CUVAL olmalı.");
        return t;
    }

    private static String name(JSONObject a, String key) throws Exception {
        return TezgahWebCommands.text(a, key, 100, false);
    }

    private static String plate(JSONObject a, String key, boolean optional) throws Exception {
        String raw = TezgahWebCommands.text(a, key, 20, optional);
        String p = YaghaneQueue.normalizePlate(raw);
        require(p.matches("[0-9A-ZÇĞİÖŞÜ]{0,12}"), "Plaka geçersiz.");
        require(optional || !p.isEmpty(), "Plakayı yaz.");
        return p;
    }

    /** İsteğe bağlı tarih; boş ya da yoksa bugün. Gelecek tarih ve geçersiz gün reddedilir. */
    static String day(JSONObject a, String today) throws Exception {
        String s = TezgahWebCommands.text(a, "tarih", 10, true);
        if (s.isEmpty()) {
            return today;
        }
        require(s.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}"), "Tarih geçersiz.");
        require(s.compareTo("2000-01-01") >= 0 && s.compareTo(today) <= 0, "Tarih geçersiz veya gelecekte.");
        SimpleDateFormat format = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
        format.setLenient(false);
        format.parse(s);
        return s;
    }

    private static String sameName(String a) {
        Locale tr = Locale.forLanguageTag("tr-TR");
        return a.trim().replaceAll("\\s+", " ").toLowerCase(tr);
    }

    /** Komuttaki "id" ya da (bugünkü açık) "plaka" ile 1. tartımı yapılmış kaydı bulur. */
    private YaghaneQueue.Ticket openTicket(JSONObject a, String today) throws Exception {
        boolean byId = a.has("id");
        boolean byPlate = a.has("plaka");
        require(byId != byPlate, "Kaydı ya id ile ya plaka ile seçin (ikisi birden değil).");
        YaghaneQueue.Ticket t;
        if (byId) {
            t = YaghaneQueue.get(db, owner, id(a, "id"));
        } else {
            t = YaghaneQueue.findOpenByPlate(db, owner, today, plate(a, "plaka", false));
        }
        require(t != null, "Kantarda bu plakayla / numarayla açık araç yok.");
        require(YaghaneQueue.WEIGHING_1.equals(t.status), "Bu kaydın 1. tartımı zaten kapanmış.");
        return t;
    }

    private YaghaneQueue.Ticket ticket(JSONObject a) throws Exception {
        YaghaneQueue.Ticket t = YaghaneQueue.get(db, owner, id(a, "id"));
        require(t != null, "Fiş bu hesapta bulunamadı.");
        return t;
    }

    private static String label(YaghaneQueue.Ticket t) {
        String plate = t.plate.isEmpty() ? "" : " · " + t.plate;
        return "SIRA " + t.ticketNo + " · " + t.producerName + plate;
    }

    private static JSONObject prepared(boolean approval, String scope, String message) {
        return TezgahWebDto.json("approval", approval, "scope", scope, "mesaj", message);
    }

    // ------------------------------------------------------------------ hazırlık (doğrulama + mesaj)

    JSONObject prepare(String type, JSONObject a, String today) throws Exception {
        switch (type) {
            case "kantar_ilk_tartim":
                return prepareFirst(a);
            case "kantar_ara_tartim":
                return preparePartial(a, today);
            case "kantar_ikinci_tartim":
                return prepareSecond(a, today);
            case "yaghane_uretime_al":
                return preparePressing(a, today);
            case "yaghane_yag_hazir":
                return prepareReady(a);
            case "yaghane_teslim":
                return prepareDelivered(a);
            case "yaghane_tahsilat":
                return prepareFee(a);
            case "yaghane_iptal":
                return prepareCancel(a);
            default:
                throw new IllegalArgumentException("Bu komut desteklenmiyor.");
        }
    }

    private JSONObject prepareFirst(JSONObject a) throws Exception {
        TezgahWebCommands.fields(a, "plaka,uretici,telefon,kap_tipi,kap_etiket,kap_adet,brut_kg,not");
        String p = plate(a, "plaka", false);
        String n = name(a, "uretici");
        TezgahWebCommands.text(a, "telefon", 32, true);
        type(a, "kap_tipi");
        TezgahWebCommands.text(a, "kap_etiket", 100, true);
        count(a, "kap_adet");
        double gross = TezgahWebCommands.number(a, "brut_kg", 0.1, MAX_KG, 1);
        TezgahWebCommands.text(a, "not", 500, true);
        String message = p + " · " + n + " · brüt " + TezgahModel.kg(gross) + " 1. tartım kaydedilecek.";
        return prepared(false, "", message);
    }

    private JSONObject preparePartial(JSONObject a, String today) throws Exception {
        TezgahWebCommands.fields(a, "id,plaka,yeni_agirlik_kg,sonraki_uretici,sonraki_telefon,sonraki_kap_tipi,"
                + "sonraki_kap_etiket,sonraki_kap_adet,sonraki_not");
        YaghaneQueue.Ticket t = openTicket(a, today);
        double weight = TezgahWebCommands.number(a, "yeni_agirlik_kg", 0, MAX_KG, 1);
        require(weight < t.grossKg, "Kamyonun yeni ağırlığı açık kaydın brütünden az olmalı.");
        String next = name(a, "sonraki_uretici");
        TezgahWebCommands.text(a, "sonraki_telefon", 32, true);
        type(a, "sonraki_kap_tipi");
        TezgahWebCommands.text(a, "sonraki_kap_etiket", 100, true);
        count(a, "sonraki_kap_adet");
        TezgahWebCommands.text(a, "sonraki_not", 500, true);
        double net = t.grossKg - weight;
        String message = label(t) + " · net " + TezgahModel.kg(net) + " sıraya; " + next + " · brüt "
                + TezgahModel.kg(weight) + " ara tartım kaydedilecek.";
        return prepared(false, "", message);
    }

    private JSONObject prepareSecond(JSONObject a, String today) throws Exception {
        TezgahWebCommands.fields(a, "id,plaka,dara_kg");
        YaghaneQueue.Ticket t = openTicket(a, today);
        double tare = TezgahWebCommands.number(a, "dara_kg", 0, MAX_KG, 1);
        require(tare < t.grossKg, "Dara brütten az olmalı.");
        String message = label(t) + " · net " + TezgahModel.kg(t.grossKg - tare) + " 2. tartım kaydedilecek.";
        return prepared(false, "", message);
    }

    private JSONObject preparePressing(JSONObject a, String today) throws Exception {
        TezgahWebCommands.fields(a, "id");
        YaghaneQueue.Ticket t = ticket(a);
        require(YaghaneQueue.QUEUED.equals(t.status), "Yalnız sıradaki (net tartılmış) fiş sıkıma alınır.");
        YaghaneQueue.DaySummary s = YaghaneQueue.daySummary(YaghaneQueue.listDay(db, owner, t.queueDate));
        String before = s.pressing == null ? "" : " (" + s.pressing.producerName + " yağı hazıra geçer)";
        return prepared(false, "", label(t) + " sıkıma alınacak" + before + ".");
    }

    private JSONObject prepareReady(JSONObject a) throws Exception {
        TezgahWebCommands.fields(a, "id,yag_litre");
        YaghaneQueue.Ticket t = ticket(a);
        boolean allowed = YaghaneQueue.QUEUED.equals(t.status)
                || YaghaneQueue.PRESSING.equals(t.status)
                || YaghaneQueue.READY.equals(t.status);
        require(allowed, "Bu fiş yağı hazır yapılamaz.");
        double litre = 0;
        if (a.has("yag_litre")) {
            litre = TezgahWebCommands.number(a, "yag_litre", 0, MAX_LITRE, 2);
        }
        String oil = litre > 0 ? " · " + YaghaneQueue.number(litre) + " lt" : "";
        return prepared(false, "", label(t) + oil + " yağı hazır olarak işaretlenecek.");
    }

    private JSONObject prepareDelivered(JSONObject a) throws Exception {
        TezgahWebCommands.fields(a, "id");
        YaghaneQueue.Ticket t = ticket(a);
        require(YaghaneQueue.READY.equals(t.status), "Yalnız yağı hazır fiş teslim edilir.");
        return prepared(false, "", label(t) + " yağ teslimi kaydedilecek.");
    }

    private JSONObject prepareFee(JSONObject a) throws Exception {
        TezgahWebCommands.fields(a, "uretici,kanal,tutar_tl,hak_yag_litre,queue_id,not");
        String party = name(a, "uretici");
        String channel = TezgahWebCommands.text(a, "kanal", 10, false).toUpperCase(Locale.US);
        require(FEE_CHANNELS.contains(channel), "Kanal NAKIT, IBAN, POS ya da HAK_YAG olmalı.");
        boolean hakYag = YaghaneFinance.HAK_YAG.equals(channel);
        double amount = 0;
        double litre = 0;
        if (hakYag) {
            litre = TezgahWebCommands.number(a, "hak_yag_litre", 0.01, MAX_LITRE, 2);
            if (a.has("tutar_tl")) {
                amount = TezgahWebCommands.number(a, "tutar_tl", 0, TezgahLedger.MAX_AMOUNT, 2);
            }
        } else {
            require(!a.has("hak_yag_litre"), "Hak yağ litresi yalnız HAK_YAG kanalında yazılır.");
            amount = TezgahWebCommands.number(a, "tutar_tl", 0.01, TezgahLedger.MAX_AMOUNT, 2);
        }
        if (a.has("queue_id")) {
            YaghaneQueue.Ticket t = YaghaneQueue.get(db, owner, id(a, "queue_id"));
            require(t != null, "Fiş bu hesapta bulunamadı.");
            require(!YaghaneQueue.CANCELLED.equals(t.status), "İptal edilmiş fişe tahsilat yazılmaz.");
            require(sameName(t.producerName).equals(sameName(party)), "Fiş başka bir üreticiye ait.");
        }
        TezgahWebCommands.text(a, "not", 500, true);
        String what = hakYag
                ? YaghaneQueue.number(litre) + " lt hak yağ"
                : TezgahModel.tl(amount) + " " + channel;
        return prepared(false, "", party + " · " + what + " sıkım tahsilatı kaydedilecek.");
    }

    private JSONObject prepareCancel(JSONObject a) throws Exception {
        TezgahWebCommands.fields(a, "id");
        YaghaneQueue.Ticket t = ticket(a);
        boolean closed = YaghaneQueue.DONE.equals(t.status) || YaghaneQueue.CANCELLED.equals(t.status);
        require(!closed, "Teslim edilmiş ya da iptal fiş değiştirilemez.");
        String scope = TezgahWebCommands.hash(ticketJson(t));
        String message = label(t) + " · " + t.queueDate + " fişi iptal edilecek. Geri alma yoktur.";
        return prepared(true, scope, message);
    }

    // ------------------------------------------------------------------ yazma

    /** Doğrulanmış komutu yazar; kayıt (fiş ya da finans) id'si, başarısızsa -1. */
    long execute(String type, JSONObject a, String today, long now) throws Exception {
        switch (type) {
            case "kantar_ilk_tartim":
                return YaghaneQueue.firstWeighing(db, owner, today, plate(a, "plaka", false), name(a, "uretici"),
                        TezgahWebCommands.text(a, "telefon", 32, true), type(a, "kap_tipi"),
                        TezgahWebCommands.text(a, "kap_etiket", 100, true), count(a, "kap_adet"),
                        TezgahWebCommands.number(a, "brut_kg", 0.1, MAX_KG, 1),
                        TezgahWebCommands.text(a, "not", 500, true), now);
            case "kantar_ara_tartim": {
                YaghaneQueue.Ticket t = openTicket(a, today);
                return YaghaneQueue.partialUnload(db, owner, t.id,
                        TezgahWebCommands.number(a, "yeni_agirlik_kg", 0, MAX_KG, 1), name(a, "sonraki_uretici"),
                        TezgahWebCommands.text(a, "sonraki_telefon", 32, true), type(a, "sonraki_kap_tipi"),
                        TezgahWebCommands.text(a, "sonraki_kap_etiket", 100, true), count(a, "sonraki_kap_adet"),
                        TezgahWebCommands.text(a, "sonraki_not", 500, true), now);
            }
            case "kantar_ikinci_tartim": {
                YaghaneQueue.Ticket t = openTicket(a, today);
                double tare = TezgahWebCommands.number(a, "dara_kg", 0, MAX_KG, 1);
                return YaghaneQueue.secondWeighing(db, owner, t.id, tare, now) ? t.id : -1;
            }
            case "yaghane_uretime_al": {
                long id = id(a, "id");
                return YaghaneQueue.startPressing(db, owner, id, now) ? id : -1;
            }
            case "yaghane_yag_hazir": {
                long id = id(a, "id");
                double litre = a.has("yag_litre") ? TezgahWebCommands.number(a, "yag_litre", 0, MAX_LITRE, 2) : 0;
                return YaghaneQueue.markOilReady(db, owner, id, litre, now) ? id : -1;
            }
            case "yaghane_teslim": {
                long id = id(a, "id");
                return YaghaneQueue.markDelivered(db, owner, id, now) ? id : -1;
            }
            case "yaghane_tahsilat":
                return executeFee(a, today, now);
            case "yaghane_iptal": {
                long id = id(a, "id");
                return YaghaneQueue.cancelTicket(db, owner, id, now) ? id : -1;
            }
            default:
                throw new IllegalArgumentException("Bu komut kaydedilemez.");
        }
    }

    private long executeFee(JSONObject a, String today, long now) throws Exception {
        String channel = TezgahWebCommands.text(a, "kanal", 10, false).toUpperCase(Locale.US);
        boolean hakYag = YaghaneFinance.HAK_YAG.equals(channel);
        double amount = 0;
        double litre = 0;
        if (hakYag) {
            litre = TezgahWebCommands.number(a, "hak_yag_litre", 0.01, MAX_LITRE, 2);
            if (a.has("tutar_tl")) {
                amount = TezgahWebCommands.number(a, "tutar_tl", 0, TezgahLedger.MAX_AMOUNT, 2);
            }
        } else {
            amount = TezgahWebCommands.number(a, "tutar_tl", 0.01, TezgahLedger.MAX_AMOUNT, 2);
        }
        long queueId = a.has("queue_id") ? id(a, "queue_id") : 0;
        String note = TezgahWebCommands.text(a, "not", 500, true);
        // Ekranlarla aynı tek kapı: peşin sıkım ücreti tahakkuk + tahsilat olarak yazılır, cari eksiye düşmez.
        return YaghaneFinance.addPressingFee(db, owner, today, queueId, name(a, "uretici"), channel, amount, litre,
                note, now);
    }

    /** Komut sonucunda kantar ekranına dönen fiş (yoksa null). */
    JSONObject ticketResult(long id) {
        YaghaneQueue.Ticket t = YaghaneQueue.get(db, owner, id);
        return t == null ? null : ticketJson(t);
    }

    // ------------------------------------------------------------------ okuma

    JSONObject read(String op, JSONObject args, String today) throws Exception {
        if ("yaghane_pano".equals(op)) {
            return board(args, today);
        }
        if ("yaghane_ozet".equals(op)) {
            return summary(args, today);
        }
        throw new IllegalArgumentException("Bu görünüm desteklenmiyor.");
    }

    private JSONObject board(JSONObject args, String today) throws Exception {
        TezgahWebCommands.fields(args, "tarih,baslik");
        String date = day(args, today);
        String title = TezgahWebCommands.text(args, "baslik", 80, true);
        if (title.isEmpty()) {
            title = DEFAULT_TITLE;
        }
        List<YaghaneQueue.Ticket> list = YaghaneQueue.listDay(db, owner, date);
        JSONObject tv = new JSONObject(YaghaneQueue.tvSnapshotJson(title, date, list));
        JSONArray tickets = new JSONArray();
        for (YaghaneQueue.Ticket t : list) {
            tickets.put(ticketJson(t));
        }
        return TezgahWebDto.json("tarih", date, "baslik", title, "tv", tv,
                "ozet", dayJson(YaghaneQueue.daySummary(list)), "biletler", tickets);
    }

    private JSONObject summary(JSONObject args, String today) throws Exception {
        TezgahWebCommands.fields(args, "tarih");
        String date = day(args, today);
        YaghaneFinance.Cashbox k = YaghaneFinance.cashboxDay(db, owner, date);
        YaghaneFinance.Cari c = YaghaneFinance.cariSummary(db, owner);
        JSONObject money = TezgahWebDto.json(
                "nakitTl", TezgahWebDto.decimal(k.nakitTl, 2),
                "ibanTl", TezgahWebDto.decimal(k.ibanTl, 2),
                "posTl", TezgahWebDto.decimal(k.posTl, 2),
                "masrafTl", TezgahWebDto.decimal(k.masrafTl, 2),
                "yagAlimPesinTl", TezgahWebDto.decimal(k.oilPaidTl, 2),
                "totalTl", TezgahWebDto.decimal(k.totalTl, 2));
        JSONObject oil = TezgahWebDto.json("hakYagLitre", TezgahWebDto.decimal(k.hakYagLitre, 2));
        JSONObject cari = TezgahWebDto.json(
                "receivableTl", TezgahWebDto.decimal(c.receivableTl, 2),
                "oilPurchaseTl", TezgahWebDto.decimal(c.oilPurchaseTl, 2),
                "netTl", TezgahWebDto.decimal(c.netTl, 2));
        JSONArray recent = new JSONArray();
        for (YaghaneFinance.Entry e : YaghaneFinance.listEntries(db, owner, null, RECENT_FINANCE)) {
            recent.put(financeJson(e));
        }
        return TezgahWebDto.json("tarih", date, "paraKasasi", money, "hakYagKasasi", oil, "cari", cari,
                "sonKayitlar", recent);
    }

    // ------------------------------------------------------------------ JSON

    /** Kantar ekranı satırı: plaka ve kap/etiket burada; telefon hiçbir zaman yok. */
    static JSONObject ticketJson(YaghaneQueue.Ticket t) {
        JSONObject row = TezgahWebDto.json(
                "id", Long.toString(t.id),
                "tarih", t.queueDate,
                "sira", t.ticketNo,
                "plaka", t.plate,
                "uretici", t.producerName,
                "kapTipi", t.containerType,
                "kapEtiket", t.containerLabel,
                "kapAdet", t.containerCount,
                "brutKg", TezgahWebDto.decimal(t.grossKg, 1),
                "daraKg", TezgahWebDto.decimal(t.tareKg, 1),
                "netKg", TezgahWebDto.decimal(t.netKg, 1),
                "yagLitre", TezgahWebDto.decimal(t.oilLitre, 2),
                "durum", t.status,
                "anons", t.announceSeq,
                "not", t.note);
        try {
            row.put("surum", TezgahWebCommands.hash(row));
        } catch (Exception e) {
            throw new IllegalArgumentException("VERI_KODLANAMADI");
        }
        return row;
    }

    private static JSONObject dayJson(YaghaneQueue.DaySummary s) {
        Object pressing = s.pressing == null ? null : TezgahWebDto.json(
                "id", Long.toString(s.pressing.id),
                "sira", s.pressing.ticketNo,
                "uretici", s.pressing.producerName,
                "netKg", TezgahWebDto.decimal(s.pressing.netKg, 1));
        return TezgahWebDto.json(
                "sikimda", pressing,
                "kantardaArac", s.weighingCount,
                "siradaUretici", s.queuedCount,
                "siradaNetKg", TezgahWebDto.decimal(s.queuedNetKg, 1),
                "yagHazir", s.readyCount,
                "ortalamaKgLitre", TezgahWebDto.decimal(s.avgKgPerLitre, 2));
    }

    private static JSONObject financeJson(YaghaneFinance.Entry e) {
        return TezgahWebDto.json(
                "id", Long.toString(e.id),
                "tarih", e.entryDate,
                "fisId", e.queueId > 0 ? Long.toString(e.queueId) : null,
                "kisi", e.partyName,
                "tur", e.kind,
                "kanal", e.channel,
                "tutarTl", TezgahWebDto.decimal(e.amountTl, 2),
                "yagLitre", TezgahWebDto.decimal(e.oilLitre, 2),
                "not", e.note);
    }
}
