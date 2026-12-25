package com.zeytindefteri.app;

import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * GET /api/yaghane/kokpit cevabının değişmez modeli (saf Java + org.json; host'ta test edilir).
 * Eksik ya da null alanlara dayanıklıdır; bilinmeyen alanlar yok sayılır. İsimler şifreli kalır
 * (adSifreli); çözme yalnız ekranda, bellekte yapılır ve diske yazılmaz.
 */
final class KokpitModel {

    static final String SIRADA = "sirada";
    static final String ISLENIYOR = "isleniyor";
    static final String BITTI = "bitti";
    static final String IPTAL = "iptal";
    static final String YOK = "—";

    private static final TimeZone TR_SAAT = TimeZone.getTimeZone("Europe/Istanbul");

    /** Bir sıra satırı (sunucunun beyaz listesindeki alanlar). Sayılar yoksa null. */
    static final class Satir {
        final long id;
        final Integer siraNo;
        final String kod;
        final String durum;
        final String kap;
        final Double kasa;
        final double kg;
        final String tahmini;
        final Double yagKg;
        final Double asit;
        final Double hakYag;
        final Double ucretKg;
        final boolean teslim;
        final String adSifreli;
        final KantarModel.Satir kantar;

        Satir(JSONObject s) {
            Double kimlik = sayi(s, "id");
            id = kimlik == null ? 0 : kimlik.longValue();
            Double no = sayi(s, "sira_no");
            siraNo = no == null ? null : no.intValue();
            kod = metin(s, "kod");
            String d = metin(s, "durum");
            durum = d == null ? "" : d;
            String k = metin(s, "kap");
            kap = k == null ? "kasa" : k;
            kasa = sayi(s, "kasa");
            Double kilo = sayi(s, "kg");
            kg = kilo == null ? 0 : kilo;
            tahmini = metin(s, "tahmini");
            yagKg = sayi(s, "yag_kg");
            asit = sayi(s, "asit");
            hakYag = sayi(s, "hak_yag");
            ucretKg = sayi(s, "ucret_kg");
            teslim = dogru(s, "teslim");
            adSifreli = metin(s, "ad_sifreli");
            kantar = KantarModel.oku(s);
        }

        /** Satırın randımanı (kg ÷ yağ); yağ yoksa null. */
        Double randiman() {
            if (yagKg == null || yagKg <= 0) {
                return null;
            }
            return kg / yagKg;
        }
    }

    final String fabrikaAd;
    final String kisaAd;
    final String gun;
    final String saat;
    final long simdi;
    final String yagBirimi;
    final String anahtarIzi;
    final Long duraklama;
    final double islenenKg;
    final double cikanYag;
    final Double randiman;
    final int siradaSayi;
    final double siradaKg;
    final int isleniyorSayi;
    final int bittiSayi;
    final Integer teslimBekleyenSayi;
    final String biter;
    final double hakYagToplam;
    final double beklenenUcretToplam;
    final int okunmamis;
    final long sonOlayId;
    /** Ofiste tahsilat / cari açık mı (ayar.kasa_acik; T3b). Alan yoksa kapalı: Cari sekmesi bilgi kartında kalır. */
    final boolean kasaAcik;
    /** Kantar entegrasyonu açık mı (ayar.kantar_acik; T8). Alan yoksa kapalı. */
    final boolean kantarAcik;
    /** Kasa ve yağhane gün başlangıcı ("05:00"); eksikse "05:00". */
    final String gunBaslangic;
    /** Hat durma eşiği (dakika); null = hat uyarısı kapalı (Faz 3). */
    final Integer hatEsikDk;
    /** Bu patron hesabının kayıtlı bildirim cihazı var mı; sunucu eskiyse (alan yoksa) null. */
    final Boolean cihazKayitli;
    /** En son kaydedilen cihazın gece ayarı (0/1); yoksa null. */
    final Integer bildirimGece;
    final List<Satir> sira;

    private KokpitModel(JSONObject o) {
        JSONObject y = nesne(o, "yaghane");
        JSONObject a = nesne(o, "ayar");
        JSONObject oz = nesne(o, "ozet");
        JSONObject ol = nesne(o, "olay");
        fabrikaAd = bosIseYok(metin(y, "ad"), "");
        kisaAd = metin(y, "kisa_ad");
        gun = bosIseYok(metin(o, "gun"), "");
        saat = bosIseYok(metin(o, "saat"), "");
        simdi = uzun(o, "simdi", 0);
        yagBirimi = "kg".equals(metin(a, "yag_birimi")) ? "kg" : "litre";
        String iz = metin(a, "anahtar_izi");
        anahtarIzi = iz == null || iz.isEmpty() ? null : iz;
        Double dur = sayi(a, "duraklama");
        duraklama = dur == null || dur <= 0 ? null : dur.longValue();
        islenenKg = sifirIse(sayi(oz, "islenen_kg"));
        cikanYag = sifirIse(sayi(oz, "cikan_yag"));
        randiman = sayi(oz, "randiman");
        siradaSayi = (int) sifirIse(sayi(oz, "sirada_sayi"));
        siradaKg = sifirIse(sayi(oz, "sirada_kg"));
        isleniyorSayi = (int) sifirIse(sayi(oz, "isleniyor_sayi"));
        bittiSayi = (int) sifirIse(sayi(oz, "bitti_sayi"));
        Double teslim = sayi(oz, "teslim_bekleyen_sayi");
        teslimBekleyenSayi = teslim == null ? null : teslim.intValue();
        biter = metin(oz, "biter");
        hakYagToplam = sifirIse(sayi(oz, "hak_yag_toplam"));
        beklenenUcretToplam = sifirIse(sayi(oz, "beklenen_ucret_toplam"));
        okunmamis = (int) uzun(ol, "okunmamis", 0);
        sonOlayId = uzun(ol, "son_id", 0);
        kasaAcik = dogru(a, "kasa_acik");
        kantarAcik = dogru(a, "kantar_acik");
        gunBaslangic = gunBaslangicOku(a);
        Double esik = sayi(a, "hat_esik_dk");
        hatEsikDk = esik == null ? null : esik.intValue();
        JSONObject bil = nesne(o, "bildirim");
        cihazKayitli = bil == null || !bil.has("cihaz_kayitli") ? null : dogru(bil, "cihaz_kayitli");
        Double gece = sayi(bil, "gece");
        bildirimGece = gece == null ? null : gece.intValue();
        List<Satir> l = new ArrayList<>();
        JSONArray dizi = o.optJSONArray("sira");
        if (dizi != null) {
            for (int i = 0; i < dizi.length(); i++) {
                JSONObject s = dizi.optJSONObject(i);
                if (s != null) {
                    l.add(new Satir(s));
                }
            }
        }
        sira = Collections.unmodifiableList(l);
    }

    /** Ham JSON'u okur; JSON nesnesi değilse null. */
    static KokpitModel oku(String json) {
        if (json == null) {
            return null;
        }
        try {
            return new KokpitModel(new JSONObject(json));
        } catch (Exception e) {
            return null;
        }
    }

    /** Şu an işlenen satır (ilk "isleniyor"); yoksa null. */
    Satir isleniyor() {
        for (Satir s : sira) {
            if (ISLENIYOR.equals(s.durum)) {
                return s;
            }
        }
        return null;
    }

    boolean duraklatildi() {
        return duraklama != null;
    }

    // ------------------------------------------------------------------ görünen metinler

    /** "Kod 2119" ya da çözülmüş ad. Anahtar yoksa / çözülemezse kod gösterilir. */
    String gorunenAd(Satir s, byte[] adAnahtari) {
        if (adAnahtari != null && s.adSifreli != null) {
            String ad = FabrikaAnahtari.adCoz(adAnahtari, kisaAd, s.adSifreli);
            if (ad != null && !ad.isEmpty()) {
                return ad;
            }
        }
        if (s.kod == null || s.kod.isEmpty()) {
            return s.siraNo == null ? "Kodsuz" : "Sıra " + s.siraNo;
        }
        return "Kod " + s.kod;
    }

    /** Bugün kartı: "1.100 kg · 220 lt · 5,0 kg/lt". */
    String bugunMetni() {
        return kg(islenenKg) + " · " + yag(cikanYag, yagBirimi) + " · " + randimanMetni(randiman, yagBirimi);
    }

    /** Sırada kartı: "4 kişi · 1.250 kg". */
    String siradaMetni() {
        return siradaSayi + " kişi · " + kg(siradaKg);
    }

    /** "Tahmini bitiş 17:30" / "yarın 07:30" olduğu gibi; yoksa "—". */
    String biterMetni() {
        if (duraklatildi()) {
            return "Duraklatıldı";
        }
        return biter == null || biter.isEmpty() ? YOK : biter;
    }

    /** "Sıra duraklatıldı (14:05'ten beri)"; duraklama yoksa null. */
    String duraklamaMetni() {
        if (duraklama == null) {
            return null;
        }
        String hhmm = saat(duraklama);
        return "Sıra duraklatıldı (" + hhmm + "'" + saatEki(hhmm) + " beri)";
    }

    String teslimMetni() {
        return teslimBekleyenSayi == null ? YOK : teslimBekleyenSayi + " kişi";
    }

    // ------------------------------------------------------------------ biçimleyiciler (tr-TR)

    /** "1.250 kg", "12,5 kg". */
    static String kg(double v) {
        return sayiYaz(v, 0, 1) + " kg";
    }

    /** Yağ birimiyle: "85,5 lt" ya da "85,5 kg". */
    static String yag(double v, String birim) {
        String b = "kg".equals(birim) ? "kg" : "lt";
        return sayiYaz(v, 0, 1) + " " + b;
    }

    /** "5,0 kg/lt" (bir ondalık); yoksa "—". */
    static String randimanMetni(Double r, String birim) {
        if (r == null || r.isNaN() || r.isInfinite() || r <= 0) {
            return YOK;
        }
        String b = "kg".equals(birim) ? "kg/kg" : "kg/lt";
        return sayiYaz(r, 1, 1) + " " + b;
    }

    /** "3.100 TL", kuruş varsa "3.100,50 TL". */
    static String tl(double v) {
        double kurus = Math.abs(v - Math.rint(v));
        int ondalik = kurus < 0.005 ? 0 : 2;
        return sayiYaz(v, ondalik, ondalik) + " TL";
    }

    /** tr-TR: binlik ayırıcı nokta, ondalık virgül (cihaz diline bağlı değil). */
    static String sayiYaz(double v, int enAz, int enCok) {
        DecimalFormatSymbols s = new DecimalFormatSymbols(Locale.ROOT);
        s.setGroupingSeparator('.');
        s.setDecimalSeparator(',');
        s.setMinusSign('-');
        DecimalFormat f = new DecimalFormat("#,##0", s);
        f.setMinimumFractionDigits(enAz);
        f.setMaximumFractionDigits(enCok);
        f.setRoundingMode(java.math.RoundingMode.HALF_UP);
        String out = f.format(java.math.BigDecimal.valueOf(v));
        return PatronBicim.sifirIsaretiTemizle(out);
    }

    /** Türkiye saatiyle "HH:mm". */
    static String saat(long ms) {
        SimpleDateFormat f = new SimpleDateFormat("HH:mm", Locale.ROOT);
        f.setTimeZone(TR_SAAT);
        return f.format(new Date(ms));
    }

    /** Türkiye saatiyle "yyyy-MM-dd". */
    static String tarih(long ms) {
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT);
        f.setTimeZone(TR_SAAT);
        return f.format(new Date(ms));
    }

    /** Durum etiketi. */
    static String durumEtiketi(String durum) {
        if (SIRADA.equals(durum)) {
            return "Sırada";
        }
        if (ISLENIYOR.equals(durum)) {
            return "İşleniyor";
        }
        if (BITTI.equals(durum)) {
            return "Bitti";
        }
        if (IPTAL.equals(durum)) {
            return "İptal";
        }
        return durum == null || durum.isEmpty() ? YOK : durum;
    }

    /**
     * "14:05" okunuşunun ayrılma (-den) eki: dakika sıfırsa saate, değilse dakikaya bakılır.
     * "14:05'ten", "14:00'ten", "14:30'dan", "09:20'den".
     */
    static String saatEki(String hhmm) {
        int saatDeger;
        int dakika;
        try {
            saatDeger = Integer.parseInt(hhmm.substring(0, 2));
            dakika = Integer.parseInt(hhmm.substring(3, 5));
        } catch (Exception e) {
            return "den";
        }
        int okunan = dakika == 0 ? saatDeger : dakika;
        return ayrilmaEki(okunan);
    }

    /** 0–59 arası sayının okunuşuna göre -den/-dan/-ten/-tan eki. */
    static String ayrilmaEki(int n) {
        if (n == 0) {
            return "dan";
        }
        int birler = n % 10;
        if (birler != 0) {
            String[] ek = {"", "den", "den", "ten", "ten", "ten", "dan", "den", "den", "dan"};
            return ek[birler];
        }
        int onlar = n / 10;
        String[] ek = {"dan", "dan", "den", "dan", "tan", "den"};
        return ek[Math.min(onlar, 5)];
    }

    // ------------------------------------------------------------------ JSON yardımcıları

    static JSONObject nesne(JSONObject o, String ad) {
        if (o == null) {
            return null;
        }
        return o.optJSONObject(ad);
    }

    /** Sayı alanı; yoksa, null ise ya da sayı değilse null. */
    static Double sayi(JSONObject o, String ad) {
        if (o == null || !o.has(ad) || o.isNull(ad)) {
            return null;
        }
        Object v = o.opt(ad);
        if (v instanceof Number) {
            double d = ((Number) v).doubleValue();
            return Double.isNaN(d) || Double.isInfinite(d) ? null : d;
        }
        return null;
    }

    /** Metin alanı; yoksa ya da null ise null. Sayı gelirse metne çevrilir. */
    static String metin(JSONObject o, String ad) {
        if (o == null || !o.has(ad) || o.isNull(ad)) {
            return null;
        }
        Object v = o.opt(ad);
        if (v instanceof String) {
            return (String) v;
        }
        if (v instanceof Number) {
            double d = ((Number) v).doubleValue();
            if (d == Math.rint(d)) {
                return Long.toString((long) d);
            }
            return v.toString();
        }
        return null;
    }

    static long uzun(JSONObject o, String ad, long varsayilan) {
        Double d = sayi(o, ad);
        return d == null ? varsayilan : d.longValue();
    }

    static boolean dogru(JSONObject o, String ad) {
        if (o == null || !o.has(ad) || o.isNull(ad)) {
            return false;
        }
        Object v = o.opt(ad);
        if (v instanceof Boolean) {
            return (Boolean) v;
        }
        if (v instanceof Number) {
            return ((Number) v).doubleValue() != 0;
        }
        return false;
    }

    private static double sifirIse(Double d) {
        return d == null ? 0 : d;
    }

    private static String bosIseYok(String s, String varsayilan) {
        return s == null ? varsayilan : s;
    }

    private static String gunBaslangicOku(JSONObject a) {
        String s = metin(a, "gun_baslangic");
        if (s != null && s.matches("([01][0-9]|2[0-3]):[0-5][0-9]")) {
            return s;
        }
        Double d = sayi(a, "gun_baslangic");
        if (d != null && d >= 0 && d <= 23 && d == Math.rint(d)) {
            int saat = d.intValue();
            return (saat < 10 ? "0" : "") + saat + ":00";
        }
        return "05:00";
    }
}
