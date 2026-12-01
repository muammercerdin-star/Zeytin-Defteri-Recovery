package com.zeytindefteri.app;

import org.json.JSONObject;

/**
 * Yağhane sırasının bir çiftçiye ait tek satırının durumu (sunucudan /api/sira/&lt;token&gt;).
 *
 * Saf model: ağ ve Android yok, host'ta test edilir. Kişisel veri taşımaz — yalnız bu çiftçinin kendi
 * sırası gelir (isim ve başka müşteri bilgisi sunucudan hiç gönderilmez). Eşik (haber) mantığı, web
 * tarafındaki tetikleme ile birebir aynıdır: aynı anda iki yerde farklı davranmasın.
 */
public final class SiraDurumu {

    public static final int ADIM_TESLIM = 0;
    public static final int ADIM_SIRADA = 1;
    public static final int ADIM_ISLENIYOR = 2;
    public static final int ADIM_BITTI = 3;
    public static final int ADIM_IPTAL = -1;

    public static final int HABER_YOK = 0;
    public static final int HABER_YAKLASTI = 1;
    public static final int HABER_SIRA_SENDE = 2;

    public final String fabrika;
    public final String kod;
    public final int siraNo;
    public final String durum;
    public final int onunde;
    public final int kasa;
    public final double kg;
    public final String gelis;
    public final String tahmini;
    public final String biter;
    public final Double yagKg;
    public final String guncel;
    /** Zeytinin geldiği kap: "kasa", "cuval" ya da "dokme" (eski sunucu göndermez: kasa). */
    public final String kap;
    /** Fabrika sırayı duraklattıysa (arıza/mola) başladığı saat, örn. "11:10"; değilse boş. */
    public final String duraklama;

    private SiraDurumu(String fabrika, String kod, int siraNo, String durum, int onunde, int kasa, double kg,
                       String gelis, String tahmini, String biter, Double yagKg, String guncel, String duraklama,
                       String kap) {
        this.fabrika = fabrika;
        this.kod = kod;
        this.siraNo = siraNo;
        this.durum = durum;
        this.onunde = onunde;
        this.kasa = kasa;
        this.kg = kg;
        this.gelis = gelis;
        this.tahmini = tahmini;
        this.biter = biter;
        this.yagKg = yagKg;
        this.guncel = guncel;
        this.duraklama = duraklama;
        this.kap = kap;
    }

    public static SiraDurumu coz(String json) {
        try {
            return coz(new JSONObject(json));
        } catch (Exception e) {
            // Android'de JSONObject(String) checked JSONException atar; bozuk veri gelirse çağıran (SiraBulut) yutar.
            throw new IllegalArgumentException("Geçersiz sıra verisi");
        }
    }

    public static SiraDurumu coz(JSONObject o) {
        String durum = o.optString("durum", "sirada");
        Double yag = null;
        if (o.has("yag_kg") && !o.isNull("yag_kg")) {
            yag = o.optDouble("yag_kg", 0);
        }
        return new SiraDurumu(
                o.optString("fabrika", ""),
                o.optString("kod", ""),
                o.optInt("sira_no", 0),
                durum,
                o.optInt("onunde", 0),
                o.optInt("kasa", 0),
                o.optDouble("kg", 0),
                o.optString("gelis", ""),
                metin(o, "tahmini"),
                metin(o, "biter"),
                yag,
                o.optString("guncel", ""),
                metin(o, "duraklama"),
                kapOku(o));
    }

    private static String kapOku(JSONObject o) {
        String k = metin(o, "kap");
        if (k.equals("cuval") || k.equals("dokme")) {
            return k;
        }
        return "kasa";
    }

    private static String metin(JSONObject o, String alan) {
        if (!o.has(alan) || o.isNull(alan)) {
            return "";
        }
        return o.optString(alan, "");
    }

    /** Dört adımlı çubukta şu anki adım: sirada=1, isleniyor=2, bitti=3, iptal=-1. */
    public int adim() {
        if (durum.equals("isleniyor")) {
            return ADIM_ISLENIYOR;
        }
        if (durum.equals("bitti")) {
            return ADIM_BITTI;
        }
        if (durum.equals("iptal")) {
            return ADIM_IPTAL;
        }
        return ADIM_SIRADA;
    }

    /** Sıra hâlâ sürüyor mu (kart ve yoklama bununla açık kalır). */
    public boolean aktif() {
        return durum.equals("sirada") || durum.equals("isleniyor");
    }

    /** Bitti ya da iptal (yoklama durur, kart kapanabilir). */
    public boolean tamam() {
        return durum.equals("bitti") || durum.equals("iptal");
    }

    /** Ekranda gösterilecek tahmin değeri: sırada tahmini, işleniyorsa bitiş; yoksa boş. */
    /** Tartım: "1.500 kg · 70 kasa" (kg yoksa ""; kasa 0 ise yalnız kg). Fabrikanın girdiği kantar bilgisi. */
    public String tartimMetni() {
        if (kg <= 0) {
            return "";
        }
        String s = binlik(Math.round(kg)) + " kg";
        if (kap.equals("dokme")) {
            return s + " · dökme";
        }
        if (kasa > 0) {
            String birim = kap.equals("cuval") ? " çuval" : " kasa";
            s = s + " · " + kasa + birim;
        }
        return s;
    }

    /** 1500 → "1.500" (Türkçe binlik ayraç; cihaz diline bakmaz). */
    static String binlik(long n) {
        String r = String.valueOf(Math.abs(n));
        StringBuilder b = new StringBuilder();
        int say = 0;
        for (int i = r.length() - 1; i >= 0; i--) {
            b.append(r.charAt(i));
            say++;
            if (say % 3 == 0 && i > 0) {
                b.append('.');
            }
        }
        if (n < 0) {
            b.append('-');
        }
        return b.reverse().toString();
    }

    public String gosterilenTahmin() {
        if (durum.equals("sirada")) {
            return tahmini;
        }
        if (durum.equals("isleniyor")) {
            return biter;
        }
        return "";
    }

    /** "Önünde N kişi" / önünde kimse yoksa "Sıradaki sensin.". */
    public String onundeMetni() {
        if (!durum.equals("sirada")) {
            return "";
        }
        if (onunde == 0) {
            return "Sıradaki sensin.";
        }
        return "Önünde " + onunde + " kişi";
    }

    /**
     * Bu an için haber eşiği (web tetiklemesiyle aynı): 2 = sıra sende (başladı ya da önünde 0),
     * 1 = yaklaştı (sırada ve önünde &le; esik), 0 = yok. esik örn. 3.
     */
    public int haberEsigi(int esik) {
        if (durum.equals("isleniyor")) {
            return HABER_SIRA_SENDE;
        }
        if (!durum.equals("sirada")) {
            return HABER_YOK;
        }
        if (onunde == 0) {
            return HABER_SIRA_SENDE;
        }
        if (onunde <= esik) {
            return HABER_YAKLASTI;
        }
        return HABER_YOK;
    }

    /** Fabrikada kısa ara (arıza/mola) ve sıra hâlâ sürüyor mu: o sırada saat verilmez. */
    public boolean durakli() {
        return aktif() && !duraklama.isEmpty();
    }

    /** Kısa ara metni; ara yoksa boş. */
    public String duraklamaMetni() {
        if (!durakli()) {
            return "";
        }
        return "Makineler " + duraklama + " itibarıyla kısa bir süre durdu. Saat, ara bitince güncellenir.";
    }

    /** Sıkım bitti ama operatör yağı henüz yazmadı. */
    public boolean yagBekleniyor() {
        return durum.equals("bitti") && yagKg == null;
    }

    /**
     * Çıkan yağ LİTRE (yağhane yağı litreyle teslim eder; sunucu alanı tarihî olarak "yag_kg", sayı litredir).
     * Örn. "150 litre" / "92,5 litre"; bitmemiş ya da yağ yazılmamışsa boş.
     */
    public String yagMetni() {
        if (!durum.equals("bitti") || yagKg == null || yagKg <= 0) {
            return "";
        }
        return ondalik(yagKg) + " litre";
    }

    /** Dar yer için kısa: "150 lt" (ana ekran kartının büyük yazısı). */
    public String yagKisaMetni() {
        if (!durum.equals("bitti") || yagKg == null || yagKg <= 0) {
            return "";
        }
        return ondalik(yagKg) + " lt";
    }

    /**
     * Randıman, yağhanenin dediği gibi: "5,3 kg zeytine 1 litre yağ". Zeytin kilo, yağ litre olduğu için
     * yüzde yazılmaz (kilo/litre yüzdesi yanıltır). Zeytin kilosu ya da yağ yoksa boş.
     */
    public String randimanMetni() {
        if (!durum.equals("bitti") || yagKg == null || yagKg <= 0 || kg <= 0) {
            return "";
        }
        return ondalik(kg / yagKg) + " kg zeytine 1 litre yağ";
    }

    /** Bir ondalık, Türkçe virgül ve binlik nokta; ",0" yazılmaz: 92 → "92", 92.46 → "92,5", 1040 → "1.040". */
    static String ondalik(double v) {
        long onda = Math.round(v * 10.0);
        long tam = onda / 10;
        long kesir = Math.abs(onda % 10);
        String s = binlik(tam);
        if (kesir == 0) {
            return s;
        }
        return s + "," + kesir;
    }

    /** Randıman (% — 100 kg zeytinden çıkan yağ): bitti ve yağ yazılmışsa; yoksa null. Deftere yazmak için. */
    public Double randiman() {
        if (yagKg == null || kg <= 0) {
            return null;
        }
        return yagKg / kg * 100.0;
    }
}
