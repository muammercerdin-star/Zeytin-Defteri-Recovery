package com.zeytindefteri.app;

import org.json.JSONObject;

/**
 * Patron uygulaması için salt okunur kantar tartım modeli (T8).
 * Kokpit yanıtındaki opsiyonel brüt, ara, dara ve kaynak alanlarını çözümler; yerel diske veri yazmaz.
 */
final class KantarModel {

    static final String KAYNAK_KANTAR = "KANTAR";
    static final String KAYNAK_ELLE = "ELLE";

    static final class Satir {
        final Double brutKg;
        final Double araKg;
        final Double daraKg;
        final String tartimKaynak;

        Satir(Double brutKg, Double araKg, Double daraKg, String tartimKaynak) {
            this.brutKg = brutKg;
            this.araKg = araKg;
            this.daraKg = daraKg;
            this.tartimKaynak = tartimKaynak;
        }

        boolean daraBekliyor() {
            return brutKg != null && daraKg == null;
        }

        boolean kantarKaydiMi() {
            return KAYNAK_KANTAR.equals(tartimKaynak);
        }
    }

    private KantarModel() {
    }

    /** Satır JSON'undan kantar alanlarını okur; hiçbir alan yoksa null döner. */
    static Satir oku(JSONObject s) {
        if (s == null) {
            return null;
        }
        Double brut = KokpitModel.sayi(s, "brut_kg");
        Double ara = KokpitModel.sayi(s, "ara_kg");
        Double dara = KokpitModel.sayi(s, "dara_kg");
        String kaynak = KokpitModel.metin(s, "tartim_kaynak");
        if (brut == null && ara == null && dara == null && kaynak == null) {
            return null;
        }
        return new Satir(brut, ara, dara, kaynak);
    }

    /** Defter satırının altında gösterilecek brüt / ara / dara özetini üretir; brüt yoksa null. */
    static String defterSatiri(Satir k) {
        if (k == null || k.brutKg == null) {
            return null;
        }
        StringBuilder sb = new StringBuilder();
        sb.append("Brüt ").append(KokpitModel.sayiYaz(k.brutKg, 0, 1));
        if (k.araKg != null) {
            sb.append(" · ara ").append(KokpitModel.sayiYaz(k.araKg, 0, 1));
        }
        if (k.daraKg != null) {
            sb.append(" · dara ").append(KokpitModel.sayiYaz(k.daraKg, 0, 1));
            sb.append(" kg");
        } else {
            sb.append(" kg · dara bekleniyor");
        }
        return sb.toString();
    }
}
