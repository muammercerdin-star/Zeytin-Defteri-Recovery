package com.zeytindefteri.app;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * T9: Patron telefonunda dönem raporları (gün, hafta, ay, sezon; salt okunur; saf Java + org.json, android.* yok).
 * Hesap kuralları web/sira/yaghane/js/raporHesap.js ile birebir aynıdır; ortak örnek veri testi
 * (tests/patron_app/rapor.mjs + RaporModelTest.java) iki tarafın aynı dönem için aynı rakamları verdiğini doğrular.
 * Şifreli kasa, cari ve varsa personel satırları yalnız bellekte çözülür; diske yazılmaz, loglanmaz.
 */
final class RaporModel {

    static final String DONEM_GUN = "gun";
    static final String DONEM_DUN = "dun";
    static final String DONEM_HAFTA = "hafta";
    static final String DONEM_BU_AY = "buay";
    static final String DONEM_GECEN_AY = "gecenay";
    static final String DONEM_AY = "ay";
    static final String DONEM_SEZON = "sezon";
    static final String[] DONEMLER = {
            DONEM_GUN,
            DONEM_DUN,
            DONEM_HAFTA,
            DONEM_BU_AY,
            DONEM_GECEN_AY,
            DONEM_AY,
            DONEM_SEZON
    };
    static final String VARSAYILAN_GUN_BASLANGIC = "05:00";

    private static final long TR_OFFSET_MS = 3L * 60L * 60L * 1000L;
    private static final long DAKIKA_MS = 60L * 1000L;
    private static final long GUN_MS = 24L * 60L * DAKIKA_MS;
    private static final double MAX_SAFE_INT = 9007199254740991.0;
    private static final int GRAFIK_EN_COK_GUN = 31;
    private static final TimeZone UTC = TimeZone.getTimeZone("UTC");
    private static final String[] TANK_TURLERI = {"HAK", "ALIM", "EMANET", "DIGER"};

    static final class Aralik {
        final String donem;
        final String ad;
        final String bas;
        final String son;
        final int gunSayisi;
        final long basMs;
        final long bitisMs;
        final String gunBaslangic;

        Aralik(String donem, String ad, String bas, String son, int gunSayisi,
                long basMs, long bitisMs, String gunBaslangic) {
            this.donem = donem;
            this.ad = ad;
            this.bas = bas;
            this.son = son;
            this.gunSayisi = gunSayisi;
            this.basMs = basMs;
            this.bitisMs = bitisMs;
            this.gunBaslangic = gunBaslangic;
        }
    }

    static final class GunSatir {
        final String gun;
        final boolean ozet;
        final Integer gelen;
        final Integer iptal;
        final Double gelenKg;
        final int islenen;
        final double islenenKg;
        final double yag;
        final double yagliKg;
        final int yagsiz;
        final int baslayan;
        final long beklemeMs;
        final Double randiman;
        final Integer beklemeDk;

        GunSatir(String gun, boolean ozet, Integer gelen, Integer iptal, Double gelenKg,
                int islenen, double islenenKg, double yag, double yagliKg, int yagsiz, int baslayan,
                long beklemeMs, Double randiman, Integer beklemeDk) {
            this.gun = gun;
            this.ozet = ozet;
            this.gelen = gelen;
            this.iptal = iptal;
            this.gelenKg = gelenKg;
            this.islenen = islenen;
            this.islenenKg = islenenKg;
            this.yag = yag;
            this.yagliKg = yagliKg;
            this.yagsiz = yagsiz;
            this.baslayan = baslayan;
            this.beklemeMs = beklemeMs;
            this.randiman = randiman;
            this.beklemeDk = beklemeDk;
        }
    }

    static final class GrafikGun {
        final String gun;
        final String kisaTarih;
        final double islenenKg;
        final double yag;
        final int yagsiz;
        final Double randiman;
        final int kgBasamak;
        final int randimanBasamak;
        final boolean bugunMu;

        GrafikGun(String gun, String kisaTarih, double islenenKg, double yag, int yagsiz, Double randiman,
                int kgBasamak, int randimanBasamak, boolean bugunMu) {
            this.gun = gun;
            this.kisaTarih = kisaTarih;
            this.islenenKg = islenenKg;
            this.yag = yag;
            this.yagsiz = yagsiz;
            this.randiman = randiman;
            this.kgBasamak = kgBasamak;
            this.randimanBasamak = randimanBasamak;
            this.bugunMu = bugunMu;
        }
    }

    static final class IsletmeOzet {
        final int gunSayisi;
        final boolean eskiOzetVar;
        final int musteriSayisi;
        final int gelenSayisi;
        final int iptalSayisi;
        final double gelenKg;
        final int islenenSayisi;
        final double islenenKg;
        final double yag;
        final double yagliKg;
        final int yagsizSayisi;
        final int baslayanSayisi;
        final long beklemeMs;
        final Double ortalamaRandiman;
        final Integer ortalamaBeklemeDk;
        final List<GunSatir> gunler;
        final List<GrafikGun> grafikGunler;

        IsletmeOzet(int gunSayisi, boolean eskiOzetVar, int musteriSayisi, int gelenSayisi,
                int iptalSayisi, double gelenKg, int islenenSayisi, double islenenKg, double yag,
                double yagliKg, int yagsizSayisi, int baslayanSayisi, long beklemeMs, Double ortalamaRandiman,
                Integer ortalamaBeklemeDk, List<GunSatir> gunler, List<GrafikGun> grafikGunler) {
            this.gunSayisi = gunSayisi;
            this.eskiOzetVar = eskiOzetVar;
            this.musteriSayisi = musteriSayisi;
            this.gelenSayisi = gelenSayisi;
            this.iptalSayisi = iptalSayisi;
            this.gelenKg = gelenKg;
            this.islenenSayisi = islenenSayisi;
            this.islenenKg = islenenKg;
            this.yag = yag;
            this.yagliKg = yagliKg;
            this.yagsizSayisi = yagsizSayisi;
            this.baslayanSayisi = baslayanSayisi;
            this.beklemeMs = beklemeMs;
            this.ortalamaRandiman = ortalamaRandiman;
            this.ortalamaBeklemeDk = ortalamaBeklemeDk;
            this.gunler = Collections.unmodifiableList(gunler);
            this.grafikGunler = Collections.unmodifiableList(grafikGunler);
        }
    }

    static final class MasrafKalem {
        final String kategori;
        final String ad;
        final long kurus;
        final double yuzde;
        final int basamak;

        MasrafKalem(String kategori, String ad, long kurus, double yuzde, int basamak) {
            this.kategori = kategori;
            this.ad = ad;
            this.kurus = kurus;
            this.yuzde = yuzde;
            this.basamak = basamak;
        }
    }

    static final class ParaOzet {
        final long tahsilatToplam;
        final long tahsilatNakit;
        final long tahsilatKart;
        final long tahsilatHavale;
        final long tahsilatDuzeltme;
        final long tahsilatNet;
        final long digerGiris;
        final long toplamGiris;
        final long masrafToplam;
        final List<MasrafKalem> masrafDagilimi;
        final long toplamCikis;
        final long netKurus;
        final long donemBorc;
        final long donemAlacak;
        final long toplamHesap;
        final long pesinAlinan;
        final long veresiyeYazilan;
        final long eskiBorctanToplanan;
        final long veresiyeDegisimi;
        final int kasaHareketSayisi;
        final int kasaIptal;
        final int kasaCozulemeyen;
        final int cariHareketSayisi;
        final int cariCozulemeyen;

        ParaOzet(long tahsilatToplam, long tahsilatNakit, long tahsilatKart, long tahsilatHavale,
                long tahsilatDuzeltme, long tahsilatNet, long digerGiris, long toplamGiris,
                long masrafToplam, List<MasrafKalem> masrafDagilimi, long toplamCikis, long netKurus,
                long donemBorc, long donemAlacak, long toplamHesap, long pesinAlinan,
                long veresiyeYazilan, long eskiBorctanToplanan, long veresiyeDegisimi,
                int kasaHareketSayisi, int kasaIptal, int kasaCozulemeyen, int cariHareketSayisi,
                int cariCozulemeyen) {
            this.tahsilatToplam = tahsilatToplam;
            this.tahsilatNakit = tahsilatNakit;
            this.tahsilatKart = tahsilatKart;
            this.tahsilatHavale = tahsilatHavale;
            this.tahsilatDuzeltme = tahsilatDuzeltme;
            this.tahsilatNet = tahsilatNet;
            this.digerGiris = digerGiris;
            this.toplamGiris = toplamGiris;
            this.masrafToplam = masrafToplam;
            this.masrafDagilimi = Collections.unmodifiableList(masrafDagilimi);
            this.toplamCikis = toplamCikis;
            this.netKurus = netKurus;
            this.donemBorc = donemBorc;
            this.donemAlacak = donemAlacak;
            this.toplamHesap = toplamHesap;
            this.pesinAlinan = pesinAlinan;
            this.veresiyeYazilan = veresiyeYazilan;
            this.eskiBorctanToplanan = eskiBorctanToplanan;
            this.veresiyeDegisimi = veresiyeDegisimi;
            this.kasaHareketSayisi = kasaHareketSayisi;
            this.kasaIptal = kasaIptal;
            this.kasaCozulemeyen = kasaCozulemeyen;
            this.cariHareketSayisi = cariHareketSayisi;
            this.cariCozulemeyen = cariCozulemeyen;
        }
    }

    static final class TankTurOzet {
        final String tur;
        final String ad;
        final double girisLt;
        final double cikisLt;
        final double netLt;
        final int hareketSayisi;

        TankTurOzet(String tur, String ad, double girisLt, double cikisLt, double netLt, int hareketSayisi) {
            this.tur = tur;
            this.ad = ad;
            this.girisLt = girisLt;
            this.cikisLt = cikisLt;
            this.netLt = netLt;
            this.hareketSayisi = hareketSayisi;
        }
    }

    static final class StokOzet {
        final double tankGirisLt;
        final double tankCikisLt;
        final double tankNetLt;
        final double hakYagGirisLt;
        final int tankHareketSayisi;
        final List<TankTurOzet> tankTurleri;
        final Double depoMevcutLt;
        final double pirinaTon;
        final int pirinaGunSayisi;

        StokOzet(double tankGirisLt, double tankCikisLt, double tankNetLt, double hakYagGirisLt,
                int tankHareketSayisi, List<TankTurOzet> tankTurleri, Double depoMevcutLt,
                double pirinaTon, int pirinaGunSayisi) {
            this.tankGirisLt = tankGirisLt;
            this.tankCikisLt = tankCikisLt;
            this.tankNetLt = tankNetLt;
            this.hakYagGirisLt = hakYagGirisLt;
            this.tankHareketSayisi = tankHareketSayisi;
            this.tankTurleri = Collections.unmodifiableList(tankTurleri);
            this.depoMevcutLt = depoMevcutLt;
            this.pirinaTon = pirinaTon;
            this.pirinaGunSayisi = pirinaGunSayisi;
        }
    }

    static final class PersonelOzet {
        final long yevmiyeToplam;
        final int odemeSayisi;
        final int cozulemeyen;

        PersonelOzet(long yevmiyeToplam, int odemeSayisi, int cozulemeyen) {
            this.yevmiyeToplam = yevmiyeToplam;
            this.odemeSayisi = odemeSayisi;
            this.cozulemeyen = cozulemeyen;
        }
    }

    final String donem;
    final String donemAdi;
    final String bas;
    final String son;
    final String bugun;
    final String gunBaslangic;
    final String yagBirimi;
    final boolean kasaAcik;
    final boolean kasaDefteri;
    final boolean stokAcik;
    final boolean bos;
    final IsletmeOzet isletme;
    final ParaOzet para;
    final StokOzet stok;
    final PersonelOzet personel;

    private RaporModel(String donem, String donemAdi, String bas, String son, String bugun,
            String gunBaslangic, String yagBirimi, boolean kasaAcik, boolean kasaDefteri,
            boolean stokAcik, boolean bos, IsletmeOzet isletme, ParaOzet para, StokOzet stok,
            PersonelOzet personel) {
        this.donem = donem;
        this.donemAdi = donemAdi;
        this.bas = bas;
        this.son = son;
        this.bugun = bugun;
        this.gunBaslangic = gunBaslangic;
        this.yagBirimi = yagBirimi;
        this.kasaAcik = kasaAcik;
        this.kasaDefteri = kasaDefteri;
        this.stokAcik = stokAcik;
        this.bos = bos;
        this.isletme = isletme;
        this.para = para;
        this.stok = stok;
        this.personel = personel;
    }

    // ------------------------------------------------------------------ zaman ve dönem sınırları

    static boolean gecerliSaat(String metin) {
        if (metin == null || metin.length() != 5 || metin.charAt(2) != ':') {
            return false;
        }
        int saat = ikiHane(metin, 0);
        int dakika = ikiHane(metin, 3);
        return saat >= 0 && saat <= 23 && dakika >= 0 && dakika <= 59;
    }

    static String temizSaat(String baslangic) {
        return gecerliSaat(baslangic) ? baslangic : VARSAYILAN_GUN_BASLANGIC;
    }

    private static int baslangicDakikasi(String baslangic) {
        if (!gecerliSaat(baslangic)) {
            return 5 * 60;
        }
        return ikiHane(baslangic, 0) * 60 + ikiHane(baslangic, 3);
    }

    private static int ikiHane(String metin, int bas) {
        char a = metin.charAt(bas);
        char b = metin.charAt(bas + 1);
        if (a < '0' || a > '9' || b < '0' || b > '9') {
            return -1;
        }
        return (a - '0') * 10 + (b - '0');
    }

    static boolean gecerliGun(String gun) {
        return KasaOnbellek.gecerliGun(gun);
    }

    private static long gunUtcGeceYarisi(String gun) {
        int yil = Integer.parseInt(gun.substring(0, 4));
        int ay = Integer.parseInt(gun.substring(5, 7));
        int g = Integer.parseInt(gun.substring(8, 10));
        Calendar c = Calendar.getInstance(UTC);
        c.clear();
        c.set(yil, ay - 1, g, 0, 0, 0);
        return c.getTimeInMillis();
    }

    private static String isoTarihUtc(long ms) {
        Calendar c = Calendar.getInstance(UTC);
        c.setTimeInMillis(ms);
        int yil = c.get(Calendar.YEAR);
        int ay = c.get(Calendar.MONTH) + 1;
        int gun = c.get(Calendar.DAY_OF_MONTH);
        StringBuilder sb = new StringBuilder(10);
        sb.append(yil);
        sb.append('-');
        if (ay < 10) {
            sb.append('0');
        }
        sb.append(ay);
        sb.append('-');
        if (gun < 10) {
            sb.append('0');
        }
        sb.append(gun);
        return sb.toString();
    }

    /** Yağhane günü (YYYY-AA-GG): Europe/Istanbul (UTC+3) saatinden gün başlangıcı çıkarılır. */
    static String yaghaneGunu(long ms, String baslangic) {
        long kaydir = baslangicDakikasi(baslangic) * DAKIKA_MS;
        return isoTarihUtc(ms + TR_OFFSET_MS - kaydir);
    }

    /** Bir yağhane gününün başladığı an (ms): YYYY-AA-GG + gün başlangıcı (Europe/Istanbul). */
    static long gunBasiMs(String gun, String baslangic) {
        return gunUtcGeceYarisi(gun) - TR_OFFSET_MS + baslangicDakikasi(baslangic) * DAKIKA_MS;
    }

    static String gunKaydir(String gun, int fark) {
        return isoTarihUtc(gunUtcGeceYarisi(gun) + fark * GUN_MS);
    }

    private static int gunFarki(String bas, String son) {
        long fark = gunUtcGeceYarisi(son) - gunUtcGeceYarisi(bas);
        return (int) Math.round((double) fark / (double) GUN_MS) + 1;
    }

    static String donemNormalize(String donem) {
        if ("bugun".equals(donem)) {
            return DONEM_GUN;
        }
        for (String d : DONEMLER) {
            if (d.equals(donem)) {
                return d;
            }
        }
        return DONEM_GUN;
    }

    static String donemAdi(String donem) {
        String id = donemNormalize(donem);
        if (DONEM_DUN.equals(id)) {
            return "Dün";
        }
        if (DONEM_HAFTA.equals(id)) {
            return "Hafta";
        }
        if (DONEM_BU_AY.equals(id)) {
            return "Bu ay";
        }
        if (DONEM_GECEN_AY.equals(id)) {
            return "Geçen ay";
        }
        if (DONEM_AY.equals(id)) {
            return "Ay";
        }
        if (DONEM_SEZON.equals(id)) {
            return "Sezon";
        }
        return "Gün";
    }

    /** Web raporHesap.js DONEMLER[].etiket karşılığı (ekrandaki düğme yazıları). */
    static String donemEtiketi(String donem) {
        String id = donemNormalize(donem);
        if (DONEM_DUN.equals(id)) {
            return "Dün";
        }
        if (DONEM_HAFTA.equals(id)) {
            return "Son 7 gün";
        }
        if (DONEM_BU_AY.equals(id)) {
            return "Bu ay";
        }
        if (DONEM_GECEN_AY.equals(id)) {
            return "Geçen ay";
        }
        if (DONEM_AY.equals(id)) {
            return "Son 30 gün";
        }
        if (DONEM_SEZON.equals(id)) {
            return "Sezon";
        }
        return "Bugün";
    }

    static Aralik donemAraligi(String bugun, String donem) {
        String id = donemNormalize(donem);
        String bas = bugun;
        String son = bugun;
        if (DONEM_DUN.equals(id)) {
            bas = gunKaydir(bugun, -1);
            son = bas;
        } else if (DONEM_BU_AY.equals(id)) {
            bas = bugun.substring(0, 8) + "01";
        } else if (DONEM_GECEN_AY.equals(id)) {
            son = gunKaydir(bugun.substring(0, 8) + "01", -1);
            bas = son.substring(0, 8) + "01";
        } else if (DONEM_HAFTA.equals(id)) {
            bas = gunKaydir(bugun, -6);
        } else if (DONEM_AY.equals(id)) {
            bas = gunKaydir(bugun, -29);
        } else if (DONEM_SEZON.equals(id)) {
            int yil = Integer.parseInt(bugun.substring(0, 4));
            int ay = Integer.parseInt(bugun.substring(5, 7));
            int sezonYili = ay >= 9 ? yil : yil - 1;
            bas = sezonYili + "-09-01";
        }
        int gunSayisi = gunFarki(bas, son);
        return new Aralik(id, donemAdi(id), bas, son, gunSayisi, 0L, 0L, VARSAYILAN_GUN_BASLANGIC);
    }

    static Aralik donemAraligiMs(long simdiMs, String donem, String gunBaslangic) {
        String saat = temizSaat(gunBaslangic);
        String bugun = yaghaneGunu(simdiMs, saat);
        Aralik a = donemAraligi(bugun, donem);
        String sonraki = gunKaydir(a.son, 1);
        long basMs = gunBasiMs(a.bas, saat);
        long bitisMs = gunBasiMs(sonraki, saat);
        return new Aralik(a.donem, a.ad, a.bas, a.son, a.gunSayisi, basMs, bitisMs, saat);
    }

    // ------------------------------------------------------------------ doğrulama ve sayfa birleştirme

    static boolean raporGecerli(String json) {
        if (json == null || json.isEmpty()) {
            return false;
        }
        try {
            JSONObject o = new JSONObject(json);
            return gecerliGun(o.optString("bugun", "")) && o.optJSONArray("gunler") != null;
        } catch (Exception e) {
            return false;
        }
    }

    static String raporBugunOku(String json) {
        if (json == null || json.isEmpty()) {
            return null;
        }
        try {
            String b = new JSONObject(json).optString("bugun", "");
            return gecerliGun(b) ? b : null;
        } catch (Exception e) {
            return null;
        }
    }

    static String raporBasOku(String json) {
        return raporAlanGunuOku(json, "bas");
    }

    static String raporSonOku(String json) {
        return raporAlanGunuOku(json, "son");
    }

    private static String raporAlanGunuOku(String json, String alan) {
        if (json == null || json.isEmpty()) {
            return null;
        }
        try {
            String g = new JSONObject(json).optString(alan, "");
            return gecerliGun(g) ? g : null;
        } catch (Exception e) {
            return null;
        }
    }

    /**
     * Önbellekteki rapor JSON'u istenen dönem ve günle uyuşuyor mu?
     * Bir dönemin (veya başka bir günün) önbelleği başka dönemin yerine gösterilmez.
     */
    static boolean onbellekUyarMi(String donem, String raporJson, String beklenenBugun) {
        if (!raporGecerli(raporJson)) {
            return false;
        }
        String raporBugun = raporBugunOku(raporJson);
        if (raporBugun == null) {
            return false;
        }
        // Yalnız kokpitten eski rapor elenir. Gün yeni döndüğünde kokpit dünkü kalmış olabilir; taze rapor gizlenmez.
        if (gecerliGun(beklenenBugun) && raporBugun.compareTo(beklenenBugun) < 0) {
            return false;
        }
        String normDonem = donemNormalize(donem);
        Aralik beklenen = donemAraligi(raporBugun, normDonem);
        String bas = raporBasOku(raporJson);
        String son = raporSonOku(raporJson);
        if (bas == null || son == null) {
            return false;
        }
        return beklenen.bas.equals(bas) && beklenen.son.equals(son);
    }

    static boolean raporAyarAcikMi(String json, String alan) {
        if (json == null || json.isEmpty()) {
            return false;
        }
        try {
            return dogruMu(new JSONObject(json).opt(alan));
        } catch (Exception e) {
            return false;
        }
    }

    static boolean depoSayfasiGecerli(String json) {
        if (json == null || json.isEmpty()) {
            return false;
        }
        try {
            JSONObject o = new JSONObject(json);
            return o.optJSONArray("hareketler") != null;
        } catch (Exception e) {
            return false;
        }
    }

    static boolean pirinaGecerli(String json) {
        if (json == null || json.isEmpty()) {
            return false;
        }
        try {
            JSONObject o = new JSONObject(json);
            return o.optJSONArray("gunler") != null;
        } catch (Exception e) {
            return false;
        }
    }

    static long depoSonKimlik(String sayfaJson) {
        if (sayfaJson == null || sayfaJson.isEmpty()) {
            return 0L;
        }
        try {
            JSONArray a = new JSONObject(sayfaJson).optJSONArray("hareketler");
            if (a == null || a.length() == 0) {
                return 0L;
            }
            JSONObject son = a.optJSONObject(a.length() - 1);
            return son == null ? 0L : son.optLong("id", 0L);
        } catch (Exception e) {
            return 0L;
        }
    }

    static int depoHareketSayisi(String sayfaJson) {
        if (sayfaJson == null || sayfaJson.isEmpty()) {
            return 0;
        }
        try {
            JSONArray a = new JSONObject(sayfaJson).optJSONArray("hareketler");
            return a == null ? 0 : a.length();
        } catch (Exception e) {
            return 0;
        }
    }

    /** Birden fazla /depo?sonra= sayfasının ham hareketlerini tek ham JSON'da birleştirir. */
    static String birlestirDepoSayfalari(List<String> sayfalar) {
        JSONObject sonuc = new JSONObject();
        JSONArray tanklar = new JSONArray();
        JSONArray tum = new JSONArray();
        try {
            boolean tankAlindi = false;
            if (sayfalar != null) {
                for (String s : sayfalar) {
                    if (s == null || s.isEmpty()) {
                        continue;
                    }
                    JSONObject o = new JSONObject(s);
                    if (!tankAlindi && o.optJSONArray("tanklar") != null) {
                        tanklar = o.optJSONArray("tanklar");
                        tankAlindi = true;
                    }
                    JSONArray h = o.optJSONArray("hareketler");
                    if (h != null) {
                        for (int i = 0; i < h.length(); i++) {
                            JSONObject satir = h.optJSONObject(i);
                            if (satir != null) {
                                tum.put(satir);
                            }
                        }
                    }
                }
            }
            sonuc.put("tanklar", tanklar);
            sonuc.put("hareketler", tum);
        } catch (Exception e) {
            return "{\"tanklar\":[],\"hareketler\":[]}";
        }
        return sonuc.toString();
    }

    // ------------------------------------------------------------------ ana kurucu

    static RaporModel kur(String donem, String raporJson, String kasaJson, String cariJson,
            String depoJson, String pirinaJson, String personelJson,
            String yagBirimiYedek, String gunBaslangicYedek,
            boolean paraAcikIstek, boolean stokAcikIstek, boolean personelAcikIstek,
            byte[] veriAnahtari, String kisaAd) {
        if (raporJson == null || raporJson.isEmpty()) {
            return null;
        }
        JSONObject raporObj;
        try {
            raporObj = new JSONObject(raporJson);
        } catch (Exception e) {
            return null;
        }
        String bugun = raporObj.optString("bugun", "");
        if (!gecerliGun(bugun)) {
            return null;
        }
        String normDonem = donemNormalize(donem);
        Aralik aralik = donemAraligi(bugun, normDonem);
        String bas = gecerliGun(raporObj.optString("bas", "")) ? raporObj.optString("bas") : aralik.bas;
        String son = gecerliGun(raporObj.optString("son", "")) ? raporObj.optString("son") : aralik.son;
        String saatRaw = raporObj.optString("gun_baslangic", "");
        String gunBaslangic = gecerliSaat(saatRaw) ? saatRaw : temizSaat(gunBaslangicYedek);
        String birimRaw = raporObj.optString("yag_birimi", "");
        String yagBirimi = birimKodu(birimRaw.isEmpty() ? yagBirimiYedek : birimRaw);
        boolean kasaAcikMeta = raporObj.has("kasa_acik") ? dogruMu(raporObj.opt("kasa_acik")) : paraAcikIstek;
        boolean kasaDefteriMeta = raporObj.has("kasa_defteri") ? dogruMu(raporObj.opt("kasa_defteri")) : kasaAcikMeta;
        boolean stokAcikMeta = raporObj.has("stok_acik") ? dogruMu(raporObj.opt("stok_acik")) : stokAcikIstek;

        IsletmeOzet isletme = isletmeHesapla(raporObj.optJSONArray("gunler"), bas, son, bugun);
        ParaOzet para = null;
        if (paraAcikIstek && veriAnahtari != null) {
            para = paraHesapla(kasaJson, cariJson, bas, son, gunBaslangic, veriAnahtari, kisaAd);
        }
        StokOzet stok = null;
        if (stokAcikIstek) {
            stok = stokHesapla(depoJson, pirinaJson, bas, son, gunBaslangic);
        }
        PersonelOzet personel = null;
        if (personelAcikIstek && veriAnahtari != null) {
            personel = personelHesapla(personelJson, bas, son, gunBaslangic, veriAnahtari, kisaAd);
        }
        boolean bos = isletme.gunSayisi == 0
                && (para == null || (para.kasaHareketSayisi == 0 && para.cariHareketSayisi == 0))
                && (stok == null || (stok.tankHareketSayisi == 0 && stok.pirinaGunSayisi == 0))
                && (personel == null || personel.odemeSayisi == 0);

        return new RaporModel(
                normDonem,
                donemAdi(normDonem),
                bas,
                son,
                bugun,
                gunBaslangic,
                yagBirimi,
                kasaAcikMeta,
                kasaDefteriMeta,
                stokAcikMeta,
                bos,
                isletme,
                para,
                stok,
                personel
        );
    }

    // ------------------------------------------------------------------ bölüm hesaplayıcıları

    private static boolean aralikIcindeMi(String gun, String bas, String son) {
        return gecerliGun(gun) && gun.compareTo(bas) >= 0 && gun.compareTo(son) <= 0;
    }

    private static IsletmeOzet isletmeHesapla(JSONArray hamGunler, String bas, String son, String bugun) {
        List<GunSatir> gunler = new ArrayList<>();
        if (hamGunler != null) {
            for (int i = 0; i < hamGunler.length(); i++) {
                JSONObject g = hamGunler.optJSONObject(i);
                if (g == null) {
                    continue;
                }
                String gun = g.optString("gun", "");
                if (!aralikIcindeMi(gun, bas, son)) {
                    continue;
                }
                boolean ozet = dogruMu(g.opt("ozet"));
                Integer gelen = opsiyonelTamSayi(g, "gelen");
                Integer iptal = opsiyonelTamSayi(g, "iptal");
                Double gelenKgRaw = opsiyonelSayi(g, "gelen_kg");
                Double gelenKg = gelenKgRaw == null ? null : yuvarla1(gelenKgRaw);
                int islenen = (int) Math.round(sayiYedek(g, "islenen"));
                double islenenKg = yuvarla1(sayiYedek(g, "islenen_kg"));
                double yag = yuvarla2(sayiYedek(g, "yag_kg"));
                double yagliKg = yuvarla1(sayiYedek(g, "yagli_kg"));
                Integer yagsizHam = opsiyonelTamSayi(g, "yagsiz");
                int yagsiz;
                if (yagsizHam != null) {
                    yagsiz = Math.max(0, yagsizHam);
                } else if (!ozet && islenen > 0 && !(yag > 0.0)) {
                    yagsiz = islenen;
                } else {
                    yagsiz = 0;
                }
                int baslayan = (int) Math.round(sayiYedek(g, "baslayan"));
                long beklemeMs = Math.round(sayiYedek(g, "bekleme_ms"));
                Double randiman = (yag > 0.0 && yagliKg > 0.0) ? yuvarla2(yagliKg / yag) : null;
                Integer beklemeDk = baslayan > 0
                        ? (int) Math.round((double) beklemeMs / (double) baslayan / 60000.0)
                        : null;
                gunler.add(new GunSatir(
                        gun, ozet, gelen, iptal, gelenKg, islenen, islenenKg,
                        yag, yagliKg, yagsiz, baslayan, beklemeMs, randiman, beklemeDk
                ));
            }
        }
        Collections.sort(gunler, new Comparator<GunSatir>() {
            @Override
            public int compare(GunSatir a, GunSatir b) {
                return b.gun.compareTo(a.gun);
            }
        });

        int gelenToplam = 0;
        int iptalToplam = 0;
        double gelenKgToplam = 0.0;
        int islenenToplam = 0;
        double islenenKgToplam = 0.0;
        double yagToplam = 0.0;
        double yagliKgToplam = 0.0;
        int yagsizToplam = 0;
        int baslayanToplam = 0;
        long beklemeMsToplam = 0L;
        int musteriSayisi = 0;
        boolean eskiOzetVar = false;

        for (GunSatir g : gunler) {
            if (g.ozet) {
                eskiOzetVar = true;
            }
            if (g.gelen != null) {
                gelenToplam += g.gelen;
                musteriSayisi += g.gelen;
            } else {
                musteriSayisi += g.islenen;
            }
            if (g.iptal != null) {
                iptalToplam += g.iptal;
            }
            if (g.gelenKg != null) {
                gelenKgToplam += g.gelenKg;
            }
            islenenToplam += g.islenen;
            islenenKgToplam += g.islenenKg;
            yagToplam += g.yag;
            yagliKgToplam += g.yagliKg;
            yagsizToplam += g.yagsiz;
            baslayanToplam += g.baslayan;
            beklemeMsToplam += g.beklemeMs;
        }

        islenenKgToplam = yuvarla1(islenenKgToplam);
        gelenKgToplam = yuvarla1(gelenKgToplam);
        yagToplam = yuvarla2(yagToplam);
        yagliKgToplam = yuvarla1(yagliKgToplam);
        Double ortalamaRandiman = (yagToplam > 0.0 && yagliKgToplam > 0.0)
                ? yuvarla2(yagliKgToplam / yagToplam)
                : null;
        Integer ortalamaBeklemeDk = baslayanToplam > 0
                ? (int) Math.round((double) beklemeMsToplam / (double) baslayanToplam / 60000.0)
                : null;
        List<GrafikGun> grafik = grafikGunleriKur(gunler, bugun);

        return new IsletmeOzet(
                gunler.size(),
                eskiOzetVar,
                musteriSayisi,
                gelenToplam,
                iptalToplam,
                gelenKgToplam,
                islenenToplam,
                islenenKgToplam,
                yagToplam,
                yagliKgToplam,
                yagsizToplam,
                baslayanToplam,
                beklemeMsToplam,
                ortalamaRandiman,
                ortalamaBeklemeDk,
                gunler,
                grafik
        );
    }

    private static List<GrafikGun> grafikGunleriKur(List<GunSatir> azalan, String bugun) {
        int adet = Math.min(GRAFIK_EN_COK_GUN, azalan.size());
        List<GunSatir> secilen = new ArrayList<>(adet);
        for (int i = adet - 1; i >= 0; i--) {
            secilen.add(azalan.get(i));
        }
        double enBuyukKg = 0.0;
        double enBuyukRand = 0.0;
        for (GunSatir g : secilen) {
            if (g.islenenKg > enBuyukKg) {
                enBuyukKg = g.islenenKg;
            }
            if (g.randiman != null && g.randiman > enBuyukRand) {
                enBuyukRand = g.randiman;
            }
        }
        List<GrafikGun> sonuc = new ArrayList<>(secilen.size());
        for (GunSatir g : secilen) {
            double kgYuzde = enBuyukKg > 0.0 ? (g.islenenKg / enBuyukKg) * 100.0 : 0.0;
            double randYuzde = (enBuyukRand > 0.0 && g.randiman != null)
                    ? (g.randiman / enBuyukRand) * 100.0
                    : 0.0;
            sonuc.add(new GrafikGun(
                    g.gun,
                    tarihKisaYaz(g.gun),
                    g.islenenKg,
                    g.yag,
                    g.yagsiz,
                    g.randiman,
                    besBasamak(kgYuzde),
                    besBasamak(randYuzde),
                    g.gun.equals(bugun)
            ));
        }
        return sonuc;
    }

    private static ParaOzet paraHesapla(String kasaJson, String cariJson, String bas, String son,
            String gunBaslangic, byte[] veriAnahtari, String kisaAd) {
        long tahsilatToplam = 0L;
        long tahsilatNakit = 0L;
        long tahsilatKart = 0L;
        long tahsilatHavale = 0L;
        long tahsilatDuzeltme = 0L;
        long digerGiris = 0L;
        long masrafToplam = 0L;
        long toplamCikis = 0L;
        int kasaHareketSayisi = 0;
        int kasaIptal = 0;
        int kasaCozulemeyen = 0;
        Map<String, Long> masrafHarita = new LinkedHashMap<>();

        JSONArray kasaHareketler = diziOku(kasaJson, "hareketler");
        if (kasaHareketler != null) {
            for (int i = 0; i < kasaHareketler.length(); i++) {
                JSONObject s = kasaHareketler.optJSONObject(i);
                if (s == null) {
                    continue;
                }
                String gun = satirGunuOku(s, gunBaslangic);
                if (!aralikIcindeMi(gun, bas, son)) {
                    continue;
                }
                if (dogruMu(s.opt("iptal"))) {
                    kasaIptal++;
                    continue;
                }
                JSONObject ic = icerikCoz(s, "kasa_hareket", veriAnahtari, kisaAd);
                if (ic == null) {
                    kasaCozulemeyen++;
                    continue;
                }
                String yon = ic.optString("yon", "");
                String sekil = ic.optString("sekil", "");
                Long tutar = tamKurus(ic.opt("tutar_kurus"));
                if (!("G".equals(yon) || "C".equals(yon)) || tutar == null || tutar < 0L || !gecerliSekil(sekil)) {
                    continue;
                }
                String kaynak = s.optString("kaynak", "");
                kasaHareketSayisi++;
                if ("G".equals(yon)) {
                    if ("CARI".equals(kaynak)) {
                        tahsilatToplam += tutar;
                        if ("nakit".equals(sekil)) {
                            tahsilatNakit += tutar;
                        } else if ("kart".equals(sekil)) {
                            tahsilatKart += tutar;
                        } else if ("havale".equals(sekil)) {
                            tahsilatHavale += tutar;
                        }
                    } else {
                        digerGiris += tutar;
                    }
                } else {
                    toplamCikis += tutar;
                    if ("CARI".equals(kaynak)) {
                        tahsilatDuzeltme += tutar;
                    } else {
                        masrafToplam += tutar;
                        String kat = ic.optString("kategori", "");
                        if (kat.isEmpty()) {
                            kat = "diger";
                        }
                        Long eski = masrafHarita.get(kat);
                        masrafHarita.put(kat, (eski == null ? 0L : eski) + tutar);
                    }
                }
            }
        }

        long tahsilatNet = tahsilatToplam - tahsilatDuzeltme;
        long toplamGiris = tahsilatToplam + digerGiris;
        long netKurus = toplamGiris - toplamCikis;

        List<MasrafKalem> masrafDagilimi = new ArrayList<>();
        for (Map.Entry<String, Long> e : masrafHarita.entrySet()) {
            long kurus = e.getValue();
            double yuzde = masrafToplam > 0L ? yuvarla1(((double) kurus / (double) masrafToplam) * 100.0) : 0.0;
            masrafDagilimi.add(new MasrafKalem(
                    e.getKey(),
                    KasaModel.kategoriAdi(e.getKey()),
                    kurus,
                    yuzde,
                    besBasamak(yuzde)
            ));
        }
        Collections.sort(masrafDagilimi, new Comparator<MasrafKalem>() {
            @Override
            public int compare(MasrafKalem a, MasrafKalem b) {
                int fark = Long.compare(b.kurus, a.kurus);
                if (fark != 0) {
                    return fark;
                }
                return a.kategori.compareTo(b.kategori);
            }
        });

        long donemBorc = 0L;
        long donemAlacak = 0L;
        int cariHareketSayisi = 0;
        int cariCozulemeyen = 0;
        Map<Long, long[]> siraKova = new LinkedHashMap<>();
        long bagimsizHesap = 0L;
        long bagimsizDigerBorc = 0L;
        long bagimsizOdeme = 0L;
        long tersSiraDisiBorc = 0L;

        JSONArray cariHareketler = diziOku(cariJson, "hareketler");
        if (cariHareketler != null) {
            for (int i = 0; i < cariHareketler.length(); i++) {
                JSONObject h = cariHareketler.optJSONObject(i);
                if (h == null || dogruMu(h.opt("silindi"))) {
                    continue;
                }
                String gun = satirGunuOku(h, gunBaslangic);
                if (!aralikIcindeMi(gun, bas, son)) {
                    continue;
                }
                JSONObject ic = icerikCoz(h, "cari_hareket", veriAnahtari, kisaAd);
                if (ic == null) {
                    cariCozulemeyen++;
                    continue;
                }
                Long tutar = tamKurus(ic.opt("tutar_kurus"));
                if (tutar == null || tutar < 0L) {
                    continue;
                }
                String yon = ic.optString("yon", "");
                if (!"B".equals(yon) && !"A".equals(yon)) {
                    continue;
                }
                cariHareketSayisi++;
                if ("B".equals(yon)) {
                    donemBorc += tutar;
                } else {
                    donemAlacak += tutar;
                }
                String tur = ic.optString("tur", "");
                Long siraId = opsiyonelLong(h, "sira_id");
                Long tersId = opsiyonelLong(h, "ters_id");
                boolean kiloDuz = "DUZELTME".equals(tur) && dogruMu(ic.opt("kilo_duzeltme"));
                boolean tersDuz = "DUZELTME".equals(tur) && tersId != null;

                if (siraId != null) {
                    long[] kova = siraKova.get(siraId);
                    if (kova == null) {
                        kova = new long[] { 0L, 0L };
                        siraKova.put(siraId, kova);
                    }
                    if (kiloDuz) {
                        kova[0] += "B".equals(yon) ? tutar : -tutar;
                    } else if (tersDuz) {
                        if ("A".equals(yon)) {
                            kova[0] -= tutar;
                        } else {
                            kova[1] -= tutar;
                        }
                    } else if ("B".equals(yon)) {
                        kova[0] += tutar;
                    } else {
                        kova[1] += tutar;
                    }
                } else if (kiloDuz) {
                    bagimsizHesap += "B".equals(yon) ? tutar : -tutar;
                } else if (tersDuz) {
                    if ("A".equals(yon)) {
                        tersSiraDisiBorc += tutar;
                    } else {
                        bagimsizOdeme -= tutar;
                    }
                } else if ("B".equals(yon)) {
                    if ("SIKIM".equals(tur) || "TENEKE".equals(tur)) {
                        bagimsizHesap += tutar;
                    } else {
                        bagimsizDigerBorc += tutar;
                    }
                } else {
                    bagimsizOdeme += tutar;
                }
            }
        }

        long toplamHesap = Math.max(0L, bagimsizHesap);
        long pesinAlinan = 0L;
        long veresiyeYazilan = Math.max(0L, bagimsizHesap) + bagimsizDigerBorc;
        long eskiBorctanToplanan = Math.max(0L, bagimsizOdeme) + tersSiraDisiBorc;
        if (bagimsizHesap < 0L) {
            eskiBorctanToplanan += -bagimsizHesap;
        }
        if (bagimsizOdeme < 0L) {
            veresiyeYazilan += -bagimsizOdeme;
        }
        for (long[] kova : siraKova.values()) {
            long b = kova[0];
            long a = kova[1];
            if (b > 0L && a > 0L) {
                long pesin = Math.min(b, a);
                toplamHesap += b;
                pesinAlinan += pesin;
                veresiyeYazilan += b - pesin;
                eskiBorctanToplanan += a - pesin;
            } else if (b > 0L) {
                toplamHesap += b;
                veresiyeYazilan += b;
                if (a < 0L) {
                    veresiyeYazilan += -a;
                }
            } else if (a > 0L) {
                eskiBorctanToplanan += a;
                if (b < 0L) {
                    eskiBorctanToplanan += -b;
                }
            } else {
                if (b < 0L) {
                    eskiBorctanToplanan += -b;
                }
                if (a < 0L) {
                    veresiyeYazilan += -a;
                }
            }
        }
        long veresiyeDegisimi = donemBorc - donemAlacak;

        return new ParaOzet(
                tahsilatToplam,
                tahsilatNakit,
                tahsilatKart,
                tahsilatHavale,
                tahsilatDuzeltme,
                tahsilatNet,
                digerGiris,
                toplamGiris,
                masrafToplam,
                masrafDagilimi,
                toplamCikis,
                netKurus,
                donemBorc,
                donemAlacak,
                toplamHesap,
                pesinAlinan,
                veresiyeYazilan,
                eskiBorctanToplanan,
                veresiyeDegisimi,
                kasaHareketSayisi,
                kasaIptal,
                kasaCozulemeyen,
                cariHareketSayisi,
                cariCozulemeyen
        );
    }

    private static final class TurToplam {
        double girisLt;
        double cikisLt;
        int hareketSayisi;
    }

    private static StokOzet stokHesapla(String depoJson, String pirinaJson, String bas, String son,
            String gunBaslangic) {
        Map<Long, String> tankTurHarita = new LinkedHashMap<>();
        Double depoMevcutLt = null;
        JSONObject depoObj = nesneOku(depoJson);
        if (depoObj != null) {
            JSONArray tanklar = depoObj.optJSONArray("tanklar");
            if (tanklar != null) {
                double toplamDolu = 0.0;
                for (int i = 0; i < tanklar.length(); i++) {
                    JSONObject t = tanklar.optJSONObject(i);
                    if (t == null) {
                        continue;
                    }
                    long id = t.optLong("id", 0L);
                    String tur = t.optString("tur", "DIGER");
                    if (tur.isEmpty()) {
                        tur = "DIGER";
                    }
                    tankTurHarita.put(id, tur);
                    Double dolu = opsiyonelSayi(t, "dolu_lt");
                    if (dolu != null) {
                        toplamDolu += dolu;
                    }
                }
                depoMevcutLt = yuvarla2(toplamDolu);
            }
        }

        Map<String, TurToplam> turToplamlar = new LinkedHashMap<>();
        double tankGirisLt = 0.0;
        double tankCikisLt = 0.0;
        double hakYagGirisLt = 0.0;
        int tankHareketSayisi = 0;

        JSONArray hareketler = depoObj == null ? null : depoObj.optJSONArray("hareketler");
        if (hareketler != null) {
            for (int i = 0; i < hareketler.length(); i++) {
                JSONObject h = hareketler.optJSONObject(i);
                if (h == null || dogruMu(h.opt("silindi"))) {
                    continue;
                }
                String gun = satirGunuOku(h, gunBaslangic);
                if (!aralikIcindeMi(gun, bas, son)) {
                    continue;
                }
                Double lt = opsiyonelSayi(h, "lt");
                if (lt == null || lt <= 0.0) {
                    continue;
                }
                String yon = h.optString("yon", "");
                if (!("GIRIS".equals(yon) || "CIKIS".equals(yon))) {
                    continue;
                }
                String tur = h.optString("tank_tur", "");
                if (tur.isEmpty()) {
                    long tid = h.optLong("tank_id", 0L);
                    tur = tankTurHarita.containsKey(tid) ? tankTurHarita.get(tid) : "DIGER";
                }
                TurToplam k = turToplamlar.get(tur);
                if (k == null) {
                    k = new TurToplam();
                    turToplamlar.put(tur, k);
                }
                if ("GIRIS".equals(yon)) {
                    tankGirisLt += lt;
                    k.girisLt += lt;
                    String opId = h.optString("op_id", "");
                    boolean hakMi = "HAK".equals(tur) || (opsiyonelLong(h, "sira_id") != null && opId.endsWith("-sh"));
                    if (hakMi) {
                        hakYagGirisLt += lt;
                    }
                } else {
                    tankCikisLt += lt;
                    k.cikisLt += lt;
                }
                k.hareketSayisi++;
                tankHareketSayisi++;
            }
        }

        tankGirisLt = yuvarla2(tankGirisLt);
        tankCikisLt = yuvarla2(tankCikisLt);
        hakYagGirisLt = yuvarla2(hakYagGirisLt);
        double tankNetLt = yuvarla2(tankGirisLt - tankCikisLt);

        List<TankTurOzet> tankTurleri = new ArrayList<>();
        for (String tur : TANK_TURLERI) {
            TurToplam k = turToplamlar.get(tur);
            if (k == null) {
                continue;
            }
            double giris = yuvarla2(k.girisLt);
            double cikis = yuvarla2(k.cikisLt);
            tankTurleri.add(new TankTurOzet(
                    tur,
                    DepoModel.turAdi(tur),
                    giris,
                    cikis,
                    yuvarla2(giris - cikis),
                    k.hareketSayisi
            ));
        }

        double pirinaTon = 0.0;
        int pirinaGunSayisi = 0;
        JSONArray pirinaGunler = diziOku(pirinaJson, "gunler");
        if (pirinaGunler != null) {
            for (int i = 0; i < pirinaGunler.length(); i++) {
                JSONObject p = pirinaGunler.optJSONObject(i);
                if (p == null) {
                    continue;
                }
                String gun = p.optString("gun", "");
                if (!aralikIcindeMi(gun, bas, son)) {
                    continue;
                }
                Double ton = opsiyonelSayi(p, "ton");
                if (ton == null || ton <= 0.0) {
                    continue;
                }
                pirinaTon += ton;
                pirinaGunSayisi++;
            }
        }
        pirinaTon = yuvarla2(pirinaTon);

        return new StokOzet(
                tankGirisLt,
                tankCikisLt,
                tankNetLt,
                hakYagGirisLt,
                tankHareketSayisi,
                tankTurleri,
                depoMevcutLt,
                pirinaTon,
                pirinaGunSayisi
        );
    }

    private static PersonelOzet personelHesapla(String personelJson, String bas, String son,
            String gunBaslangic, byte[] veriAnahtari, String kisaAd) {
        long yevmiyeToplam = 0L;
        int odemeSayisi = 0;
        int cozulemeyen = 0;
        JSONArray odemeler = diziOku(personelJson, "odemeler");
        if (odemeler != null) {
            for (int i = 0; i < odemeler.length(); i++) {
                JSONObject p = odemeler.optJSONObject(i);
                if (p == null || dogruMu(p.opt("iptal")) || dogruMu(p.opt("silindi"))) {
                    continue;
                }
                String gun = satirGunuOku(p, gunBaslangic);
                if (!aralikIcindeMi(gun, bas, son)) {
                    continue;
                }
                JSONObject ic = icerikCoz(p, "personel_odeme", veriAnahtari, kisaAd);
                if (ic == null) {
                    cozulemeyen++;
                    continue;
                }
                Long tutar = tamKurus(ic.opt("tutar_kurus"));
                if (tutar == null || tutar < 0L) {
                    continue;
                }
                yevmiyeToplam += tutar;
                odemeSayisi++;
            }
        }
        return new PersonelOzet(yevmiyeToplam, odemeSayisi, cozulemeyen);
    }

    private static JSONObject icerikCoz(JSONObject satir, String tablo, byte[] veriAnahtari, String kisaAd) {
        String opId = satir.optString("op_id", "");
        String veri = satir.optString("veri_sifreli", "");
        if (opId.isEmpty() || veri.isEmpty()) {
            return null;
        }
        return FabrikaAnahtari.kayitCoz(veriAnahtari, kisaAd, tablo, opId, veri);
    }

    private static String satirGunuOku(JSONObject s, String gunBaslangic) {
        String gun = s.optString("gun", "");
        if (gecerliGun(gun)) {
            return gun;
        }
        if (s.has("zaman") && !s.isNull("zaman")) {
            long zaman = s.optLong("zaman", Long.MIN_VALUE);
            if (zaman != Long.MIN_VALUE) {
                return yaghaneGunu(zaman, gunBaslangic);
            }
        }
        return "";
    }

    private static boolean gecerliSekil(String sekil) {
        return "nakit".equals(sekil) || "kart".equals(sekil) || "havale".equals(sekil);
    }

    // ------------------------------------------------------------------ biçimlendirme

    static String birimKodu(String yagBirimi) {
        return "kg".equals(yagBirimi) ? "kg" : "litre";
    }

    static String birimEtiketi(String yagBirimi) {
        return "kg".equals(birimKodu(yagBirimi)) ? "kg" : "lt";
    }

    static String randimanBirimi(String yagBirimi) {
        if ("kg".equals(birimKodu(yagBirimi))) {
            return "kg / 1 kg yağ";
        }
        return "kg / 1 lt yağ";
    }

    static double yuvarla1(double n) {
        return yuvarla(n, 10.0);
    }

    static double yuvarla2(double n) {
        return yuvarla(n, 100.0);
    }

    private static double yuvarla(double n, double carpan) {
        if (Double.isNaN(n) || Double.isInfinite(n) || n == 0.0) {
            return 0.0;
        }
        double isaret = n < 0.0 ? -1.0 : 1.0;
        double sonuc = isaret * Math.round(Math.abs(n) * carpan + 1e-9) / carpan;
        return sonuc == 0.0 ? 0.0 : sonuc;
    }

    static int besBasamak(double yuzde) {
        if (Double.isNaN(yuzde) || Double.isInfinite(yuzde) || yuzde <= 0.0) {
            return 0;
        }
        double sinirli = Math.min(100.0, yuzde);
        return (int) (Math.round(sinirli / 5.0) * 5L);
    }

    private static String binlik(String tam) {
        StringBuilder sb = new StringBuilder();
        int len = tam.length();
        for (int i = 0; i < len; i++) {
            if (i > 0 && (len - i) % 3 == 0) {
                sb.append('.');
            }
            sb.append(tam.charAt(i));
        }
        return sb.toString();
    }

    static String sayiYaz(double deger, int maxOndalik, int minOndalik) {
        if (Double.isNaN(deger) || Double.isInfinite(deger)) {
            return "–";
        }
        double carpan = Math.pow(10.0, maxOndalik);
        double yuv = yuvarla(deger, carpan);
        boolean negatif = yuv < 0.0;
        long olcekli = Math.round(Math.abs(yuv) * carpan);
        long bolen = Math.round(carpan);
        long tamKisim = bolen > 0L ? olcekli / bolen : olcekli;
        long kesirKisim = bolen > 0L ? olcekli % bolen : 0L;
        String tamStr = binlik(String.valueOf(tamKisim));
        if (maxOndalik <= 0) {
            return (negatif ? "−" : "") + tamStr;
        }
        StringBuilder kesir = new StringBuilder(String.valueOf(kesirKisim));
        while (kesir.length() < maxOndalik) {
            kesir.insert(0, '0');
        }
        while (kesir.length() > minOndalik && kesir.charAt(kesir.length() - 1) == '0') {
            kesir.setLength(kesir.length() - 1);
        }
        String govde = kesir.length() > 0 ? tamStr + "," + kesir : tamStr;
        return (negatif ? "−" : "") + govde;
    }

    static String kgYaz(double kg) {
        return sayiYaz(kg, 1, 0) + " kg";
    }

    static String yagYaz(double miktar, String yagBirimi) {
        if ("kg".equals(birimKodu(yagBirimi))) {
            return sayiYaz(miktar, 2, 0) + " kg";
        }
        return sayiYaz(miktar, 1, 0) + " lt";
    }

    static String ltYaz(double miktar) {
        return sayiYaz(miktar, 2, 0) + " lt";
    }

    static String tonYaz(double miktar) {
        return sayiYaz(miktar, 2, 0) + " ton";
    }

    static String randimanYaz(Double oran, String yagBirimi) {
        if (oran == null) {
            return "–";
        }
        String sayi = sayiYaz(oran, 2, 2);
        if (yagBirimi == null || yagBirimi.isEmpty()) {
            return sayi;
        }
        return sayi + " " + randimanBirimi(yagBirimi);
    }

    static String beklemeYaz(Integer dk) {
        if (dk == null) {
            return "–";
        }
        int n = dk;
        if (n < 60) {
            return n + " dk";
        }
        int saat = n / 60;
        int kalan = n % 60;
        return saat + " sa " + kalan + " dk";
    }

    static String tutarYaz(long kurus) {
        boolean negatif = kurus < 0L;
        long mutlak = Math.abs(kurus);
        String tam = binlik(String.valueOf(mutlak / 100L));
        long artik = mutlak % 100L;
        String govde = artik == 0L
                ? tam
                : tam + "," + (artik < 10L ? "0" + artik : String.valueOf(artik));
        return (negatif ? "−" : "") + govde;
    }

    static String tlYaz(long kurus) {
        return tutarYaz(kurus) + " TL";
    }

    static String isaretliTlYaz(long kurus) {
        if (kurus == 0L) {
            return "0 TL";
        }
        if (kurus > 0L) {
            return "+" + tlYaz(kurus);
        }
        return "−" + tlYaz(-kurus);
    }

    static String tarihKisaYaz(String gun) {
        if (gun == null || gun.length() < 10) {
            return gun == null ? "" : gun;
        }
        return gun.substring(8, 10) + "." + gun.substring(5, 7);
    }

    static String tarihTamYaz(String gun) {
        if (gun == null || gun.length() < 10) {
            return gun == null ? "" : gun;
        }
        return gun.substring(8, 10) + "." + gun.substring(5, 7) + "." + gun.substring(0, 4);
    }

    // ------------------------------------------------------------------ JSON yardımcıları

    private static JSONObject nesneOku(String json) {
        if (json == null || json.isEmpty()) {
            return null;
        }
        try {
            return new JSONObject(json);
        } catch (Exception e) {
            return null;
        }
    }

    private static JSONArray diziOku(String json, String alan) {
        JSONObject o = nesneOku(json);
        return o == null ? null : o.optJSONArray(alan);
    }

    private static boolean dogruMu(Object o) {
        if (o instanceof Boolean) {
            return (Boolean) o;
        }
        if (o instanceof Number) {
            return ((Number) o).intValue() == 1;
        }
        return "1".equals(String.valueOf(o)) || "true".equals(String.valueOf(o));
    }

    private static double sayiYedek(JSONObject o, String alan) {
        Double d = opsiyonelSayi(o, alan);
        return d == null ? 0.0 : d;
    }

    private static Double opsiyonelSayi(JSONObject o, String alan) {
        if (o == null || !o.has(alan) || o.isNull(alan)) {
            return null;
        }
        double d = o.optDouble(alan);
        return Double.isNaN(d) || Double.isInfinite(d) ? null : d;
    }

    private static Integer opsiyonelTamSayi(JSONObject o, String alan) {
        Double d = opsiyonelSayi(o, alan);
        return d == null ? null : (int) Math.round(d);
    }

    private static Long opsiyonelLong(JSONObject o, String alan) {
        if (o == null || !o.has(alan) || o.isNull(alan)) {
            return null;
        }
        Object ham = o.opt(alan);
        if (ham == null || ham == JSONObject.NULL) {
            return null;
        }
        String metin = String.valueOf(ham).trim();
        if (metin.isEmpty()) {
            return null;
        }
        try {
            return Long.parseLong(metin);
        } catch (NumberFormatException e) {
            Double d = opsiyonelSayi(o, alan);
            return d == null ? null : Math.round(d);
        }
    }

    private static Long tamKurus(Object ham) {
        if (ham == null || ham == JSONObject.NULL) {
            return null;
        }
        if (ham instanceof Integer || ham instanceof Long || ham instanceof Short || ham instanceof Byte) {
            long v = ((Number) ham).longValue();
            return Math.abs((double) v) <= MAX_SAFE_INT ? v : null;
        }
        if (ham instanceof BigDecimal) {
            BigDecimal bd = (BigDecimal) ham;
            try {
                long v = bd.longValueExact();
                return Math.abs((double) v) <= MAX_SAFE_INT ? v : null;
            } catch (ArithmeticException e) {
                return null;
            }
        }
        if (ham instanceof Number) {
            double d = ((Number) ham).doubleValue();
            if (!Double.isFinite(d) || Math.floor(d) != d || Math.abs(d) > MAX_SAFE_INT) {
                return null;
            }
            return (long) d;
        }
        return null;
    }
}
