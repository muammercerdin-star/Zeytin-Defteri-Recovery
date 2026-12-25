package com.zeytindefteri.app;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * T5 — Yağ deposu, teneke/bidon ambalaj stoğu ve günlük pirina için saf Java modeli (android.* içermez).
 * Önbellekte tutulan ham sunucu JSON'larını (/depo, /ambalaj, /pirina) bellekte okur; diske hiçbir şey yazmaz.
 */
final class DepoModel {
    static final String TUR_HAK = "HAK";
    static final String TUR_ALIM = "ALIM";
    static final String TUR_EMANET = "EMANET";
    static final String TUR_DIGER = "DIGER";
    static final String AMB_TENEKE16 = "TENEKE16";
    static final String AMB_BIDON5 = "BIDON5";
    static final String AMB_BIDON_YESIL = "BIDON_YESIL";
    static final String AMB_DIGER = "DIGER";
    static final int BIDON_YESIL_VARSAYILAN_ESIK = 10;
    static final double TANK_UYARI_ESIK = 90.0;

    static final class Tank {
        final long id;
        final String ad;
        final String tur;
        final double kapasiteLt;
        final double doluLt;
        final float dolulukYuzde;
        final boolean aktif;
        final boolean uyari;

        Tank(long id, String ad, String tur, double kapasiteLt, double doluLt,
                float dolulukYuzde, boolean aktif, boolean uyari) {
            this.id = id;
            this.ad = ad == null ? "" : ad;
            this.tur = tur == null ? TUR_DIGER : tur;
            this.kapasiteLt = kapasiteLt;
            this.doluLt = doluLt;
            this.dolulukYuzde = dolulukYuzde;
            this.aktif = aktif;
            this.uyari = uyari;
        }
    }

    static final class EmanetSatir {
        final long ureticiId;
        final double girisLt;
        final double cikisLt;
        final double bakiyeLt;

        EmanetSatir(long ureticiId, double girisLt, double cikisLt, double bakiyeLt) {
            this.ureticiId = ureticiId;
            this.girisLt = girisLt;
            this.cikisLt = cikisLt;
            this.bakiyeLt = bakiyeLt;
        }
    }

    static final class AmbalajDurum {
        final String tur;
        final int giris;
        final int cikis;
        final int mevcut;
        final Integer esik;
        final boolean uyari;

        AmbalajDurum(String tur, int giris, int cikis, int mevcut, Integer esik, boolean uyari) {
            this.tur = tur;
            this.giris = giris;
            this.cikis = cikis;
            this.mevcut = mevcut;
            this.esik = esik;
            this.uyari = uyari;
        }

        boolean hareketVar() {
            return giris > 0 || cikis > 0 || mevcut != 0;
        }
    }

    static final class PirinaGun {
        final String gun;
        final double ton;

        PirinaGun(String gun, double ton) {
            this.gun = gun == null ? "" : gun;
            this.ton = ton;
        }
    }

    final boolean kasaAcik;
    final List<Tank> tanklar;
    final List<EmanetSatir> emanetler;
    final double emanetToplamLt;
    final AmbalajDurum teneke16;
    final AmbalajDurum bidon5;
    final AmbalajDurum bidonYesil;
    final AmbalajDurum digerAmbalaj;
    final String pirinaBugun;
    final double pirinaBugunTon;
    final double pirinaToplamTon;
    final List<PirinaGun> pirinaGunler;

    private DepoModel(boolean kasaAcik, List<Tank> tanklar, List<EmanetSatir> emanetler, double emanetToplamLt,
            AmbalajDurum teneke16, AmbalajDurum bidon5, AmbalajDurum bidonYesil, AmbalajDurum digerAmbalaj,
            String pirinaBugun, double pirinaBugunTon, double pirinaToplamTon, List<PirinaGun> pirinaGunler) {
        this.kasaAcik = kasaAcik;
        this.tanklar = Collections.unmodifiableList(tanklar);
        this.emanetler = Collections.unmodifiableList(emanetler);
        this.emanetToplamLt = emanetToplamLt;
        this.teneke16 = teneke16;
        this.bidon5 = bidon5;
        this.bidonYesil = bidonYesil;
        this.digerAmbalaj = digerAmbalaj;
        this.pirinaBugun = pirinaBugun == null ? "" : pirinaBugun;
        this.pirinaBugunTon = pirinaBugunTon;
        this.pirinaToplamTon = pirinaToplamTon;
        this.pirinaGunler = Collections.unmodifiableList(pirinaGunler);
    }

    static boolean depoGecerli(String json) {
        if (json == null) {
            return false;
        }
        try {
            JSONObject o = new JSONObject(json);
            return o.optJSONArray("tanklar") != null;
        } catch (Exception e) {
            return false;
        }
    }

    static boolean ambalajGecerli(String json) {
        if (json == null) {
            return false;
        }
        try {
            JSONObject o = new JSONObject(json);
            return o.optJSONObject("stok") != null;
        } catch (Exception e) {
            return false;
        }
    }

    static boolean pirinaGecerli(String json) {
        if (json == null) {
            return false;
        }
        try {
            JSONObject o = new JSONObject(json);
            return o.optJSONArray("gunler") != null;
        } catch (Exception e) {
            return false;
        }
    }

    static DepoModel oku(String depoJson, String ambalajJson, String pirinaJson) {
        if (depoJson == null) {
            return null;
        }
        try {
            JSONObject d = new JSONObject(depoJson);
            JSONArray tankDizisi = d.optJSONArray("tanklar");
            if (tankDizisi == null) {
                return null;
            }
            boolean kasaAcik = d.optBoolean("kasa_acik", false);
            List<Tank> tanklar = new ArrayList<>();
            for (int i = 0; i < tankDizisi.length(); i++) {
                JSONObject t = tankDizisi.optJSONObject(i);
                if (t != null) {
                    tanklar.add(tankOku(t));
                }
            }
            List<EmanetSatir> emanetler = new ArrayList<>();
            JSONArray emDizisi = d.optJSONArray("emanetler");
            if (emDizisi != null) {
                for (int i = 0; i < emDizisi.length(); i++) {
                    JSONObject e = emDizisi.optJSONObject(i);
                    if (e != null) {
                        emanetler.add(emanetOku(e));
                    }
                }
            }
            Double emTop = KokpitModel.sayi(d, "emanet_toplam_lt");
            double emanetToplam = emTop == null ? 0.0 : Math.max(0.0, emTop);

            AmbalajDurum t16 = new AmbalajDurum(AMB_TENEKE16, 0, 0, 0, 20, false);
            AmbalajDurum b5 = new AmbalajDurum(AMB_BIDON5, 0, 0, 0, 20, false);
            AmbalajDurum bYesil = null;
            AmbalajDurum diger = new AmbalajDurum(AMB_DIGER, 0, 0, 0, null, false);
            if (ambalajJson != null) {
                JSONObject a = new JSONObject(ambalajJson);
                JSONObject stok = a.optJSONObject("stok");
                if (stok != null) {
                    t16 = ambalajKalemiOku(AMB_TENEKE16, stok.optJSONObject(AMB_TENEKE16), 20);
                    b5 = ambalajKalemiOku(AMB_BIDON5, stok.optJSONObject(AMB_BIDON5), 20);
                    JSONObject yesilObj = stok.optJSONObject(AMB_BIDON_YESIL);
                    if (yesilObj != null) {
                        bYesil = ambalajKalemiOku(AMB_BIDON_YESIL, yesilObj, BIDON_YESIL_VARSAYILAN_ESIK);
                    }
                    diger = ambalajKalemiOku(AMB_DIGER, stok.optJSONObject(AMB_DIGER), null);
                }
            }

            String pBugun = "";
            double pBugunTon = 0.0;
            double pToplamTon = 0.0;
            List<PirinaGun> pGunler = new ArrayList<>();
            if (pirinaJson != null) {
                JSONObject p = new JSONObject(pirinaJson);
                String bg = KokpitModel.metin(p, "bugun");
                pBugun = bg == null ? "" : bg;
                Double bt = KokpitModel.sayi(p, "bugun_ton");
                pBugunTon = bt == null ? 0.0 : Math.max(0.0, bt);
                Double tt = KokpitModel.sayi(p, "toplam_ton");
                pToplamTon = tt == null ? 0.0 : Math.max(0.0, tt);
                JSONArray gd = p.optJSONArray("gunler");
                if (gd != null) {
                    for (int i = 0; i < gd.length(); i++) {
                        JSONObject g = gd.optJSONObject(i);
                        if (g != null) {
                            String gunAd = KokpitModel.metin(g, "gun");
                            Double tonD = KokpitModel.sayi(g, "ton");
                            double ton = tonD == null ? 0.0 : Math.max(0.0, tonD);
                            pGunler.add(new PirinaGun(gunAd, ton));
                        }
                    }
                }
            }
            return new DepoModel(kasaAcik, tanklar, emanetler, emanetToplam, t16, b5, bYesil, diger,
                    pBugun, pBugunTon, pToplamTon, pGunler);
        } catch (Exception e) {
            return null;
        }
    }

    private static Tank tankOku(JSONObject t) {
        long id = KokpitModel.uzun(t, "id", 0L);
        String ad = KokpitModel.metin(t, "ad");
        String tur = KokpitModel.metin(t, "tur");
        Double kap = KokpitModel.sayi(t, "kapasite_lt");
        double kapasite = kap == null ? 0.0 : Math.max(0.0, kap);
        Double doluD = KokpitModel.sayi(t, "dolu_lt");
        double dolu = doluD == null ? 0.0 : Math.max(0.0, doluD);
        Double yuzdeD = KokpitModel.sayi(t, "doluluk_yuzde");
        float yuzde;
        if (yuzdeD != null) {
            yuzde = yuzdeD.floatValue();
        } else if (kapasite > 0.0) {
            yuzde = (float) (Math.round((dolu / kapasite) * 1000.0) / 10.0);
        } else {
            yuzde = 0f;
        }
        boolean aktif = t.optInt("aktif", 1) == 1;
        boolean uyari = aktif && (t.optBoolean("uyari", false) || yuzde > TANK_UYARI_ESIK);
        return new Tank(id, ad, tur, kapasite, dolu, yuzde, aktif, uyari);
    }

    private static EmanetSatir emanetOku(JSONObject e) {
        long uid = KokpitModel.uzun(e, "uretici_id", 0L);
        Double g = KokpitModel.sayi(e, "giris_lt");
        Double c = KokpitModel.sayi(e, "cikis_lt");
        Double b = KokpitModel.sayi(e, "bakiye_lt");
        double giris = g == null ? 0.0 : g;
        double cikis = c == null ? 0.0 : c;
        double bakiye = b == null ? Math.max(0.0, giris - cikis) : b;
        return new EmanetSatir(uid, giris, cikis, bakiye);
    }

    private static AmbalajDurum ambalajKalemiOku(String tur, JSONObject k, Integer varsayilanEsik) {
        if (k == null) {
            return new AmbalajDurum(tur, 0, 0, 0, varsayilanEsik, false);
        }
        int giris = k.optInt("giris", 0);
        int cikis = k.optInt("cikis", 0);
        int mevcut = k.optInt("mevcut", giris - cikis);
        Double esikD = KokpitModel.sayi(k, "esik");
        Integer esik = varsayilanEsik;
        if (esikD != null) {
            esik = Integer.valueOf(esikD.intValue());
        } else if (k.has("esik") && k.isNull("esik")) {
            esik = null;
        }
        boolean hareketVar = giris > 0 || cikis > 0;
        boolean uyari = k.has("uyari")
                ? k.optBoolean("uyari", false)
                : (hareketVar && esik != null && esik > 0 && mevcut < esik);
        return new AmbalajDurum(tur, giris, cikis, mevcut, esik, uyari);
    }

    List<Tank> aktifTanklar() {
        List<Tank> sonuc = new ArrayList<>();
        for (Tank t : tanklar) {
            if (t.aktif) {
                sonuc.add(t);
            }
        }
        return sonuc;
    }

    double toplamDepoLt() {
        double toplam = 0.0;
        for (Tank t : tanklar) {
            if (t.aktif) {
                toplam += t.doluLt;
            }
        }
        return Math.round(toplam * 100.0) / 100.0;
    }

    int uyariSayisi() {
        int n = 0;
        for (Tank t : tanklar) {
            if (t.aktif && t.uyari) {
                n++;
            }
        }
        if (teneke16.uyari) {
            n++;
        }
        if (bidon5.uyari) {
            n++;
        }
        if (bidonYesil != null && bidonYesil.uyari) {
            n++;
        }
        return n;
    }

    /** Kokpit "Depodaki yağ" kartı için anlamlı stok verisi var mı. */
    boolean veriVar() {
        if (!aktifTanklar().isEmpty()) {
            return true;
        }
        if (emanetToplamLt > 0.0) {
            return true;
        }
        if (teneke16.hareketVar() || bidon5.hareketVar()) {
            return true;
        }
        if (bidonYesil != null && bidonYesil.hareketVar()) {
            return true;
        }
        return pirinaToplamTon > 0.0;
    }

    static String ambalajTuruAdi(String tur) {
        if (AMB_TENEKE16.equals(tur)) {
            return "16 lt teneke";
        }
        if (AMB_BIDON5.equals(tur)) {
            return "5 lt bidon";
        }
        if (AMB_BIDON_YESIL.equals(tur)) {
            return "Yeşil bidon";
        }
        return "Diğer";
    }

    static String turAdi(String tur) {
        if (TUR_HAK.equals(tur)) {
            return "Hak yağı";
        }
        if (TUR_ALIM.equals(tur)) {
            return "Alınan yağ";
        }
        if (TUR_EMANET.equals(tur)) {
            return "Emanet yağ";
        }
        return "Diğer";
    }

    static String litreYaz(double lt) {
        return KokpitModel.sayiYaz(lt, 0, 2) + " lt";
    }

    static String tonYaz(double ton) {
        return KokpitModel.sayiYaz(ton, 0, 2) + " ton";
    }
}
