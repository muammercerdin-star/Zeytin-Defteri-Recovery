package com.zeytindefteri.app;

import java.math.BigDecimal;
import java.text.Collator;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Calendar;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TimeZone;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Patron telefonunda cari hesaplar (T3b, salt okunur; saf Java + org.json, android.* yok).
 * Girdi: GET /api/yaghane/uretici ve /api/yaghane/cari cevaplarının ham JSON'u + veri anahtarı + kısa ad.
 * Her satır bellekte çözülür (FabrikaAnahtari.kayitCoz); çözülmüş ad, tutar ve not DİSKE YAZILMAZ, log'a gitmez.
 *
 * Bakiye ve ekstre web/sira/yaghane/js/cari.js ile BİREBİR aynıdır (tests/patron_app/cari.mjs ortak veriyle sınar):
 * - satır = çözülen içerik + düz alanlar (id, uretici_id, sira_id, zaman, ters_id, silindi, op_id, kullanici_adi);
 *   düz alanlar içeriği ezer (kasa.js hareketCoz: {...n, ...meta}).
 * - etki: silindi ya da çözülemeyen 0; yon "A" eksi, başka her şey artı (kuruş, Math.round).
 * - geçerli satırlar: silindi hariç, zamana sonra kimliğe göre.
 * - borçlular: yalnız bakiye > 0, büyükten küçüğe (eşitte Türkçe ada göre).
 * Para her yerde long KURUŞ; double yalnız kg, litre ve randımanda.
 */
final class CariModel {

    static final String SIKIM = "SIKIM";
    static final String TENEKE = "TENEKE";
    static final String TAHSILAT = "TAHSILAT";
    static final String ODEME = "ODEME";
    static final String DUZELTME = "DUZELTME";
    static final String BILINMIYOR = "Bilinmiyor";
    static final String ROZET_ODENMEDI = "Ödenmedi";
    static final String ROZET_ODENDI_YAG_BEKLIYOR = "Ödendi · yağ bekliyor";
    static final String ROZET_VERESIYE = "Veresiye";
    static final String ROZET_TESLIM = "Teslim edildi";
    static final String ROZET_PARASIZ = "Parası yazılmadı";
    /** Ödeme şekilleri, cari.js ODEME_SEKILLERI sırasıyla. */
    static final String[] SEKILLER = {"nakit", "kart", "havale"};

    private static final long SAAT_MS = 3600_000L;
    private static final TimeZone UTC = TimeZone.getTimeZone("UTC");
    private static final TimeZone TR_SAAT = TimeZone.getTimeZone("Europe/Istanbul");
    private static final Locale TR = new Locale("tr", "TR");
    /**
     * JS'teki /\s+/ ile aynı boşluk kümesi. Unicode karakter sınıfı bayrağı Android'in regex motorunda DESTEKLENMEZ:
     * sınıf yüklenirken hata verip uygulamayı kapatıyordu. Bu yüzden Unicode boşlukları tek tek yazıldı.
     */
    private static final Pattern BOSLUK = Pattern.compile(
            "[\\t\\n\\x0B\\f\\r \\u00A0\\u1680\\u2000-\\u200A\\u2028\\u2029\\u202F\\u205F\\u3000\\uFEFF]+");

    // ================================================================== satırlar

    /** Çözülmüş üretici. Çözülemezse ad "(okunamadı)", köy ve not boş. */
    static final class Uretici {
        final long id;
        final String opId;
        final long olusturma;
        final String ad;
        final String koy;
        final String not;
        final boolean cozulemedi;

        Uretici(long id, String opId, long olusturma, String ad, String koy, String not, boolean cozulemedi) {
            this.id = id;
            this.opId = opId;
            this.olusturma = olusturma;
            this.ad = ad;
            this.koy = koy;
            this.not = not;
            this.cozulemedi = cozulemedi;
        }

        /** YD2: şifreli nesnedeki onaylı telefon ("905…"); yoksa null. Ekrana yalnız UreticiTelefon.maskele ile. */
        String tel;

        Uretici(long id, String opId, long olusturma, String ad, String koy, String not, boolean cozulemedi, String tel) {
            this(id, opId, olusturma, ad, koy, not, cozulemedi);
            this.tel = tel;
        }
    }

    /** Çözülmüş cari hareketi (düz alanlar + şifreli içerik). Çözülemezse içerik alanları boş, cozulemedi true. */
    static final class Hareket {
        final long id;
        final long ureticiId;
        final Long siraId;
        final long zaman;
        final Long tersId;
        final boolean silindi;
        final String opId;
        final String kullaniciAdi;
        final boolean cozulemedi;
        final String tur;
        final long tutarKurus;
        final String yon;
        final String sekil;
        final String aciklama;
        final String sebep;
        final double hakLt;
        final double kg;
        final double yag;
        final String ucretSekli;
        final boolean kiloDuzeltme;
        final double kgFark;

        Hareket(JSONObject meta, JSONObject icerik) {
            id = uzun(meta, "id");
            ureticiId = uzun(meta, "uretici_id");
            siraId = kimlik(meta, "sira_id");
            zaman = uzun(meta, "zaman");
            tersId = kimlik(meta, "ters_id");
            silindi = dogruMu(meta.opt("silindi"));
            opId = metin(meta, "op_id");
            kullaniciAdi = metin(meta, "kullanici_adi");
            cozulemedi = icerik == null;
            JSONObject n = icerik == null ? new JSONObject() : icerik;
            tur = metin(n, "tur");
            tutarKurus = Math.round(jsSayi(n.opt("tutar_kurus")));
            yon = metin(n, "yon");
            sekil = metin(n, "sekil");
            aciklama = metin(n, "aciklama");
            sebep = metin(n, "sebep");
            hakLt = jsSayi(n.opt("hak_lt"));
            kg = jsSayi(n.opt("kg"));
            yag = jsSayi(n.opt("yag"));
            ucretSekli = metin(n, "ucret_sekli");
            kiloDuzeltme = dogruMu(n.opt("kilo_duzeltme"));
            kgFark = jsSayi(n.opt("kg_fark"));
        }

        boolean ters() {
            return tersId != null && tersId != 0;
        }
    }

    /** Ekstre satırı: borç / alacak (yoksa null), yürüyen bakiye, ters kayıt mı, düzeltildiyse düzeltmenin kimliği. */
    static final class EkstreSatiri {
        final Hareket h;
        final Long borc;
        final Long alacak;
        final long bakiye;
        final boolean ters;
        final Long duzeltildi;

        EkstreSatiri(Hareket h, Long borc, Long alacak, long bakiye, boolean ters, Long duzeltildi) {
            this.h = h;
            this.borc = borc;
            this.alacak = alacak;
            this.bakiye = bakiye;
            this.ters = ters;
            this.duzeltildi = duzeltildi;
        }

        /** Ekstrede italik ve işaretli gösterilir: ters kayıt ya da sonradan düzeltilmiş satır. */
        boolean isaretli() {
            return ters || duzeltildi != null;
        }
    }

    /** cari.js ureticiOzeti karşılığı. */
    static final class Ozet {
        long bakiye;
        Long sonOdeme;
        int sikim;
        double kg;
        double yag;
        double hakYag;
        int yagsiz;
        Double randiman;
        int para;
        int yagIle;
        int karisik;
        int sezon;
        int eksik;
    }

    /** Patron listesindeki satır: üretici, bakiyesi (kuruş, işaretli), özeti ve okunamayan satır sayısı. */
    static final class Satir {
        final Uretici uretici;
        final long bakiye;
        final Ozet ozet;
        final int okunamayan;

        Satir(Uretici uretici, long bakiye, Ozet ozet) {
            this(uretici, bakiye, ozet, ozet == null ? 0 : ozet.eksik);
        }

        Satir(Uretici uretici, long bakiye, Ozet ozet, int okunamayan) {
            this.uretici = uretici;
            this.bakiye = bakiye;
            this.ozet = ozet;
            this.okunamayan = Math.max(0, okunamayan);
        }

        /** Okunamayan geçerli cari satırı varsa borç kesin değildir ("Bilinmiyor"). */
        boolean bakiyeBilinmiyor() {
            return okunamayan > 0;
        }
    }

    /** Defter rozeti türleri. */
    enum Durum {
        ODENDI,
        BORCTA,
        YAG_ILE,
        KARISIK,
        KAYIT_YOK,
        OKUNAMADI
    }

    /** Bir sıranın ödeme durumu. borcKurus: sıranın kalan veresiyesi; hakLt: yağla ödenen litre; sekiller: tahsilat şekilleri. */
    static final class Rozet {
        final Durum durum;
        final long borcKurus;
        final double hakLt;
        final List<String> sekiller;

        Rozet(Durum durum, long borcKurus, double hakLt, List<String> sekiller) {
            this.durum = durum;
            this.borcKurus = borcKurus;
            this.hakLt = hakLt;
            this.sekiller = Collections.unmodifiableList(sekiller);
        }

        /** "Ödendi · nakit", "Borçta · 2.350 TL", "Yağ ile · 10 lt", "Karışık · 5 lt yağ + 2.000 TL borç", "Cari kaydı yok". */
        String metin() {
            if (durum == Durum.ODENDI) {
                return sekiller.isEmpty() ? "Ödendi" : "Ödendi · " + birlestir(sekiller);
            }
            if (durum == Durum.BORCTA) {
                return "Borçta · " + tlYaz(borcKurus);
            }
            if (durum == Durum.YAG_ILE) {
                return "Yağ ile · " + ltYaz(hakLt);
            }
            if (durum == Durum.KARISIK) {
                String yagParca = ltYaz(hakLt) + " yağ";
                if (borcKurus > 0) {
                    return "Karışık · " + yagParca + " + " + tlYaz(borcKurus) + " borç";
                }
                return "Karışık · " + yagParca + " + " + birlestir(sekiller);
            }
            if (durum == Durum.OKUNAMADI) {
                return "Okunamadı";
            }
            return "Cari kaydı yok";
        }
    }

    /** "nakit + kart" (String.join API 26 ister; minSdk 24). */
    static String birlestir(List<String> parcalar) {
        StringBuilder b = new StringBuilder();
        for (String p : parcalar) {
            if (b.length() > 0) {
                b.append(" + ");
            }
            b.append(p);
        }
        return b.toString();
    }

    // ================================================================== model

    final List<Uretici> ureticiler;
    final List<Hareket> hareketler;
    /** Çözülemeyen üretici + hareket satırı sayısı (anahtar eski / yanlışsa > 0; ekranda uyarı). */
    final int cozulemeyen;

    CariModel(List<Uretici> ureticiler, List<Hareket> hareketler) {
        this.ureticiler = Collections.unmodifiableList(new ArrayList<>(ureticiler));
        this.hareketler = Collections.unmodifiableList(new ArrayList<>(hareketler));
        int n = 0;
        for (Uretici u : ureticiler) {
            if (u.cozulemedi) {
                n++;
            }
        }
        for (Hareket h : hareketler) {
            if (h.cozulemedi) {
                n++;
            }
        }
        cozulemeyen = n;
    }

    /**
     * Ham cevaplardan model kurar. ureticiJson: {ureticiler:[{id, veri_sifreli, olusturma, op_id}]};
     * cariJson: {hareketler:[…]} (sayfaları birleştirilmiş). Anahtar null ise hiçbir satır çözülmez.
     * JSON bozuksa null.
     */
    static CariModel kur(String ureticiJson, String cariJson, byte[] veriAnahtari, String kisaAd) {
        try {
            JSONArray ud = new JSONObject(ureticiJson).optJSONArray("ureticiler");
            JSONArray hd = new JSONObject(cariJson).optJSONArray("hareketler");
            List<Uretici> ul = new ArrayList<>();
            if (ud != null) {
                for (int i = 0; i < ud.length(); i++) {
                    JSONObject r = ud.optJSONObject(i);
                    if (r != null) {
                        ul.add(ureticiCoz(r, veriAnahtari, kisaAd));
                    }
                }
            }
            List<Hareket> hl = new ArrayList<>();
            if (hd != null) {
                for (int i = 0; i < hd.length(); i++) {
                    JSONObject r = hd.optJSONObject(i);
                    if (r != null) {
                        hl.add(hareketCoz(r, veriAnahtari, kisaAd));
                    }
                }
            }
            return new CariModel(ul, hl);
        } catch (Exception e) {
            return null;
        }
    }

    private static Uretici ureticiCoz(JSONObject r, byte[] anahtar, String kisaAd) {
        long id = uzun(r, "id");
        String op = metin(r, "op_id");
        long olusturma = uzun(r, "olusturma");
        JSONObject n = FabrikaAnahtari.kayitCoz(anahtar, kisaAd, "uretici", op, metin(r, "veri_sifreli"));
        if (n == null) {
            return new Uretici(id, op, olusturma, "(okunamadı)", "", "", true);
        }
        return new Uretici(id, op, olusturma, jsMetin(n.opt("ad")), jsMetin(n.opt("koy")), jsMetin(n.opt("not")), false, UreticiTelefon.telOku(n));
    }

    private static Hareket hareketCoz(JSONObject r, byte[] anahtar, String kisaAd) {
        String op = metin(r, "op_id");
        JSONObject n = FabrikaAnahtari.kayitCoz(anahtar, kisaAd, "cari_hareket", op, metin(r, "veri_sifreli"));
        return new Hareket(r, n);
    }

    // ================================================================== cari.js karşılıkları

    /** etki(h): B artı, A eksi; silindi ya da çözülemeyen 0. */
    static long etki(Hareket h) {
        if (h == null || h.silindi || h.cozulemedi) {
            return 0;
        }
        return "A".equals(h.yon) ? -h.tutarKurus : h.tutarKurus;
    }

    /** gecerliHareketler: silindi hariç, zamana sonra kimliğe göre (kararlı). */
    static List<Hareket> gecerli(List<Hareket> liste) {
        List<Hareket> l = new ArrayList<>();
        for (Hareket h : liste) {
            if (h != null && !h.silindi) {
                l.add(h);
            }
        }
        Collections.sort(l, new Comparator<Hareket>() {
            @Override
            public int compare(Hareket a, Hareket b) {
                int z = Long.compare(a.zaman, b.zaman);
                if (z != 0) {
                    return z;
                }
                return Long.compare(a.id, b.id);
            }
        });
        return l;
    }

    /** bakiye(hareketler).kurus */
    static long bakiye(List<Hareket> liste) {
        long toplam = 0;
        for (Hareket h : gecerli(liste)) {
            if (h.cozulemedi) {
                continue;
            }
            toplam += etki(h);
        }
        return toplam;
    }

    /** bakiye(hareketler).eksik: çözülemeyen geçerli satır sayısı. */
    static int eksik(List<Hareket> liste) {
        int n = 0;
        for (Hareket h : gecerli(liste)) {
            if (h.cozulemedi) {
                n++;
            }
        }
        return n;
    }

    /** ureticininHareketleri */
    List<Hareket> ureticininHareketleri(long ureticiId) {
        List<Hareket> l = new ArrayList<>();
        for (Hareket h : hareketler) {
            if (h.ureticiId == ureticiId) {
                l.add(h);
            }
        }
        return l;
    }

    /** ekstre(hareketler) */
    static List<EkstreSatiri> ekstre(List<Hareket> liste) {
        List<Hareket> satirlar = gecerli(liste);
        Map<Long, Long> tersler = new HashMap<>();
        for (Hareket h : satirlar) {
            if (h.ters()) {
                tersler.put(h.tersId, h.id);
            }
        }
        List<EkstreSatiri> out = new ArrayList<>();
        long yuruyen = 0;
        for (Hareket h : satirlar) {
            yuruyen += etki(h);
            Long borc = null;
            Long alacak = null;
            if (!h.cozulemedi && h.tutarKurus != 0) {
                if ("B".equals(h.yon)) {
                    borc = h.tutarKurus;
                } else if ("A".equals(h.yon)) {
                    alacak = h.tutarKurus;
                }
            }
            Long duz = tersler.get(h.id);
            out.add(new EkstreSatiri(h, borc, alacak, yuruyen, h.ters(), duz));
        }
        return out;
    }

    /** islemMetni(h): açıklama (yoksa tür), düzeltmede "(sebep: …)"; çözülemeyen satırda uyarı. */
    static String islemMetni(Hareket h) {
        if (h == null || h.cozulemedi) {
            return "(okunamadı: fabrika anahtarı farklı)";
        }
        String m = h.aciklama == null || h.aciklama.isEmpty() ? h.tur : h.aciklama;
        if (m == null) {
            m = "undefined";
        }
        if ((h.ters() || h.kiloDuzeltme) && h.sebep != null && !h.sebep.isEmpty()) {
            m = m + " (sebep: " + h.sebep + ")";
        }
        return m;
    }

    /** bakiyeHaritasi(hareketler): üretici kimliği → bakiye (kuruş). */
    Map<Long, Long> bakiyeHaritasi() {
        Map<Long, Long> harita = new LinkedHashMap<>();
        for (Hareket h : gecerli(hareketler)) {
            Long once = harita.get(h.ureticiId);
            harita.put(h.ureticiId, (once == null ? 0 : once) + etki(h));
        }
        return harita;
    }

    /** YD32: cari.js okunamayanHaritasi — üretici kimliği → silinmemiş ama çözülemeyen satır sayısı. */
    static Map<Long, Integer> okunamayanHaritasi(List<Hareket> liste) {
        Map<Long, Integer> harita = new LinkedHashMap<>();
        for (Hareket h : gecerli(liste)) {
            if (h.cozulemedi) {
                Integer once = harita.get(h.ureticiId);
                harita.put(h.ureticiId, (once == null ? 0 : once) + 1);
            }
        }
        return harita;
    }

    /** Borcu kesin olmayan üreticiler (üretici kimliği → açılmayan satır sayısı). */
    Map<Long, Integer> okunamayanHaritasi() {
        return okunamayanHaritasi(hareketler);
    }

    /** Silinmemiş hareketler içinde çözülemeyen kayıt sayısı (cari.js bakiye(hareketler).eksik). */
    int okunamayanHareketSayisi() {
        return eksik(hareketler);
    }

    /** Açılmayan cari satırı olan üretici sayısı (cari.js okunamayanHaritasi(hareketler).size). */
    int okunamayanUreticiSayisi() {
        return okunamayanHaritasi().size();
    }

    static final int BORC_YASI_ESIK_GUN = 30;
    private static final long TR_SAAT_MS = 3L * SAAT_MS;
    private static final long TAKVIM_GUN_MS = 24L * SAAT_MS;

    private static long trTakvimGunu(long ms) {
        return Math.floorDiv(ms + TR_SAAT_MS, TAKVIM_GUN_MS);
    }

    /** cari.js borcYasi(hareketler, simdi) karşılığı: FIFO ile ödenmemiş en eski borcun yaşı (gün). */
    static Integer borcYasiGun(List<Hareket> liste, long simdi) {
        List<Hareket> gecerli = gecerli(liste);
        if (gecerli.isEmpty()) {
            return null;
        }
        Set<Long> terslenenler = new HashSet<>();
        for (Hareket h : gecerli) {
            if (h.ters()) {
                terslenenler.add(h.tersId);
            }
        }
        List<Hareket> sirali = new ArrayList<>(gecerli);
        Collections.sort(sirali, new Comparator<Hareket>() {
            @Override
            public int compare(Hareket a, Hareket b) {
                int c = Long.compare(a.zaman, b.zaman);
                return c != 0 ? c : Long.compare(a.id, b.id);
            }
        });
        List<long[]> borcParcalari = new ArrayList<>();
        long alacakToplam = 0L;
        for (Hareket h : sirali) {
            if (h.ters() || terslenenler.contains(h.id)) {
                continue;
            }
            long e = etki(h);
            if (e > 0) {
                borcParcalari.add(new long[] { h.zaman, e });
            } else if (e < 0) {
                alacakToplam += -e;
            }
        }
        long kalanAlacak = alacakToplam;
        Long enEskiBorc = null;
        for (long[] p : borcParcalari) {
            if (kalanAlacak >= p[1]) {
                kalanAlacak -= p[1];
                continue;
            }
            if (p[0] > 0) {
                enEskiBorc = p[0];
                break;
            }
        }
        if (enEskiBorc == null) {
            return null;
        }
        long fark = trTakvimGunu(simdi) - trTakvimGunu(enEskiBorc);
        return (int) Math.max(0L, fark);
    }

    /** borclular(ureticiler, hareketler).liste: yalnız B (> 0), büyükten küçüğe, eşitte Türkçe ada göre. */
    List<Satir> borclular(long simdi) {
        Map<Long, Long> b = bakiyeHaritasi();
        Map<Long, Integer> okunamayan = okunamayanHaritasi();
        List<Satir> l = new ArrayList<>();
        for (Uretici u : ureticiler) {
            Long v = b.get(u.id);
            long bak = v == null ? 0 : v;
            if (bak > 0) {
                Integer ek = okunamayan.get(u.id);
                l.add(new Satir(u, bak, null, ek == null ? 0 : ek));
            }
        }
        final Collator tr = Collator.getInstance(TR);
        Collections.sort(l, new Comparator<Satir>() {
            @Override
            public int compare(Satir x, Satir y) {
                int c = Long.compare(y.bakiye, x.bakiye);
                if (c != 0) {
                    return c;
                }
                return tr.compare(x.uretici.ad, y.uretici.ad);
            }
        });
        return l;
    }

    /** borclular(...).toplam: toplam veresiye alacak (B bakiyelerin toplamı, kuruş). */
    long toplamVeresiye() {
        long t = 0;
        for (Long v : bakiyeHaritasiUreticiler().values()) {
            if (v > 0) {
                t += v;
            }
        }
        return t;
    }

    /** Fabrikanın borcu: A bakiyelerin mutlak toplamı (kuruş). */
    long fabrikaninBorcu() {
        long t = 0;
        for (Long v : bakiyeHaritasiUreticiler().values()) {
            if (v < 0) {
                t -= v;
            }
        }
        return t;
    }

    /** Borçlu (B) üretici sayısı. */
    int borcluSayisi() {
        int n = 0;
        for (Long v : bakiyeHaritasiUreticiler().values()) {
            if (v > 0) {
                n++;
            }
        }
        return n;
    }

    /** Yalnız listedeki üreticilerin bakiyeleri (borclular ile aynı kapsam). */
    private Map<Long, Long> bakiyeHaritasiUreticiler() {
        Map<Long, Long> b = bakiyeHaritasi();
        Map<Long, Long> out = new LinkedHashMap<>();
        for (Uretici u : ureticiler) {
            Long v = b.get(u.id);
            out.put(u.id, v == null ? 0L : v);
        }
        return out;
    }

    /**
     * Patron Cari listesi: bütün üreticiler. Önce borçlular (B) büyükten küçüğe, sonra alacaklılar (A) büyükten küçüğe,
     * bakiyesi 0 olanlar en altta (Türkçe ad sırasıyla). Her satırda sezon özeti.
     */
    List<Satir> liste(long simdi) {
        Map<Long, Long> b = bakiyeHaritasi();
        Map<Long, Integer> okunamayan = okunamayanHaritasi();
        List<Satir> l = new ArrayList<>();
        for (Uretici u : ureticiler) {
            Long v = b.get(u.id);
            long bak = v == null ? 0 : v;
            Ozet oz = ozet(ureticininHareketleri(u.id), simdi);
            Integer ek = okunamayan.get(u.id);
            l.add(new Satir(u, bak, oz, ek == null ? 0 : ek));
        }
        final Collator tr = Collator.getInstance(TR);
        Collections.sort(l, new Comparator<Satir>() {
            @Override
            public int compare(Satir x, Satir y) {
                int gx = grup(x.bakiye);
                int gy = grup(y.bakiye);
                if (gx != gy) {
                    return Integer.compare(gx, gy);
                }
                int c = Long.compare(Math.abs(y.bakiye), Math.abs(x.bakiye));
                if (c != 0) {
                    return c;
                }
                return tr.compare(x.uretici.ad, y.uretici.ad);
            }
        });
        return l;
    }

    private static int grup(long bakiye) {
        if (bakiye > 0) {
            return 0;
        }
        return bakiye < 0 ? 1 : 2;
    }

    /** Kimliği verilen üretici; yoksa null. */
    Uretici uretici(long id) {
        for (Uretici u : ureticiler) {
            if (u.id == id) {
                return u;
            }
        }
        return null;
    }

    /** ureticiOzeti(hareketler, simdi) */
    static Ozet ozet(List<Hareket> liste, long simdi) {
        List<EkstreSatiri> satirlar = ekstre(liste);
        long[] sezon = sezonBaslangici(simdi);
        Ozet oz = new Ozet();
        oz.sezon = (int) sezon[0];
        List<double[]> sikimKayitlari = new ArrayList<>();
        List<Long> sikimSiraIdleri = new ArrayList<>();
        Map<Long, Double> kiloFarklari = new HashMap<>();
        double siraDisiFark = 0.0;
        for (EkstreSatiri s : satirlar) {
            Hareket h = s.h;
            if (h.cozulemedi) {
                oz.eksik++;
                continue;
            }
            if (TAHSILAT.equals(h.tur) && s.duzeltildi == null && (oz.sonOdeme == null || h.zaman > oz.sonOdeme)) {
                oz.sonOdeme = h.zaman;
            }
            if (DUZELTME.equals(h.tur) && h.kiloDuzeltme && h.zaman >= sezon[1]) {
                double fark = h.kgFark;
                oz.kg += fark;
                if (h.siraId != null) {
                    Double once = kiloFarklari.get(h.siraId);
                    kiloFarklari.put(h.siraId, (once == null ? 0.0 : once) + fark);
                } else {
                    siraDisiFark += fark;
                }
                continue;
            }
            if (!SIKIM.equals(h.tur) || s.duzeltildi != null || h.zaman < sezon[1]) {
                continue;
            }
            oz.sikim++;
            oz.kg += h.kg;
            oz.yag += h.yag;
            oz.hakYag += h.hakLt;
            sikimKayitlari.add(new double[] { h.kg, h.yag });
            sikimSiraIdleri.add(h.siraId);
            if ("yag".equals(h.ucretSekli)) {
                oz.yagIle++;
            } else if ("karisik".equals(h.ucretSekli)) {
                oz.karisik++;
            } else {
                oz.para++;
            }
        }
        boolean hepsiYagli = !sikimKayitlari.isEmpty();
        for (int i = 0; i < sikimKayitlari.size(); i++) {
            Long sid = sikimSiraIdleri.get(i);
            Double ek = sid != null ? kiloFarklari.get(sid) : null;
            if (ek != null) {
                sikimKayitlari.get(i)[0] += ek;
            }
            if (sikimKayitlari.get(i)[1] <= 0.0) {
                hepsiYagli = false;
            }
        }
        if (siraDisiFark != 0.0 && hepsiYagli) {
            sikimKayitlari.get(0)[0] += siraDisiFark;
        }
        double yagliKg = 0.0;
        for (int i = 0; i < sikimKayitlari.size(); i++) {
            double kgDeger = sikimKayitlari.get(i)[0];
            double yagDeger = sikimKayitlari.get(i)[1];
            if (yagDeger > 0.0) {
                if (kgDeger > 0.0) {
                    yagliKg += kgDeger;
                }
            } else {
                oz.yagsiz++;
            }
        }
        oz.bakiye = bakiye(liste);
        oz.kg = yuvarla2(oz.kg);
        oz.yag = yuvarla2(oz.yag);
        oz.hakYag = yuvarla2(oz.hakYag);
        oz.randiman = (oz.yag > 0.0 && yagliKg > 0.0)
                ? Math.round((yagliKg / oz.yag) * 10.0) / 10.0
                : null;
        return oz;
    }

    /** cari.js odemeSekliYazi(oz): "2 kez parayla · 1 kez yağla" (sıfır olanlar yazılmaz); hiç sıkım yoksa "–". */
    static String odemeSekliYazi(Ozet oz) {
        if (oz == null) {
            return "–";
        }
        List<String> parca = new ArrayList<>();
        if (oz.para > 0) {
            parca.add(oz.para + " kez parayla");
        }
        if (oz.yagIle > 0) {
            parca.add(oz.yagIle + " kez yağla");
        }
        if (oz.karisik > 0) {
            parca.add(oz.karisik + " kez karışık");
        }
        if (parca.isEmpty()) {
            return "–";
        }
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < parca.size(); i++) {
            if (i > 0) {
                b.append(" · ");
            }
            b.append(parca.get(i));
        }
        return b.toString();
    }

    /** Son (düzeltilmemiş) tahsilatın şekli ("nakit" / "kart" / "havale"); yoksa null. Üretici kartı için. */
    static String sonOdemeSekli(List<Hareket> liste) {
        String sekil = null;
        long zaman = Long.MIN_VALUE;
        for (EkstreSatiri s : ekstre(liste)) {
            Hareket h = s.h;
            if (h.cozulemedi || s.duzeltildi != null || !TAHSILAT.equals(h.tur)) {
                continue;
            }
            if (h.zaman > zaman) {
                zaman = h.zaman;
                sekil = h.sekil;
            }
        }
        return sekil;
    }

    /** sezonBaslangici(ms): {yıl, başlangıç ms}. Sezon 1 Eylül'de (Türkiye saati) başlar. */
    static long[] sezonBaslangici(long ms) {
        Calendar t = Calendar.getInstance(UTC);
        t.setTimeInMillis(ms + 3 * SAAT_MS);
        int ay = t.get(Calendar.MONTH);
        int yil = ay >= Calendar.SEPTEMBER ? t.get(Calendar.YEAR) : t.get(Calendar.YEAR) - 1;
        Calendar b = Calendar.getInstance(UTC);
        b.clear();
        b.set(yil, Calendar.SEPTEMBER, 1, 0, 0, 0);
        return new long[] {yil, b.getTimeInMillis() - 3 * SAAT_MS};
    }

    // ================================================================== Defter rozeti

    /**
     * Sıranın ödeme durumu (Defter rozeti, sira_id üzerinden). cari.js'te karşılığı yoktur; kural ekstre üstüne kurulur
     * ve tests/patron_app/cari.mjs'de cari.js fonksiyonlarıyla aynen yazılıp sınanır:
     * - sıranın satırları = ekstre satırlarından sira_id tutanlar; hiç yoksa KAYIT_YOK, biri çözülemediyse OKUNAMADI;
     * - ters kayıtlar ve sonradan düzeltilmiş satırlar sayılmaz (ofisteki ters kaydın sira_id'si yoktur); geriye satır
     *   kalmazsa KAYIT_YOK;
     * - net = kalan satırların etkisi (kuruş); yağ = SIKIM satırı yağ / karışık ödendiyse hak_lt;
     * - net > 0: yağ da varsa KARIŞIK, yoksa BORÇTA (net);
     * - net ≤ 0: yağ ve tahsilat varsa KARIŞIK, yalnız yağ YAĞ_İLE, değilse ÖDENDİ (tahsilat şekilleriyle).
     */
    Rozet rozet(long siraId) {
        List<EkstreSatiri> sira = new ArrayList<>();
        for (EkstreSatiri s : ekstre(hareketler)) {
            if (s.h.siraId != null && s.h.siraId == siraId) {
                sira.add(s);
            }
        }
        List<String> bos = new ArrayList<>();
        if (sira.isEmpty()) {
            return new Rozet(Durum.KAYIT_YOK, 0, 0, bos);
        }
        for (EkstreSatiri s : sira) {
            if (s.h.cozulemedi) {
                return new Rozet(Durum.OKUNAMADI, 0, 0, bos);
            }
        }
        long net = 0;
        double hak = 0;
        boolean sayilan = false;
        boolean[] sekilVar = new boolean[SEKILLER.length];
        for (EkstreSatiri s : sira) {
            if (s.ters || s.duzeltildi != null) {
                continue;
            }
            sayilan = true;
            net += etki(s.h);
            boolean yagla = "yag".equals(s.h.ucretSekli) || "karisik".equals(s.h.ucretSekli);
            if (SIKIM.equals(s.h.tur) && yagla) {
                hak += s.h.hakLt;
            }
            if (TAHSILAT.equals(s.h.tur)) {
                for (int i = 0; i < SEKILLER.length; i++) {
                    if (SEKILLER[i].equals(s.h.sekil)) {
                        sekilVar[i] = true;
                    }
                }
            }
        }
        if (!sayilan) {
            return new Rozet(Durum.KAYIT_YOK, 0, 0, bos);
        }
        hak = yuvarla2(hak);
        List<String> sekiller = new ArrayList<>();
        for (int i = 0; i < SEKILLER.length; i++) {
            if (sekilVar[i]) {
                sekiller.add(SEKILLER[i]);
            }
        }
        boolean yag = hak > 0;
        if (net > 0) {
            return new Rozet(yag ? Durum.KARISIK : Durum.BORCTA, net, hak, sekiller);
        }
        if (yag && !sekiller.isEmpty()) {
            return new Rozet(Durum.KARISIK, 0, hak, sekiller);
        }
        if (yag) {
            return new Rozet(Durum.YAG_ILE, 0, hak, sekiller);
        }
        return new Rozet(Durum.ODENDI, 0, 0, sekiller);
    }

    /**
     * YD17 (M3) + YD36: cari.js odemeRozetleri(teslim, siraHareketleri) birebir karşılığı.
     * cari null ise (kasa kapalı / anahtar yok) bilinmiyor sayılır: teslim varsa yalnız ["Teslim edildi"],
     * yoksa [] döner; "Parası yazılmadı" asla çıkmaz.
     */
    static List<String> odemeRozetleri(boolean teslim, CariModel cari, long siraId) {
        List<String> bilinmiyor = teslim
                ? Collections.singletonList(ROZET_TESLIM)
                : Collections.<String>emptyList();
        if (cari == null) {
            return bilinmiyor;
        }
        List<Hareket> sira = new ArrayList<>();
        for (Hareket h : cari.hareketler) {
            if (h != null && !h.silindi && h.siraId != null && h.siraId == siraId) {
                sira.add(h);
            }
        }
        if (eksik(sira) > 0) {
            return bilinmiyor;
        }
        boolean borc = bakiye(sira) > 0L;
        if (teslim && sira.isEmpty()) {
            return Arrays.asList(ROZET_TESLIM, ROZET_PARASIZ);
        }
        if (teslim) {
            return borc ? Arrays.asList(ROZET_TESLIM, ROZET_VERESIYE) : Collections.singletonList(ROZET_TESLIM);
        }
        if (sira.isEmpty()) {
            return Collections.singletonList(ROZET_ODENMEDI);
        }
        return Collections.singletonList(borc ? ROZET_VERESIYE : ROZET_ODENDI_YAG_BEKLIYOR);
    }

    /** YD36: teslim edilmiş ama hiç geçerli (silinmemiş) cari satırı olmayan iş mi. */
    boolean parasizTeslimMi(long siraId, boolean teslim) {
        if (!teslim) {
            return false;
        }
        for (Hareket h : hareketler) {
            if (h != null && !h.silindi && h.siraId != null && h.siraId == siraId) {
                return false;
            }
        }
        return true;
    }

    // ================================================================== kokpit kartı: bugün

    /** Varsayılan iş günü başlangıç saati (KasaModel ve RaporModel ile uyumlu). */
    static final String VARSAYILAN_GUN_BASLANGIC = "05:00";

    /** Bugünkü tahsilat (kuruş): iş günü (varsayılan 05:00) içinde yazılmış, düzeltilmemiş TAHSILAT satırları. */
    long bugunTahsilat(String gun) {
        return bugunTahsilat(gun, VARSAYILAN_GUN_BASLANGIC);
    }

    /** Bugünkü tahsilat (kuruş, özel gün başlangıcıyla). */
    long bugunTahsilat(String gun, String gunBaslangic) {
        long[] aralik = gunAraligi(gun, gunBaslangic);
        long t = 0;
        for (EkstreSatiri s : ekstre(hareketler)) {
            Hareket h = s.h;
            if (h.cozulemedi || s.ters || s.duzeltildi != null || !TAHSILAT.equals(h.tur)) {
                continue;
            }
            if (h.zaman >= aralik[0] && h.zaman < aralik[1]) {
                t += h.tutarKurus;
            }
        }
        return t;
    }

    /** Bugünkü veresiye (kuruş): iş günü (varsayılan 05:00) içinde cari satırı yazılan sıraların kalan borç toplamı. */
    long bugunVeresiye(String gun) {
        return bugunVeresiye(gun, VARSAYILAN_GUN_BASLANGIC);
    }

    /** Bugünkü veresiye (kuruş, özel gün başlangıcıyla). */
    long bugunVeresiye(String gun, String gunBaslangic) {
        long[] aralik = gunAraligi(gun, gunBaslangic);
        List<Long> siralar = new ArrayList<>();
        for (Hareket h : gecerli(hareketler)) {
            if (h.siraId == null || h.zaman < aralik[0] || h.zaman >= aralik[1]) {
                continue;
            }
            if (!siralar.contains(h.siraId)) {
                siralar.add(h.siraId);
            }
        }
        long t = 0;
        for (Long id : siralar) {
            Rozet r = rozet(id);
            if (r.borcKurus > 0) {
                t += r.borcKurus;
            }
        }
        return t;
    }

    /** "2026-12-05" → [o iş gününün 05:00 başı, ertesi günün 05:00'i) Türkiye saatiyle; okunamazsa boş aralık. */
    static long[] gunAraligi(String gun) {
        return gunAraligi(gun, VARSAYILAN_GUN_BASLANGIC);
    }

    /** "2026-12-05" + gun_baslangic ("05:00") → [o iş gününün başı, ertesi iş gününün başı) Türkiye saatiyle. */
    static long[] gunAraligi(String gun, String gunBaslangic) {
        if (gun == null || !gun.matches("\\d{4}-\\d{2}-\\d{2}")) {
            return new long[] {0, 0};
        }
        int dk = gunBaslangicDakika(gunBaslangic);
        int saat = dk / 60;
        int dakika = dk % 60;
        Calendar c = Calendar.getInstance(TR_SAAT);
        c.clear();
        int yil = Integer.parseInt(gun.substring(0, 4));
        int ay = Integer.parseInt(gun.substring(5, 7)) - 1;
        int ayGun = Integer.parseInt(gun.substring(8, 10));
        c.set(yil, ay, ayGun, saat, dakika, 0);
        long bas = c.getTimeInMillis();
        c.add(Calendar.DAY_OF_MONTH, 1);
        return new long[] {bas, c.getTimeInMillis()};
    }

    private static int gunBaslangicDakika(String gunBaslangic) {
        if (gunBaslangic == null || !gunBaslangic.matches("([01][0-9]|2[0-3]):[0-5][0-9]")) {
            return 5 * 60;
        }
        int saat = Integer.parseInt(gunBaslangic.substring(0, 2));
        int dakika = Integer.parseInt(gunBaslangic.substring(3, 5));
        return saat * 60 + dakika;
    }

    // ================================================================== arama (Türkçe harf duyarsız)

    /** aramaAnahtari: "Hasan ÇELİK" → "hasan celik". */
    static String aramaAnahtari(String metin) {
        String kucuk = (metin == null ? "" : metin).toLowerCase(TR);
        StringBuilder s = new StringBuilder(kucuk.length());
        for (int i = 0; i < kucuk.length(); i++) {
            s.append(sade(kucuk.charAt(i)));
        }
        return BOSLUK.matcher(s.toString()).replaceAll(" ").trim();
    }

    private static char sade(char c) {
        switch (c) {
            case 'ç':
                return 'c';
            case 'ğ':
                return 'g';
            case 'ı':
                return 'i';
            case 'ö':
                return 'o';
            case 'ş':
                return 's';
            case 'ü':
                return 'u';
            case 'â':
                return 'a';
            case 'î':
                return 'i';
            case 'û':
                return 'u';
            default:
                return c;
        }
    }

    /** ureticiAra: ad + köy içinde arama; boş arama listeyi aynen döner. */
    static List<Satir> ara(List<Satir> liste, String aranan) {
        String a = aramaAnahtari(aranan);
        if (a.isEmpty()) {
            return new ArrayList<>(liste);
        }
        List<Satir> l = new ArrayList<>();
        for (Satir s : liste) {
            String koy = s.uretici.koy == null ? "" : s.uretici.koy;
            if (aramaAnahtari(s.uretici.ad + " " + koy).contains(a)) {
                l.add(s);
            }
        }
        return l;
    }

    // ================================================================== biçim (cari.js ile aynı)

    /** tutarYaz: 235000 → "2.350", 235050 → "2.350,50", eksi "−2.350". */
    static String tutarYaz(long kurus) {
        long mutlak = Math.abs(kurus);
        StringBuilder tam = new StringBuilder(String.valueOf(mutlak / 100));
        for (int i = tam.length() - 3; i > 0; i -= 3) {
            tam.insert(i, '.');
        }
        long artik = mutlak % 100;
        if (artik != 0) {
            tam.append(',');
            if (artik < 10) {
                tam.append('0');
            }
            tam.append(artik);
        }
        return (kurus < 0 ? "−" : "") + tam;
    }

    /** tlYaz: "2.350 TL". */
    static String tlYaz(long kurus) {
        return tutarYaz(kurus) + " TL";
    }

    /** bakiyeYaz: "2.350 borçlu" / "500 alacaklı" / "0" (cari.js ile birebir). */
    static String bakiyeYaz(long kurus) {
        if (kurus == 0) {
            return "0";
        }
        return tutarYaz(Math.abs(kurus)) + (kurus > 0 ? " borçlu" : " alacaklı");
    }

    /** YD32: okunamayan kaydı olan üreticinin borcu "0" veya rakam değil "Bilinmiyor" yazılır. */
    static String bakiyeYaz(long kurus, int okunamayan) {
        if (okunamayan > 0) {
            return BILINMIYOR;
        }
        return bakiyeYaz(kurus);
    }

    /** bakiyeCumlesi: "2.350 TL borçlu" / "500 TL alacaklı" / "Borcu yok". */
    static String bakiyeCumlesi(long kurus) {
        if (kurus == 0) {
            return "Borcu yok";
        }
        return tlYaz(Math.abs(kurus)) + (kurus > 0 ? " borçlu" : " alacaklı");
    }

    /** YD32: okunamayan kaydı olan üreticinin bakiye cümlesi "Bilinmiyor". */
    static String bakiyeCumlesi(long kurus, int okunamayan) {
        if (okunamayan > 0) {
            return BILINMIYOR;
        }
        return bakiyeCumlesi(kurus);
    }

    /** YD32: Cari hesaplar toplam kartının alt yazısı (web kasa.js cariCiz ile uyumlu). */
    static String toplamVeresiyeAltYazisi(int borcluSayisi, long fabrikaninBorcu,
            int okunamayanHareket, int okunamayanKisi) {
        String alt = borcluSayisi + " üretici borçlu";
        if (okunamayanHareket > 0) {
            alt = "en az; açılmayan kayıtlar hariç · " + alt;
            if (okunamayanKisi > 0) {
                alt = alt + " · " + okunamayanKisi + " kişinin borcu bilinmiyor";
            }
        }
        if (fabrikaninBorcu > 0L) {
            alt = alt + " · fabrikanın borcu " + tlYaz(fabrikaninBorcu);
        }
        return alt;
    }

    /** YD32: Kokpit Veresiye kartının alt yazısı; açılmayan kayıt varsa "en az" ve kayıt sayısı belirtilir. */
    static String veresiyeKokpitAltYazisi(int borcluSayisi, int okunamayanHareket,
            long bugunVeresiye, long bugunTahsilat) {
        String metin = borcluSayisi + " üretici";
        if (okunamayanHareket > 0) {
            metin = "en az · " + metin + " · " + okunamayanHareket + " kayıt okunamadı";
        }
        return metin + " · bugün " + PatronBicim.yonluTl(bugunVeresiye, true)
                + " veresiye, " + tlYaz(bugunTahsilat) + " tahsilat";
    }

    /** Litre: String(yuvarla2(n)).replace(".", ",") + " lt" (cari.js teslimHareketleri ile aynı). */
    static String ltYaz(double lt) {
        double y = yuvarla2(lt);
        if (y == 0.0) {
            return "0 lt";
        }
        return jsSayiYaz(y).replace('.', ',') + " lt";
    }

    /** Kısa tarih "22.11" (Türkiye saati). */
    static String kisaTarih(long ms) {
        Calendar c = Calendar.getInstance(TR_SAAT);
        c.setTimeInMillis(ms);
        int gun = c.get(Calendar.DAY_OF_MONTH);
        int ay = c.get(Calendar.MONTH) + 1;
        return (gun < 10 ? "0" : "") + gun + "." + (ay < 10 ? "0" : "") + ay;
    }

    /** Uzun tarih "4 Aralık" (Türkiye saati). */
    static String uzunTarih(long ms) {
        java.text.SimpleDateFormat f = new java.text.SimpleDateFormat("d MMMM", TR);
        f.setTimeZone(TR_SAAT);
        return f.format(new java.util.Date(ms));
    }

    /** yuvarla2: Math.round(n * 100) / 100 (JS ile aynı yarım-yukarı). */
    static double yuvarla2(double n) {
        return Math.round(n * 100) / 100.0;
    }

    // ================================================================== JSON yardımcıları (JS dönüşümleriyle)

    /** JS Number(x) || 0: sayı ya da sayı metni; değilse 0. */
    static double jsSayi(Object v) {
        double d = 0;
        if (v instanceof Number) {
            d = ((Number) v).doubleValue();
        } else if (v instanceof String) {
            String s = ((String) v).trim();
            if (s.isEmpty()) {
                return 0;
            }
            try {
                d = Double.parseDouble(s);
            } catch (NumberFormatException e) {
                return 0;
            }
        } else if (v instanceof Boolean) {
            d = ((Boolean) v) ? 1 : 0;
        }
        if (Double.isNaN(d) || Double.isInfinite(d)) {
            return 0;
        }
        return d;
    }

    /** JS String(n): 13.6 → "13.6", 10 → "10". */
    static String jsSayiYaz(double d) {
        if (d == Math.rint(d) && Math.abs(d) < 1e15) {
            return String.valueOf((long) d);
        }
        return BigDecimal.valueOf(d).stripTrailingZeros().toPlainString();
    }

    /** JS String(x || ""). */
    private static String jsMetin(Object v) {
        if (v == null || JSONObject.NULL.equals(v)) {
            return "";
        }
        if (v instanceof String) {
            return (String) v;
        }
        if (v instanceof Boolean) {
            return ((Boolean) v) ? "true" : "";
        }
        if (v instanceof Number) {
            double d = ((Number) v).doubleValue();
            return d == 0 ? "" : jsSayiYaz(d);
        }
        return String.valueOf(v);
    }

    /** Yalnız metin değerler (JS === karşılaştırması gibi); başka türde null. */
    private static String metin(JSONObject o, String ad) {
        Object v = o.opt(ad);
        return v instanceof String ? (String) v : null;
    }

    private static long uzun(JSONObject o, String ad) {
        return Math.round(jsSayi(o.opt(ad)));
    }

    /** Boş / null / 0 → null (JS: bosIse ? null; Boolean(ters_id)). */
    private static Long kimlik(JSONObject o, String ad) {
        Object v = o.opt(ad);
        if (v == null || JSONObject.NULL.equals(v)) {
            return null;
        }
        long n = Math.round(jsSayi(v));
        return n == 0 ? null : n;
    }

    /** JS doğruluk: 1 / true / boş olmayan metin. */
    private static boolean dogruMu(Object v) {
        if (v == null || JSONObject.NULL.equals(v)) {
            return false;
        }
        if (v instanceof Boolean) {
            return (Boolean) v;
        }
        if (v instanceof Number) {
            return ((Number) v).doubleValue() != 0;
        }
        return v instanceof String && !((String) v).isEmpty();
    }
}
