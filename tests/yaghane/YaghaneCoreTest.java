package com.zeytindefteri.app;

import android.database.sqlite.SQLiteDatabase;

import java.util.List;

/**
 * Yağhane çekirdeği: rol, kantar (1./ara/2. tartım), sıkım ve anons, TV JSON, çift kasa ve cari.
 * Gerçek SQLite dosyasında çalışır (tests/buyers stub'ları + sql_helper.py).
 * Kullanım: YaghaneCoreTest <db dosyası> <sql_helper.py>
 */
public final class YaghaneCoreTest {
    private static final String MILL = "yaghane-uid-1";
    private static final String OTHER = "baska-yaghane";
    private static final String DAY = "2026-12-04";
    private static int checks;

    private YaghaneCoreTest() {
    }

    static void ok(boolean cond, String what) {
        checks++;
        if (!cond) {
            throw new AssertionError("BAŞARISIZ: " + what);
        }
    }

    static void near(double expected, double actual, String what) {
        checks++;
        if (Math.abs(expected - actual) > 0.001) {
            throw new AssertionError("BAŞARISIZ: " + what + " beklenen=" + expected + " gelen=" + actual);
        }
    }

    public static void main(String[] args) {
        SQLiteDatabase db = new SQLiteDatabase(args[0], args[1]);
        YaghaneQueue.ensure(db);
        YaghaneQueue.ensure(db);
        YaghaneFinance.ensure(db);
        YaghaneFinance.ensure(db);

        roles();
        normalWeighing(db);
        partialTruck(db);
        pressingAndTv(db);
        finance(db);
        pressingFee(db);

        System.out.println("PASS: " + checks + " yağhane çekirdeği kontrolü");
    }

    /** 1) MILL rolü ve eski rollerin aynen kalması. */
    static void roles() {
        ok("mill".equals(UserRole.parse(" MILL ")), "MILL ayrıştırılır");
        ok(UserRole.chosen("mill"), "MILL seçilmiş sayılır");
        ok(UserRole.isMill("mill") && !UserRole.isMill("both") && !UserRole.isMill(""), "isMill");
        ok(!UserRole.hasGarden("mill"), "yağhaneye bahçe yok");
        ok(!UserRole.needsFirstGarden("mill"), "yağhaneye ilk bahçe zorunlu değil");
        ok(!UserRole.hasTezgah("mill"), "yağhanede tezgâh yok");
        ok(!UserRole.opensTezgah("mill", "tezgah", false), "yağhane tezgâhta açılmaz");
        ok(UserRole.opensMill("mill", "", false), "yağhane kendi ekranında açılır");
        ok(!UserRole.opensMill("mill", "", true), "özel ekran istenince yönlendirilmez");
        ok(!UserRole.opensMill("both", "mill", false) && !UserRole.opensMill("", "", false), "diğer roller yağhanede açılmaz");
        ok("Yağhane / Fabrika".equals(UserRole.label("mill")), "yağhane etiketi");
        ok(UserRole.VIEW_MILL.equals("mill"), "VIEW_MILL");
        // Eski davranışlar
        ok("trader".equals(UserRole.parse(" TRADER ")), "trader ayrıştırma");
        ok(UserRole.parse("fabrika").isEmpty(), "bilinmeyen rol boş");
        ok(UserRole.hasGarden("") && UserRole.hasGarden("producer") && UserRole.hasGarden("both"), "bahçe var");
        ok(!UserRole.hasGarden("trader"), "tezgâhçıya bahçe yok");
        ok(UserRole.opensTezgah("trader", "garden", false), "tezgâhçı tezgâhta açılır");
        ok(UserRole.opensTezgah("both", "tezgah", false) && !UserRole.opensTezgah("both", "garden", false), "ikisi de");
        ok(UserRole.label("both").equals("Üretici ve tezgâhçı") && UserRole.label("").equals("Seçilmedi"), "eski etiketler");
    }

    /** 2) 1. tartım (brüt) → plakayla bul → 2. tartım (dara → net) → QUEUED. */
    static void normalWeighing(SQLiteDatabase db) {
        long id = YaghaneQueue.firstWeighing(db, MILL, DAY, "35 abc 123", "Ahmet Yılmaz", "05321112233",
                YaghaneQueue.TYPE_CUVAL, "Çuval", 24, 3250, "Ayvalık", 1000L);
        ok(id > 0, "1. tartım kaydı açıldı");
        YaghaneQueue.Ticket t = YaghaneQueue.get(db, MILL, id);
        ok(t.ticketNo == 1, "günün ilk fişi 1");
        ok("35ABC123".equals(t.plate), "plaka normalize: " + t.plate);
        ok(YaghaneQueue.WEIGHING_1.equals(t.status), "durum WEIGHING_1");
        near(3250, t.grossKg, "brüt");
        ok(t.containerCount == 24 && "CUVAL".equals(t.containerType), "kap bilgisi");

        YaghaneQueue.Ticket found = YaghaneQueue.findOpenByPlate(db, MILL, DAY, "35-ABC 123");
        ok(found != null && found.id == id, "plakadan açık araç bulundu");
        ok(YaghaneQueue.findOpenByPlate(db, OTHER, DAY, "35ABC123") == null, "başka yağhane göremez");
        ok(YaghaneQueue.findOpenByPlate(db, MILL, "2026-12-05", "35ABC123") == null, "başka gün yok");

        ok(!YaghaneQueue.secondWeighing(db, OTHER, id, 1100, 1100L), "başka yağhane tartamaz");
        ok(YaghaneQueue.secondWeighing(db, MILL, id, 1100, 1100L), "2. tartım");
        t = YaghaneQueue.get(db, MILL, id);
        near(1100, t.tareKg, "dara");
        near(2150, t.netKg, "net = 3250 − 1100");
        ok(YaghaneQueue.QUEUED.equals(t.status), "durum QUEUED");
        ok(YaghaneQueue.findOpenByPlate(db, MILL, DAY, "35ABC123") == null, "artık açık değil");
        ok(!YaghaneQueue.secondWeighing(db, MILL, id, 900, 1200L), "kapalı fiş yeniden tartılmaz");

        long bad = YaghaneQueue.firstWeighing(db, MILL, DAY, "x", "  ", "", "", "", 0, 100, "", 1L);
        ok(bad == -1, "adsız üretici reddedilir");
    }

    /** 3) Tek kamyonda 3 parçalı mal: 10.000 → 8.600 → 7.800 → 6.500 kg. */
    static void partialTruck(SQLiteDatabase db) {
        long a = YaghaneQueue.firstWeighing(db, MILL, DAY, "09 KMY 77", "Ali Demir", "", "DOKME", "", 0,
                10000, "", 2000L);
        ok(YaghaneQueue.get(db, MILL, a).ticketNo == 2, "ikinci fiş numarası 2");

        ok(YaghaneQueue.partialUnload(db, MILL, a, 10500, "Veli Kaya", "", "BOX", "Kasa", 40, "", 2100L) == -1,
                "brütten ağır ara tartım reddedilir");
        ok(YaghaneQueue.partialUnload(db, MILL, a, 9000, "  ", "", "BOX", "", 0, "", 2100L) == -1,
                "sıradaki adsız reddedilir");

        long b = YaghaneQueue.partialUnload(db, MILL, a, 8600, "Veli Kaya", "05000000000", "BOX", "Kasa", 40,
                "", 2100L);
        ok(b > 0 && b != a, "ikinci parça için yeni kayıt");
        long c = YaghaneQueue.partialUnload(db, MILL, b, 7800, "Ayşe Şahin", "", "cuval", "", 16, "", 2200L);
        ok(c > 0 && c != b, "üçüncü parça için yeni kayıt");
        ok(YaghaneQueue.secondWeighing(db, MILL, c, 6500, 2300L), "boş kamyon son tartım");

        YaghaneQueue.Ticket ta = YaghaneQueue.get(db, MILL, a);
        YaghaneQueue.Ticket tb = YaghaneQueue.get(db, MILL, b);
        YaghaneQueue.Ticket tc = YaghaneQueue.get(db, MILL, c);
        near(1400, ta.netKg, "1. parça net 1.400");
        near(800, tb.netKg, "2. parça net 800");
        near(1300, tc.netKg, "3. parça net 1.300");
        near(8600, tb.grossKg, "2. parça brütü kamyonda kalan");
        near(7800, tc.grossKg, "3. parça brütü kamyonda kalan");
        ok("09KMY77".equals(tb.plate) && "09KMY77".equals(tc.plate), "aynı plaka");
        ok(tb.ticketNo == 3 && tc.ticketNo == 4, "parçalar ayrı fiş numarası");
        ok("CUVAL".equals(tc.containerType) && tc.containerCount == 16, "parçanın kap bilgisi");
        ok(YaghaneQueue.QUEUED.equals(ta.status) && YaghaneQueue.QUEUED.equals(tb.status)
                && YaghaneQueue.QUEUED.equals(tc.status), "üç parça da sırada");
        ok(YaghaneQueue.findOpenByPlate(db, MILL, DAY, "09KMY77") == null, "kamyonda açık kayıt kalmadı");
        ok(YaghaneQueue.partialUnload(db, MILL, a, 100, "X Y", "", "", "", 0, "", 2400L) == -1,
                "kapanmış fişten ara tartım yapılmaz");

        YaghaneQueue.DaySummary s = YaghaneQueue.daySummary(YaghaneQueue.listDay(db, MILL, DAY));
        ok(s.queuedCount == 4, "sırada 4 üretici");
        near(2150 + 1400 + 800 + 1300, s.queuedNetKg, "sıradaki toplam net");
        ok(s.weighingCount == 0 && s.pressing == null && s.readyCount == 0, "kantar ve sıkım boş");
    }

    /** 4) startPressing, markOilReady (anons) ve TV JSON. */
    static void pressingAndTv(SQLiteDatabase db) {
        List<YaghaneQueue.Ticket> day = YaghaneQueue.listDay(db, MILL, DAY);
        long first = day.get(0).id;
        long second = day.get(1).id;

        long open = YaghaneQueue.firstWeighing(db, MILL, DAY, "16 ZZ 1", "Mehmet Öz", "", "", "", 0, 1800, "", 3000L);
        ok(!YaghaneQueue.startPressing(db, MILL, open, 3010L), "tartılmamış araç sıkıma giremez");

        ok(YaghaneQueue.startPressing(db, MILL, first, 3100L), "1. fiş sıkımda");
        ok(YaghaneQueue.PRESSING.equals(YaghaneQueue.get(db, MILL, first).status), "durum PRESSING");
        ok(YaghaneQueue.startPressing(db, MILL, second, 3200L), "2. fiş sıkımda");
        YaghaneQueue.Ticket prev = YaghaneQueue.get(db, MILL, first);
        ok(YaghaneQueue.READY.equals(prev.status), "önceki sıkım READY oldu");
        ok(prev.announceSeq == 0, "sıkım devrinde anons artmaz");

        ok(YaghaneQueue.markOilReady(db, MILL, first, 430, 3300L), "1. fişin yağı yazıldı");
        prev = YaghaneQueue.get(db, MILL, first);
        ok(prev.announceSeq == 1, "anons 1");
        near(430, prev.oilLitre, "yağ litresi");
        ok(YaghaneQueue.markOilReady(db, MILL, first, 0, 3350L), "yeniden anons");
        prev = YaghaneQueue.get(db, MILL, first);
        ok(prev.announceSeq == 2, "anons 2");
        near(430, prev.oilLitre, "0 litre girişi eski yağı silmez");

        ok(YaghaneQueue.markOilReady(db, MILL, second, 280, 3400L), "2. fişin yağı");
        YaghaneQueue.Ticket sec = YaghaneQueue.get(db, MILL, second);
        ok(YaghaneQueue.READY.equals(sec.status) && sec.announceSeq == 1, "2. fiş hazır, anons 1");

        long third = day.get(2).id;
        ok(YaghaneQueue.startPressing(db, MILL, third, 3500L), "3. fiş sıkımda");

        String json = YaghaneQueue.tvSnapshotJson("Ege \"Yağ\" Fabrikası", DAY, YaghaneQueue.listDay(db, MILL, DAY));
        ok(json.startsWith("{\"millTitle\":\"Ege \\\"Yağ\\\" Fabrikası\",\"date\":\"2026-12-04\""), "başlık kaçışlı: " + json);
        ok(json.contains("\"pressing\":{\"ticketNo\":3,\"name\":\"Veli Kaya\""), "sıkımdaki fiş 3: " + json);
        ok(json.contains("\"readyList\":[{\"ticketNo\":1,\"name\":\"Ahmet Yılmaz\""), "hazır listesi 1. fiş");
        ok(json.contains("\"oilLitre\":430,\"announceSeq\":2"), "anons sırası JSON'da");
        ok(json.contains("{\"ticketNo\":2,\"name\":\"Ali Demir\""), "hazır listesinde 2. fiş");
        ok(json.contains("\"queuedList\":[{\"ticketNo\":4,\"name\":\"Ayşe Şahin\""), "sırada 4. fiş");
        ok(json.contains("\"weighing1List\":[{\"ticketNo\":5,\"name\":\"Mehmet Öz\""), "kantarda 5. fiş");
        ok(json.endsWith("\"totalQueuedNetKg\":1300}"), "sıradaki net 1300: " + json);
        ok(!json.contains("0532") && !json.contains("0500") && !json.contains("ABC") && !json.contains("KMY"),
                "varsayılan: telefon ve plaka yok");
        ok(!json.contains("\"plate\"") && !json.contains("\"phone\""), "plaka/telefon alanı yok");

        String masked = YaghaneQueue.tvSnapshotJson("Ege", DAY, YaghaneQueue.listDay(db, MILL, DAY), true);
        ok(masked.contains("\"name\":\"Ahmet Y.\"") && masked.contains("\"name\":\"Veli K.\""), "maskNames=true kısaltır");
        ok(!masked.contains("Yılmaz") && !masked.contains("0532") && !masked.contains("ABC"), "maskeli: soyad, telefon, plaka yok");
        String unmasked = YaghaneQueue.tvSnapshotJson("Ege", DAY, YaghaneQueue.listDay(db, MILL, DAY), false);
        ok(unmasked.equals(YaghaneQueue.tvSnapshotJson("Ege", DAY, YaghaneQueue.listDay(db, MILL, DAY))), "varsayılan maskNames=false");

        YaghaneQueue.DaySummary s = YaghaneQueue.daySummary(YaghaneQueue.listDay(db, MILL, DAY));
        ok(s.pressing != null && s.pressing.ticketNo == 3, "özet: sıkımdaki 3");
        ok(s.weighingCount == 1 && s.queuedCount == 1 && s.readyCount == 2, "özet sayıları");
        near((2150.0 + 1400.0) / (430.0 + 280.0), s.avgKgPerLitre, "ortalama kg/lt verim");

        ok(!YaghaneQueue.markDelivered(db, MILL, third, 3600L), "sıkımdaki teslim edilemez");
        ok(YaghaneQueue.markDelivered(db, MILL, first, 3600L), "1. fiş teslim");
        ok(YaghaneQueue.DONE.equals(YaghaneQueue.get(db, MILL, first).status), "durum DONE");
        ok(!YaghaneQueue.cancelTicket(db, MILL, first, 3700L), "teslim edilen iptal edilmez");
        ok(YaghaneQueue.cancelTicket(db, MILL, open, 3700L), "kantardaki iptal");
        s = YaghaneQueue.daySummary(YaghaneQueue.listDay(db, MILL, DAY));
        ok(s.weighingCount == 0 && s.readyCount == 1, "iptal ve teslim özetten düştü");
        near((2150.0 + 1400.0) / (430.0 + 280.0), s.avgKgPerLitre, "teslim edilen verimde kalır");
        ok(YaghaneQueue.listDay(db, OTHER, DAY).isEmpty(), "başka yağhanenin listesi boş");
    }

    /** 5) Para Kasası (Nakit/IBAN/POS), Hak Yağ Kasası, masraf, yağ alımı ve cari birbirine karışmaz. */
    static void finance(SQLiteDatabase db) {
        String y = "2026-12-03";
        ok(YaghaneFinance.addEntry(db, MILL, DAY, 1, "Ahmet Yılmaz", "SIKIM_ALACAK", "VERESIYE", 4300, 0, "", 1L) > 0, "tahakkuk");
        ok(YaghaneFinance.addEntry(db, MILL, DAY, 1, "Ahmet Yılmaz", "SIKIM_TAHSILAT", "NAKIT", 2000, 0, "", 2L) > 0, "nakit tahsilat");
        ok(YaghaneFinance.addEntry(db, MILL, DAY, 1, "Ahmet Yılmaz", "SIKIM_TAHSILAT", "IBAN", 1500, 0, "", 3L) > 0, "iban tahsilat");
        ok(YaghaneFinance.addEntry(db, MILL, DAY, 2, "Ali Demir", "SIKIM_ALACAK", "VERESIYE", 2800, 0, "", 4L) > 0, "tahakkuk 2");
        ok(YaghaneFinance.addEntry(db, MILL, DAY, 2, "Ali Demir", "SIKIM_TAHSILAT", "HAK_YAG", 2800, 22.5, "", 5L) > 0, "hak yağ tahsilat");
        ok(YaghaneFinance.addEntry(db, MILL, DAY, 0, "Ege Tüccar", "DOKME_SATIS", "POS", 12000, 0, "", 6L) > 0, "POS dökme satış");
        ok(YaghaneFinance.addEntry(db, MILL, DAY, 0, "Ege Tüccar", "DOKME_SATIS", "VERESIYE", 50000, 0, "", 7L) > 0, "veresiye dökme");
        ok(YaghaneFinance.addEntry(db, MILL, DAY, 0, "Pirinacı", "PIRINA_SATIS", "NAKIT", 3000, 0, "", 8L) > 0, "pirina");
        ok(YaghaneFinance.addEntry(db, MILL, DAY, 0, "Elektrik", "MASRAF_CIKIS", "IBAN", 1750, 0, "", 9L) > 0, "masraf");
        ok(YaghaneFinance.addEntry(db, MILL, DAY, 4, "Ayşe Şahin", "YAG_ALIMI", "NAKIT", 9000, 30, "", 10L) > 0, "peşin yağ alımı");
        ok(YaghaneFinance.addEntry(db, MILL, DAY, 3, "Veli Kaya", "YAG_ALIMI", "VERESIYE", 15000, 50, "", 11L) > 0, "veresiye yağ alımı");
        ok(YaghaneFinance.addEntry(db, MILL, y, 0, "Ege Tüccar", "TAHSILAT_GIRIS", "NAKIT", 5000, 0, "", 12L) > 0, "dünkü cari tahsilat");
        ok(YaghaneFinance.addEntry(db, OTHER, DAY, 0, "Yabancı", "SIKIM_TAHSILAT", "NAKIT", 99999, 0, "", 13L) > 0, "başka yağhane");

        ok(YaghaneFinance.addEntry(db, MILL, DAY, 0, "X", "BILINMEYEN", "NAKIT", 1, 0, "", 14L) == -1, "bilinmeyen tür");
        ok(YaghaneFinance.addEntry(db, MILL, DAY, 0, "X", "MASRAF_CIKIS", "KART", 1, 0, "", 14L) == -1, "bilinmeyen kanal");
        ok(YaghaneFinance.addEntry(db, MILL, DAY, 0, "X", "MASRAF_CIKIS", "NAKIT", -5, 0, "", 14L) == -1, "negatif tutar");
        ok(YaghaneFinance.addEntry(db, MILL, DAY, 0, "X", "DOKME_SATIS", "HAK_YAG", 5, 1, "", 14L) == -1, "hak yağ yalnız sıkımda");
        ok(YaghaneFinance.addEntry(db, MILL, DAY, 0, " ", "MASRAF_CIKIS", "NAKIT", 5, 0, "", 14L) == -1, "adsız taraf");

        YaghaneFinance.Cashbox k = YaghaneFinance.cashboxDay(db, MILL, DAY);
        near(2000 + 3000, k.nakitTl, "nakit = sıkım nakit + pirina");
        near(1500, k.ibanTl, "iban = sıkım iban");
        near(12000, k.posTl, "pos = dökme POS");
        near(1750, k.masrafTl, "masraf");
        near(9000, k.oilPaidTl, "peşin yağ alımı");
        near(5000 + 1500 + 12000 - 1750 - 9000, k.totalTl, "net para kasası");
        near(22.5, k.hakYagLitre, "hak yağ kasası litre");

        YaghaneFinance.Cashbox dun = YaghaneFinance.cashboxDay(db, MILL, y);
        near(5000, dun.nakitTl, "dünkü kasa ayrı");
        near(0, dun.hakYagLitre, "dün hak yağ yok");

        YaghaneFinance.Cari c = YaghaneFinance.cariSummary(db, MILL);
        double receivable = 4300 + 2800 + 50000 - 2000 - 1500 - 2800 - 5000;
        near(receivable, c.receivableTl, "açık sıkım & satış alacağı");
        near(15000, c.oilPurchaseTl, "ödenecek yağ alımı");
        near(receivable - 15000, c.netTl, "net durum");

        List<YaghaneFinance.Entry> all = YaghaneFinance.listEntries(db, MILL, null, 0);
        ok(all.size() == 12, "bu yağhanenin 12 hareketi: " + all.size());
        ok(all.get(0).entryDate.equals(DAY) && all.get(0).partyName.equals("Veli Kaya"), "yeniden eskiye");
        ok(all.get(all.size() - 1).entryDate.equals(y), "en eski dün");
        List<YaghaneFinance.Entry> two = YaghaneFinance.listEntries(db, MILL, DAY, 2);
        ok(two.size() == 2 && two.get(1).partyName.equals("Ayşe Şahin"), "limit 2");
        near(30, two.get(1).oilLitre, "yağ alımı litresi saklanır");
        ok(YaghaneFinance.cashboxDay(db, OTHER, DAY).nakitTl == 99999, "başka yağhanenin kasası ayrı");
    }

    /** 6) Ekranların sıkım ücreti kapısı: peşin ödeme cariyi eksiye düşürmez, hak yağ litresi kasaya girer. */
    static void pressingFee(SQLiteDatabase db) {
        String fab = "ucret-yaghane";
        String d = "2026-12-05";
        ok(YaghaneFinance.addPressingFee(db, fab, d, 7, "Hasan Er", "NAKIT", 1800, 0, "", 20L) > 0, "peşin nakit sıkım");
        ok(YaghaneFinance.addPressingFee(db, fab, d, 8, "Mehmet Ak", "VERESIYE", 2500, 0, "", 21L) > 0, "veresiye sıkım");
        ok(YaghaneFinance.addPressingFee(db, fab, d, 9, "Fatma Su", "HAK_YAG", 0, 18, "", 22L) > 0, "yalnız hak yağ");
        ok(YaghaneFinance.addPressingFee(db, fab, d, 10, "Can Oz", "HAK_YAG", 1200, 9.5, "", 23L) > 0, "TL karşılıklı hak yağ");
        ok(YaghaneFinance.addPressingFee(db, fab, d, 0, "X", "NAKIT", 0, 0, "", 24L) == -1, "tutarsız nakit");
        ok(YaghaneFinance.addPressingFee(db, fab, d, 0, "X", "HAK_YAG", 100, 0, "", 24L) == -1, "litresiz hak yağ");
        ok(YaghaneFinance.addPressingFee(db, fab, d, 0, " ", "IBAN", 100, 0, "", 24L) == -1, "adsız");
        ok(YaghaneFinance.addPressingFee(db, fab, d, 0, "X", "KART", 100, 0, "", 24L) == -1, "bilinmeyen kanal");
        YaghaneFinance.Cashbox k = YaghaneFinance.cashboxDay(db, fab, d);
        near(1800, k.nakitTl, "peşin ücret para kasasında");
        near(1800, k.totalTl, "para kasası toplamı");
        near(27.5, k.hakYagLitre, "hak yağ kasası");
        YaghaneFinance.Cari c = YaghaneFinance.cariSummary(db, fab);
        near(2500, c.receivableTl, "yalnız veresiye açık kalır");
        ok(YaghaneFinance.listEntries(db, fab, null, 0).size() == 6, "3 tahakkuk + 3 tahsilat");
    }
}
