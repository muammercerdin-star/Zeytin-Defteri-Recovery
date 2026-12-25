package com.zeytindefteri.app;

import java.math.BigDecimal;
import java.text.Collator;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Calendar;
import java.util.Collections;
import java.util.Comparator;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Patron telefonunda kasa defteri, masraf ve gün sonu kapanışı (T4b, salt okunur; saf Java + org.json, android.* yok).
 * Girdi: GET /api/yaghane/kasa ve GET /api/yaghane/gun-kapanis cevaplarının ham JSON'u + veri anahtarı + kısa ad.
 * Her satır bellekte çözülür (FabrikaAnahtari.kayitCoz); çözülmüş tutar, açıklama ve not DİSKE YAZILMAZ, loga gitmez.
 *
 * Hesap kuralları web/sira/yaghane/js/kasaHesap.js ile BİREBİR aynıdır (tests/patron_app/kasa.mjs ortak örnekle sınar):
 * - kasa_hareket: AAD op_id = satırın op_id'si; gun_kapanis: AAD op_id = "kapanis|" + gün.
 * - silinen/iptal edilen (iptal = 1) ve çözülemeyen satırlar toplamlara girmez, sayıları ayrıca tutulur.
 * - para her yerde long KURUŞ tamsayıdır; devir = seçilen günden önceki en yeni kapanışın sayılan nakdi.
 */
final class KasaModel {

    static final String YON_GIRIS = "G";
    static final String YON_CIKIS = "C";
    static final String KAYNAK_CARI = "CARI";
    static final String KAYNAK_MASRAF = "MASRAF";
    static final String KAYNAK_GIRIS = "GIRIS";
    static final String DEVIR_KAYNAK_ACILIS = "acilis";
    static final String DEVIR_KAYNAK_KAPANIS = "kapanis";

    /** Ödeme şekilleri, kasaHesap.js KASA_SEKILLERI sırasıyla. */
    static final String[] SEKILLER = {"nakit", "kart", "havale"};
    /** Kasa hareket listesi süzgeçleri, kasaHesap.js KASA_FILTRELERI sırasıyla. */
    static final String[] FILTRELER = {"hepsi", "girisler", "masraflar", "nakit", "kart", "banka"};

    private static final long TR_OFFSET_MS = 3L * 60L * 60L * 1000L;
    private static final long DAKIKA_MS = 60L * 1000L;
    private static final long GUN_MS = 24L * 60L * DAKIKA_MS;
    private static final double MAX_SAFE_INT = 9007199254740991.0;
    private static final TimeZone UTC = TimeZone.getTimeZone("UTC");
    private static final TimeZone TR_SAAT = TimeZone.getTimeZone("Europe/Istanbul");
    private static final Locale TR = new Locale("tr", "TR");

    private static final Map<String, String> MASRAF_KATEGORILERI = masrafKategorileriKur();
    private static final Map<String, String> OZEL_KATEGORILER = ozelKategorilerKur();
    private static final Map<String, String> SEKIL_ADLARI = sekilAdlariKur();
    private static final Map<String, String> FILTRE_ADLARI = filtreAdlariKur();

    private static Map<String, String> masrafKategorileriKur() {
        Map<String, String> m = new LinkedHashMap<>();
        m.put("mazot", "Mazot");
        m.put("elektrik", "Elektrik");
        m.put("su", "Su");
        m.put("bakim", "Bakım/arıza");
        m.put("yedek_parca", "Yedek parça");
        m.put("yevmiye", "Yevmiye");
        m.put("kira", "Kira");
        m.put("nakliye", "Nakliye");
        m.put("ambalaj", "Ambalaj alımı");
        m.put("diger", "Diğer");
        return Collections.unmodifiableMap(m);
    }

    private static Map<String, String> ozelKategorilerKur() {
        Map<String, String> m = new LinkedHashMap<>();
        m.put("tahsilat", "Tahsilat");
        m.put("duzeltme", "Düzeltme");
        m.put("giris", "Diğer giriş");
        return Collections.unmodifiableMap(m);
    }

    private static Map<String, String> sekilAdlariKur() {
        Map<String, String> m = new LinkedHashMap<>();
        m.put("nakit", "Nakit");
        m.put("kart", "Kart");
        m.put("havale", "Havale");
        return Collections.unmodifiableMap(m);
    }

    private static Map<String, String> filtreAdlariKur() {
        Map<String, String> m = new LinkedHashMap<>();
        m.put("hepsi", "Hepsi");
        m.put("girisler", "Girişler");
        m.put("masraflar", "Masraflar");
        m.put("nakit", "Nakit");
        m.put("kart", "Kart");
        m.put("banka", "IBAN / Banka");
        return Collections.unmodifiableMap(m);
    }

    // ================================================================== satırlar

    /** Çözülmüş kasa hareketi (düz alanlar + şifreli içerik). */
    static final class Hareket {
        final long id;
        final long zaman;
        final String gun;
        final String kaynak;
        final Long cariId;
        final Long ureticiId;
        final Long siraId;
        final boolean iptal;
        final long surum;
        final String opId;
        final String kullaniciAdi;
        final boolean cozulemedi;
        final String yon;
        final String kategori;
        final long tutarKurus;
        final boolean tutarGecerli;
        final String sekil;
        final String aciklama;
        final String sebep;
        final String iptalSebep;

        Hareket(JSONObject meta, JSONObject icerik) {
            id = uzun(meta, "id");
            zaman = uzun(meta, "zaman");
            gun = metin(meta, "gun");
            kaynak = metin(meta, "kaynak");
            cariId = kimlik(meta, "cari_id");
            ureticiId = kimlik(meta, "uretici_id");
            siraId = kimlik(meta, "sira_id");
            iptal = dogruMu(meta.opt("iptal"));
            surum = uzun(meta, "surum");
            opId = metin(meta, "op_id");
            kullaniciAdi = metin(meta, "kullanici_adi");
            cozulemedi = icerik == null;
            JSONObject n = icerik == null ? new JSONObject() : icerik;
            yon = metin(n, "yon");
            kategori = metin(n, "kategori");
            Long t = tamKurus(n.opt("tutar_kurus"));
            tutarGecerli = t != null && t >= 0L;
            tutarKurus = t == null ? 0L : t;
            sekil = metin(n, "sekil");
            aciklama = jsMetin(n.opt("aciklama"));
            sebep = jsMetin(n.opt("sebep"));
            iptalSebep = jsMetin(n.opt("iptal_sebep"));
        }
    }

    /** Çözülmüş gün sonu kapanışı (düz meta + şifreli rakamlar). */
    static final class Kapanis {
        final String gun;
        final long zaman;
        final long surum;
        final String kullaniciAdi;
        final boolean cozulemedi;
        final long devirKurus;
        final long nakitGirisKurus;
        final long nakitCikisKurus;
        final long beklenenKurus;
        final long sayilanKurus;
        final boolean sayilanGecerli;
        final long kartKurus;
        final long havaleKurus;
        final long farkKurus;
        final String not;
        final boolean acilis;

        Kapanis(JSONObject meta, JSONObject icerik) {
            gun = metin(meta, "gun");
            zaman = uzun(meta, "zaman");
            surum = uzun(meta, "surum");
            kullaniciAdi = metin(meta, "kullanici_adi");
            cozulemedi = icerik == null;
            JSONObject n = icerik == null ? new JSONObject() : icerik;
            devirKurus = kurusAl(n.opt("devir_kurus"));
            nakitGirisKurus = kurusAl(n.opt("nakit_giris_kurus"));
            nakitCikisKurus = kurusAl(n.opt("nakit_cikis_kurus"));
            beklenenKurus = kurusAl(n.opt("beklenen_kurus"));
            Long say = tamKurus(n.opt("sayilan_kurus"));
            sayilanGecerli = say != null;
            sayilanKurus = say == null ? 0L : say;
            kartKurus = kurusAl(n.opt("kart_kurus"));
            havaleKurus = kurusAl(n.opt("havale_kurus"));
            farkKurus = kurusAl(n.opt("fark_kurus"));
            not = jsMetin(n.opt("not"));
            acilis = dogruMu(n.opt("acilis"));
        }
    }

    /** Çözülmüş gün içi açılış devri (kasa_acilis; dünden kalan para). */
    static final class Acilis {
        final String gun;
        final long zaman;
        final long surum;
        final String kullaniciAdi;
        final boolean cozulemedi;
        final long devirKurus;
        final boolean devirGecerli;
        final String kaynak;

        Acilis(JSONObject meta, JSONObject icerik) {
            gun = metin(meta, "gun");
            zaman = uzun(meta, "zaman");
            surum = uzun(meta, "surum");
            kullaniciAdi = metin(meta, "kullanici_adi");
            cozulemedi = icerik == null;
            JSONObject n = icerik == null ? new JSONObject() : icerik;
            Long dev = tamKurus(n.opt("devir_kurus"));
            devirGecerli = dev != null;
            devirKurus = dev == null ? 0L : dev;
            kaynak = metin(n, "kaynak");
        }
    }

    /** Ödeme şekline göre toplamlar (giriş ya da çıkış tarafı). */
    static final class SekilToplam {
        long toplam;
        long nakit;
        long kart;
        long havale;

        void ekle(String sekil, long tutar) {
            toplam += tutar;
            if ("nakit".equals(sekil)) {
                nakit += tutar;
            } else if ("kart".equals(sekil)) {
                kart += tutar;
            } else if ("havale".equals(sekil)) {
                havale += tutar;
            }
        }

        long tutar(String sekil) {
            if ("nakit".equals(sekil)) {
                return nakit;
            }
            if ("kart".equals(sekil)) {
                return kart;
            }
            if ("havale".equals(sekil)) {
                return havale;
            }
            return 0L;
        }
    }

    /** Kategori toplamı (büyükten küçüğe listede). */
    static final class KategoriToplam {
        final String kategori;
        final String ad;
        final long kurus;

        KategoriToplam(String kategori, String ad, long kurus) {
            this.kategori = kategori;
            this.ad = ad;
            this.kurus = kurus;
        }
    }

    /** kasaHesap.gunToplami karşılığı. */
    static final class GunToplami {
        final SekilToplam giris = new SekilToplam();
        final SekilToplam cikis = new SekilToplam();
        final Map<String, Long> kategoriler = new LinkedHashMap<>();
        long net;
        long nakitGiris;
        long nakitCikis;
        int sayilan;
        int iptal;
        int cozulemeyen;
    }

    /** kasaHesap.devirBul / gunDevriBul sonucu. */
    static final class Devir {
        final String gun;
        final boolean cozulemedi;
        final Long devir;
        final String kaynak;

        Devir(String gun, boolean cozulemedi, Long devir) {
            this(gun, cozulemedi, devir, DEVIR_KAYNAK_KAPANIS);
        }

        Devir(String gun, boolean cozulemedi, Long devir, String kaynak) {
            this.gun = gun;
            this.cozulemedi = cozulemedi;
            this.devir = devir;
            this.kaynak = kaynak;
        }
    }

    /** kasaHesap.devirZinciri için gün girdisi. */
    static final class GunVerisi {
        final String gun;
        final List<Hareket> satirlar;
        final long sayilanKurus;

        GunVerisi(String gun, List<Hareket> satirlar, long sayilanKurus) {
            this.gun = gun;
            this.satirlar = satirlar;
            this.sayilanKurus = sayilanKurus;
        }
    }

    /** kasaHesap.devirZinciri çıktısı. */
    static final class ZincirSatiri {
        final String gun;
        final long devir;
        final long nakitGiris;
        final long nakitCikis;
        final long beklenen;
        final long sayilan;
        final long fark;

        ZincirSatiri(String gun, long devir, long nakitGiris, long nakitCikis, long beklenen, long sayilan, long fark) {
            this.gun = gun;
            this.devir = devir;
            this.nakitGiris = nakitGiris;
            this.nakitCikis = nakitCikis;
            this.beklenen = beklenen;
            this.sayilan = sayilan;
            this.fark = fark;
        }
    }

    /** Hareket satırının ekrandaki açıklaması ve alt yazısı. */
    static final class SatirMetni {
        final String ana;
        final String alt;

        SatirMetni(String ana, String alt) {
            this.ana = ana;
            this.alt = alt;
        }
    }

    // ================================================================== model

    final String gun;
    final String kasaGunu;
    final List<Hareket> hareketler;
    final Kapanis kapanis;
    final Kapanis oncekiKapanis;
    final Acilis acilis;
    final GunToplami toplam;
    final Devir devir;
    final Long tahminiNakit;
    final int cozulemeyen;

    KasaModel(String gun, String kasaGunu, List<Hareket> hareketler, Kapanis kapanis, Kapanis oncekiKapanis) {
        this(gun, kasaGunu, hareketler, kapanis, oncekiKapanis, null);
    }

    KasaModel(String gun, String kasaGunu, List<Hareket> hareketler, Kapanis kapanis,
            Kapanis oncekiKapanis, Acilis acilis) {
        this.gun = gun == null ? "" : gun;
        this.kasaGunu = kasaGunu;
        this.hareketler = Collections.unmodifiableList(new ArrayList<>(hareketler));
        this.kapanis = kapanis;
        this.oncekiKapanis = oncekiKapanis;
        this.acilis = acilis;
        this.toplam = gunToplami(this.hareketler);
        List<Kapanis> oncekiListe = oncekiKapanis == null
                ? Collections.<Kapanis>emptyList()
                : Collections.singletonList(oncekiKapanis);
        this.devir = gunDevriBul(acilis, oncekiListe, this.gun);
        this.tahminiNakit = kasadakiNakit(this.devir, this.toplam);
        int eksik = this.toplam.cozulemeyen;
        if (kapanis != null && kapanis.cozulemedi) {
            eksik++;
        }
        if (acilis != null && acilis.cozulemedi) {
            eksik++;
        }
        if (oncekiKapanis != null && oncekiKapanis.cozulemedi) {
            eksik++;
        }
        this.cozulemeyen = eksik;
    }

    /**
     * Ham cevaplardan model kurar (açılış devri yokken, eski çağrılar için).
     */
    static KasaModel kur(String gun, String kasaJson, String kapanisJson, String oncekiJson,
            byte[] veriAnahtari, String kisaAd) {
        return kur(gun, kasaJson, kapanisJson, oncekiJson, null, veriAnahtari, kisaAd);
    }

    /**
     * Ham cevaplardan model kurar.
     * kasaJson: {"hareketler":[...], "kasa_gunu":"..."}; kapanisJson: {"kapanis":{...}|null};
     * oncekiJson: {"kapanislar":[...]} (ya da null); acilisJson: {"acilis":{...}|null} (ya da null).
     * Anahtar null ise hiçbir satır çözülmez. Bozuk kasaJson → null.
     */
    static KasaModel kur(String gun, String kasaJson, String kapanisJson, String oncekiJson,
            String acilisJson, byte[] veriAnahtari, String kisaAd) {
        if (kasaJson == null) {
            return null;
        }
        try {
            JSONObject ko = new JSONObject(kasaJson);
            JSONArray hd = ko.optJSONArray("hareketler");
            if (hd == null) {
                return null;
            }
            String sunucuGunu = metin(ko, "kasa_gunu");
            List<Hareket> hl = new ArrayList<>();
            for (int i = 0; i < hd.length(); i++) {
                JSONObject r = hd.optJSONObject(i);
                if (r != null) {
                    hl.add(hareketCoz(r, veriAnahtari, kisaAd));
                }
            }
            Kapanis kp = tekKapanisOku(kapanisJson, veriAnahtari, kisaAd);
            Kapanis onceki = oncekiKapanisOku(oncekiJson, veriAnahtari, kisaAd);
            Acilis ac = tekAcilisOku(acilisJson, veriAnahtari, kisaAd);
            return new KasaModel(gun, sunucuGunu, hl, kp, onceki, ac);
        } catch (Exception e) {
            return null;
        }
    }

    private static Acilis tekAcilisOku(String json, byte[] anahtar, String kisaAd) {
        if (json == null || json.trim().isEmpty()) {
            return null;
        }
        try {
            JSONObject o = new JSONObject(json);
            if (!o.has("acilis")) {
                return o.has("gun") && o.has("veri_sifreli") ? acilisCoz(o, anahtar, kisaAd) : null;
            }
            JSONObject r = o.optJSONObject("acilis");
            return r == null ? null : acilisCoz(r, anahtar, kisaAd);
        } catch (Exception e) {
            return null;
        }
    }

    private static Kapanis tekKapanisOku(String json, byte[] anahtar, String kisaAd) {
        if (json == null || json.trim().isEmpty()) {
            return null;
        }
        try {
            JSONObject o = new JSONObject(json);
            if (!o.has("kapanis")) {
                return o.has("gun") ? kapanisCoz(o, anahtar, kisaAd) : null;
            }
            JSONObject r = o.optJSONObject("kapanis");
            return r == null ? null : kapanisCoz(r, anahtar, kisaAd);
        } catch (Exception e) {
            return null;
        }
    }

    private static Kapanis oncekiKapanisOku(String json, byte[] anahtar, String kisaAd) {
        if (json == null || json.trim().isEmpty()) {
            return null;
        }
        try {
            JSONObject o = new JSONObject(json);
            JSONArray d = o.optJSONArray("kapanislar");
            if (d == null || d.length() == 0) {
                return null;
            }
            JSONObject r = d.optJSONObject(0);
            return r == null ? null : kapanisCoz(r, anahtar, kisaAd);
        } catch (Exception e) {
            return null;
        }
    }

    static Hareket hareketCoz(JSONObject r, byte[] anahtar, String kisaAd) {
        String op = metin(r, "op_id");
        JSONObject n = FabrikaAnahtari.kayitCoz(anahtar, kisaAd, "kasa_hareket", op, metin(r, "veri_sifreli"));
        return new Hareket(r, n);
    }

    static Kapanis kapanisCoz(JSONObject r, byte[] anahtar, String kisaAd) {
        String gun = metin(r, "gun");
        String op = kapanisOpu(gun);
        JSONObject n = FabrikaAnahtari.kayitCoz(anahtar, kisaAd, "gun_kapanis", op, metin(r, "veri_sifreli"));
        return new Kapanis(r, n);
    }

    static Acilis acilisCoz(JSONObject r, byte[] anahtar, String kisaAd) {
        String gun = metin(r, "gun");
        String op = acilisOpu(gun);
        JSONObject n = FabrikaAnahtari.kayitCoz(anahtar, kisaAd, "kasa_acilis", op, metin(r, "veri_sifreli"));
        return new Acilis(r, n);
    }

    // ================================================================== kasaHesap.js karşılıkları

    /** Kapanış satırının AAD op_id'si: "kapanis|" + gün. */
    static String kapanisOpu(String gun) {
        return "kapanis|" + gun;
    }

    /** Gün içi açılış devri (kasa_acilis) satırının AAD op_id'si: "kasa_acilis|" + gün. */
    static String acilisOpu(String gun) {
        return "kasa_acilis|" + gun;
    }

    /** Cari satırından türeyen kasa satırının op_id'si: cariOp + "-k". */
    static String kasaOpu(String cariOp) {
        return cariOp + "-k";
    }

    /** Hesaba giren satır mı: çözülebilmiş, iptal edilmemiş, yönü (G/C), şekli ve tutarı geçerli. */
    static boolean sayilirMi(Hareket s) {
        if (s == null || s.cozulemedi || s.iptal) {
            return false;
        }
        boolean yonGecerli = YON_GIRIS.equals(s.yon) || YON_CIKIS.equals(s.yon);
        return yonGecerli && s.tutarGecerli && SEKIL_ADLARI.containsKey(s.sekil);
    }

    /** Bir günün kasa toplamları (iptaller ve çözülemeyenler hariç; kuruş tamsayı). */
    static GunToplami gunToplami(List<Hareket> satirlar) {
        GunToplami t = new GunToplami();
        if (satirlar != null) {
            for (Hareket s : satirlar) {
                if (s != null && s.iptal) {
                    t.iptal++;
                    continue;
                }
                if (s != null && s.cozulemedi) {
                    t.cozulemeyen++;
                    continue;
                }
                if (!sayilirMi(s)) {
                    continue;
                }
                SekilToplam taraf = YON_GIRIS.equals(s.yon) ? t.giris : t.cikis;
                taraf.ekle(s.sekil, s.tutarKurus);
                if (YON_CIKIS.equals(s.yon)) {
                    String kat = s.kategori == null || s.kategori.isEmpty() ? "diger" : s.kategori;
                    Long once = t.kategoriler.get(kat);
                    t.kategoriler.put(kat, (once == null ? 0L : once) + s.tutarKurus);
                }
                t.sayilan++;
            }
        }
        t.net = t.giris.toplam - t.cikis.toplam;
        t.nakitGiris = t.giris.nakit;
        t.nakitCikis = t.cikis.nakit;
        return t;
    }

    /** Kategori toplamları büyükten küçüğe (eşitte Türkçe ada göre). */
    static List<KategoriToplam> kategoriListesi(Map<String, Long> kategoriler) {
        List<KategoriToplam> l = new ArrayList<>();
        if (kategoriler == null) {
            return l;
        }
        for (Map.Entry<String, Long> e : kategoriler.entrySet()) {
            String kat = e.getKey();
            long kurus = e.getValue() == null ? 0L : e.getValue();
            l.add(new KategoriToplam(kat, kategoriAdi(kat), kurus));
        }
        final Collator tr = Collator.getInstance(TR);
        Collections.sort(l, new Comparator<KategoriToplam>() {
            @Override
            public int compare(KategoriToplam a, KategoriToplam b) {
                int c = Long.compare(b.kurus, a.kurus);
                if (c != 0) {
                    return c;
                }
                return tr.compare(a.ad, b.ad);
            }
        });
        return l;
    }

    /** Devir: seçilen günden ÖNCEKİ en yeni kapanışın sayılan nakdi; yoksa null. */
    static Devir devirBul(List<Kapanis> kapanislar, String gun) {
        if (kapanislar == null || gun == null) {
            return null;
        }
        Kapanis en = null;
        for (Kapanis k : kapanislar) {
            if (k == null || k.gun == null || k.gun.compareTo(gun) >= 0) {
                continue;
            }
            if (en == null || k.gun.compareTo(en.gun) > 0) {
                en = k;
            }
        }
        if (en == null) {
            return null;
        }
        if (en.cozulemedi || !en.sayilanGecerli) {
            return new Devir(en.gun, true, null);
        }
        return new Devir(en.gun, false, en.sayilanKurus);
    }

    /**
     * Bir günün geçerli açılış devri (kasaHesap.js gunDevriBul): önce o günün kasa_acilis kaydı;
     * yoksa önceki gün kapanışının sayılan nakdi. Açılış kaydı var ama çözülemiyorsa önceki kapanışa
     * düşülmez: cozulemedi=true döner.
     */
    static Devir gunDevriBul(Acilis acilis, List<Kapanis> oncekiKapanislar, String gun) {
        if (acilis != null && gun != null && gun.equals(acilis.gun)) {
            if (acilis.cozulemedi || !acilis.devirGecerli) {
                return new Devir(gun, true, null, DEVIR_KAYNAK_ACILIS);
            }
            return new Devir(gun, false, acilis.devirKurus, DEVIR_KAYNAK_ACILIS);
        }
        Devir onceki = devirBul(oncekiKapanislar, gun);
        if (onceki == null) {
            return null;
        }
        return new Devir(onceki.gun, onceki.cozulemedi, onceki.devir, DEVIR_KAYNAK_KAPANIS);
    }

    /** Beklenen nakit = devir + nakit giriş − nakit çıkış (iptaller hariç). */
    static long beklenenNakit(long devirKurus, GunToplami toplam) {
        long g = toplam == null ? 0L : toplam.nakitGiris;
        long c = toplam == null ? 0L : toplam.nakitCikis;
        return devirKurus + g - c;
    }

    /** Nakit farkı = sayılan − beklenen (eksi: kasada eksik var). */
    static long nakitFarki(long sayilanKurus, long beklenenKurus) {
        return sayilanKurus - beklenenKurus;
    }

    /** Kasadaki nakit (tahmini); devir bilinmiyorsa ya da çözülemediyse null. */
    static Long kasadakiNakit(Devir devir, GunToplami toplam) {
        if (devir == null || devir.cozulemedi || devir.devir == null) {
            return null;
        }
        return beklenenNakit(devir.devir, toplam);
    }

    /** Devir zinciri: açılış devrinden başlayıp günleri sırayla hesaplar. */
    static List<ZincirSatiri> devirZinciri(long acilisDevriKurus, List<GunVerisi> gunler) {
        List<ZincirSatiri> sonuc = new ArrayList<>();
        long devir = acilisDevriKurus;
        if (gunler == null) {
            return sonuc;
        }
        for (GunVerisi g : gunler) {
            GunToplami t = gunToplami(g.satirlar);
            long beklenen = beklenenNakit(devir, t);
            long sayilan = g.sayilanKurus;
            sonuc.add(new ZincirSatiri(g.gun, devir, t.nakitGiris, t.nakitCikis, beklenen, sayilan, nakitFarki(sayilan, beklenen)));
            devir = sayilan;
        }
        return sonuc;
    }

    // ------------------------------------------------------------------ kasa günü (05:00 sınırı)

    /** Kasa günü (YYYY-AA-GG): Türkiye saatinden gün başlangıcı (varsayılan 05:00) çıkarılınca kalan takvim günü. */
    static String kasaGunu(long ms, String baslangic) {
        long kaydir = baslangicDakikasi(baslangic) * DAKIKA_MS;
        return isoTarih(ms + TR_OFFSET_MS - kaydir);
    }

    /** Bir kasa gününün başladığı an (ms): "2026-12-05" + 05:00 Türkiye. */
    static long kasaGunuBasi(String gun, String baslangic) {
        return gunMilis(gun) - TR_OFFSET_MS + baslangicDakikasi(baslangic) * DAKIKA_MS;
    }

    /** n gün önceki / sonraki kasa günü (YYYY-AA-GG). */
    static String gunKaydir(String gun, int n) {
        return isoTarih(gunMilis(gun) + n * GUN_MS);
    }

    private static int baslangicDakikasi(String baslangic) {
        if (baslangic == null || !baslangic.matches("([01][0-9]|2[0-3]):[0-5][0-9]")) {
            return 5 * 60;
        }
        int saat = Integer.parseInt(baslangic.substring(0, 2));
        int dk = Integer.parseInt(baslangic.substring(3, 5));
        return saat * 60 + dk;
    }

    private static long gunMilis(String gun) {
        if (gun == null || !gun.matches("\\d{4}-\\d{2}-\\d{2}")) {
            return 0L;
        }
        Calendar c = Calendar.getInstance(UTC);
        c.clear();
        c.set(Integer.parseInt(gun.substring(0, 4)),
                Integer.parseInt(gun.substring(5, 7)) - 1,
                Integer.parseInt(gun.substring(8, 10)),
                0, 0, 0);
        return c.getTimeInMillis();
    }

    private static String isoTarih(long ms) {
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT);
        f.setTimeZone(UTC);
        return f.format(new Date(ms));
    }

    // ------------------------------------------------------------------ süzgeçler ve etiketler

    /** Süzgeç: hepsi; girisler (yön G); masraflar (MASRAF kaynaklı); nakit; kart; banka (havale + kart). */
    static List<Hareket> kasaSuz(List<Hareket> satirlar, String filtre) {
        List<Hareket> out = new ArrayList<>();
        if (satirlar == null) {
            return out;
        }
        for (Hareket s : satirlar) {
            if (s == null) {
                continue;
            }
            if ("girisler".equals(filtre)) {
                if (YON_GIRIS.equals(s.yon)) {
                    out.add(s);
                }
            } else if ("masraflar".equals(filtre)) {
                if (KAYNAK_MASRAF.equals(s.kaynak)) {
                    out.add(s);
                }
            } else if ("nakit".equals(filtre)) {
                if ("nakit".equals(s.sekil)) {
                    out.add(s);
                }
            } else if ("kart".equals(filtre)) {
                if ("kart".equals(s.sekil)) {
                    out.add(s);
                }
            } else if ("banka".equals(filtre)) {
                if ("havale".equals(s.sekil) || "kart".equals(s.sekil)) {
                    out.add(s);
                }
            } else {
                out.add(s);
            }
        }
        return out;
    }

    /** Yeniden eskiye sıralı (id azalan) kopya. */
    static List<Hareket> yenidenEskiye(List<Hareket> satirlar) {
        List<Hareket> l = new ArrayList<>(satirlar);
        Collections.sort(l, new Comparator<Hareket>() {
            @Override
            public int compare(Hareket a, Hareket b) {
                return Long.compare(b.id, a.id);
            }
        });
        return l;
    }

    /** Masraf kategorileri listesi (ekran sırasıyla). */
    static List<String> masrafKategoriAnahtarlari() {
        return new ArrayList<>(MASRAF_KATEGORILERI.keySet());
    }

    static String kategoriAdi(String kategori) {
        String ad = MASRAF_KATEGORILERI.get(kategori);
        if (ad != null) {
            return ad;
        }
        String ozel = OZEL_KATEGORILER.get(kategori);
        return ozel != null ? ozel : "Diğer";
    }

    static String sekilAdi(String sekil) {
        String ad = SEKIL_ADLARI.get(sekil);
        return ad != null ? ad : "—";
    }

    static String filtreAdi(String filtre) {
        String ad = FILTRE_ADLARI.get(filtre);
        return ad != null ? ad : "Hepsi";
    }

    static String turAdi(Hareket s) {
        if (s == null) {
            return "Kasa";
        }
        if (KAYNAK_CARI.equals(s.kaynak)) {
            return "duzeltme".equals(s.kategori) ? "Düzeltme" : "Tahsilat";
        }
        return KAYNAK_GIRIS.equals(s.kaynak) ? "Giriş" : "Masraf";
    }

    /** kasaDefteri.js satirMetni ile uyumlu başlık ve alt bilgi. */
    static SatirMetni satirMetni(Hareket s, Map<Long, String> ureticiAdlari) {
        if (s == null || s.cozulemedi) {
            String kim = s == null || s.kullaniciAdi == null ? "" : s.kullaniciAdi;
            return new SatirMetni("(bu telefondaki anahtarla okunamadı)", kim);
        }
        String ad = "";
        if (KAYNAK_CARI.equals(s.kaynak)) {
            String bulunan = s.ureticiId != null && ureticiAdlari != null ? ureticiAdlari.get(s.ureticiId) : null;
            ad = bulunan != null && !bulunan.isEmpty() ? bulunan : "üretici";
        }
        String ana = kategoriAdi(s.kategori);
        String alt = s.kullaniciAdi == null ? "" : s.kullaniciAdi;
        if (KAYNAK_CARI.equals(s.kaynak) && "duzeltme".equals(s.kategori)) {
            ana = "Tahsilat düzeltmesi · " + ad + (s.sebep.isEmpty() ? "" : " (" + s.sebep + ")");
            alt = "otomatik (ters kayıt)";
        } else if (KAYNAK_CARI.equals(s.kaynak)) {
            ana = "Cari tahsilat · " + ad;
            alt = s.aciklama.contains("teslim") ? "otomatik (teslim)" : "otomatik";
        } else if (KAYNAK_GIRIS.equals(s.kaynak)) {
            ana = "Diğer giriş" + (s.aciklama.isEmpty() ? "" : " · " + s.aciklama);
        } else if (!s.aciklama.isEmpty()) {
            ana = ana + " · " + s.aciklama;
        }
        if (s.iptal) {
            String sebepEk = s.iptalSebep.isEmpty() ? "" : ": " + s.iptalSebep;
            alt = "iptal" + sebepEk + (alt.isEmpty() ? "" : " · " + alt);
        }
        return new SatirMetni(ana, alt);
    }

    // ------------------------------------------------------------------ biçimleyiciler (tr-TR)

    /** "+50 TL", "−50 TL", "0 TL". */
    static String farkYaz(long kurus) {
        if (kurus == 0L) {
            return "0 TL";
        }
        if (kurus > 0L) {
            return "+" + CariModel.tlYaz(kurus);
        }
        return CariModel.tlYaz(kurus);
    }

    /** "+3.000 TL" / "−1.800 TL" / "—". */
    static String yonluTlYaz(Hareket s) {
        if (s == null || s.cozulemedi) {
            return "—";
        }
        String isaret = YON_GIRIS.equals(s.yon) ? "+" : "−";
        return isaret + CariModel.tlYaz(s.tutarKurus);
    }

    /** Kısa tarih "5 Aralık". */
    static String kisaGunYazisi(String gun) {
        if (gun == null || !gun.matches("\\d{4}-\\d{2}-\\d{2}")) {
            return gun == null ? "" : gun;
        }
        SimpleDateFormat f = new SimpleDateFormat("d MMMM", TR);
        f.setTimeZone(UTC);
        return f.format(new Date(gunMilis(gun)));
    }

    /** Türkiye saatiyle "HH:mm". */
    static String saatYaz(long ms) {
        SimpleDateFormat f = new SimpleDateFormat("HH:mm", Locale.ROOT);
        f.setTimeZone(TR_SAAT);
        return f.format(new Date(ms));
    }

    // ------------------------------------------------------------------ JSON yardımcıları

    private static Long tamKurus(Object v) {
        if (!(v instanceof Number)) {
            return null;
        }
        double d = ((Number) v).doubleValue();
        if (Double.isNaN(d) || Double.isInfinite(d) || d != Math.rint(d) || Math.abs(d) > MAX_SAFE_INT) {
            return null;
        }
        return ((Number) v).longValue();
    }

    private static long kurusAl(Object v) {
        Long n = tamKurus(v);
        if (n != null) {
            return n;
        }
        return Math.round(CariModel.jsSayi(v));
    }

    private static String metin(JSONObject o, String ad) {
        if (o == null || !o.has(ad) || o.isNull(ad)) {
            return null;
        }
        Object v = o.opt(ad);
        return v instanceof String ? (String) v : null;
    }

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
            return d == 0 ? "" : BigDecimal.valueOf(d).stripTrailingZeros().toPlainString();
        }
        return String.valueOf(v);
    }

    private static long uzun(JSONObject o, String ad) {
        return Math.round(CariModel.jsSayi(o == null ? null : o.opt(ad)));
    }

    private static Long kimlik(JSONObject o, String ad) {
        if (o == null) {
            return null;
        }
        Object v = o.opt(ad);
        if (v == null || JSONObject.NULL.equals(v)) {
            return null;
        }
        long n = Math.round(CariModel.jsSayi(v));
        return n == 0L ? null : n;
    }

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
