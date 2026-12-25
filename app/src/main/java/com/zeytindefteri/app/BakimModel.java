package com.zeytindefteri.app;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * T13 — Yağhane makine sayaçları ve son bakım/arıza kayıtları modeli (saf Java; Android sınıfı yok).
 * Şifreli bakım kayıtları yalnızca bellekte FabrikaAnahtari ile çözülür; diske yazılmaz.
 */
final class BakimModel {
    static final String TABLO_KAYIT = "bakim_kayit";
    static final String TUR_PERIYODIK = "PERIYODIK";
    static final String TUR_ARIZA = "ARIZA";
    static final String TUR_PARCA = "PARCA";

    static final class Makine {
        final long id;
        final String ad;
        final String tur;
        final double periyotSaat;
        final double sayacBazSaat;
        final double sonBakimSaat;
        final double guncelSaat;
        final double kalanSaat;
        final int dolulukYuzde;
        final boolean uyari;
        final boolean aktif;
        final int surum;

        Makine(long id, String ad, String tur, double periyotSaat, double sayacBazSaat,
                double sonBakimSaat, double guncelSaat, double kalanSaat, int dolulukYuzde,
                boolean uyari, boolean aktif, int surum) {
            this.id = id;
            this.ad = ad == null ? "" : ad;
            this.tur = tur == null ? "DIGER" : tur;
            this.periyotSaat = periyotSaat;
            this.sayacBazSaat = sayacBazSaat;
            this.sonBakimSaat = sonBakimSaat;
            this.guncelSaat = guncelSaat;
            this.kalanSaat = kalanSaat;
            this.dolulukYuzde = dolulukYuzde;
            this.uyari = uyari;
            this.aktif = aktif;
            this.surum = surum;
        }

        double bakimdanBeri() {
            return Math.max(0.0, guncelSaat - sonBakimSaat);
        }

        boolean asildi() {
            return aktif && bakimdanBeri() >= periyotSaat;
        }

        boolean sari() {
            return aktif && !uyari && dolulukYuzde >= 80;
        }

        String durumMetni() {
            if (!aktif) {
                return "Pasif";
            }
            if (asildi()) {
                double fark = Math.max(0.0, bakimdanBeri() - periyotSaat);
                return "Bakım zamanı geldi (" + KokpitModel.sayiYaz(fark, 0, 1) + " saat aştı)";
            }
            if (uyari) {
                return "Bakıma " + KokpitModel.sayiYaz(kalanSaat, 0, 1) + " saat kaldı";
            }
            return "Normal (" + KokpitModel.sayiYaz(kalanSaat, 0, 1) + " saat kaldı)";
        }
    }

    static final class Kayit {
        final long id;
        final long makineId;
        final String makineAd;
        final long zaman;
        final String tur;
        final int durusDk;
        final String opId;
        final boolean iptal;
        final String kasaOpId;
        final boolean cozulemedi;
        final String yapilanIs;
        final String degisenParca;
        final String ustaAdi;
        final long tutarKurus;
        final String not;
        final String iptalSebep;

        Kayit(long id, long makineId, String makineAd, long zaman, String tur, int durusDk,
                String opId, boolean iptal, String kasaOpId, boolean cozulemedi, String yapilanIs,
                String degisenParca, String ustaAdi, long tutarKurus, String not, String iptalSebep) {
            this.id = id;
            this.makineId = makineId;
            this.makineAd = makineAd == null ? "" : makineAd;
            this.zaman = zaman;
            this.tur = tur == null ? TUR_PERIYODIK : tur;
            this.durusDk = durusDk;
            this.opId = opId;
            this.iptal = iptal;
            this.kasaOpId = kasaOpId;
            this.cozulemedi = cozulemedi;
            this.yapilanIs = yapilanIs;
            this.degisenParca = degisenParca;
            this.ustaAdi = ustaAdi;
            this.tutarKurus = tutarKurus;
            this.not = not;
            this.iptalSebep = iptalSebep;
        }
    }

    final boolean bakimAcik;
    final double hatCalismaSaat;
    final List<Makine> makineler;
    final List<Kayit> kayitlar;
    final int cozulemeyen;

    private BakimModel(boolean bakimAcik, double hatCalismaSaat, List<Makine> makineler,
            List<Kayit> kayitlar, int cozulemeyen) {
        this.bakimAcik = bakimAcik;
        this.hatCalismaSaat = hatCalismaSaat;
        this.makineler = Collections.unmodifiableList(makineler);
        this.kayitlar = Collections.unmodifiableList(kayitlar);
        this.cozulemeyen = cozulemeyen;
    }

    /** Anahtar olmadan yapı doğrulaması ve sayaç okuma (kayıt içerikleri çözülemez). */
    static BakimModel oku(String json) {
        return kur(json, null, null);
    }

    /** Ham /api/yaghane/bakim JSON'undan modeli bellekte kurar; şifreli kayıtları anahtarla çözer. */
    static BakimModel kur(String json, byte[] anahtar, String kisaAd) {
        if (json == null) {
            return null;
        }
        try {
            JSONObject o = new JSONObject(json);
            if (!o.has("bakim_acik") && !o.has("makineler")) {
                return null;
            }
            boolean acik = KokpitModel.dogru(o, "bakim_acik");
            Double hat = KokpitModel.sayi(o, "hat_calisma_saat");
            double hatSaat = hat == null ? 0.0 : hat;
            List<Makine> ms = makineleriOku(o.optJSONArray("makineler"));
            int[] eksik = new int[1];
            List<Kayit> ks = kayitlariOku(o.optJSONArray("kayitlar"), anahtar, kisaAd, eksik);
            return new BakimModel(acik, hatSaat, ms, ks, eksik[0]);
        } catch (Exception e) {
            return null;
        }
    }

    private static List<Makine> makineleriOku(JSONArray dizi) {
        List<Makine> l = new ArrayList<>();
        if (dizi == null) {
            return l;
        }
        for (int i = 0; i < dizi.length(); i++) {
            JSONObject x = dizi.optJSONObject(i);
            if (x == null) {
                continue;
            }
            long id = KokpitModel.uzun(x, "id", 0);
            String ad = KokpitModel.metin(x, "ad");
            String tur = KokpitModel.metin(x, "tur");
            double periyot = d(x, "periyot_saat", 500.0);
            double baz = d(x, "sayac_baz_saat", 0.0);
            double son = d(x, "son_bakim_saat", 0.0);
            double guncel = d(x, "guncel_saat", baz);
            double kalan = d(x, "kalan_saat", Math.max(0.0, periyot - Math.max(0.0, guncel - son)));
            int yuzde = (int) KokpitModel.uzun(x, "doluluk_yuzde", 0);
            boolean uyari = KokpitModel.dogru(x, "uyari");
            boolean aktif = !x.has("aktif") || KokpitModel.uzun(x, "aktif", 1) == 1;
            int surum = (int) KokpitModel.uzun(x, "surum", 1);
            l.add(new Makine(id, ad, tur, periyot, baz, son, guncel, kalan, yuzde, uyari, aktif, surum));
        }
        return l;
    }

    private static List<Kayit> kayitlariOku(JSONArray dizi, byte[] anahtar, String kisaAd, int[] eksik) {
        List<Kayit> l = new ArrayList<>();
        if (dizi == null) {
            return l;
        }
        for (int i = 0; i < dizi.length(); i++) {
            JSONObject x = dizi.optJSONObject(i);
            if (x == null) {
                continue;
            }
            long id = KokpitModel.uzun(x, "id", 0);
            long makineId = KokpitModel.uzun(x, "makine_id", 0);
            String makineAd = KokpitModel.metin(x, "makine_ad");
            long zaman = KokpitModel.uzun(x, "zaman", 0);
            String tur = KokpitModel.metin(x, "tur");
            int durusDk = (int) KokpitModel.uzun(x, "durus_dk", 0);
            String opId = KokpitModel.metin(x, "op_id");
            boolean iptal = KokpitModel.dogru(x, "iptal");
            String kasaOpId = KokpitModel.metin(x, "kasa_op_id");
            String sifreli = KokpitModel.metin(x, "veri_sifreli");
            JSONObject acik = (anahtar == null || kisaAd == null || opId == null || sifreli == null)
                    ? null
                    : FabrikaAnahtari.kayitCoz(anahtar, kisaAd, TABLO_KAYIT, opId, sifreli);
            boolean cozulemedi = acik == null;
            if (cozulemedi) {
                eksik[0]++;
                l.add(new Kayit(id, makineId, makineAd, zaman, tur, durusDk, opId, iptal, kasaOpId,
                        true, null, null, null, 0L, null, null));
            } else {
                String yapilan = KokpitModel.metin(acik, "yapilan_is");
                String parca = KokpitModel.metin(acik, "degisen_parca");
                String usta = KokpitModel.metin(acik, "usta_adi");
                long tutar = KokpitModel.uzun(acik, "tutar_kurus", 0L);
                String not = KokpitModel.metin(acik, "not");
                String iptalSebep = KokpitModel.metin(acik, "iptal_sebep");
                l.add(new Kayit(id, makineId, makineAd, zaman, tur, durusDk, opId, iptal, kasaOpId,
                        false, yapilan, parca, usta, tutar, not, iptalSebep));
            }
        }
        return l;
    }

    private static double d(JSONObject o, String ad, double varsayilan) {
        Double s = KokpitModel.sayi(o, ad);
        return s == null ? varsayilan : s;
    }

    int yaklasanSayi() {
        int n = 0;
        for (int i = 0; i < makineler.size(); i++) {
            Makine m = makineler.get(i);
            if (m.aktif && m.uyari) {
                n++;
            }
        }
        return n;
    }

    List<Kayit> sonKayitlar(int enCok) {
        int sinir = Math.max(0, Math.min(enCok, kayitlar.size()));
        return kayitlar.subList(0, sinir);
    }

    static String turAdi(String tur) {
        if (TUR_ARIZA.equals(tur)) {
            return "Arıza";
        }
        if (TUR_PARCA.equals(tur)) {
            return "Parça değişimi";
        }
        if (TUR_PERIYODIK.equals(tur)) {
            return "Periyodik";
        }
        return tur == null || tur.isEmpty() ? KokpitModel.YOK : tur;
    }

    static String makineTuruAdi(String tur) {
        if ("KIRICI".equals(tur)) {
            return "Kırıcı";
        }
        if ("MALAKSOR".equals(tur)) {
            return "Malaksör";
        }
        if ("DEKANTOR".equals(tur)) {
            return "Dekantör";
        }
        if ("SEPARATOR".equals(tur)) {
            return "Separatör";
        }
        if ("KANTAR".equals(tur)) {
            return "Kantar";
        }
        return "Diğer";
    }

    static String sureYazisi(int dk) {
        if (dk <= 0) {
            return KokpitModel.YOK;
        }
        int sa = dk / 60;
        int kal = dk % 60;
        if (sa == 0) {
            return dk + " dk";
        }
        if (kal == 0) {
            return sa + " sa";
        }
        return sa + " sa " + kal + " dk";
    }
}
